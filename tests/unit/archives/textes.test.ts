import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { langueDe } from '../../../archives/src/langues/i18n.svelte';
import { ageDit, avancee, combien, ilYA, ilYACourt, jourDe, jourDit, nomListe, parJour } from '../../../archives/src/page/textes';
import { decoder, noterBouton, streamers, suit, suivies } from '../../../archives/src/page/twitch';

const MIN = 60_000, H = 3_600_000, J = 86_400_000;
const MAINTENANT = new Date(2026, 11, 31, 15, 0).getTime();
beforeEach(() => { vi.useFakeTimers({ now: MAINTENANT, toFake: ['Date'] }); stockage.clear(); });
afterEach(() => { vi.useRealTimers(); });

describe('les dates', () => {
  it.each([[30_000, 'il y a 1 minute'], [12 * MIN, 'il y a 12 minutes'], [5 * H, 'il y a 5 heures'], [3 * J, 'il y a 3 jours'], [70 * J, 'il y a 2 mois'], [800 * J, 'il y a 2 ans'], [-5 * MIN, 'il y a 1 minute']])(
    '%d ms : « %s »', (age, dit) => expect(ilYA(MAINTENANT - age, 'fr')).toBe(dit));

  it('sont courtes dans la barre, sans point', () => {
    // L'espace qu'elle met avant « min » est insécable.
    expect(ilYACourt(MAINTENANT - 12 * MIN, 'fr')).toMatch(/^il y a 12\smin$/);
    expect(ilYACourt(MAINTENANT - 5 * H, 'en')).toBe('5 hr ago');
  });

  it('se redisent dans la langue de la page', () => {
    expect(ageDit('Streamed 2 weeks ago', 'fr')).toBe('il y a 2 semaines');
    expect(ageDit('il y a 3 ans', 'en')).toBe('3 years ago');
    expect(ageDit('Diffusé il y a 5 mois', 'es')).toBe('hace 5 meses');
    expect(ageDit('en direct', 'fr')).toBe('en direct');
  });

  it.each([
    ['Mise à jour aujourd’hui', [2026, 11, 31]], ['Updated today', [2026, 11, 31]], ['Mise à jour hier', [2026, 11, 30]], ['Updated 3 days ago', [2026, 11, 28]],
    ['Dernière modification le 12 déc. 2026', [2026, 11, 12]], ['Dernière modification le 1er août 2025', [2025, 7, 1]], ['Last updated on Feb 7, 2024', [2024, 1, 7]],
  ])('« %s » est un jour', (maj, [a, m, j]) => expect(jourDe(maj)).toBe(new Date(a!, m!, j).getTime()));

  it('un jour illisible n’en est pas un', () => {
    expect(jourDe(undefined)).toBeUndefined();
    expect(jourDe('124 vues')).toBeUndefined();
  });

  it('le jour se dit sans inventer l’heure', () => {
    const jour = (n: number) => new Date(2026, 11, 31 - n).getTime();
    expect([0, 1, 3, 45].map((n) => parJour(jour(n), 'fr'))).toEqual(['aujourd’hui', 'hier', 'il y a 3 jours', 'il y a 1 mois']);
  });
});

describe('les comptes', () => {
  const videos = (n: number) => Array.from({ length: n });

  it('disent le total de YouTube, ou « plus de » tant qu’il ne l’a pas donné', () => {
    expect(combien({ nombre: 1964, videos: videos(100), suite: 'x' }, 'fr')).toMatch(/^1\s964 vidéos$/);
    expect(combien({ videos: videos(100), suite: 'x' }, 'fr')).toBe('plus de 100 vidéos');
    expect(combien({ videos: videos(1) }, 'fr')).toBe('1 vidéo');
  });

  it('les vidéos vues ne se comptent que sur une playlist entièrement connue', () => {
    expect(avancee({ videos: videos(24) }, 21)).toMatch(/21\/24/);
    expect(avancee({ videos: videos(24) }, 0)).toBe('');
    expect(avancee({ videos: videos(100), suite: 'x' }, 21)).toBe('');
    expect(avancee({ videos: videos(1000), encore: 'x' }, 21)).toBe('');
  });

  it('les listes que YouTube tient lui-même ont un nom à elles', () => {
    const noms = ['UULVx', 'UUx', 'UULFx', 'PLx'].map((id) => nomListe({ id, titre: 'VOD' }));
    expect(noms[3]).toBe('VOD');
    expect(noms[1]).toBe(noms[2]);
    expect(new Set(noms).size).toBe(3);
  });
});

it.each([['fr-FR', 'fr'], ['es', 'es'], ['es-MX', 'es_419'], ['pt-BR', 'pt_BR'], ['pt-PT', 'pt_PT'], ['zh-CN', 'zh_CN'], ['zh-TW', undefined], ['ko', undefined], ['', undefined]])(
  'la page en « %s » : %s', (code, l) => expect(langueDe(code)).toBe(l));

