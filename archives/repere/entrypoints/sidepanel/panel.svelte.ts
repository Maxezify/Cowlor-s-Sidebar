import * as ai from '@/lib/ai';
import { captionLanguage, ownLanguage, t, uiLang } from '@/../src/langues/i18n.svelte';
import type { Hit } from '@/lib/search/engine';
import type { Variant } from '@/lib/search/fuzzy';
import type { Keyword } from '@/lib/search/keywords';
import { isEmpty, parseQuery, type Query, type Term } from '@/lib/search/query';
import { SearchSession, type Progress, type VideoResult } from '@/lib/search/session';
import { loadSettings, onSettings, saveSettings, type Settings } from '@/lib/settings';
import { momentText } from '@/lib/share';
import type { PageContext, Transcript, VideoMeta } from '@/lib/types';
import { isStopword } from '@/lib/text/stopwords';
import { normalize } from '@/lib/text/normalize';
import { kindOf, type FailureKind } from '@/lib/youtube/errors';
import { listVideos } from '@/lib/youtube/listing';
import { Pool } from '@/lib/youtube/pool';
import { AVANT, entendu, ordonner, traite } from '@/../src/cales/suite';
import { YoutubeTab } from '@/../src/cales/tab.svelte';
import { copier } from '@/../src/page/gestes';

type Scope = 'video' | 'playlist' | 'channel';

interface Source {
  scope: Scope;
  /** Identifiant de la vidéo, de la playlist ou de la chaîne. */
  key: string;
  title: string;
}

interface Group {
  video: VideoMeta;
  result: VideoResult;
}

/** Nombre de vidéos lues d'un coup, avant de demander s'il faut continuer. */
const STEP = 500;
/** Secondes de lecture avant le mot trouvé. */
export const LEAD = 3;

type State = 'queued' | 'read' | 'empty' | 'failed';
type AiState = 'idle' | 'busy' | 'ready' | 'download' | 'none';

