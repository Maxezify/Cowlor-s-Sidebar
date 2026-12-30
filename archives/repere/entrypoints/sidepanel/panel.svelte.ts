import * as ai from '@/lib/ai';
import { captionLanguage, ownLanguage, t, uiLang } from '@/lib/i18n';
import { connect, type Remote } from '@/lib/search/remote';
import type { Hit } from '@/lib/search/engine';
import type { Variant } from '@/lib/search/fuzzy';
import type { Keyword } from '@/lib/search/keywords';
import { isEmpty, parseQuery, type Query, type Term } from '@/lib/search/query';
import type { Entry } from '@/lib/search/book';
import type { Progress, VideoResult } from '@/lib/search/session';
import { DEFAULTS, loadSettings, onSettings, saveSettings, type Settings } from '@/lib/settings';
import { momentText, toCsv, toMarkdown } from '@/lib/share';
import { buildTimeline } from '@/lib/timeline';
import type { PageContext, Transcript, VideoMeta } from '@/lib/types';
import { checkFollows, markSeen } from '@/lib/watch';
import { isStopword } from '@/lib/text/stopwords';
import { normalize } from '@/lib/text/normalize';
import { kindOf, type FailureKind } from '@/lib/youtube/errors';
import { listVideos, type Listable } from '@/lib/youtube/listing';
import { Pool } from '@/lib/youtube/pool';
import { watchUrl } from '@/lib/youtube/urls';
import IndexWorker from './index.worker?worker';
import { Duel, type Channel } from './side.svelte';
import { YoutubeTab } from './tab.svelte';

export type Scope = 'video' | 'playlist' | 'channel' | 'library';
export type Sort = 'order' | 'mentions' | 'score';
export type DateFilter = 'all' | 'month' | 'year' | 'three';
export type LengthFilter = 'all' | 'short' | 'medium' | 'long';

export interface Source {
  scope: Scope;
  /** Identifiant de la vidéo, de la playlist ou de la chaîne. */
  key: string;
  title: string;
}

export interface Group {
  video: VideoMeta;
  result: VideoResult;
}

/** Nombre de vidéos lues d'un coup, avant de demander s'il faut continuer. */
const STEP = 500;
const REEL_BEFORE = 5;
const REEL_AFTER = 8;
const DAY = 86_400_000;
const DATE_SPAN: Record<DateFilter, number> = { all: Infinity, month: 31 * DAY, year: 366 * DAY, three: 1096 * DAY };

type State = 'queued' | 'read' | 'empty' | 'failed';
type AiState = 'idle' | 'busy' | 'ready' | 'download' | 'none';

export class Panel {
  settings = $state<Settings>({ ...DEFAULTS });
  readonly tab = new YoutubeTab(
    (page) => this.arrive(page),
    (event) => this.advanceReel(event),
  );

  /* Ce que l'on fouille */
  source = $state.raw<Source | undefined>();
  videos = $state.raw<VideoMeta[]>([]);
  listing = $state(false);
  failure = $state<FailureKind | undefined>();
  read = $state(0);
  empty = $state(0);
  failed = $state(0);
  queued = $state(0);
  /** Vidéos qui passent les filtres mais attendent un accord pour être lues. */
  remaining = $state(0);
  paused = $state(false);
  armed = $state(false);
  dates = $state<DateFilter>('all');
  length = $state<LengthFilter>('all');
  /** Langue choisie pour la vidéo affichée, prioritaire sur le réglage. */
  captions = $state('');

  /** Langue réellement entendue, quand celle demandée n'existe pas. */
  heard = $state('');

  /* La recherche */
  text = $state('');
  meaning = $state(false);
  results = $state.raw(new Map<string, VideoResult>());
  variants = $state.raw<Variant[]>([]);
  refused = $state.raw<string[]>([]);
  searching = $state(false);
  suggestions = $state.raw<Keyword[]>([]);
  selected = $state(-1);
  sort = $state<Sort>('order');
  period = $state.raw<{ from: number; to: number; label: string } | undefined>();

  /* IA de Chrome */
  expressions = $state.raw<string[]>([]);
  relatedWords = $state.raw<string[]>([]);
  meaningState = $state<AiState>('idle');
  translations = $state.raw<Record<string, Term[][]>>({});
  translationState = $state<{ lang: string; state: AiState } | undefined>();
  download = $state<number | undefined>();

