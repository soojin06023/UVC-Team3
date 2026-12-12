import type { Product } from './types.js';

export interface ProductGroup {
	key: string;
	name: string;
	productType: string;
	description: string;
	variants: Product[];
	fromCents: number;
	inStock: number;
	/** The variant shown on the card: the first one that is in stock */
	cover: Product;
}

/** One card per product (e.g. "Classic mug"), with its SKUs as variants. */
export function groupProducts(products: Product[]): ProductGroup[] {
	const groups = new Map<string, Product[]>();
	for (const p of products) {
		const key = `${p.productType}:${p.name}`;
		groups.set(key, [...(groups.get(key) ?? []), p]);
	}
	return [...groups.entries()].map(([key, variants]) => ({
		key,
		name: variants[0].name,
		productType: variants[0].productType,
		description: variants[0].description,
		variants,
		fromCents: Math.min(...variants.map((v) => v.priceCents)),
		inStock: variants.reduce((sum, v) => sum + v.availableQty, 0),
		cover: variants.find((v) => v.availableQty > 0) ?? variants[0]
	}));
}

export type StockLevel = { label: string; tone: 'ok' | 'warn' | 'danger' };

/** WS-01: show the available quantity; 0 means it can't be ordered. */
export function stockLevel(qty: number): StockLevel {
	if (qty <= 0) return { label: 'Out of stock', tone: 'danger' };
	if (qty < 10) return { label: `Only ${qty} left`, tone: 'warn' };
	return { label: `${qty} in stock`, tone: 'ok' };
}
