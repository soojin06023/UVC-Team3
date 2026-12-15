import { prisma } from '../src/lib/prisma.js';

// Integrated orders originate from Warehouse. Do not generate standalone fixtures here.
async function main() {
  if (process.env.NOVELTY_RESET_TEST_ORDERS !== 'true') {
    console.log('No standalone supplier fixtures seeded. Existing orders preserved.');
    return;
  }
  await prisma.$transaction(async tx => {
    const testOrders = await tx.supplierOrder.findMany({
      where: { id: { startsWith: 'SUP-CI-' } },
      select: { id: true, lines: { select: { sku: true, orderedQuantity: true } } },
    });
    const ids = testOrders.filter(order => /^SUP-CI-[0-9A-F]{8}$/.test(order.id) &&
      order.lines.length === 2 &&
      order.lines.some(line => line.sku === 'MUG-WHITE' && line.orderedQuantity === 10) &&
      order.lines.some(line => line.sku === 'FRAME-WOOD' && line.orderedQuantity === 5)
    ).map(order => order.id);
    await tx.supplierException.deleteMany({ where: { supplierOrderId: { in: ids } } });
    await tx.supplierOrder.deleteMany({ where: { id: { in: ids } } });
    console.log(`Removed ${ids.length} explicitly selected local smoke-test orders.`);
  });
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
