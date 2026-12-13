import { prisma } from '../lib/prisma.js';
import { links, callService } from './links.js';

// Customer orders come in from the webshop.
// The warehouse pulls GET <webshop>/status-feed?since=... (the same feed the control tower reads)
// and creates a warehouse order for every PLACED order it has not seen yet (externalId = WEB-nnnn).

type FeedOrder = {
  webOrderNo: string;
  status: string;
  priority: string;
  customer: { name: string; companyName: string | null };
  lines: { sku: string; quantity: number }[];
};

let since: string | null = null;
export const webshopIntake = { lastRun: null as null | { at: Date; ok: boolean; created: number; error?: string } };

export async function pullWebshopOrders() {
  const url = links.webshop();
  if (!url) return { created: 0 };
  let created = 0;
  try {
    const query = since ? `?since=${encodeURIComponent(since)}` : '';
    const feed = (await callService(`${url}/status-feed${query}`)) as { serverTime: string; orders: FeedOrder[] };
    for (const order of feed.orders) {
      if (order.status !== 'PLACED') continue;
      if (await prisma.warehouseOrder.findUnique({ where: { externalId: order.webOrderNo } })) continue;
      const products = await prisma.product.findMany({ where: { sku: { in: order.lines.map((l) => l.sku) } } });
      const bySku = new Map(products.map((p) => [p.sku, p.id]));
      const missing = order.lines.filter((l) => !bySku.has(l.sku)).map((l) => l.sku);
      if (missing.length) {
        await prisma.warehouseException.create({
          data: {
            type: 'UNKNOWN_PRODUCT',
            description: `Webshop order ${order.webOrderNo} has products the warehouse does not stock: ${missing.join(', ')}`,
            reference: order.webOrderNo,
          },
        });
      }
      const lines = order.lines.filter((l) => bySku.has(l.sku)).map((l) => ({ productId: bySku.get(l.sku)!, quantity: l.quantity }));
      if (!lines.length) continue;
      await prisma.warehouseOrder.create({
        data: {
          externalId: order.webOrderNo,
          customerRef: `${order.priority} · ${order.customer.companyName ?? order.customer.name}`,
          lines: { create: lines },
        },
      });
      created++;
    }
    since = feed.serverTime;
    webshopIntake.lastRun = { at: new Date(), ok: true, created };
    if (created) console.log(`[webshop] received ${created} new customer order(s)`);
  } catch (error) {
    webshopIntake.lastRun = { at: new Date(), ok: false, created, error: error instanceof Error ? error.message : String(error) };
  }
  return { created };
}

export function startWebshopIntake() {
  if (!links.webshop()) {
    console.log('[webshop] WEBSHOP_URL not set: customer orders are not pulled from the webshop');
    return;
  }
  const seconds = Number(process.env.INTAKE_INTERVAL_SECONDS) || 10;
  console.log(`[webshop] pulling customer orders from ${links.webshop()} every ${seconds}s`);
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await pullWebshopOrders();
    } finally {
      busy = false;
    }
  };
  void run();
  setInterval(run, seconds * 1000).unref();
}
