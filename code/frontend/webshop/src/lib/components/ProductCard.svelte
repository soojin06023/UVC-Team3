<script lang="ts">
	import ProductArt from './ProductArt.svelte';
	import { designOf, euro, productNote } from '#lib/format.js';
	import { stockLevel, type ProductGroup } from '#lib/catalogue.js';

	// One white card of the wireflow grids: picture, name, price, and "sold out" when there's no stock
	let { group }: { group: ProductGroup } = $props();
	const p = $derived(group.cover);
	const stock = $derived(stockLevel(group.inStock));
	const soldOut = $derived(group.inStock <= 0);
</script>

<a class="card product" class:sold-out={soldOut} href="/shop/{p.sku}">
	<div class="art">
		<ProductArt type={p.productType} colour={p.colour} design={designOf(p)} text={p.personalisable ? 'Your photo' : ''} />
	</div>
	<h3>{group.name}</h3>
	<p class="meta">
		<span>
			{#if p.originalPriceCents}<span class="was">{euro(p.originalPriceCents)}</span>{/if}
			<span class="price">{group.variants.length > 1 ? 'from ' : ''}{euro(group.fromCents)}</span>
		</span>
		{#if soldOut}
			<span class="tag">sold out</span>
		{:else if stock.tone === 'warn'}
			<span class="badge warn">{stock.label}</span>
		{/if}
	</p>
	<p class="note">{productNote(p)}</p>
</a>

<style>
	.product {
		display: flex;
		flex-direction: column;
		color: inherit;
		text-decoration: none;
		padding: 0.9rem;
		transition:
			transform 0.15s,
			box-shadow 0.15s;
	}
	.product:hover {
		transform: translateY(-3px);
		box-shadow: 0 10px 24px rgb(158 42 90 / 20%);
	}
	.sold-out {
		background: #ece6e9;
	}
	.sold-out .art {
		opacity: 0.6;
	}
	.art {
		display: grid;
		place-items: center;
		padding: 0.5rem;
		margin-bottom: 0.4rem;
	}
	h3 {
		font-size: 1.05rem;
		margin: 0.2rem 0 0.15rem;
	}
	.meta {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.4rem;
		margin: 0;
	}
	.was {
		font-size: 0.85rem;
		margin-right: 0.3rem;
	}
	.tag {
		font-family: var(--serif);
		font-style: italic;
		color: var(--brand);
		font-weight: 700;
	}
	.note {
		margin: 0.2rem 0 0;
		font-size: 0.8rem;
		color: var(--muted);
		font-family: var(--serif);
	}
</style>
