<script lang="ts">
  import { onMount } from 'svelte';

  const API_BASE_URL = 'http://localhost:4004/warehouse';

  type Product = {
    id: number;
    reorderLevel: number;
  };

  type InventoryRow = {
    productId: number;
    quantity: number;
  };

  type StatusRow = {
    status: string;
  };

  type ApiList<T> = {
    data: T[];
  };

  let products = $state<Product[]>([]);
  let inventory = $state<InventoryRow[]>([]);
  let receipts = $state<StatusRow[]>([]);
  let orders = $state<StatusRow[]>([]);
  let printingTransfers = $state<StatusRow[]>([]);
  let loading = $state(true);
  let error = $state('');

  async function getList<T>(path: string): Promise<T[]> {
    const response = await fetch(`${API_BASE_URL}${path}`);

    if (!response.ok) {
      throw new Error(`${path} returned status ${response.status}`);
    }

    const result = (await response.json()) as ApiList<T>;
    return result.data;
  }

  async function loadDashboard() {
    loading = true;
    error = '';

    try {
      const [
        loadedProducts,
        loadedInventory,
        loadedReceipts,
        loadedOrders,
        loadedPrintingTransfers
      ] = await Promise.all([
        getList<Product>('/products'),
        getList<InventoryRow>('/inventory'),
        getList<StatusRow>('/receipts'),
        getList<StatusRow>('/orders'),
        getList<StatusRow>('/printing-transfers')
      ]);

      products = loadedProducts;
      inventory = loadedInventory;
      receipts = loadedReceipts;
      orders = loadedOrders;
      printingTransfers = loadedPrintingTransfers;
    } catch (problem) {
      error = problem instanceof Error ? problem.message : 'Could not load warehouse data';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadDashboard();
  });

  let totalUnits = $derived(
    inventory.reduce((total, row) => total + row.quantity, 0)
  );

  let incomingCount = $derived(
    receipts.filter((receipt) =>
      ['EXPECTED', 'PARTIAL'].includes(receipt.status)
    ).length
  );

  let pendingOrderCount = $derived(
    orders.filter((order) => order.status !== 'DISPATCHED').length
  );

  let readyForDispatchCount = $derived(
    orders.filter((order) => order.status === 'READY_FOR_DISPATCH').length
  );

  let printingCount = $derived(
    printingTransfers.filter((transfer) => transfer.status === 'SENT').length
  );

  let lowStockCount = $derived(
    products.filter((product) => {
      const quantity = inventory
        .filter((row) => row.productId === product.id)
        .reduce((total, row) => total + row.quantity, 0);

      return quantity <= product.reorderLevel;
    }).length
  );

  function displayCount(value: number) {
    if (loading) return '…';
    if (error) return '—';
    return value.toLocaleString();
  }

  function displayNote(note: string) {
    if (loading) return 'Loading warehouse data…';
    if (error) return `Could not load data: ${error}`;
    return note;
  }

  let stats = $derived([
    {
      label: 'Units in stock',
      number: displayCount(totalUnits),
      note: displayNote('Across all locations')
    },
    {
      label: 'Incoming deliveries',
      number: displayCount(incomingCount),
      note: displayNote('Expected or partly received')
    },
    {
      label: 'Pending orders',
      number: displayCount(pendingOrderCount),
      note: displayNote('Still being processed')
    },
    {
      label: 'Ready for dispatch',
      number: displayCount(readyForDispatchCount),
      note: displayNote('Packed and waiting')
    },
    {
      label: 'At printing',
      number: displayCount(printingCount),
      note: displayNote('Sent out, not yet returned')
    },
    {
      label: 'Low-stock products',
      number: displayCount(lowStockCount),
      note: displayNote('At or below reorder level')
    }
  ]);
</script>

<svelte:head>
  <title>Dashboard | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">OVERVIEW</p>
    <h2>Warehouse dashboard</h2>
    <p class="description">A quick view of your stock and warehouse work.</p>
  </div>
</section>

<section class="stats-grid" aria-label="Warehouse summary">
  {#each stats as stat}
    <article class="stat-card">
      <p class="stat-label">{stat.label}</p>
      <strong class="stat-number">{stat.number}</strong>
      <p class="stat-note">{stat.note}</p>
    </article>
  {/each}
</section>

<section class="panels">
  <article class="panel">
    <div class="panel-heading">
      <div>
        <h3>Incoming deliveries</h3>
        <p>Expected deliveries that need receiving.</p>
      </div>
      <a href="/receiving">View receiving</a>
    </div>
    <p class="empty-message">Live delivery data will appear here when we connect the backend.</p>
  </article>

  <article class="panel">
    <div class="panel-heading">
      <div>
        <h3>Low-stock alerts</h3>
        <p>Products that may need replenishing.</p>
      </div>
      <a href="/inventory">View inventory</a>
    </div>
    <p class="empty-message">Live stock data will appear here when we connect the backend.</p>
  </article>
</section>

<style>
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-bottom: 28px;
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

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  .stat-card,
  .panel {
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .stat-card {
    min-height: 150px;
    padding: 20px;
  }

  .stat-label,
  .stat-note {
    margin: 0;
    color: #697872;
    font-size: 13px;
  }

  .stat-number {
    display: block;
    margin: 18px 0 8px;
    color: #153c35;
    font-size: 32px;
  }

  .panels {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 20px;
  }

  .panel {
    padding: 20px;
  }

  .panel-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  h3 {
    margin: 0;
    font-size: 16px;
  }

  .panel-heading p {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  .panel-heading a {
    color: #276354;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }

  .empty-message {
    margin: 24px 0 4px;
    color: #7a8983;
    font-size: 13px;
  }

  @media (max-width: 900px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .panels {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 500px) {
    .stats-grid {
      grid-template-columns: 1fr;
    }

    h2 {
      font-size: 23px;
    }
  }
</style>