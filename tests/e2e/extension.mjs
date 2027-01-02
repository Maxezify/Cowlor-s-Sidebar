// L'extension telle qu'elle part : le paquet sans commentaires, l'arrière-plan,
// le chargement par le navigateur, la défense en profondeur. Et la taille du
// banc, que les README annoncent.
import { readFileSync, writeFileSync, rmSync, mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tokenizer, Parser } from 'acorn';
import { chromium } from 'playwright';
import { scenario, ok, wait, attendre, compte, erreurDePage, taillesFausses, RACINE, SUPPORT, OUTILS } from '../support/banc.mjs';
import { browser, MOTEUR, SANS_RESEAU } from '../support/navigateur.mjs';
import { URL_PAGE, PIXEL, fresh, freshTwitch, hoverCard, ecouterFond, listeErreurs } from '../support/pages.mjs';
import { degraisser, degraisserJs, memeCode, compterCommentaires, sansCommentairesCss } from '../outils/degraisser.mjs';

// ═════════ 66. Le dégraissage du code livré ═════════
scenario('66. Paquet — retirer les commentaires sans toucher au programme', async () => {
  /* Le paquet part sans ses commentaires depuis la 3.59 : 687 Ko deviennent
     391. Le gain est réel, et le risque aussi — un découpage naïf casserait le
     fichier en silence, et il n'y a pas de « silence » plus complet qu'une
     extension qui ne démarre plus chez l'utilisateur.

     Deux garde-fous, et ils ne prouvent PAS la même chose.

     Le premier est le flux de JETONS, vérifié à chaque assemblage : si les
     deux textes rendent les mêmes jetons dans le même ordre, rien d'autre
     qu'un commentaire n'est parti. C'est nécessaire, et ce n'est pas
     suffisant : l'insertion automatique de points-virgules ne se voit PAS
     dans le flux de jetons. « return /* saut de ligne *\/ 5 » et « return 5 »
     ont exactement les mêmes jetons et ne rendent pas la même chose — le
     premier rend undefined. C'est pourquoi un bloc multiligne est remplacé
     par un saut de ligne au lieu d'être supprimé.

     Le second garde-fou est donc l'EXÉCUTION : on fait tourner des extraits
     choisis pour leurs pièges, avant et après, et on compare ce qu'ils
     rendent. */

  const rend = (src) => { try { return JSON.stringify(Function(src)()); }
                          catch (e) { return 'ERREUR: ' + e.message; } };

  const PIEGES = [
    ['l\'ASI d\'un return coupé par un bloc multiligne',
     'return /*\n*/ 5;'],
    /* Le saut de ligne qui SUIT un commentaire de ligne ne lui appartient pas,
       et c'est tout sauf un détail : l'emporter avec lui recolle « return » et
       ce qui vient après, donc rend 5 là où le programme rendait undefined.
       Deux jetons identiques, deux résultats différents — ce piège-là est le
       seul qui distingue un découpage juste d'un découpage qui mord. */
    ['le saut de ligne après un commentaire de ligne ne part pas avec lui',
     'return // fin\n5;'],
    ['deux jetons séparés par le seul commentaire ne se recollent pas',
     'const x = 1; return typeof/* c */x;'],
    ['un « // » dans une chaîne n\'est pas un commentaire',
     'return "https://gql.twitch.tv/gql";'],
    ['un début de bloc dans une chaîne non plus',
     'return "a /* b */ c";'],
    ['ni dans un littéral de gabarit',
     'const x = 1; return `v=${x} // pas un commentaire`;'],
    ['une expression régulière qui contient des barres obliques',
     'return "https://x/y".replace(/\\/\\//, "@").length;'],
    ['un commentaire de ligne en fin de fichier, sans saut final',
     'const a = 1; return a; // fin'],
  ];
  const faux = [];
  for (const [nom, src] of PIEGES) {
    const avant = rend(src), apres = rend(degraisser(src));
    if (avant !== apres) faux.push(`${nom} : ${avant} → ${apres}`);
  }
  ok('les pièges du découpage rendent la même chose avant et après',
     faux.length === 0, faux.join(' | '));

  /* Un dégraisseur qui ne ferait RIEN passerait tout ce qui précède. On mesure
     donc qu'il enlève vraiment quelque chose, et sur les vrais fichiers. */
  const mesures = ['content.js', 'cadres.js', 'adblock.js'].map((f) => {
    const src = readFileSync(join(RACINE, f), 'utf8');
    const out = degraisser(src);
    return { f, souci: memeCode(src, out),
             avant: Buffer.byteLength(src), apres: Buffer.byteLength(out) };
  });
  const abimes = mesures.filter(m => m.souci);
  ok('content.js, cadres.js et adblock.js gardent leur flux de jetons exact',
     abimes.length === 0, abimes.map(m => `${m.f} : ${m.souci}`).join(' | '));
  const gain = 1 - mesures.reduce((n, m) => n + m.apres, 0)
                 / mesures.reduce((n, m) => n + m.avant, 0);
  ok(`et le paquet perd au moins un tiers de son poids (${(gain * 100).toFixed(0)} %)`,
     gain > 0.33, mesures.map(m => `${m.f} ${m.avant}→${m.apres}`).join(' | '));

  /* La notice MIT du code tiers doit survivre : la licence l'exige de toute
     copie, et un dégraisseur zélé en ferait une infraction sans rien casser
     de visible. */
  const adbNu = degraisser(readFileSync(join(RACINE, 'adblock.js'), 'utf8'));
  ok('la notice MIT du module anti-pub survit au dégraissage',
     /Licence : MIT/.test(adbNu)
     && /Copyright \(c\) 2020-present TwitchAdSolutions/.test(adbNu));

  /* …et le reste doit bien être parti, sinon « conserver les mentions
     légales » deviendrait « ne rien enlever ». La mesure est exacte : après
     dégraissage, il ne doit rester QUE les notices, ni plus ni moins.
     content.js garde les deux crédits OpenMoji, dont la licence CC BY-SA
     exige l'attribution, et adblock.js les deux qui portent la notice MIT
     d'amont. cadres.js n'en porte aucune (4.25.0.9) : tous ses commentaires
     partent — ce qui n'est vrai que s'il en avait, d'où le plancher. */
  const restants = ['content.js', 'cadres.js', 'adblock.js'].map((f) => {
    const src = readFileSync(join(RACINE, f), 'utf8');
    const a = compterCommentaires(src);
    const b = compterCommentaires(degraisser(src));
    return { f, avant: a.total, legaux: a.legaux, apres: b.total };
  });
  const SANS_NOTICE = ['cadres.js'];
  const boiteuses = restants.filter(r => r.apres !== r.legaux
                                      || (r.legaux === 0) !== SANS_NOTICE.includes(r.f)
                                      || r.avant < r.legaux + 100);
  ok('après dégraissage il ne reste QUE les notices, dans les trois fichiers',
     boiteuses.length === 0,
     restants.map(r => `${r.f} ${r.avant}→${r.apres} (légaux ${r.legaux})`).join(' | '));

  /* ── Le CSS, qui n'est pas du JavaScript ────────────────────────────────
     La feuille de style vit dans un littéral de gabarit : pour acorn, c'est
     une chaîne, et ses 77 commentaires ne sont pas des commentaires JS. Un
     second passage les retire, et il a ses propres pièges — un « /* » dans
     une chaîne CSS n'ouvre rien, et un commentaire collé à un jeton des deux
     côtés ne peut pas être retiré sans changer la règle. */
  const PIEGES_CSS = [
    ['un commentaire ordinaire part',
     '.a { color: red; /* rouge */ }', '.a { color: red;  }'],
    ['une séquence /* dans une chaîne CSS n\'ouvre pas de commentaire',
     '.a::after { content: "/* pas un commentaire */"; }',
     '.a::after { content: "/* pas un commentaire */"; }'],
    ['ni dans une chaîne à apostrophes',
     '.a::after { content: \'/*\'; color: red; }',
     '.a::after { content: \'/*\'; color: red; }'],
    ['un commentaire collé des deux côtés est CONSERVÉ, faute de pouvoir le retirer',
     '.a/*x*/.b { color: red; }', '.a/*x*/.b { color: red; }'],
    ['mais une espace d\'un seul côté suffit à le retirer',
     '.a /*x*/.b { color: red; }', '.a .b { color: red; }'],
    ['un commentaire non fermé ne fait rien perdre',
     '.a { color: red; /* ouvert', '.a { color: red; /* ouvert'],
  ];
  const fauxCss = [];
  for (const [nom, entree, attendu] of PIEGES_CSS) {
    const rendu = sansCommentairesCss(entree);
    if (rendu !== attendu) fauxCss.push(`${nom} : « ${rendu} »`);
  }
  ok('les pièges du CSS sont traités comme du CSS, pas comme du texte',
     fauxCss.length === 0, fauxCss.join(' | '));

  const cssAvant = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const gainCss = Buffer.byteLength(degraisserJs(cssAvant))
                - Buffer.byteLength(degraisser(cssAvant));
  ok(`le passage CSS retire à lui seul plus de 20 Ko (${(gainCss / 1024).toFixed(0)} Ko)`,
     gainCss > 20 * 1024, String(gainCss));

  /* LA preuve, et elle ne se fait pas dans Node : c'est le navigateur qui lit
     ce CSS, donc c'est LUI qu'on interroge. On prend la feuille que
     l'extension a réellement injectée — interpolations résolues comprises —,
     on la dégraisse, et on demande à Chromium de parser les deux. S'il rend
     les mêmes règles, dans le même ordre, avec les mêmes déclarations, les
     deux feuilles sont la même feuille.

     Les règles sont comparées après un retrait de commentaires des DEUX
     côtés, et il a fallu une première écriture rouge pour comprendre
     pourquoi. Chromium NORMALISE ce qu'il ressert — « #fff » devient
     « rgb(255, 255, 255) », les raccourcis sont éclatés — SAUF les valeurs qui
     contiennent un `var()` : celles-là, il les rend telles qu'on les a
     écrites, commentaire au milieu compris. La règle 58 en porte un dans son
     `background`, et deux textes bruts ne pouvaient donc pas être égaux.

     Normaliser des deux côtés n'affaiblit pas le contrôle : là où Chromium
     normalise, il a déjà retiré les commentaires pour nous, et tout écart de
     sélecteur, de valeur ou de nombre de règles reste visible. Le seul cas
     vraiment dangereux — un commentaire retiré ENTRE deux jetons d'une valeur,
     « foo/*x*\/bar » devenant « foobar » au lieu de « foo bar » — tombe
     précisément là où Chromium normalise, donc il est vu. */
  const pageCss = await browser.newPage();
  pageCss.on('pageerror', erreurDePage);
  await pageCss.goto(URL_PAGE);
  await attendre(pageCss, () => !!document.getElementById('tse-css'));
  const feuille = await pageCss.evaluate(() => document.getElementById('tse-css').textContent);
  const [avantR, apresR] = await pageCss.evaluate(({ avant, apres }) => {
    // `media="not all"` : les deux sondes sont analysées sans rien peindre.
    const regles = (texte) => {
      const s = document.createElement('style');
      s.media = 'not all';
      s.textContent = texte;
      document.head.appendChild(s);
      const out = [...s.sheet.cssRules].map(r => r.cssText);
      s.remove();
      return out;
    };
    return [regles(avant), regles(apres)];
  }, { avant: feuille, apres: sansCommentairesCss(feuille) });
  await pageCss.close();

  let ecart = avantR.length !== apresR.length
    ? `${avantR.length} règles avant, ${apresR.length} après` : null;
  for (let i = 0; !ecart && i < avantR.length; i++) {
    const a = sansCommentairesCss(avantR[i]), b = sansCommentairesCss(apresR[i]);
    if (a !== b) ecart = `règle ${i} : « ${a.slice(0, 90)} » → « ${b.slice(0, 90)} »`;
  }
  ok(`Chromium rend les MÊMES règles avant et après (${avantR.length} règles)`,
     avantR.length > 0 && !ecart, ecart ?? '');
  /* Et la feuille dégraissée n'en porte plus aucun. Le contrôle ci-dessus
     normalise les deux côtés : à lui seul, il passerait aussi pour un
     dégraisseur inerte. Celui-ci ferme la porte — et il ne se prononce QUE sur
     la sortie, car l'entrée n'a déjà plus de commentaires quand le banc tourne
     sur le code livré (`npm run test-livre`). Le cas « ne fait rien » est
     couvert deux lignes plus haut, sur le fichier du dépôt, où la mesure vaut
     dans les deux modes. */
  ok('…et la feuille servie au navigateur ne porte plus un seul commentaire CSS',
     !sansCommentairesCss(feuille).includes('/*'),
     `${(sansCommentairesCss(feuille).match(/\/\*/g) || []).length} restants`);
});

