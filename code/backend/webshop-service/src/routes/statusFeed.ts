import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { feedQuerySchema } from '../domain/order.js';

export const statusFeedRouter = Router();

// GET /status-feed?since=<ISO time>
// The control tower pulls this every minute (CT-12). DFD level 0, Webshop → Control Tower:
// order data (order no., B2B/B2C, product types, order date), order completion, complaints and returns.
// Pass `serverTime` as `since` on the next pull so no change is missed.
statusFeedRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { since } = feedQuerySchema.parse(req.query);
    const serverTime = new Date();
    const from = since ?? new Date(0);

    const changed = await prisma.customerOrder.findMany({
      where: { updatedAt: { gt: from, lte: serverTime } },
      orderBy: [{ priority: 'asc' }, { orderedAt: 'asc' }], // B2B first (CT-14)
      include: {
        customer: { select: { name: true, companyName: true, email: true, phone: true } },
        lines: { select: { sku: true, quantity: true, product: { select: { productType: true } } } },
      },
    });

    const orders = changed.map(({ lines, customer, customerId: _c, addressId: _a, ...order }) => ({
      ...order,
      customer,
      productTypes: [...new Set(lines.map((l) => l.product.productType))],
      lines: lines.map((l) => ({ sku: l.sku, quantity: l.quantity })),
    }));

    const complaints = await prisma.complaint.findMany({
      where: { createdAt: { gt: from, lte: serverTime } },
      orderBy: { createdAt: 'asc' },
    });
    const openComplaints = await prisma.complaint.count({ where: { status: 'open' } });

    res.json({ serverTime, orders, complaints, openComplaints });
  }),
);
