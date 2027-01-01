import type { VideoMeta } from '../types';
import { uploadsOf, type RawPage, type RawVideo, type Target } from './collection';
import { estimateDates } from './dates';
import { kindOf } from './errors';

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

/** Parcourt une playlist, ou toute une chaîne, page après page ; chaque étape donne toutes les vidéos connues jusque-là. */
export async function* listVideos(
  channel: boolean,
  { key, title }: { key: string; title: string },
  read: (target: Target, signal: AbortSignal) => Promise<RawPage>,
  signal: AbortSignal,
): AsyncGenerator<{ title: string; videos: VideoMeta[] }> {
  let target: Target | undefined = { listId: channel ? uploadsOf(key) : key };
  const raw: RawVideo[] = [];
  const seen = new Set<string>();
  while (target) {
    const asked: Target = target;
    const page: RawPage = await patiently(() => read(asked, signal), signal);
    if ('listId' in asked) title = (channel ? page.owner : page.title) ?? title;
    for (const video of page.videos) {
      if (seen.has(video.id)) continue;
      seen.add(video.id);
      raw.push({ ...video, channel: video.channel ?? (channel ? title : undefined) });
    }
    // Les dates d'une chaîne se précisent à mesure que la liste s'allonge.
    yield { title, videos: estimateDates(raw, channel) };
    target = page.continuation ? { continuation: page.continuation } : undefined;
  }
}
