import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { prisma } from '../lib/prisma.js';
import { transportRequestSchema } from '../domain/shipment.js';
import { registerTransportRequest } from '../services/shipments.js';
import { pullTransportRequests } from '../jobs/intake.js';
import { randomTransportRequest } from '../services/demoRequests.js';

export const transportRequestsRouter = Router();

// Push: another service asks DHL to ship an order. Returns the tracking (shipment) number.
// Sending the same orderNo again returns the existing shipment (200) instead of a duplicate.
transportRequestsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const request = transportRequestSchema.parse(req.body);
    const { shipment, created } = await registerTransportRequest(request, req.get('x-source-service') || 'another service');
    res.status(created ? 201 : 200).json(shipment);
  }),
);

// Pull now instead of waiting for the next intake round
transportRequestsRouter.post(
  '/pull',
  asyncHandler(async (_req, res) => {
    res.json(await pullTransportRequests());
  }),
);

// Demo only: pretend one of the other services sent a transport request (they don't exist yet).
// Turn off with DEMO_MODE=false.
transportRequestsRouter.post(
  '/simulate',
  asyncHandler(async (_req, res) => {
    if (process.env.DEMO_MODE === 'false') throw new HttpError(404, 'Not found');
    // New order number each time (a known one would return the existing shipment)
    let request = randomTransportRequest();
    while (await prisma.shipment.findUnique({ where: { sourceOrderNo: request.orderNo } })) request = randomTransportRequest();
    const { shipment } = await registerTransportRequest(request, `${request.sender.name} (simulated)`);
    res.status(201).json(shipment);
  }),
);
