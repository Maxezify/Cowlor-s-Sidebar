import { describe, expect, it } from 'vitest';
import { timeAt, toDoc, type Doc } from '../../../archives/repere/lib/search/corpus';
import { compile, searchDoc, type SearchOptions } from '../../../archives/repere/lib/search/engine';
import { Ear } from '../../../archives/repere/lib/search/fuzzy';
import { related, suggest } from '../../../archives/repere/lib/search/keywords';
import { eachWord, Vocabulary } from '../../../archives/repere/lib/search/vocabulary';
import { normalize, WORD } from '../../../archives/repere/lib/text/normalize';
import { isEmpty, parseQuery, splitMatcher } from '../../../archives/repere/lib/search/query';

const doc = (lines: string[], o: { id?: string; step?: number; duration?: number } = {}): Doc => {
  const step = o.step ?? 10;
  return toDoc(
    { id: o.id ?? 'video', title: 'Titre', duration: o.duration ?? lines.length * step },
    { videoId: o.id ?? 'video', lang: 'fr', starts: lines.map((_, i) => i * step), texts: lines, chapters: [], fetchedAt: 0 },
  );
};
const find = (d: Doc, q: string, o: Partial<SearchOptions> = {}) =>
  searchDoc(d, compile(parseQuery(q), { whole: false, near: 30, ...o }));
const marked = (hits: ReturnType<typeof find>) => hits.map((h) => h.marks.map(([a, b]) => h.text.slice(a, b)));

describe('parseQuery', () => {
  it('distingue mots, expressions, exclusions et choix', () => {
    expect(parseQuery('python "liste vide" -tuple java | rust')).toEqual({
      groups: [
        [{ text: 'python', kind: 'word' }],
        [{ text: 'liste vide', kind: 'exact' }],
        [{ text: 'java', kind: 'word' }, { text: 'rust', kind: 'word' }],
      ],
      excluded: [{ text: 'tuple', kind: 'word' }],
    });
  });

  it('accepte les guillemets français et ceux restés ouverts', () => {
    expect(parseQuery('« liste vide »').groups[0]).toEqual([{ text: 'liste vide', kind: 'exact' }]);
    expect(parseQuery('"liste vi').groups[0]).toEqual([{ text: 'liste vi', kind: 'exact', open: true }]);
  });

  it.each(['', '  ', '"', '-', '|', '| |', '- -', '?!', '""'])('« %s » est une requête vide', (q) =>
    expect(isEmpty(parseQuery(q))).toBe(true));

  it('garde le trait d’union interne', () => expect(parseQuery('peut-être').groups).toHaveLength(1));
});

