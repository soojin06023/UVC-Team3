import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const locationsRouter = Router();

const locationSchema = z.object({
  code: z.string().trim().min(1),
  name: z.string().trim().min(1),
});

locationsRouter.get('/locations', async (_request, response) => {
  const locations = await prisma.warehouseLocation.findMany({
    orderBy: { code: 'asc' },
  });

  response.json({ data: locations });
});

locationsRouter.post('/locations', async (request, response) => {
  const result = locationSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid location',
    });
  }

  const location = await prisma.warehouseLocation.create({
    data: result.data,
  });

  response.status(201).json({ data: location });
});