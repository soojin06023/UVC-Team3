import { prisma } from '../lib/prisma.js';
import { links, callService, reportToWebshop } from './links.js';

// When the warehouse dispatches a customer order, DHL drives the blank products to PrintZ (shipment WH-<order>).
// PrintZ only receives the order once DHL reports that shipment as DELIVERED
// (DHL calls POST /warehouse/transport-requests/WH-WEB-nnnn/status, see novelty.ts).
// Without a DHL_URL the order goes to PrintZ straight away.
//   POST <printz>/printz/orders { externalRef, shipToName, shipToAddress, deadline, details: [{ sku, quantity, picture }] }
// Ship-to data comes from the webshop: GET <webshop>/orders/:no/transport-request.

/** Warehouse dispatch: book DHL to PrintZ, or hand over directly when DHL is not linked (or does not answer). */
export async function dispatchToPrintz(orderId: number) {
  const order = await prisma.warehouseOrder.findUnique({
    where: { id: orderId },
    include: { lines: { include: { product: true } } },
  });
  if (!order?.externalId) return;
  const booked = await bookTransferWithDhl(
    order.externalId,
    order.lines.map((line) => ({ sku: line.product.sku, quantity: line.quantity })),
  );
  if (!booked) await sendOrderToPrintz(order.externalId);
}

/** DHL delivered the blanks (or there is no DHL link): PrintZ receives the order to print. */
export async function sendOrderToPrintz(externalId: string) {
  const order = await prisma.warehouseOrder.findUnique({
    where: { externalId },
    include: { lines: { include: { product: true } } },
  });
  if (!order?.externalId) return null;

  let shipToName = order.customerRef ?? order.externalId;
  let shipToAddress = 'Unknown address';
  let deadline: string | undefined;
  if (links.webshop() && order.externalId.startsWith('WEB-')) {
    try {
      const request = await callService(`${links.webshop()}/orders/${encodeURIComponent(order.externalId)}/transport-request`);
      shipToName = request.receiver?.name ?? shipToName;
      shipToAddress = request.receiver?.address ?? shipToAddress;
      deadline = request.eta;
    } catch (error) {
      console.warn(`[printz] could not read ship-to address for ${order.externalId}: ${error instanceof Error ? error.message : error}`);
    }
  }

  const url = links.printz();
  if (url) {
    try {
      await callService(`${url}/printz/orders`, {
        method: 'POST',
        body: JSON.stringify({
          externalRef: order.externalId,
          shipToName,
          shipToAddress,
          deadline,
          details: order.lines.map((line) => ({ sku: line.product.sku, quantity: line.quantity })),
        }),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[printz] order ${order.externalId} not sent: ${message}`);
      await prisma.warehouseException.create({
        data: { type: 'PRINTZ_UNREACHABLE', description: `Could not hand ${order.externalId} to PrintZ: ${message}`, reference: order.externalId },
      });
      return null;
    }
  }
  await reportToWebshop(order.externalId, 'PRINTING');
  return order.externalId;
}

/**
 * DHL drives the blanks from the warehouse to PrintZ (local shipment WH-<order>, e.g. WH-WEB-1044).
 * DHL contract: POST /transport-requests. Best effort: the PrintZ order already exists.
 */
async function bookTransferWithDhl(externalId: string, lines: { sku: string; quantity: number }[]): Promise<boolean> {
  if (!links.dhl()) return false;
  const quantity = lines.reduce((n, l) => n + l.quantity, 0);
  try {
    await callService(`${links.dhl()}/transport-requests`, {
      method: 'POST',
      body: JSON.stringify({
        orderNo: `WH-${externalId}`,
        priority: 'B2B',
        sender: { name: 'Gifts4U Warehouse', role: 'warehouse', address: 'Kanaalweg 10, Middelburg', country: 'NL' },
        receiver: { name: 'PRINTZ', role: 'printz', address: 'Edisonweg 4, Middelburg', country: 'NL' },
        package: { lengthCm: 60, widthCm: 40, heightCm: 40, weightKg: Math.max(1, Math.round(quantity * 0.4)) },
        lines,
      }),
    });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[dhl] transfer WH-${externalId} not booked, handing it to PrintZ directly: ${message}`);
    await prisma.warehouseException.create({
      data: { type: 'DHL_BOOKING_FAILED', description: `Could not book DHL to PrintZ for ${externalId}: ${message}`, reference: externalId },
    });
    return false;
  }
}