describe('les chaînes suivies', () => {
  it('viennent du relevé de l’extension et du bouton « Suivre », la plus récente d’abord', () => {
    autreOnglet('tse:roster', { korbek: MAINTENANT - J, selmie: MAINTENANT - H, 'pas valide !': MAINTENANT });
    expect(suivies()).toEqual(['selmie', 'korbek']);
    noterBouton('ostrovik', true);
    expect(suivies()).toEqual(['ostrovik', 'selmie', 'korbek']);
    noterBouton('selmie', false);
    expect(suit('selmie')).toBe(false);
    expect(suivies()).toEqual(['ostrovik', 'korbek']);
    // Suivie de nouveau depuis : le relevé, plus récent, l'emporte sur le bouton.
    autreOnglet('tse:roster', { selmie: MAINTENANT + 1 });
    expect(suit('selmie')).toBe(true);
  });

  it('une chaîne jamais suivie ne l’est pas, et le bouton ne s’écrit que s’il apprend quelque chose', () => {
    expect(suit('tovarno')).toBe(false);
    noterBouton('tovarno', false);
    expect(lireStockage('tse:archives:boutons')).toBeNull();
  });
});

describe('les fiches Twitch', () => {
  const fiche = (login: string, o: object = {}) => ({ login, displayName: login, profileImageURL: null, description: null, followers: null, roles: null, channel: null, panels: null, ...o });
  /** Un Twitch inventé. Rend les chaînes demandées, paquet par paquet. */
  const twitch = (repondre: (l: string[]) => unknown) => {
    const lots: string[][] = [];
    vi.stubGlobal('fetch', async (_: string, r: { body: string; credentials: string }) => {
      expect(r.credentials).toBe('omit');
      const { l } = JSON.parse(r.body).variables;
      lots.push(l);
      return { ok: true, status: 200, json: async () => repondre(l) };
    });
    return lots;
  };

  it('se demandent par cinq au plus : au-delà, Twitch tait les panneaux', async () => {
    const lots = twitch((l) => ({ data: { users: l.map((x) => fiche(x)) } }));
    const noms = Array.from({ length: 12 }, (_, i) => `chaine_${i}`);
    expect((await streamers([...noms, noms[0]!, 'Pas Valide'])).size).toBe(12);
    expect(lots.map((l) => l.length).toSorted()).toEqual([2, 5, 5]);
    // Gardées : rien n'est redemandé.
    await streamers(noms);
    expect(lots).toHaveLength(3);
  });

  it('réunissent les liens YouTube des réseaux, des panneaux et de la description, une seule fois chacun', async () => {
    twitch(() => ({ data: { users: [fiche('liens_a', {
      channel: { socialMedias: [{ name: 'youtube', title: 'YouTube', url: 'https://www.youtube.com/@Korbek' }, { name: 'x', title: 'X', url: 'https://exemple.fr/korbek' }] },
      panels: [null, { title: 'Mes VOD', linkURL: 'https://youtube.com/@KorbekReplay/' }, { description: 'Tout est sur https://www.youtube.com/@korbek/.' }],
      description: 'Aussi : https://youtu.be/abcdefghijk, et voilà',
    })] } }));
    const s = (await streamers(['liens_a'])).get('liens_a')!;
    expect(s.liens.map((l) => [l.url, l.vod])).toEqual([['https://www.youtube.com/@Korbek', false], ['https://youtube.com/@KorbekReplay/', true], ['https://youtu.be/abcdefghijk', false]]);
  });

  it('une chaîne que Twitch n’a pas su rendre est dite perdue, pas absente', async () => {
    twitch((l) => ({ data: { users: [fiche(l[0]!), null] }, errors: [{ message: 'service timeout' }] }));
    const perdues = new Set<string>();
    expect([...(await streamers(['partielle_a', 'partielle_b'], perdues)).keys()]).toEqual(['partielle_a']);
    expect([...perdues]).toEqual(['partielle_b']);
  });

  it('une adresse mal encodée ne fait pas perdre la réponse', () => {
    expect(decoder('Andr%E9')).toBe('Andr%E9');
    expect(decoder('Andr%C3%A9')).toBe('André');
  });
});

describe('le jour d’un live', () => {
  it('« 1er janvier », comme on l’écrit en français ; ailleurs, et les autres jours, comme le navigateur', () => {
    const le = (j: number) => new Date(2027, 0, j, 12).getTime();
    expect([1, 2, 11, 21, 31].map((j) => jourDit(le(j), 'fr'))).toEqual(['1er janvier', '2 janvier', '11 janvier', '21 janvier', '31 janvier']);
    expect(jourDit(le(1), 'es')).toBe('1 de enero');
  });
});
