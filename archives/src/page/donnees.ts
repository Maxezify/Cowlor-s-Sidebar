import type { Langue } from '../langues/i18n.svelte';
import type { RawPage, RawVideo } from '@/lib/youtube/collection';
import { parseAge } from '@/lib/youtube/dates';
import { kindOf } from '@/lib/youtube/errors';
import type { ListeLue, OngletPlaylists, PlaylistLue } from '../contrat';
import { DE_MEMOIRE, garder, lireAvec, relire } from './memoire';
import { youtube } from './pont';
import type { Source } from './sources';
import { ageDit, jourDe, LANGUE, parJour, ilYA } from './textes';
import { listeVod, type Streamer } from './twitch';

/* Le seul fichier à changer pour passer un jour à une autre source que la lecture de YouTube. */
const H = 3_600_000;
const JOUR = 24 * H;
const SIX = 6 * H;
const DEMI = 30 * 60_000;
/** La durée maximale d'un Short : en dessous, ce n'est pas une archive. */
export const SHORT = 180;

export interface Video {
  id: string;
  titre: string;
  duree?: number;
  /** Date exacte, quand le flux de la chaîne la donne. */
  le?: number;
  /** Sinon, l'âge tel que YouTube l'écrit. */
  age?: string;
  /** Ou la date que sa place parmi les autres lui donne, dans ce que couvre cet âge (fonds.svelte.ts). */
  vers?: number;
  /** Les dates que sa description lui donne (ecrites.ts). */
  ecrites?: string[][];
}
export interface Playlist {
  id: string;
  titre: string;
  nombre?: number;
  /** Position dans le temps de la dernière mise à jour, pour trier. */
  tri: number;
  /** « il y a 12 minutes », « hier ». Absent tant que YouTube ne l'a pas dit. */
  quand?: (l?: Langue) => string;
  /** `quand` est l'heure de sa dernière vidéo ; sinon, le jour où YouTube dit la playlist modifiée. */
  exacte?: boolean;
  /** Dans l'ordre de YouTube ; les cent premières tant que `suite` existe. */
  videos: Video[];
  suite?: string;
  /** Il en reste après les mille premières : la page les demande quand on y arrive. */
  encore?: string;
  /** « Mise à jour hier », tel que YouTube l'écrit. */
  maj?: string;
  /** La vidéo ajoutée en dernier. */
  derniere?: Video;
  vignette?: string;
}

/** Une playlist telle qu'on la garde : sa date se redit à partir de son heure. */
export type Rangee = Omit<Playlist, 'quand'>;
const quandListe = (exacte: boolean | undefined, tri: number): Playlist['quand'] => (!tri ? undefined : exacte ? (l) => ilYA(tri, l) : (l) => parJour(tri, l));
export const ranger = ({ quand: _, ...p }: Playlist): Rangee => p;
export const sortir = (p: Rangee): Playlist => ({ ...p, quand: quandListe(p.exacte, p.tri) });

export const quandVideo = (v: Video, l?: Langue): string => (v.le || v.vers ? ilYA((v.le ?? v.vers)!, l) : v.age ? ageDit(v.age, l) : '');

/** Ce qui se passe pendant qu'on lit : la page le dit au lieu de rester vide. */
const avis = { ancien: (_: number) => {} };
const surAncienne = (le: number) => avis.ancien(le);

/* `age`, partout ici : l'âge jusqu'où une réponse gardée suffit. Sans lui, celui qui vaut d'ordinaire pour elle ; avec DE_MEMOIRE, seulement ce que l'on savait, et rien n'est demandé. */

