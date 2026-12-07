import { z } from 'zod';
const party = z
  .object({
    name: z.string().trim().min(1).max(120),
    address: z.string().trim().min(1).max(250),
    country: z.string().regex(/^[A-Z]{2}$/),
  })
  .strict();
const dimension = z.number().finite().positive().max(100000);
export const bookingSchema = z
  .object({
    sender: party.extend({ country: z.literal('HK') }),
    receiver: party.extend({ country: z.literal('NL') }),
    package: z
      .object({ lengthCm: dimension, widthCm: dimension, heightCm: dimension, weightKg: dimension })
      .strict(),
  })
  .strict();
export type Booking = z.infer<typeof bookingSchema>;
export const dhlShipmentSchema = z.object({
  shipmentNo: z.string().regex(/^DHL-I-\d+$/),
  sourceOrderNo: z.string(),
  status: z.string(),
  sender: z.object({ country: z.literal('HK') }),
  receiver: z.object({ country: z.literal('NL') }),
  lines: z.array(z.object({ sku: z.string(), quantity: z.number().int().positive() })),
  events: z.array(
    z.object({ status: z.string(), occurredAt: z.string().datetime({ offset: true }) }),
  ),
});
export type DhlShipment = z.infer<typeof dhlShipmentSchema>;
export function matchesShipment(
  shipment: DhlShipment,
  id: string,
  lines: { sku: string; orderedQuantity: number }[],
): boolean {
  return (
    shipment.sourceOrderNo === id &&
    shipment.lines.length === lines.length &&
    new Set(shipment.lines.map((l) => l.sku)).size === lines.length &&
    lines.every((l) =>
      shipment.lines.some((s) => s.sku === l.sku && s.quantity === l.orderedQuantity),
    )
  );
}
export function pickupTime(
  shipment: DhlShipment,
  preparedAt: Date | null,
  now = new Date(),
): Date | null {
  if (!preparedAt) return null;
  const times = shipment.events
    .filter((e) => e.status === 'PICKED_UP')
    .map((e) => new Date(e.occurredAt))
    .filter((t) => t >= preparedAt && t <= now)
    .sort((a, b) => a.getTime() - b.getTime());
  return times[0] ?? null;
}
