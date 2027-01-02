// Le panneau : ses onglets, le mode d'emploi, la version incrustée dans la
// page, et le premier lancement.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { URL_PAGE, fresh, GUIDES_DU_DEPOT, servirGuide, hebergerPanneau } from '../support/pages.mjs';
import { mesurerContrastes } from '../support/contrastes.mjs';

// ═════════ 69. Le panneau — ce que la page rend, et par où ═════════
scenario('69. Panneau — la donnée nue, et le pont qui la porte', async () => {
  /* CE QUE CE SCÉNARIO PEUT ÉPROUVER, ET CE QU'IL NE PEUT PAS. Le panneau est
     une page d'extension : il vit dans un contexte que Playwright ne peut pas
     ouvrir sans charger l'extension elle-même, et le harnais sert la page en
     file:// avec un <script> — il n'y a donc ni chrome.runtime, ni service
     worker, ni monde ISOLATED ici.

     Ce qui EST éprouvable est précisément la moitié qui peut casser en
     silence : la couche de données de content.js, et le protocole de messages
     par lequel bridge.js l'interroge. Les deux vivent dans le monde MAIN, que
     le harnais reproduit fidèlement. Le reste — le port, l'aiguillage — est du
     transport sans logique propre, et se voit tout de suite à l'usage.

     Le cas qui a motivé ce scénario est réel : la première écriture répondait
     avec `location.origin` comme targetOrigin. Sur une origine opaque —
     file://, une iframe bac à sable — cette valeur est la chaîne "null", et le
     message est jeté SANS ERREUR. Le panneau serait resté à tourner. */
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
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

  /* ── Les onze sections rendent la forme annoncée ────────────────────────
     Le panneau dessine ses colonnes à partir de `colonnes`, dans cet ordre :
     une section qui rendrait un objet sans cette clé donnerait un tableau
     vide, sans erreur. */
  const SECTIONS = ['annee', 'scores', 'subs', 'roster', 'lag', 'bascules',
                    'cycles', 'apercu', 'diagnose', 'global', 'categories'];
  const formes = await page.evaluate((noms) => noms.map((n) => {
    try {
      const d = window.tse.panneau(n);
      return { n, ok: Array.isArray(d.colonnes) && d.colonnes.length > 0
                    && Array.isArray(d.lignes) && !!d.resume && typeof d.resume === 'object' };
    } catch (e) { return { n, ok: false, err: e.message }; }
  }), SECTIONS);
  ok(`les ${SECTIONS.length} sections rendent { colonnes, lignes, resume }`,
     formes.every(f => f.ok), JSON.stringify(formes.filter(f => !f.ok)));

  /* ── AUCUNE section n'écrit en console ─────────────────────────────────
     C'est la promesse qui sépare cette couche de l'API console : les deux
     doivent pouvoir servir en même temps. Une section qui appellerait
     console.table inonderait la console de l'utilisateur à chaque ouverture
     du panneau — et rien d'autre ne le verrait. */
  const bavardage = await page.evaluate((noms) => {
    const vrais = { log: console.log, table: console.table, warn: console.warn };
    let n = 0;
    console.log = console.table = console.warn = () => { n++; };
    try { for (const s of noms) window.tse.panneau(s); }
    finally { Object.assign(console, vrais); }
    return n;
  }, SECTIONS);
  ok('aucune section n\'écrit en console — le panneau n\'est pas un spectateur de la console',
     bavardage === 0, `${bavardage} écritures`);

  /* ── Le panneau connaît-il toutes les colonnes qu'on lui envoie ? ───────
     Croisement RUNTIME ↔ STATIQUE, et c'est le seul contrôle qui puisse
     l'attraper : content.js peut gagner un champ, panneau.js l'ignorer, et
     la colonne disparaîtrait de l'affichage sans le moindre message. Le
     panneau filtre en effet sur ce qu'il connaît, précisément pour ne jamais
     afficher d'intitulé non traduit — la contrepartie est ce silence-ci. */
  const emises = await page.evaluate((noms) => {
    const vues = new Set();
    for (const n of noms) for (const c of window.tse.panneau(n).colonnes) vues.add(c);
    return [...vues];
  }, SECTIONS);
  const connues = [...readFileSync(join(RACINE, 'panneau.js'), 'utf8')
    .matchAll(/^\s{2}([a-zA-Zé]+):\s*\{ cle: '/gm)].map(m => m[1]);
  const inconnues = emises.filter(c => !connues.includes(c));
  ok('le panneau connaît chaque colonne que la page lui envoie',
     inconnues.length === 0 && connues.length >= 20,
     `inconnues : ${JSON.stringify(inconnues)} — ${connues.length} colonnes déclarées`);

  /* ── LE PONT ───────────────────────────────────────────────────────────
     bridge.js ne fait rien d'autre que ces deux messages ; s'ils marchent
     ici, ils marchent chez lui. */
  const pont = (charge) => page.evaluate((c) => new Promise((res) => {
    const minuteur = setTimeout(() => res({ expire: true }), 3000);
    window.addEventListener('message', function ecoute(e) {
      if (e.source !== window || !e.data || e.data.tse !== 'tse-panneau-res'
          || e.data.id !== c.id) return;
      clearTimeout(minuteur);
      window.removeEventListener('message', ecoute);
      res(e.data);
    });
    window.postMessage({ tse: 'tse-panneau-req', ...c }, '*');
  }), charge);

  const r1 = await pont({ id: 1, section: 'diagnose' });
  ok('une requête du pont revient, avec son identifiant et ses données',
     r1.ok === true && r1.id === 1 && Array.isArray(r1.data?.lignes) && r1.data.lignes.length > 0,
     JSON.stringify(r1).slice(0, 140));

  /* Une section inconnue doit REVENIR EN ÉCHEC, pas se taire. Un panneau qui
     n'obtient pas de réponse affiche « chargement » indéfiniment ; c'est la
     pire des trois issues, et la seule qui ne se diagnostique pas. */
  const r2 = await pont({ id: 2, section: 'nexistepas' });
  ok('une section inconnue rend un échec nommé, jamais un silence',
     r2.ok === false && r2.erreur === 'inconnu', JSON.stringify(r2));

  const r3 = await pont({ id: 3, action: 'nexistepas' });
  ok('une action inconnue aussi', r3.ok === false && r3.erreur === 'inconnu', JSON.stringify(r3));

  /* Une action ordinaire, et son effet. rescan est la moins destructrice des
     cinq : elle refait ce qu'un retour d'onglet fait déjà tout seul. */
  const r4 = await pont({ id: 4, action: 'rescan' });
  ok('une action déclarée s\'exécute et rend son compte-rendu',
     r4.ok === true && r4.data?.fait === true, JSON.stringify(r4));

  /* ── Ce à quoi le pont NE doit PAS répondre ────────────────────────────
     Le listener écoute la fenêtre entière : tout script de la page peut y
     poster. Il ne doit répondre qu'à ce qui porte sa marque ET un identifiant
     — sans quoi il répondrait à ses PROPRES réponses, en boucle. */
  const muet = await page.evaluate(() => new Promise((res) => {
    let n = 0;
    const compter = (e) => { if (e.data && e.data.tse === 'tse-panneau-res') n++; };
    window.addEventListener('message', compter);
    window.postMessage({ tse: 'tse-panneau-req', section: 'scores' }, '*');       // pas d'id
    window.postMessage({ tse: 'tse-panneau-req', id: 'x', section: 'scores' }, '*'); // id non numérique
    window.postMessage({ tse: 'autre-chose', id: 9, section: 'scores' }, '*');    // pas notre marque
    window.postMessage({ tse: 'tse-panneau-res', id: 9, ok: true }, '*');         // une RÉPONSE
    setTimeout(() => { window.removeEventListener('message', compter); res(n); }, 600);
  }));
  ok('un message mal formé, ou une réponse, ne déclenche aucune réponse',
     muet === 1, `${muet} réponses vues (1 = la nôtre, rejouée en écho)`);

  /* ── reset ─────────────────────────────────────────────────────────────
     La seule action irréversible, et la seule que le panneau fait confirmer.
     On vérifie qu'elle fait ce qu'elle dit : après elle, les compteurs sont
     à zéro. */
  await page.evaluate(() => { window.tse.panneau('scores'); });
  /* LES COMPTEURS SE LISENT DANS LA MÊME TÂCHE QUE LA RÉPONSE, et c'est une
     course réelle qu'on ferme ici — vue une fois en vert sur une branche et en
     rouge sur l'autre, à code identique. Le roster REPEUPLE légitimement : il
     enregistre les cartes visibles à chaque balayage, et le harnais balaie à
     cadence accélérée. Un aller-retour de plus entre l'effacement et la lecture
     suffisait donc à en voir revenir deux, et l'assertion accusait `reset` d'un
     défaut qui n'était pas le sien. Lire depuis le gestionnaire de la réponse
     ne laisse aucun tour de boucle s'intercaler. */
  const reset = await page.evaluate(() => new Promise((res) => {
    /* ── ON RETIRE D'ABORD CE QUI REPEUPLE ────────────────────────────────
       DEUXIÈME CORRECTION DE CETTE MÊME ASSERTION, et la première ne suffisait
       pas. Lire depuis le gestionnaire de la réponse empêchait bien un tour de
       boucle de s'intercaler APRÈS l'effacement — mais rien n'empêchait un
       balayage de tomber entre l'effacement et la réponse. Relevé sur du code
       sain, une fois sur plusieurs dizaines : « roster: 2 ».

       CE QU'ON DEMANDAIT N'ÉTAIT PAS UN INVARIANT DU PRODUIT. Le roster
       enregistre les cartes visibles à chaque passe : tant qu'il y a des
       cartes, il se remplit, et c'est son travail. On retire donc les cartes
       avant d'effacer — alors « vide » devient une propriété vraie, et non une
       course qu'on espère gagner. Après l'effacement le roster est vide, donc
       aucune carte en avance n'est refabriquée. */
    document.querySelectorAll('.side-nav-card').forEach((c) => c.remove());
    const minuteur = setTimeout(() => res({ expire: true }), 3000);
    window.addEventListener('message', function ecoute(e) {
      if (e.source !== window || !e.data || e.data.tse !== 'tse-panneau-res'
          || e.data.id !== 5) return;
      clearTimeout(minuteur);
      window.removeEventListener('message', ecoute);
      res({ reponse: e.data,
            scores: window.tse.panneau('scores').lignes.length,
            roster: window.tse.panneau('roster').lignes.length,
            subs:   window.tse.panneau('subs').lignes.length });
    });
    window.postMessage({ tse: 'tse-panneau-req', id: 5, action: 'reset' }, '*');
  }));
  const r5 = reset.reponse || {};
  const apresReset = reset;
  ok('reset vide bien l\'historique, les abonnements et le roster',
     r5.ok === true && apresReset.scores === 0 && apresReset.roster === 0 && apresReset.subs === 0,
     JSON.stringify(apresReset));

  await page.close();
});

// ═════════ 70. Le panneau — ce qu'on voit vraiment ═════════
scenario('70. Panneau — la page rendue, mesurée', async () => {
  /* CE SCÉNARIO EXISTE PARCE QUE J'AVAIS ÉCRIT QU'IL ÉTAIT IMPOSSIBLE. Le
     panneau est une page d'extension, donc hors de portée de Playwright sans
     charger l'extension — c'est vrai du PORT et du service worker, ce n'est
     pas vrai de la PAGE. panneau.html se charge en file:// comme n'importe
     quelle page ; il suffit de poser un `chrome` de substitution avant elle.

     Deux défauts sont passés en production faute de ce scénario, et tous deux
     se voient à l'œil sur une capture :

       1. le pied SORTAIT DE LA FENÊTRE. La hauteur du corps était calculée en
          dur — calc(580px - 47px - 45px) — et l'en-tête en fait 58, pas 47.
          Les deux boutons étaient coupés en deux. Aucun débordement visible :
          le corps est en overflow:hidden, il coupe sans rien dire ;
       2. « Chargement… » S'AFFICHAIT SOUS LE TABLEAU qu'il devait remplacer.
          L'attribut `hidden` pose display:none par la feuille du NAVIGATEUR,
          et une règle d'auteur qui déclare un display l'emporte. .message
          était en display:flex — donc toujours visible. Le piège avait été vu
          pour .voile et manqué pour les deux autres.

     Ce sont deux fautes de MISE EN PAGE, la seule famille que ni le linter, ni
     la parité des locales, ni un test de comportement ne peuvent voir. Il faut
     mesurer la page rendue. */
  const messages = JSON.parse(
    readFileSync(join(RACINE, '_locales', 'fr', 'messages.json'), 'utf8'));

  /* Le `chrome` de substitution. Il ne simule PAS le pont — celui-ci est
     éprouvé au scénario 69, côté page — mais l'API que le panneau appelle :
     i18n, l'onglet actif, et l'aller-retour de messages. */
  const stub = (msgs) => {
    const T = (k, sub) => {
          const m = msgs[k] ? msgs[k].message : '';
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g,
            (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        };
    /* `extra` porte ce qui n'est ni colonne, ni ligne, ni résumé — la grille
       du rythme, aujourd'hui. Le panneau passe le paquet ENTIER au dessin. */
    const paquet = (colonnes, lignes, resume, extra) =>
      ({ ok: true, data: { colonnes, lignes, resume, ...(extra || {}) } });
    const REPONSES = {
      scores: () => paquet(['login', 'score', 'visits', 'last'],
        [{ login: 'alpha', score: 3.5, visits: 12, last: Date.now() },
         { login: 'beta',  score: 1.2, visits: 4,  last: Date.now() }],
        { chaines: 2 }),
      subs: () => paquet(['login', 'sub', 'ts', 'mois', 'ancien', 'origine'],
        [{ login: 'alpha', sub: true, ts: Date.now(), mois: 7, ancien: false, origine: 'page' }],
        { chaines: 1, abonnees: 1, releve: Date.now() }),
      roster: () => paquet(['login', 'ts'], [], { chaines: 0 }),   // section VIDE
      /* Le rythme n'a PAS de tableau : ni colonnes, ni lignes, et pourtant du
         contenu. C'est le cas qui a demandé de séparer « rien à tabuler » de
         « rien à montrer » — cf. scénario 89, qui l'éprouve pour de bon. */
      rythme: () => paquet([], [], { visites: 3, chaines: 2,
                                     pic: { jour: 2, heure: 21, n: 2 },
                                     premier: Date.now() - 3 * 86_400_000,
                                     dernier: Date.now() },
        { grille: (() => {
            const g = Array.from({ length: 7 }, () => new Array(24).fill(0));
            g[2][21] = 2; g[5][9] = 1;
            return g;
          })() }),
      diagnose: () => paquet(['label', 'status', 'critical', 'detail'],
        [{ label: '#side-nav', status: 'ok', critical: true, detail: '' },
         { label: 'avatarOf()', status: 'na', critical: false, detail: 'aucune carte' }],
        { sondes: 2, cassees: 0, critiquesCassees: 0, casse: false }),
      lag: () => paquet(['login', 'lag', 'gain', 'ts'], [],
        { mesures: 0, medianeLag: null, p90Lag: null, gains: 0, medianeGain: null }),
      cycles: () => paquet(['t', 'evt', 'detail'], [], { evenements: 0, verrous: [] }),
      apercu: () => paquet(['t', 'evt', 'detail'], [], { evenements: 0 }),
      bascules: () => paquet(['login', 'libelle', 'canonique', 'ageSec'], [], { bascules: 0 }),
      global: () => paquet(['rang', 'login', 'viewers', 'game'],
        [{ rang: 1, login: 'ZEVENT', viewers: 703774, game: 'ZEVENT' }],
        { actif: true, complete: true }),
      categories: () => paquet(['rang', 'libelle', 'canonique', 'viewers'],
        [{ rang: 1, libelle: 'Discussions', canonique: 'Just Chatting', viewers: 376011 }],
        { categories: 1, actif: true }),
    };
    window.__envois = [];
    /* Un rapport de fixture qui porte des VALEURS RECONNAISSABLES : c'est ce
       qui permet d'affirmer ensuite que le fichier les contient — ou, pour les
       listes personnelles, qu'il ne les contient pas. */
    window.__rapport = {
      genere: Date.now(),
      page: { chemin: '/domingo', cachee: false, sidebar: true, repliee: false,
              voile: false, cartes: 42, fabriquees: 3, decorees: 39, liens: 44 },
      langue: { interface: 'fr', page: 'fr' },
      mode: { global: false },
      sondes: [
        { id: 'sidebarRoot', label: '#side-nav', critical: true, status: 'ok', detail: '' },
        { id: 'followedSection', label: 'DOM.followedSelector', critical: true,
          status: 'broken', detail: 'section introuvable' },
      ],
      compteurs: { visites: 137, abonnements: 12, abonnes: 5, roster: 88, mesures: 6,
                   bascules: 1, cache: 40 },
      /* `detectes` ET `marquees` VOLONTAIREMENT DIFFÉRENTS. C'est l'écart qui
         fait tout l'intérêt de ce bloc — trois subathons dans le cache, deux
         cartes décorées — et deux nombres distincts sont aussi ce qui empêche
         une assertion de passer sur un bloc qui n'en rendrait qu'un. */
      subathons: { detectes: 3, sansJour: 1, voies: { nom: 1, thon: 1, tag: 1 },
                   marquees: 2 },
      /* Une carte sponsorisée dans l'état de la capture de la 4.21.2 : un
         enrobage sur quatre resté « flex », la catégorie sous l'avatar. */
      promues: { cartes: 1, formees: 1, sansAvatar: 0, sansNom: 0, sansStatut: 0,
                 plats: 4, aplatis: 3, categorieSousAvatar: 1, ecartNomPx: 34,
                 ecartHauteurPx: 19,
                 squelette: { '01': 'a.side-nav-card__link.side-nav-card__link--promoted-followed',
                              '02': '· div' } },
      /* La série de visionnage telle que le rapport doit la montrer si son
         conteneur laissait du vide : `espacePx` à 41 alors que la ligne est
         masquée, et le voisin nommé. */
      serie: { lignes: 1, masquees: 1, puce: true, nombre: '3', reglage: 'integree',
               voisin: 'div.side-nav-show-more-toggle__button', voisinMasque: true, espacePx: 41 },
      /* La rangée des stories rendue APRÈS le bloc, comme sur la capture du
         28/09, et un squelette de deux nœuds. */
      stories: { rangee: true, masquee: true, puce: true, nombre: '4', etiquettes: 2, images: 3,
                 cible: 'button', place: 'apres-bloc', dansBarre: true, reglage: 'integree',
                 espaceCartesPx: 9,
                 squelette: { '001': 'div.storiesLeftNavSection--csO9S', '002': '· button' } },
      /* Les marges de la capture de la 4.23.1 : 12 px à gauche, 5 à droite. */
      alignement: { source: 'titre', margeTitrePx: 12, margeGauchePx: 12, margeDroitePx: 5,
                    colonnePx: 223, trisDebordePx: 0 },
      /* Le lecteur noir du signalement de la 4.24.0.2, tel que le bloc le
         dirait si une de nos règles en était la cause. */
      lecteur: { videos: 1, taillePx: '0x0', image: '1920x1080', etat: 4, enPause: false,
                 tempsS: 3163, erreur: null,
                 masquePar: 'div.hype-train-player-frame display:none',
                 regle: '[class*="hype-train" i]', marques: null,
                 position: '190,590', images: 0,
                 dessus: 'div.video-ref-voile fond rgb(0, 0, 0)', dessusNous: false },
      /* Une salle refermée par Échap : trois streams, un au banc, le son et
         le chat sur « velmora », une pub vue ; deux nœuds sur les barres
         (4.24.0.7), cliqués quatre fois ; ce qu'elle a coûté, et la charge
         de son lecteur (4.24.0.24). */
      salle: { ouverte: false, depuisS: 600, origine: 'noeud', membres: 3, grille: '1×2 · 791×444',
               deborde: false, banc: 'orvik', son: 'velmora', chat: 'velmora', chatMasque: false,
               sonsDonnes: 2, remplacements: 0, pagePausee: 1, repauses: 0, pausesCachees: 2,
               charge: { pas: '2.3 ms en moyenne · 22.3 au plus · 600 fois',
                         ecoute: '10.4 ms en moyenne · 21.9 au plus · 120 fois · 2.1 ms par paire',
                         tachesLongues: 'page 0 · 0 ms ; lecteurs 2 · 130 ms ; chats 0 · 0 ms ; autres 0 · 0 ms', sorties: 1 },
               tuiles: { velmora: { pont: true, video: true, lecture: true, muet: false, pub: false,
                                    pubsVues: 1, ordre: 'son · bouton · ok', debitKbps: 3400,
                                    imagesPerdues: '0.4 % de 36000' } },
               fermeture: 'echap', noeuds: { affiches: 2, clics: 4 } },
      /* Une bascule abandonnée ET un onglet lu par bascule : les deux lignes
         que la 4.20.0 ajoute, et qu'aucun rapport réel n'a encore portées. Et
         un relevé allé à son terme qui n'a pas pu juger des révolus
         (4.24.0.36) : un onglet en cours n'a pas été lu jusqu'au bout. */
      relevesAbonnements: { horodatage: 0, enAttente: false, fini: 1, revolus: null,
                            bascule: '7 onglet(s) dans la page, 6 attendus',
                            onglets: [{ onglet: 'gifts', voie: 'bascule', preuve: 'aria-selected',
                                        charge: true, noeuds: 900, barre: true, cartes: 2,
                                        logins: 2, echeances: 1 }] },
      /* LE RELEVÉ DES CHAÎNES SUIVIES (4.25.0.5) : un relevé complet fait dans
         cette page, et un autre onglet qui s'est rangé une fois derrière lui. */
      relevesSuivies: { enAttente: false, horodatage: Date.UTC(2026, 9, 24, 9, 0), enCours: false, differes: 1,
                        incompletsDeSuite: 0, prochainDansMs: 690 * 60_000, prevu: false,
                        dernier: { debut: 0, chaines: 184, pages: 4, illisibles: 1, tours: 9, complet: true,
                                   arret: 'fin de liste', ajoutees: 84, retirees: 2, dureeMs: 31_400 } },
      /* L'ACCUEIL (4.26.0.5, imprimé désormais) : un héros refusé en tête du
         défileur, posé dans l'enveloppe ; le voile levé par la réponse. */
      accueil: { poses: 1, reposes: 0, ancre: 'contenu', reveils: 12, synchrones: 9,
                 chrono: { arrivee: 420, defileur: 2390, pose: 2391, heros: 2391, voile: 1180, vue: 2392, carrousel: 3100 },
                 voile: { poses: 1, levees: { donnees: 1 }, dureeMs: 760, actif: false },
                 amorce: { demandees: 184, faites: 1, chaines: 184, decidable: true },
                 heros: { montre: true, place: 'enveloppe', vue: true, attentes: 0, precharges: 1,
                          rejets: [{ place: 'defileur', raison: 'vide', largeur: 0, plein: 1680, parent: 'flex row' }] },
                 peintureMaxMs: 3.2, peinturesMs: 41.7 },
      global: { enabled: false, complete: false },
      journaux: { verrous: [], cycles: [{ t: 12, evt: 'depart', detail: 'boot' }], apercu: [] },
      reseau: { pauseGqlMs: 12000 },
      retards: { medianeMs: 90000, p90Ms: 210000 },
      ancienneteMs: 43000,
      demarrage: { etape: 'pret', dureeMs: 812 },
      /* DEUX EXEMPLAIRES (4.24.0.41), tels qu'un rapport de terrain les
         portait : la page tourne sous l'un, le panneau est celui de l'autre,
         et la copie de content.js de ce dernier a échoué à sa première ligne. */
      exemplaire: 'pagepagepagepagepagepagepagepage',
      erreurs: [{ t: 5120, source: 'stockage', message: 'visites : QuotaExceededError',
                  detail: '', n: 3 },
                { t: 193, source: 'exception',
                  message: "Uncaught SyntaxError: Identifier 'TSE_PREVIEW_FIRST_FRAME_MSG' has already been declared",
                  detail: 'chrome-extension://panopanopanopanopanopanopanopano/content.js:1', n: 1 }],
    };
    window.chrome = {
      i18n: { getMessage: T, getUILanguage: () => 'fr' },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: {
        id: 'panopanopanopanopanopanopanopano',
        /* Le manifeste, tel que le rapport le lit. Sa forme compte autant que
           son contenu : c'est elle qui dit « chrome » ou « firefox » et quelle
           écriture du fond de tâche est déclarée — les deux premières lignes
           qu'on regarde quand un panneau ne répond pas. */
        getManifest: () => ({
          version: '9.9.9',
          background: { service_worker: 'background.js' },
          action: { default_popup: 'panneau.html' },
        }),
        sendMessage: (m) => {
          window.__envois.push(m);
          /* Panne simulée : l'envoi lui-même REJETTE. C'est ce que fait Chrome
             quand personne n'écoute au bout de chrome.runtime — service worker
             non démarré. À ne pas confondre avec une réponse « absent », qui
             veut dire l'inverse : le worker répond, mais n'a pas de pont pour
             cet onglet. */
          if (window.__panne === 'fond') {
            return Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
          }
          /* L'ÉTAT DU WORKER passe AVANT les pannes de page, et l'ordre est le
             fond du sujet : cette demande ne traverse pas le pont, donc une
             page en panne ne doit pas l'empêcher de répondre. C'est même la
             seule raison qu'elle existe. */
          if (m.type === 'tse-panneau-etat') {
            return Promise.resolve({ ok: true, ponts: [1], enVol: 0, workerMs: 4200 });
          }
          /* DÉMARRAGE INACHEVÉ. content.js est entré mais n'a pas fini : son
             pont, posé en tête de fichier, répond quand même — avec l'étape
             atteinte et le journal d'erreurs déjà rempli. C'est le seul cas où
             un rapport en échec explique quelque chose, et il ne pouvait pas
             se produire avant : l'écouteur était déclaré cinq mille lignes
             trop loin, et le panneau n'obtenait qu'une expiration muette. */
          if (window.__panne === 'demarrage') {
            return Promise.resolve({ ok: false, erreur: 'demarrage',
              detail: 'étape i18n',
              partiel: { etape: 'i18n', depuisMs: 137,
                         erreurs: [{ t: 12, source: 'interne',
                                     message: 'STRINGS[LANG] is not defined',
                                     detail: '', n: 2 }] },
              observations: { marque: 'i18n', etat: 'loading', hote: 'www.twitch.tv',
                              cachee: false, pont: 'branché', reprises: 0, pageMs: 900 } });
          }
          if (m.rapport) return Promise.resolve({ ok: true, data: window.__rapport });
          if (m.action) return Promise.resolve({ ok: true, data: { fait: true } });
          const f = REPONSES[m.section];
          return Promise.resolve(f ? f() : { ok: false, erreur: 'inconnu' });
        },
      },
    };
  };

  const page = await browser.newPage({ viewport: { width: 760, height: 580 } });
  page.on('pageerror', erreurDePage);
  // Le mode d'emploi se mesure aussi : il lui faut son fichier (cf. servirGuide).
  await page.addInitScript(servirGuide, GUIDES_DU_DEPOT());
  await page.addInitScript(stub, messages);
  await page.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(page, () => document.querySelectorAll('.rail-item').length > 0);
  /* LE PANNEAU S'OUVRE SUR LE MODE D'EMPLOI, qui ne montre aucun tableau — il
     ne demande rien à la page, c'est tout son objet (scénario 96). Ce
     scénario-ci mesure la mise en page d'une section de DONNÉES : on va donc
     en chercher une, au lieu d'attendre un tableau qui n'arriverait jamais. */
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')]
    .find(b => b.dataset.id === 'scores').click());
  await attendre(page, () => document.querySelectorAll('.tableau tbody tr').length > 0);

  /* ── LA GÉOMÉTRIE ──────────────────────────────────────────────────────
     Le pied doit tenir ENTIÈREMENT dans la fenêtre. C'est le défaut n° 1, et
     il ne se voit que comme ça : on mesure le bas du dernier bouton contre la
     hauteur de la popup. */
  const geo = await page.evaluate(() => {
    const bas = (s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom);
    return {
      hauteur: window.innerHeight,
      piedBas: bas('.pied'),
      boutonBas: Math.round(Math.max(
        ...[...document.querySelectorAll('.pied .bouton')].map(b => b.getBoundingClientRect().bottom))),
      corpsDeborde: document.body.scrollHeight - window.innerHeight,
      railDeborde: document.getElementById('rail').scrollWidth
                 - document.getElementById('rail').clientWidth,
    };
  });
  ok('le pied tient entièrement dans la fenêtre — boutons compris',
     geo.boutonBas <= geo.hauteur && geo.piedBas <= geo.hauteur,
     JSON.stringify(geo));
  ok('rien ne déborde de la popup : c\'est le contenu qui défile, pas la page',
     geo.corpsDeborde <= 0 && geo.railDeborde <= 0, JSON.stringify(geo));

  /* ── L'ATTRIBUT `hidden` MASQUE-T-IL VRAIMENT ? ────────────────────────
     Le défaut n° 2. On ne demande pas si l'attribut est POSÉ — il l'était —
     mais si l'élément OCCUPE ENCORE DE LA PLACE. C'est la seule formulation
     qui distingue les deux. */
  const place = (s) => page.evaluate((sel) => {
    const e = document.querySelector(sel);
    const r = e.getBoundingClientRect();
    // Un <dialog> (4.33.0.14) dit « fermé » par `open`, le reste par `hidden`.
    return { attribut: e.localName === 'dialog' ? !e.open : e.hidden, hauteur: Math.round(r.height) };
  }, s);

  const msgAvecTableau = await place('#message');
  ok('avec un tableau à l\'écran, le bloc de message n\'occupe aucune place',
     msgAvecTableau.attribut === true && msgAvecTableau.hauteur === 0,
     JSON.stringify(msgAvecTableau));

  const etatAvant = await place('#etat');
  ok('la pastille d\'état reste invisible tant qu\'on n\'a pas vu le diagnostic',
     etatAvant.attribut === true && etatAvant.hauteur === 0, JSON.stringify(etatAvant));

  const voileAvant = await place('#voile');
  ok('la boîte de confirmation n\'occupe aucune place au repos',
     voileAvant.attribut === true && voileAvant.hauteur === 0, JSON.stringify(voileAvant));

  /* ── UNE SECTION VIDE : le message remplace le tableau, il ne s'y ajoute pas ── */
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')]
    .find(b => b.dataset.id === 'roster').click());
  await attendre(page, () => !document.getElementById('message').hidden);
  const vide = await page.evaluate(() => ({
    message: Math.round(document.getElementById('message').getBoundingClientRect().height),
    tableau: Math.round(document.getElementById('tableau-cadre').getBoundingClientRect().height),
    texte: document.getElementById('message-texte').textContent,
  }));
  ok('une section vide montre son message À LA PLACE du tableau',
     vide.message > 0 && vide.tableau === 0 && vide.texte.length > 0,
     JSON.stringify(vide));

  /* ── LA TRADUCTION EST-ELLE APPLIQUÉE ? ────────────────────────────────
     getMessage d'une clé inconnue rend la chaîne vide, et T() retombe alors
     sur le NOM DE LA CLÉ. Un libellé qui vaut « navScores » est donc la
     signature exacte d'une clé manquante — visible ici, et nulle part
     ailleurs. On vérifie aussi qu'aucun libellé n'est vide. */
  const libelles = await page.evaluate(() => [
    ...[...document.querySelectorAll('.rail-item, .rail-groupe')].map(e => e.textContent),
    ...[...document.querySelectorAll('.pied .bouton')].map(e => e.textContent),
    document.querySelector('.tete-titre').textContent,
    document.querySelector('.tete-sous').textContent,
  ]);
  const CLE = /^(nav|desc|col|sum|btn|state|status|val|health|reset|grp|panel|ext|guide|yt)[A-Z]/;
  const brutes = libelles.filter(t => CLE.test(t.trim()));
  const vides  = libelles.filter(t => !t.trim());
  ok(`les ${libelles.length} libellés visibles sont traduits, aucun n'est un nom de clé`,
     brutes.length === 0 && vides.length === 0,
     `bruts : ${JSON.stringify(brutes)} — vides : ${vides.length}`);

  /* ── LE RAIL EST COMPLET ───────────────────────────────────────────────
     Quinze sections, six groupes — l'agenda (4.25.0) en apporte deux et un
     groupe. Une section ajoutée à content.js sans être ajoutée ici resterait
     invisible : le panneau n'affiche que ce qu'il déclare. Le premier est le
     mode d'emploi, qui ouvre son propre groupe en tête — c'est cette
     place-là qui en fait la page d'accueil ; le second est l'onglet des
     réglages, et il est juste derrière pour la même raison : on lit ce que
     l'extension fait, puis on choisit ce qu'elle fera. */
  const rail = await page.evaluate(() => ({
    items: document.querySelectorAll('.rail-item').length,
    groupes: document.querySelectorAll('.rail-groupe').length,
  }));
  ok('le rail porte les seize sections, en six groupes',
     rail.items === 16 && rail.groupes === 6, JSON.stringify(rail));

  /* ── LES NOMBRES SUIVENT LA LOCALE DU PANNEAU ──────────────────────────
     376011 doit s'écrire avec un séparateur de milliers français, pas à
     l'anglaise et pas collé. C'est chrome.i18n.getUILanguage() qui décide,
     donc la langue de l'INTERFACE et non celle du système. */
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')]
    .find(b => b.dataset.id === 'categories').click());
  await attendre(page, () => document.querySelectorAll('.tableau tbody tr').length > 0);
  const nombre = await page.evaluate(() =>
    [...document.querySelectorAll('.tableau tbody td')].map(t => t.textContent).find(t => /376/.test(t)));
  ok('les nombres sont formatés dans la langue du panneau',
     /^376[   ]011$/.test(nombre || ''), JSON.stringify(nombre));

  /* ── LA CONFIRMATION D'EFFACEMENT ──────────────────────────────────────
     La seule action irréversible. Elle ne doit jamais partir sur un clic
     unique, et Échap doit pouvoir en sortir. */
  await page.evaluate(() => document.getElementById('btn-reset').click());
  const ouverte = await place('#voile');
  const envoisApresOuverture = await page.evaluate(() =>
    window.__envois.filter(m => m.action === 'reset').length);
  ok('« Effacer » ouvre une confirmation et n\'efface rien tout seul',
     ouverte.attribut === false && ouverte.hauteur > 0 && envoisApresOuverture === 0,
     JSON.stringify({ ouverte, envoisApresOuverture }));

  await page.keyboard.press('Escape');
  const fermee = await place('#voile');
  ok('Échap referme la confirmation sans rien effacer',
     fermee.attribut === true && fermee.hauteur === 0, JSON.stringify(fermee));

  /* « ANNULER » EST UNE COMMANDE (4.33.0.14) : command="close", exécutée par
     le navigateur — plus un écouteur. La boîte est une fenêtre modale, le
     focus sur « Confirmer ». Mutant — la commande ôtée du bouton : il ne
     fait plus rien. */
  await page.evaluate(() => document.getElementById('btn-reset').click());
  const modale = await page.evaluate(() => ({ modale: document.getElementById('voile').matches(':modal'),
    focus: document.activeElement?.id, role: document.getElementById('voile').getAttribute('role') }));
  await page.evaluate(() => document.getElementById('boite-annuler').click());
  await wait(page, 100);
  const annulee = await place('#voile');
  const envoisAnnules = await page.evaluate(() => window.__envois.filter(m => m.action === 'reset').length);
  ok('« Annuler » referme la confirmation — une fenêtre modale, « Confirmer » au focus — sans rien effacer',
     modale.modale && modale.focus === 'boite-ok' && modale.role === 'alertdialog'
     && annulee.attribut === true && envoisAnnules === 0, JSON.stringify({ modale, annulee, envoisAnnules }));

  await page.evaluate(() => {
    document.getElementById('btn-reset').click();
    document.getElementById('boite-ok').click();
  });
  await attendre(page, () => window.__envois.some(m => m.action === 'reset'));
  const efface = await page.evaluate(() =>
    window.__envois.filter(m => m.action === 'reset').length);
  ok('…et la confirmation, elle, envoie bien l\'ordre', efface === 1, String(efface));

  /* ANNULÉE PUIS REDEMANDÉE DANS LA MÊME IMAGE (4.33.0.30). Le navigateur
     n'annonce la fermeture qu'à l'image suivante : l'annonce de la première
     effaçait l'ordre de la seconde, et « Effacer » ne faisait plus rien.
     Mutant — l'état vidé sans regarder si la boîte est rouverte. */
  const redemandee = await page.evaluate(async () => {
    document.getElementById('btn-reset').click();
    document.getElementById('voile').close();
    document.getElementById('btn-reset').click();
    await new Promise((r) => setTimeout(r, 200));
    const ouverte = document.getElementById('voile').open;
    document.getElementById('boite-ok').click();
    await new Promise((r) => setTimeout(r, 200));
    return { ouverte, envois: window.__envois.filter((m) => m.action === 'reset').length };
  });
  ok('…annulée puis redemandée aussitôt, elle l\'envoie encore',
     redemandee.ouverte && redemandee.envois === 2, JSON.stringify(redemandee));

  /* ── DEUX PANNES QU'IL NE FAUT PAS CONFONDRE ───────────────────────────
     Rapport réel : le panneau affichait « ouvrez un onglet twitch.tv et
     mettez-le au premier plan » à quelqu'un qui en avait un sous les yeux,
     avec la sidebar visiblement décorée par l'extension. Le message accusait
     l'onglet alors que le fautif était le service worker — sur Chrome, un
     manifeste déclarant `background.scripts` au lieu de `service_worker`
     donne exactement cela : content scripts vivants, fond de tâche absent.

     Un message qui désigne le mauvais coupable est pire qu'un message
     générique : il envoie chercher là où il n'y a rien. */
  const panne = await page.evaluate(async () => {
    window.__panne = 'fond';
    const avant = window.__envois.length;
    [...document.querySelectorAll('.rail-item')].find(b => b.dataset.id === 'scores').click();
    // Au-delà du total de l'échelle (250 + 750 + 1800), avec de la marge.
    await new Promise(r => setTimeout(r, 3400));
    return { texte: document.getElementById('message-texte').textContent,
             tentatives: window.__envois.length - avant };
  });
  const attenduFond = messages.stateNoWorker.message;
  const attenduOnglet = messages.stateAbsent.message;
  ok('un service worker muet est nommé comme tel, et pas comme un onglet manquant',
     panne.texte.startsWith(attenduFond) && !panne.texte.includes(attenduOnglet),
     JSON.stringify(panne.texte).slice(0, 160));
  ok('…et le message du navigateur est reproduit tel quel, pour être recopié',
     /Receiving end does not exist/.test(panne.texte), JSON.stringify(panne.texte).slice(0, 160));
  /* L'ASSERTION QUI AURAIT ATTRAPÉ LA COURSE. Le panneau ne réessayait qu'UNE
     fois, à 500 ms, quand bridge.js reconnectait à 1 000 : la tentative tenait
     tout entière dans le trou qu'elle devait franchir, et « Réessayer »
     retombait au même endroit. Compter les tentatives est la seule façon de
     voir la différence — le message affiché, lui, est identique. */
  ok('un échec de transport est réessayé plusieurs fois, pas une seule',
     panne.tentatives >= 4, `${panne.tentatives} tentatives pour une échelle de 3 délais`);

  /* ── LE RAPPORT DE DIAGNOSTIC ──────────────────────────────────────────
     Une VUE, plus un fichier. Le changement n'est pas cosmétique : un fichier
     téléchargé ne se relit pas avant d'être envoyé, et toutes les promesses
     du rapport — aucune liste personnelle, du texte lisible — n'étaient alors
     vérifiables qu'après coup. À l'écran, elles le sont avant le geste.

     Le banc y gagne aussi : on lit la zone de texte, au lieu d'intercepter un
     Blob et de neutraliser un clic de téléchargement. Ce qu'on mesure est
     exactement ce que l'utilisateur voit. */
  await page.evaluate(() => { window.__panne = null; });
  const vue = await page.evaluate(async () => {
    document.getElementById('btn-rapport').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 60 && !/SONDES/.test(zone.value); i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    const r = document.getElementById('rapport');
    return {
      ouverte: r.open && r.matches(':modal') && Math.round(r.getBoundingClientRect().height) > 0,
      texte: zone.value,
      titre: document.getElementById('rapport-titre').textContent,
      desc: document.querySelector('.rapport-desc').textContent,
      // Le pied doit tenir : c'est le défaut qui avait coupé les boutons du
      // panneau, et cette vue a sa propre colonne flexible.
      piedBas: Math.round(document.querySelector('.rapport-pied').getBoundingClientRect().bottom),
      hauteur: window.innerHeight,
    };
  });

  ok('le bouton ouvre le rapport EN PLEIN PANNEAU, avec titre et description',
     vue.ouverte && vue.titre.length > 0 && vue.desc.length > 40,
     JSON.stringify({ ouverte: vue.ouverte, titre: vue.titre }));
  ok('…et son pied tient dans la fenêtre, boutons compris',
     vue.piedBas <= vue.hauteur, `${vue.piedBas} / ${vue.hauteur}`);

  const contient = (x) => typeof vue.texte === 'string' && vue.texte.includes(x);
  ok('le rapport porte l\'environnement, le transport et les sondes',
     contient('ENVIRONNEMENT') && contient('TRANSPORT') && contient('SONDES')
     && contient('followedSection') && contient('broken'),
     JSON.stringify((vue.texte || '').slice(0, 120)));
  ok('…les compteurs et l\'état de la page, avec leurs valeurs',
     contient('137') && contient('/domingo') && contient('42'),
     'visites 137, chemin /domingo, 42 cartes');

  /* LE BLOC DES ERREURS, qui n'existait pas et qui était le plus grand trou du
     rapport : l'extension n'en consignait aucune, donc il n'en portait aucune.
     On vérifie qu'il rend l'entrée ET son compteur de répétitions — une erreur
     vue trois fois n'est pas la même information qu'une erreur vue une fois. */
  ok('le rapport porte le journal d\'erreurs, avec le compte des répétitions',
     contient('ERREURS') && contient('QuotaExceededError') && contient('×3'),
     JSON.stringify((vue.texte || '').slice(0, 60)));
  /* DEUX EXEMPLAIRES ACTIFS (4.24.0.41). Le rapport de terrain les portait
     sans les nommer : l'en-tête d'une version, les données d'une autre, et une
     SyntaxError qu'il fallait savoir lire. Mutants — l'identifiant de la page
     tu ; la copie en double non nommée. */
  ok('…et il nomme deux exemplaires actifs : l\'identifiant du panneau, celui de la page, et la copie qui n\'a pas démarré',
     /identifiant \/ id\s+panopano/.test(vue.texte) && /page — exemplaire\s+pagepage/.test(vue.texte)
     && contient('la page tourne sous un AUTRE exemplaire que ce panneau')
     && /has already been declared[^\n]*\n\s+↳ la copie d'un second exemplaire \(panopano/.test(vue.texte),
     JSON.stringify((vue.texte || '').split('\n').filter((l) => /exemplaire|identifiant|declared|↳/.test(l))));

  /* SOUS FIREFOX, L'ADRESSE N'EST PAS L'IDENTIFIANT (4.24.0.45). La page se
     nomme par l'adresse de son script, `moz-extension://<uuid>/` ; `runtime.id`
     y vaut l'identifiant Gecko. Comparés l'un à l'autre, chaque rapport
     Firefox annonçait deux exemplaires actifs — trouvé au portage. Un seul
     exemplaire : aucune alerte ; un second, à une autre adresse : l'alerte.
     Mutant — la comparaison à `runtime.id`. */
  const firefox = await browser.newPage({ viewport: { width: 760, height: 580 } });
  firefox.on('pageerror', erreurDePage);
  await firefox.addInitScript(stub, messages);
  await firefox.addInitScript(() => {
    const rt = window.chrome.runtime;
    const manifeste = rt.getManifest();
    rt.id = 'cowlor@exemple.invalid';
    rt.getURL = (c) => 'moz-extension://0f3c2b1a-9d8e-4f7a-b6c5-d4e3f2a1b0c9/' + c;
    rt.getManifest = () => ({ ...manifeste, background: { scripts: ['background.js'] },
                              browser_specific_settings: { gecko: { id: 'cowlor@exemple.invalid' } } });
    window.__rapport.exemplaire = '0f3c2b1a-9d8e-4f7a-b6c5-d4e3f2a1b0c9';
    window.__rapport.erreurs = [];
  });
  await firefox.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(firefox, () => document.querySelectorAll('.rail-item').length > 0);
  const lireRapport = () => firefox.evaluate(async () => {
    document.getElementById('btn-rapport').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 60 && !/SONDES/.test(zone.value); i++) await new Promise(r => setTimeout(r, 50));
    const t = zone.value;
    zone.value = '';
    return t;
  });
  const seul = await lireRapport();
  await firefox.evaluate(() => {
    window.__rapport.exemplaire = 'a1b2c3d4-0000-4000-8000-000000000000';
    document.getElementById('rapport-fermer')?.click();
  });
  const deux = await lireRapport();
  await firefox.close();
  const lignes = (t) => (t || '').split('\n').filter((l) => /extension|exemplaire|identifiant|adresse|⚠/.test(l));
  ok('…et sous Firefox, où l\'adresse n\'est pas l\'identifiant : un seul exemplaire, aucune alerte ; un second, l\'alerte',
     /extension\s+\S+ \(firefox\)/.test(seul) && /adresse \/ host\s+0f3c2b1a/.test(seul)
     && /page — exemplaire\s+0f3c2b1a/.test(seul) && !seul.includes('AUTRE exemplaire')
     && /page — exemplaire\s+a1b2c3d4/.test(deux) && deux.includes('la page tourne sous un AUTRE exemplaire'),
     JSON.stringify({ seul: lignes(seul), deux: lignes(deux) }));
  ok('…l\'état du réseau et les quantiles de retard',
     contient('pauseGqlMs') && contient('12000') && contient('210000'),
     'pause GraphQL et p90');
  /* LE BLOC DES SUBATHONS. La règle qui les reconnaît ne lit que le titre du
     direct et n'a jamais pu être exécutée contre le vrai Twitch : ce bloc est
     la seule mesure qu'on en aura, et un bloc absent du rapport ne mesure
     rien. On exige les DEUX nombres — celui du cache et celui du DOM, qui
     diffèrent dans la fixture — et le détail par règle : un bloc qui ne
     rendrait que le total passerait sans dire ce qu'on lui demande. */
  ok('…le bloc des subathons : l\'écart cache/DOM, et la règle qui a tranché',
     contient('SUBATHONS') && /detectes\s+3/.test(vue.texte)
     && /marquees\s+2/.test(vue.texte) && /voies\.thon\s+1/.test(vue.texte)
     && /sansJour\s+1/.test(vue.texte),
     JSON.stringify((vue.texte.match(/SUBATHONS[\s\S]{0,160}/) || [])[0]));
  /* LE BLOC DES CARTES SPONSORISÉES (4.21.2). Leur mise en forme n'est
     éprouvée que contre un modèle de la feuille de Twitch : ce bloc est la
     seule mesure qu'on en aura sur la vraie page. Mutant — la ligne retirée
     du panneau — il n'arrive jamais jusqu'au texte que l'utilisateur envoie. */
  ok('…le bloc des cartes sponsorisées : aplatissement, symptôme, écarts, squelette',
     contient('CARTES SPONSORISÉES / SPONSORED CARDS') && /aplatis\s+3/.test(vue.texte)
     && /categorieSousAvatar\s+1/.test(vue.texte) && /ecartNomPx\s+34/.test(vue.texte)
     && /squelette\.01\s+a\.side-nav-card__link\.side-nav-card__link--promoted-followed/.test(vue.texte),
     JSON.stringify((vue.texte.match(/CARTES SPONSORIS[\s\S]{0,200}/) || [])[0]));
  /* LA SÉRIE DE VISIONNAGE (4.22.0). Sa puce n'est éprouvée que sur le
     balisage relevé de la ligne, pas sur son conteneur : `espacePx` et le
     voisin sont les seules mesures qu'on en aura sur la vraie page. Mutant —
     la ligne retirée du panneau — elles ne partent jamais. */
  ok('…le bloc de la série de visionnage : puce, nombre, voisin, et l\'espace qui reste',
     contient('SÉRIE DE VISIONNAGE / WATCH STREAK') && /masquees\s+1/.test(vue.texte)
     && /nombre\s+3/.test(vue.texte) && /espacePx\s+41/.test(vue.texte)
     && /voisin\s+div\.side-nav-show-more-toggle__button/.test(vue.texte),
     JSON.stringify((vue.texte.match(/SÉRIE DE VISIONNAGE[\s\S]{0,200}/) || [])[0]));
  /* LA RANGÉE DES STORIES (4.23.0). Seul son bloc externe a été relevé : sa
     place et son squelette sont les seules mesures qu'on en aura sur la vraie
     page. Mutant — la ligne retirée du panneau — elles ne partent jamais. */
  ok('…le bloc de la rangée des stories : sa place, sa cible, son squelette',
     contient('RANGÉE DES STORIES / STORIES ROW') && /place\s+apres-bloc/.test(vue.texte)
     && /cible\s+button/.test(vue.texte) && /espaceCartesPx\s+9/.test(vue.texte)
     && /squelette\.001\s+div\.storiesLeftNavSection--csO9S/.test(vue.texte),
     JSON.stringify((vue.texte.match(/RANGÉE DES STORIES[\s\S]{0,240}/) || [])[0]));
  /* L'ALIGNEMENT DU BLOC SUR LE TITRE (4.23.1). Le banc n'en modélise qu'un
     conteneur : sur la vraie page, seul ce bloc dira si les bords tombent
     juste. Mutant — la ligne retirée du panneau — il ne part jamais. */
  ok('…le bloc de l\'alignement : la marge du titre, celles de nos contrôles, la colonne',
     contient('ALIGNEMENT DU BLOC / BLOCK ALIGNMENT') && /margeTitrePx\s+12/.test(vue.texte)
     && /margeDroitePx\s+5/.test(vue.texte) && /colonnePx\s+223/.test(vue.texte),
     JSON.stringify((vue.texte.match(/ALIGNEMENT DU BLOC[\s\S]{0,160}/) || [])[0]));
  /* LE LECTEUR PRINCIPAL (4.24.0.2). Le banc ne joint pas Twitch : sur la
     vraie page, seul ce bloc dira ce qui cache la vidéo, et si c'est nous.
     Mutant — la ligne retirée du panneau — il ne part jamais. */
  ok('…le bloc du lecteur principal : ce qui le cache ou le couvre, et la règle de l\'extension en cause',
     contient('LECTEUR PRINCIPAL / MAIN PLAYER')
     && /masquePar\s+div\.hype-train-player-frame display:none/.test(vue.texte)
     && /regle\s+\[class\*="hype-train" i\]/.test(vue.texte)
     && /dessus\s+div\.video-ref-voile fond rgb\(0, 0, 0\)/.test(vue.texte) && /dessusNous\s+false/.test(vue.texte),
     JSON.stringify((vue.texte.match(/LECTEUR PRINCIPAL[\s\S]{0,260}/) || [])[0]));
  /* LA SONDE DE LA SALLE est partie à l'audit (4.24.0.24) : plus de bloc au
     rapport. Ce qu'elle seule mesurait et qui sert encore est passé à la
     salle — la charge : la durée de ses pas et de son écoute, ses tâches
     longues par coupable, le débit et les images perdues de chaque lecteur.
     Mutant — le bloc de la sonde resté au panneau. */
  ok('…plus de bloc de la sonde ; celui de la salle porte sa charge — ses pas, son écoute, ses tâches longues, chaque lecteur',
     !contient('SONDE DE LA SALLE') && !contient('ROOM PROBE')
     && /charge\.pas\s+2\.3 ms en moyenne · 22\.3 au plus · 600 fois/.test(vue.texte)
     && /charge\.ecoute\s+10\.4 ms en moyenne · 21\.9 au plus · 120 fois · 2\.1 ms par paire/.test(vue.texte)
     && /charge\.tachesLongues\s+page 0 · 0 ms ; lecteurs 2 · 130 ms/.test(vue.texte) && /charge\.sorties\s+1/.test(vue.texte)
     && /tuiles\.velmora\.debitKbps\s+3400/.test(vue.texte) && /tuiles\.velmora\.imagesPerdues\s+0\.4 % de 36000/.test(vue.texte),
     JSON.stringify((vue.texte.match(/SALLE MULTISTREAM[\s\S]{0,1200}/) || [])[0]));
  /* LA SALLE (4.24.0.6) : c'est par ce bloc qu'on saura, sur le vrai Twitch,
     ce que la grille a choisi et pourquoi la salle s'est fermée — et, depuis
     la 4.24.0.7, combien de nœuds la barre portait. Mutant — la ligne retirée
     du panneau. */
  ok('…le bloc de la salle : sa grille, son banc, ce que chaque tuile a répondu, pourquoi elle s\'est fermée, ses nœuds',
     contient('SALLE MULTISTREAM / MULTISTREAM ROOM')
     && /grille\s+1×2 · 791×444/.test(vue.texte) && /banc\s+orvik/.test(vue.texte)
     && /tuiles\.velmora\.ordre\s+son · bouton · ok/.test(vue.texte) && /fermeture\s+echap/.test(vue.texte)
     && /noeuds\.affiches\s+2/.test(vue.texte) && /noeuds\.clics\s+4/.test(vue.texte),
     JSON.stringify((vue.texte.match(/SALLE MULTISTREAM[\s\S]{0,800}/) || [])[0]));
  /* POURQUOI LE RELEVÉ A RECHARGÉ, ET QUEL TÉMOIN A PROUVÉ CHAQUE CLIC.
     Mutants — l'une ou l'autre ligne retirée du rapport — : le vrai Twitch
     ne nous dirait jamais s'il tient son adresse à jour. */
  ok('…la bascule abandonnée et sa raison, et le témoin de chaque clic',
     contient('bascule abandonnée / tab switch dropped')
     && contient('7 onglet(s) dans la page, 6 attendus')
     && contient('bascule (aria-selected) · affiché'),
     JSON.stringify((vue.texte.match(/bascule[^\n]*/g) || [])));
  /* LES RÉVOLUS, ET POURQUOI IL N'Y EN A PAS (4.24.0.36). Mutant — la ligne
     retirée du panneau — : un relevé qui s'est gardé de conclure ressemblerait
     à un relevé qui n'a rien trouvé à rendre. */
  ok('…ce que le relevé a rendu à leur passé — ou pourquoi il ne l\'a pas jugé',
     /rendues à leur passé \/ moved to former\s+non jugé — un onglet en cours n'a pas été lu/.test(vue.texte),
     JSON.stringify((vue.texte.match(/rendues à leur passé[^\n]*/) || [])[0]));
  /* LE RELEVÉ DES CHAÎNES SUIVIES, IMPRIMÉ (4.25.0.5). Le rapport en portait
     les données depuis la 4.25.0.3, et le texte n'en disait rien. Mutant — le
     bloc retiré, ou ce relevé-ci réduit à son horodatage. */
  const blocSuivies = (vue.texte.split('CHAÎNES SUIVIES — RELEVÉ / FOLLOWED-CHANNEL SWEEP')[1] || '').split('\n──')[0];
  const ligneSuivies = (cle, val) => new RegExp(`${cle.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s+${val.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`).test(blocSuivies);
  ok('…le relevé des chaînes suivies a son bloc : quand, qui s\'est rangé, le prochain, et ce que celui de la page a lu',
     ligneSuivies('horodatage', '2026-10-24T09:00:00.000Z') && ligneSuivies('rangé derrière un autre onglet / stood down', '1')
     && ligneSuivies('prochain relevé dans / next sweep in', '690 min')
     && ligneSuivies('relevé de cette page / this page\'s sweep', '184 chaîne(s) · 4 page(s) · complet · fin de liste · 31 s')
     && ligneSuivies('ajoutées · retirées / added · removed', '84 · 2') && ligneSuivies('lots illisibles / unreadable batches', '1'),
     JSON.stringify(blocSuivies));
  /* L'ACCUEIL, IMPRIMÉ (4.26.0.5). Le rapport en portait les données depuis
     la 4.26.0, et le texte n'en disait rien : la 4.26.0.4 demandait la place
     du héros et ses refus, qu'aucun rapport ne pouvait montrer. Un refus sur
     une ligne lisible, et non « [object Object] ». Mutants — le bloc retiré ;
     les refus aplatis tels quels. */
  const blocAccueil = (vue.texte.split('ACCUEIL / HOME PAGE')[1] || '').split('\n──')[0];
  ok('…l\'accueil a son bloc : la place du héros et chaque refus en clair, le voile, l\'amorce, les temps',
     /heros\.place\s+enveloppe/.test(blocAccueil) && /heros\.rejets\s+defileur:vide \(0\/1680 px, flex row\)/.test(blocAccueil)
     && /voile\.levees\.donnees\s+1/.test(blocAccueil) && /chrono\.voile\s+1180/.test(blocAccueil)
     && /amorce\.demandees\s+184/.test(blocAccueil) && !/object Object/.test(blocAccueil), JSON.stringify(blocAccueil));
  /* LES ÉCHÉANCES LUES, RAPPORTÉES AUX CHAÎNES DE L'ONGLET (4.21.0). Mutant —
     la ligne sans ce compte — : le rapport ne dit plus si les dates de Twitch
     se lisent. */
  ok('…et combien de ses chaînes ont donné leur échéance',
     contient('2 chaîne(s) · 1/2 échéance(s) lue(s)'),
     JSON.stringify((vue.texte.match(/onglet gifts[^\n]*/) || [])[0]));
  /* L'ÉTAPE DE DÉMARRAGE FIGURE AUSSI QUAND TOUT VA BIEN. Un champ qu'on ne
     voit que le jour de la panne ne se compare à rien : il faut savoir qu'il
     aurait dû être là pour remarquer qu'il manque. Ici il vaut « pret », ne
     dit rien de neuf, et c'est précisément ce qui rend lisible le rapport où
     il vaut autre chose. Même raison pour le bloc HORS PAGE. */
  ok('…l\'étape de démarrage et le bloc HORS PAGE, MÊME sur un rapport réussi',
     contient('démarrage / boot') && contient('pret (812 ms)')
     && contient('DIAGNOSTIC HORS PAGE') && contient('worker — âge'),
     JSON.stringify((vue.texte.match(/démarrage \/ boot.*/) || [])[0]));

  /* LA PROMESSE, TENUE PAR UN CONTRÔLE. Les logins de la fixture n'ont AUCUNE
     raison d'apparaître : le rapport ne transporte que des comptes. Si l'un
     d'eux s'y trouve, c'est qu'une liste personnelle a été ajoutée — et c'est
     exactement ce que cette assertion existe pour interdire. */
  const fuites = ['alpha', 'beta', 'gamma', 'delta'].filter(l => contient(l));
  ok('le rapport ne contient AUCUNE liste personnelle — seulement des comptes',
     fuites.length === 0, `fuites : ${JSON.stringify(fuites)}`);
  /* …ET CE QU'IL NOMME QUAND MÊME (4.24.0.6) : les chaînes ouvertes dans la
     page par l'aperçu ou la salle. Mutant — la phrase retirée — :
     l'en-tête promettrait plus que le fichier ne tient. */
  ok('…et il le dit lui-même, dans les deux langues, en tête de fichier — y compris ce qu\'il nomme',
     contient('AUCUNE LISTE PERSONNELLE') && contient('NO PERSONAL LISTS')
     && contient('Il nomme en') && contient('It does name the channels'));

  /* ── COPIER ────────────────────────────────────────────────────────────
     LES DEUX VOIES, L'UNE APRÈS L'AUTRE (4.33.0.17). Le banc comptait sur
     l'absence de navigator.clipboard en file:// pour éprouver le repli —
     sélection du textarea puis execCommand ; Chromium 159 l'y sert, et le
     contrôle ne regardait plus la voie qui s'exécute. On la choisit donc :
     refusée d'abord, puis accordée. */
  const presse = (accordee) => page.evaluate(async (accordee) => {
    let copie = null;
    document.getElementById('rapport-note').textContent = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (t) => { if (!accordee) throw new DOMException('refusé', 'NotAllowedError'); copie = t; } } });
    document.execCommand = (cmd) => {
      if (accordee) return false;
      if (cmd === 'copy') { copie = document.getElementById('rapport-zone').value; return true; }
      return false;
    };
    document.getElementById('rapport-copier').click();
    const n = document.getElementById('rapport-note');
    for (let i = 0; i < 40 && (copie === null || !n.textContent); i++) await new Promise(r => setTimeout(r, 50));
    return { copie, note: n.textContent, visible: n.getClientRects().length > 0 && n.checkVisibility() };
  }, accordee);
  const copies = [await presse(false), await presse(true)];
  ok('« Copier » met le rapport ENTIER dans le presse-papier, et le confirme — presse-papier refusé ou accordé',
     copies.every((c) => c.copie === vue.texte && c.visible && c.note.length > 0),
     JSON.stringify(copies.map((c) => ({ egal: c.copie === vue.texte, note: c.note }))));

  /* ── ACTUALISER ────────────────────────────────────────────────────────
     Le rapport date l'instant où on le lit, pas celui où le panneau s'est
     ouvert. Le bouton doit donc REDEMANDER à la page, pas réafficher ce qu'il
     a déjà — c'est toute la différence entre actualiser et ne rien faire. */
  const actualise = await page.evaluate(async () => {
    const avant = window.__envois.filter(m => m.rapport).length;
    window.__rapport.compteurs.visites = 999;      // la page a changé entre-temps
    document.getElementById('rapport-actualiser').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 60 && !/999/.test(zone.value); i++) await new Promise(r => setTimeout(r, 50));
    return { demandes: window.__envois.filter(m => m.rapport).length - avant,
             frais: /999/.test(zone.value) };
  });
  ok('« Actualiser » redemande à la page, et affiche la mesure neuve',
     actualise.demandes >= 1 && actualise.frais, JSON.stringify(actualise));

  /* ── FERMER ────────────────────────────────────────────────────────────
     La vue recouvre tout : si elle ne se referme pas, le panneau est perdu. */
  const rapportFerme = await page.evaluate(async () => {
    document.getElementById('rapport-fermer').click();
    await new Promise(r => setTimeout(r, 50));
    const r = document.getElementById('rapport');
    return { attribut: !r.open, hauteur: Math.round(r.getBoundingClientRect().height) };
  });
  ok('« Fermer » rend le panneau, et la vue n\'occupe plus aucune place',
     rapportFerme.attribut === true && rapportFerme.hauteur === 0,
     JSON.stringify(rapportFerme));

  /* ── IL DOIT MARCHER QUAND RIEN NE MARCHE ──────────────────────────────
     C'est son seul moment utile : sans réponse de la page, le rapport doit
     tout de même porter l'environnement et dire POURQUOI le reste manque. */
  const sansPage = await page.evaluate(async () => {
    window.__panne = 'fond';
    document.getElementById('btn-rapport').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 160 && !/TRANSPORT/.test(zone.value); i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    window.__panne = null;
    return zone.value;
  });
  ok('sans réponse de la page, le rapport existe quand même et dit pourquoi',
     /ENVIRONNEMENT/.test(sansPage) && /Receiving end does not exist/.test(sansPage)
     && /did not fully answer/.test(sansPage),
     JSON.stringify((sansPage || '').slice(-180)));
  /* CE QUE LE RAPPORT D'ÉCHEC DOIT PORTER, et ne portait pas. Le rapport
     envoyé par un utilisateur tenait en quinze lignes : environnement,
     transport, « la page n'a pas répondu ». Or trois sources répondaient à cet
     instant-là — le worker, le pont, et le panneau lui-même — et aucune
     n'était consignée. Un rapport vide le jour de la panne ne sert à
     personne : c'est le seul jour où il sert. */
  ok('…et il porte le bloc HORS PAGE, avec la trace des essais',
     /DIAGNOSTIC HORS PAGE/.test(sansPage)
     && /essais \/ attempts\s+#0 fond/.test(sansPage)
     && /#3 fond/.test(sansPage),
     JSON.stringify((sansPage.match(/essais.*/) || [])[0]));
  ok('…et l\'état du worker, demandé SANS passer par le pont',
     /worker — ponts\s+injoignable \(fond\)/.test(sansPage),
     JSON.stringify((sansPage.match(/worker — ponts.*/) || [])[0]));

  /* ── LE DÉMARRAGE INACHEVÉ ─────────────────────────────────────────────── */
  const sansBoot = await page.evaluate(async () => {
    window.__panne = 'demarrage';
    document.getElementById('rapport-actualiser').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 160 && !/HORS PAGE/.test(zone.value); i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    window.__panne = null;
    return zone.value;
  });
  ok('un démarrage inachevé rend SON JOURNAL D\'ERREURS, seul contenu utile ce jour-là',
     /ERREURS \/ ERRORS \(1\) — démarrage inachevé/.test(sansBoot)
     && /STRINGS\[LANG\] is not defined/.test(sansBoot) && /×2/.test(sansBoot),
     JSON.stringify((sansBoot.match(/ERREURS.*/) || [])[0]));
  ok('…et il dit l\'étape atteinte, dans le bloc ENVIRONNEMENT',
     /démarrage \/ boot\s+i18n — INACHEVÉ/.test(sansBoot),
     JSON.stringify((sansBoot.match(/démarrage \/ boot.*/) || [])[0]));
  ok('…et ce que le monde ISOLATED voyait de la page (jalon, readyState)',
     /page — jalon \/ marker\s+i18n/.test(sansBoot)
     && /page — readyState\s+loading/.test(sansBoot),
     JSON.stringify((sansBoot.match(/page — jalon.*/) || [])[0]));


  /* ── CHAQUE TEXTE DU PANNEAU AU SEUIL AA, DANS LES DEUX THÈMES (4.33.0.14) ──
     Toutes les vues du rail, le mode d'emploi compris, en clair puis en
     sombre, par la mesure commune (cf. mesurerContrastes) : les dégradés
     arrêt par arrêt, les badges translucides sur leur fond composé. Cette
     mesure a trouvé, en clair, la catégorie de la carte « abonné » du mode
     d'emploi à 1,18:1, l'étiquette « OK » à 4,48, la palette des badges
     posée sur un fond plus sombre que celui où le produit les montre (4,13),
     l'onglet actif de la maquette à 4,48. Mutants — le vert d'avant (#1b6b6b)
     ; l'or pâle du sombre gardé en clair ; la palette remise sur le creux. */
  await page.evaluate(() => { const r = document.getElementById('rapport'); if (r?.open) r.close(); });
  const contrastesPanneau = {};
  /* LE GUIDE MESURÉ EST LE GUIDE ENTIER (4.33.0.16) : il se charge par fetch,
     et une mesure prise sur un message d'erreur passerait sans rien dire. */
  const guideMesure = {};
  for (const theme of ['light', 'dark']) {
    await page.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    const vues = await page.evaluate(() => [...document.querySelectorAll('.rail-item')].map((b) => b.dataset.id));
    for (const id of vues) {
      await page.evaluate((x) => [...document.querySelectorAll('.rail-item')].find((b) => b.dataset.id === x).click(), id);
      await wait(page, 500);
      if (id === 'guide') guideMesure[theme] = await page.evaluate(() => document.querySelectorAll('#guide:not([hidden]) .guide-chapitre').length);
      const m = await page.evaluate(mesurerContrastes, { selecteur: 'body *' });
      contrastesPanneau[theme + ' ' + id] = m;
    }
  }
  /* LE MODE D'EMPLOI LIVRÉ (4.33.0.16) A SES ÉCARTS, CONSIGNÉS UN À UN. Il
     est livré tel quel, maquettes et couleurs comprises, et rendu ici comme
     dans sa propre page (mêmes mesures, au centième). La mesure y trouve
     quatorze textes sous le seuil en clair, trois en sombre :
       - le héros de l'accueil (« Votre chaîne n°1 en direct », le nom, le
         titre, la ligne du jeu, « Depuis le début », le badge « Abonné ») :
         la mesure retient le PIRE arrêt de chaque dégradé, et celui-ci
         s'éclaircit à droite en clair, là où rien n'est écrit — vu sur
         capture, le texte est posé sur la partie sombre ;
       - réels, eux : la lettre blanche des avatars sur le vert #00966e
         (3,76, dans les deux thèmes), les rangs en contour du Top 15 (2,19
         pour 3), la flèche « ▲ 2 » (4,41), la série « 7 🔥 » (4,29), le
         badge « Ancien abonné » sur sa carte (4,13).
     Le contenu livré n'est pas retouché par le banc : la liste est exigée
     telle quelle, ni plus ni moins. Un écart de plus fait tomber la ligne ;
     un écart corrigé aussi, pour qu'on le retire d'ici. Les autres vues
     n'en ont aucun. */
  const ECARTS_GUIDE = {
    light: ['d-serie-flamme|7 🔥|4.29', 'd-badge d-badge--exsub|Ancien abonné • 4 MOIS|4.13', 'd-visage|V|3.76', 'd-visage|V|3.76',
            '|Votre chaîne n°1 en direct|1.35', 'd-heros-nom|Nyxaria|1.46', 'd-badge d-badge--sub|Abonné • 9 MOIS|1.16',
            'd-heros-titre|On finit le donjon, puis quest|1.46', 'd-heros-meta|Elden Ring · 1\u00a0243 spectateurs|1.34',
            'd-heros-btn d-heros-btn--sec|⏮ Depuis le début|1.37', 'd-top-rang|1|2.19', 'd-top-rang|2|2.19', 'd-top-rang|3|2.19',
            'd-top-evol d-top-evol--h|▲ 2|4.41'],
    dark: ['d-visage|V|3.76', 'd-visage|V|3.76', 'd-badge d-badge--sub|Abonné • 9 MOIS|4.43'],
  };
  const signe = (e) => `${e.classe}|${e.texte}|${e.r}`;
  const ecartsGuide = Object.fromEntries(['light', 'dark'].map((th) =>
    [th, (contrastesPanneau[`${th} guide`]?.echecs || []).map(signe).sort()]));
  const ecartsConformes = ['light', 'dark'].every((th) =>
    JSON.stringify(ecartsGuide[th]) === JSON.stringify([...ECARTS_GUIDE[th]].sort()));
  const echecsPanneau = Object.entries(contrastesPanneau).filter(([k]) => !k.endsWith(' guide'))
    .flatMap(([k, m]) => m.echecs.map((e) => ({ vue: k, ...e })));
  const mesuresPanneau = Object.values(contrastesPanneau).reduce((n, m) => n + m.mesures, 0);
  ok('chaque texte du panneau tient le seuil AA, dans chaque vue et les deux thèmes — dégradés lus arrêt par arrêt ; le mode d\'emploi livré, ses écarts consignés et eux seuls',
     Object.keys(contrastesPanneau).length >= 20 && mesuresPanneau > 500 && echecsPanneau.length === 0
     && guideMesure.light === 27 && guideMesure.dark === 27 && ecartsConformes,
     JSON.stringify({ vues: Object.keys(contrastesPanneau).length, mesures: mesuresPanneau, guideMesure, echecs: echecsPanneau.slice(0, 8),
                      ecartsGuide: ecartsConformes ? 'conformes' : ecartsGuide,
                      ecartes: Object.values(contrastesPanneau).reduce((o, m) => { for (const [k, v] of Object.entries(m.ecartes)) o[k] = (o[k] || 0) + v; return o; }, {}) }));


  /* ── ET SOUS LA SOURIS (4.33.0.19) ─────────────────────────────────────────
     La mesure ci-dessus prend chaque texte au repos. TROUVÉ À L'ŒIL, sur une
     capture prise juste après un clic : en clair, un bouton gris devient presque
     noir sous la souris, son texte noir dessus. Mesuré ensuite : 3,85:1, et deux
     autres sous le seuil — le violet, dans les deux thèmes (3,26), le rouge en
     sombre (4,25). Les trois genres de boutons, gris, rouge et violet, survolés
     pour de vrai. Mutants — chacun des trois fonds d'avant. */
  const survols = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    const survoler = async (id) => {
      const repos = await page.evaluate((x) => getComputedStyle(document.getElementById(x)).backgroundColor, id);
      await page.hover('#' + id);
      await wait(page, 300);   // la teinte glisse en 150 ms
      const m = await page.evaluate(mesurerContrastes, { selecteur: '#' + id });
      const change = await page.evaluate((x) => getComputedStyle(document.getElementById(x)).backgroundColor, id) !== repos;
      survols.push({ theme, id, mesures: m.mesures, change, echecs: m.echecs.map((e) => e.r) });
    };
    await survoler('btn-rapport');
    await survoler('btn-reset');
    await page.click('#btn-rapport');
    await survoler('rapport-copier');
    await survoler('rapport-fermer');
    await page.evaluate(() => { const r = document.getElementById('rapport'); if (r?.open) r.close(); });
  }
  await page.mouse.move(2, 2);
  ok('…et sous la souris aussi : les boutons gris, rouges et violets changent de fond, et leur texte tient le seuil dans les deux thèmes',
     survols.length === 8 && survols.every((s) => s.mesures === 1 && s.change && s.echecs.length === 0), JSON.stringify(survols));


  /* ── LE TABLEAU, LU PAR UN LECTEUR D'ÉCRAN (4.33.0.14) ────────────────────
     Sa légende — le titre de la vue —, ses en-têtes de colonne, une zone
     nommée qui prend le focus pour défiler au clavier. Mutant — la légende
     vide. (Les réglages, nommés et en « switch », se vérifient au 120, qui
     sert leurs données.) */
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')].find((b) => b.dataset.id === 'scores').click());
  await attendre(page, () => document.querySelectorAll('#tableau th').length > 0, 5000);
  const tableau = await page.evaluate(() => {
    const cadre = document.getElementById('tableau-cadre');
    return { legende: document.querySelector('#tableau caption')?.textContent ?? null, titre: document.getElementById('vue-titre').textContent,
             portees: [...document.querySelectorAll('#tableau th')].map((th) => th.scope),
             region: cadre.getAttribute('role'), nom: document.getElementById(cadre.getAttribute('aria-labelledby'))?.textContent ?? null,
             focus: cadre.tabIndex };
  });
  ok('un tableau a sa légende — le titre de la vue —, ses en-têtes de colonne, et sa zone nommée prend le focus',
     !!tableau.legende && tableau.legende === tableau.titre && tableau.portees.length > 0 && tableau.portees.every((s) => s === 'col')
     && tableau.region === 'region' && tableau.nom === tableau.titre && tableau.focus === 0, JSON.stringify(tableau));

  await page.close();
});

