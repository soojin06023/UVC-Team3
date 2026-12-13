import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const exceptionsRouter = Router();

exceptionsRouter.get('/exceptions', async (request, response) => {
  const status =
    typeof request.query.status === 'string'
      ? request.query.status
      : undefined;

  const exceptions = await prisma.warehouseException.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: 'desc' },
  });

  response.json({ data: exceptions });
});

exceptionsRouter.post('/exceptions/:id/resolve', async (request, response) => {
  const id = Number(request.params.id);

  if (!Number.isInteger(id) || id < 1) {
    return response.status(400).json({ error: 'Exception ID must be a positive number' });
  }

  const exception = await prisma.warehouseException.findUnique({ where: { id } });

  if (!exception) {
    return response.status(404).json({ error: 'Exception not found' });
  }

  const updated = await prisma.warehouseException.update({
    where: { id },
    data: { status: 'RESOLVED', resolvedAt: new Date() },
  });

  response.json({ data: updated });
});