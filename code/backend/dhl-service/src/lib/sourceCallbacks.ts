import { intake } from '../services/automation.js';
import { sourceForOrder } from '../domain/shipment.js';

// Status updates back to the sending service (use cases "Confirm shipment handover" / Novelty Goods pickupStatus):
// POST <url>/transport-requests/<orderNo>/status { shipmentNo, status, location, occurredAt }

/** Sends a status update back to the service that asked for the shipment. Best effort: never blocks DHL. */
export async function reportToSource(url: string, orderNo: string, shipmentNo: string, status: string, location: string, occurredAt: Date) {
  try {
    await fetch(`${url}/transport-requests/${encodeURIComponent(orderNo)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shipmentNo, status, location, occurredAt }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* the other service may not offer this endpoint (yet) */
  }
}

/** Called on every status change: reports it to the service the order belongs to (SOURCE_SERVICES prefix). */
export function reportStatusToSender(orderNo: string, shipmentNo: string, status: string, location: string, occurredAt: Date) {
  const url = sourceForOrder(intake.sources, orderNo);
  if (url) void reportToSource(url, orderNo, shipmentNo, status, location, occurredAt);
}