scenario('77. Firefox — le panneau sous un `chrome.*` qui ne rend pas de promesse', async () => {
  /* DEUX NAMESPACES QUI NE SE COMPORTENT PAS PAREIL. Firefox expose
     `browser.*` (promesses) ET `chrome.*` (façade de compatibilité, à
     rappels) ; Chrome n'expose que `chrome.*`, promesses comprises depuis MV3.

     Le panneau appelait `chrome.runtime.sendMessage(…).catch(…)` et
     `chrome.tabs.query(…).then(…)`. Si la façade de Firefox ne rend rien, ces
     deux lignes lèvent une TypeError sur `undefined`, et le panneau n'affiche
     RIEN — pas une section, pas un rapport, pas même un message d'erreur,
     puisque c'est le transport qui casse avant tout affichage.

     JE N'AI PAS PU L'EXÉCUTER : il n'y a pas de Firefox sur cette machine, et
     une extension ne se charge pas dans un navigateur absent. Ce scénario ne
     prétend donc pas dire ce que Firefox FAIT — il exige que le panneau tienne
     dans l'hypothèse la PIRE, celle d'une façade qui ne rend rien. Si Firefox
     est plus généreux, le test reste vrai ; s'il ne l'est pas, il l'était déjà.
     Le code ne dépend plus de la réponse, et c'est tout l'objet. */
  const messages = JSON.parse(
    readFileSync(join(RACINE, '_locales', 'fr', 'messages.json'), 'utf8'));

  const stubFirefox = (msgs) => {
    const T = (k, sub) => {
          const m = msgs[k] ? msgs[k].message : '';
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g,
            (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        };
    const paquet = { ok: true, data: {
      colonnes: ['login', 'score', 'visits', 'last'],
      lignes: [{ login: 'alpha', score: 3.5, visits: 12, last: Date.now() }],
      resume: { chaines: 1, sondes: 1, critiquesCassees: 0, casse: false,
                mesures: 0, evenements: 0, bascules: 0, categories: 0,
                actif: false, complete: false, abonnees: 0 } } };
    /* Le namespace de Firefox : celui dont les promesses sont garanties. */
    const promesses = {
      i18n: { getMessage: T, getUILanguage: () => 'fr' },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: {
        getManifest: () => ({ version: '9.9.9',
                              background: { scripts: ['background.js'] },
                              action: { default_popup: 'panneau.html' } }),
        sendMessage: (m) => {
          if (m.type === 'tse-panneau-etat') {
            return Promise.resolve({ ok: true, ponts: [1], enVol: 0, workerMs: 12 });
          }
          if (m.rapport) {
            return Promise.resolve({ ok: true, data: {
              genere: Date.now(), ancienneteMs: 1000,
              demarrage: { etape: 'pret', dureeMs: 42, etapes: [{ etape: 'pret', ms: 42 }] },
              page: { chemin: '/x', cachee: false, sidebar: true, cartes: 1 },
              langue: { interface: 'fr', page: 'fr' }, mode: { global: false },
              sondes: [], compteurs: { visites: 1 },
              relevesAbonnements: { horodatage: 0, enAttente: false },
              reseau: { pauseGqlMs: 0, appels: 3, echecs: 0 },
              retards: { medianeMs: null, p90Ms: null },
              erreurs: [], bilanErreurs: { total: 0, sources: [] },
              global: { enabled: false },
              journaux: { verrous: [], cycles: [], apercu: [] } } });
          }
          return Promise.resolve(paquet);
        },
      },
    };
    window.browser = promesses;
    /* LA FAÇADE `chrome` DE FIREFOX, dans l'hypothèse pessimiste : elle
       fonctionne par RAPPEL et ne rend rien. C'est précisément ce sur quoi le
       panneau s'appuyait, et ce dont il ne doit plus dépendre. */
    window.chrome = {
      i18n: promesses.i18n,
      runtime: {
        getManifest: promesses.runtime.getManifest,
        sendMessage: (m, cb) => { promesses.runtime.sendMessage(m).then((r) => cb && cb(r)); },
      },
      tabs: { query: (q, cb) => { promesses.tabs.query(q).then((t) => cb && cb(t)); } },
    };
  };

  const page = await browser.newPage({ viewport: { width: 760, height: 580 } });
  const plantages = [];
  page.on('pageerror', (e) => plantages.push(e.message));
  await page.addInitScript(stubFirefox, messages);
  await page.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(page, () => document.querySelectorAll('.rail-item').length > 0, 5000);

  ok('le panneau se construit — aucune exception au chargement',
     plantages.length === 0, JSON.stringify(plantages).slice(0, 200));
  /* LA SECTION D'ACCUEIL NE TRAVERSE PAS LE PONT — c'est le mode d'emploi, et
     il s'affiche justement sans lui. Pour éprouver le transport il faut donc
     demander une section qui l'emprunte, ce qui rend d'ailleurs l'assertion
     plus franche qu'avant : elle nomme ce qu'elle vérifie au lieu de compter
     sur l'ordre du rail. */
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')]
    .find(b => b.dataset.id === 'scores').click());
  await attendre(page, () => document.querySelectorAll('.tableau tbody tr').length > 0, 5000);
  const lignes = await page.evaluate(() =>
    document.querySelectorAll('.tableau tbody tr').length);
  ok('…et une section de données affiche ses lignes, donc le transport a répondu',
     lignes > 0, `${lignes} lignes`);

  await page.evaluate(() => document.getElementById('btn-rapport').click());
  await attendre(page, () => /ENVIRONNEMENT/.test(
    document.getElementById('rapport-zone').value), 6000);
  const texte = await page.evaluate(() => document.getElementById('rapport-zone').value);
  ok('…et le rapport se construit aussi, worker compris',
     /ENVIRONNEMENT/.test(texte) && /worker — ponts\s+1/.test(texte),
     JSON.stringify((texte.match(/worker — ponts.*/) || [])[0]));
  ok('…en lisant le manifeste par le namespace disponible (forme Firefox du fond)',
     /fond \/ background\s+scripts/.test(texte),
     JSON.stringify((texte.match(/fond \/ background.*/) || [])[0]));
  // Une page qui ne dit rien du relevé des suivies : le bloc le dit, sans planter (4.25.0.5).
  ok('…et le relevé des chaînes suivies, jamais fait : « jamais », et aucun dans cette page',
     /FOLLOWED-CHANNEL SWEEP[^]*?horodatage\s+jamais \/ never[^]*?relevé de cette page \/ this page's sweep\s+aucun \/ none/.test(texte),
     JSON.stringify((texte.split('FOLLOWED-CHANNEL SWEEP')[1] || '').slice(0, 600)));

  await page.close();
});

