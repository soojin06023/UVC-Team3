import { services, call, noveltyKey, monitorToken } from './services.js';
import { addEvent } from './events.js';

// Demo buttons: each one moves an order one step on, through the services' own APIs.
// (The same steps can be done on each service's own screen.)

export async function runAction(action: string): Promise<string> {
  const [kind, id] = action.split(':');
  if (!id) throw new Error('Unknown action');
  switch (kind) {
    case 'warehouse':
      return log('Warehouse', await warehouseStep(Number(id)));
    case 'printz':
      return log('PrintZ', await printzStep(Number(id)));
    case 'novelty':
      return log('Novelty Goods', await noveltyStep(id));
    case 'receive':
      return log('Warehouse', await receiveGoods(Number(id)));
    default:
      throw new Error('Unknown action');
  }
}

function log(service: string, text: string) {
  addEvent(service, text, 'info');
  return text;
}

const wh = (path: string, body?: unknown) =>
  call(`${services.warehouse}/warehouse${path}`, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) });

async function warehouseStep(orderId: number) {
  const orders = (await wh('/orders')).data as any[];
  const order = orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Warehouse order not found');
  const ref = order.externalId ?? `#${order.id}`;
  switch (order.status) {
    case 'RECEIVED':
      await wh(`/orders/${orderId}/reserve`, {});
      return `${ref}: stock reserved`;
    case 'RESERVED':
    case 'PICKING': {
      const inventory = (await wh('/inventory')).data as any[];
      for (const line of order.lines) {
        let left = line.quantity - line.pickedQty;
        for (const stock of inventory.filter((s) => s.productId === line.productId && s.reserved > 0)) {
          if (left <= 0) break;
          const quantity = Math.min(left, stock.reserved);
          await wh(`/orders/${orderId}/pick`, { lineId: line.id, locationId: stock.locationId, quantity });
          left -= quantity;
        }
      }
      return `${ref}: picked`;
    }
    case 'PICKED':
      await wh(`/orders/${orderId}/pack`, {});
      return `${ref}: packed`;
    case 'PACKED':
      await wh(`/orders/${orderId}/ready-for-dispatch`, {});
      return `${ref}: ready for dispatch`;
    case 'READY_FOR_DISPATCH':
      await wh(`/orders/${orderId}/dispatch`, {});
      return `${ref}: dispatched, DHL takes it to PrintZ`;
    default:
      throw new Error(`Nothing to do for status ${order.status}`);
  }
}

async function printzStep(orderId: number) {
  const order = await call(`${services.printz}/printz/orders/${orderId}`);
  const next = order.status?.name === 'Received' ? 'In production' : order.status?.name === 'In production' ? 'Shipped' : null;
  if (!next) throw new Error(`Nothing to do for status ${order.status?.name}`);
  await call(`${services.printz}/printz/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
  return `PRZ-${String(orderId).padStart(4, '0')} (${order.externalRef ?? 'no webshop order'}): ${next}`;
}

async function noveltyStep(id: string) {
  const headers = { 'x-service-key': noveltyKey() };
  const ng = (path: string, body: unknown) =>
    call(`${services.novelty}/integrations/orders/${encodeURIComponent(id)}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const token = await monitorToken();
  const order = (await call(`${services.novelty}/supplier-orders/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } })).data;
  if (order.status === 'RECEIVED') {
    await ng('/start', {});
    return `${id}: preparation started`;
  }
  if (order.status === 'PROCESSING') {
    await ng('/preparation', { lines: order.lines.map((l: any) => ({ sku: l.sku, preparedQuantity: l.orderedQuantity })), exceptions: [] });
    return `${id}: prepared, waiting for DHL pickup`;
  }
  if (order.status === 'READY_FOR_PICKUP') {
    const booked = (
      await ng('/book-dhl', {
        sender: { name: 'Novelty Goods Inc.', address: '88 Hung To Road, Kwun Tong, Hong Kong', country: 'HK' },
        receiver: { name: 'Gifts4U Warehouse', address: 'Kanaalweg 10, Middelburg', country: 'NL' },
        package: { lengthCm: 120, widthCm: 80, heightCm: 100, weightKg: 150 },
      })
    ).data;
    return `${id}: DHL pickup booked (${booked.shipment?.trackingNumber ?? 'no tracking number'})`;
  }
  throw new Error(`Nothing to do for status ${order.status}`);
}

async function receiveGoods(receiptId: number) {
  const receipts = (await wh('/receipts')).data as any[];
  const receipt = receipts.find((r) => r.id === receiptId);
  if (!receipt) throw new Error('Receipt not found');
  const locations = (await wh('/locations')).data as any[];
  const goodsIn = locations.find((l) => l.code === 'IN-01') ?? locations[0];
  if (!goodsIn) throw new Error('The warehouse has no locations');
  await wh(`/receipts/${receiptId}/receive`, {
    lines: receipt.lines.map((l: any) => ({ lineId: l.id, locationId: goodsIn.id, receivedQty: l.expectedQty - l.receivedQty })),
  });
  return `${receipt.reference}: goods received at ${goodsIn.code}`;
}

/** Low stock → order new stock at Novelty Goods (through the warehouse, which owns that link). */
export async function reorder(sku: string, quantity: number) {
  const receipt = (await wh('/supplier-orders', { lines: [{ sku, quantity }] })).data;
  return log('Warehouse', `ordered ${quantity}× ${sku} at Novelty Goods (${receipt.reference})`);
}
