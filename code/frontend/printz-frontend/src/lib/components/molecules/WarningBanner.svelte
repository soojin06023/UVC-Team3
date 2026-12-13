<script lang="ts">
  import type { Order } from '../../data';
  import { warningReason } from '../../priority';

  interface Props {
    orders: Order[]; // only the orders that need attention
  }

  let { orders }: Props = $props();
</script>

<div class="rounded-2xl border-2 border-brand-900 bg-brand-600 px-6 py-4 text-white">
  {#if orders.length === 0}
    <h2 class="text-2xl">No warnings</h2>
    <p class="mt-1 text-sm">No order is close to its deadline or has an open issue.</p>
  {:else}
    <h2 class="text-2xl">Potential warning</h2>
    <ul class="mt-1 text-sm">
      {#each orders as order}
        <li>
          <a href="/orders/{order.id}" class="underline">Order {order.id}</a>
          {warningReason(order)}.
        </li>
      {/each}
    </ul>
  {/if}
</div>
