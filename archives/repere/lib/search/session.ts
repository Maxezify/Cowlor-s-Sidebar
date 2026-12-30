import * as cache from '../cache';
import type { Transcript, VideoMeta } from '../types';
import { buildBook, type Entry } from './book';
import { chapterAt, floorIndex, lineText, toDoc, type Doc } from './corpus';
import { compile, searchDoc, type Compiled, type Hit, type SearchOptions } from './engine';
import { Ear, type Variant } from './fuzzy';
import { related, suggest, type Keyword } from './keywords';
import { splitMatcher, toMatcher, type Query, type Term } from './query';
import { QuoteCheck, type Proof } from './quote';
import { Lexicon } from './terms';
import { findTrends, type Trends } from './trends';
import { Vocabulary } from './vocabulary';
import { inflections, normalize, words } from '../text/normalize';

export interface SearchRequest {
  run: number;
  query: Query;
  options: SearchOptions;
  fuzzy: boolean;
  /** Graphies que l'utilisateur a écartées. */
  refused: string[];
  /** Traduction de chaque groupe, par langue de vidéo. */
  translations: Record<string, Term[][]>;
}

export interface VideoResult {
  videoId: string;
  hits: Hit[];
  /** Nombre réel de passages, même si tous ne sont pas transmis. */
  passages: number;
  mentions: number;
  score: number;
}

export interface Progress {
  run: number;
  /** Vrai pour le premier envoi d'une recherche : les anciens résultats sont périmés. */
  first: boolean;
  results: VideoResult[];
  variants: Variant[];
  done: boolean;
}

export interface ContextLine {
  line: number;
  time: number;
  text: string;
}

/** Durée d'une tranche de travail avant d'écouter une nouvelle demande. */
const SLICE = 40;
const MOST_PER_VIDEO = 300;
/** Au-delà, seuls les premiers passages de chaque vidéo sont transmis. */
const MOST_OVERALL = 20_000;

interface Active {
  request: SearchRequest;
  ears: Map<string, Ear>;
  /** Le vocabulaire déjà connu a été écouté. */
  heard: boolean;
  toHear: Doc[];
  toScan: Doc[];
  compiled: Map<string, Compiled>;
  sent: number;
  started: boolean;
}

/**
 * L'index en mémoire : garde les vidéos lues et y cherche par petites tranches,
 * pour qu'une nouvelle frappe interrompe aussitôt la recherche précédente.
 * Les vidéos ajoutées pendant une recherche y sont intégrées au passage.
 */
export class SearchSession {
  private readonly docs = new Map<string, Doc>();
  private vocabulary = new Vocabulary();
  private active?: Active;
  private pumping?: Promise<void>;
  /** Change à chaque remise à zéro : une lecture du cache arrivée trop tard est ignorée. */
  private epoch = 0;
  /** Noms et notions relevés, et les vidéos dont ils viennent : seules les nouvelles restent à apprendre. */
  private learned = { lexicon: new Lexicon(), docs: new Map<string, Doc>() };
  private learning: Promise<unknown> = Promise.resolve();

  constructor(private readonly emit: (progress: Progress) => void) {}

  reset(): void {
    this.docs.clear();
    this.vocabulary = new Vocabulary();
    this.active = undefined;
    this.learned = { lexicon: new Lexicon(), docs: new Map() };
    this.epoch++;
  }

  private put(video: VideoMeta, transcript: Transcript): void {
    if (!transcript.texts.length) return;
    const doc = toDoc(video, transcript);
    this.docs.set(video.id, doc);
    if (!this.active) return;
    if (this.active.ears.size) this.active.toHear.push(doc);
    this.active.toScan.push(doc);
    this.pump();
  }

  /** Charge ce qui est déjà en cache ; renvoie le nombre de lignes par vidéo connue. */
  async open(videos: VideoMeta[], lang: string): Promise<Record<string, number>> {
    const { epoch } = this;
    const found = await cache.readTranscripts(videos.map((v) => v.id), lang).catch(() => new Map<string, Transcript>());
    const known: Record<string, number> = {};
    if (epoch !== this.epoch) return known;
    for (const video of videos) {
      const transcript = found.get(video.id);
      if (!transcript) continue;
      known[video.id] = transcript.texts.length;
      this.put(video, transcript);
    }
    return known;
  }

  async openLibrary(): Promise<VideoMeta[]> {
    const { epoch } = this;
    const rows = await cache.readLibrary();
    if (epoch !== this.epoch) return [];
    for (const { video, transcript } of rows) this.put(video, transcript);
    return rows.map((r) => r.video);
  }

