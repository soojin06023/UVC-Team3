<script lang="ts">
  import type { Issue } from '../../data';
  import IssueCard from '../molecules/IssueCard.svelte';

  interface Props {
    issues: Issue[];
  }

  let { issues }: Props = $props();
</script>

<aside class="bg-brand-100">
  <h2 class="rounded-lg border-2 border-brand-900 bg-brand-300 px-6 py-3 text-xl">Issues</h2>
  <div class="space-y-3 p-3">
    {#each issues as issue (issue.id)}
      <IssueCard {issue} />
    {:else}
      <p class="text-sm text-slate-600">No open issues.</p>
    {/each}
  </div>
</aside>
