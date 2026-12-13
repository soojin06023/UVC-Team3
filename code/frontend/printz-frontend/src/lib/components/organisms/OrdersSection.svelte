<script lang="ts">
  import type { Order } from '../../data';
  import OrderRow from '../molecules/OrderRow.svelte';

  interface Props {
    orders: Order[];
  }

  let { orders }: Props = $props();
</script>

<section class="mt-8 overflow-x-auto bg-brand-100">
  <table class="w-full text-left">
    <thead class="bg-brand-300">
      <tr>
        <th class="rounded-l-lg px-4 py-3 font-medium">Order</th>
        <th class="w-40 px-4 py-3 font-medium">Status</th>
        <th class="w-32 rounded-r-lg px-4 py-3 font-medium">Priority</th>
      </tr>
    </thead>
    <tbody>
      {#each orders as order (order.id)}
        <OrderRow {order} />
      {:else}
        <tr>
          <td colspan="3" class="px-4 py-6 text-slate-600">There are no orders yet.</td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>
