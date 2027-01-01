<!-- Écran 1 : les playlists de vos chaînes suivies, la dernière complétée d'abord. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { quandVideo } from '../page/donnees';
  import { accueil, PLAFOND } from '../page/etat.svelte';
  import { enVue, menuCarte, menuListe, panne } from '../page/gestes';
  import { releve } from '../page/releve.svelte';
  import { chemin } from '../page/route.svelte';
  import { normalize } from '@/lib/text/normalize';
  import { avancee, compare, horloge, nomListe } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Carte from './Carte.svelte';
  import Champ from './Champ.svelte';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';
  import Onglets from './Onglets.svelte';
  import Vide from './Vide.svelte';

  let { onglet }: { onglet: 'videos' | 'playlists' } = $props();
  const PAGE = 24;
  let filtre = $state('');
  let tri = $state<'date' | 'nom' | 'nombre'>('date');
  /** Les dates « il y a 3 minutes » vieillissent pendant qu'on regarde. Elles seules se refont : la carte que l'on tient au clavier, ou son menu ouvert, reste là. */
  let minute = $state(0);
  const aLHeure = (dire: () => string | undefined) => { void minute; return dire(); };
  $effect(() => {
    const m = setInterval(() => minute++, 60_000);
    return () => clearInterval(m);
  });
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
  /** Où l'on en est, en une ligne : ce que l'on sait des chaînes suivies, et ce que l'on en a tiré. */
  const compte = $derived.by(() => {
    if (!accueil.suivies) return '';
    if (accueil.cherche) return t('chercheChaines', { fait: accueil.cherchees, n: accueil.suivies });
    return t(accueil.suivies >= PLAFOND && releve.connues > PLAFOND ? 'compteBorne' : 'compteChaines', { n: accueil.suivies, total: releve.connues, m: accueil.trouvees });
  });
  /** La barre ne montre qu'une partie des chaînes suivies : la liste entière est en route. */
  const attendListe = $derived(releve.etat === 'cours' || releve.etat === 'attente');
  const cherche = $derived(normalize(filtre).trim());
  const garde = (mot: string, ...textes: string[]) => !mot || textes.some((x) => normalize(x).includes(mot));
  const cartesDe = (mot: string) => {
    const c = accueil.cartes.filter((x) => garde(mot, nomListe(x.playlist), x.streamer.nom, x.streamer.login, x.chaineYT.titre));
    if (tri === 'nom') return c.toSorted((a, b) => compare(a.streamer.nom, b.streamer.nom) || b.playlist.tri - a.playlist.tri);
    if (tri === 'nombre') return c.toSorted((a, b) => (b.playlist.nombre ?? 0) - (a.playlist.nombre ?? 0));
    return c;
  };
  const videosDe = (mot: string) => accueil.videos.filter((x) => garde(mot, x.video.titre, x.streamer.nom, x.streamer.login));
  const cartes = $derived(cartesDe(cherche));
  const videos = $derived(videosDe(cherche));
  const vide = $derived(onglet === 'videos' ? !videos.length : !cartes.length);
  const fini = $derived(onglet === 'videos' ? accueil.finiVideos : accueil.fini);
  /** Rien à montrer, mais ce n'est pas encore une réponse. */
  const attente = $derived(!accueil.suivies && (releve.tot || attendListe || releve.connues > 0));
  const occupe = $derived(onglet === 'videos' ? accueil.occupeVideos : accueil.occupe);
  const plus = () => {
    if (onglet === 'videos') void accueil.voirVideos(accueil.videos.length + PAGE);
    else void accueil.voir(accueil.cartes.length + PAGE);
  };
  const reprendre = () => accueil.oublier();
  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche, et sur ce qu'il affichera en finissant de se remplir. */
  const prononce = () => {
    const mot = filtre.trim();
    if (!mot) return;
    // Aucune carte ne porte ce nom : c'est un mot à chercher partout.
    const parmi = vide ? '' : cherche;
    fouillerPlusieurs(onglet === 'videos' ? {
      get titre() { return parmi ? t('dernieresMot', { mot }) : t('vosDernieres'); },
      videos: () => videosDe(parmi).map((c) => ({ login: c.streamer.login, video: c.video })),
      remplit: () => accueil.occupeVideos,
    } : {
      get titre() { return parmi ? t('archivesMot', { mot }) : t('vosArchives'); },
      playlists: () => cartesDe(parmi).map((c) => ({ login: c.streamer.login, de: c.chaineYT, playlist: c.playlist })),
      remplit: () => accueil.occupe,
    }, mot);
    if (vide) filtre = '';
  };
