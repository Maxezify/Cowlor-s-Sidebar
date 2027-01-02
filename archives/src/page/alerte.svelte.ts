/* « Alerte mot » : un mot donné dans les options, son pseudo par exemple, cherché dans ce que disent les nouvelles archives des chaînes suivies. */
import { kindOf } from '@/lib/youtube/errors';
import { toDoc } from '@/lib/search/corpus';
import { compile, searchDoc, type Hit } from '@/lib/search/engine';
import { splitMatcher } from '@/lib/search/query';
import { isUnspaced, normalize, words } from '@/lib/text/normalize';
import type { Transcript } from '@/lib/types';
import type { CarteVideo } from './donnees';
import { fiche, ficheDe, type Fiche } from './fiches';
import { paroles } from './paroles';
import { ecrire, lireListe, lireTable, surAutreOnglet } from './stockage';
import { suit } from './twitch';

const MOTS = 'tse:archives:mots', ALERTES = 'tse:archives:alertes', ECOUTES = 'tse:archives:ecoutes';
/** Cinq mots, soixante alertes, et la trace de mille archives écoutées. */
export const PLACE = 5;
const GARDEES = 60, TRACES = 1000;
const MIN = 60_000, H = 60 * MIN, JOUR = 24 * H;
/** Une archive plus vieille n'est plus nouvelle. */
const FRAICHE = 7 * JOUR;
/** Une lecture à la fois, et un temps entre deux. */
const ENTRE_ECOUTES = 5_000, REPOS = 10 * MIN;
/** YouTube met parfois des heures à écrire les sous-titres : on revient, de moins en moins souvent, puis plus du tout. */
const ATTENTES = [H, 3 * H, 8 * H, JOUR, 2 * JOUR];

export interface Passage { /** La seconde où l'écouter. */ t: number; /** Combien de fois le mot est dit dans la vidéo. */ n: number; /** Ce qui est dit, et où le mot s'y trouve. */ dit: string; de: number; a: number }
export interface Alerte extends Fiche, Passage { mot: string; vue?: boolean }
/** Ce que l'on sait d'une archive : les mots qui y ont été cherchés ; sans sous-titres encore, combien de fois on est venu, et quand revenir. */
interface Ecoute { mots: string[]; essais?: number; apres?: number; fiche?: Fiche }

/** Une écoute par attente, après la première. */
const encore = (e: Ecoute): boolean => (e.essais ?? 0) <= ATTENTES.length;

/** Le même mot, quels que soient ses accents, ses majuscules et sa ponctuation. */
export const cleDe = (mot: string): string => words(normalize(mot)).join(' ');
/** Trop court, un mot sonnerait à chaque archive. */
const assezLong = (cle: string): boolean => cle.replaceAll(' ', '').length >= (isUnspaced(cle) ? 2 : 3);

/** Le morceau de la phrase autour du mot : une carte n'a que deux lignes. */
function extrait({ text, marks: [[de, a] = [0, 0]] }: Hit): Pick<Passage, 'dit' | 'de' | 'a'> {
  const AVANT = 45, APRES = 75;
  const debut = de > AVANT ? text.indexOf(' ', de - AVANT) + 1 : 0, coupe = text.length > a + APRES ? text.lastIndexOf(' ', a + APRES) : text.length;
  const fin = coupe < a ? text.length : coupe, tete = debut && debut <= de ? '… ' : '', depuis = tete ? debut : 0;
  return { dit: `${tete}${text.slice(depuis, fin)}${fin < text.length ? ' …' : ''}`, de: de - depuis + tete.length, a: a - depuis + tete.length };
}
/** Le mot entier, son pluriel, ou coupé en deux par les sous-titres. Rien s'il n'est pas dit. */
export function dansParoles(mot: string, duree: number | undefined, p: Transcript): Passage | undefined {
  const hits = searchDoc(toDoc({ id: p.videoId, title: '', duration: duree }, p), compile({ groups: [[{ text: mot, kind: 'word' }]], excluded: [] }, { whole: true, near: Infinity }, [[splitMatcher(mot)]]));
  // Deux secondes avant : la phrase s'entend depuis son début.
  return hits[0] && { t: Math.max(0, Math.floor(hits[0].time) - 2), n: hits.reduce((n, h) => n + h.count, 0), ...extrait(hits[0]) };
}

