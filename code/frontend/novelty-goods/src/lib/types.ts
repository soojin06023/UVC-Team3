export type Status = 'RECEIVED' | 'PROCESSING' | 'READY_FOR_PICKUP' | 'HANDED_OVER_TO_DHL';
export type ExceptionType =
  'QUANTITY_SHORTAGE' | 'WRONG_SKU' | 'QUALITY_ISSUE' | 'PROCESSING_DELAY';
export interface Line {
  id: number;
  sku: string;
  orderedQuantity: number;
  preparedQuantity: number;
  outstandingQuantity: number;
}
export interface SupplierException {
  id: number;
  type: ExceptionType;
  description: string;
  createdAt: string;
  resolvedAt: string | null;
  active: boolean;
  impact: 'Amount' | 'Quality' | 'Time';
  sku: string | null;
  affectedQuantity?: number | null;
}
export interface Shipment {
  id: string;
  deliveryReference: string;
  trackingNumber: string | null;
  pickupStatus: 'REQUESTED' | 'CONFIRMED' | 'COLLECTED';
  collectedAt: string | null;
}
export interface Order {
  id: string;
  status: Status;
  receivedAt: string;
  expectedReadyAt: string | null;
  updatedAt: string;
  processingStartedAt: string | null;
  processingCompletedAt: string | null;
  lines: Line[];
  exceptions: SupplierException[];
  shipment: Shipment | null;
  orderedQuantity: number;
  preparedQuantity: number;
  outstandingQuantity: number;
  preparationPercentage: number;
  activeExceptionCount: number;
  completeHandover: boolean;
  demoOnly?: boolean;
}
export interface User {
  id: number;
  email: string;
  role: 'USER' | 'ADMIN';
}
export const statusLabels: Record<Status, string> = {
  RECEIVED: 'Received',
  PROCESSING: 'Processing',
  READY_FOR_PICKUP: 'Ready for pickup',
  HANDED_OVER_TO_DHL: 'Handed over to DHL',
};
export const exceptionLabels: Record<ExceptionType, string> = {
  QUANTITY_SHORTAGE: 'Quantity shortage',
  WRONG_SKU: 'Wrong SKU',
  QUALITY_ISSUE: 'Quality issue',
  PROCESSING_DELAY: 'Processing delay',
};
export function dateTime(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Hong_Kong',
        hourCycle: 'h23',
      }).format(new Date(value))
    : 'Not available';
}
export function qty(value: number) {
  return new Intl.NumberFormat('en-GB').format(value);
}

export function isOverdue(order: Order, now: string): boolean {
  return (
    order.status === 'PROCESSING' &&
    order.expectedReadyAt !== null &&
    Date.parse(order.expectedReadyAt) < Date.parse(now)
  );
}
