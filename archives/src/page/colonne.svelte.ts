import type { RawVideo } from '@/lib/youtube/collection';
import type { PlaylistLue } from '../contrat';
import { completer, lirePlaylist, type De, type Playlist, type Video } from './donnees';
import { pilote } from './pilote.svelte';

interface AFouiller { login: string; de: De; playlist: Playlist | PlaylistLue }
/**
 * Ce que l'on fouille d'un bloc. Des fonctions, et non des listes : la page peut encore être en train de se remplir quand on
 * appuie sur Entrée. Une liste prise à cet instant serait courte, ou vide, et la recherche finirait sans rien avoir lu.
 */
export interface Fouille {
  /** Relu à chaque affichage : Twitch annonce parfois sa langue après le clic. */
  readonly titre: string;
  playlists?: () => AFouiller[];
  videos?: () => { login: string; video: Video }[];
  /** D'autres cartes arrivent d'elles-mêmes. */
  remplit?: () => boolean;
}

/** L'état de la colonne Repère : ouverte ou non, et la demande qui l'a ouverte. */
class Colonne {
  /** Elle a déjà servi : on la garde, avec ses résultats, d'un écran à l'autre. */
  montee = $state(false);
  ouverte = $state(false);
  repliee = $state(lireRepli());
  demande = $state.raw<{ texte: string } | undefined>();
  /** D'où vient chaque vidéo d'une recherche : le streamer, et la playlist. */
  readonly origines = new Map<string, { login: string; liste?: string }>();
  login?: string;
  /** La dernière recherche groupée, ce qu'elle a déjà pris, et combien de playlists YouTube n'a pas rendues en entier. */
  fouille = $state.raw<Fouille | undefined>();
  prises = $state.raw<ReadonlySet<string>>(new Set());
  ratees = $state(0);
  /** Affichées sur la page depuis que la recherche a fait le tour. */
  readonly nouvelles = $derived.by(() => {
    const { fouille: f, prises } = this;
    return (f?.playlists?.().filter((l) => !prises.has(l.playlist.id)).length ?? 0) + (f?.videos?.().filter((x) => !prises.has(x.video.id)).length ?? 0);
  });

  prendre(ids: string[]): void {
    this.prises = new Set([...this.prises, ...ids]);
  }
  /** Ce qui vient ensuite : une playlist, ou d'un coup toutes les vidéos seules que l'on n'a pas encore prises. */
  suivante(f: Fouille): AFouiller | { login: string; video: Video }[] | undefined {
    const videos = f.videos?.().filter((x) => !this.prises.has(x.video.id));
    return videos?.length ? videos : f.playlists?.().find((l) => !this.prises.has(l.playlist.id));
  }

  replier(oui: boolean): void {
    this.repliee = oui;
    try { localStorage.setItem('tse:repere:repliee', oui ? 'oui' : 'non'); } catch { /* stockage refusé */ }
  }
  ouvrir(texte?: string): void {
    this.montee = this.ouverte = true;
    if (texte !== undefined) this.demande = { texte };
  }
  fermer(): void {
    this.ouverte = false;
  }
}
function lireRepli(): boolean {
  try { return localStorage.getItem('tse:repere:repliee') === 'oui'; } catch { return false; }
}
export const colonne = new Colonne();

let rang = 0;
/** Des playlists ou des vidéos de la page, fouillées comme une seule liste, l'une après l'autre. */
export function fouillerPlusieurs(f: Fouille, texte: string): void {
  const cle = `ens:${++rang}`;
  const fin = { title: f.titre, videos: [] };
  pilote.ensembles.clear();
  pilote.ensembles.set(cle, async (n, signal) => {
    // Le premier pas, ou un nouveau départ : tout est à reprendre.
    if (!n) { colonne.prises = new Set(); colonne.ratees = 0; }
    const suite = `${cle}#${n + 1}`;
    for (;;) {
      signal?.throwIfAborted();
      const l = colonne.suivante(f);
      if (Array.isArray(l)) {
        colonne.prendre(l.map((x) => x.video.id));
        for (const { login, video } of l) if (!colonne.origines.has(video.id)) colonne.origines.set(video.id, { login });
        return { title: f.titre, continuation: suite, videos: l.map((x) => brute(x.video)) };
      }
      if (l) {
        colonne.prendre([l.playlist.id]);
        const lue = 'videos' in l.playlist ? l.playlist : await lirePlaylist(l.playlist, l.de).catch(() => null);
        const p = lue && (await completer(lue, l.de).catch(() => null));
        signal?.throwIfAborted();
        // Une playlist muette, ou coupée avant la fin : la colonne le dit, et propose de la redemander.
        if (lue === null || p === null) colonne.ratees++;
        const videos = (p ?? lue)?.videos ?? [];
        for (const v of videos) if (!colonne.origines.has(v.id)) colonne.origines.set(v.id, { login: l.login, liste: l.playlist.id });
        return { title: f.titre, continuation: suite, videos: videos.map(brute) };
      }
      if (!f.remplit?.()) return fin;
      // La page se remplit encore : ses prochaines cartes font partie de la recherche.
      await new Promise((r) => setTimeout(r, 250));
    }
  });
  colonne.fouille = f;
  colonne.login = undefined;
  colonne.ouvrir(texte);
  pilote.montrer({ kind: 'playlist', listId: cle, title: f.titre });
}
const brute = (v: Video): RawVideo => ({ id: v.id, title: v.titre, duration: v.duree, publishedAt: v.le, age: v.age });
export function fouillerListe(login: string, id: string, titre: string, texte: string): void {
  colonne.login = login;
  colonne.ouvrir(texte);
  pilote.montrer({ kind: 'playlist', listId: id, title: titre });
}
export function fouillerChaine(login: string, id: string, titre: string, texte: string): void {
  colonne.login = login;
  colonne.ouvrir(texte);
  pilote.montrer({ kind: 'channel', url: id, title: titre });
}
