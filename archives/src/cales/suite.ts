/* « Écouter à la suite » : deux moments dont les extraits se recouvrent se jouent d'une traite.
   Chaque extrait déborde un peu, avant et après le mot trouvé. Joués un par un, deux moments
   proches feraient réentendre ce que l'on vient d'écouter. */
import type { Hit } from '@/lib/search/engine';

export const AVANT = 5;
export const APRES = 8;
const debut = (h: Hit): number => Math.max(0, h.time - AVANT);

/** Un groupe : des moments d'une même vidéo, dans l'ordre du temps, dont chacun commence avant la fin des précédents. */
function traites(hits: Hit[]): Hit[][] {
  const groupes = new Map<Hit, Hit[]>();
  for (const suite of Map.groupBy(hits, (h) => h.videoId).values()) {
    let groupe: Hit[] = [];
    let fin = -Infinity;
    for (const h of suite.toSorted((a, b) => a.time - b.time || a.until - b.until)) {
      if (debut(h) > fin) groupe = [];
      groupe.push(h);
      groupes.set(h, groupe);
      fin = groupe.length > 1 ? Math.max(fin, h.until + APRES) : h.until + APRES;
    }
  }
  // Un groupe se joue là où son premier moment était attendu, même quand la liste est triée par pertinence.
  return [...new Set(hits.map((h) => groupes.get(h)!))];
}

/** L'ordre d'écoute. Le moment d'où l'on part garde sa place : ceux d'avant restent avant. */
export const ordonner = (hits: Hit[], depuis: number): Hit[] =>
  [hits.slice(0, depuis), hits.slice(depuis)].flatMap((part) => traites(part).flat());

/** À partir de ce moment : le dernier que l'on entendra sans coupure, et l'instant où s'arrêter. */
export function traite(hits: Hit[], index: number): { dernier: number; fin: number } {
  let dernier = index;
  let fin = hits[index]!.until + APRES;
  for (;;) {
    const h = hits[dernier + 1];
    if (!h || h.videoId !== hits[index]!.videoId || h.time < hits[dernier]!.time || debut(h) > fin) return { dernier, fin };
    fin = Math.max(fin, h.until + APRES);
    dernier++;
  }
}

/** Le moment que l'on entend, dans la traite en cours. */
export function entendu(hits: Hit[], premier: number, dernier: number, temps: number): number {
  let i = premier;
  while (i < dernier && hits[i + 1]!.time <= temps) i++;
  return i;
}
