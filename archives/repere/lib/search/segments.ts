import { inflections } from '../text/normalize';
import { isStopword } from '../text/stopwords';
import { timeAt, type Doc } from './corpus';
import { evaluate, type Forest } from './forest';
import model from './topic-model.json';
import { eachWord } from './vocabulary';

/** Une phrase, ou à défaut de ponctuation une dizaine de mots. */
export interface Unit {
  /** Positions dans le texte de la vidéo. */
  from: number;
  to: number;
  time: number;
  /** Mots porteurs de sens, au singulier. */
  words: string[];
  /** Tous les mots. */
  all: string[];
}

const LONGEST = 26;
const SHORTEST = 4;

/** Une seule forme pour le singulier et le pluriel. */
const roots = new Map<string, string>();
export function root(word: string): string {
  let found = roots.get(word);
  if (!found) {
    found = inflections(word).reduce((a, b) => (b.length < a.length ? b : a)).slice(0, 9);
    if (roots.size > 200_000) roots.clear();
    roots.set(word, found);
  }
  return found;
}

/** Découpe une vidéo en unités courtes, entre lesquelles un sujet peut commencer ou finir. */
export function units(doc: Doc): Unit[] {
  const out: Unit[] = [];
  let from = -1;
  let to = 0;
  let all: string[] = [];
  let list: string[] = [];
  const close = () => {
    if (from >= 0) out.push({ from, to, time: timeAt(doc, from), words: list, all });
    from = -1;
    all = [];
    list = [];
  };
  eachWord(doc.flat, (word, start) => {
    if (from >= 0) {
      const between = doc.raw.slice(to, start);
      const stop = /[.!?…»♪\]]/.test(between) && !/^\.\S/.test(between);
      if ((stop && all.length >= SHORTEST) || all.length >= LONGEST) close();
    }
    if (from < 0) from = start;
    to = start + word.length;
    all.push(word);
    if (word.length > 2 && !isStopword(word, doc.lang) && !/^\d+$/.test(word)) list.push(root(word));
  });
  close();
  return out;
}

const CUES = new Map(Object.entries(model.cues.words));

/** Combien le début de l'unité, et la fin de la précédente, ressemblent à un changement de sujet. */
function cue(before: Unit | undefined, unit: Unit): number {
  const start = unit.all.slice(0, 7);
  const seen = new Set(start.map((w) => `s:${w}`));
  for (let i = 0; i < Math.min(3, start.length - 1); i++) seen.add(`s2:${start[i]} ${start[i + 1]}`);
  for (const w of before?.all.slice(-5) ?? []) seen.add(`p:${w}`);
  let sum = model.cues.base;
  for (const key of seen) sum += CUES.get(key) ?? 0;
  return sum;
}

