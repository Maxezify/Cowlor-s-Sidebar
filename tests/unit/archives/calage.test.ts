/* Caler deux vidéos du même moment par ce qui s'y dit (archives/src/page/calage.ts). Paroles fabriquées. */
import { describe, expect, it } from 'vitest';
import { ailleurs, caler } from '../../../archives/src/page/calage';

/** Un hasard qui rend toujours la même chose. */
const hasard = (graine: number) => () => {
  graine = (graine + 0x6d2b79f5) | 0;
  let x = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
};
const SYLLABES = ['ra', 'mo', 'ti', 'lu', 'ke', 'so', 'vi', 'da', 'ne', 'pou'];
/** Une conversation : une ligne toutes les quatre secondes, de six mots, tirés parmi mille. */
const parler = (minutes: number, graine: number): [number, string][] => {
  const h = hasard(graine), mot = () => SYLLABES[Math.floor(h() * 10)]! + SYLLABES[Math.floor(h() * 10)]! + SYLLABES[Math.floor(h() * 10)]!;
  return Array.from({ length: minutes * 15 }, (_, i) => [i * 4, Array.from({ length: 6 }, mot).join(' ')]);
};
const sous = (l: [number, string][]) => ({ starts: l.map((x) => x[0]), texts: l.map((x) => x[1]) });
const decaler = (l: [number, string][], de: number): [number, string][] => l.map(([t, x]) => [t + de, x]);
/** Chacun entend aussi les siens : une ligne sur trois n'est que dans sa vidéo, et YouTube en comprend mal une sur cinq. */
const entendu = (l: [number, string][], graine: number): [number, string][] => {
  const h = hasard(graine), autres = parler(Math.ceil(l.length / 15) + 1, graine + 1);
  return l.map(([t, x], i) => [t, h() < 0.33 ? autres[i]![1] : h() < 0.2 ? x.split(' ').slice(2).join(' ') : x]);
};
const scene = parler(60, 7);

describe('caler deux vidéos', () => {
  it('la même conversation, entendue de deux côtés : un seul écart, à moins d’une demi-seconde', () => {
    for (const de of [0, 32.5, -240, 5968.2]) {
      const r = caler(sous(entendu(scene, 11)), sous(entendu(decaler(scene, de), 23)));
      expect(r, `${de}`).toHaveLength(1);
      expect(Math.abs(r[0]!.ecart - de), `${de}`).toBeLessThan(0.5);
      expect([r[0]!.de, r[0]!.a > 3600]).toEqual([0, true]);
    }
  });
  it('deux conversations sans rapport : aucun', () => {
    expect(caler(sous(scene), sous(parler(60, 99)))).toEqual([]);
    expect(caler(sous([]), sous(scene))).toEqual([]);
    expect(caler(sous(scene), sous([]))).toEqual([]);
  });
  it('une minute commune ne suffit pas à le prouver ; quelques-unes, si', () => {
    const avec = (minutes: number) => caler(sous(scene), sous([...parler(20, 50), ...decaler(scene.slice(0, minutes * 15), 1200)]));
    expect(avec(0.9)).toEqual([]);
    expect(avec(5)).toHaveLength(1);
  });
  it('les mêmes trois mots, de loin en loin, ne prouvent rien non plus', () => {
    const autre = parler(60, 99).map(([t, x], i): [number, string] => [t, i % 5 ? x : scene[i]![1].split(' ').slice(0, 3).join(' ')]);
    expect(caler(sous(scene), sous(autre))).toEqual([]);
  });
  it('les phrases que tout le monde répète ne prouvent rien', () => {
    const redites: [number, string][] = Array.from({ length: 600 }, (_, i) => [i * 4, 'merci pour le sub']);
    expect(caler(sous(redites), sous(decaler(redites, 100)))).toEqual([]);
    // Un générique dit vingt fois la même chose, à chaque fois deux heures plus loin : des rencontres à tous les écarts.
    const jingle = parler(5, 31), boucle = Array.from({ length: 20 }, (_, i) => decaler(jingle, i * 300)).flat();
    expect(caler(sous(boucle), sous(decaler(boucle, 40)))).toEqual([]);
  });
  it('« [musique] » n’est pas une parole', () => {
    const bruits = parler(30, 5).map(([t, x]): [number, string] => [t, `[${x}]`]);
    expect(caler(sous(bruits), sous(bruits))).toEqual([]);
  });
  it('une archive montée : l’écart change là où elle est coupée', () => {
    // Vingt minutes, puis dix minutes coupées dans l'autre, puis la suite.
    const autre = [...scene.filter(([t]) => t < 1200), ...decaler(scene.filter(([t]) => t >= 1800), -600)];
    const r = caler(sous(scene), sous(autre));
    expect(r.map((x) => Math.round(x.ecart))).toEqual([0, -600]);
    expect(Math.abs(r[0]!.a - 1200)).toBeLessThan(10);
    expect(Math.abs(r[1]!.de - 1800)).toBeLessThan(10);
    expect([ailleurs(r, 600), ailleurs(r, 1500), ailleurs(r, 2400)!]).toEqual([600, undefined, 1800]);
  });
  it('coupée chez soi : les deux morceaux se touchent, sans trou', () => {
    const ici = [...scene.filter(([t]) => t < 1200), ...decaler(scene.filter(([t]) => t >= 1800), -600)];
    const r = caler(sous(ici), sous(scene));
    expect(r.map((x) => Math.round(x.ecart))).toEqual([0, 600]);
    expect(r[0]!.a).toBe(r[1]!.de);
    expect(Math.abs(r[0]!.a - 1200)).toBeLessThan(10);
  });
  it('une coïncidence d’une minute et demie au milieu ne fait pas sauter l’autre vidéo', () => {
    // À la trentième minute, l'autre a deux secondes et demie de retard ; puis tout redevient comme avant.
    const autre = scene.map(([t, x]): [number, string] => [t >= 1800 && t < 1890 ? t + 2.5 : t, x]);
    const r = caler(sous(scene), sous(autre));
    expect([r.length, ailleurs(r, 1830)]).toEqual([1, 1830]);
  });
  it('un long silence au milieu ne coupe rien', () => {
    const avec = scene.filter(([t]) => t < 900 || t > 2400);
    const r = caler(sous(avec), sous(decaler(avec, 12)));
    expect([r.length, ailleurs(r, 1500)]).toEqual([1, 1512]);
  });
});

describe('où en est l’autre', () => {
  const l = [{ de: 100, a: 200, ecart: -150 }, { de: 200, a: 400, ecart: 50 }, { de: 500, a: 600, ecart: 0 }];
  it('dans son tronçon ; rien dans un trou, avant son début, ni après sa fin', () => {
    expect([99, 120, 180, 300, 450, 550, 601].map((t) => ailleurs(l, t, 560))).toEqual([undefined, undefined, 30, 350, undefined, 550, undefined]);
    expect(ailleurs(l, 570, 560)).toBeUndefined();
    expect(ailleurs(l, 570)).toBe(570);
    expect(ailleurs([], 5)).toBeUndefined();
  });
});