const mots = (): string[] => lireListe(MOTS).filter((x): x is string => typeof x === 'string' && assezLong(cleDe(x))).slice(0, PLACE);
const nombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
/** Une alerte abîmée, ou d'une chaîne que l'on ne suit plus, ne se montre pas. */
const alertes = (): Alerte[] => lireListe(ALERTES).flatMap((x) => {
  const f = fiche(x), a = x as Alerte;
  return f && typeof a.mot === 'string' && typeof a.dit === 'string' && [a.t, a.n, a.de, a.a].every(nombre) ? [{ ...f, mot: a.mot, t: a.t, n: a.n, dit: a.dit, de: a.de, a: a.a, vue: a.vue === true || undefined }] : [];
});
const pareilles = (a: Alerte, b: Alerte): boolean => a.id === b.id && a.mot === b.mot;

class Alertes {
  mots = $state.raw<string[]>(mots());
  /** La plus récente d'abord. */
  liste = $state.raw<Alerte[]>(alertes());
  private readonly suivants = new Set<() => void>();
  private occupe = false;
  private prochaine = 0;

  constructor() {
    surAutreOnglet([MOTS, ALERTES], () => this.relire());
  }
  private relire(): void {
    this.mots = mots();
    this.liste = alertes();
    for (const f of this.suivants) f();
  }
  /** Prévenu dès qu'une alerte arrive, est vue, ou s'en va, dans n'importe quel onglet. */
  quand(f: () => void): void {
    this.suivants.add(f);
  }
  /** Ce que la barre doit relire pour n'en manquer aucune : depuis sa dernière lecture, et un jour avant, car un direct porte l'heure de son début. */
  depuis(lue: number | undefined): number {
    return this.mots.length ? Math.max(Date.now() - FRAICHE, (lue ?? Date.now()) - JOUR) : Infinity;
  }
  get neuves(): Alerte[] {
    return this.liste.filter((a) => !a.vue && suit(a.login));
  }
  /** Les mots que cette archive prononce et que l'on n'a pas encore vus. */
  de(id: string): string[] {
    return this.neuves.filter((a) => a.id === id).map((a) => a.mot);
  }

  /** Un mot de plus. Rend ce qui s'y oppose, s'il y a lieu. */
  ajouter(mot: string): 'court' | 'deja' | 'plein' | undefined {
    const net = mot.replace(/\s+/g, ' ').trim().slice(0, 40), cle = cleDe(net), la = mots();
    if (!assezLong(cle)) return 'court';
    if (la.some((m) => cleDe(m) === cle)) return 'deja';
    if (la.length >= PLACE) return 'plein';
    ecrire(MOTS, [...la, net]);
    this.prochaine = 0;
    this.relire();
    return undefined;
  }
  /** Avec lui s'en vont ses alertes, et la trace de ce qui a été écouté pour lui. */
  oterMot(mot: string): void {
    const cle = cleDe(mot);
    ecrire(MOTS, mots().filter((m) => cleDe(m) !== cle));
    ecrire(ALERTES, alertes().filter((a) => cleDe(a.mot) !== cle));
    ecrire(ECOUTES, Object.fromEntries(Object.entries(lireTable<Record<string, Ecoute>>(ECOUTES)).map(([id, e]) => [id, { ...e, mots: (e.mots ?? []).filter((m) => m !== cle) }])));
    this.relire();
  }
  oter(a: Alerte): void {
    ecrire(ALERTES, alertes().filter((x) => !pareilles(x, a)));
    this.relire();
  }
  /** Vues : le badge s'en va. Toutes, ou celles d'une vidéo que l'on ouvre. */
  voir(id?: string): void {
    if (!this.neuves.some((a) => !id || a.id === id)) return;
    ecrire(ALERTES, alertes().map((a) => (!id || a.id === id ? { ...a, vue: true } : a)));
    this.relire();
  }
  /** Pour les options : combien d'archives ont été écoutées, et combien attendent leurs sous-titres. */
  compte(): { ecoutees: number; attente: number } {
    const l = Object.values(lireTable<Record<string, Ecoute>>(ECOUTES));
    return { ecoutees: l.filter((e) => e.mots?.length).length, attente: l.filter((e) => e.fiche && encore(e)).length };
  }

