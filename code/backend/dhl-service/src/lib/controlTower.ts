// Passes every DHL update to the control tower.
// Push: if CONTROL_TOWER_URL is set, each event is POSTed there (best effort, never blocks DHL).
// Pull: the control tower can also read GET /status-feed (see routes/statusFeed.ts).

export type DhlEvent = {
  service: 'dhl';
  type: 'shipment.registered' | 'shipment.status_changed' | 'shipment.incident' | 'shipment.incident_resolved';
  shipmentNo: string;
  scope: string;
  status: string;
  location: string;
  occurredAt: Date;
  sourceOrderNo: string;
  priority: string;
  eta: Date | null;
  note?: string | null;
  incident?: { type: string; effect: string } | null;
  changedBy: 'planner' | 'auto' | 'intake';
};

let lastPush: { at: Date; ok: boolean; error?: string } | null = null;
export const controlTowerStatus = () => ({ url: process.env.CONTROL_TOWER_URL || null, lastPush });

export async function notifyControlTower(event: DhlEvent): Promise<void> {
  const url = process.env.CONTROL_TOWER_URL;
  if (!url) return;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(3000),
    });
    lastPush = { at: new Date(), ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    lastPush = { at: new Date(), ok: false, error: err instanceof Error ? err.message : String(err) };
    console.warn(`[control tower] push failed: ${lastPush.error}`);
  }
}
