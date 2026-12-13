<script lang="ts">
  import { onMount } from 'svelte';

  const API_BASE_URL = 'http://localhost:4004/warehouse';

  type Order = {
    id: number;
    externalId: string | null;
    customerRef: string | null;
    status: string;
    createdAt: string;
    dispatchedAt: string | null;
    lines: {
      id: number;
      quantity: number;
      packedQty: number;
      product: {
        sku: string;
        name: string;
      };
    }[];
  };

  let orders = $state<Order[]>([]);
  let loading = $state(true);
  let error = $state('');
  let message = $state('');
  let updatingOrderId = $state<number | null>(null);

  let dispatchQueue = $derived(
    orders.filter(
      (order) =>
        order.status === 'PACKED' ||
        order.status === 'READY_FOR_DISPATCH'
    )
  );

  let dispatchedOrders = $derived(
    orders.filter((order) => order.status === 'DISPATCHED')
  );

  async function loadOrders() {
    loading = true;
    error = '';

    try {
      const response = await fetch(`${API_BASE_URL}/orders`);

      if (!response.ok) {
        throw new Error(`Warehouse service returned status ${response.status}`);
      }

      const result = (await response.json()) as { data: Order[] };
      orders = result.data;
    } catch (problem) {
      error =
        problem instanceof Error ? problem.message : 'Could not load orders.';
    } finally {
      loading = false;
    }
  }

  async function updateOrder(order: Order) {
    updatingOrderId = order.id;
    error = '';
    message = '';

    const action =
      order.status === 'PACKED' ? 'ready-for-dispatch' : 'dispatch';

    try {
      const response = await fetch(
        `${API_BASE_URL}/orders/${order.id}/${action}`,
        { method: 'POST' }
      );

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not update this order.');
      }

      message =
        action === 'ready-for-dispatch'
          ? `Order ${order.externalId ?? order.id} is ready for dispatch.`
          : `Order ${order.externalId ?? order.id} has been marked dispatched.`;

      await loadOrders();
    } catch (problem) {
      error =
        problem instanceof Error ? problem.message : 'Could not update this order.';
    } finally {
      updatingOrderId = null;
    }
  }

  onMount(() => {
    void loadOrders();
  });
</script>

<svelte:head>
  <title>Dispatch | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">OUTGOING ORDERS</p>
    <h2>Dispatch</h2>
    <p class="description">
      Prepare packed orders for dispatch and record when they leave the warehouse.
    </p>
  </div>

  <button class="secondary-button" type="button" onclick={loadOrders}>
    Refresh
  </button>
</section>

