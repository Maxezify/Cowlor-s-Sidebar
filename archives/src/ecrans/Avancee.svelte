<!-- Où l'on en est dans une playlist, à côté de son titre. -->
<script lang="ts">
  import type { Playlist } from '../page/donnees';
  import { avancee } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Icone from './Icone.svelte';
  let { playlist }: { playlist: Playlist } = $props();
  const n = $derived(vues.combien(playlist.videos));
  const texte = $derived(avancee(playlist, n));
</script>

{#if texte}<span class="ta-avancee">{#if n === playlist.videos.length}<Icone nom="coche" taille={16} />{/if}{texte}</span>{/if}
