/* Le fonds : les archives de toutes vos chaînes, les plus regardées d'abord, jusqu'à mille par liste. « Jeux » et « Découvrir » y puisent.
   YouTube n'est lu qu'une fois : ensuite, seules les nouveautés sont redemandées, et le reste est gardé sur cet ordinateur. Ce qui est gardé se montre aussitôt ; les nouveautés se lisent derrière. */
import { kindOf } from '@/lib/youtube/errors';
import type { RawVideo } from '@/lib/youtube/collection';
import { fourchette, JOUR, situer, type Fourchette } from './calendrier';
import { finies, listeDe, listeEntiere, ouvrirSource, SHORT, versLaFin, type Video } from './donnees';
import { PLAFOND, type Panne } from './etat.svelte';
import { classees } from './favoris.svelte';
import { DE_MEMOIRE, garder, relire } from './memoire';
import { youtube } from './pont';
import { sourcesConnues, sourcesDe, sourceSue, type Source } from './sources';
import { LANGUE } from './textes';
import { fiches, suit, suivies, type Streamer } from './twitch';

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
/** Tant de chaînes à la fois sur YouTube ; et, quand il n'y a qu'à relire ce que garde cet ordinateur, bien plus. */
const LECTURES = 6, RAPPELS = 24;
/** Plus loin dans le passé, trois à la fois : ce sont de longues listes. */
const PROFONDES = 3;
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
async function lireListe(id: string, liste: string | undefined, age?: number): Promise<Suite> {
  const tete = await listeDe(id, age), monte = versLaFin(tete.videos), g = await relire<Garde>(CLE + id), lu = await relire<unknown>(`liste:${id}`);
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
async function rayonDe(streamer: Streamer, source: Source, age?: number): Promise<Rayon> {
  const { login } = streamer;
  if (source.genre === 'chaine' && !source.partielle) return { login, streamer, source, chaine: source.titre || streamer.nom, suites: [await lireListe(await listeEntiere(source.id, age), undefined, age)] };
  const yt = await ouvrirSource(source, age);
  return { login, streamer, source, chaine: yt.titre || streamer.nom, suites: await Promise.all(yt.playlists.slice(0, LISTES).map((p) => lireListe(p.id, p.id, age))) };
}
/** Rien de neuf : la page garde ce qu'elle montre, tel quel. */
const pareils = (a: Rayon | undefined, b: Rayon): boolean => !!a && a.chaine === b.chaine && a.suites.length === b.suites.length
  && a.suites.every((s, i) => { const o = b.suites[i]!; return s.id === o.id && s.reste === o.reste && s.videos.length === o.videos.length && s.videos.every((v, j) => v.id === o.videos[j]!.id && v.titre === o.videos[j]!.titre); });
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
  /** Il manque encore des chaînes. Relire celles que l'on connaît déjà n'en manque aucune. */
  occupe = $state(false);
  /** Toutes vos chaînes ont été lues. */
  fini = $state(false);
  panne = $state<Panne | undefined>();
  muettes = $state.raw<{ login: string; nom: string }[]>([]);
  tour = $state(0);
  private ordre: string[] = [];
  private faits = new Map<string, Rayon | undefined>();
  /** Celles dont on a cherché ce que garde cet ordinateur, puis celles que l'on a relues sur YouTube. */
  private sues = new Set<string>();
  private relues = new Set<string>();
  private enVol = new Set<string>();

  oublier(): void {
    this.tour++;
    this.faits.clear();
    this.sues.clear();
    this.relues.clear();
    this.enVol.clear();
    this.rayons = this.muettes = [];
    this.ordre = [];
    this.occupe = this.fini = false;
    this.panne = undefined;
    jours = undefined;
  }
  /** Toutes les chaînes suivies : celles que l'on regarde, celles de ses abonnements, puis les autres. À rappeler quand la liste s'allonge. */
  async voir(): Promise<void> {
    const { tour } = this;
    const toutes = [...new Set([...classees().map((x) => x.login), ...suivies()])].filter((l) => !this.ordre.includes(l));
    // Celles que l'on sait sans archives ne prennent pas de place.
    const utiles = await Promise.all(toutes.map(async (l) => ((await sourcesConnues(l)) === false ? [] : [l])));
    if (tour !== this.tour) return;
    this.ordre.push(...utiles.flat().filter((l) => !this.ordre.includes(l)));
    this.avancer();
  }
  reprendre(): void {
    for (const { login } of this.muettes) { this.relues.delete(login); if (!this.faits.get(login)) this.faits.delete(login); }
    this.muettes = [];
    this.panne = undefined;
    this.avancer();
  }
  private avancer(): void {
    const ici = this.ordre.filter(suit).slice(0, PLAFOND);
    // Ce que l'on sait de toutes, d'abord ; YouTube ensuite.
    const rappel = ici.some((l) => !this.sues.has(l)), places = rappel ? RAPPELS : LECTURES, faites = rappel ? this.sues : this.relues;
    for (const l of ici) if (this.enVol.size < places && !faites.has(l) && !this.enVol.has(l)) void this.lire(l, rappel);
    // Le temps de se souvenir ne dure pas : la page se dessine une fois, avec tout.
    if (rappel && this.enVol.size) { this.occupe = true; return; }
    const rayons = ici.flatMap((l) => this.faits.get(l) ?? []);
    if (rayons.length !== this.rayons.length || rayons.some((r, i) => r !== this.rayons[i])) this.rayons = rayons;
    this.occupe = ici.some((l) => !this.faits.has(l));
    this.fini = !this.occupe && !!ici.length;
  }
  /** `rappel` : seulement ce que garde cet ordinateur, sans rien demander à personne. */
  private async lire(login: string, rappel: boolean): Promise<void> {
    const { tour } = this;
    this.enVol.add(login);
    let nom = login, rayon: Rayon | undefined, rate: unknown;
    try {
      const sue = rappel ? await sourceSue(login) : undefined;
      if (sue || !rappel) {
        const streamer = await (await fiches([login])).get(login);
        nom = streamer?.nom ?? login;
        const source = streamer && (sue ?? (await sourcesDe(streamer))[0]);
        if (source) rayon = await rayonDe(streamer, source, rappel ? DE_MEMOIRE : undefined);
      }
    } catch (e) { rate = e; }
    if (tour !== this.tour) return;
    this.enVol.delete(login);
    (rappel ? this.sues : this.relues).add(login);
    const avant = this.faits.get(login), garni = rayon?.suites.some((s) => s.videos.length);
    if (rappel) { if (garni) this.faits.set(login, rayon); }
    else if (rate && kindOf(rate) !== 'missing') {
      // Muette, une chaîne garde ce que l'on en savait.
      this.panne = kindOf(rate);
      this.muettes = [...this.muettes, { login, nom }];
      this.faits.set(login, avant);
    } else if (!garni) this.faits.set(login, undefined);
    else if (!pareils(avant, rayon!)) this.faits.set(login, rayon);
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
    await Promise.all(Array.from({ length: PROFONDES }, suivant));
    this.creuse = false;
  }
  creuse = $state(false);
}
export const fonds = new Fonds();
