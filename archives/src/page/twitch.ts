import { garder, relire } from './memoire';

/* La requête anonyme de Twitch, la même que le reste de l'extension. */
const CLIENT = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const RE_LOGIN = /^[a-z0-9_]{1,25}$/;
/** Ce qui dit « rediffusions » dans un titre ou une adresse. */
export const RE_VOD = /\bvods?\b|replay|redif|archiv|vod$|vods$|full ?stream|streams? complet|live channel|past broadcast|архивы? стрим|запис[ьи] стрим/i;
/** « Les replays sont sur Twitch », « mes VOD : lien ci-dessous », « … sont sur ma chaîne secondaire » : elles ne sont pas ici. « Rediffusions de mes lives sur Twitch », si. */
const AILLEURS = new RegExp([
  '(?:vods?|replays?|redif\\p{L}*)(?:\\s+(?:sont|est|dispo\\p{L}*|compl[eè]te?s?|enti[eè]re?s?|aussi|uniquement|toujours|are|is|available|full|only|also))*\\s+(?:sur|on|at)\\s+(?:ma |mon |my |notre |the |la )?(?:cha[iî]ne |channel |page )?twitch',
  '(?:vods?|replays?|redif\\p{L}*)[^.!?]{0,40}\\s(?:sont|dispo\\p{L}*|are|available)(?:\\s+\\p{L}+){0,2}\\s+(?:sur|on|at)\\s+(?:ma |mon |my |notre |the |la )?(?:cha[iî]ne |channel |page )?twitch',
  '(?:vods?|replays?|redif\\p{L}*)[^.!?]{0,30}(?<!\\p{L})(?:liens?|links?)(?!\\p{L})',
  '(?:sont|dispo\\p{L}*|retrouve\\p{L}*|available|are|find)(?!\\p{L})[^.!?]{0,40}\\s(?:sur|on)\\s+(?:ma|mon|my|la|the|notre)\\s+(?:cha[iî]ne|channel)\\s+(?:secondaire|vods?|replays?|redif\\p{L}*)',
].join('|'), 'iu');
const SANS = /(?<!\p{L})(?:pas|plus|aucune?|sans|no|not|without)\s+(?:de |d[’']|any )?(?:vods?|replays?|redif)/iu;
/**
 * La description d'une chaîne YouTube dit-elle qu'elle est faite de rediffusions ? Une ligne qui renvoie
 * ailleurs parle d'une autre chaîne, et « Première VOD : 2010 » d'une date.
 */
export const ditVod = (description: string): boolean => description.split(/\n+/).map((l) => l.replace(/\binstant replays?\b|\breplay(?: value|ab)\w*/gi, '')).some((l) =>
  RE_VOD.test(l) && !AILLEURS.test(l) && !SANS.test(l) && (!/archiv/i.test(l) || RE_VOD.test(l.replace(/archiv/gi, '')) || /stream|lives?\b|twitch|directs?\b/i.test(l)) && !/https?:\/\/|www\.|youtube\.com|(?:^|\s)@[\w.-]{3,}/i.test(l)
  && !/(?:premi[èe]re?|1[èe]?re|first)\s+(?:vods?|replays?|rediff)/i.test(l)
  && !/(?:autre|seconde?|deuxi[èe]me|secondaire|2[èe]?(?:me)?|second|other|2nd)\s+(?:cha[iî]ne|channel)|(?:cha[iî]ne|channel)\s+(?:secondaire|vods?|replays?|rediff\p{L}*)\s*:/iu.test(l));
/** Une archive tenue par quelqu'un d'autre le dit presque toujours. */
const RE_FAN = new RegExp([
  'un-?official', '(?:non|not|pas|isn[’\']t)[- ](?:an |the |une? |la |his |her )?(?:cha[iî]ne |channel )?offi[cz]i', 'no (?:es )?(?:un |el |la )?(?:canal |cuenta )?oficial',
  'n[ãa]o (?:[ée] )?(?:o |um )?(?:canal )?oficial', 'non (?:[èe] )?(?:il |un )?(?:canale )?ufficiale', '(?:inoffiziell|(?:nicht|kein) (?:der )?offiziell)', 'неофициальн', 'не является официальн',
  'not (?:affiliated|associated)', 'fan[- ]?(?:made|run|channel|page|account|archive)', '(?:g[ée]r[ée]e?|tenue?|cr[ée][ée]e?|faite?|run|made|managed|maintained|created|hosted)\\s+(?:par|by)\\s+(?:une? |des |la |les |an? |the |some )?(?:fans?|viewers?|abonn[ée]e?s?|spectat\\p{L}+|communaut[ée]|community)(?!\\p{L})',
  '(?:cha[iî]ne|compte|page|canal) (?:de )?fans?(?!\\p{L})',
].join('|'), 'iu');
export const nonOfficielle = (texte: string): boolean => RE_FAN.test(texte);
const RE_LISTE_VOD = /(?<!\p{L})vods?(?!\p{L})|redif|replay|full ?streams?|(?:streams?|lives?|directs?) (?:complets?|entiers?)|past broadcast|archives?\P{L}.*(?:twitch|stream|live)|(?:twitch|streams?|lives?)\P{L}.*archives?/iu;
/** Une playlist de rediffusions, d'après son titre. Une « VOD review » commente la partie d'un autre. */
export const listeVod = (titre: string): boolean => RE_LISTE_VOD.test(titre) && !/\breviews?\b/i.test(titre);

export interface Streamer {
  login: string;
  nom: string;
  avatar: string;
  followers?: number;
  partenaire: boolean;
  /** Adresses YouTube que Twitch donne pour cette chaîne. */
  liens: { url: string; titre: string; vod: boolean }[];
}

const REQUETE = 'query TseArchives($l:[String!]){users(logins:$l){login displayName profileImageURL(width:150) description followers{totalCount} roles{isPartner} channel{socialMedias{name title url}} panels{... on DefaultPanel{title linkURL description}}}}';
/** Une adresse mal encodée (« Andr%E9 ») se garde telle quelle : elle ne doit pas faire perdre la réponse entière. */
export const decoder = (t: string): string => { try { return decodeURIComponent(t); } catch { return t; } };
const RE_YT = /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s"'<>)\]]+/gi;

interface Brut {
  login: string; displayName: string; profileImageURL: string | null; description: string | null;
  followers: { totalCount: number } | null; roles: { isPartner: boolean } | null;
  channel: { socialMedias: { name: string; title: string; url: string }[] | null } | null;
  panels: ({ title?: string | null; linkURL?: string | null; description?: string | null } | null)[] | null;
}

const lireBrut = (u: Brut): Streamer => {
  const liens = new Map<string, { url: string; titre: string; vod: boolean }>();
  const poser = (url: string, titre: string) => {
    const propre = url.replace(/[.,;:!?]+$/, '');
    const cle = propre.toLowerCase().replace(/\/+$/, '');
    const vod = RE_VOD.test(titre) || RE_VOD.test(decoder(propre));
    const deja = liens.get(cle);
    if (deja) deja.vod ||= vod;
    else liens.set(cle, { url: propre, titre, vod });
  };
  for (const s of u.channel?.socialMedias ?? []) for (const [m] of (s?.url ?? '').matchAll(RE_YT)) poser(m, s.title ?? '');
  for (const p of u.panels ?? []) {
    if (!p) continue;
    if (p.linkURL) for (const [m] of p.linkURL.matchAll(RE_YT)) poser(m, p.title ?? '');
    for (const [m] of (p.description ?? '').matchAll(RE_YT)) poser(m, p.title ?? '');
  }
  for (const [m] of (u.description ?? '').matchAll(RE_YT)) poser(m, '');
  return {
    login: u.login, nom: u.displayName || u.login,
    avatar: /^https:\/\/static-cdn\.jtvnw\.net\//.test(u.profileImageURL ?? '') ? u.profileImageURL! : '',
    followers: u.followers?.totalCount, partenaire: !!u.roles?.isPartner, liens: [...liens.values()].slice(0, 12),
  };
};

/** Plusieurs demandes en un envoi. Une réponse par demande, ou rien pour celle que Twitch n'a pas su rendre. */
export async function gql(demandes: { query: string; variables: object }[]): Promise<(object | undefined)[]> {
  const r = await fetch('https://gql.twitch.tv/gql', { method: 'POST', credentials: 'omit', headers: { 'Client-ID': CLIENT, 'Content-Type': 'application/json' }, body: JSON.stringify(demandes) });
  if (!r.ok) throw new Error(`Twitch : ${r.status}`);
  const d = await r.json();
  return Array.isArray(d) ? d.map((x) => x?.data ?? undefined) : [];
}

const JOUR = 86_400_000;
/** `entiere` : Twitch n'a signalé aucune erreur. Sinon, une chaîne absente de la réponse existe peut-être quand même. */
async function demander(logins: string[]): Promise<Map<string, Streamer> & { entiere?: boolean }> {
  const r = await fetch('https://gql.twitch.tv/gql', {
    method: 'POST', credentials: 'omit', headers: { 'Client-ID': CLIENT, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: REQUETE, variables: { l: logins } }),
  });
  if (!r.ok) throw new Error(`Twitch : ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d?.data?.users)) throw new Error('Twitch : réponse illisible');
  return Object.assign(new Map((d.data.users as (Brut | null)[]).flatMap((u) => (u?.login ? [[u.login, lireBrut(u)] as const] : []))), { entiere: !d.errors?.length });
}

/** En live, maintenant : jamais gardé, une réponse d'hier mentirait. */
export async function enLive(login: string): Promise<boolean> {
  const r = await fetch('https://gql.twitch.tv/gql', {
    method: 'POST', credentials: 'omit', headers: { 'Client-ID': CLIENT, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'query TseArchivesLive($l:String!){user(login:$l){stream{id}}}', variables: { l: login } }),
  });
  return !!(await r.json())?.data?.user?.stream;
}

/**
 * Twitch ne rend les panneaux que de cinq chaînes par demande : aux suivantes, il donne une liste vide sans le dire.
 * Mesuré sur 172 chaînes : par trente, 143 sans leurs panneaux ; par cinq, aucune.
 */
const PAR_LOT = 5, LOTS = 6;
/** Le « 2 » : ce qui avait été gardé par trente a perdu des liens. */
const FICHE = 'twitch2:';
/** `null` : Twitch ne connaît pas cette chaîne. `undefined` : il n'a pas su la rendre. */
type Reponse = Streamer | null | undefined;
/** La barre et la page demandent souvent les mêmes, au même instant : une seule demande par chaîne, et six envois à la fois pour tout le monde. */
const enRoute = new Map<string, Promise<Reponse>>();
const file: { login: string; rendre: (s: Reponse) => void }[] = [];
let envois = 0;
const demanderFiche = (login: string): Promise<Reponse> => {
  let p = enRoute.get(login);
  if (!p) {
    p = new Promise<Reponse>((rendre) => { if (file.push({ login, rendre }) === 1) queueMicrotask(envoyer); }).finally(() => enRoute.delete(login));
    enRoute.set(login, p);
  }
  return p;
};
const envoyer = (): void => { while (envois < LOTS && file.length) { envois++; void parLot(file.splice(0, PAR_LOT)).finally(() => { envois--; envoyer(); }); } };
async function parLot(lot: typeof file): Promise<void> {
  const logins = lot.map((x) => x.login);
  // Un paquet manqué, c'est cinq chaînes de moins : il a droit à un second essai.
  const lus = await demander(logins).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => demander(logins))).catch(() => undefined);
  for (const { login, rendre } of lot) {
    const s = lus?.get(login) ?? (lus?.entiere ? null : undefined);
    if (s !== undefined) void garder(FICHE + login, s);
    rendre(s);
  }
}
/**
 * La fiche Twitch de chacune de ces chaînes, dès qu'elle est là ; rien pour une chaîne introuvable, une erreur si Twitch n'a pas su la rendre. Gardée un jour.
 * Plus vieille, elle sert quand même et se redemande derrière : un nom ou une image changent rarement (4.33.0.34). `exactes` : on attend la neuve.
 */
export async function fiches(logins: string[], exactes = false): Promise<Map<string, Promise<Streamer | undefined>>> {
  const gardees = await Promise.all([...new Set(logins)].filter((l) => RE_LOGIN.test(l)).map(async (l) => [l, await relire<Streamer | null>(FICHE + l)] as const));
  return new Map(gardees.map(([l, g]) => {
    const p = g && Date.now() - g.le < JOUR ? Promise.resolve(g.v) : demanderFiche(l).then((s) => s ?? (s === null ? null : g?.v));
    const f = (g?.v && !exactes ? Promise.resolve(g.v) : p).then((s) => { if (s === undefined) throw new Error('Twitch'); return s ?? undefined; });
    // Une fiche en panne se dit à qui l'attend, pas ici.
    f.catch(() => {});
    return [l, f];
  }));
}
/** Les mêmes, toutes ensemble. Une chaîne introuvable n'y est pas ; celles que Twitch n'a pas su rendre vont dans `perdues`. */
export async function streamers(logins: string[], perdues?: Set<string>): Promise<Map<string, Streamer>> {
  const out = new Map<string, Streamer>();
  for (const [l, f] of await fiches(logins)) { const s = await f.catch(() => void perdues?.add(l)); if (s) out.set(l, s); }
  return out;
}

/* Qui l'on suit : le relevé de l'extension (« tse:roster »), le bouton « Suivre » des pages de chaîne, plus frais que lui, et les cartes de la barre,
   que l'extension n'écrit au stockage que toutes les cinq minutes.
   Une date par chaîne ; négative, on ne la suit plus. Hors de cette liste, aucune archive, et aucune demande à YouTube. */
const RELEVE = 'tse:roster', BOUTONS = 'tse:archives:boutons';
type Dates = Record<string, number>;
const lireDates = (brut: string | null): Dates => { try { return JSON.parse(brut ?? '{}') ?? {}; } catch { return {}; } };
/** Les chaînes vues dans la barre depuis que cette page est ouverte, à l'heure où elles y sont apparues. */
const enBarre = new Map<string, number>();
export function noterBarre(): void {
  // En « Top Chaînes », la barre ne montre plus les chaînes suivies.
  if (!document.body || document.body.matches('.tse-global-mode, .tse-global-ready')) return;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('#side-nav a[data-test-selector="followed-channel"]')) {
    const l = a.getAttribute('href')?.match(/^(?:https:\/\/www\.twitch\.tv)?\/([a-z0-9_]{1,25})\/?$/i)?.[1]?.toLowerCase();
    // Les cartes que l'extension fabrique viennent du relevé : elles n'apprennent rien.
    if (l && !enBarre.has(l) && !a.closest('[data-tse-synthetic="true"]')) enBarre.set(l, Date.now());
  }
}
export const barreVue = (): boolean => enBarre.size > 0;
let gardees: { releve: string | null; boutons: string | null; barre: number; dates: Dates } | undefined;
function dates(): Dates {
  let releve: string | null = null, boutons: string | null = null;
  try { releve = localStorage.getItem(RELEVE); boutons = localStorage.getItem(BOUTONS); } catch { /* stockage refusé */ }
  if (gardees && gardees.releve === releve && gardees.boutons === boutons && gardees.barre === enBarre.size) return gardees.dates;
  const d: Dates = {};
  for (const [l, t] of [...Object.entries(lireDates(releve)), ...Object.entries(lireDates(boutons)), ...enBarre]) if (RE_LOGIN.test(l) && Math.abs(Number(t)) > Math.abs(d[l] ?? 0)) d[l] = Number(t);
  gardees = { releve, boutons, barre: enBarre.size, dates: d };
  return d;
}
export const suit = (login: string): boolean => (dates()[login] ?? 0) > 0;
/** La plus récemment vue d'abord. */
export const suivies = (): string[] => Object.entries(dates()).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).map(([l]) => l);
/** Ce que dit le bouton d'une page de chaîne. Il ne s'écrit que s'il apprend quelque chose. */
export function noterBouton(login: string, oui: boolean): void {
  if (!RE_LOGIN.test(login) || suit(login) === oui) return;
  try {
    const b = lireDates(localStorage.getItem(BOUTONS));
    b[login] = oui ? Date.now() : -Date.now();
    localStorage.setItem(BOUTONS, JSON.stringify(Object.fromEntries(Object.entries(b).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 200))));
  } catch { /* stockage refusé */ }
}