  /** `who` : à qui appartient chaque passage, dans un face-à-face. */
  reel = $state.raw<{ hits: Hit[]; index: number; who?: string[] } | undefined>();
  checkingFollows = $state(false);

  readonly index: Remote;
  private readonly states = new Map<string, State>();
  private limit = STEP;
  /** La liste des vidéos n'a pas pu être lue jusqu'au bout. */
  private unlisted = false;
  private work = new AbortController();
  private pool?: Pool<VideoMeta, Transcript>;
  private run = 0;
  private thinking = new AbortController();
  private arrivingAt?: string;
  /** Passage demandé dans une vidéo qui s'ouvre : il ne doit pas être sauté. */
  private promised?: { videoId: string; at: number };
  private languages: string[] = [];

  readonly query: Query = $derived(parseQuery(this.text));
  readonly blank = $derived(isEmpty(this.query));
  /** Les mots qui portent le sujet : « dans » ou « une » trouveraient tout. */
  private readonly keyTerms: Term[] = $derived.by(() => {
    const terms = this.query.groups.flat();
    const strong = terms.filter((term) => term.kind === 'exact' || !isStopword(normalize(term.text)));
    return strong.length ? strong : terms;
  });
  /** Ce qui est réellement cherché : en mode « par sens », les mots et leurs voisins. */
  private readonly asked: Query = $derived(
    this.meaning && !this.blank
      ? {
          groups: [
            [
              { text: this.text.trim(), kind: 'exact', open: true },
              ...this.keyTerms,
              ...this.expressions.map((text): Term => ({ text, kind: text.includes(' ') ? 'exact' : 'word' })),
            ],
          ],
          excluded: this.query.excluded,
        }
      : this.query,
  );

  readonly groups: Group[] = $derived.by(() => {
    const out: Group[] = [];
    for (const video of this.videos) {
      const result = this.results.get(video.id);
      if (result && this.passes(video) && this.inPeriod(video)) out.push({ video, result });
    }
    if (this.sort === 'mentions') out.sort((a, b) => b.result.mentions - a.result.mentions);
    if (this.sort === 'score') {
      out.sort((a, b) => b.result.score - a.result.score || b.result.mentions - a.result.mentions);
      return out.map((g) => ({ ...g, result: { ...g.result, hits: g.result.hits.toSorted((a, b) => b.score - a.score || a.time - b.time) } }));
    }
    return out;
  });
  readonly hits: Hit[] = $derived(this.groups.flatMap((g) => g.result.hits));
  readonly passages = $derived(this.groups.reduce((n, g) => n + g.result.passages, 0));
  readonly byId = $derived(new Map(this.videos.map((v) => [v.id, v])));
  readonly timeline = $derived.by(() => {
    if (this.blank || !this.source || this.source.scope === 'video') return undefined;
    const read = this.videos.filter((v) => this.states.get(v.id) === 'read' && this.passes(v));
    const mentions = new Map([...this.results].map(([id, r]) => [id, r.mentions]));
    return this.read >= 0 && mentions.size ? buildTimeline(read, mentions) : undefined;
  });
  /** Passage en cours d'écoute, pour le mettre en évidence dans la liste. */
  readonly playing = $derived.by(() => {
    const { page, time } = this.tab;
    if (page.kind !== 'watch') return undefined;
    const hits = this.results.get(page.video.id)?.hits ?? [];
    return hits.findLast((h) => time >= h.time - 1 && time <= h.until + 4);
  });

  readonly scopes = $derived.by((): Scope[] => {
    const { page } = this.tab;
    const current = this.source?.scope;
    const out: Scope[] = [];
    if (page.kind === 'watch') out.push('video');
    if (page.kind === 'playlist' || (page.kind === 'watch' && page.listId) || current === 'playlist') out.push('playlist');
    if (page.kind === 'channel' || (page.kind === 'watch' && page.video.channelId) || current === 'channel') out.push('channel');
    out.push('library');
    return out;
  });

  /** La page montre une autre playlist ou chaîne que celle que l'on fouille. */
  readonly elsewhere = $derived.by(() => {
    const scope = this.source?.scope;
    if (scope !== 'playlist' && scope !== 'channel') return undefined;
    const here = this.sourceFor(scope, this.tab.page);
    const same = here && [this.source!.key, this.aliasKey].includes(here.key);
    // Une chaîne a deux adresses : la sienne et son identifiant.
    return here && !same && here.title !== this.source!.title ? here : undefined;
  });
  /** Adresse d'une chaîne dont l'identifiant a été retrouvé ensuite. */
  private aliasKey = $state('');