/** La première page de l'onglet Playlists dit ce qu'est une chaîne. Les suivantes ne se lisent que lorsqu'on l'ouvre. */
export const debutOnglet = async (id: string, vieux = SIX): Promise<OngletPlaylists> => {
  const g = await relire<OngletPlaylists>(`onglet:${id}`);
  return g && Date.now() - g.le < vieux ? g.v : lireAvec(`debut:${id}`, vieux, () => youtube('playlists', { chaine: id, lang: LANGUE }), surAncienne);
};
export const ongletDe = async (id: string, age?: number): Promise<OngletPlaylists> => {
  const cle = `onglet:${id}`;
  /** `coupe` : une page n'est pas venue. Ce début sert, mais ne se garde pas six heures. */
  type Onglet = OngletPlaylists & { coupe?: boolean };
  return lireAvec<Onglet>(cle, age ?? ((await relire<Onglet>(cle))?.v.coupe ? DEMI / 6 : SIX), async () => {
    const lu = await debutOnglet(id);
    const o: Onglet = { ...lu, playlists: [...lu.playlists], coupe: false };
    // Trente par page : au-delà de quatre pages, le reste se lit sur YouTube.
    for (let n = 0; o.suite && n < 3; n++) {
      const p = await youtube('playlists', { suite: o.suite, lang: LANGUE }).catch(() => undefined);
      if (!p) { o.coupe = true; break; }
      o.playlists.push(...p.playlists.filter((x) => !o.playlists.some((y) => y.id === x.id)));
      o.suite = p.suite;
    }
    return o;
  }, surAncienne);
};
export const listeDe = (id: string, vieux = SIX): Promise<ListeLue> => lireAvec(`liste:${id}`, vieux, () => youtube('liste', { id, lang: LANGUE }), surAncienne);

/** Les vidéos longues et les rediffusions de direct ont chacune leur flux ; les Shorts n'y sont pas. */
type Flux = { id: string; title: string; publishedAt: number; ecrites?: string[][] }[];
/** Une chaîne qui publie est relue toutes les demi-heures ; une chaîne endormie, bien moins souvent : elle ne donnera rien de plus. */
const rythme = (f: Flux): number => {
  const age = Date.now() - Math.max(0, ...f.map((e) => e.publishedAt));
  return age < 14 * JOUR ? DEMI : age < 60 * JOUR ? 3 * H : SIX;
};
const fluxListe = async (liste: string, age?: number): Promise<Flux> => {
  const g = await relire<Flux>(`flux:${liste}`);
  return lireAvec(`flux:${liste}`, age ?? (g ? rythme(g.v) : DEMI), () => youtube('flux', { liste }));
};
export async function fluxDe(chaine: string, age?: number): Promise<Flux> {
  const [a, b] = await Promise.all([misesEnLigne(chaine, age), directsDe(chaine, age)]);
  return [...new Map([...a, ...b].map((e) => [e.id, e])).values()].sort((x, y) => y.publishedAt - x.publishedAt);
}
/** D'où vient une playlist : sa chaîne, et si l'on n'en montre que quelques playlists. */
export type De = Pick<ChaineYT, 'id' | 'partielle'>;
/** Les heures exactes : le flux de la chaîne, et celui de la playlist quand la chaîne publie surtout autre chose. */
async function datesDe(liste: string, de: De, age?: number): Promise<Map<string, Flux[number]>> {
  const flux = await Promise.all([de.id ? fluxDe(de.id, age).catch(() => []) : [], de.partielle ? fluxListe(liste, age).catch(() => []) : []]);
  return new Map(flux.flat().map((e) => [e.id, e]));
}

/** Sans durée, YouTube n'a pas fini : le direct tourne encore, ou la vidéo est programmée. Ce n'est pas encore une archive. */
export const finies = (l: RawVideo[]): RawVideo[] => (l.some((v) => v.duration) ? l.filter((v) => v.duration) : l);
const enVideo = (v: RawVideo, dates: Map<string, Flux[number]>): Video => { const e = dates.get(v.id); return { id: v.id, titre: v.title, duree: v.duration, le: e?.publishedAt, age: v.age, ecrites: e?.ecrites }; };
const agePresume = (v: Pick<Video, 'le' | 'age'>, maintenant: number): number => {
  if (v.le) return maintenant - v.le;
  const a = v.age ? parseAge(v.age) : undefined;
  return a ? a.from : Infinity;
};

