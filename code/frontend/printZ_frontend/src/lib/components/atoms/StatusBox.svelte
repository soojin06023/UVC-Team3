<script lang="ts">
  interface Props {
    label: string;
    active: boolean;
  }

  let { label, active }: Props = $props();
</script>

<li class="flex items-center gap-3" aria-current={active ? 'step' : undefined}>
  <span class="size-5 border-2 border-brand-900 {active ? 'bg-brand-600' : 'bg-brand-300'}" aria-hidden="true"></span>
  <span class={active ? 'font-semibold' : ''}>{label}</span>
</li>
