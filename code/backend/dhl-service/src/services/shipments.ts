import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { notifyControlTower, DhlEvent } from '../lib/controlTower.js';
import { reportStatusToSender } from '../lib/sourceCallbacks.js';
import {
  Status,
  TransportRequest,
  checkStatusChange,
  defaultEta,
  incidentFor,
  locationFor,
  nextShipmentNo,
  resolvesIncidents,
  roleFromOrderNo,
  scopeFor,
  statusAfterResolve,
} from '../domain/shipment.js';

export const listInclude = {
  sender: true,
  receiver: true,
  _count: { select: { lines: true } },
  events: { orderBy: { occurredAt: 'desc' as const }, take: 1 },
  incidents: { where: { status: 'open' } },
};

export const detailInclude = {
  sender: true,
  receiver: true,
  lines: true,
  events: { orderBy: { occurredAt: 'desc' as const } },
  incidents: { orderBy: { reportedAt: 'desc' as const } },
};

type ChangedBy = DhlEvent['changedBy'];

export async function findShipment(shipmentNo: string) {
  const shipment = await prisma.shipment.findUnique({ where: { shipmentNo }, include: { sender: true, receiver: true } });
  if (!shipment) throw new HttpError(404, `Shipment ${shipmentNo} not found`);
  return shipment;
}

/**
 * Every status change goes through here (planner screen, auto-processing):
 * it stores a TrackingEvent, opens/resolves incidents and passes the update to the control tower.
 */
export async function changeStatus(shipmentNo: string, to: Status, changedBy: ChangedBy, location?: string, note?: string) {
  const shipment = await findShipment(shipmentNo);
  const error = checkStatusChange(shipment.scope, shipment.status, to);
  if (error) throw new HttpError(409, error);

  const now = new Date();
  const where = location || locationFor(to, shipment.scope, shipment.sender.address, shipment.receiver.address);
  const incident = incidentFor(to);

  await prisma.$transaction(async (tx) => {
    await tx.shipment.update({
      where: { shipmentNo },
      data: { status: to, deliveredAt: to === 'DELIVERED' ? now : null },
    });
    await tx.trackingEvent.create({ data: { shipmentNo, status: to, location: where, occurredAt: now, note } });
    if (resolvesIncidents(shipment.status, to)) {
      await tx.incident.updateMany({ where: { shipmentNo, status: 'open' }, data: { status: 'resolved', resolvedAt: now } });
    }
    if (incident) {
      await tx.incident.create({ data: { shipmentNo, ...incident, location: where, reportedAt: now } });
    }
  });

  void notifyControlTower({
    service: 'dhl', type: 'shipment.status_changed', shipmentNo, scope: shipment.scope, status: to, location: where,
    occurredAt: now, sourceOrderNo: shipment.sourceOrderNo, priority: shipment.priority, eta: shipment.eta, note, incident, changedBy,
  });
  reportStatusToSender(shipment.sourceOrderNo, shipmentNo, to, where, now);

  return prisma.shipment.findUnique({ where: { shipmentNo }, include: detailInclude });
}

type NewShipment = {
  senderId: number; receiverId: number; sourceOrderNo: string; priority: string;
  lengthCm: number; widthCm: number; heightCm: number; weightKg: number;
  plannedPickupAt?: Date; eta?: Date; lines: { sku: string; quantity: number }[];
};

/** Registers a shipment as Booked (activity diagram: "Register shipment, return tracking no."). */
export async function registerShipment(input: NewShipment, changedBy: ChangedBy, note = 'Transport request received') {
  const { lines, ...data } = input;
  const [sender, receiver] = await Promise.all([
    prisma.party.findUnique({ where: { id: data.senderId } }),
    prisma.party.findUnique({ where: { id: data.receiverId } }),
  ]);
  if (!sender || !receiver) throw new HttpError(400, 'Unknown sender or receiver');
  if (await prisma.shipment.findUnique({ where: { sourceOrderNo: data.sourceOrderNo } })) {
    throw new HttpError(409, `Order ${data.sourceOrderNo} already has a shipment`);
  }

  const scope = scopeFor(sender.country, receiver.country);
  const existing = await prisma.shipment.findMany({ select: { shipmentNo: true } });
  const shipmentNo = nextShipmentNo(scope, existing.map((s) => s.shipmentNo));
  const location = locationFor('BOOKED', scope, sender.address, receiver.address);
  const now = new Date();

  const shipment = await prisma.shipment.create({
    data: {
      ...data,
      shipmentNo,
      scope,
      status: 'BOOKED',
      eta: data.eta ?? defaultEta(scope, now),
      plannedPickupAt: data.plannedPickupAt ?? now,
      lines: { create: lines },
      events: { create: { status: 'BOOKED', location, note, occurredAt: now } },
    },
    include: detailInclude,
  });

  void notifyControlTower({
    service: 'dhl', type: 'shipment.registered', shipmentNo, scope, status: 'BOOKED', location, occurredAt: now,
    sourceOrderNo: shipment.sourceOrderNo, priority: shipment.priority, eta: shipment.eta, note, changedBy,
  });

  return shipment;
}

