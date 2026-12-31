import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as cache from '../../../archives/repere/lib/cache';
import type { Hit } from '../../../archives/repere/lib/search/engine';
import { spans } from '../../../archives/repere/lib/spans';
import { clock, momentUrl, quote, toCsv, toMarkdown } from '../../../archives/repere/lib/share';
import { buildTimeline } from '../../../archives/repere/lib/timeline';
import type { Transcript, VideoMeta } from '../../../archives/repere/lib/types';

const hit = (o: Partial<Hit> = {}): Hit => ({
  videoId: 'aaaaaaaaaaa', time: 75.9, until: 76, line: 0, lastLine: 0, text: 'on parle de budget ici', marks: [[12, 18]], count: 1, score: 1, ...o,
});
const videos = new Map<string, VideoMeta>([['aaaaaaaaaaa', { id: 'aaaaaaaaaaa', title: 'Un [titre]', channel: '=SOMME(A1)' }]]);

describe('partage', () => {
  it('formate une horloge', () => {
    expect(clock(3723.9)).toBe('1:02:03');
    expect(clock(7)).toBe('0:07');
    expect(clock(-3)).toBe('0:00');
  });

  it('recule un peu avant le mot, sans passer sous zéro', () => {
    expect(momentUrl('a', 75.9, 3)).toBe('https://youtu.be/a?t=72');
    expect(momentUrl('a', 1, 3)).toBe('https://youtu.be/a?t=0');
  });

  it('garde toujours le mot trouvé dans la citation', () => {
    for (const at of [0, 150, 300, 590]) {
      const text = `${'mot '.repeat(at / 4)}BUDGET ${'mot '.repeat((600 - at) / 4)}`.trim();
      const from = text.indexOf('BUDGET');
      const q = quote(hit({ text, marks: [[from, from + 6]] }));
      expect(q).toContain('BUDGET');
      expect(q.length).toBeLessThanOrEqual(166);
    }
  });

  it('exporte en Markdown et en CSV sans risque', () => {
    expect(toMarkdown('budget', [hit(), hit({ time: 90 })], videos, 0)).toBe(
      '# budget\n\n## Un \\[titre\\]\n\n- [1:15](https://youtu.be/aaaaaaaaaaa?t=75) on parle de budget ici\n- [1:30](https://youtu.be/aaaaaaaaaaa?t=90) on parle de budget ici\n',
    );
    const csv = toCsv(['Vidéo'], [hit({ text: 'il dit "oui"' })], videos, 0);
    expect(csv).toContain('"il dit ""oui"""');
    expect(csv).toContain(`"'=SOMME(A1)"`);
  });
});

describe('chronologie', () => {
  const at = (d: string, id = d): VideoMeta => ({ id, title: '', publishedAt: new Date(`${d}T12:00:00`).getTime() });

  it('compte les mentions par mois, y compris les mois vides', () => {
    const t = buildTimeline([at('2026-01-05'), at('2026-01-20'), at('2026-04-02')], new Map([['2026-01-05', 3], ['2026-04-02', 1]]))!;
    expect(t.unit).toBe('month');
    expect(t.bins.map((b) => [b.mentions, b.matching, b.videos])).toEqual([[3, 1, 2], [0, 0, 0], [0, 0, 0], [1, 1, 1]]);
  });

  it('élargit la période quand l’historique est long', () => {
    expect(buildTimeline([at('2023-02-01'), at('2024-02-01'), at('2026-02-01')], new Map())!.unit).toBe('quarter');
    expect(buildTimeline([at('2012-02-01'), at('2020-02-01'), at('2026-02-01')], new Map())!.unit).toBe('year');
  });

  it('se tait sans dates suffisantes', () => {
    expect(buildTimeline([at('2026-01-01')], new Map())).toBeUndefined();
    expect(buildTimeline([at('2026-01-01', 'a'), at('2026-01-02', 'b'), at('2026-01-03', 'c')], new Map())).toBeUndefined();
  });
});

describe('cache', () => {
  const t = (videoId: string, o: Partial<Transcript> = {}): Transcript => ({
    videoId, lang: 'fr', starts: [0], texts: ['bonjour'], chapters: [], fetchedAt: 1000, ...o,
  });
  beforeEach(cache.resetForTests);

  it('retrouve ce qui a été lu, dans la bonne langue', async () => {
    await cache.saveTranscript(t('a'));
    expect((await cache.readTranscripts(['a', 'b'], 'fr')).get('a')?.texts).toEqual(['bonjour']);
    expect((await cache.readTranscripts(['a'], 'en')).size).toBe(0);
  });

  it('revérifie après un jour une vidéo sans sous-titres', async () => {
    await cache.saveTranscript(t('a', { starts: [], texts: [] }));
    expect((await cache.readTranscripts(['a'], 'fr', 2000)).size).toBe(1);
    expect((await cache.readTranscripts(['a'], 'fr', 1000 + 86_400_001)).size).toBe(0);
  });

  it('ne met en bibliothèque que les vidéos ouvertes, la plus récente d’abord', async () => {
    await cache.saveTranscript(t('a'), { id: 'a', title: 'A' }, 10);
    await cache.saveTranscript(t('b'), { id: 'b', title: 'B' }, 20);
    await cache.saveTranscript(t('c'), { id: 'c', title: 'C' });
    await cache.saveTranscript(t('a'), { id: 'a', title: 'A' });
    expect((await cache.readLibrary()).map((r) => r.video.id)).toEqual(['b', 'a']);
    expect(await cache.cacheStats()).toEqual({ videos: 3, library: 2 });
    await cache.forgetLibrary();
    expect(await cache.cacheStats()).toEqual({ videos: 3, library: 0 });
    await cache.clearCache();
    expect(await cache.cacheStats()).toEqual({ videos: 0, library: 0 });
  });

  it('n’écrase pas une date exacte par une estimation', async () => {
    await cache.saveTranscript(t('a'), { id: 'a', title: 'A', publishedAt: 5 }, 1);
    await cache.saveTranscript(t('a'), { id: 'a', title: 'A', publishedAt: 9, dateApprox: true });
    expect((await cache.readLibrary())[0]!.video).toMatchObject({ publishedAt: 5 });
  });
});

describe('spans', () => {
  it('réunit les repères voisins sans en perdre un seul', () => {
    expect(spans([], 5)).toEqual([]);
    expect(spans([50, 10, 14, 19, 25], 5)).toEqual([[10, 19], [25, 25], [50, 50]]);
  });
});
