<script lang="ts">
  let { n }: { n: number } = $props();
</script>

{#each Array.from({ length: n }, (_, i) => i) as i (i)}
  <div class="ta-fantome" aria-hidden="true"><span></span><i></i><b></b><b></b></div>
{/each}