describe('searchDoc', () => {
  const python = doc([
    'Bonjour, on va parler de Python et des listes.',
    'Une liste vide se crée avec deux crochets.',
    'Les dictionnaires, c’est autre chose.',
    'Un article sur l’art de coder à l’École.',
    'Python encore, avec un tuple.',
  ]);

  it('trouve sans tenir compte des accents ni des majuscules', () => {
    expect(marked(find(python, 'ecole'))).toEqual([['École']]);
    expect(marked(find(python, 'ÉCOLE'))).toEqual([['École']]);
  });

  it('trouve le pluriel depuis le singulier, et l’inverse', () => {
    expect(marked(find(python, 'liste'))).toEqual([['listes'], ['liste']]);
    expect(marked(find(python, 'listes'))).toEqual([['listes'], ['liste']]);
    expect(marked(find(python, 'liste', { whole: true }))).toEqual([['listes'], ['liste']]);
  });

  it('« mot entier » écarte les mots plus longs', () => {
    expect(marked(find(python, 'art'))).toEqual([['article', 'art']]);
    expect(marked(find(python, 'art', { whole: true }))).toEqual([['art']]);
  });

  it('ne coupe jamais un mot par le milieu', () => expect(find(python, 'ython')).toEqual([]));

  it('respecte l’ordre d’une expression exacte, même entre deux lignes', () => {
    expect(marked(find(python, '"liste vide"'))).toEqual([['liste vide']]);
    expect(find(python, '"vide liste"')).toEqual([]);
    const [hit] = find(python, '"listes une liste"');
    expect(hit).toMatchObject({ line: 0, lastLine: 1 });
    expect(hit!.marks.map(([a, b]) => hit!.text.slice(a, b))).toEqual(['listes', 'Une liste']);
  });

  it('exige tous les mots, assez proches', () => {
    expect(find(python, 'python tuple')).toHaveLength(1);
    expect(find(python, 'python crochets')).toHaveLength(1);
    expect(find(python, 'dictionnaires absent')).toEqual([]);
    expect(find(python, 'crochets tuple', { near: 10 })).toEqual([]);
    expect(find(python, 'crochets tuple', { near: 60 })).toHaveLength(1);
  });

  it('« toute la vidéo » montre chaque mot si tous sont présents', () => {
    expect(find(python, 'crochets tuple', { near: Infinity })).toHaveLength(2);
    expect(find(python, 'crochets absent', { near: Infinity })).toEqual([]);
  });

  it('exclut les passages voisins d’un mot banni', () => {
    expect(find(python, 'python')).toHaveLength(2);
    expect(find(python, 'python -tuple').map((h) => h.line)).toEqual([0]);
    expect(find(python, 'python -tuple', { near: Infinity })).toEqual([]);
  });

  it('accepte l’un ou l’autre', () => expect(find(python, 'dictionnaires | crochets')).toHaveLength(2));

  it('relie œ et oe', () => {
    const d = doc(['Un coup au cœur', 'et un autre au coeur']);
    expect(marked(find(d, 'coeur'))).toEqual([['cœur'], ['coeur']]);
    expect(marked(find(d, 'cœur'))).toEqual([['cœur'], ['coeur']]);
  });

  it('comprend C++, node.js et aujourd’hui', () => {
    const d = doc(['Le C++ et le C sont différents', 'avec node.js aujourd’hui', 'vitamine C']);
    expect(marked(find(d, 'c++'))).toEqual([['C++']]);
    expect(marked(find(d, 'nodejs'))).toEqual([]);
    expect(marked(find(d, 'node.js'))).toEqual([['node.js']]);
    expect(marked(find(d, "aujourd'hui"))).toEqual([['aujourd’hui']]);
  });

  it('cherche dans une langue sans espaces', () => {
    const d = doc(['今日は天気がいいです', '明日の天気は']);
    expect(marked(find(d, '天気'))).toEqual([['天気'], ['天気']]);
  });

  it('ne prend pas les signes spéciaux pour des motifs', () => {
    expect(() => find(python, '(python')).not.toThrow();
    expect(find(python, '(python')).toHaveLength(2);
    expect(find(python, 'p.thon')).toEqual([]);
  });

  it('ne compte qu’une fois un mot couvert par deux termes', () => {
    const [hit] = find(python, 'python pyth');
    expect(hit).toMatchObject({ count: 1 });
    expect(hit!.marks).toHaveLength(1);
  });

  it('regroupe et classe les passages riches en mode dense', () => {
    const d = doc(['échec puis faillite', 'rien', 'rien', 'rien', 'rien', 'rien', 'un échec'], { step: 20 });
    const hits = find(d, 'échec | faillite', { dense: true });
    expect(hits).toHaveLength(2);
    expect(hits[0]!.score).toBeGreaterThan(hits[1]!.score);
  });

  it('supporte une vidéo sans texte', () => expect(find(doc([]), 'python')).toEqual([]));
});

describe('timeAt', () => {
  it('avance dans la ligne au rythme de la parole', () => {
    const d = doc(['un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze', 'fin']);
    expect(timeAt(d, 0)).toBe(0);
    expect(timeAt(d, d.raw.indexOf('huit'))).toBeGreaterThan(3);
    expect(timeAt(d, d.raw.indexOf('quinze'))).toBeLessThan(10);
  });

  it('ne se laisse pas étirer par un long silence', () => {
    const d = doc(['trois mots ici', 'suite'], { step: 300 });
    expect(timeAt(d, d.raw.indexOf('ici'))).toBeLessThan(5);
  });
});

