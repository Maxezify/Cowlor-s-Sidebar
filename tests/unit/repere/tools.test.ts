import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetForTests } from '../../../archives/repere/lib/cache';
import { latest } from '../../../archives/repere/lib/latest';
import { letterOf, sortKey } from '../../../archives/repere/lib/search/letters';
import { SearchSession } from '../../../archives/repere/lib/search/session';
import type { Proof } from '../../../archives/repere/lib/search/quote';
import { channelAddress, listVideos } from '../../../archives/repere/lib/youtube/listing';
import { YoutubeError } from '../../../archives/repere/lib/youtube/errors';
import { threeTopics } from '../../support/repere/speech';

beforeEach(resetForTests);
const DAY = 86_400_000;

async function session(videos: Record<string, string[]>) {
  const s = new SearchSession(() => {});
  for (const [id, texts] of Object.entries(videos)) {
    await s.add({ id, title: id, duration: texts.length * 10 }, { videoId: id, lang: 'fr', starts: texts.map((_, i) => i * 10), texts, chapters: [], fetchedAt: 0 });
  }
  return s;
}

describe('vérifier une citation', () => {
  const discours = [
    'bonjour à toutes et à tous et merci d’être venus si nombreux',
    'je vous le dis franchement, nous ne fermerons pas la bibliothèque du quartier',
    'elle accueille euh vingt mille lecteurs par an et ce chiffre augmente',
    'le reste du budget ira aux écoles, c’est une promesse que nous tiendrons',
  ];
  const first = async (text: string) => {
    const s = await session({ discours, autre: ['on parle ici de cuisine et de recettes de famille', 'la bibliothèque du salon est en bois'] });
    const found = await s.verify(text);
    return found === 'short' ? found : (found[0] as Proof | undefined);
  };
  const proof = async (text: string) => (await first(text)) as Proof;
  const changes = (p: Proof) => p.pieces.filter((x) => x.change !== 'same').map((x) => `${x.change}:${x.asked ?? ''}/${x.said ?? ''}`);

  it('confirme une phrase exacte, à cheval sur deux lignes, et la situe', async () => {
    const p = await proof('« Nous ne fermerons pas la bibliothèque du quartier : elle accueille 20 000 lecteurs »'.replace('20 000', 'vingt mille'));
    expect(p.verdict).toBe('exact');
    expect(p.hit.videoId).toBe('discours');
    expect(p.hit.time).toBeGreaterThan(12);
    expect(p.hit.time).toBeLessThan(16);
    expect(p.before).toContain('franchement');
    expect(p.after).toContain('par an');
    expect(p.alarms).toEqual([]);
  });

  it('montre le mot changé', async () => {
    const p = await proof('nous ne fermerons pas la piscine du quartier');
    expect(p.verdict).toBe('close');
    expect(changes(p)).toEqual(['changed:piscine/bibliothèque']);
  });

  it('alerte sur une négation retirée', async () => {
    const p = await proof('je vous le dis franchement, nous fermerons la bibliothèque du quartier');
    expect(changes(p)).toEqual(['added:/ne', 'added:/pas']);
    expect(p.alarms).toEqual(['negation']);
    expect(p.verdict).not.toBe('exact');
  });

  it('alerte sur un nombre changé, et accepte chiffres ou lettres', async () => {
    expect((await proof('elle accueille trente mille lecteurs par an')).alarms).toEqual(['number']);
  });

  it('accepte une coupure annoncée, mais signale une coupure cachée', async () => {
    const honest = await proof('nous ne fermerons pas la bibliothèque du quartier […] le reste du budget ira aux écoles');
    expect(honest.verdict).toBe('exact');
    const hidden = await proof('elle accueille vingt mille lecteurs et ce chiffre augmente');
    expect(changes(hidden)).toEqual(['added:/par an']);
  });

  it('garde la ponctuation, et juge proche une longue phrase où un mot change', async () => {
    const p = await proof('Bonjour à toutes et à tous, et merci d’être arrivés si nombreux !');
    expect(p.verdict).toBe('close');
    expect(p.pieces.map((x) => `${x.beforeAsked ?? ''}${x.asked ?? ''}`).join('')).toBe('Bonjour à toutes et à tous, et merci d’être arrivés si nombreux');
    expect(changes(p)).toEqual(['changed:arrivés/venus']);
  });

  it('ne trouve pas une phrase inventée, et refuse trop peu de mots', async () => {
    expect(await first('les pingouins votent à droite quand la banquise recule')).toBeUndefined();
    expect(await first('nous ne')).toBe('short');
  });
});

