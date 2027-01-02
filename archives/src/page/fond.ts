import { cacheCount, clearCache } from '@/lib/cache';
import { langueDe, t, type Langue } from '../langues/i18n.svelte';
import { fermerLecteurCache } from './pont';
import { acces, accueil, barreGardee, PLAFOND, type Etat } from './etat.svelte';
import { favoris } from './favoris.svelte';
import { ceJour } from './decouvrir.svelte';
import { fonds } from './fonds.svelte';
import { parJeu } from './parjeu.svelte';
import { quandVideo } from './donnees';
import { lireJournal, oublierJournal, reposJusqua } from './journal';
import { verifier } from './liens';
import { alerte } from './alerte.svelte';
import { combien, existe, oublier, relire } from './memoire';
import { ajouterLien, dejaTrouvees, lireChoix, ordonnees, oublierSources, retirer, type Source } from './sources';
import { releve } from './releve.svelte';
import { compare } from './textes';
import { listeVod, streamers, suit, suivies, type Streamer } from './twitch';

declare const browser: typeof chrome | undefined;
const PROMESSE = typeof browser !== 'undefined' && !!browser.runtime;
const CLE = 'tse:archives:acces';
/** L'accord a été refusé, ou l'option éteinte. La clé porte l'installation : Twitch garde son stockage quand l'extension est réinstallée, et l'accord, lui, est perdu. */
const REFUS = 'tse:archives:refus';

/** Lu une fois : quand l'extension est mise à jour sous une page ouverte, le script d'avant n'a plus d'identifiant, et ne peut plus rien demander. */
const MOI = (PROMESSE ? browser! : chrome).runtime.id;
const ORIGINE = (PROMESSE ? browser! : chrome).runtime.getURL('').replace(/\/$/, '');
const coupee = (): boolean => { try { return !(PROMESSE ? browser! : chrome).runtime?.id; } catch { return true; } };
const parler = async (m: unknown): Promise<unknown> => { try { return await (PROMESSE ? browser! : chrome).runtime.sendMessage(m); } catch { return undefined; } };
let question: Promise<boolean | undefined> | undefined;
/** À appeler depuis un clic. Rend la réponse du navigateur, ou rien si la question est partie dans son propre onglet (Firefox). Deux clics, une seule question. */
export const demanderAcces = (): Promise<boolean | undefined> => {
  if (coupee()) { acces.coupee = true; return Promise.resolve(undefined); }
  return (question ??= parler({ type: 'tse-archives-fond', action: 'autoriser' }).then((r) => (r as { acces?: boolean } | undefined)?.acces).finally(() => { question = undefined; }));
};

const refus = (): boolean => { try { return localStorage.getItem(REFUS) === MOI; } catch { return false; } };
const noterRefus = (oui: boolean): void => {
  try {
    if (oui) localStorage.setItem(REFUS, MOI);
    else localStorage.removeItem(REFUS);
  } catch { /* stockage refusé */ }
};

let prevenir: () => void = () => {};
const poser = (nouveau: Etat): void => {
  if (acces.etat === nouveau) return;
  acces.etat = nouveau;
  if (nouveau !== 'oui') fermerLecteurCache();
  try { localStorage.setItem(CLE, nouveau); } catch { /* stockage refusé */ }
  prevenir();
};

/** Un choix a été fait depuis l'ouverture de la page. */
let choisi = false;
/** L'accord donné allume l'option ; tout le reste l'éteint. */
const trancher = (oui: boolean): void => {
  choisi = true;
  noterRefus(!oui);
  poser(oui ? 'oui' : 'non');
};
export const refuser = (): void => trancher(false);

/** Les liens connus, pour les options : ceux qu'on a ajoutés, puis ceux trouvés sur les pages Twitch. */
async function liens(l: Langue) {
  const choix = lireChoix();
  const logins = [...new Set([...Object.keys(choix), ...suivies()])].slice(0, PLAFOND);
  const gens = await streamers(logins);
  const barre = new Map((await barreGardee())?.v.cartes.map((c) => [c.source.id, c.video]) ?? []);
  const lignes = await Promise.all(logins.map(async (login) => {
    const c = choix[login];
    const trouvees = (await dejaTrouvees(login))?.filter((x) => !c?.non?.includes(x.id)) ?? [];
    const s = c?.vous ?? ordonnees(c, trouvees)[0];
    if (!s) return undefined;
    const g: Streamer | undefined = gens.get(login);
    const lire = async (cle: string) => (await relire<{ chaine?: { titre: string }; playlists: { titre: string }[]; suite?: string }>(`${cle}:${s.id}`))?.v;
    const o = (await lire('onglet')) ?? (await lire('debut'));
    // Il en reste après la première page : le nombre serait faux, on ne le dit pas.
    const n = o?.suite ? 0 : s.partielle ? o?.playlists.filter((p) => listeVod(p.titre)).length : o?.playlists.length;
    const v = barre.get(s.id);
    return { login, nom: g?.nom ?? login, id: s.id, genre: s.genre, titre: o?.chaine?.titre || (/^\W*(ma |la )?(cha[iî]ne )?(you ?tube|yt)( channel)?\W*$/i.test(s.titre) ? '' : s.titre), origine: s.origine, detail: !suit(login) ? t('plusSuivie', {}, l) : v ? t('derniereVideo', { quand: quandVideo(v, l) }, l) : n ? t(s.partielle ? 'playlistsRediff' : 'nPlaylists', { n }, l) : s.partielle ? t('rediffDirects', {}, l) : '' };
  }));
  const tri = (o: Source['origine']) => (o === 'vous' || o === 'confirmee' ? 0 : 1);
  return lignes.filter((x) => x !== undefined).sort((a, b) => tri(a.origine) - tri(b.origine) || compare(a.nom, b.nom));
}

