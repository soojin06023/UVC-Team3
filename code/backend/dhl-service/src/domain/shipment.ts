import { z } from 'zod';

// Statuses from the DHL activity diagram, in the order of the normal (happy) flow
export const STATUSES = [
  'BOOKED',
  'PICKED_UP',
  'IN_TRANSIT',
  'HELD_AT_CUSTOMS',
  'STRIKE', // strikes in the region: transport is stopped
  'UNKNOWN', // status unknown: DHL lost track of the package
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'FAILED',
  'RETURNED',
] as const;
export type Status = (typeof STATUSES)[number];

export const SCOPES = ['international', 'local'] as const;
export type Scope = (typeof SCOPES)[number];

export const PRIORITIES = ['B2B', 'B2C'] as const;

// "Next step" button: follows the happy path. Customs is skipped here, it is only
// reached by choosing it explicitly (and only for international shipments).
const NEXT_STATUS: Partial<Record<Status, Status>> = {
  BOOKED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'OUT_FOR_DELIVERY',
  HELD_AT_CUSTOMS: 'IN_TRANSIT',
  STRIKE: 'IN_TRANSIT',
  UNKNOWN: 'IN_TRANSIT',
  OUT_FOR_DELIVERY: 'DELIVERED',
  FAILED: 'OUT_FOR_DELIVERY',
};

export function nextStatus(current: string): Status | null {
  return NEXT_STATUS[current as Status] ?? null;
}

/** Returns an error message, or null when the status is allowed for this shipment. */
export function checkStatusChange(scope: string, from: string, to: Status): string | null {
  if (from === to) return `Shipment is already ${to}`;
  if (to === 'HELD_AT_CUSTOMS' && scope === 'local') {
    return 'Local (Netherlands) shipments do not pass customs';
  }
  return null;
}

/** Incident that a status change opens automatically (activity diagram: customs hold / exception). */
export function incidentFor(to: Status): { type: string; effect: string } | null {
  if (to === 'HELD_AT_CUSTOMS') return { type: 'customs', effect: 'time' };
  if (to === 'FAILED') return { type: 'failed', effect: 'time' };
  if (to === 'STRIKE') return { type: 'strike', effect: 'time' };
  if (to === 'UNKNOWN') return { type: 'unknown', effect: 'time' };
  return null;
}

/** Critical statuses: they open an incident, and the shipment waits for the planner to resolve it. */
export const BLOCKING_STATUSES: readonly string[] = ['HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN', 'FAILED'];

/** Leaving these statuses resolves the open incident they opened. */
export function resolvesIncidents(from: string, to: Status): boolean {
  return BLOCKING_STATUSES.includes(from) && to !== from;
}

