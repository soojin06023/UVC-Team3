<script lang="ts">
  import type { PageProps } from './$types';
  let { form }: PageProps = $props();
</script>

<svelte:head><title>Sign in | Novelty Goods</title></svelte:head>
<div class="login-page">
  <div class="login-art">
    <div class="brand">
      <img src="/favicon.svg" alt="" /><span>novelty<span class="brand-accent">goods.</span></span>
    </div>
    <div>
      <span class="eyebrow light">Gifts4U · Supply partner</span>
      <h1>Supplier order<br />monitoring.</h1>
      <p>Monitor order preparation, investigate supplier exceptions and track handover to DHL.</p>
    </div>
    <div class="login-art-foot">NOVELTY GOODS INC. <span>HK / NL</span></div>
  </div>
  <main class="login-form">
    <div class="form-card">
      <span class="eyebrow">SUPPLIER PORTAL</span>
      <h1>Sign in</h1>
      <p>Sign in with your Gifts4U account to access supplier monitoring.</p>
      <form method="POST">
        <label for="email">Email address</label><input
          id="email"
          name="email"
          type="email"
          autocomplete="username"
          required
          value={form?.email ?? ''}
          placeholder="you@example.com"
        /><label for="password">Password</label><input
          id="password"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          placeholder="Enter your password"
        />{#if form?.message}<p class="error-message" role="alert">{form.message}</p>{/if}<button
          class="primary"
          type="submit">Sign in <span aria-hidden="true">→</span></button
        >
      </form>
      <p class="muted small">Protected access · Read-only monitoring</p>
    </div>
  </main>
</div>
