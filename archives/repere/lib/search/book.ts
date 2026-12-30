import { timeAt, type Doc } from './corpus';
import { originals } from './keywords';
import { sortKey } from './letters';
import { Finder, type Lexicon, type Term } from './terms';

/** Une ligne de l'index : « Clair Obscur, 4:12, 18:03 ». */
export interface Entry {
  text: string;
  name: boolean;
  forms: string[];
  count: number;
  places: { videoId: string; times: number[] }[];
}

/** Deux mentions rapprochées renvoient au même endroit. */
const SAME_PLACE = 25;

/** Nom le plus lisible de chaque terme, avec ses accents et ses majuscules. */
export function label(docs: Doc[], terms: Term[]): void {
  const forms = originals(docs, new Set(terms.filter((k) => !k.text).map((k) => k.forms[0]!)));
  for (const term of terms) {
    term.text ||= forms.get(term.forms[0]!) ?? term.forms[0]!;
    if (!term.name) term.text = term.text.toLocaleLowerCase();
  }
}

/** Index alphabétique des noms et des notions, comme à la fin d'un livre. */
export function buildBook(docs: Doc[], lexicon: Lexicon): Entry[] {
  const single = docs.length === 1;
  const minutes = docs.reduce((sum, d) => sum + d.end, 0) / 60;
  const terms = lexicon.terms({
    names: single ? 1 : 2,
    notions: single ? (minutes > 45 ? 4 : 3) : 5,
    limit: single ? Math.round(Math.min(140, 25 + minutes * 2)) : 400,
  });
  label(docs, terms);
  const entries: Entry[] = terms.map(({ text, name, forms }) => ({ text, name, forms, count: 0, places: [] }));
  const finder = new Finder(terms.map((k) => k.forms));
  for (const doc of docs) {
    finder.scan(doc, (term, from) => {
      const entry = entries[term]!;
      entry.count++;
      const time = timeAt(doc, from);
      const last = entry.places.at(-1);
      if (last?.videoId !== doc.meta.id) entry.places.push({ videoId: doc.meta.id, times: [time] });
      else if (time - last.times.at(-1)! > SAME_PLACE && last.times.length < 60) last.times.push(time);
    });
  }
  return entries
    .filter((e) => e.places.length)
    .map((e) => ({ ...e, key: sortKey(e.text) }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ key: _, ...e }) => e);
}
