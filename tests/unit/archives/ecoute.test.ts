import { describe, expect, it } from 'vitest';
import type { Hit } from '../../../archives/repere/lib/search/engine';
import { APRES, AVANT, entendu, ordonner, traite } from '../../../archives/src/cales/suite';

const moment = (videoId: string, time: number, until = time + 2): Hit => ({ videoId, time, until }) as Hit;
const temps = (l: Hit[]) => l.map((h) => `${h.videoId}${h.time}`);

/** Ce que l'on entend vraiment : chaque extrait joué, du début à la fin. */
const ecouter = (hits: Hit[]): { v: string; de: number; a: number }[] => {
  const joues = [];
  for (let i = 0; i < hits.length; ) {
    const { dernier, fin } = traite(hits, i);
    joues.push({ v: hits[i]!.videoId, de: Math.max(0, hits[i]!.time - AVANT), a: fin });
    i = dernier + 1;
  }
  return joues;
};

describe('écouter à la suite', () => {
  it('joue d’une traite les moments qui se recouvrent', () => {
    const hits = [moment('a', 100), moment('a', 108), moment('a', 112)];
    expect(ecouter(hits)).toEqual([{ v: 'a', de: 95, a: 112 + 2 + APRES }]);
  });

  it('coupe entre deux moments éloignés, et entre deux vidéos', () => {
    expect(ecouter([moment('a', 100), moment('a', 500), moment('b', 501)])).toHaveLength(3);
    // Juste à la limite : le second commence quand le premier finit.
    expect(ecouter([moment('a', 100, 102), moment('a', 102 + APRES + AVANT)])).toHaveLength(1);
    expect(ecouter([moment('a', 100, 102), moment('a', 102 + APRES + AVANT + 1)])).toHaveLength(2);
  });

  it('va jusqu’au bout du plus long, quand un court passage tombe au milieu', () => {
    expect(traite([moment('a', 100, 130), moment('a', 105, 107)], 0)).toEqual({ dernier: 1, fin: 130 + APRES });
  });

  it('ne revient jamais en arrière, même quand la liste est triée par pertinence', () => {
    let graine = 7;
    const hasard = (n: number) => (graine = (graine * 48271) % 2147483647) % n;
    for (let tour = 0; tour < 300; tour++) {
      const hits = Array.from({ length: 2 + hasard(12) }, () => { const t = hasard(120); return moment('ab'[hasard(2)]!, t, t + hasard(20)); });
      const joues = ecouter(ordonner(hits, 0));
      for (const [i, x] of joues.entries()) for (const y of joues.slice(0, i)) expect(x.v !== y.v || x.de > y.a || x.a < y.de, JSON.stringify({ hits: temps(hits), joues })).toBe(true);
    }
  });

  it('garde sa place au moment d’où l’on part, et tous les autres', () => {
    const hits = [moment('a', 300), moment('b', 50), moment('a', 104), moment('a', 100), moment('b', 55)];
    expect(temps(ordonner(hits, 0))).toEqual(['a300', 'b50', 'b55', 'a100', 'a104']);
    expect(temps(ordonner(hits, 2))).toEqual(['a300', 'b50', 'a100', 'a104', 'b55']);
    expect(ordonner(hits, 2)).toHaveLength(hits.length);
  });

  it('dit lequel on entend', () => {
    const hits = [moment('a', 100), moment('a', 108), moment('a', 112)];
    expect([95, 100, 107, 108, 111, 112, 130].map((t) => entendu(hits, 0, 2, t))).toEqual([0, 0, 0, 1, 1, 2, 2]);
  });
});
