/** Miniature 16:9, servie par un domaine de YouTube qui n'a pas de cookies. */
export const thumbnailUrl = (videoId: string): string => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
