import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const suppliersRouter = Router();

const supplierSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
});

suppliersRouter.get('/suppliers', async (_request, response) => {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: 'asc' },
  });

  response.json({ data: suppliers });
});

suppliersRouter.post('/suppliers', async (request, response) => {
  const result = supplierSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid supplier',
    });
  }

  const supplier = await prisma.supplier.create({
    data: result.data,
  });

  response.status(201).json({ data: supplier });
});