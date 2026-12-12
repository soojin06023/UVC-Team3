<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import { cropImage } from '#lib/cropImage.js';
	import { photoDraft, takeDraft } from '#lib/photoDraft.svelte.js';
	import ProductArt from '#lib/components/ProductArt.svelte';
	import type { ProductDetail } from '#lib/types.js';

	// "Choose your photo" of the wireflow: 1 Choose photo · 2 Adjust · 3 Preview, then "Use image"
	const sku = $derived(page.params.sku ?? '');
	let product = $state<ProductDetail | null>(null);
	let original = $state<string | null>(null);
	let fileName = $state('');
	let zoom = $state(1);
	let cropped = $state<string | null>(null);
	let error = $state('');
	let busy = $state(false);

	$effect(() => {
		api<ProductDetail>('GET', `/products/${encodeURIComponent(sku)}`)
			.then((p) => (product = p))
			.catch((e) => (error = e.message));
		const existing = takeDraft(sku);
		if (existing) original = cropped = existing;
	});

	// Live preview of the crop on the product
	$effect(() => {
		const src = original;
		const z = zoom;
		if (!src) return;
		cropImage(src, z, 400).then((c) => (cropped = c));
	});

	const maxBytes = $derived(product?.limits.maxImageBytes ?? 2 * 1024 * 1024);
	const step = $derived(!original ? 1 : zoom === 1 ? 2 : 3);

	function onFile(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		error = '';
		if (!file) return;
		if (!['image/png', 'image/jpeg'].includes(file.type)) {
			error = 'Please choose a JPG or PNG photo.';
			return;
		}
		if (file.size > 15 * 1024 * 1024) {
			error = 'This photo is very large. Please choose one under 15 MB; we shrink it for printing.';
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			original = reader.result as string;
			fileName = file.name;
			zoom = 1;
		};
		reader.readAsDataURL(file);
	}

	async function useImage() {
		if (!original) return;
		busy = true;
		const result = await cropImage(original, zoom, 800);
		busy = false;
		if (result.length * 0.75 > maxBytes) {
			error = `The photo is still larger than ${Math.round(maxBytes / 1024 / 1024)} MB after cropping. Please try another one.`;
			return;
		}
		photoDraft.sku = sku;
		photoDraft.image = result;
		goto(`/shop/${sku}`);
	}
</script>

<svelte:head><title>Choose your photo · Gifts4U</title></svelte:head>

<h1>Choose your photo</h1>
<ol class="steps">
	<li class:on={step >= 1}>1 Choose photo</li>
	<li class:on={step >= 2}>2 Adjust</li>
	<li class:on={step >= 3}>3 Preview</li>
</ol>

{#if product && !product.personalisable}
	<p class="alert error">{product.name} has a fixed design and can't get your photo. <a href="/custom">See custom gifts</a></p>
{:else}
	<section class="card layout">
		<div class="preview">
			{#if product}
				<ProductArt type={product.productType} colour={product.colour} image={cropped} size="md" />
			{/if}
			<p class="caption">{product?.name ?? ''} preview</p>
		</div>
		<div>
			<h2>Upload your image</h2>
			<label class="btn pick">
				+ Choose image
				<input type="file" accept="image/png,image/jpeg" onchange={onFile} />
			</label>
			<p class="hint">JPG or PNG · choose a clear photo</p>
			<p class="hint">{fileName || (original ? 'Photo selected' : 'No photo selected')}</p>

			{#if original}
				<div class="field zoom">
					<label for="zoom">Adjust: zoom in</label>
					<input id="zoom" type="range" min="1" max="3" step="0.1" bind:value={zoom} />
					<small>The middle of your photo is printed. Zoom in to crop closer.</small>
				</div>
			{/if}
			{#if error}<p class="alert error">{error}</p>{/if}

			<div class="actions">
				<a class="back" href="/shop/{sku}">← Back</a>
				<button class="btn" disabled={!original || busy} onclick={useImage}>{busy ? 'Preparing…' : 'Use image'}</button>
			</div>
		</div>
	</section>
{/if}

<style>
	.steps {
		display: flex;
		gap: 1.25rem;
		list-style: none;
		padding: 0;
		margin: -0.25rem 0 1rem;
		font-family: var(--serif);
		font-size: 0.9rem;
		color: #8a5a6e;
	}
	.steps .on {
		color: var(--brand);
		font-weight: 700;
	}
	.layout {
		display: grid;
		grid-template-columns: 1fr 1.3fr;
		gap: 2rem;
		align-items: center;
		padding: 1.5rem;
	}
	.preview {
		display: grid;
		place-items: center;
		background: #fff7fa;
		padding: 1rem;
		border-radius: 4px;
	}
	.caption {
		margin: 0.3rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
		font-family: var(--serif);
	}
	.pick {
		width: 100%;
		max-width: 320px;
		position: relative;
	}
	.pick input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
	.hint {
		margin: 0.3rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
		font-family: var(--serif);
	}
	.zoom {
		margin-top: 1rem;
		max-width: 320px;
	}
	.zoom input {
		padding: 0;
		accent-color: var(--brand);
	}
	.actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 1.25rem;
		max-width: 420px;
	}
	.actions .back {
		margin: 0;
	}
	@media (max-width: 760px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
</style>
