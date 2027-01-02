import { YoutubeError } from './errors';

/**
 * Appels internes de la page YouTube.
 *
 * À n'utiliser que depuis le script injecté : les mêmes appels partis du
 * service worker sont refusés (403), car ils ne viennent pas de youtube.com.
 * Aucun cookie n'est envoyé : rien ne relie ces lectures au compte.
 */
let version: string | undefined;

function clientVersion(): string {
  if (version) return version;
  for (const script of document.scripts) {
    const found = script.textContent?.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
    if (found) return (version = found[1]!);
  }
  throw new YoutubeError('format', 'Version du client YouTube introuvable');
}

export async function innertube(
  endpoint: 'get_panel' | 'browse' | 'search' | 'navigation/resolve_url' | 'updated_metadata',
  body: Record<string, unknown>,
  lang: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const client = { clientName: 'WEB', clientVersion: clientVersion(), hl: lang };
  let response: Response;
  try {
    response = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context: { client }, ...body }),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new YoutubeError('offline', 'YouTube est injoignable');
  }
  if (response.status === 429 || response.status === 403) {
    throw new YoutubeError('blocked', `YouTube a répondu ${response.status}`);
  }
  if (response.status === 404) throw new YoutubeError('missing', 'Introuvable sur YouTube');
  if (!response.ok) throw new YoutubeError('retry', `YouTube a répondu ${response.status}`);
  try {
    return await response.json();
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw new YoutubeError('format', 'Réponse de YouTube illisible');
  }
}