/** La date la plus précise que YouTube accepte de donner, et la vidéo qui la porte. */
function dater(videos: Video[], maj: string | undefined): Pick<Playlist, 'tri' | 'quand' | 'derniere' | 'exacte'> & { sure: boolean } {
  const maintenant = Date.now();
  const derniere = videos.reduce((a, b) => (agePresume(b, maintenant) < agePresume(a, maintenant) ? b : a));
  const jour = jourDe(maj);
  // Le flux donne l'heure. On ne s'en sert que si elle tombe bien le jour que YouTube annonce.
  const exacte = derniere.le && (jour === undefined || (derniere.le > jour - JOUR && derniere.le < jour + 2 * JOUR)) ? derniere.le : undefined;
  return {
    derniere, exacte: exacte !== undefined, tri: exacte ?? jour ?? 0, quand: quandListe(exacte !== undefined, exacte ?? jour ?? 0),
    sure: jour === undefined || agePresume(derniere, maintenant) < maintenant - jour + 3 * JOUR,
  };
}

/** Assemble une playlist : ses vidéos, et sa dernière mise à jour. */
async function detail(p: PlaylistLue, de: De, age?: number): Promise<Playlist | undefined> {
  const [liste, dates] = await Promise.all([listeDe(p.id, age), datesDe(p.id, de, age)]);
  const toutes = finies(liste.videos).map((v) => enVideo(v, dates));
  // La liste de tout ce qu'une chaîne publie est la seule où les Shorts se mêlent au reste.
  const melee = /^UU(?!L[FV])/.test(p.id);
  const videos = melee ? toutes.filter((v) => v.duree === undefined || v.duree > SHORT) : toutes;
  // Une playlist vide, ou faite de Shorts, n'est pas une archive.
  if (!videos.length || videos.every((v) => v.duree !== undefined && v.duree <= SHORT)) return undefined;
  const { sure, ...date } = dater(videos, liste.maj);
  const out: Playlist = { id: p.id, titre: p.titre || (liste.title ?? ''), nombre: melee ? undefined : (liste.total ?? p.nombre), videos, suite: liste.continuation, maj: liste.maj, ...date, vignette: date.derniere?.id ?? p.vignette };
  // Rien de récent dans les cent premières alors que la liste vient de changer : la nouveauté est à la fin.
  return !sure && out.suite ? completer(out, de, age).catch(() => out) : out;
}

/** La liste entière, jusqu'à mille vidéos : « vidéo 67 sur 67 » et les plus récentes, quand elles sont à la fin. */
export const completer = (p: Playlist, de: De, age?: number): Promise<Playlist> => (p.suite ? lireSuite(p, p.suite, 9, de, age) : Promise.resolve(p));
/** Deux cents de plus, quand on arrive au bout de ce qui est affiché. */
export const continuer = (p: Playlist, de: De): Promise<Playlist> => { const jeton = p.suite ?? p.encore; return jeton ? lireSuite(p, jeton, 2, de) : Promise.resolve(p); };

/** Les pages qui suivent les `connues` premières vidéos. */
const pagesDe = (id: string, connues: number, depart: string, pages: number, vieux = SIX): Promise<{ videos: RawVideo[]; encore?: string }> =>
  lireAvec(`fin:${id}:${connues}:${pages}`, vieux, async () => {
    const out: RawVideo[] = [];
    let jeton: string | undefined = depart;
    for (let n = 0; jeton && n < pages; n++) {
      const page: RawPage = await youtube('list', { target: { continuation: jeton }, lang: LANGUE });
      out.push(...page.videos);
      jeton = page.continuation;
    }
    return { videos: out, encore: jeton };
  }, surAncienne);