scenario('89. Le panneau dessine — la semaine des visites, la courbe des retards', async () => {
  /* DEUX VUES QUI NE SE TABULENT PAS, et deux pièges qu'elles ont révélés.

     LE PREMIER TIENT AU PANNEAU LUI-MÊME. Il affichait « rien à afficher » dès
     qu'une section ne portait aucune LIGNE — ce qui était vrai tant que toute
     section était un tableau. Le rythme n'en est pas un : sa semaine EST le
     contenu, et il n'a ni colonne ni ligne. La vacuité se juge donc désormais
     sur les deux, et c'est la première chose qu'on éprouve ici.

     LE SECOND EST UN DÉFAUT DE DESSIN, trouvé en photographiant la courbe sur
     un décor réaliste. En abscisse LINÉAIRE, deux relevés lointains — une
     demi-heure, quand la masse tient sous deux minutes — écrasaient toute la
     distribution dans les trois premiers pour cent de la largeur. La cumulée
     ne dégénère pas en ordonnée, mais elle dégénère en abscisse dès que la
     queue est lourde, et une distribution de latences l'est toujours.
     L'assertion qui garde cette porte mesure exactement cela : où tombe la
     médiane sur la largeur du tracé. */
  const semaine = () => {
    const g = Array.from({ length: 7 }, () => new Array(24).fill(0));
    g[3][21] = 9;      // le pic
    g[3][20] = 3;
    g[1][9]  = 1;      // une seule visite : un palier, mais pas le dernier
    return g;
  };
  /* Une masse sous deux minutes et deux traînards à une demi-heure : le décor
     exact qui avait mis la première version de la courbe en défaut. */
  const retards = [];
  for (let i = 0; i < 120; i++) retards.push(2000 + Math.round(i * 900));
  retards.push(1_800_000, 2_100_000);

  const stub = ([msg, grille, retards]) => {
    const T = (k, sub) => {
          const m = msg[k] ? msg[k].message : k;
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g,
            (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        };
    const paquet = (colonnes, lignes, resume, extra) =>
      ({ ok: true, data: { colonnes, lignes, resume, ...(extra || {}) } });
    const trie = retards.slice().sort((a, b) => a - b);
    const q = (p) => trie[Math.min(trie.length - 1, Math.floor(trie.length * p))];
    const REPONSES = {
      rythme: () => paquet([], [], { visites: 13, chaines: 4,
                                     pic: { jour: 3, heure: 21, n: 9 },
                                     premier: Date.now() - 20 * 86_400_000,
                                     dernier: Date.now() }, { grille }),
      lag: () => paquet(['login', 'lag', 'gain', 'ts'],
        retards.map((l, i) => ({ login: 'ch' + i, lag: l, gain: null, ts: Date.now() })),
        { mesures: retards.length, medianeLag: q(0.5), p90Lag: q(0.9),
          gains: 0, medianeGain: null }),
      /* Trois relevés : le tableau les montre, la courbe se tait. Quatre
         marches ne sont pas une distribution. */
      cycles: () => paquet(['login', 'lag', 'gain', 'ts'],
        [{ login: 'a', lag: 1000, gain: null, ts: Date.now() },
         { login: 'b', lag: 2000, gain: null, ts: Date.now() },
         { login: 'c', lag: 3000, gain: null, ts: Date.now() }],
        { evenements: 3, verrous: [] }),
    };
    window.chrome = {
      i18n: { getMessage: T, getUILanguage: () => 'fr' },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: {
        getManifest: () => ({ version: '9.9.9' }),
        sendMessage: (m) => {
          if (m.type === 'tse-panneau-etat') return Promise.resolve({ ok: true, ponts: [1] });
          const f = REPONSES[m.section];
          return Promise.resolve(f ? f() : paquet(['login'], [], {}));
        },
      },
    };
  };

  const messages = JSON.parse(readFileSync(join(RACINE, '_locales', 'fr', 'messages.json'), 'utf8'));
  const page = await browser.newPage({ viewport: { width: 760, height: 580 } });
  page.on('pageerror', erreurDePage);
  await page.addInitScript(stub, [messages, semaine(), retards]);
  await page.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(page, () => document.querySelectorAll('.rail-item').length > 0);

  const aller = async (id) => {
    await page.evaluate((i) => [...document.querySelectorAll('.rail-item')]
      .find((b) => b.dataset.id === i).click(), id);
    await attendre(page, () => document.getElementById('message').hidden
                            || !document.getElementById('visuel').hidden, 6000);
  };

  /* ── LA SEMAINE ────────────────────────────────────────────────────────── */
  await aller('rythme');
  const sem = await page.evaluate(() => {
    const cases = [...document.querySelectorAll('.rythme-grille .rythme-case')];
    const palier = (el) => {
      const m = /rythme-case--(\d)/.exec(el.className);
      return m ? Number(m[1]) : 0;
    };
    return {
      cases: cases.length,
      // Ceux de la grille : le mode d'emploi, chargé ou non selon le navigateur, en dessine aussi.
      jours: document.querySelectorAll('#visuel .rythme-jour').length,
      heures: [...document.querySelectorAll('#visuel .rythme-heure')].filter(e => e.textContent).length,
      paliers: cases.map(palier),
      barres: document.querySelectorAll('.rythme-barre').length,
      hauteurs: [...document.querySelectorAll('.rythme-barre')].map(b => parseFloat(b.style.height)),
      messageCache: document.getElementById('message').hidden,
      tableauCache: document.getElementById('tableau-cadre').hidden,
      infobulle: cases.filter(c => c.title).length,
    };
  });
  ok('la semaine se dessine : sept jours, vingt-quatre heures, cent soixante-huit cases',
     sem.cases === 168 && sem.jours === 7 && sem.heures === 8, JSON.stringify(
       { cases: sem.cases, jours: sem.jours, heures: sem.heures }));
  /* SANS CETTE ASSERTION, LE PANNEAU DIRAIT « RIEN À AFFICHER » AU-DESSUS
     D'UNE GRILLE PLEINE. C'est le défaut que la section a révélé : la
     vacuité se jugeait sur les seules lignes. */
  ok('…une section sans tableau n\'est pas une section vide',
     sem.messageCache === true && sem.tableauCache === true, JSON.stringify(
       { message: sem.messageCache, tableau: sem.tableauCache }));
  const pleins = sem.paliers.filter((p) => p > 0);
  ok('…et les paliers distinguent le vide, le peu et le pic',
     sem.paliers.filter((p) => p === 4).length === 1
     && pleins.length === 3
     && pleins.filter((p) => p > 0 && p < 4).length === 2,
     JSON.stringify(sem.paliers.filter(Boolean)));
  ok('…chaque case porte sa valeur en infobulle, la couleur n\'étant pas une donnée',
     sem.infobulle === 168, `${sem.infobulle} case(s) sur 168`);
  /* LE PROFIL EST LA PROJECTION DE LA GRILLE, et non un second dessin : la
     colonne de 21 h pèse neuf visites, celle de 9 h une seule. */
  ok('le profil horaire projette la grille : 21 h domine 9 h dans le même rapport',
     sem.barres === 24 && sem.hauteurs[21] === 100
     && Math.abs(sem.hauteurs[9] - 100 / 9) < 0.5,
     JSON.stringify({ h21: sem.hauteurs[21], h9: sem.hauteurs[9] }));

  /* ── LA COURBE ─────────────────────────────────────────────────────────── */
  await aller('lag');
  const cb = await page.evaluate(() => {
    const svg = document.querySelector('.courbe');
    if (!svg) return null;
    const d = svg.querySelector('.courbe-trait').getAttribute('d');
    const pts = d.split(/[ML]/).filter(Boolean)
      .map((p) => p.split(',').map(Number));
    const verticales = [...svg.querySelectorAll('.courbe-repere')]
      .filter((l) => l.getAttribute('x1') === l.getAttribute('x2'))
      .map((l) => Number(l.getAttribute('x1'))).sort((a, b) => a - b);
    return { pts, verticales,
             graduations: [...svg.querySelectorAll('.courbe-texte')].map(t => t.textContent) };
  });
  ok('la courbe existe et ne redescend jamais : une cumulée ne peut que monter',
     cb !== null && cb.pts.every((p, i) => i === 0 || p[1] <= cb.pts[i - 1][1] + 0.05),
     cb ? `${cb.pts.length} points` : '(aucune courbe)');
  ok('…elle atteint le bord droit à 100 %, sans diagonale de fermeture',
     cb.pts[cb.pts.length - 1][0] === 540 && cb.pts[cb.pts.length - 1][1] === 10,
     JSON.stringify(cb.pts[cb.pts.length - 1]));
  /* L'ASSERTION QUI GARDE L'AXE. Sur ce décor, la médiane vaut environ une
     minute et le maximum trente-cinq : en abscisse linéaire elle tomberait à
     moins de trois pour cent de la largeur, illisible. En logarithmique elle
     se pose au-delà du tiers. Le seuil est choisi loin des deux valeurs pour
     que l'assertion dise « lisible » et non « exactement ceci ». */
  const largeur = 540 - 6;
  ok('…et deux traînards n\'écrasent pas la masse : la médiane reste lisible',
     cb.verticales.length === 2 && (cb.verticales[0] - 6) / largeur > 0.25,
     JSON.stringify(cb.verticales.map((x) => Math.round((x - 6) / largeur * 100) + ' %')));
  // Intl.DurationFormat (4.33.0.10) écrit « 1 min » avec une espace insécable : nz la normalise.
  ok('…l\'axe est gradué en durées rondes, pas en puissances de dix',
     cb.graduations.some((t) => /^1 min$/.test(nz(t))) && !cb.graduations.some((t) => /00$/.test(t)),
     JSON.stringify(cb.graduations));

  /* ── SOUS CINQ RELEVÉS, PAS DE COURBE ──────────────────────────────────── */
  await aller('cycles');
  const maigre = await page.evaluate(() => ({
    courbe: !!document.querySelector('.courbe'),
    lignes: document.querySelectorAll('.tableau tbody tr').length,
  }));
  ok('trois relevés se tabulent et ne se courbent pas',
     maigre.courbe === false && maigre.lignes === 3, JSON.stringify(maigre));
  await page.close();
});

scenario('96. Le mode d\'emploi — la première vue, et la seule qui n\'ait besoin de rien', async () => {
  /* ── CE QUE CE SCÉNARIO ATTRAPE, ET POURQUOI IL A FALLU L'ÉCRIRE ──────────
     Le panneau n'était jusqu'ici éprouvé que par le CONTRAT DE DONNÉES : le
     scénario 69 vérifie que la page rend bien les colonnes que panneau.js sait
     peindre, et la parité vérifie que chaque clé demandée existe dans les
     douze fiches. Ni l'un ni l'autre n'ouvre la page. Personne, donc, ne
     regardait ce que panneau.html affiche — et un mode d'emploi est
     précisément le genre de chose qui peut se casser en silence : un nœud
     perdu ne lève rien, un chapitre vide rend un bloc blanc.

     On l'ouvre donc pour de vrai, en remplaçant `chrome.*` par un bouchon qui
     lit les VRAIES fiches de _locales. Le bouchon n'a aucun onglet à offrir,
     ce qui est le cas de figure exact que cette vue existe pour couvrir :
     quelqu'un qui vient d'installer l'extension et clique sur son icône.

     LE GUIDE DE LA 4.33.0.16 N'EST PLUS DANS LES FICHES. Il a été écrit d'un
     bloc, en douze pages HTML, et il est livré tel quel : tests/outils/guide.mjs en
     relève l'arbre dans guide/<locale>.json, que le panneau construit nœud
     par nœud (Trusted Types lui interdit d'analyser du HTML). Ce scénario ne
     juge donc plus la rédaction, qui n'est pas la sienne : il exige que ce qui
     s'affiche soit CE QUI A ÉTÉ LIVRÉ, nœud pour nœud, dans les douze
     langues — et que ce texte reste lié au produit qu'il décrit. */
  const URL_PANNEAU = pathToFileURL(join(RACINE, 'panneau.html')).href;
  const fiche = (loc) => JSON.parse(
    readFileSync(join(RACINE, '_locales', loc, 'messages.json'), 'utf8'));
  const LOCALES = readdirSync(join(RACINE, '_locales')).sort();
  const GUIDES = Object.fromEntries(LOCALES.map((loc) => [`guide/${loc}.json`,
    readFileSync(join(RACINE, 'guide', `${loc}.json`), 'utf8')]));
  const guideDe = (loc) => JSON.parse(GUIDES[`guide/${loc}.json`]);

  /* LE GUIDE SE CHARGE PAR fetch, ET CHROMIUM REFUSE fetch EN file://. Le
     bouchon sert donc les fichiers du dépôt eux-mêmes, lus au lancement, à
     l'adresse que le panneau demande — et à celle-là seulement : un nom de
     fichier mal formé (« es-419 » au lieu de « es_419 ») reçoit un 404, comme
     il le recevrait de l'extension. Chaque demande est notée. `echecs` fait
     échouer les N premières, `delai` les retarde. */
  const ouvrirPanneau = async (loc, { echecs = 0, delai = 0, attendreGuide = true } = {}) => {
    const p = await browser.newPage({ viewport: { width: 760, height: 600 } });
    p.on('pageerror', erreurDePage);
    /* Le mouvement est refusé pour la durée du relevé de couleurs : l'arc-en-ciel
       du subathon traverse toutes les teintes, et comparer dix badges pendant
       qu'un onzième change rendrait le résultat dépendant de l'instant. Le
       relevé fige lui-même les animations (cf. plus bas). */
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.addInitScript((d) => {
      /* Le compteur d'appels est le vrai sujet de la deuxième assertion : il
         dit si cette vue a demandé quoi que ce soit au navigateur. */
      window.__queries = 0;
      window.__guideDemandes = [];
      let echecs = d.echecs;
      const vrai = window.fetch.bind(window);
      window.fetch = async (entree, init) => {
        const u = new URL(typeof entree === 'string' ? entree : entree.url, location.href);
        const m = /\/(guide\/[^/]+)$/.exec(u.pathname);
        if (u.protocol !== 'file:' || !m) return vrai(entree, init);
        window.__guideDemandes.push(m[1]);
        if (d.delai) await new Promise((r) => setTimeout(r, d.delai));
        if (echecs > 0) { echecs--; return new Response('', { status: 404 }); }
        const t = d.guides[m[1]];
        return t ? new Response(t, { status: 200, headers: { 'content-type': 'application/json' } })
                 : new Response('', { status: 404 });
      };
      const table = d.table;
      window.chrome = {
        /* LA SUBSTITUTION EST CELLE DE CHROME : `chrome.i18n.getMessage(cle,
           sub)` remplace « $1 » … « $9 » par les arguments. Un bouchon plus
           simple que la chose qu'il remplace rend vertes des assertions que
           le produit ferait tomber. */
        i18n: { getMessage: (k, sub) => {
          const m = table[k] ? table[k].message : '';
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g,
            (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        },
                getUILanguage: () => d.loc.replace('_', '-') },
        tabs: { query: async () => { window.__queries++; return []; } },
        runtime: { sendMessage: async () => ({ ok: false, erreur: 'absent' }),
                   getManifest: () => ({ version: '0.0.0', action: {}, permissions: [] }) },
      };
    }, { table: fiche(loc), loc, guides: GUIDES, echecs, delai });
    await p.goto(URL_PANNEAU);
    if (attendreGuide) await attendre(p, () => !document.getElementById('guide').hidden, 5000);
    return p;
  };

  /* LE RELEVÉ D'UNE PAGE OUVERTE : l'arbre du guide tel que le DOM le porte,
     dans la forme même du fichier (un texte, ou [nom, attributs | 0,
     ...enfants]), les éléments qui ne sont pas dans leur espace de noms — un
     <path> créé en HTML ne se dessine pas, et ne lève rien —, et ce qu'il faut
     pour lier le texte au produit. La « prose » est le texte hors des
     maquettes : c'est là que le guide nomme ce qu'on voit. */
  const relever = (p) => p.evaluate(() => {
    const SVG = 'http://www.w3.org/2000/svg', HTML = 'http://www.w3.org/1999/xhtml';
    const g = document.getElementById('guide');
    const arbre = (n) => (n.nodeType === Node.TEXT_NODE ? n.data
      : n.nodeType !== Node.ELEMENT_NODE ? null
      : [n.localName, n.attributes.length ? Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])) : 0,
         ...[...n.childNodes].map(arbre).filter((x) => x !== null)]);
    const horsEspace = [...g.querySelectorAll('*')].filter((e) =>
      e.namespaceURI !== (e.closest('svg') ? SVG : HTML)).map((e) => e.localName);
    const prose = (racine, sansTitre = false) => {
      const c = racine.cloneNode(true);
      c.querySelectorAll(sansTitre ? '.d-cadre, h2' : '.d-cadre').forEach((x) => x.remove());
      return c.textContent;
    };
    const chaps = [...g.querySelectorAll('.guide-chapitre')];
    return {
      arbre: [...g.childNodes].map(arbre).filter((x) => x !== null),
      horsEspace,
      titre: document.getElementById('vue-titre').textContent,
      desc: document.getElementById('vue-desc').textContent,
      chapitres: chaps.map((c) => ({ id: c.id, num: (c.querySelector('.guide-num') || {}).textContent || '',
                                     titre: (c.querySelector('h2') || {}).textContent || '',
                                     corps: prose(c, true) })),
      sommaire: [...g.querySelectorAll('.guide-sommaire a')].map((a) => ({
        href: a.getAttribute('href'), n: (a.querySelector('.guide-sommaire-n') || {}).textContent || '' })),
      refs: [...g.querySelectorAll('a.guide-ref')].map((a) => ({ href: a.getAttribute('href'), texte: a.textContent })),
      liensPerdus: [...g.querySelectorAll('a[href]')].filter((a) => {
        const h = a.getAttribute('href');
        const cible = h.startsWith('#') ? document.getElementById(h.slice(1)) : null;
        return !cible || !g.contains(cible) || !cible.classList.contains('guide-chapitre');
      }).map((a) => a.getAttribute('href')),
      prose: prose(g),
      texte: g.textContent,
      groupes: [...document.querySelectorAll('#rail .rail-groupe')].map((h) => h.textContent.trim()).filter(Boolean),
      puces: [...g.querySelectorAll('.guide-p, .guide-liste > li')].filter((e) => e.textContent.trim().startsWith('•')).length,
      lisVides: [...g.querySelectorAll('.guide-liste > li')].filter((e) => !e.textContent.trim()).length,
      largeurPage: document.documentElement.scrollWidth,
      largeurGuide: [g.scrollWidth, g.clientWidth],
    };
  });
  /* Le premier écart entre deux arbres, désigné par son chemin : « égal ou
     pas » ne dirait pas où chercher dans mille nœuds. */
  const ecart = (a, b, chemin = '') => {
    if (typeof a === 'string' || typeof b === 'string') return a === b ? null : `${chemin} : ${JSON.stringify(a).slice(0, 60)} ≠ ${JSON.stringify(b).slice(0, 60)}`;
    if (!Array.isArray(a) || !Array.isArray(b)) return `${chemin} : nœud absent`;
    if (a[0] !== b[0] || JSON.stringify(a[1]) !== JSON.stringify(b[1])) return `${chemin}/${a[0]} : ${JSON.stringify(a[1])} ≠ ${b[0]} ${JSON.stringify(b[1])}`;
    if (a.length !== b.length) return `${chemin}/${a[0]} : ${a.length - 2} enfants ≠ ${b.length - 2}`;
    for (let i = 2; i < a.length; i++) { const e = ecart(a[i], b[i], `${chemin}/${a[0]}[${i - 2}]`); if (e) return e; }
    return null;
  };

  const page = await ouvrirPanneau('en');
  const en = fiche('en');

  /* ── 1. C'EST LA PAGE D'ACCUEIL ──────────────────────────────────────────── */
  const accueil = await page.evaluate(() => ({
    titre: document.getElementById('vue-titre').textContent,
    visible: !document.getElementById('guide').hidden,
    courant: [...document.querySelectorAll('.rail-item')]
      .filter(b => b.getAttribute('aria-current') === 'true').map(b => b.dataset.id),
    premier: document.querySelector('.rail-item').dataset.id,
  }));
  ok('le panneau s\'ouvre sur le mode d\'emploi, et le rail le marque',
     accueil.visible && accueil.titre === en.navGuide.message
     && accueil.courant.length === 1 && accueil.courant[0] === 'guide'
     && accueil.premier === 'guide',
     JSON.stringify(accueil));

  /* ── 2. SANS RIEN DEMANDER À PERSONNE ─────────────────────────────────────
     L'assertion qui porte tout le reste : cette vue doit s'afficher sans
     onglet Twitch. Le compteur est posé sur `tabs.query`, qui est la PREMIÈRE
     chose que fait `demander` — avant même d'envoyer quoi que ce soit au
     service worker. Un court-circuit oublié se voit donc ici, et nulle part
     ailleurs : le panneau afficherait « ouvrez un onglet twitch.tv » en guise
     de bienvenue, ce qui est un message parfaitement fonctionnel. Le seul
     fichier qu'il lit est le sien, celui de sa langue, une fois. */
  const q = await page.evaluate(() => ({ n: window.__queries, demandes: window.__guideDemandes,
                                         message: !document.getElementById('message').hidden }));
  ok('…sans interroger le navigateur, sans réclamer d\'onglet Twitch, en ne lisant que guide/en.json',
     q.n === 0 && q.message === false && JSON.stringify(q.demandes) === '["guide/en.json"]', JSON.stringify(q));

  /* ── 3. CE QUI S'AFFICHE EST CE QUI A ÉTÉ LIVRÉ, DANS LES DOUZE LANGUES ───
     L'arbre du DOM est comparé à celui du fichier, nœud pour nœud, attribut
     pour attribut, texte pour texte : rien d'ajouté, rien de perdu, rien de
     réordonné. Le titre et la description de la vue sont ceux de la page
     livrée (navGuide, descGuide). Chaque page ouverte l'est dans sa langue,
     avec sa fiche : c'est ainsi qu'on voit qu'elle demande le BON fichier —
     « es-419 » se demande « es_419 ». Le japonais et le chinois sont les cas
     les plus éloignés de l'anglais (pas d'espaces entre les mots) : la
     largeur est relevée partout. */
  const releves = {};
  const ecarts = [], entetes = [], debords = [], demandesFausses = [];
  for (const loc of LOCALES) {
    const p = loc === 'en' ? page : await ouvrirPanneau(loc);
    const r = await relever(p);
    const g = guideDe(loc), f = fiche(loc);
    releves[loc] = r;
    const e = ecart(['guide', 0, ...r.arbre], ['guide', 0, ...g.contenu]);
    if (e || r.horsEspace.length) ecarts.push(`${loc} ${e || ''} ${r.horsEspace.length ? 'hors de leur espace : ' + r.horsEspace.slice(0, 5).join(',') : ''}`);
    if (r.titre !== f.navGuide.message || r.titre !== g.titre || r.desc !== f.descGuide.message || r.desc !== g.description) {
      entetes.push(`${loc} « ${r.titre} » / « ${r.desc.slice(0, 40)} »`);
    }
    if (r.largeurPage > 760 || r.largeurGuide[0] > r.largeurGuide[1] + 1) debords.push(`${loc} ${r.largeurPage} ${r.largeurGuide}`);
    const dem = await p.evaluate(() => window.__guideDemandes);
    if (JSON.stringify(dem) !== JSON.stringify([`guide/${loc}.json`])) demandesFausses.push(`${loc} ${JSON.stringify(dem)}`);
    if (p !== page) await p.close();
  }
  ok('le guide affiché est le fichier livré, nœud pour nœud, dans les douze langues — chacune lit le sien',
     LOCALES.length === 12 && ecarts.length === 0 && demandesFausses.length === 0,
     [...ecarts, ...demandesFausses].join(' · '));
  ok('…sous le titre et la description de la page livrée, dans chaque langue',
     entetes.length === 0, entetes.join(' · '));
  ok('…et rien ne déborde en largeur, japonais et chinois compris',
     debords.length === 0, debords.join(' · '));

  /* ── 4. VINGT-SIX CHAPITRES, DANS LEUR ORDRE, ET LEUR SOMMAIRE ────────────
     Chaque chapitre porte son ancre (chap-N), son numéro et un titre, et du
     texte hors de sa maquette ; le sommaire les désigne tous, dans l'ordre,
     sous le même numéro. Les douze langues ont la même charpente : un
     renvoi « chapitre 12 » vise le même chapitre partout. */
  const charpentes = [];
  for (const loc of LOCALES) {
    const r = releves[loc];
    const bons = r.chapitres.length === 27
      && r.chapitres.every((c, i) => c.id === `chap-${i + 1}` && c.num.trim() === String(i + 1)
                                     && c.titre.replace(/^\d+/, '').trim().length > 2 && c.corps.trim().length > 40)
      && r.sommaire.length === 27
      && r.sommaire.every((s, i) => s.href === `#chap-${i + 1}` && s.n.trim() === String(i + 1));
    if (!bons) charpentes.push(`${loc} ${r.chapitres.length} chapitres, ${r.sommaire.length} entrées`);
  }
  ok('vingt-sept chapitres, numérotés et ancrés de 1 à 27, chacun avec un titre et du texte, et le sommaire les suit',
     charpentes.length === 0, charpentes.join(' · '));
  /* LES DOUZE FICHES DU STORE ANNONCENT CE NOMBRE, en toutes lettres. Il y
     était recopié à la main, et rien ne liait la phrase au guide : on le lie
     ici, comme le compte des réglages (117). Le mot change avec le nombre ;
     un chapitre ajouté sans toucher aux fiches fait tomber cette ligne. */
  const VINGT_SEPT = { de: 'siebenundzwanzig Kapiteln', en: 'twenty-seven-chapter', es: 'veintisiete capítulos',
                       es_419: 'veintisiete capítulos', fr: 'vingt-sept chapitres', it: 'ventisette capitoli',
                       ja: '二十七章', pl: 'dwudziestu siedmiu rozdziałach', pt_BR: 'vinte e sete capítulos',
                       pt_PT: 'vinte e sete capítulos', ru: 'двадцати семи глав', zh_CN: '二十七章' };
  const fichesMuettes = Object.entries(VINGT_SEPT).filter(([loc, mot]) => !readFileSync(
    join(RACINE, 'store', `description-${loc.replace('_', '-')}.txt`), 'utf8').includes(mot)).map(([loc]) => loc);
  ok('…et les douze fiches du Store annoncent ce nombre de chapitres',
     releves.en.chapitres.length === 27 && Object.keys(VINGT_SEPT).length === LOCALES.length
     && fichesMuettes.length === 0, fichesMuettes.join(', ') || String(releves.en.chapitres.length));

  /* ── 5. AUCUN NOM DE CLÉ, AUCUNE PUCE RECOPIÉE ────────────────────────────
     Le titre et la description passent encore par les fiches : une clé
     inconnue s'afficherait par son nom, sans erreur et sans console. Le
     corps n'en lit plus aucune, et c'est ce qu'on vérifie aussi — un nom de
     clé dans le texte serait un reste de l'ancien guide. Les listes sont de
     vraies listes : pas de « • » écrit à la main, pas d'élément vide. */
  const fuites = [];
  for (const loc of LOCALES) {
    const r = releves[loc];
    const k = Object.keys(fiche(loc)).filter((c) => r.texte.includes(c) || r.titre.includes(c) || r.desc.includes(c));
    if (k.length || r.puces || r.lisVides) fuites.push(`${loc} ${k.join(',')} puces ${r.puces} vides ${r.lisVides}`);
  }
  ok('aucun nom de clé ne s\'affiche, et les listes sont des listes, dans les douze langues',
     fuites.length === 0, fuites.join(' · '));

  /* ── 6. LES RENVOIS SONT DES LIENS, ET DÉSIGNENT LE BON CHAPITRE ──────────
     Le guide renvoie d'un chapitre à l'autre par des liens (#chap-N) : chacun
     doit viser un chapitre du guide — pas une ancre perdue, pas une page —, et
     afficher le numéro qu'il vise. Un renvoi « chapitre 12 » qui mène au 11
     est pire qu'un renvoi sans lien. */
  const renvoisFaux = [];
  for (const loc of LOCALES) {
    const r = releves[loc];
    if (r.liensPerdus.length) renvoisFaux.push(`${loc} perdus ${r.liensPerdus.join(',')}`);
    if (r.refs.length < 20) renvoisFaux.push(`${loc} ${r.refs.length} renvois`);
    for (const x of r.refs) {
      const n = (/^#chap-(\d+)$/.exec(x.href) || [])[1];
      if (!n || !new RegExp(`(^|\\D)${n}(\\D|$)`).test(x.texte)) renvoisFaux.push(`${loc} ${x.href} « ${x.texte} »`);
    }
  }
  ok('chaque lien du guide vise un de ses chapitres, et chaque renvoi affiche le numéro qu\'il vise',
     renvoisFaux.length === 0, renvoisFaux.slice(0, 10).join(' · '));

  /* ── 6 bis. UN CLIC SUR UN RENVOI MÈNE AU CHAPITRE, DANS LE GUIDE ─────────
     L'ancre fait défiler le conteneur du guide — et lui seul. Une ancre
     défile aussi les ancêtres qui coupent ce qui dépasse : si la vue ou la
     page bougeait, le titre et le rail glisseraient hors du panneau, sans
     barre pour les ramener. On mesure donc la cible ET le décor. */
  const decor = () => page.evaluate(() => {
    const g = document.getElementById('guide');
    const anc = [];
    for (let e = g.parentElement; e; e = e.parentElement) if (e.scrollTop || e.scrollLeft) anc.push(`${e.localName}#${e.id}`);
    return { titre: Math.round(document.getElementById('vue-titre').getBoundingClientRect().top),
             rail: Math.round(document.getElementById('rail').getBoundingClientRect().top),
             fenetre: [scrollX, scrollY], ancetres: anc };
  });
  const enTete = (id) => page.evaluate((i) => {
    const g = document.getElementById('guide'), c = document.getElementById(i);
    return Math.round(c.getBoundingClientRect().top - g.getBoundingClientRect().top);
  }, id);
  const decorAvant = await decor();
  await page.click('#guide .guide-sommaire a[href="#chap-12"]');
  await attendre(page, () => {
    const g = document.getElementById('guide'), c = document.getElementById('chap-12');
    return Math.abs(c.getBoundingClientRect().top - g.getBoundingClientRect().top - 8) <= 2;
  }, 5000).catch(() => {});
  const sommaireVers12 = await enTete('chap-12');
  const decorApres = await decor();
  /* Un renvoi du corps, vers un chapitre plus haut : le défilement remonte. */
  const ref = await page.evaluate(() => {
    const a = [...document.querySelectorAll('#chap-12 a.guide-ref, #chap-13 a.guide-ref, #chap-14 a.guide-ref')]
      .find((x) => Number(x.getAttribute('href').slice(6)) < 12);
    return a ? a.getAttribute('href') : null;
  });
  let refVers = null;
  if (ref) {
    await page.click(`#guide :is(#chap-12, #chap-13, #chap-14) a.guide-ref[href="${ref}"] >> nth=0`);
    await attendre(page, (h) => {
      const g = document.getElementById('guide'), c = document.querySelector(h);
      return Math.abs(c.getBoundingClientRect().top - g.getBoundingClientRect().top - 8) <= 2;
    }, 5000, ref).catch(() => {});
    refVers = await enTete(ref.slice(1));
  }
  const decorFin = await decor();
  ok('un clic au sommaire ou sur un renvoi amène le chapitre en haut du guide, sans bouger ni le titre ni le rail',
     Math.abs(sommaireVers12 - 8) <= 2 && !!ref && Math.abs(refVers - 8) <= 2
     && JSON.stringify(decorApres) === JSON.stringify(decorAvant)
     && JSON.stringify(decorFin) === JSON.stringify(decorAvant) && decorAvant.ancetres.length === 0,
     JSON.stringify({ sommaireVers12, ref, refVers, decorAvant, decorApres, decorFin }));
  await page.evaluate(() => document.getElementById('guide').scrollTo({ top: 0, behavior: 'instant' }));

  /* ── 7. LE GUIDE NOMME CE QU'ON VOIT, AU MOT PRÈS ─────────────────────────
     Une traduction juste d'un libellé qu'on ne trouve pas à l'écran n'aide
     personne. Le guide est livré tel quel et ne lit plus les fiches : ce lien
     n'est plus garanti par construction, il se VÉRIFIE. Chaque groupe du
     rail, chaque bouton et chaque tri que le guide cite doit l'être tel que
     le panneau l'affiche — dans sa prose, hors des maquettes, dans chaque
     langue. */
  const CITES = ['grpGuide', 'grpOptions', 'grpAgenda', 'grpData', 'grpDiag', 'grpGlobal', 'btnReport', 'btnReset',
    'navSemaine', 'navHorsLigne', 'navSubs', 'btnToday', 'btnReplay', 'btnSeeWeek', 'btnRefreshSubs',
    'valNoReplay', 'valLive', 'valPlanned', 'valUnavailable', 'optSalleAuto', 'optZapping', 'optValDiscret',
    'optTriViewers', 'optTriSubs', 'optTriPopular', 'optTriUptime', 'optTriAlpha', 'optTriCostream',
    'optGrpAccueil', 'optValTwitch', 'optValRien', 'navOptions', 'ytTitre', 'ytNom', 'ytAjouter', 'ytOuiAjouter',
    'ytParVous', 'ytParTwitch', 'ytParYoutube', 'ytRetirer', 'ytRelire', 'ytEffacer'];
  /* LES ARCHIVES (4.33.0.27) ont leurs propres tables, hors des fiches : les
     chapitres 22 à 27 citent les pages « Archives » et Repère, et la même
     exigence vaut pour elles. Chaque libellé est cité sans ses variables. */
  const CITES_ARCHIVES = ['archives', 'playlists', 'dernieresVideos', 'dernieresArchives', 'plus', 'moins', 'trierPar',
    'toucheEntree', 'toutLire', 'ouvrirYT', 'marquerVue', 'marquerNonVue', 'retirerCoche', 'partager', 'toutVu',
    'scopeVideo', 'scopePlaylist', 'scopeChannel', 'reel', 'optFuzzy', 'optWhole', 'optTranslate', 'optMeaning',
    'suggestions', 'autoriser', 'nonMerci'];
  const absents = [];
  const sansInsecables = (s) => s.replace(/\u00a0/g, ' ');
  for (const loc of LOCALES) {
    const f = fiche(loc), prose = sansInsecables(releves[loc].prose);
    const a = JSON.parse(readFileSync(join(RACINE, 'archives', 'src', 'langues', `${loc}.json`), 'utf8'));
    for (const k of CITES) if (!prose.includes(sansInsecables(f[k].message))) absents.push(`${loc} ${k} « ${f[k].message} »`);
    for (const k of CITES_ARCHIVES) if (!prose.includes(sansInsecables(a[k]))) absents.push(`${loc} ${k} « ${a[k]} »`);
  }
  ok('dans les douze langues, le guide cite chaque groupe, bouton et tri par son libellé exact',
     absents.length === 0, absents.slice(0, 12).join(' · '));
  /* LE CHAPITRE DU PANNEAU DÉCRIT LE RAIL QUI EST À CÔTÉ : il annonce six
     groupes « dans cet ordre » et les énumère. Les intitulés sont lus dans le
     rail, dans leur ordre d'affichage, et le chapitre — désigné par son
     contenu, le seul à les nommer tous — doit les citer dans CET ordre,
     titre exclu. Déplacer une section sans toucher au texte fait tomber
     cette ligne : une liste qui ne correspond plus à l'écran vaut moins que
     pas de liste. */
  const railFaux = [];
  for (const loc of LOCALES) {
    const r = releves[loc];
    const chap = r.chapitres.find((c) => r.groupes.length && r.groupes.every((x) => c.corps.includes(x)));
    let pos = -1;
    const places = chap ? r.groupes.map((x) => (pos = chap.corps.indexOf(x, pos + 1))) : [];
    if (r.groupes.length !== 6 || !chap || places.some((x) => x < 0)) railFaux.push(`${loc} ${chap ? chap.id : 'aucun chapitre'} ${JSON.stringify(places)}`);
  }
  ok('le chapitre du panneau nomme les six groupes du rail, et dans l\'ordre du rail, dans chaque langue',
     railFaux.length === 0, railFaux.join(' · '));

  /* LA SALLE, LE ZAPPING ET L'ACCUEIL CITENT LA PAGE. Leurs libellés vivent
     dans content.js, dans la langue de Twitch, et non dans les fiches : la
     citation pourrait dériver sans que la parité le voie. On les rend donc
     avec les fonctions mêmes de content.js, pour la langue que chaque fiche
     sert (« es_419 » → « es », « pt_PT » → « pt »), nombre compris — 0,30 ou
     0.30 selon la locale. Le bouton du chat et quatre états du calage, dans
     UN chapitre, celui de la salle ; les rayons, les boutons et « Nouveau »
     de l'accueil, dans la prose du guide — il les répartit entre ses deux
     chapitres de l'accueil. Le zapping est éprouvé avec lui (scénario 231,
     s).

     UN ÉCART CONNU, CONSIGNÉ ET NON CORRIGÉ : le guide livré en portugais
     d'Europe nomme deux rayons à sa façon (« canal n.º 1 », « Enquanto
     estiveste fora ») là où la page, qui n'a qu'un portugais, écrit
     « Seu canal nº 1 ao vivo » et « Enquanto você esteve fora ». Le contenu
     du guide n'est pas retouché par le banc : l'écart est exigé tel quel,
     ni plus ni moins, et le jour où il disparaît, cette ligne demande qu'on
     retire l'exception. */
  const blocStrings = readFileSync(join(RACINE, 'content.js'), 'utf8')
    .match(/const STRINGS = Object\.freeze\(\{[\s\S]*?\n {2}\}\);/)[0];
  const STRINGS_CJ = new Function(`${blocStrings}; return STRINGS;`)();
  const ECARTS_CONNUS = { pt_PT: ['uiAccHeros', 'uiAbsTitre'] };
  const citesPage = [];
  for (const loc of LOCALES) {
    const s = STRINGS_CJ[loc.split('_')[0]];
    if (!s) { citesPage.push(`${loc} : pas de langue dans content.js`); continue; }
    const nb = new Intl.NumberFormat(s.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(0.3);
    const groupes = {
      salle: { uiSalleChatMasquer: s.uiSalleChatMasquer, ecoute: s.uiCalCourt({ cause: 'ecoute', x: 2, m: 6 }),
               confirmer: s.uiCalCourt({ cause: 'confirmer', s: nb, avance: false }),
               verif: s.uiCalCourt({ cause: 'verif' }), uiCalToutCourt: s.uiCalToutCourt },
      accueil: Object.fromEntries(['uiAccHeros', 'uiAccUne', 'uiAccTop', 'uiAccDebut', 'uiAccNouveau', 'uiAccAfficherTout',
                                   'uiAbsTitre', 'uiAbsRevoir', 'uiRangerMasquer', 'uiRangerReafficher'].map((k) => [k, s[k]])),
    };
    for (const [nom, cites] of Object.entries(groupes)) {
      const chaps = releves[loc].chapitres;
      const manquants = (c) => Object.keys(cites).filter((k) => !cites[k] || !c.corps.includes(cites[k]));
      const meilleur = nom === 'salle'
        ? chaps.map(manquants).sort((a, b) => a.length - b.length)[0] || Object.keys(cites)
        : manquants({ corps: releves[loc].prose });
      const attendus = nom === 'accueil' ? (ECARTS_CONNUS[loc] || []) : [];
      if (meilleur.join(',') !== attendus.join(',')) citesPage.push(`${loc} ${nom} : ${meilleur.map((k) => `« ${cites[k]} »`).join(' ') || 'rien ne manque, retirer l\'exception'}`);
    }
  }
  ok('…et les chapitres de la salle et de l\'accueil citent la page telle qu\'elle s\'écrit, dans chaque langue (écart pt_PT consigné)',
     citesPage.length === 0, citesPage.join(' · '));

  /* ── 8. LES MAQUETTES NE SE LISENT NI NE SE CLIQUENT ──────────────────────
     Même règle que la frise et la grille du rythme : la forme pour l'œil, le
     texte pour l'information. Une maquette lue par une synthèse vocale ne
     donnerait qu'une bouillie de pseudos inventés et de durées, et le
     chapitre dit déjà tout en toutes lettres. Une image ne se clique pas non
     plus : un vrai bouton dans une maquette mènerait quelque part. */
  const muettes = await page.evaluate(() => {
    const cadres = [...document.querySelectorAll('#guide .d-cadre')];
    return { n: cadres.length,
             nues: cadres.filter(c => c.getAttribute('aria-hidden') !== 'true').length,
             focusables: cadres.reduce((s, c) => s + c.querySelectorAll('a, button, select, input, textarea, [tabindex], [href], [contenteditable]').length, 0),
             infobulles: cadres.reduce((s, c) => s + c.querySelectorAll('[title]').length, 0),
             texteDedans: cadres.some(c => c.querySelector('.guide-p, .guide-liste')) };
  });
  ok('les maquettes sont masquées à la synthèse vocale, sans rien à cliquer ni à survoler, et ne portent aucun texte du guide',
     muettes.n === 27 && muettes.nues === 0 && muettes.focusables === 0 && muettes.infobulles === 0
     && muettes.texteDedans === false,
     JSON.stringify(muettes));

  /* ── 9. LA PALETTE DES BADGES ─────────────────────────────────────────────
     Treize badges, DOUZE modificateurs, ONZE couleurs, et les deux exceptions
     sont le sujet de l'assertion. Le treizième (4.24.0.37) est le gris de ceux
     qui sont de la session sans diffuser : il manquait au chapitre qui
     promet de les montrer tous.
     Chaque type de badge a sa teinte, choisie par un calcul qui cherche le
     créneau libre le plus large — les recopier ici sans les distinguer
     donnerait une maquette monochrome qui n'explique plus rien. Mais
     « reprise » n'a jamais eu de couleur à lui : c'est la même espèce de
     nouvelle que le basculement, et il porte sa classe. Cette parenté doit
     survivre à la recopie, sinon la maquette contredirait le produit. */
  /* ── LE RELEVÉ FIGE CE QU'IL MESURE, IL NE COMPTE PLUS SUR LE PRODUIT ───
     Cette vue est ouverte sous « mouvement réduit », et jusqu'ici c'était la
     feuille qui arrêtait l'arc-en-ciel, ce qui rendait les dix teintes
     comparables. Depuis la 4.9 le produit le RALENTIT au lieu de l'arrêter —
     un utilisateur a eu raison de le demander — et le relevé redeviendrait
     dépendant de l'instant. Un banc qui s'appuie sur un comportement du
     produit pour tenir sa mesure change de sujet dès que ce comportement
     change ; il doit maîtriser son décor lui-même. */
  await page.evaluate(() => {
    for (const a of document.getAnimations()) a.pause();
  });
  const teintes = await page.evaluate(() => {
    const out = {};
    for (const b of document.querySelectorAll('#guide .d-badge')) {
      const mod = [...b.classList].find(c => c.startsWith('d-badge--'));
      if (mod && !(mod in out)) out[mod] = getComputedStyle(b).color;
    }
    /* La couleur d'un badge SANS modificateur, mesurée et non recopiée : c'est
       la valeur que prend un badge dont la règle n'a pas pris — classe mal
       orthographiée, règle perdue dans une réécriture. Compter les teintes
       distinctes ne le verrait pas (une teinte fausse reste une teinte), et
       c'est pourtant le seul défaut de palette qui arrive vraiment. */
    const temoin = document.createElement('span');
    temoin.className = 'd-badge';
    document.querySelector('#guide .d-badges').appendChild(temoin);
    out.__nu = getComputedStyle(temoin).color;
    temoin.remove();
    return out;
  });
  /* ON RELANCE CE QU'ON A FIGÉ. Le chapitre suivant mesure justement que
     l'arc-en-ciel COURT : laisser les animations en pause ferait échouer une
     assertion qui n'a rien à voir avec celle-ci — le genre d'effet de bord
     qu'un décor mal rendu produit deux scénarios plus loin. */
  await page.evaluate(() => { for (const a of document.getAnimations()) a.play(); });
  const nu = teintes.__nu;
  delete teintes.__nu;
  const mods = Object.keys(teintes);
  const distinctes = new Set(Object.values(teintes));
  ok('douze modificateurs, onze couleurs, aucune par défaut — et « reprise » porte celle du basculement',
     mods.length === 12 && distinctes.size === 11
     && teintes['d-badge--reprise'] === teintes['d-badge--switch']
     && !Object.values(teintes).includes(nu),
     JSON.stringify({ mods: mods.length, distinctes: distinctes.size, nu, teintes }));
  /* ── LE BADGE NEUTRE EST CELUI QUI N'A PAS DE COULEUR ────────────────────
     Le mode d'emploi n'en montrait que dix, et un utilisateur a demandé « tous
     les badges possibles ». Il en manquait deux : l'ancien abonné — même or,
     désaturé — et le NEUTRE, celui qui reprend telle quelle une mention
     ajoutée par Twitch. Le neutre se définit par l'ABSENCE de modificateur ;
     lui en donner un le trahirait, et c'est pourquoi il faut l'asserter
     autrement : il doit porter exactement la couleur par défaut, celle-là même
     qu'aucun des douze autres n'a le droit d'avoir. */
  const neutre = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#guide .d-badge')]
      .find(x => ![...x.classList].some(c => c.startsWith('d-badge--')));
    return b ? { texte: (b.textContent || '').trim(), couleur: getComputedStyle(b).color }
             : null;
  });
  ok('…et le badge neutre porte la couleur par défaut et aucun modificateur',
     !!neutre && neutre.couleur === nu && neutre.texte.length > 0,
     JSON.stringify({ neutre, nu }));
  /* L'ANCIEN ABONNÉ PARTAGE LA TEINTE DE L'ABONNÉ SANS LA COPIER : c'est la
     seule paire de la palette qui se ressemble volontairement, et le dire ici
     empêche qu'une réécriture les confonde tout à fait — ou les sépare. */
  ok('…et « ancien abonné » est un or plus pâle que celui de l\'abonné, non le même',
     teintes['d-badge--exsub'] !== teintes['d-badge--sub']
     && !!teintes['d-badge--exsub'],
     JSON.stringify({ sub: teintes['d-badge--sub'], exsub: teintes['d-badge--exsub'] }));

  /* ── « AUTO » PEINT COMME LE THÈME QU'IL SUIT (4.24.0.37) ─────────────────
     TROUVÉ EN REGARDANT LE GUIDE, PAS EN LISANT LE CODE : au réglage par
     défaut, sur un système clair, le fond suivait prefers-color-scheme et
     les badges non — ils ne lisaient que data-theme, qu'un choix explicite
     pose seul. Le chapitre des badges montrait « Jeux matures » en rose pâle
     sur du blanc. Les teintes d'« Auto » doivent être celles du thème qu'il
     suit, badge par badge ; l'arc-en-ciel, son animation. */
  const paletteSous = async (schema, theme) => {
    await page.emulateMedia({ colorScheme: schema });
    return page.evaluate((t) => {
      const h = document.documentElement;
      const avant = h.getAttribute('data-theme');
      if (t) h.setAttribute('data-theme', t); else h.removeAttribute('data-theme');
      const out = {};
      for (const b of document.querySelectorAll('#guide .d-badge')) {
        const mod = [...b.classList].find((c) => c.startsWith('d-badge--'));
        if (!mod || mod in out) continue;
        const cs = getComputedStyle(b);
        out[mod] = mod === 'd-badge--subathon' ? cs.animationName : cs.color;
      }
      if (avant) h.setAttribute('data-theme', avant); else h.removeAttribute('data-theme');
      return out;
    }, theme);
  };
  const autoClair = await paletteSous('light', null);
  const clair = await paletteSous('dark', 'light');
  const autoSombre = await paletteSous('dark', null);
  const sombre = await paletteSous('light', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  const egales = (a, b) => Object.keys(a).length === 12 && JSON.stringify(a) === JSON.stringify(b);
  ok('thème « Auto » : sur un système clair, les badges prennent les teintes du clair ; sur un sombre, celles du sombre',
     egales(autoClair, clair) && egales(autoSombre, sombre)
     && autoClair['d-badge--costream'] === 'rgb(0, 69, 209)' && autoSombre['d-badge--costream'] === 'rgb(127, 179, 255)',
     JSON.stringify({ autoClair, clair, autoSombre, sombre }));

  /* ── LA MAQUETTE MONTRE CE QUE LE PRODUIT FAIT, Y COMPRIS ICI ───────────
     DEUX TOURS POUR CETTE ASSERTION, ET LA MÊME LEÇON À CHAQUE FOIS. Au
     premier, la feuille du panneau s'annonçait exhaustive — « * { animation:
     none !important } » — alors que le sélecteur universel désigne des
     ÉLÉMENTS : ::before et ::after n'en sont pas, et la barre violette de
     cette maquette continuait de battre sous les yeux de qui demande
     l'immobilité. Au second, la feuille gardait DEUX exceptions annoncées
     « à l'identique de content.js » — un battement calme, un arc-en-ciel
     ralenti — qui ne l'étaient plus, le bloc du produit ayant été retiré.

     LE PANNEAU N'A DONC PLUS DE BLOC NON PLUS, et ce n'est pas seulement pour
     s'aligner : une maquette dont le seul métier est de montrer ce que le
     produit fait ne peut pas garder un régime que le produit a perdu. On
     mesure l'INVARIANCE, comme sur le produit — les deux relevés doivent être
     rigoureusement le même. */
  const barreSous = async (mouvement) => {
    await page.emulateMedia({ reducedMotion: mouvement });
    await wait(page, 200);
    return page.evaluate(async () => {
      const e = document.querySelector('#guide .d-carte--frais');
      if (!e) return null;
      const st = getComputedStyle(e, '::before');
      /* L'amplitude se balaie sur un cycle : lue d'un coup, elle ne dirait que
         la phase où on est tombé, et les deux relevés ne sont jamais en
         phase. */
      const ech = [];
      const duree = parseFloat(st.animationDuration) * 1000 || 1400;
      const fin = performance.now() + duree * 1.1;
      while (performance.now() < fin) {
        const c = getComputedStyle(e, '::before');
        ech.push(parseFloat(c.width) * (new DOMMatrixReadOnly(c.transform).a || 1));
        await new Promise(requestAnimationFrame);
      }
      return { anim: st.animationName, duree: st.animationDuration,
               lMin: +Math.min(...ech).toFixed(2), lMax: +Math.max(...ech).toFixed(2) };
    });
  };
  const barreCalme = await barreSous('reduce');
  const barreVive = await barreSous('no-preference');
  ok('mouvement réduit : la barre de la maquette bat exactement comme sans ce réglage',
     !!barreCalme && !!barreVive
     && barreCalme.anim === barreVive.anim && barreCalme.duree === barreVive.duree
     && Math.abs((barreCalme.lMax - barreCalme.lMin)
                 - (barreVive.lMax - barreVive.lMin)) < 0.15,
     JSON.stringify({ calme: barreCalme, vive: barreVive }));
  /* ET C'EST UN VRAI BATTEMENT DES DEUX CÔTÉS : l'égalité seule serait vraie
     aussi si la maquette était figée en haut comme en bas. */
  ok('…et c\'est bien un battement, celui de la maquette du stream frais',
     barreCalme.anim === 'd-respire'
     && barreCalme.lMax - barreCalme.lMin >= 2,
     JSON.stringify(barreCalme));
  /* ROUGE COMME LE PRODUIT (4.24.0) : le rouge du direct de Twitch, celui
     que la barre de la sidebar prend en repli — la barre, son halo, le
     lavis. Une maquette restée violette expliquerait l'ancienne couleur. */
  const rougeMaquette = await page.evaluate(() => {
    const e = document.querySelector('#guide .d-carte--frais');
    if (!e) return null;
    const st = getComputedStyle(e, '::before');
    return { barre: st.backgroundColor, halo: st.boxShadow,
             lavis: getComputedStyle(e).backgroundImage };
  });
  ok('…et la maquette est rouge, du rouge du direct de Twitch',
     !!rougeMaquette && rougeMaquette.barre === 'rgb(235, 4, 0)'
     && rougeMaquette.halo.startsWith('rgb(235, 4, 0) ')
     && rougeMaquette.lavis.includes('rgba(235, 4, 0, 0.18) 0%')
     && rougeMaquette.lavis.includes('rgba(235, 4, 0, 0.06) 40%'),
     JSON.stringify(rougeMaquette));
  /* LE CO-STREAM COMME LE PRODUIT (4.24.0.33) : plus de pastille sur
     l'avatar ; la barre et, au milieu, son curseur — depuis la 4.24.0.34, la
     gélule au repos de la barre latérale, sa forme, sa couleur et son ▶
     découpé. Une maquette qui garderait la pastille, ou la languette,
     expliquerait ce qui n'est plus. Le guide de la 4.33.0.16 montre le
     groupe : deux cartes soudées par UNE barre, la leur effacée, et la
     gélule posée au milieu du bloc. */
  const coMaquette = await page.evaluate(() => {
    const b = document.querySelector('#guide .d-cs-bloc');
    const n = b?.querySelector(':scope > .d-noeud'), barre = b?.querySelector(':scope > .d-cs-barre');
    const cartes = b ? [...b.querySelectorAll(':scope > .d-carte--costream')] : [];
    const pastilles = document.querySelectorAll('#guide .d-collab').length;
    if (!b || !n || !barre) return { bloc: !!b, noeud: !!n, barre: !!barre, pastilles };
    const rb = b.getBoundingClientRect(), rn = n.getBoundingClientRect(), cs = getComputedStyle(n);
    return { bloc: true, noeud: true, pastilles, cartes: cartes.length,
             barresCartes: cartes.map((c) => getComputedStyle(c, '::before').display),
             barre: getComputedStyle(barre).backgroundColor, fond: cs.backgroundColor,
             forme: `${rn.width}×${rn.height} ${cs.borderTopLeftRadius} ${cs.borderTopRightRadius}`,
             gauche: rn.left - rb.left, milieu: (rn.top + rn.bottom) / 2 - (rb.top + rb.bottom) / 2,
             triangle: n.firstElementChild ? getComputedStyle(n.firstElementChild).clipPath : null };
  });
  ok('…et le co-stream s\'y montre comme dans la barre : deux cartes, une seule barre, la gélule « ▶ » au milieu, plus de pastille',
     coMaquette.bloc && coMaquette.noeud && coMaquette.pastilles === 0
     && coMaquette.cartes === 2 && coMaquette.barresCartes.every((d) => d === 'none')
     && coMaquette.barre === 'rgb(245, 197, 24)' && coMaquette.fond === coMaquette.barre
     && coMaquette.forme === '9×18 4.5px 4.5px' && Math.abs(coMaquette.gauche) <= 0.5
     && Math.abs(coMaquette.milieu) <= 0.5 && coMaquette.triangle === 'polygon(16% 6%, 96% 50%, 96% 50%, 16% 94%)',
     JSON.stringify(coMaquette));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  /* ── 10. L'ARC-EN-CIEL COURT VRAIMENT ─────────────────────────────────────
     Le badge de subathon est le seul qui n'ait pas de couleur : il les
     traverse toutes. Au repos — mouvement refusé — il vaut le cyan qu'on vient
     de compter ; mouvement autorisé, il doit CHANGER. Sans cette assertion, une
     animation supprimée laisserait un badge cyan parfaitement plausible. */
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const teinteSub = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('#guide .d-badge--subathon')).color);
  const t1 = await teinteSub();
  await wait(page, 400);
  const t2 = await teinteSub();
  ok('…et le badge de subathon les traverse toutes, en mouvement',
     t1 !== t2, `${t1} → ${t2}`);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  /* ── 11. ÇA DÉFILE DEDANS, PAS DEHORS ─────────────────────────────────────
     Une popup de barre d'outils ne défile pas : elle est bornée par le
     navigateur, et ce qui dépasse est simplement coupé — sans barre, sans
     erreur, sans rien. Un guide de trois mille pixels de haut dans un conteneur
     qui ne défile pas, ce sont douze chapitres sur treize invisibles. */
  const defile = await page.evaluate(() => {
    const g = document.getElementById('guide');
    return { haut: g.scrollHeight, visible: g.clientHeight,
             page: document.documentElement.scrollHeight,
             largeurPage: document.documentElement.scrollWidth,
             largeurGuide: [g.scrollWidth, g.clientWidth] };
  });
  ok('le guide défile pour son compte, et rien ne déborde en largeur',
     defile.haut > defile.visible * 3 && defile.page <= 600
     && defile.largeurPage <= 760 && defile.largeurGuide[0] <= defile.largeurGuide[1] + 1,
     JSON.stringify(defile));

  /* ── 12. IL SE RANGE, ET IL REVIENT ───────────────────────────────────────
     Le guide est posé dans la même vue que les tableaux. S'il ne se range pas
     en partant, il resterait affiché SOUS la section suivante — et comme
     celle-ci échoue faute d'onglet, on aurait un message d'erreur posé sur un
     mode d'emploi. Revenir ne relit pas le fichier : il a été lu une fois,
     et le repose en haut — on le quitte descendu à mi-hauteur. */
  const descendu = await page.evaluate(() => {
    const g = document.getElementById('guide');
    g.scrollTo({ top: g.scrollHeight / 2, behavior: 'instant' });
    return g.scrollTop;
  });
  await page.click('.rail-item[data-id="scores"]');
  await attendre(page, () => document.getElementById('guide').hidden, 5000);
  const parti = await page.evaluate(() => ({
    guide: document.getElementById('guide').hidden,
    message: !document.getElementById('message').hidden,
    queries: window.__queries,
  }));
  await page.click('.rail-item[data-id="guide"]');
  await attendre(page, () => !document.getElementById('guide').hidden, 5000);
  const revenu = await page.evaluate(() => ({
    guide: !document.getElementById('guide').hidden,
    chapitres: document.querySelectorAll('#guide .guide-chapitre').length,
    message: !document.getElementById('message').hidden,
    haut: document.getElementById('guide').scrollTop,
    demandes: window.__guideDemandes.length,
  }));
  ok('une autre section le range et demande la page ; y revenir le repose intact, en haut, sans relire le fichier',
     parti.guide === true && parti.message === true && parti.queries > 0
     && revenu.guide === true && revenu.chapitres === 27 && revenu.message === false
     && descendu > 0 && revenu.haut === 0 && revenu.demandes === 1,
     JSON.stringify({ descendu, parti, revenu }));
  await page.close();


  /* ── 13. UN FICHIER QUI NE VIENT PAS SE DIT, ET SE REDEMANDE ──────────────
     Le guide est le seul texte du panneau qui ne soit pas dans les fiches :
     s'il ne se charge pas, la première vue serait une page blanche, sans
     erreur ni console. Le panneau dit donc ce qui manque — le message de la
     fiche, suivi du motif du navigateur, mot pour mot — et ne garde pas
     l'échec en mémoire : y revenir redemande le fichier. Sans exception qui
     remonte : le compteur de `pageerror` est celui du scénario. */
  const pe = await ouvrirPanneau('en', { echecs: 1, attendreGuide: false });
  await attendre(pe, () => !document.getElementById('message').hidden, 5000).catch(() => {});
  const echoue = await pe.evaluate(() => ({
    message: document.getElementById('message').hidden ? null : document.getElementById('message-texte').textContent,
    bouton: !document.getElementById('message-bouton').hidden,
    guide: !document.getElementById('guide').hidden,
    enfants: document.getElementById('guide').childElementCount,
    courant: document.querySelector('.rail-item[aria-current="true"]')?.dataset.id,
    queries: window.__queries,
  }));
  ok('le guide qui ne se charge pas le dit, avec le motif, sans exception ni demande à la page',
     echoue.message === `${en.stateGuideMissing.message} (guide/en.json : 404)` && !echoue.bouton
     && !echoue.guide && echoue.enfants === 0 && echoue.courant === 'guide' && echoue.queries === 0,
     JSON.stringify(echoue));
  await pe.click('.rail-item[data-id="scores"]');
  await attendre(pe, () => document.getElementById('message-texte').textContent !== '' && document.querySelector('.rail-item[aria-current="true"]')?.dataset.id === 'scores', 5000);
  await pe.click('.rail-item[data-id="guide"]');
  await attendre(pe, () => !document.getElementById('guide').hidden, 5000).catch(() => {});
  const repris = await pe.evaluate(() => ({
    guide: !document.getElementById('guide').hidden,
    chapitres: document.querySelectorAll('#guide .guide-chapitre').length,
    message: !document.getElementById('message').hidden,
    demandes: window.__guideDemandes,
  }));
  ok('…et y revenir le redemande, et l\'affiche',
     repris.guide && repris.chapitres === 27 && !repris.message
     && JSON.stringify(repris.demandes) === '["guide/en.json","guide/en.json"]',
     JSON.stringify(repris));
  await pe.close();

  /* ── 14. PARTI AVANT QU'IL ARRIVE, IL NE S'IMPOSE PAS ─────────────────────
     Le fichier arrive après coup. Qui a cliqué une autre section entre-temps
     doit la garder : un guide qui se poserait par-dessus une section choisie
     — ou un « mode d'emploi introuvable » sur la mauvaise vue — serait une
     vue qui change sous les yeux. Les deux issues sont jouées : un échec
     arrivé après le départ, puis, revenu et reparti aussitôt, un succès
     arrivé après le départ. Revenir enfin l'affiche sans le relire. */
  const pr = await ouvrirPanneau('en', { delai: 700, echecs: 1, attendreGuide: false });
  const vue = () => pr.evaluate(() => ({
    guide: !document.getElementById('guide').hidden,
    enfants: document.getElementById('guide').childElementCount,
    courant: document.querySelector('.rail-item[aria-current="true"]')?.dataset.id,
    titre: document.getElementById('vue-titre').textContent,
    message: document.getElementById('message-texte').textContent,
    demandes: window.__guideDemandes.length,
  }));
  await pr.click('.rail-item[data-id="scores"]');
  await wait(pr, 1200);
  const apresEchec = await vue();
  await pr.click('.rail-item[data-id="guide"]');
  await pr.click('.rail-item[data-id="scores"]');
  await wait(pr, 1200);
  const apresSucces = await vue();
  await pr.click('.rail-item[data-id="guide"]');
  await attendre(pr, () => !document.getElementById('guide').hidden, 5000).catch(() => {});
  const ensuite = await vue();
  const resteSurScores = (v, n) => !v.guide && v.enfants === 0 && v.courant === 'scores'
    && v.titre === en.navScores.message && !v.message.includes(en.stateGuideMissing.message) && v.demandes === n;
  ok('un guide arrivé après qu\'on est parti — en échec ou en succès — ne se pose pas sur la section choisie ; y revenir l\'affiche sans le relire',
     resteSurScores(apresEchec, 1) && resteSurScores(apresSucces, 2)
     && ensuite.guide && ensuite.enfants > 0 && ensuite.courant === 'guide' && ensuite.demandes === 2,
     JSON.stringify({ apresEchec, apresSucces, ensuite }));
  await pr.close();
});