  /** Appelé chaque seconde, avec les dernières archives de la barre. Un seul onglet écoute, et seulement s'il est à l'écran. */
  tenir(cartes: CarteVideo[]): void {
    if (this.occupe || !this.mots.length || document.hidden || Date.now() < this.prochaine) return;
    this.prochaine = Date.now() + ENTRE_ECOUTES;
    const f = this.suivante(cartes);
    if (!f) return;
    this.occupe = true;
    void navigator.locks.request('tse-archives-alerte', { ifAvailable: true }, (verrou) => (verrou ? this.ecouter(f) : undefined)).catch(() => {}).finally(() => { this.occupe = false; });
  }
  /** La plus récente des archives où l'un des mots n'a pas encore été cherché. */
  private suivante(cartes: CarteVideo[]): Fiche | undefined {
    const sues = lireTable<Record<string, Ecoute>>(ECOUTES), cles = this.mots.map(cleDe), t = Date.now();
    const attente = Object.values(sues).flatMap((e) => fiche(e.fiche) ?? []);
    const nouvelles = cartes.map((c) => ficheDe(c.streamer, c.source.titre || c.streamer.nom, c.video, c.playlist?.id)).filter((f) => t - f.le! < FRAICHE);
    return [...nouvelles, ...attente].sort((a, b) => b.le! - a.le!).find((f) => {
      const e = Object.hasOwn(sues, f.id) ? sues[f.id]! : undefined;
      return suit(f.login) && (!e || (cles.some((c) => !e.mots?.includes(c)) && encore(e) && !(e.apres! > t)));
    });
  }
  private async ecouter(f: Fiche): Promise<void> {
    let p: Transcript | undefined;
    try { p = await paroles(f.id, undefined, true); } catch (e) {
      // Retirée, ou privée : rien ne dit qu'elle ne reviendra pas. Muet, YouTube a droit au repos, et rien n'est compté.
      if (kindOf(e) !== 'missing') { this.prochaine = Date.now() + REPOS; return; }
    }
    // Relu après la réponse : un mot a pu être ajouté ou retiré entre-temps, ici ou dans un autre onglet.
    const sues = lireTable<Record<string, Ecoute>>(ECOUTES), e = Object.hasOwn(sues, f.id) ? sues[f.id]! : { mots: [] };
    const noter = (n: Ecoute) => { const { [f.id]: _, ...t } = sues; ecrire(ECOUTES, Object.fromEntries([...Object.entries(t), [f.id, n]].slice(-TRACES))); };
    if (!p?.texts.length) { const n = e.essais ?? 0; return noter({ mots: [], essais: n + 1, apres: Date.now() + (ATTENTES[n] ?? 0), fiche: f }); }
    const la = mots();
    noter({ mots: la.map(cleDe) });
    const neuves = la.filter((m) => !e.mots?.includes(cleDe(m))).flatMap((mot) => { const x = dansParoles(mot, f.duree, p); return x ? [{ ...f, ...x, mot }] : []; });
    const avant = alertes(), plus = neuves.filter((a) => !avant.some((b) => pareilles(a, b)));
    if (!plus.length) return;
    ecrire(ALERTES, [...plus, ...avant].sort((a, b) => (b.le ?? 0) - (a.le ?? 0)).slice(0, GARDEES));
    this.relire();
  }
}
export const alerte = new Alertes();
