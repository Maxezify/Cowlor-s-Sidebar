import { inflections, normalize, words as split } from '../text/normalize';
import { floorIndex, type Doc } from './corpus';
import { evaluate, type Forest } from './forest';
import { Ear } from './fuzzy';
import { toMatcher, type Matcher } from './query';
import { borders, ceilIndex, root, units, type Unit } from './segments';
import model from './topic-model.json';
import { Vocabulary } from './vocabulary';

/** Un moment à éviter. */
export interface Zone {
  start: number;
  end: number;
  /** Premier nom du sujet, tel que l'utilisateur l'a écrit. */
  topic: string;
  /** Nombre de fois où le sujet y est nommé. */
  mentions: number;
  /** Faux pour un mot dit en passant, au milieu d'autre chose. */
  story: boolean;
}

export interface Avoidance {
  zones: Zone[];
  /** Sujets qui occupent presque toute la vidéo. */
  whole: string[];
}

export interface AvoidOptions {
  /** Coupe plus large : on entend moins le sujet, on perd un peu plus du reste. */
  wide: boolean;
  /** Évite aussi les mots dits en passant. */
  passing: boolean;
}

/** Au-dessus de cette probabilité, un instant fait partie du sujet. */
const WIDE = 0.2;
const TIGHT = 0.35;
/** Ce que coûte un changement d'avis : évite les coupures hachées. */
const SWITCH = 3;
const NEVER = 900;

/** Mots proches du sujet : ceux que l'on entend autour de son nom. */
function evidence(list: Unit[], mentions: number[], names: Set<string>): Float64Array {
  const n = list.length;
  const found = new Map<string, number>();
  for (const u of list) for (const w of new Set(u.words)) found.set(w, (found.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log(1 + n / found.get(w)!);
  const profile = new Map<string, number>();
  for (const m of mentions) {
    for (let j = Math.max(0, m - 3); j < Math.min(n, m + 6); j++) {
      for (const w of list[j]!.words) if (!names.has(w)) profile.set(w, (profile.get(w) ?? 0) + idf(w));
    }
  }
  const norm = Math.sqrt([...profile.values()].reduce((s, x) => s + x * x, 0)) + 1e-9;
  return Float64Array.from(list, (u) => {
    let dot = 0;
    let own = 0;
    for (const w of new Set(u.words)) {
      const weight = idf(w);
      own += weight * weight;
      dot += (profile.get(w) ?? 0) * weight;
    }
    return own ? dot / (norm * (Math.sqrt(own) + 1e-9)) : 0;
  });
}

/** Pour chaque unité, la probabilité que l'on y parle du sujet. */
function closeness(doc: Doc, list: Unit[], border: Float64Array, mentions: number[], names: Set<string>): Float64Array {
  const n = list.length;
  const times = list.map((u) => u.time);
  const at = mentions.map((m) => times[m]!);
  const near = evidence(list, mentions, names);
  const crossed = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) crossed[i + 1] = crossed[i]! + border[i]!;
  const steepest = (from: number, to: number) => {
    let top = 0;
    for (let i = from; i < to; i++) top = Math.max(top, border[i]!);
    return top;
  };
  /** Une rupture juste avant le nom annonce qu'il ouvre un nouveau sujet. */
  const opening = mentions.map((m) => steepest(ceilIndex(times, times[m]! - 12), m + 1));
  const within = (t: number, span: number) => ceilIndex(at, t + span) - ceilIndex(at, t - span);
  const log = Math.log1p;

  /** Plus forte rupture entre chaque unité et la prochaine mention. */
  const ahead = new Float64Array(n);
  const named = new Set(mentions);
  for (let i = n - 2; i >= 0; i--) ahead[i] = Math.max(border[i + 1]!, named.has(i + 1) ? 0 : ahead[i + 1]!);

  const out = new Float64Array(n);
  let next = 0;
  let sinceLast = 0;
  for (let i = 0; i < n; i++) {
    const t = times[i]!;
    if (next < mentions.length && mentions[next] === i) {
      next++;
      sinceLast = 0;
    } else if (next) sinceLast = Math.max(sinceLast, border[i]!);
    const last = mentions[next - 1];
    const coming = last === i ? i : mentions[next];
    const sinceNext = coming === undefined ? 30 : coming === i ? 0 : ahead[i]!;
    let smooth = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) smooth += near[j]! / 7;
    const around = within(t, 180);
    out[i] = evaluate(model.topic as Forest, [
      log(last === undefined ? NEVER : Math.min(NEVER, t - times[last]!)),
      log(coming === undefined ? NEVER : Math.min(NEVER, times[coming]! - t)),
      log(last === undefined ? 60 : Math.min(60, crossed[i + 1]! - crossed[last + 1]!)),
      log(coming === undefined ? 60 : Math.min(60, crossed[coming + 1]! - crossed[i + 1]!)),
      log(last === undefined ? 30 : Math.min(60, sinceLast)),
      log(Math.min(60, sinceNext)),
      smooth,
      within(t, 60),
      around,
      mentions.length,
      border[i]!,
      near[i]!,
      last === undefined ? -1 : opening[next - 1]!,
      coming === undefined ? -1 : opening[last === i ? next - 1 : next]!,
      around / mentions.length,
    ]);
  }
  return out;
}

