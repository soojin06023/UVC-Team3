<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import { startSession } from '#lib/session.svelte.js';
	import type { AccountType, Customer } from '#lib/types.js';

	// WS-04: choose a business (B2B) or private (B2C) account, with e-mail and phone number
	let accountType = $state<AccountType>('B2C');
	let name = $state('');
	let companyName = $state('');
	let email = $state('');
	let phone = $state('');
	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	const next = $derived.by(() => {
		const n = page.url.searchParams.get('next') ?? '/shop';
		return n.startsWith('/') && !n.startsWith('//') ? n : '/shop';
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = '';
		try {
			const { token, customer } = await api<{ token: string; customer: Customer }>('POST', '/customers/register', {
				accountType,
				name,
				companyName: accountType === 'B2B' ? companyName : undefined,
				email,
				phone,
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

<svelte:head><title>Create an account · Gifts4U</title></svelte:head>

<div class="narrow card">
	<h1>Create an account</h1>
	{#if error}<p class="alert error" role="alert">{error}</p>{/if}
	<form onsubmit={submit}>
		<fieldset class="types">
			<legend>I'm ordering as</legend>
			<label class="type" class:selected={accountType === 'B2C'}>
				<input type="radio" name="accountType" value="B2C" bind:group={accountType} />
				<strong>Private customer</strong>
				<span class="muted">Gifts for friends and family</span>
			</label>
			<label class="type" class:selected={accountType === 'B2B'}>
				<input type="radio" name="accountType" value="B2B" bind:group={accountType} />
				<strong>Business</strong>
				<span class="muted">Larger orders, pay on invoice, priority handling</span>
			</label>
		</fieldset>

		{#if accountType === 'B2B'}
			<div class="field">
				<label for="company">Company name</label>
				<input id="company" required bind:value={companyName} autocomplete="organization" />
			</div>
		{/if}
		<div class="field">
			<label for="name">{accountType === 'B2B' ? 'Contact person' : 'Your name'}</label>
			<input id="name" required bind:value={name} autocomplete="name" />
		</div>
		<div class="field">
			<label for="email">E-mail</label>
			<input id="email" type="email" required bind:value={email} autocomplete="email" />
			<small>We send your order confirmation and invoice here.</small>
		</div>
		<div class="field">
			<label for="phone">Phone number</label>
			<input id="phone" type="tel" required bind:value={phone} autocomplete="tel" placeholder="+31 6 1234 5678" />
			<small>So the delivery service can reach you about your parcel.</small>
		</div>
		<div class="field">
			<label for="password">Password</label>
			<input id="password" type="password" required minlength="8" bind:value={password} autocomplete="new-password" />
			<small>At least 8 characters.</small>
		</div>
		<button class="btn block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
	</form>
	<p>Already have an account? <a href="/login?next={encodeURIComponent(next)}">Log in</a></p>
</div>

<style>
	.narrow {
		max-width: 520px;
		margin: 0 auto;
		padding: 2rem;
	}
	.types {
		border: none;
		padding: 0;
		margin: 0 0 1rem;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.types legend {
		font-weight: 600;
		margin-bottom: 0.4rem;
	}
	.type {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		border: 2px solid var(--line);
		border-radius: 12px;
		padding: 0.8rem;
		cursor: pointer;
		font-weight: 400;
	}
	.type.selected {
		border-color: var(--brand);
		background: var(--brand-soft);
	}
	.type input {
		width: auto;
		margin: 0 0 0.2rem;
	}
	.type .muted {
		font-size: 0.85rem;
	}
</style>