/** Finds a party by name + address, or creates it. Other services send names and addresses, not DHL ids. */
async function upsertParty(p: TransportRequest['sender'], fallbackRole: string) {
  const found = await prisma.party.findFirst({ where: { name: p.name, address: p.address } });
  if (found) return found;
  return prisma.party.create({
    data: { name: p.name, address: p.address, country: p.country, role: p.role ?? fallbackRole, contactPhone: p.contactPhone },
  });
}

/**
 * A transport request from another service (pushed to POST /transport-requests or pulled by the intake job).
 * Idempotent: an order that already has a shipment returns that shipment instead of a new one.
 */
export async function registerTransportRequest(req: TransportRequest, from: string) {
  const known = await prisma.shipment.findUnique({ where: { sourceOrderNo: req.orderNo }, include: detailInclude });
  if (known) return { shipment: known, created: false };

  const sender = await upsertParty(req.sender, roleFromOrderNo(req.orderNo));
  const receiver = await upsertParty(req.receiver, 'customer');
  const shipment = await registerShipment(
    {
      senderId: sender.id, receiverId: receiver.id, sourceOrderNo: req.orderNo, priority: req.priority,
      ...req.package, plannedPickupAt: req.plannedPickupAt, eta: req.eta, lines: req.lines,
    },
    'intake',
    `Transport request received from ${from}`,
  );
  return { shipment, created: true };
}

/** Use case "Report transport exception": registers an incident without changing the status. */
export async function reportIncident(shipmentNo: string, input: { type: string; effect: string; location?: string }) {
  const shipment = await findShipment(shipmentNo);
  const now = new Date();
  const location = input.location || locationFor(shipment.status as Status, shipment.scope, shipment.sender.address, shipment.receiver.address);
  await prisma.incident.create({ data: { shipmentNo, type: input.type, effect: input.effect, location, reportedAt: now } });
  await prisma.shipment.update({ where: { shipmentNo }, data: { updatedAt: now } });

  void notifyControlTower({
    service: 'dhl', type: 'shipment.incident', shipmentNo, scope: shipment.scope, status: shipment.status, location, occurredAt: now,
    sourceOrderNo: shipment.sourceOrderNo, priority: shipment.priority, eta: shipment.eta,
    incident: { type: input.type, effect: input.effect }, changedBy: 'planner',
  });
  return prisma.shipment.findUnique({ where: { shipmentNo }, include: detailInclude });
}

/** Use case "Resolve incident". */
export async function resolveIncident(shipmentNo: string, incidentId: number) {
  const shipment = await findShipment(shipmentNo);
  const incident = await prisma.incident.findFirst({ where: { id: incidentId, shipmentNo } });
  if (!incident) throw new HttpError(404, `Incident ${incidentId} not found on ${shipmentNo}`);
  if (incident.status === 'resolved') throw new HttpError(409, 'Incident is already resolved');
  const now = new Date();
  await prisma.incident.update({ where: { id: incidentId }, data: { status: 'resolved', resolvedAt: now } });
  const RESOLVED_NOTES: Record<string, string> = {
    customs: 'Customs hold resolved', strike: 'Strikes in the region resolved', unknown: 'Shipment located again, status known',
    failed: 'Failed delivery resolved, delivering again',
  };
  const note = RESOLVED_NOTES[incident.type] ?? `${incident.type[0].toUpperCase()}${incident.type.slice(1)} incident resolved`;
  const next = statusAfterResolve(shipment.status, incident.type);
  if (!next) {
    // Same status, but recorded in the tracking history; also restarts the auto-processing timer
    await prisma.trackingEvent.create({ data: { shipmentNo, status: shipment.status, location: incident.location, occurredAt: now, note } });
  }

  void notifyControlTower({
    service: 'dhl', type: 'shipment.incident_resolved', shipmentNo, scope: shipment.scope, status: shipment.status,
    location: incident.location, occurredAt: now, sourceOrderNo: shipment.sourceOrderNo, priority: shipment.priority,
    eta: shipment.eta, incident: { type: incident.type, effect: incident.effect }, changedBy: 'planner',
  });
  if (next) return changeStatus(shipmentNo, next, 'planner', undefined, note);
  return prisma.shipment.findUnique({ where: { shipmentNo }, include: detailInclude });
}
