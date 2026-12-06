import { describe, it, expect } from 'vitest';
import { parcelFor, transportRequest } from '../src/domain/transport.js';

describe('parcelFor', () => {
  it('makes one parcel with packaging margin', () => {
    expect(parcelFor([{ sku: 'MUG-L-WHT', quantity: 1, productType: 'mug' }])).toEqual({
      lengthCm: 17, widthCm: 14, heightCm: 14, weightKg: 0.5,
    });
  });

  it('adds up weight over all items', () => {
    const p = parcelFor([
      { sku: 'MUG-L-WHT', quantity: 2, productType: 'mug' },
      { sku: 'SHIRT-M-BLK', quantity: 1, productType: 'shirt' },
    ]);
    expect(p.weightKg).toBe(1.21);
  });
});

describe('transportRequest', () => {
  const order = {
    webOrderNo: 'WEB-1042',
    priority: 'B2C',
    promisedAt: new Date('2026-12-11T10:00:00Z'),
    customer: { name: 'Jan de Vries', companyName: null, phone: '+31 6 1234 5678' },
    address: { street: 'Lange Delft 21', postcode: '4331 AJ', city: 'Middelburg', country: 'NL' },
    lines: [{ sku: 'SHIRT-M-BLK', quantity: 1, productType: 'shirt' }],
  };

  it('ships from PRINTZ to the customer, local inside NL', () => {
    const r = transportRequest(order);
    expect(r.sourceOrderNo).toBe('WEB-1042');
    expect(r.sender.role).toBe('printz');
    expect(r.receiver.address).toBe('Lange Delft 21, 4331 AJ Middelburg');
    expect(r.scope).toBe('local');
    expect(r.lines).toEqual([{ sku: 'SHIRT-M-BLK', quantity: 1 }]);
  });

  it('is international outside NL', () => {
    expect(transportRequest({ ...order, address: { ...order.address, country: 'BE' } }).scope).toBe('international');
  });
});
