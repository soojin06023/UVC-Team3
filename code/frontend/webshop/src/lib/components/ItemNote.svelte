<script lang="ts">
	import { variantLabel } from '#lib/format.js';
	import type { Product } from '#lib/types.js';

	// "Your photo · White ceramic" line under an item in basket, checkout and receipt
	let { product, customText, imageUrl }: { product: Product; customText?: string | null; imageUrl?: string | null } =
		$props();
	const parts = $derived(
		[imageUrl ? 'Your photo' : null, customText ? `“${customText}”` : null, variantLabel(product)].filter(Boolean)
	);
</script>

<span class="note">{parts.join(' · ')}</span>

<style>
	.note {
		display: block;
		font-size: 0.8rem;
		color: var(--muted);
		font-family: var(--serif);
	}
</style>