{#if message}
  <p class="notice success">{message}</p>
{/if}

{#if error}
  <p class="notice error" role="alert">{error}</p>
{/if}

<section class="panel">
  <div class="section-heading">
    <div>
      <h3>Dispatch queue</h3>
      <p>Packed orders that need dispatch preparation or confirmation.</p>
    </div>
    <span class="count">{dispatchQueue.length}</span>
  </div>

  {#if loading}
    <p class="message">Loading orders…</p>
  {:else if dispatchQueue.length === 0}
    <p class="message">No orders are waiting for dispatch.</p>
  {:else}
    <div class="order-list">
      {#each dispatchQueue as order}
        <article class="order-card">
          <div class="order-heading">
            <div>
              <p class="eyebrow">ORDER</p>
              <h4>{order.externalId ?? `Order ${order.id}`}</h4>
              {#if order.customerRef}
                <p class="order-reference">Customer reference: {order.customerRef}</p>
              {/if}
            </div>

            <span class:ready={order.status === 'READY_FOR_DISPATCH'} class="status">
              {order.status === 'PACKED' ? 'PACKED' : 'READY FOR DISPATCH'}
            </span>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Packed quantity</th>
                </tr>
              </thead>
              <tbody>
                {#each order.lines as line}
                  <tr>
                    <td>
                      <strong>{line.product.name}</strong>
                      <small>{line.product.sku}</small>
                    </td>
                    <td>{line.packedQty} / {line.quantity}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>

          <div class="order-footer">
            <p>Created {new Date(order.createdAt).toLocaleString()}</p>

            <button
              class="primary-button"
              type="button"
              disabled={updatingOrderId === order.id}
              onclick={() => updateOrder(order)}
            >
              {updatingOrderId === order.id
                ? 'Updating…'
                : order.status === 'PACKED'
                  ? 'Prepare for dispatch'
                  : 'Confirm dispatched'}
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<section class="panel dispatched-panel">
  <div class="section-heading">
    <div>
      <h3>Recently dispatched</h3>
      <p>Orders already marked as dispatched from the warehouse.</p>
    </div>
    <span class="count">{dispatchedOrders.length}</span>
  </div>

  {#if loading}
    <p class="message">Loading orders…</p>
  {:else if dispatchedOrders.length === 0}
    <p class="message">No dispatched orders yet.</p>
  {:else}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer reference</th>
            <th>Dispatched at</th>
          </tr>
        </thead>
        <tbody>
          {#each dispatchedOrders as order}
            <tr>
              <td><strong>{order.externalId ?? `Order ${order.id}`}</strong></td>
              <td>{order.customerRef ?? '—'}</td>
              <td>
                {order.dispatchedAt
                  ? new Date(order.dispatchedAt).toLocaleString()
                  : '—'}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  .page-heading,
  .section-heading,
  .order-heading,
  .order-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .page-heading {
    margin-bottom: 24px;
  }

  .eyebrow {
    margin: 0 0 7px;
    color: #638077;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.4px;
  }

  h2 {
    margin: 0;
    font-size: 28px;
  }

  h3,
  h4 {
    margin: 0;
    font-size: 16px;
  }

  .description,
  .section-heading p,
  .order-reference,
  .order-footer p {
    margin: 7px 0 0;
    color: #697872;
    font-size: 13px;
  }

  .panel,
  .order-card {
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .panel {
    overflow: hidden;
    margin-bottom: 18px;
  }

  .section-heading {
    padding: 20px;
    border-bottom: 1px solid #edf0ef;
  }

  .count {
    display: grid;
    width: 32px;
    height: 32px;
    place-items: center;
    border-radius: 50%;
    background: #edf3ef;
    color: #276354;
    font-size: 13px;
    font-weight: 700;
  }

  .order-list {
    display: grid;
    gap: 12px;
    padding: 16px;
  }

  .order-card {
    padding: 18px;
  }

  .status {
    padding: 6px 10px;
    border-radius: 20px;
    background: #f3f0e5;
    color: #75612a;
    font-size: 10px;
    font-weight: 700;
    white-space: nowrap;
  }

  .status.ready {
    background: #edf3ef;
    color: #276354;
  }

  .table-wrap {
    overflow-x: auto;
    margin-top: 16px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }

  th,
  td {
    padding: 11px 12px;
    border-top: 1px solid #edf0ef;
    font-size: 13px;
    white-space: nowrap;
  }

  th {
    color: #697872;
    font-size: 10px;
    text-transform: uppercase;
  }

  td {
    color: #34443e;
  }

  td strong,
  td small {
    display: block;
  }

  td small {
    margin-top: 4px;
    color: #7a8983;
    font-size: 11px;
  }

  .order-footer {
    margin-top: 16px;
  }

  .primary-button,
  .secondary-button {
    min-height: 40px;
    padding: 0 14px;
    border-radius: 8px;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .primary-button {
    border: 0;
    background: #153c35;
    color: white;
  }

  .secondary-button {
    border: 1px solid #d8e1dd;
    background: white;
    color: #276354;
  }

  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .message {
    margin: 0;
    padding: 22px 20px;
    color: #697872;
    font-size: 13px;
  }

  .notice {
    margin: 0 0 14px;
    font-size: 13px;
  }

  .success {
    color: #276354;
  }

  .error {
    color: #9c2f2f;
  }

  @media (max-width: 650px) {
    .page-heading,
    .order-heading,
    .order-footer {
      align-items: flex-start;
      flex-direction: column;
    }

    .order-footer .primary-button {
      width: 100%;
    }
  }
</style>