import { intake } from '../services/automation.js';
import { registerTransportRequest } from '../services/shipments.js';
import { parseSource, transportRequestSchema } from '../domain/shipment.js';
import { reportToSource } from '../lib/sourceCallbacks.js';

/**
 * Pulls open transport requests from the other services (SOURCE_SERVICES) and registers them.
 * Contract for a sending service:
 *   GET  <url>/transport-requests                  → [TransportRequest, ...] (orders that still need shipping)
 *   POST <url>/transport-requests/<orderNo>/status { shipmentNo, status, location, occurredAt }
 *        (optional for the service: DHL reports Booked = tracking number, Picked up = handover, ..., Delivered)
 * Services can also push instead: POST <dhl>/transport-requests.
 */
export async function pullTransportRequests() {
  const results = [];
  for (const entry of intake.sources) {
    const source = parseSource(entry).url;
    try {
      const res = await fetch(`${source}/transport-requests`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const list: unknown[] = Array.isArray(body) ? body : [];
      let registered = 0;
      for (const item of list) {
        const parsed = transportRequestSchema.safeParse(item);
        if (!parsed.success) {
          console.warn(`[intake] skipped invalid request from ${source}: ${parsed.error.issues[0]?.message}`);
          continue;
        }
        const { shipment, created } = await registerTransportRequest(parsed.data, source);
        if (!created) continue;
        registered++;
        // Tell the sender its tracking number (the Booked update goes to the service the request came from)
        void reportToSource(source, parsed.data.orderNo, shipment.shipmentNo, 'BOOKED', shipment.events[0]?.location ?? '', new Date());
      }
      results.push({ source: entry, ok: true, registered });
    } catch (err) {
      results.push({ source: entry, ok: false, registered: 0, error: err instanceof Error ? err.message : String(err) });
    }
  }
  intake.lastRun = { at: new Date(), results };
  return results;
}

export function startIntake() {
  if (!intake.sources.length) {
    console.log('[intake] no SOURCE_SERVICES configured; other services can still push to POST /transport-requests');
    return;
  }
  console.log(`[intake] pulling transport requests every ${intake.intervalSeconds}s from ${intake.sources.join(', ')}`);
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const results = await pullTransportRequests();
      const total = results.reduce((n, r) => n + r.registered, 0);
      if (total) console.log(`[intake] registered ${total} new shipment(s)`);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(run, intake.intervalSeconds * 1000).unref();
}
