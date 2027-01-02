import { kindOf, YoutubeError } from '@/lib/youtube/errors';
import { YOUTUBE } from '../contrat';
import { debutOnglet, directsDe, fluxDe, listeDe, misesEnLigne, ongletDe } from './donnees';
import { lireAvec, oublier, relire } from './memoire';
import { calme, youtube } from './pont';
import { partagee, plat, ressemble } from './sienne';
import { LANGUE } from './textes';
import { decoder, ditVod, listeVod, nonOfficielle, RE_VOD, fiches, type Streamer } from './twitch';

export interface Source {
  genre: 'chaine' | 'playlist';
  id: string;
  titre: string;
  /** « @nom », quand YouTube l'a dit. */
  pseudo?: string;
  /** Qui l'a donnée : vous, sa page Twitch, sa chaîne principale, une recherche vérifiée, ou vous après une recherche. */
  origine: 'vous' | 'twitch' | 'citee' | 'recherche' | 'confirmee';
  /** Faite de rediffusions : tout s'y montre. */
  vod: boolean;
  /** Une chaîne principale : seuls ses playlists de rediffusions et ses directs passés se montrent. */
  partielle?: boolean;
  /** Seule sa description parle de rediffusions : une chaîne qui en porte le nom passe devant. */
  dite?: boolean;
  /** Sa chaîne principale, où ses lives arrivent quand celle des rediffusions s'est arrêtée, ou n'existe pas : elle passe devant. */
  releve?: boolean;
  /** YouTube n'a pas tout dit : il en existe peut-être une meilleure. */
  doute?: boolean;
}

const RE_CHAINE = /^UC[\w-]{22}$/;
const RE_LISTE = /^[A-Z]{2}[\w-]{8,60}$/;
const CLE = 'tse:archives:liens';
/** `vous` : le lien ajouté ou confirmé ; `non` : celles que la croix a écartées ; `choix` : celle du sélecteur. */
interface Choix { vous?: Source; non?: string[]; choix?: string }

export const lireChoix = (): Record<string, Choix> => {
  try { return JSON.parse(localStorage.getItem(CLE) ?? '{}') ?? {}; } catch { return {}; }
};
/** Rappelé à chaque changement, d'où qu'il vienne : la barre et l'onglet de la chaîne doivent suivre ce que montrent les pages. */
let prevenir: (login: string) => void = () => {};
export const quandChoix = (f: (login: string, ici: boolean) => void): void => {
  prevenir = (login) => f(login, true);
  // Le même changement, fait dans un autre onglet.
  window.addEventListener('storage', (e) => {
    if (e.key !== CLE) return;
    const lire = (s: string | null): Record<string, Choix> => { try { return JSON.parse(s ?? '{}') ?? {}; } catch { return {}; } };
    const avant = lire(e.oldValue), apres = lire(e.newValue);
    for (const l of new Set([...Object.keys(avant), ...Object.keys(apres)])) if (JSON.stringify(avant[l]) !== JSON.stringify(apres[l])) f(l, false);
  });
};
const ecrireChoix = (login: string, f: (c: Choix) => Choix): void => {
  const t = lireChoix();
  const c = f(t[login] ?? {});
  if (c.vous || c.non?.length || c.choix) t[login] = c;
  else delete t[login];
  try { localStorage.setItem(CLE, JSON.stringify(t)); } catch { /* stockage refusé */ }
  prevenir(login);
};
export const ajouterLien = (login: string, s: Source): void => ecrireChoix(login, (c) => ({ ...c, vous: s, choix: undefined, non: c.non?.filter((x) => x !== s.id) }));
export const choisir = (login: string, id: string): void => ecrireChoix(login, (c) => ({ ...c, choix: id }));
/** La croix : le lien ajouté s'en va ; sinon la chaîne trouvée est écartée. */
export const retirer = (login: string, id: string): void =>
  ecrireChoix(login, (c) => (c.vous?.id === id ? { ...c, vous: undefined } : { ...c, choix: undefined, non: [...new Set([...(c.non ?? []), id])] }));

/* ── Lire une adresse ── */

type Tape = { genre: 'chaine' | 'playlist'; id: string } | { genre: 'video'; id: string } | { genre: 'demander'; url: string };

