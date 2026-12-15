<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import type { PageProps } from './$types';
  import {
    statusLabels,
    exceptionLabels,
    dateTime,
    qty,
    isOverdue,
    type Order,
  } from '#lib/types.ts';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Progress from '#lib/components/Progress.svelte';

  let { data }: PageProps = $props();
  let search = $state('');
  let exception = $state('');
  let scope = $derived(
    page.url.searchParams.get('scope') === 'history'
      ? 'history'
      : page.url.searchParams.get('scope') === 'exceptions'
        ? 'exceptions'
        : 'active',
  );
  let status = $derived(
    scope === 'history'
      ? ''
      : page.url.searchParams.get('ready') === 'true'
        ? 'READY_FOR_PICKUP'
        : (page.url.searchParams.get('status') ?? ''),
  );
  let active = $derived(data.orders.filter((o) => !o.completeHandover));
  let issueOrders = $derived(active.filter((o) => o.activeExceptionCount > 0));
  let ready = $derived(active.filter((o) => o.status === 'READY_FOR_PICKUP'));
  let completed = $derived(data.orders.filter((o) => o.completeHandover));
  let scoped = $derived(
    scope === 'history' ? completed : scope === 'exceptions' ? issueOrders : active,
  );
  let visible = $derived(
    scoped.filter(
      (o) =>
        (!status || o.status === status) &&
        (!exception ||
          o.exceptions.some((e) => (scope === 'history' || e.active) && e.type === exception)) &&
        (!search.trim() ||
          [o.id, ...o.lines.map((l) => l.sku)].some((s) =>
            s.toLowerCase().includes(search.trim().toLowerCase()),
          )),
    ),
  );
  let heading = $derived(
    scope === 'history'
      ? 'Completed orders'
      : scope === 'exceptions'
        ? 'Active exceptions'
        : 'Active supplier orders',
  );
  let description = $derived(
    scope === 'history'
      ? 'Review orders collected by DHL and their previous issues.'
      : scope === 'exceptions'
        ? 'Investigate supplier issues that need attention.'
        : 'Monitor preparation, exceptions and DHL pickup readiness.',
  );

  $effect(() => {
    // Start each workspace with its own clean search and exception filter.
    void scope;
    search = '';
    exception = '';
  });

  function scopeUrl(value = '') {
    const params = new URLSearchParams({ scope });
    if (value) params.set('status', value);
    return '/?' + params.toString();
  }

  function changeStatus(value: string) {
    void goto(scopeUrl(value), { replaceState: true });
  }

  function clearFilters() {
    search = '';
    exception = '';
    changeStatus('');
  }

  function details(o: Order) {
    return '/orders/' + encodeURIComponent(o.id) + '?from=' + scope;
  }

  function relevantExceptions(o: Order) {
    return o.exceptions.filter((e) => scope === 'history' || e.active);
  }
</script>

<svelte:head><title>{heading} | Novelty Goods</title></svelte:head>

<section class="page-heading">
  <div>
    <span class="eyebrow">SUPPLIER OPERATIONS</span>
    <h1>{heading}</h1>
    <p>{description}</p>
  </div>
  <div class="live-state">Last refreshed <strong>{dateTime(data.loadedAt)} HKT</strong></div>
</section>

