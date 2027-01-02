/* « Surprends-moi » : une archive jamais vue, au hasard. D'abord une chaîne, puis une de ses vidéos : sans cela, celles qui publient le plus sortiraient toujours. */
import { lirePlaylist, ouvrirSource, SHORT, toutesLesVideos, type Video } from './donnees';
import { ficheDe, type Fiche } from './fiches';
import { reprises } from './reprises.svelte';
import { sourcesConnues, sourcesDe, type Source } from './sources';
import { streamers, suivies } from './twitch';
import { vues } from './vues.svelte';

/** Tant de chaînes ouvertes avant de renoncer : une ou deux demandes chacune. */
const ESSAIS = 12;
const hasard = <T>(l: T[]): T | undefined => l[Math.floor(Math.random() * l.length)];
const melange = <T>(l: T[]): T[] => l.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

async function archives(s: Source): Promise<{ videos: Video[]; liste?: string }> {
  if (s.genre === 'chaine' && !s.partielle) return { videos: (await toutesLesVideos(s.id))?.videos ?? [] };
  const yt = await ouvrirSource(s), p = hasard(yt.playlists);
  return { videos: (p && (await lirePlaylist(p, yt))?.videos) || [], liste: p?.id };
}

class Surprise {
  cherche = $state(false);
  /** Rien trouvé : la page le dit. */
  rien = $state(false);
  /** La dernière proposée : sa page de lecture propose d'en changer. */
  derniere = $state('');
  private deja = new Set<string>();

  /** `tient` : le temps que l'on a. */
  async tirer(tient: (v: Video) => boolean): Promise<Fiche | undefined> {
    if (this.cherche) return undefined;
    this.cherche = true;
    this.rien = false;
    try {
      // Celles dont on sait déjà où sont les archives passent devant, et celles que l'on sait sans archive ne comptent pas.
      const toutes = await Promise.all(melange(suivies()).map(async (l) => [l, await sourcesConnues(l)] as const));
      for (const [login] of [...toutes.filter(([, oui]) => oui), ...toutes.filter(([, oui]) => oui === undefined)].slice(0, ESSAIS)) {
        const f = await this.chez(login, tient).catch(() => undefined);
        if (!f) continue;
        this.deja.add(f.id);
        this.derniere = f.id;
        return f;
      }
      this.rien = true;
      return undefined;
    } finally { this.cherche = false; }
  }
  private async chez(login: string, tient: (v: Video) => boolean): Promise<Fiche | undefined> {
    const s = (await streamers([login])).get(login), source = s && (await sourcesDe(s))[0];
    if (!source) return undefined;
    const { videos, liste } = await archives(source);
    const v = hasard(videos.filter((x) => (x.duree ?? 0) > SHORT && !vues.est(x.id) && !reprises.de(x.id) && !this.deja.has(x.id) && tient(x)));
    return v && ficheDe(s, source.titre || s.nom, v, liste);
  }
}
export const surprise = new Surprise();
