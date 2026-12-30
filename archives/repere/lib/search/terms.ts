import { inflections } from '../text/normalize';
import { commonness, determinersOf, objectsOf } from '../text/everyday';
import { isStopword } from '../text/stopwords';
import type { Doc } from './corpus';
import { NOISE } from './keywords';
import { eachWord } from './vocabulary';

/** Un nom propre ou une notion, avec toutes ses façons d'être dit. */
export interface Term {
  /** Tel qu'à afficher. */
  text: string;
  /** Suites de mots normalisés à reconnaître. */
  forms: string[];
  name: boolean;
  count: number;
  score: number;
}

interface Stat {
  count: number;
  videos: number;
  last: number;
  /** Apparitions ailleurs qu'en début de phrase, et parmi elles celles avec une majuscule. */
  inside: number;
  upper: number;
  /** Apparitions juste après un déterminant. */
  led: number;
  /** Apparitions juste avant un article : c'est alors souvent un verbe. */
  leads: number;
}
interface Run {
  count: number;
  text: string;
}

/** Petits mots admis au milieu d'un nom : « Guerre de Cent Ans », « The Last of Us ». */
const LINKS = new Set('de du des la le les d l of the von van der del di da'.split(' '));
const UPPER = /\p{Lu}/u;
/** Ce qui peut séparer deux mots d'un même nom. */
const JOINED = /^(?:[\s'’-]| & )$/;
const LONGEST = 6;
/** Part des vidéos à partir de laquelle une langue compte dans l'ensemble. */
const SPOKEN = 0.05;
/** Un mot plus souvent suivi que précédé d'un article, et au moins à ce point, est un verbe. */
const VERB = 0.2;
/** Le second mot d'une notion n'a jamais d'article devant lui : il en faut davantage derrière. */
const VERB_IN_PAIR = 0.45;

const isDigits = (word: string): boolean => /^\d+$/.test(word);
const opensAt = (raw: string, start: number): boolean => {
  let i = start - 1;
  while (i >= 0 && /[\s«"“(¿¡'’-]/.test(raw[i]!)) i--;
  return i < 0 || /[.!?…:>\])♪]/.test(raw[i]!);
};

/** Une vidéo en capitales, ou sans aucune, n'apprend rien sur les noms propres. */
function hasCase(doc: Doc): boolean {
  let upper = 0;
  let all = 0;
  eachWord(doc.flat, (_, start) => {
    all++;
    if (UPPER.test(doc.raw[start]!)) upper++;
  });
  return upper > 0 && upper < all * 0.4;
}

/** Relève les noms propres et les notions d'un ensemble de vidéos, dans leur graphie la plus courante. */
export class Lexicon {
  private readonly stats = new Map<string, Stat>();
  private readonly runs = new Map<string, Run>();
  /** Suites qui ouvrent une phrase : leur majuscule ne prouve rien. */
  private readonly openings = new Map<string, Run>();
  private readonly pairs = new Map<string, Run>();
  private readonly languages = new Map<string | undefined, number>();
  private seen = 0;

  absorb(doc: Doc): void {
    const mark = ++this.seen;
    this.languages.set(doc.lang, (this.languages.get(doc.lang) ?? 0) + 1);
    const { raw } = doc;
    const cased = hasCase(doc);
    const leading = determinersOf(doc.lang);
    const objects = objectsOf(doc.lang);
    let run: { word: string; start: number; end: number }[] = [];
    /** Nombre de mots de liaison en fin de suite, à retirer s'aucun nom ne les suit. */
    let hanging = 0;
    let opened = false;
    const close = () => {
      if (hanging) run = run.slice(0, -hanging);
      if (opened && run.length && isStopword(run[0]!.word, doc.lang)) {
        run = run.slice(1);
        opened = false;
        while (run.length && LINKS.has(run[0]!.word) && !UPPER.test(raw[run[0]!.start]!)) run = run.slice(1);
      }
      if (run.length > 1 && run.length <= LONGEST) {
        const key = run.map((r) => r.word).join(' ');
        const into = opened ? this.openings : this.runs;
        const known = into.get(key);
        if (known) known.count++;
        else into.set(key, { count: 1, text: raw.slice(run[0]!.start, run.at(-1)!.end).replace(/\s+/g, ' ') });
      }
      run = [];
      hanging = 0;
    };

    let before = { word: '', end: -1, plain: false };
    let earlier = '';
    let previous: Stat | undefined;
    eachWord(doc.flat, (word, start) => {
      const end = start + word.length;
      const between = before.end < 0 ? '.' : raw.slice(before.end, start);
      const joined = JOINED.test(between);
      const upper = cased && UPPER.test(raw[start]!);
      const opens = !joined && opensAt(raw, start);

      let stat = this.stats.get(word);
      if (!stat) this.stats.set(word, (stat = { count: 0, videos: 0, last: 0, inside: 0, upper: 0, led: 0, leads: 0 }));
      if (joined && previous && objects?.has(word)) previous.leads++;
      previous = stat;
      stat.count++;
      if (stat.last !== mark) {
        stat.last = mark;
        stat.videos++;
      }
      if (!opens) {
        stat.inside++;
        if (upper) stat.upper++;
        if (leading?.has(before.word)) stat.led++;
      }

      if (cased) {
        if (!joined) close();
        if (upper && (word.length > 1 || run.length)) {
          if (!run.length) opened = opens;
          run.push({ word, start, end });
          hanging = 0;
        } else if (run.length && isDigits(word) && word.length < 5) {
          run.push({ word, start, end });
          hanging = 0;
        } else if (run.length && LINKS.has(word) && hanging < 2) {
          run.push({ word, start, end });
          hanging++;
        } else close();
      }

      // Notions en deux mots : « trou noir », « taux de change ».
      const plain = word.length > 2 && !isDigits(word) && commonness(word, doc.lang) < 3;
      if (joined && plain) {
        const link = !before.plain && (before.word === 'de' || before.word === 'd' || before.word === 'of') && earlier;
        const first = before.plain ? before.word : link || '';
        if (first) {
          const key = before.plain ? `${first} ${word}` : `${first} ${before.word} ${word}`;
          const known = this.pairs.get(key);
          if (known) known.count++;
          else if (this.pairs.size < 600_000) {
            const from = before.plain ? before.end - first.length : raw.lastIndexOf(' ', before.end - before.word.length - 2) + 1;
            this.pairs.set(key, { count: 1, text: raw.slice(from, end).replace(/\s+/g, ' ') });
          }
        }
      }
      earlier = joined && before.plain ? before.word : '';
      before = { word, end, plain };
    });
    close();
  }

  private get language(): string | undefined {
    return [...this.languages].sort((a, b) => b[1] - a[1])[0]?.[0];
  }

  private get spoken(): (string | undefined)[] {
    return [...this.languages].filter(([, n]) => n >= this.seen * SPOKEN).map(([lang]) => lang);
  }

  /** Un mot banal dans une seule des langues parlées reste banal. */
  private common(word: string, spoken: (string | undefined)[]): number {
    return Math.max(0, ...spoken.map((lang) => commonness(word, lang)));
  }

  private isVerb(words: string[], least = VERB): boolean {
    let [leads, led, count] = [0, 0, 0];
    for (const word of words) {
      const s = this.stats.get(word);
      leads += s?.leads ?? 0;
      led += s?.led ?? 0;
      count += s?.count ?? 0;
    }
    return leads > count * least && leads > led;
  }

  /** Un mot est un nom propre s'il garde sa majuscule au milieu des phrases. */
  private isName(word: string): boolean {
    const s = this.stats.get(word);
    return s !== undefined && s.upper > 0 && s.upper >= s.inside * 0.6;
  }

  private names(least: number): Term[] {
    const { spoken } = this;
    const phrases = new Map<string, Run>([...this.runs].map(([key, r]) => [key, { ...r }]));
    for (const [key, r] of this.openings) {
      const rest = key.slice(key.indexOf(' ') + 1);
      const known = phrases.get(key) ?? (this.isName(key.slice(0, key.indexOf(' '))) ? r : phrases.get(rest));
      if (known === r) phrases.set(key, { ...r });
      else if (known) known.count += r.count;
    }
    // Un nombre ou un mot de trop entendu une seule fois n'est pas un nom.
    for (const [key, r] of phrases) if (r.count < 2 && /\d/.test(key)) phrases.delete(key);

    // Un nom long rarement dit rejoint sa forme courte et courante.
    const byLength = [...phrases].sort((a, b) => a[0].length - b[0].length);
    for (const [short, r] of byLength) {
      for (const [long, other] of byLength) {
        if (long.length <= short.length || !phrases.has(long) || !phrases.has(short)) continue;
        if (!` ${long} `.includes(` ${short} `)) continue;
        if (other.count * 3 <= r.count) phrases.delete(long);
      }
      if (byLength.length > 3_000) break;
    }

    const inside = new Map<string, { count: number; ending: [string, number][] }>();
    for (const [key, r] of phrases) {
      const parts = key.split(' ');
      parts.forEach((part, i) => {
        const known = inside.get(part) ?? { count: 0, ending: [] };
        known.count += r.count;
        if (i === parts.length - 1) known.ending.push([key, r.count]);
        inside.set(part, known);
      });
    }

    const out = new Map<string, Term>();
    for (const [key, r] of phrases) {
      const parts = key.split(' ').filter((p) => !LINKS.has(p));
      if (r.count < least || parts.every((p) => this.common(p, spoken) > 1) || parts.some((p) => NOISE.has(p))) continue;
      out.set(key, { text: r.text, forms: [key], name: true, count: r.count, score: 0 });
    }
    for (const [word, s] of this.stats) {
      if (word.length < 3 || !this.isName(word) || isDigits(word) || NOISE.has(word)) continue;
      const held = inside.get(word);
      const alone = s.count - (held?.count ?? 0);
      if (alone <= 0 && held) continue;
      const best = held?.ending.sort((a, b) => b[1] - a[1])[0];
      const total = held?.ending.reduce((n, [, c]) => n + c, 0) ?? 0;
      // « Macron » seul désigne la même personne qu'« Emmanuel Macron ».
      if (best && out.has(best[0]) && best[1] >= total * 0.7 && !best[0].split(' ').some((p) => LINKS.has(p))) {
        const phrase = out.get(best[0])!;
        phrase.forms.push(word);
        phrase.count += alone;
        continue;
      }
      // Un mot isolé dit une seule fois doit être long et rare : les hésitations ont aussi des majuscules.
      const level = this.common(word, spoken);
      if (level > 1 || (s.upper < 2 && (level || word.length < 4 || this.isVerb([word])))) continue;
      out.set(word, { text: '', forms: [word], name: true, count: alone, score: 0 });
    }
    // « Game Award » et « Game Awards » : une seule entrée, sous la forme la plus dite.
    for (const [key, term] of out) {
      const plural = out.get(`${key}s`);
      if (!plural) continue;
      const [keep, drop] = plural.count > term.count ? [plural, term] : [term, plural];
      keep.forms.push(...drop.forms);
      keep.count += drop.count;
      out.delete(drop === term ? key : `${key}s`);
    }
    return [...out.values()].filter((term) => term.count >= least);
  }

  private notions(least: number): Term[] {
    const { spoken } = this;
    const checked = spoken.every((lang) => determinersOf(lang));
    const out: Term[] = [];
    const taken = new Set<string>();
    const part = new Map<string, number>();

    for (const [key, r] of [...this.pairs].filter(([, p]) => p.count >= Math.max(3, least)).sort((a, b) => b[1].count - a[1].count)) {
      const parts = key.split(' ');
      const [first, last] = [parts[0]!, parts.at(-1)!];
      if (taken.has(key) || this.isName(first) || this.isName(last)) continue;
      const a = this.stats.get(first)!;
      const b = this.stats.get(last)!;
      // Deux mots qui vont ensemble plus souvent que séparément.
      if (r.count < 0.3 * Math.min(a.count, b.count) || this.common(first, spoken) + this.common(last, spoken) > 3) continue;
      if (checked && (a.led < a.inside * 0.25 || this.isVerb([last], VERB_IN_PAIR))) continue;
      const forms = [key];
      for (const f of inflections(first)) for (const l of inflections(last)) forms.push([f, ...parts.slice(1, -1), l].join(' '));
      const all = [...new Set(forms)].filter((f) => f === key || this.pairs.has(f));
      const count = all.reduce((n, f) => n + (this.pairs.get(f)?.count ?? 0), 0);
      for (const f of all) taken.add(f);
      for (const w of [first, last]) part.set(w, (part.get(w) ?? 0) + count);
      out.push({ text: r.text.toLocaleLowerCase(), forms: all, name: false, count, score: 0 });
    }

    const needed = [least, least * 2, least * 5];
    for (const [word, s] of [...this.stats].filter(([, x]) => x.count >= 2).sort((a, b) => b[1].count - a[1].count)) {
      if (taken.has(word) || word.length < 4 || isDigits(word) || NOISE.has(word)) continue;
      const forms = inflections(word).filter((f) => this.stats.has(f) && !taken.has(f));
      for (const f of forms) taken.add(f);
      const level = Math.max(...forms.map((f) => this.common(f, spoken)));
      if (level > 2 || forms.some((f) => this.isName(f))) continue;
      const sum = (pick: (x: Stat) => number) => forms.reduce((n, f) => n + pick(this.stats.get(f)!), 0);
      const count = sum((x) => x.count) - (part.get(word) ?? 0);
      if (count < needed[level]!) continue;
      if (checked && (sum((x) => x.led) < sum((x) => x.inside) * 0.3 || this.isVerb(forms))) continue;
      out.push({ text: '', forms, name: false, count, score: 0 });
    }
    return out;
  }

  /** Les termes les plus marquants, du plus au moins important. */
  terms({ names, notions, limit }: { names: number; notions: number; limit: number }): Term[] {
    const { language: lang, spoken } = this;
    // En allemand, tous les noms communs ont une majuscule : on ne peut pas trier.
    const proper = lang !== 'de';
    const all = [...this.names(names).map((term) => ({ ...term, name: proper })), ...this.notions(notions)];
    for (const term of all) {
      const parts = term.forms[0]!.split(' ');
      const level = Math.min(...parts.map((p) => this.common(p, spoken)));
      term.score = term.count ** 0.7 * [3.5, 2.1, 1.3, 0.5][level]! * (term.name ? 1.6 : 1) * (parts.length > 1 ? 1.4 : 1);
    }
    return all.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

/** Repère des termes dans une vidéo : à chaque endroit, le plus long l'emporte. */
export class Finder {
  private readonly starts = new Map<string, { words: string[]; term: number }[]>();

  constructor(forms: string[][]) {
    forms.forEach((list, term) => {
      for (const form of list) {
        const [first, ...rest] = form.split(' ');
        const known = this.starts.get(first!) ?? [];
        known.push({ words: rest, term });
        this.starts.set(first!, known);
      }
    });
    for (const list of this.starts.values()) list.sort((a, b) => b.words.length - a.words.length);
  }

  scan(doc: Doc, visit: (term: number, from: number, to: number) => void): void {
    const words: string[] = [];
    const at: number[] = [];
    eachWord(doc.flat, (word, start) => {
      words.push(word);
      at.push(start);
    });
    for (let i = 0; i < words.length; i++) {
      const found = this.starts.get(words[i]!)?.find((c) => c.words.every((w, k) => words[i + 1 + k] === w));
      if (!found) continue;
      const last = i + found.words.length;
      visit(found.term, at[i]!, at[last]! + words[last]!.length);
      i = last;
    }
  }
}
