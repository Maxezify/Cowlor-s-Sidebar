import { stockage, verrous } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { YoutubeError } from '../../../archives/repere/lib/youtube/errors';
import { oublier } from '../../../archives/src/page/memoire';
import { ajouterLien, choisir, ordonnees, quandChange, retirer, sourcesConnues, sourcesDe, type Source } from '../../../archives/src/page/sources';
import type { Streamer } from '../../../archives/src/page/twitch';
import { FauxYoutube, H, pl, serie, uc, type FausseChaine } from '../../support/youtube-questions';

const { yt } = vi.hoisted(() => ({ yt: { v: undefined as unknown as FauxYoutube } }));
vi.mock('../../../archives/src/page/pont', () => ({ youtube: (m: never, p: never) => yt.v.demander(m, p), calme: async () => {} }));
/** Ce que Twitch dit d'un streamer quand on le lui redemande ; par défaut, rien de neuf. */
const { fiche } = vi.hoisted(() => ({ fiche: {} as Record<string, unknown> }));
vi.mock('../../../archives/src/page/twitch', async (vrai) => ({ ...await vrai<object>(), fiches: async (l: string[]) => new Map(l.map((x) => [x, Promise.resolve(fiche[x])])) }));
/** Ce que l'on savait depuis trop longtemps sert tout de suite, et se revérifie derrière : la réponse d'après. */
const revue = async (s: Streamer): Promise<Source[]> => { await sourcesDe(s); await Promise.all(verrous); return sourcesDe(s); };

beforeEach(async () => { yt.v = new FauxYoutube(); stockage.clear(); verrous.length = 0; await oublier(''); });

const lien = (id: string, o: { titre?: string; vod?: boolean } = {}) => ({ url: `https://www.youtube.com/channel/${id}`, titre: o.titre ?? 'YouTube', vod: o.vod ?? false });
const korbek = (...liens: Streamer['liens']): Streamer => ({ login: 'korbek', nom: 'Korbek', avatar: '', partenaire: true, liens });

const PRINCIPALE = uc('korbek'), REDIFFS = uc('korbekvod'), AUTRE = uc('tovarno');
/** Des montages de vingt minutes, et rien d'autre. */
const montages = (o: Partial<FausseChaine> = {}): FausseChaine => ({ id: PRINCIPALE, titre: 'Korbek', twitch: ['korbek'], videos: serie('montage', 12, { duree: 1200 }), ...o });
const rediffs = (o: Partial<FausseChaine> = {}): FausseChaine => ({ id: REDIFFS, titre: 'Korbek VOD', twitch: ['korbek'], videos: serie('live', 12), ...o });
const VODS = { id: pl('rediffs'), titre: 'VOD Hollow Drift', videos: serie('rediff', 6) };

describe('sa chaîne de rediffusions', () => {
  it('citée sur sa page Twitch, elle suffit : tout s’y montre, et l’on ne cherche rien d’autre', async () => {
    yt.v.poser(rediffs());
    expect(await sourcesDe(korbek(lien(REDIFFS)))).toMatchObject([{ id: REDIFFS, titre: 'Korbek VOD', vod: true, partielle: false, origine: 'twitch' }]);
    expect(yt.v.nombre('cherche')).toBe(0);
  });

  it('passe devant sa chaîne principale, dans tous les ordres', async () => {
    yt.v.poser(rediffs(), montages({ playlists: [VODS] }));
    for (const liens of [[lien(PRINCIPALE), lien(REDIFFS)], [lien(REDIFFS), lien(PRINCIPALE)]]) {
      await oublier('');
      expect((await sourcesDe(korbek(...liens))).map((x) => x.id)).toEqual([REDIFFS, PRINCIPALE]);
    }
  });

  it('se reconnaît au lien qui la donne, ou au nom de ses vidéos', async () => {
    yt.v.poser(rediffs({ titre: 'Korbek en entier' }));
    expect(await sourcesDe(korbek(lien(REDIFFS, { titre: 'Mes VOD', vod: true })))).toMatchObject([{ id: REDIFFS, vod: true }]);
    await oublier('');
    yt.v = new FauxYoutube().poser(rediffs({ titre: 'Korbek en entier', videos: serie('live', 12, { titre: 'Hollow Drift — VOD', duree: H }) }));
    expect(await sourcesDe(korbek(lien(REDIFFS)))).toMatchObject([{ id: REDIFFS, vod: true }]);
  });

  it('se trouve dans les liens de sa chaîne principale, à condition d’être à son nom', async () => {
    yt.v.poser(montages({ citees: [{ titre: 'Tovarno VOD', url: `https://www.youtube.com/channel/${AUTRE}` }, { titre: 'Korbek VOD', url: `https://www.youtube.com/channel/${REDIFFS}` }] }), rediffs(), rediffs({ id: AUTRE, titre: 'Tovarno VOD' }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: REDIFFS, origine: 'citee', vod: true }]);
  });

  it('… même quand YouTube écrit son nom avec un accent', async () => {
    const id = uc('archives');
    yt.v.poser(montages({ citees: [{ titre: 'Kôrbek VOD', url: `https://www.youtube.com/channel/${id}` }] }), rediffs({ id, titre: 'Kôrbek VOD' }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id, origine: 'citee', vod: true }]);
  });
});