// ═════════ 67. L'onglet qu'on ne regarde plus ═════════
scenario('67. Arrière-plan — ce qui s\'arrête, et ce qui repart', async () => {
  /* Soixante-cinq scénarios, et aucun ne parlait de l'onglet caché. C'était le
     trou le plus large du banc : tout le chemin de retour — voile, purge,
     repeuplement — n'avait jamais été joué une seule fois.

     CE QUE CE SCÉNARIO SIMULE, ET CE QU'IL NE SIMULE PAS. Il pose le SIGNAL
     que le navigateur envoie : `document.hidden`, `visibilityState`,
     l'événement `visibilitychange`. C'est ce que l'extension lit, et c'est
     donc sa logique à elle qui est éprouvée. Il ne reproduit PAS le
     ralentissement que Chrome inflige aux minuteurs d'un onglet caché — cela
     ne se simule pas depuis la page. Le dernier cas va plus loin et gèle
     vraiment la page par le protocole DevTools, ce qui est la chose réelle. */

  const cacher = (page, cache) => page.evaluate((c) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => c });
    Object.defineProperty(document, 'visibilityState',
      { configurable: true, get: () => (c ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, cache);

  /* Attendre que le pipeline se taise AVANT de cacher l'onglet. Sans cela le
     test est une course, et il l'a été : un balayage encore programmé, ou un
     lot encore en vol, retombait pendant la mesure et faisait échouer le
     scénario UNE FOIS SUR TROIS — sur du code sain. Un banc intermittent est
     pire qu'un banc absent : il apprend à ignorer ses propres échecs.

     Le silence se constate sur le compteur de requêtes du stub : deux relevés
     consécutifs identiques, et plus rien ne peut retomber. */
  const calme = async (page) => {
    let precedent = -1;
    for (let i = 0; i < 40; i++) {
      const n = await page.evaluate(() => window.__calls.length);
      if (n === precedent) return true;
      precedent = n;
      await wait(page, 250);
    }
    return false;
  };

  /* Combien de fois le relevé « sidebar réduite ? » interroge le document.
     C'est un COMPTEUR, pas un chronomètre : une assertion de coût fondée sur
     le temps serait à la merci de la charge de la machine, et deviendrait le
     genre d'échec qu'on finit par ignorer. */
  const compterReplis = () => {
    const vrai = Document.prototype.querySelector;
    window.__replis = 0;
    Document.prototype.querySelector = function (sel) {
      if (typeof sel === 'string' && sel.includes('side-nav--collapsed')) window.__replis++;
      return vrai.call(this, sel);
    };
    /* Les minuteurs armés, aussi. La porte de scheduleScan et celle de son
       rappel font la même promesse — « pas de balayage en arrière-plan » — et
       la seconde suffit à la tenir : retirer la première ne fait donc tomber
       aucun test de comportement. Ce qu'elle apporte en propre est de ne pas
       ARMER de minuteur du tout, et cela ne se voit qu'ici. */
    const vraiTO = window.setTimeout;
    window.__armes = 0;
    window.setTimeout = function (...args) { window.__armes++; return vraiTO.apply(this, args); };
  };

  const monter = async () => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.addInitScript(compterReplis);
    await page.goto(URL_PAGE);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 3600_000).toISOString();
      window.__fx = {
        alpha: { id: 'a', createdAt: h, viewers: 1000, game: 'Just Chatting', tags: [] },
        beta:  { id: 'b', createdAt: h, viewers: 900,  game: 'Elden Ring',    tags: [] },
      };
      window.__addCard('alpha', 'Just Chatting', '1 k');
      window.__addCard('beta',  'Elden Ring',    '900');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 2);
    return page;
  };

  // ── a) caché : plus de requêtes, plus de décoration ─────────────────────
  const page = await monter();
  ok('le pipeline se tait avant qu\'on cache l\'onglet', await calme(page));
  // Les deux compteurs ont compté le démarrage : sans quoi les zéros attendus
  // plus bas ne diraient rien.
  const temoins = await page.evaluate(() => ({ replis: window.__replis, armes: window.__armes }));

  /* ── LA COURSE, reconstruite exprès ────────────────────────────────────
     Entre la programmation d'un balayage et son départ il s'écoule
     SCAN_DEBOUNCE, et l'onglet peut se cacher dans cet intervalle. Le
     minuteur, lui, est déjà armé : sans porte dans son rappel, il part quand
     même, avec son balayage complet et ses requêtes.

     Ce cas n'a pas été trouvé en lisant le code : c'est le banc qui échouait
     UNE FOIS SUR TROIS sur du code sain, parce qu'il tombait par hasard dans
     cette fenêtre. Trois écritures ont raté sa reconstruction, et les deux
     premières PASSAIENT — la pire façon de rater :

       1. mutation et masquage dans une seule évaluation synchrone. Le rappel
          d'un MutationObserver est une microtâche : il ne tournait qu'APRÈS
          le masquage, prenait sa propre porte, et n'armait donc rien ;
       2. un tour complet cédé entre les deux. Mesuré : l'observateur n'arme
          son minuteur que ~19 ms après la mutation, bien après le tour ;
       3. accrochée à l'armement, mais la carte posée trop tôt — un balayage
          d'une activité précédente l'a décorée avant qu'on ait rien caché.

     Les deux premières ne testaient rien du tout, et la mutation qui retire
     la porte du rappel y a survécu deux rondes complètes.

     CE QUI MARCHE, et pourquoi il n'y a plus d'horloge dans le raisonnement :
     on s'accroche à l'ÉVÉNEMENT « un balayage vient d'être armé » — observable,
     c'est un setTimeout au délai de SCAN_DEBOUNCE — puis on fait TOUT le reste
     dans UNE SEULE microtâche : poser la carte, puis cacher l'onglet. Rien ne
     peut s'intercaler entre les deux, donc aucun balayage ne peut voir la
     carte tant que l'onglet est visible. Le balayage en attente, lui, expirera
     forcément onglet caché. La microtâche plutôt que l'appel direct : se
     glisser au milieu de scheduleScan produirait une réentrance que la
     production ne connaît pas.

     ON NE PEUT PAS ATTENDRE LE SILENCE D'ABORD — mesuré aussi : au repos, le
     banc accéléré arme un balayage toutes les 100 ms (REFRESH_TICK), et le
     plus grand trou observé sur 3 s est de 131 ms. Il n'existe aucun instant
     tranquille où se placer ; c'est bien pour cela qu'il faut s'accrocher à
     l'événement plutôt qu'à une accalmie.

     TROIS TÉMOINS pour un seul fait, parce qu'un fait à un seul témoin dans un
     test asynchrone est une coïncidence en puissance : aucune requête, la
     carte non décorée, et AUCUN relevé du repli — ce dernier étant le plus
     direct, puisque scanSidebar commence par refreshSidebarCollapsed et qu'un
     balayage qui tourne ne peut pas le cacher.

     Le troisième témoin est plus large que les deux autres, et il faut le
     savoir pour lire un échec : retirer la porte de l'OBSERVATEUR le fait
     parler aussi, avec `appels: 0, delta: false`. C'est exact — un observateur
     non gardé sonde le repli en arrière-plan — mais ce n'est pas le défaut que
     cette assertion nomme, et l'assertion dédiée le dit deux lignes plus bas.
     Trois témoins dont un seul parle, ce sont les deux muets qu'il faut lire :
     ils disent qu'aucun balayage n'a tourné.

     Le délai est LU dans le fichier construit. build.mjs donne à SCAN_DEBOUNCE
     une valeur distincte de BATCH_DELAY précisément pour que ces lignes
     puissent nommer leur minuteur au lieu d'en attraper un autre. */
  const DEBOUNCE = Number(/SCAN_DEBOUNCE:\s*([\d_]+)/
    .exec(readFileSync(join(SUPPORT, 'content.test.js'), 'utf8'))[1].replaceAll('_', ''));
  const course = await page.evaluate((debounce) => new Promise((resolve) => {
    const vraiTO = window.setTimeout;          // le compteur posé par compterReplis
    let pris = false;
    window.setTimeout = function (fn, d, ...r) {
      const id = vraiTO.call(this, fn, d, ...r);
      if (d === debounce && !pris) {
        pris = true;
        queueMicrotask(() => {
          window.setTimeout = vraiTO;
          // La carte, PUIS le masquage — sans rien entre les deux.
          window.__fx.delta = { id: 'd', createdAt: new Date(Date.now() - 600_000).toISOString(),
                                viewers: 400, game: 'Art', tags: [] };
          window.__addCard('delta', 'Art', '400');
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          Object.defineProperty(document, 'visibilityState',
            { configurable: true, get: () => 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
          // Les témoins sont remis à zéro APRÈS le masquage : tout ce qu'ils
          // compteront désormais aura eu lieu dans un onglet caché.
          window.__replis = 0;
          const appels0 = window.__calls.length;
          vraiTO(() => resolve({
            arme: true,
            replis: window.__replis,
            appels: window.__calls.length - appels0,
            delta: !!document.querySelector('[data-tse-login="delta"]'),
          }), debounce * 8);                   // très au-delà de l'échéance
        });
      }
      return id;
    };
    vraiTO(() => { window.setTimeout = vraiTO; resolve({ arme: false }); }, 3000);
  }), DEBOUNCE);
  /* LA PRÉCONDITION, et elle vaut assertion à part entière : sans balayage
     armé, il n'y a pas de course, et ce qui suit ne prouve rien. C'est
     exactement le piège dans lequel les deux premières écritures sont
     tombées — en vert. */
  ok(`la course est bien armée : l'onglet se cache pendant qu'un balayage attend (${DEBOUNCE} ms)`,
     course.arme === true, 'aucun balayage n\'a été armé en 3 s');
  ok('un balayage déjà armé ne part pas si l\'onglet se cache avant son échéance',
     course.replis === 0 && course.appels === 0 && course.delta === false,
     JSON.stringify(course));

  const appelsAvant = await page.evaluate(() => window.__calls.length);
  /* Twitch continue de vivre pendant l'absence : une carte apparaît. Avant
     cette version, chaque mutation de ce genre déclenchait un balayage complet
     et son lot de requêtes, dans un onglet que personne ne regarde. */
  await page.evaluate(() => {
    window.__fx.gamma = { id: 'g', createdAt: new Date(Date.now() - 600_000).toISOString(),
                          viewers: 500, game: 'Art', tags: [] };
    window.__addCard('gamma', 'Art', '500');
  });
  await wait(page, 1000);
  const pendant = await page.evaluate(() => ({
    appels: window.__calls.length,
    decoree: !!document.querySelector('[data-tse-login="gamma"]'),
  }));
  ok('onglet caché : aucune requête ne part',
     pendant.appels === appelsAvant, `${appelsAvant} → ${pendant.appels}`);
  ok('onglet caché : la carte apparue n\'est pas traitée',
     pendant.decoree === false, JSON.stringify(pendant));

  /* ── le COÛT, et pas seulement le comportement ──────────────────────────
     Le relevé « sidebar réduite ? » coûte 130 µs sur un DOM de la taille de
     celui de Twitch : un sélecteur de classe sans correspondance oblige le
     moteur à parcourir tout le document. Il se faisait à CHAQUE lot de
     mutations, chat compris.

     Deux portes le bornent désormais, et aucune ne se voit dans un test de
     comportement — c'est pourquoi la première mutation de ce lot n'était
     tombée nulle part. On compte donc les relevés pendant 300 lots de
     mutations HORS sidebar, comme en produit un chat qui défile. */
  const churn = (page) => page.evaluate(async () => {
    const bruit = document.createElement('div');
    document.body.appendChild(bruit);
    window.__replis = 0; window.__armes = 0;
    for (let i = 0; i < 300; i++) {
      const d = document.createElement('div');
      d.innerHTML = '<span>message ' + i + '</span>';
      bruit.appendChild(d);
      if (bruit.childElementCount > 40) bruit.firstElementChild.remove();
      await null;                       // un lot par message, comme un vrai chat
    }
    bruit.remove();
    return { replis: window.__replis, armes: window.__armes };
  });

  const caches = await churn(page);
  ok('onglet caché : le relevé du repli ne tourne pas une seule fois',
     temoins.replis > 0 && caches.replis === 0, `${caches.replis} relevés pour 300 lots, ${temoins.replis} au démarrage`);
  ok('onglet caché : aucun minuteur de balayage n\'est même armé',
     temoins.armes > 0 && caches.armes === 0, `${caches.armes} minuteurs armés pour 300 lots, ${temoins.armes} au démarrage`);

  // ── b) retour COURT : le balayage retenu est rejoué ─────────────────────
  /* L'absence dure moins que REVISIT_RELOAD_MS : pas de voile, pas de purge —
     mais la carte arrivée pendant l'absence doit être rattrapée. C'est
     exactement ce que le drapeau « scan en retard » existe pour garantir. */
  /* On redevient visible ET on lit DANS LA MÊME évaluation : aucun minuteur
     n'a pu s'exécuter entre les deux, donc ce qu'on trouve vient forcément du
     gestionnaire de retour. Sans cette précaution le test ne prouvait rien —
     le réveil périodique (5 s en production, 100 ms dans le banc accéléré)
     finissait par balayer de toute façon, et retirer le rattrapage ne faisait
     tomber aucune assertion. La différence est pourtant réelle : jusqu'à cinq
     secondes de sidebar périmée à chaque retour sur l'onglet. */
  const apresCourt = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState',
      { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    return { gamma: !!document.querySelector('[data-tse-login="gamma"]'),
             delta: !!document.querySelector('[data-tse-login="delta"]'),
             cartes: document.querySelectorAll('[data-tse-login]').length };
  });
  ok('retour court : les deux balayages retenus sont rejoués DANS le gestionnaire',
     apresCourt.gamma && apresCourt.delta && apresCourt.cartes === 4,
     JSON.stringify(apresCourt));

  /* Onglet VISIBLE, et du bruit hors sidebar : le relevé ne doit presque
     jamais tourner. Première écriture de cette assertion, je l'attendais
     « échantillonnée, entre 1 et 30 » — elle rend zéro, et c'est elle qui
     avait tort : 300 lots passent en bien moins d'une seconde, donc le filet
     d'une seconde n'a aucune raison de se déclencher. Sans la porte, ce même
     bruit produisait 300 relevés à 130 µs.

     Le seuil laisse passer le filet au cas où la rafale chevaucherait une
     seconde ; ce test compte un ordre de grandeur, il ne chronomètre pas une
     machine. */
  await calme(page);
  const visible = await churn(page);
  ok('onglet visible : le bruit hors sidebar ne déclenche presque aucun relevé',
     visible.replis <= 5, `${visible.replis} relevés pour 300 lots`);

  /* LE CONTRÔLE POSITIF, et il est indispensable : sans lui, « ne relève
     presque jamais » serait aussi satisfait par une porte qui ne s'ouvre
     jamais — c'est-à-dire par un repli/dépli qu'on ne verrait plus. Une
     mutation DANS la sidebar doit relever tout de suite. */
  const replisSidebar = await page.evaluate(async () => {
    window.__replis = 0;
    const nav = document.getElementById('side-nav');
    const d = document.createElement('div');
    nav.appendChild(d); await null;
    d.remove(); await null;
    return window.__replis;
  });
  ok('…mais une mutation DANS la sidebar le déclenche immédiatement',
     replisSidebar > 0, `${replisSidebar} relevés`);

  // ── c) retour LONG : voile, purge, repeuplement ─────────────────────────
  await cacher(page, true);
  await wait(page, 2200);            // > REVISIT_RELOAD_MS accéléré (1,5 s)
  await cacher(page, false);
  await attendre(page, () =>
    document.querySelectorAll('[data-tse-login][data-tse-viewers]').length === 4, 8000);
  const apresLong = await page.evaluate(() => ({
    cartes: document.querySelectorAll('[data-tse-login][data-tse-viewers]').length,
    uptime: [...document.querySelectorAll('.tse-uptime')].map(e => e.textContent).filter(Boolean).length,
  }));
  ok('retour après une longue absence : les quatre cartes sont repeuplées',
     apresLong.cartes === 4, JSON.stringify(apresLong));
  ok('…durées de stream comprises',
     apresLong.uptime === 4, JSON.stringify(apresLong));
  await page.close();

  // ── d) l'onglet qui NAÎT caché ──────────────────────────────────────────
  /* Cas oublié par l'écriture d'origine : `hiddenSince` valait 0, donc le
     retour ne faisait rien du tout. Une page ouverte dans un onglet
     d'arrière-plan — un lien ouvert en nouvel onglet, une session restaurée —
     n'avait alors aucun chemin de rattrapage. */
  const p2 = await browser.newPage();
  p2.on('pageerror', erreurDePage);
  await p2.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  });
  await p2.goto(URL_PAGE);
  await p2.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { seul: { id: 's', createdAt: h, viewers: 700, game: 'Art', tags: [] } };
    window.__addCard('seul', 'Art', '700');
  });
  await wait(p2, 1200);
  const neCache = await p2.evaluate(() => window.__calls.length);
  // Lecture synchrone, même raison qu'au retour court : c'est le gestionnaire
  // qu'on éprouve, pas la patience du réveil périodique.
  const ne = await p2.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState',
      { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    return { balaye: !!document.querySelector('[data-tse-login="seul"]') };
  });
  /* Le balayage est synchrone, les DONNÉES ne le sont pas : viewers et durée
     viennent d'une réponse réseau. Exiger les deux dans la même évaluation —
     première écriture — revenait à demander au gestionnaire de faire un
     aller-retour GraphQL sans rendre la main. Deux assertions, donc : le
     gestionnaire balaie, puis les données arrivent. */
  ok('un onglet né caché est balayé dès le premier regard',
     ne.balaye, `${JSON.stringify(ne)} — ${neCache} requêtes pendant l'absence`);
  await attendre(p2, () => !!document.querySelector('[data-tse-login="seul"][data-tse-viewers]'), 8000);
  const peuple = await p2.evaluate(() => {
    const c = document.querySelector('[data-tse-login="seul"]');
    return { viewers: c?.dataset.tseViewers ?? null,
             uptime: c?.querySelector('.tse-uptime')?.textContent ?? null };
  });
  ok('…et se peuple ensuite comme n\'importe quel onglet',
     !!peuple.viewers && !!peuple.uptime, JSON.stringify(peuple));
  await p2.close();

  // ── e) un vrai gel, par le protocole DevTools ───────────────────────────
  /* Ici on ne simule plus : Chrome gèle réellement la page — minuteurs
     suspendus, rien ne tourne — puis la réveille. C'est ce que fait le
     navigateur à un onglet d'arrière-plan qu'il juge inutile, et c'est le seul
     moyen de vérifier que l'extension survit à autre chose qu'un drapeau. */
  const p3 = await monter();
  /* Firefox ne se laisse pas geler de l'extérieur, et ne gèle pas ses onglets
     de lui-même : la page y reste cachée le même temps, sans plus. */
  const gelable = MOTEUR === 'chromium';
  const cdp = gelable ? await p3.context().newCDPSession(p3) : null;
  await cacher(p3, true);
  await cdp?.send('Page.setWebLifecycleState', { state: 'frozen' });
  await new Promise(r => setTimeout(r, 2500));
  await cdp?.send('Page.setWebLifecycleState', { state: 'active' });
  await cacher(p3, false);
  await attendre(p3, () =>
    document.querySelectorAll('[data-tse-login][data-tse-viewers]').length === 2, 10_000);
  const degele = await p3.evaluate(() => ({
    cartes: document.querySelectorAll('[data-tse-login][data-tse-viewers]').length,
    tri: !!document.getElementById('tse-sort-row'),
    filtre: !!document.getElementById('tse-filter'),
  }));
  ok(gelable ? 'après un gel RÉEL de la page, la sidebar repart entière'
             : 'après deux secondes et demie cachée (Firefox ne gèle pas), la sidebar repart entière',
     degele.cartes === 2 && degele.tri && degele.filtre, JSON.stringify(degele));
  await p3.close();
});

