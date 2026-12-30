<script lang="ts">
  import type { Snippet } from 'svelte';
  let { titre, texte, children }: { titre: string; texte?: string; children?: Snippet } = $props();
</script>

<div class="ta-vide">
  <h2>{titre}</h2>
  {#if texte}<p>{texte}</p>{/if}
  {#if children}<div class="ta-vide-gestes">{@render children()}</div>{/if}
</div>
