export type Place =
  | { kind: 'watch'; videoId: string; listId?: string }
  | { kind: 'playlist'; listId: string }
  | { kind: 'channel'; url: string }
  | { kind: 'other' };

/** Mixes générés pour chaque visiteur (`RD…`), « À regarder plus tard », « J'aime » : illisibles sans compte. */
const PERSONAL = /^(RD|WL$|LL$|LM$)/;

const listOf = (url: URL): string | undefined => {
  const id = url.searchParams.get('list');
  return id && !PERSONAL.test(id) ? id : undefined;
};

export function placeOf(href: string): Place {
  const url = new URL(href);
  const videoId = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/shorts\/([\w-]{11})/)?.[1];
  if (videoId) return { kind: 'watch', videoId, listId: listOf(url) };
  if (url.pathname === '/playlist') {
    const listId = listOf(url);
    if (listId) return { kind: 'playlist', listId };
  }
  const channel = url.pathname.match(/^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/);
  if (channel) return { kind: 'channel', url: `https://www.youtube.com/${channel[1]}` };
  return { kind: 'other' };
}

/** Miniature 16:9, servie par un domaine de YouTube qui n'a pas de cookies. */
export const thumbnailUrl = (videoId: string): string => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;

export const watchUrl = (videoId: string, time = 0, listId?: string): string => {
  const url = new URL('https://www.youtube.com/watch');
  url.searchParams.set('v', videoId);
  if (listId) url.searchParams.set('list', listId);
  if (time >= 1) url.searchParams.set('t', `${Math.floor(time)}s`);
  return url.href;
};
