import { stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YoutubeError } from '../../../archives/repere/lib/youtube/errors';
import { derniereHeure, dernieres, estToutes, lirePlaylist, ouvrirSource, rangees, recentes, toutesLesVideos } from '../../../archives/src/page/donnees';
import { oublier } from '../../../archives/src/page/memoire';
import type { Source } from '../../../archives/src/page/sources';
import { FauxYoutube, H, JOUR, pl, serie, uc, vid, type FausseChaine, type FaussePlaylist } from '../../support/youtube-questions';

const { yt } = vi.hoisted(() => ({ yt: { v: undefined as unknown as FauxYoutube } }));
vi.mock('../../../archives/src/page/pont', () => ({ youtube: (m: never, p: never) => yt.v.demander(m, p) }));

beforeEach(async () => { yt.v = new FauxYoutube(); stockage.clear(); await oublier(''); });

const ID = uc('korbek'), S = ID.slice(2);
const source = (o: Partial<Source> = {}): Source => ({ genre: 'chaine', id: ID, titre: 'Korbek', origine: 'twitch', vod: true, ...o });
const PARTIELLE = source({ vod: false, partielle: true });
const chaine = (o: Partial<FausseChaine>): FausseChaine => ({ id: ID, titre: 'Korbek', ...o });
const liste = (nom: string, titre: string, videos = serie(nom, 6)): FaussePlaylist => ({ id: pl(nom), titre, videos });
const ids = (l: { id: string }[] | undefined) => l?.map((x) => x.id);

describe('les playlists que l’on montre', () => {
  it('toutes, sur une chaîne de rediffusions', async () => {
    const videos = serie('live', 6);
    yt.v.poser(chaine({ videos, playlists: [liste('hollow', 'Hollow Drift', videos), liste('granite', 'Granite Siege')] }));
    expect(ids((await ouvrirSource(source())).playlists)).toEqual([pl('hollow'), pl('granite')]);
  });

  it('les seules rediffusions, sur une chaîne principale', async () => {
    yt.v.poser(chaine({ videos: serie('montage', 6), playlists: [liste('best', 'Best of'), liste('vods', 'VOD'), liste('redif', 'Rediffusions 2026'), liste('review', 'VOD reviews')] }));
    expect(ids((await ouvrirSource(PARTIELLE)).playlists)).toEqual([pl('vods'), pl('redif')]);
  });

  it('avec ses directs passés, quand aucune playlist ne les range', async () => {
    const directs = serie('direct', 6, { direct: true });
    yt.v.poser(chaine({ videos: directs, playlists: [liste('vods', 'VOD')] }));
    expect(ids((await ouvrirSource(PARTIELLE)).playlists)).toEqual([`UULV${S}`, pl('vods')]);
    await oublier('');
    yt.v = new FauxYoutube().poser(chaine({ videos: directs, playlists: [liste('vods', 'VOD', directs)] }));
    expect(ids((await ouvrirSource(PARTIELLE)).playlists)).toEqual([pl('vods')]);
  });

  it('sans celles qui ne sont faites que de Shorts', async () => {
    const videos = serie('live', 6);
    yt.v.poser(chaine({ videos, playlists: [liste('shorts', 'Moments', serie('court', 6, { duree: 40 })), liste('hollow', 'Hollow Drift', videos)] }));
    expect(ids((await ouvrirSource(source())).playlists)).toEqual([pl('hollow')]);
  });

  it('après la liste de toutes les vidéos, quand les dernières ne sont rangées nulle part', async () => {
    yt.v.poser(chaine({ videos: serie('neuf', 6), playlists: [liste('hollow', 'Hollow Drift')] }));
    expect(ids((await ouvrirSource(source())).playlists)).toEqual([`UULF${S}`, pl('hollow')]);
  });

  it('au-delà de trente, page après page ; une page perdue ne manque pas six heures', async () => {
    const videos = serie('live', 6);
    yt.v.poser(chaine({ videos, playlists: Array.from({ length: 70 }, (_, i) => liste(`jeu${i}a`, `Jeu ${i}`, videos)) }));
    yt.v.pannes[`playlists ${ID}#2`] = new YoutubeError('retry', 'perdue');
    expect((await ouvrirSource(source())).playlists).toHaveLength(60);
    yt.v.pannes = {};
    // Dans les minutes qui suivent, ce début suffit ; ensuite, il se complète, sans relire ce que l'on a déjà.
    expect((await ouvrirSource(source())).playlists).toHaveLength(60);
    vi.setSystemTime(Date.now() + 10 * 60_000);
    yt.v.demandes = [];
    expect((await ouvrirSource(source())).playlists).toHaveLength(70);
    expect(yt.v.demandes.filter((d) => d.startsWith('playlists'))).toEqual([`playlists ${ID}#2`]);
    vi.useRealTimers();
  });

  it('avant un vieux direct oublié', async () => {
    const videos = serie('live', 6);
    yt.v.poser(chaine({ videos: [...videos, ...serie('direct', 1, { direct: true, depuis: 400 })], playlists: [liste('hollow', 'Hollow Drift', videos)] }));
    expect(ids((await ouvrirSource(source())).playlists)).toEqual([pl('hollow'), `UULV${S}`]);
  });
});

