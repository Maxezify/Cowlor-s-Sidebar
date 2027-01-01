/* L'onglet « Chaînes favorites » (4.33.0.31) : une étagère par chaîne, celle que l'on regarde le plus en haut, puis celles de ses abonnements. L'ordre
   est celui du tri « popularité personnelle » de la barre. Visites et abonnements sont déjà sur cet ordinateur, notés par l'extension : rien n'est demandé pour les savoir. */
import { kindOf } from '@/lib/youtube/errors';
import { dernieres, type Video } from './donnees';
import type { Panne } from './etat.svelte';
import { sourcesDe, type Source } from './sources';
import { streamers, suit, type Streamer } from './twitch';

const JOUR = 86_400_000;
const VISITES = 'tse:visits', ABONNEMENTS = 'tse:subs';
/** Les mêmes que CFG.VISIT_HALFLIFE_DAYS, VISIT_ROLLING_N et SUBS_TTL_DAYS de content.js : un test unitaire les compare. */
export const DEMI_VIE = 7, GARDEES = 20, PEREMPTION = 120;
const lire = (cle: string): [string, unknown][] => { try { return Object.entries(JSON.parse(localStorage.getItem(cle) ?? '{}') ?? {}); } catch { return []; } };

/** Une visite d'aujourd'hui vaut 1, une d'il y a sept jours la moitié, et ainsi de suite. */
export const score = (visites: unknown, t = Date.now()): number => (Array.isArray(visites) ? visites : []).map(Number).filter((v) => Number.isFinite(v) && v > 0)
  .sort((a, b) => b - a).slice(0, GARDEES).reduce((s, v) => s + 2 ** (-Math.max(0, t - v) / (DEMI_VIE * JOUR)), 0);
const jour = (t: number): number => new Date(t).setHours(0, 0, 0, 0);
/** « [abonné, relevé le, mois, ancien, origine, échéance, c'est une fin] », comme l'écrit le module `subs` de content.js. Un abonnement offert, ou qui ne se renouvelle plus, s'arrête après son jour. */
const abonne = (v: unknown): v is unknown[] => {
  if (!Array.isArray(v) || !v[0] || !(Date.now() - Number(v[1]) < PEREMPTION * JOUR)) return false;
  const fin = Number(v[5]);
  return !(fin > 0 && (v[6] || v[4] === 'gifts') && jour(fin) < jour(Date.now()));
};
export type Tri = 'visites' | 'abonnements';
export interface Favorite { login: string; score: number; abonne: boolean; mois: number }
/** Les chaînes suivies que l'on regarde, et celles de ses abonnements, en un seul classement : la plus regardée d'abord, puis l'abonnement le plus ancien.
 * `abonnements` : toutes celles des abonnements passent devant. Une chaîne que l'on ne suit pas n'a pas d'archives. */
export function classees(tri: Tri = 'visites'): Favorite[] {
  const visites = new Map(lire(VISITES)), abonnements = new Map(lire(ABONNEMENTS).filter(([, v]) => abonne(v)));
  return [...new Set([...visites.keys(), ...abonnements.keys()])].filter(suit)
    .map((login) => ({ login, score: score(visites.get(login)), abonne: abonnements.has(login), mois: Number((abonnements.get(login) as unknown[] | undefined)?.[2]) || 0 }))
    .filter((x) => x.score > 0 || x.abonne)
    .sort((a, b) => (tri === 'abonnements' ? Number(b.abonne) - Number(a.abonne) : 0) || b.score - a.score || b.mois - a.mois || (a.login < b.login ? -1 : 1));
}

/** Une chaîne à sa place. Sans `videos`, elle est en route. */
export interface Etagere { login: string; abonne: boolean; streamer?: Streamer; source?: Source; videos?: Video[] }
const LECTURES = 5;

