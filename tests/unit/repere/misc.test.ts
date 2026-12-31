import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanExpressions } from '../../../archives/repere/lib/ai';
import { dictionaries, fill } from '../../../archives/repere/lib/i18n';
import type { Follow } from '../../../archives/repere/lib/settings';
import { pieces } from '../../../archives/repere/lib/snippet';
import type { Transcript } from '../../../archives/repere/lib/types';
import { checkFollows, markSeen } from '../../../archives/repere/lib/watch';

describe('textes', () => {
  it('ont les mêmes variables en français et en anglais', () => {
    const variables = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    const { fr, en } = dictionaries;
    for (const key of Object.keys(fr) as (keyof typeof fr)[]) expect([key, variables(en[key])]).toEqual([key, variables(fr[key])]);
  });

  it('accordent au nombre', () => {
    const fr = new Intl.PluralRules('fr');
    expect(fill('{n} {n|passage|passages}', { n: 0 }, fr)).toBe('0 passage');
    expect(fill('{n} {n|passage|passages}', { n: 2 }, fr)).toBe('2 passages');
    expect(fill('« {word} »', { word: '$& {n}' })).toBe('« $& {n} »');
  });

  // Chez Repère, c'était sa propre fiche, en deux langues : ici, celle de l'extension, dans les douze.
  it('respectent les limites du Chrome Web Store', () => {
    const langues = readdirSync('_locales');
    expect(langues).toHaveLength(12);
    for (const lang of langues) {
      const m = JSON.parse(readFileSync(`_locales/${lang}/messages.json`, 'utf8'));
      expect(m.extName.message.length).toBeLessThanOrEqual(75);
      expect(m.extDescription.message.length).toBeLessThanOrEqual(132);
    }
  });
});

it('découpe un passage sans perdre de texte', () => {
  const cut = pieces('un budget serré', [[3, 9]]);
  expect(cut).toEqual([{ text: 'un ', marked: false }, { text: 'budget', marked: true }, { text: ' serré', marked: false }]);
  expect(pieces('budget', [[0, 6]])).toEqual([{ text: 'budget', marked: true }]);
});

it('nettoie les réponses de l’IA', () => {
  expect(cleanExpressions(['Faillite', 'faillite', ' dépôt  de bilan ', 'ok', 12, 'une phrase bien trop longue ici', 'échec | x'], 'échec')).toEqual([
    'Faillite', 'dépôt de bilan', 'échec x',
  ]);
  expect(cleanExpressions('non', 'x')).toEqual([]);
});

describe('veille', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const hour = 3_600_000;
  const follow = (query: string, seen: string[] = [], channelId = 'UC1'): Follow => ({ channelId, channel: 'Atelier', query, seen });
  const lines = (videoId: string, ...texts: string[]): Transcript => ({
    videoId, lang: 'fr', starts: texts.map((_, i) => i * 10), texts, chapters: [], fetchedAt: 0,
  });

  it('ne regarde que les nouveautés, et attend les sous-titres tardifs', async () => {
    const asked: string[] = [];
    const report = await checkFollows(
      [follow('budget', ['vieux']), follow('jardin', ['vieux'])],
      {
        feed: async () => [
          { id: 'neuf', title: 'Neuf', publishedAt: now - hour },
          { id: 'attente', title: 'Sans sous-titres', publishedAt: now - hour },
          { id: 'muet', title: 'Toujours sans', publishedAt: now - 72 * hour },
          { id: 'vieux', title: 'Vieux', publishedAt: now - 99 * hour },
        ],
        transcript: async (id) => (asked.push(id), id === 'neuf' ? lines(id, 'voici le budget', 'encore le budget') : lines(id)),
      },
      now,
    );
    expect(asked).toEqual(['neuf', 'attente', 'muet']);
    expect(report.alerts).toMatchObject([{ videoId: 'neuf', query: 'budget', count: 2 }]);
    expect(report.seen).toEqual([{ channelId: 'UC1', ids: ['neuf', 'muet'] }]);
    expect(markSeen([follow('budget', ['vieux'])], report.seen)[0]!.seen).toEqual(['neuf', 'muet', 'vieux']);
  });

  it('continue quand une chaîne est injoignable', async () => {
    const report = await checkFollows([follow('budget', [], 'UCpanne'), follow('budget', [], 'UC2')], {
      feed: async (id) => {
        if (id === 'UCpanne') throw new Error('panne');
        return [{ id: 'a', title: 'A', publishedAt: now }];
      },
      transcript: async (id) => lines(id, 'le budget'),
    }, now);
    expect(report.alerts).toHaveLength(1);
  });
});
