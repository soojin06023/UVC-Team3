import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Replace with the statuses / issue types from your design document
const statuses = ['Not received','Received', 'In production', 'Shipped', 'Delivered'];
const issueTypes = ['Damaged print', 'Broken machine', 'Understaffed', 'Strike'];

async function main() {
  console.log('Starting database seed...');

  // Clear in an order that respects the foreign keys (children first)
  await prisma.issue.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.orderDetail.deleteMany();
  await prisma.order.deleteMany();
  await prisma.issueType.deleteMany();
  await prisma.status.deleteMany();

  // Lookup tables
  await prisma.status.createMany({ data: statuses.map((name) => ({ name })) });
  await prisma.issueType.createMany({ data: issueTypes.map((name) => ({ name })) });

  const day = 24 * 60 * 60 * 1000;
  const inDays = (n: number) => new Date(Date.now() + n * day);

  // Order 1: shipped, with a shipment
  await prisma.order.create({
    data: {
      shipToName: 'Anna de Vries',
      shipToAddress: 'rozenlaan 21, Utrecht',
      deadline: inDays(3),
      status: { connect: { name: 'Shipped' } },
      details: {
        create: [
          { sku: 'MUG-001', picture: 'mug-001.png', quantity: 2, status: { connect: { name: 'Shipped' } } },
          { sku: 'TSHIRT-02', picture: 'tshirt-014.png', quantity: 1, status: { connect: { name: 'Shipped' } } },
        ],
      },
      shipment: {
        create: { shipmentDate: inDays(-1), returnAddress: 'PrintZ, wolweg 1, Middleburg' },
      },
    },
  });
  // Order 2: not printed yet
  await prisma.order.create({
    data: {
      shipToName: 'lona van de loon',
      shipToAddress: 'Jaarbeurs straat 10, Utrecht',
      deadline: inDays(3),
      status: { connect: { name: 'Received' } },
      details: {
        create: [
          { sku: 'MUG-002', picture: 'mug-0045.png', quantity: 1, status: { connect: { name: 'Received' } } },
          { sku: 'TSHIRT-06', picture: 'tshirt-014.png', quantity: 4, status: { connect: { name: 'Received' } } },
        ],
      },
      shipment: {
        create: { shipmentDate: inDays(2), returnAddress: 'PrintZ, wolweg 1, Middleburg' },
      },
    },
  });
console.log('Database seeded successfully.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
