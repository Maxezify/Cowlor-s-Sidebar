// Ce qui traverse plusieurs écrans à la fois : Modern Web Guidance (4.33.0.10),
// les filtres natifs et les contrastes (4.33.0.14), le clavier et les lecteurs
// d'écran (4.33.0.17).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { URL_PAGE, fresh, freshTwitch, hoverLogin, PANNEAU_SERVI, hebergerPanneau } from '../support/pages.mjs';
import { mesurerContrastes } from '../support/contrastes.mjs';
import { S_LECTEUR_SONDE } from '../support/sonde.mjs';
import { ouvrirAccueil, plateauAccueil, rapportAccueil } from '../support/accueil.mjs';

scenario('234. Modern Web Guidance (4.33.0.10) — déplacer sans défaire, le schéma de couleurs, l\'IME, l\'origine, le délai, la priorité, les durées', async () => {
  /* L'AUDIT DE LA 4.33.0.9 CONTRE MODERN WEB GUIDANCE (GoogleChrome), et ce
     qu'il a fait corriger. Chaque point se vérifie ici sur ce qui se voit ou
     se mesure, pas sur le texte du code.

     LE TÉMOIN. Un nœud que le produit déplace garde-t-il son état ? On pose
     dans chacun un enfant qui porte une animation CSS de soixante secondes,
     et on lit son temps avant et après : un insertBefore le retire et le
     repose — l'animation repart de zéro ; moveBefore le déplace sans le
     retirer — elle continue. Le témoin est un enfant à part, en position
     absolue : il ne dispute sa propriété `animation` à aucune règle du
     produit, et ne change aucune mise en page. */
  /* DEUX FORMES DE TÉMOIN. Sur le nœud LUI-MÊME quand il ne porte aucune
     animation du produit — les places du Top 15 : son contenu peut être
     refait sans que le témoin s'en aille. En ENFANT sinon — les cartes de la
     barre, du ruban, que le produit anime elles-mêmes. */
  const TEMOIN = '@keyframes tse-temoin { to { opacity: .5; } }'
    // `!important` : le ruban anime les enfants de ses cartes (cf. 229), et sa règle l'emporterait.
    + ' [data-tse-temoin] { position: absolute; width: 1px; height: 1px; pointer-events: none; animation: tse-temoin 60s linear infinite !important; }'
    + ' [data-tse-temoin-hote] { animation: tse-temoin 60s linear infinite; }';
  const poserTemoins = (p, sel, surLuiMeme = false) => p.evaluate(([sel, css, lui]) => {
    if (!document.getElementById('tse-temoin-css')) {
      const s = document.createElement('style'); s.id = 'tse-temoin-css'; s.textContent = css; document.head.appendChild(s);
    }
    for (const x of document.querySelectorAll(sel)) {
      if (lui) { x.setAttribute('data-tse-temoin-hote', ''); continue; }
      if (x.querySelector(':scope > [data-tse-temoin]')) continue;
      const i = document.createElement('i'); i.setAttribute('data-tse-temoin', ''); x.appendChild(i);
    }
  }, [sel, TEMOIN, surLuiMeme]);
  // Le temps du témoin de chaque nœud, par clé ; null s'il n'en porte pas.
  const temps = (p, sel, cle) => p.evaluate(([sel, cle]) => Object.fromEntries([...document.querySelectorAll(sel)].map((x) => {
    const a = x.hasAttribute('data-tse-temoin-hote')
      ? x.getAnimations().find((y) => y.animationName === 'tse-temoin')
      : x.querySelector(':scope > [data-tse-temoin]')?.getAnimations()[0];
    return [x.getAttribute(cle) || '?', a ? Math.round(a.currentTime) : null];
  })), [sel, cle]);
  /* Les nœuds témoins avant ET après — les mêmes nœuds, donc, et non des
     nœuds refaits ; et ANIMÉS des deux côtés : un nœud replié (`hidden`, les
     places repliées du Top 15) n'a pas d'animation, et n'en dit rien. Chacun
     a continué. Rend la liste de ceux qu'on a pu comparer, ou null si l'un a
     sauté. */
  const continuent = (avant, apres) => {
    const k = Object.keys(avant).filter((x) => avant[x] !== null && apres[x] !== null && apres[x] !== undefined);
    return k.every((x) => apres[x] > avant[x]) ? k : null;
  };

  /* ══ L'ACCUEIL ══════════════════════════════════════════════════════════ */
  const page = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(page);
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 10
    && document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5, 12_000);
  const PLACES = '#tse-accueil .tse-acc-place';

  /* a) LE TOP 15 SE RÉORDONNE : Tavor passe de la 4e à la 2e place (cf. 217
     g). Sa carte est déplacée, pas refaite ; son témoin continue, et la
     pastille qui bat aussi. Mutant — insertBefore à la place de moveBefore,
     dans la rangée : le témoin de Tavor repart de zéro. */
  await poserTemoins(page, PLACES, true);
  await wait(page, 1500);
  const pulsations = () => page.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(sel)].map((x) => {
    const a = x.getAnimations({ subtree: true }).find((y) => y.animationName === 'tse-acc-etiq-pulsation');
    return [x.dataset.tseCle, a ? Math.round(a.currentTime) : null];
  }).filter(([, t]) => t !== null)), PLACES);
  const t0 = await temps(page, PLACES, 'data-tse-cle');
  const p0 = await pulsations();
  await page.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    const ordre = ['zephyr', 'tavor', 'aldric', 'mirelle', 'hestia', 'solenne', 'brune', 'ildor', 'quill', 'ombre', 'faelan', 'gaspard',
                   'iliane', 'jorvik', 'kaelis', 'lysandre', 'morwen'];
    window.__tagTop['Français'] = ordre.map((l, i) => ({ login: l, nom: l.charAt(0).toUpperCase() + l.slice(1),
                                                       viewers: Math.max(40000 - i * 3000, 2600 - i * 100), createdAt: h(30 + i * 7),
                                                       game: 'VALORANT', tags: ['Français'] }));
  });
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-place:nth-child(2)')?.dataset.tseCle === 'tavor', 12_000);
  await wait(page, 300);   // des images : le temps d'une animation n'avance qu'à l'image (cf. d)
  const t1 = await temps(page, PLACES, 'data-tse-cle');
  const p1 = await pulsations();
  const ka = continuent(t0, t1);
  const pulsees = Object.keys(p0).filter((k) => k in p1);
  ok('a) le Top 15 se réordonne sans défaire : Tavor, montée de la 4e à la 2e place, et chaque place restée gardent leur animation, qui continue',
     !!ka && ka.includes('tavor') && ka.length >= 4, JSON.stringify({ avant: t0, apres: t1 }));
  // La pastille ne bat que sur une place qui en porte une : au Top 15, le rang écrit en grand en tient lieu.
  ok('…et la pastille qui bat ne saute pas, là où une place en porte une',
     pulsees.every((k) => p1[k] > p0[k]), JSON.stringify({ avant: p0, apres: p1 }));

  /* b) LA SECTION REPOSÉE SANS ÊTRE RETIRÉE : Twitch glisse un bloc entre
     notre section et son contenu ; la section revient se poser devant lui.
     Elle est déplacée vivante : les animations de ses places continuent.
     Mutant — contenu.before(section) : elles repartent toutes de zéro. */
  const s0 = await temps(page, PLACES, 'data-tse-cle');
  await page.evaluate(() => {
    const c = document.querySelector('[data-a-target="front-page-main-content"]');
    const x = document.createElement('div'); x.id = 'tse-test-intrus'; x.style.height = '1px';
    c.before(x);
  });
  await attendre(page, () => document.getElementById('tse-test-intrus')?.nextElementSibling === document.getElementById('tse-accueil')
    && document.getElementById('tse-accueil').nextElementSibling === document.querySelector('[data-a-target="front-page-main-content"]'), 6000);
  await wait(page, 300);
  const s1 = await temps(page, PLACES, 'data-tse-cle');
  const place = await page.evaluate(() => ({ intrusAvant: document.getElementById('tse-test-intrus')?.nextElementSibling?.id ?? null,
    contenuApres: document.getElementById('tse-accueil')?.nextElementSibling === document.querySelector('[data-a-target="front-page-main-content"]') }));
  const kb = continuent(s0, s1);
  ok('b) la section reposée devant le contenu de Twitch, vivante : déplacée derrière l\'intrus, les animations de ses places continuent',
     place.intrusAvant === 'tse-accueil' && place.contenuApres && !!kb && kb.length >= 4, JSON.stringify({ place, avant: s0, apres: s1 }));

  /* c) LE HÉROS REPOSÉ SANS RECHARGER SA VIDÉO : Twitch pose un bloc en tête
     du défileur ; le héros y reprend la première place. Son lecteur est une
     iframe : retirée puis reposée, elle se rechargerait — la vidéo repartirait
     du noir. On compte ses `load` sur une période témoin, puis sur le
     déplacement. Mutant — insertBefore pour le héros : un chargement. */
  await attendre(page, () => !!document.querySelector('#tse-accueil-heros iframe.tse-acc-heros-video'), 8000);
  await wait(page, 1500);
  await page.evaluate(() => {
    window.__herosCharges = 0;
    window.__herosCadre = document.querySelector('#tse-accueil-heros iframe.tse-acc-heros-video');
    window.__herosCadre.addEventListener('load', () => { window.__herosCharges++; });
  });
  await wait(page, 1500);
  const temoinHeros = await page.evaluate(() => window.__herosCharges);
  await page.evaluate(() => {
    const d = document.querySelector('main .root-scrollable__content');
    const x = document.createElement('div'); x.className = 'tse-test-intrus'; x.style.height = '1px';
    d.prepend(x);
  });
  await attendre(page, () => document.querySelector('main .root-scrollable__content').firstElementChild
    === document.getElementById('tse-accueil-heros'), 6000);
  await wait(page, 1500);
  const heros = await page.evaluate(() => ({ charges: window.__herosCharges, meme: window.__herosCadre.isConnected
    && document.querySelector('#tse-accueil-heros iframe.tse-acc-heros-video') === window.__herosCadre }));
  ok('c) le héros reprend sa place en tête du défileur sans recharger sa vidéo : la même iframe, aucun chargement',
     temoinHeros === 0 && heros.meme && heros.charges === 0, JSON.stringify({ temoinHeros, ...heros }));

  /* d) LE RUBAN TOURNE : « Suivant » fait passer des cartes d'un bout à
     l'autre de la ligne (cf. 229). Chacune garde son animation. Mutant —
     liste.append(...bougees) : les cartes passées de l'autre côté repartent
     de zéro. */
  const RUBAN = '#tse-accueil .tse-acc-ruban .tse-acc-carte';
  await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--une').scrollIntoView({ block: 'start' }));
  await poserTemoins(page, RUBAN);
  await wait(page, 1500);
  const tours0 = (await rapportAccueil(page)).une.tours;
  const r0 = await temps(page, RUBAN, 'data-tse-cle');
  await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-ruban-fleche--suiv').click());
  await attendre(page, (n) => window.tse.accueil.rapport().une.tours > n, 6000, tours0);
  /* Le tour se fait dans le clic, souvent sans une image entre les deux ; et
     le temps d'une animation n'avance qu'à l'image. On en laisse passer :
     une animation qui continue lira ~1,8 s, une relancée ~0,3 s. */
  await wait(page, 300);
  const r1 = await temps(page, RUBAN, 'data-tse-cle');
  const kd = continuent(r0, r1);
  ok('d) le ruban tourne sans défaire : les cinq cartes, celles passées de l\'autre côté comprises, gardent leur animation',
     !!kd && kd.length === 5, JSON.stringify({ avant: r0, apres: r1 }));
  await page.close();

  /* ══ LA BARRE LATÉRALE ══════════════════════════════════════════════════ */
  const barre = await fresh();
  const h1 = new Date(Date.now() - 60 * 60_000).toISOString();
  await barre.evaluate((h) => {
    window.__fx = {
      gamma: { id: '3', createdAt: h, viewers: 100, game: 'G', tags: [] },
      alpha: { id: '1', createdAt: h, viewers: 300, game: 'G', tags: [] },
      beta:  { id: '2', createdAt: h, viewers: 200, game: 'G', tags: [] },
    };
    for (const [l, v] of [['gamma', '100'], ['alpha', '300'], ['beta', '200']]) window.__addCard(l, 'G', v);
  }, h1);
  const ordre = () => barre.evaluate(() => [...document.querySelectorAll('#cards .side-nav-card')]
    .map((c) => c.dataset.tseLogin).join(','));
  await attendre(barre, () => [...document.querySelectorAll('#cards .side-nav-card')]
    .map((c) => c.dataset.tseLogin).join(',') === 'alpha,beta,gamma', 8000);

  /* e) LE TRI RANGE SANS DÉFAIRE : gamma passe en tête. Le tri replace
     TOUTES les entrées dans l'ordre voulu : chacune garde son état. Mutant —
     appendChild : toutes les animations de la barre repartaient de zéro, à
     chaque changement d'ordre. */
  /* e) D'ABORD, LA FILE DES DURÉES TIENT SA PROMESSE (Promise.withResolvers,
     4.33.0.10) : chaque carte affiche la durée que notre requête a rendue —
     une heure de direct. Mutant — la promesse jamais tenue : aucune durée. */
  await attendre(barre, () => [...document.querySelectorAll('#cards .side-nav-card .tse-uptime')]
    .filter((s) => /^1h0\d$/.test(s.textContent)).length === 3, 8000);
  const dureesCartes = await barre.evaluate(() => [...document.querySelectorAll('#cards .side-nav-card')]
    .map((c) => c.querySelector('.tse-uptime')?.textContent ?? null));
  ok('e) d\'abord, la file des durées tient sa promesse : chaque carte porte la durée que notre requête a rendue',
     dureesCartes.length === 3 && dureesCartes.every((d) => /^1h0\d$/.test(d || '')), JSON.stringify(dureesCartes));
  const CARTES = '#cards .side-nav-card';
  await poserTemoins(barre, CARTES);
  await wait(barre, 1500);
  const b0 = await temps(barre, CARTES, 'data-tse-login');
  await barre.evaluate(() => { window.__fx.gamma.viewers = 900; window.tse.rescan(); });
  await attendre(barre, () => [...document.querySelectorAll('#cards .side-nav-card')]
    .map((c) => c.dataset.tseLogin).join(',') === 'gamma,alpha,beta', 8000);
  await wait(barre, 300);
  const b1 = await temps(barre, CARTES, 'data-tse-login');
  const ke = continuent(b0, b1);
  ok('e) la barre se retrie sans défaire : gamma passe en tête, et les trois cartes gardent leur animation',
     await ordre() === 'gamma,alpha,beta' && !!ke && ke.length === 3, JSON.stringify({ avant: b0, apres: b1 }));

  /* f) LE DÉLAI EST UN SIGNAL, LA PRIORITÉ SUIT L'ÉCRAN. Chaque appel porte
     un AbortSignal qui n'a pas expiré ; visible, aucune priorité demandée.
     Onglet caché : la demande part en « low ». Un abandon qui n'est pas le
     délai — une AbortError — se dit « échec de fetch », et non « abandon
     après … ms ». Mutants — le signal ôté ; la priorité basse partout, ou
     jamais ; toute AbortError prise pour le délai. */
  const appels0 = await barre.evaluate(() => window.__calls.map((c) => ({ signal: c.signal, prio: c.prio })));
  ok('f) chaque appel porte son délai, un signal qui n\'a pas expiré ; onglet visible, aucune priorité demandée',
     appels0.length >= 1 && appels0.every((c) => c.signal === true && c.prio === null), JSON.stringify(appels0));
  await barre.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    window.__fx.omega = { id: '9', createdAt: h, viewers: 50, game: 'G', tags: [] };
    window.__addCard('omega', 'G', '50');
    window.tse.rescan();
  }, h1);
  await attendre(barre, () => window.__calls.some((c) => c.ops.includes('omega')), 8000);
  const cache = await barre.evaluate(() => {
    const c = window.__calls.filter((x) => x.ops.includes('omega'));
    delete document.hidden;
    return { prios: c.map((x) => x.prio), visible: !document.hidden };
  });
  ok('…onglet caché : la demande part en priorité basse — rien ne l\'attend à l\'écran',
     cache.prios.length >= 1 && cache.prios.every((p) => p === 'low') && cache.visible, JSON.stringify(cache));
  await barre.evaluate(() => { window.__abortAutre = true; window.__fx.omega.viewers = 60; window.tse.rescan(); });
  await attendre(barre, () => window.tse.panneau.rapport().erreurs.some((e) => e.source === 'gql'), 8000);
  const errs = await barre.evaluate(() => window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'gql')
    .map((e) => ({ message: e.message, detail: e.detail })));
  // La tranche qu'il portait est dite inexploitable : c'est sa conséquence ordinaire (cf. 74).
  ok('…un abandon qui n\'est pas le délai se dit « échec de fetch », et nomme l\'AbortError',
     errs.some((e) => e.message === 'échec de fetch' && e.detail === 'AbortError') && !errs.some((e) => /^abandon après/.test(e.message)),
     JSON.stringify(errs));

  /* g) NOS SURFACES QUI DÉFILENT SUIVENT NOTRE THÈME : le menu déroulant et
     la salle portent le schéma de couleurs du thème, pour que le navigateur
     y dessine des barres de défilement claires ou sombres comme elles. Le
     menu est un <select> depuis 4.33.0.14 : le schéma est posé sur lui, et
     sa liste en hérite.
     Mutants — le schéma ôté du menu ; la variable du thème clair ôtée. */
  const schemas = await barre.evaluate(() => {
    const m = document.createElement('select'); m.className = 'tse-dd-btn';
    const s = document.createElement('div'); s.id = 'tse-salle';
    document.body.append(m, s);
    const lire = () => [getComputedStyle(m).colorScheme, getComputedStyle(s).colorScheme].join('/');
    const html = document.documentElement, avant = html.getAttribute('data-tse-theme');
    html.setAttribute('data-tse-theme', 'dark'); const sombre = lire();
    html.setAttribute('data-tse-theme', 'light'); const clair = lire();
    if (avant === null) html.removeAttribute('data-tse-theme'); else html.setAttribute('data-tse-theme', avant);
    m.remove(); s.remove();
    return { sombre, clair };
  });
  ok('g) le menu déroulant et la salle suivent notre thème : schéma sombre en sombre, clair en clair',
     schemas.sombre === 'dark/dark' && schemas.clair === 'light/light', JSON.stringify(schemas));

  /* h) L'IFRAME DE L'APERÇU, UNE IMAGE QUI BOUGE : masquée aux lecteurs
     d'écran et hors de l'ordre du clavier, comme celle du héros. Mutant —
     les deux attributs ôtés : un cadre sans nom dans l'arbre d'accessibilité. */
  await hoverLogin(barre, 'alpha');
  await attendre(barre, () => !!document.querySelector('.tse-preview__iframe'), 8000);
  const apercu = await barre.evaluate(() => {
    const f = document.querySelector('.tse-preview__iframe');
    return { cache: f.getAttribute('aria-hidden'), tab: f.tabIndex };
  });
  ok('h) l\'iframe de l\'aperçu est masquée aux lecteurs d\'écran, et hors de l\'ordre du clavier',
     apercu.cache === 'true' && apercu.tab === -1, JSON.stringify(apercu));
  await barre.close();

  /* ══ LE PANNEAU ═════════════════════════════════════════════════════════ */
  const stubPanneau = ([msg, langue]) => {
    window.chrome = {
      i18n: { getMessage: (k, sub) => {
          const m = msg[k] ? msg[k].message : k;
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g, (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        }, getUILanguage: () => langue },
      tabs: { query: () => Promise.resolve([]) },
      runtime: { getManifest: () => ({ version: '9.9.9' }), sendMessage: () => Promise.reject(new Error('worker absent')) },
    };
  };
  const fiche = (loc) => JSON.parse(readFileSync(join(RACINE, '_locales', loc, 'messages.json'), 'utf8'));
  const hote = `<!DOCTYPE html><meta charset="utf-8"><body>
<iframe id="f" src="/panneau.html" style="width:1100px;height:760px;border:0"></iframe>
<script>
window.__fermer = 0;
addEventListener('message', (e) => {
  const d = e.data;
  if (d && d.tse === 'tse-panneau-fermer') { window.__fermer++; return; }
  if (!d || d.tse !== 'tse-incruste-req') return;
  e.source.postMessage({ tse: 'tse-incruste-res', id: d.id, ok: true,
                         data: d.rapport ? { genere: Date.now() } : { colonnes: ['login'], lignes: [], resume: {} } }, '*');
});
</script></body>`;
  const pp = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  pp.on('pageerror', erreurDePage);
  await pp.addInitScript(stubPanneau, [fiche('fr'), 'fr']);
  await hebergerPanneau(pp, hote);
  await attendre(pp, () => !!document.getElementById('f'), 6000);
  const cadre = () => pp.frames().find((f) => f.url().includes('panneau.html'));
  await wait(pp, 1200);

  /* i) LE SCHÉMA DE COULEURS DU PANNEAU : la balise le dit dès la première
     image, la racine dit les deux et suit le système tant que le thème de
     Twitch n'est pas appris, « data-theme » tranche ensuite. Depuis la
     4.33.0.14, les couleurs sont des light-dark() : la racine garde « light
     dark » sous un système clair, et c'est le RENDU qui suit le système — on
     lit donc aussi le fond du corps. Mutants — le schéma ôté de la racine
     (barre de défilement et cases claires sur fond sombre) ; le thème sombre
     appris sans son schéma ; la balise ôtée. */
  const schema = async (systeme, theme) => {
    await pp.emulateMedia({ colorScheme: systeme });
    return cadre().evaluate((t) => {
      const html = document.documentElement;
      if (t === null) html.removeAttribute('data-theme'); else html.setAttribute('data-theme', t);
      return getComputedStyle(html).colorScheme + ' / ' + getComputedStyle(document.body).backgroundColor;
    }, theme);
  };
  const vus = { sombreInconnu: await schema('dark', null), clairInconnu: await schema('light', null),
                appris: await schema('light', 'dark'), apprisClair: await schema('dark', 'light'),
                balise: await cadre().evaluate(() => document.querySelector('meta[name="color-scheme"]')?.content ?? null) };
  await pp.emulateMedia({ colorScheme: 'dark' });
  ok('i) le panneau dit son schéma : « light dark » tant que le thème est inconnu — et se peint clair sous un système clair —, celui de Twitch une fois appris ; la balise dès la première image',
     vus.sombreInconnu === 'light dark / rgb(14, 14, 16)' && vus.clairInconnu === 'light dark / rgb(247, 247, 248)'
     && vus.appris === 'dark / rgb(14, 14, 16)' && vus.apprisClair === 'light / rgb(247, 247, 248)'
     && vus.balise === 'light dark', JSON.stringify(vus));

  /* j) LES DURÉES DANS LA LANGUE DU PANNEAU, par Intl.DurationFormat ; une
     durée nulle dite, pas vide ; les graduations rondes aussi. Mutants —
     l'écriture d'avant (« 3 min 07 ») ; la durée nulle rendue vide. */
  const durees = (f) => f.evaluate(() => [fmt.duree(187000), fmt.duree(0), fmt.duree(42000), fmt.dureeRonde(2, 'h'), fmt.dureeRonde(5, 'min')]
    .map((x) => x.replace(/[  ]/g, ' ')));
  const dFr = await durees(cadre());
  ok('j) les durées du panneau en français : « 3 min et 7 s », « 0 s », « 42 s », et les graduations « 2 h », « 5 min »',
     JSON.stringify(dFr) === JSON.stringify(['3 min et 7 s', '0 s', '42 s', '2 h', '5 min']), JSON.stringify(dFr));

  /* k) ÉCHAP PENDANT UNE COMPOSITION N'EST PAS UN ORDRE : elle annule la
     composition, et le panneau incrusté reste ouvert ; hors composition, il
     demande sa fermeture. Mutant — le test d'isComposing ôté. */
  const echap = (compose) => cadre().evaluate((c) => document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', isComposing: c, bubbles: true, cancelable: true })), compose);
  await echap(true);
  await wait(pp, 500);
  const pendant = await pp.evaluate(() => window.__fermer);
  await echap(false);
  await attendre(pp, () => window.__fermer > 0, 4000);
  const apres = await pp.evaluate(() => window.__fermer);
  ok('k) Échap pendant une composition (IME) ne ferme pas le panneau incrusté ; hors composition, si',
     pendant === 0 && apres === 1, JSON.stringify({ pendant, apres }));
  await pp.close();

  /* l) LA RÉPONSE D'UNE AUTRE ORIGINE EST IGNORÉE. Un parent qui n'est pas
     Twitch encadre le panneau et lui poste des réponses forgées, aux
     numéros qu'il devine. Le panneau, qui ne parle qu'aux deux origines de
     Twitch, ne reçoit rien de vrai et ne prend rien de faux : sa demande
     reste en attente. Mutant — le test d'origine ôté : la réponse forgée
     est prise. */
  const po = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  po.on('pageerror', erreurDePage);
  await po.addInitScript(stubPanneau, [fiche('fr'), 'fr']);
  await po.context().route('https://www.twitch.tv/**', (route) => {
    const chemin = new URL(route.request().url()).pathname.slice(1);
    if (PANNEAU_SERVI[chemin]) return route.fulfill({ contentType: PANNEAU_SERVI[chemin], body: readFileSync(join(RACINE, chemin)) });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><title>twitch</title>' });
  });
  await po.context().route('https://autre.example/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body:
    `<!DOCTYPE html><meta charset="utf-8"><body><iframe id="f" src="https://www.twitch.tv/panneau.html" style="width:1100px;height:760px;border:0"></iframe>
<script>
window.__forger = () => { const f = document.getElementById('f');
  for (let i = 1; i <= 40; i++) f.contentWindow.postMessage({ tse: 'tse-incruste-res', id: i, ok: true,
    data: { colonnes: ['login'], lignes: [], resume: {} } }, '*'); };
</script></body>` }));
  await po.goto('https://autre.example/__hote');
  const cadreO = () => po.frames().find((f) => f.url().includes('panneau.html'));
  await attendre(po, () => !!document.getElementById('f'), 6000);
  await wait(po, 1500);
  await cadreO().evaluate(() => { const b = [...document.querySelectorAll('.rail-item')].find((x) => x.dataset.id === 'roster'); if (b) b.click(); });
  await wait(po, 500);
  const enAttente0 = await cadreO().evaluate(() => attentesCadre.size);
  await po.evaluate(() => window.__forger());
  await wait(po, 800);
  const enAttente1 = await cadreO().evaluate(() => ({ attentes: attentesCadre.size, vue: document.documentElement.getAttribute('data-vue') }));
  ok('l) le panneau encadré par une autre origine ignore ses réponses forgées : sa demande reste en attente',
     enAttente0 >= 1 && enAttente1.attentes === enAttente0 && enAttente1.vue === 'incruste', JSON.stringify({ enAttente0, ...enAttente1 }));
  await po.close();

  /* m) EN JAPONAIS. La même durée dans une autre langue du panneau. Le repli
     pour un navigateur sans Intl.DurationFormat est parti à la 4.33.0.14 :
     les deux planchers le connaissent (Chrome 129, Firefox 136). */
  const panneauSeul = async (loc, langue) => {
    const p = await browser.newPage();
    p.on('pageerror', erreurDePage);
    await p.addInitScript(stubPanneau, [fiche(loc), langue]);
    await hebergerPanneau(p, '<!DOCTYPE html><title>hôte</title>');
    await p.goto('https://www.twitch.tv/panneau.html');
    /* Un panneau qui n'a pas pu se charger a laissé `fmt` déclaré mais jamais
       initialisé : même `typeof` lève alors. null, et l'assertion le dit. */
    const charge = () => { try { return typeof fmt === 'object'; } catch { return false; } };
    await attendre(p, charge, 6000);
    const d = await p.evaluate(charge) ? await durees(p.mainFrame()) : null;
    await p.close();
    return d;
  };
  const dJa = await panneauSeul('ja', 'ja');
  ok('m) en japonais : « 3 分 7 秒 », « 0 秒 », les graduations « 2 時間 », « 5 分 »',
     !!dJa && JSON.stringify(dJa) === JSON.stringify(['3 分 7 秒', '0 秒', '42 秒', '2 時間', '5 分']), JSON.stringify({ dJa }));
});