/** Premier indice `i` tel que `sorted[i] >= value`. */
export function ceilIndex(sorted: ArrayLike<number>, value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const tally = (list: Unit[], from: number, to: number): Map<string, number> => {
  const out = new Map<string, number>();
  for (let i = from; i < to; i++) for (const w of list[i]!.words) out.set(w, (out.get(w) ?? 0) + 1);
  return out;
};

const TOKEN = /[\p{L}\p{N}_'’-]+/gu;

/**
 * Probabilité qu'un nouveau sujet commence à chaque unité, rapportée à la moyenne
 * de la vidéo : 1 pour un endroit ordinaire, 5 ou plus pour une vraie rupture.
 *
 * Le modèle a appris sur des vidéos découpées en chapitres par leurs auteurs
 * (voir docs/eviter-un-sujet.md). Ses mesures : des mots qui apparaissent ou
 * disparaissent, un vocabulaire qui change, un nom nouveau, une formule de transition.
 */
export function borders(doc: Doc, list: Unit[]): Float64Array {
  const n = list.length;
  const times = list.map((u) => u.time);
  const { end } = doc;

  const places = new Map<string, Set<number>>();
  const first = new Map<string, number>();
  const last = new Map<string, number>();
  const counts = new Map<string, number>();
  list.forEach((u, i) => {
    for (const w of u.words) {
      if (!first.has(w)) {
        first.set(w, i);
        places.set(w, new Set());
      }
      last.set(w, i);
      counts.set(w, (counts.get(w) ?? 0) + 1);
      places.get(w)!.add(Math.floor(u.time / 30));
    }
  });
  const slices = Math.max(1, Math.floor(end / 30));
  const idf = new Map([...places].map(([w, set]) => [w, Math.log(1 + slices / set.size)]));

  const born = new Float64Array(n + 1);
  const died = new Float64Array(n + 1);
  for (const [w, count] of counts) {
    const a = first.get(w)!;
    const b = last.get(w)!;
    if (count < 2 || times[b]! - times[a]! <= 4) continue;
    born[a + 1]! += idf.get(w)!;
    if (b + 2 <= n) died[b + 2]! += idf.get(w)!;
  }
  for (let i = 1; i <= n; i++) {
    born[i]! += born[i - 1]!;
    died[i]! += died[i - 1]!;
  }
  const usualBorn = born[n]! / Math.max(1, end) + 1e-6;
  const usualDied = died[n]! / Math.max(1, end) + 1e-6;

  /** Ressemblance du vocabulaire juste avant et juste après, et creux par rapport aux environs. */
  const compared = [20, 45, 100].map((span) => {
    const cos = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const left = tally(list, ceilIndex(times, times[i]! - span), i);
      const right = tally(list, i, ceilIndex(times, times[i]! + span));
      let dot = 0;
      let l = 0;
      let r = 0;
      for (const [w, c] of left) {
        const weight = idf.get(w)! ** 2;
        l += c * weight;
        const other = right.get(w);
        if (other) dot += Math.sqrt(c * other) * weight;
      }
      for (const [w, c] of right) r += c * idf.get(w)! ** 2;
      cos[i] = l && r ? dot / Math.sqrt(l * r) : 0.3;
    }
    const depth = new Float64Array(n);
    const highest = (from: number, to: number) => {
      let top = -Infinity;
      for (let i = from; i < to; i++) top = Math.max(top, cos[i]!);
      return top;
    };
    for (let i = 0; i < n; i++) {
      const before = highest(ceilIndex(times, times[i]! - span * 1.5), i + 1);
      const after = highest(i, Math.max(i + 1, ceilIndex(times, times[i]! + span * 1.5)));
      depth[i] = before + after - 2 * cos[i]!;
    }
    return { cos, depth };
  });

  const known = new Set<string>();
  const names: number[] = [];
  const digits: number[] = [];
  for (const u of list) {
    const tokens = doc.raw.slice(u.from, u.to).match(TOKEN) ?? [];
    let fresh = 0;
    tokens.slice(1, 14).forEach((x) => {
      if (x.length > 2 && x[0] !== x[0]!.toLowerCase() && !known.has(x.toLowerCase())) fresh++;
    });
    for (const x of tokens) known.add(x.toLowerCase());
    names.push(Math.min(fresh, 3));
    digits.push(tokens.slice(0, 8).some((x) => /^\d+$/.test(x)) ? 1 : 0);
  }

  const out = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const t = times[i]!;
    const births = (w: number) => (born[ceilIndex(times, t + w)]! - born[i]!) / w / usualBorn;
    const deaths = (w: number) => (died[i + 1]! - died[ceilIndex(times, t - w)]!) / w / usualDied;
    const score = evaluate(model.border as Forest, [
      births(12), deaths(12), births(30), deaths(30),
      ...compared.flatMap(({ cos, depth }) => [cos[i]!, depth[i]!]),
      names[i]!, names[i + 1] ?? 0, digits[i]!,
      Math.min(list[i]!.all.length, 30) / 10, i ? Math.min(list[i - 1]!.all.length, 30) / 10 : 1,
      Math.exp(-t / 60), Math.exp(-(end - t) / 60),
      cue(list[i - 1], list[i]!),
    ]);
    out[i] = score;
    sum += score;
  }
  const mean = sum / n + 1e-9;
  return out.map((p) => p / mean);
}
