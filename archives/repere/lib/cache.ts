import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Transcript } from './types';

/** Une vidéo sans sous-titres peut en recevoir plus tard : on revérifie après un jour. */
const EMPTY_LIFETIME = 86_400_000;

interface Schema extends DBSchema {
  transcripts: { key: [string, string]; value: Transcript };
}

let opening: Promise<IDBPDatabase<Schema>> | undefined;
const db = (): Promise<IDBPDatabase<Schema>> =>
  (opening ??= openDB<Schema>('tse-repere', 1, {
    upgrade(d) {
      d.createObjectStore('transcripts', { keyPath: ['videoId', 'lang'] });
    },
    terminated() {
      opening = undefined;
    },
  }));

export async function readTranscripts(ids: string[], lang: string, now = Date.now()): Promise<Map<string, Transcript>> {
  const store = (await db()).transaction('transcripts').store;
  const found = await Promise.all(ids.map((id) => store.get([id, lang])));
  return new Map(
    found.flatMap((t) => (t && (t.texts.length || now - t.fetchedAt < EMPTY_LIFETIME) ? [[t.videoId, t] as const] : [])),
  );
}

export async function saveTranscript(transcript: Transcript): Promise<void> {
  await (await db()).put('transcripts', transcript);
}

/** Oublie les sous-titres d'une vidéo, pour les redemander à YouTube. */
export async function dropTranscript(videoId: string, lang: string): Promise<void> {
  await (await db()).delete('transcripts', [videoId, lang]);
}

/** Combien de vidéos dont les sous-titres sont gardés. */
export const cacheCount = async (): Promise<number> => (await db()).count('transcripts');

/** Tout, y compris la table des vidéos qu'une version passée a pu laisser ici. */
export async function clearCache(): Promise<void> {
  const tx = (await db()).transaction([...(await db()).objectStoreNames], 'readwrite');
  for (const name of tx.objectStoreNames) void tx.objectStore(name).clear();
  await tx.done;
}

/** Réservé aux tests. */
export async function resetForTests(): Promise<void> {
  (await opening)?.close();
  opening = undefined;
  await deleteDB('tse-repere');
}
