// Les pages que les scénarios ouvrent : le faux Twitch en file://, le même sous
// l'adresse de Twitch, une variante du script, le panneau dans la page.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { erreurDePage, RACINE, SUPPORT } from './banc.mjs';
import { browser } from './navigateur.mjs';

export const URL_PAGE = pathToFileURL(join(SUPPORT, 'page.html')).href;

// Survol synthétique : l'extension écoute mouseenter/mouseleave en phase de
// CAPTURE sur document, donc un événement dispatché sur la carte l'atteint.
// Plus fiable que page.hover(), qui exige une carte visible et immobile alors
// que le voile de chargement et le tri la déplacent encore.
export const hoverCard = (page, i) => page.evaluate((idx) => {
  const cards = [...document.querySelectorAll('.side-nav-card')];
  const card = cards[idx];
  if (!card) throw new Error('carte ' + idx + ' absente');
  card.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
}, i);
export const unhoverCard = (page, i) => page.evaluate((idx) => {
  const card = [...document.querySelectorAll('.side-nav-card')][idx];
  if (card) card.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
}, i);

// Survol désigné par LOGIN et non par indice : l'extension trie les cartes, donc
// un indice ne désigne pas la même chaîne d'un instant à l'autre.
export const hoverLogin = (page, login) => page.evaluate((l) => {
  const card = [...document.querySelectorAll('.side-nav-card')]
    .find(c => c.dataset.tseLogin === l);
  if (!card) throw new Error('carte ' + l + ' absente');
  card.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
}, login);

// La chaîne que montre l'aperçu OUVERT, lue à sa miniature ; null s'il est fermé.
// « Pas de badge » ne vaut que dit d'un aperçu ouvert, et sur la bonne chaîne.
export const apercuDe = (page) => page.evaluate(() => {
  const p = document.querySelector('.tse-preview[data-tse-visible="true"]');
  return p ? (p.querySelector('.tse-preview__thumb')?.getAttribute('src') || '').replace(/^.*live_user_([a-z0-9_]+)-.*$/, '$1') : null;
});

// Harnais « origines réelles ». La page parente est servie comme
// https://www.twitch.tv et l'iframe lecteur comme https://player.twitch.tv,
// par interception réseau. C'est indispensable dès qu'on teste un postMessage
// cross-origin : en file://, l'origine du parent est opaque et un envoi ciblé
// n'a nulle part où arriver. Bonus : la garde d'hôte du pont s'applique pour
// de vrai, et location.ancestorOrigins renvoie ce qu'il renverra en production.
// Le charset est EXPLICITE dans chaque contentType servi. Sans lui, le
// navigateur renifle l'encodage du script, et un fichier riche en accents
// finit décodé en latin-1 : « Invalid or unexpected token » sur une chaîne
// coupée en plein caractère. La page file:// n'était pas concernée, d'où un
// symptôme limité aux seuls scénarios à origines réelles.
export const fileText = (name) => readFileSync(join(SUPPORT, name), 'utf8');
// PNG 1x1 transparent — la plus petite image valide qui fasse émettre `load`.
export const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64');
export async function freshTwitch(playerBody, cdnUrls = [], chemin = '/', init = null) {
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
  await page.route('https://www.twitch.tv/**', (route) => {
    const url = route.request().url();
    const name = url.split('/').pop().split('?')[0];
    if (name.endsWith('.js')) {
      return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(name) });
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
  });
  await page.route('https://player.twitch.tv/**', (route) => {
    const name = route.request().url().split('/').pop().split('?')[0];
    if (name.endsWith('.js')) {
      return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(name) });
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: playerBody });
  });
  // Le CDN des miniatures est inaccessible d'ici : on sert un PNG 1x1 valide,
  // ce qui déclenche un vrai événement `load` sur l'<img>. Les URLs demandées
  // sont journalisées : c'est ainsi qu'on vérifie la stabilité du cache-buster.
  await page.route('https://static-cdn.jtvnw.net/**', (route) => {
    cdnUrls.push(route.request().url());
    route.fulfill({ contentType: 'image/png', body: PIXEL,
                    headers: { 'Cache-Control': 'max-age=300' } });
  });
  // Veille du voile, posée dans toutes les pages. Elle date sa levée par
  // rapport au démarrage de LA PAGE : une assertion fondée là-dessus ne dépend
  // plus de la charge de la machine, alors qu'un « attendre 700 ms puis
  // regarder » se met à mentir dès que le test tourne à côté d'autre chose.
  // Posée sur documentElement, qui existe dès document_start, avec subtree :
  // c'est la classe de <body> qui change, et <body> n'existe pas encore.
  await page.addInitScript(() => {
    window.__voileLeve = null;
    const t0 = Date.now();
    let vu = false;
    const mo = new MutationObserver(() => {
      const pose = document.body && document.body.classList.contains('tse-loading');
      if (pose) { vu = true; return; }
      if (vu && window.__voileLeve === null) window.__voileLeve = Date.now() - t0;
    });
    // documentElement n'existe pas encore dans toutes les frames à
    // document_start — l'iframe du lecteur, notamment. On réessaie plutôt que
    // de jeter : une exception ici ferait échouer la page entière.
    const armer = () => {
      if (!document.documentElement) { setTimeout(armer, 0); return; }
      mo.observe(document.documentElement,
                 { attributes: true, subtree: true, attributeFilter: ['class'] });
    };
    armer();
  });
  // addInitScript s'exécute dans CHAQUE frame avant tout script de la page :
  // c'est le seul moyen d'atteindre l'iframe /subscriptions, qui est un
  // document neuf que le test ne peut pas préparer autrement.
  if (init) await page.addInitScript(init);
  // Le chemin compte : le relevé d'abonnement ne se déclenche que sur la
  // page d'une CHAÎNE, et c'est location.pathname qui la nomme.
  await page.goto('https://www.twitch.tv' + chemin);
  // L'indice d'accueil, déjà vu (cf. fresh).
  await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  return page;
}

