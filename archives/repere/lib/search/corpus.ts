import type { Chapter, Transcript, VideoMeta } from '../types';
import { detectLanguage } from '../text/language';
import { normalize } from '../text/normalize';

/** Une vidéo prête à être fouillée. */
export interface Doc {
  meta: VideoMeta;
  /** Lignes jointes par un saut de ligne. */
  raw: string;
  /** Même longueur que `raw`, sans accents ni majuscules. */
  flat: string;
  /** Position de début de chaque ligne dans `raw`. */
  offsets: number[];
  starts: number[];
  end: number;
  chapters: Chapter[];
  lang?: string;
}

/** Durée supposée de la dernière ligne quand celle de la vidéo est inconnue. */
const LAST_LINE = 8;

export function toDoc(meta: VideoMeta, transcript: Transcript): Doc {
  const lines = transcript.texts.map((t) => t.replace(/\s+/g, ' ').trim());
  const offsets: number[] = [];
  let at = 0;
  for (const line of lines) {
    offsets.push(at);
    at += line.length + 1;
  }
  const raw = lines.join('\n');
  const flat = normalize(raw);
  const last = transcript.starts.at(-1) ?? 0;
  return {
    meta,
    raw,
    flat,
    offsets,
    starts: transcript.starts,
    end: Math.max(meta.duration ?? 0, last + (meta.duration ? 0 : LAST_LINE)),
    chapters: transcript.chapters,
    // Trop peu de mots pour la reconnaître : on croit la langue annoncée.
    lang: detectLanguage(flat) ?? (transcript.lang.split('-')[0] || undefined),
  };
}

/** Dernier indice `i` tel que `sorted[i] <= value`. */
export function floorIndex(sorted: ArrayLike<number>, value: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (sorted[mid]! <= value) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export const lineEnd = (doc: Doc, line: number): number =>
  Math.max(doc.starts[line + 1] ?? doc.end, doc.starts[line]!);

export const lineText = (doc: Doc, line: number): string =>
  doc.raw.slice(doc.offsets[line]!, (doc.offsets[line + 1] ?? doc.raw.length + 1) - 1);

/**
 * Instant estimé d'une position dans le texte. YouTube ne date que les lignes
 * (8 s en moyenne) : on suppose que la parole y avance régulièrement.
 */
export function timeAt(doc: Doc, position: number, line = floorIndex(doc.offsets, position)): number {
  const start = doc.starts[line]!;
  const length = (doc.offsets[line + 1] ?? doc.raw.length + 1) - 1 - doc.offsets[line]!;
  const share = length > 0 ? (position - doc.offsets[line]!) / length : 0;
  // Une longue pause après la ligne ne doit pas étirer l'estimation.
  const spoken = Math.min(lineEnd(doc, line) - start, Math.max(4, length / 9));
  return start + share * spoken;
}

export const chapterAt = (doc: Doc, time: number): string | undefined => {
  let found: string | undefined;
  for (const c of doc.chapters) {
    if (c.start > time + 0.5) break;
    found = c.title;
  }
  return found;
};