/** Meilleur découpage en « dedans » et « dehors », sans changer d'avis à chaque phrase (Viterbi). */
function stretches(belief: Float64Array, border: Float64Array, lasting: number[], threshold: number): [number, number][] {
  const n = belief.length;
  const came = new Uint8Array(n * 2);
  let outside = 0;
  let inside = -SWITCH;
  for (let i = 0; i < n; i++) {
    const cost = SWITCH * (1 + 2 * Math.exp(-border[i]! / 3));
    const gain = (belief[i]! - threshold) * Math.min(lasting[i]!, 30);
    const stepOut = inside - cost;
    const stepIn = outside - cost;
    if (stepOut > outside) came[i * 2] = 1;
    if (stepIn > inside) came[i * 2 + 1] = 1;
    [outside, inside] = [Math.max(outside, stepOut), Math.max(inside, stepIn) + gain];
  }
  const out: [number, number][] = [];
  let state = inside > outside ? 1 : 0;
  let to = n;
  for (let i = n - 1; i >= 0; i--) {
    if (!came[i * 2 + state]) continue;
    if (state) out.push([i, to]);
    else to = i;
    state = 1 - state;
  }
  if (state) out.push([0, to]);
  return out.reverse();
}

/** Des chapitres écrits par l'auteur valent mieux que n'importe quelle estimation. */
function snap(doc: Doc, from: number, to: number): [number, number] {
  const marks = [...doc.chapters.map((c) => c.start), doc.end];
  let start = from;
  let end = to;
  for (let i = 0; i + 1 < marks.length; i++) {
    const a = marks[i]!;
    const b = marks[i + 1]!;
    const shared = Math.min(to, b) - Math.max(from, a);
    if (shared <= 0) continue;
    // Chapitre surtout consacré au sujet : on le prend en entier. Simple débordement : on le rend.
    if (shared >= (b - a) * 0.5) {
      start = Math.min(start, a);
      end = Math.max(end, b);
    } else if (a <= from && b < to && b - from < 45) start = b;
    else if (b >= to && a > from && to - a < 45) end = a;
  }
  return end > start ? [start, end] : [from, to];
}

export interface Prepared {
  list: Unit[];
  border: Float64Array;
}

/** Le découpage ne dépend pas du sujet : inutile de le refaire quand un réglage change. */
const ready = new WeakMap<Doc, Prepared>();

export function prepare(doc: Doc): Prepared {
  const known = ready.get(doc);
  if (known) return known;
  const list = units(doc);
  const border = borders(doc, list);
  if (doc.chapters.length > 2 && list.length) {
    const times = list.map((u) => u.time);
    const opened = new Set(doc.chapters.map((c) => ceilIndex(times, c.start - 2)));
    border.forEach((p, i) => (border[i] = opened.has(i) ? Math.max(p, 25) : p * 0.4));
  }
  const made = { list, border };
  ready.set(doc, made);
  return made;
}

/** Moments consacrés à un sujet, d'après les endroits où il est nommé. */
export function stories(doc: Doc, { list, border }: Prepared, positions: number[], names: string[], wide: boolean): Omit<Zone, 'topic'>[] {
  if (!positions.length || !list.length) return [];
  const starts = list.map((u) => u.from);
  const mentions = [...new Set(positions.map((p) => floorIndex(starts, p)))].sort((a, b) => a - b);
  const skip = new Set(names.flatMap((name) => split(normalize(name))).map(root));
  const belief = closeness(doc, list, border, mentions, skip);
  const ends = [...list.slice(1).map((u) => u.time), Math.max(doc.end, list.at(-1)!.time + 1)];
  const lasting = list.map((u, i) => Math.max(0, ends[i]! - u.time));

  const out: Omit<Zone, 'topic'>[] = [];
  const covered = new Set<number>();
  for (const [from, to] of stretches(belief, border, lasting, wide ? WIDE : TIGHT)) {
    const inside = mentions.filter((m) => m >= from && m < to);
    let start = list[from]!.time;
    let end = ends[to - 1]!;
    if (!inside.length || end - start < 12) continue;
    if (doc.chapters.length > 2) [start, end] = snap(doc, start, end);
    for (const m of inside) covered.add(m);
    out.push({ start, end, mentions: inside.length, story: true });
  }
  for (const m of mentions) {
    if (!covered.has(m)) out.push({ start: list[m]!.time - 1, end: Math.min(ends[m]!, list[m]!.time + 15) + 0.5, mentions: 1, story: false });
  }
  return out;
}

