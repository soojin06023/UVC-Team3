import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../middleware/errorHandling.js';
import { nextWorkingDay, isProcessingDelayed, canMarkReady } from '../domain/orderRules.js';
import { isDemoOrder } from '../domain/lifecycleRules.js';
import { type SimulationPlan, SimulationRuleError } from '../domain/simulationRules.js';
import { SupplierOrderService } from './SupplierOrderService.js';

const orders = new SupplierOrderService();
const include = { lines: true, exceptions: { where: { resolvedAt: null } } } as const;
type CurrentOrder = Prisma.SupplierOrderGetPayload<{ include: typeof include }>;

export const preparationSchema = z
  .object({
    lines: z.array(z.object({
      sku: z.string().trim().min(1).max(80),
      preparedQuantity: z.number().int().min(0).max(1000000),
    }).strict()).min(1).max(200),
    exceptions: z.array(z.object({
      sku: z.string().trim().min(1).max(80),
      type: z.enum(['QUANTITY_SHORTAGE', 'WRONG_SKU', 'QUALITY_ISSUE']),
      description: z.string().trim().min(1).max(500),
      affectedQuantity: z.number().int().positive().max(1000000).nullable().optional(),
    }).strict()).max(600),
  }).strict();
type Preparation = z.infer<typeof preparationSchema>;

function conflict(message: string): never {
  throw new HttpError(409, 'INVALID_TRANSITION', message);
}

function validateSnapshot(order: CurrentOrder, input: Preparation) {
  const quantities = new Map(input.lines.map((line) => [line.sku, line.preparedQuantity]));
  if (
    input.lines.length !== order.lines.length ||
    quantities.size !== order.lines.length ||
    order.lines.some((line) => !quantities.has(line.sku) || quantities.get(line.sku)! > line.orderedQuantity)
  ) {
    throw new HttpError(400, 'INVALID_QUANTITIES', 'Supply exactly one valid quantity for every ordered SKU');
  }
  const ids = new Map(order.lines.map((line) => [line.sku, line.id]));
  const unique = new Set(input.exceptions.map((exception) => `${exception.sku}:${exception.type}`));
  if (
    unique.size !== input.exceptions.length ||
    input.exceptions.some((exception) => !ids.has(exception.sku))
  ) {
    throw new HttpError(400, 'INVALID_EXCEPTIONS', 'Exceptions must refer to distinct type/SKU pairs in this order');
  }
  for (const item of input.exceptions) {
    const line = order.lines.find((candidate) => candidate.sku === item.sku)!;
    if (
      item.affectedQuantity != null &&
      item.affectedQuantity > line.orderedQuantity - quantities.get(item.sku)!
    ) {
      throw new HttpError(400, 'INVALID_AFFECTED_QUANTITY', 'Affected quantity cannot exceed outstanding units of its SKU');
    }
  }
  return { quantities, ids };
}

export class PreparationService {
  async start(id: string) {
    if (isDemoOrder(id)) {
      conflict('Standalone example orders are read-only in the integrated stack. Create a regular order through Warehouse.');
    }
    await prisma.$transaction(async (tx) => {
      const order = await tx.supplierOrder.findUnique({ where: { id } });
      if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
      if (order.status === 'PROCESSING') return;
      if (order.status !== 'RECEIVED') conflict('Only received orders can start preparation');
      const now = new Date();
      await tx.supplierOrder.update({
        where: { id },
        data: {
          status: 'PROCESSING',
          processingStartedAt: now,
          expectedReadyAt: nextWorkingDay(now),
          updatedAt: now,
        },
      });
    });
    return orders.get(id);
  }

  async prepare(id: string, input: Preparation) {
    return this.updateFromCurrent(id, () => ({ input }));
  }

