import '../../support/navigateur-nu';
import { describe, expect, it } from 'vitest';
import { adresse, lireRoute, type Route } from '../../../archives/src/page/route.svelte';
import { lireAdresse } from '../../../archives/src/page/sources';
import { uc } from '../../support/youtube-questions';

describe('une adresse YouTube collée', () => {
  const C = uc('korbek'), P = 'PLrediffs0123456';

  it.each([
    [C, { genre: 'chaine', id: C }],
    [`https://www.youtube.com/channel/${C}`, { genre: 'chaine', id: C }],
    [`youtube.com/channel/${C}/videos`, { genre: 'chaine', id: C }],
    ['@KorbekVOD', { genre: 'demander', url: 'https://www.youtube.com/@KorbekVOD' }],
    ['https://m.youtube.com/@KorbekVOD?si=abc', { genre: 'demander', url: 'https://www.youtube.com/@KorbekVOD' }],
    // YouTube accepte les lettres de tous les alphabets dans un nom.
    ['@élodie', { genre: 'demander', url: `https://www.youtube.com/${encodeURI('@élodie')}` }],
    ['@шахматы_Корбек', { genre: 'demander', url: `https://www.youtube.com/${encodeURI('@шахматы_Корбек')}` }],
    ['https://www.youtube.com/c/Korbek', { genre: 'demander', url: 'https://www.youtube.com/c/Korbek' }],
    ['https://www.youtube.com/user/Korbek/playlists', { genre: 'demander', url: 'https://www.youtube.com/user/Korbek' }],
    [`https://www.youtube.com/playlist?list=${P}`, { genre: 'playlist', id: P }],
    [`https://www.youtube.com/watch?v=abcdefghijk&list=${P}`, { genre: 'playlist', id: P }],
    ['https://youtu.be/abcdefghijk?t=12', { genre: 'video', id: 'abcdefghijk' }],
    ['https://www.youtube.com/live/abcdefghijk', { genre: 'video', id: 'abcdefghijk' }],
    ['  https://www.youtube.com/watch?v=abcdefghijk  ', { genre: 'video', id: 'abcdefghijk' }],
  ])('%s', (brut, attendu) => expect(lireAdresse(brut)).toEqual(attendu));

  it.each(['', 'korbek', '@é l', '@a/b', 'https://www.twitch.tv/korbek', 'https://exemple.fr/@korbek', 'https://youtube.com.exemple.fr/@korbek', 'https://www.youtube.com/', 'https://www.youtube.com/feed/history', 'https://youtu.be/court', 'javascript:alert(1)'])(
    '« %s » n’en est pas une', (brut) => expect(lireAdresse(brut)).toBeUndefined());

  it('laisse de côté les listes qui n’existent que pour un compte, et garde la vidéo', () => {
    for (const liste of ['WLabcdefghij', 'LLabcdefghij', 'RDabcdefghij'])
      expect(lireAdresse(`https://www.youtube.com/watch?v=abcdefghijk&list=${liste}`)).toEqual({ genre: 'video', id: 'abcdefghijk' });
  });
});

describe('les adresses des pages', () => {
  const routes: Route[] = [
    { vue: 'archives', onglet: 'videos' },
    { vue: 'archives', onglet: 'playlists' },
    { vue: 'archives', onglet: 'jeux', jeu: '102' },
    { vue: 'chaine', login: 'korbek' },
    { vue: 'chaine', login: 'korbek', liste: 'PLrediffs0123456' },
    { vue: 'lecture', login: 'korbek', liste: 'PLrediffs0123456', video: 'abcdefghijk', t: 754 },
    { vue: 'lecture', video: 'abcdefghijk' },
    { vue: 'lecture', login: 'korbek', video: 'abcdefghijk', t: 0 },
    { vue: 'lecture', login: 'korbek', video: 'abcdefghijk', file: true },
  ];

  it('se relisent telles qu’on les a écrites', () => {
    for (const r of routes) expect(lireRoute(`https://www.twitch.tv${adresse(r)}`)).toEqual(r);
  });

  it('s’ouvrent sur « Chaînes favorites » ; les autres onglets ont la leur', () => {
    expect(adresse({ vue: 'archives', onglet: 'favoris' })).toBe('/directory?tse=archives');
    expect(lireRoute('https://www.twitch.tv/directory?tse=archives&onglet=autre')).toEqual({ vue: 'archives', onglet: 'favoris' });
    for (const onglet of ['videos', 'playlists', 'jeux', 'decouvrir', 'liste'] as const) expect(lireRoute(`https://www.twitch.tv${adresse({ vue: 'archives', onglet })}`)).toEqual({ vue: 'archives', onglet });
  });

  it('ne prennent rien d’autre : ni une page de Twitch, ni un paramètre mal formé', () => {
    expect(lireRoute('https://www.twitch.tv/directory?tse=archives&onglet=jeux&jeu=102')).toEqual({ vue: 'archives', onglet: 'jeux', jeu: '102' });
    for (const q of ['onglet=jeux&jeu=<b>', 'onglet=jeux&jeu=']) expect(lireRoute(`https://www.twitch.tv/directory?tse=archives&${q}`)).toEqual({ vue: 'archives', onglet: 'jeux' });
    expect(lireRoute('https://www.twitch.tv/directory?tse=archives&onglet=videos&jeu=102')).toEqual({ vue: 'archives', onglet: 'videos' });
    expect(lireRoute('https://www.twitch.tv/directory')).toBeUndefined();
    expect(lireRoute('https://www.twitch.tv/korbek?tse=archives')).toBeUndefined();
    expect(lireRoute('https://www.twitch.tv/directory?tse=archives&chaine=<b>&video=court')).toEqual({ vue: 'archives', onglet: 'favoris' });
    expect(lireRoute('https://www.twitch.tv/directory?tse=archives&video=abcdefghijk&t=-5')).toEqual({ vue: 'lecture', login: undefined, liste: undefined, video: 'abcdefghijk', t: undefined });
  });
});
