import { demoScenarios, type DemoScenario } from './lifecycleRules.js';

export { demoScenarios };
export type SkuExceptionType = 'QUANTITY_SHORTAGE' | 'WRONG_SKU' | 'QUALITY_ISSUE';
export type PreparationSnapshot = {
  lines: { sku: string; preparedQuantity: number }[];
  exceptions: {
    sku: string;
    type: SkuExceptionType;
    description: string;
    affectedQuantity?: number | null;
  }[];
};
export type SimulationOrder = {
  status: string;
  lines: { id: number; sku: string; orderedQuantity: number; preparedQuantity: number }[];
  // The caller supplies active exceptions only, from inside the write transaction.
  exceptions: {
    id: number;
    orderLineId: number | null;
    type: SkuExceptionType | 'PROCESSING_DELAY';
    description: string;
    affectedQuantity: number | null;
  }[];
};
export type SimulationPlan = { input: PreparationSnapshot; simulatedDelay?: boolean };
export class SimulationRuleError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 409) {
    super(message);
  }
}
function reject(message: string): never {
  throw new SimulationRuleError('INVALID_SIMULATION', message);
}
function invalid(message: string): never {
  throw new SimulationRuleError('INVALID_SIMULATION_INPUT', message, 400);
}
function workingOrder(order: SimulationOrder) {
  if (order.status !== 'PROCESSING') reject('Start a regular order before simulating preparation.');
  if (!order.lines.length) reject('The order has no SKU lines.');
}
const descriptions: Record<SkuExceptionType, string> = {
  QUANTITY_SHORTAGE: 'units unavailable; awaiting replenishment',
  WRONG_SKU: 'incorrect units picked; correct replacements required',
  QUALITY_ISSUE: 'units failed quality inspection; replacements required',
};
function affectedDefault(quantity: number) {
  return Math.max(1, Math.ceil(quantity * 0.2));
}

/** Deterministic scenario applied once to an untouched processing order. */
export function planScenario(
  order: SimulationOrder,
  scenario: DemoScenario,
  sku?: string,
  affectedQuantity?: number,
): SimulationPlan {
  workingOrder(order);
  if (order.exceptions.length || order.lines.some((line) => line.preparedQuantity !== 0)) {
    reject('Scenarios require an untouched processing order. Resolve existing issues or use a preparation snapshot.');
  }
  if (scenario === 'NORMAL' && (sku !== undefined || affectedQuantity !== undefined)) {
    invalid('NORMAL does not accept a target SKU or affected quantity.');
  }
  if (scenario === 'MULTIPLE_EXCEPTIONS' && (sku !== undefined || affectedQuantity !== undefined)) {
    invalid('MULTIPLE_EXCEPTIONS allocates its own affected quantities.');
  }
  const sorted = [...order.lines].sort((a, b) => a.id - b.id);
  const selected = sku === undefined ? sorted[0] : sorted.find((line) => line.sku === sku);
  if (!selected) invalid('Target SKU is not part of this order.');
  const lines = sorted.map((line) => ({ sku: line.sku, preparedQuantity: line.orderedQuantity }));
  const exceptions: PreparationSnapshot['exceptions'] = [];
  function hold(target: (typeof sorted)[number], type: SkuExceptionType, amount: number) {
    const line = lines.find((item) => item.sku === target.sku)!;
    if (!Number.isInteger(amount) || amount < 1 || amount > line.preparedQuantity) {
      invalid('Affected quantity must fit within the ordered, currently unallocated units.');
    }
    line.preparedQuantity -= amount;
    exceptions.push({
      sku: target.sku,
      type,
      affectedQuantity: amount,
      description: `Simulated: ${amount} ${descriptions[type]}.`,
    });
  }
  switch (scenario) {
    case 'NORMAL':
      break;
    case 'MULTIPLE_EXCEPTIONS': {
      if (sorted.length > 1) {
        hold(sorted[0], 'QUANTITY_SHORTAGE', affectedDefault(sorted[0].orderedQuantity));
        hold(sorted[1], 'QUALITY_ISSUE', affectedDefault(sorted[1].orderedQuantity));
      } else {
        if (selected.orderedQuantity < 2) invalid('Multiple disjoint exceptions require at least two units.');
        const first = Math.min(selected.orderedQuantity - 1, affectedDefault(selected.orderedQuantity));
        hold(selected, 'QUANTITY_SHORTAGE', first);
        hold(selected, 'QUALITY_ISSUE', Math.min(selected.orderedQuantity - first, affectedDefault(selected.orderedQuantity)));
      }
      break;
    }
    case 'PROCESSING_DELAY': {
      const amount = affectedQuantity ?? affectedDefault(selected.orderedQuantity);
      if (!Number.isInteger(amount) || amount < 1 || amount > selected.orderedQuantity) {
        invalid('Delayed quantity must be between one and the ordered quantity.');
      }
      lines.find((line) => line.sku === selected.sku)!.preparedQuantity -= amount;
      // Do not falsify actual processing timestamps to demonstrate a delay.
      return { input: { lines, exceptions }, simulatedDelay: true };
    }
    default:
      hold(selected, scenario, affectedQuantity ?? affectedDefault(selected.orderedQuantity));
  }
  return { input: { lines, exceptions } };
}

