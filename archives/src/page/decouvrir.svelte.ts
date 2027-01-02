/* L'onglet « Découvrir » : ce que vos chaînes mettaient en ligne ce jour-là les années passées, et les vidéos où deux d'entre elles jouent ensemble. */
import { kindOf } from '@/lib/youtube/errors';
import { AUTOUR, autourDe, ilYaNAns, JOUR } from './calendrier';
import { fonds, jourExact, parDate, tirees, type Rayon, type Tiree } from './fonds.svelte';
import { jourDe } from './textes';
import { annuaire, invites } from './titres';

/** Une vidéo de ce jour-là, avec son jour exact. */
export type Souvenir = Tiree & { jour: number };
export interface Annee { n: number; cible: number; souvenirs: Souvenir[]; /** Des chaînes restent à regarder. */ cherche: boolean }
/** Deux chaînes à la fois ; et jamais plus loin que dix ans. Remonter d'un an, c'est plusieurs longues listes par chaîne : les plus regardées d'abord, et les suivantes quand on arrive en bas de la page. */
const ENSEMBLE = 2, PROCHES = 16;
export const ANS = 10;

class CeJour {
  annees = $state.raw<Annee[]>([]);
  private jusqua = 0;
  private chaines = PROCHES;
  private faits = new Set<string>();
  /** Celles que YouTube n'a pas voulu rendre : on n'insiste pas tant qu'on ne nous le demande pas. */
  private ratees = new Set<string>();
  private enVol = new Map<string, number>();
  private tour = 0;

  oublier(): void {
    this.tour++;
    this.jusqua = 0;
    this.chaines = PROCHES;
    this.faits.clear();
    this.ratees.clear();
    this.enVol.clear();
    this.annees = [];
  }
  /** Les `n` dernières années, dans les chaînes que le fonds a lues. */
  voir(n: number): void {
    this.jusqua = Math.min(ANS, Math.max(this.jusqua, n));
    this.avancer();
  }
  /** Seize chaînes de plus, si les premières sont faites. */
  elargir(): void {
    if (this.annees.some((a) => a.cherche) || fonds.rayons.length <= this.chaines) return;
    this.chaines += PROCHES;
    this.avancer();
  }
  reprendre(): void {
    this.ratees.clear();
    this.avancer();
  }
  avancer(): void {
    const annees = Array.from({ length: this.jusqua }, (_, i) => i + 1);
    const reste = annees.flatMap((n) => fonds.rayons.slice(0, this.chaines).map((r) => [n, r.login, `${n} ${r.login}`] as const)).filter(([, , cle]) => !this.faits.has(cle) && !this.ratees.has(cle));
    for (const [n, login, cle] of reste) if (this.enVol.size < ENSEMBLE && !this.enVol.has(cle) && ![...this.enVol.keys()].some((k) => k.endsWith(` ${login}`))) void this.chercher(n, login, cle);
    this.annees = annees.map((n) => this.annees[n - 1] ?? { n, cible: ilYaNAns(n), souvenirs: [], cherche: true })
      .map((a) => { const cherche = (fonds.occupe && fonds.rayons.length < this.chaines) || reste.some(([n]) => n === a.n); return a.cherche === cherche ? a : { ...a, cherche }; });
  }
  private async chercher(n: number, login: string, cle: string): Promise<void> {
    const { tour } = this, cible = ilYaNAns(n);
    this.enVol.set(cle, n);
    try {
      const r = await fonds.creuser(login, cible - AUTOUR * JOUR);
      const trouvees: Souvenir[] = [];
      for (const s of r?.suites ?? []) for (const { video, jour } of await autourDe(s.videos, cible, (id) => jourExact(id, jourDe))) if (!trouvees.some((x) => x.video.id === video.id)) trouvees.push({ rayon: r!, video: { ...video, vers: jour }, liste: s.liste, jour });
      if (tour !== this.tour) return;
      this.faits.add(cle);
      if (trouvees.length) this.annees = this.annees.map((a) => (a.n === n ? { ...a, souvenirs: [...a.souvenirs, ...trouvees].sort((x, y) => Math.abs(x.jour - cible) - Math.abs(y.jour - cible)) } : a));
    } catch (e) {
      if (tour !== this.tour) return;
      this.ratees.add(cle);
      fonds.panne = kindOf(e);
    }
    this.enVol.delete(cle);
    this.avancer();
  }
}
export const ceJour = new CeJour();

export type Duo = Tiree & { avec: string[] };
/** Les duos d'une chaîne ne changent qu'avec elle, ou avec les noms que l'on cherche. */
const deChaine = new WeakMap<Rayon, { noms: string; duos: Duo[] }>();
/** Les vidéos dont le titre nomme une autre de vos chaînes suivies. `noms` : toutes vos chaînes suivies. */
export function duos(rayons: Rayon[], noms: { login: string; nom: string }[]): Duo[] {
  const a = annuaire(noms), cle = noms.map((x) => `${x.login} ${x.nom}`).join('\n');
  return rayons.flatMap((r) => {
    let g = deChaine.get(r);
    if (g?.noms !== cle) deChaine.set(r, (g = { noms: cle, duos: tirees(r).flatMap((t) => { const avec = invites(t.video.titre, r.login, a); return avec.length ? [{ ...t, avec }] : []; }) }));
    return g.duos;
  }).sort(parDate);
}