  readonly follow = $derived(
    this.settings.follows.find((f) => f.channelId === this.source?.key && f.query === this.text.trim()),
  );

  constructor() {
    const worker = new IndexWorker();
    this.index = connect(worker, (p) => this.receive(p));
    // La langue choisie doit être connue avant la première lecture.
    void loadSettings().then((s) => {
      this.settings = s;
      this.tab.start();
    });
    onSettings((patch) => Object.assign(this.settings, patch));

    // Toute modification de la demande relance la recherche.
    $effect(() => {
      const request = {
        query: $state.snapshot(this.asked) as Query,
        options: {
          whole: this.settings.whole,
          near: this.settings.near || Infinity,
          dense: this.meaning,
        },
        fuzzy: this.settings.fuzzy && !this.meaning,
        refused: this.refused,
        translations: this.settings.translate ? this.translations : {},
      };
      if (!this.source || isEmpty(request.query)) {
        this.run++;
        this.results = new Map();
        this.variants = [];
        this.searching = false;
        return;
      }
      this.searching = true;
      void this.index.search({ run: ++this.run, ...request });
    });

    // Repères sur la barre de lecture.
    $effect(() => {
      const { page, status } = this.tab;
      if (status !== 'ready' || page.kind !== 'watch') return;
      this.tab.tell('marks', { times: this.results.get(page.video.id)?.hits.map((h) => h.time) ?? [] });
    });
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    (this.settings as Settings)[key] = value;
    void saveSettings({ [key]: $state.snapshot(value) });
  }

  private passes(video: VideoMeta): boolean {
    if (this.source?.scope === 'video') return true;
    const span = DATE_SPAN[this.dates];
    if (span !== Infinity && video.publishedAt !== undefined && Date.now() - video.publishedAt > span) return false;
    if (this.length === 'all' || video.duration === undefined) return true;
    if (this.length === 'short') return video.duration < 600;
    return this.length === 'long' ? video.duration > 3600 : video.duration >= 600 && video.duration <= 3600;
  }

  private inPeriod(video: VideoMeta): boolean {
    const p = this.period;
    return !p || (video.publishedAt !== undefined && video.publishedAt >= p.from && video.publishedAt < p.to);
  }

  private sourceFor(scope: Scope, page: PageContext): Source | undefined {
    if (scope === 'library') return { scope, key: 'library', title: t('scopeLibrary') };
    if (page.kind === 'watch') {
      const { video, listId } = page;
      if (scope === 'video') return { scope, key: video.id, title: video.title };
      if (scope === 'playlist' && listId) return { scope, key: listId, title: t('scopePlaylist') };
      if (scope === 'channel' && video.channelId) return { scope, key: video.channelId, title: video.channel ?? t('scopeChannel') };
    }
    if (page.kind === 'playlist' && scope === 'playlist') return { scope, key: page.listId, title: page.title };
    if (page.kind === 'channel' && scope === 'channel') return { scope, key: page.url, title: page.title };
    return undefined;
  }

  /* Navigation */

  private arrive(page: PageContext): void {
    if (page.kind === 'watch' && this.arrivingAt === page.video.id) {
      this.arrivingAt = undefined;
      this.playReel();
      if (this.reel?.who) return;
    }
    if (page.kind === 'watch' && this.promised?.videoId === page.video.id) this.tab.tell('allow', { at: this.promised.at });
    this.promised = undefined;
    const scope = this.source?.scope;
    if (scope === 'library' || this.staysWith(page)) return;
    const next: Scope | undefined = page.kind === 'watch' ? 'video' : page.kind === 'other' ? undefined : page.kind;
    const source = next && this.sourceFor(next, page);
    if (!source) {
      if (scope) this.close();
      return;
    }
    if (source.key !== this.source?.key) this.open(source, next === 'video');
  }

