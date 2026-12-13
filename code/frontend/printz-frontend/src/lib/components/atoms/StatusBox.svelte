<script lang="ts">
  interface Props {
    label: string;
    active: boolean;
  }

  let { label, active }: Props = $props();
</script>

<!-- A submit button: clicking it posts this status to the page's form action. -->
<li>
  <button type="submit" name="status" value={label} aria-pressed={active} class="group flex cursor-pointer items-center gap-3">
    <span class="flex size-5 items-center justify-center border-2 border-brand-900 bg-white text-base leading-none font-bold text-brand-600 group-hover:bg-brand-300" aria-hidden="true">
      {active ? '✓' : ''}
    </span>
    <span class={active ? 'font-semibold' : ''}>{label}</span>
  </button>
</li>
