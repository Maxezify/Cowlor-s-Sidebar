/* Un YouTube inventé, au niveau des questions que la page Archives pose à son cadre (archives/src/contrat.ts).
   youtube-factice.mjs, lui, répond comme le site, au navigateur entier : ici, on juge les règles, pas la lecture des pages. */
import { YoutubeError } from '../../archives/repere/lib/youtube/errors';
import type { ChaineTrouvee, ListeLue, OngletPlaylists, Questions } from '../../archives/src/contrat';

export const H = 3600, JOUR = 86_400_000;
/** Vingt-deux signes, comme YouTube : « korbek » → UCkorbek…. */
export const uc = (nom: string): string => `UC${nom.padEnd(22, '0').slice(0, 22)}`;
export const pl = (nom: string): string => `PL${nom.padEnd(14, '0').slice(0, 14)}`;
export const vid = (nom: string): string => nom.padEnd(11, '0').slice(0, 11);

export interface FausseVideo {
  id: string;
  titre?: string;
  /** Il y a tant de jours. Dans le futur : programmée. */
  jours: number;
  /** En secondes. Absente : le direct tourne encore. */
  duree?: number;
  direct?: boolean;
  short?: boolean;
}
export interface FaussePlaylist { id: string; titre: string; videos: FausseVideo[]; maj?: string }
export interface FausseChaine {
  id: string;
  titre: string;
  pseudo?: string;
  description?: string;
  videos?: FausseVideo[];
  playlists?: FaussePlaylist[];
  /** Les comptes Twitch auxquels elle renvoie. */
  twitch?: string[];
  /** Les chaînes qu'elle met en avant, dans ses liens. */
  citees?: { titre: string; url: string }[];
}

/** Des vidéos à la suite : « serie('vod', 5, { depuis: 2, tous: 3, duree: 4 * H }) », la dernière il y a deux jours, une tous les trois jours. */
export const serie = (nom: string, n: number, o: { depuis?: number; tous?: number; duree?: number; titre?: string; direct?: boolean } = {}): FausseVideo[] =>
  Array.from({ length: n }, (_, i) => ({
    id: vid(`${nom}${i}x`), titre: `${o.titre ?? nom} ${n - i}`, jours: (o.depuis ?? 1) + i * (o.tous ?? 1), duree: o.duree ?? 3 * H, direct: o.direct,
  }));

export class FauxYoutube {
  chaines: FausseChaine[] = [];
  /** « @nom » ou adresse entière → chaîne. */
  adresses: Record<string, string> = {};
  /** Ce que rend la recherche, dans l'ordre. */
  trouvees: string[] = [];
  /** Une méthode, ou « méthode sujet », qui échoue, et comment. */
  pannes: Record<string, YoutubeError> = {};
  /** Tout ce qui a été demandé : « flux UULF… », « cherche Korbek VOD ». */
  demandes: string[] = [];

  poser(...chaines: FausseChaine[]): this { this.chaines.push(...chaines); return this; }
  nombre(methode: string): number { return this.demandes.filter((d) => d.startsWith(`${methode} `)).length; }

  private chaine(id: string): FausseChaine {
    const c = this.chaines.find((x) => x.id === id);
    if (!c) throw new YoutubeError('missing', `${id} n'existe pas`);
    return c;
  }
  private readonly brute = (v: FausseVideo): ListeLue['videos'][number] => {
    const age = v.jours < 1 ? 'il y a 5 heures' : v.jours < 7 ? `il y a ${Math.floor(v.jours)} jours` : v.jours < 30 ? `il y a ${Math.floor(v.jours / 7)} semaines` : v.jours < 365 ? `il y a ${Math.floor(v.jours / 30)} mois` : `il y a ${Math.floor(v.jours / 365)} ans`;
    return { id: v.id, title: v.titre ?? v.id, duration: v.duree, age };
  };
  /** UULF : les vidéos longues ; UULV : les directs ; UU : tout, Shorts compris. */
  private liste(id: string): ListeLue {
    const m = /^UU(LF|LV)?(.{22})$/.exec(id);
    if (m) {
      const c = this.chaine(`UC${m[2]}`);
      const videos = (c.videos ?? []).filter((v) => (m[1] === 'LV' ? v.direct : m[1] === 'LF' ? !v.direct && !v.short : true));
      if (!videos.length) throw new YoutubeError('missing', `${id} est vide`);
      return { title: '', videos: videos.map(this.brute), total: undefined, chaine: c.id };
    }
    for (const c of this.chaines) for (const p of c.playlists ?? []) if (p.id === id) return { title: p.titre, videos: p.videos.map(this.brute), total: p.videos.length, chaine: c.id, maj: p.maj };
    throw new YoutubeError('missing', `${id} n'existe pas`);
  }

