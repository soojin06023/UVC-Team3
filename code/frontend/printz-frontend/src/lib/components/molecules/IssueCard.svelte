<script lang="ts">
  import type { Issue } from '../../data';

  interface Props {
    issue: Issue;
  }

  let { issue }: Props = $props();
</script>

<div class="rounded-lg bg-white p-3 text-sm">
  <p class="font-semibold">{issue.issueType?.name ?? 'Issue'}</p>
  {#if issue.description}
    <p class="mt-1 text-slate-600">{issue.description}</p>
  {/if}
  <a href="/orders/{issue.orderId}" class="mt-2 inline-block text-brand-600 underline">Order {issue.orderId}</a>
</div>