describe('une chaîne trouvée par la recherche', () => {
  beforeEach(() => { yt.v.poser(montages()); });
  const chercher = (c: FausseChaine) => { yt.v.poser(c); yt.v.trouvees = [c.id]; return sourcesDe(korbek(lien(PRINCIPALE))); };

  it('est la sienne quand elle renvoie à sa page Twitch', async () => {
    expect(await chercher(rediffs({ titre: 'Korbek Replay' }))).toMatchObject([{ id: REDIFFS, origine: 'recherche', vod: true }]);
    expect(yt.v.demandes).toContain('cherche Korbek VOD');
  });

  it.each<[string, Partial<FausseChaine>]>([
    ['ne renvoie pas à sa page : un homonyme', { twitch: [] }],
    ['renvoie à la page d’un autre', { twitch: ['tovarno'] }],
    ['se dit tenue par des fans', { description: 'Chaîne non officielle, tenue par la communauté' }],
    ['cite aussi quelqu’un d’autre, sans porter son nom', { titre: 'Le Duo du Soir VOD', twitch: ['korbek', 'tovarno'] }],
    ['ne parle pas de rediffusions', { titre: 'Korbek Musique' }],
    ['est vide', { videos: [] }],
  ])('n’est pas retenue si elle %s', async (_, o) => expect(await chercher(rediffs(o))).toEqual([]));

  describe('ne renvoie qu’à sa chaîne principale, et c’est celle-ci qui renvoie à sa page Twitch', () => {
    const ICI = `https://www.youtube.com/channel/${PRINCIPALE}`, LA = `https://www.youtube.com/channel/${AUTRE}`;
    /** Sa page Twitch ne donne aucun lien : la recherche est tout ce que l'on a. */
    const sansLien = (...chaines: FausseChaine[]) => { yt.v.poser(...chaines); yt.v.trouvees = chaines.map((c) => c.id); return sourcesDe(korbek()); };
    const cite = (url: string, o: Partial<FausseChaine> = {}) => rediffs({ titre: 'Korbek - Replay et VOD', twitch: [], citees: [{ titre: '', url }], ...o });

    it('elle est la sienne, même si sa page Twitch ne donne aucun lien', async () =>
      expect(await sansLien(cite(ICI))).toMatchObject([{ id: REDIFFS, origine: 'recherche', vod: true }]));

    it('elle l’est aussi, sans plus de question, quand cette chaîne principale est celle de sa page Twitch', async () => {
      expect(await chercher(cite(ICI))).toMatchObject([{ id: REDIFFS, origine: 'recherche', vod: true }]);
      expect(yt.v.demandes).not.toContain(`renvois ${PRINCIPALE}`);
    });

    it.each<[string, Partial<FausseChaine>, FausseChaine[]]>([
      ['cite la chaîne d’un autre', { citees: [{ titre: '', url: LA }] }, [montages({ id: AUTRE, titre: 'Tovarno', twitch: ['tovarno'] })]],
      ['cite une chaîne qui ne renvoie à aucune page Twitch', { citees: [{ titre: '', url: LA }] }, [montages({ id: AUTRE, titre: 'Korbek Musique', twitch: [] })]],
      ['ne porte pas son nom', { titre: 'Le Duo du Soir VOD' }, []],
      ['se dit tenue par des fans', { description: 'Chaîne non officielle, tenue par la communauté' }, []],
      ['renvoie à la page Twitch d’un autre', { twitch: ['tovarno'] }, []],
      ['cite une émission à plusieurs, qui le cite', { citees: [{ titre: 'Le Duo du Soir', url: LA }] }, [montages({ id: AUTRE, titre: 'Le Duo du Soir', twitch: ['korbek', 'tovarno'] })]],
      ['cite une chaîne qui n’existe plus', { citees: [{ titre: '', url: LA }] }, []],
    ])('elle ne l’est pas si elle %s', async (_, o, autres) => { yt.v.poser(...autres); expect(await sansLien(cite(ICI, o))).toEqual([]); });

    it('si YouTube refuse de le dire, on ne conclut pas', async () => {
      yt.v.pannes[`citees ${REDIFFS}`] = new YoutubeError('retry', 'perdue');
      await expect(sansLien(cite(ICI))).rejects.toThrow();
      yt.v.pannes = {};
      expect(await sansLien()).toEqual([]);
      yt.v.trouvees = [REDIFFS];
      await oublier('');
      expect(await sourcesDe(korbek())).toMatchObject([{ id: REDIFFS }]);
    });
  });

  it('à son nom, passe devant une autre qui le cite aussi, même plus récente', async () => {
    yt.v.poser(rediffs({ id: AUTRE, titre: 'Les Aurores VOD', videos: serie('aurore', 12, { depuis: 0.2 }) }), rediffs({ videos: serie('live', 12, { depuis: 20 }) }));
    yt.v.trouvees = [AUTRE, REDIFFS];
    expect((await sourcesDe(korbek(lien(PRINCIPALE)))).map((x) => x.id)).toEqual([REDIFFS, AUTRE]);
  });

  it('l’emporte sur une chaîne principale qui ne parle de rediffusions que dans sa description', async () => {
    yt.v = new FauxYoutube().poser(montages({ description: 'Mes meilleurs moments, et les replays de mes lives.' }), rediffs({ titre: 'Korbek Replay' }));
    yt.v.trouvees = [REDIFFS];
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: REDIFFS, vod: true }]);
    // Sans autre chaîne, la description suffit.
    await oublier('');
    yt.v.trouvees = [];
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: PRINCIPALE, vod: true, dite: true }]);
  });
});

