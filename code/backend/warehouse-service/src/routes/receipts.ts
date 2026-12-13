import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

export const receiptsRouter = Router();

const receiptSchema = z.object({
  reference: z.string().trim().min(1),
  supplierId: z.number().int().positive().optional(),
  notes: z.string().optional(),
  lines: z.array(
    z.object({
      productId: z.number().int().positive(),
      expectedQty: z.number().int().positive(),
    }),
  ).min(1),
});

const receiveSchema = z.object({
  lines: z.array(
    z.object({
      lineId: z.number().int().positive(),
      locationId: z.number().int().positive(),
      receivedQty: z.number().int().nonnegative(),
      damagedQty: z.number().int().nonnegative().default(0),
      missingQty: z.number().int().nonnegative().default(0),
    }),
  ).min(1),
});

receiptsRouter.get('/receipts', async (_request, response) => {
  const receipts = await prisma.goodsReceipt.findMany({
    include: {
      supplier: true,
      lines: { include: { product: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  response.json({ data: receipts });
});

receiptsRouter.post('/receipts', async (request, response) => {
  const result = receiptSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid receipt',
    });
  }

  const existing = await prisma.goodsReceipt.findUnique({
    where: { reference: result.data.reference },
  });

  if (existing) {
    return response.status(409).json({ error: 'That receipt reference already exists' });
  }

  const receipt = await prisma.goodsReceipt.create({
    data: {
      reference: result.data.reference,
      supplierId: result.data.supplierId,
      notes: result.data.notes,
      lines: { create: result.data.lines },
    },
    include: {
      supplier: true,
      lines: { include: { product: true } },
    },
  });

  response.status(201).json({ data: receipt });
});

receiptsRouter.post('/receipts/:id/receive', async (request, response) => {
  const receiptId = Number(request.params.id);

  if (!Number.isInteger(receiptId) || receiptId < 1) {
    return response.status(400).json({ error: 'Receipt ID must be a positive number' });
  }

  const result = receiveSchema.safeParse(request.body);

  if (!result.success) {
    return response.status(400).json({
      error: result.error.issues[0]?.message ?? 'Invalid received quantities',
    });
  }

  const receipt = await prisma.goodsReceipt.findUnique({
    where: { id: receiptId },
    include: { lines: true },
  });

  if (!receipt) {
    return response.status(404).json({ error: 'Receipt not found' });
  }

  if (!['EXPECTED', 'PARTIAL'].includes(receipt.status)) {
    return response.status(409).json({ error: 'This receipt is already complete' });
  }

  if (new Set(result.data.lines.map(line => line.lineId)).size !== result.data.lines.length) {
    return response.status(400).json({ error: 'Include each receipt line only once' });
  }

  for (const received of result.data.lines) {
    const line = receipt.lines.find(item => item.id === received.lineId);

    if (!line) {
      return response.status(400).json({ error: `Line ${received.lineId} is not on this receipt` });
    }

    if (received.damagedQty > received.receivedQty) {
      return response.status(400).json({ error: 'Damaged quantity cannot exceed received quantity' });
    }

    if (line.receivedQty + line.missingQty + received.receivedQty + received.missingQty > line.expectedQty) {
      return response.status(409).json({ error: 'Received and missing quantities exceed the expected quantity' });
    }

    const location = await prisma.warehouseLocation.findUnique({
      where: { id: received.locationId },
    });

    if (!location) {
      return response.status(404).json({ error: `Location ${received.locationId} not found` });
    }

    if (line.locationId !== null && line.locationId !== received.locationId) {
      return response.status(409).json({ error: 'Receive this line into the same location each time' });
    }
  }

  const updatedReceipt = await prisma.$transaction(async tx => {
    for (const received of result.data.lines) {
      const line = receipt.lines.find(item => item.id === received.lineId)!;
      const acceptedQty = received.receivedQty - received.damagedQty;

      await tx.goodsReceiptLine.update({
        where: { id: line.id },
        data: {
          locationId: received.locationId,
          receivedQty: { increment: received.receivedQty },
          damagedQty: { increment: received.damagedQty },
          missingQty: { increment: received.missingQty },
        },
      });

      if (acceptedQty > 0) {
        await tx.inventory.upsert({
          where: {
            productId_locationId: {
              productId: line.productId,
              locationId: received.locationId,
            },
          },
          create: {
            productId: line.productId,
            locationId: received.locationId,
            quantity: acceptedQty,
          },
          update: { quantity: { increment: acceptedQty } },
        });

        await tx.stockMovement.create({
          data: {
            productId: line.productId,
            locationId: received.locationId,
            quantityChange: acceptedQty,
            type: 'RECEIPT',
            note: `Receipt ${receipt.reference}`,
          },
        });
      }
      if (received.damagedQty > 0) {
  await tx.warehouseException.create({
    data: {
      type: 'DAMAGED_GOODS',
      description: `${received.damagedQty} damaged units for product ${line.productId}`,
      reference: receipt.reference,
    },
  });
}

if (received.missingQty > 0) {
  await tx.warehouseException.create({
    data: {
      type: 'MISSING_GOODS',
      description: `${received.missingQty} missing units for product ${line.productId}`,
      reference: receipt.reference,
    },
  });
}
    }

    const updatedLines = await tx.goodsReceiptLine.findMany({
      where: { receiptId },
    });

    const complete = updatedLines.every(
      line => line.receivedQty + line.missingQty >= line.expectedQty,
    );

    return tx.goodsReceipt.update({
      where: { id: receiptId },
      data: {
        status: complete ? 'RECEIVED' : 'PARTIAL',
        receivedAt: complete ? new Date() : null,
      },
      include: {
        supplier: true,
        lines: { include: { product: true, location: true } },
      },
    });
  });

  response.json({ data: updatedReceipt });
});