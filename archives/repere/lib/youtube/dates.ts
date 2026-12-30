import type { VideoMeta } from '../types';

const DAY = 86_400_000;
const UNITS: [RegExp, number][] = [
  [/^second/, DAY / 86_400],
  [/^minute/, DAY / 1_440],
  [/^(heure|hour)/, DAY / 24],
  [/^(jour|day)/, DAY],
  [/^(semaine|week)/, 7 * DAY],
  [/^(mois|month)/, 30.44 * DAY],
  [/^(an|year)/, 365.25 * DAY],
];

export interface Age {
  /** Bornes de l'intervalle, en millisecondes avant maintenant. */
  from: number;
  to: number;
}

/** « il y a 3 ans », « Streamed 2 weeks ago » → intervalle d'âge. */
export function parseAge(text: string): Age | undefined {
  const m = text.match(/(\d+)\s+(second|minute|heure|hour|jour|day|semaine|week|mois|month|années?|ans?|year)/i);
  if (!m) return undefined;
  const unit = UNITS.find(([pattern]) => pattern.test(m[2]!.toLowerCase()))![1];
  const n = Number(m[1]);
  return { from: n * unit, to: (n + 1) * unit };
}

/**
 * YouTube ne donne que des âges arrondis. Dans une chaîne, l'ordre des vidéos
 * est connu : on répartit donc régulièrement celles qui portent la même mention.
 * Les dates restent approximatives, et signalées comme telles.
 */
export function estimateDates(videos: (VideoMeta & { age?: string })[], ordered: boolean, now = Date.now()): VideoMeta[] {
  const out: VideoMeta[] = [];
  for (let i = 0; i < videos.length; ) {
    let j = i + 1;
    while (ordered && j < videos.length && videos[j]!.age === videos[i]!.age) j++;
    const age = videos[i]!.age ? parseAge(videos[i]!.age!) : undefined;
    for (let k = i; k < j; k++) {
      const { age: _, ...meta } = videos[k]!;
      if (age) {
        const share = (k - i + 0.5) / (j - i);
        meta.publishedAt = Math.round(now - age.from - share * (age.to - age.from));
        meta.dateApprox = true;
      }
      out.push(meta);
    }
    i = j;
  }
  return out;
}