describe('quand YouTube refuse la recherche', () => {
  const refus = new YoutubeError('blocked', '403');
  const MIN = 60_000;
  let maintenant: number;
  beforeEach(() => {
    maintenant = Date.now();
    yt.v.poser(montages({ playlists: [VODS] }), rediffs({ titre: 'Korbek Replay' }));
    yt.v.trouvees = [REDIFFS];
  });
  afterEach(() => { vi.useRealTimers(); });
  const apres = (ms: number) => { vi.setSystemTime(maintenant += ms); return revue(korbek(lien(PRINCIPALE))); };

  it('sa chaîne principale se montre en attendant, et la question se repose dix minutes plus tard, non douze heures', async () => {
    yt.v.pannes.cherche = refus;
    expect((await apres(0)).map((x) => x.id)).toEqual([PRINCIPALE]);
    yt.v.pannes = {};
    expect((await apres(5 * MIN)).map((x) => x.id)).toEqual([PRINCIPALE]);
    expect((await apres(6 * MIN)).map((x) => x.id)).toEqual([REDIFFS, PRINCIPALE]);
    // La réponse est complète : elle vaut de nouveau pour la demi-journée.
    yt.v.demandes = [];
    await apres(11 * 60 * MIN);
    expect(yt.v.demandes).toEqual([]);
  });

  it('la chaîne de rediffusions que l’on connaissait déjà ne se perd pas', async () => {
    expect((await apres(0))[0]!.id).toBe(REDIFFS);
    yt.v.pannes.cherche = refus;
    // La recherche se garde sept jours : au-delà, elle se refait, et elle est refusée.
    expect((await apres(8 * 24 * 60 * MIN))[0]!.id).toBe(REDIFFS);
    expect(yt.v.nombre('cherche')).toBe(2);
  });

  it('un streamer dont on ne sait rien n’est pas dit sans archives', async () => {
    yt.v.pannes.cherche = refus;
    await expect(sourcesDe(korbek())).rejects.toBe(refus);
  });

  it('des liens qui ne viennent pas comptent aussi comme un manque', async () => {
    yt.v.chaines[0]!.citees = [{ titre: 'Korbek Replay', url: `https://www.youtube.com/channel/${REDIFFS}` }];
    yt.v.trouvees = [];
    yt.v.pannes.citees = refus;
    expect((await apres(0)).map((x) => x.id)).toEqual([PRINCIPALE]);
    yt.v.pannes = {};
    expect((await apres(11 * MIN))[0]).toMatchObject({ id: REDIFFS, origine: 'citee' });
  });
});

