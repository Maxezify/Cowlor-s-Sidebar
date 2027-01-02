/* Les vidéos commencées et pas finies : où vous en étiez, et de quoi refaire leur carte. */
import { fiche, type Fiche } from './fiches';
import { ecrire, lireTable, surAutreOnglet } from './stockage';
import { suit } from './twitch';
import { SAUT, vues } from './vues.svelte';

const CLE = 'tse:archives:reprises';
const PLACE = 60;
/** Une vidéo est commencée quand on en a écouté trente secondes : en dessous, on regardait seulement ce que c'était. */
const COMMENCEE = 30;
/** Entre deux écritures, en millisecondes. */
const PAS = 10_000;
/** Il ne reste que la fin : cinq pour cent, une minute au moins et cinq au plus. */
const finie = (t: number, duree: number | undefined): boolean => !!duree && duree - t <= Math.min(300, Math.max(60, duree * 0.05));

export interface Reprise extends Fiche { /** La seconde où reprendre. */ t: number; /** Regardée pour la dernière fois. */ vu: number }
type Table = Record<string, Reprise>;
function lire(): Table {
  const out: Table = {};
  for (const x of Object.values(lireTable<Record<string, Partial<Reprise>>>(CLE))) {
    const f = fiche(x);
    if (f && Number.isFinite(x.t) && Number.isFinite(x.vu) && x.t! >= 0 && x.t! < (f.duree ?? Infinity)) out[f.id] = { ...f, t: x.t!, vu: x.vu! };
  }
  return out;
}

class Reprises {
  private table = $state.raw<Table>(lire());
  /** La dernière regardée d'abord. Une vidéo cochée « Vue » n'est plus à reprendre, même si l'on en regarde un bout. */
  readonly liste = $derived(Object.values(this.table).filter((x) => !vues.est(x.id) && suit(x.login)).sort((a, b) => b.vu - a.vu));
  /** La vidéo en cours : ce que l'on en a écouté, sa dernière position, et ce qui n'est pas encore écrit. */
  private id = '';
  private ecoute = 0;
  private avant = -1;
  private attend?: Reprise;
  private ecritLe = 0;
  /** Retirée à la main pendant qu'on la regarde : elle ne revient pas aussitôt. */
  private retiree = false;

  constructor() {
    surAutreOnglet([CLE], () => { this.table = lire(); });
    window.addEventListener('pagehide', () => this.quitter());
  }

  /** Où reprendre cette vidéo. Cochée « Vue », elle repart du début ; décochée, elle retrouve sa place. */
  de(id: string): Reprise | undefined {
    return Object.hasOwn(this.table, id) && !vues.est(id) ? this.table[id] : undefined;
  }
  /** Une position du lecteur, pendant la lecture normale. */
  suivre(f: Fiche, t: number): void {
    if (f.id !== this.id) {
      this.quitter();
      this.id = f.id;
      this.ecoute = 0;
      this.avant = -1;
      this.retiree = false;
    }
    const avance = t - this.avant;
    if (this.avant >= 0 && avance > 0 && avance < SAUT) this.ecoute += avance;
    this.avant = t;
    if (this.ecoute < COMMENCEE || this.retiree) return;
    if (finie(t, f.duree)) {
      this.finir(f.id);
      return;
    }
    this.attend = { ...f, t: Math.floor(t), vu: Date.now() };
    if (Date.now() - this.ecritLe >= PAS) this.quitter();
  }
  /** La lecture s'arrête ici : ce qui attendait s'écrit. */
  quitter(): void {
    const r = this.attend;
    if (!r) return;
    this.attend = undefined;
    this.ecritLe = Date.now();
    // Relu avant d'écrire : un autre onglet a pu avancer dans une autre vidéo.
    this.poser({ ...lire(), [r.id]: r });
  }
  /** Allée au bout : rien à reprendre. */
  finir(id: string): void {
    if (this.attend?.id === id) this.attend = undefined;
    if (Object.hasOwn(this.table, id)) this.effacer(id);
  }
  oter(id: string): void {
    if (id === this.id) { this.retiree = true; this.attend = undefined; }
    this.effacer(id);
  }
  private effacer(id: string): void {
    const { [id]: _, ...reste } = lire();
    this.poser(reste);
  }
  private poser(t: Table): void {
    const garde = Object.fromEntries(Object.values(t).sort((a, b) => b.vu - a.vu).slice(0, PLACE).map((x) => [x.id, x]));
    ecrire(CLE, garde);
    this.table = garde;
  }
}
export const reprises = new Reprises();
