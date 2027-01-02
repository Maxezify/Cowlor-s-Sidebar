<!-- Les onglets « Dernières vidéos » et « Playlists » : ce que publient vos chaînes suivies, le plus récent d'abord. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { quandVideo, type CarteListe, type CarteVideo as CarteVideoDe } from '../page/donnees';
  import { accueil, PLAFOND } from '../page/etat.svelte';
  import { enVue, menuListe, panne } from '../page/gestes';
  import { vieillir } from '../page/heure.svelte';
  import { Pose } from '../page/pose.svelte';
  import { releve } from '../page/releve.svelte';
  import { normalize } from '@/lib/text/normalize';
  import { dureeDite, temps } from '../page/temps.svelte';
  import { avancee, compare, nomListe } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Carte from './Carte.svelte';
  import CarteVideo from './CarteVideo.svelte';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';
  import Vide from './Vide.svelte';

  let { onglet, filtre = $bindable(), tri }: { onglet: 'videos' | 'playlists'; filtre: string; tri: 'date' | 'nom' | 'nombre' } = $props();
  const PAGE = 24;
  const aLHeure = vieillir();
  $effect(() => {
    const videos = onglet === 'videos';
    void accueil.tour;
    // Sans lire l'état : sinon chaque fin de lecture en relancerait une.
    untrack(() => void (videos ? accueil.voirVideos(PAGE) : accueil.voir(PAGE)));
  });

  // La liste des chaînes suivies s'allonge pendant qu'on regarde : la page la suit.
  $effect(() => {
    const videos = onglet === 'videos';
    const voir = () => untrack(() => { releve.veiller(); accueil.suivre(videos); });
    voir();
    const m = setInterval(voir, 1000);
    return () => clearInterval(m);
  });
  const occupe = $derived(onglet === 'videos' ? accueil.occupeVideos : accueil.occupe);
  /** Le compte de la dernière visite tient jusqu'au prochain : il ne défile pas sous les yeux (4.33.0.34). À la toute première, il dit où l'on en est tant qu'il n'y a rien à regarder. */
  const compte = $derived.by(() => {
    if (!accueil.suivies) return '';
    const fait = accueil.cherche ? accueil.connues : accueil;
    // Sinon, sa place est tenue : en arrivant, il ne poussera pas la page.
    if (!fait) return vide ? t('chercheChaines', { fait: accueil.cherchees, n: accueil.suivies }) : '\u00a0';
    return t(fait.suivies >= PLAFOND && releve.connues > PLAFOND ? 'compteBorne' : 'compteChaines', { n: fait.suivies, total: releve.connues, m: fait.trouvees });
  });
  /** La barre ne montre qu'une partie des chaînes suivies : la liste entière est en route. */
  const attendListe = $derived(releve.etat === 'cours' || releve.etat === 'attente');
  const listeIncomplete = $derived(releve.etat === 'partielle' && !accueil.cherche);
  const charge = $derived(attendListe || accueil.cherche || occupe);

  /** Combien de cartes la page pose. */
  const lot = $derived(onglet === 'videos' ? accueil.vouluVideos : accueil.voulu);
  /** Un écran plein : le neuf s'y glisse par bouffées de deux secondes, et non carte par carte. */
  const CALME = 2000;
  const cleDe = (c?: CarteListe | CarteVideoDe): string | undefined => c && ('video' in c ? c.video.id : c.playlist.id);
  const pose = new Pose(untrack(() => ({ videos: accueil.videos, cartes: accueil.cartes })));
  const posees = $derived(pose.vu);
  $effect(() => {
    const neuves = { videos: accueil.videos, cartes: accueil.cartes };
    return untrack(() => pose.poser(neuves, (avant, apres) => {
      const [a, b] = onglet === 'videos' ? [avant.videos, apres.videos] : [avant.cartes, apres.cartes];
      return !!b.length && a.slice(0, lot).some((c, i) => cleDe(c) !== cleDe(b[i]));
    }, (onglet === 'videos' ? pose.vu.videos : pose.vu.cartes).length >= 12 ? CALME : undefined));
  });
  const cherche = $derived(normalize(filtre).trim());
  const garde = (mot: string, ...textes: string[]) => !mot || textes.some((x) => normalize(x).includes(mot));
  const cartesDe = (mot: string, toutes = accueil.cartes) => {
    const c = toutes.filter((x) => garde(mot, nomListe(x.playlist), x.streamer.nom, x.streamer.login, x.chaineYT.titre));
    if (tri === 'nom') return c.toSorted((a, b) => compare(a.streamer.nom, b.streamer.nom) || b.playlist.tri - a.playlist.tri);
    if (tri === 'nombre') return c.toSorted((a, b) => (b.playlist.nombre ?? 0) - (a.playlist.nombre ?? 0));
    return c;
  };
  const videosDe = (mot: string, toutes = accueil.videos) => toutes.filter((x) => temps.tient(x.video) && garde(mot, x.video.titre, x.streamer.nom, x.streamer.login));
  const cartes = $derived(cartesDe(cherche, posees.cartes));
  const videos = $derived(videosDe(cherche, posees.videos));
  const vide = $derived(onglet === 'videos' ? !videos.length : !cartes.length);
  const fini = $derived(onglet === 'videos' ? accueil.finiVideos : accueil.fini);
  /** Rien à montrer, mais ce n'est pas encore une réponse. */
  const attente = $derived(!accueil.suivies && (releve.tot || attendListe || releve.connues > 0));
  const total = $derived(onglet === 'videos' ? videos.length : cartes.length);
  const combien = $derived(Math.min(total, lot));
  const plus = () => {
    // Filtrées par leur durée, les cartes montrées sont moins nombreuses que les vidéos lues : on avance sur celles-ci.
    if (onglet === 'videos') void accueil.voirVideos((temps.minutes ? lot : combien) + PAGE);
    else void accueil.voir(combien + PAGE);
  };
  const reprendre = () => accueil.oublier();
  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche, et sur ce qu'il affichera en finissant de se remplir. */
  export function prononce(): void {
    const mot = filtre.trim();
    if (!mot) return;
    // Aucune carte ne porte ce nom : c'est un mot à chercher partout.
    const parmi = vide ? '' : cherche;
    fouillerPlusieurs(onglet === 'videos' ? {
      get titre() { return parmi ? t('dernieresMot', { mot }) : t('vosDernieres'); },
      videos: () => videosDe(parmi).slice(0, parmi ? undefined : lot).map((c) => ({ login: c.streamer.login, video: c.video })),
      remplit: () => accueil.occupeVideos,
    } : {
      get titre() { return parmi ? t('archivesMot', { mot }) : t('vosArchives'); },
      playlists: () => cartesDe(parmi).slice(0, parmi ? undefined : lot).map((c) => ({ login: c.streamer.login, de: c.chaineYT, playlist: c.playlist })),
      remplit: () => accueil.occupe,
    }, mot);
    if (vide) filtre = '';
  }
