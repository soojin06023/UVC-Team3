import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { limits } from '../domain/personalisation.js';
import { discountPercent } from '../domain/order.js';

export const productsRouter = Router();

const listQuerySchema = z.object({
  type: z.string().trim().min(1).optional(),
  collection: z.string().trim().min(1).optional(), // christmas
  discounted: z.enum(['true']).optional(), // only gifts with a lower price
  personalisable: z.enum(['true']).optional(), // only custom gifts
  q: z.string().trim().min(1).max(60).optional(), // search box
});

// GET /products?type=mug&collection=christmas&discounted=true&personalisable=true&q=teddy
// The catalogue with available stock (WS-01); the filters are the pages of the wireflow.
productsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { type, collection, discounted, personalisable, q } = listQuerySchema.parse(req.query);
    const products = await prisma.product.findMany({
      where: {
        productType: type,
        collection,
        originalPriceCents: discounted ? { not: null } : undefined,
        personalisable: personalisable ? true : undefined,
        OR: q ? [{ name: { contains: q } }, { description: { contains: q } }, { productType: { contains: q.toLowerCase() } }] : undefined,
      },
      orderBy: [{ productType: 'asc' }, { name: 'asc' }, { sku: 'asc' }],
    });
    res.json(products);
  }),
);

// GET /products/:sku  (the product plus the other products of its type: "Choose your mug")
productsRouter.get(
  '/:sku',
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({ where: { sku: req.params.sku } });
    if (!product) throw new HttpError(404, `Product ${req.params.sku} not found`);
    const variants = await prisma.product.findMany({
      where: { productType: product.productType },
      orderBy: [{ personalisable: 'asc' }, { priceCents: 'asc' }],
    });
    const { maxCustomText, maxImageBytes } = limits();
    res.json({ ...product, variants, limits: { maxCustomText, maxImageBytes } });
  }),
);

// GET /discount-codes/:code  ("Have a discount code?" → Apply)
export const discountCodesRouter = Router();
discountCodesRouter.get('/:code', (req, res) => {
  const percent = discountPercent(req.params.code);
  if (percent === null) throw new HttpError(404, `Discount code ${req.params.code} is not valid`);
  res.json({ code: req.params.code.trim().toUpperCase(), percent });
});
