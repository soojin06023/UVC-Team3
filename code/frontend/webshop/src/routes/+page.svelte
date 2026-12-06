<script lang="ts">
	import ProductArt from '#lib/components/ProductArt.svelte';

	// Home of the wireflow: hero, four round categories, the Christmas banner and gift tiles
	const categories = [
		{ href: '/discounts', label: 'discounts', type: 'chocolate', colour: 'yellow', design: 'print' as const },
		{ href: '/shop?type=mug', label: 'mugs', type: 'mug', colour: 'white', design: 'plain' as const },
		{ href: '/shop?type=chocolate', label: 'chocolates', type: 'chocolate', colour: 'brown', design: 'print' as const },
		{ href: '/shop?type=plush', label: 'plush', type: 'plush', colour: 'white', design: 'plain' as const }
	];
</script>

<section class="hero card">
	<div class="collage" aria-hidden="true">
		<div class="a"><ProductArt type="frame" colour="wood" text="Us ♥" /></div>
		<div class="b"><ProductArt type="mug" colour="white" text="Best mum" /></div>
		<div class="c"><ProductArt type="plush" colour="brown" text="Noor" /></div>
		<div class="d"><ProductArt type="cushion" colour="white" text="Home" /></div>
	</div>
	<div class="pitch">
		<h1 class="brand">Gifts4U</h1>
		<p>Came here to surprise your loved ones with a personalized gift?</p>
		<a class="btn" href="/custom">Make yours now</a>
	</div>
</section>

<nav class="categories" aria-label="Categories">
	{#each categories as c (c.href)}
		<a href={c.href}>
			<span class="circle"><ProductArt type={c.type} colour={c.colour} design={c.design} size="sm" /></span>
			<span class="label">{c.label}</span>
		</a>
	{/each}
</nav>

<section class="tiles">
	<a class="tile xmas" href="/christmas">
		<div class="xmas-art" aria-hidden="true">
			<ProductArt type="plush" colour="brown" design="festive" size="sm" />
			<ProductArt type="mug" colour="red" design="festive" size="sm" />
			<ProductArt type="chocolate" colour="red" design="festive" size="sm" />
		</div>
		<p class="banner">The holidays are near, we have selected some products for you this Christmas <span class="tree">🎄</span></p>
	</a>
	<a class="tile photo" href="/custom">
		<ProductArt type="frame" colour="wood" text="Together" />
		<span>Your favourite photo, framed</span>
	</a>
	<a class="tile choc" href="/shop?type=chocolate">
		<ProductArt type="chocolate" colour="red" design="print" />
		<span>Sweet gifts</span>
	</a>
	<a class="tile plush" href="/shop?type=plush">
		<div class="row" aria-hidden="true">
			<ProductArt type="plush" colour="brown" text="Max" size="sm" />
			<ProductArt type="plush" colour="yellow" size="sm" />
			<ProductArt type="plush" colour="grey" text="Luna" size="sm" />
		</div>
		<span>Plush with your pet on it</span>
	</a>
</section>

<style>
	.hero {
		display: grid;
		grid-template-columns: 1fr 1.1fr;
		gap: 1rem;
		align-items: center;
		padding: 0;
		overflow: hidden;
		background: linear-gradient(120deg, #f9a5c3 0 45%, #ffe9f1 45%);
	}
	.collage {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.25rem;
		padding: 1rem;
		transform: rotate(-3deg);
	}
	.collage > div {
		background: white;
		border-radius: 4px;
		padding: 0.4rem;
		box-shadow: 0 4px 10px rgb(0 0 0 / 12%);
	}
	.collage .b {
		transform: rotate(5deg) translateY(10px);
	}
	.collage .c {
		transform: rotate(4deg);
	}
	.collage .d {
		transform: rotate(-4deg) translateY(-8px);
	}
	.pitch {
		text-align: right;
		padding: 2rem 2rem 2rem 0;
	}
	.brand {
		font-size: clamp(2.2rem, 5vw, 3.4rem);
		margin-bottom: 0.25rem;
	}
	.pitch p {
		font-family: var(--serif);
		font-style: italic;
		font-size: clamp(1.1rem, 2.2vw, 1.5rem);
		margin: 0 0 1.25rem auto;
		max-width: 22rem;
	}
	.categories {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1rem;
		background: var(--bg-soft);
		padding: 1.25rem 1rem 1rem;
		margin: 0;
	}
	.categories a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		text-decoration: none;
		color: var(--ink);
	}
	.circle {
		display: grid;
		place-items: center;
		width: clamp(70px, 12vw, 110px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: #f5a3c1;
		border: 3px solid white;
		box-shadow: 0 3px 8px rgb(158 42 90 / 20%);
		padding: 14%;
		transition: transform 0.15s;
	}
	.circle :global(svg) {
		max-width: none;
		width: 100%;
	}
	.categories a:hover .circle {
		transform: scale(1.06);
	}
	.label {
		font-family: var(--serif);
		font-style: italic;
		font-weight: 700;
	}
	.tiles {
		display: grid;
		grid-template-columns: 1.15fr 1fr;
		gap: 0.6rem;
		background: var(--bg-soft);
		padding: 0.6rem;
	}
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 200px;
		padding: 1rem;
		border-radius: 3px;
		text-decoration: none;
		color: var(--ink);
		font-family: var(--serif);
		font-style: italic;
		overflow: hidden;
	}
	.tile > :global(svg) {
		max-width: 150px;
	}
	.xmas {
		background: linear-gradient(160deg, #5b1d1d, #9b2c2c);
		justify-content: flex-end;
		align-items: stretch;
	}
	.xmas-art {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		margin-bottom: auto;
		padding-top: 0.5rem;
	}
	.xmas-art :global(svg) {
		max-width: 90px;
	}
	.banner {
		margin: 0;
		background: rgb(158 42 90 / 55%);
		color: white;
		padding: 0.7rem 0.9rem;
		border-radius: 3px;
		font-size: 1.05rem;
	}
	.tree {
		display: inline-block;
		background: white;
		border-radius: 999px;
		padding: 0 0.6rem;
		margin-left: 0.3rem;
	}
	.photo {
		background: #fdf3e7;
	}
	.choc {
		background: #fbe2e9;
	}
	.plush {
		background: #f4e7da;
	}
	.plush .row {
		display: flex;
		gap: 0.4rem;
	}
	.plush .row :global(svg) {
		max-width: 80px;
	}
	@media (max-width: 720px) {
		.hero {
			grid-template-columns: 1fr;
			background: #ffe9f1;
		}
		.pitch {
			text-align: center;
			padding: 0 1rem 1.5rem;
		}
		.pitch p {
			margin: 0 auto 1rem;
		}
		.tiles {
			grid-template-columns: 1fr;
		}
	}
</style>
