import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import { canMarkReady } from '../domain/orderRules.js';
import { canCollect, demoOrderPrefix, isDemoOrder } from '../domain/lifecycleRules.js';
import {
  dhlShipmentSchema,
  matchesShipment,
  pickupTime,
  type Booking,
} from '../domain/dhlContract.js';
import { SupplierOrderService } from './SupplierOrderService.js';

const orders = new SupplierOrderService();
const include = {
  lines: true,
  shipment: true,
  exceptions: { where: { resolvedAt: null } },
} as const;
async function requestDhl(path: string, init?: RequestInit) {
  const url = process.env.DHL_SERVICE_URL?.replace(/\/$/, '');
  if (!url) throw new HttpError(503, 'DHL_DISABLED', 'DHL integration is not configured');
  let response: Response;
  try {
    response = await fetch(`${url}${path}`, {
      ...init,
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
  } catch {
    throw new HttpError(502, 'DHL_UNAVAILABLE', 'DHL service is unavailable');
  }
  if (!response.ok)
    throw new HttpError(502, 'DHL_REQUEST_FAILED', `DHL returned HTTP ${response.status}`);
  const parsed = dhlShipmentSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    throw new HttpError(502, 'DHL_INVALID_RESPONSE', 'Invalid DHL shipment response');
  return parsed.data;
}
export class DhlService {
  async book(id: string, input: Booking, demoOnly = false) {
    if (demoOnly && !id.startsWith(demoOrderPrefix))
      throw new HttpError(403, 'DEMO_ONLY', 'Use a newly generated demo order');
    if (!demoOnly && isDemoOrder(id))
      throw new HttpError(403, 'DEMO_ONLY', 'Use the separate demo API for demo orders');
    if (id.length > 40)
      throw new HttpError(400, 'DHL_ORDER_ID', 'DHL accepts order IDs up to 40 characters');
    const order = await prisma.supplierOrder.findUnique({ where: { id }, include });
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
    // A successful booking is not sent again on a retry.
    if (
      order.shipment?.trackingNumber &&
      ['CONFIRMED', 'COLLECTED'].includes(order.shipment.pickupStatus)
    )
      return orders.get(id);
    if (
      order.status !== 'READY_FOR_PICKUP' ||
      order.shipment?.pickupStatus !== 'REQUESTED' ||
      !canMarkReady(order.lines, order.exceptions.length)
    )
      throw new HttpError(
        409,
        'INVALID_TRANSITION',
        'Only complete ready orders with a pending pickup request can be booked',
      );
    const response = await requestDhl('/transport-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-source-service': 'Novelty Goods' },
      body: JSON.stringify({
        orderNo: id,
        priority: 'B2B',
        sender: { ...input.sender, role: 'supplier' },
        receiver: { ...input.receiver, role: 'warehouse' },
        package: input.package,
        lines: order.lines.map((l) => ({ sku: l.sku, quantity: l.orderedQuantity })),
      }),
    });
    if (!matchesShipment(response, id, order.lines))
      throw new HttpError(
        409,
        'DHL_SHIPMENT_MISMATCH',
        'DHL shipment does not match the supplier order',
      );
    await prisma.$transaction(async (tx) => {
      const current = await tx.supplierOrder.findUnique({ where: { id }, include });
      if (
        !current ||
        current.status !== 'READY_FOR_PICKUP' ||
        current.shipment?.pickupStatus !== 'REQUESTED' ||
        !canMarkReady(current.lines, current.exceptions.length) ||
        !matchesShipment(response, id, current.lines)
      )
        throw new HttpError(
          409,
          'INVALID_TRANSITION',
          'Order changed during booking; retry after checking its status',
        );
      await tx.supplierShipment.update({
        where: { supplierOrderId: id },
        data: { pickupStatus: 'CONFIRMED', trackingNumber: response.shipmentNo },
      });
      await tx.supplierOrder.update({ where: { id }, data: { updatedAt: new Date() } });
    });
    return orders.get(id);
  }
  async sync(id: string) {
    const order = await prisma.supplierOrder.findUnique({ where: { id }, include });
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', 'Supplier order not found');
    const tracking = order.shipment?.trackingNumber;
    if (
      order.status !== 'READY_FOR_PICKUP' ||
      order.shipment?.pickupStatus !== 'CONFIRMED' ||
      !tracking ||
      !/^DHL-I-\d+$/.test(tracking)
    )
      return orders.get(id);
    const response = await requestDhl(`/shipments/${encodeURIComponent(tracking)}`);
    if (response.shipmentNo !== tracking || !matchesShipment(response, id, order.lines))
      throw new HttpError(
        409,
        'DHL_SHIPMENT_MISMATCH',
        'DHL shipment does not match the supplier order',
      );
    const collectedAt = pickupTime(response, order.processingCompletedAt);
    if (!collectedAt) return orders.get(id);
    await prisma.$transaction(async (tx) => {
      const current = await tx.supplierOrder.findUnique({ where: { id }, include });
      if (
        !current ||
        current.shipment?.trackingNumber !== tracking ||
        !canCollect(
          current.status,
          current.shipment?.pickupStatus,
          current.lines,
          current.exceptions.length,
        ) ||
        !matchesShipment(response, id, current.lines) ||
        !pickupTime(response, current.processingCompletedAt)
      )
        return;
      await tx.supplierShipment.update({
        where: { supplierOrderId: id },
        data: { pickupStatus: 'COLLECTED', collectedAt },
      });
      await tx.supplierOrder.update({
        where: { id },
        data: { status: 'HANDED_OVER_TO_DHL', updatedAt: new Date() },
      });
    });
    return orders.get(id);
  }
}
export function startDhlScheduler() {
  if (!process.env.DHL_SERVICE_URL) return () => {};
  const service = new DhlService();
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const rows = await prisma.supplierShipment.findMany({
        where: {
          pickupStatus: 'CONFIRMED',
          trackingNumber: { startsWith: 'DHL-I-' },
          order: { status: 'READY_FOR_PICKUP' },
        },
      });
      for (const row of rows) {
        try {
          await service.sync(row.supplierOrderId);
        } catch (e) {
          console.error(
            `DHL sync failed for ${row.supplierOrderId}:`,
            e instanceof Error ? e.message : 'Unknown error',
          );
        }
      }
    } catch (e) {
      console.error('DHL sync failed:', e);
    } finally {
      busy = false;
    }
  }, 15000);
  return () => clearInterval(timer);
}
