<!-- Écran 3 : la vidéo dans le lecteur de YouTube, et ce qui l'entoure. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { alerte } from '../page/alerte.svelte';
  import { manques } from '../page/manques.svelte';
  import { annee } from '../page/annee';
  import { YOUTUBE } from '../contrat';
  import { tenirTitre } from '../page/dom';
  import { colonne } from '../page/colonne.svelte';
  import { double } from '../page/double.svelte';
  import { quandVideo, type Playlist } from '../page/donnees';
  import type { Chaine } from '../page/etat.svelte';
  import { ficheDe, ficheOuverte, ouvrirFiche, streamerDe } from '../page/fiches';
  import { copier, lectureDe, lien, menuVideo, surYoutube } from '../page/gestes';
  import { parJeu } from '../page/parjeu.svelte';
  import { pauses } from '../page/pauses.svelte';
  import { pilote } from '../page/pilote.svelte';
  import { plusTard } from '../page/plustard.svelte';
  import { reprises } from '../page/reprises.svelte';
  import { chemin, type Route } from '../page/route.svelte';
  import { surprise } from '../page/surprise.svelte';
  import { temps } from '../page/temps.svelte';
  import { abrege, avancee, horloge, nomListe } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Avatar from './Avatar.svelte';
  import CarteVideo from './CarteVideo.svelte';
  import Fantomes from './Fantomes.svelte';
  import Gestes from './Gestes.svelte';
  import Icone from './Icone.svelte';
  import Menu from './Menu.svelte';
  import PointsDeVue from './PointsDeVue.svelte';
  import Verifie from './Verifie.svelte';
  import Youtube from './Youtube.svelte';

  let { route, chaine }: { route: Extract<Route, { vue: 'lecture' }>; chaine?: Chaine } = $props();
  const s = $derived(chaine?.streamer);
  let playlist = $state.raw<Playlist | undefined>();
  let charge = $state(true);
  let copie = $state(false);

  /* Le cadre ne se recharge que pour une autre vidéo : dans la même, on saute. */
  const reprise = $derived.by(() => {
    void route.video;
    return untrack(() => (route.t === undefined ? reprises.de(route.video)?.t : undefined));
  });
  const depart = $derived.by(() => {
    void route.video;
    return untrack(() => route.t ?? reprise ?? 0);
  });
  /** La vidéo que l'on a remise à son début. */
  let recommencee = $state('');
  const recommencer = () => { recommencee = route.video; pilote.commander('play', { time: 0 }); };
  const adresseLecteur = $derived.by(() => {
    const u = new URL(`${YOUTUBE}/embed/${route.video}`);
    // La lecture ne part seule qu'après un clic : à l'ouverture directe d'une adresse, elle attend le vôtre.
    if (untrack(() => navigator.userActivation?.hasBeenActive)) u.searchParams.set('autoplay', '1');
    if (depart) u.searchParams.set('start', String(depart));
    u.searchParams.set('rel', '0');
    u.searchParams.set('playsinline', '1');
    return u.href;
  });

  $effect(() => {
    const { liste, video } = route;
    const c = chaine;
    if (c && c.etat === 'charge') { charge = true; return; }
    // La même playlist, une autre vidéo : tout est déjà là.
    const p = untrack(() => playlist);
    if (p && (!liste || p.id === liste) && p.videos.some((v) => v.id === video)) { charge = false; return; }
    let vivant = true;
    charge = true;
    const lue = c && c.etat === 'pret' ? untrack(() => c.trouver(liste, video)).catch(() => undefined) : Promise.resolve(undefined);
    void (async () => {
      const trouvee = await lue;
      if (!vivant) return;
      playlist = trouvee;
      charge = false;
    })();
    return () => { vivant = false; };
  });

  const place = $derived(playlist?.videos.findIndex((v) => v.id === route.video) ?? -1);
  const video = $derived(place >= 0 ? playlist!.videos[place] : undefined);
  /** La suite de la playlist, puis ce qui précède : la même rangée que « Diffusions récentes ». */
  const voisines = $derived(playlist ? [...playlist.videos.slice(place + 1), ...playlist.videos.slice(0, Math.max(0, place)).reverse()].slice(0, 12) : []);
  const vers = (id: string): Route => ({ vue: 'lecture', login: route.login, liste: playlist?.id ?? route.liste, video: id });
  /** On regarde « À regarder plus tard » d'une traite : ce qui suit y est, et non dans la playlist. */
  const file = $derived(route.file ? plusTard.apres(route.video) : []);
  /** Ce que l'on sait de cette vidéo : sa carte l'a dit, avant même que sa playlist soit retrouvée. */
  const fiche = $derived(video && s ? ficheDe(s, chaine!.yt?.titre || s.nom, video, route.liste ?? playlist?.id) : (ficheOuverte(route.video) ?? plusTard.fiches.find((f) => f.id === route.video) ?? reprises.de(route.video)));
  async function autre() {
    const f = await surprise.tirer(temps.tient);
    if (!f || chemin.route !== route) return;
    ouvrirFiche(f);
    chemin.aller(lectureDe(f));
  }
  const vraieListe = $derived(playlist && playlist.id.startsWith('PL') ? playlist.id : undefined);

  // La colonne apprend ce que l'on regarde.
  $effect(() => {
    if (charge) return;
    colonne.login = route.login;
    const page = {
      kind: 'watch' as const, listId: playlist?.id,
      video: { id: route.video, title: video?.titre ?? t('video'), channelId: (!chaine?.yt?.partielle && chaine?.yt?.id) || undefined, channel: chaine?.yt?.titre, duration: video?.duree, publishedAt: video?.le },
    };
    untrack(() => pilote.montrer(page));
  });
  $effect(() => {
    const duree = video?.duree ?? fiche?.duree;
    /** La coche qui se pose d'elle-même : l'archive est vue en entier. */
    const regarder = (f: () => void) => { const deja = vues.est(route.video); f(); if (!deja && fiche && vues.est(route.video)) annee.finir(fiche, duree); };
    pilote.surTemps = (s) => { regarder(() => vues.suivre(route.video, duree, s)); pauses.suivre(s); if (fiche) { reprises.suivre({ ...fiche, duree }, s); annee.suivre(fiche, s); } };
    pilote.surFin = () => {
      regarder(() => vues.finir(route.video, duree));
      reprises.finir(route.video);
      if (route.file) { if (file[0]) chemin.aller({ ...lectureDe(file[0]), file: true }); return; }
      const v = playlist?.videos[place + 1];
      if (v && place >= 0) chemin.aller(vers(v.id));
    };
    return () => { pilote.surFin = pilote.surTemps = () => {}; };
  });
  // On s'en va, ou l'on passe à une autre : la position s'écrit.
  // L'ouvrir, c'est avoir vu son alerte, et ne plus manquer son live.
  $effect(() => { const { video: v } = route; untrack(() => { alerte.voir(v); manques.voir(v); }); });
  $effect(() => { void route.video; return () => { reprises.quitter(); annee.quitter(); recommencee = ''; }; });
  $effect(() => { const { video } = route; untrack(() => pauses.ouvrir(video, route.t !== undefined)); return () => pauses.fermer(); });
  const titre = $derived(video?.titre ?? fiche?.titre);
  $effect(() => tenirTitre(`${titre ?? t('archives')} - Twitch`));
  /** Son jeu, quand « Par jeu » l'a déjà appris : rien n'est demandé pour le dire. */
  void parJeu.charger();
  const jeu = $derived(parJeu.de(titre, route.login));
  const vue = $derived(vues.est(route.video));
  const gardee = $derived(plusTard.a(route.video));
  async function partager() {
    copie = await copier(surYoutube({ video: route.video }));
    setTimeout(() => (copie = false), 1800);
  }
