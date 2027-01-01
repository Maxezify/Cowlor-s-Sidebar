import type { VideoMeta } from '../types';
import { YoutubeError } from './errors';
import { innertube } from './innertube';
import { parseAge } from './dates';
import { clockToSeconds } from './transcript';

/* eslint-disable @typescript-eslint/no-explicit-any -- format non documenté */

export type RawVideo = VideoMeta & { age?: string };
export interface RawPage {
  title?: string;
  owner?: string;
  total?: number;
  videos: RawVideo[];
  continuation?: string;
}
/** Une liste par son identifiant, ou la suite de la précédente. */
export type Target = { listId: string } | { continuation: string };

const runs = (t: any): string => t?.simpleText ?? t?.runs?.map((r: any) => r.text).join('') ?? '';

function toVideo(lockup: any): RawVideo | undefined {
  if (lockup?.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || typeof lockup.contentId !== 'string') return undefined;
  const meta = lockup.metadata?.lockupMetadataViewModel;
  const parts: any[] = (meta?.metadata?.contentMetadataViewModel?.metadataRows ?? []).flatMap((r: any) => r.metadataParts ?? []);
  const texts = parts.map((p) => p.text?.content).filter((t): t is string => typeof t === 'string');
  const owner = meta?.image?.decoratedAvatarViewModel?.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId;
  const linked = parts.find((p) => p.text?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId?.startsWith('UC'));
  const badge = (lockup.contentImage?.thumbnailViewModel?.overlays ?? [])
    .flatMap((o: any) => o.thumbnailBottomOverlayViewModel?.badges ?? [])
    .map((b: any) => b.thumbnailBadgeViewModel?.text)
    .find((t: unknown) => typeof t === 'string' && /^\d+(:\d{2})+$/.test(t));
  return {
    id: lockup.contentId,
    title: meta?.title?.content ?? lockup.contentId,
    channelId: owner,
    channel: linked?.text.content,
    duration: badge ? clockToSeconds(badge) : undefined,
    age: texts.findLast((t) => parseAge(t) !== undefined),
  };
}

export function parsePage(data: any): RawPage {
  const list =
    data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]
      ?.itemSectionRenderer?.contents ??
    data?.onResponseReceivedActions?.find((a: any) => a.appendContinuationItemsAction)?.appendContinuationItemsAction
      ?.continuationItems;
  if (!Array.isArray(list)) {
    // Une playlist privée ou supprimée donne une réponse valide, avec une alerte.
    if (data?.alerts) throw new YoutubeError('missing', 'Playlist introuvable ou privée');
    throw new YoutubeError('format', 'Liste de vidéos introuvable');
  }
  const header = data.header?.playlistHeaderRenderer;
  const count = runs(header?.numVideosText).replace(/[^\d]/g, '');
  const token = list
    .map((i: any) => i.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token)
    .find((t: unknown) => typeof t === 'string');
  const videos = list.map((i: any) => toVideo(i.lockupViewModel)).filter((v): v is RawVideo => v !== undefined);
  if (!videos.length && list.some((i: any) => i.lockupViewModel)) {
    throw new YoutubeError('format', 'Vidéos illisibles dans la liste');
  }
  return {
    title: data.metadata?.playlistMetadataRenderer?.title,
    owner: runs(header?.ownerText) || undefined,
    total: count ? Number(count) : undefined,
    videos,
    continuation: token,
  };
}

export async function fetchPage(target: Target, lang: string, signal: AbortSignal): Promise<RawPage> {
  const body = 'listId' in target ? { browseId: `VL${target.listId}` } : target;
  return parsePage(await innertube('browse', body, lang, signal));
}

/** Toutes les vidéos d'une chaîne se trouvent dans une playlist cachée, du même identifiant. */
export const uploadsOf = (channelId: string): string => `UU${channelId.slice(2)}`;

export interface FeedEntry {
  id: string;
  title: string;
  publishedAt: number;
}

export function parseFeed(xml: string): FeedEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return [...doc.getElementsByTagName('entry')].flatMap((entry) => {
    const text = (tag: string) => entry.getElementsByTagName(tag)[0]?.textContent ?? '';
    const id = text('yt:videoId');
    const publishedAt = Date.parse(text('published'));
    return id && Number.isFinite(publishedAt) ? [{ id, title: text('title'), publishedAt }] : [];
  });
}
