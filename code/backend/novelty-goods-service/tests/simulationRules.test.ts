import { describe, expect, it } from 'vitest';
import { planScenario, planRecovery, type SimulationOrder, type SimulationPlan } from '../src/domain/simulationRules.js';

const original = (): SimulationOrder => ({
  status: 'PROCESSING',
  lines: [
    { id: 1, sku: 'SHIRT-CUSTOM-M-WHT', orderedQuantity: 100, preparedQuantity: 0 },
    { id: 2, sku: 'MUG-CUSTOM-WHT', orderedQuantity: 50, preparedQuantity: 0 },
  ],
  exceptions: [],
});
function materialise(order: SimulationOrder, plan: SimulationPlan): SimulationOrder {
  return {
    ...order,
    lines: order.lines.map((line) => ({
      ...line,
      preparedQuantity: plan.input.lines.find((item) => item.sku === line.sku)!.preparedQuantity,
    })),
    exceptions: plan.input.exceptions.map((item, index) => ({
      id: index + 10,
      orderLineId: order.lines.find((line) => line.sku === item.sku)!.id,
      type: item.type,
      description: item.description,
      affectedQuantity: item.affectedQuantity ?? null,
    })),
  };
}

describe('integrated supplier simulation rules', () => {
  it('prepares all actual ordered SKUs for NORMAL', () => {
    const plan = planScenario(original(), 'NORMAL');
    expect(plan.input.lines.map((line) => line.preparedQuantity)).toEqual([100, 50]);
    expect(plan.input.exceptions).toEqual([]);
  });
  it.each(['QUALITY_ISSUE', 'QUANTITY_SHORTAGE', 'WRONG_SKU'] as const)('creates a targeted %s with an exact quantity', (scenario) => {
    const plan = planScenario(original(), scenario, 'SHIRT-CUSTOM-M-WHT', 10);
    expect(plan.input.lines.map((line) => line.preparedQuantity)).toEqual([90, 50]);
    expect(plan.input.exceptions).toEqual([expect.objectContaining({ type: scenario, sku: 'SHIRT-CUSTOM-M-WHT', affectedQuantity: 10 })]);
  });
  it('rejects unknown SKU and excessive affected quantity', () => {
    expect(() => planScenario(original(), 'QUALITY_ISSUE', 'UNKNOWN', 10)).toThrow('Target SKU');
    expect(() => planScenario(original(), 'QUALITY_ISSUE', 'SHIRT-CUSTOM-M-WHT', 101)).toThrow('Affected quantity');
  });
  it('cannot overwrite started preparation or an active issue', () => {
    const order = original();
    order.lines[0].preparedQuantity = 1;
    expect(() => planScenario(order, 'NORMAL')).toThrow('untouched');
    const active = materialise(original(), planScenario(original(), 'QUALITY_ISSUE'));
    expect(() => planScenario(active, 'NORMAL')).toThrow('untouched');
  });
  it('rejects non-processing orders', () => {
    expect(() => planScenario({ ...original(), status: 'RECEIVED' }, 'NORMAL')).toThrow('Start');
  });
  it('keeps the other SKU exception and quantities when one is resolved', () => {
    const order = materialise(original(), planScenario(original(), 'MULTIPLE_EXCEPTIONS'));
    const recovered = planRecovery(order, order.exceptions[0].id);
    expect(recovered.input.lines.map((line) => line.preparedQuantity)).toEqual([100, 40]);
    expect(recovered.input.exceptions).toHaveLength(1);
    expect(recovered.input.exceptions[0].type).toBe('QUALITY_ISSUE');
  });
  it('allocates disjoint issues even when only one SKU is ordered', () => {
    const order = original();
    order.lines = [{ id: 1, sku: 'SHIRT', orderedQuantity: 2, preparedQuantity: 0 }];
    const active = materialise(order, planScenario(order, 'MULTIPLE_EXCEPTIONS'));
    expect(active.lines[0].preparedQuantity).toBe(0);
    const recovery = planRecovery(active, active.exceptions[0].id);
    expect(recovery.input.lines[0].preparedQuantity).toBe(1);
    expect(recovery.input.exceptions).toHaveLength(1);
    order.lines[0].orderedQuantity = 1;
    expect(() => planScenario(order, 'MULTIPLE_EXCEPTIONS')).toThrow('at least two');
  });
  it('requires explicit replacement quantities when legacy affected counts are unknown', () => {
    const order = materialise(original(), planScenario(original(), 'QUALITY_ISSUE'));
    order.exceptions[0].affectedQuantity = null;
    expect(() => planRecovery(order, 10)).toThrow('replacementQuantity');
    expect(planRecovery(order, 10, 5).input.lines[0].preparedQuantity).toBe(85);
  });
  it('does not count units reserved by another active exception twice', () => {
    const order = materialise(original(), planScenario(original(), 'QUALITY_ISSUE', undefined, 10));
    order.exceptions.push({ id: 99, orderLineId: 1, type: 'WRONG_SKU', affectedQuantity: 10, description: 'Same 10 units' });
    expect(() => planRecovery(order, 10)).toThrow('conflict');
    expect(planRecovery(order, 10, 0).input.lines[0].preparedQuantity).toBe(90);
  });
  it('requires an active exception belonging to the order', () => {
    expect(() => planRecovery(original(), 999)).toThrow('not active');
  });
  it('simulates delayed preparation without modifying timestamps', () => {
    const plan = planScenario(original(), 'PROCESSING_DELAY', undefined, 10);
    expect(plan.simulatedDelay).toBe(true);
    expect(plan.input.lines[0].preparedQuantity).toBe(90);
    expect(plan.input.exceptions).toEqual([]);
    const order = materialise(original(), plan);
    order.exceptions.push({ id: 42, orderLineId: null, type: 'PROCESSING_DELAY', description: 'Delay', affectedQuantity: null });
    expect(planRecovery(order, 42).input.lines[0].preparedQuantity).toBe(100);
  });
  it('will not finish a delayed order with unresolved SKU issues', () => {
    const order = materialise(original(), planScenario(original(), 'QUALITY_ISSUE'));
    order.exceptions.push({ id: 42, orderLineId: null, type: 'PROCESSING_DELAY', description: 'Delay', affectedQuantity: null });
    expect(() => planRecovery(order, 42)).toThrow('Resolve the SKU exceptions');
  });
});
