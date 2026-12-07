import { canMarkReady, type QuantityLine } from './orderRules.js';

export const demoScenarios = [
  'NORMAL',
  'QUANTITY_SHORTAGE',
  'WRONG_SKU',
  'QUALITY_ISSUE',
  'PROCESSING_DELAY',
  'MULTIPLE_EXCEPTIONS',
] as const;
export type DemoScenario = (typeof demoScenarios)[number];
export const demoOrderPrefix = 'SUP-DEMO-';
export function isDemoOrder(id: string): boolean {
  return id.startsWith(demoOrderPrefix) || /^SUP-010[1-9]$/.test(id);
}
export function canCollect(
  status: string,
  pickupStatus: string | undefined,
  lines: QuantityLine[],
  openExceptions: number,
): boolean {
  return (
    status === 'READY_FOR_PICKUP' &&
    pickupStatus === 'CONFIRMED' &&
    canMarkReady(lines, openExceptions)
  );
}
export function planPreparation(scenario: DemoScenario, orderedQuantity: number, index: number) {
  const affected = scenario === 'MULTIPLE_EXCEPTIONS' ? index < 2 : index === 0;
  const type =
    !affected || scenario === 'NORMAL' || scenario === 'PROCESSING_DELAY'
      ? null
      : scenario === 'MULTIPLE_EXCEPTIONS'
        ? index === 0
          ? 'QUANTITY_SHORTAGE'
          : 'QUALITY_ISSUE'
        : scenario;
  return { preparedQuantity: type ? Math.floor(orderedQuantity * 0.8) : orderedQuantity, type };
}
