<!-- L'étagère « À reprendre » : en tête des favorites, et dans « Ma liste ». -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { streamerDe } from '../page/fiches';
  import { lien } from '../page/gestes';
  import { reprises, type Reprise } from '../page/reprises.svelte';
  import { horloge } from '../page/textes';
  import CarteVideo from './CarteVideo.svelte';
  import Etagere from './Etagere.svelte';

  let { fiches, ailleurs = false }: { fiches: Reprise[]; /** Hors de « Ma liste » : le titre y mène. */ ailleurs?: boolean } = $props();
  const vers = lien({ vue: 'archives', onglet: 'liste' });
</script>

<section class="ta-rayon ta-reprendre">
  <div class="ta-etagere-tete"><h2>{#if ailleurs}<a {...vers}>{t('aReprendre')}</a>{:else}{t('aReprendre')}{/if}</h2>{#if ailleurs}<a class="ta-lien ta-tout-lire" {...vers}>{t('maListe')}</a>{/if}</div>
  <Etagere nom={t('aReprendre')}>{#each fiches as f (f.id)}
    <CarteVideo streamer={streamerDe(f)} chaine={f.chaine} video={f} liste={f.liste} bas={f.duree ? t('reste', { duree: horloge(f.duree - f.t) }) : undefined} choix={[{ nom: t('repriseOter'), faire: () => reprises.oter(f.id) }]} />
  {/each}</Etagere>
</section>
