/** Une vidéo telle que l'interface la connaît, avec ou sans ses sous-titres. */
export interface VideoMeta {
  id: string;
  title: string;
  channelId?: string;
  channel?: string;
  /** Durée en secondes. */
  duration?: number;
  /** Date de mise en ligne, en millisecondes ; approchée quand YouTube n'écrit que « il y a 2 ans ». */
  publishedAt?: number;
}

/** Sous-titres d'une vidéo : `texts[i]` commence à `starts[i]` secondes. */
export interface Transcript {
  videoId: string;
  /** Langue demandée à YouTube. */
  lang: string;
  starts: number[];
  texts: string[];
  fetchedAt: number;
}

/** Ce que montre la page Archives. */
export type PageContext =
  | { kind: 'watch'; video: VideoMeta; listId?: string }
  | { kind: 'playlist'; listId: string; title: string }
  | { kind: 'channel'; id: string; title: string }
  | { kind: 'other' };
