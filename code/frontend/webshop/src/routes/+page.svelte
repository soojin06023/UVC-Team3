<script lang="ts">
	// Home page: an editorial take on the team's Figma prototype. Big split hero (welcome text on
	// the left, the woman and the photo collage layered on the right), a gift ticker, the round
	// categories, a tile grid with the Christmas, couple, chocolates and pet pillow photos, and a
	// "your photos" block. Every image in static/home/ is used once.
	const categories = [
		{ href: '/discounts', label: 'Discounts', img: null },
		{ href: '/shop?type=mug', label: 'Mugs', img: '/home/cat-mugs.webp' },
		{ href: '/shop?type=chocolate', label: 'Chocolates', img: '/home/cat-chocolates.webp' },
		{ href: '/shop?type=plush', label: 'Plush', img: '/home/cat-plush.webp' }
	];
	const ticker = ['Photo mugs', 'Chocolates with your name', 'Plush with a message', 'Pet pillows', 'Photo frames', 'Christmas gifts', 'Made in Middelburg'];
</script>

<svelte:head><title>Gifts4U – personalised gifts</title></svelte:head>

<div class="home">
	<!-- Hero -->
	<section class="band hero-band">
		<div class="inner hero">
			<div class="copy">
				<p class="eyebrow">Gifts4U · personalised gifts</p>
				<h1>Came here to surprise your loved ones with a <em>personalized</em> gift?</h1>
				<p class="lead">Put a photo, a name or a few words on a mug, a box of chocolates or a teddy bear. We print it and send it to their door.</p>
				<div class="actions">
					<a class="btn-main" href="/custom">Make yours now <span aria-hidden="true">→</span></a>
					<a class="btn-ghost" href="/shop">Browse all gifts</a>
				</div>
			</div>
			<div class="stage">
				<div class="panel">
					<span class="disc" aria-hidden="true"></span>
					<img class="woman" src="/home/hero-woman.webp" alt="Delighted woman in a pink dress holding a pink gift bag" />
				</div>
				<img class="collage" src="/home/photo-collage.webp" alt="Mugs, frames and a phone cover printed with family pictures" />
				<svg class="badge" viewBox="0 0 120 120" aria-hidden="true">
					<defs><path id="ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
					<circle cx="60" cy="60" r="58" fill="#9e2a5a" />
					<text><textPath href="#ring">MADE PERSONAL · SENT WITH LOVE ·</textPath></text>
					<text class="mid" x="60" y="68" text-anchor="middle">g4u</text>
				</svg>
			</div>
		</div>
	</section>

	<!-- Ticker -->
	<div class="band ticker" aria-hidden="true">
		<div class="track">
			{#each [0, 1] as copy (copy)}
				<span>
					{#each ticker as word (word)}
						<b>{word}</b><i>✦</i>
					{/each}
				</span>
			{/each}
		</div>
	</div>

	<!-- Categories -->
	<section class="band cats-band">
		<div class="inner">
			<div class="head">
				<h2>Shop by category</h2>
				<a class="more" href="/shop">See everything →</a>
			</div>
			<nav class="categories" aria-label="Categories">
				{#each categories as c (c.href)}
					<a href={c.href}>
						<span class="ring">
							{#if c.img}
								<img src={c.img} alt="" />
							{:else}
								<span class="sale" aria-hidden="true">%</span>
							{/if}
						</span>
						<span class="name">{c.label}</span>
					</a>
				{/each}
			</nav>
		</div>
	</section>

	<!-- Tiles -->
	<section class="band tiles-band">
		<div class="inner">
			<div class="head">
				<h2>Gifts for every moment</h2>
			</div>
			<div class="grid">
				<a class="tile xmas" href="/christmas">
					<img src="/home/christmas-family.webp" alt="Family opening presents by the Christmas tree" />
					<span class="label">
						<small>Christmas</small>
						<strong>The holidays are near, we have selected some products for you this Christmas</strong>
					</span>
				</a>
				<a class="tile couple" href="/custom">
					<img src="/home/couple.webp" alt="Woman surprised by a gift from her partner" />
					<span class="label">
						<small>For two</small>
						<strong>Gifts for the one you love</strong>
					</span>
				</a>
				<a class="tile choc" href="/shop?type=chocolate">
					<img src="/home/chocolates.webp" alt="Red box of decorated chocolates" />
					<span class="label">
						<small>Chocolates</small>
						<strong>Sweet, with their name on it</strong>
					</span>
				</a>
				<a class="tile pets" href="/shop?type=plush">
					<img src="/home/pet-pillows.webp" alt="Pillows shaped like cats and dogs on a sofa" />
					<span class="label">
						<small>Pets</small>
						<strong>Your pet, as a pillow</strong>
					</span>
				</a>
			</div>
		</div>
	</section>

	<!-- Your photos -->
	<section class="band photos-band">
		<a class="inner photos" href="/custom">
			<div>
				<p class="eyebrow">Upload, preview, order</p>
				<h2>Your photos, on a mug, a frame or a phone cover</h2>
				<span class="btn-main">Upload a photo <span aria-hidden="true">→</span></span>
			</div>
			<div class="photo-art">
				<img src="/home/photo-gifts.webp" alt="Frames, a clock, a puzzle and a teddy bear printed with family pictures" />
			</div>
		</a>
	</section>
</div>

<style>
	:global(body) {
		overflow-x: clip;
	}
	.home {
		margin-top: -1.5rem;
		margin-bottom: -2rem;
		--ink: #5a1736;
		--rose: #9e2a5a;
		--pink: #fbb4cc;
		--blush: #fde8ef;
		--cream: #fff7fa;
		color: var(--ink);
	}
	img {
		display: block;
		max-width: 100%;
	}
	.band {
		margin-inline: calc(50% - 50vw);
		padding-inline: max(1.25rem, calc(50vw - 580px));
	}
	.inner {
		max-width: 1160px;
		margin: 0 auto;
	}
	h1,
	h2,
	.name,
	.label strong,
	.track b {
		font-family: var(--serif);
		font-weight: 700;
		letter-spacing: -0.01em;
	}
	.eyebrow,
	.label small {
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
	}

	/* ---------- Buttons ---------- */
	.btn-main,
	.btn-ghost {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		padding: 1rem 1.8rem;
		border-radius: 999px;
		font-weight: 600;
		font-size: 1.02rem;
		text-decoration: none;
		white-space: nowrap;
		transition: transform 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
	}
	.btn-main {
		background: var(--rose);
		color: white;
		box-shadow: 0 10px 22px rgb(158 42 90 / 28%);
	}
	.btn-main span {
		transition: transform 0.2s ease;
	}
	.btn-main:hover,
	.photos:hover .btn-main {
		background: #7d1f46;
		transform: translateY(-2px);
	}
	.btn-main:hover span,
	.photos:hover .btn-main span {
		transform: translateX(4px);
	}
	.btn-ghost {
		color: var(--ink);
		border: 1.5px solid var(--ink);
	}
	.btn-ghost:hover {
		background: var(--rose);
		border-color: var(--rose);
		color: white;
	}

	/* ---------- Hero ---------- */
	.hero-band {
		background:
			radial-gradient(circle at 85% 15%, #ffffff 0, transparent 40%),
			linear-gradient(180deg, var(--blush) 0%, #fcdde8 100%);
		padding-block: 4rem 4.5rem;
	}
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
		align-items: center;
		gap: 3rem;
		min-height: 600px;
	}
	.copy {
		animation: rise 0.8s ease-out both;
	}
	.copy .eyebrow {
		color: var(--rose);
		margin: 0 0 1.25rem;
	}
	h1 {
		font-size: clamp(2.4rem, 5vw, 4.4rem);
		line-height: 1.04;
		margin: 0 0 1.5rem;
	}
	h1 em {
		color: var(--rose);
	}
	.lead {
		font-size: 1.15rem;
		line-height: 1.6;
		color: #8a4a66;
		max-width: 30em;
		margin: 0 0 2.25rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.9rem;
	}
	.stage {
		position: relative;
		height: 600px;
		animation: rise 0.8s 0.12s ease-out both;
	}
	.panel {
		position: absolute;
		inset: 0 0 60px 18%;
		background: var(--pink);
		overflow: hidden;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}
	.disc {
		position: absolute;
		width: 80%;
		aspect-ratio: 1;
		border-radius: 50%;
		background: #fcd3e1;
		top: 10%;
	}
	.woman {
		position: relative;
		height: 92%;
		width: auto;
		max-width: none;
	}
	.collage {
		position: absolute;
		left: -4%;
		bottom: 0;
		width: 62%;
		padding: 14px;
		background: white;
		box-shadow: 0 24px 40px rgb(90 10 45 / 22%);
		transform: rotate(-3deg);
	}
	.badge {
		position: absolute;
		right: -28px;
		top: -28px;
		width: 128px;
		animation: spin 22s linear infinite;
	}
	.badge text {
		fill: #fde8ef;
		font-size: 10.5px;
		font-weight: 700;
		letter-spacing: 2.4px;
	}
	.badge .mid {
		font-family: var(--serif);
		font-size: 26px;
		letter-spacing: 0;
		fill: #f5adc0;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(20px);
		}
	}

	/* ---------- Ticker ---------- */
	.ticker {
		overflow: hidden;
		background: var(--rose);
		color: #fff0f5;
		padding-block: 0.95rem;
	}
	.track {
		display: flex;
		width: max-content;
		animation: scroll 40s linear infinite;
	}
	.track span {
		display: flex;
		align-items: center;
		white-space: nowrap;
	}
	.track b {
		font-style: italic;
		font-size: 1.2rem;
		padding-inline: 1.5rem;
	}
	.track i {
		font-style: normal;
		color: #fbb4cc;
	}
	@keyframes scroll {
		to {
			transform: translateX(-50%);
		}
	}

	/* ---------- Section heads ---------- */
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 2rem;
	}
	.head h2 {
		font-size: clamp(1.7rem, 3.2vw, 2.5rem);
		margin: 0;
	}
	.more {
		color: var(--ink);
		font-weight: 600;
		text-decoration: none;
		border-bottom: 1.5px solid currentColor;
		white-space: nowrap;
	}

	/* ---------- Categories ---------- */
	.cats-band {
		background: var(--cream);
		padding-block: 4rem;
	}
	.categories {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1.5rem;
	}
	.categories a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		color: var(--ink);
		text-decoration: none;
	}
	.ring {
		width: min(100%, clamp(84px, 16vw, 190px));
		aspect-ratio: 1;
		border-radius: 50%;
		padding: 8px;
		background: var(--pink);
		transition: transform 0.25s ease, box-shadow 0.25s ease;
	}
	.ring img,
	.sale {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
		background: white;
	}
	.sale {
		display: grid;
		place-items: center;
		background: var(--rose);
		color: white;
		font-family: var(--serif);
		font-style: italic;
		font-size: clamp(2rem, 5vw, 4rem);
	}
	.name {
		font-size: clamp(1.05rem, 2vw, 1.35rem);
	}
	.categories a:hover .ring {
		transform: translateY(-6px);
		box-shadow: 0 16px 28px rgb(158 42 90 / 22%);
	}

	/* ---------- Tiles ---------- */
	.tiles-band {
		background: var(--blush);
		padding-block: 4rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		grid-auto-rows: 200px;
		gap: 1.25rem;
	}
	.xmas {
		grid-column: span 7;
		grid-row: span 2;
	}
	.couple {
		grid-column: span 5;
		grid-row: span 2;
	}
	.choc {
		grid-column: span 4;
		grid-row: span 2;
	}
	.pets {
		grid-column: span 8;
		grid-row: span 2;
	}
	.tile {
		position: relative;
		overflow: hidden;
		display: block;
		color: white;
		text-decoration: none;
	}
	.tile img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.6s ease;
	}
	.tile::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, transparent 45%, rgb(110 22 62 / 70%) 100%);
	}
	.tile:hover img {
		transform: scale(1.05);
	}
	.label {
		position: absolute;
		z-index: 1;
		left: 1.5rem;
		right: 1.5rem;
		bottom: 1.4rem;
		display: grid;
		gap: 0.35rem;
	}
	.label small {
		color: #fbc6d8;
	}
	.label strong {
		font-size: clamp(1.15rem, 2vw, 1.6rem);
		line-height: 1.2;
		max-width: 26em;
	}

	/* ---------- Your photos ---------- */
	.photos-band {
		background: var(--pink);
		padding-block: 4rem;
	}
	.photos {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: 2.5rem;
		color: var(--ink);
		text-decoration: none;
	}
	.photos .eyebrow {
		color: var(--rose);
		margin: 0 0 1rem;
	}
	.photos h2 {
		font-size: clamp(1.8rem, 3.6vw, 2.8rem);
		line-height: 1.1;
		margin: 0 0 1.75rem;
	}
	.photo-art {
		justify-self: center;
		padding: 1.5rem;
		background: #f490b4;
		box-shadow: 0 18px 34px rgb(150 40 80 / 25%);
	}
	.photos img {
		max-height: 300px;
		filter: drop-shadow(0 16px 22px rgb(90 10 45 / 25%));
		transition: transform 0.4s ease;
	}
	.photos:hover img {
		transform: translateY(-6px);
	}

	@media (prefers-reduced-motion: reduce) {
		.copy,
		.stage,
		.badge,
		.track {
			animation: none;
		}
	}

	@media (max-width: 860px) {
		.hero-band {
			padding-block: 2rem 2.5rem;
		}
		.hero {
			grid-template-columns: minmax(0, 1fr);
			gap: 2rem;
			min-height: 0;
		}
		.stage {
			height: 420px;
		}
		.panel {
			inset: 0 0 40px 12%;
		}
		.collage {
			width: 70%;
			padding: 8px;
			left: 0;
		}
		.badge {
			width: 92px;
			right: -6px;
			top: -16px;
		}
		.cats-band,
		.tiles-band,
		.photos-band {
			padding-block: 2.5rem;
		}
		.categories {
			gap: 0.6rem;
		}
		.ring {
			padding: 5px;
		}
		.grid {
			grid-template-columns: minmax(0, 1fr);
			grid-auto-rows: 240px;
			gap: 0.9rem;
		}
		.xmas,
		.couple,
		.choc,
		.pets {
			grid-column: auto;
			grid-row: auto;
		}
		.label {
			left: 1rem;
			right: 1rem;
			bottom: 1rem;
		}
		.photos {
			grid-template-columns: minmax(0, 1fr);
		}
		.photos img {
			max-height: 200px;
		}
		.photo-art {
			padding: 0.9rem;
		}
	}
</style>
