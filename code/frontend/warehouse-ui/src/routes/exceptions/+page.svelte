<script lang="ts">
  import {onMount} from 'svelte';

  const API_BASE_URL = 'http://localhost:4004/warehouse';

  type WarehouseException = {
    id: number;
    type: string;
    description: string;
    status: string;
    reference: string | null;
    createdAt: string;
    resolvedAt: string | null;
  };

  let exceptions = $state<WarehouseException[]>([]);
  let filter = $state('OPEN');
  let loading = $state(true);
  let error = $state('');
  let message = $state('');
  let resolvingId = $state<number | null>(null);

  async function loadExceptions() {
    loading = true;
    error = '';

    try {
      const query = filter === 'ALL' ? '' : `?status=${filter}`;
      const response = await fetch(`${API_BASE_URL}/exceptions${query}`);

      if (!response.ok) {
        throw new Error(`Warehouse service returned status ${response.status}`);
      }

      const result = (await response.json()) as {
        data: WarehouseException[];
      };

      exceptions = result.data;
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not load exceptions.';
    } finally {
      loading = false;
    }
  }

  async function resolveException(exception: WarehouseException) {
    resolvingId = exception.id;
    error = '';
    message = '';

    try {
      const response = await fetch(
        `${API_BASE_URL}/exceptions/${exception.id}/resolve`,
        { method: 'POST' }
      );

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error ?? 'Could not resolve this exception.');
      }

      message = `Exception #${exception.id} marked as resolved.`;
      await loadExceptions();
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : 'Could not resolve this exception.';
    } finally {
      resolvingId = null;
    }
  }

  onMount(() => {
    void loadExceptions();
  });
</script>

<svelte:head>
  <title>Exceptions | Gifts4U Warehouse</title>
</svelte:head>

<section class="page-heading">
  <div>
    <p class="eyebrow">WAREHOUSE ISSUES</p>
    <h2>Exceptions</h2>
    <p class="description">
      Review damaged, missing, and other warehouse problems.
    </p>
  </div>

  <label class="filter-field">
    Show
    <select
      bind:value={filter}
      onchange={() => {
        void loadExceptions();
      }}
    >
      <option value="OPEN">Open exceptions</option>
      <option value="RESOLVED">Resolved exceptions</option>
      <option value="ALL">All exceptions</option>
    </select>
  </label>
</section>

{#if message}
  <p class="notice success">{message}</p>
{/if}

{#if error}
  <p class="notice error" role="alert">{error}</p>
{/if}

<section class="panel">
  {#if loading}
    <p class="message">Loading exceptions…</p>
  {:else if exceptions.length === 0}
    <p class="message">No exceptions found for this filter.</p>
  {:else}
    <div class="list-heading">
      <h3>{exceptions.length} exception{exceptions.length === 1 ? '' : 's'}</h3>
      <button class="secondary-button" type="button" onclick={loadExceptions}>
        Refresh
      </button>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Issue</th>
            <th>Description</th>
            <th>Reference</th>
            <th>Reported</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each exceptions as exception}
            <tr>
              <td>
                <strong>{exception.type.replaceAll('_', ' ')}</strong>
                <small>#{exception.id}</small>
              </td>
              <td class="description-cell">{exception.description}</td>
              <td>{exception.reference ?? '—'}</td>
              <td>{new Date(exception.createdAt).toLocaleString()}</td>
              <td>
                <span class:resolved={exception.status === 'RESOLVED'} class="status">
                  {exception.status}
                </span>
              </td>
              <td>
                {#if exception.status === 'OPEN'}
                  <button
                    class="primary-button"
                    type="button"
                    disabled={resolvingId === exception.id}
                    onclick={() => resolveException(exception)}
                  >
                    {resolvingId === exception.id ? 'Saving…' : 'Resolve'}
                  </button>
                {:else if exception.resolvedAt}
                  <small>Resolved {new Date(exception.resolvedAt).toLocaleDateString()}</small>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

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

  .filter-field {
    display: grid;
    gap: 6px;
    color: #52635d;
    font-size: 12px;
    font-weight: 700;
  }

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

  .panel {
    overflow: hidden;
    border: 1px solid #e3e9e6;
    border-radius: 12px;
    background: white;
  }

  .message {
    margin: 0;
    padding: 28px 20px;
    color: #697872;
    font-size: 14px;
  }

  .list-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 20px;
  }

  .list-heading h3 {
    margin: 0;
    font-size: 15px;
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
    padding: 14px 16px;
    border-top: 1px solid #edf0ef;
    font-size: 12px;
    vertical-align: middle;
  }

  th {
    color: #697872;
    font-size: 10px;
    text-transform: uppercase;
    white-space: nowrap;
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

  .description-cell {
    min-width: 220px;
  }

  .status {
    display: inline-block;
    padding: 6px 9px;
    border-radius: 20px;
    background: #f3f0e5;
    color: #75612a;
    font-size: 10px;
    font-weight: 700;
  }

  .status.resolved {
    background: #edf3ef;
    color: #276354;
  }

  .primary-button,
  .secondary-button {
    min-height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    font: inherit;
    font-size: 11px;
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
    .page-heading {
      align-items: stretch;
      flex-direction: column;
    }

    .filter-field select {
      width: 100%;
    }
  }
</style>