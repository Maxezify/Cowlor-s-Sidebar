import { stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Nouvelle, Questions } from '../../../archives/src/contrat';
import type { Fiche } from '../../../archives/src/page/fiches';
import type { Ancienne, Rayon } from '../../../archives/src/page/fonds.svelte';
import type { Transcript } from '../../../archives/repere/lib/types';

const JOUR = 86_400_000, MAINTENANT = Date.now(), LE = MAINTENANT - 40 * JOUR;
/** Ce que YouTube sait, et ce qu'on lui a demandé. */
const PAROLES: Record<string, string[] | 'missing' | 'blocked'> = {}, lues: string[] = [];
let pendant: (id: string) => void = () => {};
let JOURS: Record<string, string> = {}, RAYONS: Record<string, Rayon> = {};
const echec = async (kind: 'missing' | 'blocked') => { throw new (await import('../../../archives/repere/lib/youtube/errors')).YoutubeError(kind, 'non'); };
vi.mock('../../../archives/src/page/paroles', () => ({ paroles: async (id: string) => {
  lues.push(id);
  pendant(id);
  const l = PAROLES[id] ?? [];
  if (typeof l === 'string') return echec(l);
  return { videoId: id, lang: 'fr', starts: l.map((_, i) => i * 3), texts: l } as unknown as Transcript;
} }));
const ponts: { cadre: unknown; dire: (n: Nouvelle) => void; demandes: [string, unknown][]; ferme: boolean }[] = [];
vi.mock('../../../archives/src/page/pont', () => ({
  youtube: async (m: string, p: { video: string }) => { if (m !== 'jour') throw new Error(m); return { texte: JOURS[p.video] ?? '' }; },
  Pont: class {
    pret = true;
    private readonly p: (typeof ponts)[number];
    constructor(cadre: unknown, dire: (n: Nouvelle) => void, pret: () => void) { ponts.push(this.p = { cadre, dire, demandes: [], ferme: false }); queueMicrotask(pret); }
    async demander<M extends keyof Questions>(m: M, x: Questions[M][0]) { this.p.demandes.push([m, x]); }
    fermer() { this.p.ferme = true; }
  },
}));
vi.mock('../../../archives/src/page/twitch', () => ({
  streamers: async (l: string[]) => new Map(l.filter((x) => x !== 'inconnu').map((login) => [login, { login, nom: login[0]!.toUpperCase() + login.slice(1), avatar: '', liens: [] }])),
  suivies: () => Object.keys(JSON.parse(stockage.getItem('tse:roster') ?? '{}')), suit: () => true, listeVod: () => false,
}));
vi.mock('../../../archives/src/page/fonds.svelte', async (vrai) => ({ ...await vrai<object>(), fonds: { rayons: [] as Rayon[] }, rayonJusqua: async (s: { login: string }) => RAYONS[s.login] }));

const ouvrir = async () => { vi.resetModules(); return { ...await import('../../../archives/src/page/double.svelte'), ...await import('../../../archives/src/page/pilote.svelte'), fonds: (await import('../../../archives/src/page/fonds.svelte')).fonds as unknown as { rayons: Rayon[] } }; };
let m = await ouvrir();
beforeEach(async () => {
  stockage.clear();
  stockage.setItem('tse:roster', JSON.stringify({ korbek: 1, lunafjord: 2, tovarno: 3, nyxolia: 4, selmie: 5 }));
  for (const k of Object.keys(PAROLES)) delete PAROLES[k];
  lues.length = ponts.length = 0;
  JOURS = {}; RAYONS = {}; pendant = () => {};
  m = await ouvrir();
});

const fiche = (plus: Partial<Fiche> = {}): Fiche & { le: number } => ({ id: 'korbekVid01', titre: 'Granite Siege ft. LunaFjord', duree: 3600, le: LE, login: 'korbek', nom: 'Korbek', avatar: '', chaine: 'Korbek VOD', ...plus }) as Fiche & { le: number };
const video = (id: string, jours: number, plus: Partial<Ancienne> = {}): Ancienne => ({ id, titre: id, duree: 3600, vers: LE + jours * JOUR, entre: [LE + jours * JOUR, LE + jours * JOUR], ...plus }) as Ancienne;
const rayon = (login: string, ...videos: Ancienne[]): Rayon => ({ login, streamer: { login, nom: login }, source: {}, chaine: `${login} VOD`, suites: [{ id: 'PLliste00000001', liste: 'PLliste00000001', videos, reste: false }] }) as unknown as Rayon;
/** Une conversation : des mots que rien d'autre ne dit. */
const scene = (graine: string, n = 120): string[] => Array.from({ length: n }, (_, i) => Array.from({ length: 6 }, (_, k) => `${graine}${(i * 6 + k).toString(36)}x`).join(' '));

