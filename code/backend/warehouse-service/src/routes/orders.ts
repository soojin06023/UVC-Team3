import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { reportToWebshop } from '../integrations/links.js';
import { dispatchToPrintz } from '../integrations/printz.js';

export const ordersRouter = Router();

const orderSchema = z.object({
  externalId: z.string().trim().min(1).optional(),
  customerRef: z.string().trim().optional(),
  lines: z.array(
    z.object({
      productId: z.number().int().positive(),
      quantity: z.number().int().positive(),
    }),
  ).min(1),
});

const pickSchema = z.object({
  lineId: z.number().int().positive(),
  locationId: z.number().int().positive(),
  quantity: z.number().int().positive(),
});

ordersRouter.get('/orders', async (_request, response) => {
  const orders = await prisma.warehouseOrder.findMany({
    include: { lines: { include: { product: true } } },
    orderBy: { createdAt: 'desc' },
  });

  response.json({ data: orders });
});

ordersRouter.post('/orders', async (request, response) => {
  const result = orderSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid order',
    });
  }

  const productIds = [...new Set(result.data.lines.map(line => line.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, active: true },
    select: { id: true },
  });

  if (products.length !== productIds.length) {
    return response.status(400).json({ error: 'One or more products do not exist or are inactive' });
  }

  if (result.data.externalId) {
    const existing = await prisma.warehouseOrder.findUnique({
      where: { externalId: result.data.externalId },
    });

    if (existing) {
      return response.status(409).json({ error: 'That external order ID already exists' });
    }
  }

  const order = await prisma.warehouseOrder.create({
    data: {
      externalId: result.data.externalId,
      customerRef: result.data.customerRef,
      lines: { create: result.data.lines },
    },
    include: { lines: { include: { product: true } } },
  });

  response.status(201).json({ data: order });
});

ordersRouter.post('/orders/:id/reserve', async (request, response) => {
  const orderId = Number(request.params.id);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'Order ID must be a positive number' });
  }

  const result = await prisma.$transaction(async tx => {
    const order = await tx.warehouseOrder.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });

    if (!order) {
      return { ok: false as const, status: 404 as const, error: 'Order not found' };
    }

    if (order.status !== 'RECEIVED') {
      return { ok: false as const, status: 409 as const, error: 'Only new orders can be reserved' };
    }

    const productIds = [...new Set(order.lines.map(line => line.productId))];
    const stocks = await tx.inventory.findMany({
      where: { productId: { in: productIds } },
      orderBy: [{ productId: 'asc' }, { locationId: 'asc' }],
    });

    const neededByProduct = new Map<number, number>();
    for (const line of order.lines) {
      neededByProduct.set(
        line.productId,
        (neededByProduct.get(line.productId) ?? 0) + line.quantity,
      );
    }

    const availableByProduct = new Map<number, number>();
    for (const stock of stocks) {
      availableByProduct.set(
        stock.productId,
        (availableByProduct.get(stock.productId) ?? 0) + stock.quantity - stock.reserved,
      );
    }

    for (const [productId, needed] of neededByProduct) {
      if ((availableByProduct.get(productId) ?? 0) < needed) {
        return {
          ok: false as const,
          status: 409 as const,
          error: `Not enough available stock for product ${productId}`,
        };
      }
    }

    const remainingByInventory = new Map(
      stocks.map(stock => [stock.id, stock.quantity - stock.reserved]),
    );

    for (const line of order.lines) {
      let remaining = line.quantity;

      for (const stock of stocks.filter(item => item.productId === line.productId)) {
        const available = remainingByInventory.get(stock.id) ?? 0;
        const amount = Math.min(remaining, available);

        if (amount > 0) {
          await tx.inventory.update({
            where: { id: stock.id },
            data: { reserved: { increment: amount } },
          });

          await tx.orderReservation.create({
            data: { orderLineId: line.id, inventoryId: stock.id, quantity: amount },
          });

          remainingByInventory.set(stock.id, available - amount);
          remaining -= amount;
        }

        if (remaining === 0) break;
      }
    }

    const updatedOrder = await tx.warehouseOrder.update({
      where: { id: orderId },
      data: { status: 'RESERVED' },
      include: { lines: { include: { product: true } } },
    });

    return { ok: true as const, order: updatedOrder };
  });

  if (!result.ok) {
    return response.status(result.status).json({ error: result.error });
  }

  // Webshop shows the customer that the order is being picked
  await reportToWebshop(result.order.externalId, 'PICKING');

  response.json({ data: result.order });
});