</script>

<h1 class="ta-titre">{t('archives')}</h1>
<div class="ta-onglets-place">
  <Onglets nom={t('archives')} onglets={[
    { nom: t('dernieresVideos'), href: '/directory?tse=archives', actif: onglet === 'videos', clic: chemin.clic({ vue: 'archives', onglet: 'videos' }) },
    { nom: t('playlists'), href: '/directory?tse=archives&onglet=playlists', actif: onglet === 'playlists', clic: chemin.clic({ vue: 'archives', onglet: 'playlists' }) },
  ]} />
</div>
<div class="ta-barre">
  <Champ bind:valeur={filtre} texte={t('champArchives')} large={340} entree={prononce} />
  {#if onglet === 'playlists'}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={tri}><option value="date">{t('triDate')}</option><option value="nom">{t('triNom')}</option><option value="nombre">{t('triNombre')}</option></select><Icone nom="tri" /></span>
    </label>
  {/if}
</div>

{#if cherche}<p class="ta-aide"><button type="button" class="ta-lien" onclick={prononce}>{t('chercherDit', { mot: filtre.trim() })}</button> <kbd>{t('toucheEntree')}</kbd></p>{/if}
{#if accueil.panne === 'blocked' && !vide}<p class="ta-note" role="status"><Icone nom="note" />{panne(accueil.panne)}</p>{/if}
{#if !cherche && (compte || attendListe)}
  <p class="ta-note" role="status">
    {compte}{#if attendListe}{compte ? ' · ' : ''}{t('lectureListe')}
    {:else if releve.etat === 'partielle' && !accueil.cherche}<span>· {t(releve.bientot ? 'listeReprend' : 'listeIncomplete')} <button type="button" class="ta-lien" onclick={() => void releve.relever()}>{t(releve.bientot ? 'relireMaintenant' : 'relireSuivies')}</button></span>{/if}
  </p>
{/if}

<div class="ta-grille">
  {#if onglet === 'videos'}
    {#each videos as c (c.video.id)}
      <Carte vers={{ vue: 'lecture', login: c.streamer.login, video: c.video.id }} titre={c.video.titre} vignette={c.video.id} streamer={c.streamer} chaine={c.source.titre || c.streamer.nom}
        haut={c.video.duree ? horloge(c.video.duree) : undefined} bas={aLHeure(() => quandVideo(c.video))} menu={menuCarte(c.video.id)} vue={vues.est(c.video.id)} niveau={2} />
    {/each}
  {:else}
    {#each cartes as c (c.playlist.id)}
      {const n = $derived(vues.combien(c.playlist.videos))}{const ou = $derived(avancee(c.playlist, n))}
      <Carte vers={{ vue: 'chaine', login: c.streamer.login, liste: c.playlist.id }} titre={nomListe(c.playlist)} vignette={c.playlist.vignette} streamer={c.streamer} chaine={c.chaineYT.titre}
        haut={ou || (c.playlist.nombre ? t('nVideos', { n: c.playlist.nombre }) : undefined)} pile vue={!!ou && n === c.playlist.videos.length} bas={aLHeure(() => c.playlist.quand && (c.playlist.exacte ? c.playlist.quand() : t('majLe', { quand: c.playlist.quand() })))} menu={menuListe(c.streamer.login, c.playlist.id, c.source)} niveau={2} />
    {/each}
  {/if}
  {#if (!fini && (occupe || !cherche)) || (vide && attente)}<Fantomes n={vide ? 9 : 3} />{/if}
</div>
{#if !fini && !cherche}{#key onglet}<div class="ta-sonde" {@attach enVue(plus)}></div>{/key}{/if}

{#if fini && !vide && !cherche && accueil.muettes.length}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('muettes', { n: accueil.muettes.length, noms: accueil.muettes.slice(0, 5).map((x) => x.nom).join(', ') + (accueil.muettes.length > 5 ? '…' : '') })} <button type="button" class="ta-lien" onclick={reprendre}>{t('retry')}</button></span></p>{/if}

{#if vide && cherche && !occupe}
  <Vide titre={t(onglet === 'videos' ? 'videVideos' : 'videListes')} texte={t('videTexte')}>
    <button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button>
  </Vide>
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