describe('avec qui', () => {
  it('les chaînes suivies que le titre nomme, jamais celle qui publie, trois au plus', () => {
    expect(m.partenaires(fiche())).toEqual(['lunafjord']);
    expect(m.partenaires(fiche({ titre: 'Seul avec le vent' }))).toEqual([]);
    expect(m.partenaires(fiche({ titre: 'Soirée avec @Korbek, @LunaFjord, @Tovarno, @Nyxolia et @Selmie' }))).toEqual(['lunafjord', 'tovarno', 'nyxolia']);
  });
  it('et celles dont un titre de ces jours-là nomme celle-ci, une seule fois chacune', () => {
    m.fonds.rayons = [rayon('korbek', video('a', 0, { titre: 'Avec Korbek' })), rayon('tovarno', video('b', 5, { titre: 'Brume avec Korbek' })), rayon('lunafjord', video('c', 1, { titre: 'ft. Korbek' })),
      rayon('nyxolia', video('d', 15, { titre: 'ft. Korbek' })), rayon('selmie', video('e', 0, { titre: 'ft. Korbek', entre: [LE - 15 * JOUR, LE + 15 * JOUR] }))];
    expect(m.partenaires(fiche())).toEqual(['lunafjord', 'tovarno']);
  });
  it('sans sa date ou sa durée, aucune : on ne saurait pas chercher', () => {
    expect(m.partenaires(fiche({ le: undefined }))).toEqual([]);
    expect(m.partenaires(fiche({ duree: undefined }))).toEqual([]);
  });
});

describe('laquelle de ses vidéos', () => {
  const ids = (...l: Ancienne[]) => m.candidates(fiche(), rayon('lunafjord', ...l)).map((c) => c.video.id);
  it('celle qui nous nomme, puis celle du même jeu, puis la plus proche en date', () => {
    expect(ids(video('loin', 9), video('jeu', 8, { titre: 'Granite Siege #4' }), video('nomme', 7, { titre: 'Chez @Korbek' }), video('pres', 1))).toEqual(['nomme', 'jeu', 'pres', 'loin']);
  });
  it('ni à plus de deux semaines, ni plus courte que dix minutes, ni plus de cinq', () => {
    expect(ids(video('avant', -14), video('dedans', -13), video('apres', 14), video('courte', 0, { duree: 599 }), video('juste', 0, { duree: 600 }))).toEqual(['juste', 'dedans']);
    expect(ids(...[1, 2, 3, 4, 5, 6].map((j) => video(`v${j}`, j)))).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
  });
  it('une date floue s’élargit de ce qu’elle couvre, sans dépasser deux semaines de plus', () => {
    const floue = (j: number, d: number) => video(`f${j}`, j, { entre: [LE + (j - d) * JOUR, LE + (j + d) * JOUR] });
    expect(ids(floue(20, 7), floue(22, 7), floue(27, 180), floue(29, 180))).toEqual(['f20', 'f27']);
  });
  it('et l’on sait de quelle playlist elle sort', () => {
    expect(m.candidates(fiche(), rayon('lunafjord', video('a', 0)))[0]!.liste).toBe('PLliste00000001');
  });
});