/** L'adresse collée, sous toutes ses formes : téléphone, lien court, vidéo ouverte dans sa playlist. */
export function lireAdresse(brut: string): Tape | undefined {
  const t = brut.trim();
  if (RE_CHAINE.test(t)) return { genre: 'chaine', id: t };
  if (/^@[\p{L}\p{M}\p{N}_.·-]{2,60}$/u.test(t)) return lireAdresse(`${YOUTUBE}/${t}`);
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return undefined; }
  const hote = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const liste = u.searchParams.get('list');
  // « À regarder plus tard », les mixages et les « J'aime » n'existent que pour un compte.
  if (liste && RE_LISTE.test(liste) && !/^(RD|WL|LL|LM)/.test(liste)) return { genre: 'playlist', id: liste };
  if (hote === 'youtu.be') {
    const v = u.pathname.slice(1).split('/')[0]!;
    return /^[\w-]{11}$/.test(v) ? { genre: 'video', id: v } : undefined;
  }
  if (hote !== 'youtube.com') return undefined;
  const v = u.pathname === '/watch' ? u.searchParams.get('v') : u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];
  if (v && /^[\w-]{11}$/.test(v)) return { genre: 'video', id: v };
  const direct = u.pathname.match(/^\/channel\/(UC[\w-]{22})/);
  if (direct) return { genre: 'chaine', id: direct[1]! };
  const nom = u.pathname.match(/^\/((?:@|c\/|user\/)?[^/]+)/)?.[1];
  if (!nom || /^(watch|playlist|shorts|live|embed|results|feed|hashtag|channel|c|user)$/i.test(nom)) return undefined;
  return { genre: 'demander', url: `${YOUTUBE}/${nom}` };
}

const MOIS = 30 * 86_400_000;
/** Ce que désigne une adresse : une chaîne ou une playlist. Gardé, car il ne change presque jamais. */
export async function resoudre(tape: Tape): Promise<{ genre: 'chaine' | 'playlist'; id: string } | undefined> {
  if (tape.genre !== 'video' && tape.genre !== 'demander') return tape;
  try {
    if (tape.genre === 'video') {
      const { url } = await lireAvec(`auteur:${tape.id}`, MOIS, () => youtube('auteur', { video: tape.id }));
      const c = lireAdresse(url);
      return c && c.genre !== 'video' ? resoudre(c) : undefined;
    }
    const r = await lireAvec(`adresse:${tape.url.toLowerCase()}`, MOIS, () => youtube('adresse', { url: tape.url, lang: LANGUE }));
    // Les réponses gardées par une version passée nommaient aussi les vidéos, et l'inconnu.
    return r.genre === 'chaine' || r.genre === 'playlist' ? { genre: r.genre, id: r.cle } : undefined;
  } catch (e) {
    if (e instanceof YoutubeError && e.kind === 'missing') return undefined;
    throw e;
  }
}

/* ── Les sources d'un streamer, dans l'ordre de l'étude ── */

const DEMI_JOUR = 12 * 3_600_000;
/** Une réponse incomplète se montre, mais se repose vite. */
const DOUTE = 10 * 60_000;
const perdue = (e: unknown): undefined => { if (e instanceof YoutubeError && e.kind === 'missing') return undefined; throw e; };

/**
 * Ce que YouTube dit d'une source : son vrai nom, et si elle est faite de rediffusions. Supprimée ou privée, elle s'en va.
 * `principale` : on lui connaît une chaîne de rediffusions à côté ; ce que dit sa description ne compte plus.
 */