export class Panel {
  settings = $state<Settings>(loadSettings());
  readonly tab = new YoutubeTab(
    (page) => this.arrive(page),
    (event) => this.advanceReel(event),
    (time) => this.followReel(time),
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
  /** Vidéos qui attendent un accord pour être lues. */
  remaining = $state(0);
  paused = $state(false);
  armed = $state(false);

  /* La recherche */
  text = $state('');
  meaning = $state(false);
  results = $state.raw(new Map<string, VideoResult>());
  variants = $state.raw<Variant[]>([]);
  refused = $state.raw<string[]>([]);
  searching = $state(false);
  suggestions = $state.raw<Keyword[]>([]);
  selected = $state(-1);

  /* IA de Chrome */
  expressions = $state.raw<string[]>([]);
  relatedWords = $state.raw<string[]>([]);
  meaningState = $state<AiState>('idle');
  translations = $state.raw<Record<string, Term[][]>>({});
  translationState = $state<{ lang: string; state: AiState } | undefined>();
  download = $state<number | undefined>();

  /** `from`, `last`, `end` : les moments qui se recouvrent s'écoutent d'une traite, de l'un à l'autre. */
  reel = $state.raw<{ hits: Hit[]; index: number; from?: number; last?: number; end?: number } | undefined>();

  private readonly index = new SearchSession((p) => this.receive(p));
  private readonly states = new Map<string, State>();
  private limit = STEP;
  /** La liste des vidéos n'a pas pu être lue jusqu'au bout. */
  private unlisted = false;
  private work = new AbortController();
  private pool?: Pool<VideoMeta, Transcript>;
  private run = 0;
  private thinking = new AbortController();
  private arrivingAt?: string;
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
      if (result) out.push({ video, result });
    }
    // « Par sens » : les passages les plus riches d'abord.
    if (this.meaning) {
      out.sort((a, b) => b.result.score - a.result.score || b.result.mentions - a.result.mentions);
      return out.map((g) => ({ ...g, result: { ...g.result, hits: g.result.hits.toSorted((a, b) => b.score - a.score || a.time - b.time) } }));
    }
    return out;
  });
  readonly hits: Hit[] = $derived(this.groups.flatMap((g) => g.result.hits));
  readonly passages = $derived(this.groups.reduce((n, g) => n + g.result.passages, 0));
  readonly byId = $derived(new Map(this.videos.map((v) => [v.id, v])));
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
    return out;
  });

  constructor() {
    onSettings((s) => Object.assign(this.settings, s));
    // Une fois la colonne posée : la page peut aussitôt donner quoi fouiller.
    queueMicrotask(() => this.tab.start());

    // Toute modification de la demande relance la recherche.
    $effect(() => {
      const request = {
        query: this.asked,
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
      this.index.search({ run: ++this.run, ...request });
    });

    // Repères sur la barre de lecture.
    $effect(() => {
      const { page } = this.tab;
      if (page.kind !== 'watch') return;
      this.tab.tell('marks', { times: this.results.get(page.video.id)?.hits.map((h) => h.time) ?? [] });
    });
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value;
    saveSettings(this.settings);
  }

  private sourceFor(scope: Scope, page: PageContext): Source | undefined {
    if (page.kind === 'watch') {
      const { video, listId } = page;
      if (scope === 'video') return { scope, key: video.id, title: video.title };
      if (scope === 'playlist' && listId) return { scope, key: listId, title: t('scopePlaylist') };
      if (scope === 'channel' && video.channelId) return { scope, key: video.channelId, title: video.channel ?? t('scopeChannel') };
    }
    if (page.kind === 'playlist' && scope === 'playlist') return { scope, key: page.listId, title: page.title };
    if (page.kind === 'channel' && scope === 'channel') return { scope, key: page.id, title: page.title };
    return undefined;
  }

  /* Navigation */

  private arrive(page: PageContext): void {
    if (page.kind === 'watch' && this.arrivingAt === page.video.id) {
      this.arrivingAt = undefined;
      this.playReel();
    }
    const scope = this.source?.scope;
    if (this.staysWith(page)) return;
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
    return here?.key === source.key;
  }
  /** Vidéo de départ, et celles ouvertes en cliquant sur un résultat. */
  private readonly opened = new Set<string>();

  /** Changement demandé par l'utilisateur : la lecture peut démarrer. */
  choose(scope: Scope): void {
    const source = this.sourceFor(scope, this.tab.page);
    if (source && source.key !== this.source?.key) this.open(source, !this.blank);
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
    this.failure = undefined;
    this.listing = this.unlisted = this.paused = this.armed = false;
    this.selected = -1;
    this.opened.clear();
    this.count();
    this.index.reset();
  }

  private open(source: Source, armed: boolean): void {
    this.close();
    this.source = source;
    // Chercher dans la chaîne depuis une vidéo : cette vidéo fait partie de la fouille.
    if (this.tab.page.kind === 'watch') this.opened.add(this.tab.page.video.id);
    this.armed = armed || source.scope === 'video';
    if (source.scope === 'video') {
      const { page } = this.tab;
      if (page.kind === 'watch') this.videos = [page.video];
      void this.schedule();
    } else {
      void this.list(source);
    }
  }

  private async list(source: Source): Promise<void> {
    const { signal } = this.work;
    this.listing = this.unlisted = true;
    try {
      for await (const step of listVideos(source.scope === 'channel', source, (target, s) => this.tab.list(target, uiLang, s), signal)) {
        if (signal.aborted) return;
        this.source = { ...source, title: step.title };
        this.videos = step.videos;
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

  /* Lecture des sous-titres */

  private count(): void {
    const n = { queued: 0, read: 0, empty: 0, failed: 0 };
    for (const state of this.states.values()) n[state]++;
    Object.assign(this, n);
    this.remaining = this.videos.reduce((sum, v) => sum + (this.states.has(v.id) ? 0 : 1), 0);
  }

  private async schedule(): Promise<void> {
    if (!this.armed || this.paused) return this.count();
    const { signal } = this.work;
    const next: VideoMeta[] = [];
    for (const video of this.videos) {
      if (this.states.size >= this.limit) break;
      if (this.states.has(video.id)) continue;
      this.states.set(video.id, 'queued');
      next.push(video);
    }
    this.count();
    if (!next.length) return;
    const lang = captionLanguage();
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
    const lang = captionLanguage();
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
      run: (video, s) => this.tab.transcript(video.id, lang, s),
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
    const suggestions = await this.index.suggest();
    if (signal.aborted) return;
    this.suggestions = suggestions;
    this.languages = this.index.languages();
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

  /** Redemande à YouTube les sous-titres de la vidéo affichée. */
  async reread(): Promise<void> {
    const { source } = this;
    if (source?.scope !== 'video') return;
    await this.index.drop(source.key, captionLanguage());
    this.open(source, true);
  }

  /* Recherche */

  type(text: string): void {
    this.text = text;
    this.selected = -1;
    this.refused = [];
    this.expressions = [];
    this.relatedWords = [];
    this.translations = {};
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
    const heard = this.languages[0] ?? captionLanguage();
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

  go(hit: Hit): void {
    this.selected = this.hits.indexOf(hit);
    this.reel = undefined;
    const { videoId, time: at } = hit;
    const time = Math.max(0, at - LEAD);
    const { page } = this.tab;
    const list = this.source?.scope === 'playlist' ? this.source.key : undefined;
    this.opened.add(videoId);
    if (page.kind === 'watch' && page.video.id === videoId) this.tab.tell('play', { time });
    else this.tab.navigate(videoId, time, list);
  }

  step(by: number): void {
    if (!this.hits.length) return;
    this.selected = Math.min(this.hits.length - 1, Math.max(0, this.selected + by));
  }

  enter(): void {
    const hit = this.hits[Math.max(0, this.selected)];
    if (hit) this.go(hit);
  }

  /* Lecture en rafale */

  startReel(): void {
    if (!this.hits.length) return;
    const index = Math.max(0, this.selected);
    this.reel = { hits: ordonner(this.hits, index), index };
    this.playReel();
  }

  private playReel(skip = false): void {
    const { reel } = this;
    const hit = reel?.hits[reel.index];
    if (!hit) return;
    this.selected = this.hits.indexOf(hit);
    // « Suivant », au milieu d'une traite : son avance est déjà entendue, on va droit au mot.
    const lead = Math.max(0, hit.time - AVANT);
    const start = skip && this.tab.time > lead ? hit.time : lead;
    const { dernier: last, fin: end } = traite(reel.hits, reel.index);
    this.reel = { ...reel, from: reel.index, last, end };
    const { page } = this.tab;
    if (page.kind === 'watch' && page.video.id === hit.videoId) {
      this.tab.tell('segment', { start, end });
    } else {
      this.arrivingAt = hit.videoId;
      this.opened.add(hit.videoId);
      this.tab.navigate(hit.videoId, start);
    }
  }

  moveReel(by: number): void {
    const { reel } = this;
    if (!reel) return;
    const index = reel.index + by;
    if (index < 0 || index >= reel.hits.length) return this.stopReel();
    this.reel = { ...reel, index };
    this.playReel(by > 0 && index <= (reel.last ?? -1));
  }

  /** Dans une traite, le numéro et la liste suivent ce que l'on entend. */
  private followReel(time: number): void {
    const { reel, tab: { page } } = this;
    if (reel?.last === undefined || page.kind !== 'watch' || page.video.id !== reel.hits[reel.index]!.videoId || time > reel.end! + 1) return;
    const index = entendu(reel.hits, reel.from!, reel.last, time);
    if (index === reel.index) return;
    this.reel = { ...reel, index };
    this.selected = this.hits.indexOf(reel.hits[index]!);
  }

  private advanceReel(event: 'segment-end' | 'segment-cancel'): void {
    const { reel } = this;
    if (event !== 'segment-end' || !reel) return void (this.reel = undefined);
    this.reel = { ...reel, index: reel.last ?? reel.index };
    this.moveReel(1);
  }

  stopReel(): void {
    this.reel = undefined;
    this.arrivingAt = undefined;
    this.tab.tell('stop', undefined);
  }

  /* Partage */

  /** Faux si le navigateur refuse l'accès au presse-papiers. */
  copy = (hit: Hit): Promise<boolean> => copier(momentText(hit, this.byId.get(hit.videoId)!, LEAD));
}
