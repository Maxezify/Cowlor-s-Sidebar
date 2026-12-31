import { describe, expect, it } from 'vitest';
import { toDoc } from '../../../archives/repere/lib/search/corpus';
import { evaluate } from '../../../archives/repere/lib/search/forest';
import { borders, units } from '../../../archives/repere/lib/search/segments';
import { avoid } from '../../../archives/repere/lib/search/topic';
import type { Chapter } from '../../../archives/repere/lib/types';
import { gameOnly, gardenOnly, STORY, threeTopics } from '../../support/repere/speech';

const doc = (lines: { start: number; text: string }[], { chapters = [] as Chapter[], duration = 240, title = 'Mes découvertes' } = {}) =>
  toDoc({ id: 'x', title, duration }, { videoId: 'x', lang: 'fr', starts: lines.map((l) => l.start), texts: lines.map((l) => l.text), chapters, fetchedAt: 0 });
const LARGE = { wide: true, passing: false };
const heard = (zones: { start: number; end: number }[], { start, end } = STORY) =>
  1 - zones.reduce((sum, z) => sum + Math.max(0, Math.min(z.end, end) - Math.max(z.start, start)), 0) / (end - start);
const lost = (zones: { start: number; end: number }[], { start, end } = STORY) =>
  zones.reduce((sum, z) => sum + Math.max(0, start - z.start) + Math.max(0, z.end - end), 0);

describe('éviter un sujet', () => {
  it('saute toute l’histoire, même là où le nom n’est pas prononcé', () => {
    const { zones, whole } = avoid(doc(threeTopics), [['Clair Obscur']], LARGE);
    expect(zones).toHaveLength(1);
    expect(heard(zones)).toBeLessThan(0.05);
    expect(Math.abs(zones[0]!.start - STORY.start)).toBeLessThan(6);
    expect(whole).toEqual([]);
  });

  it('au plus juste, rend la suite de la vidéo plus tôt', () => {
    const { zones } = avoid(doc(threeTopics), [['Clair Obscur']], { wide: false, passing: false });
    expect(heard(zones)).toBeLessThan(0.1);
    expect(lost(zones)).toBeLessThan(25);
  });

  it('suit exactement les chapitres de l’auteur', () => {
    const chapters = [{ start: 0, title: 'Le potager' }, { start: 80, title: 'Mon jeu de l’année' }, { start: 160, title: 'Les Alpes' }];
    const { zones } = avoid(doc(threeTopics, { chapters }), [['Clair Obscur']], LARGE);
    expect(zones).toMatchObject([{ start: 80, end: 160, story: true }]);
  });

  it('se fie au titre d’un chapitre même si le nom n’est jamais dit', () => {
    const chapters = [{ start: 0, title: 'Semis' }, { start: 40, title: 'Hadès 2, enfin' }, { start: 60, title: 'Récolte' }];
    const { zones } = avoid(doc(gardenOnly, { chapters, duration: 80 }), [['Hades 2']], LARGE);
    expect(zones).toMatchObject([{ start: 40, end: 60 }]);
  });

  it('reconnaît un nom déformé par les sous-titres, et les autres noms donnés', () => {
    const bent = threeTopics.map((l) => ({ ...l, text: l.text.replace(/Clair Obscur/g, 'Claire Obscure') }));
    expect(heard(avoid(doc(bent), [['Clair Obscur']], LARGE).zones)).toBeLessThan(0.1);
    const other = avoid(doc(threeTopics), [['Expédition 33', 'la Peintresse']], LARGE);
    expect(heard(other.zones)).toBeLessThan(0.1);
    expect(other.zones[0]!.topic).toBe('Expédition 33');
  });

  it('ne confond pas un nom propre avec un mot ordinaire qui sonne pareil', () => {
    const lines = gardenOnly.map((l, i) => (i % 3 ? l : { ...l, text: `Cela aide les plantes. ${l.text}` }));
    expect(avoid(doc(lines, { duration: 80 }), [['Hadès']], { wide: true, passing: true }).zones).toEqual([]);
  });

  it('dit quand toute la vidéo porte sur le sujet', () => {
    expect(avoid(doc(gameOnly, { duration: 160, title: 'Clair Obscur, le test' }), [['Clair Obscur']], LARGE).whole).toEqual(['Clair Obscur']);
    // Sans sous-titres, le titre suffit.
    expect(avoid(doc([], { title: 'CLAIR OBSCUR : mon avis' }), [['Clair Obscur']], LARGE).whole).toEqual(['Clair Obscur']);
    expect(avoid(doc([], { title: 'Un beau clair de lune' }), [['Clair Obscur']], LARGE)).toEqual({ zones: [], whole: [] });
  });

  it('laisse la vidéo intacte quand le sujet n’y est pas', () => {
    expect(avoid(doc(threeTopics), [['Zelda'], ['Baldur’s Gate']], { wide: true, passing: true })).toEqual({ zones: [], whole: [] });
    expect(avoid(doc([]), [['Zelda']], LARGE)).toEqual({ zones: [], whole: [] });
  });
});

describe('découpage en sujets', () => {
  it('place une rupture plus forte au changement de sujet qu’ailleurs', () => {
    const d = doc(threeTopics);
    const list = units(d);
    const border = borders(d, list);
    const near = (time: number) => Math.max(...list.flatMap((u, i) => (Math.abs(u.time - time) < 8 ? [border[i]!] : [])));
    const usual = [...border].sort((a, b) => a - b)[Math.floor(border.length / 2)]!;
    expect(near(80)).toBeGreaterThan(usual * 2);
    expect(near(160)).toBeGreaterThan(usual * 2);
  });

  it('parcourt une forêt écrite à plat', () => {
    // Si x ≤ 1 : −2, sinon (si y ≤ 5 : 0, sinon 2) ; puis un arbre réduit à une feuille.
    const forest = { base: 0, trees: [0, 1, -1, -2, 1, 5, -1, 0, -1, 2, -1, 0.5] };
    const logit = (p: number) => Math.log(p / (1 - p));
    expect(logit(evaluate(forest, [1, 9]))).toBeCloseTo(-1.5);
    expect(logit(evaluate(forest, [2, 5]))).toBeCloseTo(0.5);
    expect(logit(evaluate(forest, [2, 6]))).toBeCloseTo(2.5);
  });
});