/** Resolve exactly one SKU exception; a delay is closed when processing completes. */
export function planRecovery(order: SimulationOrder, exceptionId: number, replacementQuantity?: number): SimulationPlan {
  workingOrder(order);
  const target = order.exceptions.find((exception) => exception.id === exceptionId);
  if (!target) throw new SimulationRuleError('EXCEPTION_NOT_ACTIVE', 'Exception is not active on this order.', 404);
  const lines = order.lines.map((line) => ({ sku: line.sku, preparedQuantity: line.preparedQuantity }));
  const skuExceptions = order.exceptions.filter((exception) => exception.type !== 'PROCESSING_DELAY');
  if (target.type === 'PROCESSING_DELAY') {
    if (replacementQuantity !== undefined) invalid('Delay recovery does not accept a replacement quantity.');
    if (skuExceptions.length) reject('Resolve the SKU exceptions before completing delayed preparation.');
    // This is an explicit simulation of finishing delayed work, not a change to the clock.
    return { input: { lines: order.lines.map((line) => ({ sku: line.sku, preparedQuantity: line.orderedQuantity })), exceptions: [] } };
  }
  const line = order.lines.find((item) => item.id === target.orderLineId);
  if (!line) reject('This exception has no SKU line. Use the supplier preparation contract.');
  const remaining = skuExceptions.filter((exception) => exception.id !== target.id);
  const sameSku = remaining.filter((exception) => exception.orderLineId === line.id);
  const outstanding = line.orderedQuantity - line.preparedQuantity;
  // The simulator allocates disjoint quantities. The regular API permits overlapping/unknown
  // causes; never guess how many units were replaced when a legacy issue has no count.
  if (target.affectedQuantity === null && replacementQuantity === undefined) {
    invalid('Specify replacementQuantity for an exception without a recorded affected quantity.');
  }
  const amount = replacementQuantity ?? target.affectedQuantity!;
  if (
    !Number.isInteger(amount) ||
    amount < 0 ||
    amount > outstanding ||
    (target.affectedQuantity !== null && amount > target.affectedQuantity)
  ) {
    invalid('Replacement quantity exceeds the outstanding or affected units.');
  }
  const stillAffected = Math.max(0, ...sameSku.map((exception) => exception.affectedQuantity ?? 0));
  if (amount > outstanding - stillAffected || (amount > 0 && sameSku.some((exception) => exception.affectedQuantity === null))) {
    reject('Replacement would conflict with another active issue on this SKU. Supply a verified snapshot or resolve without adding units.');
  }
  lines.find((item) => item.sku === line.sku)!.preparedQuantity += amount;
  const exceptions: PreparationSnapshot['exceptions'] = remaining.map((exception) => {
    const affectedLine = order.lines.find((item) => item.id === exception.orderLineId);
    if (!affectedLine || exception.type === 'PROCESSING_DELAY') reject('Invalid remaining SKU exception.');
    return { sku: affectedLine.sku, type: exception.type, description: exception.description, affectedQuantity: exception.affectedQuantity };
  });
  return { input: { lines, exceptions } };
}
