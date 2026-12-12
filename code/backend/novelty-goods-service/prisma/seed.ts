import { prisma } from '../src/lib/prisma.js';
import type { SupplierOrderStatus, ExceptionType } from '../src/generated/prisma/enums.js';
import { nextWorkingDay } from '../src/domain/orderRules.js';

const now = Date.now();
const hoursAgo = (hours: number) => new Date(now - hours * 3600000);
type SeedOrder = {
  id: string;
  status: SupplierOrderStatus;
  age: number;
  lines: [string, number, number][];
  exceptions?: { type: ExceptionType; description: string; line?: number; resolved?: boolean }[];
};
const orders: SeedOrder[] = [
  {
    id: 'SUP-0101',
    status: 'HANDED_OVER_TO_DHL',
    age: 48,
    lines: [
      ['MUG-WHITE', 100, 100],
      ['FRAME-WOOD', 40, 40],
    ],
  },
  { id: 'SUP-0102', status: 'HANDED_OVER_TO_DHL', age: 36, lines: [['PLUSH-TEDDY', 80, 80]] },
  {
    id: 'SUP-0103',
    status: 'RECEIVED',
    age: 2,
    lines: [
      ['MUG-WHITE', 120, 0],
      ['TSHIRT-M', 50, 0],
    ],
  },
  {
    id: 'SUP-0104',
    status: 'PROCESSING',
    age: 8,
    lines: [
      ['FRAME-WOOD', 60, 35],
      ['MUG-WHITE', 100, 100],
    ],
  },
  {
    id: 'SUP-0105',
    status: 'PROCESSING',
    age: 12,
    lines: [
      ['MUG-WHITE', 100, 80],
      ['TSHIRT-M', 50, 50],
    ],
    exceptions: [
      {
        type: 'QUANTITY_SHORTAGE',
        description: '20 white mugs are unavailable. Awaiting replenishment.',
        line: 0,
      },
    ],
  },
  {
    id: 'SUP-0106',
    status: 'PROCESSING',
    age: 10,
    lines: [['PLUSH-TEDDY', 80, 50]],
    exceptions: [
      {
        type: 'WRONG_SKU',
        description: '30 plush toys were picked from the wrong SKU bin.',
        line: 0,
      },
    ],
  },
  {
    id: 'SUP-0107',
    status: 'PROCESSING',
    age: 9,
    lines: [
      ['FRAME-WOOD', 60, 45],
      ['MUG-WHITE', 40, 30],
    ],
    exceptions: [
      { type: 'QUALITY_ISSUE', description: '15 frames failed quality inspection.', line: 0 },
      { type: 'QUANTITY_SHORTAGE', description: '10 mugs unavailable.', line: 1 },
    ],
  },
  {
    id: 'SUP-0108',
    status: 'PROCESSING',
    age: 120,
    lines: [['TSHIRT-M', 200, 80]],
    exceptions: [
      {
        type: 'PROCESSING_DELAY',
        description: 'Warehouse fire interrupted processing beyond one working day.',
      },
    ],
  },
  {
    id: 'SUP-0109',
    status: 'READY_FOR_PICKUP',
    age: 6,
    lines: [
      ['MUG-WHITE', 100, 100],
      ['PLUSH-TEDDY', 20, 20],
    ],
    exceptions: [
      {
        type: 'QUALITY_ISSUE',
        description: 'Defective items replaced before pickup.',
        line: 0,
        resolved: true,
      },
    ],
  },
];

async function main() {
  await prisma.$transaction(async (tx) => {
    // Reset demo records only, not orders submitted by other services.
    const ids = orders.map((order) => order.id);
    // Explicit local demo cleanup, never part of ordinary seeding.
    if (process.env.NOVELTY_RESET_TEST_ORDERS === 'true') {
      const testOrders = await tx.supplierOrder.findMany({
        where: { id: { startsWith: 'SUP-CI-' } },
        select: { id: true, lines: { select: { sku: true, orderedQuantity: true } } },
      });
      const testIds = testOrders
        .filter(
          (order) =>
            /^SUP-CI-[0-9A-F]{8}$/.test(order.id) &&
            order.lines.length === 2 &&
            order.lines.some((line) => line.sku === 'MUG-WHITE' && line.orderedQuantity === 10) &&
            order.lines.some((line) => line.sku === 'FRAME-WOOD' && line.orderedQuantity === 5),
        )
        .map((order) => order.id);
      ids.push(...testIds);
      console.log(`Removing ${testIds.length} local smoke-test orders.`);
    }
    await tx.supplierException.deleteMany({ where: { supplierOrderId: { in: ids } } });
    await tx.supplierOrder.deleteMany({ where: { id: { in: ids } } });
    for (const sample of orders) {
      const receivedAt = hoursAgo(sample.age);
      const processingStartedAt = sample.status === 'RECEIVED' ? null : hoursAgo(sample.age - 1);
      const complete =
        sample.status === 'READY_FOR_PICKUP' || sample.status === 'HANDED_OVER_TO_DHL';
      const processingCompletedAt = complete ? hoursAgo(sample.age - 3) : null;
      const collected = sample.status === 'HANDED_OVER_TO_DHL';
      const collectedAt = collected ? hoursAgo(sample.age - 4) : null;
      const updatedAt =
        collectedAt ??
        processingCompletedAt ??
        (sample.status === 'RECEIVED' ? receivedAt : hoursAgo(Math.min(sample.age - 1, 2)));
      const expectedReadyAt = processingStartedAt ? nextWorkingDay(processingStartedAt) : null;
      const order = await tx.supplierOrder.create({
        data: {
          id: sample.id,
          status: sample.status,
          receivedAt,
          processingStartedAt,
          processingCompletedAt,
          expectedReadyAt,
          updatedAt,
        },
      });
      const lineIds: number[] = [];
      for (const [sku, orderedQuantity, preparedQuantity] of sample.lines) {
        const line = await tx.supplierOrderLine.create({
          data: { supplierOrderId: order.id, sku, orderedQuantity, preparedQuantity },
        });
        lineIds.push(line.id);
      }
      for (const exception of sample.exceptions ?? []) {
        await tx.supplierException.create({
          data: {
            supplierOrderId: order.id,
            orderLineId: exception.line === undefined ? null : lineIds[exception.line],
            type: exception.type,
            description: exception.description,
            createdAt:
              exception.type === 'PROCESSING_DELAY' && expectedReadyAt
                ? new Date(expectedReadyAt.getTime() + 1000)
                : hoursAgo(sample.age - 2),
            resolvedAt: exception.resolved ? processingCompletedAt : null,
          },
        });
      }
      if (complete) {
        await tx.supplierShipment.create({
          data: {
            id: `NG-${order.id}`,
            supplierOrderId: order.id,
            deliveryReference: `DEL-${order.id}`,
            pickupStatus: collected ? 'COLLECTED' : 'REQUESTED',
            trackingNumber: collected ? `DEMO-DHL-${order.id}` : null,
            collectedAt,
          },
        });
      }
    }
  });
  console.log(`Seeded ${orders.length} demo supplier orders.`);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
