<!-- Dans « Découvrir » : les lives qui ont eu lieu en votre absence, dont l'archive est arrivée depuis. Ouverte, elle s'en va. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { streamerDe } from '../page/fiches';
  import { manques, type Manque } from '../page/manques.svelte';
  import { jourDit } from '../page/textes';
  import CarteVideo from './CarteVideo.svelte';
  import Etagere from './Etagere.svelte';

  let { lives }: { lives: Manque[] } = $props();
</script>

{#if lives.length}
  <section class="ta-decouverte ta-manques">
    <div class="ta-etagere-tete"><h2>{t('livesManques')}</h2><p>{t('livesManquesTexte')}</p></div>
    <Etagere nom={t('livesManques')}>{#each lives as m (m.id)}
      <CarteVideo streamer={streamerDe(m)} chaine={m.chaine} video={m} liste={m.liste} bas={t('liveDu', { jour: jourDit(m.jour) })} niveau={3} choix={[{ nom: t('manqueOter'), faire: () => manques.oter(m.id) }]} />
    {/each}</Etagere>
  </section>
{/if}