  /**
   * On suit l'utilisateur de page en page, sauf si la nouvelle page fait encore
   * partie de la fouille : la même liste, ou un résultat ouvert depuis Repère.
   */
  private staysWith(page: PageContext): boolean {
    const { source } = this;
    if (source?.scope !== 'playlist' && source?.scope !== 'channel') return false;
    if (page.kind === 'watch') return this.opened.has(page.video.id) || (source.scope === 'playlist' && page.listId === source.key);
    const here = this.sourceFor(source.scope, page);
    return here !== undefined && [source.key, this.aliasKey].includes(here.key);
  }
  /** Vidéo de départ, et celles ouvertes en cliquant sur un résultat. */
  private readonly opened = new Set<string>();

  /** Changement demandé par l'utilisateur : la lecture peut démarrer. */
  choose(scope: Scope): void {
    const source = this.sourceFor(scope, this.tab.page);
    if (source && source.key !== this.source?.key) this.open(source, !this.blank);
  }

  switchHere(): void {
    if (this.elsewhere) this.open(this.elsewhere, !this.blank);
  }

  private close(): void {
    this.work.abort();
    this.work = new AbortController();
    this.pool = undefined;
    this.states.clear();
    this.limit = STEP;
    this.source = undefined;
    this.videos = [];
    this.results = new Map();
    this.suggestions = [];
    this.relatedWords = [];
    this.languages = [];
    this.heard = '';
    this.period = undefined;
    this.failure = undefined;
    this.listing = this.unlisted = this.paused = this.armed = false;
    this.selected = -1;
    this.captions = '';
    this.aliasKey = '';
    this.opened.clear();
    this.dates = 'all';
    this.length = 'all';
    this.count();
    void this.index.reset();
  }

  private open(source: Source, armed: boolean, captions = ''): void {
    this.close();
    this.captions = captions;
    this.source = source;
    // Chercher dans la chaîne depuis une vidéo : cette vidéo fait partie de la fouille.
    if (this.tab.page.kind === 'watch') this.opened.add(this.tab.page.video.id);
    this.armed = armed || source.scope === 'video';
    this.sort = this.meaning ? 'score' : 'order';
    if (source.scope === 'video') {
      const { page } = this.tab;
      if (page.kind === 'watch') this.videos = [page.video];
      void this.schedule();
    } else if (source.scope === 'library') {
      void this.openLibrary();
    } else {
      void this.list(source);
    }
  }

  private async openLibrary(): Promise<void> {
    const { signal } = this.work;
    this.listing = true;
    const videos = await this.index.openLibrary();
    if (signal.aborted) return;
    for (const v of videos) this.states.set(v.id, 'read');
    this.videos = videos;
    this.listing = false;
    this.count();
    void this.learn();
  }

  private async list(source: Source): Promise<void> {
    const { signal } = this.work;
    this.listing = this.unlisted = true;
    // Une chaîne ouverte par son adresse garde aussi ce nom-là.
    if (source.scope === 'channel' && !source.key.startsWith('UC')) this.aliasKey = source.key;
    try {
      for await (const step of listVideos({ ...source, scope: source.scope as Listable['scope'] }, this.tab.call.bind(this.tab), uiLang, signal)) {
        if (signal.aborted) return;
        this.source = { scope: source.scope, key: step.key, title: step.title };
        this.videos = step.videos;
        if (source.scope === 'channel') this.remember({ key: step.key, title: step.title });
        void this.schedule();
      }
      this.unlisted = false;
    } catch (e) {
      if (signal.aborted) return;
      this.failure = kindOf(e);
    }
    if (!signal.aborted) {
      this.listing = false;
      void this.schedule();
    }
  }

  /** Dernières chaînes fouillées, proposées pour le face-à-face. */
  remember(channel: Channel): void {
    const { recent } = this.settings;
    if (recent[0]?.key === channel.key && recent[0].title === channel.title) return;
    this.set('recent', [channel, ...$state.snapshot(recent).filter((c) => c.key !== channel.key)].slice(0, 8));
  }

  /* Lecture des sous-titres */

  private count(): void {
    const n = { queued: 0, read: 0, empty: 0, failed: 0 };
    for (const state of this.states.values()) n[state]++;
    Object.assign(this, n);
    this.remaining = this.videos.reduce((sum, v) => sum + (!this.states.has(v.id) && this.passes(v) ? 1 : 0), 0);
  }

  get lang(): string {
    return this.captions || captionLanguage(this.settings);
  }

