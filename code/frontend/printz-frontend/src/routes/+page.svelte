<script lang="ts">
  import WarningBanner from '$lib/components/molecules/WarningBanner.svelte';
  import OrdersSection from '$lib/components/organisms/OrdersSection.svelte';
  import IssuesPanel from '$lib/components/organisms/IssuesPanel.svelte';
  import { getPriority } from '$lib/priority';
  import type { PageProps } from './$types';

  // orders and issues come from the load function in +page.server.ts.
  let { data }: PageProps = $props();

  const rank = { High: 0, Medium: 1, Low: 2 };

  // Most urgent first. Orders with the same priority stay sorted by deadline.
  let orders = $derived([...data.orders].sort((a, b) => rank[getPriority(a)] - rank[getPriority(b)]));
  let urgent = $derived(orders.filter((order) => getPriority(order) === 'High'));
</script>

<main class="grid gap-8 px-6 py-8 lg:min-h-[40rem] lg:grid-cols-[1fr_20rem]">
  <div class="min-w-0">
    <WarningBanner orders={urgent} />
    <OrdersSection {orders} />
  </div>
  <IssuesPanel issues={data.issues} />
</main>