/* ═════════ L'EXTENSION RÉELLE, CHARGÉE PAR LE NAVIGATEUR (4.25.0.9) ═══════
   Tout le reste du banc SIMULE l'injection : page.html et les lecteurs
   factices chargent à la main les copies des scripts, dans l'ordre du
   manifeste. Ce scénario-ci est le seul où c'est CHROMIUM qui lit le
   manifeste et injecte. C'est donc le seul qui verrait une faute dans le bloc
   content_scripts lui-même — un fichier dans la mauvaise entrée, un
   all_frames inversé — ou deux fichiers qui déclarent le même nom au premier
   niveau d'une même page, ce qui fait échouer le second ENTIER.

   Né du découpage de content.js : les ponts d'iframe vivent dans cadres.js,
   injecté dans toutes les frames, et content.js ne part plus que dans le
   cadre principal. Mesuré ici : quels fichiers tournent en haut, dans une
   iframe www.twitch.tv et dans un lecteur ; puis le panneau incrusté de bout
   en bout — dans un vrai cadre chrome-extension://, ce que le scénario 122 ne
   peut qu'espionner — et ce même cadre renvoyé vers une autre origine, qui ne
   doit plus rien recevoir.

   Le manifeste est celui de la branche. Sous Firefox, sa clé de fond est
   `background.scripts`, que Chromium refuse en MV3 : elle est ramenée à la
   forme que Chromium lit, sur la COPIE chargée — le bloc content_scripts,
   seul objet de ce scénario, est mot pour mot celui des deux branches
   (cf. tests/outils/addon.mjs). Le décor est page.html, privé des scripts qu'il
   charge à la main : c'est le navigateur qui les pose. */
