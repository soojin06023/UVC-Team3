<script lang="ts">
	// Listing page of the wireflow: italic title, short line under it, a grid of white product cards
	import { api } from '#lib/api.js';
	import { groupProducts } from '#lib/catalogue.js';
	import ProductCard from './ProductCard.svelte';
	import type { Product } from '#lib/types.js';

	let { title, lead, query }: { title: string; lead: string; query: string } = $props();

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

<h1>{title}</h1>
<p class="lead">{lead}</p>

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
