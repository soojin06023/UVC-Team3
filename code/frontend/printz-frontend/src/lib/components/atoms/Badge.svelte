<script lang="ts">
  import type { Priority } from '../../priority';

  interface Props {
    priority: Priority;
  }

  let { priority }: Props = $props();

  // A lookup table: pick the Tailwind classes that go with the priority.
  const priorityClasses = {
    High: 'bg-brand-600 text-white',
    Medium: 'bg-brand-300 text-brand-900',
    Low: 'border border-brand-600 text-brand-900',
  };
</script>

<span class="inline-block rounded-full px-3 py-1 text-xs font-semibold {priorityClasses[priority]}">
  {priority}
</span>
