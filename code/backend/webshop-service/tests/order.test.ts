import { describe, it, expect } from 'vitest';
import {
  addWorkingDays,
  canComplain,
  canConfirmReceived,
  checkPaymentMethod,
  checkoutSchema,
  formatOrderNo,
  highestNumber,
  nextOrderStatus,
  discountPercent,
  priceOrder,
} from '../src/domain/order.js';

describe('nextOrderStatus', () => {
  it('follows the normal flow from Placed to Completed', () => {
    const flow = ['PLACED'];
    let s: string | null = 'PLACED';
    while ((s = nextOrderStatus(s))) flow.push(s);
    expect(flow).toEqual(['PLACED', 'PICKING', 'PRINTING', 'SHIPPED', 'DELIVERED', 'COMPLETED']);
  });

  it('has no next step after Completed or Cancelled', () => {
    expect(nextOrderStatus('COMPLETED')).toBeNull();
    expect(nextOrderStatus('CANCELLED')).toBeNull();
  });
});

describe('customer actions', () => {
  it('lets the customer confirm receipt only once the order is shipped', () => {
    expect(canConfirmReceived('PRINTING')).toBe(false);
    expect(canConfirmReceived('SHIPPED')).toBe(true);
    expect(canConfirmReceived('DELIVERED')).toBe(true);
    expect(canConfirmReceived('COMPLETED')).toBe(false);
  });

  it('allows complaints and returns after shipping, also when completed', () => {
    expect(canComplain('PLACED')).toBe(false);
    expect(canComplain('COMPLETED')).toBe(true);
  });

  it('only lets business accounts pay on invoice', () => {
    expect(checkPaymentMethod('B2C', 'INVOICE')).toMatch(/business/);
    expect(checkPaymentMethod('B2B', 'INVOICE')).toBeNull();
    expect(checkPaymentMethod('B2C', 'IDEAL')).toBeNull();
  });
});

describe('order numbers', () => {
  it('formats WEB-nnnn (WS-03)', () => {
    expect(formatOrderNo(7)).toBe('WEB-0007');
    expect(formatOrderNo(1042)).toBe('WEB-1042');
  });

  it('continues after the highest existing number', () => {
    expect(highestNumber(['WEB-1040', 'WEB-1043', 'WEB-1041'], 1000)).toBe(1043);
    expect(highestNumber([], 1000)).toBe(1000);
  });
});

describe('addWorkingDays (promised date, CT-13)', () => {
  it('skips the weekend', () => {
    const friday = new Date('2026-12-04T10:00:00Z');
    expect(addWorkingDays(friday, 5).toISOString()).toBe('2026-12-11T10:00:00.000Z');
    expect(addWorkingDays(friday, 1).toISOString()).toBe('2026-12-07T10:00:00.000Z');
  });
});

describe('checkoutSchema', () => {
  const valid = {
    email: 'customer@example.com',
    phone: '+31 6 1234 5678',
    deliveryAddress: { street: 'Lange Delft 21', postcode: '4331 AJ', city: 'Middelburg', country: 'nl' },
    paymentMethod: 'IDEAL',
  };

  it('accepts complete contact and delivery details, and upper-cases the country', () => {
    const r = checkoutSchema.safeParse(valid);
    expect(r.success && r.data.deliveryAddress.country).toBe('NL');
  });

  it('rejects a missing city with a message the customer understands', () => {
    const r = checkoutSchema.safeParse({ ...valid, deliveryAddress: { ...valid.deliveryAddress, city: '' } });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('City is required');
  });

  it('rejects an unknown payment method', () => {
    expect(checkoutSchema.safeParse({ ...valid, paymentMethod: 'BITCOIN' }).success).toBe(false);
  });
});

describe('priceOrder (basket summary and checkout)', () => {
  const items = [
    { quantity: 1, priceCents: 899 },
    { quantity: 1, priceCents: 899 },
  ];

  it('adds standard delivery of 4.99 to the items', () => {
    expect(priceOrder(items)).toEqual({ subtotalCents: 1798, discountCents: 0, deliveryCents: 499, totalCents: 2297 });
  });

  it('takes a discount code off the items, not off delivery', () => {
    const p = priceOrder(items, 'welcome10');
    expect(p.discountCents).toBe(180);
    expect(p.totalCents).toBe(1798 - 180 + 499);
  });

  it('charges nothing for an empty basket', () => {
    expect(priceOrder([]).totalCents).toBe(0);
  });

  it('knows only the listed discount codes', () => {
    expect(discountPercent('XMAS15')).toBe(15);
    expect(discountPercent('FREE100')).toBeNull();
  });
});
