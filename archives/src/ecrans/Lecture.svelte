<!-- Écran 3 : la vidéo dans le lecteur de YouTube, et ce qui l'entoure. -->
<script lang="ts">
  import { t } from '@/lib/i18n';
  import { untrack } from 'svelte';
  import { YOUTUBE } from '../contrat';
  import { colonne } from '../page/colonne.svelte';
  import { quandVideo, type Playlist } from '../page/donnees';
  import type { Chaine } from '../page/etat.svelte';
  import { copier, horloge, lien, menuCarte, menuVideo, surYoutube } from '../page/gestes';
  import { pilote } from '../page/pilote.svelte';
  import { chemin, type Route } from '../page/route.svelte';
  import { abrege, avancee, nomListe } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Avatar from './Avatar.svelte';
  import Carte from './Carte.svelte';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';
  import Menu from './Menu.svelte';
  import Verifie from './Verifie.svelte';
  import Youtube from './Youtube.svelte';

  let { route, chaine }: { route: Extract<Route, { vue: 'lecture' }>; chaine?: Chaine } = $props();
  const s = $derived(chaine?.streamer);
  let playlist = $state.raw<Playlist | undefined>();
  let charge = $state(true);
  let copie = $state(false);

  /* Le cadre ne se recharge que pour une autre vidéo : dans la même, on saute. */
  const depart = $derived.by(() => {
    void route.video;
    return untrack(() => route.t ?? 0);
  });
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
    const lue = c && c.etat === 'pret' ? untrack(() => c.trouver(liste, video)) : Promise.resolve(undefined);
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
  const vraieListe = $derived(playlist && playlist.id.startsWith('PL') ? playlist.id : undefined);

  // La colonne apprend ce que l'on regarde.
  $effect(() => {
    if (charge) return;
    colonne.login = route.login;
    const page = {
      kind: 'watch' as const, tracks: [], listId: playlist?.id,
      video: { id: route.video, title: video?.titre ?? t('video'), channelId: (!chaine?.yt?.partielle && chaine?.yt?.id) || undefined, channel: chaine?.yt?.titre, duration: video?.duree, publishedAt: video?.le },
    };
    untrack(() => pilote.montrer(page));
  });
  $effect(() => {
    pilote.surTemps = (s) => vues.suivre(route.video, video?.duree, s);
    pilote.surFin = () => { vues.finir(route.video, video?.duree); const v = playlist?.videos[place + 1]; if (v && place >= 0) chemin.aller(vers(v.id)); };
    return () => { pilote.surFin = pilote.surTemps = () => {}; };
  });
  $effect(() => {
    const voulu = `${video?.titre ?? t('archives')} - Twitch`;
    const poser = () => { if (document.title !== voulu) document.title = voulu; };
    poser();
    const o = new MutationObserver(poser);
    o.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => o.disconnect();
  });
  const vue = $derived(vues.est(route.video));
  async function partager() {
    copie = await copier(surYoutube({ video: route.video }));
    setTimeout(() => (copie = false), 1800);
  }
</script>

<div class="ta-lecteur">
  {#key route.video}
    <!-- svelte-ignore a11y_missing_attribute -->
    <iframe {@attach (el) => pilote.tenir(el as HTMLIFrameElement)} src={adresseLecteur} title={video?.titre ?? t('lecteur')} referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share" allowfullscreen></iframe>
  {/key}
</div>
<div class="ta-infos">
  {#if pilote.refus}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('nonLue')} <a class="ta-lien" href={surYoutube({ video: route.video })} target="_blank" rel="noopener">{t('ouvrirLa')}</a></span></p>{/if}
  <div class="ta-infos-tete">
    <div class="ta-infos-texte">
      <p class="ta-date"><i></i>{video ? quandVideo(video) || t('archiveYT') : charge ? '…' : t('archiveYT')}</p>
      <h1 title={video?.titre}>{video?.titre ?? (charge ? ' ' : t('videoYT'))}</h1>
      <p class="ta-ou">
        {#if playlist}<a class="ta-lien" {...lien({ vue: 'chaine', login: route.login!, liste: playlist.id })}>{nomListe(playlist)}</a>{#if place >= 0}<b>·</b>{t('place', { i: place + 1, n: playlist.videos.length })}{/if}{#if vues.combien(playlist.videos)}<b>·</b>{avancee(playlist, vues.combien(playlist.videos))}{/if}{/if}<!--
        -->{#if video?.duree}{#if playlist}<b>·</b>{/if}{horloge(video.duree)}{/if}
      </p>
    </div>
    <div class="ta-infos-gestes">
      <a class="ta-bouton" href={surYoutube({ video: route.video, liste: vraieListe })} target="_blank" rel="noopener"><Youtube />{t('ouvrirYT')}</a>
      <button type="button" class={['ta-bouton', vue && 'ta-bouton--vue']} aria-label={vue ? t('vueRetirer') : undefined} title={vue ? t('retirerCoche') : undefined} onclick={() => vues.marquer(route.video, !vue)}>{#if vue}<Icone nom="coche" />{t('vue')}{:else}{t('marquerVue')}{/if}</button>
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
{#if charge || voisines.length}
  <section class="ta-voisines">
    <div class="ta-etagere-tete"><h2>{t(playlist?.id.startsWith('UU') ? 'autresVideos' : 'memePlaylist')}</h2>{#if playlist}<a class="ta-lien ta-tout-lire" {...lien({ vue: 'chaine', login: route.login!, liste: playlist.id })}>{t('toutAfficher')}<Icone nom="droite" taille={16} /></a>{/if}</div>
    <div class="ta-grille ta-grille--lecture">
      {#if charge && !voisines.length}<Fantomes n={3} />
      {:else if s}{#each voisines as v (v.id)}<Carte vers={vers(v.id)} titre={v.titre} vignette={v.id} streamer={s} chaine={chaine!.yt?.titre ?? ''} haut={v.duree ? horloge(v.duree) : undefined} bas={quandVideo(v)} menu={menuCarte(v.id, vraieListe)} vue={vues.est(v.id)} />{/each}{/if}
    </div>
  </section>
{/if}
