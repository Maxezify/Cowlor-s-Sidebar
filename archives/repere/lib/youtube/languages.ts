import type { CaptionTrack } from '../types';

/** Langues d'interface de YouTube : il refuse (erreur 400) toute demande dans une autre. */
const KNOWN = new Set(
  ('af am ar as az be bg bn bs ca cs da de el en en-GB en-IN es es-419 es-US et eu fa fi fil fr fr-CA gl gu hi hr hu hy id is it iw ja ka kk km kn ko ky ' +
    'lo lt lv mk ml mn mr ms my ne nl no or pa pl pt pt-PT ro ru si sk sl sq sr sr-Latn sv sw ta te th tr uk ur uz vi zh-CN zh-HK zh-TW zu').split(' '),
);
const ALIASES: Record<string, string> = {
  he: 'iw', nb: 'no', nn: 'no', tl: 'fil', zh: 'zh-CN', 'zh-Hans': 'zh-CN', 'zh-SG': 'zh-CN', 'zh-Hant': 'zh-TW', 'zh-MO': 'zh-HK',
};

/** Traduit un code de langue en code accepté par YouTube, s'il existe. */
export function toYoutubeLanguage(code: string): string | undefined {
  for (const candidate of [code, code.split('-').slice(0, 2).join('-'), code.split('-')[0]!]) {
    const known = ALIASES[candidate] ?? candidate;
    if (KNOWN.has(known)) return known;
  }
  return undefined;
}

/** Une entrée par langue réellement demandable ; les sous-titres relus passent avant les automatiques. */
export function readableTracks(tracks: CaptionTrack[]): CaptionTrack[] {
  const out = new Map<string, CaptionTrack>();
  for (const track of tracks.toSorted((a, b) => Number(a.auto) - Number(b.auto))) {
    const lang = toYoutubeLanguage(track.lang);
    if (lang && !out.has(lang)) out.set(lang, { ...track, lang });
  }
  return [...out.values()];
}