/* ═════════ LE PANNEAU PAR-DESSUS LA PAGE ═════════════════════════════════
   La roue ouvre le panneau dans un CADRE posé sur Twitch. Ce qui se vérifie ici
   n'est pas le panneau — les scénarios 69 à 120 s'en chargent — mais le cadre :
   son adresse, sa taille, et les quatre façons d'en sortir.

   L'ADRESSE EST LE POINT SENSIBLE. content.js tourne en monde MAIN : il n'a pas
   « chrome.runtime », donc pas « getURL ». Elle lui arrive par un message, et un
   message est quelque chose que N'IMPORTE QUEL script de la page peut émettre.
   Sans filtre, une page hostile ferait charger SON adresse dans un cadre qui a
   l'air du nôtre — c'est-à-dire un hameçonnage avec notre décor autour. */
scenario('122. Le panneau incrusté — son adresse, sa taille, et comment on en sort', async () => {

  const page = await fresh();
  /* UNE FENÊTRE ASSEZ GRANDE POUR LE CADRE. Il fait 1100 × 760 et se borne à
     la fenêtre : mesuré dans une fenêtre par défaut, il rendait 696 px de haut
     et l'assertion aurait décrit le décor plutôt que le produit. */
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                             viewers: 900, game: 'G', tags: [] } };
    window.__addCard('alpha', 'G', '900');
  });
  await wait(page, 1500);

  /* ── AVANT L'ADRESSE, RIEN NE S'OUVRE ────────────────────────────────── */
  const sansUrl = await page.evaluate(async () => {
    document.getElementById('tse-roue').click();
    await new Promise((r) => setTimeout(r, 60));
    return !!document.getElementById('tse-incruste');
  });
  ok('sans adresse, le clic n\'ouvre pas un cadre vide',
     sansUrl === false, String(sansUrl));

  /* ── UNE ADRESSE QUI N'EST PAS CELLE D'UNE EXTENSION EST REFUSÉE ─────── */
  const hostile = await page.evaluate(async () => {
    for (const url of ['https://exemple.invalid/panneau.html',
                       'javascript:alert(1)',
                       '//exemple.invalid/x']) {
      window.postMessage({ tse: 'tse-url-res', url }, '*');
    }
    await new Promise((r) => setTimeout(r, 80));
    document.getElementById('tse-roue').click();
    await new Promise((r) => setTimeout(r, 60));
    return !!document.getElementById('tse-incruste');
  });
  ok('…et une adresse qui n\'est pas celle d\'une extension est refusée',
     hostile === false, String(hostile));

  /* ── L'ADRESSE DU PONT OUVRE LE CADRE ────────────────────────────────── */
  const ouvert = await page.evaluate(async () => {
    window.postMessage({ tse: 'tse-url-res', url: 'chrome-extension://tse/panneau.html' }, '*');
    await new Promise((r) => setTimeout(r, 60));
    document.getElementById('tse-roue').click();
    await new Promise((r) => setTimeout(r, 60));
    const v = document.getElementById('tse-incruste');
    const cadre = v && v.querySelector('.tse-incruste-cadre');
    const f = v && v.querySelector('iframe');
    const st = cadre && getComputedStyle(cadre);
    return { ouvert: !!v, src: f && f.getAttribute('src'),
             largeur: st && st.width, hauteur: st && st.height,
             role: v && v.localName,
             modal: v && v.matches(':modal'),
             nomme: !!(v && v.getAttribute('aria-label')),
             croix: !!(v && v.querySelector('.tse-incruste-croix')),
             /* Le bac à sable retirerait au cadre son origine d'extension,
                donc « chrome.runtime » — c'est-à-dire tout ce que le panneau
                sait faire. Il ne doit pas y en avoir. */
             bacASable: f && f.hasAttribute('sandbox') };
  });
  ok('l\'adresse du pont ouvre le cadre, sur le panneau',
     ouvert.ouvert === true && ouvert.src === 'chrome-extension://tse/panneau.html',
     JSON.stringify(ouvert));
  /* ── LA TAILLE, ET POURQUOI ELLE N'EST PLUS CELLE DE LA POPUP ──────────
     LES DEUX CHEMINS MENAIENT AU MÊME PANNEAU À LA MÊME TAILLE, et c'était le
     contrat de la 4.12. Il a été révisé depuis, sur retour de terrain : la
     popup est bornée à 800 × 600 par le NAVIGATEUR, pas par nous, et imposer
     cette borne au cadre revenait à montrer trois lignes de tableau sur un
     écran qui en offrait vingt. Le cadre prend donc 1100 × 760, et la feuille
     du panneau relâche ses deux nombres quand elle se sait incrustée. */
  ok('…aux dimensions du cadre : 1100 × 760',
     ouvert.largeur === '1100px' && ouvert.hauteur === '760px', JSON.stringify(ouvert));
  /* ET LE PANNEAU REMPLIT CE QU'ON LUI DONNE : sans la règle qui relâche ses
     deux nombres, il resterait une boîte de 760 × 580 dans un coin du cadre. */
  ok('…et la feuille du panneau relâche ses deux nombres en incrustation',
     /html\[data-vue="incruste"\][\s\S]{0,120}width: 100%; height: 100%/
       .test(readFileSync(join(RACINE, 'panneau.css'), 'utf8')));
  ok('…annoncé comme fenêtre modale et nommé, et sans croix',
     ouvert.role === 'dialog' && ouvert.modal === true
     && ouvert.nomme === true && ouvert.croix === false, JSON.stringify(ouvert));
  ok('…et sans bac à sable, qui lui retirerait son origine d\'extension',
     ouvert.bacASable === false, JSON.stringify(ouvert));

  /* ── LE CADRE N'A PLUS DE CROIX, ET C'EST MESURÉ ─────────────────────
     UNE MESURE DE POSITION VIVAIT ICI : la croix devait chevaucher le coin
     haut-droit du cadre, traverser ses deux bords, rester dans la fenêtre.
     Elle a été retirée en 4.14 à la demande de l'auteur, et le contrat se
     retourne : ce qu'on exige maintenant, c'est qu'AUCUN bouton ne soit posé
     sur cette fenêtre. Les deux sorties qui restent — Échap et le clic hors
     du cadre — sont éprouvées juste en dessous, séparément. */
  const sansCroix = await page.evaluate(() => {
    const cadre = document.querySelector('.tse-incruste-cadre');
    return { boutons: cadre.querySelectorAll('button').length,
             enfants: [...cadre.children].map((n) => n.tagName.toLowerCase()) };
  });
  ok('le cadre ne porte qu\'un contenu : son panneau, et rien d\'autre',
     sansCroix.boutons === 0
     && JSON.stringify(sansCroix.enfants) === JSON.stringify(['iframe']),
     JSON.stringify(sansCroix));

  /* ── QUATRE SORTIES, ET ELLES ÉCHOUENT SÉPARÉMENT ────────────────────── */
  const sortir = async (geste) => page.evaluate(async (g) => {
    if (!document.getElementById('tse-incruste')) {
      document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 60));
    }
    const v = document.getElementById('tse-incruste');
    const f = v.querySelector('iframe');
    if (g === 'echap') {
      /* Une VRAIE touche (4.33.0.14) : c'est le navigateur qui ferme un
         <dialog> sur Échap, et un événement fabriqué ne le fait pas. Le focus
         est posé sur le dialogue lui-même — dans le cadre, la touche irait au
         panneau, qui a son propre chemin (« message », plus bas). */
      v.tabIndex = -1;
      v.focus();
      return 'touche';
    } else if (g === 'voile') {
      v.click();
    } else if (g === 'cadre') {
      /* LE CLIC DANS LE CADRE NE DOIT PAS FERMER. C'est l'assertion qui manque
         le plus souvent : un « fermer au clic sur le voile » écrit sans garde
         ferme aussi quand on clique le panneau lui-même. */
      f.click();
    } else if (g === 'message') {
      /* LE CHEMIN DU PANNEAU. Échap frappée DANS le cadre ne remonte pas
         jusqu'ici — deux origines — donc panneau.js le poste au parent. On
         rejoue ce message en nommant sa vraie source, et son origine : celle
         de l'adresse que le pont a donnée (4.25.0.10). */
      window.dispatchEvent(new MessageEvent('message',
        { data: { tse: 'tse-panneau-fermer' }, source: f.contentWindow, origin: 'chrome-extension://tse' }));
    } else if (g === 'ailleurs') {
      /* LE MÊME CADRE, RENVOYÉ VERS UNE AUTRE ORIGINE (4.25.0.10) : la bonne
         fenêtre, mais plus le panneau. Son ordre de fermeture ne vaut rien,
         comme ses demandes (cf. plus bas). */
      window.dispatchEvent(new MessageEvent('message',
        { data: { tse: 'tse-panneau-fermer' }, source: f.contentWindow, origin: 'https://ailleurs.example' }));
    } else if (g === 'imposteur') {
      /* LA MÊME DEMANDE, VENUE D'AILLEURS. Un script de la page qui poste ce
         message ne doit pas pouvoir fermer une fenêtre qu'il n'a pas ouverte. */
      window.dispatchEvent(new MessageEvent('message',
        { data: { tse: 'tse-panneau-fermer' }, source: window }));
    }
    await new Promise((r) => setTimeout(r, 80));
    return !document.getElementById('tse-incruste');
  }, geste).then(async (r) => {
    if (r !== 'touche') return r;
    await page.keyboard.press('Escape');
    await wait(page, 120);
    return page.evaluate(() => !document.getElementById('tse-incruste'));
  });

  ok('le clic DANS le cadre ne ferme pas', (await sortir('cadre')) === false);
  ok('un message de fermeture venu de la page est ignoré',
     (await sortir('imposteur')) === false);
  ok('…et celui du cadre renvoyé vers une autre origine aussi',
     (await sortir('ailleurs')) === false);
  /* PAS DE CROIX, ET C'EST UNE DEMANDE. La 4.12.2 en avait posé une ; la 4.14
     la retire. On n'efface pas l'assertion pour autant — on la retourne : son
     ABSENCE est désormais le contrat, et les deux sorties qui restent portent
     donc seules la fermeture. Une croix qui reviendrait par inadvertance fait
     tomber celle-ci. */
  ok('aucune croix n\'est posée sur le cadre',
     (await page.evaluate(() => !document.querySelector('.tse-incruste-croix')
        && !document.querySelector('#tse-incruste button'))) === true);
  ok('la touche Échap ferme', (await sortir('echap')) === true);
  ok('le clic sur le voile ferme', (await sortir('voile')) === true);
  ok('…et le panneau lui-même peut demander sa fermeture',
     (await sortir('message')) === true);

  /* ── CE QUI EST POSÉ EST RETIRÉ ──────────────────────────────────────── */
  /* Un écouteur de touche posé sur le document et jamais retiré s'accumule à
     chaque ouverture. Le symptôme n'apparaît qu'après plusieurs allers-retours,
     et il est alors attribué à tout autre chose. */
  const propre = await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) {
      document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 40));
      // Fermé comme Échap le ferme : par le <dialog> lui-même, qui prévient (« close »).
      document.getElementById('tse-incruste')?.close();
      await new Promise((r) => setTimeout(r, 40));
    }
    return { voiles: document.querySelectorAll('.tse-incruste').length,
             cadres: document.querySelectorAll('.tse-incruste-cadre').length };
  });
  ok('quatre allers-retours ne laissent aucun voile derrière eux',
     propre.voiles === 0 && propre.cadres === 0, JSON.stringify(propre));

  /* REFERMÉ PUIS ROUVERT DANS LA MÊME IMAGE (4.33.0.30). Le navigateur
     n'annonce la fermeture qu'à l'image suivante, et cette annonce refermait
     le panneau neuf. Vu une fois sur une machine chargée, où une image dure ;
     ici, à coup sûr, par les trois sorties. Mutants — l'annonce suivie d'où
     qu'elle vienne (les trois tombent) ; le voile refermé pris pour un
     panneau ouvert (« échap »). */
  const rouverts = await page.evaluate(async () => {
    const vus = () => document.querySelectorAll('.tse-incruste[open]').length, res = {};
    for (const g of ['voile', 'message', 'echap']) {
      if (!vus()) document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 120));
      const v = document.getElementById('tse-incruste');
      if (g === 'voile') v.click();
      else if (g === 'echap') v.close();   // ce qu'Échap fait : le <dialog> se ferme seul
      else window.dispatchEvent(new MessageEvent('message', { data: { tse: 'tse-panneau-fermer' },
        source: v.querySelector('iframe').contentWindow, origin: 'chrome-extension://tse' }));
      const ferme = vus();
      document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 200));
      res[g] = [ferme, vus(), document.querySelectorAll('.tse-incruste').length].join();
    }
    return res;
  });
  ok('refermé puis rouvert aussitôt, le panneau reste ouvert — par les trois sorties',
     Object.values(rouverts).every((x) => x === '0,1,1'), JSON.stringify(rouverts));

  /* ── LE CHEMIN COURT ──────────────────────────────────────────────────
     LE DÉTOUR N'AVAIT DE SENS QUE POUR LA POPUP. Depuis la barre d'outils, le
     panneau demande au service worker, qui demande au pont, qui demande à la
     page : trois sauts, et chacun peut manquer. Incrusté, le panneau EST dans
     la page — et un retour de terrain a montré ce que le détour coûtait :
     « Ouvrez un onglet twitch.tv et mettez-le au premier plan », affiché
     par-dessus la page Twitch qu'il décrivait.

     LE CAS QUI NE SE RÉPARE PAS AUTREMENT : l'extension rechargée pendant que
     la page vit. content.js survit — il n'appelle aucune API d'extension —
     mais bridge.js devient orphelin et ne peut PLUS se rebrancher. Le worker
     n'a alors aucun port pour cet onglet, définitivement.

     ON ÉPROUVE LA MOITIÉ QUI VIT ICI : la page répond à SON cadre, et à lui
     seul. L'autre moitié — le panneau qui pose la question — est éprouvée
     dans son propre scénario, avec un vrai panneau dans un vrai cadre. */
  const court = await page.evaluate(async () => {
    if (!document.getElementById('tse-incruste')) {
      document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 60));
    }
    const f = document.querySelector('.tse-incruste-frame');
    /* Le cadre ne peut pas charger l'adresse d'extension de ce décor, et la
       réponse ne part que vers l'origine du panneau (4.25.0.9) : on lit donc
       ce que la page POSTE au cadre, cible comprise. Il gardait son
       « about:blank », de même origine ; Chromium 159 y met une page
       d'erreur, d'une autre, où rien ne s'espionne. Une doublure — un cadre à
       nous — tient sa fenêtre (4.33.0.17). */
    const doublure = document.body.appendChild(document.createElement('iframe'));
    doublure.hidden = true;
    const w = doublure.contentWindow;
    Object.defineProperty(f, 'contentWindow', { get: () => w });
    const recues = [];
    w.postMessage = (data, cible) => { if (data && data.tse === 'tse-incruste-res') recues.push({ ...data, cible }); };
    const demander = (id, origin, source = w) => window.dispatchEvent(new MessageEvent('message', {
      data: { tse: 'tse-incruste-req', id, section: 'roster' }, source, origin }));
    demander(7, 'chrome-extension://tse');
    await new Promise((r) => setTimeout(r, 250));
    /* LA MÊME DEMANDE, VENUE D'AILLEURS. Un script de la page ne doit pas
       pouvoir se faire servir par un cadre qu'il n'a pas ouvert. */
    demander(8, 'chrome-extension://tse', window);
    /* NOTRE CADRE, RENVOYÉ AILLEURS (4.25.0.9) : la même fenêtre, une autre
       origine. Il ne porte plus le panneau ; rien ne lui est servi. */
    demander(9, 'https://www.twitch.tv');
    await new Promise((r) => setTimeout(r, 250));
    return { ids: recues.map((x) => x.id), premiere: recues[0] || null };
  });
  ok('la page sert son cadre directement, sans worker ni pont — vers l\'origine du panneau, et elle seule',
     court.ids.includes(7) && !!court.premiere && court.premiere.id === 7
     && court.premiere.ok === true && !!court.premiere.data && court.premiere.cible === 'chrome-extension://tse',
     JSON.stringify(court).slice(0, 220));
  ok('…et une demande venue de la page elle-même n\'est pas servie',
     !court.ids.includes(8), JSON.stringify(court.ids));
  ok('…ni celle du cadre renvoyé vers une autre origine',
     !court.ids.includes(9), JSON.stringify(court.ids));

  /* UN NOM HÉRITÉ N'EST NI UNE SECTION NI UNE ACTION (4.25.0.9) :
     « constructor » et « toString » sont des fonctions aussi, que le
     prototype de la table prêtait — la page les appelait, et répondait
     « servi ». Mutant — la table lue sans Object.hasOwn. */
  const herites = await page.evaluate(async () => {
    const w = document.querySelector('.tse-incruste-frame').contentWindow;
    const recues = [];
    w.postMessage = (data) => { if (data && data.tse === 'tse-incruste-res') recues.push(data); };
    for (const [id, quoi] of [[21, { action: 'constructor' }], [22, { section: 'toString' }], [23, { section: 'roster' }]]) {
      window.dispatchEvent(new MessageEvent('message', {
        data: { tse: 'tse-incruste-req', id, ...quoi }, source: w, origin: 'chrome-extension://tse' }));
    }
    await new Promise((r) => setTimeout(r, 250));
    return recues.map((x) => ({ id: x.id, ok: x.ok, erreur: x.erreur || null })).sort((a, b) => a.id - b.id);
  });
  ok('…et un nom hérité du prototype n\'est ni une section ni une action : « constructor », « toString » refusés, « roster » servi',
     JSON.stringify(herites) === JSON.stringify([{ id: 21, ok: false, erreur: 'inconnu' },
       { id: 22, ok: false, erreur: 'inconnu' }, { id: 23, ok: true, erreur: null }]), JSON.stringify(herites));

  /* ── ET DEUX CLICS NE FONT PAS DEUX CADRES ───────────────────────────── */
  const double = await page.evaluate(async () => {
    document.getElementById('tse-roue').click();
    document.getElementById('tse-roue').click();
    await new Promise((r) => setTimeout(r, 80));
    return document.querySelectorAll('.tse-incruste').length;
  });
  ok('…et deux clics de suite n\'ouvrent qu\'un seul cadre',
     double === 1, String(double));
  await page.close();
});