  private readonly reponses: { [M in keyof Questions]?: (p: Questions[M][0]) => Questions[M][1] } = {
    adresse: ({ url }) => { const cle = this.adresses[url]; return cle ? { genre: cle.startsWith('UC') ? 'chaine' : 'playlist', cle } : { genre: 'autre' }; },
    playlists: (p): OngletPlaylists => {
      // Trente par page, comme le site : « UC…#1 » demande la deuxième.
      const [id, page = 0] = 'suite' in p ? p.suite.split('#') as [string, string] : [p.chaine];
      const c = this.chaine(id), n = Number(page), l = c.playlists ?? [];
      const playlists = l.slice(n * 30, n * 30 + 30).map((x) => ({ id: x.id, titre: x.titre, nombre: x.videos.length })), suite = l.length > n * 30 + 30 ? `${id}#${n + 1}` : undefined;
      return n ? { playlists, suite } : { chaine: { id, titre: c.titre, pseudo: c.pseudo, description: c.description }, playlists, suite };
    },
    liste: ({ id }) => this.liste(id),
    list: ({ target }) => ('listId' in target ? this.liste(target.listId) : { title: '', videos: [] }),
    // Un flux n'a que quinze vidéos. Une liste vide n'en a pas du tout : le cadre rend alors « rien ».
    flux: ({ liste }) => {
      const m = /^UU(LF|LV)(.{22})$/.exec(liste);
      const l = m
        ? (this.chaine(`UC${m[2]}`).videos ?? []).filter((v) => (m[1] === 'LV' ? v.direct : !v.direct && !v.short))
        : this.chaines.flatMap((c) => c.playlists ?? []).find((p) => p.id === liste)?.videos ?? [];
      return l.slice(0, 15).map((v) => ({ id: v.id, title: v.titre ?? v.id, publishedAt: Date.now() - v.jours * JOUR }));
    },
    cherche: (): ChaineTrouvee[] => this.trouvees.map((id) => { const c = this.chaine(id); return { id, titre: c.titre, pseudo: c.pseudo, description: c.description }; }),
    renvois: ({ chaine }) => { const c = this.chaine(chaine); return { twitch: c.twitch ?? [], description: c.description ?? '' }; },
    citees: ({ chaine }) => this.chaine(chaine).citees ?? [],
    auteur: ({ video }) => {
      const c = this.chaines.find((x) => x.videos?.some((v) => v.id === video));
      if (!c) throw new YoutubeError('missing', `${video} n'existe pas`);
      return { url: `https://www.youtube.com/channel/${c.id}` };
    },
  };

  /** Le même appel que `youtube` d'archives/src/page/pont.ts. */
  demander = async <M extends keyof Questions>(methode: M, params: Questions[M][0]): Promise<Questions[M][1]> => {
    const p = params as Record<string, unknown>, cible = p.target as { listId?: string; continuation?: string } | undefined;
    const sujet = String(p.chaine ?? p.liste ?? p.id ?? p.q ?? p.url ?? p.video ?? p.suite ?? cible?.listId ?? cible?.continuation);
    this.demandes.push(`${methode} ${sujet}`);
    const panne = this.pannes[`${methode} ${sujet}`] ?? this.pannes[methode] ?? this.pannes.tout;
    if (panne) throw panne;
    const f = this.reponses[methode];
    if (!f) throw new Error(`${methode} : question inconnue du faux YouTube`);
    return f(params);
  };
}
