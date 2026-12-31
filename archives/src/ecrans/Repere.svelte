<!-- La colonne Repère, à la place du chat : la logique est celle de Repère, les pièces sont celles de Twitch. -->
<script lang="ts">
  import { langue, languageName, t } from '@/lib/i18n';
  import { pieces } from '@/lib/snippet';
  import { thumbnailUrl } from '@/lib/youtube/urls';
  import type { Hit } from '@/lib/search/engine';
  import type { VideoMeta } from '@/lib/types';
  import { Panel, type Scope } from '@/entrypoints/sidepanel/panel.svelte';
  import { untrack } from 'svelte';
  import { colonne, fouillerPlusieurs } from '../page/colonne.svelte';
  import { horloge } from '../page/gestes';
  import { adresse } from '../page/route.svelte';
  import { ilYA } from '../page/textes';
  import Icone from './Icone.svelte';

  let { lecture }: { lecture: boolean } = $props();
  const panel = new Panel();
  let champ: HTMLInputElement;
  let corps: HTMLElement;

  // La demande venue d'un champ de la page : le mot est posé, et la lecture commence.
  $effect(() => {
    const d = colonne.demande;
    if (d) untrack(() => { panel.type(d.texte); champ.focus(); });
  });

  // Une nouvelle page alors qu'un mot est déjà écrit : il est cherché ici aussi.
  $effect(() => {
    if (panel.source && !panel.armed && !panel.blank && !panel.paused) untrack(() => panel.start());
  });

  const NOMS = { video: 'scopeVideo', playlist: 'scopePlaylist', channel: 'scopeChannel' } as const;
  /** Une vidéo présente dans deux playlists fouillées ensemble n'a qu'une ligne. */
  const groupes = $derived([...new Map(panel.groups.map((g) => [g.video.id, g])).values()]);
  const portees = $derived(panel.scopes.filter((s): s is Exclude<Scope, 'library'> => s !== 'library'));
  const portee = $derived(panel.source?.scope);
  const seule = $derived(portee === 'video');
  const avecIA = 'LanguageModel' in globalThis, avecTraduction = 'Translator' in globalThis;
  const reglages = $derived([
    ...(avecIA ? [{ nom: t('optMeaning'), aide: t('optMeaningHelp'), oui: panel.meaning, poser: (v: boolean) => panel.setMeaning(v) }] : []),
    { nom: t('optFuzzy'), aide: t('optFuzzyHelp'), oui: panel.settings.fuzzy, poser: (v: boolean) => panel.set('fuzzy', v), non: panel.meaning },
    { nom: t('optWhole'), aide: t('optWholeHelp'), oui: panel.settings.whole, poser: (v: boolean) => panel.set('whole', v) },
    ...(avecTraduction ? [{ nom: t('optTranslate'), aide: t('optTranslateHelp'), oui: panel.settings.translate, poser: (v: boolean) => panel.setTranslate(v) }] : []),
  ]);
  const total = $derived(panel.queued + panel.read + panel.empty + panel.failed);
  const occupe = $derived(panel.queued > 0 || panel.listing || panel.searching);
  const PANNE = { offline: 'errorOffline', blocked: 'errorBlocked', missing: 'errorMissing', format: 'errorFormat', retry: 'errorRetry' } as const;
  /** Une recherche groupée, lancée depuis une page d'archives. */
  const groupee = $derived(panel.source?.key.startsWith('ens:') ? colonne.fouille : undefined);
  const enVideos = $derived(!!groupee?.videos);
  /** Le tour est fini, et il n'y avait pas une vidéo : le dire, au lieu de laisser croire que rien n'a été cherché. */
  const rien = $derived(!!panel.source && !seule && !panel.listing && !panel.paused && !panel.failure && !panel.videos.length);
  const refaire = () => (groupee ? fouillerPlusieurs(groupee, panel.text) : panel.resume());
  const muette = $derived(seule && panel.empty > 0);
  const traduit = $derived(panel.translationState);

  /* Peu de passages par vidéo d'abord : la liste reste lisible, et rapide à dessiner. */
  const premiers = $derived(seule ? 100 : 4);
  let ouvertes = $state<Record<string, number>>({});
  let vues = $state(30);
  $effect(() => {
    void panel.text;
    void panel.source;
    ouvertes = {};
    vues = 30;
  });
  // Les flèches doivent atteindre un passage encore replié.
  $effect(() => {
    const hit = panel.hits[panel.selected];
    if (!hit) return;
    const g = groupes.findIndex((x) => x.video.id === hit.videoId);
    const n = groupes[g]!.result.hits.indexOf(hit);
    if (g >= vues) vues = g + 10;
    if (n >= (ouvertes[hit.videoId] ?? premiers)) ouvertes[hit.videoId] = n + 20;
  });
  $effect(() => {
    void panel.selected;
    requestAnimationFrame(() => corps?.querySelector('.ta-choisi')?.scrollIntoView({ block: 'nearest' }));
  });

  function touche(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') panel.step(1);
    else if (e.key === 'ArrowUp') panel.step(-1);
    else if (e.key === 'Enter') panel.enter();
    else if (e.key === 'Escape' && panel.text) panel.type('');
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  /** Ctrl + clic : la même vidéo au même moment, dans un autre onglet. */
  function aller(hit: Hit, e: MouseEvent) {
    if (e.ctrlKey || e.metaKey) {
      const o = colonne.origines.get(hit.videoId);
      open(adresse({ vue: 'lecture', login: o?.login ?? colonne.login, liste: o?.liste, video: hit.videoId, t: Math.max(0, Math.floor(hit.time - panel.settings.lead)) }), '_blank', 'noopener');
    } else void panel.go(hit);
  }
  let copie = $state.raw<Hit | undefined>();
  async function copier(hit: Hit) {
    await panel.copy(hit);
    copie = hit;
    setTimeout(() => copie === hit && (copie = undefined), 1500);
  }
  const quand = (v: VideoMeta) => (v.publishedAt ? `${ilYA(v.publishedAt)} · ` : '');
  const pas = (n: number) => { panel.step(n); panel.enter(); };
</script>

<aside class={['ta-rep', (lecture ? colonne.repliee : !colonne.ouverte) && 'ta-rep--repliee']} aria-label={t('repereNom')}>
  <header>
    <button type="button" class="ta-rond" aria-label={t(lecture ? 'reduire' : 'fermerRepere')} onclick={() => (lecture ? colonne.replier(true) : colonne.fermer())}><Icone nom={lecture ? 'replier' : 'croix'} /></button>
    <h2>Repère</h2>
  </header>

  <div class="ta-rep-haut">
    <p class="ta-rep-dit">{t('repereDit')}</p>
    {#if portees.length > 1 && (lecture || !groupee)}
      <div class="ta-rep-onglets" role="group" aria-label={t('scopes')}>
        {#each portees as s (s)}<button type="button" aria-pressed={portee === s} onclick={() => { colonne.origines.clear(); panel.choose(s); }}>{t(NOMS[s])}</button>{/each}
      </div>
    {:else if panel.source && !seule}{const ou = $derived(groupee?.titre ?? panel.source.title)}<p class="ta-rep-ou" title={ou}>{ou}</p>{/if}
    {#if groupee && colonne.prises.size}<p class="ta-rep-doux ta-rep-combien">{t(enVideos ? 'videosPage' : 'playlistsPage', { n: colonne.prises.size })}</p>{/if}
    <div class="ta-champ ta-champ--rep">
      <Icone nom="loupe" />
      <input bind:this={champ} type="search" value={panel.text} oninput={(e) => panel.type(e.currentTarget.value)} onkeydown={touche} placeholder={panel.meaning ? t('placeholderMeaning') : t('placeholderWord')} aria-label={panel.meaning ? t('placeholderMeaning') : t('placeholderWord')} autocomplete="off" spellcheck="false" />
      {#if panel.text}<button type="button" aria-label={t('clear')} onclick={() => { panel.type(''); champ.focus(); }}><Icone nom="croix" /></button>{/if}
    </div>
    <div class="ta-puces">
      {#each reglages as r (r.nom)}<button type="button" class="ta-puce" aria-pressed={r.oui} disabled={r.non} title={r.aide} onclick={() => r.poser(!r.oui)}>{r.nom}</button>{/each}
    </div>
    {#if panel.query.groups.length > 1 && !panel.meaning}
      <label class="ta-rep-ecart">{t('near')}<select value={panel.settings.near} onchange={(e) => panel.set('near', Number(e.currentTarget.value))}>{#each [10, 30, 60, 0] as s (s)}<option value={s}>{s ? t('nearSeconds', { s }) : t('nearAll')}</option>{/each}</select></label>
    {/if}
    {#if panel.meaning && !panel.blank}
      {#if panel.meaningState === 'busy'}<p class="ta-rep-doux" role="status">{panel.download === undefined ? t('meaningBusy') : t('downloading', { percent: Math.round(panel.download * 100) })}</p>
      {:else if panel.meaningState === 'download'}<p class="ta-rep-doux">{t('meaningDownload')} <button type="button" class="ta-lien" onclick={() => panel.think(true)}>{t('download')}</button></p>
      {:else if panel.meaningState === 'none'}<p class="ta-rep-doux">{t('meaningNoAi')}</p>{/if}
      {#if panel.expressions.length}<div class="ta-puces"><span>{t('alsoSearching')}</span>{#each panel.expressions as m (m)}<button type="button" class="ta-puce" title={t('refuse', { word: m })} onclick={() => panel.removeExpression(m)}>{m}<Icone nom="croix" taille={12} /></button>{/each}</div>{/if}
      {#if panel.relatedWords.length}<div class="ta-puces"><span>{t('relatedWords')}</span>{#each panel.relatedWords as m (m)}<button type="button" class="ta-puce" title={t('addWord', { word: m })} onclick={() => panel.addExpression(m)}>+ {m}</button>{/each}</div>{/if}
    {/if}
    {#if panel.variants.some((v) => !panel.refused.includes(v.text))}
      <div class="ta-puces"><span>{t('heardAs')}</span>{#each panel.variants.filter((v) => !panel.refused.includes(v.text)) as v (v.text)}<button type="button" class="ta-puce" title={t('refuse', { word: v.text })} onclick={() => panel.refuse(v.text)}>{v.text}<Icone nom="croix" taille={12} /></button>{/each}</div>
    {/if}
    {#if panel.settings.translate && !panel.blank && traduit}
      <p class="ta-rep-doux" role="status">
        {#if traduit.state === 'busy' && panel.download !== undefined}{t('downloading', { percent: Math.round(panel.download * 100) })}
        {:else if traduit.state === 'download'}{t('translateDownload', { lang: languageName(traduit.lang) })} <button type="button" class="ta-lien" onclick={() => panel.translate(true)}>{t('download')}</button>
        {:else if traduit.state === 'none'}{t('translateNone', { lang: languageName(traduit.lang) })}
        {:else if traduit.state === 'ready'}{t('translatedAs', { lang: languageName(traduit.lang) })}{langue() === 'fr' ? ' ' : ''}: <strong>{panel.translatedText(traduit.lang)}</strong>{/if}
      </p>
    {/if}
  </div>

  {#if !panel.blank}
    <div class="ta-rep-compte" role="status" aria-busy={occupe}>
      {#if panel.passages}<strong>{t('passages', { n: panel.passages })}</strong>{#if !seule}<span>{t('inVideos', { n: groupes.length })}</span>{/if}
      {:else if occupe}<span>{panel.read ? t('noResultYet') : t('searching')}</span>
      {:else if rien}<div><strong>{t('rienFouiller')}</strong><p>{t('rienTexte')} <button type="button" class="ta-lien" onclick={refaire}>{t('retry')}</button></p></div>
      {:else if panel.read}<div><strong>{t('noResult')}</strong><p>{t('noResultTips')}</p></div>{/if}
    </div>
  {/if}

  {#if !seule && panel.source}
    <div class="ta-rep-lecture">
      {#if panel.queued}
        <progress max={total} value={total - panel.queued} aria-label={t('readProgress', { done: total - panel.queued, total })}></progress>
        <span>{t('readProgress', { done: total - panel.queued, total })}</span><button type="button" class="ta-lien" onclick={() => panel.pause()}>{t('pause')}</button>
      {:else if panel.paused}
        <span>{t('readProgress', { done: panel.read + panel.empty, total: panel.read + panel.empty + panel.failed + panel.remaining })}</span><button type="button" class="ta-lien" onclick={() => panel.resume()}>{t('resume')}</button>
      {:else if panel.listing}<span>{t('listing', { n: panel.videos.length })}</span>
      {:else if total}
        <span>{t('readAll', { n: panel.read })}{panel.empty ? `, ${t('withoutCaptions', { n: panel.empty })}` : ''}{panel.failed ? `, ${t('failedCount', { n: panel.failed })}` : ''}</span>
        {#if panel.failed}<button type="button" class="ta-lien" onclick={() => panel.resume()}>{t('retry')}</button>{/if}
        {#if panel.armed && panel.remaining}<button type="button" class="ta-lien" onclick={() => panel.readMore()}>{t('readMore', { n: Math.min(500, panel.remaining) })}</button>{/if}
      {/if}
    </div>
  {/if}
  {#if groupee && !panel.blank && !panel.listing && !panel.paused && panel.videos.length}
    {#if colonne.ratees}<div class="ta-rep-lecture"><span>{t('listesCoupees', { n: colonne.ratees })}</span><button type="button" class="ta-lien" onclick={refaire}>{t('retry')}</button></div>{/if}
    {#if colonne.nouvelles}<div class="ta-rep-lecture"><span>{t(enVideos ? 'videosPlus' : 'playlistsPlus', { n: colonne.nouvelles })}</span><button type="button" class="ta-lien" onclick={refaire}>{t('chercherAussi')}</button></div>{/if}
  {/if}
  {#if panel.failure}
    <p class="ta-note" role="alert"><Icone nom="note" /><span>{t(PANNE[panel.failure])} {#if seule || (!panel.paused && !panel.failed)}<button type="button" class="ta-lien" onclick={() => panel.resume()}>{t('retry')}</button>{/if}</span></p>
  {/if}

  <div class="ta-rep-liste" bind:this={corps}>
    {#if muette}<p class="ta-rep-vide">{t('noCaptions')}<small>{t('noCaptionsHelp')}</small><button type="button" class="ta-bouton" onclick={() => panel.reread()}>{t('reload')}</button></p>
    {:else if panel.blank}
      {#if seule && panel.queued}<p class="ta-rep-vide">{t('readingCaptions')}</p>
      {:else if panel.suggestions.length}
        <h3 title={t('suggestionsHint')}>{t('suggestions')}</h3>
        <div class="ta-puces ta-puces--mots">{#each panel.suggestions as m (m.text)}<button type="button" class="ta-puce" onclick={() => panel.type(m.text)}>{m.text} <small>{m.count}</small></button>{/each}</div>
      {:else if panel.source && !panel.failure}<p class="ta-rep-vide">{t('ecrivez')}</p>{/if}
    {/if}
    {#each groupes.slice(0, vues) as { video, result } (video.id)}
      <section>
        {#if !seule}
          <button type="button" class="ta-rep-video" onclick={(e) => aller(result.hits[0]!, e)}>
            <img src={thumbnailUrl(video.id)} alt="" width="80" height="45" loading="lazy" /><span><b title={video.title}>{video.title}</b><small>{quand(video)}{t('passages', { n: result.passages })}</small></span>
          </button>
        {/if}
        <ol>
          {#each result.hits.slice(0, ouvertes[video.id] ?? premiers) as hit (`${hit.line}-${hit.time}`)}
            {const joue = $derived(panel.playing === hit)}
            <li class={{ 'ta-choisi': panel.hits[panel.selected] === hit, 'ta-joue': joue }}>
              <button type="button" class="ta-passage" aria-current={joue ? 'true' : undefined} onclick={(e) => aller(hit, e)} title={t('newTab')}>
                <time>{horloge(hit.time)}</time><span>{#each pieces(hit.text, hit.marks) as p, i (i)}{#if p.marked}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}</span>
              </button>
              <button type="button" class="ta-passage-copier" aria-label={copie === hit ? t('copied') : t('copyLink')} title={copie === hit ? t('copied') : t('copyLink')} onclick={() => copier(hit)}><Icone nom={copie === hit ? 'coche' : 'copier'} taille={16} /></button>
            </li>
          {/each}
        </ol>
        {#if result.hits.length > (ouvertes[video.id] ?? premiers)}<button type="button" class="ta-lien ta-rep-plus" onclick={() => (ouvertes[video.id] = (ouvertes[video.id] ?? premiers) + 100)}>{t('more', { n: Math.min(100, result.hits.length - (ouvertes[video.id] ?? premiers)) })}</button>{/if}
      </section>
    {/each}
    {#if groupes.length > vues}<button type="button" class="ta-bouton ta-rep-plus" onclick={() => (vues += 30)}>{t('moreVideos', { n: Math.min(30, groupes.length - vues) })}</button>{/if}
  </div>

  {#if panel.hits.length || panel.reel}
    <footer>
      {#if panel.reel}
        <button type="button" class="ta-bouton" onclick={() => panel.stopReel()}><Icone nom="arret" />{t('reelStop')}</button>
        <span>{t('reelNow', { i: panel.reel.index + 1, n: panel.reel.hits.length })}</span>
      {:else}<button type="button" class="ta-bouton ta-bouton--fort" onclick={() => panel.startReel()}><Icone nom="lire" />{t('reel')}</button>{/if}
      <button type="button" class="ta-rond ta-rond--plein" aria-label={t('previous')} title={t('previous')} onclick={() => (panel.reel ? panel.moveReel(-1) : pas(-1))}><Icone nom="haut" /></button>
      <button type="button" class="ta-rond ta-rond--plein" aria-label={t('next')} title={t('next')} onclick={() => (panel.reel ? panel.moveReel(1) : pas(1))}><Icone nom="bas" /></button>
    </footer>
  {/if}
</aside>
