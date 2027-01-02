/* De quoi refaire la carte d'une vidéo sans rien redemander à personne : ce que gardent « À reprendre » et « À regarder plus tard ». */
import { parseAge } from '@/lib/youtube/dates';
import type { Video } from './donnees';
import type { Streamer } from './twitch';

export interface Fiche {
  id: string;
  titre: string;
  duree?: number;
  /** Mise en ligne. Quand YouTube n'a donné qu'un âge, le milieu de ce qu'il couvre. */
  le?: number;
  login: string;
  nom: string;
  avatar: string;
  /** Le nom de la chaîne YouTube, et la playlist d'où on l'a ouverte. */
  chaine: string;
  liste?: string;
}
export function ficheDe(s: Pick<Streamer, 'login' | 'nom' | 'avatar'>, chaine: string, v: Video, liste?: string): Fiche {
  const age = v.le || !v.age ? undefined : parseAge(v.age);
  return { id: v.id, titre: v.titre, duree: v.duree, le: v.le ?? v.vers ?? (age && Math.round(Date.now() - (age.from + age.to) / 2)), login: s.login, nom: s.nom, avatar: s.avatar, chaine, liste };
}
export const streamerDe = (f: Fiche): Streamer => ({ login: f.login, nom: f.nom, avatar: f.avatar, partenaire: false, liens: [] });

const texte = (x: unknown): x is string => typeof x === 'string';
const nombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
/** Une fiche relue du stockage, ou rien si elle est abîmée : la page n'affiche pas ce qu'elle ne comprend pas. */
export function fiche(x: unknown): Fiche | undefined {
  const f = x as Fiche | null;
  if (!f || !texte(f.id) || !/^[\w-]{11}$/.test(f.id) || !texte(f.titre) || !texte(f.login) || !/^[a-z0-9_]{1,25}$/.test(f.login)) return undefined;
  return {
    id: f.id, titre: f.titre, login: f.login, nom: texte(f.nom) ? f.nom : f.login, avatar: texte(f.avatar) && /^https:\/\/static-cdn\.jtvnw\.net\//.test(f.avatar) ? f.avatar : '', chaine: texte(f.chaine) ? f.chaine : '',
    duree: nombre(f.duree) ? f.duree : undefined, le: nombre(f.le) ? f.le : undefined, liste: texte(f.liste) && /^[A-Z]{2}[\w-]{8,60}$/.test(f.liste) ? f.liste : undefined,
  };
}

/** Les cartes que l'on vient d'ouvrir : la page de lecture a leur titre sans attendre d'avoir retrouvé leur playlist. */
const ouvertes = new Map<string, Fiche>();
export const ouvrirFiche = (f: Fiche): void => void ouvertes.set(f.id, f);
export const ficheOuverte = (id: string): Fiche | undefined => ouvertes.get(id);
