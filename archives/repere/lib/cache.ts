import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Transcript, VideoMeta } from './types';

/** Une vidéo sans sous-titres peut en recevoir plus tard : on revérifie après un jour. */
const EMPTY_LIFETIME = 86_400_000;

type StoredVideo = VideoMeta & { openedAt?: number };

interface Schema extends DBSchema {
  transcripts: { key: [string, string]; value: Transcript };
  videos: { key: string; value: StoredVideo; indexes: { openedAt: number } };
}

let opening: Promise<IDBPDatabase<Schema>> | undefined;
const db = (): Promise<IDBPDatabase<Schema>> =>
  (opening ??= openDB<Schema>('repere', 1, {
    upgrade(d) {
      d.createObjectStore('transcripts', { keyPath: ['videoId', 'lang'] });
      d.createObjectStore('videos', { keyPath: 'id' }).createIndex('openedAt', 'openedAt');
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

export async function saveTranscript(transcript: Transcript, video?: VideoMeta, openedAt?: number): Promise<void> {
  const tx = (await db()).transaction(['transcripts', 'videos'], 'readwrite');
  void tx.objectStore('transcripts').put(transcript);
  if (video) {
    const videos = tx.objectStore('videos');
    const known = await videos.get(video.id);
    // Une date exacte connue ne doit pas être écrasée par une estimation.
    const date = known?.publishedAt !== undefined && !known.dateApprox && video.dateApprox
      ? { publishedAt: known.publishedAt, dateApprox: undefined }
      : {};
    const defined = Object.fromEntries(Object.entries(video).filter(([, v]) => v !== undefined));
    void videos.put({ ...known, ...defined, ...date, openedAt: openedAt ?? known?.openedAt } as StoredVideo);
  }
  await tx.done;
}

/** Oublie les sous-titres d'une vidéo, pour les redemander à YouTube. */
export async function dropTranscript(videoId: string, lang: string): Promise<void> {
  await (await db()).delete('transcripts', [videoId, lang]);
}

/** Vidéos ouvertes avec la bibliothèque active, de la plus récente à la plus ancienne. */
export async function readLibrary(): Promise<{ video: VideoMeta; transcript: Transcript }[]> {
  const tx = (await db()).transaction(['videos', 'transcripts']);
  const videos = await tx.objectStore('videos').index('openedAt').getAll();
  const transcripts = tx.objectStore('transcripts');
  const rows = await Promise.all(
    videos.reverse().map(async ({ openedAt: _, ...video }) => {
      const all = await transcripts.getAll(IDBKeyRange.bound([video.id, ''], [video.id, '\uffff']));
      const transcript = all.find((found) => found.texts.length);
      return transcript ? { video, transcript } : undefined;
    }),
  );
  return rows.filter((r) => r !== undefined);
}

/** Vide l'historique de la bibliothèque sans effacer les sous-titres déjà lus. */
export async function forgetLibrary(): Promise<void> {
  const tx = (await db()).transaction('videos', 'readwrite');
  for (const video of await tx.store.index('openedAt').getAll()) {
    delete video.openedAt;
    void tx.store.put(video);
  }
  await tx.done;
}

export async function cacheStats(): Promise<{ videos: number; library: number }> {
  const d = await db();
  const [videos, library] = await Promise.all([d.count('transcripts'), d.countFromIndex('videos', 'openedAt')]);
  return { videos, library };
}

export async function clearCache(): Promise<void> {
  const tx = (await db()).transaction(['transcripts', 'videos'], 'readwrite');
  void tx.objectStore('transcripts').clear();
  void tx.objectStore('videos').clear();
  await tx.done;
}

/** Réservé aux tests. */
export async function resetForTests(): Promise<void> {
  (await opening)?.close();
  opening = undefined;
  await deleteDB('repere');
}
