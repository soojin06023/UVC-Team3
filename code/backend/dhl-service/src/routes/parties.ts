import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../middleware/errorHandling.js';

export const partiesRouter = Router();

// Senders and receivers to choose from when registering a shipment
partiesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.party.findMany({ orderBy: [{ role: 'asc' }, { name: 'asc' }] }));
  }),
);