describe('oreille tolérante', () => {
  const soundalikes = (docs: Doc[], word: string) => {
    const vocabulary = new Vocabulary();
    const ear = new Ear(word, vocabulary);
    for (const d of docs) {
      ear.hear(vocabulary.absorb(d));
      ear.hearPairs(d);
    }
    ear.settle();
    return ear.variants();
  };
  const heard = doc([
    'Le président Zelinski a parlé', 'puis Zelinski encore et Zelen ski aussi', 'on installe cubernetes et cuber netes',
    'chat GPT répond', 'une piste et une liste',
  ]);
  it('propose les graphies réellement entendues', () => {
    expect(soundalikes([heard], 'Zelensky')).toEqual([{ text: 'zelinski', count: 2 }, { text: 'zelen ski', count: 1 }]);
    expect(soundalikes([heard], 'kubernetes').map((v) => v.text)).toEqual(['cuber netes', 'cubernetes']);
  });
  it('ne propose rien pour un mot court ou courant', () => {
    expect(soundalikes([heard], 'IA')).toEqual([]);
    expect(soundalikes([heard], 'liste')).toEqual([]);
  });
  it('retrouve un mot coupé en deux', () => {
    const q = compile(parseQuery('chatgpt'), { whole: false, near: 30 }, [[splitMatcher('chatgpt')]]);
    expect(marked(searchDoc(heard, q))).toEqual([['chat GPT']]);
  });
});

describe('vocabulaire', () => {
  const listen = (docs: Doc[]) => {
    const vocabulary = new Vocabulary();
    docs.forEach((d) => vocabulary.absorb(d));
    return vocabulary;
  };
  it('découpe comme le motif de référence', () => {
    const text = normalize("L'été, 3 ans : cœur-à-cœur… 天気 naïve_mot\n« fin »");
    const found: [string, number][] = [];
    eachWord(text, (w, at) => found.push([w, at]));
    expect(found).toEqual([...text.matchAll(WORD)].map((m) => [m[0], m.index]));
  });
  it('compte mots et vidéos, sans relire deux fois la même', () => {
    const a = doc(['un chat, un chien']);
    const v = listen([a, a, doc(['un oiseau'], { id: 'b' })]);
    expect([v.count('un'), v.videos('un'), v.size]).toEqual([3, 2, 6]);
  });
});

describe('mots suggérés', () => {
  const suggestFrom = (docs: Doc[]) => {
    const vocabulary = new Vocabulary();
    docs.forEach((d) => vocabulary.absorb(d));
    return suggest(docs, vocabulary);
  };
  const lines = Array.from({ length: 12 }, (_, i) => [
    'alors les Fractales sont vraiment belles et la géométrie aussi',
    'on dessine une fractale avec la géométrie de Mandelbrot [Musique]',
    'et donc voilà ce que l’on peut dire de plus dans cette vidéo',
  ][i % 3]!);

  it('préfère les mots du sujet aux mots courants', () => {
    const found = suggestFrom([doc(lines)]).map((k) => k.text);
    expect(found).toEqual(expect.arrayContaining(['géométrie', 'Mandelbrot']));
    expect(found.some((w) => /fractale/i.test(w))).toBe(true);
    expect(found).not.toEqual(expect.arrayContaining(['vraiment']));
    expect(found).not.toEqual(expect.arrayContaining(['Musique']));
  });

  it('compte singulier et pluriel ensemble', () => {
    expect(suggestFrom([doc(lines)]).find((k) => /fractale/i.test(k.text))!.count).toBe(8);
  });

  it('trouve les mots associés à un passage', () => {
    const d = doc([...lines, ...Array.from({ length: 40 }, () => 'recette tarte pommes farine sucre beurre')]);
    const places = find(d, 'fractale');
    const vocabulary = new Vocabulary();
    vocabulary.absorb(d);
    const found = related(new Map([['video', d]]), vocabulary, places, new Set(['fractale', 'fractales'])).map((k) => k.text);
    expect(found).toContain('géométrie');
    expect(found).not.toContain('farine');
  });
});
