<script lang="ts">
  import { page } from '$app/state';
  import type { PageProps } from './$types';
  import {
    dateTime,
    qty,
    exceptionLabels,
    statusLabels,
    isOverdue,
    type Status,
  } from '#lib/types.ts';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Progress from '#lib/components/Progress.svelte';
  let { data }: PageProps = $props();
  let o = $derived(data.order);
  let steps = Object.keys(statusLabels) as Status[];
  let step = $derived(steps.indexOf(o.status));
  let active = $derived(o.exceptions.filter((e) => e.active));
  let resolved = $derived(o.exceptions.filter((e) => !e.active));
  let origin = $derived(
    page.url.searchParams.get('from') === 'history'
      ? 'history'
      : page.url.searchParams.get('from') === 'exceptions'
        ? 'exceptions'
        : 'active',
  );
</script>

<svelte:head><title>{o.id} | Novelty Goods</title></svelte:head>
<a class="back-link" href={'/?scope=' + origin}
  >← Back to {origin === 'history'
    ? 'completed orders'
    : origin === 'exceptions'
      ? 'exceptions'
      : 'active orders'}</a
>
<section class="page-heading">
  <div>
    <span class="eyebrow">SUPPLIER ORDER / DETAILS</span>
    <h1 class="detail-heading">{o.id}</h1>
    <p>Hong Kong warehouse → Gifts4U warehouse, Netherlands</p>
    {#if o.demoOnly}<p class="muted">Standalone example · read-only fixture, not a live Warehouse order.</p>{/if}
  </div>
  <StatusBadge status={o.status} />
</section>
{#if active.length}<div class="attention-banner">
    <span class="attention-icon" aria-hidden="true">!</span>
    <div>
      <strong>{active.length} active exception{active.length === 1 ? '' : 's'}</strong>
      <p>
        {active.map((e) => exceptionLabels[e.type]).join(', ')}. Handover is blocked until all
        issues are resolved and preparation is complete.
      </p>
    </div>
    <a href="#exceptions">Review exceptions ↓</a>
  </div>{/if}
<section class="panel lifecycle">
  <h2>Order lifecycle</h2>
  <div class="steps">
    {#each steps as s, i}<div class="step" class:done={i < step} class:now={i === step}>
        <span class="step-circle">{i < step ? '✓' : i + 1}</span><strong>{statusLabels[s]}</strong
        ><span>{i === step ? 'Current status' : i < step ? 'Completed' : 'Pending'}</span>
      </div>{/each}
  </div>
</section>
<div class="detail-grid">
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>SKU preparation</h2>
        <p>Preparation progress by item.</p>
      </div>
      <span class="count-pill">{o.lines.length} SKU{o.lines.length === 1 ? '' : 's'}</span>
    </div>
    <div class="quantity-summary">
      <div><span>Ordered</span><strong>{qty(o.orderedQuantity)}</strong></div>
      <div><span>Prepared</span><strong>{qty(o.preparedQuantity)}</strong></div>
      <div><span>Outstanding</span><strong>{qty(o.outstandingQuantity)}</strong></div>
    </div>
    <div class="wide-progress"><Progress value={o.preparationPercentage} /></div>
    <div class="table-scroll">
      <table class="sku-table">
        <thead><tr><th>SKU</th><th>Ordered</th><th>Prepared</th><th>Outstanding</th></tr></thead
        ><tbody
          >{#each o.lines as l (l.id)}<tr
              ><td><strong>{l.sku}</strong></td><td>{qty(l.orderedQuantity)}</td><td
                >{qty(l.preparedQuantity)}</td
              ><td class:outstanding={l.outstandingQuantity > 0}>{qty(l.outstandingQuantity)}</td
              ></tr
            >{/each}</tbody
        >
      </table>
    </div>
  </section>
  <section class="panel detail-side">
    <h2>Order information</h2>
    <dl>
      <div>
        <dt>Received</dt>
        <dd>{dateTime(o.receivedAt)}</dd>
      </div>
      <div>
        <dt>Processing started</dt>
        <dd>{dateTime(o.processingStartedAt)}</dd>
      </div>
      <div>
        <dt>Expected ready</dt>
        <dd>
          {dateTime(o.expectedReadyAt)}{#if isOverdue(o, data.loadedAt)}
            <span class="overdue">Overdue</span>{/if}
        </dd>
      </div>
      <div>
        <dt>Processing completed</dt>
        <dd>{dateTime(o.processingCompletedAt)}</dd>
      </div>
      <div>
        <dt>Last updated</dt>
        <dd>{dateTime(o.updatedAt)}</dd>
      </div>
    </dl>
  </section>
</div>
<section class="panel" id="exceptions">
  <div class="panel-heading">
    <div>
      <h2>Supplier exceptions</h2>
      <p>View current and resolved issues.</p>
    </div>
    <span class="count-pill">{active.length} active</span>
  </div>
  {#if active.length === 0}<div class="empty small-empty">
      <strong>✓ No active exceptions</strong>
      <p>No unresolved supplier issues are reported for this order.</p>
    </div>{/if}
  <div class="exception-list">
    {#each [...active, ...resolved] as e (e.id)}<article
        class="exception-card"
        class:resolved={!e.active}
      >
        <div class="exception-top">
          <span class={e.active ? 'issue-chip' : 'resolved-chip'}
            >{e.active ? '! Active' : '✓ Resolved'}</span
          ><span class="impact-chip">Impact: {e.impact}</span>
        </div>
        <h3>{exceptionLabels[e.type]}</h3>
        <p>{e.description}</p>
        <dl>
          <div>
            <dt>Affected item</dt>
            <dd>{e.sku ?? 'Entire order'}</dd>
          </div>
          {#if e.sku}<div>
            <dt>Affected quantity</dt>
            <dd>{e.affectedQuantity == null ? 'Not recorded' : qty(e.affectedQuantity) + ' units'}</dd>
          </div>{/if}
          <div>
            <dt>Detected</dt>
            <dd>{dateTime(e.createdAt)}</dd>
          </div>
          {#if e.resolvedAt}<div>
              <dt>Resolved</dt>
              <dd>{dateTime(e.resolvedAt)}</dd>
            </div>{/if}
        </dl>
      </article>{/each}
  </div>
</section>
<section class="panel detail-side">
  <h2>DHL handover</h2>
  <p class="muted">Shipment details and collection status.</p>
  {#if o.shipment}<dl class="shipment-grid">
      <div>
        <dt>Delivery reference</dt>
        <dd>{o.shipment.deliveryReference}</dd>
      </div>
      <div>
        <dt>Tracking number</dt>
        <dd>{o.shipment.trackingNumber ?? 'Not assigned'}</dd>
      </div>
      <div>
        <dt>Pickup status</dt>
        <dd>
          {o.shipment.pickupStatus === 'REQUESTED'
            ? 'Awaiting DHL booking'
            : o.shipment.pickupStatus === 'CONFIRMED'
              ? 'Confirmed'
              : 'Collected'}
        </dd>
      </div>
      <div>
        <dt>Collected at</dt>
        <dd>{dateTime(o.shipment.collectedAt)}</dd>
      </div>
    </dl>{:else}<p class="muted">No pickup record yet.</p>{/if}
  <p class:success-text={o.completeHandover} class="handover">
    {o.completeHandover
      ? '✓ Complete order handed over to DHL'
      : '○ Awaiting handover confirmation'}
  </p>
</section>
