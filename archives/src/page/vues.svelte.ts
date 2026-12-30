/* Les vidéos déjà vues : une coche, posée quand on a vraiment regardé, ou à la main. Gardées sur cet ordinateur, sans limite de temps. */
const VUES = 'tse:archives:vues';
/** Ce qui est commencé et pas fini : une rediffusion de huit heures se regarde en plusieurs fois. */
const REGARDS = 'tse:archives:regards';
const PLACE = 5000, COMMENCEES = 200;
/** Entre deux positions du lecteur, au-delà de ce saut on a avancé dans la vidéo : ce n'est pas du temps regardé. */
const SAUT = 4;
/** La fin commence là : un générique qu'on ne regarde pas ne doit pas empêcher la coche. */
const FIN = 0.95, MOITIE = 0.5;

type Plage = [debut: number, fin: number];
const lire = <T extends object>(cle: string): T => {
  try { const d = JSON.parse(localStorage.getItem(cle) ?? '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : ({} as T); } catch { return {} as T; }
};
const ecrire = (cle: string, t: object, combien: number): void => {
  try { localStorage.setItem(cle, JSON.stringify(Object.fromEntries(Object.entries(t).slice(-combien)))); } catch { /* stockage plein ou refusé */ }
};
/** 0, 1, 2, 7 → [[0, 2], [7, 7]] : des heures de suite tiennent en quelques chiffres. */
export const enPlages = (minutes: Iterable<number>): Plage[] => {
  const out: Plage[] = [];
  for (const m of [...minutes].sort((a, b) => a - b)) {
    const d = out.at(-1);
    if (d && m <= d[1] + 1) d[1] = m;
    else out.push([m, m]);
  }
  return out;
};
export const enMinutes = (plages: unknown): Set<number> => {
  const out = new Set<number>();
  if (Array.isArray(plages)) for (const p of plages) if (Array.isArray(p) && p[1] - p[0] < 6000) for (let m = p[0]; m <= p[1]; m++) out.add(m);
  return out;
};

class Vues {
  /** Vidéo → jour où elle a été vue. */
  private table = $state.raw<Record<string, number>>(lire(VUES));
  private readonly suivants = new Set<() => void>();
  /** La vidéo en cours : ses minutes regardées, et la dernière position. */
  private id = '';
  private minutes = new Set<number>();
  private avant = -1;

  constructor() {
    window.addEventListener('storage', (e) => { if (e.key === VUES || e.key === null) this.poser(lire(VUES)); });
  }
  private poser(t: Record<string, number>): void {
    this.table = t;
    for (const f of this.suivants) f();
  }
  /** Prévenu à chaque coche mise ou retirée, dans n'importe quel onglet. */
  quand(f: () => void): void {
    this.suivants.add(f);
  }

  est(id: string | undefined): boolean {
    return !!id && Object.hasOwn(this.table, id);
  }
  combien(videos: { id: string }[]): number {
    return videos.reduce((n, v) => n + (this.est(v.id) ? 1 : 0), 0);
  }
  /** Relu avant d'écrire : un autre onglet a pu en cocher une entre-temps. */
  marquer(id: string, oui: boolean): void {
    const { [id]: _, ...t } = lire<Record<string, number>>(VUES);
    if (oui) t[id] = Math.floor(Date.now() / 86_400_000);
    ecrire(VUES, t, PLACE);
    const { [id]: __, ...r } = lire<Record<string, Plage[]>>(REGARDS);
    ecrire(REGARDS, r, COMMENCEES);
    // Décochée à la main pendant qu'on la regarde : le compte repart de zéro, sinon elle se recocherait aussitôt.
    if (id === this.id) this.minutes = new Set();
    this.poser(t);
  }

  /** Une position du lecteur, pendant la lecture normale. */
  suivre(id: string, duree: number | undefined, t: number): void {
    if (this.est(id)) return;
    if (id !== this.id) {
      this.id = id;
      this.minutes = enMinutes(lire<Record<string, Plage[]>>(REGARDS)[id]);
      this.avant = -1;
    }
    const avance = t - this.avant;
    const suivi = this.avant >= 0 && avance > 0 && avance < SAUT;
    this.avant = t;
    const m = Math.floor(t / 60);
    if (suivi && !this.minutes.has(m)) {
      this.minutes.add(m);
      const { [id]: _, ...r } = lire<Record<string, Plage[]>>(REGARDS);
      ecrire(REGARDS, { ...r, [id]: enPlages(this.minutes) }, COMMENCEES);
    }
    if (duree && t >= duree * FIN) this.conclure(id, duree);
  }
  /** La vidéo est allée jusqu'au bout. Sans durée connue, c'est sa dernière position qui la donne. */
  finir(id: string, duree: number | undefined): void {
    if (id === this.id && !this.est(id)) this.conclure(id, duree || this.avant);
  }
  private conclure(id: string, duree: number): void {
    if (this.minutes.size >= Math.ceil(duree / 60) * MOITIE) this.marquer(id, true);
  }
}
export const vues = new Vues();