/** Graphies à reconnaître : les noms donnés, et leurs déformations par les sous-titres automatiques. */
function matchersFor(names: string[], doc: Doc): Matcher[] {
  const vocabulary = new Vocabulary();
  vocabulary.absorb(doc);
  return names.flatMap((name) => {
    const parts = split(normalize(name));
    if (!parts.length) return [];
    const own = toMatcher({ text: name, kind: parts.length > 1 ? 'exact' : 'word' }, { whole: true });
    const ear = new Ear(name, vocabulary);
    ear.hear(vocabulary.words());
    ear.hearPairs(doc);
    ear.settle();
    const heard = ear
      .variants()
      .filter(({ text }) => !inflections(parts.join('')).includes(text) && isName(text, doc))
      .map(({ text }) => toMatcher({ text, kind: 'exact' }, { whole: true }));
    return [own, ...heard].filter((m) => m !== undefined);
  });
}

/** Une déformation n'est retenue que si elle est écrite comme un nom propre : « aide » ne doit pas passer pour « Hadès ». */
function isName(text: string, doc: Doc): boolean {
  const m = toMatcher({ text, kind: 'exact' }, { whole: true })?.pattern;
  if (!m) return false;
  let upper = 0;
  let all = 0;
  for (const { index } of doc.flat.matchAll(m)) {
    all++;
    if (/\p{Lu}/u.test(doc.raw[index]!)) upper++;
  }
  return upper * 2 > all;
}

export function findPositions(names: string[], doc: Doc): number[] {
  const out = new Set<number>();
  for (const { pattern } of matchersFor(names, doc)) for (const m of doc.flat.matchAll(pattern)) out.add(m.index);
  return [...out].sort((a, b) => a - b);
}

const titled = (names: string[], title: string): boolean => {
  const flat = normalize(title);
  return names.some((name) => {
    const m = toMatcher({ text: name, kind: 'exact' }, { whole: true });
    return m !== undefined && flat.search(new RegExp(m.pattern.source, 'u')) >= 0;
  });
};

/** Tout ce qu'il faut éviter dans une vidéo. */
export function avoid(doc: Doc, topics: string[][], { wide, passing }: AvoidOptions): Avoidance {
  let prepared: Prepared | undefined;
  const found: Zone[] = [];
  const whole: string[] = [];
  for (const names of topics) {
    const topic = names[0];
    if (!topic) continue;
    const zones: Zone[] = doc.chapters.length > 2
      ? doc.chapters.flatMap((c, i) =>
          titled(names, c.title) ? [{ start: c.start, end: doc.chapters[i + 1]?.start ?? doc.end, topic, mentions: 1, story: true }] : [])
      : [];
    const positions = doc.raw ? findPositions(names, doc) : [];
    if (positions.length) {
      prepared ??= prepare(doc);
      for (const zone of stories(doc, prepared, positions, names, wide)) if (zone.story || passing) zones.push({ ...zone, topic });
    }
    const merged = join(zones);
    const covered = merged.reduce((sum, z) => sum + (z.story ? z.end - z.start : 0), 0);
    // Un titre qui nomme le sujet, et une bonne part de la vidéo qui en parle : le reste en parle sans doute aussi.
    if (covered > doc.end * 0.75 || (titled(names, doc.meta.title) && (!doc.raw || covered > doc.end * 0.4))) whole.push(topic);
    found.push(...merged);
  }
  return { zones: join(found), whole };
}

/** Réunit les moments qui se touchent : deux sauts à dix secondes d'intervalle seraient pénibles. */
function join(zones: Zone[]): Zone[] {
  const out: Zone[] = [];
  for (const zone of [...zones].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = out.at(-1);
    const gap = zone.start - (last?.end ?? -Infinity);
    if (last && gap <= (last.story && zone.story ? 10 : 1)) {
      if (last.topic !== zone.topic && gap > 0) {
        out.push({ ...zone });
        continue;
      }
      last.end = Math.max(last.end, zone.end);
      last.mentions = Math.max(last.mentions, zone.mentions);
      last.story ||= zone.story;
    } else out.push({ ...zone, start: Math.max(0, zone.start) });
  }
  return out;
}
