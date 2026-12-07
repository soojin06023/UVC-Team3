<script lang="ts">
  import { page } from '$app/state';
</script>

<svelte:head><title>Error | Novelty Goods</title></svelte:head>
<main class="error-page">
  <span class="eyebrow">NOVELTY GOODS</span>
  <h1>{page.status}</h1>
  <p>{page.error?.message ?? 'Something went wrong.'}</p>
  <a class="primary" href="/">Try again</a>
  <form method="POST" action="/logout"><button class="quiet">Return to sign in</button></form>
</main>
