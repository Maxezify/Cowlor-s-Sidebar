import type { Methods } from '../rpc';
import type { VideoMeta } from '../types';
import { uploadsOf, type RawPage, type RawVideo } from './collection';
import { estimateDates } from './dates';
import { kindOf } from './errors';

export interface Listable {
  scope: 'playlist' | 'channel';
  /** Identifiant, ou adresse pour une chaîne. */
  key: string;
  title: string;
}
export type Call = <M extends keyof Methods>(method: M, params: Methods[M][0], signal?: AbortSignal) => Promise<Methods[M][1]>;

/** Les refus passagers de YouTube disparaissent en général au deuxième essai. */
async function patiently<T>(job: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await job();
    } catch (e) {
      const kind = kindOf(e);
      if (signal.aborted || attempt >= 3 || (kind !== 'retry' && kind !== 'offline')) throw e;
      await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
}

/** Parcourt la liste page après page ; chaque étape donne toutes les vidéos connues jusque-là. */
export async function* listVideos(source: Listable, call: Call, lang: string, signal: AbortSignal): AsyncGenerator<Listable & { videos: VideoMeta[] }> {
  const channel = source.scope === 'channel';
  let { key, title } = source;
  if (channel && !key.startsWith('UC')) key = await patiently(() => call('channel', { url: source.key, lang }, signal), signal);
  let target: { listId: string } | { continuation: string } | undefined = { listId: channel ? uploadsOf(key) : key };
  const raw: RawVideo[] = [];
  const seen = new Set<string>();
  while (target) {
    const asked: { listId: string } | { continuation: string } = target;
    const page: RawPage = await patiently(() => call('list', { target: asked, lang }, signal), signal);
    if ('listId' in asked) title = (channel ? page.owner : page.title) ?? title;
    for (const video of page.videos) {
      if (seen.has(video.id)) continue;
      seen.add(video.id);
      raw.push({ ...video, channel: video.channel ?? (channel ? title : undefined) });
    }
    // Les dates d'une chaîne se précisent à mesure que la liste s'allonge.
    yield { scope: source.scope, key, title, videos: estimateDates(raw, channel) };
    target = page.continuation ? { continuation: page.continuation } : undefined;
  }
}

/** « @nom », « nom », adresse complète ou identifiant : ce que l'on peut taper pour désigner une chaîne. */
export function channelAddress(typed: string): string | undefined {
  const text = typed.trim();
  if (/^UC[\w-]{22}$/.test(text)) return text;
  const path = text.match(/youtube\.com\/((?:@|channel\/|c\/|user\/)[^/?#\s]+)/i)?.[1];
  if (path) return path.startsWith('channel/UC') ? path.slice(8) : `https://www.youtube.com/${path}`;
  if (!text || /[/:]/.test(text)) return undefined;
  const handle = text.replace(/^@/, '').replace(/\s+/g, '');
  return handle ? `https://www.youtube.com/@${encodeURIComponent(handle)}` : undefined;
}
