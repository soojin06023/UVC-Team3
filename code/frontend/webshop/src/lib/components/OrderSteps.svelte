<script lang="ts">
	import { ORDER_STEPS } from '#lib/format.js';
	import type { OrderStatus } from '#lib/types.js';

	let { status }: { status: OrderStatus } = $props();
	const current = $derived(ORDER_STEPS.findIndex((s) => s.status === status));
</script>

{#if status === 'CANCELLED'}
	<p class="cancelled">This order was cancelled.</p>
{:else}
	<ol class="steps">
		{#each ORDER_STEPS as step, i (step.status)}
			<li class:done={i < current} class:current={i === current}>
				<span class="dot" aria-hidden="true">{i < current ? '✓' : i + 1}</span>
				<span class="label">{step.label}</span>
				{#if i === current}<span class="hint">{step.hint}</span>{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
	.steps {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 0.25rem;
		list-style: none;
		padding: 0;
		margin: 1rem 0;
	}
	li {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		color: var(--muted);
		font-size: 0.85rem;
	}
	li:not(:last-child)::after {
		content: '';
		position: absolute;
		top: 15px;
		left: calc(50% + 18px);
		right: calc(-50% + 18px);
		height: 3px;
		border-radius: 2px;
		background: var(--line);
	}
	li.done:not(:last-child)::after {
		background: var(--brand);
	}
	.dot {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--line);
		color: var(--muted);
		font-weight: 700;
		margin-bottom: 0.35rem;
	}
	.done .dot {
		background: var(--brand);
		color: white;
	}
	.current .dot {
		background: white;
		color: var(--brand);
		box-shadow: 0 0 0 3px var(--brand);
	}
	.current .label {
		color: var(--ink);
		font-weight: 700;
	}
	.hint {
		font-size: 0.75rem;
		margin-top: 0.15rem;
	}
	.cancelled {
		color: var(--danger);
		font-weight: 600;
	}
	@media (max-width: 640px) {
		.steps {
			grid-template-columns: 1fr;
			gap: 0.5rem;
		}
		li {
			flex-direction: row;
			gap: 0.6rem;
			text-align: left;
		}
		li::after {
			display: none;
		}
		.dot {
			margin: 0;
		}
	}
</style>