{#if scope === 'active'}
  <div class="kpis active-kpis">
    <a
      class="kpi"
      href="/?scope=active"
      onclick={() => {
        search = '';
        exception = '';
      }}
    >
      <span class="kpi-title">Active orders <span aria-hidden="true">▤</span></span>
      <strong>{active.length}</strong><span class="muted">Awaiting full handover</span>
    </a>
    <a class="kpi alert-kpi" href="/?scope=exceptions">
      <span class="kpi-title">Orders with exceptions <span aria-hidden="true">!</span></span>
      <strong>{issueOrders.length}</strong><span
        >{issueOrders.reduce((n, o) => n + o.activeExceptionCount, 0)} open exceptions</span
      >
    </a>
    <a
      class="kpi"
      href="/?scope=active&ready=true"
      onclick={() => {
        search = '';
        exception = '';
      }}
    >
      <span class="kpi-title">Ready for pickup <span aria-hidden="true">↗</span></span>
      <strong>{ready.length}</strong><span class="muted">Complete preparation</span>
    </a>
  </div>
{:else if scope === 'exceptions'}
  <div class="exception-summary">
    <strong>{issueOrders.length} affected order{issueOrders.length === 1 ? '' : 's'}</strong>
    <span>{issueOrders.reduce((n, o) => n + o.activeExceptionCount, 0)} active exceptions</span>
    <span
      >{issueOrders.filter((o) => isOverdue(o, data.loadedAt)).length} past expected readiness</span
    >
  </div>
{/if}

<section class="panel order-register">
  <div class="panel-heading">
    <div>
      <h2>
        {scope === 'history'
          ? 'Handover history'
          : scope === 'exceptions'
            ? 'Affected orders'
            : 'Order register'}
      </h2>
      <p>
        {scope === 'history'
          ? 'Most recently updated first.'
          : 'Orders with exceptions are shown first.'}
      </p>
    </div>
    <span class="count-pill">{visible.length} of {scoped.length} orders</span>
  </div>
  <div class="filters">
    <label class="search-label"
      ><span class="sr-only">Search by order ID or SKU</span><span aria-hidden="true">⌕</span><input
        bind:value={search}
        placeholder="Search order ID or SKU"
      /></label
    >
    {#if scope !== 'history'}
      <label class="filter-field"
        ><span class="sr-only">Filter by order status</span><select
          value={status}
          onchange={(event) => changeStatus(event.currentTarget.value)}
          ><option value="">All statuses</option
          >{#each Object.entries(statusLabels).filter(([key]) => key !== 'HANDED_OVER_TO_DHL') as [key, label]}<option
              value={key}>{label}</option
            >{/each}</select
        ></label
      >
    {/if}
    <label class="filter-field"
      ><span class="sr-only">Filter by exception type</span><select bind:value={exception}
        ><option value="">All exception types</option
        >{#each Object.entries(exceptionLabels) as [key, label]}<option value={key}>{label}</option
          >{/each}</select
      ></label
    >
    <button class="quiet" onclick={clearFilters}>Clear filters</button>
  </div>

  {#snippet issueCell(o: Order)}
    {@const issues = relevantExceptions(o)}
    {#if issues.length}
      <span class={scope === 'history' ? 'resolved-chip' : 'issue-chip'}
        >{scope === 'history' ? '✓ ' : '! '}{issues.length}
        {scope === 'history' ? 'resolved' : 'active'}</span
      >
      <span class="cell-sub"
        >{[...new Set(issues.map((e) => exceptionLabels[e.type]))].join(', ')}</span
      >
    {:else}<span class="no-issue"
        >✓ {scope === 'history' ? 'No recorded issues' : 'No active issues'}</span
      >{/if}
  {/snippet}
  {#snippet readiness(o: Order)}
    {#if scope === 'history'}{dateTime(o.shipment?.collectedAt ?? null)}
    {:else}{dateTime(o.expectedReadyAt)}{#if isOverdue(o, data.loadedAt)}<span class="overdue"
          >Overdue</span
        >{/if}{/if}
  {/snippet}

  {#if visible.length === 0}
    <div class="empty">
      <strong
        >{scoped.length === 0
          ? scope === 'exceptions'
            ? 'No active exceptions'
            : 'No orders in this workspace'
          : 'No matching orders'}</strong
      >
      <p>
        {scoped.length === 0
          ? 'New updates will appear here.'
          : 'Try a different search or filter.'}
      </p>
    </div>
  {:else}
    <div class="table-scroll desktop-orders">
      <table>
        <thead
          ><tr
            ><th>Supplier order</th><th>Status</th>{#if scope !== 'history'}<th>Preparation</th
              >{/if}<th>Exceptions</th><th
              >{scope === 'history' ? 'Collected (HKT)' : 'Expected ready (HKT)'}</th
            ><th>Last updated (HKT)</th><th><span class="sr-only">Details</span></th></tr
          ></thead
        >
        <tbody
          >{#each visible as o (o.id)}
            <tr class:attention-row={o.activeExceptionCount > 0}>
              <td
                ><a class="order-link" href={details(o)}>{o.id}</a><span class="cell-sub"
                  >{o.lines.length} SKU{o.lines.length === 1 ? '' : 's'} · {qty(o.orderedQuantity)} units{#if o.demoOnly} · Example{/if}</span
                ></td
              >
              <td><StatusBadge status={o.status} /></td>
              {#if scope !== 'history'}<td
                  ><Progress value={o.preparationPercentage} /><span class="cell-sub"
                    >{qty(o.preparedQuantity)} / {qty(o.orderedQuantity)} prepared</span
                  ></td
                >{/if}
              <td>{@render issueCell(o)}</td><td class="date-cell">{@render readiness(o)}</td><td
                class="date-cell">{dateTime(o.updatedAt)}</td
              >
              <td><a class="detail-arrow" aria-label={'Inspect ' + o.id} href={details(o)}>→</a></td
              >
            </tr>
          {/each}</tbody
        >
      </table>
    </div>
    <ul class="mobile-orders" aria-label="Supplier orders">
      {#each visible as o (o.id)}
        <li class:attention-mobile={o.activeExceptionCount > 0}>
          <div class="mobile-order-head">
            <a class="order-link" href={details(o)}>{o.id}</a><StatusBadge status={o.status} />
          </div>
          <span class="cell-sub"
            >{o.lines.length} SKU{o.lines.length === 1 ? '' : 's'} · {qty(o.orderedQuantity)} units{#if o.demoOnly} · Example{/if}</span
          >
          {#if scope !== 'history'}<div>
              <Progress value={o.preparationPercentage} /><span class="cell-sub"
                >{qty(o.preparedQuantity)} / {qty(o.orderedQuantity)} prepared</span
              >
            </div>{/if}
          <div>{@render issueCell(o)}</div>
          <div class="mobile-date">
            <span>{scope === 'history' ? 'Collected (HKT)' : 'Expected ready (HKT)'}</span><strong
              >{@render readiness(o)}</strong
            >
          </div>
          <a class="mobile-detail" href={details(o)} aria-label={'Inspect ' + o.id}
            >View order details →</a
          >
        </li>
      {/each}
    </ul>
  {/if}
</section>