async function juger(x: Source, principale = false): Promise<Source | undefined> {
  if (x.genre === 'playlist') {
    const l = await listeDe(x.id).catch(perdue);
    return l && { ...x, titre: l.title || x.titre, vod: x.vod || listeVod(l.title ?? '') };
  }
  const o = await debutOnglet(x.id).catch(perdue);
  if (!o) return undefined;
  const titre = o.chaine?.titre || x.titre;
  const pseudo = o.chaine?.pseudo;
  const sure = x.vod || RE_VOD.test(titre) || RE_VOD.test(pseudo ?? '');
  const dite = !sure && !principale && ditVod(o.chaine?.description ?? '');
  let vod = sure || dite;
  if (!vod && !principale) {
    // Ni son nom ni le lien ne le disent, mais la plupart de ses dernières vidéos s'appellent « VOD » : c'en est une.
    const flux = await misesEnLigne(x.id);
    vod = flux.length > 3 && flux.filter((e) => RE_VOD.test(e.title)).length * 2 >= flux.length;
  }
  if (vod) return { ...x, titre, pseudo, vod, partielle: false, dite };
  const nommee = (l: { titre: string }[]) => l.some((p) => listeVod(p.titre));
  // Rien dans les trente premières playlists, et aucun direct : on regarde les autres avant de l'écarter.
  const partielle = nommee(o.playlists) || (await directsDe(x.id)).length > 0 || (!!o.suite && nommee((await ongletDe(x.id)).playlists));
  return { ...x, titre, pseudo, vod, partielle, dite: false };
}

/**
 * Une chaîne principale citée sur sa page Twitch est-elle la sienne ? On y cite aussi celle d'un ami, ou de l'équipe où l'on joue.
 * Son nom rappelle le sien, ou elle renvoie à sa page. Celle dont le nom, ou le lien, dit « VOD » n'a rien à prouver : il l'a mise là pour ça.
 */
const estSienne = async (s: Streamer, x: Source): Promise<boolean> => x.genre === 'playlist' || (x.vod && !x.dite) || ressemble(s, x.titre, x.pseudo)
  || (await renvoisDe(x.id)).twitch.includes(s.login);

const renvoisDe = (chaine: string) => lireAvec(`renvois:${chaine}`, 7 * JOUR, () => youtube('renvois', { chaine, lang: LANGUE }));
/**
 * Une chaîne de rediffusions ne cite souvent que la chaîne principale, et c'est celle-ci qui renvoie à sa page Twitch (4.33.0.31) : la preuve tient en deux pas.
 * Mesuré sur 103 streamers : quatre chaînes de plus, toutes les leurs.
 */
async function citeSaPrincipale(s: Streamer, id: string, connues: Set<string>): Promise<boolean> {
  for (const c of (await youtube('citees', { chaine: id, lang: LANGUE })).slice(0, 4)) {
    const t = lireAdresse(c.url);
    const r = t && t.genre !== 'video' ? await resoudre(t) : undefined;
    if (r?.genre !== 'chaine' || r.id === id) continue;
    if (connues.has(r.id)) return true;
    const twitch = (await renvoisDe(r.id).catch(perdue))?.twitch ?? [];
    if (twitch.includes(s.login) && (!partagee(s, twitch) || ressemble(s, c.titre, decoder(c.url.replace(`${YOUTUBE}/`, ''))))) return true;
  }
  return false;
}

/**
 * « <streamer> VOD », cherché sur YouTube. Le nom ne prouve rien : les homonymes et les archives de fans le portent aussi.
 * On ne retient qu'une chaîne qui renvoie à SA page Twitch, parle de rediffusions, et ne se dit pas non officielle.
 * Si elle renvoie aussi à la page d'un autre, elle est peut-être à cet autre, qui ne fait que le citer : il faut alors qu'elle porte son nom. De même si elle ne renvoie à aucune, et ne cite que sa chaîne principale.
 */
