import { lireStockage, stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CarteVideo } from '../../../archives/src/page/donnees';

/** Ce que YouTube rend pour chaque vidéo : ses lignes, rien encore, ou une panne. */
const dites = new Map<string, string[] | Error>();
const demandes: string[] = [];
vi.mock('../../../archives/src/page/paroles', () => ({
  paroles: async (id: string, _: unknown, retente: boolean) => {
    demandes.push(`${id.replace(/0+$/, '')}${retente ? '' : '!'}`);
    const d = dites.get(id) ?? [];
    if (d instanceof Error) throw d;
    return { videoId: id, lang: 'fr', starts: d.map((_, i) => i * 10), texts: d, fetchedAt: 0 };
  },
}));
const suivies = new Set(['korbek', 'nyxolia']);
vi.mock('../../../archives/src/page/twitch', () => ({ suit: (l: string) => suivies.has(l) }));

const H = 3_600_000, MAINTENANT = new Date(2027, 0, 15, 20).getTime();
const id = (x: string) => x.padEnd(11, '0');
const carte = (x: string, ilya: number, login = 'korbek'): CarteVideo => ({ streamer: { login, nom: login === 'korbek' ? 'Korbek' : 'Nyxolia', avatar: '', partenaire: false, liens: [] }, source: { genre: 'chaine', id: 'UC1', titre: 'La VOD', origine: 'twitch', vod: true }, video: { id: id(x), titre: `Vidéo ${x}`, le: Date.now() - ilya * H, duree: 3600 } });
const ouvrir = async () => { vi.resetModules(); return import('../../../archives/src/page/alerte.svelte'); };
let m: Awaited<ReturnType<typeof ouvrir>>;
/** Le temps passe, seconde par seconde, comme la barre le fait battre. */
const attendre = async (cartes: CarteVideo[], secondes: number, pas = 1) => { for (let i = 0; i < secondes; i += pas) { m.alerte.tenir(cartes); await vi.advanceTimersByTimeAsync(pas * 1000); } };
let verrou: 'libre' | 'pris' = 'libre';

beforeEach(async () => {
  stockage.clear();
  dites.clear();
  demandes.length = 0;
  verrou = 'libre';
  suivies.add('korbek');
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('navigator', { locks: { request: async (_n: string, _o: unknown, f: (v: unknown) => unknown) => f(verrou === 'libre' ? {} : null) } });
  vi.useFakeTimers({ now: MAINTENANT });
  m = await ouvrir();
});
afterEach(() => { vi.useRealTimers(); });

const passage = (mot: string, ...texts: string[]) => m.dansParoles(mot, 3600, { videoId: id('a'), lang: 'fr', starts: texts.map((_, i) => i * 10), texts, fetchedAt: 0 });

describe('le mot, dans ce qui est dit', () => {
  it('entier, sans accent ni majuscule, au pluriel, ou coupé en deux', () => {
    for (const dit of ['salut Korbek ça va', 'salut kórbek', 'les korbeks sont là', 'salut kor bek ça va', 'salut kor-bek.']) expect(passage('korbek', dit)?.n, dit).toBe(1);
    expect(passage('Le Duo du Soir', 'voici le duo du soir avec nous')?.n).toBe(1);
  });
  it('pas dans un autre mot', () => {
    for (const dit of ['le korbekisme', 'mkorbek', 'rien à voir', '']) expect(passage('korbek', dit), dit).toBeUndefined();
    expect(passage('art', 'un article, une carte')).toBeUndefined();
  });
  it('la première fois, deux secondes plus tôt, et combien de fois', () => {
    const p = passage('korbek', 'bonjour à tous', 'rien', 'korbek est arrivé', 'korbek et encore korbek')!;
    expect([p.t, p.n]).toEqual([18, 3]);
    expect(passage('korbek', 'korbek')!.t).toBe(0);
  });
  it('la phrase se coupe autour du mot, et le mot y est à sa place', () => {
    const long = `${'avant '.repeat(20)}KORBEK ${'après '.repeat(30)}`.trim();
    for (const texte of [long, 'korbek arrive', `${'mot '.repeat(40)}korbek`, 'x'.repeat(200) + ' korbek ' + 'y'.repeat(200)]) {
      const p = passage('korbek', texte)!;
      expect(p.dit.slice(p.de, p.a).toLowerCase(), texte).toBe('korbek');
    }
    const p = passage('korbek', long)!;
    expect(p.dit.length).toBeLessThan(150);
    expect(p.dit).toMatch(/^… avant .* KORBEK .* après …$/);
    expect(passage('korbek', 'korbek arrive')!.dit).toBe('korbek arrive');
  });
});

