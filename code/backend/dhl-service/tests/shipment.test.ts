import { describe, it, expect } from 'vitest';
import {
  checkStatusChange,
  autoNextStatus,
  buildRouteTree,
  routeOf,
  createShipmentSchema,
  defaultEta,
  incidentFor,
  isLate,
  overallHealth,
  incidentSchema,
  locationFor,
  nextAutoAt,
  spreadFor,
  statusAfterResolve,
  parseSource,
  sourceForOrder,
  roleFromOrderNo,
  transportRequestSchema,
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

describe('transport requests from other services', () => {
  const nested = {
    orderNo: 'WH-0500',
    sender: { name: 'Gifts-4-U Warehouse', address: 'Havenweg 12, Vlissingen', country: 'nl' },
    receiver: { name: 'K. Visser', address: 'Markt 1, Goes', country: 'NL' },
    package: { lengthCm: 30, widthCm: 20, heightCm: 10, weightKg: 2 },
    lines: [{ sku: 'MUG-RED', quantity: 2 }],
  };

  it('accepts a request with a package object, and upper-cases the country', () => {
    const r = transportRequestSchema.safeParse(nested);
    expect(r.success && r.data.sender.country).toBe('NL');
  });

  it('also accepts the flat shape with sourceOrderNo and sizes at the top level', () => {
    const { orderNo, package: p, ...rest } = nested;
    const r = transportRequestSchema.safeParse({ ...rest, sourceOrderNo: orderNo, ...p });
    expect(r.success && r.data.orderNo).toBe('WH-0500');
    expect(r.success && r.data.package.weightKg).toBe(2);
  });

  it('rejects a request without a receiver', () => {
    const { receiver: _r, ...rest } = nested;
    expect(transportRequestSchema.safeParse(rest).success).toBe(false);
  });

  it('knows the sending service from the order number', () => {
    expect(roleFromOrderNo('SUP-0101')).toBe('supplier');
    expect(roleFromOrderNo('WH-0410')).toBe('warehouse');
    expect(roleFromOrderNo('PRZ-0030')).toBe('printz');
  });

  it('gives a default ETA of 1 day locally and 10 days internationally', () => {
    const from = new Date('2026-12-01T12:00:00Z');
    expect(defaultEta('local', from).toISOString()).toBe('2026-12-02T12:00:00.000Z');
    expect(defaultEta('international', from).toISOString()).toBe('2026-12-11T12:00:00.000Z');
  });
});

describe('auto-processing', () => {
  it('fills in a location per step', () => {
    expect(locationFor('PICKED_UP', 'local', 'Havenweg 12, Vlissingen', 'Markt 1, Goes')).toBe('Vlissingen');
    expect(locationFor('HELD_AT_CUSTOMS', 'international', 'x, Hong Kong', 'y, Vlissingen')).toBe('Schiphol customs');
    expect(locationFor('DELIVERED', 'local', 'Havenweg 12, Vlissingen', 'Markt 1, Goes')).toBe('Goes');
  });

  const chances = { customs: 0.2, strike: 0.1, unknown: 0.1 };

  it('can hold an international shipment at customs once', () => {
    expect(autoNextStatus('international', 'IN_TRANSIT', [], 0.1, chances)).toBe('HELD_AT_CUSTOMS');
    expect(autoNextStatus('international', 'IN_TRANSIT', ['HELD_AT_CUSTOMS'], 0.9, chances)).toBe('OUT_FOR_DELIVERY');
  });

  it('can run into strikes in the region or an unknown status while in transit', () => {
    expect(autoNextStatus('international', 'IN_TRANSIT', [], 0.25, chances)).toBe('STRIKE');
    expect(autoNextStatus('international', 'IN_TRANSIT', [], 0.35, chances)).toBe('UNKNOWN');
    expect(autoNextStatus('local', 'IN_TRANSIT', [], 0.05, chances)).toBe('STRIKE');
  });

  it('runs into each problem at most once', () => {
    expect(autoNextStatus('local', 'IN_TRANSIT', ['STRIKE', 'UNKNOWN'], 0.01, chances)).toBe('OUT_FOR_DELIVERY');
  });

  it('never sends a local shipment to customs', () => {
    expect(autoNextStatus('local', 'IN_TRANSIT', [], 0, { customs: 1, strike: 0, unknown: 0 })).toBe('OUT_FOR_DELIVERY');
  });

  it('stops at Delivered', () => {
    expect(autoNextStatus('local', 'DELIVERED', [], 0.5, chances)).toBeNull();
  });
});

describe('source services', () => {
  it('reads a plain URL and a URL with an order prefix', () => {
    expect(parseSource('http://warehouse:4004/')).toEqual({ prefix: null, url: 'http://warehouse:4004' });
    expect(parseSource('wh=http://warehouse:4004')).toEqual({ prefix: 'WH', url: 'http://warehouse:4004' });
  });

  it('sends status updates to the service the order belongs to', () => {
    const sources = ['SUP=http://novelty:4005', 'WH=http://warehouse:4004', 'http://other:4010'];
    expect(sourceForOrder(sources, 'SUP-0101')).toBe('http://novelty:4005');
    expect(sourceForOrder(sources, 'WH-0410')).toBe('http://warehouse:4004');
    expect(sourceForOrder(sources, 'PRZ-0030')).toBeNull();
  });
});

describe('reporting an exception', () => {
  it('accepts a known type and effect', () => {
    expect(incidentSchema.safeParse({ type: 'damage', effect: 'quality' }).success).toBe(true);
  });

  it('rejects an unknown type', () => {
    expect(incidentSchema.safeParse({ type: 'aliens', effect: 'time' }).success).toBe(false);
  });
});

describe('auto-processing timer (progress bar)', () => {
  const since = new Date('2026-12-06T12:00:00Z');

  it('moves a shipment stepSeconds after its last update', () => {
    const last = new Date('2026-12-06T12:05:00Z');
    expect(nextAutoAt('DHL-L-0001', last, since, 30).toISOString()).toBe('2026-12-06T12:05:30.000Z');
  });

  it('spreads the first step of older shipments over half to one step after the start', () => {
    const old = new Date('2026-12-01T00:00:00Z');
    for (const no of ['DHL-I-0001', 'DHL-I-0002', 'DHL-L-0001', 'DHL-L-0002']) {
      const wait = nextAutoAt(no, old, since, 30).getTime() - since.getTime();
      expect(wait).toBeGreaterThanOrEqual(15000);
      expect(wait).toBeLessThanOrEqual(30000);
    }
  });

  it('gives neighbouring shipment numbers different start times', () => {
    expect(Math.abs(spreadFor('DHL-I-0001') - spreadFor('DHL-I-0002'))).toBeGreaterThan(0.05);
  });
});

describe('resolving an incident', () => {
  it('sets a customs hold back to In transit', () => {
    expect(statusAfterResolve('HELD_AT_CUSTOMS', 'customs')).toBe('IN_TRANSIT');
  });

  it('retries a failed delivery', () => {
    expect(statusAfterResolve('FAILED', 'failed')).toBe('OUT_FOR_DELIVERY');
  });

  it('keeps the status for other incidents', () => {
    expect(statusAfterResolve('IN_TRANSIT', 'damage')).toBeNull();
  });
});

describe('route folders', () => {
  const hk = { country: 'HK', address: 'Kwun Tong Road 88, Hong Kong' };
  const wh = { country: 'NL', address: 'Havenweg 12, Vlissingen' };
  const utrecht = { country: 'NL', address: 'Oudegracht 140, Utrecht' };

  it('groups international shipments by country', () => {
    expect(routeOf('international', hk, wh)).toEqual({ origin: 'Hong Kong', destination: 'Netherlands' });
  });

  it('groups local shipments by city', () => {
    expect(routeOf('local', wh, utrecht)).toEqual({ origin: 'Vlissingen', destination: 'Utrecht' });
  });

  it('builds the tree with counts per folder, biggest first, and new routes appear by themselves', () => {
    const tree = buildRouteTree([
      { scope: 'local', origin: 'Vlissingen', destination: 'Utrecht', openIncidents: 0 },
      { scope: 'local', origin: 'Vlissingen', destination: 'Goes', openIncidents: 1 },
      { scope: 'local', origin: 'Vlissingen', destination: 'Goes', openIncidents: 0 },
      { scope: 'international', origin: 'Hong Kong', destination: 'Netherlands', openIncidents: 0 },
    ]);
    expect(tree.count).toBe(4);
    expect(tree.openIncidents).toBe(1);
    const local = tree.scopes.find((s) => s.scope === 'local')!;
    expect(local.count).toBe(3);
    expect(local.origins[0].destinations.map((d) => [d.name, d.count])).toEqual([['Goes', 2], ['Utrecht', 1]]);
  });

  it('always shows both scope folders, also when empty', () => {
    expect(buildRouteTree([]).scopes.map((s) => s.scope)).toEqual(['international', 'local']);
  });
});

describe('overall status light', () => {
  it('is green when nothing needs attention', () => {
    expect(overallHealth(0, 0, [])).toEqual({ level: 'green', problems: [] });
  });

  it('is orange for late shipments or a broken connection', () => {
    expect(overallHealth(0, 2, []).level).toBe('orange');
    expect(overallHealth(0, 0, ['control tower not reachable']).level).toBe('orange');
  });

  it('is red for open incidents and lists every problem', () => {
    expect(overallHealth(1, 3, [])).toEqual({ level: 'red', problems: ['1 open incident', '3 shipments late'] });
  });

  it('counts a shipment as late only when past its ETA and not delivered', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const past = new Date('2026-12-06T10:00:00Z');
    expect(isLate(past, 'IN_TRANSIT', now)).toBe(true);
    expect(isLate(past, 'DELIVERED', now)).toBe(false);
    expect(isLate(new Date('2026-12-07T10:00:00Z'), 'IN_TRANSIT', now)).toBe(false);
  });
});

describe('strikes in the region and status unknown', () => {
  it('open an incident, like a customs hold', () => {
    expect(incidentFor('STRIKE')).toEqual({ type: 'strike', effect: 'time' });
    expect(incidentFor('UNKNOWN')).toEqual({ type: 'unknown', effect: 'time' });
  });

  it('go back to In transit when resolved, like a customs hold', () => {
    expect(statusAfterResolve('STRIKE', 'strike')).toBe('IN_TRANSIT');
    expect(statusAfterResolve('UNKNOWN', 'unknown')).toBe('IN_TRANSIT');
    expect(nextStatus('STRIKE')).toBe('IN_TRANSIT');
  });

  it('are allowed for local shipments too', () => {
    expect(checkStatusChange('local', 'IN_TRANSIT', 'STRIKE')).toBeNull();
    expect(checkStatusChange('local', 'IN_TRANSIT', 'UNKNOWN')).toBeNull();
  });
});