describe('sa chaîne principale', () => {
  it('ne montre que ses playlists de rediffusions', async () => {
    yt.v.poser(montages({ playlists: [{ id: pl('best'), titre: 'Best of', videos: serie('best', 4, { duree: 900 }) }, VODS] }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: PRINCIPALE, vod: false, partielle: true }]);
  });

  it('compte aussi ses directs passés, même anciens', async () => {
    yt.v.poser(montages({ videos: serie('direct', 3, { direct: true, depuis: 800 }) }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: PRINCIPALE, vod: false, partielle: true }]);
  });

  it('sans rediffusion, n’a rien à faire dans les archives', async () => {
    yt.v.poser(montages({ playlists: [{ id: pl('best'), titre: 'Best of', videos: serie('best', 4) }, { id: pl('reviews'), titre: 'VOD review de vos parties', videos: serie('review', 4) }] }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toEqual([]);
  });

  it('citée sur sa page mais à un ami, n’est pas retenue', async () => {
    yt.v.poser({ id: AUTRE, titre: 'Tovarno', twitch: ['tovarno'], videos: serie('t', 5), playlists: [{ id: pl('tvod'), titre: 'VOD', videos: serie('tv', 5) }] });
    expect(await sourcesDe(korbek(lien(AUTRE)))).toEqual([]);
    // Le même nom suffit, ou un renvoi à sa page.
    await oublier('');
    yt.v.chaines[0]!.twitch = ['korbek'];
    expect(await sourcesDe(korbek(lien(AUTRE)))).toMatchObject([{ id: AUTRE, partielle: true }]);
  });

  it('supprimée, ne gêne pas les autres', async () => {
    yt.v.poser(rediffs());
    expect((await sourcesDe(korbek(lien(PRINCIPALE), lien(REDIFFS)))).map((x) => x.id)).toEqual([REDIFFS]);
  });
});

