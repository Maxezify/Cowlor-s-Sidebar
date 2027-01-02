/* Le fonds : toutes les archives de vos chaînes, les plus regardées d'abord, jusqu'à mille par liste. « Par jeu » et « Découvrir » y puisent.
   YouTube n'est lu qu'une fois : ensuite, seules les nouveautés sont redemandées, et le reste est gardé sur cet ordinateur. */
import { kindOf } from '@/lib/youtube/errors';
import type { RawVideo } from '@/lib/youtube/collection';
import { fourchette, JOUR, situer, type Fourchette } from './calendrier';
import { finies, listeDe, listeEntiere, ouvrirSource, SHORT, versLaFin, type Video } from './donnees';
import type { Panne } from './etat.svelte';
import { classees } from './favoris.svelte';
import { garder, relire } from './memoire';
import { youtube } from './pont';
import { sourcesConnues, sourcesDe, type Source } from './sources';
import { LANGUE } from './textes';
import { streamers, suit, suivies, type Streamer } from './twitch';

export interface Ancienne extends Video { entre: Fourchette }
/** Une liste de YouTube, de la plus récente à la plus ancienne. */
export interface Suite { id: string; /** La playlist où la lire ; rien pour tout ce que publie une chaîne. */ liste?: string; videos: Ancienne[]; /** Il en reste de plus anciennes. */ reste: boolean }
export interface Rayon { login: string; streamer: Streamer; source: Source; /** Le nom de la chaîne YouTube. */ chaine: string; suites: Suite[] }

/** Une vidéo du fonds, et d'où elle sort. */
export interface Tiree { rayon: Rayon; video: Ancienne; liste?: string }
/** Toutes les vidéos d'une chaîne, une fois chacune, même rangées dans deux playlists. */
export function tirees(rayon: Rayon): Tiree[] {
  const vues = new Map<string, Tiree>();
  for (const s of rayon.suites) for (const video of s.videos) if (!vues.has(video.id)) vues.set(video.id, { rayon, video, liste: s.liste });
  return [...vues.values()];
}
export const parDate = (a: Tiree, b: Tiree): number => b.video.vers! - a.video.vers!;

/** Ce qui se garde d'une liste : ses vidéos, et le jeton des suivantes. */
type Ligne = [id: string, titre: string, duree: number, de: number, a: number];
interface Garde { ne: number; lignes: Ligne[]; suite?: string }
/** Au-delà, la liste est relue en entier : des vidéos ont pu disparaître. */
const VIE = 60 * JOUR;
/** Les playlists d'une chaîne qui n'en montre que quelques-unes ; les vidéos d'une liste ; ce que l'on lit de plus à chaque fois. */
const LISTES = 6, MAX = 1000, PAGES = 2;
/** Trois chaînes à la fois : les autres questions de la page passent entre. */
const LECTURES = 3;
const MARGE = 30 * JOUR;

const lignesDe = (l: RawVideo[], lu: number): Ligne[] => finies(l).flatMap((v) => {
  const f = v.age ? fourchette(v.age, lu) : undefined;
  return f && (v.duration ?? 0) > SHORT ? [[v.id, v.title, v.duration!, ...f] as Ligne] : [];
});
/** La tête de liste que l'on vient de relire, et ce que l'on savait de la suite. Rien en commun : la chaîne a trop publié depuis, tout est à relire. */
export function raccorder(avant: Garde | undefined, tete: Ligne[], suite: string | undefined, t = Date.now()): Garde {
  if (!avant || t - avant.ne > VIE || !suite) return { ne: t, lignes: tete, suite };
  const connues = new Map(avant.lignes.map((l) => [l[0], l])), ici = new Set(tete.map((l) => l[0]));
  const commune = avant.lignes.findLastIndex((l) => ici.has(l[0]));
  if (commune < 0) return { ne: t, lignes: tete, suite };
  // Deux âges lus à des mois d'écart se recoupent : leur date se resserre toute seule.
  const serrer = (l: Ligne): Ligne => { const o = connues.get(l[0]); const de = Math.max(l[3], o?.[3] ?? 0), a = Math.min(l[4], o?.[4] ?? Infinity); return de < a ? [l[0], l[1], l[2], de, a] : l; };
  return { ne: avant.ne, lignes: [...tete.map(serrer), ...avant.lignes.slice(commune + 1).filter((l) => !ici.has(l[0]))], suite: avant.suite };
}

