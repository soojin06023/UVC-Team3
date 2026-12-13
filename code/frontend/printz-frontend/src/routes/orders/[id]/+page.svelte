<script lang="ts">
  import OrderDetailSection from '$lib/components/organisms/OrderDetailSection.svelte';
  import type { PageProps } from './$types';

  // form: what the action returned with fail(), or null.
  let { data, form }: PageProps = $props();
</script>

<OrderDetailSection order={data.order} errorMessage={form?.error} />