async function chercherVod(s: Streamer, connues: Set<string>): Promise<(Source & { nommee?: boolean })[]> {
  const parle = (c: { titre: string; pseudo?: string; description?: string }) => RE_VOD.test(`${c.titre} ${c.pseudo ?? ''}`) || ditVod(c.description ?? '');
  const candidates = (await youtube('cherche', { q: `${s.nom} VOD`, lang: LANGUE }))
    .filter((c) => !connues.has(c.id) && parle(c) && !nonOfficielle(`${c.titre} ${c.pseudo ?? ''} ${c.description ?? ''}`)).slice(0, 3);
  const noms = [s.login, s.nom].map(plat).filter(Boolean);
  const siennes: { x: Source; nommee: boolean; le: number }[] = [];
  for (const c of candidates) {
    const r = await youtube('renvois', { chaine: c.id, lang: LANGUE });
    if (nonOfficielle(r.description) || (partagee(s, r.twitch) && !r.twitch.includes(s.login))) continue;
    if ((!r.twitch.length || partagee(s, r.twitch)) && !ressemble(s, c.titre, c.pseudo)) continue;
    if (!r.twitch.length && !(await citeSaPrincipale(s, c.id, connues))) continue;
    const flux = await fluxDe(c.id);
    // Une chaîne vide n'a rien à montrer.
    if (flux.length) siennes.push({ x: { genre: 'chaine', id: c.id, titre: c.titre, origine: 'recherche', vod: true, dite: !RE_VOD.test(`${c.titre} ${c.pseudo ?? ''}`) }, nommee: noms.some((n) => plat(c.titre).includes(n) || plat(c.pseudo ?? '').includes(n)), le: flux[0]!.publishedAt });
  }
  // Plusieurs : celles à son nom d'abord, un tiers en tient parfois une aussi ; puis celle qui vit encore.
  return siennes.sort((a, b) => Number(b.nommee) - Number(a.nommee) || b.le - a.le).map(({ x, nommee }) => ({ ...x, nommee }));
}

const JOUR = 86_400_000;
/** Sans rien de neuf depuis trois mois, une chaîne de rediffusions s'est arrêtée ; il faut un mois pour le dire de la principale. */
const ARRETEE = 90 * JOUR, VIVANTE = 30 * JOUR;
const recente = (flux: { publishedAt: number }[], depuis: number): boolean => flux.some((e) => Date.now() - e.publishedAt < depuis);

/**
 * Ses lives arrivent-ils maintenant sur sa chaîne principale ? Mesuré sur 207 streamers, leur durée le dit : des lives entiers
 * dépassent presque tous l'heure, et la moitié deux heures : neuf chaînes, toutes de lives. Des épisodes montés, même longs, n'y arrivent pas.
 */
async function lives(chaine: string): Promise<'entiers' | 'directs' | undefined> {
  if (recente(await misesEnLigne(chaine), VIVANTE)) {
    const durees = await lireAvec(`lives:${chaine}`, 7 * JOUR, async () => {
      const { videos } = await youtube('list', { target: { listId: `UULF${chaine.slice(2)}` }, lang: LANGUE });
      return videos.flatMap((v) => (v.duration ? [v.duration] : [])).slice(0, 15).sort((a, b) => a - b);
    });
    if (durees.length >= 8 && durees[Math.floor(durees.length / 4)]! >= 3600 && durees[Math.floor(durees.length / 2)]! >= 7200) return 'entiers';
  }
  return recente(await directsDe(chaine), VIVANTE) ? 'directs' : undefined;
}

