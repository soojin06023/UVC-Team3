import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { feedQuerySchema } from '../domain/shipment.js';

export const statusFeedRouter = Router();

// GET /status-feed?since=<ISO time>
// The control tower pulls this (activity diagram: "pulls the status feed every minute").
// It returns every status change after `since`, oldest first, plus `serverTime` to pass
// as `since` on the next pull so no update is missed.
statusFeedRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { since } = feedQuerySchema.parse(req.query);
    const serverTime = new Date();
    const events = await prisma.trackingEvent.findMany({
      where: { occurredAt: { gt: since ?? new Date(0), lte: serverTime } },
      orderBy: { occurredAt: 'asc' },
      include: {
        shipment: {
          select: { scope: true, status: true, priority: true, sourceOrderNo: true, eta: true, deliveredAt: true },
        },
      },
    });

    const openIncidents = await prisma.incident.findMany({
      where: { status: 'open' },
      orderBy: { reportedAt: 'asc' },
    });

    res.json({ serverTime, events, openIncidents });
  }),
);
