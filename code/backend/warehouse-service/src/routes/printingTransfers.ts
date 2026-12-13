import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const printingTransfersRouter = Router();

const transferSchema = z.object({
  reference: z.string().trim().min(1),
  lines: z.array(
    z.object({
      productId: z.number().int().positive(),
      locationId: z.number().int().positive(),
      quantity: z.number().int().positive(),
    }),
  ).min(1),
});

const returnSchema = z.object({
  lines: z.array(
    z.object({
      lineId: z.number().int().positive(),
      returnedQty: z.number().int().positive(),
      damagedQty: z.number().int().nonnegative().default(0),
    }),
  ).min(1),
});

printingTransfersRouter.get('/printing-transfers', async (_request, response) => {
  const transfers = await prisma.printingTransfer.findMany({
    include: { lines: { include: { product: true, location: true } } },
    orderBy: { createdAt: 'desc' },
  });

  response.json({ data: transfers });
});

printingTransfersRouter.post('/printing-transfers', async (request, response) => {
  const result = transferSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid printing transfer',
    });
  }

  const existing = await prisma.printingTransfer.findUnique({
    where: { reference: result.data.reference },
  });

  if (existing) {
    return response.status(409).json({ error: 'That transfer reference already exists' });
  }

  const transfer = await prisma.printingTransfer.create({
    data: {
      reference: result.data.reference,
      lines: {
        create: result.data.lines.map(line => ({
          productId: line.productId,
          locationId: line.locationId,
          sentQty: line.quantity,
        })),
      },
    },
    include: { lines: { include: { product: true, location: true } } },
  });

  response.status(201).json({ data: transfer });
});

printingTransfersRouter.post('/printing-transfers/:id/send', async (request, response) => {
  const transferId = Number(request.params.id);

  if (!Number.isInteger(transferId) || transferId < 1) {
    return response.status(400).json({ error: 'Transfer ID must be a positive number' });
  }

  const outcome = await prisma.$transaction(async tx => {
    const transfer = await tx.printingTransfer.findUnique({
      where: { id: transferId },
      include: { lines: true },
    });

    if (!transfer) {
      return { ok: false as const, status: 404 as const, error: 'Transfer not found' };
    }

    if (transfer.status !== 'PREPARING') {
      return { ok: false as const, status: 409 as const, error: 'Transfer has already been sent' };
    }

    const requiredByStock = new Map<string, { productId: number; locationId: number; quantity: number }>();

    for (const line of transfer.lines) {
      const key = `${line.productId}:${line.locationId}`;
      const current = requiredByStock.get(key);

      requiredByStock.set(key, {
        productId: line.productId,
        locationId: line.locationId,
        quantity: (current?.quantity ?? 0) + line.sentQty,
      });
    }

    for (const required of requiredByStock.values()) {
      const stock = await tx.inventory.findUnique({
        where: {
          productId_locationId: {
            productId: required.productId,
            locationId: required.locationId,
          },
        },
      });

      if (!stock || stock.quantity - stock.reserved < required.quantity) {
        return {
          ok: false as const,
          status: 409 as const,
          error: `Not enough available stock for product ${required.productId}`,
        };
      }
    }

    for (const line of transfer.lines) {
      await tx.inventory.update({
        where: {
          productId_locationId: {
            productId: line.productId,
            locationId: line.locationId,
          },
        },
        data: { quantity: { decrement: line.sentQty } },
      });

      await tx.stockMovement.create({
        data: {
          productId: line.productId,
          locationId: line.locationId,
          quantityChange: -line.sentQty,
          type: 'PRINT_TRANSFER_OUT',
          note: `Printing transfer ${transfer.reference}`,
        },
      });
    }

    const updated = await tx.printingTransfer.update({
      where: { id: transferId },
      data: { status: 'SENT', sentAt: new Date() },
      include: { lines: { include: { product: true, location: true } } },
    });

    return { ok: true as const, transfer: updated };
  });

  if (!outcome.ok) {
    return response.status(outcome.status).json({ error: outcome.error });
  }

  response.json({ data: outcome.transfer });
});

printingTransfersRouter.post('/printing-transfers/:id/return', async (request, response) => {
  const transferId = Number(request.params.id);

  if (!Number.isInteger(transferId) || transferId < 1) {
    return response.status(400).json({ error: 'Transfer ID must be a positive number' });
  }

  const result = returnSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid return',
    });
  }

  const transfer = await prisma.printingTransfer.findUnique({
    where: { id: transferId },
    include: { lines: true },
  });

  if (!transfer) {
    return response.status(404).json({ error: 'Transfer not found' });
  }

  if (!['SENT', 'PARTIALLY_RETURNED'].includes(transfer.status)) {
    return response.status(409).json({ error: 'Transfer must be sent before items can be returned' });
  }

  if (new Set(result.data.lines.map(line => line.lineId)).size !== result.data.lines.length) {
    return response.status(400).json({ error: 'Include each transfer line only once' });
  }

  for (const returned of result.data.lines) {
    const line = transfer.lines.find(item => item.id === returned.lineId);

    if (!line) {
      return response.status(400).json({ error: `Line ${returned.lineId} is not on this transfer` });
    }

    if (returned.damagedQty > returned.returnedQty) {
      return response.status(400).json({ error: 'Damaged quantity cannot exceed returned quantity' });
    }

    if (line.returnedQty + returned.returnedQty > line.sentQty) {
      return response.status(409).json({ error: 'Returned quantity exceeds the amount sent' });
    }
  }

  const updatedTransfer = await prisma.$transaction(async tx => {
    for (const returned of result.data.lines) {
      const line = transfer.lines.find(item => item.id === returned.lineId)!;
      const goodQty = returned.returnedQty - returned.damagedQty;

      await tx.printingTransferLine.update({
        where: { id: line.id },
        data: {
          returnedQty: { increment: returned.returnedQty },
          damagedQty: { increment: returned.damagedQty },
        },
      });

      if (goodQty > 0) {
        await tx.inventory.upsert({
          where: {
            productId_locationId: {
              productId: line.productId,
              locationId: line.locationId,
            },
          },
          create: {
            productId: line.productId,
            locationId: line.locationId,
            quantity: goodQty,
          },
          update: { quantity: { increment: goodQty } },
        });

        await tx.stockMovement.create({
          data: {
            productId: line.productId,
            locationId: line.locationId,
            quantityChange: goodQty,
            type: 'PRINT_TRANSFER_RETURN',
            note: `Return from printing transfer ${transfer.reference}`,
          },
        });
      }

      if (returned.damagedQty > 0) {
        await tx.warehouseException.create({
          data: {
            type: 'PRINTING_DAMAGE',
            description: `${returned.damagedQty} damaged units returned from printing`,
            reference: transfer.reference,
          },
        });
      }
    }

    const lines = await tx.printingTransferLine.findMany({
      where: { transferId },
    });
    const complete = lines.every(line => line.returnedQty >= line.sentQty);

    return tx.printingTransfer.update({
      where: { id: transferId },
      data: {
        status: complete ? 'COMPLETED' : 'PARTIALLY_RETURNED',
        returnedAt: complete ? new Date() : null,
      },
      include: { lines: { include: { product: true, location: true } } },
    });
  });

  response.json({ data: updatedTransfer });
});