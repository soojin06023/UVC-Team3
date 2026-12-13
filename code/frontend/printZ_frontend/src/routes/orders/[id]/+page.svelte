<script lang="ts">
  import OrderDetailSection from '$lib/components/organisms/OrderDetailSection.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<OrderDetailSection order={data.order} />