  private async schedule(): Promise<void> {
    if (!this.armed || this.paused || this.source?.scope === 'library') return this.count();
    const { signal } = this.work;
    const next: VideoMeta[] = [];
    for (const video of this.videos) {
      if (this.states.size >= this.limit) break;
      if (this.states.has(video.id) || !this.passes(video)) continue;
      this.states.set(video.id, 'queued');
      next.push(video);
    }
    this.count();
    if (!next.length) return;
    const { lang } = this;
    // Par paquets, pour afficher aussitôt ce qui est déjà en mémoire.
    for (let i = 0; i < next.length; i += 100) {
      const part = next.slice(i, i + 100);
      const known = await this.index.open(part, lang);
      if (signal.aborted) return;
      const missing = part.filter((v) => {
        const lines = known[v.id];
        if (lines === undefined) return true;
        this.states.set(v.id, lines ? 'read' : 'empty');
        return false;
      });
      this.count();
      if (missing.length) this.reader().add(missing);
      else if (!this.queued) void this.learn();
    }
  }

  private reader(): Pool<VideoMeta, Transcript> {
    if (this.pool) return this.pool;
    const { signal } = this.work;
    const { lang } = this;
    let refresh = 0;
    // Compter à chaque réponse coûterait cher sur une grande chaîne.
    const soon = () => {
      refresh ||= window.setTimeout(() => {
        refresh = 0;
        if (!signal.aborted) this.count();
      }, 80);
    };
    this.pool = new Pool<VideoMeta, Transcript>({
      signal,
      run: (video, s) => this.tab.call('transcript', { videoId: video.id, lang }, s),
      onDone: (video, transcript) => {
        this.states.set(video.id, transcript.texts.length ? 'read' : 'empty');
        if (this.failure === 'format') this.failure = undefined;
        void this.index.add(video, transcript);
        soon();
      },
      onFailed: (video, error) => {
        this.states.set(video.id, 'failed');
        // Une vidéo étrange ne dit rien des autres ; si aucune ne passe, le format a changé.
        const alone = this.source?.scope === 'video';
        if (alone || (kindOf(error) === 'format' && ![...this.states.values()].includes('read'))) this.failure = kindOf(error);
        soon();
      },
      onIdle: (end, reason) => {
        if (end === 'aborted') return;
        this.pool = undefined;
        if (end === 'blocked') {
          // Page fermée ou réseau coupé : inutile d'accuser YouTube.
          this.failure = reason === 'offline' ? 'offline' : 'blocked';
          this.paused = true;
          this.forget('queued');
        }
        this.count();
        void this.learn();
      },
    });
    return this.pool;
  }

  private forget(which: State): void {
    for (const [id, state] of this.states) if (state === which) this.states.delete(id);
  }

  /** Une fois les vidéos lues, on peut proposer des mots et traduire la demande. */
  private async learn(): Promise<void> {
    const { signal } = this.work;
    const [suggestions, languages] = await Promise.all([this.index.suggest(), this.index.languages()]);
    if (signal.aborted) return;
    this.suggestions = suggestions;
    this.languages = languages;
    this.heard = languages[0] ?? '';
    if (this.settings.translate) void this.translate(false);
    if (this.meaning) void this.think(false);
  }

  start(): void {
    this.armed = true;
    void this.schedule();
  }

  pause(): void {
    this.paused = true;
    // Un nouveau signal arrête la lecture sans oublier ce qui est déjà lu.
    this.pool = undefined;
    this.work.abort();
    this.work = new AbortController();
    this.listing = false;
    this.forget('queued');
    this.count();
  }

  resume(): void {
    this.paused = false;
    this.armed = true;
    this.failure = undefined;
    this.forget('failed');
    if (this.unlisted && this.source) {
      void this.list(this.source);
    } else if (!this.videos.length && this.source) {
      this.open(this.source, true);
    } else {
      void this.schedule();
    }
  }

  readMore(): void {
    this.limit = this.states.size + STEP;
    this.paused = false;
    void this.schedule();
  }

  filter(dates: DateFilter, length: LengthFilter): void {
    this.dates = dates;
    this.length = length;
    void this.schedule();
  }

  setCaptions(lang: string): void {
    if (this.source) this.open(this.source, true, lang);
  }

  /** Redemande à YouTube les sous-titres de la vidéo affichée. */
  async reread(): Promise<void> {
    const { source, captions } = this;
    if (source?.scope !== 'video') return;
    await this.index.drop(source.key, this.lang);
    this.open(source, true, captions);
  }

