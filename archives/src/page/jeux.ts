/* LES JEUX. Le jeu d'une vidéo, d'après son titre. YouTube ne le donne jamais : c'est Twitch qui dit si un morceau de titre est le nom exact d'un jeu. Comme des mots ordinaires
   le sont aussi (« Justice », « Dreams »), un nom d'un seul mot demande une seconde preuve. */
import { parDate, tirees, type Rayon, type Tiree } from './fonds.svelte';
import { garder, relire } from './memoire';
import { morceaux, plat } from './titres';
import { gql } from './twitch';

export interface Jeu { id: string; nom: string; suivi: number; image: string }
/** Ce que Twitch a dit d'un nom : un jeu, ou rien, et le jour où il l'a dit. */
type Connus = Record<string, [jour: number, jeu: Jeu | 0]>;
const JOUR = 86_400_000, MOIS = 30;
const aujourdhui = (): number => Math.floor(Date.now() / JOUR);
/** Quinze noms par demande : au-delà, Twitch refuse. Dix demandes par envoi. */
const PAR_DEMANDE = 15, DEMANDES = 10;
/** Un mot seul n'est un jeu que si vingt mille personnes le suivent, ou si la chaîne y a joué sur Twitch. Reconnu n'importe où dans un titre, il en faut un million, et six lettres. */
const SUIVI = 20_000, CELEBRE = 1_000_000;
/** Des catégories de Twitch qui ne sont pas des jeux, et que rien d'autre ne distingue. Les autres portent l'étiquette « IRL » ou « Creative ». */
const PAS_DES_JEUX = new Set(['499973', '66082', '27284', '515467', '499634', '29452', '1717826546', '498592']);