  /** Le résultat s'affiche sans attendre l'écriture sur le disque. */
  async add(video: VideoMeta, transcript: Transcript): Promise<void> {
    this.put(video, transcript);
    await cache.saveTranscript(transcript, video).catch(() => {
      // Disque plein ou navigation privée : la recherche fonctionne quand même.
    });
  }

  search(request: SearchRequest): void {
    const ears = new Map<string, Ear>();
    if (request.fuzzy) {
      for (const term of request.query.groups.flat()) if (term.kind === 'word') ears.set(term.text, new Ear(term.text, this.vocabulary));
    }
    const docs = [...this.docs.values()];
    this.active = {
      request,
      ears,
      heard: false,
      toHear: ears.size ? [...docs] : [],
      toScan: docs.reverse(),
      compiled: new Map(),
      sent: 0,
      started: false,
    };
    this.pump();
  }

  private compiledFor(active: Active, lang: string): Compiled {
    let compiled = active.compiled.get(lang);
    if (!compiled) {
      const { query, options, refused, translations } = active.request;
      const extra = query.groups.map((terms, i) => {
        const heard = terms.flatMap((term) => {
          const ear = active.ears.get(term.text);
          if (!ear || term.kind !== 'word') return [];
          const variants = ear.variants().filter((v) => !refused.includes(v.text));
          return [splitMatcher(term.text), ...variants.map((v) => toMatcher({ text: v.text, kind: 'exact' }, options))];
        });
        const translated = (translations[lang]?.[i] ?? []).map((term) => toMatcher(term, options));
        return [...heard, ...translated];
      });
      compiled = compile(query, options, extra);
      active.compiled.set(lang, compiled);
    }
    return compiled;
  }

  private pump(): void {
    this.pumping ??= this.work().finally(() => {
      this.pumping = undefined;
    });
  }

  /** Attend la fin de la recherche en cours (tests et mesures). */
  async settled(): Promise<void> {
    while (this.pumping) await this.pumping;
  }

  private async work(): Promise<void> {
    for (;;) {
      // Laisse passer les messages reçus entre-temps, dont une éventuelle nouvelle recherche.
      await new Promise((r) => setTimeout(r));
      const active = this.active;
      if (!active || (active.started && !active.toScan.length)) return;
      const until = performance.now() + SLICE;

      if (active.ears.size) {
        if (!active.heard) {
          active.heard = true;
          for (const ear of active.ears.values()) ear.hear(this.vocabulary.words());
        }
        while (active.toHear.length && performance.now() < until) {
          const doc = active.toHear.pop()!;
          const fresh = this.vocabulary.absorb(doc);
          for (const ear of active.ears.values()) {
            ear.hear(fresh);
            ear.hearPairs(doc);
          }
        }
        if (active.toHear.length) continue;
        let changed = false;
        for (const ear of active.ears.values()) changed = ear.settle() || changed;
        if (changed) active.compiled.clear();
      }

      const results: VideoResult[] = [];
      while (active.toScan.length && performance.now() < until) {
        const doc = active.toScan.pop()!;
        const hits = searchDoc(doc, this.compiledFor(active, doc.lang ?? ''));
        if (!hits.length) continue;
        const kept = hits.slice(0, active.sent < MOST_OVERALL ? MOST_PER_VIDEO : 3);
        active.sent += kept.length;
        results.push({
          videoId: doc.meta.id,
          hits: kept,
          passages: hits.length,
          mentions: hits.reduce((n, h) => n + h.count, 0),
          score: hits.reduce((best, h) => Math.max(best, h.score), 0),
        });
      }
      this.emit({
        run: active.request.run,
        first: !active.started,
        results,
        variants: [...active.ears.values()].flatMap((ear) => ear.variants()),
        done: !active.toScan.length,
      });
      active.started = true;
    }
  }

