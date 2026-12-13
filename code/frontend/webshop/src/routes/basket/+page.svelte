<script lang="ts">
	import { api } from '#lib/api.js';
	import { designOf, euro } from '#lib/format.js';
	import { session } from '#lib/session.svelte.js';
	import ItemNote from '#lib/components/ItemNote.svelte';
	import ProductArt from '#lib/components/ProductArt.svelte';
	import RequireLogin from '#lib/components/RequireLogin.svelte';
	import Totals from '#lib/components/Totals.svelte';
	import type { Basket } from '#lib/types.js';

	let basket = $state<Basket | null>(null);
	let error = $state('');
	let busyId = $state<number | null>(null);

	function show(b: Basket) {
		basket = b;
		session.basketCount = b.count;
	}

	$effect(() => {
		if (!session.customer) return;
		api<Basket>('GET', '/basket').then(show).catch((e) => (error = e.message));
	});

	async function setQuantity(id: number, quantity: number) {
		if (quantity < 1) return;
		busyId = id;
		error = '';
		try {
			show(await api<Basket>('PATCH', `/basket/items/${id}`, { quantity }));
		} catch (e) {
			error = (e as Error).message;
			show(await api<Basket>('GET', '/basket'));
		} finally {
			busyId = null;
		}
	}

	async function remove(id: number) {
		busyId = id;
		try {
			show(await api<Basket>('DELETE', `/basket/items/${id}`));
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busyId = null;
		}
	}

	// A product can sell out while it sits in the basket (use case 5.4, A2)
	const short = $derived(basket?.items.some((i) => i.quantity > i.product.availableQty) ?? false);
</script>

<svelte:head><title>Basket · Gifts4U</title></svelte:head>

<RequireLogin what="your basket">
	<div class="title">
		<h1>Basket</h1>
		{#if basket}<span class="count">{basket.count} item{basket.count === 1 ? '' : 's'}</span>{/if}
	</div>
	{#if error}<p class="alert error" role="alert">{error}</p>{/if}

	{#if !basket}
		<p class="lead">Loading…</p>
	{:else if !basket.items.length}
		<div class="card empty">
			<p>Your basket is empty.</p>
			<a class="btn" href="/custom">Make a gift</a>
		</div>
	{:else}
		<div class="wrap">
			<ul class="card items">
				{#each basket.items as item (item.id)}
					<li>
						<div class="thumb">
							<ProductArt
								type={item.product.productType}
								colour={item.product.colour}
								design={designOf(item.product)}
								text={item.customText}
								image={item.imageUrl}
								size="sm"
							/>
						</div>
						<div class="info">
							<a href="/shop/{item.sku}">{item.product.name}</a>
							<ItemNote product={item.product} customText={item.customText} imageUrl={item.imageUrl} />
							<div class="controls">
								<button aria-label="One less" disabled={busyId === item.id || item.quantity <= 1} onclick={() => setQuantity(item.id, item.quantity - 1)}>−</button>
								<span aria-live="polite">{item.quantity}</span>
								<button aria-label="One more" disabled={busyId === item.id || item.quantity >= item.product.availableQty} onclick={() => setQuantity(item.id, item.quantity + 1)}>+</button>
								<button class="remove" disabled={busyId === item.id} onclick={() => remove(item.id)}>Remove</button>
							</div>
							{#if item.quantity > item.product.availableQty}
								<span class="badge danger">Only {item.product.availableQty} available, please lower the quantity</span>
							{/if}
						</div>
						<span class="price line">{euro(item.quantity * item.product.priceCents)}</span>
					</li>
				{/each}
			</ul>

			<aside class="card summary">
				<h2>Order summary</h2>
				<Totals
					subtotalCents={basket.subtotalCents}
					deliveryCents={basket.deliveryCents}
					totalCents={basket.totalCents}
					totalLabel="Total:"
				/>
				{#if short}
					<p class="alert error small">Some gifts are no longer available in this quantity. Change your basket to continue.</p>
				{/if}
				<a class="btn block go" class:disabled={short} aria-disabled={short} href="/checkout">Continue to checkout</a>
			</aside>
		</div>
	{/if}
	<a class="back" href="/shop">← Continue shopping</a>
</RequireLogin>

<style>
	.title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		max-width: 640px;
	}
	.count {
		font-family: var(--serif);
		font-size: 0.9rem;
		color: #6b4456;
	}
	.wrap {
		display: grid;
		gap: 0.75rem;
		max-width: 640px;
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0.5rem 1.25rem;
	}
	.items li {
		display: grid;
		grid-template-columns: 64px 1fr auto;
		gap: 1rem;
		align-items: center;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--line);
	}
	.items li:last-child {
		border-bottom: none;
	}
	.info a {
		color: var(--ink);
		text-decoration: none;
		font-family: var(--serif);
		font-size: 1.05rem;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-top: 0.3rem;
		font-size: 0.85rem;
	}
	.controls button {
		border: none;
		background: #fff1f6;
		width: 24px;
		height: 24px;
		border-radius: 3px;
		cursor: pointer;
		color: var(--ink);
	}
	.controls button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.controls .remove {
		width: auto;
		background: none;
		color: var(--muted);
		font-family: var(--serif);
		font-size: 0.8rem;
	}
	.line {
		font-weight: 700;
	}
	.go {
		margin-top: 1rem;
	}
	.btn.disabled {
		pointer-events: none;
		opacity: 0.5;
	}
	.small {
		font-size: 0.85rem;
		margin-top: 0.75rem;
	}
	.empty {
		max-width: 640px;
		text-align: center;
		padding: 2rem;
	}
</style>