ordersRouter.post('/orders/:id/pick', async (request, response) => {
  const orderId = Number(request.params.id);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'Order ID must be a positive number' });
  }

  const result = pickSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid pick',
    });
  }

  const { lineId, locationId, quantity } = result.data;

  const outcome = await prisma.$transaction(async tx => {
    const order = await tx.warehouseOrder.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });

    if (!order) {
      return { ok: false as const, status: 404 as const, error: 'Order not found' };
    }

    if (!['RESERVED', 'PICKING'].includes(order.status)) {
      return { ok: false as const, status: 409 as const, error: 'Reserve the order before picking' };
    }

    const line = order.lines.find(item => item.id === lineId);

    if (!line) {
      return { ok: false as const, status: 404 as const, error: 'Order line not found' };
    }

    if (line.pickedQty + quantity > line.quantity) {
      return { ok: false as const, status: 409 as const, error: 'Pick quantity exceeds the order quantity' };
    }

    const inventory = await tx.inventory.findUnique({
      where: { productId_locationId: { productId: line.productId, locationId } },
    });

    if (!inventory) {
      return { ok: false as const, status: 404 as const, error: 'No inventory at that location for this product' };
    }

    const reservation = await tx.orderReservation.findUnique({
      where: { orderLineId_inventoryId: { orderLineId: lineId, inventoryId: inventory.id } },
    });

    if (!reservation || reservation.quantity < quantity) {
      return { ok: false as const, status: 409 as const, error: 'That amount is not reserved at this location' };
    }

    await tx.inventory.update({
      where: { id: inventory.id },
      data: {
        quantity: { decrement: quantity },
        reserved: { decrement: quantity },
      },
    });

    if (reservation.quantity === quantity) {
      await tx.orderReservation.delete({ where: { id: reservation.id } });
    } else {
      await tx.orderReservation.update({
        where: { id: reservation.id },
        data: { quantity: { decrement: quantity } },
      });
    }

    await tx.orderLine.update({
      where: { id: lineId },
      data: { pickedQty: { increment: quantity } },
    });

    await tx.pickingRecord.create({
      data: { orderId, orderLineId: lineId, locationId, quantity },
    });

    await tx.stockMovement.create({
      data: {
        productId: line.productId,
        locationId,
        quantityChange: -quantity,
        type: 'PICK',
        note: `Pick for order ${orderId}`,
      },
    });

    const updatedLines = await tx.orderLine.findMany({ where: { orderId } });
    const allPicked = updatedLines.every(item => item.pickedQty >= item.quantity);

    const updatedOrder = await tx.warehouseOrder.update({
      where: { id: orderId },
      data: { status: allPicked ? 'PICKED' : 'PICKING' },
      include: { lines: { include: { product: true } } },
    });

    return { ok: true as const, order: updatedOrder };
  });

  if (!outcome.ok) {
    return response.status(outcome.status).json({ error: outcome.error });
  }

  response.json({ data: outcome.order });
});

ordersRouter.post('/orders/:id/pack', async (request, response) => {
  const orderId = Number(request.params.id);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'Order ID must be a positive number' });
  }

  const result = await prisma.$transaction(async tx => {
    const order = await tx.warehouseOrder.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });

    if (!order) {
      return { ok: false as const, status: 404 as const, error: 'Order not found' };
    }

    if (order.status !== 'PICKED' || order.lines.some(line => line.pickedQty < line.quantity)) {
      return { ok: false as const, status: 409 as const, error: 'Pick every order line before packing' };
    }

    for (const line of order.lines) {
      await tx.orderLine.update({
        where: { id: line.id },
        data: { packedQty: line.pickedQty },
      });
    }

    const packedOrder = await tx.warehouseOrder.update({
      where: { id: orderId },
      data: { status: 'PACKED' },
      include: { lines: { include: { product: true } } },
    });

    return { ok: true as const, order: packedOrder };
  });

  if (!result.ok) {
    return response.status(result.status).json({ error: result.error });
  }

  response.json({ data: result.order });
});

ordersRouter.post('/orders/:id/ready-for-dispatch', async (request, response) => {
  const orderId = Number(request.params.id);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'Order ID must be a positive number' });
  }

  const order = await prisma.warehouseOrder.findUnique({
    where: { id: orderId },
  });

  if (!order) {
    return response.status(404).json({ error: 'Order not found' });
  }

  if (order.status !== 'PACKED') {
    return response.status(409).json({ error: 'Only packed orders can be prepared for dispatch' });
  }

  const updated = await prisma.warehouseOrder.update({
    where: { id: orderId },
    data: { status: 'READY_FOR_DISPATCH' },
  });

  response.json({ data: updated });
});

ordersRouter.post('/orders/:id/dispatch', async (request, response) => {
  const orderId = Number(request.params.id);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'Order ID must be a positive number' });
  }

  const order = await prisma.warehouseOrder.findUnique({
    where: { id: orderId },
  });

  if (!order) {
    return response.status(404).json({ error: 'Order not found' });
  }

  if (order.status !== 'READY_FOR_DISPATCH') {
    return response.status(409).json({ error: 'Order must be ready before it can be dispatched' });
  }

  const updated = await prisma.warehouseOrder.update({
    where: { id: orderId },
    data: { status: 'DISPATCHED', dispatchedAt: new Date() },
  });

  // DHL drives the picked blanks to PrintZ; PrintZ gets the order when DHL delivers them
  await dispatchToPrintz(orderId);

  response.json({ data: updated });
});