async function lireSuite(p: Playlist, depart: string, pages: number, de: De, age?: number): Promise<Playlist> {
  const lu = await pagesDe(p.id, p.videos.length, depart, pages, age);
  const dates = await datesDe(p.id, de, age);
  const connus = new Set(p.videos.map((v) => v.id));
  const videos = [...p.videos];
  // La même vidéo peut revenir d'une page à l'autre : on ne la garde qu'une fois.
  for (const v of finies(lu.videos)) if (!connus.has(v.id) && !(p.id.startsWith('UU') && v.duration! <= SHORT)) { connus.add(v.id); videos.push(enVideo(v, dates)); }
  const { sure: _, ...date } = dater(videos, p.maj);
  return { ...p, videos, suite: undefined, encore: lu.encore, ...date, vignette: date.derniere?.id ?? p.vignette };
}
/** De la plus ancienne à la plus récente : les dernières vidéos sont au bout. */
export const versLaFin = (l: Pick<Video, 'le' | 'age'>[]): boolean => { const m = Date.now(); return l.length > 1 && agePresume(l[0]!, m) > agePresume(l.at(-1)!, m); };
/** Pour une étagère : les dernières vidéos d'abord, quitte à les chercher au bout. */
export const jusquAuBout = async (p: Playlist, de: De, age?: number): Promise<Playlist> => (p.suite && versLaFin(p.videos) ? completer(p, de, age) : p);

/** Pour une étagère : la plus récente d'abord. À âge égal, l'ordre de la playlist décide. */
export function recentes(videos: Video[]): Video[] {
  const maintenant = Date.now();
  const ages = new Map(videos.map((v) => [v.id, agePresume(v, maintenant)]));
  const premier = ages.get(videos[0]?.id ?? '') ?? 0, dernier = ages.get(videos.at(-1)?.id ?? '') ?? 0;
  const base = dernier < premier ? videos.toReversed() : [...videos];
  return base.sort((a, b) => { const x = ages.get(a.id)!, y = ages.get(b.id)!; return x === y ? 0 : x - y; });
}

export interface ChaineYT {
  id: string;
  titre: string;
  playlists: PlaylistLue[];
  /** On ne montre que quelques playlists : le reste de la chaîne n'est pas fait de rediffusions. */
  partielle?: boolean;
}
/* « UULV… » : l'onglet « En direct » d'une chaîne, que YouTube tient aussi comme une playlist. « UU… » : tout ce qu'elle publie.
   Elles n'ont pas de titre à elles : `nomListe` les nomme, dans la langue de la page. */
