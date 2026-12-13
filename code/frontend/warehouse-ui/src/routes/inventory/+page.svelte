<script lang="ts">
  import { onMount } from 'svelte';
import StockMovementHistory from '../../lib/components/stockMovementHistory.svelte';
import StockAdjustmentForm from '../../lib/components/stockAdjustmentForm-temp.svelte';
  const API_BASE_URL = 'http://localhost:4002/warehouse';

  type ProductOption = {
    id: number;
    sku: string;
    name: string;
  };

  type LocationOption = {
    id: number;
    code: string;
    name: string;
  };

  type InventoryItem = {
    id: number;
    quantity: number;
    reserved: number;
    available: number;
    product: {
      sku: string;
      name: string;
      reorderLevel: number;
    };
    location: {
      code: string;
      name: string;
    };
  };

  type ApiList<T> = {
    data: T[];
  };

  let inventory = $state<InventoryItem[]>([]);
  let products = $state<ProductOption[]>([]);
  let locations = $state<LocationOption[]>([]);

  let searchText = $state('');
  let loading = $state(true);
  let loadingOptions = $state(true);
  let error = $state('');

  let sku = $state('');
  let productName = $state('');
  let unit = $state('piece');
  let reorderLevel = $state<number | undefined>(0);
  let savingProduct = $state(false);
  let saveMessage = $state('');
  let saveError = $state('');

  let locationCode = $state('');
  let locationName = $state('');
  let savingLocation = $state(false);
  let locationMessage = $state('');
  let locationError = $state('');

  let selectedProductId = $state<number | undefined>(undefined);
  let selectedLocationId = $state<number | undefined>(undefined);
  let openingQuantity = $state<number | undefined>(1);
  let savingStock = $state(false);
  let stockMessage = $state('');
  let stockError = $state('');

  let selectedProduct = $derived(
    products.find((product) => product.id === selectedProductId)
  );

  let selectedLocation = $derived(
    locations.find((location) => location.id === selectedLocationId)
  );

  async function createProduct(event: SubmitEvent) {
    event.preventDefault();
    savingProduct = true;
    saveMessage = '';
    saveError = '';

    try {
      const response = await fetch(`${API_BASE_URL}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: sku.trim(),
          name: productName.trim(),
          unit: unit.trim(),
          reorderLevel: reorderLevel ?? 0
        })
      });

      const result = (await response.json()) as {
        data?: { name: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not add product');
      }

      saveMessage = `Product "${result.data?.name ?? productName}" was added.`;
      sku = '';
      productName = '';
      unit = 'piece';
      reorderLevel = 0;

      await loadStockOptions();
    } catch (problem) {
      saveError = problem instanceof Error ? problem.message : 'Could not add product';
    } finally {
      savingProduct = false;
    }
  }

  async function createLocation(event: SubmitEvent) {
    event.preventDefault();
    savingLocation = true;
    locationMessage = '';
    locationError = '';

    try {
      const response = await fetch(`${API_BASE_URL}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: locationCode.trim(),
          name: locationName.trim()
        })
      });

      const result = (await response.json()) as {
        data?: { code: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not add location');
      }

      locationMessage = `Location "${result.data?.code ?? locationCode}" was added.`;
      locationCode = '';
      locationName = '';

      await loadStockOptions();
    } catch (problem) {
      locationError = problem instanceof Error ? problem.message : 'Could not add location';
    } finally {
      savingLocation = false;
    }
  }

  async function loadStockOptions() {
    loadingOptions = true;
    stockError = '';

    try {
      const [productsResponse, locationsResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/products`),
        fetch(`${API_BASE_URL}/locations`)
      ]);

      if (!productsResponse.ok || !locationsResponse.ok) {
        throw new Error('Could not load products or locations');
      }

      const [productsResult, locationsResult] = await Promise.all([
        productsResponse.json() as Promise<ApiList<ProductOption>>,
        locationsResponse.json() as Promise<ApiList<LocationOption>>
      ]);

      products = productsResult.data;
      locations = locationsResult.data;

      if (selectedProductId === undefined && products.length > 0) {
        selectedProductId = products[0].id;
      }

      if (selectedLocationId === undefined && locations.length > 0) {
        selectedLocationId = locations[0].id;
      }
    } catch (problem) {
      stockError = problem instanceof Error ? problem.message : 'Could not load form options';
    } finally {
      loadingOptions = false;
    }
  }

  async function loadInventory() {
    loading = true;
    error = '';

    try {
      const response = await fetch(`${API_BASE_URL}/inventory`);

      if (!response.ok) {
        throw new Error(`Warehouse service returned status ${response.status}`);
      }

      const result = (await response.json()) as ApiList<InventoryItem>;
      inventory = result.data;
    } catch (problem) {
      error = problem instanceof Error ? problem.message : 'Could not load inventory';
    } finally {
      loading = false;
    }
  }

  async function createOpeningStock(event: SubmitEvent) {
    event.preventDefault();
    stockMessage = '';
    stockError = '';

    if (selectedProductId === undefined || selectedLocationId === undefined) {
      stockError = 'Choose a product and a location first.';
      return;
    }

    if (openingQuantity === undefined || openingQuantity < 0) {
      stockError = 'Enter a stock quantity of zero or more.';
      return;
    }

    savingStock = true;

    try {
      const response = await fetch(`${API_BASE_URL}/inventory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProductId,
          locationId: selectedLocationId,
          quantity: openingQuantity
        })
      });

      const result = (await response.json()) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not add opening stock');
      }

      stockMessage = `Added ${openingQuantity} units of ${selectedProduct?.sku} at ${selectedLocation?.code}.`;
      openingQuantity = 1;

      await loadInventory();
    } catch (problem) {
      stockError = problem instanceof Error ? problem.message : 'Could not add opening stock';
    } finally {
      savingStock = false;
    }
  }

  onMount(() => {
    void loadInventory();
    void loadStockOptions();
  });

  let filteredInventory = $derived(
    inventory.filter((item) => {
      const search = searchText.trim().toLowerCase();
      const searchableText =
        `${item.product.sku} ${item.product.name} ${item.location.code} ${item.location.name}`
          .toLowerCase();

      return searchableText.includes(search);
    })
  );
