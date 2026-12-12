import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { hashPassword } from '../src/lib/auth.js';
import { addWorkingDays, priceOrder, PROMISED_WORKING_DAYS } from '../src/domain/order.js';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

// Demo data for the sprint demo. Running the seed resets ALL webshop data (also accounts
// registered by hand) to this starting point, so the demo can be replayed.

// The catalogue of the wireflow: custom gifts (your own photo or text), discounted gifts with a fixed
// design and the Christmas selection. SKU = product type - design/size - colour (issue #57).
// Prices in euro cents, incl. VAT.
type SeedProduct = {
  sku: string; name: string; productType: string; size?: string; colour: string; priceCents: number;
  originalPriceCents?: number; collection?: string; personalisable: boolean; availableQty: number; description: string;
};
const products: SeedProduct[] = [
  // ---- Custom gifts ----
  { sku: 'MUG-CUSTOM-WHT', name: 'Custom mug', productType: 'mug', colour: 'white', priceCents: 899, personalisable: true, availableQty: 120,
    description: 'White ceramic mug (350 ml) with your photo or text printed all around. Dishwasher safe.' },
  { sku: 'FRAME-CUSTOM-WOOD', name: 'Custom photo frame', productType: 'frame', colour: 'wood', priceCents: 899, personalisable: true, availableQty: 40,
    description: 'Wooden frame (13 × 18 cm) with your photo printed and ready to hang.' },
  { sku: 'PLUSH-CUSTOM-TEDDY', name: 'Custom plush', productType: 'plush', size: 'Classic teddy', colour: 'brown', priceCents: 899, personalisable: true, availableQty: 30,
    description: 'Cuddly classic teddy (30 cm) wearing a shirt with your photo or text. Their favorite gift.' },
  { sku: 'SHIRT-CUSTOM-M-WHT', name: 'Custom T-shirt', productType: 'shirt', size: 'M', colour: 'white', priceCents: 1499, personalisable: true, availableQty: 25,
    description: 'Soft organic cotton T-shirt with your print on the front.' },
  { sku: 'SHIRT-CUSTOM-L-WHT', name: 'Custom T-shirt', productType: 'shirt', size: 'L', colour: 'white', priceCents: 1499, personalisable: true, availableQty: 18,
    description: 'Soft organic cotton T-shirt with your print on the front.' },
  { sku: 'CUSHION-CUSTOM-WHT', name: 'Custom cushion', productType: 'cushion', size: '45x45', colour: 'white', priceCents: 1299, personalisable: true, availableQty: 20,
    description: 'Cushion of 45 × 45 cm with filling, your photo on the front.' },

  // ---- Discounted gifts (fixed design) ----
  { sku: 'MUG-ARTPRINT', name: 'Art print mug', productType: 'mug', colour: 'orange', priceCents: 599, originalPriceCents: 666, personalisable: false, availableQty: 12,
    description: 'Hand-painted look flower print on a ceramic mug (350 ml).' },
  { sku: 'CHOC-BOX-16', name: 'Chocolate box', productType: 'chocolate', size: '16 pieces', colour: 'brown', priceCents: 599, originalPriceCents: 999, personalisable: false, availableQty: 25,
    description: 'Sixteen Belgian chocolates in a gift box.' },
  { sku: 'PLUSH-GIRAFFE', name: 'Giraffe plush', productType: 'plush', colour: 'yellow', priceCents: 599, originalPriceCents: 999, personalisable: false, availableQty: 0,
    description: 'Soft giraffe of 35 cm.' },

  // ---- Christmas selection ----
  { sku: 'MUG-XMAS-RED', name: 'Christmas mug', productType: 'mug', colour: 'red', priceCents: 699, collection: 'christmas', personalisable: false, availableQty: 4,
    description: 'Red mug with a snowflake design. Festive design, cannot be personalised.' },
  { sku: 'CHOC-XMAS-BOX', name: 'Christmas chocolates', productType: 'chocolate', size: '12 pieces', colour: 'red', priceCents: 699, collection: 'christmas', personalisable: false, availableQty: 30,
    description: 'Twelve chocolates in a festive red box.' },
  { sku: 'PLUSH-XMAS-TEDDY', name: 'Christmas teddy', productType: 'plush', colour: 'brown', priceCents: 699, collection: 'christmas', personalisable: false, availableQty: 15,
    description: 'Teddy bear with a Christmas hat and scarf.' },
];

const customers = [
  { id: 1, accountType: 'B2C', name: 'Jan de Vries', companyName: null, email: 'customer@example.com', phone: '+31 6 1234 5678',
    address: { street: 'Lange Delft 21', postcode: '4331 AJ', city: 'Middelburg', country: 'NL' } },
  { id: 2, accountType: 'B2B', name: 'Petra Bakker', companyName: 'Bakker Kantoorartikelen B.V.', email: 'business@example.com', phone: '+31 10 222 3344',
    address: { street: 'Coolsingel 50', postcode: '3011 AD', city: 'Rotterdam', country: 'NL' } },
];

