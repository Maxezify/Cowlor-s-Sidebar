import { inflections, normalize } from '../text/normalize';
import { phoneticKey, soundsLike } from '../text/phonetic';
import { isStopword } from '../text/stopwords';
import { floorIndex, timeAt, type Doc } from './corpus';
import type { Hit } from './engine';
import { eachWord, type Vocabulary } from './vocabulary';

/**
 * `near` : même mot, autre forme ou autre orthographe. `missing` : dans la
 * citation, mais pas prononcé. `added` : prononcé, mais absent de la citation.
 */
export type Change = 'same' | 'near' | 'changed' | 'missing' | 'added';
export interface Piece {
  change: Change;
  asked?: string;
  said?: string;
  /** Ce qui précède dans le texte d'origine : espace, ponctuation, apostrophe. */
  beforeAsked?: string;
  beforeSaid?: string;
}

export interface Proof {
  verdict: 'exact' | 'close' | 'loose';
  /** De 0 à 1. */
  likeness: number;
  pieces: Piece[];
  /** Différences qui peuvent retourner le sens. */
  alarms: ('negation' | 'number')[];
  before: string;
  after: string;
  /** Le passage réellement prononcé, comme un résultat de recherche. */
  hit: Hit;
}

const NUMBERS: Record<string, string> = {
  zero: '0', un: '1', une: '1', one: '1', deux: '2', two: '2', trois: '3', three: '3', quatre: '4', four: '4', cinq: '5', five: '5',
  six: '6', sept: '7', seven: '7', huit: '8', eight: '8', neuf: '9', nine: '9', dix: '10', ten: '10', onze: '11', eleven: '11',
  douze: '12', twelve: '12', treize: '13', thirteen: '13', quatorze: '14', fourteen: '14', quinze: '15', fifteen: '15',
  seize: '16', sixteen: '16', vingt: '20', twenty: '20', trente: '30', thirty: '30', quarante: '40', forty: '40',
  cinquante: '50', fifty: '50', soixante: '60', sixty: '60', cent: '100', hundred: '100', mille: '1000', thousand: '1000',
};
const NEGATIONS = new Set('pas jamais rien aucun aucune personne guere sans non not never no none nothing nobody nor without cannot t nunca nada nadie ningun sin nicht nie nichts kein keine ohne non mai niente nessuno senza nao nunca'.split(' '));
/** « don't » se découpe en « don » et « t » : seul, ce « t » vaut une négation en anglais. */
const isNegation = (word: string, previous: string | undefined): boolean =>
  word === 't' ? previous !== undefined && /(n|can)$/.test(previous) : NEGATIONS.has(word);
/** Hésitations : personne ne les recopie dans une citation. */
const FILLERS = new Set('euh heu hum hein ben bah uh um uhm erm hmm mhm ah oh'.split(' '));

interface Token {
  word: string;
  /** Forme commune aux nombres écrits en lettres et en chiffres. */
  plain: string;
  from: number;
  to: number;
}

function tokens(flat: string, from = 0): Token[] {
  const out: Token[] = [];
  eachWord(flat, (word, start) => out.push({ word, plain: NUMBERS[word] ?? word, from: from + start, to: from + start + word.length }));
  return out;
}

const weightOf = (tokens: Token[], i: number): number => {
  const { word } = tokens[i]!;
  if (isNegation(word, tokens[i - 1]?.word) || /\d/.test(tokens[i]!.plain)) return 1.2;
  if (word.length < 2) return 0.15;
  return isStopword(word) ? 0.4 : 1;
};

const alike = (a: string, b: string): boolean =>
  inflections(a).includes(b) || (a.length > 3 && b.length > 3 && (soundsLike(a, b) || (phoneticKey(a) === phoneticKey(b) && a[0] === b[0])));

const LONGEST = 90;
/** En dessous, trop de mots diffèrent pour parler de la même phrase. */
const CLOSE = 0.7;

export class QuoteCheck {
  private readonly quote: Token[];
  private readonly raw: string;
  /** Coupures annoncées par « […] » : on peut avoir dit autre chose entre-temps. */
  private readonly gaps = new Set<number>();
  private readonly weights: number[];
  private readonly total: number;
  private readonly wanted = new Map<string, number[]>();
  private readonly worth: number[];

