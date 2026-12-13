<script lang="ts">
  import '../app.css';
  import SiteHeader from '$lib/components/organisms/SiteHeader.svelte';

  let { children } = $props();
</script>

<svelte:head>
  <title>PrintZ control tower</title>
</svelte:head>

<div class="min-h-screen bg-white text-slate-900">
  <SiteHeader />
  {@render children()}
</div>
