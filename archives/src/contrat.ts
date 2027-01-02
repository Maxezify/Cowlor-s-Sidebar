import type { FeedEntry, RawPage, Target } from '@/lib/youtube/collection';
import type { Transcript } from '@/lib/types';
import type { FailureKind } from '@/lib/youtube/errors';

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
  avatar?: string;
  abonnes?: string;
}
type Adresse = { genre: 'chaine' | 'playlist'; cle: string } | { genre: 'autre' };

export interface Questions {
  adresse: [{ url: string; lang: string }, Adresse];
  playlists: [{ chaine: string; lang: string } | { suite: string; lang: string }, OngletPlaylists];
  liste: [{ id: string; lang: string }, ListeLue];
  /** `ecrites` : les dates que la description donne à la vidéo. */
  flux: [{ liste: string }, (FeedEntry & { ecrites?: string[][] })[]];
  cherche: [{ q: string; lang: string }, ChaineTrouvee[]];
  /** Les comptes Twitch auxquels une chaîne renvoie, dans ses liens et sa description. */
  renvois: [{ chaine: string; lang: string }, { twitch: string[]; description: string }];
  citees: [{ chaine: string; lang: string }, { titre: string; url: string }[]];
  /** L'adresse de la chaîne qui a mis cette vidéo en ligne. */
  auteur: [{ video: string }, { url: string }];
  /** Le jour de mise en ligne d'une vidéo, tel que YouTube l'écrit : « 4 janv. 2021 ». */
  jour: [{ video: string; lang: string }, { texte: string }];
  /* Celles de Repère, sous leurs noms. */
  transcript: [{ videoId: string; lang: string }, Transcript];
  list: [{ target: Target; lang: string }, RawPage];
  /** `dit` : ce que l'on en écrit un instant sur la vidéo, pour qui la regarde en plein écran. */
  play: [{ time: number; dit?: string }, void];
  segment: [{ start: number; end: number }, void];
  stop: [undefined, void];
  marks: [{ times: number[] }, void];
  /* Deux vidéos côte à côte (cadre/second.ts). Le premier lecteur raconte ce qu'il fait ; le second s'y règle, et attend quand il n'a pas de `time`. */
  raconter: [undefined, void];
  suivre: [{ time?: number; marche: boolean; vitesse: number }, void];
  marcher: [{ marche: boolean }, void];
  son: [{ muet: boolean }, void];
}
/** Une demande, ou l'abandon d'une demande ; et ce que le cadre en dit. */
export type Demande = { id: number; method: keyof Questions; params: unknown } | { id: number; cancel: true };
export type Reponse = { id: number; result: unknown } | { id: number; error: string; kind: FailureKind };
export type Nouvelle = { event: 'time'; time: number } | { event: 'segment-end' } | { event: 'segment-cancel' } | { event: 'fin' } | { event: 'refus' }
  /** Sans `time`, on ne sait pas où il en est : une publicité passe, ou la vidéo se charge. */
  | { event: 'etat'; time?: number; marche: boolean; vitesse?: number }
  /** Une pause ou une reprise à la main, dans le second lecteur. */
  | { event: 'geste'; marche: boolean };
