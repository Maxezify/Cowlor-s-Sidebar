import { inflections, isUnspaced, normalize, words } from '../text/normalize';

/** `exact` vient de guillemets, `word` d'un mot simple. */
export interface Term {
  text: string;
  kind: 'word' | 'exact';
  /** Guillemet pas encore refermé : le dernier mot est en cours de frappe. */
  open?: boolean;
}

/**
 * Une requête est une suite de groupes qui doivent tous être présents.
 * Dans un groupe, une seule des formes suffit.
 */
export interface Query {
  groups: Term[][];
  excluded: Term[];
}

const TOKEN = /(-?)(?:"([^"]*)(?:"|$)|«\s*([^»]*?)\s*(?:»|$)|“([^”]*)(?:”|$)|(\S+))/g;

/**
 * Syntaxe : `python liste` (les deux), `"liste vide"` (expression exacte),
 * `-tuple` (exclure), `python | java` (l'un ou l'autre).
 */
export function parseQuery(input: string): Query {
  const query: Query = { groups: [], excluded: [] };
  let joinNext = false;
  for (const m of input.matchAll(TOKEN)) {
    const quoted = m[2] ?? m[3] ?? m[4];
    const bare = m[5];
    if (!m[1] && (bare === '|' || bare === 'OU' || bare === 'OR')) {
      joinNext = query.groups.length > 0;
      continue;
    }
    const text = (quoted ?? bare ?? '').trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const term: Term = { text, kind: quoted === undefined ? 'word' : 'exact' };
    if (quoted !== undefined && !/["»”]$/.test(m[0])) term.open = true;
    if (m[1]) {
      query.excluded.push(term);
      continue;
    }
    if (joinNext) query.groups.at(-1)!.push(term);
    else query.groups.push([term]);
    joinNext = false;
  }
  return query;
}

export const isEmpty = (q: Query): boolean => q.groups.length === 0;

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** « cœur » et « coeur » doivent se trouver l'un l'autre. */
const letters = (s: string): string =>
  escape(s.replace(/œ/g, 'oe').replace(/æ/g, 'ae'))
    .replace(/oe/g, '(?:oe|œ)')
    .replace(/ae/g, '(?:ae|æ)');

const START = '(?<![\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';
const REST = '[\\p{L}\\p{N}]*';
const GAP = '[^\\p{L}\\p{N}]+';
const MAYBE_GAP = '[^\\p{L}\\p{N}]*';

export interface Matcher {
  pattern: RegExp;
  /** Texte qui doit forcément être présent : évite d'exécuter le motif pour rien. */
  needle?: string;
}

const make = (source: string, needle?: string): Matcher => ({
  pattern: new RegExp(source, 'gu'),
  needle: needle && !/oe|ae|œ|æ/.test(needle) ? needle : undefined,
});

export interface MatchOptions {
  /** Refuse « articles » pour « art », mais accepte le pluriel « arts ». */
  whole: boolean;
}

/** Traduit un terme en motif applicable au texte normalisé. */
export function toMatcher(term: Term, { whole }: MatchOptions): Matcher | undefined {
  const flat = normalize(term.text);
  const parts = words(flat);
  if (!parts.length) return undefined;

  if (parts.some(isUnspaced)) {
    return make(parts.map(letters).join(MAYBE_GAP), parts.length === 1 ? parts[0] : undefined);
  }
  if (term.kind === 'exact') {
    return make(START + parts.map(letters).join(GAP) + (term.open ? REST : END), parts[0]);
  }
  // « C++ » et « C# » perdent leur sens sans leurs signes.
  if (/^[\p{L}\p{N}]+[+#]+$/u.test(flat)) return make(START + escape(flat), flat);

  const last = parts.at(-1)!;
  const forms = inflections(last).map(letters).join('|');
  // Une lettre seule ouvrirait la porte à la moitié du dictionnaire.
  const open = !whole && last.length > 1;
  const tail = open ? `(?:${letters(last)}${REST}|(?:${forms})${END})` : `(?:${forms})${END}`;
  if (parts.length === 1) {
    const stem = inflections(last).reduce((a, b) => {
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      return a.slice(0, i);
    });
    return make(START + tail, stem);
  }
  // « aujourd'hui », « node.js », « peut-être » : un seul mot aux yeux de l'utilisateur.
  return make(START + parts.slice(0, -1).map((p) => letters(p) + MAYBE_GAP).join('') + tail, parts[0]);
}

/** Le même mot, même s'il a été coupé en deux : « chat gpt », « m'bappé ». */
export function splitMatcher(word: string): Matcher | undefined {
  const parts = words(normalize(word));
  const joined = parts.join('');
  if (joined.length < 5 || isUnspaced(joined)) return undefined;
  return make(START + [...joined].map(escape).join('[^\\p{L}\\p{N}]?') + END);
}