  /** Calculate the change inside the same transaction that applies it.
   * Simulation never performs a stale GET/replace cycle or bypasses normal readiness rules.
   */
  async updateFromCurrent(id: string, build: (order: CurrentOrder) => SimulationPlan) {
    if (isDemoOrder(id)) {
      conflict('Standalone example orders are read-only in the integrated stack. Create a regular order through Warehouse.');
    }
    await prisma.$transaction(async (tx) => {
      const order = await tx.supplierOrder.findUnique({ where: { id }, include });
      if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
      let plan: SimulationPlan;
      try {
        plan = build(order);
      } catch (error) {
        if (error instanceof SimulationRuleError) throw new HttpError(error.status, error.code, error.message);
        throw error;
      }
      const input = preparationSchema.parse(plan.input);
      const { quantities, ids } = validateSnapshot(order, input);
      const quantitiesChanged = order.lines.some((line) => quantities.get(line.sku) !== line.preparedQuantity);
      if (order.status !== 'PROCESSING') {
        const identicalCompletedSnapshot =
          (order.status === 'READY_FOR_PICKUP' || order.status === 'HANDED_OVER_TO_DHL') &&
          !quantitiesChanged &&
          input.exceptions.length === 0 &&
          order.exceptions.length === 0 &&
          !plan.simulatedDelay;
        if (identicalCompletedSnapshot) return;
        conflict('Only processing orders can receive preparation updates');
      }
      const now = new Date();
      const skuExceptions = order.exceptions.filter((exception) => exception.type !== 'PROCESSING_DELAY');
      let changed = quantitiesChanged;
      for (const line of order.lines) {
        const preparedQuantity = quantities.get(line.sku)!;
        if (preparedQuantity !== line.preparedQuantity) {
          await tx.supplierOrderLine.update({ where: { id: line.id }, data: { preparedQuantity } });
        }
      }
      // A full snapshot replaces active SKU exceptions, without deleting their history.
      for (const exception of skuExceptions) {
        if (!input.exceptions.some((item) => ids.get(item.sku) === exception.orderLineId && item.type === exception.type)) {
          await tx.supplierException.update({ where: { id: exception.id }, data: { resolvedAt: now } });
          changed = true;
        }
      }
      for (const item of input.exceptions) {
        const existing = skuExceptions.find((exception) => exception.orderLineId === ids.get(item.sku) && exception.type === item.type);
        const affectedQuantity = item.affectedQuantity ?? null;
        if (!existing) {
          await tx.supplierException.create({
            data: {
              supplierOrderId: id,
              orderLineId: ids.get(item.sku)!,
              type: item.type,
              description: item.description,
              affectedQuantity,
              createdAt: now,
            },
          });
          changed = true;
        } else if (existing.description !== item.description || existing.affectedQuantity !== affectedQuantity) {
          await tx.supplierException.update({ where: { id: existing.id }, data: { description: item.description, affectedQuantity } });
          changed = true;
        }
      }
      const complete = canMarkReady(order.lines.map((line) => ({
        ...line,
        preparedQuantity: quantities.get(line.sku)!,
      })), input.exceptions.length);
      const actualDelay = isProcessingDelayed(order.processingStartedAt, null, now);
      const newlyDelayed = (actualDelay || plan.simulatedDelay) &&
        !order.exceptions.some((exception) => exception.type === 'PROCESSING_DELAY');
      if (newlyDelayed) {
        await tx.supplierException.create({
          data: {
            supplierOrderId: id,
            type: 'PROCESSING_DELAY',
            description: actualDelay
              ? 'Processing exceeded one working day after the actual processing start.'
              : 'Simulated processing delay for the integrated demonstration; actual timestamps are unchanged.',
            createdAt: now,
            resolvedAt: complete ? now : null,
          },
        });
        changed = true;
      }
      if (complete) {
        await tx.supplierException.updateMany({
          where: { supplierOrderId: id, type: 'PROCESSING_DELAY', resolvedAt: null }, data: { resolvedAt: now },
        });
        await tx.supplierOrder.update({
          where: { id },
          data: {
            status: 'READY_FOR_PICKUP',
            processingCompletedAt: now,
            updatedAt: now,
            shipment: { create: { id: `NG-${id}`, deliveryReference: `DEL-${id}`, pickupStatus: 'REQUESTED' } },
          },
        });
      } else if (changed) {
        await tx.supplierOrder.update({ where: { id }, data: { updatedAt: now } });
      }
    });
    return orders.get(id);
  }
}
