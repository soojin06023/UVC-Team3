import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import {
  Status,
  checkStatusChange,
  createShipmentSchema,
  incidentFor,
  listQuerySchema,
  nextStatus,
  nextShipmentNo,
  resolvesIncidents,
  scopeFor,
  shipmentUpdateSchema,
  statusChangeSchema,
} from '../domain/shipment.js';

export const shipmentsRouter = Router();

const listInclude = {
  sender: true,
  receiver: true,
  _count: { select: { lines: true } },
  events: { orderBy: { occurredAt: 'desc' as const }, take: 1 },
  incidents: { where: { status: 'open' } },
};

const detailInclude = {
  sender: true,
  receiver: true,
  lines: true,
  events: { orderBy: { occurredAt: 'desc' as const } },
  incidents: { orderBy: { reportedAt: 'desc' as const } },
};

async function findShipment(shipmentNo: string) {
  const shipment = await prisma.shipment.findUnique({ where: { shipmentNo } });
  if (!shipment) throw new HttpError(404, `Shipment ${shipmentNo} not found`);
  return shipment;
}

/** Stores the status change as a TrackingEvent, so the control tower sees it in /status-feed. */
async function changeStatus(shipmentNo: string, to: Status, location?: string, note?: string) {
  const shipment = await findShipment(shipmentNo);
  const error = checkStatusChange(shipment.scope, shipment.status, to);
  if (error) throw new HttpError(409, error);

  const now = new Date();
  const where = location ?? (shipment.scope === 'local' ? 'Netherlands' : 'In network');

  await prisma.$transaction(async (tx) => {
    await tx.shipment.update({
      where: { shipmentNo },
      data: { status: to, deliveredAt: to === 'DELIVERED' ? now : null },
    });
    await tx.trackingEvent.create({
      data: { shipmentNo, status: to, location: where, occurredAt: now, note },
    });
    if (resolvesIncidents(shipment.status, to)) {
      await tx.incident.updateMany({
        where: { shipmentNo, status: 'open' },
        data: { status: 'resolved', resolvedAt: now },
      });
    }
    const incident = incidentFor(to);
    if (incident) {
      await tx.incident.create({ data: { shipmentNo, ...incident, location: where, reportedAt: now } });
    }
  });

  return prisma.shipment.findUnique({ where: { shipmentNo }, include: detailInclude });
}

// GET /shipments?scope=international|local&status=...
shipmentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { scope, status } = listQuerySchema.parse(req.query);
    const shipments = await prisma.shipment.findMany({
      where: { scope, status },
      include: listInclude,
      // B2B first (activity diagram: priority list), then newest
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    });
    res.json(shipments);
  }),
);

// Register a new shipment (activity diagram: "Register shipment, Booked, return tracking no.").
// Scope and shipment number are decided here: both parties in NL → DHL-L-nnnn, else DHL-I-nnnn.
shipmentsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const { lines, ...input } = createShipmentSchema.parse(req.body);
    const [sender, receiver] = await Promise.all([
      prisma.party.findUnique({ where: { id: input.senderId } }),
      prisma.party.findUnique({ where: { id: input.receiverId } }),
    ]);
    if (!sender || !receiver) throw new HttpError(400, 'Unknown sender or receiver');

    const scope = scopeFor(sender.country, receiver.country);
    const existing = await prisma.shipment.findMany({ select: { shipmentNo: true } });
    const shipmentNo = nextShipmentNo(scope, existing.map((s) => s.shipmentNo));

    const shipment = await prisma.shipment.create({
      data: {
        ...input,
        shipmentNo,
        scope,
        status: 'BOOKED',
        lines: { create: lines },
        events: { create: { status: 'BOOKED', location: sender.address.split(',').pop()!.trim(), note: 'Transport request received' } },
      },
      include: detailInclude,
    });
    res.status(201).json(shipment);
  }),
);

shipmentsRouter.get(
  '/:shipmentNo',
  asyncHandler(async (req, res) => {
    const shipment = await prisma.shipment.findUnique({
      where: { shipmentNo: req.params.shipmentNo },
      include: detailInclude,
    });
    if (!shipment) throw new HttpError(404, `Shipment ${req.params.shipmentNo} not found`);
    res.json(shipment);
  }),
);

// Edit planning fields (ETA, planned pickup, priority)
shipmentsRouter.patch(
  '/:shipmentNo',
  asyncHandler(async (req, res) => {
    const data = shipmentUpdateSchema.parse(req.body);
    await findShipment(req.params.shipmentNo);
    const shipment = await prisma.shipment.update({
      where: { shipmentNo: req.params.shipmentNo },
      data,
      include: detailInclude,
    });
    res.json(shipment);
  }),
);

// Set any status, e.g. { "status": "HELD_AT_CUSTOMS", "location": "Schiphol" }
shipmentsRouter.post(
  '/:shipmentNo/status',
  asyncHandler(async (req, res) => {
    const { status, location, note } = statusChangeSchema.parse(req.body);
    res.json(await changeStatus(req.params.shipmentNo, status, location, note));
  }),
);

// Move to the next step of the normal flow (the "Next step" button in the demo)
shipmentsRouter.post(
  '/:shipmentNo/advance',
  asyncHandler(async (req, res) => {
    const shipment = await findShipment(req.params.shipmentNo);
    const next = nextStatus(shipment.status);
    if (!next) throw new HttpError(409, `No next step after ${shipment.status}`);
    const { location, note } = statusChangeSchema.pick({ location: true, note: true }).parse(req.body ?? {});
    res.json(await changeStatus(shipment.shipmentNo, next, location, note));
  }),
);
