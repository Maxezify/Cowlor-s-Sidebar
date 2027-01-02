<!-- Écran 2 : les archives d'un streamer, sur le modèle des Collections. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { kindOf } from '@/lib/youtube/errors';
  import { untrack } from 'svelte';
  import { fouillerChaine, fouillerListe, fouillerPlusieurs } from '../page/colonne.svelte';
  import { estToutes, quandVideo, recentes, type Playlist } from '../page/donnees';
  import type { Chaine, Panne } from '../page/etat.svelte';
  import { changerSource, enVue, lien, panne, reprendre, surYoutube } from '../page/gestes';
  import { chemin } from '../page/route.svelte';
  import { abrege, avancee, combien, nomListe } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Avancee from './Avancee.svelte';
  import Avatar from './Avatar.svelte';
  import CarteVideo from './CarteVideo.svelte';
  import Champ from './Champ.svelte';
  import Etagere from './Etagere.svelte';
  import Fantomes from './Fantomes.svelte';
  import Grille from './Grille.svelte';
  import Icone from './Icone.svelte';
  import Onglets from './Onglets.svelte';
  import SansLien from './SansLien.svelte';
  import Verifie from './Verifie.svelte';
  import Vide from './Vide.svelte';
  import Youtube from './Youtube.svelte';

  let { chaine, liste }: { chaine: Chaine; liste?: string } = $props();
  const s = $derived(chaine.streamer);
  const yt = $derived(chaine.yt);
  let mot = $state('');
  let precise = $state.raw<Playlist | undefined>();
  /** La même, déroulée jusqu'au bout par la grille : son compte de vidéos vues devient exact. */
  let deroulee = $state.raw<Playlist | undefined>();
  let cherchePrecise = $state(false);
  /** YouTube ne l'a pas rendue : ce n'est pas la même chose qu'une playlist disparue. */
  let muette = $state<Panne | undefined>();
  let essai = $state(0);
  /** Sa page Twitch ne cite que sa chaîne principale : une autre garde peut-être toutes ses rediffusions. */
  let autre = $state(false);
  let pour: string | undefined;
  const sansVod = $derived(!liste && chaine.etat === 'pret' && !!chaine.source?.partielle && !chaine.sources.some((x) => x.vod));
  /** Une playlist ouverte par son adresse, que l'onglet n'annonce pas, a quand même son nom dans le filtre. */
  const proposees = $derived([...chaine.annoncees, ...(precise && !chaine.annoncees.some((x) => x.id === precise!.id) ? [precise] : [])].filter((x) => !estToutes(x.id)));
  const entiere = $derived(precise ?? (liste ? undefined : chaine.toutes));
  $effect(() => {
    void [essai, chaine.relue];
    // La même, relue, prend la place de celle que l'on savait sans vider la page.
    if (pour !== liste || untrack(() => muette)) precise = undefined;
    pour = liste;
    cherchePrecise = false;
    muette = undefined;
    if (!liste || chaine.etat !== 'pret') return;
    let vivant = true;
    cherchePrecise = untrack(() => !precise);
    void untrack(() => chaine.trouver(liste!)).then((p) => { if (vivant) precise = p; }, (e) => { if (vivant) muette = kindOf(e); }).finally(() => { if (vivant) cherchePrecise = false; });
    return () => { vivant = false; };
  });
  /** Entrée avant que la page ne soit prête : la demande attend, au lieu de se perdre. */
  let demande = $state.raw<{ login: string; mot: string } | undefined>();
  const charge = $derived(chaine.etat === 'charge' || cherchePrecise);
  const attendue = $derived(charge && demande?.login === chaine.login ? demande.mot : '');
  const prononce = () => {
    demande = { login: chaine.login, mot: mot.trim() };
  };
  $effect(() => {
    if (!demande || charge) return;
    const { login, mot } = demande;
    untrack(() => { demande = undefined; if (mot && login === chaine.login) fouiller(mot); });
  });
  const fouiller = (mot: string) => {
    if (!yt) return;
    if (entiere) fouillerListe(chaine.login, entiere.id, nomListe(entiere), mot);
    // D'une chaîne principale, on ne fouille que ce que la page montre.
    else if (yt.partielle && chaine.annoncees.length === 1) fouillerListe(chaine.login, chaine.annoncees[0]!.id, nomListe(chaine.annoncees[0]!), mot);
    else if (yt.partielle) {
      const { login, annoncees, playlists } = chaine;
      const listes = annoncees.map((p) => ({ login, de: yt, playlist: playlists.find((x) => x.id === p.id) ?? p }));
      fouillerPlusieurs({ titre: yt.titre, playlists: () => listes }, mot);
    }
    else fouillerChaine(chaine.login, yt.id, yt.titre, mot);
  };
  const premiere = (p: Playlist) => ({ vue: 'lecture' as const, login: chaine.login, liste: p.id, video: p.videos[0]!.id });
  const TOUTES = 'UU';
  const choisirListe = (id: string) => {
    chemin.aller({ vue: 'chaine', login: chaine.login, liste: id === TOUTES ? `UU${yt!.id.slice(2)}` : id || undefined });
  };
  const twitch = (suite: string) => `https://www.twitch.tv/${chaine.login}${suite}`;
