import { stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const JOUR = 86_400_000, MIDI = new Date(2026, 11, 31, 12).getTime();
/** Les chaînes, et ce qu'on a demandé à YouTube. Chacune : ses vidéos, de la plus récente à la plus ancienne, en jours. */
const CHAINES: Record<string, number[]> = {};
const demandes: string[] = [];
let refuse: string | undefined;
/** YouTube ne répond pas avant cette promesse. */
let retenue: Promise<void> | undefined;
const age = (j: number): string => (j < 30 ? `il y a ${j} jours` : j < 365 ? `il y a ${Math.min(11, Math.floor(j / 30))} mois` : `il y a ${Math.floor(j / 365)} ans`);
const videos = (l: string, de: number) => CHAINES[l]!.slice(de, de + 100).map((j) => ({ id: `${l}-${Math.round(j * 10)}`, title: `${l} ${j}`, duration: 3600, age: age(j) }));
const page = (l: string, de: number) => ({ videos: videos(l, de), continuation: CHAINES[l]!.length > de + 100 ? `${l} ${de + 100}` : undefined });
vi.mock('../../../archives/src/page/pont', () => ({
  youtube: async (m: string, p: { id?: string; video?: string; target?: { continuation: string } }) => {
    const quoi = m === 'liste' ? `liste ${p.id}` : m === 'list' ? `suite ${p.target!.continuation}` : m === 'jour' ? `jour ${p.video}` : m;
    demandes.push(quoi);
    await retenue;
    if (refuse && quoi.includes(refuse)) throw new (await import('../../../archives/repere/lib/youtube/errors')).YoutubeError('blocked', 'non');
    if (m === 'flux') return [];
    if (m === 'liste') return page(String(p.id).slice(2), 0);
    if (m === 'jour') return { texte: String(p.video).startsWith('perdue') ? '' : '4 janv. 2025' };
    const [l, de] = p.target!.continuation.split(' ');
    return page(l!, Number(de));
  },
  fermerLecteurCache: () => {},
}));
const source = (l: string) => (CHAINES[l] ? { id: `UC${l}`, titre: `${l} VOD`, genre: 'chaine' } : undefined);
vi.mock('../../../archives/src/page/sources', () => ({
  sourcesConnues: async (l: string) => (l === 'sansrien' ? false : undefined),
  sourceSue: async (l: string) => source(l),
  sourcesDe: async (s: { login: string }) => [source(s.login) ?? []].flat(),
}));
vi.mock('../../../archives/src/page/twitch', () => ({
  fiches: async (l: string[]) => new Map(l.map((login) => [login, Promise.resolve({ login, nom: login.toUpperCase(), avatar: '', liens: [] })])),
  suivies: () => Object.keys(JSON.parse(stockage.getItem('tse:roster') ?? '{}')), suit: (l: string) => (stockage.getItem('tse:roster') ?? '').includes(`"${l}"`), listeVod: () => false,
}));
const ouvrir = async () => { vi.resetModules(); return import('../../../archives/src/page/fonds.svelte'); };
let m = await ouvrir();
/** Tout est lu, et relu : plus rien n'est en route. */
const pret = async () => { await m.fonds.voir(); await vi.waitFor(() => { if (!m.fonds.fini || (m.fonds as unknown as { enVol: Set<string> }).enVol.size) throw new Error('pas fini'); }, { timeout: 3_000, interval: 1 }); };
const suivre = (...l: string[]) => stockage.setItem('tse:roster', JSON.stringify(Object.fromEntries(l.map((x) => [x, 1]))));
const tous = (n: number, pas: number) => Array.from({ length: n }, (_, i) => 1 + i * pas);

beforeEach(async () => {
  vi.useFakeTimers({ now: MIDI, toFake: ['Date'] });
  stockage.clear();
  for (const k of Object.keys(CHAINES)) delete CHAINES[k];
  m = await ouvrir();
  await (await import('../../../archives/src/page/memoire')).oublier();
  demandes.length = 0;
  refuse = retenue = undefined;
});
afterEach(() => { vi.useRealTimers(); });

describe('le fonds', () => {
  it('commence par les chaînes que l’on regarde, et ne garde pas de place à celles qui n’ont pas d’archives', async () => {
    Object.assign(CHAINES, { korbek: [1, 2], nyxolia: [3] });
    suivre('sansrien', 'vide', 'korbek', 'nyxolia');
    stockage.setItem('tse:visits', JSON.stringify({ nyxolia: [MIDI] }));
    await pret();
    expect(m.fonds.rayons.map((r) => [r.login, r.chaine, r.suites[0]!.videos.length])).toEqual([['nyxolia', 'nyxolia VOD', 1], ['korbek', 'korbek VOD', 2]]);
  });

  it('prend toutes les chaînes suivies, et non les seize premières', async () => {
    const quarante = Array.from({ length: 40 }, (_, i) => `chaine${i}`);
    for (const l of quarante) CHAINES[l] = [1];
    suivre(...quarante);
    await pret();
    expect(m.fonds.rayons.map((r) => r.login)).toEqual(quarante);
  });

  it('au retour, tout ce que l’on savait se montre sans attendre YouTube ; le neuf vient ensuite', async () => {
    Object.assign(CHAINES, { korbek: [4, 6], nyxolia: [3] });
    suivre('korbek', 'nyxolia');
    await pret();
    vi.setSystemTime(MIDI + 13 * 3_600_000);
    CHAINES.korbek!.unshift(1);
    m = await ouvrir();
    demandes.length = 0;
    let repondre = () => {};
    retenue = new Promise((ok) => { repondre = ok; });
    const titres = () => m.fonds.rayons.map((r) => r.suites[0]!.videos.map((v) => v.titre));
    await m.fonds.voir();
    await vi.waitFor(() => expect(m.fonds.fini).toBe(true));
    expect([titres(), m.fonds.occupe]).toEqual([[['korbek 4', 'korbek 6'], ['nyxolia 3']], false]);
    await vi.waitFor(() => expect(demandes.length).toBeGreaterThan(0));
    const nyxolia = m.fonds.rayons[1];
    repondre();
    await pret();
    expect(titres()).toEqual([['korbek 1', 'korbek 4', 'korbek 6'], ['nyxolia 3']]);
    // Rien de neuf chez elle : ce qu'elle montre reste le même objet, et la page ne le redessine pas.
    expect(m.fonds.rayons[1]).toBe(nyxolia);
  });

  it('une chaîne que l’on cesse de suivre s’en va', async () => {
    Object.assign(CHAINES, { korbek: [1], nyxolia: [3] });
    suivre('korbek', 'nyxolia');
    await pret();
    suivre('nyxolia');
    await pret();
    expect(m.fonds.rayons.map((r) => r.login)).toEqual(['nyxolia']);
  });

  it('chaque vidéo a une date, dans ce que couvre son âge ; les plus récentes d’abord, même quand la playlist monte', async () => {
    Object.assign(CHAINES, { korbek: [400, 300, 200, 3].toReversed(), nyxolia: [400, 300, 200, 3] });
    suivre('korbek', 'nyxolia');
    await pret();
    for (const r of m.fonds.rayons) {
      expect(r.suites[0]!.videos.map((v) => v.titre.split(' ')[1])).toEqual(['3', '200', '300', '400']);
      for (const v of r.suites[0]!.videos) expect(v.vers! >= v.entre[0] && v.vers! <= v.entre[1]).toBe(true);
    }
  });

  it('ne lit que la tête de chaque chaîne ; « plus loin » en ajoute deux cents, et la visite suivante ne les redemande pas', async () => {
    CHAINES.korbek = tous(450, 2);
    suivre('korbek');
    await pret();
    expect([m.fonds.rayons[0]!.suites[0]!.videos.length, m.fonds.plusLoin]).toEqual([100, true]);
    await m.fonds.approfondir();
    expect(m.fonds.rayons[0]!.suites[0]!.videos.length).toBe(300);
    await m.fonds.approfondir();
    expect([m.fonds.rayons[0]!.suites[0]!.videos.length, m.fonds.plusLoin]).toEqual([450, false]);
    demandes.length = 0;
    vi.setSystemTime(MIDI + 7 * 3_600_000);
    CHAINES.korbek.unshift(0.5);
    m = await ouvrir();
    await pret();
    expect(demandes.filter((d) => d.startsWith('suite'))).toEqual([]);
    expect(m.fonds.rayons[0]!.suites[0]!.videos.slice(0, 2).map((v) => v.titre)).toEqual(['korbek 0.5', 'korbek 1']);
    expect(m.fonds.rayons[0]!.suites[0]!.videos.length).toBe(451);
  });

  it('creuse jusqu’à une date, et pas au-delà', async () => {
    CHAINES.korbek = tous(900, 2);
    suivre('korbek');
    await pret();
    const r = await m.fonds.creuser('korbek', MIDI - 365 * JOUR);
    // 365 jours, à deux jours par vidéo : la cent quatre-vingt-troisième. Deux cents de plus ont suffi.
    expect(r!.suites[0]!.videos.length).toBe(300);
    expect(demandes.filter((d) => d.startsWith('suite'))).toHaveLength(2);
  });

  it('une seule chaîne se lit jusqu’à une date, sans toucher aux autres ; on peut y renoncer', async () => {
    Object.assign(CHAINES, { korbek: tous(500, 2) });
    suivre('korbek');
    const qui = (login: string) => ({ login, nom: login, avatar: '', liens: [] }) as never, oui = new AbortController().signal;
    const r = await m.rayonJusqua(qui('korbek'), MIDI - 365 * JOUR, oui);
    expect([r!.login, r!.chaine, r!.suites[0]!.videos.length, m.fonds.rayons]).toEqual(['korbek', 'korbek VOD', 300, []]);
    expect(await m.rayonJusqua(qui('tovarno'), MIDI, oui)).toBeUndefined();
    const arret = new AbortController(), lue = m.rayonJusqua(qui('korbek'), MIDI - 900 * JOUR, arret.signal);
    arret.abort();
    await expect(lue).rejects.toThrow();
  });

  it('un refus de YouTube se dit, et « Réessayer » relit cette chaîne', async () => {
    Object.assign(CHAINES, { korbek: [1], nyxolia: [3] });
    suivre('korbek', 'nyxolia');
    refuse = 'liste UUnyxolia';
    await pret();
    expect([m.fonds.panne, m.fonds.muettes, m.fonds.rayons.map((r) => r.login)]).toEqual(['blocked', [{ login: 'nyxolia', nom: 'NYXOLIA' }], ['korbek']]);
    refuse = undefined;
    m.fonds.reprendre();
    await pret();
    expect([m.fonds.panne, m.fonds.rayons.map((r) => r.login)]).toEqual([undefined, ['korbek', 'nyxolia']]);
  });
});

describe('ce que l’on savait, et la tête que l’on vient de relire', () => {
  const ligne = (id: string, de: number, a: number): [string, string, number, number, number] => [id, id, 3600, de, a];
  it('se raccordent à la première vidéo commune ; une vidéo retirée disparaît, une date se resserre', () => {
    const avant = { ne: MIDI - JOUR, lignes: [ligne('b', 10, 50), ligne('retiree', 8, 40), ligne('c', 5, 30), ligne('d', 1, 20)], suite: 'jeton' };
    const apres = m.raccorder(avant, [ligne('a', 60, 90), ligne('b', 30, 70), ligne('c', 5, 30)], 'autre', MIDI);
    expect(apres).toEqual({ ne: avant.ne, suite: 'jeton', lignes: [ligne('a', 60, 90), ligne('b', 30, 50), ligne('c', 5, 30), ligne('d', 1, 20)] });
  });
  it('rien en commun, ou trop vieux : tout repart de la tête', () => {
    const tete = [ligne('z', 60, 90)], neuf = { ne: MIDI, lignes: tete, suite: 'autre' };
    expect(m.raccorder({ ne: MIDI - JOUR, lignes: [ligne('b', 10, 50)] }, tete, 'autre', MIDI)).toEqual(neuf);
    expect(m.raccorder({ ne: MIDI - 61 * JOUR, lignes: [...tete, ligne('b', 10, 50)] }, tete, 'autre', MIDI)).toEqual(neuf);
  });
});

it('le jour exact d’une vidéo n’est demandé qu’une fois ; une vidéo sans jour n’en a pas', async () => {
  const lire = (t: string) => (t ? 42 : undefined);
  expect([await m.jourExact('une', lire), await m.jourExact('une', lire), await m.jourExact('perdue', lire)]).toEqual([42, 42, undefined]);
  expect(demandes).toEqual(['jour une', 'jour perdue']);
});
