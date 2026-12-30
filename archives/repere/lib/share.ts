import type { Hit } from './search/engine';
import type { VideoMeta } from './types';

/** 3723 → « 1:02:03 ». */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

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
  `« ${quote(hit)} »\n${video.title} — ${clock(hit.time)}\n${momentUrl(hit.videoId, hit.time, lead)}`;

const mdEscape = (s: string): string => s.replace(/([\\`*_[\]<>#|])/g, '\\$1');

/** Seuls les passages trouvés sont exportés, jamais les sous-titres complets. */
export function toMarkdown(query: string, hits: Hit[], videos: Map<string, VideoMeta>, lead: number): string {
  const lines = [`# ${mdEscape(query)}`, ''];
  let current = '';
  for (const hit of hits) {
    if (hit.videoId !== current) {
      current = hit.videoId;
      if (lines.at(-1) !== '') lines.push('');
      lines.push(`## ${mdEscape(videos.get(current)?.title ?? current)}`, '');
    }
    lines.push(`- [${clock(hit.time)}](${momentUrl(hit.videoId, hit.time, lead)}) ${mdEscape(quote(hit, 240))}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Les tableurs exécutent les cellules qui commencent par ces signes. */
const csvCell = (value: string | number): string => {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function toCsv(header: string[], hits: Hit[], videos: Map<string, VideoMeta>, lead: number): string {
  const rows = hits.map((hit) => {
    const video = videos.get(hit.videoId);
    return [video?.title ?? hit.videoId, video?.channel ?? '', clock(hit.time), hit.text, momentUrl(hit.videoId, hit.time, lead)];
  });
  // La marque d'ordre des octets indique l'UTF-8 à Excel.
  return `\ufeff${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
