import { api, tokenStore } from './api.js';
import type { Basket, Customer } from './types.js';

// The logged-in customer and the number of items in their basket, shared by every page
export const session = $state({
	customer: null as Customer | null,
	basketCount: 0,
	ready: false
});

export async function loadSession() {
	if (!tokenStore.get()) {
		session.ready = true;
		return;
	}
	try {
		session.customer = await api<Customer>('GET', '/customers/me');
		await refreshBasketCount();
	} catch {
		tokenStore.clear();
		session.customer = null;
	} finally {
		session.ready = true;
	}
}

export async function refreshBasketCount() {
	if (!session.customer) return;
	const basket = await api<Basket>('GET', '/basket');
	session.basketCount = basket.count;
}

export async function startSession(token: string, customer: Customer) {
	tokenStore.set(token);
	session.customer = customer;
	await refreshBasketCount();
}

export function logout() {
	tokenStore.clear();
	session.customer = null;
	session.basketCount = 0;
}