describe('les mots que l’on donne', () => {
  it('trois lettres au moins, deux là où les mots ne s’écrivent pas avec des lettres', () => {
    expect([m.alerte.ajouter('ab'), m.alerte.ajouter(' ? '), m.alerte.ajouter('abc'), m.alerte.ajouter('猫'), m.alerte.ajouter('配信')]).toEqual(['court', 'court', undefined, 'court', undefined]);
    expect(m.alerte.mots).toEqual(['abc', '配信']);
  });
  it('ni deux fois le même, ni plus de cinq', () => {
    expect(m.alerte.ajouter('  Le   Duo du Soir ')).toBeUndefined();
    expect(m.alerte.mots).toEqual(['Le Duo du Soir']);
    expect(m.alerte.ajouter('le duo DU soir!')).toBe('deja');
    for (const x of ['un1', 'deux', 'trois', 'quatre']) expect(m.alerte.ajouter(x)).toBeUndefined();
    expect(m.alerte.ajouter('cinq')).toBe('plein');
    expect(lireStockage('tse:archives:mots')).toHaveLength(5);
  });
});

describe('l’écoute des nouvelles archives', () => {
  it('sans mot, rien n’est demandé', async () => {
    await attendre([carte('a', 1)], 20);
    expect(demandes).toEqual([]);
  });
  it('la plus récente d’abord, une à la fois, cinq secondes entre deux, et chacune une seule fois', async () => {
    dites.set(id('b'), ['bonjour', 'salut korbek']);
    m.alerte.ajouter('korbek');
    const l = [carte('a', 5), carte('b', 1), carte('c', 9)];
    await attendre(l, 1);
    expect(demandes).toEqual(['b']);
    await attendre(l, 4);
    expect(demandes).toEqual(['b']);
    await attendre(l, 30);
    expect(demandes).toEqual(['b', 'a', 'c']);
    expect(m.alerte.neuves.map((a) => [a.id, a.mot, a.t, a.dit, a.titre, a.chaine])).toEqual([[id('b'), 'korbek', 10, 'salut korbek', 'Vidéo b', 'La VOD']]);
    expect(m.alerte.de(id('b'))).toEqual(['korbek']);
  });
  it('pas celles de plus d’une semaine, ni celles d’une chaîne que l’on ne suit plus', async () => {
    m.alerte.ajouter('korbek');
    await attendre([carte('a', 24 * 7 + 1), carte('b', 24 * 7 - 1), carte('c', 2, 'selmie')], 20);
    expect(demandes).toEqual(['b']);
  });
  it('un onglet caché n’écoute pas, ni celui dont un autre tient le tour', async () => {
    m.alerte.ajouter('korbek');
    vi.stubGlobal('document', { hidden: true });
    await attendre([carte('a', 1)], 20);
    vi.stubGlobal('document', { hidden: false });
    verrou = 'pris';
    await attendre([carte('a', 1)], 20);
    expect(demandes).toEqual([]);
    verrou = 'libre';
    await attendre([carte('a', 1)], 6);
    expect(demandes).toEqual(['a']);
  });
  it('sans sous-titres, on revient une heure plus tard, puis de moins en moins, et l’alerte arrive quand même', async () => {
    m.alerte.ajouter('korbek');
    const a = carte('a', 1);
    await attendre([a], 20);
    expect(demandes).toEqual(['a']);
    expect(m.alerte.compte()).toEqual({ ecoutees: 0, attente: 1 });
    await attendre([a], 3500, 50);
    expect(demandes).toHaveLength(1);
    await attendre([a], 200, 10);
    expect(demandes).toHaveLength(2);
    // Sortie de la barre, elle est attendue quand même.
    dites.set(id('a'), ['salut korbek']);
    await attendre([], 2.9 * 3600, 60);
    expect(demandes).toHaveLength(2);
    await attendre([], 600, 60);
    expect(demandes).toHaveLength(3);
    expect(m.alerte.neuves.map((x) => x.titre)).toEqual(['Vidéo a']);
    expect(m.alerte.compte()).toEqual({ ecoutees: 1, attente: 0 });
  });
  it('on revient cinq fois, la dernière deux jours après la précédente, puis plus du tout', async () => {
    m.alerte.ajouter('korbek');
    await attendre([carte('a', 1)], (1 + 3 + 8 + 24 + 47) * 3600, 600);
    expect(demandes).toHaveLength(5);
    expect(m.alerte.compte()).toEqual({ ecoutees: 0, attente: 1 });
    await attendre([carte('a', 1)], 2 * 3600, 600);
    expect(demandes).toHaveLength(6);
    await attendre([carte('a', 1)], 2 * 24 * 3600, 600);
    expect(demandes).toHaveLength(6);
    expect(m.alerte.compte()).toEqual({ ecoutees: 0, attente: 0 });
  });
  it('YouTube muet : dix minutes de repos, et rien n’est compté ; une vidéo retirée, elle, attend son tour', async () => {
    // La même classe que celle du module, rechargé avant chaque test.
    const { YoutubeError } = await import('@/lib/youtube/errors');
    m.alerte.ajouter('korbek');
    dites.set(id('a'), new YoutubeError('blocked', ''));
    await attendre([carte('a', 1), carte('b', 2)], 590, 5);
    expect(demandes).toEqual(['a']);
    expect(m.alerte.compte()).toEqual({ ecoutees: 0, attente: 0 });
    dites.set(id('a'), new YoutubeError('missing', ''));
    dites.set(id('b'), ['rien']);
    await attendre([carte('a', 1), carte('b', 2)], 60, 5);
    expect(demandes).toEqual(['a', 'a', 'b']);
    expect(m.alerte.compte()).toEqual({ ecoutees: 1, attente: 1 });
  });
  it('un mot de plus se cherche aussi dans celles déjà écoutées, sans redire le premier', async () => {
    dites.set(id('a'), ['salut korbek et nyxolia']);
    m.alerte.ajouter('korbek');
    await attendre([carte('a', 1)], 10);
    m.alerte.voir();
    m.alerte.ajouter('nyxolia');
    await attendre([carte('a', 1)], 10);
    expect(m.alerte.liste.map((a) => [a.mot, a.vue ?? false])).toEqual([['nyxolia', false], ['korbek', true]]);
    expect(demandes).toEqual(['a', 'a']);
    // Retirée à la main, la première ne revient pas avec un troisième mot.
    m.alerte.oter(m.alerte.liste[1]!);
    m.alerte.ajouter('salut');
    await attendre([carte('a', 1)], 10);
    expect(m.alerte.liste.map((a) => a.mot).sort()).toEqual(['nyxolia', 'salut']);
  });
});

