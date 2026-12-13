<script lang="ts">
  import type { Order } from '../../data';
  import { formatDate, getPriority } from '../../priority';
  import Badge from '../atoms/Badge.svelte';

  interface Props {
    order: Order;
  }

  let { order }: Props = $props();
</script>

<tr class="border-b-2 border-brand-600 hover:bg-white/60">
  <td class="px-4 py-3">
    <a href="/orders/{order.id}" class="block">
      <span class="font-semibold underline">Order {order.id}</span>
      <span class="block text-sm text-slate-600">{order.shipToName}, due {formatDate(order.deadline)}</span>
    </a>
  </td>
  <td class="border-l-2 border-brand-600 px-4 py-3">{order.status.name}</td>
  <td class="border-l-2 border-brand-600 px-4 py-3">
    <Badge priority={getPriority(order)} />
  </td>
</tr>