/* ═════════ LE PREMIER LANCEMENT ══════════════════════════════════════════
   La roue est là pour tout le monde ; le BATTEMENT et la BULLE ne sont là que
   pour une installation neuve. Sa difficulté n'est pas de s'afficher, c'est de
   ne s'afficher qu'aux nouveaux et de ne pas disparaître au second chargement.

   content.js ne peut pas savoir qu'une installation vient d'avoir lieu — le
   service worker, seul à le savoir, en est séparé par deux mondes. Il reconnaît
   l'inverse : une mémoire déjà remplie prouve une ANCIENNETÉ. Or cette mémoire
   se remplit en quelques secondes, d'où la règle qui fait tout tenir — la
   décision se prend UNE FOIS et s'écrit. */
scenario('123. Le premier lancement — la roue bat, la bulle désigne, une seule fois', async () => {

  const page = await fresh();
  const poser = () => page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                             viewers: 900, game: 'G', tags: [] } };
    window.__addCard('alpha', 'G', '900');
  });
  const etat = () => page.evaluate(() => {
    const r = document.getElementById('tse-roue');
    const b = document.getElementById('tse-bulle');
    return { neuf: r && r.getAttribute('data-tse-neuf'),
             anime: r ? getComputedStyle(r).animationName : null,
             bulle: !!b,
             titre: b ? b.querySelector('.tse-bulle-titre').textContent : null,
             texte: b ? b.querySelector('.tse-bulle-texte').textContent : null,
             /* SUR LE CORPS, PAS DANS LA BARRE : c'est ce qui lui permet de
                déborder sur le site plutôt que d'hériter des 240 px de la
                barre et de tout ce qui la rogne. */
             surLeCorps: b ? b.parentElement === document.body : null,
             croix: b ? !!b.querySelector('.tse-bulle-croix[aria-label]') : null,
             fleche: b ? !!b.querySelector('.tse-bulle-fleche[aria-hidden="true"]') : null,
             cle: localStorage.getItem('tse:roue'),
             vieilleCle: localStorage.getItem('tse:accueil'),
             roster: !!localStorage.getItem('tse:roster') };
  });

  /* ── ASSERTION TOURNÉE PAR UN RETOUR DE TERRAIN ───────────────────────
     Elle exigeait l'inverse : « une mémoire déjà remplie vaut ancienneté,
     donc ni bulle ni battement ». C'était juste pour le bandeau de la 4.11,
     qui annonçait une icône vieille de plusieurs versions ; c'est FAUX pour la
     roue, qui n'existait pas la veille.

     CE QUE LA MESURE A MONTRÉ : réinstaller l'extension n'efface pas le
     localStorage de twitch.tv. Un utilisateur de longue date restait donc
     classé « ancien » à jamais et ne voyait jamais la bulle, quel que soit le
     nombre de réinstallations — c'est-à-dire exactement la personne à qui il
     fallait annoncer la roue. Le signal porte désormais sa propre clé : ce
     qu'on retient n'est plus l'âge de l'utilisateur, c'est ce qu'il a vu. */
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('tse:roster', JSON.stringify({ v: 1, m: { alpha: Date.now() } }));
    /* La clé du bandeau de la 4.11, laissée par une version précédente. Elle
       ne doit plus rien décider — et elle doit disparaître au passage. */
    localStorage.setItem('tse:accueil', 'vu');
  });
  await page.reload();
  await poser();
  await wait(page, 1500);
  const ancien = await etat();
  ok('un roster rempli et l\'ancien bandeau renvoyé n\'empêchent plus le signal',
     ancien.bulle === true && ancien.neuf === 'true' && ancien.cle === 'montre',
     JSON.stringify(ancien));
  ok('…et la clé morte du bandeau de la 4.11 est retirée du stockage',
     ancien.vieilleCle === null, JSON.stringify(ancien.vieilleCle));

  /* ── UNE MÉMOIRE VIDE LE VOIT AUSSI, ÉVIDEMMENT ──────────────────────── */
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await poser();
  await wait(page, 1500);
  const neuf = await etat();
  ok('clé absente vaut signal jamais montré : la roue bat',
     neuf.neuf === 'true' && neuf.anime === 'tse-roue-bat' && neuf.cle === 'montre',
     JSON.stringify(neuf));
  ok('…et la bulle est là, avec sa flèche muette et une croix nommée',
     neuf.bulle === true && neuf.fleche === true && neuf.croix === true,
     JSON.stringify(neuf));
  /* LE LIBELLÉ VIENT DE LA TABLE DE LANGUE. Une phrase écrite dans la fonction
     ne serait traduite nulle part, et cette bulle s'adresse d'abord à quelqu'un
     qui ne sait pas encore ce qu'il vient d'installer. */
  ok('…son titre et son texte viennent de la table de langue, pas d\'identifiants',
     typeof neuf.titre === 'string' && neuf.titre.length > 10
     && typeof neuf.texte === 'string' && neuf.texte.length > 40
     && !/^ui[A-Z]/.test(neuf.titre) && !/^ui[A-Z]/.test(neuf.texte),
     JSON.stringify([neuf.titre, neuf.texte]));
  ok('…et elle est posée sur le corps du document, pas dans la barre',
     neuf.surLeCorps === true, JSON.stringify(neuf.surLeCorps));

  /* ── LA FLÈCHE DÉSIGNE LA ROUE, ET C'EST MESURÉ ──────────────────────── */
  /* UN DÉCALAGE ÉCRIT EN DUR NE POUVAIT PAS MARCHER, et il a fallu une mesure
     pour le voir : la bulle se place par rapport à la BARRE, la roue par
     rapport au rembourrage que TWITCH donne à son titre. Relevé avant
     correction : flèche à 223 px, centre de la roue à 234,5 — elle désignait le
     bord du bouton. */
  const vise = await page.evaluate(() => {
    const c = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
    const roue = document.getElementById('tse-roue');
    const fleche = document.querySelector('.tse-bulle-fleche');
    const bulle = document.getElementById('tse-bulle');
    const rb = bulle.getBoundingClientRect();
    const rbar = document.querySelector('#side-nav').getBoundingClientRect();
    return { ecart: Math.abs(c(roue) - c(fleche)),
             /* ELLE DOIT DÉBORDER SUR LE SITE, et c'est une demande explicite :
                enfermée dans les 240 px de la barre, la phrase s'empilait sur
                quatre lignes de même poids. On mesure donc les deux bords —
                celui qui s'appuie sur la barre, et celui qui la dépasse. */
             largeur: Math.round(rb.width),
             depasse: Math.round(rb.right - rbar.right),
             alignee: Math.round(rb.left - rbar.left),
             /* Elle ne doit pas sortir de la fenêtre pour autant. */
             dansLaFenetre: rb.right <= window.innerWidth && rb.left >= 0,
             /* Au-dessus de la bulle, sinon elle ne désigne rien : une flèche
                posée à l'intérieur d'un bloc de la même couleur est invisible. */
             auDessus: fleche.getBoundingClientRect().top < bulle.getBoundingClientRect().top,
             /* Et sous la roue : la bulle est ce qui explique le bouton, elle
                ne peut pas le recouvrir. */
             sousLaRoue: bulle.getBoundingClientRect().top
                       >= roue.getBoundingClientRect().bottom - 1 };
  });
  ok('la flèche vise le centre de la roue, à quelques pixels près',
     vise.ecart <= 6, JSON.stringify(vise));
  ok('la bulle s\'appuie sur le bord gauche de la barre, sans sortir de la fenêtre',
     vise.alignee === 0 && vise.largeur === 330
     && vise.dansLaFenetre === true, JSON.stringify(vise));

  /* ── LE DÉBORDEMENT, MESURÉ À LA VRAIE LARGEUR DE LA BARRE ─────────────
     ASSERTION REFAITE, ET L'ERREUR EST INSTRUCTIVE. La première exigeait que
     la bulle dépasse le bord droit de « #side-nav » — et ce décor-ci n'a pas
     la feuille de Twitch : sa barre prend TOUTE la page, donc une carte de
     330 px ne dépassait rien du tout. Relevé : « depasse: -934 ». L'assertion
     ne mesurait pas le produit, elle mesurait le décor.

     ON POSE DONC LA LARGEUR RÉELLE — deux cent quarante pixels, celle de la
     barre de Twitch — le temps de la mesure. C'est le seul endroit du banc qui
     en a besoin, et le dire ici vaut mieux que de la poser partout : les
     autres scénarios mesurent des cartes, pas des débordements. */
  const deborde = await page.evaluate(async () => {
    const barre = document.querySelector('#side-nav');
    const avant = barre.style.width;
    barre.style.width = '240px';
    /* On attend la passe suivante : c'est elle qui replace la bulle. */
    await new Promise((r) => setTimeout(r, 1600));
    const rb = document.getElementById('tse-bulle').getBoundingClientRect();
    const rbar = barre.getBoundingClientRect();
    const mesure = { largeurBarre: Math.round(rbar.width),
                     depasse: Math.round(rb.right - rbar.right),
                     dansLaFenetre: rb.right <= window.innerWidth };
    barre.style.width = avant;
    return mesure;
  });
  ok('…et à la largeur réelle de la barre, elle déborde franchement sur le site',
     deborde.largeurBarre === 240 && deborde.depasse > 40
     && deborde.dansLaFenetre === true, JSON.stringify(deborde));
  ok('…elle dépasse au-dessus de la bulle, et la bulle est sous la roue',
     vise.auDessus === true && vise.sousLaRoue === true, JSON.stringify(vise));

  /* ── LA DÉCISION SURVIT AU REMPLISSAGE DE LA MÉMOIRE ─────────────────── */
  await page.reload();
  await poser();
  await wait(page, 1500);
  const second = await etat();
  /* C'EST L'ASSERTION QUI TIENT TOUT LE MÉCANISME. Sans la décision écrite, le
     roster se remplit en quelques secondes, l'ancienneté devient vraie au
     chargement suivant, et la bulle n'aurait été montrée qu'à ceux qui
     regardaient l'écran à la bonne seconde. */
  ok('le roster s\'est rempli entre-temps, et la bulle reste : la décision est écrite',
     second.roster === true && second.bulle === true && second.cle === 'montre',
     JSON.stringify(second));

  /* ── LA CROIX LA RENVOIE, ET LE BATTEMENT S'ARRÊTE AVEC ELLE ─────────── */
  const apres = await page.evaluate(async () => {
    document.querySelector('.tse-bulle-croix').click();
    await new Promise((r) => setTimeout(r, 60));
    const r = document.getElementById('tse-roue');
    return { bulle: !!document.getElementById('tse-bulle'),
             neuf: r.getAttribute('data-tse-neuf'),
             anime: getComputedStyle(r).animationName,
             /* La roue RESTE : ce qu'on renvoie est le signal, pas le chemin. */
             roue: !!r,
             cle: localStorage.getItem('tse:roue') };
  });
  ok('la croix retire la bulle, arrête le battement, et garde la roue',
     apres.bulle === false && apres.neuf === null && apres.anime === 'none'
     && apres.roue === true && apres.cle === 'vu', JSON.stringify(apres));

  await page.reload();
  await poser();
  await wait(page, 1500);
  const jamais = await etat();
  ok('…et rien ne revient au rechargement suivant',
     jamais.bulle === false && jamais.neuf === null, JSON.stringify(jamais));

  /* ── UNE ROUE SANS SURFACE EMPORTE LA BULLE ──────────────────────────
     COLONNE RÉDUITE, ET C'EST LE CAS QUE LA POSITION FIXE A CRÉÉ. Tant que la
     bulle vivait DANS la barre, deux règles de feuille la masquaient avec
     elle. Posée sur le corps du document, elle n'a plus de parent pour la
     cacher à notre place : une barre repliée laisserait une carte flottant au
     milieu de l'écran, pointant vers un bouton qui n'existe plus. */
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await poser();
  await wait(page, 1500);
  const repliee = await page.evaluate(async () => {
    const avant = !!document.getElementById('tse-bulle');
    /* On retire sa surface à la roue, comme le fait le repli de la barre. */
    document.querySelector('#side-nav .side-nav__title').style.display = 'none';
    await new Promise((r) => setTimeout(r, 1600));
    return { avant, apres: !!document.getElementById('tse-bulle') };
  });
  ok('une roue sans surface — barre repliée — emporte la bulle avec elle',
     repliee.avant === true && repliee.apres === false, JSON.stringify(repliee));

  /* ── LE CLIC SUR LA ROUE VAUT LECTURE ────────────────────────────────── */
  /* Quelqu'un qui ouvre le panneau a trouvé la roue. Continuer à la faire
     battre serait insister après coup. */
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await poser();
  await wait(page, 1500);
  const parLaRoue = await page.evaluate(async () => {
    const avant = !!document.getElementById('tse-bulle');
    document.getElementById('tse-roue').click();
    await new Promise((r) => setTimeout(r, 60));
    return { avant, bulle: !!document.getElementById('tse-bulle'),
             neuf: document.getElementById('tse-roue').getAttribute('data-tse-neuf'),
             cle: localStorage.getItem('tse:roue') };
  });
  ok('ouvrir le panneau par la roue renvoie le signal aussi',
     parLaRoue.avant === true && parLaRoue.bulle === false
     && parLaRoue.neuf === null && parLaRoue.cle === 'vu', JSON.stringify(parLaRoue));

  /* ── MOUVEMENT RÉDUIT : DEUX PAGES CÔTE À CÔTE, RIEN NE DOIT LES SÉPARER ─
     CETTE ANIMATION EST DU MOUVEMENT AU SENS STRICT — un changement de TAILLE,
     ce que la WCAG appelle l'illusion d'un déplacement — et jusqu'à la 4.14.0
     une règle l'éteignait ici. Le produit n'en pose plus une seule : la
     mouture Firefox ne l'avait jamais reçue, les deux ont été comparées, et
     c'est celle sans règle qui a été retenue.

     ON GARDE POURTANT LE PIÈGE QUI JUSTIFIAIT CE BLOC. La règle du battement
     vit PLUS BAS dans la feuille, à spécificité égale : c'est exactement la
     configuration qui a fait passer l'arc-en-ciel du subathon à travers ce
     réglage pendant deux versions, dans un sens comme dans l'autre. Deux pages
     identiques à la préférence près, et l'exigence que leur battement porte le
     même nom et la même durée, prennent ce piège quel que soit le sens.

     L'AMPLITUDE BALAYÉE, PAS LA MATRICE INSTANTANÉE : deux pages n'en sont
     jamais à la même phase du cycle, et comparer deux transformations lues
     d'un coup ne mesurerait que l'instant où on les a lues. */
  const roueSous = async (mouvement) => {
    const p = await browser.newPage();
    p.on('pageerror', erreurDePage);
    await p.emulateMedia({ reducedMotion: mouvement });
    await p.goto(URL_PAGE);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.evaluate(() => {
      window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                               viewers: 900, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '900');
    });
    await wait(p, 1500);
    const vu = await p.evaluate(async () => {
      const r = document.getElementById('tse-roue');
      const st = getComputedStyle(r);
      /* L'AMPLITUDE SE BALAIE, ELLE NE SE LIT PAS D'UN COUP. Une seule lecture
         de la matrice ne dit que la phase où on est tombé, et le cycle repasse
         par l'identité deux fois par tour : l'assertion tiendrait ou tomberait
         au hasard de la milliseconde. On balaie un cycle entier et on garde
         les deux extrêmes. */
      const ech = [];
      const duree = parseFloat(st.animationDuration) * 1000 || 1600;
      const fin = performance.now() + duree * 1.1;
      while (performance.now() < fin) {
        ech.push(new DOMMatrixReadOnly(getComputedStyle(r).transform).a);
        await new Promise(requestAnimationFrame);
      }
      return { neuf: r.getAttribute('data-tse-neuf'), anime: st.animationName,
               duree: st.animationDuration, tours: st.animationIterationCount,
               eMin: +Math.min(...ech).toFixed(4), eMax: +Math.max(...ech).toFixed(4),
               /* LA ROTATION AU SURVOL EST DU MOUVEMENT ELLE AUSSI ; elle n'est
                  pas un signal, elle accuse réception du pointeur. */
               rotation: getComputedStyle(r.querySelector('.tse-roue-dent')).transitionDuration,
               /* Ce qui DIT, par opposition à ce qui bouge. Une roue qui
                  perdrait son halo ne signalerait plus rien du tout. Le halo
                  est fait de sept coques depuis la 4.25.0.9 : on lit qu'elles
                  sont là, visibles, et qu'elles battent. */
               halo: (() => {
                 const h = r.querySelector(':scope > .tse-roue-halo');
                 if (!h || getComputedStyle(h).display === 'none') return null;
                 return { coques: h.children.length, anime: getComputedStyle(h).animationName,
                          couleur: getComputedStyle(h.lastElementChild).backgroundColor };
               })(),
               bulle: !!document.getElementById('tse-bulle') };
    });
    await p.close();
    return vu;
  };
  const calme = await roueSous('reduce');
  const vif = await roueSous('no-preference');
  ok('mouvement réduit : le battement de la roue est le même qu\'en mouvement libre',
     calme.anime === vif.anime && calme.duree === vif.duree
     && calme.tours === vif.tours && calme.rotation === vif.rotation,
     JSON.stringify({ calme, vif }));
  // Et c'est bien un battement, pas deux fois rien : l'égalité seule serait
  // vraie aussi si les deux pages étaient également immobiles.
  ok('…et c\'est un vrai battement, nommé et d\'amplitude mesurable',
     calme.anime === 'tse-roue-bat' && parseFloat(calme.duree) > 0
     && calme.eMax - calme.eMin >= 0.02,
     JSON.stringify({ anime: calme.anime, duree: calme.duree,
                      amplitude: +(calme.eMax - calme.eMin).toFixed(4) }));
  // La MÊME amplitude des deux côtés, pas seulement la même déclaration :
  // c'est ce que l'œil voit, et c'est là que la règle supprimée agissait.
  ok('…et la même amplitude en mouvement réduit qu\'en mouvement libre',
     Math.abs((calme.eMax - calme.eMin) - (vif.eMax - vif.eMin)) < 0.01,
     JSON.stringify({ calme: [calme.eMin, calme.eMax], vif: [vif.eMin, vif.eMax] }));
  ok('…et le signal reste : la roue est marquée, son halo est posé, la bulle est là',
     calme.neuf === 'true' && calme.halo?.coques === 7 && calme.halo.anime === 'tse-roue-halo'
     && /rgba?\(/.test(calme.halo.couleur) && calme.bulle === true,
     JSON.stringify(calme));
  await page.close();
});