export const statusChangeSchema = z.object({
  status: z.enum(STATUSES, { message: `status must be one of ${STATUSES.join(', ')}` }),
  location: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

export const shipmentUpdateSchema = z
  .object({
    priority: z.enum(PRIORITIES).optional(),
    eta: z.coerce.date().nullable().optional(),
    plannedPickupAt: z.coerce.date().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const listQuerySchema = z.object({
  scope: z.enum(SCOPES).optional(),
  status: z.enum(STATUSES).optional(),
  // Route folder (see routeOf): only together with scope
  origin: z.string().trim().min(1).optional(),
  destination: z.string().trim().min(1).optional(),
  // Only shipments that need attention: open incident or late
  attention: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});

export const feedQuerySchema = z.object({
  since: z.coerce.date().optional(),
});

/** Both parties in the Netherlands → local, otherwise international. */
export function scopeFor(senderCountry: string, receiverCountry: string): Scope {
  return senderCountry === 'NL' && receiverCountry === 'NL' ? 'local' : 'international';
}

/** DHL-I-0007 / DHL-L-0012: next number after the highest existing one for that scope. */
export function nextShipmentNo(scope: Scope, existing: string[]): string {
  const prefix = scope === 'local' ? 'DHL-L-' : 'DHL-I-';
  const max = existing
    .filter((no) => no.startsWith(prefix))
    .map((no) => Number(no.slice(prefix.length)))
    .filter(Number.isFinite)
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

const positive = z.coerce.number().positive();

// Transport request from a sending service (Novelty Goods, Warehouse, PRINTZ) or entered by the DHL planner
export const createShipmentSchema = z
  .object({
    senderId: z.coerce.number().int().positive(),
    receiverId: z.coerce.number().int().positive(),
    sourceOrderNo: z.string().trim().min(1, 'Order number is required').max(40),
    priority: z.enum(PRIORITIES).default('B2C'),
    lengthCm: positive,
    widthCm: positive,
    heightCm: positive,
    weightKg: positive,
    plannedPickupAt: z.coerce.date().optional(),
    eta: z.coerce.date().optional(),
    lines: z
      .array(z.object({ sku: z.string().trim().min(1), quantity: z.coerce.number().int().positive() }))
      .min(1, 'Add at least one item'),
  })
  .refine((v) => v.senderId !== v.receiverId, { message: 'Sender and receiver must be different' });

export const FINAL_STATUSES: readonly string[] = ['DELIVERED', 'RETURNED'];

/** City part of an address like "Havenweg 12, Vlissingen". */
export const cityOf = (address: string) => address.split(',').pop()!.trim();

/** Where a status change happens, when nobody typed a location. */
export function locationFor(status: Status, scope: string, senderAddress: string, receiverAddress: string): string {
  switch (status) {
    case 'BOOKED':
    case 'PICKED_UP':
    case 'RETURNED':
      return cityOf(senderAddress);
    case 'IN_TRANSIT':
      return scope === 'local' ? 'Sorting centre Goes' : 'DHL hub Leipzig';
    case 'HELD_AT_CUSTOMS':
      return 'Schiphol customs';
    case 'STRIKE':
      return scope === 'local' ? 'Sorting centre Goes' : 'DHL hub Leipzig';
    case 'UNKNOWN':
      return 'Location unknown';
    default:
      return cityOf(receiverAddress);
  }
}

/** Default ETA when the sending service doesn't give one: next day locally, 10 days abroad. */
export function defaultEta(scope: Scope, from = new Date()): Date {
  const days = scope === 'local' ? 1 : 10;
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Sending service, from the order number prefix (ERD: SUP / WH / PRZ). */
export function roleFromOrderNo(orderNo: string): string {
  if (orderNo.startsWith('SUP-')) return 'supplier';
  if (orderNo.startsWith('WH-')) return 'warehouse';
  if (orderNo.startsWith('PRZ-')) return 'printz';
  return 'customer';
}

const partySchema = z.object({
  name: z.string().trim().min(1),
  address: z.string().trim().min(1),
  country: z.string().trim().length(2, 'country must be a 2-letter code, e.g. NL').transform((c) => c.toUpperCase()),
  role: z.enum(['supplier', 'warehouse', 'printz', 'customer']).optional(),
  contactPhone: z.string().trim().optional(),
});

/**
 * Accepts both shapes: { orderNo, package: { lengthCm, ... } } and
 * { sourceOrderNo, lengthCm, widthCm, heightCm, weightKg } (flat).
 */
function normaliseTransportRequest(input: unknown) {
  if (!input || typeof input !== 'object') return input;
  const r = input as Record<string, unknown>;
  return {
    ...r,
    orderNo: r.orderNo ?? r.sourceOrderNo,
    package: r.package ?? { lengthCm: r.lengthCm, widthCm: r.widthCm, heightCm: r.heightCm, weightKg: r.weightKg },
  };
}

// What another service (Novelty Goods, Warehouse, PRINTZ, Webshop) sends DHL to get something shipped
const transportRequestObject = z.object({
  orderNo: z.string().trim().min(1).max(40),
  priority: z.enum(PRIORITIES).default('B2C'),
  sender: partySchema,
  receiver: partySchema,
  package: z.object({ lengthCm: positive, widthCm: positive, heightCm: positive, weightKg: positive }),
  lines: z
    .array(z.object({ sku: z.string().trim().min(1), quantity: z.coerce.number().int().positive() }))
    .min(1, 'Add at least one item'),
  plannedPickupAt: z.coerce.date().optional(),
  eta: z.coerce.date().optional(),
});
export const transportRequestSchema = z.preprocess(normaliseTransportRequest, transportRequestObject);
export type TransportRequest = z.infer<typeof transportRequestSchema>;

export type ProblemChances = { customs: number; strike: number; unknown: number };

/**
 * Auto-processing: the status a shipment moves to on its own.
 * While In transit a shipment can run into a problem, each at most once per shipment:
 * held at customs (international only), strikes in the region, or status unknown.
 * `random` (0..1) picks one: customs below `customs`, strike in the next `strike` band, unknown in the next.
 * Shipments with an open incident are not moved at all: they wait for the planner to resolve it.
 */
export function autoNextStatus(scope: string, current: string, past: string[], random: number, chances: ProblemChances): Status | null {
  if (current === 'IN_TRANSIT') {
    const bands: [Status, number][] = [
      ['HELD_AT_CUSTOMS', scope === 'international' ? chances.customs : 0],
      ['STRIKE', chances.strike],
      ['UNKNOWN', chances.unknown],
    ];
    let edge = 0;
    for (const [status, chance] of bands) {
      if (past.includes(status)) continue;
      edge += chance;
      if (random < edge) return status;
    }
  }
  return nextStatus(current);
}

export const automationSchema = z.object({
  enabled: z.boolean().optional(),
  stepSeconds: z.coerce.number().int().min(5).max(3600).optional(),
});


/** SOURCE_SERVICES entry: "http://warehouse:4004" or "WH=http://warehouse:4004" (orders starting with WH- belong to it). */
export function parseSource(entry: string): { prefix: string | null; url: string } {
  const m = entry.match(/^([A-Za-z]+)=(.+)$/);
  const url = (m ? m[2] : entry).trim().replace(/\/$/, '');
  return { prefix: m ? m[1].toUpperCase() : null, url };
}

/** Which source service an order belongs to, from its prefix (SUP-0101 → the SUP= entry). */
export function sourceForOrder(entries: string[], orderNo: string): string | null {
  const match = entries.map(parseSource).find((s) => s.prefix && orderNo.toUpperCase().startsWith(`${s.prefix}-`));
  return match?.url ?? null;
}

export const INCIDENT_TYPES = ['customs', 'strike', 'unknown', 'damage', 'delay', 'failed', 'capacity'] as const;
export const INCIDENT_EFFECTS = ['time', 'quality', 'amount'] as const;

// Use case "Report transport exception": the planner registers an incident by hand
export const incidentSchema = z.object({
  type: z.enum(INCIDENT_TYPES),
  effect: z.enum(INCIDENT_EFFECTS),
  location: z.string().trim().min(1).max(120).optional(),
});

/** Stable number 0..1 per shipment, so its first automatic step is spread out but always the same. */
export function spreadFor(shipmentNo: string): number {
  // FNV-1a: DHL-L-0001 and DHL-L-0002 end up far apart
  let h = 0x811c9dc5;
  for (const c of shipmentNo) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return (h % 1000) / 1000;
}

/**
 * When auto-processing moves this shipment on: stepSeconds after its last update.
 * Shipments last updated before auto-processing (re)started get their first step spread over
 * 0.5–1 step after the start, so they don't all change at the same moment.
 */
export function nextAutoAt(shipmentNo: string, lastUpdate: Date, since: Date, stepSeconds: number): Date {
  const step = stepSeconds * 1000;
  if (lastUpdate >= since) return new Date(lastUpdate.getTime() + step);
  return new Date(since.getTime() + step * (0.5 + 0.5 * spreadFor(shipmentNo)));
}

/**
 * Resolving these incidents also moves the shipment on (activity diagram: "Resolve customs hold, set In transit";
 * a failed delivery is retried). Other incidents (damage, delay, ...) only unblock auto-processing.
 */
export function statusAfterResolve(status: string, incidentType: string): Status | null {
  if (status === 'HELD_AT_CUSTOMS' && incidentType === 'customs') return 'IN_TRANSIT';
  if (status === 'STRIKE' && incidentType === 'strike') return 'IN_TRANSIT';
  if (status === 'UNKNOWN' && incidentType === 'unknown') return 'IN_TRANSIT';
  if (status === 'FAILED' && incidentType === 'failed') return 'OUT_FOR_DELIVERY';
  return null;
}

// ---------- Routes (folder tree: scope → origin → destination) ----------

const COUNTRY_NAMES: Record<string, string> = { HK: 'Hong Kong', NL: 'Netherlands' };
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

export function countryName(code: string): string {
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Route folders come from the data, so a new route appears by itself.
 * International shipments are grouped by country (Hong Kong → Netherlands),
 * local ones by city (Vlissingen → Utrecht).
 */
export function routeOf(
  scope: string,
  sender: { country: string; address: string },
  receiver: { country: string; address: string },
): { origin: string; destination: string } {
  if (scope === 'local') return { origin: cityOf(sender.address), destination: cityOf(receiver.address) };
  return { origin: countryName(sender.country), destination: countryName(receiver.country) };
}

type Counted = { count: number; openIncidents: number; late: number };
export type RouteTree = Counted & {
  scopes: (Counted & { scope: Scope; origins: (Counted & { name: string; destinations: (Counted & { name: string })[] })[] })[];
};

/** Builds the folder tree with a shipment count and open-incident count per folder. Biggest folders first. */
export function buildRouteTree(rows: { scope: string; origin: string; destination: string; openIncidents: number; late?: boolean }[]): RouteTree {
  const tree: RouteTree = {
    count: 0,
    openIncidents: 0,
    late: 0,
    scopes: SCOPES.map((scope) => ({ scope, count: 0, openIncidents: 0, late: 0, origins: [] })),
  };
  for (const r of rows) {
    const scope = tree.scopes.find((s) => s.scope === r.scope);
    if (!scope) continue;
    let origin = scope.origins.find((o) => o.name === r.origin);
    if (!origin) scope.origins.push((origin = { name: r.origin, count: 0, openIncidents: 0, late: 0, destinations: [] }));
    let dest = origin.destinations.find((d) => d.name === r.destination);
    if (!dest) origin.destinations.push((dest = { name: r.destination, count: 0, openIncidents: 0, late: 0 }));
    for (const node of [tree, scope, origin, dest]) {
      node.count++;
      node.openIncidents += r.openIncidents;
      if (r.late) node.late++;
    }
  }
  const bySize = (a: Counted & { name: string }, b: Counted & { name: string }) => b.count - a.count || a.name.localeCompare(b.name);
  for (const scope of tree.scopes) {
    scope.origins.sort(bySize);
    for (const o of scope.origins) o.destinations.sort(bySize);
  }
  return tree;
}

/** Late: past its ETA and not delivered or returned yet. */
export function isLate(eta: Date | null, status: string, now = new Date()): boolean {
  return !!eta && eta < now && !FINAL_STATUSES.includes(status);
}

/** Overall health for the status light: red = open incidents, orange = late shipments or a broken connection. */
export function overallHealth(openIncidents: number, late: number, connectionProblems: string[]) {
  const problems = [
    ...(openIncidents ? [`${openIncidents} open incident${openIncidents === 1 ? '' : 's'}`] : []),
    ...(late ? [`${late} shipment${late === 1 ? '' : 's'} late`] : []),
    ...connectionProblems,
  ];
  const level = openIncidents ? 'red' : late || connectionProblems.length ? 'orange' : 'green';
  return { level, problems };
}
