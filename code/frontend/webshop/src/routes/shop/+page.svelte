<script lang="ts">
	import { page } from '$app/state';
	import { PRODUCT_TYPES } from '#lib/format.js';
	import ProductPage from '#lib/components/ProductPage.svelte';

	const type = $derived(page.url.searchParams.get('type') ?? '');
	const q = $derived(page.url.searchParams.get('q') ?? '');
	const query = $derived(
		'?' + new URLSearchParams({ ...(type ? { type } : {}), ...(q ? { q } : {}) }).toString()
	);
	const title = $derived(q ? `Results for “${q}”` : type ? (PRODUCT_TYPES[type]?.plural ?? type) : 'All gifts');
</script>

<svelte:head><title>{title} · Gifts4U</title></svelte:head>

<div class="filters" role="navigation" aria-label="Product types">
	<a class="chip" class:active={!type && !q} href="/shop">All</a>
	{#each Object.entries(PRODUCT_TYPES) as [key, info] (key)}
		<a class="chip" class:active={type === key} href="/shop?type={key}">{info.plural}</a>
	{/each}
</div>

<ProductPage {title} lead="Every custom gift can carry your own photo or text." {query} />

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-bottom: 1rem;
	}
	.chip {
		padding: 0.3rem 0.85rem;
		border-radius: 999px;
		background: #ffffffaa;
		color: var(--brand);
		text-decoration: none;
		font-family: var(--serif);
		font-size: 0.9rem;
	}
	.chip.active,
	.chip:hover {
		background: var(--brand);
		color: white;
	}
</style>