describe('index de livre', () => {
  it('range noms et notions par ordre alphabétique, avec leurs moments', async () => {
    const s = new SearchSession(() => {});
    await s.add({ id: 'v', title: 'v', duration: 240 }, { videoId: 'v', lang: 'fr', starts: threeTopics.map((l) => l.start), texts: threeTopics.map((l) => l.text), chapters: [], fetchedAt: 0 });
    const book = await s.book();
    const entry = (text: string) => book.find((e) => e.text === text);
    expect(entry('Clair Obscur')).toMatchObject({ name: true, count: 2 });
    expect(entry('Clair Obscur')!.places[0]!.times.map(Math.round)).toEqual([81, 151]);
    expect(entry('Gustave')).toMatchObject({ name: true });
    expect(entry('Alpes')).toBeDefined();
    expect(entry('potager')).toMatchObject({ name: false });
    expect(book.map((e) => sortKey(e.text))).toEqual(book.map((e) => sortKey(e.text)).sort((a, b) => a.localeCompare(b)));
    // Ni verbe, ni mot de liaison, ni début de phrase.
    for (const word of ['Quand', 'Ensuite', 'Franchement', 'garde', 'demande']) expect(entry(word)).toBeUndefined();
  });

  it('rattache un nom de famille seul au nom complet', async () => {
    const s = await session({
      a: ['on reçoit Marie Curie dans notre laboratoire', 'ce que Curie a trouvé change tout', 'et Curie le savait'],
      b: ['la vie de Marie Curie en dix minutes', 'puis Curie part à Paris'],
    });
    const book = await s.book();
    expect(book.find((e) => e.text === 'Marie Curie')).toMatchObject({ count: 5, places: [{ videoId: 'a' }, { videoId: 'b' }] });
    expect(book.some((e) => e.text === 'Curie')).toBe(false);
  });

  it('ne prend pas un verbe pour une notion', async () => {
    const s = await session({ v: [
      'la couche détermine le résultat et cette couche garde un neurone', 'une couche détermine les valeurs',
      'chaque couche détermine la suite', 'ma couche détermine un signal', 'le neurone de la couche compte',
      'le neurone monte et le neurone descend', 'un neurone lourd',
    ] });
    const texts = (await s.book()).map((e) => e.text);
    expect(texts).toContain('couche');
    expect(texts).toContain('neurone');
    expect(texts.join(' ')).not.toContain('détermine');
  });

  it('ignore les articles pour classer', () => {
    expect(letterOf('The Last of Us')).toBe('L');
    expect(letterOf('Le Sphinx')).toBe('S');
    expect(letterOf('Écho')).toBe('E');
    expect(letterOf('Antonio')).toBe('A');
    expect(letterOf('7 Wonders')).toBe('#');
  });
});

