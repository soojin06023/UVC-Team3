<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import { stockLevel } from '#lib/catalogue.js';
	import { collectionOf } from '#lib/collections.js';
	import { designOf, euro, percentOff, PRODUCT_TYPES, productNote, variantLabel } from '#lib/format.js';
	import { photoDraft, takeDraft } from '#lib/photoDraft.svelte.js';
	import { refreshBasketCount, session } from '#lib/session.svelte.js';
	import ProductArt from '#lib/components/ProductArt.svelte';
	import type { ProductDetail } from '#lib/types.js';

	let product = $state<ProductDetail | null>(null);
	let error = $state('');
	let quantity = $state(1);
	let customText = $state('');
	let adding = $state(false);
	let added = $state('');
	let addError = $state('');

	const sku = $derived(page.params.sku ?? '');
	const image = $derived(takeDraft(sku));

	$effect(() => {
		const current = sku;
		added = '';
		addError = '';
		api<ProductDetail>('GET', `/products/${encodeURIComponent(current)}`)
			.then((p) => {
				product = p;
				error = '';
				quantity = 1;
			})
			.catch((e) => (error = e.message));
	});

	const stock = $derived(product ? stockLevel(product.availableQty) : null);
	const soldOut = $derived(!product || product.availableQty <= 0);
	const maxText = $derived(product?.limits.maxCustomText ?? 60);
	const typeLabel = $derived(product ? (PRODUCT_TYPES[product.productType]?.label ?? product.productType).toLowerCase() : '');
	const from = $derived(product ? collectionOf(product) : null);
	// Variants of the same product (e.g. T-shirt M and L) vs. the other products of this type
	const sizes = $derived(product?.variants.filter((v) => v.name === product?.name && v.size) ?? []);
	const others = $derived(
		product ? [product, ...product.variants.filter((v) => v.name !== product!.name)].slice(0, 6) : []
	);

	function setQty(n: number) {
		if (!product) return;
		quantity = Math.min(Math.max(1, n), Math.max(1, product.availableQty));
	}

	async function addToBasket() {
		if (!product) return;
		if (!session.customer) {
			goto(`/login?next=${encodeURIComponent(page.url.pathname)}`);
			return;
		}
		adding = true;
		addError = '';
		added = '';
		try {
			await api('POST', '/basket/items', {
				sku: product.sku,
				quantity,
				customText: product.personalisable ? customText.trim() || undefined : undefined,
				imageUrl: product.personalisable ? (image ?? undefined) : undefined
			});
			await refreshBasketCount();
			added = `${quantity} × ${product.name} added to your basket.`;
			customText = '';
			photoDraft.sku = '';
			photoDraft.image = null;
			quantity = 1;
		} catch (e) {
			addError = (e as Error).message;
		} finally {
			adding = false;
		}
	}
</script>

<svelte:head><title>{product?.name ?? 'Gift'} · Gifts4U</title></svelte:head>

