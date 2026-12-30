import { captionLanguage, uiLang } from '@/lib/i18n';
import { latest } from '@/lib/latest';
import type { Hit } from '@/lib/search/engine';
import type { Keyword } from '@/lib/search/keywords';
import { isEmpty, parseQuery } from '@/lib/search/query';
import { connect, type Remote } from '@/lib/search/remote';
import type { VideoResult } from '@/lib/search/session';
import type { Settings } from '@/lib/settings';
import { isStopword } from '@/lib/text/stopwords';
import { normalize } from '@/lib/text/normalize';
import type { Transcript, VideoMeta } from '@/lib/types';
import { kindOf, type FailureKind } from '@/lib/youtube/errors';
import { listVideos } from '@/lib/youtube/listing';
import { Pool } from '@/lib/youtube/pool';
import IndexWorker from './index.worker?worker';
import type { YoutubeTab } from './tab.svelte';

export interface Channel {
  /** Identifiant, ou adresse tant qu'il n'est pas connu. */
  key: string;
  title: string;
}

/** Vidéos lues d'un coup de chaque côté : assez pour comparer, sans tout demander à YouTube. */
const STEP = 100;

/** Un côté du face-à-face : une chaîne, éventuellement réduite à une année, et ce qu'elle dit d'un sujet. */
export class Side {
  channel = $state.raw<Channel | undefined>();
  videos = $state.raw<VideoMeta[]>([]);
  /** Année retenue ; 0 pour toutes. */
  year = $state(0);
  listing = $state(false);
  failure = $state<FailureKind | undefined>();
  searching = $state(false);
  related = $state.raw<Keyword[]>([]);
  /** Langues des sous-titres lus. */
  languages = $state.raw<string[]>([]);
  private states = $state.raw(new Map<string, 'queued' | 'read' | 'empty' | 'failed'>());
  private results = $state.raw(new Map<string, VideoResult>());
  private limit = STEP;
  private text = '';
  private run = 0;
  private work = new AbortController();
  private pool?: Pool<VideoMeta, Transcript>;
  private readonly worker = new IndexWorker();
  private readonly index: Remote;

  readonly years: number[] = $derived(
    [...new Set(this.videos.flatMap((v) => (v.publishedAt ? new Date(v.publishedAt).getFullYear() : [])))].sort((a, b) => b - a),
  );
  /** Vidéos de la période choisie. */
  readonly inside: VideoMeta[] = $derived(
    this.year ? this.videos.filter((v) => v.publishedAt && new Date(v.publishedAt).getFullYear() === this.year) : this.videos,
  );
  private readonly tally = $derived.by(() => {
    const n = { queued: 0, read: 0, empty: 0, failed: 0 };
    for (const v of this.inside) {
      const state = this.states.get(v.id);
      if (state) n[state]++;
    }
    return n;
  });
  readonly read = $derived(this.tally.read);
  readonly queued = $derived(this.tally.queued);
  readonly unread = $derived(this.inside.length - this.tally.read - this.tally.empty - this.tally.failed - this.tally.queued);
  readonly busy = $derived(this.listing || this.queued > 0 || this.searching);

  /** Les vidéos qui en parlent, des plus insistantes aux plus brèves. */
  readonly groups = $derived(
    this.inside
      .flatMap((video) => {
        const result = this.results.get(video.id);
        return result ? [{ video, result }] : [];
      })
      .sort((a, b) => b.result.mentions - a.result.mentions),
  );
  readonly mentions = $derived(this.groups.reduce((n, g) => n + g.result.mentions, 0));
  readonly share = $derived(this.read ? this.groups.length / this.read : 0);
  /** Meilleur passage de chaque vidéo d'abord, puis les suivants. */
  readonly passages: { video: VideoMeta; hit: Hit }[] = $derived.by(() => {
    const lists = this.groups.map(({ video, result }) => ({ video, hits: result.hits.toSorted((a, b) => b.count - a.count || a.time - b.time).slice(0, 3) }));
    return [0, 1, 2].flatMap((rank) => lists.flatMap(({ video, hits }) => (hits[rank] ? [{ video, hit: hits[rank] }] : [])));
  });

  constructor(
    private readonly tab: YoutubeTab,
    private readonly settings: () => Settings,
  ) {
    this.index = connect(this.worker, (progress) => {
      if (progress.run !== this.run) return;
      const results = progress.first ? new Map<string, VideoResult>() : new Map(this.results);
      for (const result of progress.results) results.set(result.videoId, result);
      this.results = results;
      this.searching = !progress.done;
      if (progress.done) this.associate();
    });
  }

  close(): void {
    this.work.abort();
    this.worker.terminate();
  }

  async open(channel: Channel | undefined, year = 0): Promise<void> {
    this.work.abort();
    this.work = new AbortController();
    this.pool = undefined;
    this.channel = channel;
    this.year = year;
    this.limit = STEP;
    this.videos = [];
    this.states = new Map();
    this.results = new Map();
    this.related = [];
    this.languages = [];
    this.failure = undefined;
    this.listing = false;
    await this.index.reset();
    this.search(this.text);
    if (channel) await this.list(channel);
  }