</script>

<svelte:head>
  <title>Inventory | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">STOCK CONTROL</p>
    <h2>Inventory</h2>
    <p class="description">Check quantities, reservations, and storage locations.</p>
  </div>

  <label class="search-box">
    <span>Search inventory</span>
    <input bind:value={searchText} placeholder="SKU, product, or location" />
  </label>
</section>

<section class="panel product-form-panel">
  <div class="form-heading">
    <h3>Add a product</h3>
    <p>Create a product record for the warehouse catalogue.</p>
  </div>

  <form class="product-form" onsubmit={createProduct}>
    <label class="form-field">
      SKU
      <input bind:value={sku} required placeholder="e.g. MUG-02" />
    </label>

    <label class="form-field">
      Product name
      <input bind:value={productName} required placeholder="e.g. Personalised mug" />
    </label>

    <label class="form-field">
      Unit
      <input bind:value={unit} required />
    </label>

    <label class="form-field">
      Reorder level
      <input bind:value={reorderLevel} type="number" min="0" step="1" required />
    </label>

    <button class="primary-button" type="submit" disabled={savingProduct}>
      {savingProduct ? 'Saving…' : 'Add product'}
    </button>
  </form>

  {#if saveMessage}
    <p class="form-message success">{saveMessage}</p>
  {/if}

  {#if saveError}
    <p class="form-message form-error" role="alert">{saveError}</p>
  {/if}
</section>

<section class="panel product-form-panel">
  <div class="form-heading">
    <h3>Add a storage location</h3>
    <p>Give the shelf or area a short code and a clear name.</p>
  </div>

  <form class="product-form" onsubmit={createLocation}>
    <label class="form-field">
      Location code
      <input bind:value={locationCode} required placeholder="e.g. A-03" />
    </label>

    <label class="form-field">
      Location name
      <input bind:value={locationName} required placeholder="e.g. Aisle A, shelf 3" />
    </label>

    <button class="primary-button" type="submit" disabled={savingLocation}>
      {savingLocation ? 'Saving…' : 'Add location'}
    </button>
  </form>

  {#if locationMessage}
    <p class="form-message success">{locationMessage}</p>
  {/if}

  {#if locationError}
    <p class="form-message form-error" role="alert">{locationError}</p>
  {/if}
</section>

<section class="panel product-form-panel">
  <div class="form-heading">
    <h3>Record opening stock</h3>
    <p>Choose the product and location, then enter how many units are there.</p>
  </div>

  <form class="product-form" onsubmit={createOpeningStock}>
    <label class="form-field">
      Product
      <select bind:value={selectedProductId} disabled={loadingOptions || products.length === 0}>
        {#each products as product}
          <option value={product.id}>{product.sku} — {product.name}</option>
        {/each}
      </select>
    </label>

    <label class="form-field">
      Location
      <select bind:value={selectedLocationId} disabled={loadingOptions || locations.length === 0}>
        {#each locations as location}
          <option value={location.id}>{location.code} — {location.name}</option>
        {/each}
      </select>
    </label>

    <label class="form-field">
      Quantity
      <input bind:value={openingQuantity} type="number" min="0" step="1" required />
    </label>

    <button
      class="primary-button"
      type="submit"
      disabled={savingStock || loadingOptions || products.length === 0 || locations.length === 0}
    >
      {savingStock ? 'Saving…' : 'Add opening stock'}
    </button>
  </form>

  {#if !loadingOptions && (products.length === 0 || locations.length === 0)}
    <p class="form-message form-error">
      Add a product and a location before recording stock.
    </p>
  {/if}

  {#if stockMessage}
    <p class="form-message success">{stockMessage}</p>
  {/if}

  {#if stockError}
    <p class="form-message form-error" role="alert">{stockError}</p>
  {/if}
</section>

<StockAdjustmentForm {products} {locations} onSaved={loadInventory} />

<section class="panel">
  {#if loading}
    <p class="message">Loading inventory…</p>
  {:else if error}
    <p class="message error" role="alert">{error}</p>
  {:else if filteredInventory.length === 0}
    <p class="message">
      {searchText
        ? 'No stock records match that search.'
        : 'No stock records yet. Add opening stock above to see it here.'}
    </p>
  {:else}
    <p class="record-count">Showing {filteredInventory.length} stock records</p>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Location</th>
            <th>On hand</th>
            <th>Reserved</th>
            <th>Available</th>
            <th>Reorder level</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredInventory as item}
            <tr>
              <td>
                <strong>{item.product.name}</strong>
                <small>{item.product.sku}</small>
              </td>
              <td>
                <strong>{item.location.code}</strong>
                <small>{item.location.name}</small>
              </td>
              <td>{item.quantity}</td>
              <td>{item.reserved}</td>
              <td class="available">{item.available}</td>
              <td>{item.product.reorderLevel}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>
<StockMovementHistory />

<style>
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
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

  .search-box {
    display: grid;
    gap: 6px;
    width: min(320px, 100%);
    color: #52635d;
    font-size: 12px;
    font-weight: 700;
  }

  input,
  select {
    min-height: 42px;
    padding: 0 12px;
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

  .panel {
    overflow: hidden;
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .message {
    margin: 0;
    padding: 28px;
    color: #697872;
    font-size: 14px;
  }

  .error {
    color: #9c2f2f;
  }

  .record-count {
    margin: 0;
    padding: 18px 20px;
    color: #697872;
    font-size: 12px;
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
    padding: 14px 20px;
    border-top: 1px solid #edf0ef;
    white-space: nowrap;
  }

  th {
    color: #697872;
    font-size: 11px;
    font-weight: 700;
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

  .available {
    color: #276354;
    font-weight: 700;
  }

  .product-form-panel {
    margin-bottom: 16px;
    padding: 20px;
  }

  .form-heading h3 {
    margin: 0;
    font-size: 16px;
  }

  .form-heading p {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  .product-form {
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

  .form-field input,
  .form-field select {
    width: 100%;
    min-width: 0;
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

  .form-message {
    margin: 14px 0 0;
    font-size: 13px;
  }

  .success {
    color: #276354;
  }

  .form-error {
    color: #9c2f2f;
  }

  @media (max-width: 900px) {
    .product-form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 700px) {
    .page-heading {
      align-items: stretch;
      flex-direction: column;
    }

    .search-box {
      width: 100%;
    }
  }
</style>