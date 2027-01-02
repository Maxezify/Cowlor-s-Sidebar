/* Retrouver le jour d'une vieille vidéo. Dans ses listes, YouTube n'écrit qu'un âge arrondi, « il y a 2 ans » ; mais il les range par date, et donne le jour exact d'une vidéo à la fois. */
import type { Video } from './donnees';

export const JOUR = 86_400_000;
/** Entre ces deux instants, le plus tôt d'abord. */
export type Fourchette = [de: number, a: number];
const UNITES: [RegExp, number][] = [[/^sec/, JOUR / 86_400], [/^min/, JOUR / 1440], [/^(heure|hour)/, JOUR / 24], [/^(jour|day)/, JOUR], [/^(sem|week)/, 7 * JOUR]];
/** Ce que couvre « il y a 11 mois », lu à l'instant `lu`. Un jour de marge de chaque côté : mieux vaut trop large que faux. */
export function fourchette(age: string, lu: number): Fourchette | undefined {
  const m = age.toLowerCase().match(/(\d+)\s+(sec|min|heure|hour|jour|day|sem|week|mois|month|an|year)/);
  if (!m) return undefined;
  const n = Number(m[1]), u = UNITES.find(([r]) => r.test(m[2]!))?.[1];
  const [jeune, vieux] = u ? [n * u, (n + 1) * u] : /^mo/.test(m[2]!) ? [30 * n * JOUR, 30.5 * (n + 1) * JOUR] : [365 * n * JOUR, 365.25 * (n + 1) * JOUR];
  const marge = u && u < JOUR ? 0 : JOUR;
  return [lu - vieux - marge, lu - jeune + marge];
}

/** Ce que l'on sait de la date d'une vidéo de la liste. */
export type Datee = Pick<Video, 'id' | 'le'> & { entre: Fourchette };
const borner = (x: number, [de, a]: Fourchette): number => Math.min(a, Math.max(de, x));
/**
 * Une date probable pour chacune, de la plus récente à la plus ancienne : entre deux vidéos dont on sait le jour, et entre deux changements d'âge, elles se répartissent régulièrement.
 * Jamais hors de ce que YouTube en dit.
 */
export function situer(l: Datee[], exactes: ReadonlyMap<string, number> = new Map()): number[] {
  const reperes: [place: number, quand: number][] = [];
  l.forEach((v, i) => {
    const sure = v.le ?? exactes.get(v.id), avant = l[i - 1]?.entre;
    // « 11 mois », puis « 1 an » : la frontière entre les deux a un jour.
    if (avant && avant[0] !== v.entre[0] && avant[0] > v.entre[0]) reperes.push([i - 0.5, (Math.max(avant[0], v.entre[0]) + Math.min(avant[1], v.entre[1])) / 2]);
    if (sure !== undefined) reperes.push([i, sure]);
  });
  const premier = l[0], dernier = l.at(-1);
  if (!premier || !dernier) return [];
  if (!reperes.length || reperes[0]![0] > 0) reperes.unshift([-0.5, premier.entre[1]]);
  // La dernière tranche est souvent coupée : elle garde le rythme de ce qui précède.
  const [pa, ta] = reperes[0]!, [pz, tz] = reperes.at(-1)!, reste = l.length - 0.5 - pz;
  if (reste > 0) reperes.push([l.length - 0.5, Math.max(dernier.entre[0], pz > pa ? tz - ((ta - tz) / (pz - pa)) * reste : dernier.entre[0])]);
  let k = 0;
  return l.map((v, i) => {
    const sure = v.le ?? exactes.get(v.id);
    if (sure !== undefined) return sure;
    while (k < reperes.length - 2 && reperes[k + 1]![0] <= i) k++;
    const [p, t] = reperes[k]!, [q, u] = reperes[k + 1] ?? reperes[k]!;
    return borner(q > p ? t + ((u - t) * (i - p)) / (q - p) : t, v.entre);
  });
}

/** Combien de jours une vidéo peut être à côté de la date, et combien l'on en demande à YouTube pour une liste et une année. */
export const AUTOUR = 3, QUESTIONS = 8;
/**
 * Les vidéos mises en ligne autour de `cible`, avec leur jour exact. On demande d'abord celle qui devrait tomber juste, et chaque réponse resserre la recherche.
 * Ce qui n'a pas pu être vérifié n'est pas rendu.
 */
export async function autourDe<V extends Datee>(l: V[], cible: number, dater: (id: string) => Promise<number | undefined>): Promise<{ video: V; jour: number }[]> {
  const tard = cible + AUTOUR * JOUR, tot = cible - AUTOUR * JOUR;
  const exactes = new Map<string, number>(), muettes = new Set<number>(), out: { video: V; jour: number }[] = [];
  let lo = -1, hi = l.length;
  while (lo + 1 < hi && l[lo + 1]!.entre[0] > tard) lo++;
  while (hi - 1 > lo && l[hi - 1]!.entre[1] < tot) hi--;
  for (let n = 0; n < QUESTIONS; n++) {
    const vers = situer(l, exactes);
    let i = -1;
    for (let j = lo + 1; j < hi; j++) if (!muettes.has(j) && !exactes.has(l[j]!.id) && (i < 0 || Math.abs(vers[j]! - cible) < Math.abs(vers[i]! - cible))) i = j;
    if (i < 0) break;
    const jour = await dater(l[i]!.id);
    if (jour === undefined) { muettes.add(i); continue; }
    exactes.set(l[i]!.id, jour);
    if (jour > tard) lo = i; else if (jour < tot) hi = i; else out.push({ video: l[i]!, jour });
  }
  return out;
}
/** Le même jour, `n` années plus tôt, à minuit. */
export const ilYaNAns = (n: number, t = Date.now()): number => { const d = new Date(t); return new Date(d.getFullYear() - n, d.getMonth(), d.getDate()).getTime(); };
