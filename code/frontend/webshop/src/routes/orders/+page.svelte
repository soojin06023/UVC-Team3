<script lang="ts">
	import { api } from '#lib/api.js';
	import { date, euro, statusLabel } from '#lib/format.js';
	import { session } from '#lib/session.svelte.js';
	import RequireLogin from '#lib/components/RequireLogin.svelte';
	import type { Order } from '#lib/types.js';

	let orders = $state<Order[] | null>(null);
	let error = $state('');

	$effect(() => {
		if (!session.customer) return;
		api<Order[]>('GET', '/orders')
			.then((o) => (orders = o))
			.catch((e) => (error = e.message));
	});

	const tone = (status: string) =>
		status === 'COMPLETED' || status === 'DELIVERED' ? 'ok' : status === 'CANCELLED' ? 'danger' : '';
</script>

<svelte:head><title>My orders · Gifts4U</title></svelte:head>

<RequireLogin what="your orders">
	<h1>My orders</h1>
	{#if error}<p class="alert error">{error}</p>{/if}
	{#if orders && !orders.length}
		<div class="card"><p>You haven't ordered anything yet. <a href="/shop">Find a gift</a></p></div>
	{:else if orders}
		<div class="card">
			<table>
				<thead>
					<tr>
						<th>Order</th>
						<th>Date</th>
						<th>Products</th>
						<th>Status</th>
						<th class="num">Total</th>
					</tr>
				</thead>
				<tbody>
					{#each orders as order (order.webOrderNo)}
						<tr>
							<td><a href="/orders/{order.webOrderNo}"><strong>{order.webOrderNo}</strong></a></td>
							<td>{date(order.orderedAt)}</td>
							<td>{order.lines.map((l) => `${l.quantity} × ${l.product.name}`).join(', ')}</td>
							<td><span class="badge {tone(order.status)}">{statusLabel(order.status)}</span></td>
							<td class="num">{euro(order.totalCents)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<p class="muted">Loading…</p>
	{/if}
</RequireLogin>
