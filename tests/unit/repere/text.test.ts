import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../../../archives/repere/lib/text/language';
import { inflections, normalize } from '../../../archives/repere/lib/text/normalize';
import { editDistance, phoneticKey, soundsLike } from '../../../archives/repere/lib/text/phonetic';

describe('normalize', () => {
  it('retire accents et majuscules', () => {
    expect(normalize('Élève où ça ? ÇA')).toBe('eleve ou ca ? ca');
    expect(normalize('L’été')).toBe("l'ete");
  });

  it.each(['İstanbul ß ﬁn', 'e\u0301te\u0301', 'cœur 한국어 हिन्दी', '😀 déjà 👩‍👩‍👧', 'Ω ŉ ǰ', ''])(
    'conserve la longueur de « %s »',
    (s) => expect(normalize(s)).toHaveLength(s.length),
  );
});

describe('inflections', () => {
  it.each([
    ['liste', 'listes'], ['cheval', 'chevaux'], ['travail', 'travaux'], ['bateau', 'bateaux'],
    ['jeu', 'jeux'], ['story', 'stories'], ['box', 'boxes'],
  ])('relie %s et %s dans les deux sens', (one, many) => {
    expect(inflections(one)).toContain(many);
    expect(inflections(many)).toContain(one);
  });

  it('laisse les mots courts et les nombres tranquilles', () => {
    expect(inflections('ia')).toEqual(['ia']);
    expect(inflections('2024')).toEqual(['2024']);
  });
});

describe('phonétique', () => {
  it.each([
    ['kubernetes', 'cubernetes'], ['mbappe', 'mbape'], ['wembanyama', 'vembanyama'], ['philippe', 'filipe'],
    ['zelensky', 'zelinski'], ['schwarzenegger', 'chwarzeneger'], ['tensorflow', 'tensorflo'],
  ])('%s ressemble à %s', (a, b) => expect(soundsLike(a, b)).toBe(true));

  it.each([
    ['liste', 'piste'], ['chat', 'char'], ['python', 'piston'], ['marketing', 'marchandise'], ['macron', 'micro'],
  ])('%s ne ressemble pas à %s', (a, b) => expect(soundsLike(a, b)).toBe(false));

  it('ne renvoie jamais une clé vide', () => {
    for (const w of ['et', 'es', 'h', 'eau', 'a', 'du']) expect(phoneticKey(w)).not.toBe('');
  });

  it('compte une inversion comme une seule faute', () => {
    expect(editDistance('python', 'pyhton', 2)).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBe(2);
  });
});

describe('detectLanguage', () => {
  it.each([
    ['fr', 'alors dans cette video nous allons voir comment on peut faire pour que les choses soient plus simples et avec des exemples'],
    ['en', 'so in this video we are going to look at how you can make the things that you want with a few lines of code and it is easy'],
    ['es', 'en este video vamos a ver como se puede hacer para que las cosas sean mas simples y con muchos ejemplos para todos'],
  ])('reconnaît %s', (lang, text) => expect(detectLanguage(text)).toBe(lang));

  it('se tait quand le texte est trop court', () => expect(detectLanguage('bonjour a tous')).toBeUndefined());
});
