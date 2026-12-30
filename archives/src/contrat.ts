import type { FeedEntry, RawPage } from '@/lib/youtube/collection';
import type { Transcript } from '@/lib/types';

/** Ce que la page peut demander au cadre YouTube. Rien d'autre n'est accepté. */
export const DEHORS = 'https://www.twitch.tv';
export const YOUTUBE = 'https://www.youtube.com';

export interface PlaylistLue {
  id: string;
  titre: string;
  nombre?: number;
  /** Vidéo qui donne la vignette. */
  vignette?: string;
}
export interface ChaineLue {
  id: string;
  titre: string;
  /** Son adresse à elle, « @nom » : le mot « VOD » n'est parfois que là. */
  pseudo?: string;
  avatar?: string;
  description?: string;
}
export interface OngletPlaylists {
  chaine?: ChaineLue;
  playlists: PlaylistLue[];
  suite?: string;
}
export interface ListeLue extends RawPage {
  /** Jour de la dernière mise à jour, tel que YouTube l'écrit. */
  maj?: string;
  /** Chaîne qui a fait la playlist. */
  chaine?: string;
}
export interface ChaineTrouvee extends ChaineLue {
  abonnes?: string;
}
export type Adresse = { genre: 'chaine' | 'playlist' | 'video' | 'inconnu'; cle?: string };

export interface Questions {
  adresse: [{ url: string; lang: string }, Adresse];
  playlists: [{ chaine: string; lang: string } | { suite: string; lang: string }, OngletPlaylists];
  liste: [{ id: string; lang: string }, ListeLue];
  flux: [{ liste: string }, FeedEntry[]];
  cherche: [{ q: string; lang: string }, ChaineTrouvee[]];
  /** Les comptes Twitch auxquels une chaîne renvoie, dans ses liens et sa description. */
  renvois: [{ chaine: string; lang: string }, { twitch: string[]; description: string }];
  citees: [{ chaine: string; lang: string }, { titre: string; url: string }[]];
  auteur: [{ video: string }, { titre: string; url: string }];
  /* Celles de Repère, sous leurs noms. */
  transcript: [{ videoId: string; lang: string }, Transcript];
  list: [{ target: { listId: string } | { continuation: string }; lang: string }, RawPage];
  play: [{ time: number; at: number }, void];
  segment: [{ start: number; end: number; at: number }, void];
  stop: [undefined, void];
  marks: [{ times: number[] }, void];
}
export type Nouvelle = { event: 'time'; time: number } | { event: 'segment-end' } | { event: 'segment-cancel' } | { event: 'fin' } | { event: 'refus' };
