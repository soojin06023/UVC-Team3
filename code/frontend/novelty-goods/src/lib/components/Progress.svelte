<script lang="ts">
  let { value }: { value: number } = $props();
</script>

<div class="progress-wrap">
  <div
    class="progress-track"
    role="progressbar"
    aria-label="Preparation progress"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={value}
  >
    <span style:width={`${Math.max(0, Math.min(100, value))}%`}></span>
  </div>
  <span class="numeric">{value}%</span>
</div>
