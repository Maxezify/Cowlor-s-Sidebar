/* Les lives manqués : l'archive d'un live commencé pendant une absence, reconnue quand elle arrive (archives/src/page/manques.svelte.ts). Chaînes et jeux inventés. */
import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CarteVideo } from '../../../archives/src/page/donnees';

const H = 3_600_000, J = 24 * H, MAINTENANT = new Date(2027, 0, 15, 20).getTime();
/** Les chaînes de chaque demande à Twitch, et ce qu'il rend : l'heure de départ et la durée (en heures) du live de chaque jeu. */
const demandes: string[][] = [];
let twitch: Record<string, [jeu: string, ilya: number, heures: number][]> | Error;
const suivies = new Set(['korbek', 'nyxolia']);
vi.mock('../../../archives/src/page/twitch', () => ({
  suit: (l: string) => suivies.has(l),
  gql: async ([d]: { variables: { l: string[] } }[]) => {
    demandes.push(d!.variables.l);
    if (twitch instanceof Error) throw twitch;
    const t = twitch;
    return [{ users: d!.variables.l.map((login) => (t[login] ? { login, lastBroadcast: null, videos: { edges: t[login].map(([jeu, ilya, heures]) => ({ node: { createdAt: new Date(MAINTENANT - ilya * H).toISOString(), lengthSeconds: heures * 3600, title: `En direct : ${jeu}`, game: { id: jeu, name: jeu, displayName: jeu, tags: [] }, moments: null } })) } } : null)) }];
  },
}));
const id = (x: string) => x.padEnd(11, '0');
const carte = (x: string, titre: string, ilya: number, login = 'korbek'): CarteVideo => ({ streamer: { login, nom: login === 'korbek' ? 'Korbek' : 'Nyxolia', avatar: '', partenaire: false, liens: [] }, source: { genre: 'chaine', id: 'UC1', titre: 'La VOD', origine: 'twitch', vod: true }, playlist: { id: 'PLkorbek00000001', titre: 'VOD' } as CarteVideo['playlist'], video: { id: id(x), titre, le: MAINTENANT - ilya * H, duree: 3600 } });
const poser = (cle: string, v: unknown) => stockage.setItem(cle, JSON.stringify(v));
/** Partis il y a tant d'heures, revenus il y a tant d'heures. */
const absence = (de: number, a: number) => poser('tse:absence', { debut: MAINTENANT - de * H, fin: MAINTENANT - a * H, ferme: false });
const ouvrir = async () => { vi.resetModules(); return (await import('../../../archives/src/page/manques.svelte')).manques; };
let m: Awaited<ReturnType<typeof ouvrir>>;
const attendre = async (cartes: CarteVideo[], secondes: number, pas = 1) => { for (let i = 0; i < secondes; i += pas) { m.tenir(cartes); await vi.advanceTimersByTimeAsync(pas * 1000); } };
const page = (hidden: boolean) => ({ hidden, documentElement: { lang: 'fr' }, querySelector: () => null, addEventListener: () => {} });
let verrou: 'libre' | 'pris' = 'libre', signaux = 0;
vi.stubGlobal('dispatchEvent', (e: Event) => { if (e.type === 'tse-archives-manques') signaux++; return true; });

beforeEach(async () => {
  stockage.clear();
  demandes.length = signaux = 0;
  verrou = 'libre';
  suivies.add('korbek');
  // Trois lives : deux pendant l'absence, un avant.
  twitch = { korbek: [['Brume', 80, 4], ['Hollow Drift', 30, 4], ['Granite Siege', 10, 3]], nyxolia: [['Brume', 20, 4]] };
  poser('tse:visits', { korbek: [MAINTENANT - 3 * J], nyxolia: [MAINTENANT - 4 * J] });
  vi.stubGlobal('document', page(false));
  vi.stubGlobal('navigator', { locks: { request: async (_n: string, _o: unknown, f: (v: unknown) => unknown) => f(verrou === 'libre' ? {} : null) } });
  vi.useFakeTimers({ now: MAINTENANT });
  absence(48, 1);
  m = await ouvrir();
});
afterEach(() => { vi.useRealTimers(); });
const trouves = () => m.siens.map((x) => x.id.replace(/0+$/, ''));

