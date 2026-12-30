<script lang="ts">
  import { TRACES, type Icone } from './icones';
  let { nom, taille = 20 }: { nom: Icone; taille?: number } = $props();
</script>

<svg class="ta-icone" width={taille} height={taille} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={TRACES[nom]} /></svg>