/** Les deux flux d'une chaîne : ce qu'elle met en ligne, et ses directs passés. Même anciens, ce sont des rediffusions. */
export const directsDe = (chaine: string, age?: number): Promise<Flux> => fluxListe(`UULV${chaine.slice(2)}`, age);
export const misesEnLigne = (chaine: string, age?: number): Promise<Flux> => fluxListe(`UULF${chaine.slice(2)}`, age);
/** La liste de tout ce qu'une chaîne publie. Sans direct, celle des vidéos longues suffit : les Shorts n'y sont pas. */
export const listeEntiere = async (chaine: string, age?: number): Promise<string> => {
  const [v, d] = await Promise.all([misesEnLigne(chaine, age), directsDe(chaine, age)]);
  return `${v.length && !d.length ? 'UULF' : 'UU'}${chaine.slice(2)}`;
};
/** La chaîne ou la playlist retenue pour un streamer. */
export async function ouvrirSource(s: Source, age?: number): Promise<ChaineYT> {
  if (s.genre === 'playlist') {
    const l = await listeDe(s.id, age);
    return { id: l.chaine ?? '', titre: l.title || s.titre, playlists: [{ id: s.id, titre: l.title || s.titre, nombre: l.total }], partielle: true };
  }
  const o = await ongletDe(s.id, age);
  const promises = s.partielle ? o.playlists.filter((p) => listeVod(p.titre)) : o.playlists;
  // La page lit de toute façon les trois premières : elles disent ce qui manque aux playlists.
  const tetes = await Promise.all(promises.slice(0, 3).map(async (p) => ({ id: p.id, videos: (await listeDe(p.id, age).catch(() => undefined))?.videos })));
  const creuses = new Set(tetes.filter(({ videos }) => videos && !videos.some((v) => v.duration === undefined || v.duration > SHORT)).map((t) => t.id));
  const playlists = promises.filter((p) => !creuses.has(p.id));
  const rangees = new Set(tetes.flatMap((t) => t.videos?.map((v) => v.id) ?? []));
  const orphelines = (flux: Flux) => flux.slice(0, 5).filter((e) => !rangees.has(e.id)).length;
  const directs = (await directsDe(s.id, age)).toSorted((a, b) => b.publishedAt - a.publishedAt);
  // Un vieux direct oublié ne passe pas devant ses lives d'aujourd'hui.
  const enTete: PlaylistLue[] = [], enQueue: PlaylistLue[] = [];
  const recentes = !s.partielle && playlists.length ? await fluxDe(s.id, age) : [];
  // Une chaîne de rediffusions dont aucune des dernières vidéos n'est rangée : ses étagères seules la feraient croire à l'abandon.
  if (recentes.length && orphelines(recentes) === Math.min(5, recentes.length)) enTete.push({ id: await listeEntiere(s.id, age), titre: '' });
  // Sans playlist, une chaîne de rediffusions montre déjà tout. Ailleurs, ses directs comptent s'ils ne sont pas déjà dans une playlist.
  else if (directs.length && (s.partielle || playlists.length) && orphelines(directs) * 2 > Math.min(5, directs.length)) (!s.partielle && Date.now() - directs[0]!.publishedAt > 90 * JOUR ? enQueue : enTete).push({ id: `UULV${s.id.slice(2)}`, titre: '' });
  return { id: s.id, titre: o.chaine?.titre || s.titre, playlists: [...enTete, ...playlists, ...enQueue], partielle: s.partielle };
}
export const lirePlaylist = (p: PlaylistLue, de: De, age?: number): Promise<Playlist | undefined> => detail(p, de, age);

/** La liste de toute une chaîne, et non celle de ses seuls directs. */
export const estToutes = (id: string): boolean => /^UU(?!LV)/.test(id);
/** Toutes les vidéos longues d'une chaîne, comme une playlist : pour une chaîne qui n'en a aucune à montrer. */
export async function toutesLesVideos(chaine: string, age?: number): Promise<Playlist | undefined> {
  const id = await listeEntiere(chaine, age);
  const lire = (id: string) => detail({ id, titre: '' }, { id: chaine }, age).catch((e) => { if (kindOf(e) === 'missing') return undefined; throw e; });
  return (await lire(id)) ?? (id.startsWith('UULF') ? lire(`UU${chaine.slice(2)}`) : undefined);
}

/** Les dernières archives d'une source : de toute la chaîne, ou des seules playlists que l'on montre. `manque` : YouTube n'a pas dit tout ce qu'il fallait savoir, on ne rend que le reste. */
export async function dernieres(s: Source, combien: number, manque: (e: unknown) => void = () => {}, age?: number): Promise<Video[]> {
  if (s.genre === 'chaine' && !s.partielle) return dernieresDeChaine(s.id, combien, manque, age);
  const yt = await ouvrirSource(s, age);
  const out = new Map<string, Video>();
  // YouTube les classe par « dernière vidéo ajoutée ». Sans heure exacte, une vidéo est trop ancienne pour figurer ici.
  for (const p of await Promise.all(yt.playlists.slice(0, 3).map((l) => detail(l, yt, age)))) for (const v of p?.videos ?? []) if (v.le && v.le <= Date.now() && (v.duree ?? 0) > SHORT) out.set(v.id, v);
  return [...out.values()].sort((a, b) => b.le! - a.le!).slice(0, combien);
}
/** L'heure de sa dernière archive ; 0 si rien ne la donne. */
export const derniereHeure = async (s: Source): Promise<number> =>
  (s.genre === 'chaine' && !s.partielle ? (await fluxDe(s.id))[0]?.publishedAt : (await dernieres(s, 1))[0]?.le) ?? 0;

