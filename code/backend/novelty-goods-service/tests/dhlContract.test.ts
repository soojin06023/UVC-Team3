import { describe, it, expect } from 'vitest';
import {
  dhlShipmentSchema,
  matchesShipment,
  pickupTime,
  bookingSchema,
} from '../src/domain/dhlContract.js';
const shipment = dhlShipmentSchema.parse({
  shipmentNo: 'DHL-I-0010',
  sourceOrderNo: 'SUP-TEST-1',
  status: 'IN_TRANSIT',
  sender: { country: 'HK' },
  receiver: { country: 'NL' },
  lines: [{ sku: 'MUG', quantity: 100 }],
  events: [{ status: 'PICKED_UP', occurredAt: '2026-12-07T12:00:00Z' }],
});
const ready = new Date('2026-12-07T11:00:00Z'),
  now = new Date('2026-12-07T13:00:00Z');
describe('DHL contract', () => {
  it('matches exact order and quantities', () => {
    expect(matchesShipment(shipment, 'SUP-TEST-1', [{ sku: 'MUG', orderedQuantity: 100 }])).toBe(
      true,
    );
  });
  it('rejects wrong order or quantities', () => {
    expect(matchesShipment(shipment, 'OTHER', [{ sku: 'MUG', orderedQuantity: 100 }])).toBe(false);
    expect(matchesShipment(shipment, 'SUP-TEST-1', [{ sku: 'MUG', orderedQuantity: 99 }])).toBe(
      false,
    );
  });
  it('uses an actual pickup tracking event', () => {
    expect(pickupTime(shipment, ready, now)?.toISOString()).toBe('2026-12-07T12:00:00.000Z');
  });
  it('never infers pickup from current status alone', () => {
    expect(pickupTime({ ...shipment, events: [] }, ready, now)).toBeNull();
  });
  it('rejects pickup timestamps before readiness or in the future', () => {
    expect(pickupTime(shipment, now, now)).toBeNull();
    expect(pickupTime(shipment, ready, ready)).toBeNull();
  });
  it('requires valid parcel measurements and route', () => {
    expect(
      bookingSchema.safeParse({
        sender: { name: 'NG', address: 'HK', country: 'HK' },
        receiver: { name: 'WH', address: 'NL', country: 'NL' },
        package: { lengthCm: 0, widthCm: 40, heightCm: 30, weightKg: 20 },
      }).success,
    ).toBe(false);
  });
});
