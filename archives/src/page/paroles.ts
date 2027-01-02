/* Ce qui est dit dans une vidéo : les sous-titres de YouTube, que Repère garde déjà sur cet ordinateur. Une vidéo lue une fois ne l'est plus. */
import { readTranscripts, saveTranscript } from '@/lib/cache';
import type { Transcript } from '@/lib/types';
import { captionLanguage } from '../langues/i18n.svelte';
import { youtube } from './pont';

/** Ce que cet ordinateur en sait déjà, sans rien demander. */
export const parolesGardees = async (video: string): Promise<Transcript | undefined> => (await readTranscripts([video], captionLanguage()).catch(() => undefined))?.get(video);
/** `retente` : une réponse vide gardée depuis moins d'un jour ne suffit pas, les sous-titres ont pu arriver depuis. */
export async function paroles(video: string, signal?: AbortSignal, retente = false): Promise<Transcript> {
  const connues = await parolesGardees(video);
  if (connues && (connues.texts.length || !retente)) return connues;
  const lues = await youtube('transcript', { videoId: video, lang: captionLanguage() }, signal);
  await saveTranscript(lues).catch(() => {});
  return lues;
}
/** La ligne que l'on entend à cet instant. */
export const ditA = ({ starts, texts }: Transcript, t: number): string | undefined => texts[starts.findLastIndex((s) => s <= t)];
