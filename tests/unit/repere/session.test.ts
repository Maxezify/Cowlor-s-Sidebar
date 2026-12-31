import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetForTests } from '../../../archives/repere/lib/cache';
import { parseQuery } from '../../../archives/repere/lib/search/query';
import { SearchSession, type Progress, type SearchRequest } from '../../../archives/repere/lib/search/session';
import type { Transcript } from '../../../archives/repere/lib/types';

const transcript = (videoId: string, ...texts: string[]): Transcript => ({
  videoId, lang: 'fr', starts: texts.map((_, i) => i * 10), texts, chapters: [], fetchedAt: Date.now(),
});
const video = (id: string) => ({ id, title: id });
const ask = (run: number, text: string, o: Partial<SearchRequest> = {}): SearchRequest => ({
  run, query: parseQuery(text), options: { whole: false, near: 30 }, fuzzy: false, refused: [], translations: {}, ...o,
});

describe('SearchSession', () => {
  let session: SearchSession;
  let events: Progress[];
  const found = (run: number) => events.filter((e) => e.run === run).flatMap((e) => e.results.map((r) => r.videoId)).sort();
  beforeEach(async () => {
    await resetForTests();
    events = [];
    session = new SearchSession((p) => events.push(p));
  });

  it('intègre les vidéos lues pendant la recherche', async () => {
    await session.add(video('a'), transcript('a', 'un budget'));
    session.search(ask(1, 'budget'));
    await session.settled();
    await session.add(video('b'), transcript('b', 'le budget'));
    await session.add(video('c'), transcript('c', 'le jardin'));
    await session.settled();
    expect(found(1)).toEqual(['a', 'b']);
    expect(events.filter((e) => e.first)).toHaveLength(1);
    expect(events.at(-1)!.done).toBe(true);
  });

  it('abandonne l’ancienne recherche dès qu’une nouvelle arrive', async () => {
    await session.add(video('a'), transcript('a', 'budget et jardin'));
    session.search(ask(1, 'budget'));
    session.search(ask(2, 'jardin'));
    await session.settled();
    expect(events.map((e) => e.run)).toEqual([2]);
  });

  it('prévient même quand il n’y a rien', async () => {
    session.search(ask(1, 'budget'));
    await session.settled();
    expect(events).toMatchObject([{ run: 1, first: true, done: true, results: [] }]);
  });

  it('écoute aussi les graphies des vidéos arrivées ensuite', async () => {
    await session.add(video('a'), transcript('a', 'on parle de zelinski ici'));
    await session.suggest(); // le vocabulaire est déjà connu quand la recherche commence
    session.search(ask(1, 'zelensky', { fuzzy: true }));
    await session.settled();
    await session.add(video('b'), transcript('b', 'monsieur zelen ski est venu'));
    await session.settled();
    expect(found(1)).toEqual(['a', 'b']);
    session.search(ask(2, 'zelensky', { fuzzy: true, refused: ['zelinski'] }));
    await session.settled();
    expect(found(2)).toEqual(['b']);
  });

  it('cherche la traduction dans les vidéos de cette langue seulement', async () => {
    const english = 'so this is what you are going to do with the garden when it is time and that is all there is';
    await session.add(video('en'), transcript('en', english));
    session.search(ask(1, 'jardin', { translations: { en: [[{ text: 'garden', kind: 'word' }]] } }));
    await session.settled();
    expect(found(1)).toEqual(['en']);
  });

  it('retrouve les vidéos du cache et ignore une lecture périmée', async () => {
    await session.add(video('a'), transcript('a', 'un budget'));
    await session.add(video('vide'), transcript('vide'));
    session.reset();
    expect(await session.open([video('a'), video('vide'), video('x')], 'fr')).toEqual({ a: 1, vide: 0 });
    session.reset();
    const late = session.open([video('a')], 'fr');
    session.reset();
    await late;
    session.search(ask(1, 'budget'));
    await session.settled();
    expect(found(1)).toEqual([]);
  });

  it('donne le contexte d’un passage', async () => {
    await session.add(video('a'), transcript('a', 'zéro', 'un', 'deux', 'trois'));
    expect(session.between('a', 12, 25).lines.map((l) => l.text)).toEqual(['un', 'deux']);
    expect(session.between('inconnue', 0, 9).lines).toEqual([]);
  });
});
