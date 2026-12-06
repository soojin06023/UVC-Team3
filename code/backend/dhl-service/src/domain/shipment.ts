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
