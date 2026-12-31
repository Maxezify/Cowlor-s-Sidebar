import { describe, expect, it, vi } from 'vitest';
import { estimateDates, parseAge } from '../../../archives/repere/lib/youtube/dates';
import { parsePage } from '../../../archives/repere/lib/youtube/collection';
import { YoutubeError } from '../../../archives/repere/lib/youtube/errors';
import { readableTracks, toYoutubeLanguage } from '../../../archives/repere/lib/youtube/languages';
import { Pool, type PoolEnd } from '../../../archives/repere/lib/youtube/pool';
import { clockToSeconds, panelParams, parseTranscript } from '../../../archives/repere/lib/youtube/transcript';
import { placeOf, watchUrl } from '../../../archives/repere/lib/youtube/urls';
import { listResponse, moreResponse, NO_CAPTIONS, panelResponse } from '../../support/repere/youtube';

const kind = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as YoutubeError).kind;
  }
  return 'aucune erreur';
};

describe('sous-titres', () => {
  it('encode l’identifiant comme la page YouTube', () =>
    expect(panelParams('rfscVS0vtbw')).toBe('qgkPCgtyZnNjVlMwdnRidxgB'));

  it('lit lignes, horaires et chapitres', () => {
    const t = parseTranscript('v', 'fr', panelResponse('v', [
      { chapter: 'Partie 2 : suite', lines: [{ start: 1.5, text: ' bonjour ' }, { start: 9, text: '' }] },
      { chapter: 'Fin', lines: [{ start: 3723.25, text: 'au revoir' }] },
    ]));
    expect(t.starts).toEqual([1.5, 3723.25]);
    expect(t.texts).toEqual(['bonjour', 'au revoir']);
    expect(t.chapters).toEqual([{ start: 1.5, title: 'Partie 2 : suite' }, { start: 3723.25, title: 'Fin' }]);
  });

  it('distingue « sans sous-titres » et « format inconnu »', () => {
    expect(parseTranscript('v', 'fr', NO_CAPTIONS).texts).toEqual([]);
    expect(kind(() => parseTranscript('v', 'fr', {}))).toBe('format');
    expect(kind(() => parseTranscript('v', 'fr', { content: {} }))).toBe('format');
    expect(kind(() => parseTranscript('v', 'fr', panelResponse('v', [{ lines: [] }])))).toBe('format');
  });

  it('lit une horloge', () => {
    expect(clockToSeconds('1:02:03')).toBe(3723);
    expect(clockToSeconds('0:07')).toBe(7);
  });
});

describe('listes', () => {
  const video = { id: 'aaaaaaaaaaa', title: 'Un', channel: 'Moi', channelId: 'UCx', duration: '1:00:24', age: 'il y a 3 ans' };

  it('lit la première page et ignore les suggestions', () => {
    const page = parsePage(listResponse({ title: 'Ma liste', owner: 'Moi', total: 1240, videos: [video], token: 'suite' }));
    expect(page).toEqual({
      title: 'Ma liste', owner: 'Moi', total: 1240, continuation: 'suite',
      videos: [{ id: 'aaaaaaaaaaa', title: 'Un', channel: 'Moi', channelId: 'UCx', duration: 3624, age: 'il y a 3 ans' }],
    });
    expect(parsePage(listResponse({ title: 'x', owner: 'y', total: 1, videos: [video] })).continuation).toBeUndefined();
  });

  it('lit les pages suivantes', () => {
    const page = parsePage(moreResponse([video], 'encore'));
    expect(page.videos).toHaveLength(1);
    expect(page.continuation).toBe('encore');
  });

  it('distingue une playlist privée d’un format inconnu', () => {
    expect(kind(() => parsePage({ alerts: [{}] }))).toBe('missing');
    expect(kind(() => parsePage({}))).toBe('format');
  });
});

describe('dates', () => {
  const day = 86_400_000;
  it.each([
    ['il y a 12 jours', 12], ['Streamed 2 weeks ago', 14], ['Diffusé il y a 1 an', 365.25], ['3 months ago', 91.32],
  ])('« %s »', (text, days) => expect(parseAge(text)!.from / day).toBeCloseTo(days, 1));
  it('ignore un texte sans âge', () => {
    expect(parseAge('1,2 k vues')).toBeUndefined();
    expect(parseAge('12 ko')).toBeUndefined();
  });

  it('répartit les vidéos d’une chaîne qui portent la même mention', () => {
    const videos = ['il y a 1 an', 'il y a 1 an', 'il y a 2 ans'].map((age, i) => ({ id: `${i}`, title: '', age }));
    const dates = estimateDates(videos, true, 0).map((v) => -v.publishedAt! / day);
    expect(dates[0]).toBeGreaterThan(365);
    expect(dates[0]).toBeLessThan(dates[1]!);
    expect(dates[1]).toBeLessThan(730.5);
    expect(dates[2]).toBeGreaterThan(730.5);
    expect(estimateDates(videos, true, 0)[0]).not.toHaveProperty('age');
  });
});

