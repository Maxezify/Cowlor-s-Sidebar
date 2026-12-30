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

const DETERMINERS: Record<string, string> = {
  fr: 'le la les l un une des du au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs quel quelle quels quelles chaque aucun aucune plusieurs quelques',
  en: 'the a an this that these those my your his her its our their some any no each every which whose another',
  es: 'el la los las un una unos unas del al este esta estos estas ese esa mi tu su sus mis nuestro nuestra cada',
  de: 'der die das den dem des ein eine einen einem einer eines dieser diese dieses mein meine sein seine ihr ihre kein keine jeder jede',
  it: 'il lo la i gli le l un uno una del della dei delle degli al alla questo questa questi queste mio mia suo sua ogni',
  pt: 'o a os as um uma uns umas do da dos das no na nos nas este esta esse essa meu minha seu sua cada',
};
const determiners = new Map(Object.entries(DETERMINERS).map(([lang, list]) => [lang, new Set(list.split(' '))]));

/** Un nom commun suit souvent un déterminant ; un verbe, presque jamais. */
export const determinersOf = (lang?: string): Set<string> | undefined => determiners.get(lang ?? '');

/** Un verbe, lui, en précède souvent un. Sans « du », « des » ni « of the », qui prolongent un nom. */
const OBJECTS: Record<string, string> = {
  fr: 'le la les l un une ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs',
  en: 'the a an these those my your his her its our their',
  es: 'el la los las un una mi tu su sus',
  it: 'il lo la i gli le un una mio mia suo sua',
  pt: 'os as um uma meu minha seu sua',
};
const objects = new Map(Object.entries(OBJECTS).map(([lang, list]) => [lang, new Set(list.split(' '))]));
export const objectsOf = (lang?: string): Set<string> | undefined => objects.get(lang ?? '');
