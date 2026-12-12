// Data DHL needs to book the last leg (PRINTZ → customer) of a customer order:
// sender, receiver, order number, items, parcel size and weight (DHL ERD: Party, Shipment, ShipmentLine).
// Kept in one place so DHL's transport-request intake can take it as it is.

// Packed size per item (cm) and weight (kg) per product type; rough values for the demo
const PACKED: Record<string, { l: number; w: number; h: number; kg: number }> = {
  mug: { l: 15, w: 12, h: 12, kg: 0.45 },
  frame: { l: 25, w: 20, h: 4, kg: 0.5 },
  chocolate: { l: 22, w: 15, h: 5, kg: 0.3 },
  shirt: { l: 30, w: 25, h: 3, kg: 0.2 },
  cushion: { l: 45, w: 45, h: 15, kg: 0.6 },
  plush: { l: 30, w: 20, h: 15, kg: 0.35 },
  duvet: { l: 40, w: 30, h: 8, kg: 1.2 },
  phonecase: { l: 18, w: 10, h: 3, kg: 0.08 },
};
const DEFAULT = { l: 20, w: 20, h: 10, kg: 0.5 };

export const PRINTZ = { name: 'PRINTZ', role: 'printz', address: 'Edisonweg 4, Middelburg', country: 'NL', contactPhone: '+31 118 654 321' };

type Line = { sku: string; quantity: number; productType: string };

/** One box for the whole order: items stacked on the largest footprint, plus 10% for packaging. */
export function parcelFor(lines: Line[]) {
  let l = 0, w = 0, volume = 0, kg = 0;
  for (const line of lines) {
    const p = PACKED[line.productType] ?? DEFAULT;
    l = Math.max(l, p.l);
    w = Math.max(w, p.w);
    volume += p.l * p.w * p.h * line.quantity;
    kg += p.kg * line.quantity;
  }
  const h = l && w ? Math.ceil(volume / (l * w)) : 0;
  return {
    lengthCm: Math.ceil(l * 1.1),
    widthCm: Math.ceil(w * 1.1),
    heightCm: Math.ceil(h * 1.1),
    weightKg: Math.round(kg * 1.1 * 100) / 100,
  };
}

export function transportRequest(order: {
  webOrderNo: string;
  priority: string;
  promisedAt: Date;
  customer: { name: string; companyName: string | null; phone: string };
  address: { street: string; postcode: string; city: string; country: string };
  lines: Line[];
}) {
  const a = order.address;
  return {
    sourceOrderNo: order.webOrderNo,
    scope: a.country === 'NL' ? 'local' : 'international',
    priority: order.priority, // B2B | B2C
    sender: PRINTZ,
    receiver: {
      name: order.customer.companyName ? `${order.customer.companyName} (${order.customer.name})` : order.customer.name,
      role: 'customer',
      address: `${a.street}, ${a.postcode} ${a.city}`,
      country: a.country,
      contactPhone: order.customer.phone,
    },
    lines: order.lines.map((l) => ({ sku: l.sku, quantity: l.quantity })),
    ...parcelFor(order.lines),
    eta: order.promisedAt,
  };
}
