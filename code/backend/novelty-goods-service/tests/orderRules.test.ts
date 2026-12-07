import { describe, expect, it } from 'vitest';
import {
  allLinesPrepared,
  canMarkReady,
  exceptionImpact,
  isProcessingDelayed,
  nextWorkingDay,
  outstandingQuantity,
} from '../src/domain/orderRules.js';

describe('supplier order rules', () => {
  const complete = { orderedQuantity: 100, preparedQuantity: 100 };
  const incomplete = { orderedQuantity: 50, preparedQuantity: 30 };
  it('calculates outstanding units per SKU', () =>
    expect(outstandingQuantity(incomplete)).toBe(20));
  it('requires every SKU to be fully prepared', () =>
    expect(canMarkReady([complete, incomplete], 0)).toBe(false));
  it('rejects empty orders and over-prepared quantities', () => {
    expect(allLinesPrepared([])).toBe(false);
    expect(allLinesPrepared([{ orderedQuantity: 5, preparedQuantity: 6 }])).toBe(false);
  });
  it('blocks readiness while an exception remains open', () =>
    expect(canMarkReady([complete], 1)).toBe(false));
  it('allows readiness when all lines are complete and exceptions resolved', () =>
    expect(canMarkReady([complete], 0)).toBe(true));
  it('maps all exception types to their business impact', () => {
    expect(exceptionImpact('QUANTITY_SHORTAGE')).toBe('Amount');
    expect(exceptionImpact('WRONG_SKU')).toBe('Quality');
    expect(exceptionImpact('QUALITY_ISSUE')).toBe('Quality');
    expect(exceptionImpact('PROCESSING_DELAY')).toBe('Time');
  });
  it('skips the weekend in Hong Kong', () => {
    expect(nextWorkingDay(new Date('2026-12-04T02:00:00Z')).toISOString()).toBe(
      '2026-12-07T02:00:00.000Z',
    );
  });
  it('uses the Hong Kong local date rather than UTC date', () => {
    expect(nextWorkingDay(new Date('2026-12-03T18:00:00Z')).toISOString()).toBe(
      '2026-12-06T18:00:00.000Z',
    );
  });
  it('detects delay only after the working-day deadline and actual start', () => {
    const start = new Date('2026-12-07T02:00:00Z');
    const deadline = nextWorkingDay(start);
    expect(isProcessingDelayed(null, null, deadline)).toBe(false);
    expect(isProcessingDelayed(start, null, deadline)).toBe(false);
    expect(isProcessingDelayed(start, null, new Date(deadline.getTime() + 1))).toBe(true);
    expect(isProcessingDelayed(start, deadline, new Date(deadline.getTime() + 1000))).toBe(false);
  });
});
