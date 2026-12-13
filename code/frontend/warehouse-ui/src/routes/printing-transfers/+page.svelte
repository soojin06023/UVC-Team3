<script lang="ts">
  import { onMount } from 'svelte';

  const API_BASE_URL = 'http://localhost:4004/warehouse';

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

  type TransferLine = {
    id: number;
    productId: number;
    locationId: number;
    sentQty: number;
    returnedQty: number;
    damagedQty: number;
    product: Product;
    location: Location;
    returnInput: number;
    damagedInput: number;
  };

  type PrintingTransfer = {
    id: number;
    reference: string;
    status: 'PREPARING' | 'SENT' | 'COMPLETED';
    createdAt: string;
    sentAt: string | null;
    returnedAt: string | null;
    lines: TransferLine[];
  };

  let products = $state<Product[]>([]);
  let locations = $state<Location[]>([]);
  let transfers = $state<PrintingTransfer[]>([]);

  let reference = $state('');
  let productId = $state<number | undefined>(undefined);
  let locationId = $state<number | undefined>(undefined);
  let quantity = $state<number | undefined>(1);

  let loading = $state(true);
  let saving = $state(false);
  let error = $state('');
  let message = $state('');

  async function loadPageData() {
    loading = true;
    error = '';

    try {
      const [productsResponse, locationsResponse, transfersResponse] =
        await Promise.all([
          fetch(`${API_BASE_URL}/products`),
          fetch(`${API_BASE_URL}/locations`),
          fetch(`${API_BASE_URL}/printing-transfers`)
        ]);

      if (!productsResponse.ok || !locationsResponse.ok || !transfersResponse.ok) {
        throw new Error('Could not load printing transfer data.');
      }

      const productsResult = (await productsResponse.json()) as {
        data: Product[];
      };
      const locationsResult = (await locationsResponse.json()) as {
        data: Location[];
      };
      const transfersResult = (await transfersResponse.json()) as {
        data: Omit<TransferLine, 'returnInput' | 'damagedInput'>[] &
          PrintingTransfer[];
      };

      products = productsResult.data;
      locations = locationsResult.data;

      transfers = transfersResult.data.map((transfer) => ({
        ...transfer,
        lines: transfer.lines.map((line) => ({
          ...line,
          returnInput: line.sentQty,
          damagedInput: 0
        }))
      }));
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not load printing transfers.';
    } finally {
      loading = false;
    }
  }

  async function createTransfer(event: SubmitEvent) {
    event.preventDefault();
    saving = true;
    error = '';
    message = '';

    try {
      const response = await fetch(`${API_BASE_URL}/printing-transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: reference.trim(),
          lines: [
            {
              productId,
              locationId,
              quantity
            }
          ]
        })
      });

      const result = (await response.json()) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not create printing transfer.');
      }

      message = 'Printing transfer created.';
      reference = '';
      quantity = 1;
      await loadPageData();
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not create printing transfer.';
    } finally {
      saving = false;
    }
  }

  async function sendTransfer(transferId: number) {
    error = '';
    message = '';

    try {
      const response = await fetch(
        `${API_BASE_URL}/printing-transfers/${transferId}/send`,
        { method: 'POST' }
      );

      const result = (await response.json()) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not mark transfer as sent.');
      }

      message = 'Transfer marked as sent.';
      await loadPageData();
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not mark transfer as sent.';
    }
  }

  async function returnTransfer(transfer: PrintingTransfer) {
    error = '';
    message = '';

    try {
      const response = await fetch(
        `${API_BASE_URL}/printing-transfers/${transfer.id}/return`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lines: transfer.lines.map((line) => ({
              lineId: line.id,
              returnedQty: line.returnInput,
              damagedQty: line.damagedInput
            }))
          })
        }
      );

      const result = (await response.json()) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not register returned goods.');
      }

      message = 'Returned goods recorded.';
      await loadPageData();
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not register returned goods.';
    }
  }

  onMount(() => {
    void loadPageData();
  });
</script>

<svelte:head>
  <title>Printing transfers | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">GOODS SENT FOR PRINTING</p>
    <h2>Printing transfers</h2>
    <p class="description">
      Prepare a transfer, record when it leaves, and register returned goods.
    </p>
  </div>
</section>

{#if message}
  <p class="notice success">{message}</p>
{/if}

{#if error}
  <p class="notice error" role="alert">{error}</p>
{/if}

<section class="panel form-panel">
  <div class="form-heading">
    <h3>Create a printing transfer</h3>
    <p>Choose the product, its warehouse location, and the quantity to send.</p>
  </div>

  <form class="transfer-form" onsubmit={createTransfer}>
    <label class="form-field">
      Transfer reference
      <input bind:value={reference} required placeholder="e.g. PRN-1002" />
    </label>

    <label class="form-field">
      Product
      <select bind:value={productId} required>
        <option value={undefined} disabled>Select a product</option>
        {#each products as product}
          <option value={product.id}>{product.sku} — {product.name}</option>
        {/each}
      </select>
    </label>

    <label class="form-field">
      Storage location
      <select bind:value={locationId} required>
        <option value={undefined} disabled>Select a location</option>
        {#each locations as location}
          <option value={location.id}>{location.code} — {location.name}</option>
        {/each}
      </select>
    </label>

    <label class="form-field">
      Quantity to send
      <input bind:value={quantity} type="number" min="1" step="1" required />
    </label>

    <button class="primary-button" type="submit" disabled={saving}>
      {saving ? 'Saving…' : 'Create transfer'}
    </button>
  </form>
</section>

<section class="transfer-list">
  {#if loading}
    <section class="panel">
      <p class="message">Loading printing transfers…</p>
    </section>
  {:else if transfers.length === 0}
    <section class="panel">
      <p class="message">No printing transfers yet.</p>
    </section>
  {:else}
    {#each transfers as transfer}
      <section class="panel transfer-card">
        <div class="transfer-heading">
          <div>
            <p class="eyebrow">TRANSFER</p>
            <h3>{transfer.reference}</h3>
            <p class="date">
              Created {new Date(transfer.createdAt).toLocaleString()}
            </p>
          </div>
          <span class="status">{transfer.status}</span>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Location</th>
                <th>Sent</th>
                <th>Returned</th>
                <th>Damaged</th>
              </tr>
            </thead>
            <tbody>
              {#each transfer.lines as line}
                <tr>
                  <td>
                    <strong>{line.product.name}</strong>
                    <small>{line.product.sku}</small>
                  </td>
                  <td>
                    <strong>{line.location.code}</strong>
                    <small>{line.location.name}</small>
                  </td>
                  <td>{line.sentQty}</td>
                  <td>{line.returnedQty}</td>
                  <td>{line.damagedQty}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        {#if transfer.status === 'PREPARING'}
          <div class="card-actions">
            <button
              class="primary-button"
              type="button"
              onclick={() => sendTransfer(transfer.id)}
            >
              Mark as sent
            </button>
          </div>
        {:else if transfer.status === 'SENT'}
          <div class="return-form">
            <h4>Register returned goods</h4>

            {#each transfer.lines as line}
              <div class="return-line">
                <strong>{line.product.name} ({line.product.sku})</strong>

                <label class="form-field">
                  Returned quantity
                  <input
                    bind:value={line.returnInput}
                    type="number"
                    min="0"
                    max={line.sentQty}
                    step="1"
                  />
                </label>

                <label class="form-field">
                  Damaged quantity
                  <input
                    bind:value={line.damagedInput}
                    type="number"
                    min="0"
                    max={line.returnInput}
                    step="1"
                  />
                </label>
              </div>
            {/each}

            <button
              class="primary-button"
              type="button"
              onclick={() => returnTransfer(transfer)}
            >
              Record returned goods
            </button>
          </div>
        {/if}
      </section>
    {/each}
  {/if}
</section>

<style>
  .page-heading {
    margin-bottom: 24px;
  }

  .eyebrow {
    margin: 0 0 8px;
    color: #638077;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.4px;
  }

  h2 {
    margin: 0;
    font-size: 28px;
  }

  .description {
    margin: 8px 0 0;
    color: #697872;
    font-size: 14px;
  }

  .panel {
    overflow: hidden;
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .form-panel {
    margin-bottom: 20px;
    padding: 20px;
  }

  .form-heading h3,
  .transfer-heading h3 {
    margin: 0;
    font-size: 16px;
  }

  .form-heading p,
  .date {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  .transfer-form {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: end;
    gap: 14px;
    margin-top: 18px;
  }

  .form-field {
    display: grid;
    gap: 6px;
    color: #52635d;
    font-size: 12px;
    font-weight: 700;
  }

  input,
  select {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    min-height: 42px;
    padding: 0 12px;
    border: 1px solid #d8e1dd;
    border-radius: 8px;
    background: white;
    color: #17211f;
    font: inherit;
    font-weight: 400;
  }

  .primary-button {
    min-height: 42px;
    padding: 0 16px;
    border: 0;
    border-radius: 8px;
    background: #153c35;
    color: white;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .primary-button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .notice {
    margin: 0 0 16px;
    font-size: 13px;
  }

  .success {
    color: #276354;
  }

  .error {
    color: #9c2f2f;
  }

  .transfer-list {
    display: grid;
    gap: 16px;
  }

  .message {
    margin: 0;
    padding: 28px;
    color: #697872;
    font-size: 14px;
  }

  .transfer-card {
    padding: 20px;
  }

  .transfer-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
  }

  .status {
    padding: 6px 10px;
    border-radius: 20px;
    background: #edf3ef;
    color: #276354;
    font-size: 11px;
    font-weight: 700;
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }

  th,
  td {
    padding: 12px;
    border-top: 1px solid #edf0ef;
    white-space: nowrap;
  }

  th {
    color: #697872;
    font-size: 11px;
    text-transform: uppercase;
  }

  td {
    color: #34443e;
    font-size: 13px;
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

  .card-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
  }

  .return-form {
    display: grid;
    gap: 14px;
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid #edf0ef;
  }

  .return-form h4 {
    margin: 0;
    font-size: 14px;
  }

  .return-line {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) repeat(2, minmax(130px, 180px));
    align-items: end;
    gap: 14px;
  }

  @media (max-width: 900px) {
    .transfer-form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 650px) {
    .transfer-form,
    .return-line {
      grid-template-columns: 1fr;
    }

    .transfer-heading {
      flex-direction: column;
    }
  }
</style>