scenario('240. 4.33.0.14 — les filtres sont des <select>, le carrousel se dit, Ctrl+F déplie, chaque texte tient son seuil', async () => {
  /* ══ a) LES DEUX FILTRES SONT DES <select> ═══════════════════════════════
     Le menu maison s'ouvrait au clavier, mais on n'y pouvait rien choisir :
     ses options ne prenaient pas le focus. Le <select> personnalisable rend
     le clavier, les rôles et la liste au navigateur ; Chrome garde l'aspect,
     drapeaux compris (mesuré contre la version précédente, au pixel) ; un
     navigateur sans base-select montre le texte des options. Trois chaînes
     suivies : deux en français, une en anglais, sur deux catégories. */
  const peuplerFiltres = (p) => p.evaluate(() => {
    const t = new Date(Date.now() - 1800_000).toISOString();
    window.__fx = {
      orvik:   { id: 'id-orvik',   createdAt: t, viewers: 900, game: 'Just Chatting', tags: ['Français'] },
      tessaly: { id: 'id-tessaly', createdAt: t, viewers: 500, game: 'Just Chatting', tags: ['English'] },
      marbek:  { id: 'id-marbek',  createdAt: t, viewers: 300, game: 'Minecraft',     tags: ['Français'] },
    };
    window.__addCard('orvik', 'Just Chatting', '900');
    window.__addCard('tessaly', 'Just Chatting', '500');
    window.__addCard('marbek', 'Minecraft', '300');
  });
  const pf = await fresh();
  await peuplerFiltres(pf);
  await attendre(pf, () => document.querySelectorAll('#tse-cat-dd option').length === 3
    && document.querySelectorAll('#tse-lang-dd option').length === 3, 12_000);
  await wait(pf, 600);
  /* LE BANC JOUE LA VOIE DU MOTEUR. Chromium a le <select> personnalisable ;
     Firefox, le <select> ordinaire sous sa surface, et notre liste (cf. a5).
     Le même contrôle, les mêmes gestes, la même liste : seule change la
     façon de lire l'un ou l'autre. */
  const RICHE = await pf.evaluate(() => CSS.supports('appearance', 'base-select'));
  const choix = (id) => pf.evaluate((x) => { const s = document.querySelector('#' + x + ' select'), l = document.querySelector('#' + x + ' .tse-dd-liste');
    return { v: s.value, ouvert: s.matches(':open') || !!l?.matches(':popover-open'), focus: document.activeElement === s, inactif: s.disabled,
             anneau: getComputedStyle(s).boxShadow }; }, id);
  const visibles = () => pf.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
    .filter((c) => c.style.display !== 'none').map((c) => c.dataset.tseLogin).filter(Boolean).sort());

  /* a1) LA FORME. Mutants — l'espace texte entre compteur et nom ôté ; le
     drapeau laissé aux lecteurs d'écran. */
  const forme = await pf.evaluate(() => {
    const cat = document.querySelector('#tse-cat-dd select'), lang = document.querySelector('#tse-lang-dd select');
    return {
      balises: [cat.className, lang.className],
      apparence: getComputedStyle(cat).appearance,
      noms: [cat.getAttribute('aria-label'), lang.getAttribute('aria-label')],
      bouton: !!cat.querySelector(':scope > button > selectedcontent') && !!lang.querySelector(':scope > button > selectedcontent'),
      surface: [cat, lang].map((s) => s.parentElement.querySelector(':scope > .tse-dd-bouton')?.innerText.trim() ?? null),
      cats: [...cat.options].map((o) => o.text),
      langues: [...lang.options].map((o) => o.text),
      drapeaux: [...lang.querySelectorAll('option .tse-flag')].map((f) => f.getAttribute('aria-hidden')),
      flechesNavigateur: getComputedStyle(cat, '::picker-icon').display,
    };
  });
  ok('a) les deux filtres sont des <select> personnalisés, nommés, leur bouton recopie le choix',
     JSON.stringify(forme.balises) === '["tse-dd-btn","tse-dd-btn"]' && forme.apparence === (RICHE ? 'base-select' : 'none')
     && forme.noms[0] === 'Filtrer les chaînes suivies par catégorie' && forme.noms[1] === 'Filtrer les chaînes suivies par langue'
     && (RICHE ? forme.bouton && forme.flechesNavigateur === 'none'
               : !forme.bouton && forme.surface[0] === 'Toutes les catégories' && forme.surface[1] !== null), JSON.stringify(forme));
  /* L'ASPECT D'AVANT, MESURÉ CONTRE LA 4.33.0.13 : des lignes de 24 px — la
     taille de cible minimale —, la liste à 4 px sous la boîte, large de la
     boîte et de son cadre. Mutants — la hauteur d'option du navigateur
     gardée (36 px) ; la boîte de la liste comptée cadre compris. */
  await pf.click('#tse-cat-dd select');
  await wait(pf, 300);
  const liste = await pf.evaluate(() => {
    const s = document.querySelector('#tse-cat-dd select');
    const b = s.getBoundingClientRect(), l = document.querySelector('#tse-cat-dd .tse-dd-liste');
    const o = [...(l ? l.children : s.options)].map((x) => x.getBoundingClientRect());
    // Une ligne de texte nue, dans la police des options : ce que le moteur donne à « normal ».
    const nue = document.body.appendChild(document.createElement('div')), so = getComputedStyle(l ? l.children[0] : s.options[0]);
    nue.style.cssText = `position:absolute;font:${so.fontWeight} ${so.fontSize}/${so.lineHeight} ${so.fontFamily}`;
    nue.textContent = 'Discussions';
    const ligne = nue.getBoundingClientRect().height;
    nue.remove();
    return { ouvert: s.matches(':open') || !!l?.matches(':popover-open'), hauteurs: o.map((r) => Math.round(r.height)), ligne: Math.round(ligne),
             ecart: Math.round(o[0].top - b.bottom), gauche: Math.round(o[0].left - b.left), largeur: Math.round(o[0].width), boite: Math.round(b.width) };
  });
  await pf.keyboard.press('Escape');
  await wait(pf, 200);
  /* Une ligne, c'est son texte et douze pixels de marges : 24 px sous Chromium,
     26 sous Firefox, qui arrondit au-dessus la ligne de la même police. */
  ok('a) …la liste a l\'aspect d\'avant : des lignes de 24 px au moins — le texte et ses marges, rien de plus —, à 4 px sous la boîte, aussi large qu\'elle',
     liste.ouvert && liste.hauteurs.every((h) => h === (RICHE ? 24 : 12 + liste.ligne) && h >= 24) && liste.ecart === 9 && liste.gauche === 5 && liste.largeur === liste.boite,
     JSON.stringify(liste));
  ok('a) …le texte de chaque option se lit seul — « 2 | Français » —, et le drapeau est tu',
     JSON.stringify(forme.cats) === '["Toutes les catégories","2 | Discussions","1 | Minecraft"]'
     && JSON.stringify(forme.langues) === '["Toutes les langues","2 | Français","1 | English"]'
     && forme.drapeaux.length === 3 && forme.drapeaux.every((x) => x === 'true'), JSON.stringify(forme));

  /* a2) LE CLAVIER, ce qui manquait : Entrée ouvre, la flèche descend, Entrée
     choisit — et le filtre s'applique. Le focus reste sur le filtre, et se
     voit. Mutant — le liseré du focus ôté. */
  await pf.focus('#tse-cat-dd select');
  await pf.keyboard.press('Enter');
  await wait(pf, 200);
  const ouvertClavier = await choix('tse-cat-dd');
  await pf.keyboard.press('ArrowDown');
  await pf.keyboard.press('Enter');
  await attendre(pf, () => document.querySelector('.side-nav-card[data-tse-login="marbek"]')?.style.display === 'none', 5000);
  await wait(pf, 400);
  const apresClavier = await choix('tse-cat-dd');
  const cartesJc = await visibles();
  ok('a) au clavier : Entrée ouvre la liste, ↓ puis Entrée choisit « Discussions », et le filtre s\'applique',
     ouvertClavier.ouvert === true && apresClavier.v === 'Just Chatting' && apresClavier.ouvert === false
     && JSON.stringify(cartesJc) === '["orvik","tessaly"]', JSON.stringify({ ouvertClavier, apresClavier, cartesJc }));
  ok('a) …le focus est resté sur le filtre, et son liseré violet se voit',
     apresClavier.focus === true && /145, 71, 255/.test(apresClavier.anneau), JSON.stringify(apresClavier));

  /* a3) ÉCHAP referme sans choisir. */
  await pf.keyboard.press('Enter');
  await wait(pf, 200);
  await pf.keyboard.press('ArrowDown');
  await pf.keyboard.press('Escape');
  await wait(pf, 300);
  const apresEchap = await choix('tse-cat-dd');
  ok('a) Échap referme la liste sans rien choisir',
     apresEchap.ouvert === false && apresEchap.v === 'Just Chatting', JSON.stringify(apresEchap));

  /* a4) DÉSACTIVÉ PENDANT QU'IL EST OUVERT, il se ferme. Un <select> garde sa
     liste ouverte, inerte, quand on le désactive ; le produit la ferme. La
     langue ouverte, on choisit « Minecraft » — qui n'a que du français : la
     langue n'a plus de choix, elle se grise. Mutant — la fermeture ôtée. */
  await pf.evaluate(() => { const s = document.querySelector('#tse-cat-dd select'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(pf, 400);
  await pf.click('#tse-lang-dd select');
  await wait(pf, 200);
  const langOuverte = await choix('tse-lang-dd');
  await pf.evaluate(() => { const s = document.querySelector('#tse-cat-dd select'); s.value = 'Minecraft'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(pf, 400);
  const langGrisee = await choix('tse-lang-dd');
  ok('a) une liste ouverte que son filtre perd se referme : la langue, grisée par « Minecraft », n\'est plus ouverte',
     langOuverte.ouvert === true && langGrisee.inactif === true && langGrisee.ouvert === false && langGrisee.v === 'Français',
     JSON.stringify({ langOuverte, langGrisee }));
  await pf.evaluate(() => { const s = document.querySelector('#tse-cat-dd select'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(pf, 400);

  /* a5) LE <select> ORDINAIRE (Firefox) A L'ASPECT DU PERSONNALISÉ, SA LISTE
     COMPRISE (4.33.0.15). Signalé capture à l'appui : sous Firefox, « Toutes
     les cat » et « Toutes les lan » à parts égales, la flèche du système —
     « on doit retrouver la même disposition, avec le globe » —, puis : « les
     langues, en cliquant, on n'a pas les drapeaux ». La 4.33.0.14 l'éprouvait
     en ôtant base-select d'une page déjà construite pour lui : le bouton de
     Chrome y restait, et la voie de Firefox ne tournait jamais. Ici, elle
     tourne : des pages où le navigateur ne connaît pas base-select dès
     l'amorce, face à des pages qui le connaissent, au même décor — en
     sombre, en clair, et le filtre catégorie coupé. Les captures se
     prennent une fois que plus rien n'y bouge : le voile de la barre se
     lève en fondu. */
  const ouvrirFiltres = async (natif, { clair = false, off = null } = {}) => {
    const p = await browser.newPage();
    p.on('pageerror', erreurDePage);
    await p.addInitScript((natif) => {
      try { localStorage.setItem('tse:roue', 'vu'); } catch { /* stockage refusé */ }
      if (!natif) return;
      const vrai = CSS.supports.bind(CSS);
      CSS.supports = (...a) => ((a.length === 2 ? a[0] === 'appearance' && /base-select/.test(a[1])
        : /appearance\s*:\s*base-select/.test(a[0])) ? false : vrai(...a));
    }, natif);
    await p.goto(URL_PAGE);
    await p.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
    if (off) await p.evaluate((k) => window.tse.options.poser(k, false), off);
    if (clair) {
      await p.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'light'));
      await attendre(p, () => document.documentElement.getAttribute('data-tse-theme') === 'light', 5_000);
    }
    await peuplerFiltres(p);
    await attendre(p, () => document.querySelectorAll('#tse-cat-dd option').length === 3
      && document.querySelectorAll('#tse-lang-dd option').length === 3, 12_000);
    await attendre(p, () => document.getAnimations().every((a) => a.playState !== 'running'), 10_000);
    return p;
  };
  const paire = async (opts) => [await ouvrirFiltres(false, opts), await ouvrirFiltres(true, opts)];
  // La boîte d'un filtre et ce qui pend dessous : sa liste, ouverte.
  const zone = (p, id) => p.evaluate((id) => {
    const b = document.querySelector('#' + id + ' select').getBoundingClientRect();
    const x = Math.max(0, b.left - 90);
    return { x, y: b.top - 3, width: Math.min(innerWidth - x, b.width + 100), height: 150 };
  }, id);
  const capture = async (p, clip) => (clip ? await p.screenshot({ clip }) : await (await p.$('.tse-filter-row')).screenshot()).toString('base64');
  const comparer = (p, a, b) => p.evaluate(async ([a, b]) => {
    const pixels = async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
      const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0);
      return { l: im.width, h: im.height, d: ctx.getImageData(0, 0, im.width, im.height).data };
    };
    const [x, y] = [await pixels(a), await pixels(b)];
    if (x.l !== y.l || x.h !== y.h) return { tailles: [x.l, x.h, y.l, y.h] };
    let n = 0, max = 0;
    for (let i = 0; i < x.d.length; i += 4) {
      const e = Math.max(Math.abs(x.d[i] - y.d[i]), Math.abs(x.d[i + 1] - y.d[i + 1]), Math.abs(x.d[i + 2] - y.d[i + 2]), Math.abs(x.d[i + 3] - y.d[i + 3]));
      if (e) { n++; max = Math.max(max, e); }
    }
    return { differents: n, ecartMax: max };
  }, [a, b]);
  const memes = async (pr, pn, clip) => comparer(pn, await capture(pr, clip), await capture(pn, clip));
  const geometrie = (p) => p.evaluate(() => {
    const l = (id) => { const r = document.querySelector('#' + id + ' select').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; };
    return { mode: document.getElementById('tse-filter').dataset.tseSelect, cat: l('tse-cat-dd'), lang: l('tse-lang-dd'),
             apparence: getComputedStyle(document.querySelector('#tse-cat-dd select')).appearance };
  });
  // Ouvrir la liste d'un filtre à la souris, dans les deux pages, puis la fermer.
  const listesOuvertes = async (pr, pn, id) => {
    /* Au moment du clic, côté Firefox : le <select> n'a pas pris le focus,
       et sa liste du système ne s'est pas ouverte — l'enfoncement est
       retenu. Sans quoi elle s'ouvrirait, puis se refermerait dès que la
       nôtre prend le focus : un éclair, que seul ce relevé voit. */
    await pn.evaluate((id) => {
      const s = document.querySelector('#' + id + ' select');
      window.__auClic = null;
      document.addEventListener('click', () => { window.__auClic = { focus: document.activeElement === s, systeme: s.matches(':open') }; },
        { capture: true, once: true });
      /* LE TRAJET DU FOCUS (4.33.0.30). Une fois, sous le Firefox de GitHub,
         à la toute première ouverture, la liste était bonne et le focus
         n'était pas chez elle ; le détail ne disait pas qui l'avait eu. Il
         dit maintenant chaque passage, et chaque reconstruction de la liste,
         à la milliseconde. */
      window.__finTrajet?.abort();
      const fin = window.__finTrajet = new AbortController(), t0 = performance.now(), L = window.__trajet = [];
      const dire = (quoi) => L.push(`+${Math.round(performance.now() - t0)} ${quoi}`);
      const nom = (e) => e?.getAttribute?.('aria-label') ?? e?.localName ?? 'fenêtre';
      for (const type of ['focusin', 'focusout']) document.addEventListener(type, (e) => dire(`${type} ${nom(e.target)}`), { capture: true, signal: fin.signal });
      for (const type of ['focus', 'blur']) window.addEventListener(type, (e) => { if (e.target === window) dire(`${type} fenêtre`); }, { signal: fin.signal });
      const o = new MutationObserver(() => dire('liste remplie'));
      o.observe(document.querySelector('#' + id + ' .tse-dd-liste'), { childList: true });
      fin.signal.addEventListener('abort', () => o.disconnect());
    }, id);
    // Chaque page passe devant, et tient le focus de la fenêtre, avant d'être cliquée : deux pages sont ouvertes.
    for (const p of [pr, pn]) {
      await p.bringToFront();
      await attendre(p, () => document.hasFocus(), 5_000);
      await p.click('#' + id + ' select', { timeout: 5_000 }); await wait(p, 400);
    }
    const clip = await zone(pn, id);
    const ecart = await memes(pr, pn, clip);
    const lue = await pn.evaluate((id) => {
      const s = document.querySelector('#' + id + ' select'), l = document.querySelector('#' + id + ' .tse-dd-liste');
      return { ouverte: l.matches(':popover-open'), systeme: s.matches(':open'), role: l.getAttribute('role'), nom: l.getAttribute('aria-label'),
               lignes: [...l.children].map((o) => [o.getAttribute('role'), o.getAttribute('aria-label'), o.getAttribute('aria-selected')].join('|')),
               drapeaux: [l.querySelectorAll('.tse-dd-opt .tse-flag svg').length, s.querySelectorAll('option .tse-flag svg').length],
               focus: document.activeElement.getAttribute('aria-label'), auClic: window.__auClic, trajet: window.__trajet };
    }, id);
    // Refermée à la souris : aucune touche ne doit précéder la capture
    // suivante (cf. l'anneau, plus bas).
    for (const p of [pr, pn]) { await p.click('#' + id + ' select', { timeout: 5_000 }); await wait(p, 300); }
    return { ecart, lue };
  };

  /* LA BARRE FERMÉE. Mutants — le bouton de surface absent ; la flèche du
     système gardée ; le texte du <select> laissé visible sous le bouton ;
     l'ancien partage à parts égales ; le bouton qui prend les clics ; le
     bouton dit aux lecteurs d'écran. */
  const [pr, pn] = await paire();
  const [pc, pcn] = await paire({ clair: true });
  const [ps, psn] = await paire({ off: 'filtreCategorie' });
  const [gr, gn] = [await geometrie(pr), await geometrie(pn)];
  const fermees = { sombre: await memes(pr, pn), clair: await memes(pc, pcn), sansCategorie: await memes(ps, psn) };
  /* Le bouton de surface est muet — le <select> dit déjà son choix — et
     les clics le traversent : au milieu de chaque filtre, c'est le <select>
     qu'on touche. Relevé avant tout clic : un bouton qui prendrait les clics
     les retiendrait, et le banc attendrait. Le texte du <select> est tu ;
     ses options se lisent. */
  const surface = await pn.evaluate(() => {
    const dd = (id) => document.getElementById(id);
    const centre = (id) => { const r = dd(id).getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
    const s = document.querySelector('#tse-lang-dd select');
    return { muets: [...document.querySelectorAll('.tse-dd > .tse-dd-bouton')].map((b) => b.getAttribute('aria-hidden')),
             dedans: !!document.querySelector('.tse-dd select button, .tse-dd select selectedcontent'),
             touches: ['tse-cat-dd', 'tse-lang-dd'].map((id) => centre(id) === dd(id).querySelector('select')),
             texteSelect: getComputedStyle(s).color, texteOption: getComputedStyle(s.options[1]).color };
  });
  ok('a) le <select> ordinaire (Firefox) a l\'aspect du personnalisé : la langue à cinquante pixels, le globe, la catégorie sur le reste — au pixel, dans les deux thèmes et la catégorie coupée ; son bouton, muet, que les clics traversent',
     gr.mode === (RICHE ? 'riche' : 'natif') && gn.mode === 'natif' && gn.apparence === 'none' && gn.lang[1] === 50
     && JSON.stringify(gr.cat) === JSON.stringify(gn.cat) && JSON.stringify(gr.lang) === JSON.stringify(gn.lang)
     && Object.values(fermees).every((e) => e.differents === 0)
     && JSON.stringify(surface.muets) === '["true","true"]' && !surface.dedans && surface.touches.every(Boolean)
     && surface.texteSelect === 'rgba(0, 0, 0, 0)' && surface.texteOption !== 'rgba(0, 0, 0, 0)',
     JSON.stringify({ gr, gn, fermees, surface }));

  /* LA LISTE, DRAPEAUX COMPRIS. Ouverte à la souris, celle de chaque filtre
     est celle de Chrome au pixel — sa place, sa largeur, ses lignes, les
     drapeaux, l'option choisie, le cadre de la boîte ouverte —, et pas celle
     du système, qui ne s'ouvre pas même un instant. Elle se lit comme une
     liste d'options, chacune nommée par le texte de son option. Mutants —
     les lignes en texte seul ; la liste du système ouverte aussi ; la liste
     de la langue alignée à gauche ;
     l'anneau du focus ouvert à la souris ; le cadre ouvert plus fort que le
     survol ; des lignes sans nom. */
  const ouvertes = {
    langue: await listesOuvertes(pr, pn, 'tse-lang-dd'),
    categorie: await listesOuvertes(pr, pn, 'tse-cat-dd'),
    langueClair: await listesOuvertes(pc, pcn, 'tse-lang-dd'),
    langueSeule: await listesOuvertes(ps, psn, 'tse-lang-dd'),
  };
  const lueLangue = ouvertes.langue.lue;
  ok('a) …sa liste aussi, drapeaux compris : celle de Chrome au pixel, pour chaque filtre, dans les deux thèmes et la catégorie coupée — et une liste d\'options nommées, pas celle du système',
     Object.values(ouvertes).every((o) => o.ecart.differents === 0 && o.lue.ouverte && !o.lue.systeme
       && o.lue.auClic && !o.lue.auClic.focus && !o.lue.auClic.systeme)
     && lueLangue.role === 'listbox' && lueLangue.nom === 'Filtrer les chaînes suivies par langue'
     && lueLangue.drapeaux[0] === lueLangue.drapeaux[1] && lueLangue.drapeaux[0] >= 3
     && JSON.stringify(lueLangue.lignes) === '["option|Toutes les langues|true","option|2 | Français|false","option|1 | English|false"]'
     && lueLangue.focus === 'Toutes les langues',
     JSON.stringify(ouvertes));
  for (const p of [pc, pcn, ps, psn]) await p.close();

  /* LE <select> RESTE LE CONTRÔLE. Au clavier : Entrée ouvre la liste, le
     focus sur l'option choisie et son anneau ; ↓ puis Entrée choisit
     « Français », le filtre s'applique, la liste se ferme et rend le focus
     au <select>. L'espace l'ouvre, Échap la ferme sans rien changer ; Tab
     aussi. À la souris : un clic l'ouvre, un second la ferme, un clic dehors
     la ferme sans prendre le focus à ce qui l'a reçu, un clic sur une ligne
     choisit. Mutants — la liste ouverte à l'enfoncement ; le focus gardé
     par la liste fermée ; Tab qui laisse la liste ouverte. */
  const lire5 = () => pn.evaluate(() => {
    const s = document.querySelector('#tse-lang-dd select'), l = document.querySelector('#tse-lang-dd .tse-dd-liste'), a = document.activeElement;
    return { valeur: s.value, ouverte: l.matches(':popover-open'),
             focus: a === s ? 'select' : (a.getAttribute('aria-label') ?? a.localName),
             anneau: l.contains(a) && a.matches(':focus-visible') ? getComputedStyle(a).outlineStyle : null,
             visibles: [...document.querySelectorAll('.side-nav-card')].filter((c) => c.style.display !== 'none').map((c) => c.dataset.tseLogin).filter(Boolean).sort().join() };
  });
  const parcours = {};
  await pn.evaluate(() => document.querySelector('#tse-lang-dd select').focus());
  await pn.keyboard.press('Enter'); await wait(pn, 200); parcours.entree = await lire5();
  await pn.keyboard.press('ArrowDown'); await wait(pn, 150); parcours.bas = await lire5();
  await pn.keyboard.press('Enter'); await wait(pn, 600); parcours.choisi = await lire5();
  await pn.keyboard.press(' '); await wait(pn, 200); await pn.keyboard.press('ArrowDown');
  await pn.keyboard.press('Escape'); await wait(pn, 300); parcours.echap = await lire5();
  await pn.keyboard.press('ArrowDown'); await wait(pn, 200); await pn.keyboard.press('Tab'); await wait(pn, 300); parcours.tab = await lire5();
  /* À la souris, sans anneau, comme chez Chrome — sauf quand la boîte
     portait déjà le sien, venue du clavier : on la quitte d'abord. */
  await pn.evaluate(() => document.activeElement?.blur());
  await pn.click('#tse-lang-dd select', { timeout: 5_000 }); await wait(pn, 300); parcours.clic = await lire5();
  await pn.click('#tse-lang-dd select', { timeout: 5_000 }); await wait(pn, 300); parcours.reclic = await lire5();
  await pn.click('#tse-lang-dd select', { timeout: 5_000 }); await wait(pn, 300);
  // Un clic dehors : dans la marge de la barre de filtres, où rien ne se choisit.
  const marge = await pn.evaluate(() => { const r = document.getElementById('tse-filter').getBoundingClientRect(); return [r.left + 2, r.top + 2]; });
  await pn.mouse.click(...marge); await wait(pn, 300);
  parcours.dehors = { ...(await lire5()), actif: await pn.evaluate(() => document.activeElement.localName) };
  await pn.click('#tse-lang-dd select', { timeout: 5_000 }); await wait(pn, 300);
  await pn.click('#tse-lang-dd .tse-dd-liste .tse-dd-opt:nth-child(3)', { timeout: 5_000 }); await wait(pn, 600); parcours.ligne = await lire5();
  const p5 = parcours;
  ok('a) …le <select> reste le contrôle : la liste s\'ouvre et se parcourt au clavier, se ferme à Échap, à Tab, au clic, et rend le focus',
     p5.entree.ouverte && p5.entree.focus === 'Toutes les langues' && p5.entree.anneau === 'solid'
     && p5.bas.focus === '2 | Français'
     && p5.choisi.valeur === 'Français' && !p5.choisi.ouverte && p5.choisi.focus === 'select' && p5.choisi.visibles === 'marbek,orvik'
     && p5.echap.valeur === 'Français' && !p5.echap.ouverte && p5.echap.focus === 'select'
     && !p5.tab.ouverte && p5.tab.focus === 'select' && p5.tab.valeur === 'Français'
     && p5.clic.ouverte && p5.clic.focus === '2 | Français' && p5.clic.anneau !== 'solid'
     && !p5.reclic.ouverte && p5.reclic.focus === 'select'
     && !p5.dehors.ouverte && p5.dehors.actif === 'body'
     && p5.ligne.valeur === 'English' && !p5.ligne.ouverte && p5.ligne.visibles === 'tessaly',
     JSON.stringify(parcours));

  /* LE BOUTON SUIT LE CHOIX. Une langue choisie : son drapeau, recopié de
     l'option, au pixel de Chrome. « Minecraft » choisi pendant que la liste
     des langues est ouverte : la seule langue qui reste se pose d'elle-même
     — sans « change », c'est le recalcul qui la pose, et le bouton suit —,
     le filtre se grise, son bouton aussi, et sa liste se ferme, comme celle
     du système. Mutants — la recopie oubliée au recalcul ; le bouton non
     grisé ; la liste laissée ouverte sur un filtre grisé. */
  for (const p of [pr, pn]) {
    await p.evaluate(() => { const s = document.querySelector('#tse-lang-dd select'); s.value = 'Français'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  }
  await wait(pn, 600);
  // Le même état autour : ni focus — les deux pages n'ont pas eu le même
  // parcours —, ni souris sur une boîte.
  for (const p of [pr, pn]) { await p.evaluate(() => document.activeElement?.blur()); await p.mouse.move(0, 0); }
  await wait(pn, 300);
  const ecartFr = await memes(pr, pn);
  await pn.evaluate(() => { const s = document.querySelector('#tse-lang-dd select'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(pn, 400);
  await pn.click('#tse-lang-dd select', { timeout: 5_000 }); await wait(pn, 300);
  const ouverteAvant = await pn.evaluate(() => document.querySelector('#tse-lang-dd .tse-dd-liste').matches(':popover-open'));
  await pn.evaluate(() => { const s = document.querySelector('#tse-cat-dd select'); s.value = 'Minecraft'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await attendre(pn, () => document.querySelector('#tse-lang-dd select').disabled, 5_000);
  await wait(pn, 400);
  const minecraft = await pn.evaluate(() => {
    const lang = document.querySelector('#tse-lang-dd select'), cur = document.querySelector('#tse-lang-dd .tse-dd-current');
    const choisie = lang.selectedOptions[0];
    return { valeur: lang.value, inactif: lang.disabled, liste: document.querySelector('#tse-lang-dd .tse-dd-liste').matches(':popover-open'),
             recopie: !!choisie && cur.innerHTML === choisie.innerHTML,
             cat: document.querySelector('#tse-cat-dd .tse-dd-current').innerText.trim(),
             grise: getComputedStyle(document.querySelector('#tse-lang-dd .tse-dd-bouton')).opacity };
  });
  ok('a) …son bouton suit le choix : le drapeau choisi au pixel de Chrome ; la langue posée par le recalcul, grisée avec son filtre, sa liste refermée',
     ecartFr.differents === 0 && ouverteAvant
     && minecraft.valeur === 'Français' && minecraft.inactif && !minecraft.liste && minecraft.recopie && minecraft.cat === 'Minecraft' && minecraft.grise === '0.45',
     JSON.stringify({ ecartFr, ouverteAvant, minecraft }));
  await pr.close(); await pn.close();

  /* a6) LE CHOIX RESTE AU MENU QUAND LE MENU NE LE CONNAÎT PAS. « Minecraft »
     choisi dans la liste suivie, on passe en Top Chaînes : la catégorie tient
     — elle dit ce qu'on demande à Twitch —, et la liste des catégories n'est
     pas encore là. Le bouton d'avant affichait le choix quoi qu'il arrive ;
     un <select> n'affiche que ses options : sans elle, il dirait « Toutes
     les catégories » pendant que le filtre tient. Mutant — le choix absent
     du menu oublié. */
  await pf.evaluate(() => { const s = document.querySelector('#tse-cat-dd select'); s.value = 'Minecraft'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await wait(pf, 400);
  await pf.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(pf, 400);
  const garde = await pf.evaluate(() => { const s = document.querySelector('#tse-cat-dd select');
    return { v: s.value, options: [...s.options].map((o) => o.value), affiche: (s.querySelector('selectedcontent') ?? s.parentElement.querySelector(':scope > .tse-dd-bouton .tse-dd-current'))?.textContent ?? null }; });
  ok('a) une catégorie choisie que le menu ne connaît pas encore reste au menu, choisie, et le bouton la montre',
     garde.v === 'Minecraft' && garde.options.includes('Minecraft') && /Minecraft/.test(garde.affiche || ''), JSON.stringify(garde));
  await pf.close();

  /* ══ b) L'ACCUEIL ══════════════════════════════════════════════════════ */
  const pa = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(pa);
  await attendre(pa, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelectorAll('#tse-accueil .tse-acc-liste--top > .tse-acc-place:not(.tse-acc-place--attente)').length >= 10, 15_000);
  await wait(pa, 1200);

  /* b1) « À LA UNE » EST UN CARROUSEL, ET IL LE DIT : une région nommée par
     son titre, des diapositives « N sur 5 » numérotées dans l'ordre du
     carrousel — le ruban tourne, les numéros restent. Rien n'est annoncé à
     la peinture. Mutants — l'ordre du ruban à la place de celui du carrousel ;
     une <article> au lieu d'un <div> pour une diapositive. */
  const lireUne = () => pa.evaluate(() => {
    const cadre = document.querySelector('#tse-accueil .tse-acc-ruban-cadre');
    const titre = document.getElementById(cadre.getAttribute('aria-labelledby'));
    const cartes = [...cadre.querySelectorAll('.tse-acc-ruban > .tse-acc-carte')];
    return { role: cadre.getAttribute('role'), desc: cadre.getAttribute('aria-roledescription'), titre: titre?.textContent ?? null,
             diapos: Object.fromEntries(cartes.map((c) => [c.dataset.tseCle, [c.localName, c.getAttribute('role'),
               c.getAttribute('aria-roledescription'), c.getAttribute('aria-label')].join('|')])),
             annonce: cadre.querySelector(':scope > .tse-acc-annonce[role="status"]')?.textContent ?? null,
             ordreDom: cartes.map((c) => c.dataset.tseCle) };
  });
  const u1 = await lireUne();
  const etiquettes = Object.values(u1.diapos).map((x) => x.split('|')[3]).sort();
  ok('b) « À la une » est une région « carrousel » nommée par son titre ; ses cartes, des diapositives « N sur 5 »',
     u1.role === 'region' && u1.desc === 'carrousel' && u1.titre === 'À la une'
     && Object.values(u1.diapos).every((x) => /^div\|group\|diapositive\|[1-5] sur 5$/.test(x))
     && JSON.stringify(etiquettes) === '["1 sur 5","2 sur 5","3 sur 5","4 sur 5","5 sur 5"]' && u1.annonce === '',
     JSON.stringify(u1));
  /* b2) UNE FLÈCHE, ET L'ANNONCE DIT LA CARTE DU CENTRE : « k sur 5 : Nom ».
     Les numéros n'ont pas bougé avec le ruban. Mutant — l'annonce ôtée. */
  await pa.click('#tse-accueil .tse-acc-ruban-fleche--suiv');
  await attendre(pa, () => !!document.querySelector('#tse-accueil .tse-acc-annonce')?.textContent, 6000);
  await wait(pa, 800);
  const u2 = await lireUne();
  const centre = await pa.evaluate(() => {
    const tete = window.tse.accueil.rapport().une.tete;
    const c = document.querySelector(`#tse-accueil .tse-acc-ruban > [data-tse-cle="${tete}"]`);
    return { tete, label: c?.getAttribute('aria-label'), nom: c?.querySelector('.tse-acc-nom')?.textContent,
             annonces: window.tse.accueil.rapport().une.annonces };
  });
  ok('b) …une flèche : l\'annonce polie dit la diapositive du centre et sa chaîne, une fois',
     !!centre.label && u2.annonce === `${centre.label} : ${centre.nom}` && centre.annonces === 1,
     JSON.stringify({ annonce: u2.annonce, centre }));
  ok('b) …et chaque chaîne a gardé son numéro, le ruban ayant tourné',
     JSON.stringify(Object.entries(u2.diapos).sort()) === JSON.stringify(Object.entries(u1.diapos).sort())
     && JSON.stringify(u2.ordreDom) !== JSON.stringify(u1.ordreDom), JSON.stringify({ avant: u1, apres: u2 }));

  /* b3) REPLIÉES, MAIS TROUVABLES. Les places du Top 15 sous la première
     rangée portent hidden="until-found" et ne prennent aucune place. Une
     recherche dans la page — ici un fragment de texte, la même mécanique que
     Ctrl+F — trouve le nom d'une chaîne repliée : le navigateur envoie
     « beforematch », et le rayon se déplie tout entier. Mutants — la boîte
     repliée laissée dans la grille ; le dépliage à la recherche ôté. */
  const pli = await pa.evaluate(() => {
    const l = document.querySelector('#tse-accueil .tse-acc-liste--top');
    const places = [...l.children];
    const cachees = places.filter((p) => p.getAttribute('hidden') === 'until-found');
    const vu = document.body.innerText;
    const cible = cachees.map((p) => p.querySelector('.tse-acc-nom')?.textContent || '')
      .find((n) => n.length >= 4 && !vu.includes(n)) || null;
    return { n: places.length, cachees: cachees.length, autres: places.filter((p) => p.hasAttribute('hidden') && p.getAttribute('hidden') !== 'until-found').length,
             hauteur: Math.round(l.getBoundingClientRect().height), premiere: Math.round(places[0].getBoundingClientRect().height), cible };
  });
  ok('b) le Top 15 replié : les places sous la première rangée portent hidden="until-found", sans prendre de place',
     pli.cachees >= 5 && pli.autres === 0 && pli.hauteur <= pli.premiere + 2 && !!pli.cible, JSON.stringify(pli));
  if (pli.cible) await pa.goto(pa.url().split('#')[0] + '#:~:text=' + encodeURIComponent(pli.cible));
  await attendre(pa, () => window.tse.accueil.rapport().plisTrouves > 0, 6000);
  await wait(pa, 600);
  const trouve = await pa.evaluate(() => {
    const r = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    const b = r.querySelector('.tse-acc-plus');
    const rp = window.tse.accueil.rapport();
    return { cachees: [...r.querySelectorAll('.tse-acc-liste--top > [hidden]')].length, bouton: b.textContent.trim(),
             etendu: b.getAttribute('aria-expanded'), ouverts: rp.rayons.ouverts, trouves: rp.plisTrouves };
  });
  ok('b) …une recherche trouve une chaîne repliée : le rayon se déplie tout entier, « Afficher moins » au bouton',
     trouve.cachees === 0 && trouve.bouton === 'Afficher moins' && trouve.etendu === 'true'
     && trouve.ouverts.includes('top') && trouve.trouves === 1, JSON.stringify({ cible: pli.cible, trouve }));

  /* b4) CHAQUE TEXTE DE L'ACCUEIL ET DE LA BARRE AU SEUIL, dans les deux
     thèmes, par la mesure commune. Le héros est écarté : son texte est posé
     sur une vidéo, que la mesure ne lit pas. Les rangs du Top se mesurent par
     leur trait. Mutants — l'onglet actif rendu à son dégradé d'avant (3,26:1
     à son sommet) ; « = » rendu au gris faible (3,83:1). */
  await pa.evaluate(() => document.querySelectorAll('#tse-accueil .tse-acc-plus[aria-expanded="false"]').forEach((b) => b.click()));
  await wait(pa, 400);
  const contrastesAccueil = {};
  for (const theme of ['dark', 'light']) {
    await pa.evaluate((x) => document.documentElement.setAttribute('data-a-theme', x), theme);
    await attendre(pa, (x) => document.documentElement.getAttribute('data-tse-theme') === x, 5000, theme);
    await wait(pa, 600);
    contrastesAccueil[theme] = await pa.evaluate(mesurerContrastes, {
      selecteur: '#tse-accueil *, #tse-filter *, #tse-mode-row *, nav .side-nav-card *',
      exclus: [['#tse-accueil-heros', 'posé sur la vidéo du héros']] });
  }
  ok('b) chaque texte de l\'accueil et de la barre tient son seuil, dans les deux thèmes',
     contrastesAccueil.dark.mesures > 100 && contrastesAccueil.light.mesures > 100
     && contrastesAccueil.dark.echecs.length === 0 && contrastesAccueil.light.echecs.length === 0,
     JSON.stringify({ sombre: { n: contrastesAccueil.dark.mesures, echecs: contrastesAccueil.dark.echecs.slice(0, 6), ecartes: contrastesAccueil.dark.ecartes },
                      clair: { n: contrastesAccueil.light.mesures, echecs: contrastesAccueil.light.echecs.slice(0, 6), ecartes: contrastesAccueil.light.ecartes } }));
  await pa.close();
});

scenario('241. 4.33.0.17 — une chaîne illisible ne coûte qu\'elle ; le panneau au clavier et aux lecteurs d\'écran', async () => {
  /* ══ a) UNE RÉPONSE ABÎMÉE ═══════════════════════════════════════════════
     Le banc rejoué sur des réponses déformées au hasard l'a trouvé : un champ
     d'un autre type que le sien — un nombre à la place d'une catégorie ou
     d'un pseudo — levait au milieu du lot, et les chaînes suivantes du même
     lot n'étaient pas lues. Ici, une catégorie, un pseudo et un login sont des
     nombres : les deux premiers valent leur absence, et la chaîne se lit ; le
     login, lui, ne dit plus de qui l'on parle. Et une sixième chaîne LÈVE,
     quoi qu'on fasse — le défaut qu'on ne connaît pas encore — : elle ne coûte
     qu'elle, et le journal la nomme. Mutants — la garde d'une chaîne ôtée ;
     celle du login ; le journal muet. */
  const p = await fresh();
  await p.evaluate(() => {
    const t = new Date(Date.now() - 1800_000).toISOString();
    const f = (viewers, plus) => ({ createdAt: t, viewers, game: 'Minecraft', tags: ['Français'], ...plus });
    window.__fx = { orvik: f(900, { id: 'id-orvik' }), tessaly: f(500, { id: 'id-tessaly', game: 42 }),
                    marbek: f(300, { id: 'id-marbek', name: 42 }), korbek: f(200, { id: 'id-korbek', login: 42 }),
                    dorval: f(150, { id: 'id-dorval', createdAt: { toString() { throw new Error('panne 241'); } } }),
                    solvane: f(100, { id: 'id-solvane' }) };
    for (const [l, v] of [['orvik', '900'], ['tessaly', '500'], ['marbek', '300'], ['korbek', '200'], ['dorval', '150'], ['solvane', '100']]) window.__addCard(l, 'Minecraft', v);
  });
  await attendre(p, () => document.querySelectorAll('.tse-uptime').length >= 4, 12_000);
  await wait(p, 600);
  const lot = await p.evaluate(() => ({
    durees: [...document.querySelectorAll('.side-nav-card')].filter((c) => c.querySelector('.tse-uptime')?.textContent).map((c) => c.dataset.tseLogin).sort(),
    visibles: [...document.querySelectorAll('.side-nav-card')].filter((c) => c.style.display !== 'none').map((c) => c.dataset.tseLogin).filter(Boolean).sort(),
    journal: window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'gql' && e.message === 'chaîne illisible').map((e) => ({ detail: e.detail, n: e.n })),
  }));
  ok('a) quatre chaînes abîmées sur six : seules celles dont le login ou la lecture échoue restent sans durée, et aucune n\'est masquée',
     JSON.stringify(lot.durees) === '["marbek","orvik","solvane","tessaly"]'
     && JSON.stringify(lot.visibles) === '["dorval","korbek","marbek","orvik","solvane","tessaly"]', JSON.stringify(lot));
  ok('a) …et le journal nomme celle qui a levé, et ce qu\'elle a dit',
     lot.journal.length === 1 && lot.journal[0].detail === 'dorval : panne 241', JSON.stringify(lot.journal));
  await p.close();

  /* UNE SESSION DONT UN MEMBRE EST ILLISIBLE. Même famille, l'autre lecture :
     un participant au pseudo ou au login d'un autre type, et aucune session du
     lot n'était écrite — ni groupe, ni compteur combiné, pour personne. Il ne
     coûte que lui. Mutants — le login lu sans garde ; le pseudo de même. */
  const pg = await fresh();
  await pg.evaluate(() => {
    const t = new Date(Date.now() - 1800_000).toISOString();
    const f = (id, viewers) => ({ id, createdAt: t, viewers, game: 'Minecraft', tags: [] });
    window.__fx = { orvik: f('24101', 900), solvane: f('24102', 100) };
    const guests = [{ id: '24103', login: 42, viewers: 10, combined: 4100 }, { id: '24101', login: 'orvik', viewers: 900, combined: 4100 },
                    { id: '24104', login: 'marbek', nom: 42, viewers: 10, combined: 4100 }, { id: '24102', login: 'solvane', viewers: 100, combined: 4100 }];
    window.__gs = { 24101: { hostId: '24101', hostLogin: 'orvik', guests }, 24102: { hostId: '24101', hostLogin: 'orvik', guests } };
    window.__addCard('orvik', 'Minecraft', '900'); window.__addCard('solvane', 'Minecraft', '100');
  });
  const lireSession = () => pg.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
    .map((c) => ({ login: c.dataset.tseLogin, cle: c.dataset.tseCostreamKey ?? null, total: c.dataset.tseViewers ?? null })));
  await attendre(pg, () => [...document.querySelectorAll('.side-nav-card')].filter((c) => c.dataset.tseCostreamKey).length === 2, 12_000);
  const session = await lireSession();
  ok('a) deux participants illisibles dans un co-stream : les deux chaînes lisibles sont groupées, au compteur combiné',
     session.length === 2 && /^gs:/.test(session[0].cle || '') && session[0].cle === session[1].cle
     && session.every((c) => c.total === '4100'), JSON.stringify(session));
  await pg.close();

  /* ══ b) LE PANNEAU AU CLAVIER ET À L'OREILLE ═════════════════════════════
     Quinze entrées de rail précédaient la vue : un lien d'évitement les saute,
     et ne se voit qu'au clavier. Le rail porte son nom dans la langue du
     panneau ; un message — « Chargement… », un échec — paraît dans une région
     vivante qui était là avant lui ; le champ du rapport a un nom, quand il
     n'avait qu'une description. En allemand : un nom laissé en dur se verrait.
     Mutants — le lien ôté ; la vue sans focus possible ; le nom du rail écrit
     dans le HTML ; la région vivante ôtée ; le champ sans nom. */
  const pb = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  pb.on('pageerror', erreurDePage);
  const fiche = JSON.parse(readFileSync(join(RACINE, '_locales', 'de', 'messages.json'), 'utf8'));
  await pb.addInitScript((table) => {
    window.chrome = {
      i18n: { getMessage: (k) => (table[k] ? table[k].message : ''), getUILanguage: () => 'de' },
      tabs: { query: async () => [] },
      runtime: { sendMessage: async () => ({ ok: false, erreur: 'absent' }), getManifest: () => ({ version: '0.0.0', action: {}, permissions: [] }) },
    };
  }, fiche);
  await pb.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(pb, () => document.querySelectorAll('.rail-item').length > 10, 5000);
  const lien = () => pb.evaluate(() => {
    const a = document.querySelector('.evitement'), r = a.getBoundingClientRect();
    return { texte: a.textContent, focus: document.activeElement === a, visible: r.top >= 0 && r.bottom <= innerHeight };
  });
  const avant = await lien();
  await pb.keyboard.press('Tab');
  await wait(pb, 200);
  const auFocus = await lien();
  await pb.keyboard.press('Enter');
  await wait(pb, 200);
  const arrivee = await pb.evaluate(() => document.activeElement.id);
  ok('b) le premier arrêt du clavier est « aller au contenu », qui ne se voit qu\'alors, et mène à la vue',
     !avant.visible && !avant.focus && auFocus.focus && auFocus.visible
     && auFocus.texte === fiche.panelSkip.message && arrivee === 'vue', JSON.stringify({ avant, auFocus, arrivee }));
  await pb.click('.rail-item[data-id="roster"]');
  await attendre(pb, () => !document.getElementById('message').hidden && !!document.getElementById('message-texte').textContent, 12_000);
  const oreille = await pb.evaluate(() => {
    const z = document.getElementById('rapport-zone'), m = document.getElementById('message');
    const lire = (attr) => (z.getAttribute(attr) || '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
    return { langue: document.documentElement.lang, rail: document.getElementById('rail').getAttribute('aria-label'),
             region: m.parentElement.getAttribute('role'), message: m.innerText.trim().length > 0,
             nom: lire('aria-labelledby'), description: lire('aria-describedby') };
  });
  ok('b) …le rail est nommé dans la langue du panneau, un message arrive dans une région vivante, et le champ du rapport a un nom',
     oreille.langue === 'de' && oreille.rail === fiche.panelSections.message && oreille.region === 'status' && oreille.message
     && oreille.nom === fiche.reportTitle.message && oreille.description === fiche.reportDesc.message, JSON.stringify(oreille));
  await pb.close();

  /* ══ c) UN MODULE QUI TOMBE AU DÉMARRAGE ═════════════════════════════════
     Les modules démarraient à la file : le zapping en panne, et l'observateur
     de la barre, qui venait après lui, ne démarrait pas. On fait échouer le
     minuteur du zapping, le premier de son délai. Mutants — le démarrage à la
     file ; l'exception tue, qui ne sort ni au journal ni à la console. */
  const pc = await browser.newPage();
  const sorties = [];
  pc.on('pageerror', (e) => sorties.push(e.message));
  await pc.addInitScript(() => {
    try { localStorage.setItem('tse:roue', 'vu'); } catch { /* stockage refusé */ }
    const vrai = window.setInterval;
    window.setInterval = (fn, ms, ...a) => {
      if (/placer/.test(String(fn)) || (ms === 2000 && !window.__tombe)) { window.__tombe = true; throw new Error('panne 241'); }
      return vrai(fn, ms, ...a);
    };
  });
  await pc.goto(URL_PAGE);
  await pc.evaluate(() => {
    window.__fx = { orvik: { id: 'id-orvik', createdAt: new Date(Date.now() - 1800_000).toISOString(), viewers: 900, game: 'Minecraft', tags: [] } };
    window.__addCard('orvik', 'Minecraft', '900');
  });
  await attendre(pc, () => !!document.querySelector('.tse-uptime')?.textContent, 12_000);
  const panne = await pc.evaluate(() => ({ tombe: !!window.__tombe, duree: document.querySelector('.tse-uptime')?.textContent || null,
    journal: window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'interne').map((e) => e.message) }));
  ok('c) un module qui tombe au démarrage n\'arrête que lui : la barre vit, et la panne sort au journal et à la console',
     panne.tombe && !!panne.duree && JSON.stringify(panne.journal) === '["zapping : panne 241"]'
     && JSON.stringify(sorties) === '["panne 241"]', JSON.stringify({ panne, sorties }));
  await pc.close();

  /* ══ d) CE QUI N'EST PAS MESURÉ NE SE DIT PAS « 0 » ══════════════════════
     Firefox n'a pas « longtask », et l'observer n'y lève rien : le rapport de
     la salle annonçait « page 0 · 0 ms ». Trouvé par la première passe du banc
     sous Firefox ; ici, un navigateur qui ne connaît pas ce type, et qui
     l'ignore en silence comme lui. Mutant — l'observation tentée sans
     demander. */
  const pd = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
    const observer = PerformanceObserver.prototype.observe, connus = PerformanceObserver.supportedEntryTypes;
    Object.defineProperty(PerformanceObserver, 'supportedEntryTypes', { get: () => connus.filter((t) => t !== 'longtask') });
    PerformanceObserver.prototype.observe = function (o) { if (o?.type !== 'longtask') observer.call(this, o); };
  });
  await pd.setViewportSize({ width: 1920, height: 1080 });
  await pd.evaluate(() => window.tse.salle.ouvrir('xray', 'lima'));
  await wait(pd, 1200);
  const taches = await pd.evaluate(() => window.tse.salle.rapport().charge?.tachesLongues);
  ok('d) les tâches longues, là où le navigateur ne les dit pas : « non mesurées », et non « 0 »',
     taches === 'non mesurées par ce navigateur', JSON.stringify(taches));

  /* ══ e) ÉCHAP PENDANT L'ENTRÉE EN PLEIN ÉCRAN ════════════════════════════
     Firefox tient la promesse avant d'annoncer l'entrée (16 à 43 ms, mesuré).
     Un Échap tombé entre les deux : les deux annonces arrivent après la
     sortie, et le zapping restait ouvert, dans la fenêtre — vu une fois sur
     GitHub, machine chargée (231). Rejoué ici à coup sûr : la promesse tenue,
     puis deux annonces, et plus rien en plein écran. Mutant — l'entrée
     attendue de l'évènement seul. */
  const course = await pd.evaluate(async () => {
    window.tse.salle.fermer();
    Element.prototype.requestFullscreen = function () {
      setTimeout(() => { for (let i = 0; i < 2; i++) document.dispatchEvent(new Event('fullscreenchange')); }, 40);
      return Promise.resolve();
    };
    window.tse.zapping.ouvrir();
    const ouvert = !!document.getElementById('tse-zap');
    await new Promise((r) => { setTimeout(r, 400); });
    return { ouvert, apres: !!document.getElementById('tse-zap'), fermetures: window.tse.zapping.rapport().fermetures };
  });
  ok('e) Échap pendant l\'entrée en plein écran ferme le zapping, comme après', course.ouvert && !course.apres
     && JSON.stringify(course.fermetures) === '{"plein-ecran":1}', JSON.stringify(course));
  await pd.close();
});