  constructor(text: string, vocabulary: Vocabulary) {
    this.raw = text.replace(/\s+/g, ' ').trim();
    this.quote = tokens(normalize(this.raw)).slice(0, LONGEST);
    for (let i = 1; i < this.quote.length; i++) {
      if (/…|\.{3}/.test(this.raw.slice(this.quote[i - 1]!.to, this.quote[i]!.from))) this.gaps.add(i);
    }
    this.weights = this.quote.map((_, i) => weightOf(this.quote, i));
    this.total = this.weights.reduce((a, b) => a + b, 0) || 1;
    this.worth = this.quote.map(({ word }, i) => this.weights[i]! * Math.log(1 + vocabulary.size / (1 + vocabulary.count(word))));
    this.quote.forEach(({ word, plain }, i) => {
      for (const form of new Set([word, plain, ...inflections(word)])) this.wanted.set(form, [...(this.wanted.get(form) ?? []), i]);
    });
  }

  /** Trop court pour être une citation : un ou deux mots se trouvent partout. */
  get usable(): boolean {
    return this.quote.length >= 3 && this.quote.some(({ word }) => !isStopword(word));
  }

  /** Endroits d'une vidéo qui partagent assez de mots avec la citation, avec leur note. */
  scout(doc: Doc): { doc: Doc; from: number; to: number; score: number }[] {
    const found: { at: number; which: number[]; index: number }[] = [];
    let index = 0;
    eachWord(doc.flat, (word, start) => {
      const which = this.wanted.get(word) ?? this.wanted.get(NUMBERS[word] ?? '');
      if (which) found.push({ at: start, which, index });
      index++;
    });
    const span = Math.ceil(this.quote.length * 1.7) + 4 + this.gaps.size * 120;
    const all = this.worth.reduce((a, b) => a + b, 0);
    const held = new Int32Array(this.quote.length);
    let sum = 0;
    let left = 0;
    const out: { doc: Doc; from: number; to: number; score: number }[] = [];
    for (let right = 0; right < found.length; right++) {
      for (const q of found[right]!.which) if (held[q]!++ === 0) sum += this.worth[q]!;
      while (found[right]!.index - found[left]!.index >= span) {
        for (const q of found[left]!.which) if (--held[q]! === 0) sum -= this.worth[q]!;
        left++;
      }
      const score = sum / all;
      if (score < 0.4) continue;
      const from = found[left]!.at;
      const last = out.at(-1);
      // Fenêtres qui se chevauchent : on garde la meilleure.
      if (last && from <= last.to) {
        if (score > last.score) out[out.length - 1] = { doc, from, to: found[right]!.at + 1, score };
      } else out.push({ doc, from, to: found[right]!.at + 1, score });
    }
    return out;
  }