/** `manque` : ce que YouTube a refusé, et qui aurait pu donner une meilleure chaîne. */
async function trouver(s: Streamer): Promise<{ sources: Source[]; manque?: unknown }> {
  const out = new Map<string, Source>();
  let manque: unknown;
  const rater = (e: unknown): void => { if (kindOf(e) !== 'missing') manque ??= e; };
  const lus = await Promise.all(s.liens.map(async (l) => {
    const t = lireAdresse(l.url);
    // Une vidéo citée dans un panneau ne dit rien de la chaîne d'archives.
    if (!t || t.genre === 'video') return undefined;
    const r = await resoudre(t);
    return r && { ...r, titre: l.titre, vod: l.vod };
  }));
  for (const r of lus) {
    if (!r) continue;
    const deja = out.get(r.id);
    if (deja) deja.vod ||= r.vod;
    else out.set(r.id, { ...r, origine: 'twitch' });
  }
  const liees = (await Promise.all([...out.values()].map((x) => juger(x)))).filter((x) => x !== undefined);
  const siennes = await Promise.all(liees.map((x) => estSienne(s, x)));
  out.clear();
  liees.forEach((x, i) => { if (siennes[i]) out.set(x.id, x); });
  // « … et des replays de mes lives » : beaucoup de chaînes principales le disent aussi. Une description seule n'arrête pas la recherche.
  const sure = () => [...out.values()].some((x) => x.vod && !x.dite);
  // Aucune n'est faite de rediffusions : la chaîne principale en cite peut-être une.
  if (!sure()) {
    for (const p of liees.filter((x) => x.genre === 'chaine').slice(0, 2)) {
      const citees = await lireAvec(`citees:${p.id}`, 7 * 86_400_000, () => youtube('citees', { chaine: p.id, lang: LANGUE })).catch((e) => (rater(e), []));
      const mots = [s.login, s.nom].map(plat).filter((x) => x.length >= 3);
      for (const c of citees) {
        const nom = `${c.titre} ${decoder(c.url.replace(`${YOUTUBE}/`, ''))}`;
        // Il faut le mot « VOD » ET le nom du streamer : une chaîne amie qui archive ses propres streams n'est pas la sienne.
        if (!RE_VOD.test(nom) || !mots.some((m) => plat(nom).includes(m))) continue;
        const t = lireAdresse(c.url);
        const r = t && t.genre !== 'video' ? await resoudre(t).catch(rater) : undefined;
        if (r && !out.has(r.id)) out.set(r.id, { ...r, titre: c.titre, origine: 'citee', vod: true });
      }
    }
  }
  // Ni son titre, ni sa description, ni ses liens n'en disent rien : on la cherche par son nom.
  if (!sure()) {
    const trouvees = await lireAvec(`cherchee3:${s.login}`, 7 * 86_400_000, () => chercherVod(s, new Set(out.keys()))).catch((e) => (rater(e), []));
    // Pour passer devant une chaîne qui se dit déjà faite de rediffusions, il faut le porter dans son nom, avec celui du streamer.
    const deja = [...out.values()].some((x) => x.vod);
    for (const x of trouvees) if (!out.has(x.id) && (!deja || (x.nommee && !x.dite))) out.set(x.id, x);
  }
  if (sure()) manque = undefined;
  // La chaîne de rediffusions est trouvée : celles qui ne l'étaient que par leur description redeviennent des chaînes principales.
  if (sure()) for (const x of [...out.values()].filter((y) => y.dite && y.origine === 'twitch')) {
    const j = await juger({ ...x, vod: false }, true);
    if (j) out.set(j.id, j); else out.delete(x.id);
  }
  // Il n'a pas de chaîne de rediffusions, ou elle s'est arrêtée : si ses lives arrivent sur la principale, c'est elle qu'il faut montrer.
  const faites = [...out.values()].filter((x) => x.vod);
  if (faites.every((x) => x.genre === 'chaine') && !(await Promise.all(faites.map((x) => fluxDe(x.id)))).some((f) => recente(f, ARRETEE))) {
    await Promise.all([...out.values()].filter((y) => !y.vod && y.genre === 'chaine' && y.origine === 'twitch').map(async (x) => {
      const l = await lives(x.id);
      // Sans chaîne arrêtée à remplacer, ses directs passés se montrent déjà.
      if (l === 'entiers' || (l && faites.length)) out.set(x.id, { ...x, releve: true, vod: l === 'entiers', partielle: l !== 'entiers' });
    }));
  }
  // Une chaîne principale sans rediffusion, ou une playlist d'autre chose, n'a rien à faire dans des archives.
  return { sources: [...out.values()].filter((x) => x.vod || x.partielle), manque };
}

/** Le « 8 » : une chaîne de rediffusions qui ne cite que la principale était écartée ; ce qui avait été gardé avant ne vaut plus. */
const CLE_TROUVEES = 'sources8:';
const duree = (l: Source[] | undefined): number => (l?.some((x) => x.doute) ? DOUTE : DEMI_JOUR);
/** Cherche, et garde. `vieux` : ce que l'on savait vaut encore tant qu'il n'a pas cet âge. */
const chercher = (s: Streamer, vieux: number): Promise<Source[]> => lireAvec(CLE_TROUVEES + s.login, vieux, async () => {
  const { sources, manque } = await trouver(s);
  if (!manque) return sources;
  // En panne, ce que l'on a déjà se montre quand même ; sans rien, on ne conclut pas.
  if (!sources.length) throw manque;
  return sources.map((x) => ({ ...x, doute: true }));
});

/*
 * REVÉRIFIER DERRIÈRE (4.33.0.34). Où un streamer range ses lives change une fois par an, et le vérifier prend plusieurs demandes : toute la page attendait, deux fois par jour, une réponse qu'elle avait déjà.
 * Ce que l'on savait sert donc tout de suite, et se revérifie quand la page n'a plus rien à demander. Si la chaîne montrée n'est plus la même, les pages le savent, et repartent de la bonne.
 */
