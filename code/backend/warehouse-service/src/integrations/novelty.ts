import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { links, callService } from './links.js';
import { sendOrderToPrintz } from './printz.js';

// New stock from the Hong Kong supplier.
// POST /warehouse/supplier-orders { lines: [{ sku, quantity }] }
//   1. places the order at Novelty Goods: POST <novelty>/supplier-orders { id: SUP-Wnnnn, lines: [{ sku, orderedQuantity }] }
//   2. creates an EXPECTED goods receipt with the same reference, so the warehouse knows what is coming
// DHL reports supplier shipments and transfers to PrintZ here: POST /warehouse/transport-requests/:orderNo/status
// (DHL's SOURCE_SERVICES has SUP=<warehouse>/warehouse and WH=<warehouse>/warehouse). GET /warehouse/transport-requests is the DHL
// intake contract: the warehouse has nothing for DHL to collect itself, so it returns [].

export const supplierOrdersRouter = Router();

const reorderSchema = z.object({
  lines: z.array(z.object({ sku: z.string().trim().min(1), quantity: z.number().int().positive() })).min(1),
});

supplierOrdersRouter.post('/supplier-orders', async (request, response) => {
  const parsed = reorderSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier order' });

  const products = await prisma.product.findMany({ where: { sku: { in: parsed.data.lines.map((l) => l.sku) } } });
  const bySku = new Map(products.map((p) => [p.sku, p.id]));
  const unknown = parsed.data.lines.find((l) => !bySku.has(l.sku));
  if (unknown) return response.status(400).json({ error: `Unknown product ${unknown.sku}` });

  // Next free SUP-Wnnnn number. Novelty Goods may already know a number (e.g. after a warehouse reset): then try the next one.
  let number = (await prisma.goodsReceipt.count({ where: { reference: { startsWith: 'SUP-W' } } })) + 1;
  let reference = '';
  for (let attempt = 0; attempt < 50; attempt++, number++) {
    reference = `SUP-W${String(number).padStart(4, '0')}`;
    if (await prisma.goodsReceipt.findUnique({ where: { reference } })) continue;
    if (!links.novelty()) break;
    try {
      await callService(`${links.novelty()}/supplier-orders`, {
        method: 'POST',
        headers: { 'x-service-key': process.env.NOVELTY_SERVICE_KEY ?? '' },
        body: JSON.stringify({ id: reference, lines: parsed.data.lines.map((l) => ({ sku: l.sku, orderedQuantity: l.quantity })) }),
      });
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('already exists')) continue;
      return response.status(502).json({ error: `Novelty Goods did not accept the order: ${message}` });
    }
  }

  const supplier =
    (await prisma.supplier.findFirst({ where: { name: 'Novelty Goods Inc.' } })) ??
    (await prisma.supplier.create({ data: { name: 'Novelty Goods Inc.' } }));
  const receipt = await prisma.goodsReceipt.create({
    data: {
      reference,
      supplierId: supplier.id,
      notes: 'Ordered at Novelty Goods (Hong Kong)',
      lines: { create: parsed.data.lines.map((l) => ({ productId: bySku.get(l.sku)!, expectedQty: l.quantity })) },
    },
    include: { lines: { include: { product: true } }, supplier: true },
  });
  response.status(201).json({ data: receipt });
});

// DHL intake contract: nothing for DHL to collect from the warehouse
supplierOrdersRouter.get('/transport-requests', (_request, response) => {
  response.json([]);
});

const dhlStatusSchema = z.object({
  shipmentNo: z.string(),
  status: z.string(),
  location: z.string().optional(),
  occurredAt: z.coerce.date().optional(),
});

// DHL status updates: supplier shipments (SUP-...) to the warehouse and transfers (WH-...) to PrintZ
supplierOrdersRouter.post('/transport-requests/:orderNo/status', async (request, response) => {
  const parsed = dhlStatusSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: 'Invalid status update' });
  const { shipmentNo, status, location } = parsed.data;

  // Transfer to PrintZ (WH-WEB-nnnn): when DHL delivers the blanks, PrintZ receives the order
  if (request.params.orderNo.startsWith('WH-')) {
    const externalId = request.params.orderNo.slice(3);
    const order = await prisma.warehouseOrder.findUnique({ where: { externalId } });
    if (!order) return response.status(404).json({ error: 'Unknown warehouse order' });
    if (status === 'DELIVERED') await sendOrderToPrintz(externalId);
    if (['HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN'].includes(status)) {
      await prisma.warehouseException.create({
        data: { type: 'TRANSFER_DELAY', description: `DHL ${shipmentNo} to PrintZ for ${externalId}: ${status}`, reference: externalId },
      });
    }
    return response.json({ ok: true });
  }

  const receipt = await prisma.goodsReceipt.findUnique({ where: { reference: request.params.orderNo } });
  if (!receipt) return response.status(404).json({ error: 'Unknown supplier order' });
  const note = status === 'DELIVERED' ? `Delivered by DHL ${shipmentNo}: ready to receive` : `DHL ${shipmentNo}: ${status}${location ? ` (${location})` : ''}`;
  await prisma.goodsReceipt.update({ where: { id: receipt.id }, data: { notes: note } });
  if (['HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN'].includes(status)) {
    await prisma.warehouseException.create({
      data: { type: 'INBOUND_DELAY', description: `Supplier shipment ${shipmentNo} for ${receipt.reference}: ${status}`, reference: receipt.reference },
    });
  }
  response.json({ ok: true });
});