{#if error}
	<p class="alert error">{error}</p>
{:else if product && from}
	<p class="crumbs"><a href={from.href}>{from.label}</a> / {PRODUCT_TYPES[product.productType]?.label ?? product.productType}</p>
	<h1>{product.personalisable ? product.name : `Find your favorite ${typeLabel}`}</h1>

	<section class="card main">
		<div class="preview">
			<ProductArt
				type={product.productType}
				colour={product.colour}
				design={designOf(product)}
				text={product.personalisable ? customText : ''}
				{image}
				size="lg"
			/>
			{#if product.personalisable}<p class="caption">Your design preview</p>{/if}
		</div>

		<div class="buy">
			{#if !product.personalisable}<h2>{product.name}</h2>{/if}
			{#if product.originalPriceCents}
				<p class="orig">Original <span class="was">{euro(product.originalPriceCents)}</span></p>
			{/if}
			<p class="big">
				<span class="price">{euro(product.priceCents)}</span>
				{#if product.originalPriceCents}<span class="off">{percentOff(product)}% off</span>{/if}
			</p>
			<p class="muted desc">{product.personalisable ? 'Your photo. Their favorite gift.' : product.description}</p>

			{#if sizes.length > 1}
				<div class="sizes" role="group" aria-label="Size">
					{#each sizes as v (v.sku)}
						<a class="size" class:selected={v.sku === product.sku} href="/shop/{v.sku}">{v.size}</a>
					{/each}
				</div>
			{/if}

			{#if product.personalisable}
				<a class="upload" href="/shop/{product.sku}/photo">
					{image ? '✓ Photo added · change photo' : '+ Upload your photo'}
				</a>
				<div class="field text">
					<label for="text">Add a text <span class="muted">(optional)</span></label>
					<input id="text" bind:value={customText} maxlength={maxText} placeholder="e.g. Happy birthday Lisa!" />
					<small>{customText.length} / {maxText} characters</small>
				</div>
			{/if}

			<div class="row">
				<div class="stepper" aria-label="Quantity">
					<button type="button" aria-label="One less" onclick={() => setQty(quantity - 1)} disabled={soldOut}>−</button>
					<span aria-live="polite">{quantity}</span>
					<button type="button" aria-label="One more" onclick={() => setQty(quantity + 1)} disabled={soldOut}>+</button>
				</div>
				<button class="btn add" onclick={addToBasket} disabled={soldOut || adding}>
					{soldOut ? 'Sold out' : adding ? 'Adding…' : 'Add to basket'}
				</button>
			</div>
			{#if stock && !soldOut && stock.tone !== 'ok'}<p><span class="badge {stock.tone}">{stock.label}</span></p>{/if}
			{#if product.personalisable}<p class="small muted">Made personal. Sent with love.</p>{/if}
			{#if added}<p class="alert ok">{added} <a href="/basket">Go to basket</a></p>{/if}
			{#if addError}<p class="alert error">{addError}</p>{/if}
		</div>
	</section>

	{#if others.length > 1}
		<h2 class="choose">Choose your {typeLabel}</h2>
		<div class="choices">
			{#each others as v (v.sku)}
				<a class="card choice" class:selected={v.sku === product.sku} href="/shop/{v.sku}" class:out={v.availableQty <= 0}>
					<ProductArt type={v.productType} colour={v.colour} design={designOf(v)} size="sm" />
					<strong>{v.name.replace(new RegExp(`\\s*${typeLabel}$`, 'i'), '') || v.name}</strong>
					<span class="price">{euro(v.priceCents)}</span>
					<span class="note">{v.sku === product.sku ? 'Selected' : v.availableQty <= 0 ? 'Sold out' : productNote(v)}</span>
					{#if v.size}<span class="sku">{variantLabel(v)}</span>{/if}
				</a>
			{/each}
		</div>
	{/if}

	<a class="back" href={from.href}>← Back to {from.label.toLowerCase()}</a>
{:else}
	<p class="lead">Loading…</p>
{/if}

<style>
	.main {
		display: grid;
		grid-template-columns: 1fr 1.2fr;
		gap: 2rem;
		align-items: center;
		padding: 1.5rem;
	}
	.preview {
		display: grid;
		place-items: center;
		background: #fff7fa;
		border-radius: 4px;
		padding: 1rem;
	}
	.caption {
		margin: 0.4rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
		font-family: var(--serif);
	}
	.buy h2 {
		font-size: 1.6rem;
	}
	.orig {
		margin: 0;
		color: var(--muted);
		font-family: var(--serif);
	}
	.big {
		margin: 0.1rem 0 0.4rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.big .price {
		font-size: 2rem;
	}
	.off {
		background: var(--brand-soft);
		color: var(--brand);
		font-size: 0.8rem;
		padding: 0.2rem 0.5rem;
		border-radius: 3px;
	}
	.desc {
		font-family: var(--serif);
	}
	.upload {
		display: inline-block;
		margin: 0.25rem 0 0.75rem;
		font-family: var(--serif);
		font-style: italic;
		color: var(--brand);
		font-weight: 700;
	}
	.text {
		max-width: 380px;
	}
	.sizes {
		display: flex;
		gap: 0.4rem;
		margin-bottom: 0.75rem;
	}
	.size {
		min-width: 44px;
		text-align: center;
		padding: 0.3rem 0.6rem;
		border: 1.5px solid var(--line);
		border-radius: 4px;
		text-decoration: none;
		color: var(--ink);
	}
	.size.selected {
		border-color: var(--brand);
		background: var(--brand-soft);
		color: var(--brand);
	}
	.row {
		display: flex;
		gap: 0.75rem;
		align-items: stretch;
		margin: 0.5rem 0;
	}
	.stepper {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		background: #fff1f6;
		border-radius: 4px;
		padding: 0 0.6rem;
		font-family: var(--serif);
		font-style: italic;
	}
	.stepper button {
		border: none;
		background: none;
		font-size: 1.1rem;
		cursor: pointer;
		color: var(--ink);
	}
	.add {
		flex: 1;
		max-width: 260px;
	}
	.small {
		font-size: 0.8rem;
		font-family: var(--serif);
	}
	.choose {
		margin-top: 1.5rem;
		font-size: 1.4rem;
	}
	.choices {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 0.75rem;
	}
	.choice {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		text-decoration: none;
		color: var(--ink);
		padding: 0.8rem;
		text-align: center;
		border: 2px solid transparent;
		font-family: var(--serif);
	}
	.choice.selected {
		border-color: var(--brand);
		background: #fff7fa;
	}
	.choice.out {
		opacity: 0.6;
	}
	.choice .note {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.choice.selected .note {
		color: var(--brand);
	}
	@media (max-width: 760px) {
		.main {
			grid-template-columns: 1fr;
		}
	}
</style>
