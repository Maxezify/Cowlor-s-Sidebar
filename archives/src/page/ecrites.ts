/* LES DATES ÉCRITES. « Live du 12/01/2027 », « Streamed on January 12, 2027 » : beaucoup de chaînes disent sous leur vidéo de quel jour elle vient. Lu par le cadre, dans le flux que
   YouTube donne déjà : rien de plus ne lui est demandé, et seules les dates en reviennent. */
import { normalize, words } from '@/lib/text/normalize';

/** Une date, et le ou les jours qu'elle peut désigner : « 02/01/2027 » est le 2 janvier, ou le 1er février. */
export type Ecrite = string[];
/** Les mois des langues de l'extension, entiers ou abrégés, et tels qu'une date les décline (« 12 января »). Un même mot pour deux mois ne dit rien. */
const mois = (): Map<string, number> => {
  const noms = new Map<string, number>(), doubles = new Set<string>();
  for (const l of ['fr', 'en', 'de', 'es', 'it', 'pt', 'pl', 'ru']) for (const month of ['long', 'short'] as const) for (const o of [{ month }, { month, day: 'numeric' }] as const) {
    const f = new Intl.DateTimeFormat(l, { ...o, timeZone: 'UTC' });
    for (let m = 1; m <= 12; m++) {
      const nom = words(normalize(f.formatToParts(Date.UTC(2027, m - 1, 15)).find((p) => p.type === 'month')!.value)).join(' ');
      if (noms.has(nom) && noms.get(nom) !== m) doubles.add(nom);
      noms.set(nom, m);
    }
  }
  for (const nom of doubles) noms.delete(nom);
  return noms;
};
/** Préparées à la première date lue : le cadre qui ne fait que jouer une vidéo n'en a pas besoin. */
let outils: { noms: Map<string, number>; jourMois: RegExp; moisJour: RegExp } | undefined;
const preparer = (): NonNullable<typeof outils> => {
  const noms = mois(), tous = [...noms.keys()].sort((a, b) => b.length - a.length).join('|');
  return {
    noms,
    jourMois: new RegExp(`(?<!\\p{N})(\\d{1,2})(?:er|st|nd|rd|th|o)? (?:de |of |di )?(${tous})(?: de| del| do| of)? (\\d{4})(?!\\p{N})`, 'gu'),
    moisJour: new RegExp(`(?<![\\p{L}\\p{N}])(${tous}) (\\d{1,2})(?:st|nd|rd|th)? (\\d{4})(?!\\p{N})`, 'gu'),
  };
};
/** Une ligne qui parle d'un live. Plus courte que `COURTE`, une ligne n'est faite que de sa date. */
const DIT_LIVE = /(?<!\p{L})(?:lives?|vods?|stream\p{L}*|gestreamt|replays?|redif\p{L}*|diffus\p{L}*|directs?|directo|diretta|ao vivo|transmi\p{L}*|emitid\p{L}*|ubertragung|aufzeichnung|date)(?!\p{L})|трансляц|стрим|эфир|配信|放送|直播|录播/u;
const COURTE = 40;

const iso = (a: number, m: number, j: number): string[] => {
  const an = a < 100 ? 2000 + a : a, d = new Date(Date.UTC(an, m - 1, j));
  return an > 2004 && an < 2100 && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? [d.toISOString().slice(0, 10)] : [];
};
/** Les dates complètes de ce texte. `titre` : il ne parle que de la vidéo, chaque date compte. */
export function datesEcrites(texte: string, titre = false): Ecrite[] {
  const out = new Map<string, Ecrite>(), { noms, jourMois, moisJour } = (outils ??= preparer());
  const poser = (...jours: string[]) => { if (jours.length) out.set([...new Set(jours)].sort().join(), [...new Set(jours)].sort()); };
  for (const brute of texte.split('\n')) {
    const ligne = brute.replace(/https?:\/\/\S+/g, ' '), p = words(normalize(ligne)).join(' ');
    if (!titre && p.length > COURTE && !DIT_LIVE.test(p)) continue;
    for (const [, j, m, a] of ligne.matchAll(/(?<!\d[/.-]?)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![/.-]?\d)/g)) poser(...iso(+a!, +m!, +j!), ...iso(+a!, +j!, +m!));
    for (const [, a, m, j] of ligne.matchAll(/(?<!\d[/.-]?)(\d{4})(?:[/.-]|年\s?)(\d{1,2})(?:[/.-]|月\s?)(\d{1,2})(?![/.-]?\d)/g)) poser(...iso(+a!, +m!, +j!));
    for (const [, j, m, a] of p.matchAll(jourMois)) poser(...iso(+a!, noms.get(m!)!, +j!));
    for (const [, m, j, a] of p.matchAll(moisJour)) poser(...iso(+a!, noms.get(m!)!, +j!));
  }
  return [...out.values()];
}
