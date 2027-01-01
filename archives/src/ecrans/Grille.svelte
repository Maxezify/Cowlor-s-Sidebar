<!-- Toutes les vidéos d'une playlist ou d'une chaîne, soixante par soixante. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { kindOf, type FailureKind } from '@/lib/youtube/errors';
  import type { Snippet } from 'svelte';
  import { continuer, recentes, type De, type Playlist, type Video } from '../page/donnees';
  import { enVue, panne } from '../page/gestes';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';

  let { playlist, de, carte, allongee = $bindable() }: { playlist: Playlist; de: De; carte: Snippet<[Playlist, Video]>; /** La playlist, à mesure qu'on la déroule. */ allongee?: Playlist } = $props();
  const PAS = 60;
  let vues = $state(PAS);
  let occupe = $state(false);
  /** La suite n'est pas venue. Elle reste à demander : sans elle, la playlist se croirait complète. */
  let ratee = $state<FailureKind | undefined>();
  const p = $derived(allongee?.id === playlist.id ? allongee : playlist);
  const videos = $derived(recentes(p.videos));
  const encore = $derived(!!(p.suite || p.encore));
  async function plus() {
    if (occupe) return;
    if (vues < videos.length) { vues += PAS; return; }
    occupe = true;
    ratee = undefined;
    try { allongee = await continuer(p, de); vues += PAS; } catch (e) { ratee = kindOf(e); }
    occupe = false;
  }
</script>

<div class="ta-grille">
  {#each videos.slice(0, vues) as v (v.id)}{@render carte(p, v)}{/each}
  {#if occupe}<Fantomes n={3} />{/if}
</div>
{#if ratee}<p class="ta-note" role="status"><Icone nom="note" /><span>{panne(ratee)} <button type="button" class="ta-lien" onclick={() => void plus()}>{t('retry')}</button></span></p>
{:else if !occupe && (vues < videos.length || encore)}{#key vues}<div class="ta-sonde" {@attach enVue(() => void plus())}></div>{/key}{/if}