export interface Brut { id: string; name: string; displayName: string; followersCount?: number | null; boxArtURL?: string | null; tags: { tagName: string }[] | null }
/** Une catégorie de Twitch, si c'est un jeu. */
export const jeuDe = (g: Brut | null | undefined): Jeu | 0 =>
  !g?.id || PAS_DES_JEUX.has(g.id) || g.tags?.some((t) => /^(irl|creative)$/i.test(t.tagName)) ? 0
    : { id: g.id, nom: g.displayName || g.name, suivi: g.followersCount ?? 0, image: /^https:\/\/static-cdn\.jtvnw\.net\/ttv-boxart\//.test(g.boxArtURL ?? '') ? g.boxArtURL! : '' };

const CLE = 'jeux';
let connus: Connus | undefined;
const table = async (): Promise<Connus> => (connus ??= (await relire<Connus>(CLE))?.v ?? {});

/** Tout effacer, dans les options, vaut aussi pour cette page. */
export const oublierJeux = (): void => { connus = undefined; };
/** Quatre envois à la fois. */
const ENSEMBLE = 4;
/** Demande à Twitch ce qu'il ne nous a pas encore dit, et dit s'il y avait quelque chose à apprendre. Une panne laisse ces noms sans réponse : on les redemandera. */
export async function apprendre(noms: Map<string, string>): Promise<boolean> {
  const t = await table(), jour = aujourdhui();
  const manque = [...noms].filter(([cle]) => !t[cle] || jour - t[cle]![0] > MOIS);
  const envois: [string, string][][] = [];
  for (let i = 0; i < manque.length; i += PAR_DEMANDE * DEMANDES) envois.push(manque.slice(i, i + PAR_DEMANDE * DEMANDES));
  const suite = envois[Symbol.iterator]();
  await Promise.all(Array.from({ length: ENSEMBLE }, async () => { for (const envoi of suite) {
    const lots: [string, string][][] = [];
    for (let i = 0; i < envoi.length; i += PAR_DEMANDE) lots.push(envoi.slice(i, i + PAR_DEMANDE));
    const lus = await gql(lots.map((lot) => ({
      query: `query TseArchivesJeux(${lot.map((_, j) => `$a${j}:String!`).join()}){${lot.map((_, j) => `a${j}:game(name:$a${j}){id name displayName followersCount boxArtURL(width:144,height:192) tags(tagType:CONTENT){tagName}}`).join(' ')}}`,
      variables: Object.fromEntries(lot.map(([, nom], j) => [`a${j}`, nom])),
    })));
    for (const [i, lot] of lots.entries()) for (const [j, [cle]] of lot.entries()) {
      const d = lus[i] as Record<string, Brut | null> | undefined;
      if (d && `a${j}` in d) t[cle] = [jour, jeuDe(d[`a${j}`])];
    }
  } }));
  if (manque.length) await garder(CLE, t);
  return manque.length > 0;
}
/** Les jeux auxquels ces chaînes ont joué sur Twitch, d'après leurs derniers directs. Twitch les efface après quelques semaines : ce que l'on a su d'eux, on le garde. */
type Joues = Record<string, [jour: number, jeux: string[]]>;
const JOUES = 'joues';
interface Directs { users?: ({ login: string; videos: { edges: { node: { game: { id: string } | null } | null }[] } | null } | null)[] }
export async function jouesSurTwitch(logins: string[]): Promise<Joues> {
  const t = (await relire<Joues>(JOUES))?.v ?? {}, jour = aujourdhui(), manque = logins.filter((l) => t[l]?.[0] !== jour);
  const lots = Array.from({ length: Math.ceil(manque.length / 10) }, (_, i) => manque.slice(i * 10, i * 10 + 10)), suite = lots[Symbol.iterator]();
  await Promise.all(Array.from({ length: ENSEMBLE }, async () => { for (const l of suite) {
    const [d] = await gql([{ query: 'query TseArchivesJoues($l:[String!]){users(logins:$l){login videos(first:30,type:ARCHIVE,sort:TIME){edges{node{game{id}}}}}}', variables: { l } }]);
    for (const u of (d as Directs | undefined)?.users ?? [])
      if (u) t[u.login] = [jour, [...new Set([...(t[u.login]?.[1] ?? []), ...(u.videos?.edges ?? []).flatMap((e) => e.node?.game?.id ?? [])])]];
  } }));
  if (manque.length) await garder(JOUES, t);
  return t;
}

/** Ce que l'on demande à Twitch : les morceaux qui reviennent dans deux titres au moins. Un jeu d'une seule vidéo ne ferait pas une rangée. */
export function aDemander(titres: Iterable<string>): Map<string, string> {
  const vus = new Map<string, number>(), ecrits = new Map<string, string>();
  for (const titre of titres) for (const m of morceaux(titre)) { const cle = plat(m); vus.set(cle, (vus.get(cle) ?? 0) + 1); if (!ecrits.has(cle)) ecrits.set(cle, m); }
  return new Map([...ecrits].filter(([cle]) => vus.get(cle)! > 1));
}

/** Ce que l'on sait des jeux à cet instant : de quoi lire un titre sans rien demander. */
export class Ludotheque {
  private readonly parNom = new Map<string, Jeu>();
  /** Assez connus, ou assez longs, pour compter même au milieu d'une phrase. */
  private readonly partout: [string, Jeu][] = [];
  constructor(connus: Connus) {
    for (const [cle, [, jeu]] of Object.entries(connus)) if (jeu) this.parNom.set(cle, jeu);
    for (const [cle, jeu] of this.parNom) {
      const nom = plat(jeu.nom);
      // « MW4 » mène au bon jeu, mais c'est son nom entier que l'on cherche dans les phrases.
      if (cle === nom && (cle.includes(' ') ? cle.length > 7 : cle.length > 5 && jeu.suivi >= CELEBRE)) this.partout.push([` ${cle} `, jeu]);
    }
    this.partout.sort((a, b) => b[0].length - a[0].length);
  }
  /** Un mot seul, ou un surnom que Twitch rapproche d'un autre nom : peu suivi, il faut que la chaîne y ait joué. */
  static douteux = (cle: string, jeu: Jeu): boolean => jeu.suivi < SUIVI && (!cle.includes(' ') || !plat(jeu.nom).startsWith(cle));
  /** Par son identifiant, pour la page d'un jeu. */
  nomme = (id: string): Jeu | undefined => [...this.parNom.values()].find((j) => j.id === id);
  /** `joues` : les jeux de cette chaîne sur Twitch. */
  de(titre: string, joues: string[] = []): Jeu | undefined {
    const trouves = morceaux(titre).flatMap((m) => { const cle = plat(m), jeu = this.parNom.get(cle); return jeu && (!Ludotheque.douteux(cle, jeu) || joues.includes(jeu.id)) ? [jeu] : []; });
    if (trouves.length) return trouves.reduce((a, b) => (b.suivi > a.suivi ? b : a));
    const t = ` ${plat(titre)} `;
    return this.partout.find(([nom]) => t.includes(nom))?.[1];
  }
}
export const ludotheque = async (): Promise<Ludotheque> => new Ludotheque(await table());

export interface Rangee { jeu: Jeu; cartes: Tiree[]; chaines: number }
/** Les jeux d'une chaîne ne changent qu'avec elle, ou avec ce que l'on sait des jeux : treize mille titres ne se relisent pas à chaque chaîne qui arrive. */
const deChaine = new WeakMap<Rayon, { ludo: Ludotheque; joues?: string[]; jeux: [Jeu, Tiree][] }>();
function jeuxDe(r: Rayon, ludo: Ludotheque, joues: string[] | undefined): [Jeu, Tiree][] {
  let g = deChaine.get(r);
  if (g?.ludo !== ludo || g.joues !== joues) deChaine.set(r, (g = { ludo, joues, jeux: tirees(r).flatMap((t): [Jeu, Tiree][] => { const jeu = ludo.de(t.video.titre, joues); return jeu ? [[jeu, t]] : []; }) }));
  return g.jeux;
}
/** Une rangée par jeu, toutes chaînes confondues, la vidéo la plus récente d'abord. */
export function rangees(rayons: Rayon[], ludo: Ludotheque, joues: Joues): Rangee[] {
  const par = new Map<string, Rangee>();
  for (const r of rayons) for (const [jeu, t] of jeuxDe(r, ludo, joues[r.login]?.[1])) {
    const rangee = par.get(jeu.id) ?? { jeu, cartes: [], chaines: 0 };
    rangee.cartes.push(t);
    par.set(jeu.id, rangee);
  }
  for (const x of par.values()) { x.cartes.sort(parDate); x.chaines = new Set(x.cartes.map((c) => c.rayon.login)).size; }
  return [...par.values()].sort((a, b) => parDate(a.cartes[0]!, b.cartes[0]!));
}