describe('langues', () => {
  it.each([
    ['fr-FR', 'fr'], ['pt-BR', 'pt'], ['zh-Hans', 'zh-CN'], ['zh-Hant-HK', 'zh-TW'], ['he', 'iw'], ['es-419', 'es-419'], ['nb', 'no'], ['eo', undefined],
  ])('%s → %s', (code, expected) => expect(toYoutubeLanguage(code)).toBe(expected));

  it('ne propose que des langues que YouTube accepte, sans doublon', () => {
    const track = (lang: string, name: string, auto = false) => ({ lang, name, auto });
    expect(readableTracks([track('en', 'auto', true), track('en', 'relu'), track('pt-BR', 'brésilien'), track('pt', 'portugais'), track('eo', 'espéranto')]))
      .toEqual([track('en', 'relu'), track('pt', 'brésilien')]);
  });
});

describe('adresses', () => {
  it.each([
    ['https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PL123', { kind: 'watch', videoId: 'aaaaaaaaaaa', listId: 'PL123' }],
    ['https://www.youtube.com/watch?v=aaaaaaaaaaa&list=RDabc', { kind: 'watch', videoId: 'aaaaaaaaaaa', listId: undefined }],
    ['https://www.youtube.com/shorts/aaaaaaaaaaa', { kind: 'watch', videoId: 'aaaaaaaaaaa', listId: undefined }],
    ['https://www.youtube.com/playlist?list=PL123', { kind: 'playlist', listId: 'PL123' }],
    ['https://www.youtube.com/playlist?list=WL', { kind: 'other' }],
    ['https://www.youtube.com/@moi/videos', { kind: 'channel', url: 'https://www.youtube.com/@moi' }],
    ['https://www.youtube.com/channel/UCabc', { kind: 'channel', url: 'https://www.youtube.com/channel/UCabc' }],
    ['https://www.youtube.com/', { kind: 'other' }],
  ])('%s', (url, place) => expect(placeOf(url)).toEqual(place));

  it('construit une adresse à la bonne seconde', () =>
    expect(watchUrl('aaaaaaaaaaa', 75.9, 'PL1')).toBe('https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PL1&t=75s'));
});

describe('Pool', () => {
  const wait = () => Promise.resolve();
  const pool = (items: number[], run: (n: number) => Promise<number>, signal = new AbortController().signal) => {
    const done: number[] = [];
    const failed: number[] = [];
    return new Promise<{ end: PoolEnd; reason?: string; done: number[]; failed: number[] }>((resolve) => {
      const p = new Pool<number, number>({
        run, wait, signal,
        onDone: (i) => done.push(i),
        onFailed: (i) => failed.push(i),
        onIdle: (end, reason) => resolve({ end, reason, done, failed }),
      });
      // En deux fois, comme quand les pages d'une chaîne arrivent l'une après l'autre.
      p.add(items.slice(0, 7));
      if (items.length > 7) p.add(items.slice(7));
    });
  };
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);

  it('ne dépasse jamais 8 lectures à la fois', async () => {
    let active = 0;
    let most = 0;
    const r = await pool(range(50), async (n) => {
      most = Math.max(most, ++active);
      await new Promise((ok) => setTimeout(ok, 1));
      active--;
      return n;
    });
    expect(r).toMatchObject({ end: 'done', failed: [] });
    expect(r.done).toHaveLength(50);
    expect(most).toBe(8);
  });

  it('réessaie un refus passager', async () => {
    const tried = new Map<number, number>();
    const r = await pool(range(40), async (n) => {
      tried.set(n, (tried.get(n) ?? 0) + 1);
      if (n % 13 === 0 && tried.get(n) === 1) throw new YoutubeError('retry', '400');
      return n;
    });
    expect(r.done.sort((a, b) => a - b)).toEqual(range(40));
    expect(r.failed).toEqual([]);
  });

  it('n’insiste pas sur une vidéo illisible', async () => {
    const run = vi.fn(async (n: number) => {
      if (n === 1) throw new YoutubeError('format', 'x');
      return n;
    });
    expect(await pool(range(3), run)).toMatchObject({ end: 'done', failed: [1] });
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('s’arrête quand YouTube bloque', async () => {
    const run = vi.fn(async () => {
      throw new YoutubeError('blocked', '429');
    });
    expect(await pool(range(200), run)).toMatchObject({ end: 'blocked', reason: 'blocked' });
    expect(run.mock.calls.length).toBeLessThan(20);
    const offline = async () => Promise.reject(new YoutubeError('offline', 'coupé'));
    expect(await pool(range(200), offline)).toMatchObject({ end: 'blocked', reason: 'offline' });
  });

  it('s’interrompt sur demande', async () => {
    const stop = new AbortController();
    const r = await pool(range(100), async (n) => {
      if (n === 5) stop.abort();
      return n;
    }, stop.signal);
    expect(r.end).toBe('aborted');
    expect(r.done.length).toBeLessThan(20);
  });

  it('accepte une liste vide', async () => expect((await pool([], async (n) => n)).end).toBe('done'));
});