</script>

{#snippet carte(p: Playlist, v: Playlist['videos'][number])}
  <CarteVideo streamer={s!} chaine={yt!.titre} video={v} liste={p.id} bas={quandVideo(v)} />
{/snippet}

{#snippet quand(p: Playlist)}
  {const jour = $derived(p.quand ? t(p.id.startsWith('UU') ? 'derniereTete' : 'majTete', { quand: p.quand() }) : '')}
  <!-- Le nombre de vidéos est déjà à côté du titre dès qu'une est vue. -->
  <p>{[jour, avancee(p, vues.combien(p.videos)) ? '' : combien(p)].filter(Boolean).join(' · ')}</p>
{/snippet}

{#snippet tout(tete: Playlist)}
  {const p = $derived(deroulee?.id === tete.id ? deroulee : tete)}
  <div class="ta-etagere-tete">
    <h2>{nomListe(p)}</h2><Avancee playlist={p} /><a class="ta-lien ta-tout-lire" {...lien(premiere(p))}><Icone nom="lire" taille={14} />{t('toutLire')}</a>
    {@render quand(p)}
  </div>
  <Grille playlist={tete} de={yt!} {carte} bind:allongee={deroulee} />
{/snippet}

{#if chaine.etat === 'inconnu'}
  <Vide titre={t('chaineInconnue')} />
{:else}
  <header class="ta-entete">
    {#if s}
      <a href={twitch('')} aria-label={t('pageTwitch', { nom: s.nom })}><Avatar src={s.avatar} nom={s.nom} taille={64} /></a>
      <div class="ta-entete-texte">
        <h1><a href={twitch('')}>{s.nom}</a>{#if s.partenaire}<Verifie taille={20} />{/if}</h1>
        {#if s.followers !== undefined}<p>{t('followers', { n: abrege(s.followers) })}</p>{/if}
      </div>
      <div class="ta-entete-gestes">
        {#if yt?.id}<a class="ta-bouton" href={surYoutube({ chaine: yt.id })} target="_blank" rel="noopener"><Youtube />{yt.titre || 'YouTube'}</a>{/if}
        <a class="ta-bouton" href={twitch('')}>{t(chaine.enLive ? 'regarderLive' : 'voirChaine')}</a>
      </div>
    {:else}<span class="ta-fantome-rond"></span>{/if}
  </header>
  <div class="ta-onglets-place ta-onglets-place--chaine">
    <Onglets nom={t('navChaine')} onglets={[
      { nom: t('navAccueil'), href: twitch('/home') }, { nom: t('navBio'), href: twitch('/about') }, { nom: t('navClips'), href: twitch('/clips') }, { nom: t('navVideos'), href: twitch('/videos') },
      { nom: t('archives'), ...lien({ vue: 'chaine', login: chaine.login }), clic: lien({ vue: 'chaine', login: chaine.login }).onclick, actif: true },
      { nom: t('navProgramme'), href: twitch('/schedule') }, { nom: t('navChat'), href: twitch('/chat'), dehors: true },
    ]} />
  </div>

  {#if chaine.etat === 'sansSource'}
    {#if s}<SansLien {chaine} />{/if}
  {:else if chaine.etat === 'panne'}
    <Vide titre={t('illisibles')} texte={panne(chaine.panne ?? 'retry')}><button type="button" class="ta-bouton" onclick={() => chaine.ouvrir()}>{t('retry')}</button></Vide>
  {:else}
    <div class="ta-barre ta-barre--chaine">
      {#if chaine.annoncees.length || chaine.etat === 'charge'}<label class="ta-tri">{t('filtrerPar')}
        <span class="ta-liste"><select value={liste && estToutes(liste) ? TOUTES : (liste ?? '')} onchange={(e) => choisirListe(e.currentTarget.value)}><option value="">{t('playlists')}</option>{#each proposees as p (p.id)}<option value={p.id}>{nomListe(p)}</option>{/each}{#if yt?.id && !yt.partielle}<option value={TOUTES}>{t('toutesVideos')}</option>{/if}</select><Icone nom="chevron" /></span>
      </label>{/if}
      <Champ bind:valeur={mot} texte={t(precise && !estToutes(precise.id) ? 'champListe' : 'champChaine')} large={320} entree={prononce} />
      {#if chaine.sources.length > 1}
        <label class="ta-tri">{t('chaineYoutube')}
          <span class="ta-liste"><select value={chaine.source?.id} onchange={(e) => changerSource(chaine, e.currentTarget.value)}>{#each chaine.sources as x, i (x.id)}<option value={x.id}>{x.titre || t(x.genre === 'playlist' ? 'playlistNo' : 'chaineNo', { i: i + 1 })}</option>{/each}</select><Icone nom="chevron" /></span>
        </label>
      {/if}
    </div>

    {#if attendue}<p class="ta-aide" role="status">{t('attendue', { mot: attendue })}</p>{/if}
    {#if sansVod && !autre}
      <p class="ta-note"><Icone nom="note" /><span>{t('sansVod')} <button type="button" class="ta-lien" onclick={() => (autre = true)}>{t('chercherVod')}</button></span></p>
    {:else if sansVod}
      <SansLien {chaine} autre />
    {/if}

    {#if liste}
      {#if precise}{@render tout(precise)}
      {:else if cherchePrecise || chaine.etat === 'charge'}
        <div class="ta-grille"><Fantomes n={6} /></div>
      {:else if muette && muette !== 'missing'}
        <Vide titre={t('illisibles')} texte={panne(muette)}><button type="button" class="ta-bouton" onclick={() => essai++}>{t('retry')}</button></Vide>
      {:else}
        <Vide titre={t('listePartie')} texte={panne('missing')}><a class="ta-bouton" {...lien({ vue: 'chaine', login: chaine.login })}>{t('autresPlaylists')}</a></Vide>
      {/if}
    {:else}
      {#if chaine.toutes}{@render tout(chaine.toutes)}{/if}
      {#each chaine.playlists as p (p.id)}
        <section class="ta-rayon">
          <div class="ta-etagere-tete">
            <h2><a {...lien({ vue: 'chaine', login: chaine.login, liste: p.id })}>{nomListe(p)}</a></h2><Avancee playlist={p} />
            <a class="ta-lien ta-tout-lire" {...lien(premiere(p))}><Icone nom="lire" taille={14} />{t('toutLire')}</a>
            {@render quand(p)}
          </div>
          <Etagere nom={nomListe(p)}>{#each recentes(p.videos).slice(0, 30) as v (v.id)}{@render carte(p, v)}{/each}</Etagere>
        </section>
      {/each}
      {#if chaine.ratees.length && !chaine.occupe && (chaine.arret || !chaine.reste)}
        <p class="ta-note" role="status"><Icone nom="note" /><span>{t('ratees', { n: chaine.ratees.length })} {panne(chaine.panne ?? 'retry')} <button type="button" class="ta-lien" onclick={() => chaine.reprendre()}>{t('retry')}</button></span></p>
      {:else if chaine.etat === 'charge' || chaine.reste || chaine.occupe}
        <section class="ta-rayon" aria-hidden="true"><div class="ta-etagere-tete ta-fantome-tete"><span></span><i></i></div><div class="ta-piste"><Fantomes n={4} /></div></section>
        {#if chaine.etat === 'pret'}<div class="ta-sonde" {@attach enVue(() => void chaine.suite(4))}></div>{/if}
      {:else if !chaine.playlists.length && !chaine.toutes}
        <Vide titre={t('sansArchive')} texte={chaine.panne ? panne(chaine.panne) : t('sansLongue')}><button type="button" class="ta-bouton" onclick={() => reprendre(chaine)}>{t('retry')}</button></Vide>
      {/if}
    {/if}
  {/if}
{/if}