  /** Aligne la citation, mot à mot, sur ce qui a été dit autour d'un endroit. */
  prove(doc: Doc, from: number, to: number): Proof | undefined {
    const room = 40 + this.raw.length * 0.5;
    const start = doc.flat.lastIndexOf(' ', Math.max(0, from - room)) + 1;
    const said = tokens(doc.flat.slice(start, to + room), start);
    const { quote, weights } = this;
    const n = quote.length;
    const m = said.length;
    const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    const move = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); // 1 : en face, 2 : non dit, 3 : en plus
    for (let i = 1; i <= n; i++) {
      cost[i]![0] = cost[i - 1]![0]! + weights[i - 1]!;
      move[i]![0] = 2;
    }
    const extra = said.map((s, j) => (FILLERS.has(s.word) ? 0.02 : 0.45 * weightOf(said, j)));
    const facing = (i: number, j: number): number => {
      const a = quote[i]!;
      const b = said[j]!;
      if (a.plain === b.plain) return 0;
      if (alike(a.word, b.word)) return 0.12 * weights[i]!;
      return Math.max(weights[i]!, weightOf(said, j)) * 1.15;
    };
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const options = [
          cost[i - 1]![j - 1]! + facing(i - 1, j - 1),
          cost[i - 1]![j]! + weights[i - 1]!,
          // Ce qui est dit après la fin de la citation ne compte pas, ni ce qu'une coupure annonce.
          cost[i]![j - 1]! + (i === n ? 0 : this.gaps.has(i) ? 0.01 : extra[j - 1]!),
        ];
        let best = 0;
        for (let k = 1; k < 3; k++) if (options[k]! < options[best]! - 1e-9) best = k;
        cost[i]![j] = options[best]!;
        move[i]![j] = best + 1;
      }
    }

    const steps: { change: Change; a?: number; b?: number }[] = [];
    let i = n;
    let j = m;
    while (i > 0) {
      const how = move[i]![j]!;
      if (how === 1) {
        i--;
        j--;
        const [a, b] = [quote[i]!, said[j]!];
        steps.push({ change: a.word === b.word || a.plain === b.plain ? 'same' : alike(a.word, b.word) ? 'near' : 'changed', a: i, b: j });
      } else if (how === 2) steps.push({ change: 'missing', a: --i });
      else {
        j--;
        if (i < n) steps.push({ change: 'added', b: j });
      }
    }
    steps.reverse();
    const heard = steps.filter((s) => s.b !== undefined && s.change !== 'added').map((s) => s.b!);
    if (!heard.length) return undefined;
    const first = said[heard[0]!]!;
    const last = said[heard.at(-1)!]!;

    const likeness = Math.max(0, 1 - cost[n]![m]! / this.total);
    if (likeness < 0.45) return undefined;
    const kept = steps.filter((s) => s.change !== 'added' || !FILLERS.has(said[s.b!]!.word));
    const strict = kept.every((s) => s.change === 'same' || (s.change === 'added' && this.inGap(steps, s)));

    const alarms = new Set<Proof['alarms'][number]>();
    for (const s of kept) {
      if (s.change === 'same' || this.inGap(steps, s)) continue;
      for (const [list, k] of [[quote, s.a], [said, s.b]] as const) {
        if (k === undefined) continue;
        if (isNegation(list[k]!.word, list[k - 1]?.word)) alarms.add('negation');
        if (s.change !== 'near' && /\d/.test(list[k]!.plain) && !/^1$/.test(list[k]!.plain)) alarms.add('number');
      }
    }

    // Les mots voisins qui changent de la même façon forment un seul morceau.
    const pieces: Piece[] = [];
    const ends = { asked: -1, said: -1 };
    for (const s of steps) {
      // Une hésitation n'est pas une différence.
      const change = s.change === 'added' && FILLERS.has(said[s.b!]!.word) ? 'same' : s.change;
      const last = pieces.at(-1);
      const joined = last?.change === change && (last.asked === undefined) === (s.a === undefined) && (last.said === undefined) === (s.b === undefined);
      const piece: Piece = joined ? last : { change };
      if (!joined) pieces.push(piece);
      const extend = (key: 'asked' | 'said', gap: 'beforeAsked' | 'beforeSaid', text: string, { from, to }: Token) => {
        const between = ends[key] < 0 ? '' : text.slice(ends[key], from).replace(/\s+/g, ' ');
        if (piece[key] === undefined) piece[gap] = between;
        piece[key] = piece[key] === undefined ? text.slice(from, to) : piece[key] + between + text.slice(from, to);
        ends[key] = to;
      };
      if (s.a !== undefined) extend('asked', 'beforeAsked', this.raw, quote[s.a]!);
      if (s.b !== undefined) extend('said', 'beforeSaid', doc.raw, said[s.b]!);
    }
    const [a, b] = [first.from, last.to];
    const line = floorIndex(doc.offsets, a);
    const lastLine = floorIndex(doc.offsets, b - 1);
    const text = doc.raw.slice(a, b).replace(/\s/g, ' ');
    const around = (x: number, y: number) => doc.raw.slice(Math.max(0, x), y).replace(/\s+/g, ' ');
    return {
      verdict: strict ? 'exact' : likeness >= CLOSE ? 'close' : 'loose',
      likeness,
      pieces,
      alarms: [...alarms],
      before: around(a - 160, a).replace(/^\S*\s/, ''),
      after: around(b, b + 160).replace(/\s\S*$/, ''),
      hit: {
        videoId: doc.meta.id,
        time: timeAt(doc, a),
        until: timeAt(doc, b),
        line,
        lastLine,
        text,
        marks: [[0, text.length]],
        count: 1,
        score: likeness,
      },
    };
  }

  /** Mot prononcé à l'endroit d'une coupure annoncée par la citation. */
  private inGap(steps: { change: Change; a?: number }[], step: { change: Change; a?: number }): boolean {
    if (step.change !== 'added' || !this.gaps.size) return false;
    const next = steps.slice(steps.indexOf(step)).find((s) => s.a !== undefined)?.a;
    return next !== undefined && this.gaps.has(next);
  }
}
