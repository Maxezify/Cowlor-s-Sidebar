/* LES LIVES MANQUÉS. « Pendant votre absence » dit quels lives ont eu lieu sans vous ; ici, leur archive est reconnue dès qu'elle est en ligne. L'absence est mesurée par l'extension
   (« tse:absence »), et oubliée douze heures après votre retour ; une archive, elle, peut mettre des jours à arriver : on garde donc ces dates trois semaines. */
import type { CarteVideo } from './donnees';
import { score } from './favoris.svelte';
import { fiche, ficheDe, type Fiche } from './fiches';
import { liveDe, livesDe, PAR_DEMANDE } from './lives';
import { ecrire, lireListe, lireTable, surAutreOnglet } from './stockage';
import { suit } from './twitch';

const ABSENCE = 'tse:absence', VISITES = 'tse:visits';
const ABSENCES = 'tse:archives:absences', MANQUES = 'tse:archives:manques', JUGEES = 'tse:archives:jugees';
/** L'accueil de Twitch est dessiné par un autre script : cet événement le prévient, dans cet onglet. */
const SIGNAL = 'tse-archives-manques';
const MIN = 60_000, JOUR = 1440 * MIN;
/** Au-delà, Twitch n'a souvent plus les rediffusions qui permettent de reconnaître une archive. */
const GARDE = 21 * JOUR;
const PLACES = 40, TRACES = 400;
/** Une demande à Twitch à la fois ; après une panne, un repos. */
const PAS = 5_000, REPOS = 10 * MIN;

interface Absence { debut: number; fin: number }
/** L'archive d'un live commencé pendant une absence. `debut` est celui du live, `jour` celui que l'on affiche. */
export interface Manque extends Fiche { debut: number; jour: number; direct?: string; vue?: boolean }

const nombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const recente = (t: number): boolean => Date.now() - t < GARDE;
const absences = (): Absence[] => lireListe(ABSENCES).filter((x): x is Absence => { const a = x as Absence | null; return !!a && nombre(a.debut) && nombre(a.fin) && a.fin > a.debut && recente(a.fin); });
const gardes = (): Manque[] => lireListe(MANQUES).flatMap((x) => {
  const f = fiche(x), m = x as Manque;
  return f && nombre(m.debut) && nombre(m.jour) && recente(m.debut) ? [{ ...f, debut: m.debut, jour: m.jour, direct: typeof m.direct === 'string' ? m.direct : undefined, vue: m.vue === true || undefined }] : [];
});

class Manques {
  /** Le live le plus récent d'abord. */
  liste = $state.raw<Manque[]>(gardes());
  private absences = absences();
  private occupe = false;
  private prochaine = 0;
  private minute = 0;

  constructor() {
    surAutreOnglet([MANQUES, ABSENCES], () => this.relire());
  }
  private relire(): void {
    this.absences = absences();
    this.liste = gardes();
    window.dispatchEvent(new Event(SIGNAL));
  }
  /** Ceux qu'on n'a pas encore ouverts, des chaînes que l'on suit toujours. */
  get siens(): Manque[] {
    return this.liste.filter((m) => !m.vue && suit(m.login));
  }
  /** L'absence que l'extension vient de mesurer rejoint les autres. */
  private noter(): void {
    const a = lireTable<Partial<Absence>>(ABSENCE), connues = absences();
    if (!nombre(a.debut) || !nombre(a.fin) || a.fin <= a.debut || !recente(a.fin) || connues.some((x) => x.debut === a.debut)) return;
    ecrire(ABSENCES, [{ debut: a.debut, fin: a.fin }, ...connues].slice(0, 10));
    this.absences = absences();
  }
  /** Ce que la barre doit relire pour n'en manquer aucune, comme « Alerte mot ». */
  depuis(lue: number | undefined): number {
    this.noter();
    return this.absences.length ? Math.max(Math.min(...this.absences.map((a) => a.debut)), (lue ?? Date.now()) - JOUR) : Infinity;
  }
  /** On a ouvert son archive : elle n'est plus manquée. */
  voir(id: string): void {
    if (!this.liste.some((m) => m.id === id && !m.vue)) return;
    ecrire(MANQUES, gardes().map((m) => (m.id === id ? { ...m, vue: true } : m)));
    this.relire();
  }
  oter(id: string): void {
    ecrire(MANQUES, gardes().filter((m) => m.id !== id));
    this.relire();
  }

  /** Appelé chaque seconde, avec les dernières archives de la barre. Un seul onglet demande, et seulement s'il est à l'écran. */
  tenir(cartes: CarteVideo[]): void {
    const t = Date.now();
    if (this.occupe || document.hidden || t < this.prochaine) return;
    this.prochaine = t + PAS;
    if (t - this.minute > MIN) { this.minute = t; this.noter(); }
    const l = this.aJuger(cartes);
    if (!l.length) return;
    this.occupe = true;
    void navigator.locks.request('tse-archives-manques', { ifAvailable: true }, (verrou) => (verrou ? this.juger(l) : undefined))
      .catch(() => { this.prochaine = Date.now() + REPOS; }).finally(() => { this.occupe = false; });
  }
  /** Les archives mises en ligne depuis le début d'une absence, dans les chaînes que l'on regarde, et dont on n'a pas encore cherché le live. */
  private aJuger(cartes: CarteVideo[]): CarteVideo[] {
    if (!this.absences.length) return [];
    const depuis = Math.min(...this.absences.map((a) => a.debut)), jugees = lireTable<Record<string, number>>(JUGEES), visites = lireTable<Record<string, unknown>>(VISITES);
    const l = cartes.filter((c) => c.video.le! > depuis && !Object.hasOwn(jugees, c.video.id) && suit(c.streamer.login) && score(visites[c.streamer.login]) > 0);
    const logins = new Set([...new Set(l.map((c) => c.streamer.login))].slice(0, PAR_DEMANDE));
    return l.filter((c) => logins.has(c.streamer.login));
  }
  private async juger(l: CarteVideo[]): Promise<void> {
    const lives = await livesDe([...new Set(l.map((c) => c.streamer.login))]);
    // Une chaîne que Twitch n'a pas su rendre se redemande plus tard.
    const rendues = l.filter((c) => lives.has(c.streamer.login));
    if (rendues.length < l.length) this.prochaine = Date.now() + REPOS;
    const trouves = rendues.flatMap((c): Manque[] => {
      const o = liveDe(c.video, lives.get(c.streamer.login)!);
      return o && this.absences.some((a) => o.debut >= a.debut && o.debut < a.fin) ? [{ ...ficheDe(c.streamer, c.source.titre || c.streamer.nom, c.video, c.playlist?.id), debut: o.debut, jour: o.jour, direct: o.titre }] : [];
    });
    ecrire(JUGEES, Object.fromEntries([...Object.entries(lireTable<Record<string, number>>(JUGEES)), ...rendues.map((c) => [c.video.id, Date.now()] as const)].slice(-TRACES)));
    if (!trouves.length) return;
    ecrire(MANQUES, [...trouves, ...gardes().filter((m) => !trouves.some((x) => x.id === m.id))].sort((a, b) => b.debut - a.debut).slice(0, PLACES));
    this.relire();
  }
}
export const manques = new Manques();
