<script lang="ts">
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import { date, designOf, PAYMENT_LABELS, euro, statusLabel } from '#lib/format.js';
	import { session } from '#lib/session.svelte.js';
	import OrderSteps from '#lib/components/OrderSteps.svelte';
	import ProductArt from '#lib/components/ProductArt.svelte';
	import ItemNote from '#lib/components/ItemNote.svelte';
	import Totals from '#lib/components/Totals.svelte';
	import RequireLogin from '#lib/components/RequireLogin.svelte';
	import type { Order } from '#lib/types.js';

	let order = $state<Order | null>(null);
	let error = $state('');
	let actionError = $state('');
	let notice = $state('');
	let busy = $state(false);
	let complaintType = $state<'complaint' | 'return'>('complaint');
	let complaintMessage = $state('');
	let showComplaint = $state(false);

	const webOrderNo = $derived(page.params.webOrderNo ?? '');
	const isNew = $derived(page.url.searchParams.get('new') === '1');

	$effect(() => {
		if (!session.customer) return;
		api<Order>('GET', `/orders/${encodeURIComponent(webOrderNo)}`)
			.then((o) => (order = o))
			.catch((e) => (error = e.message));
	});

	const paid = $derived(order?.payments?.find((p) => p.status === 'paid'));
	const subtotal = $derived(order ? order.lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0) : 0);
	const canConfirm = $derived(order?.status === 'SHIPPED' || order?.status === 'DELIVERED');
	const canComplain = $derived(['SHIPPED', 'DELIVERED', 'COMPLETED'].includes(order?.status ?? ''));

	async function confirmReceived() {
		busy = true;
		actionError = '';
		try {
			order = await api<Order>('POST', `/orders/${webOrderNo}/received`);
			notice = 'Thanks for letting us know your order arrived. Enjoy your gift!';
		} catch (e) {
			actionError = (e as Error).message;
		} finally {
			busy = false;
		}
	}

	async function sendComplaint(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		actionError = '';
		try {
			order = await api<Order>('POST', `/orders/${webOrderNo}/complaints`, { type: complaintType, message: complaintMessage });
			notice =
				complaintType === 'return'
					? 'Your return request was sent. We will e-mail you a return label.'
					: 'Your complaint was sent. We will get back to you within 2 working days.';
			complaintMessage = '';
			showComplaint = false;
		} catch (e) {
			actionError = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{isNew ? 'Thank you' : webOrderNo} · Gifts4U</title></svelte:head>

<RequireLogin what="this order">
	<div class="page">
		{#if isNew}
			<p class="crumbs">Checkout / Receipt</p>
		{:else}
			<p class="crumbs"><a href="/orders">My orders</a> / {webOrderNo}</p>
		{/if}

		{#if error}
			<p class="alert error">{error}</p>
		{:else if order}
			<h1>{isNew ? 'Thank you for your order!' : `Order ${order.webOrderNo}`}</h1>
			<p class="lead">
				{isNew ? 'Your personalized gifts are one step closer.' : `Ordered on ${date(order.orderedAt)}`} · Expected by {date(order.promisedAt)}
			</p>
			{#if notice}<p class="alert ok" role="status">{notice}</p>{/if}
			{#if actionError}<p class="alert error" role="alert">{actionError}</p>{/if}

			<section class="card receipt">
				<div class="head">
					<h2>Your receipt</h2>
					<span class="paid">{paid?.method === 'INVOICE' ? 'On invoice' : 'Paid'}</span>
				</div>
				<p class="meta">Receipt · Order {order.webOrderNo} · Invoice {order.invoice?.invoiceNo} · {date(order.invoice?.issuedAt)}</p>
				<ul>
					{#each order.lines as line (line.id)}
						<li>
							<ProductArt
								type={line.product.productType}
								colour={line.product.colour}
								design={designOf(line.product)}
								text={line.personalisation?.customText}
								image={line.personalisation?.imageUrl}
								size="sm"
							/>
							<div>
								{line.product.name}
								<ItemNote product={line.product} customText={line.personalisation?.customText} imageUrl={line.personalisation?.imageUrl} />
								<small class="muted">Qty {line.quantity}</small>
								{#if line.personalisation?.checkStatus === 'rejected'}<span class="badge danger">Design not approved, we will contact you</span>{/if}
							</div>
							<span>{euro(line.quantity * line.unitPriceCents)}</span>
						</li>
					{/each}
				</ul>
				<Totals
					subtotalCents={subtotal}
					discountCents={order.discountCents}
					discountCode={order.discountCode}
					deliveryCents={order.deliveryCents}
					totalCents={order.totalCents}
					totalLabel={paid?.method === 'INVOICE' ? 'Total due' : 'Total paid'}
				/>
			</section>

			<section class="card info">
				<div>
					<h3>Payment</h3>
					<p>{paid ? PAYMENT_LABELS[paid.method] : '–'} · {paid?.method === 'INVOICE' ? 'Due within 30 days' : 'Payment received'}</p>
				</div>
				<div>
					<h3>Delivery</h3>
					<p>
						Standard delivery to {order.address?.street}, {order.address?.postcode} {order.address?.city}<br />
						Within 5 working days after personalisation. We'll let you know when your gifts are on their way.
					</p>
				</div>
				<div>
					<h3>Status: {statusLabel(order.status)}</h3>
					<OrderSteps status={order.status} />
					<div class="actions">
						{#if canConfirm}
							<button class="btn" disabled={busy} onclick={confirmReceived}>I received my order</button>
						{/if}
						{#if canComplain && !showComplaint}
							<button class="btn secondary" onclick={() => (showComplaint = true)}>Report a problem or return</button>
						{/if}
					</div>
				</div>

				{#if showComplaint}
					<form class="complaint" onsubmit={sendComplaint}>
						<h3>Report a problem or return</h3>
						<div class="field">
							<label class="radio"><input type="radio" value="complaint" bind:group={complaintType} /> Report a problem with my order</label>
							<label class="radio"><input type="radio" value="return" bind:group={complaintType} /> Return products</label>
						</div>
						<div class="field">
							<label for="message">{complaintType === 'return' ? 'Which products and why?' : 'What went wrong?'}</label>
							<textarea id="message" rows="4" required minlength="10" bind:value={complaintMessage}></textarea>
							<small>Personalised gifts can only be returned when they arrived damaged or misprinted.</small>
						</div>
						<button class="btn" disabled={busy}>Send</button>
						<button class="link-btn" type="button" onclick={() => (showComplaint = false)}>Cancel</button>
					</form>
				{/if}

				{#if order.complaints?.length}
					<div>
						<h3>Your messages about this order</h3>
						{#each order.complaints as c (c.id)}
							<p class="msg">
								<span class="badge {c.status === 'open' ? 'warn' : 'ok'}">{c.type === 'return' ? 'Return' : 'Complaint'} · {c.status}</span>
								<span class="muted">{date(c.createdAt)}</span><br />{c.message}
							</p>
						{/each}
					</div>
				{/if}
			</section>

			<button class="btn block print" onclick={() => window.print()}>Download receipt</button>
			<p class="center"><a class="back" href="/shop">← Continue shopping</a></p>
		{:else}
			<p class="lead">Loading…</p>
		{/if}
	</div>
</RequireLogin>

<style>
	.page {
		max-width: 640px;
		margin: 0 auto;
	}
	.receipt,
	.info {
		margin-bottom: 0.75rem;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.paid {
		background: var(--brand-soft);
		color: var(--brand);
		font-size: 0.8rem;
		padding: 0.15rem 0.6rem;
		border-radius: 3px;
	}
	.meta {
		font-size: 0.8rem;
		color: var(--muted);
		margin: 0 0 0.75rem;
		font-family: var(--serif);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0 0 0.75rem;
	}
	li {
		display: grid;
		grid-template-columns: 48px 1fr auto;
		gap: 0.75rem;
		align-items: center;
		padding: 0.45rem 0;
		font-family: var(--serif);
		font-size: 0.92rem;
	}
	.info {
		background: #fff7fa;
		display: grid;
		gap: 0.75rem;
		font-family: var(--serif);
	}
	.info h3 {
		font-size: 1rem;
		margin: 0;
	}
	.info p {
		margin: 0.15rem 0 0;
		font-size: 0.88rem;
		color: #5c4652;
	}
	.actions {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.complaint {
		border-top: 1px solid var(--line);
		padding-top: 0.75rem;
	}
	.radio {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 400;
	}
	.radio input {
		width: auto;
	}
	.msg {
		border-top: 1px solid var(--line);
		padding-top: 0.4rem;
	}
	.print {
		margin-top: 0.5rem;
	}
	.center {
		text-align: center;
	}
	@media print {
		.print,
		.actions,
		.back {
			display: none;
		}
	}
</style>