describe('mots qui montent', () => {
  const now = Date.UTC(2026, 5, 1);
  const fill = 'on discute tranquillement de la semaine avec quelques amis autour de la table';
  const videos: Record<string, string[]> = {};
  const dates: [string, number][] = [];
  for (let n = 0; n < 30; n++) {
    const id = `v${String(n).padStart(2, '0')}`;
    // v00 est la plus ancienne ; une vidéo toutes les deux semaines.
    dates.push([id, now - (29 - n) * 14 * DAY]);
    videos[id] = [fill, n >= 22 ? 'je joue beaucoup à Clair Obscur avec ma manette en ce moment' : 'je répare mon Minitel dans le garage ce matin', fill];
  }

  it('trouve ce qui apparaît et ce qui disparaît, avec la première et la dernière fois', async () => {
    const s = await session(videos);
    const found = (await s.trends(dates, 91))!;
    expect(found.days).toBe(91);
    expect(found.recent + found.before).toBe(30);
    const up = found.rising.find((r) => r.text === 'Clair Obscur')!;
    expect(up).toMatchObject({ name: true, first: { videoId: 'v22' }, recent: found.recent });
    expect(Math.floor(up.first.time / 10)).toBe(1);
    expect(up.bins[0]).toBe(0);
    expect(up.bins.at(-1)).toBe(1);
    const down = found.falling.find((r) => r.text === 'Minitel')!;
    expect(down).toMatchObject({ last: { videoId: 'v21' }, recent: 0 });
    // Ce qui est dit partout ne monte ni ne descend.
    expect([...found.rising, ...found.falling].some((r) => /semaine|table|amis/.test(r.text))).toBe(false);
  });

  it('ne prend pas un changement de langue des sous-titres pour une mode', async () => {
    const s = new SearchSession(() => {});
    const when: [string, number][] = [];
    for (let n = 0; n < 40; n++) {
      const id = `m${String(n).padStart(2, '0')}`;
      // Les anciennes vidéos sont surtout lues en français, les récentes en anglais.
      const lang = (n < 20 ? n % 5 : (n + 1) % 5) ? (n < 20 ? 'fr' : 'en') : n < 20 ? 'en' : 'fr';
      const texts = lang === 'fr' ? ['on mesure la longueur du triangle', n > 31 ? 'Ada Lovelace arrive' : 'puis on trace le cercle'] : ['we measure the length of the triangle', n > 31 ? 'here comes Ada Lovelace' : 'then we draw the circle'];
      await s.add({ id, title: id, duration: 20 }, { videoId: id, lang, starts: [0, 10], texts, chapters: [], fetchedAt: 0 });
      when.push([id, now - (39 - n) * 14 * DAY]);
    }
    const found = (await s.trends(when, 91))!;
    expect(found.rising.map((r) => r.text)).toEqual(['Ada Lovelace']);
    expect(found.falling.map((r) => r.text)).not.toContain('longueur');
  });

  it('donne le même résultat quand les vidéos arrivent peu à peu', async () => {
    const whole = await session(videos);
    const s = new SearchSession(() => {});
    let n = 0;
    const partial: unknown[] = [];
    for (const [id, texts] of Object.entries(videos)) {
      await s.add({ id, title: id, duration: texts.length * 10 }, { videoId: id, lang: 'fr', starts: texts.map((_, i) => i * 10), texts, chapters: [], fetchedAt: 0 });
      // Des demandes qui se chevauchent, comme pendant une vraie lecture.
      if (++n % 7 === 0) partial.push(s.trends(dates, 91), s.book());
    }
    await Promise.all(partial);
    expect(await s.trends(dates, 91)).toEqual(await whole.trends(dates, 91));
    expect(await s.book()).toEqual(await whole.book());
    // Relue dans une autre langue, une vidéo ne compte pas deux fois.
    await s.add({ id: 'v00', title: 'v00', duration: 30 }, { videoId: 'v00', lang: 'fr', starts: [0], texts: ['je parle de Vercingétorix, oui de Vercingétorix'], chapters: [], fetchedAt: 0 });
    expect((await s.trends(dates, 91))!.falling.find((r) => r.text === 'Minitel')!.before).toBe(21);
  });

  it('choisit seul une période où comparer, et renonce s’il y a trop peu de vidéos', async () => {
    const s = await session(videos);
    const auto = (await s.trends(dates))!;
    expect(auto.recent).toBeGreaterThanOrEqual(6);
    expect(auto.choices).toContain(auto.days);
    expect(await s.trends(dates.slice(0, 5))).toBeUndefined();
    expect(await s.trends([])).toBeUndefined();
  });
});

describe('un seul calcul à la fois', () => {
  it('saute les demandes dépassées, mais jamais la dernière, même après une erreur', async () => {
    const done: number[] = [];
    let most = 0;
    let running = 0;
    const ask = latest(async (n: number) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      done.push(n);
      if (n === 1) throw new Error('raté');
    });
    const quiet = console.error;
    console.error = () => {};
    for (let n = 1; n <= 50; n++) ask(n);
    await new Promise((r) => setTimeout(r, 60));
    console.error = quiet;
    expect(done).toEqual([1, 50]);
    expect(most).toBe(1);
  });
});

describe('désigner et parcourir une chaîne', () => {
  it('comprend un nom, une adresse ou un identifiant', () => {
    const id = 'UCatelieratelieratelier1';
    expect(channelAddress('@atelier')).toBe('https://www.youtube.com/@atelier');
    expect(channelAddress('Mon Atelier')).toBe('https://www.youtube.com/@MonAtelier');
    expect(channelAddress('https://www.youtube.com/@atelier/videos?x=1')).toBe('https://www.youtube.com/@atelier');
    expect(channelAddress(`youtube.com/channel/${id}`)).toBe(id);
    expect(channelAddress(id)).toBe(id);
    expect(channelAddress('https://example.com/@atelier')).toBeUndefined();
    expect(channelAddress('  ')).toBeUndefined();
  });

  it('retrouve l’identifiant, suit les pages et réessaie après un refus', async () => {
    let refusals = 1;
    const call = (async (method: string, params: any) => {
      if (method === 'channel') return 'UCatelieratelieratelier1';
      if (refusals-- > 0) throw new YoutubeError('retry', 'non');
      return 'listId' in params.target
        ? { title: 'Uploads', owner: 'Atelier', videos: [{ id: 'a', title: 'A' }], continuation: 'suite' }
        : { videos: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] };
    }) as never;
    const steps = [];
    for await (const step of listVideos({ scope: 'channel', key: 'https://www.youtube.com/@atelier', title: '?' }, call, 'fr', new AbortController().signal)) steps.push(step);
    expect(steps.map((s) => s.videos.map((v) => v.id))).toEqual([['a'], ['a', 'b']]);
    expect(steps[1]).toMatchObject({ key: 'UCatelieratelieratelier1', title: 'Atelier' });
    expect(steps[1]!.videos[1]!.channel).toBe('Atelier');
  });
});
