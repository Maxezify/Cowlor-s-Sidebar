import '../../support/navigateur-nu';
import { describe, expect, it } from 'vitest';
import { partagee, ressemble } from '../../../archives/src/page/sienne';
import { ditVod, listeVod, nonOfficielle, RE_VOD } from '../../../archives/src/page/twitch';

/* Ce que les titres, les noms et les descriptions disent, dans les tournures relevées sur de vraies chaînes. Les noms sont inventés. */

it.each(['Korbek VOD', 'Korbek VODs', 'KorbekVods', 'Les Replays de Selmie', 'Rediffusions', 'Nyxolia — Rediffs', 'Tovarno Archives', 'Korbek Full Streams', 'Архив стримов'])(
  '« %s » parle de rediffusions', (nom) => expect(RE_VOD.test(nom)).toBe(true));
it.each(['Korbek', 'Vodka Party', 'Korbek Live', 'Best of', 'Le Duo du Soir'])(
  '« %s » n’en parle pas', (nom) => expect(RE_VOD.test(nom)).toBe(false));

describe('le titre d’une playlist', () => {
  it.each(['VOD', 'VOD Hollow Drift', 'Hollow Drift [VODs]', 'Rediffusions Twitch', 'Replays', 'Full streams', 'Lives complets', 'Archives des lives', 'Twitch archive', 'Past broadcasts'])(
    '« %s » est une playlist de rediffusions', (t) => expect(listeVod(t)).toBe(true));
  it.each(['Best of', 'VOD review', 'VOD reviews de vos parties', 'Vodka', 'Clips Twitch', 'Archives nationales', 'Hollow Drift'])(
    '« %s » n’en est pas une', (t) => expect(listeVod(t)).toBe(false));
});

describe('la description d’une chaîne', () => {
  it.each([
    'Toutes les VOD de mes streams !',
    'Rediffusions de mes lives sur Twitch',
    'Bienvenue !\nIci, les replays de Korbek.',
    'Archive of my Twitch streams',
  ])('« %s » : faite de rediffusions', (t) => expect(ditVod(t)).toBe(true));
  it.each([
    ['elles sont ailleurs', 'Les replays sont sur Twitch'],
    ['elles sont ailleurs', 'Les VOD sont disponibles sur ma chaîne Twitch'],
    ['une autre chaîne', 'Ma deuxième chaîne : les VOD'],
    ['une autre chaîne', 'Mes replays : https://www.youtube.com/@korbekvod'],
    ['une autre chaîne', 'VOD sur @korbekvod'],
    ['il n’y en a pas', 'Pas de VOD ici'],
    ['une date', 'Première VOD : 2010'],
    ['autre chose', 'The replay value of this game'],
    ['autre chose', 'Les archives de la région'],
    ['rien', 'Je joue à Hollow Drift'],
  ])('%s : « %s »', (_, t) => expect(ditVod(t)).toBe(false));
});

describe('une archive tenue par quelqu’un d’autre', () => {
  it.each(['Chaîne non officielle', 'Unofficial archive', 'Fan-made channel', 'Chaîne tenue par des fans', 'Managed by the community', 'Canal no oficial', 'Неофициальный канал', 'not affiliated with Korbek'])(
    '« %s » le dit', (t) => expect(nonOfficielle(t)).toBe(true));
  it.each(['Chaîne officielle de Korbek', 'Rediffusions de Korbek, pour ses fans', 'The official VOD channel'])(
    '« %s » : non', (t) => expect(nonOfficielle(t)).toBe(false));
});

describe('est-ce la sienne ?', () => {
  const qui = (login: string, nom = login) => ({ login, nom });

  it.each([
    ['korbek', ['Korbek VOD']], ['korbek_tv', ['Les lives de Korbek']], ['lunafjord', ['Fjord Replay']], ['mistervolt_', ['Mister Volt']],
    ['selmie', [undefined, '@selmie-vods']], ['nyxolia', ['NYXOLIA — Rediffs']], ['pog', ['Pog Replay']], ['korbeklive', ['KORBEK']],
  ])('%s : oui, %j', (login, noms) => expect(ressemble(qui(login), ...noms)).toBe(true));

  // « live » ou « VOD » en commun ne suffit pas.
  it.each([
    ['selmie', ['Le Duo du Soir VOD']], ['selmie', ['Ostrovik VOD', '@ostrovikvod']], ['korbeklive', ['Tovarno Live']],
    ['selmiestream', ['Ostrovik Stream Archives']], ['ab', ['Cabane VOD']], ['nyxolia', [undefined, undefined]],
  ])('%s : non, %j', (login, noms) => expect(ressemble(qui(login), ...noms)).toBe(false));

  it('un nom en idéogrammes se reconnaît aussi, à deux signes', () => {
    expect(ressemble(qui('hoshi_ch', '星野'), '星野アーカイブ')).toBe(true);
    expect(ressemble(qui('hoshi_ch', '星野'), '月島アーカイブ')).toBe(false);
  });

  it('une chaîne qui renvoie à deux pages Twitch est partagée, une seule fois la sienne ne l’est pas', () => {
    expect(partagee(qui('selmie'), ['selmie', 'ostrovik'])).toBe(true);
    expect(partagee(qui('selmie'), ['selmie'])).toBe(false);
  });
});