describe('sans playlist, « Toutes les vidéos »', () => {
  it('sans les Shorts ni le direct en cours', async () => {
    yt.v.poser(chaine({ videos: [{ id: vid('encours'), jours: 0.01, direct: true }, ...serie('live', 3), { id: vid('court'), jours: 1, duree: 40, short: true }, ...serie('direct', 1, { direct: true, depuis: 9 })] }));
    expect((await ouvrirSource(source())).playlists).toEqual([]);
    const p = await toutesLesVideos(ID);
    expect(p!.id).toBe(`UU${S}`);
    expect(estToutes(p!.id)).toBe(true);
    expect(ids(p!.videos)).toEqual([...ids(serie('live', 3))!, ...ids(serie('direct', 1))!]);
    expect(ids(p!.videos)).not.toContain(vid('encours'));
  });

  it('se lit sur la liste des vidéos longues quand la chaîne n’a aucun direct', async () => {
    yt.v.poser(chaine({ videos: serie('live', 3) }));
    expect((await toutesLesVideos(ID))!.id).toBe(`UULF${S}`);
    expect(estToutes(`UULV${S}`)).toBe(false);
  });

  it('une chaîne vide n’en a pas, une panne ne passe pas pour du vide', async () => {
    yt.v.poser(chaine({ videos: [] }));
    expect(await toutesLesVideos(ID)).toBeUndefined();
    yt.v.pannes.liste = new YoutubeError('offline', 'coupé');
    await expect(toutesLesVideos(ID)).rejects.toMatchObject({ kind: 'offline' });
  });
});

describe('les dernières archives', () => {
  it('d’une chaîne de rediffusions : de la plus récente à la plus ancienne, sans Short, direct en cours ni vidéo programmée', async () => {
    yt.v.poser(chaine({ videos: [{ id: vid('programme'), jours: -2, duree: H }, { id: vid('encours'), jours: 0.01, direct: true }, { id: vid('court'), jours: 0.5, duree: 60, short: true }, ...serie('live', 4, { depuis: 1, tous: 2 }), ...serie('direct', 2, { direct: true, depuis: 2, tous: 2 })] }));
    const lues = await dernieres(source(), 5);
    expect(ids(lues)).toEqual(['live0x', 'direct0x', 'live1x', 'direct1x', 'live2x'].map(vid));
    expect(lues[0]).toMatchObject({ titre: 'live 4', duree: 3 * H });
  });

  it('d’une chaîne principale : seulement ce que rangent ses playlists de rediffusions', async () => {
    const vods = serie('vod', 4);
    yt.v.poser(chaine({ videos: [...serie('montage', 3, { duree: 1200, depuis: 0.5 }), ...vods], playlists: [liste('vods', 'VOD', vods)] }));
    expect(ids(await dernieres(PARTIELLE, 3))).toEqual(ids(vods.slice(0, 3)));
  });

  it('restent là quand YouTube ne rend pas les durées des nouvelles, et le manque se dit', async () => {
    const anciennes = serie('live', 4, { depuis: 3 });
    yt.v.poser(chaine({ videos: anciennes }));
    expect(await dernieres(source(), 3)).toHaveLength(3);
    // Une nouvelle arrive ; le flux la connaît, sa durée ne vient pas.
    await oublier(`flux:UULF${S}`);
    await oublier(`flux:UULV${S}`);
    yt.v = new FauxYoutube().poser(chaine({ videos: [...serie('neuve', 1, { depuis: 1 }), ...anciennes] }));
    yt.v.pannes.list = new YoutubeError('offline', 'coupé');
    const rates: unknown[] = [];
    expect(ids(await dernieres(source(), 3, (e) => rates.push(e)))).toEqual(ids(anciennes.slice(0, 3)));
    expect(rates).toHaveLength(1);
    // Elles reviennent : la nouvelle prend sa place.
    yt.v.pannes = {};
    expect((await dernieres(source(), 3, (e) => rates.push(e))).map((v) => v.id)[0]).toBe(vid('neuve0x'));
    expect(rates).toHaveLength(1);
  });

  it('disent quand la chaîne a publié pour la dernière fois', async () => {
    yt.v.poser(chaine({ videos: [...serie('live', 3, { depuis: 4 }), ...serie('direct', 1, { direct: true, depuis: 2 })] }));
    expect(Math.round((Date.now() - await derniereHeure(source())) / JOUR)).toBe(2);
  });

  it('une chaîne sans rien n’en a pas', async () => {
    yt.v.poser(chaine({ videos: [] }));
    expect(await dernieres(source(), 3)).toEqual([]);
    expect(await derniereHeure(source())).toBe(0);
  });
});

