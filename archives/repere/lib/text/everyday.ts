import lists from './everyday.json';
import { isStopword } from './stopwords';

/**
 * Mots de tous les jours, relevés dans 521 vidéos de sujets variés et rangés en
 * trois listes : dits dans plus de 40 %, 18 % et 8 % des vidéos.
 */
const levels = new Map<string, Map<string, number>>();
for (const [lang, tiers] of Object.entries(lists)) {
  const known = new Map<string, number>();
  tiers.forEach((tier, i) => {
    for (const word of tier.split(' ')) known.set(word, 3 - i);
  });
  levels.set(lang, known);
}

/** De 0 (mot rare) à 3 (dit dans presque toutes les vidéos). */
export const commonness = (word: string, lang?: string): 0 | 1 | 2 | 3 =>
  isStopword(word, lang) ? 3 : ((levels.get(lang ?? '')?.get(word) ?? 0) as 0 | 1 | 2 | 3);
