import { describe, expect, it } from 'vitest';
import { createOrderSchema, orderQuerySchema } from '../src/validation/schemas.js';
const valid = { id: 'SUP-0200', lines: [{ sku: 'MUG-WHITE', orderedQuantity: 10 }] };
describe('supplier order input', () => {
  it('accepts a valid order', () => expect(createOrderSchema.safeParse(valid).success).toBe(true));
  it('rejects order IDs longer than the DHL contract allows', () => {
    expect(createOrderSchema.safeParse({ ...valid, id: 'A'.repeat(40) }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...valid, id: 'A'.repeat(41) }).success).toBe(false);
  });
  it('rejects empty orders', () =>
    expect(createOrderSchema.safeParse({ ...valid, lines: [] }).success).toBe(false));
  it.each([0, -1, 2.5])('rejects invalid quantity %s', (quantity) => {
    expect(
      createOrderSchema.safeParse({
        ...valid,
        lines: [{ sku: 'MUG-WHITE', orderedQuantity: quantity }],
      }).success,
    ).toBe(false);
  });
  it('rejects duplicate SKU lines', () =>
    expect(
      createOrderSchema.safeParse({ ...valid, lines: [...valid.lines, ...valid.lines] }).success,
    ).toBe(false));
  it('rejects client-supplied status and prepared quantities', () => {
    expect(createOrderSchema.safeParse({ ...valid, status: 'HANDED_OVER_TO_DHL' }).success).toBe(
      false,
    );
    expect(
      createOrderSchema.safeParse({
        ...valid,
        lines: [{ ...valid.lines[0], preparedQuantity: 10 }],
      }).success,
    ).toBe(false);
  });
  it('validates filters', () => {
    expect(orderQuerySchema.parse({}).scope).toBe('all');
    expect(orderQuerySchema.safeParse({ status: 'DELIVERED' }).success).toBe(false);
  });
});