describe('reconnaître l’archive d’un live manqué', () => {
  it('celles des lives de l’absence, le plus récent d’abord ; ni celle d’avant, ni celle que rien ne relie', async () => {
    await attendre([carte('a', 'Hollow Drift #3', 5), carte('b', 'Brume, la suite', 6), carte('c', 'Granite Siege', 2), carte('d', 'Une soirée', 4)], 6);
    expect(demandes).toEqual([['korbek']]);
    expect(trouves()).toEqual(['c', 'a']);
    expect(m.liste[1]).toMatchObject({ id: id('a'), titre: 'Hollow Drift #3', login: 'korbek', nom: 'Korbek', chaine: 'La VOD', liste: 'PLkorbek00000001', debut: MAINTENANT - 30 * H, jour: MAINTENANT - 30 * H, direct: 'En direct : Hollow Drift' });
    expect(signaux).toBe(1);
  });
  it('le live commencé après le retour n’a pas été manqué', async () => {
    twitch = { korbek: [['Hollow Drift', 30, 4], ['Granite Siege', 0.9, 0.9]] };
    await attendre([carte('a', 'Hollow Drift #3', 5), carte('c', 'Granite Siege', 0.05)], 6);
    expect(trouves()).toEqual(['a']);
  });
  it('chaque archive n’est cherchée qu’une fois, même après un rechargement', async () => {
    const l = [carte('a', 'Hollow Drift #3', 5), carte('d', 'Une soirée', 4)];
    await attendre(l, 30);
    m = await ouvrir();
    await attendre(l, 30);
    expect(demandes).toHaveLength(1);
    expect(trouves()).toEqual(['a']);
    // Une nouvelle arrive : elle seule est cherchée, et les autres restent.
    await attendre([carte('c', 'Granite Siege', 2), ...l], 30);
    expect(demandes).toHaveLength(2);
    expect(trouves()).toEqual(['c', 'a']);
  });
  it('sans absence, rien n’est demandé ; ni pour une archive d’avant elle, ni pour une chaîne jamais regardée, ni pour une que l’on ne suit plus', async () => {
    const l = [carte('a', 'Hollow Drift #3', 5)];
    stockage.removeItem('tse:absence');
    m = await ouvrir();
    await attendre(l, 20);
    absence(48, 1);
    poser('tse:visits', { nyxolia: [MAINTENANT - 4 * J] });
    m = await ouvrir();
    await attendre(l, 20);
    poser('tse:visits', { korbek: [MAINTENANT - 3 * J] });
    suivies.delete('korbek');
    await attendre(l, 20);
    suivies.add('korbek');
    await attendre([carte('a', 'Hollow Drift #3', 49)], 20);
    expect(demandes).toEqual([]);
    await attendre(l, 20);
    expect(demandes).toEqual([['korbek']]);
  });
  it('dix chaînes par demande, cinq secondes entre deux', async () => {
    const logins = Array.from({ length: 12 }, (_, i) => `chaine${i}`);
    for (const l of logins) suivies.add(l);
    poser('tse:visits', Object.fromEntries(logins.map((l) => [l, [MAINTENANT - J]])));
    twitch = Object.fromEntries(logins.map((l) => [l, []]));
    const cartes = logins.map((l, i) => carte(`v${i}x`, 'Une soirée', 5, l));
    await attendre(cartes, 4);
    expect(demandes.map((d) => d.length)).toEqual([10]);
    await attendre(cartes, 20);
    expect(demandes).toEqual([logins.slice(0, 10), logins.slice(10)]);
  });
  it('Twitch en panne, ou qui oublie une chaîne : dix minutes de repos, puis on recommence', async () => {
    const l = [carte('a', 'Hollow Drift #3', 5), carte('b', 'Brume, la suite', 6, 'nyxolia')], tout = twitch;
    twitch = new Error('panne');
    await attendre(l, 590, 5);
    expect(demandes).toHaveLength(1);
    twitch = { korbek: (tout as Record<string, [string, number, number][]>).korbek! };
    await attendre(l, 20, 5);
    expect([demandes.length, trouves()]).toEqual([2, ['a']]);
    twitch = tout;
    await attendre(l, 560, 5);
    expect(demandes).toHaveLength(2);
    await attendre(l, 60, 5);
    expect(demandes).toEqual([['korbek', 'nyxolia'], ['korbek', 'nyxolia'], ['nyxolia']]);
    expect(trouves()).toEqual(['b', 'a']);
  });
  it('un onglet caché ne cherche pas, ni celui dont un autre tient le tour', async () => {
    const l = [carte('a', 'Hollow Drift #3', 5)];
    vi.stubGlobal('document', page(true));
    await attendre(l, 20);
    vi.stubGlobal('document', page(false));
    verrou = 'pris';
    await attendre(l, 20);
    expect(demandes).toEqual([]);
    verrou = 'libre';
    await attendre(l, 6);
    expect(demandes).toHaveLength(1);
  });
});

