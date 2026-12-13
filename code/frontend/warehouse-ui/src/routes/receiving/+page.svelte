<script lang="ts">
  import { onMount } from 'svelte';

  const API_BASE_URL = 'http://localhost:4002/warehouse';

  type Product = {
    id: number;
    sku: string;
    name: string;
  };

  type Location = {
    id: number;
    code: string;
    name: string;
  };

  type ReceiptLine = {
    id: number;
    productId: number;
    expectedQty: number;
    receivedQty: number;
    damagedQty: number;
    missingQty: number;
    locationId: number | null;
    product: Product;
  };

  type Receipt = {
    id: number;
    reference: string;
    status: string;
    notes: string | null;
    createdAt: string;
    receivedAt: string | null;
    lines: ReceiptLine[];
  };

  type NewReceiptLine = {
    productId: number | undefined;
    expectedQty: number | undefined;
  };

  type ReceiveInput = {
    lineId: number;
    productId: number;
    sku: string;
    productName: string;
    expectedQty: number;
    locationId: number | undefined;
    receivedQty: number | undefined;
    damagedQty: number | undefined;
    missingQty: number | undefined;
  };

  type ApiList<T> = {
    data: T[];
  };

  let receipts = $state<Receipt[]>([]);
  let products = $state<Product[]>([]);
  let locations = $state<Location[]>([]);

  let loading = $state(true);
  let pageError = $state('');

  let reference = $state('');
  let notes = $state('');
  let newLines = $state<NewReceiptLine[]>([
    { productId: undefined, expectedQty: 1 }
  ]);
  let savingReceipt = $state(false);
  let receiptMessage = $state('');
  let receiptError = $state('');

  let activeReceiptId = $state<number | undefined>(undefined);
  let receiveInputs = $state<ReceiveInput[]>([]);
  let savingReceive = $state(false);
  let receiveMessage = $state('');
  let receiveError = $state('');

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
      const [loadedReceipts, loadedProducts, loadedLocations] = await Promise.all([
        getList<Receipt>('/receipts'),
        getList<Product>('/products'),
        getList<Location>('/locations')
      ]);

      receipts = loadedReceipts;
      products = loadedProducts;
      locations = loadedLocations;

      if (products.length > 0) {
        newLines = newLines.map((line) => ({
          ...line,
          productId: line.productId ?? products[0].id
        }));
      }
    } catch (problem) {
      pageError = problem instanceof Error ? problem.message : 'Could not load receiving data';
    } finally {
      loading = false;
    }
  }

  function addReceiptLine() {
    newLines = [
      ...newLines,
      { productId: products[0]?.id, expectedQty: 1 }
    ];
  }

  function removeReceiptLine(indexToRemove: number) {
    if (newLines.length <= 1) return;
    newLines = newLines.filter((_, index) => index !== indexToRemove);
  }

  async function createReceipt(event: SubmitEvent) {
    event.preventDefault();
    receiptMessage = '';
    receiptError = '';

    if (!reference.trim()) {
      receiptError = 'Enter a delivery reference.';
      return;
    }

    if (
      newLines.some(
        (line) =>
          line.productId === undefined ||
          line.expectedQty === undefined ||
          !Number.isInteger(line.expectedQty) ||
          line.expectedQty < 1
      )
    ) {
      receiptError = 'Choose a product and enter an expected quantity for every line.';
      return;
    }

    savingReceipt = true;

    try {
      const response = await fetch(`${API_BASE_URL}/receipts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: reference.trim(),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          lines: newLines.map((line) => ({
            productId: line.productId,
            expectedQty: line.expectedQty
          }))
        })
      });

      const result = (await response.json()) as {
        data?: Receipt;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not create delivery');
      }

      receiptMessage = `Delivery ${result.data?.reference ?? reference} was added.`;
      reference = '';
      notes = '';
      newLines = [{ productId: products[0]?.id, expectedQty: 1 }];

      await loadPage();
    } catch (problem) {
      receiptError = problem instanceof Error ? problem.message : 'Could not create delivery';
    } finally {
      savingReceipt = false;
    }
  }

  function startReceiving(receipt: Receipt) {
    if (activeReceiptId === receipt.id) {
      activeReceiptId = undefined;
      receiveInputs = [];
      receiveError = '';
      return;
    }

    activeReceiptId = receipt.id;
    receiveMessage = '';
    receiveError = '';

    receiveInputs = receipt.lines.map((line) => ({
      lineId: line.id,
      productId: line.productId,
      sku: line.product.sku,
      productName: line.product.name,
      expectedQty: line.expectedQty,
      locationId: line.locationId ?? locations[0]?.id,
      receivedQty: Math.max(line.expectedQty - line.receivedQty - line.missingQty, 0),
      damagedQty: 0,
      missingQty: 0
    }));
  }

  async function receiveGoods(event: SubmitEvent, receiptId: number) {
    event.preventDefault();
    receiveMessage = '';
    receiveError = '';

    if (
      receiveInputs.some(
        (line) =>
          line.locationId === undefined ||
          line.receivedQty === undefined ||
          line.damagedQty === undefined ||
          line.missingQty === undefined ||
          !Number.isInteger(line.receivedQty) ||
          !Number.isInteger(line.damagedQty) ||
          !Number.isInteger(line.missingQty) ||
          line.receivedQty < 0 ||
          line.damagedQty < 0 ||
          line.missingQty < 0
      )
    ) {
      receiveError = 'Choose a location and enter whole quantities of zero or more.';
      return;
    }

    if (receiveInputs.some((line) => line.damagedQty! > line.receivedQty!)) {
      receiveError = 'Damaged quantity cannot be greater than received quantity.';
      return;
    }

    savingReceive = true;

    try {
      const response = await fetch(`${API_BASE_URL}/receipts/${receiptId}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: receiveInputs.map((line) => ({
            lineId: line.lineId,
            locationId: line.locationId,
            receivedQty: line.receivedQty,
            damagedQty: line.damagedQty,
            missingQty: line.missingQty
          }))
        })
      });

      const result = (await response.json()) as {
        data?: Receipt;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not register received goods');
      }

      receiveMessage = `Delivery ${result.data?.reference ?? ''} was updated.`;
      activeReceiptId = undefined;
      receiveInputs = [];

      await loadPage();
    } catch (problem) {
      receiveError =
        problem instanceof Error ? problem.message : 'Could not register received goods';
    } finally {
      savingReceive = false;
    }
  }

  onMount(() => {
    void loadPage();
  });