</script>

<div class={['ta-lecteur', double.adresse && 'ta-lecteur--deux']}>
  {#key route.video}
    <!-- svelte-ignore a11y_missing_attribute -->
    <iframe {@attach (el) => pilote.tenir(el as HTMLIFrameElement)} src={adresseLecteur} title={video?.titre ?? t('lecteur')} referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"></iframe>
  {/key}
  {#if double.adresse && double.autre}
    <div class={['ta-second', double.dehors && 'ta-second--dehors']}>
      <!-- svelte-ignore a11y_missing_attribute -->
      <iframe {@attach (el) => double.tenir(el as HTMLIFrameElement)} src={double.adresse} title={double.autre.titre} referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"></iframe>
      {#if double.dehors}<p>{t('doubleDehors', { nom: double.avec!.nom })}</p>{/if}
    </div>
  {/if}
</div>
<div class="ta-infos">
  {#if pilote.refus}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('nonLue')} <a class="ta-lien" href={surYoutube({ video: route.video })} target="_blank" rel="noopener">{t('ouvrirLa')}</a></span></p>{/if}
  {#if reprise && recommencee !== route.video}<p class="ta-note" role="status"><Icone nom="lire" /><span>{t('repriseA', { t: horloge(reprise) })} <button type="button" class="ta-lien" onclick={recommencer}>{t('depuisDebut')}</button></span></p>{/if}
  <Gestes video={route.video} {fiche} debut={route.t} />
  {#if fiche}<PointsDeVue {fiche} />{/if}
  <div class="ta-infos-tete">
    <div class="ta-infos-texte">
      <p class="ta-date"><i></i>{video ?? fiche ? quandVideo((video ?? fiche)!) || t('archiveYT') : charge ? '…' : t('archiveYT')}</p>
      <h1 title={titre}>{titre ?? (charge ? ' ' : t('videoYT'))}</h1>
      <p class="ta-ou">
        {#if playlist}<a class="ta-lien" {...lien({ vue: 'chaine', login: route.login!, liste: playlist.id })}>{nomListe(playlist)}</a>{#if place >= 0}<b>·</b>{t('place', { i: place + 1, n: playlist.videos.length })}{/if}{#if vues.combien(playlist.videos)}<b>·</b>{avancee(playlist, vues.combien(playlist.videos))}{/if}{/if}<!--
        -->{#if video?.duree}{#if playlist}<b>·</b>{/if}{horloge(video.duree)}{/if}{#if jeu}{#if playlist || video?.duree}<b>·</b>{/if}<a class="ta-lien" title={t('jeuVideos', { jeu: jeu.nom })} {...lien({ vue: 'archives', onglet: 'jeux', jeu: jeu.id })}>{jeu.nom}</a>{/if}
      </p>
    </div>
    <div class="ta-infos-gestes">
      <a class="ta-bouton" href={surYoutube({ video: route.video, liste: vraieListe })} target="_blank" rel="noopener"><Youtube />{t('ouvrirYT')}</a>
      <button type="button" class={['ta-bouton', vue && 'ta-bouton--vue']} aria-label={vue ? t('vueRetirer') : undefined} title={vue ? t('retirerCoche') : undefined} onclick={() => vues.marquer(route.video, !vue)}>{#if vue}<Icone nom="coche" />{t('vue')}{:else}{t('marquerVue')}{/if}</button>
      {#if fiche}<button type="button" class={['ta-bouton', gardee && 'ta-bouton--vue']} aria-pressed={gardee} title={gardee ? t('plusTardOter') : undefined} onclick={() => plusTard.basculer(fiche)}><Icone nom={gardee ? 'signetPlein' : 'signet'} />{t('plusTard')}</button>{/if}
      {#if surprise.derniere === route.video}<button type="button" class="ta-bouton" title={t('surprendsAide')} disabled={surprise.cherche} onclick={() => void autre()}>{#if surprise.cherche}<span class="ta-anneau" aria-hidden="true"></span>{:else}<Icone nom="de" />{/if}{t('surpriseAutre')}</button>{/if}
      <button type="button" class="ta-bouton" onclick={partager}><Icone nom={copie ? 'coche' : 'partager'} />{t(copie ? 'lienCopie' : 'partager')}</button>
      <Menu grand nom={t('plusOptions')} choix={menuVideo(route.video, vraieListe)} />
    </div>
  </div>
</div>
{#if s}
  <section class="ta-streamer">
    <a href="https://www.twitch.tv/{s.login}" aria-label={t('pageTwitch', { nom: s.nom })}><Avatar src={s.avatar} nom={s.nom} taille={72} /></a>
    <div><h2><a href="https://www.twitch.tv/{s.login}">{s.nom}</a>{#if s.partenaire}<Verifie />{/if}</h2>{#if s.followers !== undefined}<p>{t('followers', { n: abrege(s.followers) })}</p>{/if}</div>
    <a class="ta-bouton" href="https://www.twitch.tv/{s.login}">{t(chaine!.enLive ? 'regarderLive' : 'voirChaine')}</a>
  </section>
{/if}
{#if file.length}
  <section class="ta-voisines">
    <div class="ta-etagere-tete"><h2>{t('suiteListe')}</h2><a class="ta-lien ta-tout-lire" {...lien({ vue: 'archives', onglet: 'liste' })}>{t('maListe')}<Icone nom="droite" taille={16} /></a></div>
    <div class="ta-grille">{#each file.slice(0, 12) as f (f.id)}<CarteVideo streamer={streamerDe(f)} chaine={f.chaine} video={f} liste={f.liste} bas={quandVideo(f)} file />{/each}</div>
  </section>
{:else if charge || voisines.length}
  <section class="ta-voisines">
    <div class="ta-etagere-tete"><h2>{t(playlist?.id.startsWith('UU') ? 'autresVideos' : 'memePlaylist')}</h2>{#if playlist}<a class="ta-lien ta-tout-lire" {...lien({ vue: 'chaine', login: route.login!, liste: playlist.id })}>{t('toutAfficher')}<Icone nom="droite" taille={16} /></a>{/if}</div>
    <div class="ta-grille">
      {#if charge && !voisines.length}<Fantomes n={3} />
      {:else if s}{#each voisines as v (v.id)}<CarteVideo streamer={s} chaine={chaine!.yt?.titre ?? ''} video={v} liste={playlist?.id ?? route.liste} bas={quandVideo(v)} />{/each}{/if}
    </div>
  </section>
{/if}
