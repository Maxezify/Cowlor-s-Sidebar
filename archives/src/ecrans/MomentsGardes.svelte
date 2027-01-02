<!-- Dans « Ma liste » : les moments gardés, chacun à son instant. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { ouvrirFiche, streamerDe } from '../page/fiches';
  import { copier, lectureDe, surYoutube } from '../page/gestes';
  import { moments, nomMoment, type Moment } from '../page/moments.svelte';
  import { horloge, ilYA } from '../page/textes';
  import Carte from './Carte.svelte';

  let { gardes, quand }: { gardes: Moment[]; /** Une date qui vieillit avec la page. */ quand: (f: () => string | undefined) => string | undefined } = $props();
</script>

<section class="ta-rayon ta-moments">
  <div class="ta-etagere-tete"><h2>{t('momentsGardes')}</h2></div>
  <div class="ta-grille">
    {#each gardes as m (m.pris)}
      <Carte vers={{ ...lectureDe(m), t: m.t }} titre={nomMoment(m)} vignette={m.id} streamer={streamerDe(m)} chaine={m.note || m.dit ? m.titre : m.chaine} haut={horloge(m.t)} bas={quand(() => ilYA(m.pris))} avant={() => ouvrirFiche(m)}
        menu={[
          { nom: t('copierLien'), faire: () => void copier(surYoutube({ video: m.id, t: m.t })) },
          { nom: t('ouvrirYT'), href: surYoutube({ video: m.id, t: m.t }), faire: () => {} },
          { nom: t('momentOter'), faire: () => moments.oter(m) },
        ]} />
    {/each}
  </div>
</section>
