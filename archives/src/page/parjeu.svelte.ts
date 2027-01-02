/* L'onglet « Jeux » : ce que Twitch nous a appris des noms de jeux, et la même chose pour la page d'une vidéo. */
import { tirees, type Rayon } from './fonds.svelte';
import { aDemander, apprendre, jouesSurTwitch, ludotheque, oublierJeux, rangees, type Jeu, type Ludotheque, type Rangee } from './jeux';
import { relire } from './memoire';

class ParJeu {
  private ludo = $state.raw<Ludotheque>();
  private joues = $state.raw<Awaited<ReturnType<typeof jouesSurTwitch>>>({});
  occupe = $state(false);
  /** Twitch n'a pas répondu : les jeux que l'on connaît déjà restent là. */
  panne = $state(false);
  private attend: Rayon[] | undefined;

  oublier(): void { oublierJeux(); this.ludo = undefined; this.joues = {}; this.panne = false; }
  /** Ce que cet ordinateur sait déjà, sans rien demander. */
  async charger(): Promise<void> {
    if (this.ludo) return;
    const [ludo, joues] = [await ludotheque(), (await relire<typeof this.joues>('joues'))?.v ?? {}];
    this.ludo ??= ludo;
    this.joues = joues;
  }
  /** Reconnaît les jeux de ces chaînes. Une seule recherche à la fois : ce qui arrive pendant ce temps est repris juste après. */
  async reconnaitre(rayons: Rayon[]): Promise<void> {
    this.attend = rayons;
    if (this.occupe) return;
    this.occupe = true;
    try {
      await this.charger();
      while (this.attend) {
        const l: Rayon[] = this.attend;
        this.attend = undefined;
        const [appris, joues] = await Promise.all([apprendre(aDemander(l.flatMap((r) => tirees(r).map((t) => t.video.titre)))), jouesSurTwitch(l.map((r) => r.login))]);
        this.joues = { ...joues };
        if (appris) this.ludo = await ludotheque();
        this.panne = false;
      }
    } catch { this.panne = true; } finally { this.occupe = false; }
  }
  rangees = (rayons: Rayon[]): Rangee[] => (this.ludo ? rangees(rayons, this.ludo, this.joues) : []);
  /** Le jeu de cette vidéo, si l'on a déjà de quoi le dire. */
  de = (titre: string | undefined, login: string | undefined): Jeu | undefined => (titre ? this.ludo?.de(titre, login ? this.joues[login]?.[1] : undefined) : undefined);
  nomme = (id: string): Jeu | undefined => this.ludo?.nomme(id);
}
export const parJeu = new ParJeu();
