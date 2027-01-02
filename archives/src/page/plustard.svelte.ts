/* « À regarder plus tard » : des vidéos mises de côté, dans l'ordre que l'on veut. */
import { fiche, type Fiche } from './fiches';
import { ecrire, lireListe, surAutreOnglet } from './stockage';
import { suit } from './twitch';
import { vues } from './vues.svelte';

const CLE = 'tse:archives:liste';
const PLACE = 500;
const lire = (): Fiche[] => [...new Map(lireListe(CLE).flatMap((x) => { const f = fiche(x); return f ? [[f.id, f] as const] : []; })).values()];

class PlusTard {
  private toutes = $state.raw<Fiche[]>(lire());
  /** Une chaîne que l'on ne suit plus n'a plus d'archives : ses vidéos restent gardées, et reviennent avec elle. */
  readonly fiches = $derived(this.toutes.filter((f) => suit(f.login)));

  constructor() {
    surAutreOnglet([CLE], () => { this.toutes = lire(); });
  }
  /** Relue avant chaque geste : un autre onglet a pu y toucher. */
  private changer(f: (l: Fiche[]) => Fiche[]): void {
    const l = f(lire()).slice(0, PLACE);
    ecrire(CLE, l);
    this.toutes = l;
  }
  a(id: string): boolean {
    return this.toutes.some((f) => f.id === id);
  }
  /** La nouvelle venue va au bout : la première mise de côté reste la première à regarder. */
  basculer(f: Fiche): void {
    const oui = !this.a(f.id);
    this.changer((l) => [...l.filter((x) => x.id !== f.id), ...(oui ? [f] : [])]);
  }
  /** Mène une vidéo à la place d'une autre, avant ou après elle. Sans `autre`, tout devant. */
  placer(id: string, autre?: string, apres = false): void {
    this.changer((l) => {
      const f = l.find((x) => x.id === id), reste = l.filter((x) => x.id !== id);
      if (!f) return l;
      const i = autre === undefined ? 0 : reste.findIndex((x) => x.id === autre);
      return i < 0 ? l : reste.toSpliced(i + (apres ? 1 : 0), 0, f);
    });
  }
  oterVues(): void {
    this.changer((l) => l.filter((f) => !vues.est(f.id)));
  }
  /** Ce qui vient après cette vidéo, quand on regarde la liste d'une traite. */
  apres(id: string): Fiche[] {
    return this.fiches.slice(this.fiches.findIndex((f) => f.id === id) + 1);
  }
}
export const plusTard = new PlusTard();