const CLE = 'fonds:';
/** Une liste, telle qu'on la connaît : sa tête est relue toutes les six heures. */
async function lireListe(id: string, liste: string | undefined): Promise<Suite> {
  const tete = await listeDe(id), monte = versLaFin(tete.videos), g = await relire<Garde>(CLE + id), lu = await relire<unknown>(`liste:${id}`);
  let v = g?.v;
  if (!v || !lu || g!.le < lu.le) {
    const lignes = lignesDe(tete.videos, lu?.le ?? Date.now());
    // Une playlist rangée de la plus ancienne à la plus récente change par la fin : ce que l'on en savait ne se raccorde pas.
    v = raccorder(monte ? undefined : g?.v, lignes, tete.continuation);
    await garder(CLE + id, v);
  }
  let s = enSuite(id, liste, v);
  // Et ses dernières vidéos sont au bout : on y va.
  for (let n = 0; monte && s.reste && n < MAX / 100; n++) s = await avancerListe(s);
  return s;
}
function enSuite(id: string, liste: string | undefined, g: Garde): Suite {
  const l = g.lignes.map(([id, titre, duree, de, a]) => ({ id, titre, duree, entre: [de, a] as Fourchette }));
  const milieu = (v?: { entre: Fourchette }) => (v ? v.entre[0] + v.entre[1] : 0);
  const videos = milieu(l[0]) < milieu(l.at(-1)) ? l.toReversed() : l;
  const vers = situer(videos);
  return { id, liste, videos: videos.map((v, i) => ({ ...v, vers: vers[i] })), reste: !!g.suite && l.length < MAX };
}
/** Deux cents vidéos plus loin dans le passé. */
async function avancerListe(s: Suite): Promise<Suite> {
  const g = (await relire<Garde>(CLE + s.id))?.v;
  if (!g?.suite) return { ...s, reste: false };
  const lignes = [...g.lignes], connues = new Set(lignes.map((l) => l[0]));
  let { suite } = g as { suite?: string };
  for (let n = 0; suite && n < PAGES; n++) {
    const p = await youtube('list', { target: { continuation: suite }, lang: LANGUE });
    lignes.push(...lignesDe(p.videos, Date.now()).filter((l) => !connues.has(l[0]) && connues.add(l[0])));
    suite = p.continuation;
  }
  const v: Garde = { ...g, lignes, suite };
  await garder(CLE + s.id, v);
  return enSuite(s.id, s.liste, v);
}

/** La première des sources d'une chaîne, et le début de ses listes. */
async function rayonDe(streamer: Streamer, source: Source): Promise<Rayon> {
  const { login } = streamer;
  if (source.genre === 'chaine' && !source.partielle) return { login, streamer, source, chaine: source.titre || streamer.nom, suites: [await lireListe(await listeEntiere(source.id), undefined)] };
  const yt = await ouvrirSource(source);
  return { login, streamer, source, chaine: yt.titre || streamer.nom, suites: await Promise.all(yt.playlists.slice(0, LISTES).map((p) => lireListe(p.id, p.id))) };
}
/** « Il y a 1 an » en couvre deux : la date probable de la dernière dit quand s'arrêter, avec un mois de marge. */
const assez = (s: Suite, cible?: number): boolean => !s.reste || (cible !== undefined && (s.videos.at(-1)?.vers ?? 0) < cible - MARGE);
/** Une seule chaîne, lue jusqu'à cette date ; rien si elle n'a pas d'archives. */
export async function rayonJusqua(streamer: Streamer, cible: number, signal: AbortSignal): Promise<Rayon | undefined> {
  const source = (await sourcesDe(streamer))[0];
  if (!source) return undefined;
  const r = await rayonDe(streamer, source);
  return { ...r, suites: await Promise.all(r.suites.map(async (suite) => { for (let n = 0; n < MAX / 100 && !assez(suite, cible); n++) { signal.throwIfAborted(); suite = await avancerListe(suite); } return suite; })) };
}

/** Le jour exact d'une vidéo, que YouTube donne une à une. Il ne change pas : il est gardé. */
const JOURS = 'jours';
let jours: Promise<Record<string, number>> | undefined;
export async function jourExact(id: string, lire: (texte: string) => number | undefined): Promise<number | undefined> {
  const connus = await (jours ??= relire<Record<string, number>>(JOURS).then((g) => g?.v ?? {}));
  if (connus[id] !== undefined) return connus[id];
  // Une vidéo retirée depuis n'a plus de jour ; les autres pannes se disent.
  const jour = lire((await youtube('jour', { video: id, lang: LANGUE }).catch((e) => { if (kindOf(e) === 'missing') return { texte: '' }; throw e; })).texte);
  if (jour !== undefined) { connus[id] = jour; await garder(JOURS, connus); }
  return jour;
}

class Fonds {
  /** Les chaînes lues, dans leur ordre. */
  rayons = $state.raw<Rayon[]>([]);
  occupe = $state(false);
  /** Toutes vos chaînes ont été lues. */
  fini = $state(false);
  /** Combien ont répondu, avec ou sans archives, et combien on en attend. */
  lues = $state(0);
  voulues = $state(0);
  panne = $state<Panne | undefined>();
  muettes = $state.raw<{ login: string; nom: string }[]>([]);
  tour = $state(0);
  private ordre: string[] = [];
  private voulu = 0;
  private faits = new Map<string, Rayon | undefined>();
  private enVol = new Set<string>();
  private fiches = new Map<string, Promise<Streamer | undefined>>();

