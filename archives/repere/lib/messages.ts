import type { AvoidState } from './rpc';
import type { Alert, Follow } from './settings';
import type { Transcript, VideoMeta } from './types';

/** Messages de la page vers le service worker. */
export interface Tasks {
  /** Doit être traité dans la foulée du clic, sinon Chrome refuse d'ouvrir le panneau. */
  'open-panel': [data: undefined, result: void];
  /** Une vidéo est regardée ; renvoie vrai s'il manque ses sous-titres. */
  'library-open': [data: { video: VideoMeta; lang: string }, result: boolean];
  'library-add': [data: { video: VideoMeta; transcript: Transcript }, result: void];
  /** Moments à éviter dans une vidéo ; indéfini s'il faut d'abord fournir ses sous-titres. */
  'avoid-plan': [data: { video: VideoMeta; lang: string; transcript?: Transcript }, result: AvoidState | undefined];
  /** Réserve la vérification de la veille, si elle est due. */
  'watch-claim': [data: undefined, result: Follow[]];
  'watch-report': [data: { alerts: Alert[]; seen: { channelId: string; ids: string[] }[] }, result: void];
}

export type Message = { [T in keyof Tasks]: { task: T; data: Tasks[T][0] } }[keyof Tasks];

export const ask = <T extends keyof Tasks>(task: T, data: Tasks[T][0]): Promise<Tasks[T][1]> =>
  chrome.runtime.sendMessage({ task, data });
