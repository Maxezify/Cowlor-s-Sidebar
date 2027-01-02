import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Fiche } from '../../../archives/src/page/fiches';

const CLE = 'tse:archives:moments';
const f = (id: string, plus: Partial<Fiche> = {}): Fiche => ({ id: id.padEnd(11, '0'), titre: `Vidéo ${id}`, duree: 3600, login: 'korbek', nom: 'Korbek', avatar: '', chaine: 'Korbek VOD', ...plus });
const ouvrir = async () => { vi.resetModules(); return import('../../../archives/src/page/moments.svelte'); };
type Garde = { id: string; t: number; note: string; dit?: string; pris: number };
const gardes = () => (lireStockage(CLE) ?? []) as Garde[];
let m: Awaited<ReturnType<typeof ouvrir>>;

beforeEach(async () => {
  stockage.clear();
  stockage.setItem('tse:roster', JSON.stringify({ korbek: 1, nyxolia: 1 }));
  m = await ouvrir();
});

describe('les moments gardés', () => {
  it('à la seconde, le dernier d’abord ; dans sa vidéo, dans l’ordre où ils s’y passent', async () => {
    m.moments.garder(f('a'), 312.9);
    m.moments.garder(f('b'), 5);
    m.moments.garder(f('a'), 12);
    for (const { moments } of [m, await ouvrir()]) {
      expect(moments.liste.map((x) => [x.titre, x.t])).toEqual([['Vidéo a', 12], ['Vidéo b', 5], ['Vidéo a', 312]]);
      expect(moments.de(f('a').id).map((x) => x.t)).toEqual([12, 312]);
    }
  });
  it('deux moments gardés d’un coup restent deux', () => {
    const [x, y] = [m.moments.garder(f('a'), 10), m.moments.garder(f('a'), 10)];
    expect(x.pris).not.toBe(y.pris);
    m.moments.oter(y);
    expect(gardes().map((g) => g.pris)).toEqual([x.pris]);
  });
  it('une note, un instant déplacé : ce moment-là seulement, et rien avant le début', () => {
    const [x, y] = [m.moments.garder(f('a'), 10, 'le marteau'), m.moments.garder(f('a'), 20)];
    m.moments.noter(y, { t: 15 });
    m.moments.noter(x, { note: 'n'.repeat(300) });
    expect(gardes().map((g) => [g.t, g.note.length, g.dit])).toEqual([[10, 200, 'le marteau'], [15, 0, undefined]]);
    expect(m.moments.garder(f('a'), -3).t).toBe(0);
  });
  it('ce qui le nomme : la note, sinon ce qui s’y dit, sinon la vidéo', () => {
    const x = m.moments.garder(f('a'), 10);
    expect(m.nomMoment(x)).toBe('Vidéo a');
    expect(m.nomMoment({ ...x, dit: 'le marteau' })).toBe('le marteau');
    expect(m.nomMoment({ ...x, dit: 'le marteau', note: 'À revoir' })).toBe('À revoir');
  });
  it('un autre onglet en garde un : rien ne se perd', () => {
    const x = m.moments.garder(f('a'), 10);
    autreOnglet(CLE, [...gardes(), { ...f('b'), t: 7, note: '', pris: x.pris + 1 }]);
    expect(m.moments.liste).toHaveLength(2);
    stockage.setItem(CLE, JSON.stringify([...gardes(), { ...f('c'), t: 9, note: '', pris: x.pris + 2 }]));
    m.moments.noter(x, { note: 'ici' });
    expect(gardes().map((g) => [g.id[0], g.note])).toEqual([['a', 'ici'], ['b', ''], ['c', '']]);
  });
  it('une chaîne que l’on ne suit plus n’est pas montrée, sans être oubliée', async () => {
    m.moments.garder(f('a', { login: 'nyxolia' }), 10);
    stockage.setItem('tse:roster', JSON.stringify({ korbek: 1 }));
    expect((await ouvrir()).moments.liste).toEqual([]);
    expect(gardes()).toHaveLength(1);
  });
  it('cinq cents au plus, les plus anciens partent ; un stockage abîmé ne casse rien', async () => {
    stockage.setItem(CLE, JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ ...f('a'), t: i, note: '', pris: i + 1 }))));
    m = await ouvrir();
    m.moments.garder(f('b'), 1);
    expect([gardes().length, gardes()[0]!.t]).toEqual([500, 1]);
    const bon = { ...f('a'), t: 3, note: 4, dit: 5, pris: 1 };
    stockage.setItem(CLE, JSON.stringify([null, 3, {}, { ...bon, id: 'court' }, { ...bon, t: 'x' }, { ...bon, t: -1 }, { ...bon, pris: undefined }, bon]));
    expect((await ouvrir()).moments.liste).toEqual([expect.objectContaining({ t: 3, note: '', dit: undefined })]);
    stockage.setItem(CLE, 'pas du json');
    expect((await ouvrir()).moments.liste).toEqual([]);
  });
});
