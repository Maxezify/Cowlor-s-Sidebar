import { horloge } from '@/../src/page/textes';
import type { Hit } from './search/engine';
import type { VideoMeta } from './types';

/** Lien court qui ouvre la vidéo juste avant le passage. */
export const momentUrl = (videoId: string, time: number, lead = 0): string =>
  `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(time - lead))}`;

/** Citation resserrée autour du premier mot trouvé. */
export function quote(hit: Hit, max = 160): string {
  if (hit.text.length <= max) return hit.text;
  const [from, to] = hit.marks[0] ?? [0, 0];
  let a = Math.max(0, Math.round((from + to) / 2 - max / 2));
  let b = Math.min(hit.text.length, a + max);
  a = Math.max(0, b - max);
  if (a > 0) a = hit.text.indexOf(' ', a) + 1;
  if (b < hit.text.length) b = hit.text.lastIndexOf(' ', b);
  if (from < a || b <= from) return hit.text.slice(from, from + max);
  return `${a > 0 ? '… ' : ''}${hit.text.slice(a, b)}${b < hit.text.length ? ' …' : ''}`;
}

export const momentText = (hit: Hit, video: VideoMeta, lead: number): string =>
  `« ${quote(hit)} »\n${video.title} — ${horloge(hit.time)}\n${momentUrl(hit.videoId, hit.time, lead)}`;
