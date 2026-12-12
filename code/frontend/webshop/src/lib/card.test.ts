import { describe, expect, it } from 'vitest';
import { checkCard, luhn } from './card.js';

describe('card checks', () => {
	const ok = { number: '4242 4242 4242 4242', expiry: '12 / 30', cvc: '123', name: 'Jan de Vries' };
	const now = new Date('2026-12-06');

	it('accepts a valid test card', () => {
		expect(luhn(ok.number)).toBe(true);
		expect(checkCard(ok, now)).toBeNull();
	});

	it('rejects a mistyped number', () => {
		expect(checkCard({ ...ok, number: '4242 4242 4242 4241' }, now)).toMatch(/card number/);
	});

	it('rejects an expired card, but not one that expires this month', () => {
		expect(checkCard({ ...ok, expiry: '11/26' }, now)).toMatch(/expired/);
		expect(checkCard({ ...ok, expiry: '12/26' }, now)).toBeNull();
	});
});
