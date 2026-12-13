<script lang="ts">
  const API_URL = 'http://localhost:4002/warehouse/inventory/adjustments';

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

  type Props = {
    products: ProductOption[];
    locations: LocationOption[];
    onSaved: () => Promise<void>;
  };

  let { products, locations, onSaved }: Props = $props();

  let saving = $state(false);
  let message = $state('');
  let error = $state('');

  async function submitAdjustment(event: SubmitEvent) {
    event.preventDefault();
    message = '';
    error = '';

    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const productId = Number(values.get('productId'));
    const locationId = Number(values.get('locationId'));
    const quantityChange = Number(values.get('quantityChange'));
    const note = String(values.get('note') ?? '').trim();

    if (!Number.isInteger(quantityChange) || quantityChange === 0) {
      error = 'Enter a whole number other than zero. Use a negative number to remove stock.';
      return;
    }

    saving = true;

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          locationId,
          quantityChange,
          ...(note ? { note } : {})
        })
      });

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not adjust stock');
      }

      message = 'Stock adjustment saved.';
      form.reset();
      await onSaved();
    } catch (problem) {
      error = problem instanceof Error ? problem.message : 'Could not adjust stock';
    } finally {
      saving = false;
    }
  }
</script>

<section class="panel adjustment-panel">
  <div class="heading">
    <h3>Adjust stock</h3>
    <p>Use a positive number to add stock or a negative number to remove it.</p>
  </div>

  {#if products.length === 0 || locations.length === 0}
    <p class="notice">Add a product and a location before adjusting stock.</p>
  {:else}
    <form class="form-grid" onsubmit={submitAdjustment}>
      <label>
        Product
        <select name="productId" required>
          <option value="" selected disabled>Choose a product</option>
          {#each products as product}
            <option value={product.id}>{product.sku} — {product.name}</option>
          {/each}
        </select>
      </label>

      <label>
        Location
        <select name="locationId" required>
          <option value="" selected disabled>Choose a location</option>
          {#each locations as location}
            <option value={location.id}>{location.code} — {location.name}</option>
          {/each}
        </select>
      </label>

      <label>
        Quantity change
        <input name="quantityChange" type="number" step="1" required placeholder="e.g. 5 or -2" />
      </label>

      <label>
        Note
        <input name="note" placeholder="Reason for the adjustment" />
      </label>

      <button type="submit" disabled={saving}>
        {saving ? 'Saving…' : 'Save adjustment'}
      </button>
    </form>
  {/if}

  {#if message}
    <p class="feedback success">{message}</p>
  {/if}

  {#if error}
    <p class="feedback error" role="alert">{error}</p>
  {/if}
</section>

<style>
  .panel {
    margin-bottom: 16px;
    padding: 20px;
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .heading h3 {
    margin: 0;
    font-size: 16px;
  }

  .heading p,
  .notice {
    margin: 6px 0 0;
    color: #697872;
    font-size: 12px;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: end;
    gap: 14px;
    margin-top: 18px;
  }

  label {
    display: grid;
    gap: 6px;
    color: #52635d;
    font-size: 12px;
    font-weight: 700;
  }

  input,
  select {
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

  button {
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

  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .feedback {
    margin: 14px 0 0;
    font-size: 13px;
  }

  .success {
    color: #276354;
  }

  .error {
    color: #9c2f2f;
  }

  @media (max-width: 900px) {
    .form-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
  }
</style>