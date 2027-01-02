/* Les moments gardés : une vidéo, un instant, et une note si l'on veut. */
import { fiche, type Fiche } from './fiches';
import { ecrire, lireListe, surAutreOnglet } from './stockage';
import { suit } from './twitch';

const CLE = 'tse:archives:moments';
const PLACE = 500, NOTE = 200;
export interface Moment extends Fiche { /** À quelle seconde. */ t: number; note: string; /** Ce qui s'y dit, quand on le savait déjà. */ dit?: string; /** Gardé quand ; c'est aussi ce qui le distingue. */ pris: number }

function lire(): Moment[] {
  return lireListe(CLE).flatMap((x) => {
    const f = fiche(x), { t, note, dit, pris } = (x ?? {}) as Partial<Moment>;
    return f && Number.isFinite(t) && t! >= 0 && Number.isFinite(pris) ? [{ ...f, t: t!, note: typeof note === 'string' ? note.slice(0, NOTE) : '', dit: typeof dit === 'string' ? dit.slice(0, NOTE) : undefined, pris: pris! }] : [];
  });
}

class Moments {
  private tous = $state.raw<Moment[]>(lire());
  /** Le dernier gardé d'abord. */
  readonly liste = $derived(this.tous.filter((m) => suit(m.login)).sort((a, b) => b.pris - a.pris));

  constructor() {
    surAutreOnglet([CLE], () => { this.tous = lire(); });
  }
  /** Relus avant chaque geste : un autre onglet a pu y toucher. */
  private changer(f: (l: Moment[]) => Moment[]): void {
    const l = f(lire()).slice(-PLACE);
    ecrire(CLE, l);
    this.tous = l;
  }
  /** Ceux d'une vidéo, dans l'ordre où ils s'y passent. */
  de(video: string): Moment[] {
    return this.tous.filter((m) => m.id === video).sort((a, b) => a.t - b.t);
  }
  garder(f: Fiche, t: number, dit?: string): Moment {
    const m: Moment = { ...f, t: Math.max(0, Math.floor(t)), note: '', dit: dit?.slice(0, NOTE), pris: Math.max(Date.now(), ...this.tous.map((x) => x.pris + 1)) };
    this.changer((l) => [...l, m]);
    return m;
  }
  noter(m: Moment, plus: Partial<Pick<Moment, 't' | 'note' | 'dit'>>): void {
    this.changer((l) => l.map((x) => (x.pris === m.pris ? { ...x, ...plus, note: (plus.note ?? x.note).slice(0, NOTE) } : x)));
  }
  oter(m: Moment): void {
    this.changer((l) => l.filter((x) => x.pris !== m.pris));
  }
}
export const moments = new Moments();
/** Ce qui le nomme : votre note ; à défaut, ce qui s'y dit ; à défaut, sa vidéo. */
export const nomMoment = (m: Moment): string => m.note || m.dit || m.titre;
