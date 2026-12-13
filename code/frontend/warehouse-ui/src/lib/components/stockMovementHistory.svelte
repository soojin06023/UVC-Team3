<script lang="ts">
  import { onMount } from 'svelte';

  const API_URL = 'http://localhost:4002/warehouse/inventory/movements';

  type StockMovement = {
    id: number;
    quantityChange: number;
    type: string;
    note: string | null;
    createdAt: string;
    product: {
      sku: string;
      name: string;
    };
    location: {
      code: string;
      name: string;
    };
  };

  let movements = $state<StockMovement[]>([]);
  let loading = $state(true);
  let error = $state('');

  async function loadMovements() {
    loading = true;
    error = '';

    try {
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error(`Warehouse service returned status ${response.status}`);
      }

      const result = (await response.json()) as { data: StockMovement[] };
      movements = result.data;
    } catch (problem) {
      error = problem instanceof Error ? problem.message : 'Could not load stock movements';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadMovements();
  });
</script>

<section class="panel">
  <div class="history-heading">
    <div>
      <h3>Stock movement history</h3>
      <p>Recent recorded changes to warehouse stock.</p>
    </div>

    <button onclick={loadMovements} disabled={loading}>
      {loading ? 'Loading…' : 'Refresh'}
    </button>
  </div>

  {#if loading}
    <p class="message">Loading stock movements…</p>
  {:else if error}
    <p class="message error" role="alert">{error}</p>
  {:else if movements.length === 0}
    <p class="message">No stock movements have been recorded yet.</p>
  {:else}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Product</th>
            <th>Location</th>
            <th>Type</th>
            <th>Change</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {#each movements as movement}
            <tr>
              <td>{new Date(movement.createdAt).toLocaleString()}</td>
              <td>
                <strong>{movement.product.name}</strong>
                <small>{movement.product.sku}</small>
              </td>
              <td>{movement.location.code}</td>
              <td>{movement.type}</td>
              <td
                class:increase={movement.quantityChange > 0}
                class:decrease={movement.quantityChange < 0}
              >
                {movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}
              </td>
              <td>{movement.note ?? '—'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  .panel {
    margin-top: 16px;
    overflow: hidden;
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .history-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px;
  }

  h3 {
    margin: 0;
    font-size: 16px;
  }

  .history-heading p {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  button {
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid #d8e1dd;
    border-radius: 8px;
    background: white;
    color: #276354;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .message {
    margin: 0;
    padding: 20px;
    border-top: 1px solid #edf0ef;
    color: #697872;
    font-size: 13px;
  }

  .error {
    color: #9c2f2f;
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
    padding: 12px 16px;
    border-top: 1px solid #edf0ef;
    font-size: 12px;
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
  }

  .increase {
    color: #276354;
    font-weight: 700;
  }

  .decrease {
    color: #9c2f2f;
    font-weight: 700;
  }
</style>