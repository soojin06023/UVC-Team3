<script lang="ts">
  import { onMount } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { LayoutProps } from './$types';

  let { data, children }: LayoutProps = $props();
  let refreshing = $state(false);
  let requestedScope = $derived(
    page.url.pathname === '/'
      ? page.url.searchParams.get('scope')
      : page.url.searchParams.get('from'),
  );
  let selected = $derived(
    requestedScope === 'history' || requestedScope === 'exceptions' ? requestedScope : 'active',
  );
  const links = [
    { scope: 'active', label: 'Active orders', icon: '▤' },
    { scope: 'exceptions', label: 'Exceptions', icon: '!' },
    { scope: 'history', label: 'Completed orders', icon: '◷' },
  ];

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      await refreshAll();
    } finally {
      refreshing = false;
    }
  }

  onMount(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, data.refreshSeconds * 1000);
    return () => clearInterval(timer);
  });
</script>

<div class="shell">
  <aside class="sidebar">
    <a href="/" class="brand"
      ><img src="/favicon.svg" alt="" /><span>novelty<span class="brand-accent">goods.</span></span
      ></a
    >
    <div class="workspace">SUPPLY PARTNER <span>HONG KONG</span></div>
    <nav aria-label="Main navigation">
      <span class="nav-label">WORKSPACE</span>
      {#each links as link}
        <a
          class:current={selected === link.scope}
          aria-current={page.url.pathname === '/' && selected === link.scope ? 'page' : undefined}
          href={'/?scope=' + link.scope}><span aria-hidden="true">{link.icon}</span>{link.label}</a
        >
      {/each}
    </nav>
    <div class="sidebar-foot">
      <span class="small">Gifts4U supply network</span><span class="connection"
        ><i></i> Hong Kong → Netherlands</span
      >
    </div>
  </aside>
  <div class="main-wrap">
    <header class="topbar">
      <div>
        <span class="muted small">Gifts4U / Supplier operations</span><strong
          >Novelty Goods Inc.</strong
        >
      </div>
      <div class="top-actions">
        <button
          class="refresh"
          onclick={refresh}
          disabled={refreshing}
          aria-label="Refresh supplier data">{refreshing ? 'Refreshing…' : '↻ Refresh'}</button
        >
        <span class="read-only">Read only</span>
        <div class="account">
          <span class="avatar">{data.user.email.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{data.user.role === 'ADMIN' ? 'Administrator' : 'Supply Chain Manager'}</strong
            ><span>{data.user.email}</span>
          </div>
        </div>
        <form method="POST" action="/logout">
          <button class="quiet" type="submit">Sign out</button>
        </form>
      </div>
    </header>
    <main class="content">{@render children()}</main>
    <footer class="footer">
      Novelty Goods Inc. · Gifts4U Supply Chain <span
        >All timestamps shown in Hong Kong time (HKT, UTC+8)</span
      >
    </footer>
  </div>
</div>
