<script lang="ts">
	import { euro, vatIncluded } from '#lib/format.js';

	// Subtotal / discount / delivery / VAT / total block of the wireflow's basket, checkout and receipt
	let {
		subtotalCents,
		discountCents = 0,
		discountCode = null,
		deliveryCents,
		totalCents,
		totalLabel = 'Total'
	}: {
		subtotalCents: number;
		discountCents?: number;
		discountCode?: string | null;
		deliveryCents: number;
		totalCents: number;
		totalLabel?: string;
	} = $props();
</script>

<dl class="totals">
	<div><dt>Subtotal</dt><dd>{euro(subtotalCents)}</dd></div>
	{#if discountCents}
		<div class="discount"><dt>Discount{discountCode ? ` (${discountCode})` : ''}</dt><dd>−{euro(discountCents)}</dd></div>
	{/if}
	<div><dt>Standard delivery</dt><dd>{euro(deliveryCents)}</dd></div>
	<div><dt>Tax (21% VAT, included)</dt><dd>{euro(vatIncluded(totalCents))}</dd></div>
	<div class="total"><dt>{totalLabel}</dt><dd>{euro(totalCents)}</dd></div>
</dl>
<p class="fine">EUR · All prices include VAT</p>

<style>
	.totals {
		margin: 0;
	}
	.totals div {
		display: flex;
		justify-content: space-between;
		padding: 0.25rem 0;
		font-size: 0.9rem;
		font-family: var(--serif);
	}
	dt,
	dd {
		margin: 0;
	}
	.discount dd {
		color: var(--ok);
	}
	.total {
		border-top: 1px solid var(--line);
		margin-top: 0.4rem;
		padding-top: 0.6rem !important;
		font-size: 1.25rem !important;
	}
	.fine {
		margin: 0.2rem 0 0;
		font-size: 0.75rem;
		color: var(--muted);
		font-family: var(--serif);
	}
</style>
