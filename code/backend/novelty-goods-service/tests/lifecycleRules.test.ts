import { describe, expect, it } from 'vitest';
import { canCollect, isDemoOrder, planPreparation } from '../src/domain/lifecycleRules.js';
const complete = [{ orderedQuantity: 100, preparedQuantity: 100 }];
describe('lifecycle and simulations', () => {
  it('only collects confirmed ready orders', () =>
    expect(canCollect('READY_FOR_PICKUP', 'CONFIRMED', complete, 0)).toBe(true));
  it('blocks unconfirmed and already collected pickup', () => {
    expect(canCollect('READY_FOR_PICKUP', 'REQUESTED', complete, 0)).toBe(false);
    expect(canCollect('HANDED_OVER_TO_DHL', 'COLLECTED', complete, 0)).toBe(false);
  });
  it('blocks partial and exceptional handover', () => {
    expect(
      canCollect(
        'READY_FOR_PICKUP',
        'CONFIRMED',
        [{ orderedQuantity: 100, preparedQuantity: 90 }],
        0,
      ),
    ).toBe(false);
    expect(canCollect('READY_FOR_PICKUP', 'CONFIRMED', complete, 1)).toBe(false);
  });
  it('prepares all units for a normal order', () =>
    expect(planPreparation('NORMAL', 100, 0)).toEqual({ preparedQuantity: 100, type: null }));
  it('prepares only correct units for wrong SKU and quality issue', () => {
    expect(planPreparation('WRONG_SKU', 100, 0)).toEqual({
      preparedQuantity: 80,
      type: 'WRONG_SKU',
    });
    expect(planPreparation('QUALITY_ISSUE', 50, 0)).toEqual({
      preparedQuantity: 40,
      type: 'QUALITY_ISSUE',
    });
  });
  it('allows exceptions on multiple SKU lines', () => {
    expect(planPreparation('MULTIPLE_EXCEPTIONS', 100, 0).type).toBe('QUANTITY_SHORTAGE');
    expect(planPreparation('MULTIPLE_EXCEPTIONS', 50, 1).type).toBe('QUALITY_ISSUE');
  });
  it('restricts simulation to designated sample IDs', () => {
    expect(isDemoOrder('SUP-0101')).toBe(true);
    expect(isDemoOrder('SUP-DEMO-NORMAL-ABC12345')).toBe(true);
    expect(isDemoOrder('SUP-0200')).toBe(false);
  });
});
