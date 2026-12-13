<script lang="ts">
  import { statusSteps, type Order } from '../../data';
  import { formatDate } from '../../priority';
  import StatusBox from '../atoms/StatusBox.svelte';
  import IssueCard from '../molecules/IssueCard.svelte';
  import OrderPicture from '../molecules/OrderPicture.svelte';

  interface Props {
    order: Order;
    errorMessage?: string;
  }

  let { order, errorMessage }: Props = $props();

  let openIssues = $derived(order.issues.filter((issue) => issue.isActive));
</script>

<section class="px-6 py-8">
  <a href="/" class="text-sm text-brand-600 underline">Back to all orders</a>
  <h1 class="mt-3 text-4xl">Order {order.id}</h1>
  <p class="mt-2 text-slate-600">
    {order.shipToName}, {order.shipToAddress}. Due {formatDate(order.deadline)}.
    {#if order.shipment}
      Shipment date: {formatDate(order.shipment.shipmentDate)}.
    {/if}
  </p>

  <div class="mt-6 grid gap-8 border-2 border-brand-300 bg-brand-100 p-6 md:grid-cols-[1fr_20rem]">
    <div>
      <ul class="space-y-1 text-2xl">
        {#each order.details as detail (detail.id)}
          <li>SKU: {detail.sku} <span class="text-base text-slate-600">(quantity {detail.quantity})</span></li>
        {:else}
          <li>This order has no products.</li>
        {/each}
      </ul>

      <h2 class="mt-6 text-2xl">Status</h2>
      {#if errorMessage}
        <p role="alert" class="mt-2 rounded-lg bg-red-50 p-3 text-red-700">{errorMessage}</p>
      {/if}
      <form method="POST">
        <ul class="mt-2 space-y-2">
          {#each statusSteps as step}
            <StatusBox label={step} active={step === order.status.name} />
          {/each}
        </ul>
      </form>
    </div>

    <div>
      <h2 class="mb-3 text-2xl">Picture(s)</h2>
      <div class="space-y-3">
        {#each order.details as detail (detail.id)}
          <OrderPicture file={detail.picture} sku={detail.sku} />
        {/each}
      </div>
    </div>
  </div>

  {#if openIssues.length > 0}
    <h2 class="mt-8 text-2xl">Open issues</h2>
    <div class="mt-3 grid gap-3 rounded-lg bg-brand-100 p-3 sm:grid-cols-2">
      {#each openIssues as issue (issue.id)}
        <IssueCard {issue} />
      {/each}
    </div>
  {/if}
</section>
