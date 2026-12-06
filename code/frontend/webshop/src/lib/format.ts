import type { OrderStatus } from './types.js';

const euroFormat = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
export const euro = (cents: number) => euroFormat.format(cents / 100);

/** VAT (21%) that is included in a price. */
export const vatIncluded = (cents: number) => Math.round(cents - cents / 1.21);

export const date = (iso: string | null | undefined) =>
	iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';

export const PRODUCT_TYPES: Record<string, { label: string; plural: string }> = {
	mug: { label: 'Mug', plural: 'Mugs' },
	chocolate: { label: 'Chocolate', plural: 'Chocolates' },
	plush: { label: 'Plush', plural: 'Plush' },
	frame: { label: 'Frame', plural: 'Frames' },
	shirt: { label: 'T-shirt', plural: 'T-shirts' },
	cushion: { label: 'Cushion', plural: 'Cushions' }
};

/** Percentage off for a discounted gift, e.g. 10 for 6,66 → 5,99. */
export const percentOff = (p: { priceCents: number; originalPriceCents: number | null }) =>
	p.originalPriceCents ? Math.round((1 - p.priceCents / p.originalPriceCents) * 100) : 0;

/** Which drawing a product gets: festive for Christmas, a print for other fixed designs. */
export const designOf = (p: { collection: string | null; personalisable: boolean }) =>
	p.collection === 'christmas' ? 'festive' : p.personalisable ? 'plain' : 'print';

export const COLOURS: Record<string, string> = {
	white: '#ffffff',
	black: '#2b2b33',
	red: '#d64545',
	grey: '#9aa0a8',
	brown: '#a0703c',
	orange: '#f4a259',
	yellow: '#f2c94c',
	wood: '#c8a27a'
};

// Customer-facing steps; the codes are the ones the control tower sees
export const ORDER_STEPS: { status: OrderStatus; label: string; hint: string }[] = [
	{ status: 'PLACED', label: 'Ordered', hint: 'We received your order and payment' },
	{ status: 'PICKING', label: 'Being prepared', hint: 'The warehouse collects your products' },
	{ status: 'PRINTING', label: 'Being printed', hint: 'PRINTZ adds your personal design' },
	{ status: 'SHIPPED', label: 'On its way', hint: 'DHL is bringing your parcel' },
	{ status: 'DELIVERED', label: 'Delivered', hint: 'Your parcel has arrived' },
	{ status: 'COMPLETED', label: 'Completed', hint: 'You confirmed you received it' }
];

export const statusLabel = (status: string) =>
	status === 'CANCELLED' ? 'Cancelled' : (ORDER_STEPS.find((s) => s.status === status)?.label ?? status);

export const PAYMENT_LABELS: Record<string, string> = {
	CARD: 'Credit or debit card',
	PAYPAL: 'PayPal',
	APPLEPAY: 'Apple Pay',
	GOOGLEPAY: 'Google Pay',
	IDEAL: 'iDEAL',
	INVOICE: 'On invoice (30 days)'
};

/** Describes the variant, e.g. "L · white". */
export const variantLabel = (p: { size: string | null; colour: string }) =>
	[p.size, p.colour].filter(Boolean).join(' · ');

/** Short line under a product, as in the wireflow: "Your photo · White ceramic", "Festive design". */
export const productNote = (p: { personalisable: boolean; collection: string | null; originalPriceCents: number | null }) =>
	p.personalisable ? 'Personalize' : p.collection === 'christmas' ? 'Festive design' : p.originalPriceCents ? 'On sale' : 'Fixed design';