describe('les alertes', () => {
  const deux = async () => { dites.set(id('a'), ['korbek', 'nyxolia']); dites.set(id('b'), ['korbek']); m.alerte.ajouter('korbek'); m.alerte.ajouter('nyxolia'); await attendre([carte('a', 1), carte('b', 2)], 20); };
  it('vues toutes ensemble, ou celles d’une vidéo que l’on ouvre', async () => {
    await deux();
    expect(m.alerte.neuves).toHaveLength(3);
    m.alerte.voir(id('a'));
    expect(m.alerte.neuves.map((a) => a.id)).toEqual([id('b')]);
    m.alerte.voir();
    expect([m.alerte.neuves.length, m.alerte.liste.length]).toEqual([0, 3]);
    expect((await ouvrir()).alerte.neuves).toEqual([]);
  });
  it('retirées une à une ; un mot retiré emporte les siennes, et se recherche s’il revient', async () => {
    await deux();
    m.alerte.oter(m.alerte.liste.find((a) => a.id === id('a') && a.mot === 'korbek')!);
    expect(m.alerte.liste.map((a) => [a.id, a.mot])).toEqual([[id('a'), 'nyxolia'], [id('b'), 'korbek']]);
    m.alerte.oterMot('korbek');
    expect([m.alerte.mots, m.alerte.liste.map((a) => a.mot)]).toEqual([['nyxolia'], ['nyxolia']]);
    demandes.length = 0;
    await attendre([carte('a', 1), carte('b', 2)], 20);
    expect(demandes).toEqual([]);
    m.alerte.ajouter('korbek');
    await attendre([carte('a', 1), carte('b', 2)], 20);
    expect(demandes).toEqual(['a', 'b']);
    expect(m.alerte.liste).toHaveLength(3);
  });
  it('d’une chaîne que l’on ne suit plus, le badge se tait', async () => {
    await deux();
    suivies.delete('korbek');
    expect(m.alerte.neuves).toEqual([]);
  });
  it('chaque changement prévient, et un stockage abîmé n’affiche rien', async () => {
    const vu = vi.fn();
    m.alerte.quand(vu);
    await deux();
    expect(vu).toHaveBeenCalledTimes(4);
    m.alerte.voir();
    m.alerte.voir();
    expect(vu).toHaveBeenCalledTimes(5);
    stockage.setItem('tse:archives:mots', '[3,"ab",null,"korbek"]');
    stockage.setItem('tse:archives:alertes', JSON.stringify([null, { id: id('a') }, { ...m.alerte.liste[0], de: 'x' }, m.alerte.liste[0]]));
    stockage.setItem('tse:archives:ecoutes', '[]');
    const { alerte } = await ouvrir();
    expect([alerte.mots, alerte.liste.length, alerte.compte()]).toEqual([['korbek'], 1, { ecoutees: 0, attente: 0 }]);
  });
  it('la barre relit depuis un jour avant sa dernière lecture, jamais plus d’une semaine, et seulement s’il y a un mot', () => {
    expect(m.alerte.depuis(Date.now())).toBe(Infinity);
    m.alerte.ajouter('korbek');
    expect([m.alerte.depuis(undefined), m.alerte.depuis(Date.now() - 48 * H), m.alerte.depuis(0)].map((x) => (Date.now() - x) / H)).toEqual([24, 72, 168]);
  });
});
