<script lang="ts">
  interface Props {
    file: string; // file name from the database, e.g. "mug-001.png"
    sku: string;
  }

  let { file, sku }: Props = $props();

  let image: HTMLImageElement | undefined = $state();
  let missing = $state(false);

  // The image can fail before Svelte is running in the browser, so check once here.
  $effect(() => {
    if (image?.complete && image.naturalWidth === 0) missing = true;
  });
</script>

{#if missing}
  <p class="flex aspect-[3/2] items-center justify-center border-2 border-dashed border-brand-600 p-4 text-center text-sm">
    No picture found: {file}
  </p>
{:else}
  <img
    bind:this={image}
    src="/pictures/{file}"
    alt="Print for product {sku}"
    class="aspect-[3/2] w-full object-cover"
    onerror={() => (missing = true)}
  />
{/if}
