import { autreOnglet, lireStockage, stockage } from '../../support/navigateur-nu';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ficheDe, type Fiche } from '../../../archives/src/page/fiches';

const CLE = 'tse:archives:liste';
const f = (id: string, login = 'korbek'): Fiche => ({ id: id.padEnd(11, '0'), titre: `Vidéo ${id}`, duree: 3600, login, nom: login, avatar: '', chaine: 'VOD' });
const ouvrir = async () => { vi.resetModules(); return { ...await import('../../../archives/src/page/plustard.svelte'), ...await import('../../../archives/src/page/vues.svelte') }; };
let { plusTard, vues } = await ouvrir();
const ids = (l = plusTard.fiches) => l.map((x) => x.id.replace(/0+$/, '')).join('');
const gardees = () => ids(lireStockage(CLE) as Fiche[]);

beforeEach(async () => {
  stockage.clear();
  stockage.setItem('tse:roster', JSON.stringify({ korbek: 1, nyxolia: 1 }));
  ({ plusTard, vues } = await ouvrir());
  for (const x of 'abcd') plusTard.basculer(f(x));
});

describe('« À regarder plus tard »', () => {
  it('range la nouvelle au bout, la retire au second geste, et se garde', async () => {
    expect(ids()).toBe('abcd');
    plusTard.basculer(f('b'));
    expect([ids(), plusTard.a(f('b').id), plusTard.a(f('a').id)]).toEqual(['acd', false, true]);
    ({ plusTard } = await ouvrir());
    expect(ids()).toBe('acd');
  });

  it('se range dans l’ordre que l’on veut : devant, avant ou après une autre', () => {
    const faire = (...x: [string, string?, boolean?]) => { plusTard.placer(f(x[0]).id, x[1] && f(x[1]).id, x[2]); return gardees(); };
    expect(faire('c')).toBe('cabd');
    expect(faire('d', 'a')).toBe('cdab');
    expect(faire('c', 'b', true)).toBe('dabc');
    expect(faire('d', 'a', true)).toBe('adbc');
    // Une place qui n'existe plus ne perd pas la carte.
    expect(faire('d', 'z')).toBe('adbc');
    expect(faire('z', 'a')).toBe('adbc');
  });

  it('garde ce qu’un autre onglet vient d’y mettre', () => {
    autreOnglet(CLE, [f('a'), f('z')]);
    expect(ids()).toBe('az');
    // L'évènement peut tarder : le geste relit la liste avant d'y toucher.
    stockage.setItem(CLE, JSON.stringify([f('a'), f('z'), f('y')]));
    plusTard.basculer(f('b'));
    expect(gardees()).toBe('azyb');
  });

  it('retire les vues d’un geste, et cache sans les perdre celles d’une chaîne que l’on ne suit plus', () => {
    plusTard.basculer(f('t', 'tovarno'));
    expect([ids(), gardees()]).toEqual(['abcd', 'abcdt']);
    vues.marquer(f('b').id, true);
    plusTard.oterVues();
    expect([ids(), gardees()]).toEqual(['acd', 'acdt']);
  });

  it('dit ce qui suit une vidéo ; d’une vidéo retirée en cours de route, toute la liste', () => {
    expect(ids(plusTard.apres(f('b').id))).toBe('cd');
    expect(ids(plusTard.apres(f('d').id))).toBe('');
    expect(ids(plusTard.apres(f('z').id))).toBe('abcd');
  });

  it('s’arrête à cinq cents, et ne lit rien d’abîmé ni de double', async () => {
    autreOnglet(CLE, Array.from({ length: 500 }, (_, i) => f(`v${i}x`)));
    plusTard.basculer(f('trop'));
    expect((lireStockage(CLE) as Fiche[]).length).toBe(500);
    for (const x of [{ a: 1 }, 'x', [null, 3, { id: 'court' }, { ...f('k'), titre: 4 }]]) {
      autreOnglet(CLE, x);
      expect(plusTard.fiches).toEqual([]);
    }
    autreOnglet(CLE, [f('a'), f('b'), f('a')]);
    expect(ids()).toBe('ab');
  });
});

describe('la fiche d’une vidéo', () => {
  it('garde la date exacte, sinon le milieu de l’âge que dit YouTube', () => {
    vi.useFakeTimers({ now: new Date(2026, 5, 15, 12) });
    const s = { login: 'korbek', nom: 'Korbek', avatar: '' }, v = { id: 'abcdefghijk', titre: 'Un live', duree: 100 };
    expect(ficheDe(s, 'Korbek VOD', { ...v, le: 1234, age: 'il y a 2 jours' }, 'PLabcdefghij')).toEqual({ ...v, le: 1234, ...s, chaine: 'Korbek VOD', liste: 'PLabcdefghij' });
    const jours = (Date.now() - ficheDe(s, '', { ...v, age: 'il y a 2 jours' }).le!) / 86_400_000;
    expect(jours).toBeGreaterThan(2);
    expect(jours).toBeLessThan(3);
    expect(ficheDe(s, '', v).le).toBeUndefined();
    vi.useRealTimers();
  });
});
