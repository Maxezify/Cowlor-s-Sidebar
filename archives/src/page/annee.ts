/* « Mon année », dans le panneau : le temps passé devant les archives, mois par mois. content.js le relit ; rien n'en sort de cet ordinateur. */
import type { Fiche } from './fiches';
import { ecrire, lireTable } from './stockage';
import { SAUT } from './vues.svelte';

const CLE = 'tse:archives:annee';
const MOIS = 12;
/** Entre deux écritures ; et, au-delà, le lecteur était arrêté. En millisecondes. */
const PAS = 30_000, ARRET = 5_000;
interface Mois { /** Chaîne → secondes passées. */ t: Record<string, number>; /** Chaîne → archives vues en entier. */ finies: Record<string, number>; /** La plus longue d'entre elles. */ longue?: { titre: string; login: string; duree: number } }
interface Carnet { /** Chaîne → son nom. */ noms: Record<string, string>; /** « 2027-01 » → ce mois-là. */ mois: Record<string, Mois> }

const objet = <T extends object>(x: unknown): T => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as T;
const plus = (o: Record<string, number>, cle: string, n: number): void => { o[cle] = (Number.isFinite(o[cle]) ? o[cle]! : 0) + n; };

class Annee {
  /** L'archive en cours : sa dernière position, quand, et le temps qui attend d'être écrit. */
  private qui?: Fiche;
  private avant = -1;
  private le = 0;
  private attend = 0;

  constructor() {
    window.addEventListener('pagehide', () => this.quitter());
  }
  /** Une position du lecteur. C'est le temps passé devant qui compte : une heure vue deux fois plus vite en dure une demie. */
  suivre(f: Fiche, t: number): void {
    if (f.id !== this.qui?.id) { this.quitter(); this.avant = -1; }
    const pas = t - this.avant, ecoule = Date.now() - this.le;
    if (this.avant >= 0 && pas > 0 && pas < SAUT && ecoule < ARRET) this.attend += ecoule;
    this.qui = f;
    this.avant = t;
    this.le = Date.now();
    if (this.attend >= PAS) this.quitter();
  }
  /** Ce qui attendait s'écrit. */
  quitter(): void {
    const { qui, attend } = this;
    this.attend = 0;
    if (qui && attend) this.noter(qui, (m) => plus(m.t, qui.login, Math.round(attend / 1000)));
  }
  /** Vue jusqu'au bout : la coche vient de s'y poser d'elle-même. */
  finir(f: Fiche, duree: number | undefined): void {
    this.noter(f, (m) => {
      plus(m.finies, f.login, 1);
      if (duree && duree > (m.longue?.duree ?? 0)) m.longue = { titre: f.titre, login: f.login, duree };
    });
  }
  /** Relu avant d'écrire : un autre onglet a pu compter de son côté. */
  private noter(f: Fiche, changer: (m: Mois) => void): void {
    const lu = lireTable<Partial<Carnet>>(CLE), tous = objet<Record<string, Partial<Mois>>>(lu.mois);
    const d = new Date(), cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const m: Mois = { t: objet(tous[cle]?.t), finies: objet(tous[cle]?.finies), longue: tous[cle]?.longue };
    changer(m);
    const mois = Object.fromEntries(Object.entries({ ...tous, [cle]: m }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-MOIS));
    ecrire(CLE, { noms: { ...objet<Record<string, string>>(lu.noms), [f.login]: f.nom }, mois });
  }
}
export const annee = new Annee();
