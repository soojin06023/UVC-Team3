<script lang="ts">
  import { onMount } from 'svelte';

  const API_BASE_URL = 'http://localhost:4002/warehouse';

  type Product = {
    id: number;
    sku: string;
    name: string;
  };

  type InventoryRow = {
    productId: number;
    locationId: number;
    reserved: number;
    location: {
      code: string;
    };
  };

  type OrderLine = {
    id: number;
    productId: number;
    quantity: number;
    pickedQty: number;
    packedQty: number;
    product: Product;
  };

  type WarehouseOrder = {
    id: number;
    externalId: string | null;
    customerRef: string | null;
    status: string;
    createdAt: string;
    dispatchedAt: string | null;
    lines: OrderLine[];
  };

  type NewOrderLine = {
    productId: number | undefined;
    quantity: number | undefined;
  };

  type ApiList<T> = {
    data: T[];
  };

  let orders = $state<WarehouseOrder[]>([]);
  let products = $state<Product[]>([]);
  let inventory = $state<InventoryRow[]>([]);
  let loading = $state(true);
  let pageError = $state('');

  let externalId = $state('');
  let customerRef = $state('');
  let newLines = $state<NewOrderLine[]>([
    { productId: undefined, quantity: 1 }
  ]);
  let savingOrder = $state(false);
  let createMessage = $state('');
  let createError = $state('');

  let actionMessage = $state('');
  let actionError = $state('');
  let busyAction = $state('');

  let pickLocationByLine = $state<Record<number, number | undefined>>({});
  let pickQuantityByLine = $state<Record<number, number | undefined>>({});
  let busyPickLineId = $state<number | undefined>(undefined);

  async function getList<T>(path: string): Promise<T[]> {
    const response = await fetch(`${API_BASE_URL}${path}`);

    if (!response.ok) {
      throw new Error(`${path} returned status ${response.status}`);
    }

    const result = (await response.json()) as ApiList<T>;
    return result.data;
  }

  async function loadPage() {
    loading = true;
    pageError = '';

    try {
      const [loadedOrders, loadedProducts, loadedInventory] = await Promise.all([
        getList<WarehouseOrder>('/orders'),
        getList<Product>('/products'),
        getList<InventoryRow>('/inventory')
      ]);

      orders = loadedOrders;
      products = loadedProducts;
      inventory = loadedInventory;

      if (products.length > 0) {
        newLines = newLines.map((line) => ({
          ...line,
          productId: line.productId ?? products[0].id
        }));
      }

      const nextLocations = { ...pickLocationByLine };
      const nextQuantities = { ...pickQuantityByLine };

      for (const order of loadedOrders) {
        for (const line of order.lines) {
          const reservedStock = loadedInventory.filter(
            (row) => row.productId === line.productId && row.reserved > 0
          );

          const currentLocationIsReserved = reservedStock.some(
            (row) => row.locationId === nextLocations[line.id]
          );

          if (!currentLocationIsReserved) {
            nextLocations[line.id] = reservedStock[0]?.locationId;
          }

          nextQuantities[line.id] = Math.max(line.quantity - line.pickedQty, 0);
        }
      }

      pickLocationByLine = nextLocations;
      pickQuantityByLine = nextQuantities;
    } catch (problem) {
      pageError = problem instanceof Error ? problem.message : 'Could not load orders';
    } finally {
      loading = false;
    }
  }

  function addOrderLine() {
    newLines = [
      ...newLines,
      { productId: products[0]?.id, quantity: 1 }
    ];
  }

  function removeOrderLine(indexToRemove: number) {
    if (newLines.length <= 1) return;
    newLines = newLines.filter((_, index) => index !== indexToRemove);
  }

  async function createOrder(event: SubmitEvent) {
    event.preventDefault();
    createMessage = '';
    createError = '';

    if (
      newLines.some(
        (line) =>
          line.productId === undefined ||
          line.quantity === undefined ||
          !Number.isInteger(line.quantity) ||
          line.quantity < 1
      )
    ) {
      createError = 'Choose a product and enter a quantity for every order line.';
      return;
    }

    savingOrder = true;

    try {
      const response = await fetch(`${API_BASE_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(externalId.trim() ? { externalId: externalId.trim() } : {}),
          ...(customerRef.trim() ? { customerRef: customerRef.trim() } : {}),
          lines: newLines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity
          }))
        })
      });

      const result = (await response.json()) as {
        data?: WarehouseOrder;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not create order');
      }

      createMessage = `Order ${result.data?.externalId ?? `#${result.data?.id}`} was added.`;
      externalId = '';
      customerRef = '';
      newLines = [{ productId: products[0]?.id, quantity: 1 }];

      await loadPage();
    } catch (problem) {
      createError = problem instanceof Error ? problem.message : 'Could not create order';
    } finally {
      savingOrder = false;
    }
  }

  async function runOrderAction(
    orderId: number,
    action: 'reserve' | 'pack' | 'ready-for-dispatch' | 'dispatch'
  ) {
    actionMessage = '';
    actionError = '';
    busyAction = `${orderId}-${action}`;

    try {
      const response = await fetch(`${API_BASE_URL}/orders/${orderId}/${action}`, {
        method: 'POST'
      });

      const result = (await response.json()) as {
        data?: WarehouseOrder;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not update order');
      }

      actionMessage = `Order ${result.data?.externalId ?? `#${orderId}`} updated.`;
      await loadPage();
    } catch (problem) {
      actionError = problem instanceof Error ? problem.message : 'Could not update order';
    } finally {
      busyAction = '';
    }
  }

  async function pickOrderLine(orderId: number, line: OrderLine) {
    actionMessage = '';
    actionError = '';

    const locationId = pickLocationByLine[line.id];
    const quantity = pickQuantityByLine[line.id];

    if (locationId === undefined) {
      actionError = `Choose a reserved stock location for ${line.product.sku}.`;
      return;
    }

    if (
      quantity === undefined ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > line.quantity - line.pickedQty
    ) {
      actionError = `Enter a valid remaining pick quantity for ${line.product.sku}.`;
      return;
    }

    busyPickLineId = line.id;

    try {
      const response = await fetch(`${API_BASE_URL}/orders/${orderId}/pick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lineId: line.id,
          locationId,
          quantity
        })
      });

      const result = (await response.json()) as {
        data?: WarehouseOrder;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not pick this product');
      }

      actionMessage = `Picked ${quantity} of ${line.product.sku}.`;
      await loadPage();
    } catch (problem) {
      actionError = problem instanceof Error ? problem.message : 'Could not pick this product';
    } finally {
      busyPickLineId = undefined;
    }
  }

  function reservedLocations(productId: number) {
    return inventory.filter(
      (row) => row.productId === productId && row.reserved > 0
    );
  }

  onMount(() => {
    void loadPage();
  });