/* ═════════ UNE PAGE SUR UNE VARIANTE DU SCRIPT ════════════════════════════
   Deux scénarios ci-dessous ont besoin d'une cadence que le reste du banc ne
   doit pas subir : un TTL Guest Star court pour voir plusieurs expirations,
   ou le réveil de PRODUCTION pour qu'un balayage de trop se remarque. On sert
   donc une COPIE de content.test.js, substituée ici, sous l'origine de
   Twitch — comme la variante Firefox du scénario 99, mais sans toucher à
   build.mjs. Chaque substitution est VÉRIFIÉE : une expression qui ne
   trouverait plus sa constante ferait tourner le scénario sur le script
   ordinaire, et il passerait sans rien mesurer. */
export const pageVariante = async (substitutions, init = null, chemin = '/') => {
  let src = fileText('content.test.js');
  const ratees = [];
  for (const [rx, par] of substitutions) {
    if (!rx.test(src)) ratees.push(String(rx));
    src = src.replace(rx, par);
  }
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
  await page.route('https://www.twitch.tv/**', (route) => {
    const nom = route.request().url().split('/').pop().split('?')[0];
    if (nom === 'content.test.js') {
      return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: src });
    }
    if (nom.endsWith('.js')) {
      return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(nom) });
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
  });
  await page.route('https://static-cdn.jtvnw.net/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }));
  // Comme freshTwitch : un script d'amorce, posé dans TOUTES les frames.
  if (init) await page.addInitScript(init);
  await page.goto('https://www.twitch.tv' + chemin);
  // L'indice d'accueil, déjà vu (cf. fresh).
  await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  return { page, ratees };
};

/* LE PANNEAU INCRUSTÉ, HÉBERGÉ PAR UNE PAGE TWITCH (4.25.0.10). Le panneau
   n'écrit plus à son parent que vers les deux origines de Twitch : un hôte
   file:// ne recevrait plus rien. L'hôte est donc servi comme
   https://www.twitch.tv/__hote, et le panneau comme
   https://www.twitch.tv/panneau.html. Même origine que l'hôte, et ça ne change
   rien à ce qu'on éprouve : le panneau se sait encadré à `window.top !==
   window`, et c'est l'origine de son PARENT qu'il nomme. Tout autre chemin
   rend une page vide — ce qu'un clic sur un lien ouvrirait. Le mode d'emploi
   (4.33.0.16) a sa feuille et un fichier par langue : ils sont servis avec
   le panneau, comme l'extension les sert. */
export const PANNEAU_SERVI = { 'panneau.html': 'text/html; charset=utf-8', 'panneau.css': 'text/css; charset=utf-8',
                        'guide.css': 'text/css; charset=utf-8',
                        'panneau.js': 'application/javascript; charset=utf-8', 'icons/icon48.png': 'image/png',
                        'archives-panneau.js': 'application/javascript; charset=utf-8', 'archives-panneau.css': 'text/css; charset=utf-8',
                        ...Object.fromEntries(readdirSync(join(RACINE, 'guide'))
                          .map((f) => [`guide/${f}`, 'application/json; charset=utf-8'])) };
/* LE MODE D'EMPLOI EN file:// (4.33.0.16). Le panneau lit
   guide/<locale>.json par fetch, que Chromium refuse en file:// — l'extension,
   elle, le sert. Ce bouchon, posé avant la page, sert les fichiers du dépôt à
   l'adresse demandée, et un 404 à toute autre : un nom mal formé échoue ici
   comme il échouerait dans l'extension. Le scénario 96 a le sien, qui compte
   les demandes et sait échouer. */
export const GUIDES_DU_DEPOT = () => Object.fromEntries(readdirSync(join(RACINE, 'guide'))
  .map((f) => [`guide/${f}`, readFileSync(join(RACINE, 'guide', f), 'utf8')]));
