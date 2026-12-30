/**
 * Mise à plat du texte : minuscules, sans accents.
 *
 * Le résultat a toujours la même longueur que l'entrée. Une position trouvée
 * dans le texte normalisé désigne donc le même caractère dans l'original, ce
 * qui permet de surligner sans table de correspondance.
 */
const MARKS = /[\u0300-\u036f]/g;

const strip = (s: string): string =>
  s.normalize('NFD').replace(MARKS, '').normalize('NFC').toLowerCase();

export function normalize(text: string): string {
  const typographic = text.replace(/[’‘ʼ]/g, "'");
  const whole = strip(typographic);
  if (whole.length === typographic.length) return whole;

  // Quelques caractères changent de longueur (« İ », accents déjà décomposés) :
  // on repasse un par un et on conserve ceux qui poseraient problème.
  let out = '';
  for (let i = 0; i < typographic.length; i++) {
    const c = typographic[i]!;
    const flat = strip(c);
    out += flat.length === 1 ? flat : flat.length === 0 ? '\u0001' : c;
  }
  return out;
}

export const WORD = /[\p{L}\p{N}]+/gu;

/** Écritures sans espace entre les mots : les limites de mot n'y ont pas de sens. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

export const isUnspaced = (word: string): boolean => UNSPACED.test(word);

export const words = (normalized: string): string[] => normalized.match(WORD) ?? [];

/** Variantes au singulier et au pluriel d'un mot normalisé, lui compris. */
export function inflections(word: string): string[] {
  const out = new Set([word]);
  if (word.length < 3 || /\d/.test(word)) return [...out];

  if (/[^s]s$/.test(word) && word.length > 3) out.add(word.slice(0, -1));
  if (/(s|x|z|ch|sh)es$/.test(word)) out.add(word.slice(0, -2));
  if (/(eau|eu|ou)x$/.test(word)) out.add(word.slice(0, -1));
  if (/[^e]aux$/.test(word)) {
    out.add(`${word.slice(0, -3)}al`);
    out.add(`${word.slice(0, -3)}ail`);
  }
  if (/ies$/.test(word) && word.length > 4) out.add(`${word.slice(0, -3)}y`);

  if (!/[sxz]$/.test(word)) out.add(`${word}s`);
  if (/(s|x|z|ch|sh)$/.test(word)) out.add(`${word}es`);
  if (/(eau|eu|ou)$/.test(word)) out.add(`${word}x`);
  if (/(al|ail)$/.test(word)) out.add(word.replace(/a(l|il)$/, 'aux'));
  if (/[^aeiou]y$/.test(word)) out.add(`${word.slice(0, -1)}ies`);
  return [...out];
}