describe('ses lives sont passés sur sa chaîne principale', () => {
  const entiers = serie('entier', 12, { duree: 4 * H });
  const deux = (vod: Partial<FausseChaine>, principale: Partial<FausseChaine>) => { yt.v.poser(rediffs(vod), montages(principale)); return sourcesDe(korbek(lien(REDIFFS), lien(PRINCIPALE))); };
  const ARRETEE = { videos: serie('vieux', 12, { depuis: 200 }) };

  it('elle passe devant sa chaîne de rediffusions arrêtée, et montre tout', async () => {
    expect(await deux(ARRETEE, { videos: entiers })).toMatchObject([{ id: PRINCIPALE, releve: true, vod: true, partielle: false }, { id: REDIFFS, vod: true }]);
  });

  it('mais pas devant celle qui vit encore', async () => {
    expect((await deux({}, { videos: entiers, playlists: [VODS] })).map((x) => x.id)).toEqual([REDIFFS, PRINCIPALE]);
  });

  it.each([
    ['des montages', {}],
    ['des épisodes d’une heure et demie', { videos: serie('episode', 12, { duree: 1.5 * H }) }],
    ['des lives mêlés à beaucoup de montages', { videos: [...serie('entier', 7, { duree: 4 * H }), ...serie('montage', 5, { duree: 1200 })] }],
    ['trop peu de lives pour le dire', { videos: serie('entier', 7, { duree: 4 * H }) }],
    ['des lives anciens eux aussi', { videos: serie('entier', 12, { duree: 4 * H, depuis: 60 }) }],
  ])('ni avec %s', async (_, principale) => expect((await deux(ARRETEE, principale)).map((x) => x.id)).toEqual([REDIFFS]));

  it('avec des directs récents au milieu d’autres vidéos, elle passe devant sans tout montrer', async () => {
    expect(await deux(ARRETEE, { videos: [...serie('direct', 3, { direct: true }), ...serie('montage', 12, { duree: 1200 })] })).toMatchObject([{ id: PRINCIPALE, releve: true, vod: false, partielle: true }, { id: REDIFFS }]);
  });

  it('sans chaîne de rediffusions, des lives entiers suffisent', async () => {
    yt.v.poser(montages({ videos: entiers }));
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: PRINCIPALE, releve: true, vod: true }]);
  });
});

describe('ce que vous avez dit passe avant', () => {
  const VOUS: Source = { genre: 'chaine', id: AUTRE, titre: 'Mon lien', origine: 'vous', vod: true };

  it('le lien ajouté à la main vient en premier', async () => {
    yt.v.poser(rediffs());
    ajouterLien('korbek', VOUS);
    expect((await sourcesDe(korbek(lien(REDIFFS)))).map((x) => x.id)).toEqual([AUTRE, REDIFFS]);
    retirer('korbek', AUTRE);
    expect((await sourcesDe(korbek(lien(REDIFFS)))).map((x) => x.id)).toEqual([REDIFFS]);
  });

  it('une chaîne écartée ne revient pas, jusqu’à ce qu’on la redonne', async () => {
    yt.v.poser(rediffs());
    await sourcesDe(korbek(lien(REDIFFS)));
    expect(await sourcesConnues('korbek')).toBe(true);
    retirer('korbek', REDIFFS);
    expect(await sourcesDe(korbek(lien(REDIFFS)))).toEqual([]);
    expect(await sourcesConnues('korbek')).toBe(false);
    ajouterLien('korbek', { ...VOUS, id: REDIFFS });
    expect((await sourcesDe(korbek(lien(REDIFFS)))).map((x) => [x.id, x.origine])).toEqual([[REDIFFS, 'vous']]);
  });

  it('le choix du sélecteur l’emporte sur l’ordre', () => {
    const s = (id: string, o: Partial<Source> = {}): Source => ({ genre: 'chaine', id, titre: id, origine: 'twitch', vod: true, ...o });
    const toutes = [s('partielle', { vod: false, partielle: true }), s('principale', { vod: false, partielle: true, titre: 'Chaîne principale' }), s('vod'), s('releve', { releve: true }), s('vous', { origine: 'vous' })];
    expect(ordonnees(undefined, toutes).map((x) => x.id)).toEqual(['vous', 'releve', 'vod', 'principale', 'partielle']);
    choisir('korbek', 'partielle');
    expect(ordonnees({ choix: 'partielle' }, toutes)[0]!.id).toBe('partielle');
  });
});