</script>

{#if accueil.panne === 'blocked' && !vide}<p class="ta-note" role="status"><Icone nom="note" />{panne(accueil.panne)}</p>{/if}
{#if !cherche && (compte || (attendListe && vide) || listeIncomplete)}
  <p class="ta-note ta-note--compte" role="status">
    {#if vide && charge}<span class="ta-anneau" aria-hidden="true"></span>{/if}<span>{compte}{#if attendListe && vide}{compte ? ' · ' : ''}{t('lectureListe')}
    {:else if listeIncomplete}<span>{compte ? '· ' : ''}{t(releve.bientot ? 'listeReprend' : 'listeIncomplete')} <button type="button" class="ta-lien" onclick={() => void releve.relever()}>{t(releve.bientot ? 'relireMaintenant' : 'relireSuivies')}</button></span>{/if}</span>
  </p>
{/if}

<div class="ta-grille" role="presentation" aria-busy={charge} onpointermove={pose.viser}>
  {#if onglet === 'videos'}
    {#each videos.slice(0, lot) as c (c.video.id)}
      <CarteVideo streamer={c.streamer} chaine={c.source.titre || c.streamer.nom} video={c.video} bas={aLHeure(() => quandVideo(c.video))} niveau={2} />
    {/each}
  {:else}
    {#each cartes.slice(0, lot) as c (c.playlist.id)}
      {const n = $derived(vues.combien(c.playlist.videos))}{const ou = $derived(avancee(c.playlist, n))}
      <Carte vers={{ vue: 'chaine', login: c.streamer.login, liste: c.playlist.id }} titre={nomListe(c.playlist)} vignette={c.playlist.vignette} streamer={c.streamer} chaine={c.chaineYT.titre}
        haut={ou || (c.playlist.nombre ? t('nVideos', { n: c.playlist.nombre }) : undefined)} pile vue={!!ou && n === c.playlist.videos.length} bas={aLHeure(() => c.playlist.quand && (c.playlist.exacte ? c.playlist.quand() : t('majLe', { quand: c.playlist.quand() })))} menu={menuListe(c.streamer.login, c.playlist.id, c.source)} niveau={2} />
    {/each}
  {/if}
  {#if (!fini && (occupe || !cherche)) || (vide && attente)}<Fantomes n={vide ? 9 : 3} />{/if}
</div>
{#if (!fini && !cherche) || total > lot}{#key `${onglet} ${Math.floor(combien / PAGE)} ${occupe}`}<div class="ta-sonde" {@attach enVue(plus)}></div>{/key}{/if}

{#if fini && !vide && !cherche && accueil.muettes.length}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('muettes', { n: accueil.muettes.length, noms: accueil.muettes.slice(0, 5).map((x) => x.nom).join(', ') + (accueil.muettes.length > 5 ? '…' : '') })} <button type="button" class="ta-lien" onclick={reprendre}>{t('retry')}</button></span></p>{/if}

{#if vide && cherche && !occupe}
  <Vide titre={t(onglet === 'videos' ? 'videVideos' : 'videListes')} texte={t('videTexte')}>
    <button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button>
  </Vide>
{:else if vide && onglet === 'videos' && temps.minutes && fini && accueil.videos.length}
  <Vide titre={t('rienTient', { duree: dureeDite(temps.minutes) })}><button type="button" class="ta-bouton" onclick={() => (temps.minutes = 0)}>{t('toutesVideos')}</button></Vide>
{:else if vide && fini && !attente}
  {#if accueil.panne}
    <Vide titre={t('illisibles')} texte={panne(accueil.panne)}><button type="button" class="ta-bouton" onclick={reprendre}>{t('retry')}</button></Vide>
  {:else if !accueil.suivies}
    <Vide titre={t('sansSuivie')} texte={t('sansSuivieTexte')}>
      <button type="button" class="ta-bouton" onclick={reprendre}>{t('retry')}</button>
    </Vide>
  {:else}
    <Vide titre={t('aucuneArchive')} texte={t('aucuneTexte')} />
  {/if}
{/if}