/* ═════════ LE PANNEAU DANS UN CADRE, SANS ONGLET NI WORKER ═══════════════
   L'AUTRE MOITIÉ DU CHEMIN COURT. Le scénario 122 éprouve la page qui répond ;
   celui-ci éprouve le panneau qui demande — et il le fait dans les conditions
   EXACTES de la panne signalée : `tabs.query` ne rend AUCUN onglet, et
   `runtime.sendMessage` échoue. C'est ce que voit un panneau dont l'extension
   a été rechargée pendant que la page vivait.

   AVANT LA 4.13, CE DÉCOR DONNAIT « ouvrez un onglet twitch.tv ». Le panneau
   ne doit plus jamais le dire quand il est DANS la page qu'il décrit. */
scenario('124. Le panneau incrusté — il parle à la page, pas au worker', async () => {

  const messages = JSON.parse(readFileSync(join(RACINE, '_locales', 'fr', 'messages.json'), 'utf8'));
  /* Un hôte minimal : un cadre, et un répondant. Il tient le rôle que content.js
     tient sur une vraie page, et rien de plus — ce qu'on éprouve ici est le
     panneau, pas la page. Servi comme une page Twitch (cf. hebergerPanneau). */
  const hote = `<!DOCTYPE html><meta charset="utf-8"><body>
<iframe id="f" src="/panneau.html" style="width:1100px;height:760px;border:0"></iframe>
<script>
window.__vues = [];
addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.tse !== 'tse-incruste-req') return;
  window.__vues.push(d);
  e.source.postMessage({ tse: 'tse-incruste-res', id: d.id, ok: true,
                         data: d.rapport ? { genere: Date.now() }
                                         : { colonnes: ['login'], lignes: [], resume: {} } }, '*');
});
</script></body>`;

  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', erreurDePage);
  await page.addInitScript((msg) => {
    window.chrome = {
      i18n: { getMessage: (k, sub) => {
          const m = msg[k] ? msg[k].message : k;
          if (sub === undefined || sub === null) return m;
          const args = Array.isArray(sub) ? sub : [sub];
          return String(m).replace(/\$(\d)/g,
            (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
        }, getUILanguage: () => 'fr' },
      /* AUCUN onglet, AUCUN worker : la panne du terrain, reproduite. */
      tabs: { query: () => Promise.resolve([]) },
      runtime: { getManifest: () => ({ version: '9.9.9' }),
                 sendMessage: () => Promise.reject(new Error('worker absent')) },
    };
  }, messages);
  await hebergerPanneau(page, hote);
  await attendre(page, () => !!document.getElementById('f'), 6000);
  await wait(page, 1200);

  const cadre = () => page.frames().find((f) => f.url().includes('panneau.html'));
  const dedans = await cadre().evaluate(() => ({
    vue: document.documentElement.getAttribute('data-vue'),
    rail: document.querySelectorAll('.rail-item').length,
  }));
  ok('le panneau encadré se reconnaît incrusté, et se peint',
     dedans.vue === 'incruste' && dedans.rail > 0, JSON.stringify(dedans));
  /* IL REMPLIT LE CADRE. Sans la règle qui relâche ses deux nombres, il
     resterait une boîte de 760 × 580 dans un coin de 1100 × 760. */
  const taille = await cadre().evaluate(() => [document.body.clientWidth,
                                               document.body.clientHeight]);
  ok('…et il remplit le cadre au lieu de rester à la taille d\'une popup',
     taille[0] === 1100 && taille[1] === 760, JSON.stringify(taille));

  /* Le mode d'emploi ne demande RIEN à personne : c'est une section de données
     qu'il faut ouvrir pour voir passer une demande. */
  await cadre().evaluate(() => {
    const b = [...document.querySelectorAll('.rail-item')].find((x) => x.dataset.id === 'roster');
    if (b) b.click();
  });
  await wait(page, 800);
  const vu = await page.evaluate(() => window.__vues.length);
  ok('…il demande à la PAGE, sans onglet actif ni service worker',
     vu >= 1, String(vu));

  const message = await cadre().evaluate(() => {
    const m = document.getElementById('message');
    return m.hidden ? null : document.getElementById('message-texte').textContent;
  });
  /* CE QU'IL NE DOIT PLUS DIRE. Le message affiché — s'il y en a un — est celui
     d'un jeu de données vide, pas celui d'un onglet introuvable : toute la
     différence entre « la page a répondu, elle n'a rien » et « je n'ai trouvé
     personne à qui parler ». */
  ok('…et n\'annonce plus « ouvrez un onglet twitch.tv » par-dessus Twitch',
     typeof message === 'string' && !/twitch\.tv/i.test(message)
     && !/onglet|tab\b/i.test(message), JSON.stringify(message));

  /* ── ET SON RAPPORT DIT PAR OÙ IL EST PASSÉ ──────────────────────────────
     UN RAPPORT DE TERRAIN PORTAIT « observations du pont : aucune — le pont
     lui-même n'a rien rendu / bridge silent », au-dessus d'un essai réussi en
     dix millisecondes. Le panneau incrusté ne passe PAS par le pont : l'absence
     d'observations y est la règle, pas une panne, et le dire comme une panne
     faisait douter du reste du rapport. Mutant — la ligne d'avant — : « bridge
     silent » revient, et la voie n'est nommée nulle part. */
  const rapport = await cadre().evaluate(async () => {
    document.getElementById('btn-rapport').click();
    const zone = document.getElementById('rapport-zone');
    for (let i = 0; i < 80 && !/DIAGNOSTIC HORS PAGE/.test(zone.value); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    const ligne = (k) => (zone.value.split('\n').find((l) => l.trimStart().startsWith(k)) || '').trim();
    return { pont: ligne('observations du pont'), essais: ligne('essais / attempts') };
  });
  ok('…et son rapport nomme la voie du cadre au lieu d\'accuser un pont qui n\'y est pas',
     /sans objet/.test(rapport.pont) && !/bridge silent/.test(rapport.pont)
     && /, cadre\)/.test(rapport.essais), JSON.stringify(rapport));

  /* LA CONSOLE DU PANNEAU (4.24.0.12). Un rapport réel : « tse is not
     defined », la console ouverte sur le panneau. `tse.salle` y relaie
     désormais à la page, par le même chemin que ses autres demandes — la
     page, elle, n'y sert que les commandes de la sonde (scénario 179).
     Mutant — rien de posé dans le panneau. */
  const avant = await page.evaluate(() => window.__vues.length);
  const relais = await cadre().evaluate(async () => ({
    type: typeof window.tse?.salle?.recul,
    retour: await window.tse.salle.recul(0.9),
  })).catch((e) => String(e));
  const vue = await page.evaluate((n) => window.__vues.slice(n), avant);
  ok('dans la console du panneau, tse.salle relaie à la page par le chemin de ses demandes',
     relais?.type === 'function' && vue.length === 1 && vue[0].action === 'salle'
     && vue[0].arg?.commande === 'recul' && vue[0].arg?.args?.[0] === 0.9 && !!relais.retour,
     JSON.stringify({ relais, vue }));

  await page.close();
});
