<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import { startSession } from '#lib/session.svelte.js';
	import type { Customer } from '#lib/types.js';

	let email = $state('');
	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	// Only go back to a page of this shop
	const next = $derived.by(() => {
		const n = page.url.searchParams.get('next') ?? '/shop';
		return n.startsWith('/') && !n.startsWith('//') && n !== '/login' ? n : '/shop';
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		try {
			const { token, customer } = await api<{ token: string; customer: Customer }>('POST', '/customers/login', {
				email,
				password
			});
			await startSession(token, customer);
			goto(next);
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Log in · Gifts4U</title></svelte:head>

<div class="narrow card">
	<h1>Log in</h1>
	<p class="muted">Log in to fill your basket, check out and follow your orders.</p>
	{#if error}<p class="alert error" role="alert">{error}</p>{/if}
	<form onsubmit={submit}>
		<div class="field">
			<label for="email">E-mail</label>
			<input id="email" type="email" autocomplete="email" required bind:value={email} />
		</div>
		<div class="field">
			<label for="password">Password</label>
			<input id="password" type="password" autocomplete="current-password" required bind:value={password} />
		</div>
		<button class="btn block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
	</form>
	<p>New here? <a href="/register?next={encodeURIComponent(next)}">Create an account</a></p>
	<details class="demo">
		<summary>Demo accounts</summary>
		<p><code>customer@example.com</code> (private) or <code>business@example.com</code> (business), password <code>supersecret1</code>.</p>
	</details>
</div>

<style>
	.narrow {
		max-width: 440px;
		margin: 0 auto;
		padding: 2rem;
	}
	.demo {
		font-size: 0.9rem;
		color: var(--muted);
	}
</style>
