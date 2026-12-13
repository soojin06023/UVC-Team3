import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { idFromDhlOrderNo, reportToWebshop, transportRequestFor } from './links.js';

// Endpoints the other services call. Mounted under /printz.
export const integrationRouter = Router();

// Warehouse → PrintZ: blanks for a customer order arrive to be printed.
// POST /printz/orders { externalRef, shipToName, shipToAddress, deadline?, details: [{ sku, quantity, picture? }] }
// Sending the same externalRef again returns the existing order (200) instead of a duplicate.
const newOrderSchema = z.object({
  externalRef: z.string().trim().min(1).max(40).optional(),
  shipToName: z.string().trim().min(1),
  shipToAddress: z.string().trim().min(1),
  deadline: z.coerce.date().optional(),
  details: z
    .array(z.object({ sku: z.string().trim().min(1), quantity: z.number().int().positive(), picture: z.string().optional() }))
    .min(1),
});

integrationRouter.post(
  '/orders',
  asyncHandler(async (req, res) => {
    const input = newOrderSchema.parse(req.body);
    const include = { status: true, details: true } as const;
    if (input.externalRef) {
      const existing = await prisma.order.findUnique({ where: { externalRef: input.externalRef }, include });
      if (existing) {
        res.status(200).json(existing);
        return;
      }
    }
    const deadline = input.deadline ?? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const order = await prisma.order.create({
      data: {
        externalRef: input.externalRef,
        shipToName: input.shipToName,
        shipToAddress: input.shipToAddress,
        deadline,
        status: { connect: { name: 'Received' } },
        details: {
          create: input.details.map((d) => ({
            sku: d.sku,
            quantity: d.quantity,
            picture: d.picture ?? 'see webshop order',
            status: { connect: { name: 'Received' } },
          })),
        },
      },
      include,
    });
    res.status(201).json(order);
  }),
);

// DHL intake contract (DHL pulls this when SOURCE_SERVICES has PRZ=<printz>/printz):
// shipped orders that do not have a DHL tracking number yet.
integrationRouter.get(
  '/transport-requests',
  asyncHandler(async (_req, res) => {
    const waiting = await prisma.order.findMany({ where: { status: { name: 'Shipped' }, trackingNo: null, externalRef: { not: null } } });
    const requests = [];
    for (const order of waiting) requests.push(await transportRequestFor(order.id));
    res.json(requests.filter(Boolean));
  }),
);

// DHL → PrintZ: status of the delivery to the customer.
// POST /printz/transport-requests/PRZ-0007/status { shipmentNo, status, location, occurredAt }
integrationRouter.post(
  '/transport-requests/:orderNo/status',
  asyncHandler(async (req, res) => {
    const { shipmentNo, status } = z.object({ shipmentNo: z.string(), status: z.string() }).passthrough().parse(req.body);
    const id = idFromDhlOrderNo(req.params.orderNo);
    const order = id ? await prisma.order.findUnique({ where: { id } }) : null;
    if (!order) throw new HttpError(404, 'Order not found');
    if (!order.trackingNo) await prisma.order.update({ where: { id: order.id }, data: { trackingNo: shipmentNo } });
    if (status === 'DELIVERED') {
      await prisma.order.update({ where: { id: order.id }, data: { status: { connect: { name: 'Delivered' } } } });
      await reportToWebshop(order.externalRef, 'DELIVERED');
    }
    res.json({ ok: true });
  }),
);
