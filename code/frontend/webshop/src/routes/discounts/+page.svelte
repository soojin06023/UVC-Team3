<script lang="ts">
	import ProductPage from '#lib/components/ProductPage.svelte';
</script>

<svelte:head><title>Discounted gifts · Gifts4U</title></svelte:head>

<ProductPage
	title="Discounted gifts"
	lead="Up to 40% off till the end of the week! (not applicable on custom gifts)"
	query="?discounted=true"
/>