class Favoris {
  etageres = $state.raw<Etagere[]>([]);
  /** Combien de chaînes on connaît, visites et abonnements compris. */
  connues = $state(0);
  occupe = $state(false);
  fini = $state(false);
  panne = $state<Panne | undefined>();
  /** Celles que YouTube, ou Twitch, n'a pas rendues. */
  muettes = $state.raw<{ login: string; nom: string }[]>([]);
  /** Monte d'un cran quand tout est à refaire. */
  tour = $state(0);
  private tri: Tri = 'visites';
  private voulu = 0;
  private places = new Map<string, Etagere>();
  /** Lues, et sans rien à montrer : elles laissent leur place à la suivante. */
  private vides = new Set<string>();
  private enVol = new Set<string>();
  private fiches = new Map<string, Promise<Streamer | undefined>>();

  oublier(): void {
    this.tour++;
    this.voulu = this.connues = 0;
    this.places.clear();
    this.vides.clear();
    this.enVol.clear();
    this.fiches.clear();
    this.etageres = this.muettes = [];
    this.occupe = this.fini = false;
    this.panne = undefined;
  }
  trier(tri: Tri): void {
    this.tri = tri;
    this.avancer();
  }
  voir(combien: number): void {
    this.voulu = Math.max(this.voulu, combien);
    this.avancer();
  }
  /** Redemander celles qui n'ont pas répondu. */
  reprendre(): void {
    for (const { login } of this.muettes) this.fiches.delete(login);
    this.muettes = [];
    this.panne = undefined;
    this.avancer();
  }

  /** Chaque chaîne a sa place dès le départ : la deuxième paraît sans attendre la première, et sans jamais lui prendre le haut de la page. */
  avancer(): void {
    if (!this.voulu) return;
    const toutes = classees(this.tri);
    this.connues = toutes.length;
    const restent = toutes.filter(({ login }) => !this.vides.has(login) && !this.muettes.some((x) => x.login === login));
    const abonnees = new Set(restent.filter((x) => x.abonne).map((x) => x.login));
    const ici = restent.slice(0, this.voulu).map((x) => x.login);
    const sansFiche = ici.filter((l) => !this.fiches.has(l));
    if (sansFiche.length) this.demanderFiches(sansFiche);
    for (const l of ici) if (this.places.get(l)?.abonne !== abonnees.has(l)) this.places.set(l, { ...this.places.get(l), login: l, abonne: abonnees.has(l) });
    for (const l of ici) if (this.enVol.size < LECTURES && !this.places.get(l)!.videos && !this.enVol.has(l)) void this.remplir(l);
    const etageres = ici.map((l) => this.places.get(l)!);
    if (etageres.length !== this.etageres.length || etageres.some((x, i) => x !== this.etageres[i])) this.etageres = etageres;
    this.occupe = this.enVol.size > 0;
    this.fini = !this.occupe && restent.length <= this.voulu;
  }
  /** Ensemble : Twitch en rend cinq par demande. */
  private demanderFiches(logins: string[]): void {
    const perdues = new Set<string>();
    const lues = streamers(logins, perdues);
    for (const l of logins) {
      const f = lues.then((m) => { if (perdues.has(l)) throw new Error('Twitch'); return m.get(l); });
      // Une fiche en panne se dit quand on remplit l'étagère, pas ici.
      f.catch(() => {});
      this.fiches.set(l, f);
    }
  }
  private async remplir(login: string): Promise<void> {
    const { tour } = this;
    this.enVol.add(login);
    let nom = login, rate: unknown;
    const poser = (o: Partial<Etagere>) => this.places.set(login, { ...this.places.get(login)!, ...o });
    try {
      const streamer = await this.fiches.get(login);
      if (tour !== this.tour) return;
      if (streamer) { nom = streamer.nom; poser({ streamer }); this.avancer(); }
      const source = streamer && (await sourcesDe(streamer))[0];
      const videos = source ? await dernieres(source, 15, (e) => { rate = e; }) : [];
      if (tour !== this.tour) return;
      if (videos.length) { poser({ source, videos }); rate = undefined; }
      else if (!rate) this.vides.add(login);
    } catch (e) { rate = e; }
    if (tour !== this.tour) return;
    this.enVol.delete(login);
    if (rate && kindOf(rate) === 'missing') this.vides.add(login);
    else if (rate) { this.panne = kindOf(rate); this.muettes = [...this.muettes, { login, nom }]; }
    this.avancer();
  }
}
export const favoris = new Favoris();
