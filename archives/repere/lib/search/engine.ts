import { chapterAt, floorIndex, lineText, timeAt, type Doc } from './corpus';
import { toMatcher, type Matcher, type Query } from './query';

export interface SearchOptions {
  whole: boolean;
  /** Écart maximal entre les mots, en secondes. `Infinity` : toute la vidéo. */
  near: number;
  /** Regroupe les passages voisins et classe par richesse (recherche par sens). */
  dense?: boolean;
}

export interface Hit {
  videoId: string;
  /** Instant estimé du premier mot trouvé. */
  time: number;
  /** Instant estimé du dernier. */
  until: number;
  line: number;
  lastLine: number;
  text: string;
  /** Portions de `text` à surligner. */
  marks: [number, number][];
  chapter?: string;
  /** Nombre de mots trouvés dans ce passage. */
  count: number;
  score: number;
}

export interface Compiled {
  groups: Matcher[][];
  excluded: Matcher[];
  options: SearchOptions;
}

export function compile(query: Query, options: SearchOptions, extra: (Matcher | undefined)[][] = []): Compiled {
  const usable = (m: Matcher | undefined): m is Matcher => m !== undefined;
  return {
    groups: query.groups
      .map((terms, i) => [...terms.map((t) => toMatcher(t, options)), ...(extra[i] ?? [])].filter(usable))
      .filter((g) => g.length > 0),
    excluded: query.excluded.map((t) => toMatcher(t, { whole: true })).filter(usable),
    options,
  };
}

interface Found {
  from: number;
  to: number;
  time: number;
  group: number;
  matcher: number;
}

function locate(doc: Doc, matchers: Matcher[], group: number): Found[] {
  const found: Found[] = [];
  matchers.forEach(({ pattern, needle }, matcher) => {
    if (needle && !doc.flat.includes(needle)) return;
    for (const m of doc.flat.matchAll(pattern)) {
      if (!m[0]) continue;
      found.push({ from: m.index, to: m.index + m[0].length, time: timeAt(doc, m.index), group, matcher });
    }
  });
  if (matchers.length < 2) return found;

  // Deux formes d'un même groupe peuvent couvrir le même mot : on garde la plus longue.
  found.sort((a, b) => a.from - b.from || b.to - a.to);
  const kept: Found[] = [];
  for (const f of found) if (!kept.length || f.from >= kept.at(-1)!.to) kept.push(f);
  return kept;
}

/** Plus petites fenêtres contenant un mot de chaque groupe, sans chevauchement. */
function windows(all: Found[], groupCount: number, near: number): Found[][] {
  const counts = new Array<number>(groupCount).fill(0);
  let covered = 0;
  let left = 0;
  const out: Found[][] = [];
  for (let right = 0; right < all.length; right++) {
    if (counts[all[right]!.group]!++ === 0) covered++;
    let best = -1;
    while (covered === groupCount) {
      best = left;
      if (--counts[all[left++]!.group]! === 0) covered--;
    }
    if (best < 0 || all[right]!.time - all[best]!.time > near) continue;
    out.push(all.slice(best, right + 1));
    // Repartir de zéro évite qu'un même mot serve à deux résultats.
    counts.fill(0);
    covered = 0;
    left = right + 1;
  }
  return out;
}

/** Regroupe les apparitions séparées de moins de `gap` secondes. */
function clusters(all: Found[], gap: number): Found[][] {
  const out: Found[][] = [];
  for (const f of all) {
    const current = out.at(-1);
    if (current && f.time - current.at(-1)!.time <= gap && f.time - current[0]!.time <= gap * 3) current.push(f);
    else out.push([f]);
  }
  return out;
}

/** Fusionne les portions qui se touchent ou se recouvrent. */
function union(marks: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [from, to] of marks.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

function toHit(doc: Doc, found: Found[]): Hit {
  const line = floorIndex(doc.offsets, found[0]!.from);
  const lastLine = floorIndex(doc.offsets, found.at(-1)!.to - 1);
  const marks: [number, number][] = [];
  let text = '';
  let shown = -1;
  // Entre deux lignes utiles éloignées, le milieu est remplacé par « … ».
  for (const l of new Set([line, ...found.flatMap((f) => [floorIndex(doc.offsets, f.from), floorIndex(doc.offsets, f.to - 1)])])) {
    if (shown >= 0) text += l === shown + 1 ? ' ' : ' … ';
    const base = text.length - doc.offsets[l]!;
    const content = lineText(doc, l);
    const end = doc.offsets[l]! + content.length;
    for (const f of found) {
      const from = Math.max(f.from, doc.offsets[l]!);
      let to = Math.min(f.to, end);
      // Une expression à cheval sur deux lignes ne doit pas surligner le point final.
      while (to < f.to && to > from && !/[\p{L}\p{N}]/u.test(doc.raw[to - 1]!)) to--;
      if (from < to) marks.push([from + base, to + base]);
    }
    text += content;
    shown = l;
  }
  const time = found[0]!.time;
  const count = new Set(found.map((f) => f.from)).size;
  return {
    videoId: doc.meta.id,
    time,
    until: found.at(-1)!.time,
    line,
    lastLine,
    text,
    marks: union(marks),
    chapter: chapterAt(doc, time),
    count,
    score: new Set(found.map((f) => `${f.group}:${f.matcher}`)).size + Math.min(count, 9) / 10,
  };
}

export function searchDoc(doc: Doc, { groups, excluded, options }: Compiled): Hit[] {
  if (!groups.length || !doc.raw) return [];
  const perGroup = groups.map((matchers, i) => locate(doc, matchers, i));
  if (perGroup.some((g) => g.length === 0)) return [];
  const all = perGroup.flat().sort((a, b) => a.from - b.from || a.to - b.to);

  let passages: Found[][];
  if (options.dense) {
    passages = clusters(all, 20);
  } else if (groups.length > 1 && options.near !== Infinity) {
    passages = windows(all, groups.length, options.near);
  } else {
    passages = [];
    let previous = -1;
    for (const f of all) {
      const line = floorIndex(doc.offsets, f.from);
      if (line === previous) passages.at(-1)!.push(f);
      else passages.push([f]);
      previous = line;
    }
  }

  const banned = excluded.length ? locate(doc, excluded, 0) : [];
  if (banned.length) {
    if (options.near === Infinity) return [];
    passages = passages.filter((p) => {
      const from = p[0]!.time - options.near;
      const to = p.at(-1)!.time + options.near;
      return !banned.some((b) => b.time >= from && b.time <= to);
    });
  }
  return passages.map((p) => toHit(doc, p));
}
