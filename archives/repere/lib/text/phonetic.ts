/**
 * Clé phonétique approximative, pensée pour le français.
 *
 * Les sous-titres automatiques écrivent les noms propres comme ils les
 * entendent. Deux graphies qui se prononcent pareil doivent donner la même clé.
 */
const RULES: [RegExp, string][] = [
  [/œu|oeu/g, 'eu'],
  [/œ|oe|æ/g, 'e'],
  [/ph/g, 'f'],
  [/sch|sh|ch/g, 'S'],
  [/th/g, 't'],
  [/gh/g, 'g'],
  [/w/g, 'v'],
  [/tion/g, 'sion'],
  [/([a-z])\1+/g, '$1'],
  [/qu|q|ck/g, 'k'],
  [/c(?=[eiy])/g, 's'],
  [/c/g, 'k'],
  [/gu(?=[eiy])/g, 'G'],
  [/g(?=[eiy])/g, 'j'],
  [/G/g, 'g'],
  [/(ain|ein|aim|in|im|yn|ym|un|um)(?![aeiouynm])/g, 'I'],
  [/(an|am|en|em)(?![aeiouynm])/g, 'A'],
  [/(on|om)(?![aeiouynm])/g, 'O'],
  [/eau|au/g, 'o'],
  [/ou/g, 'U'],
  [/oi/g, 'va'],
  [/ai|ei|ey|ay/g, 'e'],
  [/y/g, 'i'],
  [/z/g, 's'],
  [/x/g, 'ks'],
  [/h/g, ''],
  [/(er|ez|et|es|ent)$/g, 'e'],
  [/e?[sdtp]?$/g, ''],
  [/([a-zA-Z])\1+/g, '$1'],
];

/** Le calcul est lent et les mêmes mots reviennent sans cesse. */
const keys = new Map<string, string>();
const MOST_KEYS = 300_000;

export function phoneticKey(word: string): string {
  const known = keys.get(word);
  if (known !== undefined) return known;
  let key = word;
  for (const [pattern, by] of RULES) key = key.replace(pattern, by);
  key ||= word;
  if (keys.size >= MOST_KEYS) keys.clear();
  keys.set(word, key);
  return key;
}

/** Distance d'édition avec transposition, abandonnée au-delà de `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let d = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d = Math.min(d, before[j - 2]! + 1);
      }
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return max + 1;
    before = previous;
    previous = row;
  }
  return previous[b.length]!;
}

/** Vrai si `heard` ressemble assez à `wanted` pour être une erreur d'écoute. */
export function soundsLike(wanted: string, heard: string, wantedKey = phoneticKey(wanted)): boolean {
  if (wanted === heard) return true;
  const n = wanted.length;
  if (n < 4 || Math.abs(n - heard.length) > 3) return false;
  const key = phoneticKey(heard);
  if (key === wantedKey) return wantedKey.length >= 3;
  if (n < 6 || key[0] !== wantedKey[0]) return false;
  if (n < 9) return editDistance(wanted, heard, 1) <= 1 || (Math.min(key.length, wantedKey.length) > 4 && editDistance(wantedKey, key, 1) <= 1);
  return editDistance(wanted, heard, 2) <= 2 || editDistance(wantedKey, key, 1) <= 1;
}
