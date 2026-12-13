import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Demo data for the sprint demo. Running the seed resets ALL DHL data to this starting point,
// so the demo can be replayed: advance shipments in the UI, then reseed.

const parties = [
  { id: 1, name: 'Novelty Goods Ltd.', role: 'supplier', address: 'Kwun Tong Road 88, Hong Kong', country: 'HK', contactPhone: '+852 2345 6789' },
  { id: 2, name: 'Gifts-4-U Warehouse', role: 'warehouse', address: 'Havenweg 12, Vlissingen', country: 'NL', contactPhone: '+31 118 123 456' },
  { id: 3, name: 'PRINTZ', role: 'printz', address: 'Edisonweg 4, Middelburg', country: 'NL', contactPhone: '+31 118 654 321' },
  { id: 4, name: 'J. de Vries', role: 'customer', address: 'Lange Delft 21, Middelburg', country: 'NL', contactPhone: null },
  { id: 5, name: 'S. Jansen', role: 'customer', address: 'Oudegracht 140, Utrecht', country: 'NL', contactPhone: null },
  { id: 6, name: 'Bakker Kantoorartikelen B.V.', role: 'customer', address: 'Coolsingel 50, Rotterdam', country: 'NL', contactPhone: '+31 10 222 3344' },
  { id: 7, name: 'Shenzhen Print Supplies Co.', role: 'supplier', address: 'Nanshan District 17, Shenzhen', country: 'CN', contactPhone: '+86 755 8888 1234' },
  { id: 8, name: 'M. Peeters', role: 'customer', address: 'Meir 12, Antwerpen', country: 'BE', contactPhone: null },
];

type Step = { status: string; location: string; hoursAgo: number; note?: string };

const H = 60 * 60 * 1000;
const at = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * H);

const shipments: {
  shipmentNo: string; scope: string; senderId: number; receiverId: number; sourceOrderNo: string;
  priority: string; dims: [number, number, number, number]; pickupIn: number; etaIn: number;
  lines: [string, number][]; steps: Step[];
}[] = [
  // ---- International ----
  { shipmentNo: 'DHL-I-0001', scope: 'international', senderId: 1, receiverId: 2, sourceOrderNo: 'SUP-0101', priority: 'B2B',
    dims: [120, 80, 100, 240], pickupIn: -240, etaIn: 72, lines: [['MUG-RED', 200], ['KEYCHAIN-NL', 500]],
    steps: [
      { status: 'BOOKED', location: 'Hong Kong', hoursAgo: 260 },
      { status: 'PICKED_UP', location: 'Hong Kong', hoursAgo: 240 },
      { status: 'IN_TRANSIT', location: 'Hong Kong International Airport', hoursAgo: 220 },
    ] },
  { shipmentNo: 'DHL-I-0002', scope: 'international', senderId: 1, receiverId: 2, sourceOrderNo: 'SUP-0102', priority: 'B2B',
    dims: [100, 60, 80, 150], pickupIn: -300, etaIn: 24, lines: [['TSHIRT-WHITE-M', 300]],
    steps: [
      { status: 'BOOKED', location: 'Hong Kong', hoursAgo: 320 },
      { status: 'PICKED_UP', location: 'Hong Kong', hoursAgo: 300 },
      { status: 'IN_TRANSIT', location: 'Leipzig hub', hoursAgo: 60 },
      { status: 'HELD_AT_CUSTOMS', location: 'Schiphol customs', hoursAgo: 20, note: 'Missing commercial invoice' },
    ] },
  { shipmentNo: 'DHL-I-0003', scope: 'international', senderId: 7, receiverId: 3, sourceOrderNo: 'PRZ-0031', priority: 'B2B',
    dims: [60, 40, 40, 35], pickupIn: 12, etaIn: 300, lines: [['INK-CMYK-SET', 40], ['TRANSFER-PAPER-A4', 20]],
    steps: [{ status: 'BOOKED', location: 'Shenzhen', hoursAgo: 2 }] },
  { shipmentNo: 'DHL-I-0004', scope: 'international', senderId: 1, receiverId: 2, sourceOrderNo: 'SUP-0099', priority: 'B2B',
    dims: [120, 80, 120, 310], pickupIn: -400, etaIn: -10, lines: [['POSTER-A2', 1000]],
    steps: [
      { status: 'BOOKED', location: 'Hong Kong', hoursAgo: 420 },
      { status: 'PICKED_UP', location: 'Hong Kong', hoursAgo: 400 },
      { status: 'IN_TRANSIT', location: 'Leipzig hub', hoursAgo: 100 },
      { status: 'OUT_FOR_DELIVERY', location: 'Vlissingen', hoursAgo: 16 },
      { status: 'DELIVERED', location: 'Vlissingen', hoursAgo: 12, note: 'Signed by warehouse' },
    ] },
  { shipmentNo: 'DHL-I-0005', scope: 'international', senderId: 2, receiverId: 8, sourceOrderNo: 'WH-0412', priority: 'B2C',
    dims: [30, 20, 15, 1.2], pickupIn: -20, etaIn: 30, lines: [['MUG-RED', 2]],
    steps: [
      { status: 'BOOKED', location: 'Vlissingen', hoursAgo: 26 },
      { status: 'PICKED_UP', location: 'Vlissingen', hoursAgo: 20 },
    ] },

  // ---- Local (Netherlands) ----
  { shipmentNo: 'DHL-L-0001', scope: 'local', senderId: 2, receiverId: 4, sourceOrderNo: 'WH-0410', priority: 'B2C',
    dims: [30, 20, 10, 0.8], pickupIn: 3, etaIn: 27, lines: [['KEYCHAIN-NL', 3]],
    steps: [{ status: 'BOOKED', location: 'Vlissingen', hoursAgo: 1 }] },
  { shipmentNo: 'DHL-L-0002', scope: 'local', senderId: 2, receiverId: 6, sourceOrderNo: 'WH-0405', priority: 'B2B',
    dims: [80, 60, 60, 45], pickupIn: -6, etaIn: 18, lines: [['MUG-RED', 48], ['POSTER-A2', 25]],
    steps: [
      { status: 'BOOKED', location: 'Vlissingen', hoursAgo: 10 },
      { status: 'PICKED_UP', location: 'Vlissingen', hoursAgo: 6 },
      { status: 'IN_TRANSIT', location: 'Sorting centre Goes', hoursAgo: 3 },
    ] },
  { shipmentNo: 'DHL-L-0003', scope: 'local', senderId: 3, receiverId: 5, sourceOrderNo: 'PRZ-0028', priority: 'B2C',
    // ETA already passed: shows up as late (orange) on the status light
    dims: [40, 30, 5, 0.5], pickupIn: -20, etaIn: -2, lines: [['TSHIRT-PRINTED-L', 1]],
    steps: [
      { status: 'BOOKED', location: 'Middelburg', hoursAgo: 26 },
      { status: 'PICKED_UP', location: 'Middelburg', hoursAgo: 20 },
      { status: 'IN_TRANSIT', location: 'Sorting centre Utrecht', hoursAgo: 8 },
      { status: 'OUT_FOR_DELIVERY', location: 'Utrecht', hoursAgo: 1 },
    ] },
  { shipmentNo: 'DHL-L-0004', scope: 'local', senderId: 2, receiverId: 3, sourceOrderNo: 'WH-0399', priority: 'B2B',
    dims: [60, 40, 40, 12], pickupIn: -50, etaIn: -30, lines: [['TSHIRT-WHITE-M', 60]],
    steps: [
      { status: 'BOOKED', location: 'Vlissingen', hoursAgo: 55 },
      { status: 'PICKED_UP', location: 'Vlissingen', hoursAgo: 50 },
      { status: 'IN_TRANSIT', location: 'Sorting centre Goes', hoursAgo: 45 },
      { status: 'OUT_FOR_DELIVERY', location: 'Middelburg', hoursAgo: 34 },
      { status: 'DELIVERED', location: 'Middelburg', hoursAgo: 31 },
    ] },
  { shipmentNo: 'DHL-L-0005', scope: 'local', senderId: 3, receiverId: 4, sourceOrderNo: 'PRZ-0030', priority: 'B2C',
    dims: [35, 25, 10, 0.9], pickupIn: -24, etaIn: 4, lines: [['MUG-PRINTED', 2]],
    steps: [
      { status: 'BOOKED', location: 'Middelburg', hoursAgo: 28 },
      { status: 'PICKED_UP', location: 'Middelburg', hoursAgo: 24 },
      { status: 'IN_TRANSIT', location: 'Sorting centre Goes', hoursAgo: 12 },
      { status: 'OUT_FOR_DELIVERY', location: 'Middelburg', hoursAgo: 5 },
      { status: 'FAILED', location: 'Middelburg', hoursAgo: 3, note: 'Receiver not at home' },
    ] },
];

