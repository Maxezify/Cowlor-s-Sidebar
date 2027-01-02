/* De quel live vient une archive : la date écrite sous la vidéo, et le jeu que nomme son titre (archives/src/page/ecrites.ts et lives.ts). Chaînes et jeux inventés. */
import { describe, expect, it, vi } from 'vitest';
import { datesEcrites } from '../../../archives/src/page/ecrites';
import { lireLives, liveDe, livesDe, type Archive, type Lives } from '../../../archives/src/page/lives';

const envois: { query: string; variables: { l: string[] } }[] = [];
let rendu: unknown;
vi.mock('../../../archives/src/page/twitch', () => ({ gql: async ([d]: typeof envois) => { envois.push(d!); return [rendu]; } }));

describe('les dates écrites', () => {
  it('chaque langue a la sienne', () => {
    for (const texte of ['Live du 25/12/2026', 'Stream vom 25.12.26', 'VOD 2026-12-25', 'Diffusé le 25 décembre 2026', 'Streamed on December 25, 2026', 'Stream from Dec 25th, 2026', 'Stream vom 25. Dezember 2026', 'Directo del 25 de diciembre de 2026',
      'Diretta del 25 dicembre 2026', 'Live de 25 de dezembro de 2026', 'Stream z 25 grudnia 2026', 'Стрим от 25 декабря 2026 г.', '2026年12月25日の配信', '25/12/2026', 'VOD-25/12/2026-soir', 'Live (25/12/2026).']) expect(datesEcrites(texte), texte).toEqual([['2026-12-25']]);
  });
  it('« 02/01 » est le 2 janvier ou le 1er février', () => {
    expect(datesEcrites('Live du 02/01/2027')).toEqual([['2027-01-02', '2027-02-01']]);
    expect(datesEcrites('Live du 02/02/2027')).toEqual([['2027-02-02']]);
    expect(datesEcrites('Replay du 1er janvier 2027')).toEqual([['2027-01-01']]);
  });
  it('sans l’année, ou impossible, ce n’est pas une date', () => {
    for (const texte of ['Live du 25/12', 'Live du 31/02/2027', 'Live du 25 décembre', 'live 12.25.99.1', 'live 1.12.25.99', 'live 2026.12.25.3', 'live 7.2026.12.25', 'live version 4.33.0.33', 'live 25/12/1926', 'Live : https://exemple.test/2026/12/25/soir']) expect(datesEcrites(texte), texte).toEqual([]);
  });
  it('une longue ligne qui ne parle pas d’un live ne compte pas, sauf dans un titre', () => {
    const ligne = 'Mon livre sort en librairie le 25/12/2026, et vous pouvez déjà le commander partout';
    expect(datesEcrites(ligne)).toEqual([]);
    expect(datesEcrites(ligne, true)).toEqual([['2026-12-25']]);
    expect(datesEcrites(`${ligne}\nRetrouvez l’intégralité du live de la chaîne, celui du 24/12/2026, sans coupure`)).toEqual([['2026-12-24']]);
  });
});

/** Le `j` janvier 2027 à `h` heures, ici. */
const le = (j: number, h = 20) => new Date(2027, 0, j, h).getTime();
type Jeux = [nom: string, minutes: number, tag?: string][];
const jeu = ([nom, , tag]: Jeux[number]) => ({ id: nom, name: nom, displayName: nom, tags: tag ? [{ tagName: tag }] : [] });
const enregistrement = (debut: number, minutes: number, jeux: Jeux, titre = '') => ({ node: {
  createdAt: new Date(debut).toISOString(), lengthSeconds: minutes * 60, title: titre, game: jeux[0] ? jeu(jeux[0]) : null,
  moments: { edges: jeux.length > 1 ? jeux.map((j) => ({ node: { durationMilliseconds: j[1] * 60_000, details: { game: jeu(j) } } })) : [] },
} });
const lives = (fin: number | undefined, ...l: ReturnType<typeof enregistrement>[]): Lives => lireLives({ lastBroadcast: fin ? { startedAt: new Date(fin).toISOString() } : null, videos: { edges: l } });
const DISC: Jeux[number] = ['Discussions', 60, 'IRL'];
const SEMAINE = lives(le(14, 23), enregistrement(le(14), 180, [DISC, ['Granite Siege', 120]], 'On tient'), enregistrement(le(12), 240, [['Hollow Drift', 240]], 'La mine'), enregistrement(le(10), 200, [DISC, ['Granite Siege', 140]], 'On attaque'));
const archive = (x: Partial<Archive>): Archive => ({ titre: 'Une soirée', duree: 7000, le: le(15), ...x });
const quand = (x: Partial<Archive>, l = SEMAINE) => { const o = liveDe(archive(x), l); return o && new Date(o.debut).getDate(); };

