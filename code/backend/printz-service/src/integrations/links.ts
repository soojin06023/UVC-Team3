import { prisma } from '../lib/prisma.js';

// Links to the other Gifts4U services. Leave a URL empty and that link is off.
//   WEBSHOP_URL  e.g. http://localhost:4003   (status updates to the customer order, ship-to data)
//   DHL_URL      e.g. http://localhost:4002   (finished orders are shipped to the customer)

const clean = (url?: string) => (url ?? '').trim().replace(/\/$/, '');
export const links = {
  webshop: () => clean(process.env.WEBSHOP_URL),
  dhl: () => clean(process.env.DHL_URL),
};

// PrintZ order 7 is known to DHL as PRZ-0007 (ERD: SUP / WH / PRZ prefixes)
export const dhlOrderNo = (id: number) => `PRZ-${String(id).padStart(4, '0')}`;
export const idFromDhlOrderNo = (orderNo: string) => {
  const match = orderNo.match(/^PRZ-(\d+)$/);
  return match ? Number(match[1]) : null;
};

async function callService(url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-source-service': 'PRINTZ', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(5000),
  });
  const body: any = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${url}: ${body?.error ?? `HTTP ${response.status}`}`);
  return body;
}

/** Customer order status in the webshop (POST /orders/:no/status). Best effort. */
export async function reportToWebshop(externalRef: string | null, status: 'PRINTING' | 'SHIPPED' | 'DELIVERED') {
  if (!links.webshop() || !externalRef?.startsWith('WEB-')) return;
  try {
    await callService(`${links.webshop()}/orders/${encodeURIComponent(externalRef)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('already')) console.warn(`[webshop] ${status} for ${externalRef} not sent: ${message}`);
  }
}

/**
 * What DHL needs to ship a finished PrintZ order to the customer (DHL contract: POST /transport-requests).
 * Uses the webshop's own transport request when the order came from the webshop (real address, size, weight).
 */
export async function transportRequestFor(orderId: number) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { details: true } });
  if (!order) return null;
  if (links.webshop() && order.externalRef?.startsWith('WEB-')) {
    try {
      const request = await callService(`${links.webshop()}/orders/${encodeURIComponent(order.externalRef)}/transport-request`);
      return { ...request, sourceOrderNo: dhlOrderNo(order.id) };
    } catch (error) {
      console.warn(`[webshop] no transport request for ${order.externalRef}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return {
    orderNo: dhlOrderNo(order.id),
    priority: 'B2C',
    sender: { name: 'PRINTZ', role: 'printz', address: 'Edisonweg 4, Middelburg', country: 'NL' },
    receiver: { name: order.shipToName, role: 'customer', address: order.shipToAddress, country: 'NL' },
    package: { lengthCm: 40, widthCm: 30, heightCm: 20, weightKg: 1 },
    lines: order.details.map((d) => ({ sku: d.sku, quantity: d.quantity })),
  };
}

/** Books the DHL delivery for a shipped order and stores the tracking number. Best effort: DHL also pulls. */
export async function bookDhl(orderId: number) {
  if (!links.dhl()) return;
  const request = await transportRequestFor(orderId);
  if (!request) return;
  try {
    const shipment = await callService(`${links.dhl()}/transport-requests`, { method: 'POST', body: JSON.stringify(request) });
    if (shipment?.shipmentNo) await prisma.order.update({ where: { id: orderId }, data: { trackingNo: shipment.shipmentNo } });
  } catch (error) {
    console.warn(`[dhl] booking ${dhlOrderNo(orderId)} failed: ${error instanceof Error ? error.message : error}`);
  }
}
