import { TransportRequest } from '../domain/shipment.js';

// Random but realistic transport requests, as the other services would send them.
// Used by POST /transport-requests/simulate and scripts/send-demo-requests.js.

const senders = [
  { prefix: 'SUP', name: 'Novelty Goods Ltd.', address: 'Kwun Tong Road 88, Hong Kong', country: 'HK', role: 'supplier' as const, priority: 'B2B' as const },
  { prefix: 'WH', name: 'Gifts-4-U Warehouse', address: 'Havenweg 12, Vlissingen', country: 'NL', role: 'warehouse' as const, priority: 'B2C' as const },
  { prefix: 'PRZ', name: 'PRINTZ', address: 'Edisonweg 4, Middelburg', country: 'NL', role: 'printz' as const, priority: 'B2C' as const },
];

const customers = [
  { name: 'J. de Vries', address: 'Lange Delft 21, Middelburg', country: 'NL' },
  { name: 'S. Jansen', address: 'Oudegracht 140, Utrecht', country: 'NL' },
  { name: 'Bakker Kantoorartikelen B.V.', address: 'Coolsingel 50, Rotterdam', country: 'NL' },
  { name: 'M. Peeters', address: 'Meir 12, Antwerpen', country: 'BE' },
  { name: 'L. Schmidt', address: 'Königsallee 30, Düsseldorf', country: 'DE' },
];

const skus = ['MUG-RED', 'KEYCHAIN-NL', 'TSHIRT-WHITE-M', 'POSTER-A2', 'MUG-PRINTED', 'TSHIRT-PRINTED-L'];

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const between = (min: number, max: number) => Math.round(min + Math.random() * (max - min));

export function randomTransportRequest(): TransportRequest {
  const sender = pick(senders);
  // Supplier ships bulk to the warehouse; warehouse and PRINTZ ship to customers
  const receiver = sender.role === 'supplier'
    ? { name: 'Gifts-4-U Warehouse', address: 'Havenweg 12, Vlissingen', country: 'NL', role: 'warehouse' as const }
    : pick(customers);
  const bulk = sender.role === 'supplier';
  return {
    orderNo: `${sender.prefix}-${between(1000, 9999)}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    priority: sender.priority,
    sender: { name: sender.name, address: sender.address, country: sender.country, role: sender.role },
    receiver,
    package: bulk
      ? { lengthCm: 120, widthCm: 80, heightCm: between(60, 120), weightKg: between(80, 300) }
      : { lengthCm: between(20, 40), widthCm: between(15, 30), heightCm: between(5, 20), weightKg: between(1, 5) },
    lines: [{ sku: pick(skus), quantity: bulk ? between(100, 500) : between(1, 3) }],
  };
}
