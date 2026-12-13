import { describe, expect, it } from 'vitest';
import { groupProducts, stockLevel } from './catalogue.js';
import type { Product } from './types.js';

const p = (sku: string, name: string, priceCents: number, availableQty: number): Product => ({
	sku,
	name,
	description: '',
	productType: 'mug',
	size: null,
	colour: 'white',
	priceCents,
	originalPriceCents: null,
	collection: null,
	personalisable: true,
	imageUrl: null,
	availableQty
});

describe('groupProducts', () => {
	const groups = groupProducts([
		p('MUG-S-WHT', 'Classic mug', 1295, 0),
		p('MUG-L-WHT', 'Classic mug', 1495, 5),
		p('MUG-TRAVEL', 'Travel mug', 1995, 3)
	]);

	it('makes one card per product with its SKUs as variants', () => {
		expect(groups.map((g) => g.variants.length)).toEqual([2, 1]);
	});

	it('shows the lowest price and an in-stock variant on the card', () => {
		expect(groups[0].fromCents).toBe(1295);
		expect(groups[0].cover.sku).toBe('MUG-L-WHT');
	});
});

describe('stockLevel (WS-01)', () => {
	it('marks 0 as out of stock', () => {
		expect(stockLevel(0)).toEqual({ label: 'Out of stock', tone: 'danger' });
	});
	it('warns when only a few are left', () => {
		expect(stockLevel(4).tone).toBe('warn');
		expect(stockLevel(40).tone).toBe('ok');
	});
});