  setDefaultCaptions(lang: string): void {
    this.set('captions', lang);
    if (this.source && this.source.scope !== 'library') this.open(this.source, this.armed);
  }

  /* Recherche */

  type(text: string): void {
    this.text = text;
    this.selected = -1;
    this.refused = [];
    this.expressions = [];
    this.relatedWords = [];
    this.translations = {};
    this.period = undefined;
    this.reel = undefined;
    this.thinking.abort();
    this.thinking = new AbortController();
    if (this.meaningState !== 'idle') this.meaningState = 'idle';
    this.translationState = undefined;
    if (this.blank) return;
    if (!this.armed) this.start();
    clearTimeout(this.typing);
    this.typing = window.setTimeout(() => {
      if (this.settings.translate) void this.translate(false);
      if (this.meaning) void this.think(false);
    }, 500);
  }
  private typing = 0;

  private receive(progress: Progress): void {
    if (progress.run !== this.run) return;
    if (progress.first || progress.results.length) {
      const results = progress.first ? new Map<string, VideoResult>() : new Map(this.results);
      for (const result of progress.results) results.set(result.videoId, result);
      this.results = results;
    }
    this.variants = progress.variants;
    this.searching = !progress.done;
  }

  refuse(word: string): void {
    this.refused = [...this.refused, word];
  }

  /* Recherche par sens */

  setMeaning(on: boolean): void {
    this.meaning = on;
    this.sort = on ? 'score' : 'order';
    this.expressions = [];
    this.relatedWords = [];
    this.meaningState = 'idle';
    if (on && !this.blank) void this.think(false);
  }

  removeExpression(text: string): void {
    this.expressions = this.expressions.filter((e) => e !== text);
  }

  addExpression(text: string): void {
    if (!this.expressions.includes(text)) this.expressions = [...this.expressions, text];
    this.relatedWords = this.relatedWords.filter((w) => w !== text);
  }

  /** `asked` : l'utilisateur vient d'accepter le téléchargement du modèle. */
  async think(asked: boolean): Promise<void> {
    const topic = this.text.trim();
    if (!topic || this.meaningState === 'busy') return;
    const { signal } = this.thinking;
    const heard = this.languages[0] ?? this.lang;
    const own = ownLanguage();
    const readiness = await ai.meaningReadiness(own, heard);
    if (signal.aborted) return;
    if (readiness === 'none') {
      this.meaningState = 'none';
      const words = await this.index.related(this.keyTerms.map((term) => term.text));
      if (!signal.aborted) this.relatedWords = words.map((w) => w.text);
      return;
    }
    if (readiness === 'download' && !asked) {
      this.meaningState = 'download';
      return;
    }
    this.meaningState = 'busy';
    try {
      this.expressions = await ai.expressionsFor(topic, own, heard, { signal, onDownload: (p) => (this.download = p) });
      this.meaningState = 'ready';
    } catch {
      if (!signal.aborted) this.meaningState = 'none';
    } finally {
      this.download = undefined;
    }
  }

  /* Recherche traduite */

  setTranslate(on: boolean): void {
    this.set('translate', on);
    this.translations = {};
    this.translationState = undefined;
    if (on) void this.translate(false);
  }

  async translate(asked: boolean): Promise<void> {
    if (this.blank) return;
    const { signal } = this.thinking;
    const own = ownLanguage();
    const terms = this.query.groups.flat();
    for (const lang of this.languages.filter((l) => l !== own).slice(0, 3)) {
      if (this.translations[lang]) continue;
      const readiness = await ai.translatorReadiness(own, lang);
      if (signal.aborted) return;
      if (readiness === 'none' || (readiness === 'download' && !asked)) {
        this.translationState = { lang, state: readiness };
        continue;
      }
      this.translationState = { lang, state: 'busy' };
      try {
        const translated = await ai.translateAll(terms.map((term) => term.text), own, lang, {
          signal,
          onDownload: (p) => (this.download = p),
        });
        let next = 0;
        const groups = this.query.groups.map((group) =>
          group.map((): Term => {
            const text = translated[next++]!;
            return { text, kind: /\s/.test(text) ? 'exact' : 'word' };
          }),
        );
        this.translations = { ...this.translations, [lang]: groups };
        this.translationState = { lang, state: 'ready' };
      } catch {
        if (signal.aborted) return;
        this.translationState = { lang, state: 'none' };
      } finally {
        this.download = undefined;
      }
    }
  }