  oublier(): void {
    this.tour++;
    this.voulu = this.lues = this.voulues = 0;
    this.faits.clear();
    this.enVol.clear();
    this.fiches.clear();
    this.rayons = this.muettes = [];
    this.ordre = [];
    this.occupe = this.fini = false;
    this.panne = undefined;
    jours = undefined;
  }
  /** Les `combien` premières chaînes : celles que l'on regarde, celles de ses abonnements, puis les autres. */
  async voir(combien: number): Promise<void> {
    const { tour } = this;
    this.voulu = Math.max(this.voulu, combien);
    const toutes = [...new Set([...classees().map((x) => x.login), ...suivies()])].filter((l) => !this.ordre.includes(l));
    // Celles que l'on sait sans archives ne prennent pas de place.
    const utiles = await Promise.all(toutes.map(async (l) => ((await sourcesConnues(l)) === false ? [] : [l])));
    if (tour !== this.tour) return;
    this.ordre.push(...utiles.flat().filter((l) => !this.ordre.includes(l)));
    this.avancer();
  }
  reprendre(): void {
    for (const { login } of this.muettes) { this.fiches.delete(login); this.faits.delete(login); }
    this.muettes = [];
    this.panne = undefined;
    this.avancer();
  }
  private avancer(): void {
    const ici = this.ordre.filter(suit).slice(0, this.voulu);
    for (const l of ici) if (this.enVol.size < LECTURES && !this.faits.has(l) && !this.enVol.has(l)) void this.lire(l);
    this.voulues = ici.length;
    this.lues = ici.filter((l) => this.faits.has(l)).length;
    this.rayons = ici.flatMap((l) => this.faits.get(l) ?? []);
    this.occupe = this.enVol.size > 0;
    this.fini = !this.occupe && ici.length < this.voulu;
  }
  private fiche(login: string): Promise<Streamer | undefined> {
    if (!this.fiches.has(login)) {
      // Cinq par demande : les suivantes viennent avec.
      const lot = this.ordre.slice(this.ordre.indexOf(login)).filter((l) => !this.fiches.has(l)).slice(0, 5), perdues = new Set<string>();
      const lus = streamers(lot, perdues);
      for (const l of lot) {
        const f = lus.then((m) => { if (perdues.has(l)) throw new Error('Twitch'); return m.get(l); });
        f.catch(() => {});
        this.fiches.set(l, f);
      }
    }
    return this.fiches.get(login)!;
  }
  private async lire(login: string): Promise<void> {
    const { tour } = this;
    this.enVol.add(login);
    let nom = login, rayon: Rayon | undefined;
    try {
      const streamer = await this.fiche(login);
      nom = streamer?.nom ?? login;
      const source = streamer && (await sourcesDe(streamer))[0];
      if (source) rayon = await rayonDe(streamer, source);
    } catch (e) {
      if (tour === this.tour && kindOf(e) !== 'missing') { this.panne = kindOf(e); this.muettes = [...this.muettes, { login, nom }]; }
    }
    if (tour !== this.tour) return;
    this.enVol.delete(login);
    this.faits.set(login, rayon?.suites.some((s) => s.videos.length) ? rayon : undefined);
    this.avancer();
  }

  /** Plus loin dans le passé d'une chaîne : jusqu'à `cible`, ou deux cents vidéos de plus. */
  async creuser(login: string, cible?: number): Promise<Rayon | undefined> {
    const { tour } = this;
    for (let n = 0; n < MAX / 100; n++) {
      const r = this.faits.get(login);
      if (!r || r.suites.every((s) => assez(s, cible))) return r;
      const suites = await Promise.all(r.suites.map((s) => (assez(s, cible) ? s : avancerListe(s))));
      if (tour !== this.tour) return undefined;
      this.faits.set(login, { ...r, suites });
      this.avancer();
      if (cible === undefined) break;
    }
    return this.faits.get(login);
  }
  /** Ce qu'il reste de plus ancien à lire, dans les chaînes déjà ouvertes. */
  plusLoin = $derived(this.rayons.some((r) => r.suites.some((s) => s.reste)));
  async approfondir(): Promise<void> {
    if (this.creuse) return;
    this.creuse = true;
    const file = this.rayons.filter((r) => r.suites.some((s) => s.reste)).map((r) => r.login);
    const suivant = async (): Promise<void> => { for (let l = file.shift(); l; l = file.shift()) await this.creuser(l).catch((e) => { this.panne = kindOf(e); if (this.panne === 'blocked') file.length = 0; }); };
    await Promise.all(Array.from({ length: LECTURES }, suivant));
    this.creuse = false;
  }
  creuse = $state(false);
}
export const fonds = new Fonds();
