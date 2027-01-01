import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as cache from '../../../archives/repere/lib/cache';
import type { Hit } from '../../../archives/repere/lib/search/engine';
import { spans } from '../../../archives/repere/lib/spans';
import { momentText, momentUrl, quote } from '../../../archives/repere/lib/share';
import type { Transcript } from '../../../archives/repere/lib/types';
import { horloge } from '../../../archives/src/page/textes';

const hit = (o: Partial<Hit> = {}): Hit => ({
  videoId: 'aaaaaaaaaaa', time: 75.9, until: 76, line: 0, text: 'on parle de budget ici', marks: [[12, 18]], count: 1, score: 1, ...o,
});

describe('partage', () => {
  it('formate une horloge', () => {
    expect(horloge(3723.9)).toBe('1:02:03');
    expect(horloge(7)).toBe('0:07');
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

  it('copie le passage, sa vidéo et un lien qui s’ouvre juste avant', () =>
    expect(momentText(hit(), { id: 'aaaaaaaaaaa', title: 'Un titre' }, 3)).toBe('« on parle de budget ici »\nUn titre — 1:15\nhttps://youtu.be/aaaaaaaaaaa?t=72'));
});

describe('cache', () => {
  const t = (videoId: string, o: Partial<Transcript> = {}): Transcript => ({
    videoId, lang: 'fr', starts: [0], texts: ['bonjour'], fetchedAt: 1000, ...o,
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

  it('se compte, et s’efface en entier, avec ce qu’une version passée y avait mis', async () => {
    // Jusqu'à la 4.33.0.29, une seconde table gardait le titre de chaque vidéo lue.
    const { openDB } = await import('idb');
    const d = await openDB('tse-repere', 1, {
      upgrade(b) {
        b.createObjectStore('transcripts', { keyPath: ['videoId', 'lang'] });
        b.createObjectStore('videos', { keyPath: 'id' });
      },
    });
    await d.put('videos', { id: 'a', title: 'A' });
    await cache.saveTranscript(t('a'));
    await cache.saveTranscript(t('b'));
    expect(await cache.cacheCount()).toBe(2);
    await cache.clearCache();
    expect(await cache.cacheCount()).toBe(0);
    expect(await d.count('videos')).toBe(0);
    d.close();
  });

  it('oublie une seule vidéo, pour la redemander', async () => {
    await cache.saveTranscript(t('a'));
    await cache.saveTranscript(t('b'));
    await cache.dropTranscript('a', 'fr');
    expect([...(await cache.readTranscripts(['a', 'b'], 'fr')).keys()]).toEqual(['b']);
  });
});

describe('spans', () => {
  it('réunit les repères voisins sans en perdre un seul', () => {
    expect(spans([], 5)).toEqual([]);
    expect(spans([50, 10, 14, 19, 25], 5)).toEqual([[10, 19], [25, 25], [50, 50]]);
  });
});
