import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Fiche } from '../../../archives/src/page/fiches';

const CLE = 'tse:archives:reprises', MIDI = new Date(2026, 5, 15, 12).getTime();
const f = (id: string, plus: Partial<Fiche> = {}): Fiche => ({ id: id.padEnd(11, '0'), titre: `Vidéo ${id}`, duree: 3600, login: 'korbek', nom: 'Korbek', avatar: '', chaine: 'Korbek VOD', ...plus });
const ouvrir = async () => { vi.resetModules(); return { ...await import('../../../archives/src/page/reprises.svelte'), ...await import('../../../archives/src/page/vues.svelte'), ...await import('../../../archives/src/page/temps.svelte') }; };
let { reprises, vues, temps } = await ouvrir();
/** Le lecteur avance d'une seconde à la fois, et l'horloge avec lui. */
const regarder = (x: Fiche, de: number, a: number) => { for (let t = de; t <= a; t++) { vi.advanceTimersByTime(1000); reprises.suivre(x, t); } };
const gardee = (x: Fiche) => (lireStockage(CLE) as Record<string, { t: number }> | null)?.[x.id]?.t;

beforeEach(async () => {
  stockage.clear();
  stockage.setItem('tse:roster', JSON.stringify({ korbek: MIDI, nyxolia: MIDI }));
  vi.useFakeTimers({ now: MIDI });
  ({ reprises, vues, temps } = await ouvrir());
});
afterEach(() => { vi.useRealTimers(); });

describe('reprendre une vidéo commencée', () => {
  it('elle ne l’est qu’après trente secondes écoutées ; en sauter n’en est pas', () => {
    regarder(f('a'), 0, 29);
    reprises.quitter();
    expect(gardee(f('a'))).toBeUndefined();
    for (let t = 100; t < 2000; t += 60) reprises.suivre(f('a'), t);
    reprises.quitter();
    expect(gardee(f('a'))).toBeUndefined();
    regarder(f('a'), 2000, 2031);
    reprises.quitter();
    expect(gardee(f('a'))).toBe(2031);
  });

  it('la position s’écrit toutes les dix secondes, et en partant', () => {
    regarder(f('a'), 0, 65);
    expect(gardee(f('a'))).toBe(60);
    reprises.quitter();
    expect(gardee(f('a'))).toBe(65);
  });

  it('allée au bout, elle n’est plus à reprendre : cinq pour cent, une minute au moins, cinq au plus', () => {
    for (const [id, duree, bord] of [['court', 600, 540], ['moyen', 3600, 3420], ['long', 36_000, 35_700]] as const) {
      const x = f(id, { duree });
      regarder(x, bord - 60, bord - 1);
      reprises.quitter();
      expect(gardee(x), id).toBe(bord - 1);
      regarder(x, bord, bord);
      expect(gardee(x), id).toBeUndefined();
    }
    // Sans durée connue, c'est le lecteur qui dit la fin.
    const sans = f('sans', { duree: undefined });
    regarder(sans, 0, 205);
    reprises.finir(sans.id);
    reprises.quitter();
    expect(gardee(sans)).toBeUndefined();
  });

  it('la dernière regardée d’abord ; cochée « Vue », elle repart du début et sort de la liste, décochée elle retrouve sa place', () => {
    regarder(f('a'), 0, 40);
    regarder(f('b'), 0, 50);
    reprises.quitter();
    expect(reprises.liste.map((x) => [x.id, x.t])).toEqual([[f('b').id, 50], [f('a').id, 40]]);
    vues.marquer(f('b').id, true);
    expect(reprises.de(f('b').id)).toBeUndefined();
    expect(reprises.liste.map((x) => x.id)).toEqual([f('a').id]);
    vues.marquer(f('b').id, false);
    expect(reprises.de(f('b').id)?.t).toBe(50);
  });

  it('retirée à la main pendant qu’on la regarde, elle ne revient pas aussitôt', () => {
    regarder(f('a'), 0, 60);
    reprises.oter(f('a').id);
    regarder(f('a'), 61, 120);
    reprises.quitter();
    expect(gardee(f('a'))).toBeUndefined();
    regarder(f('b'), 0, 31);
    regarder(f('a'), 121, 160);
    reprises.quitter();
    expect(gardee(f('a'))).toBe(160);
  });

  it('garde les soixante dernières, suit les autres onglets sans rien leur écraser, et n’affiche que les chaînes suivies', () => {
    autreOnglet(CLE, Object.fromEntries(Array.from({ length: 60 }, (_, i) => { const x = f(`o${i}x`, { login: i ? 'nyxolia' : 'tovarno' }); return [x.id, { ...x, t: 100, vu: MIDI - (i + 1) * 1000 }]; })));
    expect(reprises.liste).toHaveLength(59);
    // Et ce qu'il vient d'écrire, sans que l'évènement soit encore arrivé.
    stockage.setItem(CLE, JSON.stringify({ ...lireStockage(CLE) as object, [f('o59x').id]: undefined, [f('zx').id]: { ...f('zx'), t: 100, vu: MIDI } }));
    regarder(f('a'), 0, 31);
    reprises.quitter();
    const ids = Object.keys(lireStockage(CLE) as object);
    expect(ids).toHaveLength(60);
    expect(ids).toContain(f('a').id);
    expect(ids).toContain(f('o0x').id);
    expect(ids).toContain(f('zx').id);
    expect(ids).not.toContain(f('o58x').id);
  });

  it('ne lit rien d’abîmé', async () => {
    const bon = { ...f('bon'), t: 100, vu: MIDI };
    for (const mauvais of ['x', [1], { a: null, b: { ...bon, id: '<b>' }, c: { ...bon, t: 'x' }, d: { ...bon, t: 4000 }, e: { ...bon, t: -1 }, g: { ...bon, login: '../x' } }]) {
      stockage.setItem(CLE, typeof mauvais === 'string' ? mauvais : JSON.stringify(mauvais));
      ({ reprises } = await ouvrir());
      expect(reprises.liste).toEqual([]);
    }
    stockage.setItem(CLE, JSON.stringify({ [bon.id]: { ...bon, avatar: 'https://ailleurs.example/x.png', liste: '"><b>' } }));
    ({ reprises } = await ouvrir());
    expect(reprises.liste).toEqual([{ ...bon, le: undefined, liste: undefined }]);
  });
});

describe('« J’ai 45 min »', () => {
  it('garde ce qui tient ; d’une vidéo commencée, c’est ce qui reste qui compte, et sans durée rien ne dit qu’elle tient', () => {
    const x = f('a', { duree: 4000 }), juste = f('j', { duree: 2700 });
    expect([x, juste, f('s', { duree: undefined })].every(temps.tient)).toBe(true);
    temps.minutes = 45;
    expect([x, juste, f('k', { duree: 2701 }), f('s', { duree: undefined })].map(temps.tient)).toEqual([false, true, false, false]);
    regarder(x, 1200, 1300);
    reprises.quitter();
    expect(temps.tient(x)).toBe(true);
    vues.marquer(x.id, true);
    expect(temps.tient(x)).toBe(false);
  });

  it('se dit en heures et en minutes', async () => {
    const { dureeDite } = await ouvrir();
    expect([15, 60, 90].map(dureeDite).map((x) => x.replace(/\s/g, ' '))).toEqual(['15 min', '1 hr', '1 hr 30 min']);
  });
});