describe('la playlist où une vidéo a été ajoutée', () => {
  const v = (id: string, jours: number) => ({ id: vid(id), titre: id, le: Date.now() - jours * JOUR });

  it('se retrouve, même si les archives ne montrent pas cette playlist', async () => {
    const videos = serie('vod', 3);
    yt.v.poser(chaine({ videos, playlists: [liste('best', 'Best of', videos), liste('vods', 'VOD', serie('autre', 3))] }));
    const ou = await rangees(PARTIELLE, [{ ...v('vod0x', 1) }]);
    expect(ou.get(vid('vod0x'))).toMatchObject({ id: pl('best'), titre: 'Best of' });
  });

  it('n’existe pas pour une vidéo rangée nulle part', async () => {
    yt.v.poser(chaine({ videos: serie('vod', 3), playlists: [liste('best', 'Best of')] }));
    expect((await rangees(source(), [v('vod0x', 1)])).size).toBe(0);
  });

  it('est la playlist elle-même, quand c’est elle que l’on suit', async () => {
    yt.v.poser(chaine({ playlists: [liste('vods', 'VOD')] }));
    const ou = await rangees(source({ genre: 'playlist', id: pl('vods') }), [v('vods0x', 1), v('vods1x', 2)]);
    expect([...ou.values()].map((p) => p.titre)).toEqual(['VOD', 'VOD']);
  });
});

describe('une playlist', () => {
  const DE = { id: ID };

  it('porte l’heure exacte de sa dernière vidéo, quand elle tombe le jour que YouTube annonce', async () => {
    const videos = serie('vod', 3);
    yt.v.poser(chaine({ videos, playlists: [{ ...liste('vods', 'VOD', videos), maj: 'Updated yesterday' }] }));
    const p = await lirePlaylist({ id: pl('vods'), titre: 'VOD' }, DE);
    expect(p).toMatchObject({ exacte: true, nombre: 3, vignette: vid('vod0x') });
    expect(Date.now() - p!.tri).toBeLessThan(1.01 * JOUR);
  });

  it('sinon, le jour que YouTube donne, et jamais plus', async () => {
    const videos = serie('vod', 3, { depuis: 200 });
    yt.v.poser(chaine({ videos, playlists: [{ ...liste('vods', 'VOD', videos), maj: 'Updated 3 days ago' }] }));
    const p = await lirePlaylist({ id: pl('vods'), titre: 'VOD' }, DE);
    expect(p!.exacte).toBe(false);
    expect(p!.quand!('fr')).toBe('il y a 3 jours');
  });

  it('vide, ou faite de Shorts, n’est pas une archive', async () => {
    yt.v.poser(chaine({ playlists: [liste('vide', 'VOD', []), liste('shorts', 'VOD', serie('court', 4, { duree: 50 }))] }));
    expect(await lirePlaylist({ id: pl('vide'), titre: 'VOD' }, DE)).toBeUndefined();
    expect(await lirePlaylist({ id: pl('shorts'), titre: 'VOD' }, DE)).toBeUndefined();
  });
});

it('une étagère commence par la plus récente, dans quelque sens que la playlist soit rangée', () => {
  const l = [1, 2, 3].map((j) => ({ id: vid(`v${j}`), titre: `v${j}`, le: Date.now() - j * JOUR }));
  expect(recentes(l).map((v) => v.titre)).toEqual(['v1', 'v2', 'v3']);
  expect(recentes(l.toReversed()).map((v) => v.titre)).toEqual(['v1', 'v2', 'v3']);
  // YouTube n'écrit que « il y a 2 semaines » : à âge égal, la playlist décide, à l'endroit comme à l'envers.
  const age = (id: string, a: string) => ({ id, titre: id, age: a });
  const flou = [age('a', 'il y a 2 semaines'), age('b', 'il y a 2 semaines'), age('c', 'il y a 5 mois')];
  expect(recentes(flou).map((v) => v.id)).toEqual(['a', 'b', 'c']);
  expect(recentes(flou.toReversed()).map((v) => v.id)).toEqual(['a', 'b', 'c']);
});
