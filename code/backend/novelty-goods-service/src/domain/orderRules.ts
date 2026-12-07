export const orderStatuses = [
  'RECEIVED',
  'PROCESSING',
  'READY_FOR_PICKUP',
  'HANDED_OVER_TO_DHL',
] as const;
export const exceptionTypes = [
  'QUANTITY_SHORTAGE',
  'WRONG_SKU',
  'QUALITY_ISSUE',
  'PROCESSING_DELAY',
] as const;
export type ExceptionType = (typeof exceptionTypes)[number];

export interface QuantityLine {
  orderedQuantity: number;
  preparedQuantity: number;
}

export function outstandingQuantity(line: QuantityLine): number {
  return line.orderedQuantity - line.preparedQuantity;
}

export function allLinesPrepared(lines: QuantityLine[]): boolean {
  return (
    lines.length > 0 &&
    lines.every(
      (line) =>
        Number.isInteger(line.orderedQuantity) &&
        line.orderedQuantity > 0 &&
        line.preparedQuantity === line.orderedQuantity,
    )
  );
}

export function canMarkReady(lines: QuantityLine[], openExceptions: number): boolean {
  return allLinesPrepared(lines) && openExceptions === 0;
}

export function exceptionImpact(type: ExceptionType): 'Amount' | 'Quality' | 'Time' {
  if (type === 'QUANTITY_SHORTAGE') return 'Amount';
  if (type === 'PROCESSING_DELAY') return 'Time';
  return 'Quality';
}

// Provisional demo calendar: same local time on the next Mon-Fri day in Hong Kong.
// Hong Kong uses UTC+8 year-round. Public holidays are not included.
export function nextWorkingDay(start: Date): Date {
  const local = new Date(start.getTime() + 8 * 60 * 60 * 1000);
  do {
    local.setUTCDate(local.getUTCDate() + 1);
  } while (local.getUTCDay() === 0 || local.getUTCDay() === 6);
  return new Date(local.getTime() - 8 * 60 * 60 * 1000);
}

export function isProcessingDelayed(
  start: Date | null,
  completed: Date | null,
  now = new Date(),
): boolean {
  return start !== null && (completed ?? now).getTime() > nextWorkingDay(start).getTime();
}
