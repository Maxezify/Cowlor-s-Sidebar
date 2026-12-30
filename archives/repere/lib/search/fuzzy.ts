import { inflections, isUnspaced, normalize, words } from '../text/normalize';
import { phoneticKey, soundsLike } from '../text/phonetic';
import { isStopword } from '../text/stopwords';
import type { Doc } from './corpus';
import type { Vocabulary } from './vocabulary';

export interface Variant {
  /** Graphie rencontrée dans les sous-titres, telle qu'à chercher. */
  text: string;
  count: number;
}

const MAX_VARIANTS = 8;
/** Quelques places de plus pour les graphies découvertes en cours de lecture. */
const MAX_LATE = 12;
/** En dessous, presque tout se ressemble. */
const SHORTEST = 4;
const SHORTEST_SPLIT = 6;

/**
 * Cherche les graphies proches d'un mot réellement présentes dans les vidéos.
 *
 * On part du vocabulaire entendu plutôt que d'inventer des fautes : chaque
 * proposition existe, et l'utilisateur peut la refuser.
 */
export class Ear {
  private readonly wanted: string;
  private readonly key: string;
  private readonly known: Set<string>;
  private readonly active: boolean;
  /** Débuts possibles d'un nom coupé en deux : « Zelen ski », « cuber netes ». */
  private readonly halves = new Set<string>();
  private split?: RegExp;
  private readonly pairs = new Map<string, number>();
  private readonly chosen = new Set<string>();
  private fresh = new Set<string>();

  constructor(
    word: string,
    private readonly vocabulary: Vocabulary,
  ) {
    this.wanted = words(normalize(word)).join('');
    this.key = phoneticKey(this.wanted);
    this.known = new Set(inflections(this.wanted));
    this.active = this.wanted.length >= SHORTEST && !isUnspaced(this.wanted);
  }

  /** Examine des mots nouveaux, chacun une seule fois. */
  hear(heard: Iterable<string>): void {
    if (!this.active) return;
    const { wanted, key, halves } = this;
    const splits = wanted.length >= SHORTEST_SPLIT;
    const before = halves.size;
    for (const word of heard) {
      const gap = word.length - wanted.length;
      if (gap > 3 || this.known.has(word) || isStopword(word)) continue;
      if (gap >= -3 && !word.startsWith(wanted) && soundsLike(wanted, word, key)) this.fresh.add(word);
      if (splits && gap < 0 && key.startsWith(phoneticKey(word).slice(0, 2))) halves.add(word);
    }
    if (halves.size > before) this.split = undefined;
  }

  /** Cherche dans une vidéo le mot écrit en deux morceaux. */
  hearPairs(doc: Doc): void {
    if (!this.halves.size) return;
    const { wanted, key } = this;
    this.split ??= new RegExp(
      `(?<![\\p{L}\\p{N}])(${[...this.halves].join('|')})[^\\p{L}\\p{N}]([\\p{L}\\p{N}]{1,${wanted.length + 1}})(?![\\p{L}\\p{N}])`,
      'gu',
    );
    for (const [, first, second] of doc.flat.matchAll(this.split)) {
      const joined = first! + second!;
      if (Math.abs(joined.length - wanted.length) > 2 || joined === wanted || isStopword(second!)) continue;
      const text = `${first} ${second}`;
      const count = this.pairs.get(text);
      if (count === undefined && !soundsLike(wanted, joined, key)) continue;
      if (count === undefined) this.fresh.add(text);
      this.pairs.set(text, (count ?? 0) + 1);
    }
  }

  private count(text: string): number {
    return this.pairs.get(text) ?? this.vocabulary.count(text);
  }

  /**
   * Retient les graphies découvertes depuis le dernier appel ; renvoie vrai s'il
   * y en a. Une graphie écartée l'est pour de bon : ainsi, une nouvelle venue ne
   * figure dans aucune vidéo déjà fouillée, et rien n'est à refaire.
   */
  settle(): boolean {
    const before = this.chosen.size;
    const most = before ? MAX_LATE : MAX_VARIANTS;
    const byCount = [...this.fresh].sort((a, b) => this.count(b) - this.count(a) || a.localeCompare(b));
    for (const text of byCount) if (this.chosen.size < most) this.chosen.add(text);
    this.fresh = new Set();
    return this.chosen.size > before;
  }

  variants(): Variant[] {
    return [...this.chosen]
      .map((text) => ({ text, count: this.count(text) }))
      .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
  }
}