describe('la chercher', () => {
  const ICI = scene('ici'), AUTRE = [...scene('avant', 20), ...ICI];
  const chercher = async (f = fiche(), chez = 'lunafjord') => { await m.double.chercher(f, chez); return m.double.etat; };
  it('la trouve par ce qui s’y dit, et l’ouvre au même moment, muette', async () => {
    PAROLES.korbekVid01 = ICI; PAROLES.lunaVideo01 = scene('rien'); PAROLES.lunaVideo02 = AUTRE;
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0), video('lunaVideo02', 1), video('lunaVideo03', 2));
    m.pilote.temps = 100;
    expect(await chercher()).toBe('ouvert');
    expect(lues).toEqual(['korbekVid01', 'lunaVideo01', 'lunaVideo02']);
    expect([m.double.autre?.id, m.double.autre?.nom, m.double.autre?.chaine, m.double.avec?.nom, m.double.dehors]).toEqual(['lunaVideo02', 'Lunafjord', 'lunafjord VOD', 'Lunafjord', false]);
    const u = new URL(m.double.adresse);
    expect([u.origin + u.pathname, u.searchParams.get('mute'), u.searchParams.get('start'), u.searchParams.get('autoplay')]).toEqual(['https://www.youtube.com/embed/lunaVideo02', '1', '160', '0']);
  });
  it('sa vraie date d’abord : « il y a un an » ne dit pas où chercher', async () => {
    PAROLES.korbekVid09 = PAROLES.lunaVideo01 = ICI;
    JOURS.korbekVid09 = '4 janv. 2025';
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo02', 0), video('lunaVideo01', 0, { vers: new Date(2025, 0, 6).getTime() }));
    expect(await chercher(fiche({ id: 'korbekVid09' }))).toBe('ouvert');
    expect(lues).toEqual(['korbekVid09', 'lunaVideo01']);
  });
  it('rien de commun, ou moins de deux minutes : on le dit, et rien ne s’ouvre', async () => {
    PAROLES.korbekVid01 = ICI; PAROLES.lunaVideo01 = scene('rien');
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0));
    expect([await chercher(), m.double.adresse, m.double.autre]).toEqual(['absent', '', undefined]);
    PAROLES.lunaVideo01 = ICI;
    expect(await chercher(fiche({ id: 'korbekVid02', duree: 110 }))).toBe('muette');
    PAROLES.korbekVid02 = ICI;
    expect(await chercher(fiche({ id: 'korbekVid02', duree: 110 }))).toBe('muette');
    PAROLES.korbekVid03 = ICI; PAROLES.korbekVid04 = ICI;
    expect(await chercher(fiche({ id: 'korbekVid03', duree: 110 }))).toBe('absent');
    expect(await chercher(fiche({ id: 'korbekVid04', duree: 130 }))).toBe('ouvert');
  });
  it('sans sous-titres ici, sans archives là-bas, ou sans chaîne', async () => {
    expect(await chercher()).toBe('muette');
    PAROLES.korbekVid02 = ICI;
    expect(await chercher(fiche({ id: 'korbekVid02' }))).toBe('absent');
    expect(await chercher(fiche({ id: 'korbekVid02' }), 'inconnu')).toBe('absent');
  });
  it('une vidéo retirée n’arrête pas la recherche ; un YouTube qui refuse, si, et l’on peut réessayer', async () => {
    PAROLES.korbekVid01 = PAROLES.lunaVideo02 = ICI; PAROLES.lunaVideo01 = 'missing';
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0), video('lunaVideo02', 1));
    expect(await chercher()).toBe('ouvert');
    PAROLES.korbekVid02 = ICI; PAROLES.lunaVideo01 = 'blocked';
    expect(await chercher(fiche({ id: 'korbekVid02' }))).toBe('blocked');
    PAROLES.lunaVideo01 = ICI;
    expect(await chercher(fiche({ id: 'korbekVid02' }))).toBe('ouvert');
  });
  it('une paire déjà cherchée ne l’est plus, trouvée ou non', async () => {
    PAROLES.korbekVid01 = PAROLES.lunaVideo01 = ICI;
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0)); RAYONS.tovarno = rayon('tovarno', video('tovaVideo01', 0));
    await chercher(); await chercher(fiche(), 'tovarno');
    lues.length = 0;
    expect([await chercher(), await chercher(fiche(), 'tovarno')]).toEqual(['ouvert', 'absent']);
    expect(lues).toEqual([]);
  });
  it('refermée pendant la recherche, elle ne s’ouvre pas', async () => {
    PAROLES.korbekVid01 = PAROLES.lunaVideo01 = ICI;
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0));
    const p = m.double.chercher(fiche(), 'lunafjord');
    m.double.fermer();
    await p;
    expect([m.double.etat, m.double.adresse]).toEqual(['rien', '']);
    // Même au tout dernier pas, sur la bonne.
    pendant = (id) => { if (id === 'lunaVideo01') m.double.fermer(); };
    await m.double.chercher(fiche(), 'lunafjord');
    expect([m.double.etat, m.double.adresse]).toEqual(['rien', '']);
  });
});

