import { z } from 'zod';

// Customer order statuses, in the order of the normal (happy) flow:
// paid → warehouse picks → PRINTZ prints → DHL ships → DHL delivers → customer confirms receipt
export const ORDER_STATUSES = [
  'PLACED',
  'PICKING',
  'PRINTING',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'PICKING',
  PICKING: 'PRINTING',
  PRINTING: 'SHIPPED',
  SHIPPED: 'DELIVERED',
  DELIVERED: 'COMPLETED',
};

export function nextOrderStatus(current: string): OrderStatus | null {
  return NEXT_STATUS[current as OrderStatus] ?? null;
}

/** The customer can confirm receipt once the parcel is on its way (UCD: "Confirm order received"). */
export function canConfirmReceived(status: string): boolean {
  return status === 'SHIPPED' || status === 'DELIVERED';
}

/** Complaints and returns are possible once the order has left PRINTZ. */
export function canComplain(status: string): boolean {
  return status === 'SHIPPED' || status === 'DELIVERED' || status === 'COMPLETED';
}

export const PROMISED_WORKING_DAYS = 5; // CT-13: promised lead time of 5 working days

/** Adds working days (Monday to Friday), keeping the time of day. */
export function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) left--;
  }
  return d;
}

/** WEB-nnnn, the number the other services and the control tower use (WS-03). */
export function formatOrderNo(n: number): string {
  return `WEB-${String(n).padStart(4, '0')}`;
}

export function formatInvoiceNo(n: number): string {
  return `INV-${String(n).padStart(4, '0')}`;
}

/** Highest number in a list of PREFIX-nnnn ids, or `fallback` when there is none. */
export function highestNumber(ids: string[], fallback: number): number {
  return ids.reduce((max, id) => Math.max(max, Number(id.split('-').pop()) || 0), fallback);
}

// Wireflow checkout: card, the fast-checkout wallets (PayPal, Apple Pay, Google Pay), iDEAL, and invoice for B2B
export const PAYMENT_METHODS = ['CARD', 'PAYPAL', 'APPLEPAY', 'GOOGLEPAY', 'IDEAL', 'INVOICE'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Paying on invoice is only for business (B2B) accounts. */
export function checkPaymentMethod(accountType: string, method: PaymentMethod): string | null {
  if (method === 'INVOICE' && accountType !== 'B2B') return 'Paying on invoice is only available for business accounts';
  return null;
}

// ---------- Prices ----------

export const DELIVERY_CENTS = 499; // standard delivery

// Discount codes for the "Have a discount code?" field: percentage off the items
export const DISCOUNT_CODES: Record<string, number> = {
  WELCOME10: 10,
  XMAS15: 15,
};

/** The percentage of a discount code, or null when the code doesn't exist (case doesn't matter). */
export function discountPercent(code: string | undefined | null): number | null {
  if (!code) return null;
  return DISCOUNT_CODES[code.trim().toUpperCase()] ?? null;
}

/** Subtotal of the items, the discount, delivery and what the customer pays. All in cents. */
export function priceOrder(items: { quantity: number; priceCents: number }[], code?: string | null) {
  const subtotalCents = items.reduce((sum, i) => sum + i.quantity * i.priceCents, 0);
  const percent = discountPercent(code) ?? 0;
  const discountCents = Math.round((subtotalCents * percent) / 100);
  const deliveryCents = items.length ? DELIVERY_CENTS : 0;
  return { subtotalCents, discountCents, deliveryCents, totalCents: subtotalCents - discountCents + deliveryCents };
}

const addressSchema = z.object({
  street: z.string().trim().min(1, 'Street and house number are required').max(160),
  postcode: z.string().trim().min(1, 'Postcode is required').max(12),
  city: z.string().trim().min(1, 'City is required').max(80),
  country: z.string().trim().length(2, 'Country must be a 2-letter code, e.g. NL').toUpperCase(),
});

export const checkoutSchema = z.object({
  email: z.string().trim().email('Enter a valid e-mail address'),
  name: z.string().trim().min(1, 'Name is required').max(100).optional(),
  phone: z.string().trim().min(6, 'Enter a phone number').max(30),
  deliveryAddress: addressSchema,
  invoiceAddress: addressSchema.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS, { message: `paymentMethod must be one of ${PAYMENT_METHODS.join(', ')}` }),
  discountCode: z.string().trim().max(30).optional().transform((v) => v || undefined),
  // Demo switch for use case alternative path A1: the payment provider refuses the payment
  simulatePaymentFailure: z.boolean().optional(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { message: `status must be one of ${ORDER_STATUSES.join(', ')}` }),
});

export const complaintSchema = z.object({
  type: z.enum(['complaint', 'return']),
  message: z.string().trim().min(10, 'Tell us a bit more (at least 10 characters)').max(2000),
});

export const feedQuerySchema = z.object({
  since: z.coerce.date().optional(),
});
