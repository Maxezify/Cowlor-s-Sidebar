import { stockage } from '../../support/navigateur-nu';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classees, DEMI_VIE, GARDEES, PEREMPTION, score } from '../../../archives/src/page/favoris.svelte';

const JOUR = 86_400_000;
const MIDI = new Date(2026, 5, 15, 12).getTime();
const il_y_a = (...jours: number[]) => jours.map((j) => MIDI - j * JOUR);
const poser = (visites: object, abonnements: object, suivies: string[]) => {
  stockage.setItem('tse:visits', JSON.stringify(visites));
  stockage.setItem('tse:subs', JSON.stringify(abonnements));
  stockage.setItem('tse:roster', JSON.stringify(Object.fromEntries(suivies.map((l) => [l, MIDI]))));
};
const noms = (tri?: 'visites' | 'abonnements') => classees(tri).map((x) => x.login);

beforeEach(() => { stockage.clear(); vi.useFakeTimers({ now: MIDI }); });
afterEach(() => { vi.useRealTimers(); });

describe('les chaînes favorites', () => {
  it('comptent les visites comme la barre : mêmes demi-vie, nombre de visites et durée d’un abonnement', () => {
    const contenu = readFileSync(new URL('../../../content.js', import.meta.url), 'utf8');
    const reglage = (nom: string) => Number(new RegExp(`^ +${nom}: *(\\d+),`, 'm').exec(contenu)?.[1]);
    expect([DEMI_VIE, GARDEES, PEREMPTION]).toEqual([reglage('VISIT_HALFLIFE_DAYS'), reglage('VISIT_ROLLING_N'), reglage('SUBS_TTL_DAYS')]);
  });

  it('une visite perd la moitié de son poids en sept jours ; les vingt dernières comptent, et rien d’illisible', () => {
    expect(score(il_y_a(0, 7, 14), MIDI)).toBeCloseTo(1.75);
    expect(score(Array.from({ length: 30 }, () => MIDI), MIDI)).toBe(20);
    expect(score([null, 'x', -4, MIDI + JOUR], MIDI)).toBe(1);
    for (const v of [undefined, null, 'x', {}]) expect(score(v, MIDI)).toBe(0);
  });

  it('un seul classement : la plus regardée d’abord, puis l’abonnement le plus ancien', () => {
    poser({ korbek: il_y_a(1, 2), lunafjord: il_y_a(0), nyxolia: il_y_a(1, 1, 1) }, { lunafjord: [1, MIDI, 4], selmie: [1, MIDI, 3], petitorage: [1, MIDI, 30], ostrovik: [1, MIDI] },
      ['korbek', 'lunafjord', 'nyxolia', 'selmie', 'petitorage', 'ostrovik', 'tovarno']);
    expect(noms()).toEqual(['nyxolia', 'korbek', 'lunafjord', 'petitorage', 'selmie', 'ostrovik']);
    expect(classees().filter((x) => x.abonne).map((x) => x.login)).toEqual(['lunafjord', 'petitorage', 'selmie', 'ostrovik']);
  });

  it('« Abonnements d’abord » : tous passent devant, et chaque moitié garde son ordre', () => {
    poser({ korbek: il_y_a(1, 2), lunafjord: il_y_a(0) }, { lunafjord: [1, MIDI, 4], petitorage: [1, MIDI, 30] }, ['korbek', 'lunafjord', 'petitorage']);
    expect(noms('abonnements')).toEqual(['lunafjord', 'petitorage', 'korbek']);
  });

  it('une chaîne que l’on ne suit pas n’y vient jamais, si regardée soit-elle', () => {
    poser({ korbek: il_y_a(3), tovarno: il_y_a(0, 0, 0) }, { ostrovik: [1, MIDI, 50] }, ['korbek']);
    expect(noms()).toEqual(['korbek']);
  });

  it('un abonnement compte tant qu’il court : jusqu’au soir de son dernier jour s’il ne se renouvelle pas', () => {
    poser({}, {
      korbek: [0, MIDI, 9],                                             // plus abonné
      nyxolia: [1, MIDI - 121 * JOUR],                                  // pas revu depuis trop longtemps
      selmie: [1, MIDI, 2, 0, 'gifts', new Date(2026, 5, 14).getTime()],    // offert, fini hier
      ostrovik: [1, MIDI, 2, 0, 'paid', new Date(2026, 5, 14).getTime(), 1], // payé, pas renouvelé, fini hier
      petitorage: [1, MIDI, 5, 0, 'gifts', new Date(2026, 5, 15).getTime()], // offert, finit aujourd'hui
      lunafjord: [1, MIDI, 8, 0, 'paid', new Date(2026, 5, 14).getTime()],   // un anniversaire, pas une fin
    }, ['korbek', 'nyxolia', 'selmie', 'ostrovik', 'petitorage', 'lunafjord']);
    expect(noms()).toEqual(['lunafjord', 'petitorage']);
  });

  it('un stockage vide, ou illisible, n’en donne aucune', () => {
    expect(classees()).toEqual([]);
    poser({}, {}, ['korbek']);
    for (const abime of ['{', 'null', '[]', '"x"', '{"korbek":7}']) {
      stockage.setItem('tse:visits', abime);
      stockage.setItem('tse:subs', abime);
      expect(classees()).toEqual([]);
    }
  });
});
