import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { FINAL_STATUSES, createShipmentSchema, incidentSchema, listQuerySchema, nextAutoAt, nextStatus, shipmentUpdateSchema, statusChangeSchema } from '../domain/shipment.js';
import { automation } from '../services/automation.js';
import { changeStatus, detailInclude, findShipment, listInclude, registerShipment, reportIncident, resolveIncident } from '../services/shipments.js';

export const shipmentsRouter = Router();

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
    // For the progress bar: when auto-processing moves each shipment on (null when it won't)
    const now = Date.now();
    res.json(
      shipments.map((s) => {
        const lastUpdate = s.events[0]?.occurredAt ?? s.createdAt;
        const due = nextAutoAt(s.shipmentNo, lastUpdate, automation.since, automation.stepSeconds);
        const moves = automation.enabled && !FINAL_STATUSES.includes(s.status) && nextStatus(s.status) !== null;
        const start = Math.max(lastUpdate.getTime(), automation.since.getTime());
        let auto = null;
        if (moves && s.incidents.length) auto = { waiting: true }; // open incident: waits for the planner
        else if (moves) auto = { remainingMs: Math.max(0, due.getTime() - now), totalMs: Math.max(1000, due.getTime() - start), next: nextStatus(s.status) };
        return { ...s, auto };
      }),
    );
  }),
);

// Register a shipment by hand from the planner screen (parties by id).
// Other services use POST /transport-requests instead.
shipmentsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const shipment = await registerShipment(createShipmentSchema.parse(req.body), 'planner', 'Registered by DHL planner');
    res.status(201).json(shipment);
  }),
);

shipmentsRouter.get(
  '/:shipmentNo',
  asyncHandler(async (req, res) => {
    const shipment = await prisma.shipment.findUnique({ where: { shipmentNo: req.params.shipmentNo }, include: detailInclude });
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
    res.json(await prisma.shipment.update({ where: { shipmentNo: req.params.shipmentNo }, data, include: detailInclude }));
  }),
);

// Set any status, e.g. { "status": "HELD_AT_CUSTOMS", "location": "Schiphol" }
shipmentsRouter.post(
  '/:shipmentNo/status',
  asyncHandler(async (req, res) => {
    const { status, location, note } = statusChangeSchema.parse(req.body);
    res.json(await changeStatus(req.params.shipmentNo, status, 'planner', location, note));
  }),
);

// Move to the next step of the normal flow (the "Next step" button)
shipmentsRouter.post(
  '/:shipmentNo/advance',
  asyncHandler(async (req, res) => {
    const shipment = await findShipment(req.params.shipmentNo);
    const next = nextStatus(shipment.status);
    if (!next) throw new HttpError(409, `No next step after ${shipment.status}`);
    const { location, note } = statusChangeSchema.pick({ location: true, note: true }).parse(req.body ?? {});
    res.json(await changeStatus(shipment.shipmentNo, next, 'planner', location, note));
  }),
);

// Report a transport exception (damage, delay, capacity, ...) without changing the status
shipmentsRouter.post(
  '/:shipmentNo/incidents',
  asyncHandler(async (req, res) => {
    res.status(201).json(await reportIncident(req.params.shipmentNo, incidentSchema.parse(req.body)));
  }),
);

shipmentsRouter.post(
  '/:shipmentNo/incidents/:incidentId/resolve',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.incidentId);
    if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid incident id');
    res.json(await resolveIncident(req.params.shipmentNo, id));
  }),
);
