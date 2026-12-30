import type { VideoMeta } from './types';

export type Unit = 'month' | 'quarter' | 'year';

export interface Bin {
  start: number;
  /** Mots trouvés dans les vidéos de la période. */
  mentions: number;
  /** Vidéos de la période où le mot apparaît. */
  matching: number;
  /** Vidéos lues sur la période. */
  videos: number;
}

export interface Timeline {
  unit: Unit;
  bins: Bin[];
  approx: boolean;
}

const floor = (time: number, unit: Unit): Date => {
  const d = new Date(time);
  const month = unit === 'year' ? 0 : unit === 'quarter' ? d.getMonth() - (d.getMonth() % 3) : d.getMonth();
  return new Date(d.getFullYear(), month, 1);
};
const STEP: Record<Unit, number> = { month: 1, quarter: 3, year: 12 };

/**
 * Répartition d'un sujet dans le temps. Au-delà d'un an, YouTube ne donne que
 * l'année de mise en ligne : la période s'élargit pour ne pas simuler une
 * précision que l'on n'a pas.
 */
export function buildTimeline(videos: VideoMeta[], mentions: Map<string, number>): Timeline | undefined {
  const dated = videos.filter((v) => v.publishedAt !== undefined);
  if (dated.length < 3) return undefined;
  const times = dated.map((v) => v.publishedAt!);
  const oldest = times.reduce((a, b) => Math.min(a, b));
  const newest = times.reduce((a, b) => Math.max(a, b));
  const years = (newest - oldest) / (365.25 * 86_400_000);
  const unit: Unit = years <= 1.5 ? 'month' : years <= 6 ? 'quarter' : 'year';

  const bins = new Map<number, Bin>();
  const last = floor(newest, unit).getTime();
  for (let d = floor(oldest, unit); d.getTime() <= last; d = new Date(d.getFullYear(), d.getMonth() + STEP[unit], 1)) {
    bins.set(d.getTime(), { start: d.getTime(), mentions: 0, matching: 0, videos: 0 });
  }
  if (bins.size < 2) return undefined;
  for (const video of dated) {
    const bin = bins.get(floor(video.publishedAt!, unit).getTime())!;
    const found = mentions.get(video.id) ?? 0;
    bin.videos++;
    bin.mentions += found;
    if (found) bin.matching++;
  }
  return { unit, bins: [...bins.values()], approx: dated.some((v) => v.dateApprox) };
}
