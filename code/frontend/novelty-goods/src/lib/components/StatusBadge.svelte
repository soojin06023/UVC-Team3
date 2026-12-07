<script lang="ts">
  import { statusLabels, type Status } from '#lib/types.ts';
  let { status }: { status: Status } = $props();
</script>

<span class="status-badge" data-status={status}
  ><span class="status-dot" aria-hidden="true"></span>{statusLabels[status] ?? status}</span
>
