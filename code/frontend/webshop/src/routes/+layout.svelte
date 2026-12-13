<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { goto, afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { loadSession, logout, session } from '#lib/session.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	let menuOpen = $state(false);
	let accountOpen = $state(false);
	let search = $state('');

	loadSession();

	afterNavigate(() => {
		menuOpen = false;
		accountOpen = false;
		search = page.url.pathname === '/shop' ? (page.url.searchParams.get('q') ?? '') : '';
	});

	function signOut() {
		logout();
		goto('/');
	}

	function submitSearch(event: SubmitEvent) {
		event.preventDefault();
		const q = search.trim();
		goto(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
	}

	const links = [
		['/', 'Home'],
		['/custom', 'Custom gifts'],
		['/discounts', 'Discounted gifts'],
		['/christmas', 'Christmas selection'],
		['/shop', 'All gifts']
	];
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Gifts4U – personalised gifts</title>
</svelte:head>

<a class="skip" href="#main">Skip to content</a>

<header>
	<div class="container bar">
		<a class="logo" href="/" aria-label="Gifts4U home">g4u</a>

		<form class="search" role="search" onsubmit={submitSearch}>
			<input type="search" placeholder="search..." aria-label="Search gifts" bind:value={search} />
		</form>

		<div class="icons">
			<div class="pop">
				<button
					class="icon"
					aria-label={session.customer ? 'Account' : 'Log in'}
					aria-expanded={accountOpen}
					onclick={() => (session.customer ? (accountOpen = !accountOpen) : goto(`/login?next=${encodeURIComponent(page.url.pathname)}`))}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><circle cx="12" cy="9.5" r="3.6" fill="white" /><path d="M5.5 19c1.4-3 3.9-4.5 6.5-4.5s5.1 1.5 6.5 4.5" fill="white" /></svg>
				</button>
				{#if accountOpen && session.customer}
					<div class="menu card">
						<p class="who">
							{session.customer.companyName ?? session.customer.name}<br />
							<span class="muted">{session.customer.accountType === 'B2B' ? 'Business account' : 'Private account'}</span>
						</p>
						<a href="/orders">My orders</a>
						<button class="link-btn" onclick={signOut}>Log out</button>
					</div>
				{/if}
			</div>

			<a class="icon basket" href="/basket" aria-label="Basket, {session.basketCount} items">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 4h3l2.4 10.2a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.4-1l2.1-6.3H6.2" fill="none" stroke-width="1.8" /><path d="M9 8.5v4.5M12.5 8.5v4.5M16 8.5v4.5" stroke-width="1.4" /><circle cx="9.5" cy="19" r="1.6" /><circle cx="17" cy="19" r="1.6" /></svg>
				{#if session.basketCount > 0}<span class="count">{session.basketCount}</span>{/if}
			</a>

			<div class="pop">
				<button class="icon" aria-label="Menu" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16" stroke-width="2.2" stroke-linecap="round" /></svg>
				</button>
				{#if menuOpen}
					<nav class="menu card" aria-label="Main">
						{#each links as [href, label] (href)}
							<a {href} class:active={page.url.pathname === href}>{label}</a>
						{/each}
						{#if session.customer}
							<a href="/orders">My orders</a>
						{:else}
							<a href="/login">Log in</a>
							<a href="/register">Create an account</a>
						{/if}
					</nav>
				{/if}
			</div>
		</div>
	</div>
</header>

<main id="main" class="container">
	{#if session.ready}
		{@render children()}
	{/if}
</main>

<footer class="container">
	<p>Gifts4U · Made personal. Sent with love.</p>
	<p>Need a hand? <a href="mailto:hello@gifts4u.example">Contact us</a> and mention your order number (WEB-nnnn).</p>
</footer>

<style>
	.skip {
		position: absolute;
		left: -999px;
	}
	.skip:focus {
		left: 1rem;
		top: 1rem;
		background: white;
		padding: 0.5rem;
		z-index: 10;
	}
	header {
		background: white;
		position: sticky;
		top: 0;
		z-index: 5;
		box-shadow: 0 1px 0 #f3c3d6;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 1.25rem;
		height: 58px;
	}
	.logo {
		font-family: var(--serif);
		font-size: 1.7rem;
		font-weight: 700;
		color: var(--logo);
		text-decoration: none;
		letter-spacing: -1px;
	}
	.search {
		flex: 1;
		max-width: 340px;
	}
	.search input {
		border-radius: 999px;
		background: #f6eef2;
		border-color: transparent;
		padding: 0.4rem 1rem;
		font-size: 0.9rem;
	}
	.icons {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.icon {
		position: relative;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: none;
		background: none;
		cursor: pointer;
		padding: 0;
	}
	.icon svg {
		width: 26px;
		height: 26px;
		fill: var(--logo);
		stroke: var(--logo);
	}
	.icon:hover svg {
		fill: var(--brand);
		stroke: var(--brand);
	}
	.basket svg {
		fill: none;
	}
	.basket svg circle {
		fill: var(--logo);
	}
	.count {
		position: absolute;
		top: -2px;
		right: -4px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--brand);
		color: white;
		font-size: 0.7rem;
		font-weight: 700;
		display: grid;
		place-items: center;
	}
	.pop {
		position: relative;
	}
	.menu {
		position: absolute;
		right: 0;
		top: 44px;
		min-width: 220px;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: 0.6rem;
		z-index: 6;
	}
	.menu a,
	.menu button {
		padding: 0.5rem 0.6rem;
		border-radius: 4px;
		color: var(--ink);
		text-decoration: none;
		font-family: var(--serif);
		text-align: left;
	}
	.menu a:hover,
	.menu a.active {
		background: var(--brand-soft);
		color: var(--brand);
	}
	.who {
		margin: 0.2rem 0.6rem 0.5rem;
		font-size: 0.9rem;
	}
	main {
		padding-top: 1.5rem;
		padding-bottom: 2rem;
		min-height: calc(100vh - 58px - 110px);
	}
	footer {
		padding: 1rem 1.25rem 2rem;
		font-family: var(--serif);
		font-size: 0.85rem;
		color: #6b4456;
		text-align: center;
	}
	footer p {
		margin: 0.2rem 0;
	}
	@media (max-width: 560px) {
		.bar {
			gap: 0.6rem;
		}
		.logo {
			font-size: 1.4rem;
		}
	}
</style>
