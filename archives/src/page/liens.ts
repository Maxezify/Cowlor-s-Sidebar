import { t, type Langue } from '../langues/i18n.svelte';
import { kindOf } from '@/lib/youtube/errors';
import { dernieres, ouvrirSource, lirePlaylist } from './donnees';
import { panne } from './gestes';
import { lireAdresse, resoudre, type Source } from './sources';
import { ilYACourt } from './textes';

interface Verdict { source: Source; titre: string; detail: string }

/** Une adresse collée : ce qu'elle désigne, et ce qu'on y trouve, avant de l'ajouter. `l` : le panneau parle la langue du navigateur. */
export async function verifier(brut: string, l?: Langue): Promise<Verdict | { erreur: string }> {
  const lue = lireAdresse(brut);
  if (!lue) return { erreur: t('pasAdresse', {}, l) };
  try {
    const r = await resoudre(lue);
    if (!r) return { erreur: t('adresseInconnue', {}, l) };
    const source: Source = { ...r, titre: '', origine: 'vous', vod: true };
    const yt = await ouvrirSource(source);
    source.titre = yt.titre;
    if (r.genre === 'playlist') {
      const p = await lirePlaylist(yt.playlists[0]!, yt);
      return { source, titre: yt.titre, detail: !p ? t('detailListeVide', {}, l) : t(p.quand ? 'detailListeMaj' : 'detailListe', { videos: t('nVideos', { n: p.nombre ?? p.videos.length }, l), quand: p.quand?.(l) ?? '' }, l) };
    }
    const [v] = await dernieres(source, 1).catch(() => []);
    return { source, titre: yt.titre, detail: t('detailChaine', {
      listes: yt.playlists.length ? t('nPlaylists', { n: yt.playlists.length }, l) : t('aucunePlaylist', {}, l),
      derniere: v ? t('derniereVideo', { quand: ilYACourt(v.le!, l) }, l) : t('sansRecente', {}, l),
    }, l) };
  } catch (e) {
    return { erreur: panne(kindOf(e), l) };
  }
}