export function servirGuide(guides) {
  const vrai = window.fetch.bind(window);
  window.fetch = async (entree, init) => {
    const u = new URL(typeof entree === 'string' ? entree : entree.url, location.href);
    const m = /\/(guide\/[^/]+)$/.exec(u.pathname);
    if (u.protocol !== 'file:' || !m) return vrai(entree, init);
    return guides[m[1]] ? new Response(guides[m[1]], { status: 200, headers: { 'content-type': 'application/json' } })
                        : new Response('', { status: 404 });
  };
}
export async function hebergerPanneau(page, hote) {
  await page.context().route('https://www.twitch.tv/**', (route) => {
    const chemin = new URL(route.request().url()).pathname.slice(1);
    if (chemin === '__hote') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: hote });
    if (PANNEAU_SERVI[chemin]) {
      return route.fulfill({ contentType: PANNEAU_SERVI[chemin], body: readFileSync(join(RACINE, chemin)) });
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><title>twitch</title>' });
  });
  await page.goto('https://www.twitch.tv/__hote');
}

export async function fresh() {
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
  await page.goto(URL_PAGE);
  /* L'INDICE D'ACCUEIL DU CURSEUR (4.24.0.34) joue une fois par
     installation, la première fois qu'un curseur paraît : il s'étirerait
     seul, deux secondes et demie, sous les mesures de chaque scénario. Toute
     page neuve l'a donc déjà vu — posé APRÈS le chargement, avant que le
     scénario ne pose une carte : le produit lit la clé au moment de jouer.
     PAS PAR UN SCRIPT D'AMORCE : touché à l'ouverture de chaque document, le
     stockage ne relisait plus toujours, après un rechargement, ce que la
     page d'avant venait d'écrire — trois scénarios l'ont montré (11, 166,
     167), sur deux passages. Le 197, qui l'éprouve, retire la clé. */
  await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  return page;
}
/* LES FAUTES DU FOND DE TÂCHE. Une exception dans un service worker ne sort par
   aucun événement de Playwright : ni `pageerror`, ni `weberror`, ni `console`.
   « Sans une erreur » ne le regardait donc pas. On les écoute dedans, et on les
   relit avant de conclure. */
export const ecouterFond = async (ctx) => {
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
  await sw.evaluate(() => {
    self.__fautes = [];
    self.addEventListener('error', (e) => self.__fautes.push(e.message));
    self.addEventListener('unhandledrejection', (e) => self.__fautes.push(String(e.reason?.message ?? e.reason)));
  });
  return { sw, fautes: () => sw.evaluate(() => self.__fautes) };
};
/** La liste « Erreurs » que Chrome tient pour l'extension — celle de chrome://extensions, où l'utilisateur la lit (4.33.0.31).
 *  À poser avant d'ouvrir Twitch : Chrome n'y range rien tant que le mode développeur est éteint, ni pour une extension
 *  chargée par la ligne de commande tant qu'on ne le lui demande pas. */
export const listeErreurs = async (ctx) => {
  const dans = async (f) => { const p = await ctx.newPage(); try { await p.goto('chrome://extensions'); return await p.evaluate(f); } finally { await p.close(); } };
  const suivie = await dans(async () => {
    const d = chrome.developerPrivate;
    await d.updateProfileConfiguration({ inDeveloperMode: true });
    for (const x of await d.getExtensionsInfo()) await d.updateExtensionConfiguration({ extensionId: x.id, errorCollection: true });
    return (await d.getExtensionsInfo()).map((x) => x.errorCollection.isActive);
  });
  if (suivie.length !== 1 || !suivie[0]) throw new Error(`Chrome ne tient pas la liste d'erreurs de l'extension : ${JSON.stringify(suivie)}`);
  return () => dans(async () => (await chrome.developerPrivate.getExtensionsInfo())
    .flatMap((x) => [...x.manifestErrors, ...x.runtimeErrors].map((e) => `${e.message} (${String(e.source).split('/').pop()}:${e.stackTrace?.[0]?.lineNumber ?? '?'})`)));
};
export const state = (page) => page.evaluate(() => [...document.querySelectorAll('.side-nav-card')].map(c => ({
  login:   c.dataset.tseLogin,
  offline: c.dataset.tseOffline === 'true',
  gqlOff:  c.dataset.tseGqlOffline === 'true',
  hits:    c.dataset.tseOfflineHits,
  viewers: c.dataset.tseViewers,
  shown:   c.querySelector('.tse-viewers')?.textContent ?? null,
  nativeHidden: !!c.dataset.tseViewers,
  nativeText: c.querySelector('.side-nav-card__live-status [aria-hidden="true"]:not(.tse-viewers)')?.textContent,
  uptime:  c.querySelector('.tse-uptime')?.textContent ?? null,
  cat:     c.dataset.tseCategory,
  langs:   c.dataset.tseLangs,
  order:   c.dataset.tseTwitchOrder
})));