  translatedText(lang: string): string {
    return (this.translations[lang] ?? []).map((g) => g.map((term) => term.text).join(' | ')).join(' ');
  }

  /* Passages */

  go(hit: Hit, newTab = false): Promise<void> {
    this.selected = this.hits.indexOf(hit);
    return this.goTo(hit.videoId, hit.time, newTab);
  }

  async goTo(videoId: string, at: number, newTab = false): Promise<void> {
    this.reel = undefined;
    const time = Math.max(0, at - this.settings.lead);
    const { page } = this.tab;
    const list = this.source?.scope === 'playlist' ? this.source.key : undefined;
    this.opened.add(videoId);
    if (newTab) await chrome.tabs.create({ url: watchUrl(videoId, time, list), active: false });
    else if (page.kind === 'watch' && page.video.id === videoId) this.tab.tell('play', { time, at });
    else {
      this.promised = { videoId, at };
      await this.tab.navigate(watchUrl(videoId, time, list));
    }
  }

  step(by: number): void {
    if (!this.hits.length) return;
    this.selected = Math.min(this.hits.length - 1, Math.max(0, this.selected + by));
  }

  enter(): void {
    const hit = this.hits[Math.max(0, this.selected)];
    if (hit) void this.go(hit);
  }

  /* Lecture en rafale */

  startReel(): void {
    if (!this.hits.length) return;
    this.reel = { hits: this.hits, index: Math.max(0, this.selected) };
    this.playReel();
  }

  /** Un passage de chaque côté, à tour de rôle. */
  listenInTurn(turns: { hit: Hit; who: string }[]): void {
    if (!turns.length) return;
    this.reel = { hits: turns.map((turn) => turn.hit), who: turns.map((turn) => turn.who), index: 0 };
    this.playReel();
  }

  private playReel(): void {
    const { reel } = this;
    const hit = reel?.hits[reel.index];
    if (!hit) return;
    this.selected = this.hits.indexOf(hit);
    const start = Math.max(0, hit.time - REEL_BEFORE);
    const { page } = this.tab;
    if (page.kind === 'watch' && page.video.id === hit.videoId) {
      this.tab.tell('segment', { start, end: hit.until + REEL_AFTER, at: hit.time });
    } else {
      this.arrivingAt = hit.videoId;
      this.opened.add(hit.videoId);
      void this.tab.navigate(watchUrl(hit.videoId, start));
    }
  }

  moveReel(by: number): void {
    const { reel } = this;
    if (!reel) return;
    const index = reel.index + by;
    if (index < 0 || index >= reel.hits.length) return this.stopReel();
    this.reel = { ...reel, index };
    this.playReel();
  }

  private advanceReel(event: 'segment-end' | 'segment-cancel'): void {
    if (event === 'segment-end') this.moveReel(1);
    else this.reel = undefined;
  }

  stopReel(): void {
    this.reel = undefined;
    this.arrivingAt = undefined;
    this.tab.tell('stop', undefined);
  }

  /* Contexte et résumé */

  /* Outils */

  /** Plus rien à lire ni à lister : le moment d'un calcul complet. */
  readonly idle = $derived(!this.queued && !this.listing);
  /**
   * Change quand de nouvelles vidéos valent un nouveau calcul : chaque fois que
   * leur nombre double, puis à la fin. Vide tant que rien n'est lu.
   */
  readonly stage = $derived(this.read ? `${this.source?.key} ${this.idle ? this.read : `… ${Math.floor(Math.log2(this.read))}`}` : '');

  book = (): Promise<Entry[]> => this.index.book();
  verify = (text: string) => this.index.verify(text);
  trends = (days?: number) =>
    this.index.trends(this.videos.flatMap((v): [string, number][] => (v.publishedAt ? [[v.id, v.publishedAt]] : [])), days);

  /** Lance une recherche ordinaire sur un terme de l'index ou des tendances. */
  look(forms: string[], text: string): void {
    this.meaning = false;
    this.type(/[^\p{L}\p{N}]/u.test(text) ? `"${text}"` : forms.length > 1 && forms.some((f) => f.includes(' ')) ? `"${text}"` : text);
  }