describe('les lives d’une chaîne', () => {
  it('du plus ancien au plus récent, avec le temps passé sur chaque jeu ; une discussion n’en est pas un', () => {
    expect(SEMAINE.lives.map((l) => [new Date(l.debut).getDate(), l.titre, l.jeux])).toEqual([[10, 'On attaque', { 'granite siege': 8400 }], [12, 'La mine', { 'hollow drift': 14_400 }], [14, 'On tient', { 'granite siege': 7200 }]]);
    expect(SEMAINE.fin).toBe(le(14, 23));
  });
  it('une coupure de quelques minutes ne fait pas deux lives ; une heure, si', () => {
    const l = (pause: number) => lives(undefined, enregistrement(le(12), 60, [['Hollow Drift', 60]], 'Avant'), enregistrement(le(12) + 60 * 60_000 + pause * 60_000, 120, [['Hollow Drift', 120]], 'Après')).lives;
    expect(l(5)).toEqual([{ debut: le(12), fin: le(12) + 185 * 60_000, titre: 'Avant', jeux: { 'hollow drift': 10_800 } }]);
    expect(l(60).map((x) => x.titre)).toEqual(['Avant', 'Après']);
  });
  it('un dernier chapitre sans durée prend ce qui reste ; un jeu a deux noms chez Twitch', () => {
    const e = enregistrement(le(12), 100, [['Brume', 30], ['Hollow Drift', 0]]);
    e.node.moments.edges[1]!.node.details.game.displayName = 'Hollow Drift: Echoes';
    expect(lives(undefined, e).lives[0]!.jeux).toEqual({ brume: 1800, 'hollow drift': 4200, 'hollow drift echoes': 4200 });
  });
  it('sans rien de Twitch, rien', () => {
    expect(lireLives({ lastBroadcast: null, videos: null })).toEqual({ lives: [], fin: undefined });
  });
  it('dix chaînes dans une seule demande ; une réponse illisible est une panne', async () => {
    rendu = { users: [{ login: 'korbek', lastBroadcast: null, videos: { edges: [enregistrement(le(12), 60, [['Brume', 60]])] } }, null] };
    const r = await livesDe(['korbek', 'nyxolia']);
    expect([...r.keys()]).toEqual(['korbek']);
    expect(r.get('korbek')!.lives).toHaveLength(1);
    expect(envois.map((e) => e.variables.l)).toEqual([['korbek', 'nyxolia']]);
    rendu = undefined;
    await expect(livesDe(['korbek'])).rejects.toThrow();
  });
});

