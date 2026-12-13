import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const inventoryRouter = Router();

const openingStockSchema = z.object({
  productId: z.number().int().positive(),
  locationId: z.number().int().positive(),
  quantity: z.number().int().nonnegative(),
});

const adjustmentSchema = z.object({
  productId: z.number().int().positive(),
  locationId: z.number().int().positive(),
  quantityChange: z.number().int().refine(value => value !== 0),
  note: z.string().optional(),
});

inventoryRouter.get('/inventory', async (_request, response) => {
  const rows = await prisma.inventory.findMany({
    include: { product: true, location: true },
  });

  response.json({
    data: rows.map(row => ({
      ...row,
      available: row.quantity - row.reserved,
    })),
  });
});

inventoryRouter.post('/inventory', async (request, response) => {
  const result = openingStockSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid stock data',
    });
  }

  const existing = await prisma.inventory.findUnique({
    where: {
      productId_locationId: {
        productId: result.data.productId,
        locationId: result.data.locationId,
      },
    },
  });

  if (existing) {
    return response.status(409).json({
      error: 'This product already has an inventory record at that location',
    });
  }

  const row = await prisma.inventory.create({
    data: result.data,
    include: { product: true, location: true },
  });

  response.status(201).json({ data: row });
});

inventoryRouter.post('/inventory/adjustments', async (request, response) => {
  const result = adjustmentSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid adjustment',
    });
  }

  const { productId, locationId, quantityChange, note } = result.data;

 const outcome = await prisma.$transaction(async tx => {
  const current = await tx.inventory.findUnique({
    where: { productId_locationId: { productId, locationId } },
  });

  if (!current && quantityChange < 0) {
    return { ok: false as const, error: 'There is no stock here to remove' };
  }

  if (current && current.quantity + quantityChange < current.reserved) {
    return {
      ok: false as const,
      error: 'Adjustment would reduce stock below the reserved amount',
    };
  }

  const inventory = await tx.inventory.upsert({
    where: { productId_locationId: { productId, locationId } },
    create: { productId, locationId, quantity: quantityChange },
    update: { quantity: { increment: quantityChange } },
  });

  const movement = await tx.stockMovement.create({
    data: { productId, locationId, quantityChange, type: 'ADJUSTMENT', note },
  });

  return { ok: true as const, inventory, movement };
});

if (!outcome.ok) {
  return response.status(409).json({ error: outcome.error });
}

response.status(201).json({
  data: outcome.inventory,
  movement: outcome.movement,
});
});

inventoryRouter.get('/inventory/movements', async (_request, response) => {
  const movements = await prisma.stockMovement.findMany({
    include: { product: true, location: true },
    orderBy: { createdAt: 'desc' },
  });

  response.json({ data: movements });
});