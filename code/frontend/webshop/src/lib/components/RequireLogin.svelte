<script lang="ts">
	import { page } from '$app/state';
	import { session } from '#lib/session.svelte.js';
	import type { Snippet } from 'svelte';

	let { children, what = 'this page' }: { children: Snippet; what?: string } = $props();
</script>

{#if session.customer}
	{@render children()}
{:else}
	<div class="card login">
		<h1>Please log in</h1>
		<p class="muted">You need to be logged in to see {what}.</p>
		<a class="btn" href="/login?next={encodeURIComponent(page.url.pathname + page.url.search)}">Log in</a>
		<a class="btn secondary" href="/register?next={encodeURIComponent(page.url.pathname + page.url.search)}">Create an account</a>
	</div>
{/if}

<style>
	.login {
		max-width: 480px;
		margin: 0 auto;
		text-align: center;
		padding: 2rem;
	}
	.login .btn {
		margin: 0.25rem;
	}
</style>
