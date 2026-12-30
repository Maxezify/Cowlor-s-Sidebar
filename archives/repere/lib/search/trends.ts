import { timeAt, type Doc } from './corpus';
import { commonness } from '../text/everyday';
import { label } from './book';
import { Finder, type Lexicon } from './terms';

export interface Moment {
  videoId: string;
  time: number;
}

export interface Trend {
  text: string;
  name: boolean;
  forms: string[];
  /** Vidéos où le mot est dit, avant et depuis le début de la période récente. */
  before: number;
  recent: number;
  /** Vidéos comparées pour ce mot : celles dont les sous-titres sont dans sa langue. */
  allBefore: number;
  allRecent: number;
  /** Part des vidéos qui le disent, tranche par tranche ; `null` s'il n'y a aucune vidéo. */
  bins: (number | null)[];
  first: Moment;
  last: Moment;
}

export interface Trends {
  rising: Trend[];
  falling: Trend[];
  /** Vidéos comparées. */
  before: number;
  recent: number;
  /** Durée de la période récente, et celles que l'on peut choisir. */
  days: number;
  choices: number[];
  since: number;
  from: number;
  to: number;
}

const DAY = 86_400_000;
const SPANS = [31, 91, 182, 365, 730, 1825];
const BINS = 12;
/** Une vidéo qui répète un mot cent fois ne doit pas peser autant que cent vidéos. */
const MOST = 5;
/** Moins de trois chances sur mille d'être dû au hasard. */
const SURE = 9;
const FEWEST = 4;
const SHOWN = 30;
/** Un mot vit dans une langue s'il y est au moins le cinquième de ce qu'il est ailleurs. */
const SPOKEN = 0.2;

const part = (observed: number, expected: number): number => (observed > 0 ? observed * Math.log(observed / expected) : 0);

/** Écart entre les vidéos récentes qui disent un mot et ce qu'on attendait (test G). */
function contrast(a: number, all: number, b: number, others: number, expected: number): number {
  const before = a + b - expected;
  return 2 * (part(a, expected) + part(all - a, all - expected) + part(b, before) + part(others - b, others - before));
}

/** Ce que l'on sait d'un mot dans les vidéos d'une langue. */
interface Seen {
  before: number;
  recent: number;
  weightBefore: number;
  weightRecent: number;
  bins: number[];
}

/**
 * Compare les vidéos récentes aux plus anciennes, mot par mot. Chaque langue de
 * sous-titres est comparée à elle-même : sinon, une chaîne dont les anciennes
 * vidéos sont traduites verrait « monter » tous les mots de l'autre langue.
 */