describe('les deux ensemble', () => {
  const ICI = scene('ici');
  const regles: [string, unknown][] = [];
  const un = () => ponts[0]!, deux = () => ponts[1]!;
  const etat = (e: Omit<Extract<Nouvelle, { event: 'etat' }>, 'event'>) => un().dire({ event: 'etat', ...e });
  beforeEach(async () => {
    regles.length = 0;
    PAROLES.korbekVid01 = [...scene('avant', 20), ...ICI]; PAROLES.lunaVideo01 = ICI;
    RAYONS.lunafjord = rayon('lunafjord', video('lunaVideo01', 0, { duree: 1000 }));
    m.pilote.tenir({} as HTMLIFrameElement);
    await m.double.chercher(fiche(), 'lunafjord');
    m.double.tenir({} as HTMLIFrameElement);
    await Promise.resolve();
    un().demandes.length = deux().demandes.length = 0;
  });
  it('le premier raconte dès qu’on cherche ; s’il se recharge, il reprend, et se tait encore si l’on écoute l’autre', async () => {
    m.double.fermer();
    await m.double.chercher(fiche(), 'lunafjord');
    expect(un().demandes).toEqual([['raconter', undefined]]);
    un().demandes.length = 0;
    m.double.ecouter(true);
    un().demandes.length = 0;
    m.pilote.tenir({} as HTMLIFrameElement);
    await Promise.resolve();
    expect(ponts.at(-1)!.demandes).toEqual([['raconter', undefined], ['son', { muet: true }]]);
  });
  it('la seconde suit : son instant, la pause et la vitesse', () => {
    etat({ time: 100, marche: true, vitesse: 1.5 });
    etat({ time: 110, marche: false, vitesse: 1 });
    expect(deux().demandes).toEqual([['suivre', { time: 40, marche: true, vitesse: 1.5 }], ['suivre', { time: 50, marche: false, vitesse: 1 }]]);
    expect(m.double.dehors).toBe(false);
  });
  it('pendant une publicité dans la première, la seconde attend où elle est, et l’on ne dit pas qu’elle n’a pas ce passage', () => {
    etat({ time: 100, marche: true, vitesse: 1 });
    etat({ marche: false });
    expect(deux().demandes.at(-1)).toEqual(['suivre', { time: undefined, marche: false, vitesse: 1 }]);
    expect(m.double.dehors).toBe(false);
  });
  it('avant son début, ou après sa fin, elle attend et on le dit ; puis elle revient', () => {
    etat({ time: 30, marche: true, vitesse: 1 });
    expect([deux().demandes.at(-1), m.double.dehors]).toEqual([['suivre', { time: undefined, marche: false, vitesse: 1 }], true]);
    etat({ time: 200, marche: true, vitesse: 1 });
    expect([deux().demandes.at(-1), m.double.dehors]).toEqual([['suivre', { time: 140, marche: true, vitesse: 1 }], false]);
  });
  it('une pause à la main dans la seconde vaut pour la première', () => {
    deux().dire({ event: 'geste', marche: false });
    expect(un().demandes).toEqual([['marcher', { marche: false }]]);
  });
  it('un seul son à la fois, rendu à la première quand l’autre s’en va', () => {
    m.double.ecouter(true);
    expect([un().demandes, deux().demandes, m.double.la]).toEqual([[['son', { muet: true }]], [['son', { muet: false }]], true]);
    m.double.ecouter(false);
    expect([un().demandes.at(-1), deux().demandes.at(-1), m.double.la]).toEqual([['son', { muet: false }], ['son', { muet: true }], false]);
    m.double.ecouter(true);
    m.double.fermer();
    expect([un().demandes.at(-1), m.double.la, m.double.adresse, m.pilote.second]).toEqual([['son', { muet: false }], false, '', undefined]);
    un().demandes.length = 0;
    m.double.fermer();
    expect(un().demandes).toEqual([]);
  });
  it('YouTube refuse de la lire ici : on le dit, jusqu’à ce qu’elle avance', () => {
    deux().dire({ event: 'refus' });
    expect(m.double.refus).toBe(true);
    deux().dire({ event: 'time', time: 3 });
    expect(m.double.refus).toBe(false);
  });
  it('la première tourne déjà : la seconde part d’elle-même', async () => {
    etat({ time: 100, marche: true, vitesse: 1 });
    m.double.fermer();
    const p = m.double.chercher(fiche(), 'lunafjord');
    etat({ time: 100, marche: true, vitesse: 1 });
    await p;
    expect(new URL(m.double.adresse).searchParams.get('autoplay')).toBe('1');
  });
});
