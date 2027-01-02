/* LES CARTES SE POSENT PAR BOUFFÉES, ET PAS SOUS UNE SOURIS QUI VISE (4.33.0.31). Elles arrivent une chaîne après l'autre, et chacune prend sa
   place parmi les autres : tant que la souris bouge sur elles, rien n'y bouge — quatre secondes au plus, puis la page reprend.
   Ce qui s'ajoute à la suite, sans rien déplacer, n'attend pas. */
const BOUFFEE = 400, VISE = 700, PATIENCE = 4000;

export class Pose<T> {
  /** Ce que la page montre. */
  vu = $state.raw() as T;
  private poseLe = -Infinity;
  private viseLe = -Infinity;
  private attendLe = 0;

  constructor(debut: T) {
    this.vu = debut;
  }
  /** La souris bouge sur les cartes. */
  viser = (): void => { this.viseLe = performance.now(); };
  /** Pose `neuf`, tout de suite ou un peu plus tard s'il déplace ce que la page montre. Rend de quoi y renoncer, quand plus neuf encore arrive. `bouffee` : le temps entre deux déplacements. */
  poser(neuf: T, deplace: (avant: T, apres: T) => boolean, bouffee = BOUFFEE): () => void {
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const essayer = (): void => {
      const t = performance.now();
      if (deplace(this.vu, neuf)) {
        this.attendLe ||= t;
        const reste = Math.max(this.poseLe + bouffee, Math.min(this.viseLe + VISE, this.attendLe + PATIENCE)) - t;
        if (reste > 0) { minuteur = setTimeout(essayer, reste); return; }
      }
      this.attendLe = 0;
      this.poseLe = t;
      this.vu = neuf;
    };
    essayer();
    return () => clearTimeout(minuteur);
  }
}
