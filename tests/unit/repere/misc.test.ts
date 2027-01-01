import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanExpressions } from '../../../archives/repere/lib/ai';
import { fill } from '../../../archives/src/langues/i18n.svelte';
import { pieces } from '../../../archives/repere/lib/snippet';

describe('textes', () => {
  it('accordent au nombre', () => {
    expect(fill('{n} {n|passage|passages}', { n: 0 }, 'fr')).toBe('0 passage');
    expect(fill('{n} {n|passage|passages}', { n: 0 }, 'en')).toBe('0 passages');
    expect(fill('{n} {n|passage|passages}', { n: 2 }, 'fr')).toBe('2 passages');
    // Le polonais et le russe ont trois formes.
    expect([1, 3, 5, 22].map((n) => fill('{n|film|filmy|filmów}', { n }, 'pl'))).toEqual(['film', 'filmy', 'filmów', 'filmy']);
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
