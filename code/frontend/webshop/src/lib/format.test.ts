import { describe, expect, it } from 'vitest';
import { designOf, euro, percentOff, statusLabel, variantLabel, vatIncluded } from './format.js';

describe('format', () => {
	it('shows prices in euros, Dutch style', () => {
		expect(euro(1495).replace(/\s/g, ' ')).toBe('€ 14,95');
	});

	it('works out the VAT included in a price', () => {
		expect(vatIncluded(12100)).toBe(2100);
	});

	it('gives customer-friendly status names', () => {
		expect(statusLabel('PRINTING')).toBe('Being printed');
		expect(statusLabel('CANCELLED')).toBe('Cancelled');
	});

	it('works out the percentage off of a discounted gift', () => {
		expect(percentOff({ priceCents: 599, originalPriceCents: 666 })).toBe(10);
		expect(percentOff({ priceCents: 599, originalPriceCents: null })).toBe(0);
	});

	it('draws Christmas gifts festive and custom gifts plain', () => {
		expect(designOf({ collection: 'christmas', personalisable: false })).toBe('festive');
		expect(designOf({ collection: null, personalisable: true })).toBe('plain');
	});

	it('describes a variant by size and colour', () => {
		expect(variantLabel({ size: 'L', colour: 'white' })).toBe('L · white');
		expect(variantLabel({ size: null, colour: 'brown' })).toBe('brown');
	});
});
