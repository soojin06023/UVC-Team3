import { describe, it, expect } from 'vitest';
import {
  checkStatusChange,
  createShipmentSchema,
  incidentFor,
  nextShipmentNo,
  nextStatus,
  scopeFor,
  resolvesIncidents,
  shipmentUpdateSchema,
  statusChangeSchema,
} from '../src/domain/shipment.js';

describe('nextStatus', () => {
  it('follows the normal flow from Booked to Delivered', () => {
    const flow = ['BOOKED'];
    let s: string | null = 'BOOKED';
    while ((s = nextStatus(s))) flow.push(s);
    expect(flow).toEqual(['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED']);
  });

  it('continues in transit after a customs hold', () => {
    expect(nextStatus('HELD_AT_CUSTOMS')).toBe('IN_TRANSIT');
  });

  it('retries delivery after a failed delivery', () => {
    expect(nextStatus('FAILED')).toBe('OUT_FOR_DELIVERY');
  });

  it('has no next step after Delivered or Returned', () => {
    expect(nextStatus('DELIVERED')).toBeNull();
    expect(nextStatus('RETURNED')).toBeNull();
  });
});

describe('checkStatusChange', () => {
  it('allows customs for international shipments', () => {
    expect(checkStatusChange('international', 'IN_TRANSIT', 'HELD_AT_CUSTOMS')).toBeNull();
  });

  it('rejects customs for local (Netherlands) shipments', () => {
    expect(checkStatusChange('local', 'IN_TRANSIT', 'HELD_AT_CUSTOMS')).toMatch(/customs/);
  });

  it('rejects setting the status a shipment already has', () => {
    expect(checkStatusChange('local', 'BOOKED', 'BOOKED')).toMatch(/already/);
  });

  it('allows jumping to any other status, so the demo can move fast', () => {
    expect(checkStatusChange('local', 'BOOKED', 'DELIVERED')).toBeNull();
  });
});

describe('incidents', () => {
  it('opens a customs incident on a customs hold', () => {
    expect(incidentFor('HELD_AT_CUSTOMS')).toEqual({ type: 'customs', effect: 'time' });
  });

  it('opens no incident for normal steps', () => {
    expect(incidentFor('IN_TRANSIT')).toBeNull();
  });

  it('resolves the incident when the shipment leaves customs', () => {
    expect(resolvesIncidents('HELD_AT_CUSTOMS', 'IN_TRANSIT')).toBe(true);
    expect(resolvesIncidents('IN_TRANSIT', 'OUT_FOR_DELIVERY')).toBe(false);
  });
});

describe('schemas', () => {
  it('accepts a known status with a location', () => {
    expect(statusChangeSchema.safeParse({ status: 'IN_TRANSIT', location: 'Schiphol' }).success).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(statusChangeSchema.safeParse({ status: 'LOST_IN_SPACE' }).success).toBe(false);
  });

  it('rejects an empty planning update', () => {
    expect(shipmentUpdateSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a new ETA as an ISO date', () => {
    const r = shipmentUpdateSchema.safeParse({ eta: '2026-12-10T10:00:00Z' });
    expect(r.success && r.data.eta instanceof Date).toBe(true);
  });
});

describe('registering a shipment', () => {
  it('is local when sender and receiver are both in the Netherlands', () => {
    expect(scopeFor('NL', 'NL')).toBe('local');
  });

  it('is international when either party is abroad', () => {
    expect(scopeFor('HK', 'NL')).toBe('international');
    expect(scopeFor('NL', 'BE')).toBe('international');
  });

  it('numbers shipments per scope, after the highest existing one', () => {
    const existing = ['DHL-I-0001', 'DHL-I-0005', 'DHL-L-0002'];
    expect(nextShipmentNo('international', existing)).toBe('DHL-I-0006');
    expect(nextShipmentNo('local', existing)).toBe('DHL-L-0003');
    expect(nextShipmentNo('local', [])).toBe('DHL-L-0001');
  });

  const valid = {
    senderId: 2, receiverId: 4, sourceOrderNo: 'WH-0413', lengthCm: 30, widthCm: 20, heightCm: 10, weightKg: 1,
    lines: [{ sku: 'MUG-RED', quantity: 2 }],
  };

  it('accepts a complete transport request and defaults priority to B2C', () => {
    const r = createShipmentSchema.safeParse(valid);
    expect(r.success && r.data.priority).toBe('B2C');
  });

  it('rejects a request without items', () => {
    expect(createShipmentSchema.safeParse({ ...valid, lines: [] }).success).toBe(false);
  });

  it('rejects the same sender and receiver', () => {
    expect(createShipmentSchema.safeParse({ ...valid, receiverId: 2 }).success).toBe(false);
  });
});
