import { t } from '../langues/i18n.svelte';
import { el } from './dom';
import { alerte } from './alerte.svelte';
import { manques } from './manques.svelte';
import { acces, barreGardee, CLE_BARRE, PLAFOND, pourLaBarre, type Barre } from './etat.svelte';
import type { CarteVideo } from './donnees';
import { ETAGERES, favoris } from './favoris.svelte';
import { garder, oublier } from './memoire';
import { adresse, chemin, type Route } from './route.svelte';
import { sourcesConnues, sourcesDe } from './sources';
import { ilYA, ilYACourt, nomListe } from './textes';
import { vues } from './vues.svelte';
import { TRACES } from '../ecrans/icones';
import { releve } from './releve.svelte';
import { listeVod, streamers, noterBarre, noterBouton, suit, suivies } from './twitch';

/* Les trois portes des archives, posées dans l'habillage de Twitch : la barre du haut, l'onglet d'une chaîne, et la barre latérale. */

const n = (balise: string, a: Record<string, string>): SVGElement => { const e = document.createElementNS('http://www.w3.org/2000/svg', balise) as SVGElement; for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
const COCHE = (): SVGElement => { const s = n('svg', { class: 'ta-icone', width: '14', height: '14', viewBox: '0 0 24 24', fill: 'currentColor', role: 'img', 'aria-label': `${t('vue')},` }); s.append(n('path', { d: TRACES.coche })); return s; };
const PAROLE = (): SVGElement => { const s = n('svg', { class: 'ta-icone', width: '11', height: '11', viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' }); s.append(n('path', { d: TRACES.parole })); return s; };
const YT = (): SVGElement => {
  const s = n('svg', { class: 'ta-yt', width: '16', height: '11', viewBox: '0 0 16 11', 'aria-hidden': 'true' });
  s.append(n('rect', { width: '16', height: '11', rx: '3', fill: '#f03' }), n('path', { d: 'M6.4 3.1v4.8l4.1-2.4z', fill: '#fff' }));
  return s;
};
const lier = (a: HTMLAnchorElement, r: Route): void => {
  a.href = adresse(r);
  a.addEventListener('click', chemin.clic(r));
};
/** Change le seul mot d'une copie d'élément de Twitch, sans toucher à ses classes. */
const mot = (copie: Element, texte: string): void => {
  const noeuds = document.createTreeWalker(copie, NodeFilter.SHOW_TEXT);
  let pose = false;
  while (noeuds.nextNode()) {
    if (!noeuds.currentNode.textContent!.trim()) continue;
    noeuds.currentNode.textContent = pose ? '' : texte;
    pose = true;
  }
};
const nettoyer = (copie: Element): void => {
  for (const e of [copie, ...copie.querySelectorAll('*')]) for (const a of ['id', 'data-a-target', 'data-test-selector', 'aria-selected', 'aria-current', 'aria-describedby', 'aria-labelledby']) e.removeAttribute(a);
};

/* ── Le bouton « Archives », à droite de « Parcourir » ── */
let haut: HTMLElement | undefined;
let modele: Element | null = null;
function tenirHaut(): void {
  const parcourir = document.querySelector<HTMLAnchorElement>('a[data-a-target="browse-link"]');
  if (!parcourir || (acces.etat !== 'oui' && acces.etat !== 'demander')) {
    // Sans notre bouton, plus rien ne justifie que « Parcourir » reste en retrait.
    parcourir?.removeAttribute('data-tse-repos');
    return void haut?.remove();
  }
  // La boîte de « Parcourir » : ses marges font partie du modèle.
  let boite: HTMLElement = parcourir;
  while (boite.parentElement && boite.parentElement.children.length === 1 && !boite.parentElement.matches('nav')) boite = boite.parentElement;
  if (haut?.isConnected && haut.previousElementSibling === boite && modele === boite) return actifHaut(parcourir);
  haut?.remove();
  modele = boite;
  haut = boite.cloneNode(true) as HTMLElement;
  nettoyer(haut);
  haut.id = 'tse-archives-haut';
  const a = haut.matches('a') ? (haut as HTMLAnchorElement) : haut.querySelector('a')!;
  // En fenêtre étroite, « Parcourir » n'est plus qu'une icône : le mot « Archives » n'y tiendrait pas.
  if (!boite.textContent!.trim()) { a.replaceChildren(YT()); a.title = t('archives'); }
  else mot(haut, t('archives'));
  // Un mot vient d'être prononcé : le clic mène à lui.
  a.addEventListener('click', (e) => chemin.clic(porte())(e));
  // La souris y va : la page se prépare, et le cadre de YouTube a le temps de s'ouvrir (4.33.0.34).
  a.addEventListener('pointerenter', () => { if (acces.etat === 'oui' && !alerte.neuves.length) favoris.voir(ETAGERES); });
  boite.after(haut);
  actifHaut(parcourir);
}
const porte = (): Route => ({ vue: 'archives', onglet: alerte.neuves.length ? 'liste' : 'favoris' });
function actifHaut(parcourir: HTMLElement): void {
  sonnerHaut();
  const ici = !!chemin.route;
  if (haut!.dataset.ici === String(ici)) return;
  haut!.dataset.ici = String(ici);
  parcourir.toggleAttribute('data-tse-repos', ici);
}

/** Le badge d'« Alerte mot » : combien de nouvelles archives prononcent l'un de vos mots. */
function sonnerHaut(): void {
  const n = new Set(alerte.neuves.map((a) => a.id)).size, a = haut!.matches('a') ? (haut as HTMLAnchorElement) : haut!.querySelector('a')!;
  const nom = n ? t('archivesAlertes', { n }) : t('archives');
  if (a.getAttribute('aria-label') === nom && a.getAttribute('href') === adresse(porte())) return;
  a.setAttribute('aria-label', nom);
  a.href = adresse(porte());
  a.querySelector('.ta-badge')?.remove();
  a.classList.toggle('ta-sonne', n > 0);
  if (n) { const b = el('span', 'ta-badge', n > 9 ? '9+' : String(n)); b.setAttribute('aria-hidden', 'true'); a.append(b); }
}

/* ── L'onglet « Archives » d'une page de chaîne ── */
let onglet: HTMLElement | undefined;
let ongletDe = '';
const demandes = new Map<string, Promise<boolean>>();
const connait = (login: string): Promise<boolean> => {
  let p = demandes.get(login);
  if (!p) {
    p = (async () => {
      const deja = await sourcesConnues(login);
      if (deja !== undefined) return deja;
      const s = (await streamers([login])).get(login);
      return s ? (await sourcesDe(s)).length > 0 : false;
    })().catch(() => {
      // Pas de réponse n'est pas une réponse : l'onglet se redemande un peu plus tard.
      setTimeout(() => { demandes.delete(login); if (ongletDe === login && !onglet) ongletDe = ''; }, 20_000);
      return false;
    });
    demandes.set(login, p);
  }
  return p;
};
/** Connecté, le bouton de la page dit tout de suite si l'on suit la chaîne. Sans compte, il dit « Suivre » à tout le monde : il n'apprend rien. */
let bouton = { login: '', oui: false, depuis: 0 };
function lireBouton(login: string): void {
  if (document.querySelector('[data-a-target="login-button"]')) return;
  const b = document.querySelectorAll<HTMLElement>('main [data-a-target="follow-button"], main [data-a-target="unfollow-button"]');
  const oui = b[0]?.dataset.aTarget === 'unfollow-button';
  // D'une page à l'autre, Twitch montre un instant le bouton d'avant, ou « Suivre » avant de savoir : on attend qu'il se tienne.
  if (b.length !== 1 || bouton.login !== login || bouton.oui !== oui) { bouton = { login, oui, depuis: b.length === 1 ? Date.now() : Infinity }; return; }
  if (Date.now() - bouton.depuis > 1500) noterBouton(login, oui);
}
function tenirOnglet(): void {
  const videos = document.querySelector<HTMLElement>('a[data-a-target="channel-home-tab-Videos"]');
  const login = videos?.getAttribute('href')?.match(/^(?:https:\/\/www\.twitch\.tv)?\/([a-z0-9_]{1,25})\/videos/i)?.[1]?.toLowerCase();
  if (!videos || !login || acces.etat !== 'oui') { onglet?.remove(); return; }
  lireBouton(login);
  // Une chaîne que l'on ne suit pas n'a pas d'archives ici : on ne demande rien à YouTube pour elle.
  if (!suit(login)) { onglet?.remove(); onglet = undefined; ongletDe = ''; return; }
  const li = videos.closest('li') ?? videos.parentElement!;
  if (onglet && ongletDe === login) {
    if (onglet.isConnected) return;
    // Twitch a redessiné sa rangée : le même onglet reprend sa place.
    li.after(onglet);
    return;
  }
  onglet?.remove();
  onglet = undefined;
  ongletDe = login;
  void connait(login).then((oui) => {
    if (!oui || ongletDe !== login || onglet) return;
    const repos = [...li.parentElement!.children].find((x) => x.querySelector('a[aria-selected="false"]')) ?? li;
    const n = repos.cloneNode(true) as HTMLElement;
    nettoyer(n);
    for (const s of n.querySelectorAll('svg')) s.remove();
    mot(n, t('archives'));
    n.id = 'tse-archives-onglet';
    const a = n.querySelector('a')!;
    a.setAttribute('role', 'tab');
    a.setAttribute('aria-selected', 'false');
    lier(a, { vue: 'chaine', login });
    onglet = n;
    if (li.isConnected) li.after(n);
  });
}

/* ── « Les dernières archives », en bas des chaînes suivies ── */
const SUIVIES = '[aria-label="Chaînes suivies"], [aria-label="Followed Channels"], [aria-label="Kanäle, denen du folgst"], [aria-label="Canales que sigues"], [aria-label="Canais seguidos"], [aria-label="Canais que segues"], [class*="followed-side-nav-header"], a[data-test-selector="followed-channel"]';
const DIX = 10, PLUS = 20;
/** Les cartes que Twitch propose, par le marqueur qu'il leur pose dans toutes les langues : « Chaînes live », puis « Les spectateurs de … regardent aussi ». */
const PROPOSEES = '[data-test-selector="recommended-channel"], [data-test-selector="similarity-channel"]';
let barre: HTMLElement | undefined;
let cartes: CarteVideo[] = [];
let etendue = false;
let lueLe = 0;
let enCours = false;
/** Monte d'un cran quand un lien ou l'accès change : une lecture commencée avant ne vaut plus rien. */
let tour = 0;
// Une coche posée pendant la lecture, ou dans un autre onglet, se voit aussitôt ici.
vues.quand(() => { if (barre) peindreBarre(); });
// Un mot entendu, ou son badge vu : la barre et le bouton du haut le disent ensemble.
alerte.quand(() => { if (barre) peindreBarre(); if (haut?.isConnected) sonnerHaut(); });

/** Ne touche qu'à ce qui a changé : ce que l'on est en train de cliquer reste en place, et le clavier garde sa carte. */
function accorder(hote: HTMLElement, neufs: HTMLElement[]): void {
  const foyer = document.activeElement;
  const dedans = foyer instanceof HTMLElement && hote.contains(foyer);
  neufs.forEach((n, i) => { const a = hote.children[i]; if (!a) hote.append(n); else if (!a.isEqualNode(n)) a.replaceWith(n); });
  while (hote.children.length > neufs.length) hote.lastElementChild!.remove();
  if (dedans && !foyer.isConnected) neufs.find((n) => n.tagName === foyer.tagName && n.getAttribute('href') === foyer.getAttribute('href'))?.focus({ preventScroll: true });
}
function peindreBarre(): void {
  if (!barre) {
    barre = el('div', 'ta-barre-laterale');
    barre.id = 'tse-archives-barre';
    barre.setAttribute('role', 'group');
  }
  barre.setAttribute('aria-label', t('dernieresArchives'));
  const siennes = cartes.filter((c) => suit(c.streamer.login));
  const neufs: HTMLElement[] = [el('h3', 'ta-bl-titre', el('span', '', t('dernieresArchives')), YT())];
  for (const c of siennes.slice(0, etendue ? PLUS : DIX)) {
    const a = el('a', 'ta-bl-carte');
    // D'une chaîne principale, on dit où la vidéo est rangée, mais on n'ouvre que les playlists de rediffusions.
    const ouverte = !c.source.partielle || listeVod(c.playlist?.titre ?? '');
    lier(a, { vue: 'lecture', login: c.streamer.login, liste: ouverte ? c.playlist?.id : undefined, video: c.video.id });
    const vue = vues.est(c.video.id);
    // Une vidéo que le streamer n'a rangée nulle part garde son titre.
    const ou = c.playlist && nomListe(c.playlist);
    const mots = alerte.de(c.video.id), motsDits = mots.map((mot) => t('motDit', { mot })).join('\n');
    a.title = `${c.streamer.nom} · ${c.video.titre}\n${ou ? `${ou}\n` : ''}${ilYA(c.video.le!)}${vue ? ` · ${t('dejaVue')}` : ''}${mots.length ? `\n${motsDits}` : ''}`;
    const img = el('img', 'ta-avatar');
    Object.assign(img, { src: c.streamer.avatar, alt: '', width: 30, height: 30, loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => { const l = el('span', 'ta-avatar ta-avatar--lettre', c.streamer.nom.slice(0, 1).toUpperCase()); img.replaceWith(l); });
    a.append(img, el('b', '', c.streamer.nom), el('time', 'ta-bl-quand', ...(vue ? [COCHE()] : []), ilYACourt(c.video.le!)), el('small', '', ou || c.video.titre));
    if (mots.length) { const b = el('span', 'ta-bl-mot', PAROLE(), el('span', 'ta-invisible', motsDits)); a.append(b); }
    neufs.push(a);
  }
  if (siennes.length > DIX) {
    // Pas « Afficher plus » : l'extension presse elle-même les boutons de ce nom pour déplier les chaînes suivies.
    const b = el('button', 'ta-lien ta-bl-plus', t(etendue ? 'moins' : 'plus'));
    b.type = 'button';
    b.addEventListener('click', () => { etendue = !etendue; peindreBarre(); });
    neufs.push(b);
  }
  accorder(barre, neufs);
}
const DEMI = 30 * 60_000;
/** Une barre se garde une demi-heure, si elle connaît toutes les chaînes suivies. Celles qui n'ont pas répondu ont droit à un nouvel essai cinq minutes plus tard. */
const aJour = (b: { v: Barre; le: number }): boolean => {
  if (Date.now() - b.le > (b.v.manquees ? DEMI / 6 : DEMI)) return false;
  const connues = new Set(b.v.chaines);
  return b.v.chaines.length >= PLAFOND || suivies().every((l) => connues.has(l));
};
/** Un seul onglet lit YouTube pour tous : les autres reprennent ce qu'il a gardé. */
async function lireBarre(): Promise<void> {
  if (enCours || document.hidden) return;
  enCours = true;
  try {
    const ici = tour, g = await barreGardee();
    // Un choix vient de tomber : ce que l'on relisait ne vaut plus.
    if (ici !== tour) return;
    if (g && g.le !== lueLe) { lueLe = g.le; cartes = g.v.cartes; peindreBarre(); }
    if ((g && aJour(g)) || !suivies().length) return;
    await navigator.locks.request('tse-archives-barre', { ifAvailable: true }, async (verrou) => {
      if (!verrou) return;
      const debut = tour;
      const neuve = await pourLaBarre(PLUS, cartes, (c) => { if (debut === tour) { cartes = c; peindreBarre(); } }, Math.min(alerte.depuis(g?.le), manques.depuis(g?.le)));
      if (debut !== tour) return;
      // Aucune chaîne n'a répondu : ce qu'elle montrait vaut mieux que rien.
      if (!neuve.cartes.length && neuve.manquees && g) neuve.cartes = g.v.cartes;
      await garder(CLE_BARRE, neuve);
      lueLe = Date.now();
      cartes = neuve.cartes;
      peindreBarre();
    });
  } catch { /* YouTube ou Twitch muets : la section garde ce qu'elle montrait */ } finally {
    enCours = false;
  }
}
/** Nos archives remplacent les chaînes proposées par Twitch — jamais sans chaînes suivies au-dessus : la barre serait vide. */
function tenirRemplacees(): void {
  const nav = document.querySelector('#side-nav');
  const cacher = acces.etat === 'oui' && !!nav?.querySelector(SUIVIES);
  for (const s of nav?.querySelectorAll('.side-nav-section') ?? []) {
    s.toggleAttribute('data-tse-remplacee', cacher && !!s.querySelector(PROPOSEES) && !s.matches(SUIVIES) && !s.querySelector(SUIVIES));
  }
}
function tenirBarre(): void {
  const cherche = document.querySelector<HTMLInputElement>('#tse-filter input')?.value.trim();
  const section = document.querySelector('#side-nav')?.querySelector(SUIVIES)?.closest('.side-nav-section');
  // En « Top Chaînes », ou sous un filtre, la barre ne montre plus les chaînes suivies : la section s'efface.
  if (!section || acces.etat !== 'oui' || !cartes.length || cherche || document.body.matches('.tse-global-mode, .tse-global-ready')) return void barre?.remove();
  if (!barre) peindreBarre();
  if (section.lastElementChild !== barre) section.append(barre!);
}

let minute = 0, seconde = 0;
export const entrees = {
  tenir(): void {
    const s = Math.floor(Date.now() / 1000);
    if (acces.etat === 'oui' && s !== seconde) {
      seconde = s;
      noterBarre();
      // La section de la barre a besoin de la liste entière, elle aussi, même si l'on n'ouvre jamais la page Archives.
      releve.veiller(true);
      alerte.tenir(cartes);
      manques.tenir(cartes);
      // La liste des chaînes suivies s'allonge dans les premières secondes : la barre le voit sans attendre la minute suivante.
      if (s % 5 === 0) void lireBarre();
    }
    tenirHaut();
    tenirOnglet();
    tenirRemplacees();
    tenirBarre();
    const m = Math.floor(Date.now() / 60_000);
    if (acces.etat === 'oui' && m !== minute) {
      minute = m;
      // « il y a 12 min » avance ; la lecture, elle, ne se refait que toutes les trente minutes.
      if (barre && !document.hidden) peindreBarre();
    }
  },
  /** Twitch a posé sa langue après nous : ce qui est déjà écrit se refait. */
  retraduire(): void {
    haut?.remove();
    onglet?.remove();
    onglet = undefined;
    ongletDe = '';
    if (barre) peindreBarre();
  },
  /** Le lien d'une seule chaîne a changé : ses cartes et son onglet s'en vont, le reste se tient. Si c'est dans un autre onglet, c'est lui qui relit. */
  relire(login: string, ici: boolean): void {
    tour++;
    demandes.delete(login);
    if (ongletDe === login) { onglet?.remove(); onglet = undefined; ongletDe = ''; }
    cartes = cartes.filter((c) => c.streamer.login !== login);
    if (barre) peindreBarre();
    if (ici) void oublier(CLE_BARRE).catch(() => {}).then(() => lireBarre());
  },
  changer(): void {
    tour++;
    demandes.clear();
    onglet?.remove();
    onglet = undefined;
    ongletDe = '';
    minute = 0;
    lueLe = 0;
    cartes = [];
    barre?.remove();
    void oublier(CLE_BARRE).catch(() => {}).then(() => this.tenir());
  },
};
