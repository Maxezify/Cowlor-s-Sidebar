import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const VUES = 'tse:archives:vues', REGARDS = 'tse:archives:regards';
/** Une page qui vient de s'ouvrir : elle relit ce que la précédente a laissé. */
const ouvrir = async () => { vi.resetModules(); return import('../../../archives/src/page/vues.svelte'); };
let { vues, enMinutes, enPlages } = await ouvrir();
/** Le lecteur avance d'une seconde à la fois. */
const regarder = (id: string, duree: number, de: number, a: number) => { for (let t = de; t <= a; t++) vues.suivre(id, duree, t); };

beforeEach(async () => { stockage.clear(); ({ vues, enMinutes, enPlages } = await ouvrir()); });

describe('la coche d’une vidéo vue', () => {
  it('se pose toute seule à 95 %, pas avant', () => {
    regarder('a', 1000, 0, 949);
    expect(vues.est('a')).toBe(false);
    regarder('a', 1000, 950, 950);
    expect(vues.est('a')).toBe(true);
  });

  it('demande d’avoir regardé la moitié : aller à la fin ne suffit pas', () => {
    regarder('a', 3600, 0, 600);
    regarder('a', 3600, 3400, 3600);
    vues.finir('a', 3600);
    expect(vues.est('a')).toBe(false);
    regarder('a', 3600, 600, 1700);
    vues.finir('a', 3600);
    expect(vues.est('a')).toBe(true);
  });

  it('ne compte pas ce que l’on saute, même en avançant petit à petit', () => {
    for (let t = 0; t <= 3600; t += 10) vues.suivre('a', 3600, t);
    vues.finir('a', 3600);
    expect(vues.est('a')).toBe(false);
  });

  it('reprend le compte là où une autre page l’avait laissé', async () => {
    regarder('a', 3600, 0, 1500);
    expect(lireStockage(REGARDS)).toEqual({ a: [[0, 25]] });
    ({ vues } = await ouvrir());
    regarder('a', 3600, 3000, 3420);
    expect(vues.est('a')).toBe(true);
    // Finie, elle n'est plus « commencée ».
    expect(lireStockage(REGARDS)).toEqual({});
  });

  it('décochée à la main, ne revient pas toute seule', () => {
    regarder('a', 1000, 0, 960);
    vues.marquer('a', false);
    expect(vues.est('a')).toBe(false);
    regarder('a', 1000, 961, 1000);
    vues.finir('a', 1000);
    expect(vues.est('a')).toBe(false);
  });

  it('se met à la main, se garde, et suit les autres onglets', async () => {
    const dit = vi.fn();
    vues.quand(dit);
    vues.marquer('a', true);
    expect(dit).toHaveBeenCalledTimes(1);
    expect((await ouvrir()).vues.est('a')).toBe(true);
    autreOnglet(VUES, { a: 1, b: 1 });
    expect(vues.combien([{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toBe(2);
    expect(dit).toHaveBeenCalledTimes(2);
  });

  it('résiste à un stockage abîmé', async () => {
    for (const abime of ['pas du json', '[]', 'null', '3']) {
      stockage.setItem(VUES, abime);
      stockage.setItem(REGARDS, abime);
      ({ vues } = await ouvrir());
      expect(vues.est('a')).toBe(false);
      vues.marquer('a', true);
      expect(vues.est('a')).toBe(true);
    }
  });
});

it('des heures de suite tiennent en quelques chiffres, et se relisent', () => {
  expect(enPlages([7, 0, 2, 1])).toEqual([[0, 2], [7, 7]]);
  expect([...enMinutes([[0, 2], [7, 7]])]).toEqual([0, 1, 2, 7]);
  // Un relevé abîmé ne doit pas remplir la mémoire.
  expect(enMinutes([[0, 1e9]]).size).toBe(0);
  expect(enMinutes('abîmé').size).toBe(0);
});