export function findTrends(docs: Doc[], lexicon: Lexicon, dates: Map<string, number>, days?: number): Trends | undefined {
  const dated = docs.filter((d) => dates.has(d.meta.id)).sort((a, b) => dates.get(a.meta.id)! - dates.get(b.meta.id)!);
  if (dated.length < FEWEST * 2) return undefined;
  const when = dated.map((d) => dates.get(d.meta.id)!);
  const [from, to] = [when[0]!, when.at(-1)!];
  const split = (span: number) => when.filter((w) => w < to - span * DAY).length;
  const choices = SPANS.filter((span) => split(span) >= FEWEST && dated.length - split(span) >= FEWEST);
  if (!choices.length) return undefined;
  const chosen = days && choices.includes(days) ? days : choices.find((span) => dated.length - split(span) >= Math.max(6, dated.length * 0.12)) ?? choices[0]!;
  const since = to - chosen * DAY;
  const older = split(chosen);
  const newer = dated.length - older;

  const terms = lexicon.terms({ names: 3, notions: 4, limit: 3_000 });
  const finder = new Finder(terms.map((k) => k.forms));
  const langs = [...new Set(dated.map((d) => d.lang))];
  const blank = (): Seen => ({ before: 0, recent: 0, weightBefore: 0, weightRecent: 0, bins: new Array<number>(BINS).fill(0) });
  /** Vidéos et durée de parole, langue par langue. */
  const totals = langs.map(blank);
  const seen = terms.map(() => ({ langs: new Map<number, Seen>(), first: -1, firstAt: 0, last: -1, lastAt: 0 }));
  const binOf = (time: number) => Math.min(BINS - 1, Math.floor(((time - from) / Math.max(1, to - from)) * BINS));
  dated.forEach((doc, i) => {
    const counts = new Map<number, { n: number; at: number }>();
    finder.scan(doc, (term, at) => {
      const known = counts.get(term);
      if (known) known.n++;
      else counts.set(term, { n: 1, at });
    });
    const bin = binOf(when[i]!);
    const lang = langs.indexOf(doc.lang);
    const add = (s: Seen, weight: number) => {
      if (i < older) {
        s.before++;
        s.weightBefore += weight;
      } else {
        s.recent++;
        s.weightRecent += weight;
      }
      s.bins[bin]!++;
    };
    add(totals[lang]!, doc.flat.length);
    for (const [term, { n, at }] of counts) {
      const s = seen[term]!;
      if (!s.langs.has(lang)) s.langs.set(lang, blank());
      add(s.langs.get(lang)!, Math.min(n, MOST));
      if (s.first < 0) [s.first, s.firstAt] = [i, at];
      [s.last, s.lastAt] = [i, at];
    }
  });

  const rows = terms.flatMap((term, k) => {
    const s = seen[k]!;
    if (s.first < 0) return [];
    // Un nom se dit dans toutes les langues ; un mot commun, dans la sienne.
    const shares = [...s.langs].map(([lang, x]) => ({ lang, x, share: (x.before + x.recent) / (totals[lang]!.before + totals[lang]!.recent) }));
    const most = Math.max(...shares.map((x) => x.share));
    const own = shares.filter((x) => x.share >= most * SPOKEN);
    // Mot de tous les jours : qu'il soit un peu plus ou un peu moins dit n'apprend rien.
    if (!term.name && term.forms.every((form) => form.split(' ').every((w) => own.some(({ lang }) => commonness(w, langs[lang]) > 1)))) return [];

    const sum = (pick: (x: (typeof own)[number]) => number) => own.reduce((n, x) => n + pick(x), 0);
    const [recent, before] = [sum(({ x }) => x.recent), sum(({ x }) => x.before)];
    const [allRecent, allBefore] = [sum(({ lang }) => totals[lang]!.recent), sum(({ lang }) => totals[lang]!.before)];
    const expected = sum(({ lang, share }) => share * totals[lang]!.recent);
    const sure = contrast(recent, allRecent, before, allBefore, expected);
    if (sure < SURE) return [];
    // À durée de parole égale : des vidéos devenues plus longues ne font pas monter tous les mots.
    const rate = ({ lang, x }: (typeof own)[number]) => (x.weightRecent + x.weightBefore) / (totals[lang]!.weightRecent + totals[lang]!.weightBefore);
    const now = (sum(({ x }) => x.weightRecent) + 0.3) / (sum((o) => rate(o) * totals[o.lang]!.weightRecent) + 0.3);
    const then = (sum(({ x }) => x.weightBefore) + 0.3) / (sum((o) => rate(o) * totals[o.lang]!.weightBefore) + 0.3);
    const up = recent > expected;
    if ((up ? now / then : then / now) < 2 || (up ? recent : before) < 3) return [];
    const bins = Array.from({ length: BINS }, (_, b) => {
      const all = sum(({ lang }) => totals[lang]!.bins[b]!);
      return all ? sum(({ x }) => x.bins[b]!) / all : null;
    });
    return [{ term, s, up, recent, before, allRecent, allBefore, bins, weight: sure * (term.name ? 1.3 : 1) }];
  });
  const pick = (up: boolean) => {
    const best = rows.filter((r) => r.up === up).sort((a, b) => b.weight - a.weight).slice(0, SHOWN);
    label(dated, best.map((r) => r.term));
    return best.map(({ term, s, recent, before, allRecent, allBefore, bins }): Trend => ({
      text: term.text,
      name: term.name,
      forms: term.forms,
      before,
      recent,
      allBefore,
      allRecent,
      bins,
      first: { videoId: dated[s.first]!.meta.id, time: timeAt(dated[s.first]!, s.firstAt) },
      last: { videoId: dated[s.last]!.meta.id, time: timeAt(dated[s.last]!, s.lastAt) },
    }));
  };
  return { rising: pick(true), falling: pick(false), before: older, recent: newer, days: chosen, choices, since, from, to };
}