const aRevoir = new Map<string, Streamer>();
let revoit = false;
/** Deux chaînes à la fois. */
const DERRIERE = 2;
let surChange: (logins: string[]) => void = () => {};
export const quandChange = (f: (logins: string[]) => void): void => { surChange = f; };
async function revoir(): Promise<void> {
  if (revoit) return;
  revoit = true;
  const change: string[] = [];
  // Un seul onglet revérifie ; les autres reliront ce qu'il a gardé.
  await navigator.locks.request('tse-archives-sources', { ifAvailable: true }, async (verrou) => {
    if (!verrou) return aRevoir.clear();
    await Promise.all(Array.from({ length: DERRIERE }, async () => {
      for (let [x] = aRevoir; x; [x] = aRevoir) {
        const [login, s] = x;
        aRevoir.delete(login);
        await calme();
        const avant = await sourceSue(login);
        try {
          // Ses liens ont pu changer sur sa page Twitch : c'est d'eux que l'on part.
          const fiche = (await (await fiches([login], true)).get(login)) ?? s;
          const g = await relire<Source[]>(CLE_TROUVEES + login, true);
          await chercher(fiche, duree(g?.v));
          if (!meme(avant, await sourceSue(login))) change.push(login);
        } catch { /* YouTube ou Twitch muets : ce que l'on savait tient jusqu'à la prochaine fois */ }
      }
    }));
  }).catch(() => {});
  revoit = false;
  if (change.length) surChange(change);
}

/** Celle que l'on montrerait, d'après ce qui est déjà su. Une page gardée d'une visite à l'autre ne vaut que si elle en vient toujours. */
export const sourceSue = async (login: string): Promise<Source | undefined> => ordonnees(lireChoix()[login], siennes(login, (await dejaTrouvees(login)) ?? []))[0];
export const meme = (a: Source | undefined, b: Source | undefined): boolean => a?.id === b?.id && !a?.partielle === !b?.partielle;

const siennes = (login: string, auto: Source[]): Source[] => {
  const c = lireChoix()[login] ?? {};
  return [...(c.vous ? [c.vous] : []), ...auto.filter((x) => !c.non?.includes(x.id) && x.id !== c.vous?.id)];
};
/** Les sources connues d'un streamer. La première est celle que l'on montre. */
export async function sourcesDe(s: Streamer): Promise<Source[]> {
  const c = lireChoix()[s.login] ?? {};
  const g = await relire<Source[]>(CLE_TROUVEES + s.login);
  let auto: Source[] = g?.v ?? [];
  if (g) { if (Date.now() - g.le >= duree(g.v)) { aRevoir.set(s.login, s); void revoir(); } }
  else try { auto = await chercher(s, DEMI_JOUR); } catch (e) { if (!c.vous) throw e; }
  return ordonnees(c, siennes(s.login, auto));
}
/** La première est celle que l'on montre, sur les pages comme dans les options. */
export function ordonnees(c: Choix | undefined, sources: Source[]): Source[] {
  const rang = (x: Source) => (x.id === c?.choix ? 0 : x.origine === 'vous' || x.origine === 'confirmee' ? 1 : x.releve ? 2 : x.vod ? 3 : /princip|\bmain\b/i.test(x.titre) ? 4 : 5);
  return sources.map((x, i) => ({ x, i })).sort((a, b) => rang(a.x) - rang(b.x) || a.i - b.i).map(({ x }) => x);
}
export const oublierSources = (login: string): Promise<void> => oublier(CLE_TROUVEES + login);
/** Ce qui est déjà su, sans rien demander. */
export const dejaTrouvees = async (login: string): Promise<Source[] | undefined> => (await relire<Source[]>(CLE_TROUVEES + login))?.v;
/** Sans rien demander : l'onglet d'une page de chaîne ne doit pas attendre YouTube. */
export const sourcesConnues = async (login: string): Promise<boolean | undefined> => {
  const c = lireChoix()[login];
  if (c?.vous) return true;
  const g = await dejaTrouvees(login);
  return g && g.some((x) => !c?.non?.includes(x.id));
};
