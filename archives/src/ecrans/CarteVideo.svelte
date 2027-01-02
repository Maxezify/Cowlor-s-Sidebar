<!-- La carte d'une vidéo, et ce que cet ordinateur sait d'elle : vue, commencée, ou gardée pour plus tard. -->
<script lang="ts">
  import type { Video } from '../page/donnees';
  import { ficheDe, ouvrirFiche } from '../page/fiches';
  import { lectureDe, menuCarte } from '../page/gestes';
  import { plusTard } from '../page/plustard.svelte';
  import { reprises } from '../page/reprises.svelte';
  import { horloge } from '../page/textes';
  import type { Streamer } from '../page/twitch';
  import { vues } from '../page/vues.svelte';
  import Carte from './Carte.svelte';
  import type { Choix } from './Menu.svelte';

  let { streamer, chaine, video, liste, bas, avec, niveau, file = false, choix = [] }: {
    streamer: Streamer; /** Le nom de sa chaîne YouTube. */ chaine: string; video: Video; /** La playlist d'où on l'ouvre. */ liste?: string; bas?: string; /** Qui joue avec. */ avec?: string; niveau?: 2 | 3 | 4;
    /** Ce qui suivra est « À regarder plus tard ». */ file?: boolean; /** En tête du menu. */ choix?: Choix[];
  } = $props();
  const fiche = $derived(ficheDe(streamer, chaine, video, liste));
  const vue = $derived(vues.est(video.id));
  const reprise = $derived(vue ? undefined : reprises.de(video.id));
</script>

<Carte vers={{ ...lectureDe(fiche), file: file || undefined }} titre={video.titre} vignette={video.id} {streamer} {chaine} haut={video.duree ? horloge(video.duree) : undefined} {bas} {avec} {vue} {niveau}
  avance={reprise && video.duree ? Math.min(1, reprise.t / video.duree) : undefined} avant={() => ouvrirFiche(fiche)} garde={{ oui: plusTard.a(video.id), faire: () => plusTard.basculer(fiche) }} menu={[...choix, ...menuCarte(fiche)]} />
