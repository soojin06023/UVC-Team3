import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../middleware/errorHandling.js';
import { canMarkReady, isProcessingDelayed, nextWorkingDay } from '../domain/orderRules.js';
import {
  canCollect,
  demoOrderPrefix,
  isDemoOrder,
  planPreparation,
  type DemoScenario,
} from '../domain/lifecycleRules.js';
import { SupplierOrderService } from './SupplierOrderService.js';

const relations = {
  lines: { orderBy: { id: 'asc' } },
  exceptions: { where: { resolvedAt: null } },
  shipment: true,
} as const;
type Tx = Prisma.TransactionClient;
const orders = new SupplierOrderService();
function conflict(message: string): never {
  throw new HttpError(409, 'INVALID_TRANSITION', message);
}
async function load(tx: Tx, id: string) {
  const order = await tx.supplierOrder.findUnique({ where: { id }, include: relations });
  if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
  return order;
}
function requireDemoOrder(id: string) {
  if (!isDemoOrder(id))
    throw new HttpError(403, 'DEMO_ONLY', 'Only designated sample orders may be simulated');
}
async function ready(tx: Tx, id: string, now: Date) {
  const order = await load(tx, id);
  if (order.status !== 'PROCESSING' || !canMarkReady(order.lines, order.exceptions.length))
    conflict('All SKU quantities must be prepared and all exceptions resolved');
  await tx.supplierOrder.update({
    where: { id },
    data: {
      status: 'READY_FOR_PICKUP',
      processingCompletedAt: now,
      updatedAt: now,
      shipment: {
        create: { id: `NG-${id}`, deliveryReference: `DEL-${id}`, pickupStatus: 'REQUESTED' },
      },
    },
  });
}
const descriptions = {
  QUANTITY_SHORTAGE: 'Insufficient stock for the requested quantity.',
  WRONG_SKU: 'Incorrect SKU picked; replacement required.',
  QUALITY_ISSUE: 'Items failed quality inspection; replacement required.',
};

export class LifecycleService {
  async createDemo(scenario: DemoScenario) {
    const id = `${demoOrderPrefix}${scenario}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date();
    // Only the delay demonstration uses a deliberately historical processing start.
    const start = scenario === 'PROCESSING_DELAY' ? new Date(now.getTime() - 7 * 86400000) : null;
    await prisma.supplierOrder.create({
      data: {
        id,
        status: start ? 'PROCESSING' : 'RECEIVED',
        receivedAt: start ?? now,
        processingStartedAt: start,
        expectedReadyAt: start ? nextWorkingDay(start) : null,
        lines: {
          create: [
            { sku: 'MUG-WHITE', orderedQuantity: 100 },
            { sku: 'FRAME-WOOD', orderedQuantity: 50 },
          ],
        },
      },
    });
    if (start) await this.detectDelay(id, now);
    return orders.get(id);
  }

  async detectDelay(id: string, now = new Date()) {
    await prisma.$transaction(async (tx) => {
      const order = await load(tx, id);
      if (
        order.status !== 'PROCESSING' ||
        !isProcessingDelayed(order.processingStartedAt, null, now) ||
        order.exceptions.some((e) => e.type === 'PROCESSING_DELAY')
      )
        return;
      await tx.supplierException.create({
        data: {
          supplierOrderId: id,
          type: 'PROCESSING_DELAY',
          description: 'Processing exceeded one working day after the actual processing start.',
          createdAt: now,
        },
      });
      await tx.supplierOrder.update({ where: { id }, data: { updatedAt: now } });
    });
  }

  async advance(id: string) {
    requireDemoOrder(id);
    await prisma.$transaction(async (tx) => {
      const order = await load(tx, id);
      const now = new Date();
      if (order.exceptions.length) conflict('Resolve the active exceptions before continuing');
      if (order.status === 'RECEIVED') {
        await tx.supplierOrder.update({
          where: { id },
          data: {
            status: 'PROCESSING',
            processingStartedAt: now,
            expectedReadyAt: nextWorkingDay(now),
            updatedAt: now,
          },
        });
      } else if (order.status === 'PROCESSING') {
        if (isProcessingDelayed(order.processingStartedAt, null, now))
          conflict('Processing is overdue; wait for delay detection and resolve the exception');
        const scenario = (
          id.startsWith(demoOrderPrefix) ? id.slice(demoOrderPrefix.length).split('-')[0] : 'NORMAL'
        ) as DemoScenario;
        for (const [index, line] of order.lines.entries()) {
          const plan = planPreparation(scenario, line.orderedQuantity, index);
          await tx.supplierOrderLine.update({
            where: { id: line.id },
            data: { preparedQuantity: plan.preparedQuantity },
          });
          if (plan.type)
            await tx.supplierException.create({
              data: {
                supplierOrderId: id,
                orderLineId: line.id,
                type: plan.type,
                description: descriptions[plan.type],
                createdAt: now,
              },
            });
        }
        const updated = await load(tx, id);
        if (canMarkReady(updated.lines, updated.exceptions.length)) await ready(tx, id, now);
        else await tx.supplierOrder.update({ where: { id }, data: { updatedAt: now } });
      } else
        conflict('Use the explicit pickup confirmation and collection simulation for ready orders');
    });
    return orders.get(id);
  }

  async recover(id: string) {
    requireDemoOrder(id);
    await prisma.$transaction(async (tx) => {
      const order = await load(tx, id);
      if (order.status !== 'PROCESSING' || !order.exceptions.length)
        conflict('Recovery requires a processing order with an active exception');
      const now = new Date();
      // Simulated replacement/replenishment completes the order, then resolves its exceptions.
      for (const line of order.lines)
        await tx.supplierOrderLine.update({
          where: { id: line.id },
          data: { preparedQuantity: line.orderedQuantity },
        });
      await tx.supplierException.updateMany({
        where: { supplierOrderId: id, resolvedAt: null },
        data: { resolvedAt: now },
      });
      await ready(tx, id, now);
    });
    return orders.get(id);
  }

  async confirmPickup(id: string, trackingNumber: string) {
    requireDemoOrder(id);
    await prisma.$transaction(async (tx) => {
      const order = await load(tx, id);
      if (
        order.status !== 'READY_FOR_PICKUP' ||
        order.shipment?.pickupStatus !== 'REQUESTED' ||
        !canMarkReady(order.lines, order.exceptions.length)
      )
        conflict('Pickup requires a complete ready order with a pending request');
      await tx.supplierShipment.update({
        where: { supplierOrderId: id },
        data: { pickupStatus: 'CONFIRMED', trackingNumber },
      });
      await tx.supplierOrder.update({ where: { id }, data: { updatedAt: new Date() } });
    });
    return orders.get(id);
  }

  async collect(id: string) {
    requireDemoOrder(id);
    await prisma.$transaction(async (tx) => {
      const order = await load(tx, id);
      if (
        !canCollect(
          order.status,
          order.shipment?.pickupStatus,
          order.lines,
          order.exceptions.length,
        )
      )
        conflict('Collection requires a confirmed pickup and complete preparation');
      const now = new Date();
      await tx.supplierShipment.update({
        where: { supplierOrderId: id },
        data: { pickupStatus: 'COLLECTED', collectedAt: now },
      });
      await tx.supplierOrder.update({
        where: { id },
        data: { status: 'HANDED_OVER_TO_DHL', updatedAt: now },
      });
    });
    return orders.get(id);
  }
}
