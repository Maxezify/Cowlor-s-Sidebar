/** Une vidéo telle que l'interface la connaît, avec ou sans ses sous-titres. */
export interface VideoMeta {
  id: string;
  title: string;
  channelId?: string;
  channel?: string;
  /** Durée en secondes. */
  duration?: number;
  /** Date de mise en ligne, en millisecondes. */
  publishedAt?: number;
  /** Vrai quand la date vient d'un texte du type « il y a 2 ans ». */
  dateApprox?: boolean;
}

export interface Chapter {
  start: number;
  title: string;
}

/** Sous-titres d'une vidéo : `texts[i]` commence à `starts[i]` secondes. */
export interface Transcript {
  videoId: string;
  /** Langue demandée à YouTube. */
  lang: string;
  starts: number[];
  texts: string[];
  chapters: Chapter[];
  fetchedAt: number;
}

export interface CaptionTrack {
  lang: string;
  name: string;
  auto: boolean;
}

/** Ce que montre l'onglet YouTube. */
export type PageContext =
  | {
      kind: 'watch';
      video: VideoMeta;
      tracks: CaptionTrack[];
      listId?: string;
    }
  | { kind: 'playlist'; listId: string; title: string }
  | { kind: 'channel'; url: string; title: string }
  | { kind: 'other' };

export interface CollectionPage {
  title?: string;
  owner?: string;
  total?: number;
  videos: VideoMeta[];
  continuation?: string;
}
