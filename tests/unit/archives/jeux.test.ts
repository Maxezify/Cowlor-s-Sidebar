import '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Rayon } from '../../../archives/src/page/fonds.svelte';

/** Ce que Twitch sait, par nom demandé. */
const CATEGORIES: Record<string, object> = {
  'Hollow Drift': { id: '11', name: 'Hollow Drift', followersCount: 300 },
  'GRANITE SIEGE': { id: '12', name: 'Granite Siege', followersCount: 90_000 },
  Lune: { id: '13', name: 'Lune', followersCount: 1_200 },
  Marteau: { id: '14', name: 'Marteau', followersCount: 64_000 },
  'Parlons peu': { id: '15', name: 'Parlons peu', followersCount: 9_000_000, tags: [{ tagName: 'IRL' }] },
  'Star Cuisine': { id: '16', name: 'La Grande Danse', followersCount: 58 },
  Cailloux: { id: '17', name: 'Cailloux', followersCount: 3_000_000 },
  Rétro: { id: '27284', name: 'Rétro', followersCount: 900_000 },
};
const demandes: { query: string; variables: Record<string, unknown> }[][] = [];
let panne = false;
vi.mock('../../../archives/src/page/twitch', () => ({
  gql: async (l: (typeof demandes)[number]) => {
    demandes.push(l);
    if (panne) throw new Error('Twitch : 503');
    return l.map(({ query, variables }) => (query.includes('users')
      ? { users: (variables.l as string[]).map((login) => ({ login, videos: { edges: login === 'korbek' ? [{ node: { game: { id: '13' } } }, { node: { game: null } }] : [] } })) }
      : Object.fromEntries(Object.entries(variables).map(([k, nom]) => { const c = CATEGORIES[String(nom)]; return [k, c ? { displayName: (c as { name: string }).name, boxArtURL: 'https://static-cdn.jtvnw.net/ttv-boxart/1-144x192.jpg', tags: [], ...c } : null]; }))));
  },
}));
vi.mock('../../../archives/src/page/fonds.svelte', () => ({
  tirees: (r: Rayon) => r.suites.flatMap((s) => s.videos.map((video) => ({ rayon: r, video }))),
  parDate: (a: { video: { vers: number } }, b: { video: { vers: number } }) => b.video.vers - a.video.vers,
}));
const { oublier } = await import('../../../archives/src/page/memoire');
const { aDemander, apprendre, jouesSurTwitch, ludotheque, oublierJeux, rangees } = await import('../../../archives/src/page/jeux');
const rayon = (login: string, ...titres: string[]) => ({ login, suites: [{ videos: titres.map((titre, i) => ({ id: `${login}${i}`, titre, vers: 1000 - i })) }] }) as unknown as Rayon;
const apprendreTout = () => apprendre(new Map(Object.keys(CATEGORIES).map((k) => [k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), k])));

beforeEach(async () => { demandes.length = 0; panne = false; await oublier(); oublierJeux(); });

describe('ce que l’on demande à Twitch', () => {
  it('les seuls morceaux qui reviennent dans deux titres', () =>
    expect([...aDemander(['Le retour - Hollow Drift', 'HOLLOW DRIFT #2', 'Un soir - Granite Siege'])]).toEqual([['hollow drift', 'Hollow Drift']]));

  it('quinze noms par demande, dix demandes par envoi, et chacun une seule fois', async () => {
    const noms = new Map(Array.from({ length: 200 }, (_, i) => [`jeu ${i}`, `Jeu ${i}`]));
    await apprendre(noms);
    expect(demandes.map((l) => l.length)).toEqual([10, 4]);
    expect(demandes.flat().every((d) => Object.keys(d.variables).length <= 15)).toBe(true);
    await apprendre(noms);
    expect(demandes).toHaveLength(2);
  });

  it('une panne n’apprend rien : les noms seront redemandés', async () => {
    panne = true;
    await expect(apprendreTout()).rejects.toThrow('503');
    panne = false;
    await apprendreTout();
    expect(demandes).toHaveLength(2);
    expect((await ludotheque()).de('Hollow Drift')?.id).toBe('11');
  });
});

describe('le jeu d’un titre', () => {
  it.each([
    ['un nom de deux mots, même peu suivi', 'Le retour - Hollow Drift', '11'],
    ['sans majuscules ni signes', 'granite  siege® // la nuit', '12'],
    ['un seul mot, très suivi', 'Marteau | la finale', '14'],
    ['au milieu d’une phrase, s’il est long', 'ON RETOURNE SUR HOLLOW DRIFT CE SOIR', '11'],
    ['au milieu d’une phrase, un seul mot s’il est célèbre', 'une soirée cailloux entre amis', '17'],
    ['le plus suivi, quand il y en a deux', 'Hollow Drift - Granite Siege', '12'],
  ])('%s', async (_, titre, id) => { await apprendreTout(); expect((await ludotheque()).de(titre)?.id).toBe(id); });

  it.each([
    ['un mot ordinaire, peu suivi', 'Lune - la suite'],
    ['un mot très suivi, mais perdu dans une phrase', 'un coup de marteau dans la porte'],
    ['une catégorie qui n’est pas un jeu', 'Parlons peu - le débat'],
    ['une autre, que Twitch n’étiquette pas', 'Rétro - la soirée'],
    ['un surnom que Twitch rapproche d’autre chose', 'RÉACTION : Star Cuisine - Saison 9'],
  ])('aucun : %s', async (_, titre) => { await apprendreTout(); expect((await ludotheque()).de(titre)).toBeUndefined(); });

  it('…mais ce mot ordinaire compte pour une chaîne qui y a joué sur Twitch', async () => {
    await apprendreTout();
    const joues = await jouesSurTwitch(['korbek', 'nyxolia']), l = await ludotheque();
    expect([l.de('Lune - la suite', joues.korbek![1])?.id, l.de('Lune - la suite', joues.nyxolia![1])]).toEqual(['13', undefined]);
    // Le même jour, rien n'est redemandé.
    const avant = demandes.length;
    await jouesSurTwitch(['korbek', 'nyxolia']);
    expect(demandes).toHaveLength(avant);
  });
});

it('une rangée par jeu, toutes chaînes confondues : la vidéo la plus récente d’abord, et le jeu de la plus récente en tête', async () => {
  await apprendreTout();
  const l = rangees([rayon('korbek', 'Granite Siege #2', 'Lune - la fin', 'Bavardages', 'Hollow Drift'), rayon('nyxolia', 'Hollow Drift', 'Lune', 'Granite Siege #9')], await ludotheque(), await jouesSurTwitch(['korbek', 'nyxolia']));
  expect(l.map((r) => [r.jeu.nom, r.chaines, r.cartes.map((c) => c.video.id)])).toEqual([['Granite Siege', 2, ['korbek0', 'nyxolia2']], ['Hollow Drift', 2, ['nyxolia0', 'korbek3']], ['Lune', 1, ['korbek1']]]);
});
