import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/warehouse.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Demo stock for the warehouse in Middelburg. SKUs match the webshop catalogue,
// so webshop orders can be picked here. Running the seed resets ALL warehouse data.
const products: [sku: string, name: string, stock: number, reorderLevel: number][] = [
  ['MUG-CUSTOM-WHT', 'Custom mug (white blank)', 120, 30],
  ['FRAME-CUSTOM-WOOD', 'Custom photo frame (wood blank)', 40, 10],
  ['PLUSH-CUSTOM-TEDDY', 'Custom plush teddy (blank)', 30, 10],
  ['SHIRT-CUSTOM-M-WHT', 'Custom T-shirt M (white blank)', 25, 10],
  ['SHIRT-CUSTOM-L-WHT', 'Custom T-shirt L (white blank)', 18, 10],
  ['CUSHION-CUSTOM-WHT', 'Custom cushion (white blank)', 20, 8],
  ['MUG-ARTPRINT', 'Art print mug', 12, 5],
  ['CHOC-BOX-16', 'Chocolate box', 25, 10],
  ['PLUSH-GIRAFFE', 'Giraffe plush', 0, 5],
  ['MUG-XMAS-RED', 'Christmas mug', 4, 10],
  ['CHOC-XMAS-BOX', 'Christmas chocolates', 30, 10],
  ['PLUSH-XMAS-TEDDY', 'Christmas teddy', 15, 5],
];

async function main() {
  console.log('Resetting warehouse demo data...');
  await prisma.pickingRecord.deleteMany();
  await prisma.orderReservation.deleteMany();
  await prisma.orderLine.deleteMany();
  await prisma.warehouseOrder.deleteMany();
  await prisma.printingTransferLine.deleteMany();
  await prisma.printingTransfer.deleteMany();
  await prisma.goodsReceiptLine.deleteMany();
  await prisma.goodsReceipt.deleteMany();
  await prisma.warehouseException.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.warehouseLocation.deleteMany();
  await prisma.product.deleteMany();

  const shelfA = await prisma.warehouseLocation.create({ data: { code: 'A-01', name: 'Shelf A-01 (blanks)' } });
  const shelfB = await prisma.warehouseLocation.create({ data: { code: 'B-01', name: 'Shelf B-01 (ready-made)' } });
  await prisma.warehouseLocation.create({ data: { code: 'IN-01', name: 'Goods-in bay' } });
  await prisma.supplier.create({ data: { name: 'Novelty Goods Inc.', email: 'orders@noveltygoods.hk', phone: '+852 2345 6789' } });

  for (const [sku, name, stock, reorderLevel] of products) {
    const location = sku.includes('CUSTOM') ? shelfA : shelfB;
    const product = await prisma.product.create({ data: { sku, name, reorderLevel } });
    if (stock > 0) {
      await prisma.inventory.create({ data: { productId: product.id, locationId: location.id, quantity: stock } });
      await prisma.stockMovement.create({
        data: { productId: product.id, locationId: location.id, quantityChange: stock, type: 'OPENING_STOCK', note: 'Demo opening stock' },
      });
    }
  }
  console.log(`Seeded ${products.length} products on 3 locations and supplier Novelty Goods Inc.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
