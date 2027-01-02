<!-- L'onglet « Ma liste » : là où l'on prononce vos mots, ce que vous avez commencé, et ce que vous avez mis de côté, dans votre ordre. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { tick } from 'svelte';
  import { alerte } from '../page/alerte.svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { quandVideo } from '../page/donnees';
  import { streamerDe, type Fiche } from '../page/fiches';
  import { lectureDe, lien } from '../page/gestes';
  import { moments } from '../page/moments.svelte';
  import { vieillir } from '../page/heure.svelte';
  import { plusTard } from '../page/plustard.svelte';
  import { reprises } from '../page/reprises.svelte';
  import { dureeDite, temps } from '../page/temps.svelte';
  import { suit } from '../page/twitch';
  import { vues } from '../page/vues.svelte';
  import { normalize } from '@/lib/text/normalize';
  import AReprendre from './AReprendre.svelte';
  import CarteVideo from './CarteVideo.svelte';
  import Icone from './Icone.svelte';
  import MomentsGardes from './MomentsGardes.svelte';
  import type { Choix } from './Menu.svelte';
  import Vide from './Vide.svelte';
  import VosMots from './VosMots.svelte';

  let { filtre = $bindable() }: { filtre: string } = $props();
  const aLHeure = vieillir();
  const cherche = $derived(normalize(filtre).trim());
  const garde = (f: Fiche) => temps.tient(f) && (!cherche || [f.titre, f.nom, f.login].some((x) => normalize(x).includes(cherche)));
  const commencees = $derived(reprises.liste.filter(garde));
  const gardees = $derived(plusTard.fiches.filter(garde));
  /** Un moment tient toujours dans le temps que l'on a. */
  const instants = $derived(moments.liste.filter((m) => !cherche || [m.note, m.dit ?? '', m.titre, m.nom, m.login].some((x) => normalize(x).includes(cherche))));
  /** « Vos mots » n'est là que pour qui s'en sert (4.33.0.34). */
  const alertes = $derived(alerte.mots.length ? alerte.liste.filter((a) => suit(a.login) && temps.tient(a) && (!cherche || [a.mot, a.dit, a.titre, a.nom, a.login].some((x) => normalize(x).includes(cherche)))) : []);
  const vide = $derived(!alertes.length && !commencees.length && !gardees.length && !instants.length);

  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche ; sur tout l'onglet si aucune carte ne porte ce nom. */
  export function prononce(): void {
    const mot = filtre.trim();
    if (!mot) return;
    const videos = [...new Map((vide ? [...reprises.liste, ...plusTard.fiches, ...moments.liste] : [...commencees, ...gardees, ...instants]).map((f) => [f.id, { login: f.login, video: f }])).values()];
    fouillerPlusieurs({ get titre() { return t('maListe'); }, videos: () => videos }, mot);
    if (vide) filtre = '';
  }

  /* L'ordre : on glisse une carte sur une autre, ou l'on passe par son menu. */
  let porte = $state('');
  let cible = $state<{ id: string; apres: boolean } | undefined>();
  let grille = $state<HTMLElement>();
  /** Où la carte vient d'aller, pour qui ne voit pas la page. */
  let dit = $state('');
  async function placer(f: Fiche, autre?: Fiche, apres = false) {
    plusTard.placer(f.id, autre?.id, apres);
    dit = t('placeListe', { titre: f.titre, i: plusTard.fiches.findIndex((x) => x.id === f.id) + 1, n: plusTard.fiches.length });
    // Une carte déplacée perd le clavier : on le lui rend.
    await tick();
    grille?.querySelector<HTMLElement>(`[data-id="${f.id}"] .ta-menu > button`)?.focus({ preventScroll: true });
  }
  const ordre = (f: Fiche, i: number): Choix[] => [
    ...(i > 0 ? [{ nom: t('placerTete'), faire: () => void placer(f) }, { nom: t('placerAvant'), faire: () => void placer(f, gardees[i - 1]) }] : []),
    ...(i < gardees.length - 1 ? [{ nom: t('placerApres'), faire: () => void placer(f, gardees[i + 1], true) }] : []),
  ];
  const prendre = (f: Fiche) => (e: DragEvent) => {
    porte = f.id;
    e.dataTransfer!.effectAllowed = 'move';
    // Sans donnée, Firefox ne commence pas le geste ; et l'adresse du lien ne doit pas partir avec.
    e.dataTransfer!.clearData();
    e.dataTransfer!.setData('text/x-tse', f.id);
  };
  const survoler = (f: Fiche) => (e: DragEvent) => {
    if (!porte) return;
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const apres = e.clientX > r.left + r.width / 2;
    if (cible?.id !== f.id || cible.apres !== apres) cible = f.id === porte ? undefined : { id: f.id, apres };
  };
  const lacher = (e: DragEvent) => {
    if (!porte) return;
    e.preventDefault();
    if (cible) plusTard.placer(porte, cible.id, cible.apres);
    porte = '';
    cible = undefined;
  };
</script>

{#if alerte.mots.length && (alertes.length || !cherche)}<VosMots {alertes} cherche={!!cherche} quand={aLHeure} />{/if}
{#if commencees.length}<AReprendre fiches={commencees} />{/if}

{#if gardees.length}
  <section class="ta-rayon ta-plus-tardes">
    <div class="ta-etagere-tete">
      <h2>{t('plusTard')}</h2>
      <a class="ta-lien ta-tout-lire" {...lien({ ...lectureDe(gardees[0]!), file: true })}><Icone nom="lire" taille={14} />{t('toutLire')}</a>
      {#if gardees.some((f) => vues.est(f.id))}<button type="button" class="ta-lien" onclick={() => plusTard.oterVues()}>{t('oterVues')}</button>{/if}
      {#if gardees.length > 1}<p>{t('listeOrdre')}</p>{/if}
    </div>
    <ol class="ta-grille" bind:this={grille} ondragover={(e) => porte && e.preventDefault()} ondrop={lacher}>
      {#each gardees as f, i (f.id)}
        <li data-id={f.id} draggable="true" class={{ 'ta-porte': porte === f.id, 'ta-cible': cible?.id === f.id, 'ta-cible--apres': cible?.id === f.id && cible.apres }}
          ondragstart={prendre(f)} ondragover={survoler(f)} ondragend={() => { porte = ''; cible = undefined; }}>
          <CarteVideo streamer={streamerDe(f)} chaine={f.chaine} video={f} liste={f.liste} bas={aLHeure(() => quandVideo(f))} file choix={ordre(f, i)} />
        </li>
      {/each}
    </ol>
    <p class="ta-dit" role="status">{dit}</p>
  </section>
{/if}

{#if instants.length}<MomentsGardes gardes={instants} quand={aLHeure} />{/if}

{#if vide}
  {#if cherche}<Vide titre={t('videVideos')} texte={t('videTexte')}>{#if reprises.liste.length || plusTard.fiches.length || moments.liste.length}<button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button>{/if}</Vide>
  {:else if temps.minutes && (reprises.liste.length || plusTard.fiches.length)}<Vide titre={t('rienTient', { duree: dureeDite(temps.minutes) })}><button type="button" class="ta-bouton" onclick={() => (temps.minutes = 0)}>{t('toutesVideos')}</button></Vide>
  {:else}<Vide titre={t('listeVide')} texte={t('listeVideTexte')}><a class="ta-bouton" {...lien({ vue: 'archives', onglet: 'videos' })}>{t('dernieresVideos')}</a></Vide>{/if}
{/if}
