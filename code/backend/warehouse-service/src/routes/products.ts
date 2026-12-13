import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const productsRouter = Router();

const createProductSchema = z.object({
  sku: z.string().trim().min(1),
  name: z.string().trim().min(1),
  description: z.string().optional(),
  unit: z.string().trim().min(1).default('piece'),
  reorderLevel: z.number().int().nonnegative().default(0),
});

const updateProductSchema = z.object({
  sku: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).optional(),
  description: z.string().nullable().optional(),
  unit: z.string().trim().min(1).optional(),
  reorderLevel: z.number().int().nonnegative().optional(),
  active: z.boolean().optional(),
});

productsRouter.get('/products', async (request, response) => {
  const search =
    typeof request.query.search === 'string'
      ? request.query.search.trim()
      : '';

  const products = await prisma.product.findMany({
    where: search
      ? {
          OR: [
            { sku: { contains: search } },
            { name: { contains: search } },
          ],
        }
      : undefined,
    orderBy: { name: 'asc' },
  });

  response.json({ data: products });
});

productsRouter.get('/products/:id', async (request, response) => {
  const id = Number(request.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: 'Product ID must be a positive number' });
  }

  const product = await prisma.product.findUnique({
    where: { id },
    include: { inventory: { include: { location: true } } },
  });

  if (!product) {
    return response.status(404).json({ error: 'Product not found' });
  }

  response.json({ data: product });
});

productsRouter.post('/products', async (request, response) => {
  const result = createProductSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid product',
    });
  }

  const existing = await prisma.product.findUnique({
    where: { sku: result.data.sku },
  });

  if (existing) {
    return response.status(409).json({ error: 'That SKU already exists' });
  }

  const product = await prisma.product.create({
    data: result.data,
  });

  response.status(201).json({ data: product });
});

productsRouter.patch('/products/:id', async (request, response) => {
  const id = Number(request.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: 'Product ID must be a positive number' });
  }

  const result = updateProductSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid product update',
    });
  }

  if (Object.keys(result.data).length === 0) {
    return response.status(400).json({ error: 'Send at least one field to update' });
  }

  const current = await prisma.product.findUnique({ where: { id } });

  if (!current) {
    return response.status(404).json({ error: 'Product not found' });
  }

  if (result.data.sku) {
    const skuOwner = await prisma.product.findUnique({
      where: { sku: result.data.sku },
    });

    if (skuOwner && skuOwner.id !== id) {
      return response.status(409).json({ error: 'That SKU already belongs to another product' });
    }
  }

  const product = await prisma.product.update({
    where: { id },
    data: result.data,
  });

  response.json({ data: product });
});