scenario('211. L\'extension réelle — chargée par Chromium : quels fichiers dans quelles frames, le panneau incrusté et la popup de bout en bout', async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'tse-extension-'));
  const ext = join(dossier, 'extension');
  mkdirSync(ext);
  /* La liste blanche du paquet : ce qui part, et rien d'autre. LUE DANS
     tests/outils/addon.mjs, ET NON RECOPIÉE (4.33.0.16) : la copie avait oublié le
     mode d'emploi, et l'extension montée ici le cherchait en vain. */
  const LIVRE = new Function(`return ${readFileSync(join(OUTILS, 'addon.mjs'), 'utf8')
    .match(/const LIVRE = (\[[\s\S]*?\]);/)[1]};`)();
  for (const f of LIVRE) cpSync(join(RACINE, f), join(ext, f), { recursive: true });
  const man = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
  if (man.background?.scripts) man.background = { service_worker: man.background.scripts[0] };
  delete man.browser_specific_settings;
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(man, null, 2));
  const decor = readFileSync(join(SUPPORT, 'page.html'), 'utf8')
    .replace(/<script src="\.\/adblock\.test\.js"><\/script>[\s\S]*?<\/body>/, '</body>');
  ok('le décor est page.html sans aucun des scripts de l\'extension : c\'est le navigateur qui les injecte',
     !/\.test\.js/.test(decor) && decor.includes('__addCard'), String(decor.length));

  const ctx = await chromium.launchPersistentContext(join(dossier, 'profil'), {
    ...SANS_RESEAU,
    ...(process.env.TSE_CHROMIUM ? { executablePath: process.env.TSE_CHROMIUM } : { channel: 'chromium' }),
    headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    await ctx.route('https://www.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: decor }));
    await ctx.route('https://player.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' }));
    await ctx.route('https://static-cdn.jtvnw.net/**', (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
    const liste = await listeErreurs(ctx);
    const page = await ctx.newPage();
    const fond = await ecouterFond(ctx);
    const erreursPage = [];
    page.on('pageerror', (e) => erreursPage.push(e.message));
    await page.goto('https://www.twitch.tv/');
    await page.evaluate(() => {
      localStorage.setItem('tse:indice', 'vu');
      localStorage.setItem('tse:roue', 'vu');
      window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '900');
    });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-tse-boot') === 'pret'
      && !!document.getElementById('tse-roue'), null, { timeout: 15_000 }).catch(() => {});

    /* ── QUELS FICHIERS, DANS QUELLES FRAMES ─────────────────────────────
       Un nom global de chacun : TSE_ADBLOCK_ENABLED pour l'anti-pub,
       TSE_PREVIEW_PARENTS pour les ponts, TSE_PREVIEW_FIRST_FRAME_MSG pour le
       module principal — qui pose aussi `window.tse`. Mutants — content.js
       remis dans toutes les frames ; un nom partagé déclaré au premier niveau
       de cadres.js, qui fait échouer content.js dans le cadre principal. */
    const quiTourne = (f) => f.evaluate(() => ({ antipub: typeof TSE_ADBLOCK_ENABLED,
      ponts: typeof TSE_PREVIEW_PARENTS, module: typeof TSE_PREVIEW_FIRST_FRAME_MSG, tse: typeof window.tse }));
    const haut = await quiTourne(page.mainFrame());
    await page.evaluate(() => {
      for (const src of ['https://www.twitch.tv/directory/following', 'https://player.twitch.tv/?channel=alpha&parent=www.twitch.tv']) {
        const f = document.createElement('iframe');
        f.src = src;
        f.style.cssText = 'position:fixed;right:0;bottom:0;width:300px;height:200px';
        document.body.appendChild(f);
      }
    });
    await wait(page, 2_000);
    const cadreDe = (debut) => page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith(debut));
    const iframeTwitch = cadreDe('https://www.twitch.tv/directory/following');
    const lecteur = cadreDe('https://player.twitch.tv/');
    const dansTwitch = iframeTwitch ? await quiTourne(iframeTwitch) : null;
    const dansLecteur = lecteur ? await quiTourne(lecteur) : null;
    ok('en haut, les trois fichiers tournent ensemble — anti-pub, ponts, module —, sans une erreur de page',
       JSON.stringify(haut) === JSON.stringify({ antipub: 'boolean', ponts: 'object', module: 'string', tse: 'object' })
       && erreursPage.length === 0, JSON.stringify({ haut, erreursPage }));
    ok('…dans une iframe www.twitch.tv et dans un lecteur : l\'anti-pub et les ponts, jamais le module principal',
       [dansTwitch, dansLecteur].every((x) => x && x.antipub === 'boolean' && x.ponts === 'object'
         && x.module === 'undefined' && x.tse === 'undefined'),
       JSON.stringify({ dansTwitch, dansLecteur }));

    /* ── LE PANNEAU INCRUSTÉ, DE BOUT EN BOUT ────────────────────────────
       La roue ouvre panneau.html dans un vrai cadre chrome-extension:// ; le
       panneau demande une section, et la réponse lui arrive — postée vers
       SON origine (cf. 122). Mutant — la réponse visant une autre origine. */
    await page.evaluate(() => document.getElementById('tse-roue')?.click());
    await wait(page, 400);
    await page.evaluate(() => { if (!document.getElementById('tse-incruste')) document.getElementById('tse-roue')?.click(); });
    await wait(page, 2_500);
    const panneau = page.frames().find((f) => f.url().startsWith('chrome-extension://'));
    // Ce que la page reçoit du panneau (4.25.0.10, cf. plus bas).
    await page.evaluate(() => {
      window.__demandes = [];
      addEventListener('message', (e) => {
        if (e.data?.tse === 'tse-incruste-req') window.__demandes.push({ id: e.data.id, origin: e.origin });
      });
    });
    /* ── LE MODE D'EMPLOI, DANS LES DEUX CADRES RÉELS (4.33.0.16) ────────
       Le guide se lit par fetch dans guide/<locale>.json et se construit
       nœud par nœud, sa feuille à part : ceci n'est éprouvé nulle part
       ailleurs sous la vraie politique des pages de l'extension — Trusted
       Types sans politique, script-src 'self'. Le cadre incrusté s'ouvre sur
       lui, et seule panneau.html est accessible au web : ses sous-ressources
       sont demandées par la page de l'extension elle-même, rien de plus n'a
       à être ouvert. Le SVG doit être dans son espace de noms — un <path>
       créé en HTML ne se dessine pas, et ne lève rien. Mutants — le guide
       posé par innerHTML ; la feuille du guide retirée de panneau.html. */
    const guideDans = (f) => f.evaluate(async () => {
      for (let i = 0; i < 100 && document.getElementById('guide')?.hidden !== false; i++) await new Promise((r) => setTimeout(r, 50));
      const g = document.getElementById('guide');
      const trace = g.querySelector('svg path');
      return { visible: g.hidden === false, chapitres: g.querySelectorAll('.guide-chapitre').length,
               feuille: getComputedStyle(g.querySelector('.guide-chapitre') || g).scrollMarginTop,
               svg: !!trace && trace.namespaceURI === 'http://www.w3.org/2000/svg' && trace.getBBox().width > 0,
               message: document.getElementById('message').hidden ? null : document.getElementById('message-texte').textContent,
               violations: window.__violations || null };
    });
    const guideIncruste = panneau ? await guideDans(panneau) : null;
    ok('le mode d\'emploi se charge et se construit dans le vrai cadre incrusté : vingt-sept chapitres, sa feuille, ses tracés',
       !!guideIncruste && guideIncruste.visible && guideIncruste.chapitres === 27 && guideIncruste.feuille === '8px'
       && guideIncruste.svg && guideIncruste.message === null,
       JSON.stringify(guideIncruste));
    const recu = panneau ? await panneau.evaluate(async () => {
      const recus = [];
      addEventListener('message', (e) => { if (e.data?.tse === 'tse-incruste-res') recus.push({ origin: e.origin, ok: e.data.ok }); });
      document.querySelector('.rail-item[data-id="scores"]')?.click();
      await new Promise((r) => setTimeout(r, 1_500));
      return { origine: location.origin, recus };
    }) : null;
    ok('le panneau incrusté, dans un vrai cadre d\'extension, demande une section et reçoit sa réponse de la page',
       !!recu && /^chrome-extension:\/\/[a-p]{32}$/.test(recu.origine) && recu.recus.length >= 1
       && recu.recus.every((x) => x.origin === 'https://www.twitch.tv' && x.ok === true),
       JSON.stringify(recu));
    /* ── SES DEMANDES, NOMMÉES (4.25.0.10) ───────────────────────────────
       Le panneau écrit à chacune des deux origines de Twitch, plus jamais à
       « * » ; le navigateur jette celle qui ne correspond pas. La page reçoit
       donc chaque demande UNE fois, de l'origine du panneau. Mutants — le
       panneau revenu à « * » dans sa boucle (chaque demande deux fois), ou à
       la seule origine sans « www » (aucune). */
    const demandes = await page.evaluate(() => window.__demandes);
    const ids = demandes.map((x) => x.id);
    ok('…chaque demande du panneau arrive une fois, et une seule, de son origine',
       demandes.length >= 1 && new Set(ids).size === ids.length
       && demandes.every((x) => x.origin === recu?.origine),
       JSON.stringify(demandes));

    /* ── LA POPUP, PAR LE PONT (4.25.0.10) ───────────────────────────────
       L'autre chemin : le panneau de la barre d'outils demande au service
       worker, qui passe par bridge.js, qui écrit à content.js dans la même
       fenêtre — location.origin d'un côté, '/' de l'autre, « * » nulle part —,
       et la réponse refait le chemin. Aucun autre scénario ne le parcourt de
       bout en bout : le 73 éprouve les deux relais dans un contexte vm. Une
       page de l'extension tient le rôle de la popup. Mutants — l'un ou
       l'autre envoi visant une origine qui n'est pas celle de la page. */
    const popup = await ctx.newPage();
    const erreursPopup = [];
    popup.on('pageerror', (e) => erreursPopup.push(e.message));
    await popup.addInitScript(() => {
      window.__violations = [];
      addEventListener('securitypolicyviolation', (e) => window.__violations.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    await popup.goto(`chrome-extension://${new URL(panneau.url()).host}/panneau.html`);
    const guidePopup = await guideDans(popup);
    ok('…et dans la popup, sous la même politique, sans une violation ni une erreur',
       guidePopup.visible && guidePopup.chapitres === 27 && guidePopup.feuille === '8px' && guidePopup.svg
       && guidePopup.message === null && Array.isArray(guidePopup.violations) && guidePopup.violations.length === 0
       && erreursPopup.length === 0,
       JSON.stringify({ guidePopup, erreursPopup }));
    const viaPont = await popup.evaluate(async () => {
      /* UNE RÉPONSE QUI NE VIENT PAS FAIT TOMBER L'ASSERTION (4.33.0.10), au
         lieu de tenir le banc jusqu'à son délai : un worker dont la promesse
         ne se tient jamais laissait sendMessage attendre sans fin. */
      const borne = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r({ erreur: 'pas de réponse en 10 s' }), 10_000))]);
      const etat = await borne(chrome.runtime.sendMessage({ type: 'tse-panneau-etat' }));
      const tabId = etat?.ponts?.[0];
      const r = await borne(chrome.runtime.sendMessage({ type: 'tse-panneau', tabId, section: 'scores' }));
      return { ponts: etat?.ponts, ok: r?.ok, erreur: r?.erreur, donnees: !!r?.data };
    });
    await popup.close();
    const fautesFond = await fond.fautes();
    ok('la popup, par le service worker et le pont : la page reçoit la demande et sa réponse revient',
       viaPont.ponts?.length === 1 && viaPont.ok === true && viaPont.donnees === true && fautesFond.length === 0,
       JSON.stringify({ viaPont, fautesFond }));

    /* ── CE QUE CHROME EN RETIENT (4.33.0.31) ────────────────────────────
       Sa page chrome://extensions garde les erreurs et les avertissements
       d'une extension, et l'utilisateur les y lit. Après tout ce qui précède,
       et un multistream dont les lecteurs tardent à venir, elle doit être
       vide. Mutant — un ordre envoyé au cadre encore vide d'un lecteur. */
    const salle = await ctx.newPage();
    await salle.route('https://player.twitch.tv/**', async (r) => {
      await new Promise((f) => setTimeout(f, 2_000));
      await r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }).catch(() => {});
    });
    await salle.setViewportSize({ width: 1600, height: 900 });
    await salle.goto('https://www.twitch.tv/');
    // La barre à sa largeur de Twitch : étalée sur toute la page, elle ne laisserait que huit pixels à la salle.
    await salle.addStyleTag({ content: 'body { margin: 0 } #side-nav { width: 240px }' });
    await salle.waitForFunction(() => document.documentElement.getAttribute('data-tse-boot') === 'pret', null, { timeout: 15_000 });
    const ouverte = await salle.evaluate(() => {
      const f = (id) => ({ id, createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] });
      window.__fx = { alpha: f('a'), bravo: f('b') };
      window.__addCard('alpha', 'G', '900');
      return window.tse.salle.ouvrir(['alpha', 'bravo']);
    });
    await wait(salle, 3_500);
    const lecteurs = await salle.evaluate(() => [...document.querySelectorAll('.tse-salle__tuile')].filter((t) => {
      const r = t.getBoundingClientRect();
      return r.width >= 300 && r.left >= 240 && r.right <= innerWidth;
    }).length);
    await salle.close();
    const retenues = await liste();
    ok('…et la page « Erreurs » que Chrome tient pour l\'extension est vide, multistream compris',
       ouverte?.ouverte === true && lecteurs === 2 && retenues.length === 0, JSON.stringify({ ouverte, lecteurs, retenues }));

    /* ── LE MÊME CADRE, RENVOYÉ AILLEURS ─────────────────────────────────
       Un script de la page change l'adresse du cadre : même fenêtre, autre
       origine. Une demande en part ; la page ne lui sert rien. En 4.25.0.8,
       elle lui servait la section demandée. Mutant — l'origine de la demande
       plus vérifiée. */
    await page.evaluate(() => { document.querySelector('.tse-incruste-frame').src = 'https://www.twitch.tv/ailleurs'; });
    await wait(page, 2_000);
    const ailleurs = page.frames().find((f) => f.url() === 'https://www.twitch.tv/ailleurs');
    const servi = ailleurs ? await ailleurs.evaluate(async () => {
      const recus = [];
      addEventListener('message', (e) => { if (e.data?.tse === 'tse-incruste-res') recus.push(e.data.id); });
      window.parent.postMessage({ tse: 'tse-incruste-req', id: 991, section: 'scores' }, '*');
      await new Promise((r) => setTimeout(r, 1_500));
      return recus;
    }) : 'cadre introuvable';
    ok('…et renvoyé vers une autre origine, le même cadre ne reçoit plus rien',
       Array.isArray(servi) && servi.length === 0, JSON.stringify(servi));
  } finally {
    await ctx.close();
    rmSync(dossier, { recursive: true, force: true });
  }
}, { moteur: 'chromium' });

