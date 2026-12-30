import { words } from './normalize';
import { STOPWORDS } from './stopwords';

/**
 * Langue d'un texte normalisé, d'après ses mots courants.
 * Renvoie `undefined` quand rien ne se détache : mieux vaut ne rien dire.
 */
export function detectLanguage(normalized: string, sample = 600): string | undefined {
  const list = words(normalized.slice(0, 40_000)).slice(0, sample);
  if (list.length < 12) return undefined;
  const scores = Object.entries(STOPWORDS)
    .map(([lang, set]) => [lang, list.filter((w) => set.has(w)).length / list.length] as const)
    .sort((a, b) => b[1] - a[1]);
  const [first, second] = scores;
  return first && second && first[1] > 0.2 && first[1] > second[1] * 1.15 ? first[0] : undefined;
}
