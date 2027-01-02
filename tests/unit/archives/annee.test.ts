import { lireStockage, stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Fiche } from '../../../archives/src/page/fiches';

const CLE = 'tse:archives:annee', JANVIER = new Date(2027, 0, 15, 20).getTime();
const f = (id: string, login = 'korbek', nom = 'Korbek'): Fiche => ({ id: id.padEnd(11, '0'), titre: `Vidéo ${id}`, duree: 3600, login, nom, avatar: '', chaine: `${nom} VOD` });
const ouvrir = async () => { vi.resetModules(); return (await import('../../../archives/src/page/annee')).annee; };
type Carnet = { noms: Record<string, string>; mois: Record<string, { t: Record<string, number>; finies: Record<string, number>; longue?: { titre: string; login: string; duree: number } }> };
const carnet = () => lireStockage(CLE) as Carnet;
let annee: Awaited<ReturnType<typeof ouvrir>>;
/** Une demi-seconde passe, et la vidéo avance d'autant, multiplié par la vitesse. */
const regarder = (x: Fiche, de: number, secondes: number, vitesse = 1) => { for (let i = 0; i <= secondes * 2; i++) { if (i) vi.advanceTimersByTime(500); annee.suivre(x, de + (i / 2) * vitesse); } };

beforeEach(async () => { stockage.clear(); vi.useFakeTimers({ now: JANVIER }); annee = await ouvrir(); });
afterEach(() => { vi.useRealTimers(); });

describe('le temps passé devant les archives', () => {
  it('se compte par chaîne et par mois, et s’écrit toutes les trente secondes et en partant', () => {
    regarder(f('a'), 0, 29);
    expect(carnet()).toBeNull();
    regarder(f('a'), 29, 1);
    expect(carnet().mois).toEqual({ '2027-01': { t: { korbek: 30 }, finies: {} } });
    regarder(f('a'), 30, 12);
    annee.quitter();
    annee.quitter();
    expect(carnet().mois['2027-01']!.t).toEqual({ korbek: 42 });
    expect(carnet().noms).toEqual({ korbek: 'Korbek' });
  });
  it('c’est votre temps, pas celui de la vidéo : deux fois plus vite, une minute reste une minute', () => {
    regarder(f('a'), 0, 60, 2);
    annee.quitter();
    expect(carnet().mois['2027-01']!.t.korbek).toBe(60);
  });
  it('ni un saut, ni un arrêt, ni un retour en arrière n’en est', () => {
    regarder(f('a'), 0, 10);
    vi.advanceTimersByTime(2000);
    annee.suivre(f('a'), 900);
    vi.advanceTimersByTime(2000);
    annee.suivre(f('a'), 100);
    vi.advanceTimersByTime(600_000);
    annee.suivre(f('a'), 100.5);
    regarder(f('a'), 100.5, 10);
    annee.quitter();
    expect(carnet().mois['2027-01']!.t.korbek).toBe(20);
  });
  it('passer à une autre chaîne rend à chacune ce qui lui revient', () => {
    regarder(f('a'), 0, 10);
    // La suivante s'ouvre là où l'autre en était : ce n'est pas de la lecture.
    vi.advanceTimersByTime(2000);
    regarder(f('b', 'nyxolia', 'Nyxolia'), 11, 5);
    annee.quitter();
    expect(carnet().mois['2027-01']!.t).toEqual({ korbek: 10, nyxolia: 5 });
  });
  it('vues en entier : leur nombre, et la plus longue du mois', () => {
    annee.finir(f('a'), 3600);
    annee.finir(f('b', 'nyxolia', 'Nyxolia'), 9000);
    annee.finir(f('c'), 5000);
    annee.finir(f('d'), undefined);
    expect(carnet().mois['2027-01']).toEqual({ t: {}, finies: { korbek: 3, nyxolia: 1 }, longue: { titre: 'Vidéo b', login: 'nyxolia', duree: 9000 } });
  });
  it('un autre onglet compte aussi : ses minutes restent', () => {
    regarder(f('a'), 0, 10);
    stockage.setItem(CLE, JSON.stringify({ noms: { selmie: 'Selmie' }, mois: { '2027-01': { t: { korbek: 100, selmie: 50 }, finies: { selmie: 1 } } } }));
    annee.quitter();
    expect(carnet()).toEqual({ noms: { selmie: 'Selmie', korbek: 'Korbek' }, mois: { '2027-01': { t: { korbek: 110, selmie: 50 }, finies: { selmie: 1 } } } });
  });
  it('douze mois sont gardés, les plus récents', () => {
    const mois = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`2026-${String(i + 1).padStart(2, '0')}`, { t: { korbek: i + 1 }, finies: {} }]));
    stockage.setItem(CLE, JSON.stringify({ noms: {}, mois }));
    annee.finir(f('a'), 60);
    expect(Object.keys(carnet().mois)).toEqual([...Object.keys(mois).slice(1), '2027-01']);
  });
  it('un stockage abîmé repart de rien, et une chaîne au nom piégeux se compte comme une autre', () => {
    for (const abime of ['pas du json', '[]', '3', '{"mois":[]}', '{"mois":{"2027-01":5},"noms":"x"}', '{"mois":{"2027-01":{"t":[1],"finies":{"constructor":"x"}}}}', '{"mois":{"2027-01":{"finies":[1]}}}']) {
      stockage.setItem(CLE, abime);
      annee.finir(f('a', 'constructor', 'Constructor'), 60);
      expect(carnet().mois['2027-01']!.finies, abime).toEqual({ constructor: 1 });
    }
  });
});