</script>

<svelte:head>
  <title>Orders | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">FULFILMENT</p>
    <h2>Orders</h2>
    <p class="description">Reserve, pick, pack, and hand off Warehouse orders.</p>
  </div>
</section>

<section class="panel create-panel">
  <div class="section-heading">
    <h3>Add an order</h3>
    <p>Create a local Warehouse order record.</p>
  </div>

  <form class="order-form" onsubmit={createOrder}>
    <div class="order-details">
      <label class="field">
        Order ID
        <input bind:value={externalId} placeholder="e.g. CT-ORDER-002" />
      </label>

      <label class="field">
        Customer reference
        <input bind:value={customerRef} placeholder="e.g. GIFT-124" />
      </label>
    </div>

    <div class="lines-heading">
      <strong>Products</strong>
      <button class="secondary-button" type="button" onclick={addOrderLine}>
        Add product line
      </button>
    </div>

    {#each newLines as line, index}
      <div class="new-line">
        <label class="field">
          Product
          <select bind:value={line.productId} required disabled={products.length === 0}>
            {#each products as product}
              <option value={product.id}>{product.sku} — {product.name}</option>
            {/each}
          </select>
        </label>

        <label class="field">
          Quantity
          <input bind:value={line.quantity} type="number" min="1" step="1" required />
        </label>

        <button
          class="remove-button"
          type="button"
          onclick={() => removeOrderLine(index)}
          disabled={newLines.length === 1}
        >
          Remove
        </button>
      </div>
    {/each}

    <button class="primary-button" type="submit" disabled={savingOrder || products.length === 0}>
      {savingOrder ? 'Saving…' : 'Add order'}
    </button>
  </form>

  {#if products.length === 0 && !loading}
    <p class="feedback error">Add a product in Inventory before creating an order.</p>
  {/if}

  {#if createMessage}
    <p class="feedback success">{createMessage}</p>
  {/if}

  {#if createError}
    <p class="feedback error" role="alert">{createError}</p>
  {/if}
</section>

{#if pageError}
  <p class="notice error" role="alert">{pageError}</p>
{/if}

{#if actionMessage}
  <p class="notice success">{actionMessage}</p>
{/if}

{#if actionError}
  <p class="notice error" role="alert">{actionError}</p>
{/if}

<section class="order-list">
  <div class="list-heading">
    <div>
      <h3>Warehouse orders</h3>
      <p>Order progress and available fulfilment actions.</p>
    </div>

    <button class="secondary-button" type="button" onclick={loadPage} disabled={loading}>
      {loading ? 'Loading…' : 'Refresh'}
    </button>
  </div>

  {#if loading}
    <div class="panel empty-state">Loading orders…</div>
  {:else if orders.length === 0}
    <div class="panel empty-state">No Warehouse orders yet.</div>
  {:else}
    <div class="order-cards">
      {#each orders as order}
        <article class="panel order-card">
          <div class="order-header">
            <div>
              <p class="eyebrow">ORDER</p>
              <h4>{order.externalId ?? `Order #${order.id}`}</h4>
              {#if order.customerRef}
                <p class="customer-ref">Customer reference: {order.customerRef}</p>
              {/if}
            </div>

            <span class="status">{order.status.replaceAll('_', ' ')}</span>
          </div>

          <div class="order-lines">
            {#each order.lines as line}
              <div class="order-line">
                <div class="product-info">
                  <strong>{line.product.name}</strong>
                  <small>{line.product.sku}</small>
                </div>

                <div class="line-progress">
                  <span>Ordered: {line.quantity}</span>
                  <span>Picked: {line.pickedQty}</span>
                  <span>Packed: {line.packedQty}</span>
                </div>

                {#if ['RESERVED', 'PICKING'].includes(order.status) && line.pickedQty < line.quantity}
                  <div class="pick-controls">
                    <label class="field">
                      Reserved location
                      <select bind:value={pickLocationByLine[line.id]}>
                        {#each reservedLocations(line.productId) as stock}
                          <option value={stock.locationId}>{stock.location.code}</option>
                        {/each}
                      </select>
                    </label>

                    <label class="field">
                      Pick quantity
                      <input
                        bind:value={pickQuantityByLine[line.id]}
                        type="number"
                        min="1"
                        max={line.quantity - line.pickedQty}
                        step="1"
                      />
                    </label>

                    <button
                      class="secondary-button"
                      type="button"
                      onclick={() => pickOrderLine(order.id, line)}
                      disabled={busyPickLineId === line.id || reservedLocations(line.productId).length === 0}
                    >
                      {busyPickLineId === line.id ? 'Picking…' : 'Pick'}
                    </button>
                  </div>
                {/if}
              </div>
            {/each}
          </div>

          <div class="order-actions">
            {#if order.status === 'RECEIVED'}
              <button
                class="primary-button"
                type="button"
                onclick={() => runOrderAction(order.id, 'reserve')}
                disabled={busyAction !== ''}
              >
                {busyAction === `${order.id}-reserve` ? 'Reserving…' : 'Reserve stock'}
              </button>
            {:else if order.status === 'PICKED'}
              <button
                class="primary-button"
                type="button"
                onclick={() => runOrderAction(order.id, 'pack')}
                disabled={busyAction !== ''}
              >
                {busyAction === `${order.id}-pack` ? 'Packing…' : 'Mark packed'}
              </button>
            {:else if order.status === 'PACKED'}
              <button
                class="primary-button"
                type="button"
                onclick={() => runOrderAction(order.id, 'ready-for-dispatch')}
                disabled={busyAction !== ''}
              >
                {busyAction === `${order.id}-ready-for-dispatch` ? 'Updating…' : 'Ready for dispatch'}
              </button>
            {:else if order.status === 'READY_FOR_DISPATCH'}
              <button
                class="primary-button"
                type="button"
                onclick={() => runOrderAction(order.id, 'dispatch')}
                disabled={busyAction !== ''}
              >
                {busyAction === `${order.id}-dispatch` ? 'Updating…' : 'Mark dispatched'}
              </button>
            {/if}

            {#if order.dispatchedAt}
              <span class="dispatched-date">
                Dispatched {new Date(order.dispatchedAt).toLocaleString()}
              </span>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  .page-heading {
    margin-bottom: 24px;
  }

  h2,
  h3,
  h4,
  p {
    margin-top: 0;
  }

  h2 {
    margin-bottom: 8px;
    font-size: 28px;
  }

  h3 {
    margin-bottom: 6px;
    font-size: 17px;
  }

  h4 {
    margin-bottom: 0;
    font-size: 15px;
  }

  .eyebrow {
    margin-bottom: 8px;
    color: #638077;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.3px;
  }

  .description,
  .section-heading p,
  .list-heading p {
    margin-bottom: 0;
    color: #697872;
    font-size: 13px;
  }

  .panel {
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .create-panel {
    margin-bottom: 22px;
    padding: 20px;
  }

  .order-form {
    display: grid;
    gap: 16px;
    margin-top: 18px;
  }

  .order-details {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .lines-heading,
  .list-heading,
  .order-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .lines-heading strong {
    font-size: 13px;
  }

  .new-line {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(120px, 1fr) auto;
    align-items: end;
    gap: 12px;
  }

  .field {
    display: grid;
    gap: 6px;
    color: #52635d;
    font-size: 12px;
    font-weight: 700;
  }

  input,
  select {
    width: 100%;
    min-height: 40px;
    padding: 0 11px;
    border: 1px solid #d8e1dd;
    border-radius: 8px;
    background: white;
    color: #17211f;
    font: inherit;
    font-weight: 400;
  }

  input:focus,
  select:focus {
    border-color: #276354;
    outline: 2px solid #d7ed9f;
  }

  .primary-button,
  .secondary-button,
  .remove-button {
    min-height: 38px;
    padding: 0 13px;
    border-radius: 8px;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .primary-button {
    justify-self: start;
    border: 0;
    background: #153c35;
    color: white;
  }

  .secondary-button {
    border: 1px solid #d8e1dd;
    background: white;
    color: #276354;
  }

  .remove-button {
    border: 1px solid #ecd7d7;
    background: white;
    color: #9c2f2f;
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .order-list {
    display: grid;
    gap: 14px;
  }

  .order-cards {
    display: grid;
    gap: 14px;
  }

  .order-card {
    padding: 20px;
  }

  .order-header .eyebrow {
    margin-bottom: 5px;
  }

  .customer-ref {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  .status {
    padding: 7px 10px;
    border-radius: 20px;
    background: #eef1ef;
    color: #52635d;
    font-size: 10px;
    font-weight: 700;
  }

  .order-lines {
    display: grid;
    margin-top: 16px;
  }

  .order-line {
    display: grid;
    grid-template-columns: minmax(150px, 1fr) minmax(200px, 1fr) minmax(300px, 2fr);
    align-items: center;
    gap: 14px;
    padding: 14px 0;
    border-top: 1px solid #edf0ef;
  }

  .product-info strong,
  .product-info small {
    display: block;
  }

  .product-info strong {
    color: #34443e;
    font-size: 13px;
  }

  .product-info small {
    margin-top: 4px;
    color: #7a8983;
    font-size: 11px;
  }

  .line-progress {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    color: #697872;
    font-size: 11px;
  }

  .pick-controls {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(100px, 0.7fr) auto;
    align-items: end;
    gap: 10px;
  }

  .order-actions {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-top: 12px;
  }

  .dispatched-date {
    color: #697872;
    font-size: 12px;
  }

  .feedback,
  .notice {
    margin: 12px 0 0;
    font-size: 13px;
  }

  .notice {
    padding: 12px 14px;
    border-radius: 8px;
    background: white;
  }

  .success {
    color: #276354;
  }

  .error {
    color: #9c2f2f;
  }

  .empty-state {
    padding: 24px;
    color: #697872;
    font-size: 13px;
  }

  @media (max-width: 950px) {
    .order-line {
      grid-template-columns: 1fr 1fr;
    }

    .pick-controls {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 600px) {
    .order-details,
    .new-line,
    .order-line,
    .pick-controls {
      grid-template-columns: 1fr;
    }

    .list-heading,
    .order-header {
      align-items: flex-start;
      flex-direction: column;
    }

    .order-actions {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>