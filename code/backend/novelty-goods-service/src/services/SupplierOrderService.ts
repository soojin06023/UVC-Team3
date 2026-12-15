import { prisma } from '../lib/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';
import { exceptionImpact, outstandingQuantity } from '../domain/orderRules.js';
import { isDemoOrder } from '../domain/lifecycleRules.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateOrder, OrderQuery } from '../validation/schemas.js';

const include = {
  lines: { orderBy: { id: 'asc' } },
  exceptions: { orderBy: { createdAt: 'desc' } },
  shipment: true,
} as const;
type Order = Prisma.SupplierOrderGetPayload<{ include: typeof include }>;

function toDto(order: Order) {
  const lines = order.lines.map((line) => ({ ...line, outstandingQuantity: outstandingQuantity(line) }));
  const exceptions = order.exceptions.map((exception) => ({
    ...exception,
    active: exception.resolvedAt === null,
    impact: exceptionImpact(exception.type),
    sku: lines.find((line) => line.id === exception.orderLineId)?.sku ?? null,
  }));
  const orderedQuantity = lines.reduce((total, line) => total + line.orderedQuantity, 0);
  const preparedQuantity = lines.reduce((total, line) => total + line.preparedQuantity, 0);
  const demoOnly = isDemoOrder(order.id);
  return {
    ...order,
    lines,
    exceptions,
    orderedQuantity,
    preparedQuantity,
    demoOnly,
    simulationEnabled: !demoOnly && process.env.SIMULATION_MODE === 'true',
    outstandingQuantity: orderedQuantity - preparedQuantity,
    preparationPercentage: orderedQuantity ? Math.round(preparedQuantity / orderedQuantity * 100) : 0,
    activeExceptionCount: exceptions.filter((exception) => exception.active).length,
    completeHandover: order.status === 'HANDED_OVER_TO_DHL' && order.shipment?.pickupStatus === 'COLLECTED',
  };
}

export class SupplierOrderService {
  async list(query: OrderQuery) {
    const where: Prisma.SupplierOrderWhereInput = {};
    const conditions: Prisma.SupplierOrderWhereInput[] = [];
    if (query.scope === 'active') conditions.push({ status: { not: 'HANDED_OVER_TO_DHL' } });
    if (query.scope === 'history') conditions.push({ status: 'HANDED_OVER_TO_DHL' });
    if (query.status) conditions.push({ status: query.status });
    if (query.exception) conditions.push({ exceptions: { some: { type: query.exception, resolvedAt: null } } });
    if (query.hasException === 'true') conditions.push({ exceptions: { some: { resolvedAt: null } } });
    if (query.hasException === 'false') conditions.push({ exceptions: { none: { resolvedAt: null } } });
    if (conditions.length) where.AND = conditions;
    const orders = (await prisma.supplierOrder.findMany({ where, include })).map(toDto);
    const q = query.q?.toLowerCase();
    return orders
      .filter((order) =>
        !q ||
        order.id.toLowerCase().includes(q) ||
        order.lines.some((line) => line.sku.toLowerCase().includes(q)),
      )
      .sort((a, b) =>
        Number(b.activeExceptionCount > 0) - Number(a.activeExceptionCount > 0) ||
        b.updatedAt.getTime() - a.updatedAt.getTime() ||
        a.id.localeCompare(b.id),
      );
  }

  async get(id: string) {
    const order = await prisma.supplierOrder.findUnique({ where: { id }, include });
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
    return toDto(order);
  }

  async create(input: CreateOrder) {
    if (isDemoOrder(input.id)) {
      throw new HttpError(400, 'RESERVED_ID', 'This order identifier is reserved for demo data');
    }
    const now = new Date();
    if (input.expectedReadyAt && new Date(input.expectedReadyAt) < now) {
      throw new HttpError(400, 'INVALID_READY_DATE', 'Expected ready date cannot be before receipt');
    }
    const order = await prisma.supplierOrder.create({
      data: {
        id: input.id,
        receivedAt: now,
        expectedReadyAt: input.expectedReadyAt ? new Date(input.expectedReadyAt) : null,
        lines: { create: input.lines },
      },
      include,
    });
    return toDto(order);
  }
}
