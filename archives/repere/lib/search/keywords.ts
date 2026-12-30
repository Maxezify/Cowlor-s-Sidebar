import { commonness } from '../text/everyday';
import { inflections } from '../text/normalize';
import { isStopword } from '../text/stopwords';
import { floorIndex, type Doc } from './corpus';
import { eachWord, type Vocabulary } from './vocabulary';

export interface Keyword {
  text: string;
  count: number;
}

/** Bruits notés par les sous-titres automatiques : [Musique], [Applause]… */
export const NOISE = new Set(
  'musique music musica musik applaudissements applause applaus aplausos applausi rires laughter gelachter risas risate risos'.split(' '),
);
/** Assez de vidéos pour connaître la graphie habituelle d'un mot. */
const SAMPLE = 300;

/** Graphie la plus fréquente de chaque mot, avec accents et majuscules. */
export function originals(docs: Doc[], wanted: Set<string>): Map<string, string> {
  const forms = new Map<string, Map<string, number>>();
  const every = Math.max(1, Math.floor(docs.length / SAMPLE));
  for (let i = 0; i < docs.length; i += every) {
    const { flat, raw } = docs[i]!;
    eachWord(flat, (word, start) => {
      if (!wanted.has(word)) return;
      const form = raw.slice(start, start + word.length);
      const seen = forms.get(word) ?? new Map<string, number>();
      seen.set(form, (seen.get(form) ?? 0) + 1);
      forms.set(word, seen);
    });
  }
  return new Map([...forms].map(([word, seen]) => [word, [...seen].sort((a, b) => b[1] - a[1])[0]![0]]));
}

/** Débuts de mots coupés par une apostrophe : « jusqu'à », « lorsqu'il ». */
const CUT = /^(?:jusqu|lorsqu|puisqu|quoiqu|presqu|quelqu|entr)$/;
const isPlain = (word: string): boolean => word.length < 4 || CUT.test(word) || /^\d+$/.test(word) || NOISE.has(word);

/** Mots qui caractérisent un ensemble de vidéos, pour lancer une recherche sans idée. */
export function suggest(docs: Doc[], vocabulary: Vocabulary, limit = 12): Keyword[] {
  const languages = [...new Set(docs.map((d) => d.lang))];
  const least = docs.length > 1 ? 4 : 3;
  const frequent = [...vocabulary.words()]
    .filter((w) => vocabulary.count(w) >= 2 && !isPlain(w) && !languages.some((lang) => isStopword(w, lang)))
    .sort((a, b) => vocabulary.count(b) - vocabulary.count(a));

  // Singulier et pluriel comptent ensemble, sous la forme la plus fréquente.
  const taken = new Set<string>();
  const ranked: { word: string; count: number; score: number }[] = [];
  for (const word of frequent) {
    if (taken.has(word)) continue;
    let count = 0;
    for (const form of inflections(word)) {
      if (!taken.has(form)) count += vocabulary.count(form);
      taken.add(form);
    }
    if (count < least) continue;
    const rarity = Math.log(1 + docs.length / vocabulary.videos(word));
    ranked.push({ word, count, score: count ** 0.7 * rarity * Math.min(word.length, 9) ** 0.5 });
  }
  const best = ranked.sort((a, b) => b.score - a.score).slice(0, limit * 6);
  const forms = originals(docs, new Set(best.map((k) => k.word)));
  return best
    .map((k) => {
      const text = forms.get(k.word) ?? k.word;
      // Un nom propre renseigne mieux qu'un nom commun.
      return { text, count: k.count, score: k.score * (/^\p{Lu}/u.test(text) ? 1.6 : 1) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ text, count }) => ({ text, count }));
}

/**
 * Mots anormalement fréquents autour des passages donnés (test de Dunning).
 * Sert de repli à la recherche par sens quand l'IA de Chrome est absente.
 */
export function related(
  docs: Map<string, Doc>,
  vocabulary: Vocabulary,
  places: { videoId: string; line: number }[],
  skip: Set<string>,
  limit = 10,
): Keyword[] {
  const byVideo = new Map<string, Set<number>>();
  for (const { videoId, line } of places) {
    const lines = byVideo.get(videoId) ?? new Set<number>();
    for (let l = line - 1; l <= line + 1; l++) lines.add(l);
    byVideo.set(videoId, lines);
  }
  const langs = new Set([...byVideo.keys()].map((id) => docs.get(id)?.lang));
  const everyday = (word: string) => [...langs].some((lang) => commonness(word, lang) > 2);
  const near = new Map<string, number>();
  let nearTotal = 0;
  for (const [videoId, lines] of byVideo) {
    const doc = docs.get(videoId);
    if (!doc) continue;
    eachWord(doc.flat, (word, start) => {
      if (!lines.has(floorIndex(doc.offsets, start))) return;
      near.set(word, (near.get(word) ?? 0) + 1);
      nearTotal++;
    });
  }
  const allTotal = vocabulary.size;
  const rest = allTotal - nearTotal;
  if (!nearTotal || rest <= 0) return [];

  const part = (observed: number, expected: number) => (observed ? observed * Math.log(observed / expected) : 0);
  const scored = [...near]
    .filter(([word, count]) => count >= 2 && !isPlain(word) && !skip.has(word) && !isStopword(word) && !everyday(word))
    .map(([word, count]) => {
      const overall = vocabulary.count(word);
      const expected = (nearTotal * overall) / allTotal;
      const score = count > expected ? 2 * (part(count, expected) + part(overall - count, (rest * overall) / allTotal)) : 0;
      return { word, count, score };
    })
    .filter((k) => k.score > 6.63) // moins de 1 % de chances d'être dû au hasard
    .sort((a, b) => b.score - a.score)
    .filter(({ word }, i, all) => !all.slice(0, i).some((k) => inflections(k.word).includes(word)))
    .slice(0, limit);
  const forms = originals([...byVideo.keys()].flatMap((id) => docs.get(id) ?? []), new Set(scored.map((k) => k.word)));
  return scored.map(({ word, count }) => ({ text: forms.get(word) ?? word, count }));
}