const D = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * D);

type Line = { sku: string; quantity: number; customText?: string };
const orders: { webOrderNo: string; invoiceNo: string; customerId: number; status: string; orderedDaysAgo: number; method: string; lines: Line[] }[] = [
  { webOrderNo: 'WEB-1040', invoiceNo: 'INV-5040', customerId: 1, status: 'COMPLETED', orderedDaysAgo: 12, method: 'IDEAL',
    lines: [{ sku: 'MUG-CUSTOM-WHT', quantity: 2, customText: 'Beste opa van de wereld' }] },
  { webOrderNo: 'WEB-1041', invoiceNo: 'INV-5041', customerId: 2, status: 'SHIPPED', orderedDaysAgo: 4, method: 'INVOICE',
    lines: [{ sku: 'MUG-CUSTOM-WHT', quantity: 48, customText: 'Bakker Kantoorartikelen' }, { sku: 'SHIRT-CUSTOM-L-WHT', quantity: 10, customText: 'Team Bakker' }] },
  { webOrderNo: 'WEB-1042', invoiceNo: 'INV-5042', customerId: 1, status: 'PRINTING', orderedDaysAgo: 2, method: 'CARD',
    lines: [{ sku: 'PLUSH-CUSTOM-TEDDY', quantity: 1, customText: 'Happy birthday Lisa!' }, { sku: 'PLUSH-XMAS-TEDDY', quantity: 1 }] },
  { webOrderNo: 'WEB-1043', invoiceNo: 'INV-5043', customerId: 2, status: 'PLACED', orderedDaysAgo: 0, method: 'INVOICE',
    lines: [{ sku: 'CUSHION-CUSTOM-WHT', quantity: 6, customText: 'Welkom bij Bakker' }] },
];

async function main() {
  // Children first, so foreign keys never block the reset
  await prisma.complaint.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.personalisation.deleteMany();
  await prisma.orderLine.deleteMany();
  await prisma.customerOrder.deleteMany();
  await prisma.basketItem.deleteMany();
  await prisma.basket.deleteMany();
  await prisma.address.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.product.deleteMany();

  for (const p of products) await prisma.product.create({ data: p });

  const passwordHash = hashPassword('supersecret1');
  const addressOf = new Map<number, number>();
  for (const { address, ...c } of customers) {
    await prisma.customer.create({ data: { ...c, passwordHash } });
    const a = await prisma.address.create({ data: { ...address, customerId: c.id, type: 'delivery' } });
    addressOf.set(c.id, a.id);
  }

  const price = new Map(products.map((p) => [p.sku, p.priceCents]));
  for (const o of orders) {
    const orderedAt = daysAgo(o.orderedDaysAgo);
    const { totalCents, deliveryCents } = priceOrder(o.lines.map((l) => ({ quantity: l.quantity, priceCents: price.get(l.sku)! })));
    const customer = customers.find((c) => c.id === o.customerId)!;
    await prisma.customerOrder.create({
      data: {
        webOrderNo: o.webOrderNo,
        customerId: o.customerId,
        addressId: addressOf.get(o.customerId)!,
        status: o.status,
        priority: customer.accountType,
        totalCents,
        deliveryCents,
        orderedAt,
        promisedAt: addWorkingDays(orderedAt, PROMISED_WORKING_DAYS),
        completedAt: o.status === 'COMPLETED' ? daysAgo(o.orderedDaysAgo - 6) : null,
        lines: {
          create: o.lines.map((l) => ({
            sku: l.sku,
            quantity: l.quantity,
            unitPriceCents: price.get(l.sku)!,
            personalisation: l.customText
              ? { create: { customText: l.customText, checkStatus: 'approved', checkedAt: orderedAt } }
              : undefined,
          })),
        },
        payments: { create: { method: o.method, amountCents: totalCents, status: 'paid', paidAt: orderedAt } },
        invoice: { create: { invoiceNo: o.invoiceNo, totalCents, issuedAt: orderedAt } },
      },
    });
  }

  // A basket that is ready for the checkout demo
  await prisma.basket.create({
    data: { customerId: 1, items: { create: [
      { sku: 'MUG-CUSTOM-WHT', quantity: 1, customText: 'Voor de liefste mama' },
      { sku: 'PLUSH-CUSTOM-TEDDY', quantity: 1, customText: 'Love you, Noor' },
    ] } },
  });

  console.log(`Seeded ${products.length} products, ${customers.length} customers and ${orders.length} orders (WEB-1040 to WEB-1043).`);
  console.log('Log in with customer@example.com (B2C) or business@example.com (B2B), password supersecret1.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