  private async list(channel: Channel): Promise<void> {
    const { signal } = this.work;
    this.listing = true;
    try {
      for await (const step of listVideos({ scope: 'channel', ...channel }, this.tab.call.bind(this.tab), uiLang, signal)) {
        if (signal.aborted) return;
        this.channel = { key: step.key, title: step.title };
        this.videos = step.videos;
        void this.fill();
      }
    } catch (e) {
      if (!signal.aborted) this.failure = kindOf(e);
    }
    if (!signal.aborted) this.listing = false;
  }

  choose(year: number): void {
    this.year = year;
    this.limit = STEP;
    void this.fill();
    this.associate();
  }

  more(): void {
    this.limit += STEP;
    this.failure = undefined;
    for (const [id, state] of this.states) if (state === 'failed') this.states.delete(id);
    void this.fill();
  }

  private mark(ids: string[], state: 'queued' | 'read' | 'empty' | 'failed'): void {
    const states = new Map(this.states);
    for (const id of ids) states.set(id, state);
    this.states = states;
  }

  /** Lit les plus récentes vidéos de la période, dans la limite annoncée. */
  private async fill(): Promise<void> {
    if (!this.text) return;
    const { signal } = this.work;
    const next = this.inside.slice(0, this.limit).filter((v) => !this.states.has(v.id));
    if (!next.length) return;
    this.mark(next.map((v) => v.id), 'queued');
    const lang = captionLanguage(this.settings());
    const known = await this.index.open(next, lang);
    if (signal.aborted) return;
    this.mark(next.filter((v) => known[v.id]).map((v) => v.id), 'read');
    this.mark(next.filter((v) => known[v.id] === 0).map((v) => v.id), 'empty');
    const missing = next.filter((v) => known[v.id] === undefined);
    if (!missing.length) return;
    this.pool ??= new Pool<VideoMeta, Transcript>({
      signal,
      concurrency: 4, // les deux côtés lisent en même temps
      run: (video, s) => this.tab.call('transcript', { videoId: video.id, lang }, s),
      onDone: (video, transcript) => {
        void this.index.add(video, transcript);
        this.mark([video.id], transcript.texts.length ? 'read' : 'empty');
      },
      onFailed: (video) => this.mark([video.id], 'failed'),
      onIdle: (end, reason) => {
        if (end === 'aborted') return;
        this.pool = undefined;
        if (end !== 'blocked') return;
        this.failure = reason === 'offline' ? 'offline' : 'blocked';
        this.states = new Map([...this.states].filter(([, state]) => state !== 'queued'));
      },
    });
    this.pool.add(missing);
  }

  search(text: string): void {
    this.text = text.trim();
    const query = parseQuery(this.text);
    this.run++;
    if (isEmpty(query)) {
      this.results = new Map();
      this.related = [];
      this.searching = false;
      return;
    }
    const { whole, near, fuzzy } = this.settings();
    this.searching = true;
    void this.index.search({ run: this.run, query, options: { whole, near: near || Infinity }, fuzzy, refused: [], translations: {} });
    void this.fill();
  }

  /** Mots souvent dits au même moment : l'angle sous lequel chacun aborde le sujet. */
  private readonly associate = latest<void>(async () => {
    const { run } = this;
    this.languages = await this.index.languages();
    if (run !== this.run) return;
    const terms = parseQuery(this.text).groups.flat().map((term) => term.text).filter((w) => !isStopword(normalize(w)));
    if (!terms.length || !this.groups.length) return void (this.related = []);
    const related = await this.index.related(terms, this.groups.map((g) => g.video.id));
    if (run === this.run) this.related = related;
  });
}

/** Deux côtés, un sujet. */
export class Duel {
  text = $state('');
  readonly sides: [Side, Side];
  private typing = 0;

  constructor(tab: YoutubeTab, settings: () => Settings) {
    this.sides = [new Side(tab, settings), new Side(tab, settings)];
  }

  type(text: string): void {
    this.text = text;
    clearTimeout(this.typing);
    this.typing = window.setTimeout(() => this.sides.forEach((side) => side.search(text)), 250);
  }

  start(channel: Channel | undefined, text: string): void {
    this.text = text;
    for (const side of this.sides) side.search(text);
    void this.sides[0].open(channel);
  }

  /** La même chaîne des deux côtés : l'année la plus récente face à la plus ancienne. */
  againstPast(): void {
    const [left, right] = this.sides;
    const { years } = left;
    if (!left.channel || years.length < 2) return;
    left.choose(years[0]!);
    void right.open(left.channel, years.at(-1)!);
  }

  /** Un mot n'est trouvé que dans sa langue : il faut le savoir avant de comparer. */
  get languages(): string[] {
    return [...new Set(this.sides.flatMap((side) => side.languages))];
  }

  /** Une fois chacun, en commençant par la gauche. */
  get turns(): { hit: Hit; who: string }[] {
    const [a, b] = this.sides.map((side) =>
      side.passages.slice(0, 10).map(({ hit }) => ({ hit, who: `${side.channel?.title ?? ''}${side.year ? ` · ${side.year}` : ''}` })),
    ) as [{ hit: Hit; who: string }[], { hit: Hit; who: string }[]];
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter((x) => x !== undefined);
  }

  close(): void {
    clearTimeout(this.typing);
    for (const side of this.sides) side.close();
  }
}
