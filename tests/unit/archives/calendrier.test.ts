import { describe, expect, it, vi } from 'vitest';
import { AUTOUR, autourDe, fourchette, ilYaNAns, JOUR, QUESTIONS, situer, type Datee } from '../../../archives/src/page/calendrier';

const LU = new Date(2026, 11, 31, 15).getTime();
/** L'âge, tel que YouTube l'arrondit. */
const age = (j: number): string => (j < 7 ? `il y a ${j} jours` : j < 30 ? `il y a ${Math.floor(j / 7)} semaines` : j < 365 ? `il y a ${Math.min(11, Math.floor(j / 30))} mois` : `il y a ${Math.floor(j / 365)} ans`);
/** Une chaîne qui publie tous les `pas` jours, de la plus récente à la plus ancienne. */
const chaine = (n: number, pas: number): (Datee & { j: number })[] => Array.from({ length: n }, (_, i) => { const j = Math.round(1 + i * pas); return { id: `v${i}`, j, entre: fourchette(age(j), LU)! }; });
const jour = (j: number): number => new Date(2026, 11, 31 - j).getTime();
const dateur = (l: { id: string; j: number }[]) => vi.fn(async (id: string) => jour(l.find((v) => v.id === id)!.j));

describe('ce que couvre un âge arrondi', () => {
  it.each(['il y a 5 heures', 'il y a 3 jours', '2 weeks ago', 'il y a 11 mois', 'Streamed 1 year ago', 'il y a 4 ans'])('« %s »', (dit) => {
    const [de, a] = fourchette(dit, LU)!;
    expect(de).toBeLessThan(a);
  });
  it('la vraie date y est toujours, de trois jours à cinq ans', () => {
    for (let j = 3; j < 1900; j++) { const [de, a] = fourchette(age(j), LU)!, vraie = LU - j * JOUR; expect(vraie >= de && vraie <= a, `${j} jours, « ${age(j)} »`).toBe(true); }
  });
  it('un jour de marge de chaque côté : YouTube et cet ordinateur ne changent pas de jour à la même heure', () => expect(fourchette('il y a 3 jours', LU)).toEqual([LU - 5 * JOUR, LU - 2 * JOUR]));
  it('rien pour ce qui n’est pas un âge', () => expect(fourchette('12 k vues', LU)).toBeUndefined());
});

describe('la date probable d’une vidéo', () => {
  it.each([[200, 3.3], [90, 9], [400, 1]])('%i vidéos, une tous les %f jours : jamais hors de son âge, toujours de la plus récente à la plus ancienne, et juste à un mois près', (n, pas) => {
    const l = chaine(n, pas), d = situer(l);
    d.forEach((t, i) => {
      expect(t >= l[i]!.entre[0] && t <= l[i]!.entre[1]).toBe(true);
      if (i) expect(t).toBeLessThanOrEqual(d[i - 1]!);
      if (l[i]!.j > 30) expect(Math.abs(t - (LU - l[i]!.j * JOUR)), `${l[i]!.j} jours`).toBeLessThan(30 * JOUR);
    });
  });
  it('un jour connu est rendu tel quel, et rapproche ses voisines', () => {
    const l = chaine(300, 3), vrai = (i: number) => jour(l[i]!.j), ecart = (d: number[]) => Math.abs(d[171]! - vrai(171));
    const [sans, avec] = [situer(l), situer(l, new Map([['v170', vrai(170)]]))];
    expect(avec[170]).toBe(vrai(170));
    expect(ecart(avec)).toBeLessThanOrEqual(ecart(sans));
    expect(ecart(avec)).toBeLessThan(4 * JOUR);
  });
  it('une chaîne restée deux ans sans publier : chacune reste dans son âge, de part et d’autre du trou', () => {
    const l = [5, 10, 800, 830].map((j, i) => ({ id: `v${i}`, j, entre: fourchette(age(j), LU)! }));
    situer(l).forEach((t, i) => expect(t >= l[i]!.entre[0] && t <= l[i]!.entre[1], `${l[i]!.j} jours`).toBe(true));
  });
  it('le jour exact l’emporte sur l’âge, même s’ils se contredisent', () => expect(situer(chaine(10, 3), new Map([['v4', LU - 99 * JOUR]]))[4]).toBe(LU - 99 * JOUR));
  it('une liste vide n’en a pas', () => expect(situer([])).toEqual([]));
});

describe('ce jour-là', () => {
  it.each([[1, 300, 3.3], [1, 300, 1.7], [2, 400, 2.1], [3, 200, 6]])('il y a %i an(s), parmi %i vidéos, une tous les %f jours : toutes celles à trois jours près, et elles seules', async (n, combien, pas) => {
    const l = chaine(combien, pas), dater = dateur(l), cible = ilYaNAns(n, LU);
    const attendues = l.filter((v) => Math.abs(jour(v.j) - cible) <= AUTOUR * JOUR).map((v) => v.id).sort();
    const vues = await autourDe(l, cible, dater);
    expect(attendues.length).toBeGreaterThan(0);
    expect(vues.map((x) => x.video.id).sort()).toEqual(attendues);
    expect(vues.every((x) => x.jour === jour((x.video as { j: number } & Datee).j))).toBe(true);
    expect(dater.mock.calls.length).toBeLessThanOrEqual(QUESTIONS);
  });
  it('une chaîne qui publie deux fois par jour : huit questions, pas une de plus, et le jour même passe avant ses voisins', async () => {
    const l = chaine(900, 0.5), dater = dateur(l), cible = ilYaNAns(1, LU), vues = await autourDe(l, cible, dater);
    expect(dater).toHaveBeenCalledTimes(QUESTIONS);
    expect(vues.filter((x) => x.jour === cible)).toHaveLength(2);
    expect(vues.length).toBeGreaterThanOrEqual(5);
  });
  it('rien ce jour-là : deux questions suffisent à le savoir, et rien n’est inventé', async () => {
    const l = chaine(40, 40), dater = dateur(l), cible = ilYaNAns(1, LU);
    expect(l.some((v) => Math.abs(jour(v.j) - cible) <= AUTOUR * JOUR)).toBe(false);
    expect(await autourDe(l, cible, dater)).toEqual([]);
    expect(dater.mock.calls.length).toBeLessThanOrEqual(3);
  });
  it('une chaîne plus jeune que cela ne coûte aucune question', async () => {
    const l = chaine(100, 2), dater = dateur(l);
    expect(await autourDe(l, ilYaNAns(2, LU), dater)).toEqual([]);
    expect(dater).not.toHaveBeenCalled();
  });
  it('une vidéo sans jour n’est pas montrée, et n’arrête pas la recherche', async () => {
    const l = chaine(300, 3), vrai = dateur(l), cible = ilYaNAns(1, LU);
    const sans = (await autourDe(l, cible, vrai))[0]!.video.id;
    const vues = await autourDe(l, cible, async (id) => (id === sans ? undefined : vrai(id)));
    expect(vues.length).toBeGreaterThan(0);
    expect(vues.map((x) => x.video.id)).not.toContain(sans);
  });
  it('le même jour, des années plus tôt, à minuit', () => expect(new Date(ilYaNAns(2, LU))).toEqual(new Date(2024, 11, 31)));
});
