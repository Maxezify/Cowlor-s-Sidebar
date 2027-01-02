/* DE QUEL LIVE VIENT CETTE ARCHIVE ? YouTube ne le dit pas. Deux preuves le disent : la date que la chaîne écrit sous sa vidéo, et le jeu que nomme son titre, quand un seul live y a été
   consacré. Éprouvées sur 147 archives de 17 chaînes : 112 reliées, et jamais de désaccord quand les deux preuves existent. Sans preuve, ou si elles se contredisent, rien n'est dit. */
import { datesEcrites } from './ecrites';
import { jeuDe, type Brut as JeuBrut } from './jeux';
import { plat } from './titres';
import { gql } from './twitch';

const H = 3_600_000, JOUR = 24 * H;
/** Deux enregistrements séparés d'une coupure sont le même live (MEME_DIRECT_MS de content.js). */
const COUPURE = 15 * 60_000;
/** Un jeu peut revenir un mois plus tard : on ne compare que les lives des trois semaines d'avant la mise en ligne. */
const AVANT = 21 * JOUR;
/** Un générique, un écran de fin : l'archive peut durer dix minutes de plus que ce qu'elle montre. */
const MARGE = 600;

/** `jeux` : combien de secondes chacun a duré, sous son nom sans accents ni signes. */
export interface Live { debut: number; fin: number; titre: string; jeux: Record<string, number> }
/** `fin` : celle du dernier live, même quand Twitch n'en garde aucune rediffusion. */
export interface Lives { lives: Live[]; fin?: number }
/** Le live retrouvé. Sans rediffusion, on n'en connaît que la fin ; `jour` est celui que l'on affiche. */
export interface Origine { debut: number; jour: number; titre?: string }

interface Moment { durationMilliseconds: number; details: { game?: JeuBrut | null } | null }
interface Enregistrement { createdAt: string; lengthSeconds: number; title: string | null; game: JeuBrut | null; moments: { edges: { node: Moment }[] } | null }
interface Chaine { login: string; lastBroadcast: { startedAt: string | null } | null; videos: { edges: { node: Enregistrement | null }[] } | null }

export function lireLives(u: Omit<Chaine, 'login'>): Lives {
  const lives: Live[] = [];
  for (const v of (u.videos?.edges ?? []).flatMap((e) => e.node ?? []).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
    const debut = Date.parse(v.createdAt), chapitres = (v.moments?.edges ?? []).map((e) => e.node), jeux: Record<string, number> = {};
    const compter = (g: JeuBrut | null | undefined, s: number) => { if (jeuDe(g)) for (const nom of new Set([plat(g!.displayName), plat(g!.name)])) jeux[nom] = (jeux[nom] ?? 0) + s; };
    const dits = chapitres.reduce((s, c) => s + c.durationMilliseconds / 1000, 0);
    // Le dernier chapitre n'a pas toujours sa durée : c'est ce qui reste.
    for (const c of chapitres) compter(c.details?.game, c.durationMilliseconds / 1000 || Math.max(0, v.lengthSeconds - dits));
    if (!chapitres.length) compter(v.game, v.lengthSeconds);
    const fin = debut + v.lengthSeconds * 1000, avant = lives.at(-1);
    if (avant && debut - avant.fin < COUPURE) { avant.fin = fin; for (const [nom, s] of Object.entries(jeux)) avant.jeux[nom] = (avant.jeux[nom] ?? 0) + s; }
    else lives.push({ debut, fin, titre: v.title ?? '', jeux });
  }
  const fin = Date.parse(u.lastBroadcast?.startedAt ?? '');
  return { lives, fin: Number.isFinite(fin) ? fin : undefined };
}
/** Dix chaînes par demande. */
export const PAR_DEMANDE = 10;
const JEU = 'id name displayName tags(tagType:CONTENT){tagName}';
/** Les derniers lives de ces chaînes, avec ce qu'elles y ont joué. */
export async function livesDe(logins: string[]): Promise<Map<string, Lives>> {
  const [d] = await gql([{
    query: `query TseArchivesLives($l:[String!]){users(logins:$l){login lastBroadcast{startedAt} videos(first:30,type:ARCHIVE,sort:TIME){edges{node{createdAt lengthSeconds title game{${JEU}} moments(momentRequestType:VIDEO_CHAPTER_MARKERS,first:30){edges{node{durationMilliseconds details{... on GameChangeMomentDetails{game{${JEU}}}}}}}}}}}}`,
    variables: { l: logins },
  }]);
  const users = (d as { users?: (Chaine | null)[] } | undefined)?.users;
  if (!users) throw new Error('Twitch : réponse illisible');
  return new Map(users.flatMap((u) => (u ? [[u.login, lireLives(u)] as const] : [])));
}

const iso = (t: number): string => { const d = new Date(t), deux = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; };
const midi = (jour: string): number => new Date(`${jour}T12:00`).getTime();
const secondes = (l: Live): number => (l.fin - l.debut) / 1000;

export interface Archive { titre: string; duree?: number; le?: number; /** Les dates lues sous la vidéo. */ ecrites?: string[][] }
export function liveDe(v: Archive, { lives, fin }: Lives): Origine | undefined {
  const { le, duree } = v;
  if (!le || !duree) return undefined;
  const avant = lives.filter((l) => l.debut < le);
  const parJeu = (): Live | undefined => {
    const titre = ` ${plat(v.titre)} `;
    const jeu = [...new Set(avant.flatMap((l) => Object.keys(l.jeux)))].filter((nom) => titre.includes(` ${nom} `)).sort((a, b) => b.length - a.length)[0];
    const l = jeu ? avant.filter((x) => le - x.debut < AVANT && jeu in x.jeux) : [];
    return l.length === 1 && duree <= l[0]!.jeux[jeu!]! + MARGE ? l[0] : undefined;
  };
  // Plusieurs dates qui ne sont pas le même jour : on ne sait pas laquelle est celle du live.
  const dites = [...(v.ecrites ?? []), ...datesEcrites(v.titre, true)], jours = dites[0]?.filter((j) => dites.every((d) => d.includes(j)));
  const jeu = parJeu();
  if (!jours?.length) return jeu && { debut: jeu.debut, jour: jeu.debut, titre: jeu.titre };
  const ceux = avant.filter((l) => jours.includes(iso(l.debut)));
  if (ceux.length) {
    // Deux lives le même jour : le jeu tranche, sinon c'est le plus long. « 02/01 » peut aussi désigner deux jours : alors, rien.
    const l = ceux.includes(jeu!) ? jeu! : ceux.reduce((a, b) => (secondes(b) > secondes(a) ? b : a));
    return new Set(ceux.map((x) => iso(x.debut))).size === 1 && duree <= secondes(l) + MARGE && (!jeu || iso(jeu.debut) === iso(l.debut)) ? { debut: l.debut, jour: l.debut, titre: l.titre } : undefined;
  }
  // Twitch n'en a pas gardé la rediffusion, mais dit quand le dernier live s'est fini : ce jour-là, ou dans la nuit qui le suit.
  const jour = fin && fin < le && !jeu && !lives.some((l) => Math.abs(l.fin - fin) < COUPURE) ? jours.find((j) => j === iso(fin) || j === iso(fin - 8 * H)) : undefined;
  return jour ? { debut: fin!, jour: midi(jour) } : undefined;
}