const SEED_INCIDENTS: Record<string, { type: string; effect: string }> = {
  HELD_AT_CUSTOMS: { type: 'customs', effect: 'time' },
  STRIKE: { type: 'strike', effect: 'time' },
  UNKNOWN: { type: 'unknown', effect: 'time' },
  FAILED: { type: 'failed', effect: 'time' },
};

async function main() {
  console.log('Resetting DHL demo data...');

  // Children first because of the foreign keys
  await prisma.incident.deleteMany();
  await prisma.trackingEvent.deleteMany();
  await prisma.shipmentLine.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.party.deleteMany();

  await prisma.party.createMany({ data: parties });

  for (const s of shipments) {
    const last = s.steps[s.steps.length - 1];
    const [lengthCm, widthCm, heightCm, weightKg] = s.dims;
    await prisma.shipment.create({
      data: {
        shipmentNo: s.shipmentNo, scope: s.scope, senderId: s.senderId, receiverId: s.receiverId,
        sourceOrderNo: s.sourceOrderNo, priority: s.priority, status: last.status,
        lengthCm, widthCm, heightCm, weightKg,
        plannedPickupAt: at(s.pickupIn), eta: at(s.etaIn),
        deliveredAt: last.status === 'DELIVERED' ? at(-last.hoursAgo) : null,
        createdAt: at(-s.steps[0].hoursAgo),
        lines: { create: s.lines.map(([sku, quantity]) => ({ sku, quantity })) },
        events: {
          create: s.steps.map((e) => ({ status: e.status, location: e.location, note: e.note, occurredAt: at(-e.hoursAgo) })),
        },
      },
    });

    // Critical statuses start with their open incident, like a live status change would.
    // (Same mapping as incidentFor in src/domain/shipment.ts; the Docker image only ships src/generated, so it's repeated here.)
    const incident = SEED_INCIDENTS[last.status];
    if (incident) {
      await prisma.incident.create({
        data: { shipmentNo: s.shipmentNo, ...incident, location: last.location, reportedAt: at(-last.hoursAgo) },
      });
    }
  }

  console.log(`Seeded ${parties.length} parties and ${shipments.length} shipments.`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
