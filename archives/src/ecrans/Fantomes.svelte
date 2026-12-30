<script lang="ts">
  let { n, texte = true }: { n: number; texte?: boolean } = $props();
</script>

{#each Array.from({ length: n }, (_, i) => i) as i (i)}
  <div class="ta-fantome" aria-hidden="true"><span></span>{#if texte}<i></i><b></b><b></b>{/if}</div>
{/each}
