<script lang="ts">
  import { page } from '$app/state';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();

  const navigation = [
    { label: 'Dashboard', href: '/', number: '01' },
    { label: 'Inventory', href: '/inventory', number: '02' },
    { label: 'Receiving', href: '/receiving', number: '03' },
    { label: 'Orders', href: '/orders', number: '04' },
    { label: 'Printing transfers', href: '/printing-transfers', number: '05' },
    { label: 'Dispatch', href: '/dispatch', number: '06' },
    { label: 'Exceptions', href: '/exceptions', number: '07' }
  ];
</script>

<svelte:head>
  <title>Gifts4U Warehouse</title>
</svelte:head>

<div class="app-shell">
  <aside class="sidebar">
    <a class="brand" href="/">
      <span class="brand-mark">G4</span>
      <span>
        <strong>Gifts4U</strong>
        <small>WAREHOUSE</small>
      </span>
    </a>

    <p class="nav-heading">WORKSPACE</p>

    <nav aria-label="Warehouse navigation">
      {#each navigation as item}
        <a
          class:active={page.url.pathname === item.href}
          aria-current={page.url.pathname === item.href ? 'page' : undefined}
          href={item.href}
          class="nav-item"
        >
          <span class="nav-number">{item.number}</span>
          <span>{item.label}</span>
        </a>
      {/each}
    </nav>

    <div class="sidebar-footer">
      <span class="status-dot"></span>
      Warehouse service
    </div>
  </aside>

  <div class="main-area">
    <header class="topbar">
      <div>
        <p class="eyebrow">GIFTS4U / WAREHOUSE</p>
        <h1>Operations</h1>
      </div>
      <span class="topbar-label">Warehouse workspace</span>
    </header>

    <main class="content">
      {@render children()}
    </main>
  </div>
</div>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(body) {
    margin: 0;
    background: #f4f6f8;
    color: #17211f;
    font-family: Arial, Helvetica, sans-serif;
  }

  :global(a) {
    color: inherit;
    text-decoration: none;
  }

  .app-shell {
    min-height: 100vh;
    display: grid;
    grid-template-columns: 248px minmax(0, 1fr);
  }

  .sidebar {
    min-height: 100vh;
    padding: 28px 18px 20px;
    background: #153c35;
    color: #f5faf8;
    display: flex;
    flex-direction: column;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 8px;
  }

  .brand-mark {
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: #d7ed9f;
    color: #153c35;
    font-weight: 800;
  }

  .brand strong,
  .brand small {
    display: block;
  }

  .brand strong {
    font-size: 16px;
  }

  .brand small {
    margin-top: 4px;
    color: #b7cbc4;
    font-size: 10px;
    letter-spacing: 1.5px;
  }

  .nav-heading {
    margin: 44px 10px 12px;
    color: #9eb9b0;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 1.5px;
  }

  nav {
    display: grid;
    gap: 6px;
  }

  .nav-item {
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 12px;
    border-radius: 9px;
    color: #d1e0db;
    font-size: 14px;
  }

  .nav-item:hover,
  .nav-item.active {
    background: #24574d;
    color: white;
  }

  .nav-item.active {
    box-shadow: inset 3px 0 #d7ed9f;
  }

  .nav-number {
    color: #a7c7bc;
    font-size: 10px;
    font-weight: 700;
  }

  .sidebar-footer {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: auto;
    padding: 18px 10px 0;
    border-top: 1px solid #326158;
    color: #c5d8d1;
    font-size: 12px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #d7ed9f;
  }

  .main-area {
    min-width: 0;
  }

  .topbar {
    min-height: 88px;
    padding: 18px 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid #e4e9e7;
    background: white;
  }

  .eyebrow {
    margin: 0 0 5px;
    color: #71817c;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 1.3px;
  }

  .topbar h1 {
    margin: 0;
    font-size: 20px;
  }

  .topbar-label {
    padding: 9px 12px;
    border: 1px solid #e1e8e4;
    border-radius: 20px;
    color: #52635d;
    font-size: 12px;
  }

  .content {
    padding: 36px;
  }

  @media (max-width: 700px) {
    .app-shell {
      grid-template-columns: 1fr;
    }

    .sidebar {
      min-height: auto;
      padding: 18px;
    }

    .nav-heading,
    .sidebar-footer {
      display: none;
    }

    nav {
      display: flex;
      gap: 4px;
      margin-top: 18px;
      overflow-x: auto;
    }

    .nav-item {
      flex: 0 0 auto;
    }

    .topbar,
    .content {
      padding: 20px;
    }

    .topbar-label {
      display: none;
    }
  }
</style>