  duel = $state.raw<Duel | undefined>();
  /** Le face-à-face part de la chaîne affichée, et du sujet déjà cherché. */
  openDuel(): Duel {
    if (this.duel) return this.duel;
    const { source } = this;
    const here = source?.scope === 'channel' ? source : this.sourceFor('channel', this.tab.page);
    const duel = new Duel(this.tab, () => this.settings);
    duel.start(here && { key: here.key, title: here.title }, this.text.trim());
    return (this.duel = duel);
  }
  closeDuel(): void {
    if (this.reel?.who) this.stopReel();
    this.duel?.close();
    this.duel = undefined;
  }

  around = (hit: Hit) => this.index.between(hit.videoId, hit.time - 25, hit.until + 25);

  summaryReadiness = async (hit: Hit) => ai.summaryReadiness((await this.around(hit)).lang, uiLang);

  async summarize(hit: Hit, signal: AbortSignal): Promise<string> {
    const { lines, lang } = await this.index.between(hit.videoId, hit.time - 60, hit.until + 90);
    try {
      return await ai.summarize(lines.map((l) => l.text).join(' '), this.byId.get(hit.videoId)?.title ?? '', lang, uiLang, {
        signal,
        onDownload: (p) => (this.download = p),
      });
    } finally {
      this.download = undefined;
    }
  }

  /* Partage */

  copy = (hit: Hit): Promise<void> =>
    navigator.clipboard.writeText(momentText(hit, this.byId.get(hit.videoId)!, this.settings.lead));

  copyMarkdown = (): Promise<void> =>
    navigator.clipboard.writeText(toMarkdown(this.text.trim(), this.hits, this.byId, this.settings.lead));

  downloadCsv(): void {
    const header = [t('csvVideo'), t('csvChannel'), t('csvTime'), t('csvText'), t('csvLink')];
    const file = new Blob([toCsv(header, this.hits, this.byId, this.settings.lead)], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `repere-${this.text.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  /* Veille */

  async toggleFollow(): Promise<void> {
    const { follow, source } = this;
    const follows = $state.snapshot(this.settings.follows);
    if (follow) {
      this.set('follows', follows.filter((f) => !(f.channelId === follow.channelId && f.query === follow.query)));
      return;
    }
    if (source?.scope !== 'channel' || !source.key.startsWith('UC')) return;
    const query = this.text.trim();
    // Seules les vidéos à venir comptent : celles déjà en ligne viennent d'être cherchées.
    const seen = await this.tab
      .call('feed', { channelId: source.key })
      .then((entries) => entries.map((e) => e.id))
      .catch(() => this.videos.slice(0, 15).map((v) => v.id));
    this.set('follows', [...$state.snapshot(this.settings.follows), { channelId: source.key, channel: source.title, query, seen }]);
  }

  removeFollow(channelId: string, query: string): void {
    const follows = $state.snapshot(this.settings.follows);
    this.set('follows', follows.filter((f) => !(f.channelId === channelId && f.query === query)));
  }

  async checkNow(): Promise<void> {
    if (this.checkingFollows) return;
    this.checkingFollows = true;
    try {
      const lang = captionLanguage(this.settings);
      const { alerts, seen } = await checkFollows($state.snapshot(this.settings.follows), {
        feed: (channelId) => this.tab.call('feed', { channelId }),
        transcript: (videoId) => this.tab.call('transcript', { videoId, lang }),
      });
      const known = new Set(this.settings.alerts.map((a) => `${a.videoId} ${a.query}`));
      this.set('follows', markSeen($state.snapshot(this.settings.follows), seen));
      this.set('alerts', [
        ...alerts.filter((a) => !known.has(`${a.videoId} ${a.query}`)),
        ...$state.snapshot(this.settings.alerts),
      ]);
      this.set('checkedAt', Date.now());
    } finally {
      this.checkingFollows = false;
    }
  }

  openAlert(videoId: string, time: number): void {
    void this.tab.navigate(watchUrl(videoId, Math.max(0, time - this.settings.lead)));
  }

  /* Données */

  stats = () => this.index.stats();

  async clearData(): Promise<void> {
    await this.index.clearCache();
    this.set('recent', []);
    if (this.source) this.open(this.source, this.armed);
  }

  async forgetLibrary(): Promise<void> {
    await this.index.forgetLibrary();
    if (this.source?.scope === 'library') this.open(this.source, false);
  }

}