describe('le live d’une archive', () => {
  const du = (j: number, m = 1) => [[`2027-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`]];
  it('la date écrite le dit, sous la vidéo ou dans son titre', () => {
    expect(quand({ ecrites: du(12) })).toBe(12);
    expect(quand({ titre: 'Une soirée [VOD du 10/01/2027]' })).toBe(10);
    expect(liveDe(archive({ ecrites: du(12) }), SEMAINE)).toEqual({ debut: le(12), jour: le(12), titre: 'La mine' });
  });
  it('« 10/01 » peut être le 1er octobre : un seul des deux jours a un live', () => {
    expect(quand({ ecrites: [['2026-10-01', '2027-01-10']] })).toBe(10);
  });
  it('deux jours possibles avec un live chacun, ou deux dates différentes : on ne sait pas', () => {
    expect(quand({ ecrites: [['2027-01-10', '2027-01-12']] })).toBeUndefined();
    expect(quand({ ecrites: [...du(10), ...du(12)] })).toBeUndefined();
    // La même date, écrite de deux façons, n'en fait qu'une.
    expect(quand({ ecrites: [['2026-10-01', '2027-01-10'], ...du(10)] })).toBe(10);
  });
  it('le jeu que nomme son titre, joué dans un seul live', () => {
    expect(quand({ titre: 'HOLLOW DRIFT #4 : on y retourne' })).toBe(12);
    expect(quand({ titre: 'Granite Siege, la nuit' })).toBeUndefined();
    expect(quand({ titre: 'Discussions et Hollow Drifters' })).toBeUndefined();
  });
  it('le nom le plus long l’emporte', () => {
    const l = lives(undefined, enregistrement(le(10), 200, [['Brume', 200]]), enregistrement(le(12), 200, [['Brume Éternelle', 200]]));
    expect(quand({ titre: 'Brume Éternelle - partie 2' }, l)).toBe(12);
  });
  it('une archive plus longue que son live, ou que le temps passé sur le jeu, n’en vient pas', () => {
    expect(quand({ ecrites: du(12), duree: 15_000 })).toBe(12);
    expect(quand({ ecrites: du(12), duree: 15_001 })).toBeUndefined();
    const l = lives(undefined, enregistrement(le(12), 240, [DISC, ['Hollow Drift', 120]]));
    expect(quand({ titre: 'Hollow Drift', duree: 7800 }, l)).toBe(12);
    expect(quand({ titre: 'Hollow Drift', duree: 7801 }, l)).toBeUndefined();
  });
  it('mise en ligne avant le live, ou trois semaines après, elle n’en vient pas', () => {
    expect(quand({ titre: 'Hollow Drift', le: le(12, 19) })).toBeUndefined();
    expect(quand({ ecrites: du(12), le: le(12, 19) })).toBeUndefined();
    expect(quand({ titre: 'Hollow Drift', le: le(33, 19) })).toBe(12);
    expect(quand({ titre: 'Hollow Drift', le: le(33, 21) })).toBeUndefined();
  });
  it('la date et le jeu se contredisent : rien', () => {
    expect(quand({ titre: 'Hollow Drift', ecrites: du(10) })).toBeUndefined();
    expect(quand({ titre: 'Hollow Drift', ecrites: du(11) })).toBeUndefined();
    expect(quand({ titre: 'Hollow Drift', ecrites: du(12) })).toBe(12);
  });
  it('deux lives le même jour : celui du jeu, ou le plus long', () => {
    const l = lives(undefined, enregistrement(le(12, 10), 150, [['Hollow Drift', 150]]), enregistrement(le(12, 20), 200, [['Brume', 200]]));
    const heure = (x: Partial<Archive>) => { const o = liveDe(archive({ ecrites: du(12), ...x }), l); return o && new Date(o.debut).getHours(); };
    expect(heure({})).toBe(20);
    expect(heure({ titre: 'Hollow Drift' })).toBe(10);
  });
  it('sans rediffusion sur Twitch, la date écrite suffit si c’est le jour du dernier live, ou la nuit qui le suit', () => {
    const fini = (j: number, h: number) => lives(le(j, h));
    const jour = (x: Partial<Archive>, l: Lives) => { const o = liveDe(archive(x), l); return o && [o.debut, new Date(o.jour).getDate(), o.titre]; };
    expect(jour({ ecrites: du(13) }, fini(13, 23))).toEqual([le(13, 23), 13, undefined]);
    expect(jour({ ecrites: du(13) }, fini(14, 2))).toEqual([le(14, 2), 13, undefined]);
    expect(jour({ ecrites: du(13) }, fini(14, 9))).toBeUndefined();
    expect(jour({ ecrites: du(13) }, fini(16, 1))).toBeUndefined();
    expect(jour({}, fini(13, 23))).toBeUndefined();
    // Mise en ligne avant que ce live finisse : elle vient d'un autre.
    expect(jour({ ecrites: du(13), le: le(13, 22) }, fini(13, 23))).toBeUndefined();
    // Ce dernier live a une rediffusion, d'un autre jour : il n'y a rien de plus à en tirer.
    expect(jour({ ecrites: du(15), le: le(16) }, lives(le(15, 1), enregistrement(le(14), 300, [['Brume', 300]])))).toBeUndefined();
    // Le titre nomme le jeu d'un autre live.
    expect(jour({ ecrites: du(13), titre: 'Hollow Drift' }, lives(le(13, 23), enregistrement(le(12), 240, [['Hollow Drift', 240]])))).toBeUndefined();
  });
  it('sans heure de mise en ligne, ou sans durée, rien', () => {
    expect(quand({ ecrites: du(12), le: undefined })).toBeUndefined();
    expect(quand({ ecrites: du(12), duree: undefined })).toBeUndefined();
  });
});
