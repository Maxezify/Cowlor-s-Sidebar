<!-- En tête de « Découvrir » : les nouvelles archives où l'un de vos mots est prononcé, chacune à cet instant. Les mots, eux, se donnent dans les options. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { alerte, type Alerte } from '../page/alerte.svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { ouvrirFiche, streamerDe } from '../page/fiches';
  import { copier, lectureDe, surYoutube } from '../page/gestes';
  import { enumerer, horloge, ilYA } from '../page/textes';
  import Carte from './Carte.svelte';

  let { alertes, cherche, quand }: { alertes: Alerte[]; /** Un filtre est tapé. */ cherche: boolean; /** Une date qui vieillit avec la page. */ quand: (f: () => string | undefined) => string | undefined } = $props();
  const PAGE = 8;
  let page = $state(PAGE), cachee = $state(document.hidden);
  const cle = (a: Alerte) => `${a.id} ${a.mot}`;
  /** Celles qu'on n'avait pas vues en arrivant : le badge s'en va, leur étiquette reste le temps de la visite. */
  let fraiches = $state.raw<ReadonlySet<string>>(new Set());
  $effect(() => {
    const n = alerte.neuves;
    if (cachee || !n.length) return;
    untrack(() => { fraiches = new Set([...fraiches, ...n.map(cle)]); alerte.voir(); });
  });
  const options = () => document.getElementById('tse-roue')?.click();
  const passages = (a: Alerte) => fouillerPlusieurs({ titre: a.titre, videos: () => [{ login: a.login, video: a }] }, a.mot);
</script>

<svelte:document onvisibilitychange={() => (cachee = document.hidden)} />
<section class="ta-decouverte ta-mots">
  <div class="ta-etagere-tete"><h2>{t('vosMots')}</h2>{#if alerte.mots.length}<p>{enumerer(alerte.mots.map((m) => t('entreGuillemets', { mot: m })))}</p>{/if}</div>
  {#if alertes.length}
    <div class="ta-grille">
      {#each alertes.slice(0, page) as a (cle(a))}
        <Carte vers={{ ...lectureDe(a), t: a.t }} titre={a.dit} marque={[a.de, a.a]} vignette={a.id} streamer={streamerDe(a)} chaine={a.titre} haut={horloge(a.t)} bas={quand(() => (a.le ? ilYA(a.le) : undefined))} neuve={fraiches.has(cle(a))} avant={() => ouvrirFiche(a)}
          menu={[
            { nom: t('motPassages', { n: a.n }), faire: () => passages(a) },
            { nom: t('ouvrirYT'), href: surYoutube({ video: a.id, t: a.t }), faire: () => {} },
            { nom: t('copierLien'), faire: () => void copier(surYoutube({ video: a.id, t: a.t })) },
            { nom: t('motOter'), faire: () => alerte.oter(a) },
          ]} />
      {/each}
    </div>
    {#if alertes.length > page}<button type="button" class="ta-lien ta-plus-loin" onclick={() => (page += PAGE)}>{t('plus')}</button>{/if}
  {:else if !cherche}
    <p class="ta-note"><span>{t(alerte.mots.length ? 'motsRien' : 'motsAucun')} <button type="button" class="ta-lien" onclick={options}>{t('motsOptions')}</button></span></p>
  {/if}
</section>