const garde = async (): Promise<{ reponses: number; sousTitres: number }> => ({ reponses: await combien(), sousTitres: (await existe('tse-repere')) ? await cacheCount().catch(() => 0) : 0 });

async function repondre(action: string, arg: Record<string, string>): Promise<unknown> {
  // Le panneau parle la langue du navigateur, pas toujours celle de Twitch.
  const l = langueDe(arg.langue) ?? 'en';
  switch (action) {
    case 'acces': trancher(!!(arg as unknown as { oui: boolean }).oui); return { ok: true };
    // Éteintes, les archives gardent ce qu'elles avaient lu : les options proposent encore de l'effacer.
    case 'etat': return { ok: true, refus: refus(), garde: acces.etat === 'oui' ? null : await garde() };
    case 'refuser': refuser(); return { ok: true };
    case 'liens': releve.veiller(); return { ok: true, liens: await liens(l), journal: lireJournal(), repos: reposJusqua(), garde: await garde(), suivies: { connues: releve.connues, etat: releve.etat, le: releve.le, arret: releve.arret, bientot: releve.bientot } };
    // « Alerte mot » : les mots, et ce qui a été écouté pour eux.
    case 'mots': return { ok: true, mots: alerte.mots, ...alerte.compte() };
    case 'ajouterMot': { const non = alerte.ajouter(String(arg.mot ?? '')); return { ok: !non, non, mots: alerte.mots, ...alerte.compte() }; }
    case 'retirerMot': alerte.oterMot(String(arg.mot ?? '')); return { ok: true, mots: alerte.mots, ...alerte.compte() };
    case 'relever': await releve.relever(); return { ok: true };
    case 'verifier': {
      const s = (await streamers([arg.login!])).get(arg.login!);
      if (!s) return { ok: false, erreur: t('twitchInconnue', {}, l) };
      if (!suit(s.login)) return { ok: false, erreur: t('pasSuivieNom', { nom: s.nom }, l) };
      const r = await verifier(arg.url!, l);
      return 'erreur' in r ? { ok: false, erreur: r.erreur } : { ok: true, nom: s.nom, ...r };
    }
    case 'ajouter': ajouterLien(arg.login!, (arg as unknown as { source: Source }).source); break;
    case 'retirer': retirer(arg.login!, arg.id!); break;
    // Les liens ajoutés et le choix de l'option restent : ce sont des réglages.
    case 'effacer': await oublier(); if (await existe('tse-repere')) await clearCache().catch(() => {}); oublierJournal(); break;
    default: return { ok: false, erreur: 'inconnu' };
  }
  if (arg.login) await oublierSources(arg.login).catch(() => {});
  accueil.oublier();
  favoris.oublier();
  fonds.oublier();
  ceJour.oublier();
  parJeu.oublier();
  acces.version++;
  // Un lien changé a déjà prévenu, pour cette chaîne-là seulement ; tout effacer refait tout.
  if (!arg.login) prevenir();
  return { ok: true };
}

/** Se présente au fond de tâche, et écoute le panneau. `change` est rappelé quand l'accès ou les liens changent. */
export function ecouter(change: () => void): void {
  prevenir = change;
  try { if (localStorage.getItem(CLE) === 'oui') acces.etat = 'oui'; } catch { /* stockage refusé */ }
  const API = PROMESSE ? browser! : chrome;
  API.runtime.onMessage.addListener(((m: { type?: string; action: string; arg?: Record<string, string> }, _: unknown, rendre: (r: unknown) => void) => {
    if (m?.type !== 'tse-archives') return undefined;
    const p = repondre(m.action, m.arg ?? {}).catch((e) => ({ ok: false, erreur: String((e as Error)?.message ?? e) }));
    if (PROMESSE) return p;
    void p.then(rendre);
    return true;
  }) as never);
  // La bulle refermée dans un onglet l'est dans tous.
  window.addEventListener('storage', (e) => { if (e.key === REFUS && acces.etat !== 'oui' && acces.etat !== 'attente') poser(refus() ? 'non' : 'demander'); });
  // « Tout remettre par défaut » : l'option revient elle aussi à son état d'origine, allumée, et l'accord reste à donner.
  window.addEventListener('message', (e) => {
    if (e.data?.action !== 'resetOptions' || acces.etat !== 'non') return;
    // Le panneau de la barre d'outils passe par le pont, dans cette fenêtre ; celui de la page parle depuis son cadre, à l'adresse de l'extension.
    if (e.data.tse === 'tse-panneau-req' ? e.source !== window : e.data.tse !== 'tse-incruste-req' || e.origin !== ORIGINE) return;
    noterRefus(false);
    poser('demander');
  });
  void parler({ type: 'tse-archives-fond', action: 'etat' }).then((r) => {
    const a = (r as { acces?: boolean } | undefined)?.acces;
    // Partie avant ce choix, la réponse le déferait : l'option tout juste éteinte se rallumait seule (4.33.0.32).
    if (choisi) return;
    // Sans réponse du fond de tâche, on garde ce que l'on savait.
    if (a) trancher(true);
    else if (a === false) poser(refus() ? 'non' : 'demander');
    else if (acces.etat === 'attente') acces.etat = 'non';
  });
}
