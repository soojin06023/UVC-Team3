import { z } from 'zod';

// Statuses from the DHL activity diagram, in the order of the normal (happy) flow
export const STATUSES = [
  'BOOKED',
  'PICKED_UP',
  'IN_TRANSIT',
  'HELD_AT_CUSTOMS',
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
  return null;
}

/** Leaving these statuses resolves the open incident they opened. */
export function resolvesIncidents(from: string, to: Status): boolean {
  return (from === 'HELD_AT_CUSTOMS' || from === 'FAILED') && to !== from;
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