/* ═════════ LA DÉFENSE EN PROFONDEUR (4.25.0.9) ═════════════════════════════
   Ce que l'audit de la 4.25.0.8 a classé « faible » ou « informatif » : rien
   d'exploitable par un tiers sans déjà tenir la page, mais autant de portes
   qu'un script de la page — Twitch, une autre extension, un userscript —
   aurait pu pousser. Chacune est fermée là où elle s'ouvrait, et éprouvée
   ici, sauf trois qui le sont à côté de ce qu'elles gardent : le panneau
   incrusté (122), les tuiles de la salle (179), la mémoire de l'agenda (207).

   LES SIX EXPRESSIONS RÉGULIÈRES. recheck en jugeait six polynomiales — un
   temps quadratique sur une entrée faite pour —, inexploitables à la taille
   des textes de Twitch, mais sans raison de le rester. Réécrites en temps
   linéaire, et prouvées équivalentes hors du banc, exhaustivement sur de
   petits alphabets puis au hasard (cf. README). Ce que le banc tient, c'est
   le temps : toutes les expressions de nos fichiers passent sur les six
   formes d'attaque que recheck avait trouvées, chacune à trente mille
   caractères, en moins de 60 ms — les anciennes y mettaient près d'une
   seconde. */
scenario('212. La défense en profondeur — origines, mémoires relues, noms hérités, requête des jetons, expressions en temps linéaire, images du panneau, envois nommés', async () => {

  /* ── L'APERÇU N'ÉCOUTE QUE SON LECTEUR ─────────────────────────────────
     La fenêtre d'une iframe survit à sa navigation : un message venu de
     l'aperçu, mais d'une autre origine que celle d'un lecteur, ne le dévoile
     pas. Le lecteur de ce décor n'a pas de pont : seuls les messages forgés
     ici parlent, et le filet de révélation (trois secondes après le
     chargement) ne tombe qu'après. Mutant — l'origine plus vérifiée. */
  const pa = await freshTwitch('<!doctype html><html><body style="margin:0;background:#000"></body></html>');
  await pa.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await pa.reload();
  await pa.evaluate(() => {
    window.__fx = { apercu1: { id: '1721', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                               viewers: 1000, game: 'G', tags: [] } };
    window.__addCard('apercu1', 'G', '1 k');
  });
  await wait(pa, 1500);
  await hoverCard(pa, 0);
  await attendre(pa, () => !!document.querySelector('.tse-preview__iframe'), 6000);
  const devoiler = (origin) => pa.evaluate(async (o) => {
    const f = document.querySelector('.tse-preview__iframe');
    // Firefox refuse au constructeur une fenêtre d'une autre origine : la source se pose après.
    window.dispatchEvent(Object.defineProperty(new MessageEvent('message', { origin: o,
      data: { tse: 'tse:preview-first-frame' } }), 'source', { value: f.contentWindow }));
    await new Promise((r) => setTimeout(r, 150));
    return f.dataset.tseLoaded === 'true';
  }, origin);
  const parLaPage = await devoiler('https://www.twitch.tv');
  const parLeLecteur = await devoiler('https://player.twitch.tv');
  ok('l\'aperçu ne se dévoile pas sur un message de sa fenêtre venu d\'une autre origine ; venu du lecteur, si',
     parLaPage === false && parLeLecteur === true, JSON.stringify({ parLaPage, parLeLecteur }));
  await pa.close();

  /* ── LES MÉMOIRES DU localStorage, RELUES À LEUR FORME ─────────────────
     Les visites, les abonnements, les chaînes suivies : des clés que
     loginFromHref et le relevé des suivies écrivent, faites de [a-z0-9_].
     Une clé d'une autre forme — « //hote.example », un point, une barre —
     ne se relit pas ; les autres, si. Mutants — chacune des trois relectures
     sans le filtre. */
  const pb = await fresh();
  await pb.evaluate(() => {
    const t = Date.now();
    localStorage.setItem('tse:roster', JSON.stringify({ '//hote.example': t, 'a.b': t, vrai_login: t }));
    localStorage.setItem('tse:visits', JSON.stringify({ '//hote.example': [t - 9e5], 'x/y': [t - 9e5], habitue: [t - 9e5] }));
    localStorage.setItem('tse:subs', JSON.stringify({ '//hote.example': [1, t], 'a:b': [1, t], abonne_ok: [1, t] }));
  });
  await pb.reload();
  await pb.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  await wait(pb, 600);
  const relus = await pb.evaluate(() => Object.fromEntries(['roster', 'scores', 'subs'].map((s) =>
    [s, window.tse.panneau(s).lignes.map((l) => l.login).sort()])));
  ok('les mémoires relues ne gardent que des logins : « //hote.example », « a.b », « x/y », « a:b » écartés',
     JSON.stringify(relus) === JSON.stringify({ roster: ['vrai_login'], scores: ['habitue'], subs: ['abonne_ok'] }),
     JSON.stringify(relus));

  /* ── UN NOM HÉRITÉ N'EST PAS UNE SECTION, À LA CONSOLE NON PLUS ─────────
     tse.panneau('constructor') appelait la fonction Object. Mutant — la
     table lue sans Object.hasOwn. */
  const console212 = await pb.evaluate(() => ['constructor', 'toString', 'roster'].map((s) => {
    try { window.tse.panneau(s); return 'servi'; } catch (e) { return /section inconnue/.test(e.message) ? 'inconnue' : String(e); }
  }));
  ok('…et à la console, tse.panneau refuse « constructor » et « toString », sert « roster »',
     JSON.stringify(console212) === JSON.stringify(['inconnue', 'inconnue', 'servi']), JSON.stringify(console212));
  await pb.close();

  /* ── LES REQUÊTES DES JETONS CITENT LEURS IDENTIFIANTS ─────────────────
     Lues dans la source et exécutées telles quelles : pour des chiffres, le
     texte est celui d'avant, au caractère près ; pour autre chose, ce n'est
     qu'une chaîne — hors des littéraux, la requête ne nomme que des jetons.
     Deux requêtes depuis la 4.26.0 : celle de l'agenda, et celle de
     l'accueil (« Depuis le début »), qui partagent PARAMS_JETON, sorti au
     niveau du module. Mutant — l'identifiant collé entre guillemets, dans
     l'une ou l'autre. */
  const srcContenu = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const ligneParams = (srcContenu.match(/^ {2}const PARAMS_JETON = .*;$/m) || [''])[0];
  const FIN_Q = ".join('') + ' }';";
  const tranche = (debut) => {
    const i = srcContenu.indexOf(debut);
    return i < 0 ? '' : srcContenu.slice(i, srcContenu.indexOf(FIN_Q, i) + FIN_Q.length);
  };
  let qAcces = null, qAccueil = null;
  try { qAcces = new Function(ligneParams + '\n' + tranche('    const qAcces = ') + '\nreturn qAcces;')(); } catch { /* lue plus bas */ }
  try {
    qAccueil = new Function(ligneParams + '\nreturn (ids) => { '
      + tranche("      const q = 'query TseAccueilAcces {") + ' return q; };')();
  } catch { /* lue plus bas */ }
  const PARAMS = '{ platform: "web", playerBackend: "mediaplayer", playerType: "site" }';
  const FORGE = '1", params: {}) { value } x: user(login: "y';
  const forge = qAcces ? qAcces([FORGE]) : '';
  const forgeAccueil = qAccueil ? qAccueil([['l', FORGE]]) : '';
  const sansLitteraux = (q) => q.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  const attendu = (op) => `query ${op} { a0: videoPlaybackAccessToken(id: "123", params: ${PARAMS}) { value }`
    + ` a1: videoPlaybackAccessToken(id: "45", params: ${PARAMS}) { value } }`;
  ok('les requêtes des jetons, agenda et accueil : des chiffres comme avant, au caractère près ; un identifiant forgé n\'en sort pas',
     ligneParams !== '' && !!qAcces && !!qAccueil
     && qAcces(['123', '45']) === attendu('TseAgendaAcces')
     && qAccueil([['a', '123'], ['b', '45']]) === attendu('TseAccueilAcces')
     && !/\buser\(/.test(sansLitteraux(forge)) && !/\buser\(/.test(sansLitteraux(forgeAccueil)),
     JSON.stringify({ params: !!ligneParams, agenda: forge, accueil: forgeAccueil }));

  /* ── TOUTES NOS EXPRESSIONS, EN TEMPS LINÉAIRE ─────────────────────────
     Chaque expression littérale de nos fichiers — l'anti-pub, code tiers
     qu'on ne retouche pas, n'en est pas —, sur chacune des six attaques. */
  const N = 30_000;
  const ATTAQUES = [
    ['sub + tabulations', 'sub' + '\t'.repeat(N) + '\x00'],
    ['« exceeds » répétés', 'TEXCEEDS '.repeat(N / 9) + 'T'],
    ['chiffres', '0'.repeat(N) + '0\x000\t0\t0'],
    ['tabulations', '\t'.repeat(N)],
    ['deux-points', '::'.repeat(N / 2) + ':'],
    ['points', '.'.repeat(N) + '\x00.'],
  ];
  const lentes = [];
  let expressions = 0;
  for (const f of ['content.js', 'cadres.js', 'panneau.js', 'bridge.js', 'background.js']) {
    const vues = new Set();
    for (const t of tokenizer(readFileSync(join(RACINE, f), 'utf8'), { ecmaVersion: 'latest' })) {
      if (t.type.label !== 'regexp' || vues.has(`/${t.value.pattern}/${t.value.flags}`)) continue;
      vues.add(`/${t.value.pattern}/${t.value.flags}`);
      expressions++;
      const re = new RegExp(t.value.pattern, t.value.flags);
      for (const [nom, s] of ATTAQUES) {
        re.lastIndex = 0;
        const t0 = performance.now();
        re.exec(s);
        const ms = performance.now() - t0;
        if (ms > 60) lentes.push(`${f} /${t.value.pattern}/${t.value.flags} — ${nom} : ${ms.toFixed(0)} ms`);
      }
    }
  }
  ok(`les ${expressions} expressions de nos fichiers passent les six attaques à ${N.toLocaleString('fr')} caractères en moins de 60 ms`,
     expressions > 50 && lentes.length === 0, lentes.join(' | '));

  /* ── LES IMAGES DU PANNEAU : DE TWITCH SEULEMENT ───────────────────────
     Lue dans panneau.js et exécutée sur un document minimal : une adresse
     https de jtvnw.net ou de twitch.tv devient une image, toute autre non —
     un autre hôte, un hôte qui ne fait que COMMENCER comme celui de Twitch,
     un identifiant devant l'hôte, du http. Mutant — le seul préfixe https. */
  const srcPanneau = readFileSync(join(RACINE, 'panneau.js'), 'utf8');
  const debutI = srcPanneau.indexOf('const HOTE_IMAGE = ');
  const finI = srcPanneau.indexOf('\n};\n', srcPanneau.indexOf('const imageAgenda = ')) + 3;
  let imageAgenda = null;
  try {
    const doc = { createElement: () => ({ addEventListener() {}, remove() {} }) };
    imageAgenda = new Function('document', srcPanneau.slice(debutI, finI) + '\nreturn imageAgenda;')(doc);
  } catch { /* lue plus bas */ }
  const images = imageAgenda ? Object.fromEntries([
    'https://static-cdn.jtvnw.net/jtv_user_pictures/a-70x70.png', 'https://vod-secure.twitch.tv/_404/404_processing_320x180.png',
    'https://images.example/a.png', 'https://static-cdn.jtvnw.net.example/a.png',
    'https://static-cdn.jtvnw.net@hote.example/a.png', 'http://static-cdn.jtvnw.net/a.png', 'javascript:alert(1)',
  ].map((u) => [u, !!imageAgenda(u, 'x')])) : null;
  ok('le panneau ne pose d\'image que de jtvnw.net et de twitch.tv, lus par URL',
     !!images && Object.values(images).join() === 'true,true,false,false,false,false,false', JSON.stringify(images));

  /* ── PLUS UN ENVOI VERS « * » (4.25.0.10) ──────────────────────────────
     L'audit de la 4.25.0.8 en comptait six, dans nos fichiers : la page et le
     pont qui se parlent dans la même fenêtre, le panneau qui écrit à la page
     qui le porte. Chacun vise désormais une origine — '/', location.origin,
     les deux origines de Twitch. Les appels sont lus par acorn : un
     commentaire qui cite « '*' » n'est pas un envoi. L'anti-pub n'est pas
     lu : c'est du code tiers, rendu tel quel. Mutants — chacun des six
     revenu à « * » ; les chemins vivants sont éprouvés au 73, au 122 et au
     211. */
  const versEtoile = [];
  for (const f of ['content.js', 'cadres.js', 'bridge.js', 'background.js', 'panneau.js']) {
    const arbre = Parser.parse(readFileSync(join(RACINE, f), 'utf8'), { ecmaVersion: 'latest', sourceType: 'script' });
    let envois = 0;
    const visiter = (n) => {
      if (!n || typeof n.type !== 'string') return;
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression'
          && (n.callee.property.name === 'postMessage') && n.arguments.length >= 2) {
        envois++;
        const cible = n.arguments[1];
        if (cible.type === 'Literal' && cible.value === '*') versEtoile.push(`${f}:${n.loc ? n.loc.start.line : n.start}`);
      }
      for (const k of Object.keys(n)) {
        const v = n[k];
        if (Array.isArray(v)) v.forEach(visiter); else if (v && typeof v === 'object' && typeof v.type === 'string') visiter(v);
      }
    };
    visiter(arbre);
    if (!envois && f !== 'background.js') versEtoile.push(`${f} : aucun envoi lu — la lecture ne voit plus rien`);
  }
  ok('aucun de nos fichiers n\'envoie plus un message vers « * »', versEtoile.length === 0, versEtoile.join(', '));
});

/** Dix abonnés, deux streams frais, un subathon : la page où tout décore à la fois. Les deux premiers
    abonnés sont aussi frais — leur carte porte les deux décors. */
const monterDecoree = async (page) => {
  await page.evaluate(() => {
    const t = Date.now(), abonnes = {};
    for (let i = 0; i < 10; i++) abonnes['abo' + i] = [1, t];
    abonnes.subath = [1, t];
    localStorage.setItem('tse:subs', JSON.stringify(abonnes));
    localStorage.setItem('tse:indice', 'vu');
    localStorage.removeItem('tse:roue');
  });
  await page.reload();
  await page.evaluate(() => {
    const iso = (min) => new Date(Date.now() - min * 60_000).toISOString();
    window.__fx = {};
    for (let i = 0; i < 10; i++) {
      window.__fx['abo' + i] = { id: String(100 + i), createdAt: iso(i < 2 ? 3 : 120), viewers: 1000 + i, game: 'G', tags: [] };
    }
    for (let i = 0; i < 2; i++) window.__fx['frais' + i] = { id: String(200 + i), createdAt: iso(4), viewers: 500 + i, game: 'G', tags: [] };
    window.__fx.subath = { id: '300', createdAt: iso(300), viewers: 400, game: 'G', tags: [], title: 'subathon day9' };
    window.__fx.ordinaire = { id: '400', createdAt: iso(90), viewers: 300, game: 'G', tags: [] };
    for (const l of Object.keys(window.__fx)) window.__addCard(l, 'G', '1 k');
  });
  await attendre(page, () => document.querySelectorAll('.tse-sub-avatar > .tse-sub-deco').length === 11
    && document.querySelectorAll('.side-nav-card.tse-fresh > .tse-frais-deco').length === 4
    && !!document.querySelector('.tse-subathon-teintes')
    && document.getElementById('tse-roue')?.hasAttribute('data-tse-neuf'), 12_000);
};

/* ═════════ LES DÉCORATIONS, AU COMPOSITEUR (4.25.0.9) ════════════════════
   L'audit de la 4.25.0.8 l'a chiffré (P1) : quinze animations sur dix-neuf
   animaient une ombre, un filtre, une position de fond, une couleur ou une
   propriété enregistrée — un recalcul de style et une peinture à chaque
   image, sur le fil principal de la page. Dix abonnés et trois directs
   frais coûtaient 295 ms de travail par seconde. La 4.25.0.9 les fait
   passer au compositeur, qui n'anime seul que la transformation et
   l'opacité. Ce scénario fige les trois choses qui le garantissent :
     a) dans la FEUILLE, aucune image-clé n'anime autre chose — hors des
        exceptions NOMMÉES, chacune avec sa raison, et qui doivent rester ce
        qu'elles disent ;
     b) dans une PAGE où tout décore — dix abonnés dont deux frais, deux
        directs frais, un subathon, la roue du premier lancement —, chaque
        animation qui tourne n'anime que cela, et chaque décor est là où sa
        classe le demande, et nulle part ailleurs ;
     c) sous Chromium, c'est le NAVIGATEUR qui le dit : sa trace déclare,
        pour chaque animation qui démarre, si le compositeur l'a prise. Un
        témoin animé à l'ancienne doit y être refusé — sans quoi la trace ne
        dirait rien et l'assertion passerait à vide.
   L'égalité visuelle avec la 4.25.0.8 ne se prouve pas ici : elle demande
   l'ancienne version à côté, image par image. Elle a été mesurée à part, et
   ses écarts sont écrits dans les commentaires de la feuille. */
scenario('213. Les décorations — rien que transformation et opacité, et le compositeur les prend toutes', async () => {
  const src = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const EXCEPTIONS = {
    // L'anneau de chargement du curseur : trois secondes au plus, à
    // l'ouverture d'une salle ; un conique à bords francs, que le compositeur
    // ne sait pas tourner sans les lisser.
    'tse-tour': ['--tse-tour'],
    // Le badge de l'aperçu : le temps d'un survol, à côté d'une vidéo qui joue.
    'tse-subathon-badge': ['background-color', 'color'],
    'tse-subathon-badge-clair': ['background-color', 'color'],
    // L'ordre des plans du ruban de l'accueil (4.32.0.4) : sans z-index, la
    // voisine de droite couvre la carte du centre, et un z-index ne passe pas
    // au compositeur — l'assombrissement, animé avec lui, reste avec lui. Sa
    // ligne de temps est le défilement : ses valeurs ne changent que quand le
    // ruban défile. La rotation, elle, est à part (tse-acc-ruban).
    'tse-acc-ruban-plan': ['filter', 'z-index'],
    // L'étiquette Subathon de l'accueil (4.32.0.4) : un pseudo-élément, qui ne
    // porte pas les huit calques de la pastille de la barre ; une couleur
    // animée se repeint, sur une pastille, le temps qu'un subathon est à
    // l'écran.
    'tse-acc-etiq-subathon': ['color'],
  };
  const images = {};
  for (const m of src.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let i = m.index + m[0].length, prof = 1;
    while (prof && i < src.length) { if (src[i] === '{') prof++; else if (src[i] === '}') prof--; i++; }
    const corps = src.slice(m.index + m[0].length, i - 1);
    images[m[1]] = [...new Set([...corps.matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]))]
      .filter((p) => p !== 'animation-timing-function').sort();
  }
  const fautives = Object.entries(images)
    .filter(([nom, props]) => !EXCEPTIONS[nom] && props.some((p) => p !== 'transform' && p !== 'opacity'));
  ok(`a) la feuille n'anime que transformation et opacité — ${Object.keys(images).length} images-clés, hors ${Object.keys(EXCEPTIONS).length} exceptions nommées`,
     Object.keys(images).length >= 30 && fautives.length === 0, JSON.stringify(fautives));
  const exceptions = Object.entries(EXCEPTIONS)
    .map(([nom, props]) => [nom, JSON.stringify(images[nom]) === JSON.stringify([...props].sort())]);
  ok('…et chaque exception est encore ce qu\'elle dit : une exception sans objet se retire',
     exceptions.every(([, v]) => v), JSON.stringify(exceptions));

  /* b) La page où tout décore (monterDecoree, plus haut). */
  const page = await fresh();
  await monterDecoree(page);
  const vu = await page.evaluate(() => {
    const IGNORE = new Set(['offset', 'computedOffset', 'easing', 'composite']);
    const props = {};
    for (const a of document.getAnimations()) {
      if (a.playState !== 'running' || !a.animationName) continue;
      for (const k of a.effect.getKeyframes()) {
        for (const p of Object.keys(k)) if (!IGNORE.has(p)) (props[a.animationName] ||= new Set()).add(p);
      }
    }
    const carte = (c) => ({
      l: c.dataset.tseLogin, abonne: c.classList.contains('tse-sub'), fraiche: c.classList.contains('tse-fresh'),
      anneau: c.querySelectorAll('.tse-sub-avatar > .tse-sub-deco').length,
      lueur: c.querySelectorAll(':scope > .tse-lueur-deco').length,
      barre: c.querySelectorAll(':scope > .tse-frais-deco').length,
      decors: c.querySelectorAll('.tse-deco').length,
    });
    const puce = document.querySelector('.tse-subathon-jour');
    return {
      props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, [...v].sort()])),
      cartes: [...document.querySelectorAll('.side-nav-card')].map(carte),
      puce: puce && { texte: puce.textContent,
                      copies: [...puce.querySelectorAll('.tse-subathon-teintes > span')].map((s) => s.dataset.t),
                      couleur: getComputedStyle(puce).color, contour: getComputedStyle(puce).borderTopColor },
      coques: document.querySelectorAll('#tse-roue > .tse-roue-halo > span').length,
    };
  });
  const horsCompositeur = Object.entries(vu.props).filter(([, ps]) => ps.some((p) => p !== 'transform' && p !== 'opacity'));
  const attendues = ['tse-sub-turn', 'tse-sub-souffle-creux', 'tse-lueur-voile', 'tse-lueur-nappe-3',
                     'tse-fresh-pulse', 'tse-fresh-etage-4', 'tse-subathon-copie-8', 'tse-roue-bat', 'tse-roue-coque-7'];
  ok('b) tout ce qui tourne dans une page décorée n\'anime que transformation et opacité',
     horsCompositeur.length === 0 && attendues.every((n) => vu.props[n]),
     JSON.stringify({ horsCompositeur, manquent: attendues.filter((n) => !vu.props[n]) }));
  const parCarte = Object.fromEntries(vu.cartes.map((c) => [c.l, c]));
  const decorsJustes = vu.cartes.every((c) =>
    c.anneau === (c.abonne ? 1 : 0) && c.lueur === (c.abonne ? 1 : 0) && c.barre === (c.fraiche ? 1 : 0)
    && c.decors === c.anneau + c.lueur + c.barre);
  ok('…chaque décor est posé une fois là où sa classe le demande, et nulle part ailleurs',
     decorsJustes && parCarte.abo0?.abonne && parCarte.abo0?.fraiche && parCarte.ordinaire?.decors === 0,
     JSON.stringify(vu.cartes));
  ok('…la pastille garde son texte une fois, et ses huit copies le portent par attribut ; la roue a ses sept coques',
     vu.puce?.texte === 'J9' && vu.puce.copies.length === 8 && vu.puce.copies.every((t) => t === 'J9') && vu.coques === 7,
     JSON.stringify({ puce: vu.puce, coques: vu.coques }));
  /* …ET ELLE NE PEINT PLUS RIEN ELLE-MÊME. Ses copies la recouvrent au pixel
     près ; une couleur posée sur elle se peindrait dessous, et ne se verrait
     qu'aux bords anticrénelés des lettres et du contour — un liseré d'une
     autre teinte, que rien d'autre ici ne relève. Texte et contour suivent
     la couleur : les deux doivent être transparents. */
  ok('…et la pastille ne peint plus ni son texte ni son contour : ses copies le font, par-dessus',
     vu.puce?.couleur === 'rgba(0, 0, 0, 0)' && vu.puce.contour === 'rgba(0, 0, 0, 0)',
     JSON.stringify(vu.puce && { couleur: vu.puce.couleur, contour: vu.puce.contour }));

  /* LES FONDUS SONT DES PARTITIONS EXACTES, ET ILS SUIVENT L'ANCIENNE COURBE.
     Chaque décor qui fond des étages porte, à chaque instant, un AVANCEMENT p
     que dit déjà une autre de ses animations : l'opacité de l'enveloppe de la
     barre (0,3 + 0,7·p), celle du halo de la roue (0,55·(1 − p)). Les poids
     des étages doivent redonner ce même p — la barre : Σ wⱼ·j/3 ; la roue :
     chaque coque k vaut min(1, max(0, 7p − k)) — et, pour la barre comme pour
     le souffle et la pastille, sommer à un. Une courbe de Bézier mal découpée,
     une image-clé déplacée, un étage oublié : tout cela fait diverger les deux
     lectures, à un instant au moins des soixante relevés d'un cycle. */
  const partitions = await page.evaluate(() => {
    const op = (e) => parseFloat(getComputedStyle(e).opacity);
    const relever = (anims, duree, mesure) => {
      anims.forEach((a) => a.pause());
      let pire = 0;
      for (let i = 0; i < 60; i++) {
        const t = (i + 0.5) * duree / 60;
        // La même heure pour tout le groupe : ses animations partagent durée et retard.
        anims.forEach((a) => { a.currentTime = t; });
        pire = Math.max(pire, mesure());
      }
      anims.forEach((a) => a.play());
      return +pire.toFixed(4);
    };
    const barre = document.querySelector('.side-nav-card.tse-fresh > .tse-frais-deco');
    const etages = [...barre.children];
    const fraiche = relever([barre, ...etages].flatMap((e) => e.getAnimations()), 1400, () => {
      const p = (op(barre) - 0.3) / 0.7;
      const w = etages.map(op);
      const somme = w.reduce((x, y) => x + y, 0);
      const q = w.reduce((x, y, j) => x + y * j / 3, 0);
      const echelle = new DOMMatrixReadOnly(getComputedStyle(barre).transform).a;
      return Math.max(Math.abs(somme - 1), Math.abs(q - p), Math.abs(echelle - (1 + p)));
    });
    const halo = document.querySelector('#tse-roue > .tse-roue-halo');
    const coques = [...halo.children];
    const roue = relever([halo, ...coques].flatMap((e) => e.getAnimations()), 1600, () => {
      const p = 1 - op(halo) / 0.55;
      return Math.max(...coques.map((c, k) => Math.abs(op(c) - Math.min(1, Math.max(0, 7 * p - k)))));
    });
    const souffle = [...document.querySelectorAll('.tse-sub-deco__souffle')][0];
    const ombres = [...souffle.children];
    const respire = relever(ombres.flatMap((e) => e.getAnimations()), 4200,
      () => Math.abs(ombres.map(op).reduce((x, y) => x + y, 0) - 1));
    const copies = [...document.querySelectorAll('.tse-subathon-teintes > span')];
    const teintes = relever(copies.flatMap((e) => e.getAnimations()), 1500, () => {
      const w = copies.map(op);
      const allumees = w.map((x, j) => (x > 0.001 ? j : -1)).filter((j) => j >= 0);
      const voisines = allumees.length <= 2
        && (allumees.length < 2 || (allumees[1] - allumees[0]) === 1 || (allumees[0] === 0 && allumees[1] === 7));
      return Math.abs(w.reduce((x, y) => x + y, 0) - 1) + (voisines ? 0 : 1);
    });
    return { fraiche, roue, respire, teintes };
  });
  ok('…et chaque fondu est une partition exacte qui suit l\'avancement de l\'ancien battement — barre, roue, souffle, pastille',
     partitions.fraiche < 0.01 && partitions.roue < 0.01 && partitions.respire < 0.01 && partitions.teintes < 0.01,
     JSON.stringify(partitions));

  /* LA CARTE RECYCLÉE. React réemploie une carte pour une autre chaîne : celle
     d'un abonné frais devient celle d'une chaîne ni abonnée ni fraîche. Ses
     décors partent avec ses classes — la feuille les cacherait de toute
     façon, mais ils ne doivent pas s'accumuler dans la page. */
  const rendus = await page.evaluate(async () => {
    window.__fx.recyclee = { id: '500', createdAt: new Date(Date.now() - 150 * 60_000).toISOString(),
                             viewers: 700, game: 'G', tags: [] };
    const c = document.querySelector('.side-nav-card[data-tse-login="abo0"]');
    const avant = c.querySelectorAll('.tse-deco').length;
    c.querySelector('a.side-nav-card__link').setAttribute('href', '/recyclee');
    c.querySelector('p[data-a-target="side-nav-title"], p.tse-nom').textContent = 'recyclee';
    for (let i = 0; i < 60 && (c.dataset.tseLogin !== 'recyclee' || c.querySelector('.tse-deco')); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    return { avant, login: c.dataset.tseLogin, abonne: c.classList.contains('tse-sub'),
             fraiche: c.classList.contains('tse-fresh'), decors: c.querySelectorAll('.tse-deco').length };
  });
  ok('…et la carte d\'un abonné frais, recyclée pour une chaîne ni abonnée ni fraîche, rend ses trois décors',
     rendus.avant === 3 && rendus.login === 'recyclee' && !rendus.abonne && !rendus.fraiche && rendus.decors === 0,
     JSON.stringify(rendus));

  /* d) LA LUEUR EN CLAIR (4.25.0.10). De la 4.11 à la 4.25.0.8, le clair
     posait ses images par un raccourci « background: », qui remettait la
     répétition et la taille à leur valeur initiale : les nappes ne dérivaient
     plus, et le reflet, répété toutes les trois largeurs de carte, restait sur
     la moitié gauche onze secondes sur quinze. La 4.25.0.9 l'avait reproduit.
     Le clair ne pose plus que ses images : calque par calque, le style calculé
     des deux thèmes doit être le même, images exceptées — qui, elles, doivent
     toutes différer. Puis la boîte RENDUE du reflet, suivie en clair sur tout
     un cycle : hors de la carte au début et à la fin, dedans le temps d'un
     passage, et d'un seul. */
  const lireLueur = () => page.evaluate(() => {
    const c = document.querySelector('.side-nav-card[data-tse-login="abo5"]');
    return [...c.querySelectorAll(':scope > .tse-lueur-deco > span')].map((s) => {
      const cs = getComputedStyle(s);
      return { largeur: cs.width, hauteur: cs.height, taille: cs.backgroundSize, repetition: cs.backgroundRepeat,
               anim: cs.animationName, duree: cs.animationDuration, retard: cs.animationDelay, image: cs.backgroundImage };
    });
  });
  const lueurSombre = await lireLueur();
  await page.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'light'));
  await attendre(page, () => document.documentElement.getAttribute('data-tse-theme') === 'light', 5000);
  const lueurClaire = await lireLueur();
  const sansImage = (l) => JSON.stringify(l.map(({ image, ...reste }) => reste));
  ok('d) en clair, la lueur abonnée a le dessin du sombre — mêmes calques, même taille, sans répétition, mêmes quatre animations ; seules les images changent',
     lueurClaire.length === 4 && sansImage(lueurClaire) === sansImage(lueurSombre)
     && lueurClaire.map((c) => c.anim).join() === 'tse-lueur-voile,tse-lueur-nappe-1,tse-lueur-nappe-2,tse-lueur-nappe-3'
     && lueurClaire.every((c, i) => c.repetition === 'no-repeat' && c.image !== lueurSombre[i].image),
     JSON.stringify({ sombre: lueurSombre, clair: lueurClaire }));
  const passage = await page.evaluate(() => {
    const c = document.querySelector('.side-nav-card[data-tse-login="abo5"]');
    const voile = c.querySelector(':scope > .tse-lueur-deco > span:first-child');
    const a = voile.getAnimations().find((x) => x.animationName === 'tse-lueur-voile');
    if (!a) return { erreur: 'pas de tse-lueur-voile', anims: voile.getAnimations().map((x) => x.animationName) };
    const cadre = voile.parentElement.getBoundingClientRect();
    const d = a.effect.getComputedTiming().duration;
    a.pause();
    const dedans = [];
    for (let i = 0; i <= 120; i++) {
      a.currentTime = Math.min(i * d / 120, d - 1);
      const r = voile.getBoundingClientRect();
      dedans.push(r.right > cadre.left && r.left < cadre.right ? 1 : 0);
    }
    a.play();
    const entrees = dedans.filter((x, i) => x && !dedans[i - 1]).length;
    return { debut: dedans[0], fin: dedans[120], entrees, images: dedans.filter(Boolean).length };
  });
  ok('…et son reflet traverse la carte une fois par cycle, puis en sort',
     passage.debut === 0 && passage.fin === 0 && passage.entrees === 1 && passage.images > 0,
     JSON.stringify(passage));
  await page.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'dark'));
  await attendre(page, () => document.documentElement.getAttribute('data-tse-theme') === 'dark', 5000);

  /* e) LA PASTILLE SUR UNE CARTE D'ABONNÉ (4.25.0.10). Le nom d'un abonné
     est peint par son or, découpé à son texte (background-clip: text), avec
     un remplissage transparent — et la pastille vit dans le nom. Ses copies
     héritaient ce remplissage : elles ne peignaient rien, et c'est l'or du
     nom, découpé à leurs lettres, qu'on voyait. Elles peignent désormais leur
     propre couleur, et la pastille est positionnée : la découpe au texte du
     nom exclut les descendants positionnés, et plus aucun or ne passe sous ses
     lettres, pas même à leur bord.

     LE STYLE CALCULÉ, ET NON L'IMAGE. La comparaison à l'image — la pastille
     photographiée avec et sans l'or du nom — a été essayée, et rejetée : sur
     le banc vivant, les cartes se rangent de nouveau entre deux captures, et
     la frange d'or qu'un mutant laisse au bord des lettres dépend de ce que
     le compositeur met en calque à cet instant — 2 à 39/255 pour le même
     mutant, jusqu'à 27 pour la version juste. Le rendu a été vérifié à l'image
     hors du banc, sur une page figée (cf. README). Ici, les deux causes se
     lisent sans ambiguïté : le remplissage de chaque copie, et la position de
     la pastille, comparée à celle d'une pastille de carte non abonnée — qui
     ne doit pas changer. */
  const pastilles = await page.evaluate(async () => {
    window.__fx.ordisub = { id: '301', createdAt: new Date(Date.now() - 300 * 60_000).toISOString(),
                            viewers: 350, game: 'G', tags: [], title: 'subathon day9' };
    window.__addCard('ordisub', 'G', '1 k');
    const lire = (login) => {
      const p = document.querySelector(`.side-nav-card[data-tse-login="${login}"] .tse-subathon-jour`);
      return p && { abonne: p.closest('.side-nav-card').classList.contains('tse-sub'), position: getComputedStyle(p).position,
                    copies: [...p.querySelectorAll('.tse-subathon-teintes > span')].map((s) => {
                      const cs = getComputedStyle(s);
                      return { couleur: cs.color, remplissage: cs.webkitTextFillColor };
                    }) };
    };
    for (let i = 0; i < 80 && !lire('ordisub')?.copies.length; i++) await new Promise((r) => setTimeout(r, 100));
    return { abonnee: lire('subath'), ordinaire: lire('ordisub') };
  });
  const pleines = (p) => p && p.copies.length === 8
    && p.copies.every((x) => x.remplissage === x.couleur && x.couleur !== 'rgba(0, 0, 0, 0)');
  ok('e) sur une carte d\'abonné, la pastille garde ses couleurs : chaque copie peint la sienne, et la pastille sort de la découpe au texte du nom',
     pastilles.abonnee?.abonne === true && pleines(pastilles.abonnee) && pastilles.abonnee.position !== 'static'
     && pastilles.ordinaire?.abonne === false && pleines(pastilles.ordinaire) && pastilles.ordinaire.position === 'static',
     JSON.stringify(pastilles));
  await page.close();
});