/** Les vraies archives d'un flux : sans Short, sans direct en cours, sans vidéo programmée. */
async function dernieresDeChaine(chaine: string, combien: number, manque: (e: unknown) => void, age?: number): Promise<Video[]> {
  const flux = await fluxDe(chaine, age);
  const tete = flux.filter((e) => e.publishedAt <= Date.now()).slice(0, combien + 3);
  if (!tete.length) return [];
  const cle = `durees:${chaine}`;
  let durees = (await relire<Record<string, number>>(cle))?.v ?? {};
  if (age !== DE_MEMOIRE && tete.some((e) => durees[e.id] === undefined)) {
    try {
      durees = await lireAvec(`${cle}:${tete[0]!.id}`, DEMI, async () => {
        const l = await youtube('list', { target: { listId: await listeEntiere(chaine) }, lang: LANGUE });
        return Object.fromEntries(l.videos.flatMap((v) => (v.duration ? [[v.id, v.duration]] : [])));
      });
      if (Object.keys(durees).length) await garder(cle, durees);
    } catch (e) { manque(e); }
  }
  // Sans durée, YouTube n'a pas fini : le direct tourne encore, ou la vidéo est programmée.
  return tete.filter((e) => (durees[e.id] ?? 0) > SHORT).slice(0, combien).map((e) => ({ id: e.id, titre: e.title, le: e.publishedAt, duree: durees[e.id], ecrites: e.ecrites }));
}

/**
 * La playlist où chacune de ces vidéos a été ajoutée, même une que les archives ne montrent pas, ou `parmi` celles-là seulement. Rangée nulle part, une vidéo n'a pas de réponse.
 * YouTube les classe par « dernière vidéo ajoutée » : dès que l'une n'a pas bougé depuis la mise en ligne, les suivantes non plus.
 */
export async function rangees(s: Source, videos: Video[], parmi?: PlaylistLue[]): Promise<Map<string, PlaylistLue>> {
  if (s.genre === 'playlist') { const { playlists: [p] } = await ouvrirSource(s); return new Map(videos.map((v) => [v.id, p!])); }
  const ou = new Map<string, PlaylistLue>();
  const le = Math.max(...videos.map((v) => v.le!)), age = Date.now() - le;
  // On range parfois après coup : la question se repose à deux fois l'âge de la vidéo, puis quatre, puis huit.
  let vieux = Math.min(SIX, age / 2);
  const playlists = parmi ?? (await debutOnglet(s.id, vieux)).playlists;
  for (const p of playlists.slice(0, 8)) {
    const l = await listeDe(p.id, vieux).catch(() => undefined);
    if (!l) continue;
    const jour = jourDe(l.maj), immobile = jour !== undefined && jour + 2 * JOUR < le;
    const noter = (lues: RawVideo[]) => { for (const v of videos) if (!ou.has(v.id) && lues.some((x) => x.id === v.id)) ou.set(v.id, p); return ou.size === videos.length; };
    if (noter(l.videos)) break;
    if (l.continuation && !immobile && versLaFin(l.videos.map((v) => enVideo(v, new Map())))) {
      if (noter((await pagesDe(p.id, finies(l.videos).length, l.continuation, 9, vieux).catch(() => undefined))?.videos ?? [])) break;
    }
    // À partir d'ici, ce qu'on a lu depuis la mise en ligne vaut toujours.
    if (immobile) vieux = age;
  }
  return ou;
}

export interface CarteListe { streamer: Streamer; source: Source; chaineYT: ChaineYT; playlist: Playlist }
export interface CarteVideo { streamer: Streamer; source: Source; video: Video; playlist?: PlaylistLue }
