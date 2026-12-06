import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { requireCustomer } from '../lib/auth.js';
import { basketItemSchema, basketItemUpdateSchema, checkPersonalisable, checkPersonalisation } from '../domain/personalisation.js';
import { priceOrder } from '../domain/order.js';

export const basketRouter = Router();
basketRouter.use(requireCustomer);

// Business rule: users can only see their own basket, so it is always looked up by the logged-in customer
async function basketOf(customerId: number) {
  return prisma.basket.upsert({ where: { customerId }, create: { customerId }, update: {} });
}

export async function basketView(customerId: number) {
  const basket = await basketOf(customerId);
  const items = await prisma.basketItem.findMany({
    where: { basketId: basket.id },
    include: { product: true },
    orderBy: { id: 'asc' },
  });
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const prices = priceOrder(items.map((i) => ({ quantity: i.quantity, priceCents: i.product.priceCents })));
  return { id: basket.id, items, count, ...prices };
}

/** WS-01: never let the basket hold more of a SKU than the warehouse has. */
async function checkStock(basketId: number, sku: string, extra: number, ignoreItemId?: number) {
  const product = await prisma.product.findUnique({ where: { sku } });
  if (!product) throw new HttpError(404, `Product ${sku} not found`);
  if (product.availableQty <= 0) throw new HttpError(409, `${product.name} is out of stock`);
  const inBasket = await prisma.basketItem.aggregate({
    where: { basketId, sku, id: ignoreItemId ? { not: ignoreItemId } : undefined },
    _sum: { quantity: true },
  });
  const wanted = (inBasket._sum.quantity ?? 0) + extra;
  if (wanted > product.availableQty) {
    throw new HttpError(409, `Only ${product.availableQty} of ${product.name} available`);
  }
}

basketRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await basketView(req.customerId!));
  }),
);

// POST /basket/items  { sku, quantity, customText?, imageUrl? }
// Text and image go through the content check first (UCD: "Check image and text").
basketRouter.post(
  '/items',
  asyncHandler(async (req, res) => {
    const item = basketItemSchema.parse(req.body);
    const check = checkPersonalisation(item.customText, item.imageUrl);
    if (!check.approved) throw new HttpError(422, check.reason);

    const product = await prisma.product.findUnique({ where: { sku: item.sku } });
    if (!product) throw new HttpError(404, `Product ${item.sku} not found`);
    const fixed = checkPersonalisable(product.personalisable, item.customText, item.imageUrl);
    if (!fixed.approved) throw new HttpError(422, fixed.reason);

    const basket = await basketOf(req.customerId!);
    await checkStock(basket.id, item.sku, item.quantity);

    // The same product without personalisation is merged into one line
    const same = !item.customText && !item.imageUrl
      ? await prisma.basketItem.findFirst({ where: { basketId: basket.id, sku: item.sku, customText: null, imageUrl: null } })
      : null;
    if (same) {
      await prisma.basketItem.update({ where: { id: same.id }, data: { quantity: same.quantity + item.quantity } });
    } else {
      await prisma.basketItem.create({ data: { ...item, basketId: basket.id } });
    }
    res.status(201).json(await basketView(req.customerId!));
  }),
);

async function ownItem(customerId: number, itemId: number) {
  const item = await prisma.basketItem.findFirst({ where: { id: itemId, basket: { customerId } } });
  if (!item) throw new HttpError(404, 'Item not found in your basket');
  return item;
}

// PATCH /basket/items/:id  { quantity }
basketRouter.patch(
  '/items/:id',
  asyncHandler(async (req, res) => {
    const { quantity } = basketItemUpdateSchema.parse(req.body);
    const item = await ownItem(req.customerId!, Number(req.params.id));
    await checkStock(item.basketId, item.sku, quantity, item.id);
    await prisma.basketItem.update({ where: { id: item.id }, data: { quantity } });
    res.json(await basketView(req.customerId!));
  }),
);

basketRouter.delete(
  '/items/:id',
  asyncHandler(async (req, res) => {
    const item = await ownItem(req.customerId!, Number(req.params.id));
    await prisma.basketItem.delete({ where: { id: item.id } });
    res.json(await basketView(req.customerId!));
  }),
);
