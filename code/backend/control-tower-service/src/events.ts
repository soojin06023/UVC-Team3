// What happened across the chain, newest first (kept in memory, max 200).
// DHL pushes every shipment update to POST /events (CONTROL_TOWER_URL in the DHL service);
// the control tower adds its own demo actions.
export type TowerEvent = { at: string; service: string; text: string; kind: 'info' | 'problem' | 'done' };

export const events: TowerEvent[] = [];

export function addEvent(service: string, text: string, kind: TowerEvent['kind'] = 'info', at = new Date().toISOString()) {
  events.unshift({ at, service, text, kind });
  if (events.length > 200) events.length = 200;
}

const PROBLEMS = ['HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN', 'RETURNED'];

/** DHL event (see dhl-service/src/lib/controlTower.ts for the shape). */
export function addDhlEvent(e: any) {
  if (!e || typeof e !== 'object' || !e.shipmentNo) return false;
  const what =
    e.type === 'shipment.registered'
      ? `booked ${e.shipmentNo} for ${e.sourceOrderNo}`
      : e.type === 'shipment.incident'
        ? `incident on ${e.shipmentNo} (${e.sourceOrderNo}): ${e.incident?.type ?? ''}`
        : e.type === 'shipment.incident_resolved'
          ? `incident solved on ${e.shipmentNo} (${e.sourceOrderNo})`
          : `${e.shipmentNo} (${e.sourceOrderNo}) ${String(e.status).toLowerCase().replace(/_/g, ' ')}${e.location ? ` in ${e.location}` : ''}`;
  const kind = e.type === 'shipment.incident' || PROBLEMS.includes(e.status) ? 'problem' : e.status === 'DELIVERED' ? 'done' : 'info';
  addEvent('DHL', what, kind, e.occurredAt ?? undefined);
  return true;
}
