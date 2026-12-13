import type { Product } from './types.js';

/** The wireflow page a product belongs to, for the breadcrumb and the "back" link. */
export function collectionOf(p: Pick<Product, 'collection' | 'originalPriceCents' | 'personalisable'>) {
	if (p.collection === 'christmas') return { href: '/christmas', label: 'Christmas selection' };
	if (p.originalPriceCents) return { href: '/discounts', label: 'Discounted gifts' };
	if (p.personalisable) return { href: '/custom', label: 'Custom gifts' };
	return { href: '/shop', label: 'All gifts' };
}