/* ═════════ LA TRACE DU COMPOSITEUR (4.25.0.9 ; à part depuis la 4.33.0.31) ═══
   Le c) du 213 : ce que la feuille promet — rien que transformation et opacité —,
   la trace du navigateur le constate, animation par animation. Elle se prend par
   le protocole de débogage de Chromium et ne dit quelque chose que de son
   compositeur : sous Firefox, le 213 ouvrait pour cela un Chromium à côté. */
scenario('244. La trace du compositeur — Chromium prend toutes nos décorations, et refuse une ombre animée à l\'ancienne', async () => {
  const pt = await browser.newPage();
  await pt.goto(URL_PAGE);
  await pt.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  const cdp = await pt.context().newCDPSession(pt);
  const evts = [];
  cdp.on('Tracing.dataCollected', (d) => evts.push(...d.value));
  const fini = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { categories: 'blink.animations,devtools.timeline', transferMode: 'ReportEvents' });
  await monterDecoree(pt);
  // Le témoin : une ombre animée, comme l'étaient la barre et le souffle.
  await pt.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '@keyframes tse-temoin { to { box-shadow: 0 0 9px red; } } #tse-temoin { animation: tse-temoin 1s infinite; width: 9px; height: 9px; }';
    const d = document.createElement('div');
    d.id = 'tse-temoin';
    document.body.append(st, d);
  });
  await wait(pt, 1500);
  await cdp.send('Tracing.end');
  await fini;
  await pt.close();
  /* LE VERDICT, ANIMATION PAR ANIMATION (revu en 4.32.0.4, sous Chromium
     153). Deux choses ont changé dans la trace. Elle RECYCLE ses
     identifiants : une transition finie — « border-top-color » sur le bouton
     de tri, refusée à bon droit — rend le sien, qu'une de nos animations
     reprend ensuite ; lu dans une table par identifiant, le refus de l'une
     était imputé à l'autre, et la liste des « refusées » changeait d'un banc
     à l'autre. On suit donc les INSTANCES, dans l'ordre du temps, de leur
     début (b) à leur fin (e). Et elle ne dit plus « 0 » d'une animation prise :
     elle ne signale que les refus. Une instance qui tourne sans refus est
     prise ; un « 0 », sous les Chromium d'avant, aussi. Le témoin, qui doit
     être refusé, prouve que la trace sait encore le dire. */
  const cle = (e) => e.id2?.local || e.id2?.global || e.id;
  const instances = [], courantes = new Map();
  for (const e of evts.filter((x) => x.name === 'Animation').sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
    const d = e.args?.data || {};
    const k = cle(e);
    if (e.ph === 'b') {
      const i = { nom: d.displayName || d.name || '', verdict: undefined, tourne: false };
      instances.push(i);
      courantes.set(k, i);
      continue;
    }
    const i = courantes.get(k);
    if (!i) continue;
    if (e.ph === 'n') {
      if (d.compositeFailed !== undefined) i.verdict = d.compositeFailed;
      if (d.state === 'running') i.tourne = true;
    }
    if (e.ph === 'e') courantes.delete(k);
  }
  const bilan = { prises: 0, refusees: [], sansVerdict: 0, temoin: null };
  for (const i of instances) {
    if (i.nom === 'tse-temoin') { bilan.temoin = i.verdict ?? null; continue; }
    if (!i.nom.startsWith('tse-') || i.nom === 'tse-spin') continue;
    if (i.verdict === undefined && !i.tourne) bilan.sansVerdict++;
    else if (!i.verdict) bilan.prises++;
    else bilan.refusees.push(i.nom);
  }
  ok('la trace de Chromium refuse le témoin animé à l\'ancienne — elle sait donc le dire',
     typeof bilan.temoin === 'number' && bilan.temoin !== 0, JSON.stringify(bilan));
  ok('…et déclare toutes nos animations prises par le compositeur',
     bilan.prises >= 100 && bilan.refusees.length === 0, JSON.stringify(bilan));
}, { moteur: 'chromium' });

scenario('68. Le banc — sa taille est celle que les README annoncent', () => {
  const total = compte.pass + compte.fail + 1;          // +1 : cette assertion-ci
  const faux = taillesFausses(compte.scenarios, total, MOTEUR);
  ok(`les README annoncent la taille réelle du banc (${compte.scenarios} scénarios, ${total} assertions)`, faux.length === 0, faux.join(' | '));
});
