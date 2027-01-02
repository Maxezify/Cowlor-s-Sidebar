/* DEUX VIDÉOS DU MÊME MOMENT. Deux streamers jouent ensemble et se parlent : les mêmes paroles passent dans les deux archives, à deux instants différents. Leurs sous-titres suffisent donc
   à les caler. Trois mots de suite, rares dans les deux vidéos, tombent toujours au même écart quand c'est la même conversation, et n'importe où sinon.
   Mesuré sur quatre-vingt-deux paires de vraies vidéos, dont la moitié sans rapport : sept calées, aucune à tort, et un écart qui ne bouge pas d'une demi-seconde en deux heures. */
import type { Transcript } from '@/lib/types';
import { normalize, words } from '@/lib/text/normalize';

type Dit = Pick<Transcript, 'starts' | 'texts'>;
/** De `de` à `a`, l'autre vidéo est à `t + ecart`. Une archive montée peut en avoir plusieurs. */
export interface Troncon { de: number; a: number; ecart: number }

/** Une archive montée : on regarde l'écart de demi-minute en demi-minute, deux minutes à la fois. Douze rencontres à moins d'une seconde et demie près, six regards de suite :
    sur de vraies vidéos, la même conversation en donne des centaines pendant des heures, et deux qui n'ont rien à voir jamais plus de onze, ni plus de quatre regards. */
const PAS = 30, AVANT = 45, APRES = 75, MEME = 1.5, FIDELES = 12, TENU = 6;
/** Un trou de plus de vingt secondes entre deux écarts : ce passage n'est pas dans l'autre vidéo. */
const TROU = 20;
/** Avant la première rencontre et après la dernière, le même écart vaut encore dix minutes. */
const MARGE = 600;

/** Chaque suite de trois mots, et son instant ; -1 pour celle qui revient. */
const trios = ({ starts, texts }: Dit): Map<string, number> => {
  const out = new Map<string, number>();
  texts.forEach((texte, i) => {
    const m = words(normalize(texte.replace(/\[[^\]]*\]/g, ' ')));
    for (let k = 0; k + 2 < m.length; k++) { const cle = `${m[k]} ${m[k + 1]} ${m[k + 2]}`; out.set(cle, out.has(cle) ? -1 : starts[i]!); }
  });
  return out;
};
interface Rencontre { t: number; d: number }
/** L'écart du milieu : quelques rencontres fausses n'y changent rien. */
const milieu = (l: Rencontre[]): number => l.map(({ d }) => d).sort((x, y) => x - y)[l.length >> 1]!;

/** Les écarts de cette paire de vidéos, prouvés ; aucun si rien ne dit qu'elles montrent le même moment. */
export function caler(a: Dit, b: Dit): Troncon[] {
  const la = trios(b), rencontres: Rencontre[] = [];
  for (const [cle, t] of trios(a)) { const u = la.get(cle); if (t >= 0 && u !== undefined && u >= 0) rencontres.push({ t, d: u - t }); }
  if (!rencontres.length) return [];
  rencontres.sort((x, y) => x.t - y.t);

  // De demi-minute en demi-minute, l'écart que le plus de rencontres partagent.
  const suites: { ecart: number; l: Rencontre[]; n: number }[] = [];
  for (let m = rencontres[0]!.t; m <= rencontres.at(-1)!.t + PAS; m += PAS) {
    const pres = rencontres.filter(({ t }) => t >= m - AVANT && t < m + APRES);
    const e = pres.map(({ d }) => pres.filter((x) => Math.abs(x.d - d) <= MEME)).reduce((x, y) => (y.length > x.length ? y : x), []);
    if (e.length < FIDELES) continue;
    const ecart = milieu(e), derniere = suites.at(-1);
    if (derniere && Math.abs(derniere.ecart - ecart) <= MEME) { derniere.l.push(...e); derniere.n++; }
    else suites.push({ ecart, l: e, n: 1 });
  }
  // Une coïncidence retirée, l'écart d'avant et celui d'après n'en font souvent qu'un.
  const groupes: Rencontre[][] = [];
  for (const { l } of suites.filter((x) => x.n >= TENU)) {
    const avant = groupes.at(-1);
    if (avant && Math.abs(milieu(avant) - milieu(l)) <= MEME) avant.push(...l); else groupes.push(l);
  }
  const troncons: Troncon[] = groupes.map((l) => ({ de: l[0]!.t, a: l.reduce((n, x) => Math.max(n, x.t), 0), ecart: milieu(l) }));
  troncons.forEach((x, i) => {
    const s = troncons[i + 1];
    if (!s) return;
    // Deux écarts se touchent : la coupe est entre les deux.
    if (s.de - x.a <= TROU) x.a = s.de = (x.a + s.de) / 2;
  });
  if (troncons.length) { troncons[0]!.de = Math.max(0, troncons[0]!.de - MARGE); troncons.at(-1)!.a += MARGE; }
  return troncons;
}
/** Où en est l'autre vidéo à cet instant ; rien si elle ne le montre pas. */
export function ailleurs(l: Troncon[], t: number, duree = Infinity): number | undefined {
  const x = l.find((s) => t >= s.de && t <= s.a), u = x && t + x.ecart;
  return u !== undefined && u >= 0 && u < duree ? u : undefined;
}
