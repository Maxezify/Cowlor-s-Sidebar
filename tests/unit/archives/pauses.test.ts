import { stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ouvrir = async () => { vi.resetModules(); return { ...await import('../../../archives/src/page/pauses.svelte'), ...await import('../../../archives/src/page/pilote.svelte'), cache: await import('@/lib/cache') }; };
type Lignes = [de: number, texte: string][];
const dit = (l: Lignes) => ({ starts: l.map(([s]) => s), texts: l.map(([, x]) => x) });
/** De quoi parler à chaque minute, pour que la musique reste rare. */
const bavarde = (n: number): Lignes => Array.from({ length: n }, (_, i) => [10_000 + i * 5, 'on continue']);

describe('où personne ne parle', () => {
  it('le silence commence bien après la dernière ligne, et s’arrête deux secondes avant la suivante', async () => {
    const { pausesDe } = await ouvrir();
    expect(pausesDe(dit([[0, 'bonsoir'], [100, 'me revoilà'], [103, 'on reprend']]))).toEqual([{ de: 18, a: 98 }]);
  });
  it('une ligne longue se dit plus longtemps : une demi-seconde par mot', async () => {
    const { pausesDe } = await ouvrir();
    const longue = Array.from({ length: 50 }, () => 'mot').join(' ');
    expect(pausesDe(dit([[0, longue], [100, 'suite']]))).toEqual([{ de: 27, a: 98 }]);
  });
  it('à moins de quinze secondes gagnées, on n’y touche pas', async () => {
    const { pausesDe } = await ouvrir();
    expect(pausesDe(dit([[0, 'bonsoir'], [34.9, 'suite']]))).toEqual([]);
    expect(pausesDe(dit([[0, 'bonsoir'], [35, 'suite']]))).toEqual([{ de: 18, a: 33 }]);
  });
  it('un écran d’attente, avant la première voix, se passe aussi', async () => {
    const { pausesDe } = await ouvrir();
    expect(pausesDe(dit([[240, 'bonsoir'], [243, 'ça va ?']]))).toEqual([{ de: 0, a: 238 }]);
    expect(pausesDe(dit([[16, 'bonsoir'], [20, 'ça va ?']]))).toEqual([]);
  });
  it('la musique n’est la voix de personne, dans toutes les langues où YouTube l’écrit', async () => {
    const { pausesDe } = await ouvrir();
    for (const m of ['[musique]', '[Musique]', '[Music]', '[Música]', '[Musik]', '[musica]', '[muzyka]', '[музыка]', '[音楽]', '[音乐]', '♪♪♪', '>> [musique] -'])
      expect(pausesDe(dit([[0, 'bonsoir'], [20, m], [60, m], [100, 'suite'], ...bavarde(30)]))[0], m).toEqual({ de: 18, a: 98 });
  });
  it('un rire, un cri, un mot masqué ou un seul souffle : quelqu’un est là', async () => {
    const { pausesDe } = await ouvrir();
    for (const m of ['[rires]', '[cri]', '[ __ ]', '[raclement de gorge]', '[applaudissements]', '[chant]', 'hm', '好', '♪ la la la ♪'])
      expect(pausesDe(dit([[0, 'bonsoir'], [30, m], [60, 'suite']])), m).toEqual([]);
  });
  it('une vidéo surtout musicale ne saute rien, et le dit ; sans sous-titres, il n’y a rien à sauter', async () => {
    const { pausesDe } = await ouvrir();
    const l: Lignes = [[0, 'bonsoir'], [300, 'suite'], ...bavarde(7)];
    expect(pausesDe(dit([...l, [20_000, '[musique]']]))).toBe('musique');
    expect(pausesDe(dit([...l, [20_000, 'fin']]))).toHaveLength(3);
    expect(pausesDe({ starts: [], texts: [] })).toEqual([]);
  });
});

describe('les sauter', () => {
  const ID = 'korbekVid01';
  let m: Awaited<ReturnType<typeof ouvrir>>;
  const allers: { time: number; dit?: string }[] = [];
  /** Deux pauses : de 18 à 98, et de 218 à 298. */
  const LIGNES: Lignes = [[0, 'bonsoir'], ...Array.from({ length: 21 }, (_, i): [number, string] => [100 + i * 5, 'on joue']), [300, 'voilà']];
  const poser = async () => {
    m = await ouvrir();
    allers.length = 0;
    m.pilote.commander = ((quoi: string, p: { time: number }) => { expect(quoi).toBe('play'); allers.push(p); }) as never;
    await m.cache.saveTranscript({ videoId: ID, lang: 'en', ...dit(LIGNES), fetchedAt: Date.now() });
  };
  const pret = (etat = 'pret') => vi.waitFor(() => expect(m.pauses.etat).toBe(etat));
  const lire = (de: number, a: number, pas = 0.5) => { for (let t = de; t <= a && !allers.length; t += pas) m.pauses.suivre(t); };

  beforeEach(async () => { stockage.clear(); await poser(); });

  it('éteint d’origine : rien n’est lu, rien n’est sauté', async () => {
    m.pauses.ouvrir(ID, false);
    lire(0, 120);
    expect([m.pauses.oui, m.pauses.etat, allers]).toEqual([false, 'rien', []]);
  });
  it('allumé, la lecture saute en arrivant dans la pause, le dit sur la vidéo, et le choix est gardé', async () => {
    m.pauses.ouvrir(ID, false);
    m.pauses.basculer();
    await pret();
    lire(0, 17.5);
    expect(allers).toEqual([]);
    lire(18, 40);
    expect(allers).toEqual([{ time: 98, dit: expect.stringMatching(/1\D*20/) }]);
    expect(m.pauses.passee).toEqual({ de: 18, a: 98 });
    expect(stockage.getItem('tse:archives:pauses')).toBe('oui');
    expect((await ouvrir()).pauses.oui).toBe(true);
    m.pauses.basculer();
    expect([stockage.getItem('tse:archives:pauses'), m.pauses.passee, (await ouvrir()).pauses.oui]).toEqual(['non', undefined, false]);
    allers.length = 0;
    lire(190, 290);
    expect(allers).toEqual([]);
  });
  it('« Revenir » rend la pause, qui ne se saute plus ; les autres, si', async () => {
    m.pauses.basculer();
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(0, 40);
    m.pauses.suivre(98.1);
    m.pauses.revenir();
    expect(allers.at(-1)).toEqual({ time: 18 });
    expect(m.pauses.passee).toBeUndefined();
    allers.length = 0;
    // Le lecteur retombe souvent un peu avant l'instant demandé.
    lire(17.6, 217);
    expect(allers).toEqual([]);
    lire(217.5, 230);
    expect(allers).toEqual([expect.objectContaining({ time: 298 })]);
  });
  it('reculer soi-même juste après un saut, c’est vouloir la voir ; aller se placer dans une pause aussi', async () => {
    m.pauses.basculer();
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(0, 40);
    m.pauses.suivre(98.1);
    m.pauses.suivre(98.6);
    m.pauses.suivre(88);
    allers.length = 0;
    expect(m.pauses.passee).toBeUndefined();
    lire(88.5, 150);
    m.pauses.suivre(250);
    lire(250.5, 400);
    expect(allers).toEqual([]);
    // Revenu bien avant, on la repasse comme la première fois ; celle que l'on a voulu voir, non.
    m.pauses.suivre(2);
    lire(2.5, 90);
    expect(allers).toEqual([]);
    lire(190, 240);
    expect(allers).toEqual([expect.objectContaining({ time: 298 })]);
  });
  it('un grand retour en arrière n’annule rien : la pause se repasse', async () => {
    m.pauses.basculer();
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(190, 240);
    m.pauses.suivre(298.1);
    allers.length = 0;
    m.pauses.suivre(150);
    expect(m.pauses.passee).toBeUndefined();
    lire(150.5, 240);
    expect(allers).toEqual([expect.objectContaining({ time: 298 })]);
  });
  it('allumé au milieu d’une pause, ou la vidéo rouverte dedans : on en sort ; à un instant choisi, on y reste', async () => {
    m.pauses.ouvrir(ID, true);
    m.pauses.suivre(50);
    m.pauses.basculer();
    await pret();
    m.pauses.suivre(50.5);
    expect(allers).toHaveLength(1);
    allers.length = 0;
    m.pauses.ouvrir(ID, true);
    await pret();
    lire(50, 97);
    expect(allers).toEqual([]);
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(50, 97);
    expect(allers).toHaveLength(1);
  });
  it('le message s’en va après une vingtaine de secondes', async () => {
    m.pauses.basculer();
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(0, 40);
    for (let t = 98; t <= 118; t += 0.5) m.pauses.suivre(t);
    expect(m.pauses.passee).toBeDefined();
    m.pauses.suivre(118.5);
    expect(m.pauses.passee).toBeUndefined();
  });
  it('une autre vidéo repart de rien', async () => {
    m.pauses.basculer();
    m.pauses.ouvrir(ID, false);
    await pret();
    lire(0, 40);
    m.pauses.revenir();
    m.pauses.ouvrir('korbekVid02', false);
    expect([m.pauses.etat, m.pauses.liste, m.pauses.passee]).toEqual(['lit', [], undefined]);
    m.pauses.ouvrir(ID, false);
    await pret();
    allers.length = 0;
    lire(0, 40);
    expect(allers).toHaveLength(1);
    // Partie pendant la lecture : la réponse qui arrive ensuite n'est plus pour elle.
    m.pauses.ouvrir(ID, false);
    m.pauses.fermer();
    await new Promise((r) => setTimeout(r, 60));
    expect([m.pauses.etat, m.pauses.liste]).toEqual(['rien', []]);
  });
  it('sans sous-titres, ou surtout de la musique : c’est dit, et rien ne saute', async () => {
    await m.cache.saveTranscript({ videoId: 'muette00001', lang: 'en', starts: [], texts: [], fetchedAt: Date.now() });
    await m.cache.saveTranscript({ videoId: 'musique0001', lang: 'en', ...dit([[0, 'bonsoir'], [20, '♪'], [100, 'suite']]), fetchedAt: Date.now() });
    m.pauses.basculer();
    m.pauses.ouvrir('muette00001', false);
    await pret('muette');
    m.pauses.ouvrir('musique0001', false);
    await pret('musique');
    lire(0, 99);
    expect(allers).toEqual([]);
  });
});
