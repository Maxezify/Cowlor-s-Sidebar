import type { PageContext } from '@/lib/types';
import type { RawPage } from '@/lib/youtube/collection';
import type { Nouvelle, Questions } from '../contrat';
import { Pont } from './pont';

interface Colonne {
  page: (p: PageContext) => void;
  temps: (t: number) => void;
  extrait: (e: 'segment-end' | 'segment-cancel') => void;
}

/** Le fil entre trois morceaux qui ne se connaissent pas : l'écran, le lecteur YouTube et la colonne Repère. */
class Pilote {
  /** Des playlists réunies le temps d'une recherche, sous un identifiant à nous. */
  readonly ensembles = new Map<string, (jeton: number, s?: AbortSignal) => Promise<RawPage>>();
  /** Posé par l'application : ouvrir une vidéo à un instant. */
  ouvrir: (video: string, t: number, liste?: string) => void = () => {};
  surFin: () => void = () => {};
  /** Chaque position de la lecture normale ; les passages que Repère fait écouter n'en sont pas. */
  surTemps: (t: number) => void = () => {};
  /** Une seconde vidéo se règle sur celle-ci : tout ce que fait ce lecteur, et le moment où il est prêt à le dire. */
  second?: { etat: (e: Extract<Nouvelle, { event: 'etat' }>) => void; pret: () => void };
  /** YouTube a refusé de lire cette vidéo hors de son site. */
  refus = $state(false);
  /** La vidéo a commencé : le son existe, on peut sauter. */
  demarre = $state(false);
  /** Où en est le lecteur, même pendant un extrait. */
  temps = 0;

  private colonne?: Colonne;
  private page: PageContext = { kind: 'other' };
  private pont?: Pont;
  /** Une commande donnée avant que le cadre ne réponde n'est pas perdue. */
  private derniere?: () => void;
  private reperes?: number[];
  /** Un extrait se joue : c'est lui qui dit quoi lire ensuite, même s'il va jusqu'au bout de la vidéo. */
  private extrait = false;

  relier(c: Colonne): void {
    this.colonne = c;
    c.page(this.page);
  }
  /** Ce que la colonne doit fouiller. La même page deux fois ne relance rien. */
  montrer(page: PageContext): void {
    if (JSON.stringify(page) === JSON.stringify(this.page)) return;
    this.page = page;
    this.colonne?.page(page);
  }

  /** Le cadre visible, celui que l'on regarde. */
  tenir(cadre: HTMLIFrameElement): () => void {
    this.pont?.fermer();
    this.refus = this.demarre = false;
    this.temps = 0;
    const pont = new Pont(cadre, (n) => this.recevoir(n), () => {
      if (this.reperes) void pont.demander('marks', { times: this.reperes }).catch(() => {});
      this.derniere?.();
      this.derniere = undefined;
      this.second?.pret();
    });
    this.pont = pont;
    return () => {
      pont.fermer();
      if (this.pont === pont) this.pont = undefined;
      this.derniere = this.reperes = undefined;
      this.extrait = false;
    };
  }

  private recevoir(n: Nouvelle): void {
    if (n.event === 'time') {
      // La vidéo tourne : un avertissement passé, ou des repères demandés trop tôt, se rattrapent ici.
      if (!this.demarre && this.reperes) void this.pont?.demander('marks', { times: this.reperes }).catch(() => {});
      this.demarre = true;
      this.temps = n.time;
      this.refus = false;
      if (!this.extrait) this.surTemps(n.time);
      this.colonne?.temps(n.time);
    } else if (n.event === 'etat') this.second?.etat(n);
    else if (n.event === 'fin') { if (!this.extrait) this.surFin(); }
    else if (n.event === 'refus') this.refus = true;
    else if (n.event !== 'geste') { this.extrait = false; this.colonne?.extrait(n.event); }
  }

  /** Ce que le double point de vue demande au premier lecteur. */
  regler<M extends 'raconter' | 'marcher' | 'son'>(methode: M, p: Questions[M][0]): void {
    if (this.pont?.pret) void this.pont.demander(methode, p).catch(() => {});
  }
  commander<M extends 'play' | 'segment' | 'stop' | 'marks'>(methode: M, p: Questions[M][0]): void {
    if (methode === 'marks') this.reperes = (p as { times: number[] }).times;
    else this.extrait = methode === 'segment';
    const { pont } = this;
    if (!pont) return;
    const faire = () => void pont.demander(methode, p).catch(() => {});
    if (pont.pret) faire();
    else if (methode !== 'marks') this.derniere = methode === 'stop' ? undefined : faire;
  }
}
export const pilote = new Pilote();
