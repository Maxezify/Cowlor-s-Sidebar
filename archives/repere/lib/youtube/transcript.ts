import type { Chapter, Transcript } from '../types';
import { YoutubeError } from './errors';
import { innertube } from './innertube';

const PANEL = 'PAmodern_transcript_view';

/** L'identifiant de la vidéo, encodé comme le fait le panneau « Transcription ». */
export function panelParams(videoId: string): string {
  const id = new TextEncoder().encode(videoId);
  const body = [0x0a, id.length, ...id, 0x18, 0x01];
  return btoa(String.fromCharCode(0xaa, 0x09, body.length, ...body));
}

/** « 1:02:03 » → 3723. */
export const clockToSeconds = (clock: string): number =>
  clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);

/* eslint-disable @typescript-eslint/no-explicit-any -- format non documenté */

export function parseTranscript(videoId: string, lang: string, data: any, now = Date.now()): Transcript {
  const transcript: Transcript = { videoId, lang, starts: [], texts: [], chapters: [], fetchedAt: now };
  // Sans sous-titres, YouTube renvoie une réponse valide mais sans contenu.
  if (!data?.content) {
    if (data?.responseContext) return transcript;
    throw new YoutubeError('format', 'Réponse de sous-titres inattendue');
  }
  const sections = data.content.engagementPanelSectionListRenderer?.content?.sectionListRenderer?.contents;
  if (!Array.isArray(sections)) throw new YoutubeError('format', 'Liste de sous-titres introuvable');

  for (const { itemSectionRenderer: section } of sections) {
    const title: unknown = section?.header?.macroMarkersPanelItemViewModel?.item?.timelineChapterViewModel?.title;
    let chapter: Chapter | undefined;
    // « Chapitre 3 : Les listes » → « Les listes »
    if (typeof title === 'string') chapter = { start: 0, title: title.replace(/^\p{L}+\s+\d+\s*[:：]\s*/u, '') };

    for (const entry of section?.contents ?? []) {
      const item = entry.macroMarkersPanelItemViewModel;
      const line = item?.item?.timelineItemViewModel;
      if (!line) continue;
      const exact = item.onTap?.innertubeCommand?.watchEndpoint?.startTimeSeconds;
      const start = typeof exact === 'number' ? exact : clockToSeconds(String(line.timestamp));
      const text = (line.contentItems ?? [])
        .map((c: any) => c.transcriptSegmentViewModel?.simpleText ?? '')
        .join(' ')
        .trim();
      if (!Number.isFinite(start)) throw new YoutubeError('format', 'Ligne de sous-titres sans horaire');
      if (chapter) {
        transcript.chapters.push({ ...chapter, start });
        chapter = undefined;
      }
      if (!text) continue;
      transcript.starts.push(start);
      transcript.texts.push(text);
    }
  }
  if (!transcript.starts.length && sections.length) {
    throw new YoutubeError('format', 'Aucune ligne lisible dans les sous-titres');
  }
  return transcript;
}

export const fetchTranscript = async (videoId: string, lang: string, signal?: AbortSignal): Promise<Transcript> =>
  parseTranscript(
    videoId,
    lang,
    await innertube('get_panel', { panelId: PANEL, params: panelParams(videoId) }, lang, signal),
  );
