<script lang="ts">
	// Listing page of the wireflow: italic title, short line under it, a grid of white product cards
	import { api } from '#lib/api.js';
	import { groupProducts } from '#lib/catalogue.js';
	import ProductCard from './ProductCard.svelte';
	import type { Product } from '#lib/types.js';

	let {
		title,
		lead,
		query,
		image,
		imageAlt = ''
	}: { title: string; lead: string; query: string; image?: string; imageAlt?: string } = $props();

	let products = $state<Product[]>([]);
	let loading = $state(true);
	let error = $state('');

	$effect(() => {
		const q = query;
		loading = true;
		api<Product[]>('GET', `/products${q}`)
			.then((p) => {
				products = p;
				error = '';
			})
			.catch((e) => (error = e.message))
			.finally(() => (loading = false));
	});

	const groups = $derived(groupProducts(products));
</script>

{#if image}
	<header class="banner">
		<div>
			<h1>{title}</h1>
			<p class="lead">{lead}</p>
		</div>
		<img src={image} alt={imageAlt} />
	</header>
{:else}
	<h1>{title}</h1>
	<p class="lead">{lead}</p>
{/if}

{#if error}
	<p class="alert error">{error}</p>
{:else if loading && !products.length}
	<p class="lead">Loading gifts…</p>
{:else if !groups.length}
	<p class="card">Nothing here yet. <a href="/shop">See all gifts</a></p>
{/if}

<div class="grid">
	{#each groups as group (group.key)}
		<ProductCard {group} />
	{/each}
</div>

<style>
	.banner {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: end;
		gap: 1rem;
		background: linear-gradient(120deg, #fdd2df, #fff3f7);
		border-radius: 4px;
		padding: 1.25rem 1.5rem 0;
		margin-bottom: 1.25rem;
		overflow: hidden;
	}
	.banner > div {
		align-self: center;
		padding-bottom: 1.25rem;
	}
	.banner img {
		display: block;
		max-height: 210px;
		max-width: 100%;
	}
	@media (max-width: 640px) {
		.banner {
			grid-template-columns: 1fr;
		}
		.banner img {
			max-height: 160px;
			justify-self: center;
		}
	}
</style>