describe('l’absence, gardée plus longtemps que le bandeau', () => {
  it('oubliée par l’extension, elle sert encore trois semaines, et l’archive tardive est reconnue', async () => {
    await attendre([], 2);
    stockage.removeItem('tse:absence');
    vi.setSystemTime(MAINTENANT + 6 * J);
    m = await ouvrir();
    await attendre([carte('a', 'Hollow Drift #3', -5 * 24)], 6);
    expect(trouves()).toEqual(['a']);
    vi.setSystemTime(MAINTENANT + 21 * J);
    m = await ouvrir();
    await attendre([carte('c', 'Granite Siege', -5 * 24)], 6);
    expect(demandes).toHaveLength(1);
    // Et le live, lui aussi vieux de plus de trois semaines, n'est plus montré.
    expect(trouves()).toEqual([]);
  });
  it('mesurée en cours de route, elle est prise dans la minute ; une seule fois', async () => {
    stockage.removeItem('tse:absence');
    m = await ouvrir();
    const l = [carte('a', 'Hollow Drift #3', 5)];
    await attendre(l, 5);
    absence(48, 1);
    await attendre(l, 70);
    expect(trouves()).toEqual(['a']);
    await attendre(l, 200, 5);
    expect(lireStockage('tse:archives:absences')).toEqual([{ debut: MAINTENANT - 48 * H, fin: MAINTENANT - H }]);
  });
  it('la barre relit jusqu’au début de l’absence, jamais plus d’un jour avant sa dernière lecture', () => {
    expect(m.depuis(undefined)).toBe(MAINTENANT - J);
    expect(m.depuis(MAINTENANT - 30 * H)).toBe(MAINTENANT - 48 * H);
    expect(m.depuis(MAINTENANT - 10 * H)).toBe(MAINTENANT - 34 * H);
  });
  it('sans absence, la barre n’a rien de plus à relire', async () => {
    stockage.clear();
    m = await ouvrir();
    expect(m.depuis(MAINTENANT)).toBe(Infinity);
  });
  it('une absence illisible n’en est pas une', async () => {
    for (const x of [{}, [], 'x', { debut: 5 }, { debut: 'hier', fin: MAINTENANT }, { debut: MAINTENANT, fin: MAINTENANT - H }, { debut: -1, fin: MAINTENANT }, { debut: MAINTENANT - 40 * J, fin: MAINTENANT - 22 * J }]) {
      stockage.clear();
      poser('tse:absence', x);
      m = await ouvrir();
      expect(m.depuis(MAINTENANT), JSON.stringify(x)).toBe(Infinity);
    }
  });
});

describe('une fois trouvée', () => {
  const deux = [carte('a', 'Hollow Drift #3', 5), carte('c', 'Granite Siege', 2)];
  it('ouverte, elle n’est plus manquée, et ne le redevient pas', async () => {
    await attendre(deux, 6);
    signaux = 0;
    m.voir(id('a'));
    expect([trouves(), signaux]).toEqual([['c'], 1]);
    m.voir(id('a'));
    m.voir(id('z'));
    expect(signaux).toBe(1);
    m = await ouvrir();
    await attendre(deux, 20);
    expect(trouves()).toEqual(['c']);
  });
  it('retirée à la main, elle ne revient pas', async () => {
    await attendre(deux, 6);
    signaux = 0;
    m.oter(id('c'));
    await attendre(deux, 20);
    expect([trouves(), signaux]).toEqual([['a'], 1]);
  });
  it('celle d’une chaîne que l’on ne suit plus n’est plus proposée', async () => {
    await attendre(deux, 6);
    suivies.delete('korbek');
    expect(trouves()).toEqual([]);
  });
  it('ouverte dans un autre onglet, elle s’en va ici aussi', async () => {
    await attendre(deux, 6);
    signaux = 0;
    autreOnglet('tse:archives:manques', (lireStockage('tse:archives:manques') as object[]).map((x, i) => (i ? { ...x, vue: true } : x)));
    // Les modules des essais précédents écoutent encore : ils préviennent aussi.
    expect(trouves()).toEqual(['c']);
    expect(signaux).toBeGreaterThan(0);
  });
  it('une mémoire abîmée ne montre que ce qui s’y lit', async () => {
    await attendre(deux, 6);
    const [bon] = lireStockage('tse:archives:manques') as Record<string, unknown>[];
    for (const x of [null, 3, {}, { ...bon, debut: 'hier' }, { ...bon, jour: undefined }, { ...bon, id: '../../x' }, { ...bon, debut: MAINTENANT - 22 * J }]) {
      poser('tse:archives:manques', [x, bon]);
      m = await ouvrir();
      expect(m.liste, JSON.stringify(x)).toHaveLength(1);
    }
    poser('tse:archives:manques', { a: bon });
    m = await ouvrir();
    expect(m.liste).toEqual([]);
  });
});