</script>

<svelte:head>
  <title>Receiving | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">INBOUND STOCK</p>
    <h2>Goods receiving</h2>
    <p class="description">Register expected deliveries and record what arrived.</p>
  </div>
</section>

<section class="panel form-panel">
  <div class="section-heading">
    <h3>Register expected delivery</h3>
    <p>Add the delivery reference and the products expected in it.</p>
  </div>

  <form class="receipt-form" onsubmit={createReceipt}>
    <label class="field">
      Delivery reference
      <input bind:value={reference} required placeholder="e.g. DEL-1003" />
    </label>

    <label class="field notes-field">
      Notes
      <input bind:value={notes} placeholder="Optional delivery notes" />
    </label>

    <div class="lines-heading">
      <strong>Expected products</strong>
      <button class="secondary-button" type="button" onclick={addReceiptLine}>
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
          Expected quantity
          <input bind:value={line.expectedQty} type="number" min="1" step="1" required />
        </label>

        <button
          class="remove-button"
          type="button"
          onclick={() => removeReceiptLine(index)}
          disabled={newLines.length === 1}
        >
          Remove
        </button>
      </div>
    {/each}

    <button class="primary-button" type="submit" disabled={savingReceipt || products.length === 0}>
      {savingReceipt ? 'Saving…' : 'Register delivery'}
    </button>
  </form>

  {#if products.length === 0 && !loading}
    <p class="feedback error">Add a product in Inventory before registering a delivery.</p>
  {/if}

  {#if receiptMessage}
    <p class="feedback success">{receiptMessage}</p>
  {/if}

  {#if receiptError}
    <p class="feedback error" role="alert">{receiptError}</p>
  {/if}
</section>

{#if receiveMessage}
  <p class="notice success">{receiveMessage}</p>
{/if}

{#if pageError}
  <p class="notice error" role="alert">{pageError}</p>
{/if}

<section class="receipt-list">
  <div class="list-heading">
    <div>
      <h3>Expected deliveries</h3>
      <p>Open a delivery to record received, damaged, and missing quantities.</p>
    </div>
    <button class="secondary-button" type="button" onclick={loadPage} disabled={loading}>
      {loading ? 'Loading…' : 'Refresh'}
    </button>
  </div>

  {#if loading}
    <div class="panel empty-state">Loading deliveries…</div>
  {:else if receipts.length === 0}
    <div class="panel empty-state">No deliveries have been registered yet.</div>
  {:else}
    <div class="receipt-cards">
      {#each receipts as receipt}
        <article class="panel receipt-card">
          <div class="receipt-header">
            <div>
              <p class="eyebrow">DELIVERY</p>
              <h4>{receipt.reference}</h4>
            </div>

            <div class="header-actions">
              <span class:status-open={receipt.status === 'EXPECTED' || receipt.status === 'PARTIAL'} class="status">
                {receipt.status}
              </span>

              <button
                class="secondary-button"
                type="button"
                onclick={() => startReceiving(receipt)}
                disabled={!['EXPECTED', 'PARTIAL'].includes(receipt.status) || locations.length === 0}
              >
                {activeReceiptId === receipt.id ? 'Close' : 'Receive goods'}
              </button>
            </div>
          </div>

          {#if receipt.notes}
            <p class="receipt-notes">{receipt.notes}</p>
          {/if}

          <div class="receipt-lines">
            {#each receipt.lines as line}
              <div class="receipt-line-summary">
                <div>
                  <strong>{line.product.name}</strong>
                  <small>{line.product.sku}</small>
                </div>
                <span>Expected {line.expectedQty}</span>
                <span>Received {line.receivedQty}</span>
                <span>Damaged {line.damagedQty}</span>
                <span>Missing {line.missingQty}</span>
              </div>
            {/each}
          </div>

          {#if activeReceiptId === receipt.id}
            <form
              class="receive-form"
              onsubmit={(event) => receiveGoods(event, receipt.id)}
            >
              <h4>Record delivery quantities</h4>

              {#each receiveInputs as line}
                <div class="receive-line">
                  <div class="receive-product">
                    <strong>{line.productName}</strong>
                    <small>{line.sku} · Expected {line.expectedQty}</small>
                  </div>

                  <label class="field">
                    Put away at
                    <select bind:value={line.locationId} required>
                      {#each locations as location}
                        <option value={location.id}>{location.code} — {location.name}</option>
                      {/each}
                    </select>
                  </label>

                  <label class="field">
                    Received
                    <input bind:value={line.receivedQty} type="number" min="0" step="1" required />
                  </label>

                  <label class="field">
                    Damaged
                    <input bind:value={line.damagedQty} type="number" min="0" step="1" required />
                  </label>

                  <label class="field">
                    Missing
                    <input bind:value={line.missingQty} type="number" min="0" step="1" required />
                  </label>
                </div>
              {/each}

              <button class="primary-button" type="submit" disabled={savingReceive}>
                {savingReceive ? 'Saving…' : 'Save received quantities'}
              </button>

              {#if receiveError}
                <p class="feedback error" role="alert">{receiveError}</p>
              {/if}
            </form>
          {/if}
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

  .form-panel {
    margin-bottom: 22px;
    padding: 20px;
  }

  .receipt-form {
    display: grid;
    gap: 16px;
    margin-top: 18px;
  }

  .new-line {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(140px, 1fr) auto;
    align-items: end;
    gap: 12px;
  }

  .lines-heading,
  .list-heading,
  .receipt-header,
  .header-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .lines-heading {
    margin-top: 4px;
  }

  .lines-heading strong {
    font-size: 13px;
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

  .receipt-list {
    display: grid;
    gap: 14px;
  }

  .list-heading {
    margin-bottom: 2px;
  }

  .receipt-cards {
    display: grid;
    gap: 14px;
  }

  .receipt-card {
    padding: 20px;
  }

  .receipt-header h4 {
    margin: 0;
  }

  .receipt-header .eyebrow {
    margin-bottom: 5px;
  }

  .status {
    padding: 6px 9px;
    border-radius: 20px;
    background: #eef1ef;
    color: #52635d;
    font-size: 10px;
    font-weight: 700;
  }

  .status-open {
    background: #f1f5df;
    color: #536529;
  }

  .receipt-notes {
    margin: 14px 0 0;
    color: #697872;
    font-size: 13px;
  }

  .receipt-lines {
    display: grid;
    gap: 8px;
    margin-top: 16px;
  }

  .receipt-line-summary {
    display: grid;
    grid-template-columns: minmax(160px, 2fr) repeat(4, minmax(70px, 1fr));
    align-items: center;
    gap: 10px;
    padding: 12px 0;
    border-top: 1px solid #edf0ef;
    color: #52635d;
    font-size: 12px;
  }

  .receipt-line-summary strong,
  .receipt-line-summary small,
  .receive-product strong,
  .receive-product small {
    display: block;
  }

  .receipt-line-summary small,
  .receive-product small {
    margin-top: 4px;
    color: #7a8983;
    font-size: 11px;
  }

  .receive-form {
    display: grid;
    gap: 14px;
    margin-top: 18px;
    padding-top: 18px;
    border-top: 1px solid #e7ece9;
  }

  .receive-line {
    display: grid;
    grid-template-columns: minmax(130px, 1.5fr) repeat(4, minmax(110px, 1fr));
    align-items: end;
    gap: 12px;
  }

  .receive-product {
    padding-bottom: 10px;
    color: #34443e;
    font-size: 13px;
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

  @media (max-width: 850px) {
    .new-line {
      grid-template-columns: 1fr 1fr;
    }

    .new-line .remove-button {
      justify-self: start;
    }

    .receive-line {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .receipt-line-summary {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 560px) {
    .new-line,
    .receive-line {
      grid-template-columns: 1fr;
    }

    .list-heading,
    .receipt-header {
      align-items: flex-start;
      flex-direction: column;
    }

    .header-actions {
      flex-wrap: wrap;
    }
  }
</style>