  /** Langues parlées dans les vidéos lues, de la plus à la moins présente. */
  languages(): string[] {
    const counts = new Map<string, number>();
    for (const { lang } of this.docs.values()) if (lang) counts.set(lang, (counts.get(lang) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([lang]) => lang);
  }

  /** Complète le vocabulaire sans bloquer une recherche tapée entre-temps. */
  private async absorbAll(): Promise<Doc[]> {
    const docs = [...this.docs.values()];
    let until = performance.now() + SLICE;
    for (const doc of docs) {
      // Une recherche tolérante en cours doit voir elle-même les mots nouveaux.
      if (this.active?.ears.size) await this.settled();
      this.vocabulary.absorb(doc);
      if (performance.now() < until) continue;
      await new Promise((r) => setTimeout(r));
      until = performance.now() + SLICE;
    }
    return docs;
  }

  async suggest(): Promise<Keyword[]> {
    const { epoch } = this;
    const docs = await this.absorbAll();
    return epoch === this.epoch ? suggest(docs, this.vocabulary) : [];
  }

  /** Mots souvent dits au même moment que ceux de la requête. */
  async related(terms: string[], only?: string[]): Promise<Keyword[]> {
    const { epoch } = this;
    const docs = await this.absorbAll();
    if (epoch !== this.epoch) return [];
    const query: Query = { groups: [terms.map((text) => ({ text, kind: 'word' as const }))], excluded: [] };
    const compiled = compile(query, { whole: true, near: Infinity });
    const places = (only ? this.pick(only) : docs).flatMap((doc) => searchDoc(doc, compiled).map((h) => ({ videoId: h.videoId, line: h.line })));
    const skip = new Set(terms.flatMap((text) => words(normalize(text)).flatMap(inflections)));
    return related(this.docs, this.vocabulary, places, skip);
  }

  /** Fait un travail vidéo par vidéo, en laissant passer les recherches tapées entre-temps. */
  private async visit(docs: Doc[], job: (doc: Doc) => void): Promise<boolean> {
    const { epoch } = this;
    let until = performance.now() + SLICE;
    for (const doc of docs) {
      job(doc);
      if (performance.now() < until) continue;
      await new Promise((r) => setTimeout(r));
      if (epoch !== this.epoch) return false;
      until = performance.now() + SLICE;
    }
    return true;
  }

  private learnTerms(): Promise<Lexicon | undefined> {
    const { epoch } = this;
    const made = this.learning.then(async () => {
      if (epoch !== this.epoch) return undefined;
      // Une vidéo relue dans une autre langue : ce qu'on en savait est faux.
      if ([...this.learned.docs].some(([id, doc]) => this.docs.get(id) !== doc)) this.learned = { lexicon: new Lexicon(), docs: new Map() };
      const { lexicon, docs } = this.learned;
      const fresh = [...this.docs.values()].filter((doc) => !docs.has(doc.meta.id));
      const whole = await this.visit(fresh, (doc) => {
        lexicon.absorb(doc);
        docs.set(doc.meta.id, doc);
      });
      return whole ? lexicon : undefined;
    });
    this.learning = made.catch(() => {});
    return made;
  }

  /** Index alphabétique des noms et des notions. */
  async book(): Promise<Entry[]> {
    const lexicon = await this.learnTerms();
    return lexicon ? buildBook([...this.docs.values()], lexicon) : [];
  }

  /** Mots qui apparaissent ou disparaissent. `dates` vient de la liste : elles s'y précisent à la lecture. */
  async trends(dates: [string, number][], days?: number): Promise<Trends | undefined> {
    const lexicon = await this.learnTerms();
    return lexicon && findTrends([...this.docs.values()], lexicon, new Map(dates), days);
  }

  private pick(ids: string[]): Doc[] {
    return ids.flatMap((id) => this.docs.get(id) ?? []);
  }

  /** Cherche qui a vraiment dit une phrase, et comment. Du plus au moins ressemblant. */
  async verify(text: string, limit = 5): Promise<Proof[] | 'short'> {
    const { epoch } = this;
    const docs = await this.absorbAll();
    if (epoch !== this.epoch) return [];
    const check = new QuoteCheck(text, this.vocabulary);
    if (!check.usable) return 'short';
    const places: ReturnType<QuoteCheck['scout']> = [];
    if (!(await this.visit(docs, (doc) => places.push(...check.scout(doc))))) return [];
    const best = places.sort((a, b) => b.score - a.score).slice(0, 40);
    return best
      .flatMap(({ doc, from, to }) => check.prove(doc, from, to) ?? [])
      .sort((a, b) => b.likeness - a.likeness)
      .filter((p, i, all) => all.findIndex((q) => q.hit.videoId === p.hit.videoId && Math.abs(q.hit.time - p.hit.time) < 3) === i)
      .slice(0, limit);
  }

  /** Lignes situées entre deux instants. */
  between(videoId: string, from: number, to: number): { lines: ContextLine[]; lang?: string; chapter?: string } {
    const doc = this.docs.get(videoId);
    if (!doc) return { lines: [] };
    const first = floorIndex(doc.starts, from);
    const last = floorIndex(doc.starts, to);
    const lines = Array.from({ length: last - first + 1 }, (_, i) => first + i).map((line) => ({
      line,
      time: doc.starts[line]!,
      text: lineText(doc, line),
    }));
    return { lines, lang: doc.lang, chapter: chapterAt(doc, from) };
  }

  async drop(videoId: string, lang: string): Promise<void> {
    await cache.dropTranscript(videoId, lang);
  }

  stats(): ReturnType<typeof cache.cacheStats> {
    return cache.cacheStats();
  }

  async clearCache(): Promise<void> {
    await cache.clearCache();
  }

  async forgetLibrary(): Promise<void> {
    await cache.forgetLibrary();
  }
}