describe('YouTube en panne', () => {
  const EN_PANNE = new YoutubeError('offline', 'YouTube est injoignable');

  it('ne fait pas conclure « pas d’archives », et ne garde rien de faux', async () => {
    yt.v.poser(rediffs());
    yt.v.pannes.tout = EN_PANNE;
    await expect(sourcesDe(korbek(lien(REDIFFS)))).rejects.toBe(EN_PANNE);
    expect(await sourcesConnues('korbek')).toBeUndefined();
    yt.v.pannes = {};
    expect(await sourcesDe(korbek(lien(REDIFFS)))).toHaveLength(1);
  });

  it('laisse le lien ajouté à la main', async () => {
    yt.v.pannes.tout = EN_PANNE;
    ajouterLien('korbek', { genre: 'chaine', id: AUTRE, titre: 'Mon lien', origine: 'vous', vod: true });
    expect((await sourcesDe(korbek(lien(REDIFFS)))).map((x) => x.id)).toEqual([AUTRE]);
  });

  it('pendant la recherche seule, montre ce que l’on a déjà', async () => {
    yt.v.poser(montages({ playlists: [VODS] }));
    yt.v.pannes.cherche = EN_PANNE;
    expect(await sourcesDe(korbek(lien(PRINCIPALE)))).toMatchObject([{ id: PRINCIPALE, partielle: true }]);
    // Et sans rien, on ne conclut pas.
    await oublier('');
    yt.v.chaines[0]!.playlists = [];
    await expect(sourcesDe(korbek(lien(PRINCIPALE)))).rejects.toBe(EN_PANNE);
  });
});

it('deux demandes à la fois n’en font qu’une, et la réponse se garde', async () => {
  yt.v.poser(rediffs());
  const [a, b] = await Promise.all([sourcesDe(korbek(lien(REDIFFS))), sourcesDe(korbek(lien(REDIFFS)))]);
  expect(a).toEqual(b);
  const n = yt.v.demandes.length;
  await sourcesDe(korbek(lien(REDIFFS)));
  expect(yt.v.demandes).toHaveLength(n);
  expect(new Set(yt.v.demandes).size).toBe(n);
});

describe('ce que l’on savait d’une chaîne, trop vieux', () => {
  afterEach(() => { vi.useRealTimers(); for (const k of Object.keys(fiche)) delete fiche[k]; quandChange(() => {}); });
  const plusTard = (h: number) => vi.setSystemTime(Date.now() + h * 3_600_000);

  it('sert sans attendre, puis se revérifie ; rien n’a changé, personne n’est dérangé', async () => {
    const change = vi.fn();
    quandChange(change);
    yt.v.poser(rediffs());
    await sourcesDe(korbek(lien(REDIFFS)));
    yt.v.demandes = [];
    await sourcesDe(korbek(lien(REDIFFS)));
    expect([yt.v.demandes, verrous.length]).toEqual([[], 0]);
    plusTard(13);
    // Muet, YouTube ne retient pas la réponse, et n'efface pas ce que l'on savait.
    yt.v.pannes.tout = new YoutubeError('offline', 'coupé');
    expect((await revue(korbek(lien(REDIFFS)))).map((x) => x.id)).toEqual([REDIFFS]);
    plusTard(13);
    yt.v.pannes = {};
    yt.v.demandes = [];
    expect((await revue(korbek(lien(REDIFFS)))).map((x) => x.id)).toEqual([REDIFFS]);
    expect(yt.v.demandes.length).toBeGreaterThan(0);
    // Revérifiée, elle vaut de nouveau une demi-journée.
    const fois = verrous.length;
    await sourcesDe(korbek(lien(REDIFFS)));
    expect(verrous.length).toBe(fois);
    expect(change).not.toHaveBeenCalled();
  });

  it('un nouveau lien sur sa page Twitch fait changer la chaîne montrée, et les pages l’apprennent', async () => {
    const change = vi.fn();
    quandChange(change);
    yt.v.poser(montages({ playlists: [VODS] }), rediffs());
    expect((await sourcesDe(korbek(lien(PRINCIPALE)))).map((x) => x.id)).toEqual([PRINCIPALE]);
    fiche.korbek = korbek(lien(PRINCIPALE), lien(REDIFFS));
    plusTard(13);
    expect((await sourcesDe(korbek(lien(PRINCIPALE)))).map((x) => x.id)).toEqual([PRINCIPALE]);
    await Promise.all(verrous);
    expect((await sourcesDe(korbek(lien(PRINCIPALE)))).map((x) => x.id)).toEqual([REDIFFS, PRINCIPALE]);
    expect(change.mock.calls).toEqual([[['korbek']]]);
  });
});
