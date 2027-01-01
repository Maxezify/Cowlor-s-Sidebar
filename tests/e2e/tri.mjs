// Le tri, les filtres de catégorie et de langue, et les puces du même bloc :
// la série de visionnage, les stories.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { URL_PAGE, fresh, freshTwitch, hoverCard, unhoverCard, hoverLogin } from '../support/pages.mjs';

// ═════════════ 8. Tri par viewers ═════════════
scenario('8. Tri — sur les nombres exacts, plus sur le texte localisé', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = {
      petit: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:900,    game:'G', tags:[] },
      moyen: { id:'2', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:67312,  game:'G', tags:[] },
      gros:  { id:'3', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:1200000, game:'G', tags:[] },
    };
    // Ordre DOM initial volontairement faux, textes natifs trompeurs.
    window.__addCard('petit', 'G', '999 k');
    window.__addCard('moyen', 'G', '1');
    window.__addCard('gros',  'G', '2');
  });
  await wait(page, 1800);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].map(c => c.dataset.tseLogin));
  ok('ordre décroissant sur les vrais nombres', JSON.stringify(order) === JSON.stringify(['gros','moyen','petit']), JSON.stringify(order));
  await page.close();
});

// ═════════════ 36. Top Chaînes — le filtre catégorie ═════════════
scenario('36. Catégories — choisir, ce n\'est pas filtrer', async () => {
  // Décor conçu autour d'UN point : « petite » est sous le seuil T, donc la
  // marche mondiale ne l'interroge JAMAIS et ses chaînes n'existent nulle
  // part dans le classement du monde. Si elles apparaissent après sélection,
  // c'est nécessairement qu'une requête dédiée est partie — un filtre sur les
  // cartes présentes ne pourrait pas les inventer.
  const decor36 = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = {
      suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: [] },
    };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const cats = [];
    for (let i = 0; i < 10; i++) cats.push({ name: 'c' + i, viewers: 50_000 - i, streams: [] });
    for (let k = 0; k < 40; k++) {
      cats[k % 10].streams.push({ login: 's' + String(k).padStart(2, '0'),
                                  viewers: 4000 - k * 100 });
    }
    cats.push({ name: 'petite', viewers: 900, streams: [
      { login: 'cache1', viewers: 900 }, { login: 'cache2', viewers: 800 }] });
    window.__cats = cats;
  });
  const choisirCat = (page, val) => page.evaluate((v) => {
    const opt = [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);
  const logins = (page) => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map(c => c.dataset.tseLogin));

  const page = await fresh();
  await decor36(page);
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(page, 1500);

  // ── a) la liste des catégories ─────────────────────────────────────────
  const dd = await page.evaluate(() =>
    [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .filter(o => o.dataset.value)
      .map(o => ({ val: o.dataset.value,
                   n: o.querySelector('.tse-dd-n')?.textContent?.trim(),
                   label: o.querySelector('.tse-dd-name')?.textContent })));
  ok('les catégories sont proposées', dd.length === 11, String(dd.length));
  ok('classées par audience décroissante',
     dd.map(o => o.val).join(',') === 'c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,petite',
     dd.map(o => o.val).join(','));
  ok('le compteur est une AUDIENCE, pas un nombre de chaînes',
     nz(dd[0].n) === '50 k |', dd[0].n);
  ok('même pour une petite catégorie', nz(dd[10].n) === '900 |', dd[10].n);
  ok('le libellé est le nom canonique, celui que portent les cartes',
     dd[10].label === 'petite', dd[10].label);

  // ── b) les chaînes de « petite » n'existent pas dans le monde ──────────
  const monde = await logins(page);
  ok('le classement mondial est servi', monde.length === 30, String(monde.length));
  ok('et il ignore totalement les chaînes de « petite »',
     !monde.includes('cache1') && !monde.includes('cache2'), monde.join(','));
  const catsVues = await page.evaluate(() => window.__calls.flatMap(c => c.cats || []));
  ok('sa catégorie n\'a même jamais été interrogée',
     !catsVues.includes('petite'), catsVues.join(','));

  // ── c) sélectionner la catégorie déclenche une requête dédiée ──────────
  const avant = await page.evaluate(() => window.__calls.length);
  await choisirCat(page, 'petite');
  ok('le voile couvre le changement de catégorie',
     await page.evaluate(() => document.body.classList.contains('tse-loading')));
  await wait(page, 1500);
  const apres = await logins(page);
  ok('les chaînes de la catégorie sont affichées',
     apres.join(',') === 'cache1,cache2', apres.join(','));
  ok('et rien du classement mondial ne subsiste',
     !apres.some(l => /^s\d\d$/.test(l)), apres.join(','));
  const req = await page.evaluate((n0) => window.__calls.slice(n0)
    .filter(c => (c.names || []).includes('TseCategoryTop'))
    .map(c => ({ cats: c.cats, firsts: c.firsts })), avant);
  ok('une requête dédiée est bien partie', req.length > 0, JSON.stringify(req));
  ok('elle porte sur la catégorie choisie, et sur elle seule',
     req.every(r => r.cats.length === 1 && r.cats[0] === 'petite'), JSON.stringify(req));
  ok('et demande le maximum autorisé par l\'API, soit 30',
     req.every(r => r.firsts.every(n => n === 30)), JSON.stringify(req));
  ok('le voile est retombé', await page.evaluate(() =>
     !document.body.classList.contains('tse-loading')));

  // ── d) revenir à « toutes » est IMMÉDIAT : le pool n'a pas été purgé ───
  await choisirCat(page, '');
  ok('revenir à toutes les catégories ne voile pas',
     await page.evaluate(() => !document.body.classList.contains('tse-loading')));
  // 150 ms : le temps d'un debounce de scan, très loin d'un aller-retour de
  // marche complète. Si les 30 cartes sont là, elles viennent du pool
  // conservé, pas d'une requête. Mesurer « aucune requête » serait faux ici :
  // le harnais accélère la marche complète à 3 s, donc en relancer une après
  // quelques secondes de test est le comportement CORRECT — ce serait un
  // artefact d'accélération, pas un défaut.
  await wait(page, 150);
  const retour = await logins(page);
  ok('le classement mondial est servi immédiatement, sans attendre le réseau',
     retour.length === 30 && !retour.includes('cache1'), retour.join(','));

  // ── e) en mode suivi, le compteur reste un nombre de chaînes ──────────
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="followed"]').click());
  await wait(page, 600);
  const ddSuivi = await page.evaluate(() =>
    [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .filter(o => o.dataset.value)
      .map(o => o.querySelector('.tse-dd-n')?.textContent?.trim()));
  ok('le mode suivi retrouve ses décomptes de chaînes',
     ddSuivi.length === 1 && nz(ddSuivi[0]) === '1 |', JSON.stringify(ddSuivi));
  await page.close();
});

// ═════════════ 39. Catégorie + langue — une requête dédiée ═════════════
scenario('39. Catégorie + langue — demander, pas filtrer', async () => {
  // MESURÉ sur quatre catégories réelles : `game(name:){ streams(options:
  // {broadcasterLanguages:[FR]}) }` rend LE SOMMET FRANÇAIS de la catégorie.
  // Aucune chaîne française du top 30 brut ne manque, et la requête en révèle
  // 23 à 29 de plus. Filtrer les trente cartes n'en laissait que sept.
  //
  // Le décor pousse le contraste à l'extrême : les 30 plus grosses chaînes de
  // la catégorie sont TOUTES anglaises. Filtrer l'affichage donnerait zéro
  // résultat ; demander à l'API en donne trente.
  const decor39 = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400,
                              game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const streams = [];
    for (let i = 0; i < 30; i++) streams.push({ login: 'en' + i, viewers: 9000 - i * 10, tags: ['English'] });
    for (let i = 0; i < 30; i++) streams.push({ login: 'fr' + i, viewers: 3000 - i * 10, tags: ['Français'] });
    window.__cats = [
      { name: 'grosse', viewers: 400_000, streams },
      // Une seconde catégorie porte du français : c'est elle qui fait
      // apparaître « Français » dans le pool mondial, donc dans la liste des
      // langues proposables. Sans elle, la langue qu'on veut demander à
      // « grosse » ne serait proposée nulle part.
      { name: 'autre',  viewers: 10_000, streams: [
        { login: 'x1', viewers: 500, tags: ['English'] },
        { login: 'x2', viewers: 400, tags: ['Français'] },
        // L'italien sert au test de repli : le stub ne connaît que FR, EN et
        // DE, donc « IT » lui arrache la même erreur qu'un code absent du
        // schéma de Twitch.
        { login: 'x3', viewers: 300, tags: ['Italiano'] },
      ] },
    ];
  });
  const logins = (page) => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map(c => c.dataset.tseLogin));
  const choisir = (page, sel, val) => page.evaluate(([s, v]) => {
    const opt = [...document.querySelectorAll(s + ' .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente : ' + v);
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, [sel, val]);

  const page = await fresh();
  await decor39(page);
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(page, 1200);
  await choisir(page, '#tse-cat-dd', 'grosse');
  await wait(page, 1200);

  const brut = await logins(page);
  ok('la catégorie sert ses 30 plus grosses chaînes',
     brut.length === 30 && brut.every(l => l.startsWith('en')), brut.slice(0, 3).join(','));
  ok('dont aucune française', !brut.some(l => l.startsWith('fr')));

  await choisir(page, '#tse-lang-dd', 'Français');
  await wait(page, 1200);
  const fr = await logins(page);
  ok('choisir la langue rend 30 chaînes, pas zéro', fr.length === 30, String(fr.length));
  ok('et elles sont toutes françaises',
     fr.every(l => l.startsWith('fr')), fr.slice(0, 3).join(','));
  ok('classées par audience', await page.evaluate(() => {
    const v = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map(c => Number(c.dataset.tseViewers));
    return v.every((x, i) => !i || v[i - 1] >= x);
  }));

  // La requête porte bien l'option, et sur la seule catégorie choisie.
  const req = await page.evaluate(() => window.__calls
    .filter(c => (c.names || []).includes('TseCategoryTop'))
    .slice(-3).map(c => ({ cats: c.cats, fr: /broadcasterLanguages/.test(c.q || '') })));
  ok('une requête de catégorie a bien été émise', req.length > 0, JSON.stringify(req));

  // C'est bien l'API qui a filtré : le classement reste annoncé EXACT, alors
  // qu'un filtre par pool sous langue renoncerait à la complétude.
  ok('l\'exactitude reste revendiquée, car l\'API a filtré elle-même',
     await page.evaluate(() => window.tse.global.report().langApplied) === true);

  await choisir(page, '#tse-lang-dd', '');
  await wait(page, 800);
  const sansLangue = await logins(page);
  ok('retirer la langue rend les 30 plus grosses',
     sansLangue.length === 30 && sansLangue.every(l => l.startsWith('en')), sansLangue.slice(0, 3).join(','));

  // ── Repli : un code de langue refusé par le schéma ─────────────────────
  // Ma table LANG_API est écrite d'après l'ISO 639-1 ; si Twitch nommait une
  // langue autrement, la requête entière échouerait. Le module doit
  // l'apprendre UNE fois et retomber sur le filtre par tags, pas répéter
  // indéfiniment une requête vouée à l'échec.
  const avantIT = await page.evaluate(() => window.__calls.length);
  await choisir(page, '#tse-lang-dd', 'Italiano');
  await wait(page, 2000);
  const tentatives = await page.evaluate((k) => window.__calls.slice(k)
    .flatMap(c => c.langs || []).filter(l => l === 'IT').length, avantIT);
  /* ZÉRO, ET NON PLUS UN — ET C'EST UN PROGRÈS, PAS UN RELÂCHEMENT.
     Le relevé qui remplit les chiffres des menus interroge toutes les langues
     d'une catégorie, donc TOUS les codes, dès la première catégorie choisie.
     Il apprend là ceux que le schéma refuse, et les partage avec la descente
     par `langApiRejected`. Quand l'utilisateur choisit enfin l'italien, son
     code est déjà connu mauvais : plus une seule requête ne part avec lui.

     L'invariant que cette ligne tenait — « on n'insiste pas sur un code
     refusé » — est donc éprouvé PLUS FORT qu'avant : non pas une fois, mais
     zéro. Et il ne peut pas passer à vide : les trois assertions qui suivent
     exigent que le repli ait bien eu lieu et que la barre soit peuplée. */
  ok('un code déjà connu refusé n\'est plus jamais renvoyé', tentatives === 0,
     `${tentatives} tentative(s)`);
  ok('et la portée est bien re-demandée sans lui',
     await page.evaluate(() => window.tse.global.report().langApplied) === false);
  ok('le classement n\'est plus annoncé exact',
     await page.evaluate(() => window.tse.global.report().complete) === false);
  ok('rien n\'a planté : le module répond toujours',
     await page.evaluate(() => Array.isArray(window.tse.global.top(30))));

  await choisir(page, '#tse-lang-dd', '');
  await wait(page, 1000);
  ok('et l\'on retrouve la catégorie complète',
     (await logins(page)).length === 30);

  // ── Une COUPURE RÉSEAU ne vaut pas un rejet du serveur ─────────────────
  // Les deux se ressemblent — dans les deux cas la requête ne rend rien —
  // mais un rejet est un verdict sur la requête, une coupure n'apprend rien.
  // Les confondre condamnerait la langue pour toute la session sur un simple
  // hoquet réseau.
  await page.evaluate(() => { window.__failLang = 1; });
  const avantNet = await page.evaluate(() => window.__calls.length);
  await choisir(page, '#tse-lang-dd', 'Français');
  await wait(page, 3000);          // > GLOBAL_ERROR_COOLDOWN du harnais
  const essaisFR = await page.evaluate((k) => window.__calls.slice(k)
    .flatMap(c => c.langs || []).filter(l => l === 'FR').length, avantNet);
  ok('la langue est REDEMANDÉE après la coupure', essaisFR >= 2,
     `${essaisFR} tentative(s)`);
  const apresNet = await logins(page);
  ok('et le classement français finit par s\'afficher',
     apresNet.length === 30 && apresNet.every(l => l.startsWith('fr')),
     apresNet.slice(0, 3).join(','));
  ok('l\'API est bien créditée du filtre',
     await page.evaluate(() => window.tse.global.report().langApplied) === true);
  await page.close();
});

scenario('47. Tri — le mode choisi revient quand il redevient possible', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const MEMOIRE = () => {
    window.__noSubsPage = true;
    try {
      localStorage.setItem('tse:subs', JSON.stringify({ omvaldiane: [1, Date.now()] }));
    } catch { /* stockage refusé : le test échouera, et c'est correct */ }
  };
  const page = await freshTwitch(PLAYER, [], '/', MEMOIRE);
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      omvaldiane: { id: '1', createdAt: h, viewers: 100, game: 'G', tags: [] },
      autre:      { id: '2', createdAt: h, viewers: 900, game: 'G', tags: [] },
    };
    window.__addCard('omvaldiane', 'G', '100');
    window.__addCard('autre', 'G', '900');
  });
  await wait(page, 1500);
  const mode = () => page.evaluate(() => {
    const b = document.querySelector('#tse-sort-row [aria-pressed="true"]');
    return b ? b.dataset.tseSortMode : null;
  });

  await page.evaluate(() => {
    document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"]').click();
  });
  await wait(page, 300);
  ok('le tri « mes abonnements » est choisi', (await mode()) === 'subs', String(await mode()));

  // Le seul abonné s'éteint. Le tri n'a plus rien à faire : il retombe sur
  // « spectateurs », et le bouton se grise.
  await page.evaluate(() => {
    window.__fx.omvaldiane = null;
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'omvaldiane')
      .querySelector('.side-nav-card__avatar').classList.add('side-nav-card__avatar--offline');
  });
  await wait(page, 1500);
  ok('il s\'éteint : le tri retombe sur « spectateurs »',
     (await mode()) === 'viewers', String(await mode()));

  // Il revient. LE point de ce scénario : le choix de l'utilisateur revient
  // avec lui. Sans mémoire du souhait, le repli serait définitif — on aurait
  // perdu un réglage parce qu'un streamer avait éteint quelques minutes.
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx.omvaldiane = { id: '1', createdAt: h, viewers: 100, game: 'G', tags: [] };
    window.__goLive('omvaldiane');
  });
  await wait(page, 1800);
  ok('il revient : le tri choisi revient aussi', (await mode()) === 'subs', String(await mode()));
  await page.close();
});

scenario('56. Filtres — la rangée de tri est alignée sur celle des filtres', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { alpha: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('alpha', 'G', '500');
  });
  await wait(page, 1500);
  const bords = await page.evaluate(() => {
    const filtres = document.querySelector('.tse-filter-row');
    const boutons = [...document.querySelectorAll('#tse-sort-row button[data-tse-sort-mode]')];
    if (!filtres || boutons.length < 2) return null;
    const f = filtres.getBoundingClientRect();
    const p = boutons[0].getBoundingClientRect();
    const d = boutons[boutons.length - 1].getBoundingClientRect();
    return { gauche: +(p.left - f.left).toFixed(2), droite: +(f.right - d.right).toFixed(2),
             largeur: +p.width.toFixed(2), n: boutons.length };
  });
  /* ── DEUX ASSERTIONS TOURNÉES : ÉTALÉ N'EST PAS CENTRÉ ──────────────────
     Elles exigeaient que le premier bouton TOUCHE le bord gauche des filtres
     et le dernier le bord droit — c'est-à-dire « justify-content:
     space-between ». C'était juste tant que les six boutons étaient toujours
     là : ils remplissaient la rangée, et l'étalement se confondait avec un
     alignement.

     LES RÉGLAGES ONT RENDU LEUR NOMBRE VARIABLE, et l'étalement est devenu
     absurde — à deux boutons, un dans chaque coin. Un utilisateur l'a
     demandé : « il faut toujours centrer horizontalement, qu'il y en ait une,
     deux, trois, quatre, cinq ou six ». La rangée se centre donc, et ce qu'on
     exige n'est plus le contact avec les bords mais leur SYMÉTRIE — la seule
     propriété qui reste vraie dans les six cas.

     LA TROISIÈME ASSERTION NE BOUGE PAS, et c'est elle qui portait déjà le
     sens : marges égales. Elle était vraie sous « space-between » parce que
     les deux valaient zéro ; elle l'est encore, autrement. */
  ok('la rangée de tri est centrée dans celle des filtres',
     bords !== null && Math.abs(bords.gauche - bords.droite) <= 1, JSON.stringify(bords));
  ok('…et elle y tient, sans déborder d\'un côté ni de l\'autre',
     bords !== null && bords.gauche >= -1 && bords.droite >= -1, JSON.stringify(bords));
  // La contrepartie assumée : des boutons un peu plus larges que les 28 px
  // d'origine, sans devenir des pavés.
  ok('les boutons se sont élargis en conséquence',
     bords !== null && bords.largeur > 28 && bords.largeur <= 44, JSON.stringify(bords));
  await page.close();
});

// ═════════ 65. Nom canonique et nom traduit ═════════
scenario('65. Catégories — l\'identité décide, la traduction s\'affiche', async () => {
  /* Le défaut, tel qu'il se voyait : sous une interface française, la carte
     annonçait « Just Chatting » là où Twitch écrivait « Discussions ». La
     sidebar prenait le nom que rend `game.name` — le nom CANONIQUE, celui des
     URL — et l'écrivait par-dessus le libellé traduit que Twitch avait déjà
     posé. L'extension remplaçait donc du français par de l'anglais.

     Le nom canonique n'est pas pour autant à jeter : c'est lui, et lui seul,
     que `game(name:)` accepte, et c'est de lui que dépendent le filtre, le
     regroupement des co-streams et la détection d'un basculement. Les deux
     valeurs existent donc côte à côte — `game` pour l'identité, `gameLabel`
     pour l'affichage — et ce scénario vérifie qu'aucune des deux ne prend le
     travail de l'autre.

     Le stub traduit d'après Accept-Language, comme Twitch. Sans cela rien ne
     distinguerait une extension qui affiche la traduction d'une qui affiche
     l'anglais : les deux chaînes seraient égales, et six assertions vertes
     n'auraient rien prouvé. */

  const cartes = (page) => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].map(c => {
      const el = c.querySelector('[data-a-target="side-nav-card-metadata"] p[title]');
      return { login: c.dataset.tseLogin,
               texte: el?.textContent?.trim() ?? null,
               infobulle: el?.getAttribute('title') ?? null,
               identite: c.dataset.tseCategory ?? null,
               libelle: c.dataset.tseCategoryLabel ?? null };
    }));

  const options = (page) => page.evaluate(() =>
    [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .filter(o => o.dataset.value)
      .map(o => ({ valeur: o.dataset.value,
                   libelle: o.querySelector('.tse-dd-name')?.textContent ?? null })));

  /* Le menu accuse UN BALAYAGE de retard sur les cartes, et c'est normal : la
     réponse de l'API écrit sur les cartes, mais c'est le balayage suivant qui
     rebâtit le menu à partir d'elles. Mesuré ici : au premier regard après la
     condition d'attente, le menu porte encore « Just Chatting » ; il porte
     « Discussions » 32 ms plus tard.

     Ce décalage a fait tomber ce scénario dans un banc complet alors qu'il
     passait trois fois sur trois en isolation — la charge suffit à décaler la
     lecture dans la fenêtre. Un échec qui ne se reproduit pas est celui qu'on
     finit par relancer sans le lire, donc par ignorer.

     On attend la STABILITÉ, pas le contenu attendu : deux lectures identiques
     séparées de plus qu'un balayage. Attendre « Discussions » ferait de
     l'assertion sa propre condition d'entrée, et elle ne pourrait plus échouer
     que par expiration — ce qui est une autre façon de ne rien tester. */
  const optionsStables = async (page) => {
    let avant = null;
    for (let i = 0; i < 40; i++) {
      const vu = JSON.stringify(await options(page));
      if (vu === avant) return JSON.parse(vu);
      avant = vu;
      await wait(page, 150);
    }
    return JSON.parse(avant);
  };

  const monter = async (htmlLang) => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.goto(URL_PAGE);
    await page.evaluate((l) => {
      // Le libellé natif du harnais est français et gagnerait sur html.lang :
      // on le retire pour que la langue demandée soit bien celle qui décide
      // (même montage qu'au scénario 64).
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = l;
      const vieux = new Date(Date.now() - 3600_000).toISOString();
      window.__fx = {
        alpha: { id: 'a', sid: 's-a', createdAt: vieux, viewers: 1000,
                 game: 'Just Chatting', tags: [] },
        beta:  { id: 'b', sid: 's-b', createdAt: vieux, viewers: 900,
                 game: 'Elden Ring', tags: [] },
      };
      // Le DOM porte le nom canonique : c'est le cas le PLUS défavorable, celui
      // où l'extension doit écrire quelque chose plutôt que se taire.
      window.__addCard('alpha', 'Just Chatting', '1 k');
      window.__addCard('beta',  'Elden Ring',    '900');
    }, htmlLang);
    /* On attend que TseChannels ait RÉPONDU et que sa réponse soit posée, pas
       seulement que les cartes existent : data-tse-category est amorcé depuis
       le DOM avant toute requête, et s'y fier faisait tout lire une seconde
       trop tôt — première écriture de ce scénario, quatre assertions rouges
       qui décrivaient l'état d'avant la réponse. Le compteur repris par
       l'extension est le signal neutre : il ne peut venir que de l'API, et il
       ne dit rien des catégories qu'on s'apprête à juger. */
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 2);
    return page;
  };

  // ── a) l'en-tête, puisque c'est lui qui décide ──────────────────────────
  /* LA LANGUE DE TWITCH, TELLE QUE LA PAGE LA DÉCLARE (4.24.0.44) : « fr »,
     et non plus « fr-FR », la locale de nos libellés — qui n'existe pas pour
     un Twitch suédois, et qui n'est pas la bonne région pour un Twitch
     d'Espagne (cf. g). */
  const page = await monter('fr');
  const entete = await page.evaluate(() => window.__lastAcceptLanguage);
  ok('la requête annonce la langue de Twitch — celle de la page —, pas celle du navigateur',
     entete === 'fr', String(entete));

  // ── b) ce que la carte montre, et ce qu'elle retient ────────────────────
  const fr = await cartes(page);
  ok('la carte affiche la catégorie traduite',
     fr[0]?.texte === 'Discussions', JSON.stringify(fr[0]));
  ok('et son infobulle aussi — c\'est elle que relit getCardCategory',
     fr[0]?.infobulle === 'Discussions', JSON.stringify(fr[0]?.infobulle));
  ok('l\'identité, elle, reste le nom canonique',
     fr[0]?.identite === 'Just Chatting', JSON.stringify(fr[0]?.identite));
  ok('une catégorie que Twitch ne traduit pas s\'écrit telle quelle',
     fr[1]?.texte === 'Elden Ring' && fr[1]?.identite === 'Elden Ring',
     JSON.stringify(fr[1]));

  // ── c) le menu déroulant : libellé traduit, valeur canonique ────────────
  const opts = await optionsStables(page);
  const oJC = opts.find(o => o.valeur === 'Just Chatting');
  ok('le menu propose la traduction…', oJC?.libelle === 'Discussions',
     JSON.stringify(opts));
  ok('…sous la valeur canonique, qui est ce que le clic filtrera',
     !!oJC, JSON.stringify(opts.map(o => o.valeur)));

  // ── d) et le filtre marche toujours ─────────────────────────────────────
  await page.evaluate(() => {
    const o = [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find(x => x.dataset.value === 'Just Chatting');
    if (!o) throw new Error('option « Just Chatting » absente');
    o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(page, 600);
  const visibles = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.style.display !== 'none').map(c => c.dataset.tseLogin));
  ok('choisir la catégorie traduite filtre bien sur son identité',
     visibles.length === 1 && visibles[0] === 'alpha', JSON.stringify(visibles));
  await page.evaluate(() => {
    ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })(document.querySelector('#tse-cat-dd .tse-dd-opt[data-value=""]'));
  });
  await wait(page, 600);

  // ── e) le badge de basculement parle la même langue ─────────────────────
  await page.evaluate(() => { window.__fx.beta.game = 'Just Chatting'; });
  await attendre(page, () => (window.tse.bascules?.() || []).length > 0, 8000);
  await hoverCard(page, 1);
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--switch'), 6000);
  const badge = await page.evaluate(() => {
    const b = document.querySelector('.tse-preview__badge--switch');
    return b ? { texte: b.textContent.trim(), gras: b.querySelector('strong')?.textContent } : null;
  });
  ok('« Vient de passer sur … » nomme la catégorie dans la langue de l\'interface',
     badge?.gras === 'Discussions', JSON.stringify(badge));
  await unhoverCard(page, 1);

  // ── f) LE piège : changer de langue n'est pas changer de catégorie ──────
  /* C'est l'assertion qui tient toute la séparation. Si le registre des
     basculements comparait les LIBELLÉS, passer l'interface en allemand
     ferait passer « Discussions » à « Nur Chatten » et l'extension
     annoncerait, sur les deux chaînes à la fois, un changement de catégorie
     que personne n'a fait. Comparer des noms canoniques est ce qui l'en
     empêche — et rien d'autre ne l'en empêche. */
  const avant = await page.evaluate(() => (window.tse.bascules() || []).length);
  await page.evaluate(() => { document.documentElement.lang = 'de'; });
  // Signal neutre là encore : l'en-tête du lot suivant, qui ne dit rien de ce
  // qui sera écrit sur les cartes.
  await attendre(page, () => window.__lastAcceptLanguage === 'de', 10_000);
  await wait(page, 800);
  const de = await cartes(page);
  ok('la même catégorie repasse en allemand quand l\'interface change',
     de[0]?.texte === 'Nur Chatten' && de[0]?.identite === 'Just Chatting',
     JSON.stringify(de[0]));
  const apres = await page.evaluate(() => (window.tse.bascules() || []).length);
  ok('et ce changement de langue ne fabrique aucun faux basculement',
     apres <= avant, `avant=${avant} après=${apres}`);
  await page.close();

  // ── g) les DIX langues, et pas seulement celles qu'on a sous la main ────
  /* La question posée est « les catégories ont-elles bien la traduction de
     Twitch dans les autres langues ». Ce banc ne peut pas répondre pour
     Twitch — il ne l'appelle pas. Il répond pour NOTRE moitié, qui est la
     seule qu'on écrive : chaque langue demande-t-elle sa propre locale, et
     affiche-t-elle ce que le serveur lui rend pour cette locale-là ?

     La catégorie témoin n'a pas de nom réel et sa traduction est fabriquée
     depuis la langue demandée. C'est délibéré : inventer dix noms que Twitch
     n'a jamais écrits donnerait un test qui a l'air de connaître les
     traductions de Twitch, ce qu'aucune ligne d'ici ne peut savoir. Ce qu'on
     éprouve est le CHEMIN, langue par langue. */
  /* ET CELLES QUE NOS LIBELLÉS NE PARLENT PAS (4.24.0.44) : un Twitch
     suédois, coréen ou turc demandait ses catégories en anglais — la langue
     de nos libellés à défaut des leurs. La région compte aussi : « es-MX »
     n'est pas « es ». La page déclare la langue, la requête la reprend. */
  const LOCALES = { fr: 'fr', en: 'en', de: 'de', es: 'es', pt: 'pt',
                    it: 'it', pl: 'pl', ru: 'ru', ja: 'ja', zh: 'zh',
                    sv: 'sv-SE', ko: 'ko-KR', tr: 'tr', 'es-MX': 'es-MX' };
  const boiteux = [];
  for (const [lang, locale] of Object.entries(LOCALES)) {
    const p = await browser.newPage();
    p.on('pageerror', erreurDePage);
    await p.goto(URL_PAGE);
    await p.evaluate(({ l, langues }) => {
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = l;
      const t = {};
      for (const x of langues) t[x.slice(0, 2)] = 'témoin-' + x.slice(0, 2);
      window.__i18nCats = { 'Catégorie témoin': t };
      window.__fx = { seul: { id: 's', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                              viewers: 1000, game: 'Catégorie témoin', tags: [] } };
      window.__addCard('seul', 'Catégorie témoin', '1 k');
    }, { l: locale, langues: Object.keys(LOCALES) });
    await attendre(p, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
    const vu = await p.evaluate(() => {
      const c = document.querySelector('.side-nav-card');
      const el = c.querySelector('[data-a-target="side-nav-card-metadata"] p[title]');
      return { entete: window.__lastAcceptLanguage,
               texte: el?.textContent?.trim() ?? null,
               identite: c.dataset.tseCategory ?? null };
    });
    await p.close();
    if (vu.entete !== locale || vu.texte !== 'témoin-' + lang.slice(0, 2)
        || vu.identite !== 'Catégorie témoin') {
      boiteux.push(`${lang} → ${JSON.stringify(vu)}`);
    }
  }
  ok('les dix langues, et le suédois, le coréen, le turc, le mexicain, demandent la langue de Twitch et affichent ce qu\'elle rend',
     boiteux.length === 0, boiteux.join(' | '));
});

scenario('81. Top Chaînes — le classement par TAG de langue', async () => {
  /* IDÉE VENUE D'UN UTILISATEUR, et elle vise juste. Twitch publie
     `/directory/all/tags/Français` : un classement mondial trié par
     spectateurs, filtré sur le TAG de langue. L'extension filtrait jusqu'ici
     sur `broadcasterLanguages`, et les deux ne mesurent pas la même chose —
     la déclaration des réglages d'un côté, la langue posée sur CE stream de
     l'autre. Un francophone qui fait une soirée en anglais garde « FR » dans
     ses réglages et met le tag « English ».

     ET C'EST UNE REQUÊTE, PAS TRENTE. La descente visite les catégories une à
     une ; la voie du tag demande directement le classement trié.

     CE SCÉNARIO NE PROUVE PAS QUE LA REQUÊTE EST JUSTE — elle n'a jamais pu
     être exécutée contre le vrai Twitch. Il prouve que la voie du tag REMPLACE
     la descente quand elle aboutit, et que TOUT échec retombe sur la descente
     d'aujourd'hui sans que l'utilisateur perde quoi que ce soit. */
  const monter = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400,
                              game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const cats = [];
    for (let i = 0; i < 4; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 9000 - i * 100 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 500_000 - i, streams });
    }
    // Une catégorie qui fait EXISTER « Français » dans la liste des langues :
    // sans elle, la langue ne serait pas proposable et rien ne se déclencherait.
    cats.push({ name: 'frcat', viewers: 499_000, streams: [
      { login: 'vis1', viewers: 100, tags: ['Français'] },
      { login: 'vis2', viewers: 90,  tags: ['Français'] },
    ] });
    window.__cats = cats;
  });
  const choisirLangue = (page, val) => page.evaluate((v) => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('langue absente : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);
  const opsTag = (page) => page.evaluate(() =>
    window.__calls.flatMap(c => c.names || []).filter(n => n === 'TseTagTop').length);
  const bilanTags = (page) => page.evaluate(() => window.tse.global.report().tags);
  const classement = (page) => page.evaluate(() =>
    window.tse.global.top(30).map(r => `${r.login}:${r.viewers}`));

  /* ── LA VOIE DU TAG QUAND ELLE ABOUTIT ─────────────────────────────────── */
  {
    const page = await fresh();
    await monter(page);
    await page.evaluate(() => {
      // Un classement que la DESCENTE ne pourrait pas trouver : ces chaînes
      // n'existent dans aucune catégorie du harnais. Si elles apparaissent,
      // c'est que la réponse vient du tag et de nulle part ailleurs.
      window.__tagTop = { 'Français': [
        { login: 'tagA', viewers: 5000, game: 'Just Chatting', tags: ['Français'] },
        { login: 'tagB', viewers: 3000, game: 'VALORANT',      tags: ['Français'] },
        { login: 'tagC', viewers: 1000, game: 'Just Chatting', tags: [] },
      ] };
    });
    await wait(page, 1500);
    await page.evaluate(() =>
      document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await wait(page, 1800);
    await choisirLangue(page, 'Français');
    await attendre(page, () => window.tse.global.report().worldLang === 'Français', 8000);
    await wait(page, 400);

    /* AVANT OU APRÈS LA PASSE LÉGÈRE. Elle relit les catégories et ajoute, à bon
       droit, les deux petites chaînes françaises de « frcat » sous les trois du
       tag ; exiger trois lignes, c'était lire avant elle — ce qu'une machine
       lente ne fait pas. Les trois du tag mènent dans les deux cas, et rien
       d'autre que ces deux-là ne peut suivre. */
    const top = await classement(page), duTag = top.filter((t) => t.startsWith('tag'));
    ok('le classement vient du TAG, et non de la descente par catégories',
       duTag.length === 3 && top.every((t) => /^(tag[ABC]|vis[12]):/.test(t)), JSON.stringify(top));
    ok('…trié par spectateurs décroissants',
       top.slice(0, 3).join(' ') === 'tagA:5000 tagB:3000 tagC:1000'
       && ['', 'vis1:100 vis2:90'].includes(top.slice(3).join(' ')), JSON.stringify(top));
    /* CE QUI N'EST PAS ÉPROUVÉ ICI, ET POURQUOI JE LE DIS. La voie du tag
       pose le tag demandé sur les enregistrements qui ne le portent pas —
       même geste que `scopePass` et `fullWalk`, pour que le filtre
       d'affichage ne rejette pas une chaîne que la requête vient de
       sélectionner. Cette ligne n'a PAS d'assertion : elle ne se manifeste que
       lorsque `worldLang` diffère de la langue choisie, c'est-à-dire dans la
       fenêtre entre le clic et la fin de la marche — une course, pas un état.
       L'API console ne projette que rang/login/viewers/jeu, et les cartes ne
       portent pas leurs langues dans cet état du harnais. Plutôt qu'une
       assertion que je ne peux pas faire échouer, aucune, et cette note. */
    ok('le classement est annoncé COMPLET — le serveur a trié, pas nous',
       await page.evaluate(() => window.tse.global.report().complete) === true);

    const b = await bilanTags(page);
    ok('une seule requête de tag a suffi là où la descente en demandait des dizaines',
       b.servis >= 1 && b.demandes >= 1 && b.refus === 0, JSON.stringify(b));

    /* LA BORNE, NOMMÉE PLUTÔT QUE SUBIE. Les trois assertions ci-dessus
       tombent déjà si l'on demande trop — mais elles tombent en montrant un
       classement vide, c'est-à-dire le symptôme. Celle-ci montre la cause :
       le nombre demandé. C'est la question à laquelle il a fallu une version
       et un rapport d'utilisateur pour répondre. */
    const demandes = await page.evaluate(() =>
      window.__calls.flatMap(c => c.tagN || []));
    ok('…et elle n\'a jamais demandé plus que les trente qu\'accorde Twitch',
       demandes.length >= 1 && demandes.every(n => n >= 1 && n <= 30),
       JSON.stringify(demandes));
    await page.close();
  }

  /* ── ET QUAND LE SCHÉMA LA REFUSE ────────────────────────────────────────
     C'est l'hypothèse à prendre au sérieux, puisque la requête n'a jamais été
     exécutée contre le vrai Twitch. L'utilisateur ne doit rien perdre : la
     descente d'aujourd'hui reprend la main, et l'on n'insiste pas — un nom
     d'argument ne devient pas valide en cours de session. */
  {
    const page = await fresh();
    await monter(page);
    await page.evaluate(() => { window.__tagTop = { 'Français': 'erreur' }; });
    await wait(page, 1500);
    await page.evaluate(() =>
      document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await wait(page, 1800);
    await choisirLangue(page, 'Français');
    await wait(page, 2500);

    const b = await bilanTags(page);
    ok('un refus du schéma est consigné, et la voie du tag est abandonnée',
       b.refus >= 1 && b.refuse === true, JSON.stringify(b));
    const avant = await opsTag(page);
    await page.evaluate(() => window.tse.global.on());
    await wait(page, 1500);
    ok('…et l\'on n\'insiste plus : aucune requête de tag supplémentaire',
       (await opsTag(page)) === avant, `${await opsTag(page)} contre ${avant}`);
    ok('…tandis que le classement, lui, continue d\'être servi',
       (await classement(page)).length > 0, 'classement vide après le repli');
    await page.close();
  }

  /* ── UNE DÉPENDANCE ENTRE DEUX RÉGLAGES, TENUE ICI ───────────────────────
     La voie du tag publie un classement ANNONCÉ COMPLET. Elle n'en a le droit
     que si UNE réponse couvre le top affiché : au-delà, les rangs manquants
     viendraient du report de la passe précédente, du vieux présenté comme
     exact. Le code s'en garde (`GLOBAL_TOP_N <= GLOBAL_TAG_MAX` conditionne
     l'entrée dans la voie du tag), mais cette garde est SILENCIEUSE — elle
     ferait retomber l'extension sur la descente sans que personne ne
     comprenne pourquoi la requête neuve a cessé de servir.

     D'où cette lecture des deux constantes à la source. Elle ne teste pas un
     comportement : elle empêche un réglage de rendre l'autre inopérant, et
     elle le dit au moment où l'on écrit le réglage. Porter GLOBAL_TOP_N à
     quarante la fait tomber — c'est le seul but. */
  {
    const src = readFileSync(join(RACINE, 'content.js'), 'utf8');
    const lire = (nom) => {
      const m = new RegExp(nom + ':\\s*(\\d+)').exec(src);
      return m && Number(m[1]);
    };
    const topN = lire('GLOBAL_TOP_N');
    const capTag = lire('GLOBAL_TAG_MAX');
    ok('le top affiché tient dans UNE réponse de tag — sinon la voie se ferme',
       topN >= 1 && capTag >= 1 && topN <= capTag,
       `GLOBAL_TOP_N=${topN}, GLOBAL_TAG_MAX=${capTag}`);
  }
});

scenario('83. Langues — la table doit être celle de Twitch, au caractère près', async () => {
  /* CES CLÉS NE SONT PAS DES LIBELLÉS. Ce sont les noms de TAGS que Twitch
     pose sur les streams, et `LANG_SET` les compare EXACTEMENT. Un caractère
     de trop ou de moins et la langue cesse d'exister pour l'extension : ni
     détectée sur une carte, ni proposable dans le filtre, ni interrogeable par
     la voie du tag. Sans erreur, sans compteur, sans rien dans un rapport.

     C'EST EXACTEMENT CE QUI EST ARRIVÉ AU THAÏ. La table portait « ไทย » là où
     Twitch nomme son tag « ภาษาไทย ». La langue était dans le menu, dans les
     drapeaux, dans LANG_API — et n'avait jamais rien détecté. Rien dans le
     code ne pouvait le dire : il faut comparer à une source EXTÉRIEURE.

     CETTE SOURCE, LA VOICI, et elle est solide : les URLs de
     `/directory/all/tags/…`, relevées par un utilisateur sur Twitch même. Le
     dernier segment d'une de ces URLs EST le nom du tag, à ceci près que les
     espaces y sont retirés — d'où la comparaison sans espaces, et deux
     assertions séparées pour les noms composés.

     Ce n'est pas une liste que j'ai devinée : c'est celle que Twitch publie. */
  const TWITCH = [
    'Čeština', 'Ελληνικά', 'Български', 'Русский', 'Українська', 'العربية',
    'بهاسملايو', 'ภาษาไทย', '中文', '日本語', '한국어', 'Bahasa Indonesia',
    'Català', 'Dansk', 'Deutsch', 'English', 'Español', 'Français', 'Italiano',
    'Magyar', 'Nederlands', 'Norsk', 'Polski', 'Português', 'Română',
    'Slovenčina', 'Suomi', 'Svenska', 'Türkçe', 'Tagalog', 'Tiếng Việt',
  ];

  const src = readFileSync(join(RACINE, 'content.js'), 'utf8');
  /* Les clés d'un littéral d'objet, extraites du bloc qui le déclare. Les
     tables sont écrites à la main dans une forme stable ; on lit donc le texte
     plutôt que d'évaluer du code source, ce qui exécuterait le fichier pour
     répondre à une question qui n'en a pas besoin. */
  const clesDe = (nom) => {
    const debut = src.indexOf(`const ${nom} = {`);
    if (debut < 0) return null;
    const fin = src.indexOf('\n  };', debut);
    const bloc = src.slice(debut, fin);
    return [...bloc.matchAll(/'([^']+)'\s*:/g)].map(m => m[1]);
  };
  const cc = clesDe('LANG_CC');
  const api = clesDe('LANG_API');
  const sansEspace = (s) => s.replace(/ /g, '');

  ok('les trente et une langues de Twitch sont dans la table',
     !!cc && TWITCH.every(l => cc.includes(l)),
     'manquantes : ' + JSON.stringify((TWITCH).filter(l => !cc?.includes(l))));
  ok('…et la table n\'en invente aucune que Twitch ne propose pas',
     !!cc && cc.every(l => TWITCH.includes(l)),
     'en trop : ' + JSON.stringify((cc || []).filter(l => !TWITCH.includes(l))));
  /* Le thaï nommément. L'assertion ci-dessus le couvre déjà, mais elle dirait
     « manquantes: [ภาษาไทย] » sans expliquer que la faute a duré des versions.
     Celle-ci nomme le piège pour qui la fera tomber un jour. */
  ok('le tag thaï est le nom COMPLET, et non le seul mot « thaï »',
     !!cc && cc.includes('ภาษาไทย') && !cc.includes('ไทย'),
     JSON.stringify((cc || []).filter(l => l.includes('ไทย'))));
  ok('les deux noms composés gardent leur espace — les URLs, elles, le retirent',
     !!cc && cc.includes('Bahasa Indonesia') && cc.includes('Tiếng Việt')
        && TWITCH.map(sansEspace).includes('BahasaIndonesia'),
     JSON.stringify((cc || []).filter(l => l.includes(' '))));

  /* LES TROIS TABLES DOIVENT S'ACCORDER. LANG_CC donne le drapeau, LANG_API le
     code d'énumération ; une langue présente dans l'une et pas dans l'autre
     s'afficherait sans drapeau, ou ne serait jamais demandable. */
  ok('chaque langue a un code d\'API, et réciproquement',
     !!api && cc.length === api.length && cc.every(l => api.includes(l)),
     `LANG_CC=${cc?.length}, LANG_API=${api?.length}`);
  /* Et chaque code de drapeau doit exister dans FLAG_SVG, sinon `flagMarkup`
     rend null et le menu retombe sur le nom canonique — lisible, mais hors
     sujet dans une colonne de drapeaux. */
  const codes = [...src.slice(src.indexOf('const LANG_CC = {'),
                              src.indexOf('\n  };', src.indexOf('const LANG_CC = {')))
                    .matchAll(/'[^']+'\s*:\s*'([A-Z]{2})'/g)].map(m => m[1]);
  const drapeaux = [...src.slice(src.indexOf('const FLAG_SVG = {'),
                                 src.indexOf('\n  };', src.indexOf('const FLAG_SVG = {')))
                       .matchAll(/'([A-Z]{2})'\s*:\s*`/g)].map(m => m[1]);
  ok('chaque langue a son drapeau dessiné',
     codes.length === cc.length && codes.every(c => drapeaux.includes(c)),
     'sans drapeau : ' + JSON.stringify(codes.filter(c => !drapeaux.includes(c))));
  ok('…et aucun drapeau ne dort sans langue qui le porte',
     drapeaux.every(d => codes.includes(d)),
     'orphelins : ' + JSON.stringify(drapeaux.filter(d => !codes.includes(d))));
});

scenario('84. Filtres — deux menus indépendants, et des spectateurs plutôt que des chaînes', async () => {
  /* DEUX DÉFAUTS QU'UN UTILISATEUR A VUS AVANT MOI, et ils ont la même cause.

     Une version a lié la liste des CATÉGORIES à la langue choisie, pour que
     ses compteurs suivent la langue. La source de cette liste — une requête à
     Twitch qui s'est révélée inexistante sous les deux noms essayés — rendait
     des listes VIDES. Le menu catégorie se vidait donc avec elle et se
     grisait : choisir une langue rendait la catégorie inchoisissable, et
     l'inverse aussi dès qu'on ajoutait la langue après. Les deux filtres
     doivent se poser dans N'IMPORTE QUEL ORDRE.

     Et le menu langue comptait des CHAÎNES là où celui d'à côté affiche une
     AUDIENCE : « 212 » contre « 122 k », deux unités voisines dont une seule
     répond à la question qu'on se pose en ouvrant le menu.

     LA DONNÉE ÉTAIT DÉJÀ LÀ. Chaque enregistrement du pool porte son nombre de
     spectateurs ET ses tags de langue — la même réponse les a apportés. Les
     sommer ne coûte aucune requête, et la somme se restreint à la catégorie
     choisie quand il y en a une. */
  const options = (page, dd) => page.evaluate((id) =>
    [...document.querySelectorAll('#' + id + ' .tse-dd-opt')]
      .map(o => ({ v: o.dataset.value,
                   n: (o.querySelector('.tse-dd-n')?.textContent || '').replace(' |', '').trim() }))
      .filter(o => o.v), dd);
  const grise = (page, dd) => page.evaluate((id) =>
    document.querySelector('#' + id + ' .tse-dd-btn').disabled, dd);
  const choisir = (page, dd, val) => page.evaluate(([id, v]) => {
    const opt = [...document.querySelectorAll('#' + id + ' .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente de #' + id + ' : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, [dd, val]);

  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: new Date(Date.now() - 1800_000).toISOString(),
                              viewers: 400, game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    /* Deux catégories, chacune avec du français ET de l'anglais, en
       proportions DIFFÉRENTES : c'est ce qui rend le compteur de langue
       mesurable, et sa dépendance à la catégorie visible. */
    window.__cats = [
      { name: 'cat0', viewers: 100_000, streams: [
        { login: 'a1', viewers: 9000, tags: ['Français'] },
        { login: 'a2', viewers: 1000, tags: ['Français'] },
        { login: 'a3', viewers: 5000, tags: ['English'] },
      ] },
      { name: 'cat1', viewers: 90_000, streams: [
        { login: 'b1', viewers: 8000, tags: ['English'] },
        { login: 'b2', viewers: 2000, tags: ['Français'] },
      ] },
    ];
  });
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(1).length > 0, 9000);
  await wait(page, 600);

  /* ── LE COMPTEUR EST UNE AUDIENCE ─────────────────────────────────────── */
  const monde = new Map((await options(page, 'tse-lang-dd')).map(o => [o.v, o.n]));
  ok('le menu langue compte des SPECTATEURS, pas des chaînes',
     /k$/.test(monde.get('Français') || ''), `Français → « ${monde.get('Français')} »`);
  ok('…et la somme est celle du monde : 9 000 + 1 000 + 2 000 = 12 k',
     /^12\s*k$/.test(monde.get('Français') || ''), JSON.stringify([...monde]));
  ok('…l\'anglais, à 13 000, passant devant',
     /^13\s*k$/.test(monde.get('English') || ''), JSON.stringify([...monde]));

  /* SANS CATÉGORIE AUSSI, le chiffre doit valoir ce que la sélection donne.
     C'est le cas que l'utilisateur a rencontré — aucune catégorie choisie, un
     drapeau annonçant 21 pour 318 affichés. Le monde se mesure par la voie du
     tag, celle-là même qui servira le classement quand on cliquera. */
  await choisir(page, 'tse-lang-dd', 'Français');
  await attendre(page, () => window.tse.global.report().worldLang === 'Français', 9000);
  await wait(page, 800);
  const vuFr = await page.evaluate(() =>
    window.tse.global.top(30).reduce((n, r) => n + r.viewers, 0));
  ok('le chiffre du monde vaut lui aussi la somme affichée',
     vuFr === 12_000, `${vuFr} affichés contre « ${monde.get('Français')} » annoncés`);
  await choisir(page, 'tse-lang-dd', '');
  await wait(page, 1200);

  /* ── LES DEUX MENUS RESTENT UTILISABLES, DANS LES DEUX ORDRES ─────────── */
  await choisir(page, 'tse-lang-dd', 'Français');
  await wait(page, 1200);
  ok('une langue choisie, le menu CATÉGORIE reste utilisable',
     (await grise(page, 'tse-cat-dd')) === false, 'le menu catégorie est grisé');
  ok('…et il propose toujours toutes les catégories du monde',
     (await options(page, 'tse-cat-dd')).length === 2,
     JSON.stringify(await options(page, 'tse-cat-dd')));

  await choisir(page, 'tse-cat-dd', 'cat0');
  await wait(page, 1500);
  ok('la catégorie ajoutée par-dessus, aucun des deux menus n\'est grisé',
     (await grise(page, 'tse-cat-dd')) === false
     && (await grise(page, 'tse-lang-dd')) === false,
     `cat=${await grise(page, 'tse-cat-dd')} lang=${await grise(page, 'tse-lang-dd')}`);

  /* ── ET LE COMPTEUR SUIT LA CATÉGORIE CHOISIE ─────────────────────────── */
  const dansCat0 = new Map((await options(page, 'tse-lang-dd')).map(o => [o.v, o.n]));
  ok('le compteur de langue porte alors sur CETTE catégorie : 9 000 + 1 000',
     /^10\s*k$/.test(dansCat0.get('Français') || ''),
     `Français → « ${dansCat0.get('Français')} » (monde : ${monde.get('Français')})`);
  ok('…et il a donc CHANGÉ en choisissant la catégorie',
     dansCat0.get('Français') !== monde.get('Français'),
     `${monde.get('Français')} puis ${dansCat0.get('Français')}`);

  /* Revenir au globe côté catégorie rend les totaux mondiaux. */
  await choisir(page, 'tse-cat-dd', '');
  await wait(page, 1500);
  const revenu = new Map((await options(page, 'tse-lang-dd')).map(o => [o.v, o.n]));
  ok('« toutes les catégories » redonne la somme du monde',
     revenu.get('Français') === monde.get('Français'),
     `${revenu.get('Français')} contre ${monde.get('Français')}`);
  await page.close();
});

scenario('86bis. Filtres — le tri, la symétrie, et ce qu\'une sélection apprend', async () => {
  /* TROIS RETOURS D'UN MÊME UTILISATEUR, SUR LA MÊME CAPTURE.

     1. Les langues sans chiffre remontaient AU-DESSUS de l'anglais à 130 k.
        `Map.get` rend `undefined` pour une langue non mesurée, et
        `undefined - 130100` vaut NaN : un comparateur qui rend NaN ne trie
        pas, il laisse l'ordre au moteur.

     2. Drapeau français choisi, et le menu catégorie affichait toujours les
        totaux du MONDE. Le menu langue suivait la catégorie ; l'inverse
        n'était pas vrai.

     3. Un drapeau sans chiffre, une fois choisi, montrait deux chaînes. Nous
        les avions — la passe de portée en langue les a demandées — et nous ne
        les gardions pas. */
  const options = (page, dd) => page.evaluate((id) =>
    [...document.querySelectorAll('#' + id + ' .tse-dd-opt')]
      .map(o => ({ v: o.dataset.value,
                   n: (o.querySelector('.tse-dd-n')?.textContent || '').replace(' |', '').trim() }))
      .filter(o => o.v), dd);
  const choisir = (page, dd, val) => page.evaluate(([id, v]) => {
    const opt = [...document.querySelectorAll('#' + id + ' .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente de #' + id + ' : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, [dd, val]);

  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { suivi1: { id: 'id-s1', createdAt: new Date(Date.now() - 1800_000).toISOString(),
                              viewers: 400, game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    /* Le pool mondial ne verra QUE de l'anglais et du français : le tchèque
       existe sur « cat0 » mais trop bas pour y figurer. C'est exactement la
       situation de la capture — un drapeau sans chiffre qui, choisi, rend
       deux chaînes. */
    /* LA SITUATION DE LA CAPTURE, REPRODUITE. Sur « cat0 », vingt-neuf
       chaînes anglaises et une française occupent tout le top que la marche
       récolte : les deux tchèques, à quarante et vingt spectateurs, en sont
       exclues. Le tchèque EXISTE pourtant dans le monde — « cat2 » en porte —
       donc il est proposé au menu, mais sans chiffre sur cette catégorie-là.
       C'est exactement ce que l'utilisateur décrit : un drapeau sans nombre
       qui, choisi, rend deux chaînes. */
    const gros = [{ login: 'f1', viewers: 8500, tags: ['Français'] }];
    for (let k = 0; k < 29; k++) {
      gros.push({ login: 'e' + k, viewers: 9000 - k, tags: ['English'] });
    }
    window.__cats = [
      { name: 'cat0', viewers: 100_000, streams: [
        ...gros,
        { login: 'c1', viewers: 40, lang: 'CS', tags: ['Čeština'] },
        { login: 'c2', viewers: 20, lang: 'CS', tags: ['Čeština'] },
      ] },
      { name: 'cat1', viewers: 90_000, streams: [
        { login: 'z2', viewers: 8000, tags: ['English'] },
      ] },
      // Le tchèque quelque part dans le monde : sans quoi il ne serait pas
      // même PROPOSÉ, et le scénario ne pourrait pas le choisir.
      { name: 'cat2', viewers: 80_000, streams: [
        { login: 'c9', viewers: 500, lang: 'CS', tags: ['Čeština'] },
      ] },
    ];
  });
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(1).length > 0, 9000);
  await wait(page, 600);

  /* ── 1. LE TRI ───────────────────────────────────────────────────────── */
  await choisir(page, 'tse-cat-dd', 'cat0');
  await wait(page, 1500);
  const langs = await options(page, 'tse-lang-dd');
  const chiffres = langs.filter(o => o.n).map(o => o.v);
  ok('les langues chiffrées sont EN TÊTE, décroissantes',
     langs.slice(0, chiffres.length).every(o => o.n)
     && chiffres[0] === 'English' && chiffres[1] === 'Français',
     JSON.stringify(langs.slice(0, 5)));
  ok('…et celles qu\'on n\'a pas mesurées suivent, sans « 0 »',
     langs.slice(chiffres.length).every(o => o.n === ''),
     JSON.stringify(langs.slice(chiffres.length, chiffres.length + 3)));

  /* ── 3. LE CHIFFRE EST CELUI QUE LA SÉLECTION DONNERA ────────────────────
     C'EST LE CŒUR DE CE SCÉNARIO, et il vient d'un utilisateur qui a compté à
     la main : « le drapeau hongrois me donne 21, et j'en vois environ 318 ».
     Il avait raison, et l'écart n'était pas une approximation — c'était un
     autre nombre, quinze fois plus grand. Le compteur sommait alors le pool
     MONDIAL, qui est un TOP : les chaînes d'une petite langue passent toutes
     sous son seuil, si bien que la somme portait sur ce qui restait, c'est-à-
     dire presque rien.

     Le tchèque reproduit exactement ce cas : deux chaînes à quarante et vingt
     spectateurs, invisibles du pool mondial. La seule définition qui tienne
     est donc celle-ci, et elle se vérifie en la comparant à l'affichage. */
  const avant = new Map(langs.map(o => [o.v, o.n]));
  ok('un drapeau porte un chiffre même quand le pool mondial l\'ignore',
     /\d/.test(avant.get('Čeština') || ''), `Čeština → « ${avant.get('Čeština')} »`);
  await choisir(page, 'tse-lang-dd', 'Čeština');
  await attendre(page, () => window.tse.global.report().scopeSize > 0, 9000);
  await wait(page, 800);
  const somme = await page.evaluate(() =>
    window.tse.global.top(30).reduce((n, r) => n + r.viewers, 0));
  const apres = new Map((await options(page, 'tse-lang-dd')).map(o => [o.v, o.n]));
  ok('…et il vaut EXACTEMENT la somme de ce que la sélection affiche',
     somme === 60 && avant.get('Čeština') === apres.get('Čeština')
     && apres.get('Čeština') === '60',
     `menu « ${apres.get('Čeština')} » contre ${somme} affichés`);

  /* ── 2. LA SYMÉTRIE ──────────────────────────────────────────────────── */
  await choisir(page, 'tse-cat-dd', '');
  await wait(page, 1200);
  await choisir(page, 'tse-lang-dd', 'Français');
  await attendre(page, () => window.tse.global.report().worldLang === 'Français', 9000);
  await wait(page, 800);
  const cats = await options(page, 'tse-cat-dd');
  const parCat = new Map(cats.map(o => [o.v, o.n]));
  ok('une langue choisie, le menu CATÉGORIE ne montre plus les totaux du monde',
     parCat.get('cat0') !== '' && !/^100\s*k$/.test(parCat.get('cat0') || ''),
     `cat0 → « ${parCat.get('cat0')} » (mondial : 100 k)`);
  ok('…mais bien ce que cette langue y pèse : 8 500',
     /^8,5\s*k$/.test(parCat.get('cat0') || ''), `cat0 → « ${parCat.get('cat0')} »`);
  /* UN ZÉRO MESURÉ PORTE SON ZÉRO. C'est une réponse — « le français n'a
     personne sur cette catégorie » — et la taire ferait croire qu'on n'a pas
     regardé. Ce qui reste muet, c'est ce qu'on n'a PAS mesuré, et l'on ne
     peut donc pas confondre les deux d'un coup d'œil. */
  ok('…et la catégorie où elle n\'a personne porte un « 0 » mesuré',
     parCat.get('cat1') === '0', `cat1 → « ${parCat.get('cat1')} »`);
  /* CHAQUE CATÉGORIE OÙ CETTE LANGUE EXISTE PORTE SON CHIFFRE, et pas
     seulement celle qu'on avait déjà visitée. C'est le trou de la 3.84 : le
     registre n'était rempli que dans un sens — une catégorie fixée, toutes
     les langues — si bien que choisir une langue laissait le menu catégorie
     sans le moindre nombre. Le tri retombait alphabétique, ce qui se voyait
     tout de suite sur une capture. */
  ok('…et la mesure couvre TOUTES les catégories, pas la seule visitée',
     [...parCat.values()].every(n => n !== ''), JSON.stringify([...parCat]));
  ok('…l\'ordre suivant ces chiffres, et non l\'alphabet',
     cats[0].v === 'cat0', JSON.stringify(cats.map(o => o.v)));
  ok('…la liste des catégories restant complète et utilisable',
     cats.length === 3
     && (await page.evaluate(() => document.querySelector('#tse-cat-dd .tse-dd-btn').disabled)) === false,
     JSON.stringify(cats));
  await page.close();
});

scenario('98. Les tags de langue empilés — dix langues n\'en font parler aucune', async () => {
  /* ── LE SIGNALEMENT, ET CE QU'IL DÉCRIT ──────────────────────────────────
     Les tags de langue sont libres : rien n'empêche un streamer d'en poser
     dix pour figurer dans dix classements. Une chaîne ne diffuse pas en dix
     langues à la fois — le tag ne dit alors plus ce qu'on parle, il dit qu'on
     veut être trouvé partout.

     DEUX, PARCE QUE DEUX EXISTE. Un stream bilingue est courant : un
     francophone qui fait sa soirée en anglais, un événement doublé. L'écarter
     serait punir un usage réel. Trois ne l'est plus.

     CE QUE CE SCÉNARIO TIENT VRAIMENT. Trois choses se cassent séparément :
     la borne elle-même, le fait qu'on compte les tags de LANGUE et non tous
     les tags, et le fait que la règle s'applique aux DEUX voies d'entrée du
     classement — la descente par catégories et la voie du tag. La dernière
     est la plus facile à perdre : deux chemins, un seul filtre. */
  const LANGUES_EMPILEES = ['Français', 'English', 'Deutsch', 'Español',
                            'Italiano', 'Polski', 'Русский', '日本語'];

  const monter = (page) => page.evaluate((huit) => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400,
                              game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const cats = [];
    // Du remplissage, pour que la descente ait un pool crédible à parcourir.
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 500 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    /* Les cinq cas, tous assez gros pour être en tête du classement : s'ils
       n'y sont pas, c'est la règle qui les a écartés et rien d'autre. */
    cats.push({ name: 'vitrine', viewers: 399_000, streams: [
      { login: 'mono',  viewers: 9000, tags: ['Français'] },
      { login: 'bi',    viewers: 8000, tags: ['Français', 'English'] },
      // DEUX langues, et deux tags qui n'en sont pas : elle passe. C'est la
      // différence entre « compter les tags » et « compter les langues ».
      { login: 'mixte', viewers: 7000,
        tags: ['Français', 'Speedrun', 'English', 'LGBTQIAPlus'] },
      { login: 'tri',   viewers: 6000, tags: ['Français', 'English', 'Deutsch'] },
      { login: 'spam',  viewers: 5000, tags: huit },
    ] });
    window.__cats = cats;
  }, LANGUES_EMPILEES);

  const page = await fresh();
  await monter(page);
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await wait(page, 1500);

  const top = await page.evaluate(() => window.tse.global.top(30).map(r => r.login));
  ok('une chaîne qui déclare une ou deux langues reste au classement',
     top.includes('mono') && top.includes('bi'), JSON.stringify(top.slice(0, 8)));
  ok('…celle qui en déclare trois ou huit en sort',
     !top.includes('tri') && !top.includes('spam'), JSON.stringify(top.slice(0, 8)));
  /* LA RÈGLE COMPTE LES LANGUES, PAS LES TAGS. « mixte » en porte quatre, dont
     deux seulement sont des langues : un filtre qui compterait les tags
     l'écarterait, et écarterait avec elle toute chaîne un peu renseignée. */
  ok('…et quatre tags dont deux langues, c\'est deux langues',
     top.includes('mixte'), JSON.stringify(top.slice(0, 8)));

  /* L'EXCLUSION SE COMPTE. Une exclusion silencieuse est une exclusion dont on
     ne saura jamais si elle mord trop : le rapport porte le nombre. */
  const bilan = await page.evaluate(() => window.tse.global.report().tagsEmpiles);
  ok('le rapport dit combien de CHAÎNES distinctes ont été écartées pour cela',
     Number.isFinite(bilan) && bilan >= 2, String(bilan));

  /* ── LA SECONDE VOIE D'ENTRÉE ────────────────────────────────────────────
     Le classement par TAG de langue ne passe pas par la descente : c'est une
     requête à part, dont les réponses entrent par la même lecture. Si le
     filtre avait été posé dans la descente plutôt que dans cette lecture, la
     voie du tag laisserait passer tout ce que l'autre écarte — et c'est
     précisément la voie qu'un empileur de tags cherche à atteindre. */
  await page.evaluate((huit) => {
    window.__tagTop = { 'Français': [
      { login: 'tagPropre', viewers: 5000, game: 'Just Chatting', tags: ['Français'] },
      { login: 'tagSpam',   viewers: 4000, game: 'Just Chatting', tags: huit },
    ] };
  }, LANGUES_EMPILEES);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === 'Français');
    if (!opt) throw new Error('langue absente du menu');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page,
    () => window.tse.global.top(30).some(r => r.login === 'tagPropre'), 9000);
  await wait(page, 400);
  const parTag = await page.evaluate(() => window.tse.global.top(30).map(r => r.login));
  ok('la voie du tag applique la même règle : l\'empileur n\'y entre pas non plus',
     parTag.includes('tagPropre') && !parTag.includes('tagSpam'),
     JSON.stringify(parTag.slice(0, 8)));

  await page.close();
});

scenario('100. La langue déclarée — le second témoin de celles qui en posent deux', async () => {
  /* ── CE QUE LA BORNE À DEUX NE SAIT PAS FAIRE ─────────────────────────────
     Elle écarte qui pose dix langues. Elle laisse passer qui en pose deux, et
     c'est voulu — un stream bilingue existe. Mais deux tags suffisent aussi à
     entrer dans deux classements sans parler ni l'une ni l'autre, et rien
     dans les tags ne sépare les deux cas.

     LE TÉMOIN NE VIENT DONC PAS DES TAGS : c'est la langue DÉCLARÉE dans les
     réglages de la chaîne. Le tag suit la soirée, la déclaration suit le
     compte — on ne la retouche pas pour le classement du jour.

     CE QUE CE SCÉNARIO TIENT, et pourquoi chaque cas est là :
       — la règle écarte, et elle écarte le bon (faux) ;
       — elle regarde les DEUX tags, pas seulement le premier (second) ;
       — le SILENCE n'écarte pas — ni une chaîne dont Twitch ne dit rien
         (muet), ni une langue hors de notre table (exotique) ;
       — UN tag n'est pas un empilement : la règle ne s'y applique pas du tout
         (mono, dont la déclaration ne correspond pourtant à rien) ;
       — et un refus du schéma n'écarte personne, ni ne se redemande sans fin.
     Les deux derniers sont ceux qu'on perd le plus facilement. */
  const monter = (page, declarees) => page.evaluate((decl) => {
    window.__declarees = decl;
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400,
                              game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const cats = [];
    // Du remplissage, pour que la descente ait un pool crédible à parcourir.
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 500 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    /* Les six cas, tous assez gros pour être en tête : s'ils n'y sont pas,
       c'est la règle qui les a écartés et rien d'autre. */
    cats.push({ name: 'vitrine', viewers: 399_000, streams: [
      // Déclaration = le PREMIER de ses deux tags.
      { login: 'temoin',   viewers: 9000, tags: ['Français', 'English'] },
      // Déclaration = le SECOND. Une règle qui ne lirait que le premier tag
      // l'écarterait — c'est la seule chose qui distingue ce cas du précédent.
      { login: 'second',   viewers: 8500, tags: ['Français', 'English'] },
      // Déclaration = NI L'UN NI L'AUTRE. Le seul qui doit sortir.
      { login: 'faux',     viewers: 8000, tags: ['Français', 'Português'] },
      // Twitch répond, mais ne déclare rien : le silence n'écarte pas.
      { login: 'muet',     viewers: 7500, tags: ['Français', 'English'] },
      // Déclaration hors de notre table : on ne sait pas traduire, donc on ne
      // juge pas. Même conclusion, par une autre voie.
      { login: 'exotique', viewers: 7000, tags: ['Français', 'English'] },
      // UN SEUL TAG, et une déclaration qui ne correspond pas. La règle ne le
      // concerne pas : une langue déclarée une fois n'est pas un empilement.
      { login: 'mono',     viewers: 6500, tags: ['Français'] },
    ] });
    window.__cats = cats;
  }, declarees);

  const DECLAREES = { temoin: 'fr', second: 'en', faux: 'en',
                      exotique: 'xx', mono: 'de' };

  const page = await fresh();
  await monter(page, DECLAREES);
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  /* L'EXCLUSION EST DIFFÉRÉE, ET C'EST LE CŒUR DU DISPOSITIF. Au premier
     passage la langue déclarée n'est pas connue : la chaîne ENTRE. La demande
     part, la réponse arrive, et c'est la lecture SUIVANTE qui l'écarte. On
     attend donc la disparition — ce qui prouve du même coup que la requête a
     réellement eu lieu et changé le résultat. */
  await attendre(page,
    () => !window.tse.global.top(30).some(r => r.login === 'faux'), 9000);
  await wait(page, 600);

  const top = await page.evaluate(() => window.tse.global.top(30).map(r => r.login));
  ok('une chaîne dont la déclaration est l\'un de ses deux tags reste',
     top.includes('temoin') && top.includes('second'), JSON.stringify(top.slice(0, 8)));
  ok('…celle dont la déclaration n\'est ni l\'un ni l\'autre sort',
     !top.includes('faux'), JSON.stringify(top.slice(0, 8)));
  ok('…le silence n\'écarte pas : ni sans déclaration, ni hors de notre table',
     top.includes('muet') && top.includes('exotique'), JSON.stringify(top.slice(0, 8)));
  /* UN SEUL TAG N'EST PAS UN EMPILEMENT. « mono » déclare l'allemand et pose
     « Français » : la règle ne le regarde pas, et c'est délibéré — ce qu'on
     traque est l'empilement, pas le désaccord entre un réglage et un tag. */
  ok('…et un tag unique n\'est pas concerné, même en désaccord avec le réglage',
     top.includes('mono'), JSON.stringify(top.slice(0, 8)));

  const bilan = await page.evaluate(() => window.tse.global.report().langueDeclaree);
  ok('le rapport dit ce que le second témoin a fait',
     bilan && bilan.refuse === false && bilan.servis >= 1 && bilan.ecartees >= 1,
     JSON.stringify(bilan));

  /* ── LE REFUS DU SCHÉMA ──────────────────────────────────────────────────
     `broadcastSettings { language }` est une RECONSTITUTION : cette machine
     n'a pas accès à twitch.tv. Si le schéma ne le connaît pas, la règle doit
     n'écarter personne — et ne pas redemander cinquante fois. */
  const p2 = await fresh();
  await monter(p2, 'erreur');
  await wait(p2, 1500);
  await p2.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(p2, () => window.tse.global.top(30).length > 0, 9000);
  // Plusieurs marches, pour que l'insistance se verrait si elle avait lieu.
  await wait(p2, 4000);
  const apresRefus = await p2.evaluate(() => ({
    top: window.tse.global.top(30).map(r => r.login),
    bilan: window.tse.global.report().langueDeclaree,
  }));
  ok('un schéma qui refuse la requête n\'écarte personne',
     apresRefus.top.includes('faux') && apresRefus.bilan.ecartees === 0,
     JSON.stringify(apresRefus.bilan));
  ok('…et le refus est retenu : on ne redemande pas à chaque marche',
     apresRefus.bilan.refuse === true && apresRefus.bilan.demandes === 1,
     JSON.stringify(apresRefus.bilan));

  await p2.close();
  await page.close();
});

scenario('103. Le tri ne déplace pas ce qu\'on est en train de lire', async () => {
  /* ── LE SIGNALEMENT ───────────────────────────────────────────────────────
     « Quand on regarde les cartes en Top Chaînes, la liste s'update souvent et
     parfois on n'a pas le temps de lire une carte : elle disparaît car la
     liste s'update et la souris n'est plus sur la carte qu'on survole. »

     C'est structurel : le classement mondial se retrie à chaque relevé, une
     chaîne gagne mille spectateurs, et la carte glisse sous un pointeur qui
     n'a pas bougé. L'aperçu se ferme alors non pas parce qu'on l'a quitté,
     mais parce que la carte est partie.

     TROIS ASSERTIONS, ET IL FAUT LES TROIS. Que l'ordre TIENNE pendant la
     lecture ; que les CONTENUS continuent de vivre — ce qui gênait était le
     mouvement, pas la fraîcheur ; et que l'ordre reprenne À LA FERMETURE, sans
     quoi la correction remplacerait un défaut par un pire. */
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = {
      un:    { id: 'o1', createdAt: iso, viewers: 300, game: 'Just Chatting', tags: [] },
      deux:  { id: 'o2', createdAt: iso, viewers: 200, game: 'Just Chatting', tags: [] },
      trois: { id: 'o3', createdAt: iso, viewers: 100, game: 'Just Chatting', tags: [] },
    };
    window.__addCard('un', 'Discussions', '300');
    window.__addCard('deux', 'Discussions', '200');
    window.__addCard('trois', 'Discussions', '100');
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 3, 9000);
  await page.evaluate(() =>
    document.querySelector(`[data-tse-sort-mode="viewers"]`)?.click());
  await wait(page, 600);

  const ordre = () => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].map(c => c.dataset.tseLogin));
  ok('au départ, le tri par spectateurs range un, deux, trois',
     JSON.stringify(await ordre()) === JSON.stringify(['un', 'deux', 'trois']),
     JSON.stringify(await ordre()));

  /* ── ON SURVOLE « trois », PUIS ON LE FAIT PASSER EN TÊTE ────────────────
     Sans la retenue, le tri le déplacerait de deux rangs — et le pointeur,
     lui, ne bougerait pas. */
  await hoverLogin(page, 'trois');
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  await page.evaluate(() => { window.__fx.trois.viewers = 9000; window.tse.rescan(); });
  await wait(page, 1200);
  ok('pendant qu\'un aperçu est ouvert, l\'ordre affiché ne bouge pas',
     JSON.stringify(await ordre()) === JSON.stringify(['un', 'deux', 'trois']),
     JSON.stringify(await ordre()));
  /* LA FRAÎCHEUR N'EST PAS SUSPENDUE, seulement le mouvement : le compteur de
     la carte survolée montre bien sa nouvelle valeur. Une retenue qui gèlerait
     aussi les contenus remplacerait une gêne par une carte qui ment. */
  const compteur = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'trois')
      ?.querySelector('.tse-viewers')?.textContent || '');
  ok('…mais les contenus, eux, continuent de se mettre à jour',
     /9/.test(compteur), JSON.stringify(compteur));

  /* ── ET L'ORDRE REPREND DÈS QU'ON LÂCHE ─────────────────────────────────
     La fermeture programme un scan : sans lui, la liste resterait figée
     jusqu'au relevé suivant, c'est-à-dire une demi-minute après. */
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'trois')
      ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
  });
  await attendre(page,
    () => [...document.querySelectorAll('.side-nav-card')][0]?.dataset.tseLogin === 'trois',
    6000);
  ok('…et il reprend sa place dès que l\'aperçu se ferme',
     JSON.stringify(await ordre()) === JSON.stringify(['trois', 'un', 'deux']),
     JSON.stringify(await ordre()));

  await page.close();
});

/* ═════════ LA SÉRIE DE VISIONNAGE, UNE PUCE DU BLOC FILTRE ═════════════════
   DEMANDÉ SUR CAPTURE : la ligne « Protégez votre série » « fait tache » —
   89 px pour une action, un avatar plus grand que ceux des cartes, le violet
   des liens de Twitch, un bord gauche qui n'est pas le nôtre. Piste retenue :
   une puce à nous, en tête du bloc filtre, et un réglage à trois états.

   LE DÉCOR EST LE BALISAGE RELEVÉ, à la chaîne près, et sa feuille arrive
   APRÈS la nôtre avec des « display » en « !important » (cf. __addSerie) :
   un masquage qui ne tient que par le rang de sa feuille échoue ici. */
scenario('167. La série de visionnage — une puce du bloc filtre, et son réglage', async () => {
  const page = await fresh();
  /* La bulle du premier lancement pointe la roue, en haut de la barre : à
     240 px, elle couvre la puce et prend le survol. Elle se déclare vue AVANT
     le chargement — la fermer après dépendait du moment où elle paraît. */
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await page.evaluate(() => {
    /* LA LARGEUR DE TWITCH, 240 px. Sans elle, la barre du décor prend toute
       la page, un libellé long y tient sans se couper, et trois mutants de la
       coupe survivaient : on éprouvait une place qui n'existe pas. */
    const st = document.createElement('style');
    st.textContent = '#side-nav { width: 240px; }';
    document.head.appendChild(st);
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      aube:  { id: '81', createdAt: h, viewers: 1500, game: 'Minecraft', tags: [] },
      brume: { id: '82', createdAt: h, viewers: 700,  game: 'Minecraft', tags: [] },
    };
    window.__addCard('aube', 'Minecraft', '1,5 k');
    window.__addCard('brume', 'Minecraft', '700');
  });
  await attendre(page, () => !!document.getElementById('tse-mode-row')
    && !document.body.classList.contains('tse-loading'), 15_000);
  const serie = () => page.evaluate(() => window.tse.panneau.rapport().serie);
  const secouer = () => page.evaluate(() => {
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
  });
  const sans = await serie();
  /* LA PRÉMISSE : sans ligne, rien. */
  ok('sans ligne de série, ni puce ni marque — et le rapport le dit',
     sans?.lignes === 0 && sans.masquees === 0 && sans.puce === false && sans.reglage === 'integree'
     && sans.voisin === null && Number.isFinite(sans.espacePx),
     JSON.stringify(sans));

  const LIBELLE = 'Protégez votre série, série de 3\u00a0streams chez Vesper0';
  await page.evaluate((lib) => {
    window.__serieClics = 0;
    window.__addSerie(lib);
    /* Le routeur de Twitch : un clic sur son lien est intercepté et la
       navigation se fait dans la page. Le décor l'imite, sans quoi le clic
       relayé ferait quitter la page du banc. */
    document.querySelector('a[class*="saveYourStreakSideNavRow"]').addEventListener('click', (e) => {
      e.preventDefault(); window.__serieClics++; });
  }, LIBELLE);
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-serie'), 8000);
  await wait(page, 300);

  const vue = () => page.evaluate(() => {
    const ligne = document.querySelector('a[class*="saveYourStreakSideNavRow"]');
    const toggle = ligne?.nextElementSibling;
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const vu = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
    return {
      ligne: vu(ligne), marquee: !!ligne?.hasAttribute('data-tse-ligne-serie'), toggle: vu(toggle),
      puce: !!puce, premiere: document.getElementById('tse-filter')?.firstElementChild === puce,
      /* Sous elle, la puce des stories (le décor en porte une rangée, cf.
         scénario 169), puis les onglets. */
      apres: puce?.nextElementSibling?.className || null,
      ensuite: puce?.nextElementSibling?.nextElementSibling?.id || null,
    };
  });
  const v1 = await vue();
  ok('la puce se pose EN TÊTE du bloc filtre, au-dessus des stories et des onglets',
     v1.puce && v1.premiere && /\btse-stories\b/.test(v1.apres || '') && v1.ensuite === 'tse-mode-row',
     JSON.stringify(v1));
  /* Mutants — le « a » retiré du sélecteur (la feuille de Twitch, venue
     après, gagne au rang) ; la règle du voisin retirée — la ligne ou son
     déroulant reste à l'écran. */
  ok('…la ligne de Twitch est masquée, et le « Afficher plus » collé à elle part avec elle',
     !v1.ligne && v1.marquee && !v1.toggle, JSON.stringify(v1));
  const r1 = await serie();
  ok('…sans laisser de vide : du titre au bloc, l\'écart d\'avant la ligne',
     Math.abs(r1.espacePx - sans.espacePx) <= 1, JSON.stringify({ avant: sans.espacePx, apres: r1.espacePx }));

  /* LA TRAME DES CONTRÔLES DU BLOC, mesurée contre eux : les bords des
     onglets, et le puits, le filet, le rayon et le corps de texte du menu des
     catégories. */
  const geo = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const onglets = document.getElementById('tse-mode-row');
    const menu = document.querySelector('#tse-filter .tse-dd-btn');
    const b = (e) => e.getBoundingClientRect();
    const st = (e) => getComputedStyle(e);
    const p = b(puce), o = b(onglets);
    const av = b(puce.querySelector('.tse-serie-av'));
    const fin = b(puce.querySelector('.tse-serie-fin'));
    const txt = puce.querySelector('.tse-serie-texte');
    // Sous Firefox, le texte d'un filtre est celui de la surface posée sur le <select>.
    const lu = (e) => e.parentElement.querySelector(':scope > .tse-dd-bouton') || e;
    const peau = (e) => [st(e).backgroundColor, st(e).borderTopColor, st(e).borderTopWidth,
                         st(e).borderTopLeftRadius, st(e).fontSize, st(lu(e)).color,
                         st(e).textDecorationLine].join(' ');
    const img = b(puce.querySelector('.tse-serie-av img'));
    return {
      hauteur: p.height, gauche: p.left - o.left, droite: p.right - o.right,
      peau: peau(puce), peauMenu: peau(menu), poids: st(puce).fontWeight,
      avatar: [av.left - p.left, av.width, av.height, Math.round((av.top + av.height / 2) - (p.top + p.height / 2)),
               img.width, img.height],
      finDroite: p.right - fin.right,
      texteHaut: b(txt).height,
    };
  });
  /* Mutants — la hauteur, le « box-sizing », le fond, le filet, le rayon,
     l'avatar, les marges intérieures — un pixel ou une teinte de travers. */
  ok('…avec la trame des contrôles du bloc : 28 px, les bords des onglets, leur puits, leur filet, leur rayon',
     geo.hauteur === 28 && Math.abs(geo.gauche) <= 0.5 && Math.abs(geo.droite) <= 0.5
     && geo.peau === geo.peauMenu && geo.poids === '600',
     JSON.stringify(geo));
  ok('…un avatar de 18 px centré à 6 px du bord, le nombre à 9 px de l\'autre, sur une seule ligne',
     geo.avatar.join() === '6,18,18,0,18,18' && geo.finDroite === 9 && geo.texteHaut <= 20,
     JSON.stringify(geo));

  /* LE SURVOL ET LE FOCUS, ceux du menu des catégories — sous une règle de
     lien générique posée APRÈS notre feuille, comme la page peut en avoir :
     elle recolorerait et soulignerait le texte au survol. */
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = 'a:hover { color: rgb(255, 0, 0); text-decoration: underline; }';
    document.head.appendChild(st);
  });
  await page.hover('#tse-filter > .tse-serie');
  await wait(page, 250);
  const survol = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const st = getComputedStyle(puce);
    return { filet: st.borderTopColor, texte: st.color, souligne: st.textDecorationLine,
             texteMenu: getComputedStyle(document.querySelector('#tse-filter .tse-dd-bouton')
               || document.querySelector('#tse-filter .tse-dd-btn')).color };
  });
  await page.mouse.move(700, 5);
  await page.keyboard.press('Shift');
  await page.evaluate(() => document.querySelector('#tse-filter > .tse-serie').focus());
  await wait(page, 250);
  const focus = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const st = getComputedStyle(puce);
    const r = { visible: puce.matches(':focus-visible'), filet: st.borderTopColor, anneau: st.boxShadow,
                contour: st.outlineStyle };
    puce.blur();
    return r;
  });
  ok('au survol, le filet passe au violet et le texte reste le sien ; au clavier, l\'anneau violet',
     survol.filet === 'rgba(145, 71, 255, 0.5)' && survol.texte === survol.texteMenu
     && survol.souligne === 'none'
     && focus.visible && focus.filet === 'rgb(145, 71, 255)'
     && focus.anneau === 'rgb(145, 71, 255) 0px 0px 0px 1px' && focus.contour === 'none',
     JSON.stringify({ survol, focus }));

  const contenu = () => page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    if (!puce) return null;
    const nb = puce.querySelector('.tse-serie-nombre');
    const path = puce.querySelector('.tse-serie-fin svg path');
    return {
      texte: puce.querySelector('.tse-serie-texte').textContent,
      href: puce.getAttribute('href'), titre: puce.title, aria: puce.getAttribute('aria-label'),
      src: puce.querySelector('img').getAttribute('src'),
      nombre: nb.textContent, nombreVu: getComputedStyle(nb).display !== 'none',
      flammes: puce.querySelectorAll('svg').length,
      orange: getComputedStyle(puce.querySelector('.tse-serie-fin')).color,
      flamme: path ? getComputedStyle(path).fill : null,
      anneau: getComputedStyle(puce.querySelector('.tse-serie-av')).boxShadow,
      /* Le nombre : gras, à chiffres de même chasse, à 1,1rem ; la flamme à
         12 px, trois pixels après lui. */
      typo: (() => { const st = getComputedStyle(nb);
        return [parseFloat(st.fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize),
                st.fontWeight, st.fontVariantNumeric].join(' '); })(),
      flammePx: (() => { const f = puce.querySelector('.tse-serie-fin svg')?.getBoundingClientRect();
        return f ? [f.width, f.height, Math.round(f.left - nb.getBoundingClientRect().right)] : null; })(),
      coupe: [getComputedStyle(puce.querySelector('.tse-serie-texte')).textOverflow,
              getComputedStyle(puce.querySelector('img')).objectFit].join(' '),
    };
  });
  const c1 = await contenu();
  ok('elle dit la ligne de Twitch : son texte, son avatar, son adresse, et la phrase entière en infobulle',
     c1?.texte === 'Protégez votre série' && c1.href === '/videos/4410001'
     && c1.titre === LIBELLE && c1.aria === LIBELLE
     && c1.src === 'https://cdn/vesper0-profile_image-70x70.png' && c1.flammes === 1,
     JSON.stringify(c1));
  /* Le nombre de la série, que Twitch ne montre pas — et pas le 0 collé au
     nom de la chaîne. La flamme recolorée à l'orange de Twitch : sans lui,
     son « fill » en ligne la laisserait noire. */
  const ORANGE = 'rgb(255, 176, 24)';
  ok('…et le nombre de la série, que Twitch ne montre pas, avec la flamme et l\'anneau à son orange',
     c1?.nombre === '3' && c1.nombreVu && c1.orange === ORANGE && c1.flamme === ORANGE
     && c1.anneau.includes(ORANGE) && c1.typo === '1.1 700 tabular-nums'
     && c1.flammePx?.join() === '12,12,3' && c1.coupe === 'ellipsis cover',
     JSON.stringify(c1));

  /* ── LE CLIC ─────────────────────────────────────────────────────────── */
  const clic = (init) => page.evaluate((i) => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const avant = window.__serieClics;
    let empeche = null;
    /* Écouté APRÈS la puce, sur le document : on y lit si elle a retenu la
       navigation, puis on la retient nous-mêmes — un Ctrl+clic ouvrirait un
       onglet, un clic nu quitterait la page du banc. */
    const f = (e) => { empeche = e.defaultPrevented; e.preventDefault(); };
    document.addEventListener('click', f);
    puce.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...i }));
    document.removeEventListener('click', f);
    return { relaye: window.__serieClics - avant, empeche };
  }, init);
  const nu = await clic({ button: 0 });
  ok('un clic nu est RELAYÉ au lien de Twitch, et la puce ne navigue pas elle-même',
     nu.relaye === 1 && nu.empeche === true, JSON.stringify(nu));
  const autres = [];
  for (const init of [{ button: 1 }, { button: 0, ctrlKey: true }, { button: 0, metaKey: true },
                      { button: 0, shiftKey: true }, { button: 0, altKey: true }]) {
    autres.push({ ...init, ...(await clic(init)) });
  }
  /* Mutants — chacune des cinq gardes retirée — le Ctrl+clic navigue dans
     l'onglet au lieu d'en ouvrir un. */
  ok('…mais un clic du milieu ou avec Ctrl, Méta, Maj ou Alt ne l\'est pas : la puce ouvre son adresse',
     autres.every((x) => x.relaye === 0 && x.empeche === false), JSON.stringify(autres));

  /* ── LE RAPPORT ──────────────────────────────────────────────────────── */
  ok('le rapport voit la ligne rangée, la puce, le nombre, et le voisin masqué',
     r1.lignes === 1 && r1.masquees === 1 && r1.puce === true && r1.nombre === '3'
     && r1.reglage === 'integree' && r1.voisin === 'div.side-nav-show-more-toggle__button'
     && r1.voisinMasque === true,
     JSON.stringify(r1));

  /* ── L'AVATAR NE SE RECHARGE PAS À CHAQUE PASSE ──────────────────────────
     Mutant — l'écriture inconditionnelle des attributs — le « src » réécrit
     à l'identique fait redemander l'image à chaque balayage : une vingtaine
     en deux secondes au réveil du banc. */
  const recharges = await page.evaluate(async () => {
    const img = document.querySelector('#tse-filter > .tse-serie img');
    const lire = () => window.tse.panneau.rapport().page.balayages.total;
    /* LE PREMIER CHARGEMENT D'ABORD, avant de compter. L'avatar du décor
       pointe vers une adresse que personne ne sert : sa requête échoue par le
       réseau, et quand cet échec tardait jusque dans la fenêtre de mesure, le
       banc le comptait comme une recharge (« n: 1 »). Constaté sur la 4.24.0.5
       comme sur la 4.24.0.6, quatre fois sur quatre, le jour où la réponse du
       réseau a ralenti : le défaut était celui du banc, pas du produit. Une
       réécriture du « src » à chaque passe relance, elle, un chargement — le
       mutant reste pris. */
    await new Promise((r) => {
      if (img.complete) { r(); return; }
      img.addEventListener('load', r, { once: true });
      img.addEventListener('error', r, { once: true });
      setTimeout(r, 8000);
    });
    let n = 0;
    const f = () => { n++; };
    img.addEventListener('load', f); img.addEventListener('error', f);
    const b0 = lire();
    await new Promise((r) => setTimeout(r, 2000));
    img.removeEventListener('load', f); img.removeEventListener('error', f);
    return { n, balayages: lire() - b0 };
  });
  ok('l\'avatar de la puce ne se recharge pas à chaque balayage',
     recharges.balayages >= 5 && recharges.n === 0, JSON.stringify(recharges));

  /* ── CE QUE LE NOMBRE LIT ──────────────────────────────────────────────── */
  const lireNombre = async (lib) => {
    await page.evaluate((l) => document.querySelector('a[class*="saveYourStreakSideNavRow"]')
      .setAttribute('aria-label', l), lib);
    await secouer();
    await attendre(page, (l) => document.querySelector('#tse-filter > .tse-serie')
      ?.getAttribute('aria-label') === l, 8000, lib);
    return contenu();
  };
  const milliers = await lireNombre('Protégez votre série, série de 1\u202f024\u00a0streams chez Vesper0');
  const colle = await lireNombre('Protégez votre série, série de 12 streams chez 4Kvesper');
  const deux = await lireNombre('Protégez votre série : 3 streams, plus que 2 jours');
  const aucun = await lireNombre('Protégez votre série chez Vesper0');
  /* Mutants — les séparateurs de milliers, l'une ou l'autre garde de
     voisinage, la règle du nombre unique — un nombre faux plutôt qu'aucun. */
  ok('…les milliers se lisent en un nombre ; un chiffre collé à une lettre n\'en est pas un',
     milliers?.nombre === '1024' && colle?.nombre === '12',
     JSON.stringify({ milliers: milliers?.nombre, colle: colle?.nombre }));
  ok('…deux nombres ou aucun : la puce se tait et garde sa flamme',
     deux?.nombre === '' && !deux.nombreVu && deux.flammes === 1
     && aucun?.nombre === '' && !aucun.nombreVu,
     JSON.stringify({ deux, aucun }));
  await lireNombre(LIBELLE);

  /* ── UN LIBELLÉ LONG ─────────────────────────────────────────────────────
     Une langue plus longue que le français : le texte se coupe d'une
     ellipse, sur une ligne, et ni l'avatar ni le nombre ne cèdent de place. */
  await page.evaluate(() => {
    const p = document.querySelector('a[class*="saveYourStreakSideNavRow"] p');
    p.textContent = 'Schütze deine Zuschauerserie, bevor sie heute um Mitternacht abläuft';
  });
  await secouer();
  await attendre(page, () => document.querySelector('#tse-filter > .tse-serie .tse-serie-texte')
    ?.textContent.startsWith('Schütze'), 8000);
  const long = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-serie');
    const b = (e) => e.getBoundingClientRect();
    const p = b(puce), txt = b(puce.querySelector('.tse-serie-texte')), fin = b(puce.querySelector('.tse-serie-fin'));
    return { hauteur: p.height, avatar: b(puce.querySelector('.tse-serie-av')).width,
             finDroite: p.right - fin.right, ecart: Math.round(fin.left - txt.right), texteHaut: txt.height,
             coupe: puce.querySelector('.tse-serie-texte').scrollWidth
                    > puce.querySelector('.tse-serie-texte').clientWidth + 1 };
  });
  /* Mutants — l'avatar qui peut rétrécir, le texte qui ne peut pas, le texte
     qui passe à la ligne — l'une des quatre mesures cède. */
  ok('un libellé long se coupe sur une ligne : ni la hauteur, ni l\'avatar, ni le nombre ne cèdent',
     long.hauteur === 28 && long.avatar === 18 && long.finDroite === 9 && long.ecart === 8
     && long.texteHaut <= 20 && long.coupe,
     JSON.stringify(long));
  await page.evaluate(() => {
    const p = document.querySelector('a[class*="saveYourStreakSideNavRow"] p');
    p.textContent = 'Protégez votre série';
  });

  /* ── L'AVATAR QUI DISPARAÎT ─────────────────────────────────────────────
     La puce ne garde pas une image que la ligne n'a plus : ce serait celle
     d'une autre chaîne, le jour où la série en change. */
  await page.evaluate(() => document.querySelector('a[class*="saveYourStreakSideNavRow"] img').remove());
  await secouer();
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-serie img')?.hasAttribute('src'), 8000);
  const sansAvatar = await page.evaluate(() => document.querySelector('#tse-filter > .tse-serie img')
    ?.getAttribute('src'));
  ok('…et l\'avatar retiré de la ligne quitte aussi la puce', sansAvatar === null, String(sansAvatar));

  /* ── LA LIGNE À CÔTÉ DE LA BARRE ─────────────────────────────────────────
     Son conteneur n'a pas été relevé. Les stories vivent à côté de la barre
     et non dedans : la ligne est cherchée depuis le même parent. */
  await page.evaluate(() => {
    const c = document.querySelector('.decor-serie-conteneur');
    document.getElementById('root').insertBefore(c, document.getElementById('side-nav'));
  });
  await secouer();
  await wait(page, 400);
  const dehors = await vue();
  ok('une ligne posée à côté de la barre, et non dedans, est trouvée quand même',
     dehors.puce && dehors.marquee && !dehors.ligne, JSON.stringify(dehors));
  await page.evaluate(() => {
    const c = document.querySelector('.decor-serie-conteneur');
    document.querySelector('#side-nav .side-nav__title').after(c);
  });
  await secouer();
  await wait(page, 400);

  /* ── LE RÉGLAGE ──────────────────────────────────────────────────────── */
  const regler = async (valeur) => {
    await page.evaluate((x) => window.tse.options.poser('serie', x), valeur);
    await wait(page, 300);
    return { ...(await vue()), rapport: await serie() };
  };
  const twitch = await regler('twitch');
  /* LA MESURE VOIT LA LIGNE QUAND ELLE EST LÀ. Sans cette prémisse,
     « aucun vide » plus haut serait vrai d'une mesure aveugle. */
  /* Et le rapport le dit : une ligne, aucune rangée, le voisin visible —
     les deux lectures qui n'ont de sens que si elles savent dire non. */
  ok('réglage « Comme Twitch » : la ligne et son déroulant reviennent, sans puce — et l\'écart le mesure',
     twitch.ligne && !twitch.marquee && twitch.toggle && !twitch.puce
     && twitch.rapport.reglage === 'twitch' && twitch.rapport.espacePx >= sans.espacePx + 50
     && twitch.rapport.lignes === 1 && twitch.rapport.masquees === 0
     && twitch.rapport.voisinMasque === false,
     JSON.stringify(twitch));
  const masquee = await regler('masquee');
  ok('réglage « Masquée » : ni ligne ni puce',
     !masquee.ligne && masquee.marquee && !masquee.toggle && !masquee.puce, JSON.stringify(masquee));
  const integree = await regler('integree');
  ok('réglage « Intégrée » : la puce revient en tête du bloc',
     !integree.ligne && integree.puce && integree.premiere, JSON.stringify(integree));

  /* ── TOUTES LES LIGNES ─────────────────────────────────────────────────
     Une seule a été vue. S'il en vient une seconde, elle est rangée aussi,
     et la puce parle de la première. La seconde arrive APRÈS la première,
     jamais marquée : la première garde la marque d'avant, et une seconde
     posée devant elle aurait laissé passer un marquage limité à la tête. */
  await page.evaluate(() => {
    const premier = document.querySelector('.decor-serie-conteneur');
    premier.after(window.__addSerie('Protégez votre série, série de 5\u00a0streams chez Orvalie'));
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-ligne-serie]').length === 2, 8000);
  const deuxLignes = await page.evaluate(() => ({
    visibles: [...document.querySelectorAll('a[class*="saveYourStreakSideNavRow"]')]
      .filter((l) => l.getClientRects().length > 0).length,
    nombre: document.querySelector('#tse-filter > .tse-serie .tse-serie-nombre')?.textContent,
    rapport: window.tse.panneau.rapport().serie,
  }));
  ok('une seconde ligne est rangée aussi, et la puce parle de la première',
     deuxLignes.visibles === 0 && deuxLignes.nombre === '3' && deuxLignes.rapport.lignes === 2
     && deuxLignes.rapport.masquees === 2,
     JSON.stringify(deuxLignes));
  await page.evaluate(() => document.querySelectorAll('.decor-serie-conteneur')[1].remove());
  await attendre(page, () => window.tse.panneau.rapport().serie.lignes === 1, 8000);

  /* ── TOP CHAÎNES ───────────────────────────────────────────────────────
     Ni l'une ni l'autre, quel que soit le réglage : la série parle d'une
     chaîne suivie. */
  await page.evaluate(() => document.querySelector('[data-tse-mode="global"]').click());
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-serie'), 8000);
  const top = await vue();
  const topTwitch = await regler('twitch');
  ok('en Top Chaînes, ni ligne ni puce — même réglée « Comme Twitch »',
     !top.puce && !top.ligne && !topTwitch.ligne && !topTwitch.puce,
     JSON.stringify({ top, topTwitch }));
  await regler('integree');
  await page.evaluate(() => document.querySelector('[data-tse-mode="followed"]').click());
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-serie'), 8000);
  const retour = await vue();
  ok('…et de retour sur les chaînes suivies, la puce revient',
     retour.puce && retour.premiere && !retour.ligne, JSON.stringify(retour));

  /* ── SIDEBAR RÉDUITE ───────────────────────────────────────────────────
     Notre bloc n'y est pas affiché : la ligne de Twitch reste, plutôt que de
     disparaître avec lui. Sauf réglée « Masquée ». */
  await page.evaluate(() => document.body.classList.add('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-serie'), 8000);
  await wait(page, 300);
  const reduite = await vue();
  const reduiteMasquee = await regler('masquee');
  await regler('integree');
  await page.evaluate(() => document.body.classList.remove('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-serie'), 8000);
  const depliee = await vue();
  ok('sidebar réduite, la ligne de Twitch reste — sauf réglée « Masquée » ; dépliée, la puce revient',
     reduite.ligne && !reduite.puce && !reduiteMasquee.ligne && depliee.puce && !depliee.ligne,
     JSON.stringify({ reduite, reduiteMasquee, depliee }));

  /* ── LA LIGNE S'EN VA ──────────────────────────────────────────────────── */
  await page.evaluate(() => document.querySelector('.decor-serie-conteneur').remove());
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-serie'), 8000);
  const partie = await serie();
  ok('quand Twitch retire la ligne, la puce s\'en va avec elle',
     partie.lignes === 0 && partie.puce === false, JSON.stringify(partie));
  await page.close();
});

/* ═════════ LA RANGÉE DES STORIES, UNE PUCE SOUS LA SÉRIE ═══════════════════
   DEMANDÉ SUR CAPTURE, après la série : la rangée « Ouvrir les stories »
   « fait un peu tache » — 46 px pour une action, une pile de 37 px, le violet
   des liens de Twitch, un bord gauche qui n'est pas le nôtre. Piste retenue :
   la même puce que la série, et le réglage à trois états.

   LE DÉCOR PORTE LA RANGÉE DU RELEVÉ DU 21/08, dont seul le bloc externe est
   réel : la puce ne suppose rien de l'intérieur, et ce scénario en éprouve
   plusieurs formes. Une feuille posée APRÈS la nôtre donne à la classe hachée
   de la rangée un « display » en « !important », comme les composants de
   mise en page de Twitch. */
scenario('169. La rangée des stories — une puce du bloc filtre, et son réglage', async () => {
  const page = await fresh();
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#side-nav { width: 240px; }';
    document.head.appendChild(st);
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      aube:  { id: '91', createdAt: h, viewers: 1500, game: 'Minecraft', tags: [] },
      brume: { id: '92', createdAt: h, viewers: 700,  game: 'Minecraft', tags: [] },
    };
    window.__addCard('aube', 'Minecraft', '1,5 k');
    window.__addCard('brume', 'Minecraft', '700');
  });
  await attendre(page, () => !!document.getElementById('tse-mode-row')
    && !!document.querySelector('#tse-filter > .tse-stories')
    && !document.body.classList.contains('tse-loading'), 15_000);
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '.dQMmwU { display: flex !important; }';
    document.head.appendChild(st);
    window.__storiesClics = 0;
    document.querySelector('[data-tse-stories="row"] button').addEventListener('click', () => {
      window.__storiesClics++; });
  });
  await wait(page, 300);
  const rapport = () => page.evaluate(() => window.tse.panneau.rapport().stories);
  const secouer = () => page.evaluate(() => {
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
  });
  const vue = () => page.evaluate(() => {
    const r = document.querySelector('[data-tse-stories="row"]');
    const puce = document.querySelector('#tse-filter > .tse-stories');
    return {
      rangee: !!r && getComputedStyle(r).display !== 'none',
      marquee: !!r?.hasAttribute('data-tse-stories-masquee'),
      puce: !!puce && getComputedStyle(puce).display !== 'none',
      premiere: document.getElementById('tse-filter')?.firstElementChild === puce,
      apres: puce?.nextElementSibling?.id || null,
    };
  });

  const v1 = await vue();
  ok('la puce se pose en tête du bloc filtre, au-dessus des onglets',
     v1.puce && v1.premiere && v1.apres === 'tse-mode-row', JSON.stringify(v1));
  /* Mutant — le masquage à la spécificité d'une classe — la feuille du
     décor, venue après, rend la rangée. */
  ok('…et la rangée de Twitch est masquée, malgré le « !important » de son composant',
     !v1.rangee && v1.marquee, JSON.stringify(v1));

  /* LA TRAME DES CONTRÔLES DU BLOC, mesurée contre eux, comme la série. */
  const geo = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-stories');
    const onglets = document.getElementById('tse-mode-row');
    const menu = document.querySelector('#tse-filter .tse-dd-btn');
    const bloc = document.getElementById('tse-filter');
    const b = (e) => e.getBoundingClientRect();
    const st = (e) => getComputedStyle(e);
    const p = b(puce), o = b(onglets);
    // Sous Firefox, le texte d'un filtre est celui de la surface posée sur le <select>.
    const lu = (e) => e.parentElement.querySelector(':scope > .tse-dd-bouton') || e;
    const peau = (e) => [st(e).backgroundColor, st(e).borderTopColor, st(e).borderTopWidth,
                         st(e).borderTopLeftRadius, st(e).fontSize, st(lu(e)).color,
                         st(e).textDecorationLine].join(' ');
    const pile = puce.querySelector('.tse-stories-pile');
    const imgs = [...pile.querySelectorAll('img')].map(b);
    const txt = puce.querySelector('.tse-stories-texte');
    const rg = document.createRange(); rg.selectNodeContents(txt);
    const nb = puce.querySelector('.tse-stories-nombre');
    return {
      hauteur: p.height, gauche: p.left - o.left, droite: p.right - o.right,
      peau: peau(puce), peauMenu: peau(menu), poids: st(puce).fontWeight,
      police: st(puce).fontFamily === st(bloc).fontFamily, curseur: st(puce).cursor,
      pile: [b(pile).left - p.left, b(pile).height, Math.round((b(pile).top + b(pile).height / 2) - (p.top + p.height / 2))],
      images: imgs.map((i) => [i.width, i.height]),
      rondes: [...pile.querySelectorAll('img')].every((i) => st(i).borderTopLeftRadius === '50%'
        && st(i).objectFit === 'cover' && st(i).boxShadow !== 'none'),
      chevauchement: imgs.length > 1 ? imgs[1].left - imgs[0].left : null,
      dessus: [...pile.querySelectorAll('img')].map((i) => st(i).zIndex).join(','),
      texteGauche: Math.round(rg.getBoundingClientRect().left - b(pile).right),
      nombre: [b(nb).height, p.right - b(nb).right, st(nb).backgroundColor, st(nb).color, st(nb).fontWeight],
      pastille: (() => { const t = document.createRange(); t.selectNodeContents(nb);
        const tr = t.getBoundingClientRect();
        return { largeur: b(nb).width, rayon: st(nb).borderTopLeftRadius,
                 taille: parseFloat(st(nb).fontSize) / parseFloat(st(document.documentElement).fontSize),
                 chasse: st(nb).fontVariantNumeric,
                 centre: Math.round(((tr.left + tr.width / 2) - (b(nb).left + b(nb).width / 2)) * 2) / 2 }; })(),
    };
  });
  ok('…avec la trame des contrôles du bloc : 28 px, les bords des onglets, leur puits, leur filet, leur rayon',
     geo.hauteur === 28 && Math.abs(geo.gauche) <= 0.5 && Math.abs(geo.droite) <= 0.5
     && geo.peau === geo.peauMenu && geo.poids === '600',
     JSON.stringify(geo));
  /* Mutants — la police, l'alignement ou le curseur d'un bouton laissés au
     navigateur — un texte en Arial, centré dans sa place, sous une flèche. */
  ok('…un bouton qui prend la police de la barre, s\'aligne à gauche et se montre cliquable',
     geo.police && geo.texteGauche === 8 && geo.curseur === 'pointer', JSON.stringify(geo));
  ok('…une pile de 18 px à 6 px du bord, deux avatars ronds de 15 px qui se chevauchent, le premier dessus',
     geo.pile.join() === '6,18,0' && geo.images.map((x) => x.join('x')).join() === '15x15,15x15'
     && geo.chevauchement === 7 && geo.dessus === '3,2' && geo.rondes,
     JSON.stringify(geo));
  ok('…et le nombre dans la pastille violette des compteurs, ronde, centrée, à 9 px du bord',
     geo.nombre[0] === 16 && geo.nombre[1] === 9 && geo.nombre[2] === 'rgb(145, 71, 255)'
     && geo.nombre[3] === 'rgb(255, 255, 255)' && geo.nombre[4] === '800'
     && geo.pastille.largeur === 16 && geo.pastille.rayon === '999px' && geo.pastille.taille === 0.95
     && geo.pastille.chasse === 'tabular-nums' && Math.abs(geo.pastille.centre) <= 0.5,
     JSON.stringify({ nombre: geo.nombre, pastille: geo.pastille }));

  const contenu = () => page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-stories');
    if (!puce) return null;
    const nb = puce.querySelector('.tse-stories-nombre');
    return {
      texte: puce.querySelector('.tse-stories-texte').textContent,
      nombre: nb.textContent, nombreVu: getComputedStyle(nb).display !== 'none',
      titre: puce.title, aria: puce.getAttribute('aria-label'),
      sources: [...puce.querySelectorAll('.tse-stories-pile img')].map((i) => i.getAttribute('src')),
      nonLues: puce.classList.contains('tse-stories--non-lues'),
      anneau: getComputedStyle(puce.querySelector('.tse-stories-pile')).backgroundImage,
      neutre: getComputedStyle(puce.querySelector('.tse-stories-pile')).backgroundColor,
      pileVue: getComputedStyle(puce.querySelector('.tse-stories-pile')).display !== 'none',
    };
  });
  const c1 = await contenu();
  ok('elle dit la rangée de Twitch : son texte, ses avatars, et le nombre de chaînes aux stories non lues',
     c1?.texte === 'Ouvrir les stories' && c1.nombre === '4' && c1.nombreVu
     && c1.sources.join() === 'https://cdn/a.png,https://cdn/b.png'
     && c1.titre === '4 chaînes avec des stories non lues'
     && c1.aria === 'Ouvrir les stories, 4 chaînes avec des stories non lues',
     JSON.stringify(c1));
  /* L'anneau de Twitch, violet → cyan, mesuré sur la capture : il dit « non
     lues », et il ne le dit que si un nombre a été lu. */
  ok('…et l\'anneau violet → cyan des non lues autour de la pile',
     c1?.nonLues && /linear-gradient/.test(c1.anneau) && c1.anneau.includes('rgb(145, 71, 255)')
     && c1.anneau.includes('rgb(11, 193, 246)'),
     JSON.stringify(c1));

  /* ── LES AVATARS NE SE RECHARGENT PAS À CHAQUE PASSE ─────────────────────
     Mutant — l'adresse réécrite sans comparer — chaque image de la pile est
     redemandée à chaque balayage, une vingtaine de fois en deux secondes. */
  const recharges = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('#tse-filter > .tse-stories .tse-stories-pile img')];
    const lire = () => window.tse.panneau.rapport().page.balayages.total;
    let n = 0;
    const f = () => { n++; };
    for (const i of imgs) { i.addEventListener('load', f); i.addEventListener('error', f); }
    const b0 = lire();
    await new Promise((r) => setTimeout(r, 2000));
    for (const i of imgs) { i.removeEventListener('load', f); i.removeEventListener('error', f); }
    return { images: imgs.length, n, balayages: lire() - b0 };
  });
  ok('les avatars de la pile ne se rechargent pas à chaque balayage',
     recharges.images === 2 && recharges.balayages >= 5 && recharges.n === 0, JSON.stringify(recharges));

  /* ── LE SURVOL ET LE FOCUS, ceux de la série et du menu ─────────────── */
  await page.hover('#tse-filter > .tse-stories');
  await wait(page, 250);
  const survol = await page.evaluate(() => getComputedStyle(document.querySelector('#tse-filter > .tse-stories')).borderTopColor);
  await page.mouse.move(700, 5);
  await page.keyboard.press('Shift');
  await page.evaluate(() => document.querySelector('#tse-filter > .tse-stories').focus());
  await wait(page, 250);
  const focus = await page.evaluate(() => {
    const puce = document.querySelector('#tse-filter > .tse-stories');
    const st = getComputedStyle(puce);
    const r = { visible: puce.matches(':focus-visible'), filet: st.borderTopColor, anneau: st.boxShadow,
                contour: st.outlineStyle };
    puce.blur();
    return r;
  });
  ok('au survol, le filet passe au violet ; au clavier, l\'anneau violet',
     survol === 'rgba(145, 71, 255, 0.5)' && focus.visible && focus.filet === 'rgb(145, 71, 255)'
     && focus.anneau === 'rgb(145, 71, 255) 0px 0px 0px 1px' && focus.contour === 'none',
     JSON.stringify({ survol, focus }));

  /* ── LE CLIC ─────────────────────────────────────────────────────────── */
  const clics = await page.evaluate(() => {
    const avant = window.__storiesClics;
    document.querySelector('#tse-filter > .tse-stories').click();
    return window.__storiesClics - avant;
  });
  ok('un clic sur la puce est relayé au bouton de la rangée, une fois', clics === 1, String(clics));

  /* ── CE QUE LA PUCE LIT, SUR PLUSIEURS FORMES ────────────────────────────
     Seul le bloc externe est relevé. On change donc l'intérieur : les
     étiquettes, les images, ce qu'on peut cliquer. */
  const modifier = async (f) => {
    await page.evaluate(f);
    await secouer();
    await wait(page, 400);
    return { ...(await contenu()), rapport: await rapport() };
  };
  const sansNombre = await modifier(() => document.querySelector('[data-tse-stories="row"] [aria-label*="non lues"]')
    .setAttribute('aria-label', 'Des stories non lues'));
  /* Mutants — la classe « non lues » posée sans nombre, la règle « :empty » —
     l'anneau des non lues sans rien pour le justifier, une pastille vide. */
  ok('sans nombre lisible, pas de pastille, et un anneau neutre : on ne dit pas « non lues » sans l\'avoir lu',
     sansNombre.nombre === '' && !sansNombre.nombreVu && !sansNombre.nonLues
     && sansNombre.anneau === 'none' && sansNombre.neutre === 'rgb(70, 70, 86)'
     && sansNombre.titre === 'Ouvrir les stories' && sansNombre.aria === 'Ouvrir les stories',
     JSON.stringify(sansNombre));
  const doublon = await modifier(() => {
    document.querySelector('[data-tse-stories="row"] [aria-label="Des stories non lues"]')
      .setAttribute('aria-label', '4 chaînes avec des stories non lues');
    document.querySelector('[data-tse-stories="row"] button').setAttribute('aria-label', '4 stories');
  });
  const deux = await modifier(() => document.querySelector('[data-tse-stories="row"] button')
    .setAttribute('aria-label', '5 stories'));
  /* Mutant — le compte des étiquettes au lieu des nombres distincts — le même
     nombre dit deux fois devient illisible ; deux nombres différents, lus. */
  ok('…le même nombre dit deux fois se lit ; deux nombres différents ne se lisent pas',
     doublon.nombre === '4' && deux.nombre === '' && doublon.rapport.etiquettes === 3,
     JSON.stringify({ doublon: doublon.nombre, deux: deux.nombre, etiquettes: doublon.rapport.etiquettes }));
  await modifier(() => document.querySelector('[data-tse-stories="row"] button').removeAttribute('aria-label'));

  const quatre = await modifier(() => {
    const zone = document.querySelector('[data-tse-stories="row"] [aria-label*="non lues"]');
    for (const src of ['https://cdn/b.png', 'https://cdn/c.png', 'https://cdn/d.png']) {
      const d = document.createElement('div');
      d.innerHTML = '<div class="tw-avatar"><img class="tw-image-avatar" alt="" src="' + src + '"></div>';
      zone.appendChild(d);
    }
  });
  const une = await modifier(() => {
    const imgs = [...document.querySelectorAll('[data-tse-stories="row"] img')];
    imgs.slice(1).forEach((i) => i.closest('div').remove());
  });
  const aucune = await modifier(() => document.querySelector('[data-tse-stories="row"] img').closest('div').remove());
  /* Mutants — la borne à trois, le dédoublonnage, les images en trop jamais
     retirées, la pile vide laissée à l'écran. */
  ok('…trois avatars au plus, sans doublon ; une image retirée de la rangée quitte la pile',
     quatre.sources.join() === 'https://cdn/a.png,https://cdn/b.png,https://cdn/c.png'
     && une.sources.join() === 'https://cdn/a.png' && aucune.sources.length === 0 && !aucune.pileVue
     && quatre.pileVue,
     JSON.stringify({ quatre: quatre.sources, une: une.sources, aucune: aucune.sources }));
  await page.evaluate(() => {
    const zone = document.querySelector('[data-tse-stories="row"] [aria-label*="non lues"]');
    zone.innerHTML = '<div><div class="tw-avatar"><img class="tw-image-avatar" alt="" src="https://cdn/a.png"></div></div>'
      + '<div><div class="tw-avatar"><img class="tw-image-avatar" alt="" src="https://cdn/b.png"></div></div>';
  });
  /* LES AUTRES FORMES DU CONTENU. Une image encore sans adresse (le chargement
     paresseux en rend) ; un texte caché hors du paragraphe et un premier
     paragraphe qui n'est pas le libellé ; un libellé coupé de retours à la
     ligne ; l'étiquette posée sur la rangée elle-même ; un nombre à deux
     chiffres, qui élargit la pastille de ses marges. */
  const formesTexte = await modifier(() => {
    const r = document.querySelector('[data-tse-stories="row"]');
    const zone = r.querySelector('[aria-label*="non lues"]');
    zone.insertAdjacentHTML('afterbegin', '<div><div class="tw-avatar"><img class="tw-image-avatar" alt=""></div></div>');
    zone.insertAdjacentHTML('beforeend', '<span>4</span>');
    r.querySelector('button').insertAdjacentHTML('afterbegin', '<p>Nouveau</p>');
    [...r.querySelectorAll('p')].pop().textContent = 'Ouvrir\n   les  stories';
    r.setAttribute('aria-label', zone.getAttribute('aria-label').replace('4', '12'));
    zone.removeAttribute('aria-label');
  });
  const largeur = await page.evaluate(() => {
    const nb = document.querySelector('#tse-filter > .tse-stories .tse-stories-nombre');
    const t = document.createRange(); t.selectNodeContents(nb);
    return Math.round(nb.getBoundingClientRect().width - t.getBoundingClientRect().width);
  });
  /* Mutants — le premier paragraphe au lieu du dernier, le texte entier de
     la rangée, les espaces laissés tels quels, l'image sans adresse gardée,
     l'étiquette de la rangée ignorée, la pastille sans marges. */
  ok('…le libellé du dernier paragraphe, espaces ramenés ; une image sans adresse ignorée ; l\'étiquette de la rangée lue',
     formesTexte.texte === 'Ouvrir les stories' && formesTexte.sources.join() === 'https://cdn/a.png,https://cdn/b.png'
     && formesTexte.nombre === '12' && largeur === 8,
     JSON.stringify({ texte: formesTexte.texte, sources: formesTexte.sources, nombre: formesTexte.nombre, largeur }));
  await page.evaluate(() => {
    const r = document.querySelector('[data-tse-stories="row"]');
    r.removeAttribute('aria-label');
    r.querySelector('button').innerHTML = '<div aria-label="4 chaînes avec des stories non lues">'
      + '<div><div class="tw-avatar"><img class="tw-image-avatar" alt="" src="https://cdn/a.png"></div></div>'
      + '<div><div class="tw-avatar"><img class="tw-image-avatar" alt="" src="https://cdn/b.png"></div></div>'
      + '</div><div aria-label="Ouvrir les stories"><p title="Ouvrir les stories">Ouvrir les stories</p></div>';
  });

  /* CE QU'UN CLIC ACTIONNE : le bouton s'il y en a un ; un élément qui en
     joue le rôle ; un lien ; la rangée elle-même à défaut. */
  const formes = await page.evaluate(async () => {
    const r = document.querySelector('[data-tse-stories="row"]');
    const b = r.querySelector('button');
    const lire = async () => { await new Promise((ok) => setTimeout(ok, 50));
      return window.tse.panneau.rapport().stories.cible; };
    const out = { bouton: await lire() };
    const role = document.createElement('div'); role.setAttribute('role', 'button');
    role.setAttribute('data-a-target', 'stories-open');
    role.append(...b.childNodes); b.replaceWith(role);
    out.role = await lire();
    out.reperes = Object.values(window.tse.panneau.rapport().stories.squelette)[1];
    const lien = document.createElement('a'); lien.href = '/stories';
    lien.append(...role.childNodes); role.replaceWith(lien);
    out.lien = await lire();
    const nu = document.createElement('div'); nu.append(...lien.childNodes); lien.replaceWith(nu);
    out.nu = await lire();
    let recus = 0;
    const f = () => { recus++; };
    r.addEventListener('click', f);
    document.querySelector('#tse-filter > .tse-stories').click();
    r.removeEventListener('click', f);
    out.clicRangee = recus;
    const bouton = document.createElement('button'); bouton.append(...nu.childNodes); nu.replaceWith(bouton);
    bouton.addEventListener('click', () => { window.__storiesClics++; });
    out.retour = await lire();
    return out;
  });
  ok('…le clic va au bouton, à l\'élément qui en joue le rôle, au lien, et à la rangée à défaut',
     formes.bouton === 'button' && formes.role === 'div' && formes.lien === 'a' && formes.nu === 'rangee'
     && formes.clicRangee === 1 && formes.retour === 'button'
     && formes.reperes === '· div[role=button][data-a-target=stories-open]',
     JSON.stringify(formes));

  /* ── LE RÉGLAGE ──────────────────────────────────────────────────────── */
  const regler = async (valeur) => {
    await page.evaluate((x) => window.tse.options.poser('stories', x), valeur);
    await wait(page, 300);
    return { ...(await vue()), rapport: await rapport() };
  };
  const twitch = await regler('twitch');
  /* Twitch ne lui pose de marge qu'en haut (0,7rem, en ligne) : sans la
     nôtre en bas, elle toucherait ce qui la suit. Vérifié là où elle se voit,
     sous « Comme Twitch » (auparavant au scénario 35). */
  const marges = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('[data-tse-stories="row"]'));
    return [cs.marginTop, cs.marginBottom];
  });
  ok('réglage « Comme Twitch » : la rangée revient, sans puce, et respire autant en dessous qu\'au-dessus',
     twitch.rangee && !twitch.marquee && !twitch.puce && marges.join() === '7px,7px'
     && twitch.rapport.reglage === 'twitch' && twitch.rapport.masquee === false,
     JSON.stringify({ twitch, marges }));
  const masquee = await regler('masquee');
  ok('réglage « Masquée » : ni rangée ni puce',
     !masquee.rangee && masquee.marquee && !masquee.puce, JSON.stringify(masquee));
  const integree = await regler('integree');
  ok('réglage « Intégrée » : la puce revient en tête du bloc',
     !integree.rangee && integree.puce && integree.premiere, JSON.stringify(integree));

  /* L'ANCIEN INTERRUPTEUR. Jusqu'à la 4.22, « stories » valait vrai ou faux ;
     le stockage et les exports en portent encore. Faux — masquées — le reste ;
     vrai était le défaut, et devient celui d'aujourd'hui. Le reste est refusé,
     et la série, qui n'a jamais été un interrupteur, n'apprend rien. */
  const anciens = await page.evaluate(() => {
    const o = window.tse.options;
    const r = {};
    r.faux = [o.poser('stories', false), o().stories];
    r.vrai = [o.poser('stories', true), o().stories];
    r.rose = [o.poser('stories', 'rose'), o().stories];
    /* Une CHAÎNE « false » n'est pas l'ancien interrupteur : seul un vrai
       booléen se convertit, le reste est refusé comme n'importe quelle
       valeur inconnue. */
    r.chaine = [o.poser('stories', 'false'), o().stories];
    r.serie = [o.poser('serie', false), o().serie];
    return r;
  });
  await page.evaluate(() => localStorage.setItem('tse:options', JSON.stringify({ stories: false })));
  await page.reload();
  await attendre(page, () => !!document.getElementById('tse-mode-row')
    && !!document.querySelector('[data-tse-stories="row"]'), 15_000);
  await wait(page, 400);
  const recharge = { ...(await vue()), reglage: await page.evaluate(() => window.tse.options().stories) };
  ok('l\'ancien « éteint » devient « Masquée », à la pose comme au rechargement ; l\'ancien « allumé » devient le défaut',
     anciens.faux.join() === 'true,masquee' && anciens.vrai.join() === 'true,integree'
     && anciens.rose.join() === 'false,integree' && anciens.chaine.join() === 'false,integree'
     && anciens.serie.join() === 'false,integree'
     && recharge.reglage === 'masquee' && !recharge.rangee && !recharge.puce,
     JSON.stringify({ anciens, recharge }));
  await page.evaluate(() => window.tse.options.poser('stories', 'integree'));
  /* Le rechargement a emporté le décor posé à la main : la largeur, la
     feuille de la rangée et les cartes, qu'on remet. */
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#side-nav { width: 240px; } .dQMmwU { display: flex !important; }';
    document.head.appendChild(st);
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      aube:  { id: '91', createdAt: h, viewers: 1500, game: 'Minecraft', tags: [] },
      brume: { id: '92', createdAt: h, viewers: 700,  game: 'Minecraft', tags: [] },
    };
    window.__addCard('aube', 'Minecraft', '1,5 k');
    window.__addCard('brume', 'Minecraft', '700');
  });
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-stories'), 8000);

  /* ── TOP CHAÎNES ─────────────────────────────────────────────────────── */
  await page.evaluate(() => document.querySelector('[data-tse-mode="global"]').click());
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-stories'), 8000);
  const top = await vue();
  const topTwitch = await regler('twitch');
  ok('en Top Chaînes, ni rangée ni puce — même réglée « Comme Twitch »',
     !top.puce && !top.rangee && !topTwitch.rangee && !topTwitch.puce,
     JSON.stringify({ top, topTwitch }));
  await regler('integree');
  await page.evaluate(() => document.querySelector('[data-tse-mode="followed"]').click());
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-stories'), 8000);
  const retour = await vue();
  ok('…et de retour sur les chaînes suivies, la puce revient',
     retour.puce && retour.premiere && !retour.rangee, JSON.stringify(retour));

  /* ── SIDEBAR RÉDUITE ─────────────────────────────────────────────────── */
  await page.evaluate(() => document.body.classList.add('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !document.querySelector('#tse-filter > .tse-stories'), 8000);
  await wait(page, 300);
  const reduite = await vue();
  const reduiteMasquee = await regler('masquee');
  await regler('integree');
  await page.evaluate(() => document.body.classList.remove('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-stories'), 8000);
  const depliee = await vue();
  ok('sidebar réduite, la rangée de Twitch reste — sauf réglée « Masquée » ; dépliée, la puce revient',
     reduite.rangee && !reduite.puce && !reduiteMasquee.rangee && depliee.puce && !depliee.rangee,
     JSON.stringify({ reduite, reduiteMasquee, depliee }));

  /* ── LA PLACE DE LA CAPTURE : APRÈS NOTRE BLOC ───────────────────────────
     Le relevé du 21/08 la mettait à côté de la barre ; la capture du 28/09
     la montre sous notre bloc, collée aux cartes. La puce doit la trouver
     aussi là, et la masquer sans laisser d'écart. */
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
  const avantDeplacement = await rapport();
  await page.evaluate(() => {
    const r = document.querySelector('[data-tse-stories="row"]');
    const section = document.querySelector('.side-nav-section[aria-label="Chaînes suivies"]');
    section.parentElement.insertBefore(r, section);
  });
  await secouer();
  await wait(page, 400);
  const apresBloc = { ...(await vue()), rapport: await rapport() };
  const apresBlocTwitch = await regler('twitch');
  await regler('integree');
  ok('rendue sous notre bloc, comme sur la capture, elle est trouvée et rangée — sans laisser d\'écart',
     avantDeplacement.place === 'avant-bloc' && avantDeplacement.dansBarre === false
     && apresBloc.puce && apresBloc.premiere && !apresBloc.rangee
     && apresBloc.rapport.place === 'apres-bloc' && apresBloc.rapport.dansBarre === true
     && apresBloc.rapport.espaceCartesPx === avantDeplacement.espaceCartesPx
     && apresBlocTwitch.rapport.espaceCartesPx >= avantDeplacement.espaceCartesPx + 30,
     JSON.stringify({ avant: avantDeplacement.espaceCartesPx, apres: apresBloc.rapport.espaceCartesPx,
                      twitch: apresBlocTwitch.rapport.espaceCartesPx, place: apresBloc.rapport.place }));

  /* ── LE RAPPORT ──────────────────────────────────────────────────────── */
  const r1 = await rapport();
  const lignes = Object.values(r1.squelette || {});
  ok('le rapport dit ce que la puce a lu, et le squelette de la rangée, dans l\'ordre et sans un mot',
     r1.rangee && r1.masquee && r1.puce && r1.nombre === '4' && r1.etiquettes === 2 && r1.images === 2
     && r1.cible === 'button' && r1.reglage === 'integree'
     && lignes[0] === 'div.storiesLeftNavSection--csO9S' && lignes[1] === '· button'
     && lignes.some((y) => y.includes('[aria-label]')) && lignes.some((y) => y.includes('img.tw-image-avatar'))
     && lignes.every((y) => !/Ouvrir|chaînes|https?:/.test(y)),
     JSON.stringify({ ...r1, squelette: lignes.slice(0, 5) }));

  /* ── CE QUI N'EST PAS LA RANGÉE ──────────────────────────────────────────
     La rangée retirée par Twitch, deux candidats restent : notre propre puce,
     dont la classe dit « stories », et le décor « stories » d'une carte dont
     la chaîne en publie. Aucun des deux ne doit devenir la rangée. */
  await page.evaluate(() => document.querySelector('[data-tse-stories="row"]').remove());
  await secouer();
  await wait(page, 500);
  const partie = await page.evaluate(() => ({
    marques: document.querySelectorAll('[data-tse-stories="row"]').length,
    puce: !!document.querySelector('#tse-filter > .tse-stories'),
  }));
  await page.evaluate(() => {
    window.__avatarStories = ['conteuse'];
    window.__fx.conteuse = { id: '93', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                             viewers: 900, game: 'Minecraft', tags: [] };
    window.__addCard('conteuse', 'Minecraft', '900');
  });
  await attendre(page, () => !!document.querySelector('.side-nav-card[data-tse-login="conteuse"]'), 8000);
  await secouer();
  await wait(page, 500);
  const decor = await page.evaluate(() => ({
    marques: document.querySelectorAll('[data-tse-stories="row"]').length,
    puce: !!document.querySelector('#tse-filter > .tse-stories'),
    anneau: !!document.querySelector('.side-nav-card[data-tse-login="conteuse"] [class*="stories"]'),
  }));
  /* Mutants — l'une ou l'autre exclusion retirée — notre puce se prend pour
     la rangée et se masque elle-même ; l'avatar d'une chaîne devient la pile. */
  ok('quand Twitch retire la rangée, la puce s\'en va, et ni elle ni le décor d\'une carte ne sont pris pour la rangée',
     partie.marques === 0 && !partie.puce && decor.anneau && decor.marques === 0 && !decor.puce,
     JSON.stringify({ partie, decor }));
  await page.close();
});

/* ═════════ LE BLOC S'ALIGNE SUR LE TITRE ═════════════════════════════════════
   SIGNALÉ SUR DEUX CAPTURES. La première : les réglages, la série et les
   stories avaient plus de marge que les boutons de tri et que le titre — 16 px
   contre 10 à 11 ; le bloc avait 12 px, un conteneur de Twitch en ajoutait 4.
   La seconde, après la 4.23.1 : « bonne à gauche, pas à droite » — 12 px d'un
   côté, 5 de l'autre. Le titre de Twitch est asymétrique, son bouton de repli
   descend presque au bord ; la marge de droite est donc le MIROIR de celle de
   gauche, pas la marge intérieure droite du titre.

   LE DÉCOR REPRODUIT LA SECONDE CAPTURE : une barre de 240 px dont le
   conteneur décale le bloc de 4 px, un titre qui déborde de ce décalage, avec
   12 px de marge intérieure à gauche et 5 à droite. Puis une colonne
   asymétrique plus étroite, une trop étroite pour six tris, et des titres
   masqué, absurde, plus large que le bloc. */
scenario('170. Le bloc filtre — la marge du titre, des deux côtés', async () => {
  const page = await fresh();
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.id = 'geometrie-twitch';
    st.textContent = '#side-nav { width: 240px; padding: 0 4px; box-sizing: border-box; }'
      + ' #side-nav .side-nav__title { margin: 0 -4px; padding: 0 5px 0 12px; display: flex; align-items: center; }';
    document.head.appendChild(st);
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { aube: { id: '95', createdAt: h, viewers: 1500, game: 'Minecraft', tags: [] } };
    window.__addCard('aube', 'Minecraft', '1,5 k');
    window.__addSerie('Protégez votre série, série de 3 streams chez Vesper0');
  });
  await attendre(page, () => !!document.querySelector('#tse-filter > .tse-serie')
    && !!document.querySelector('#tse-filter > .tse-stories')
    && !document.body.classList.contains('tse-loading'), 15_000);
  await wait(page, 300);
  const secouer = () => page.evaluate(() => {
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
  });
  /* Chaque contrôle, mesuré contre la colonne attendue : du début du titre à
     la même distance du bord opposé de la barre (la boîte du titre). */
  const bords = () => page.evaluate(() => {
    const titre = document.querySelector('#side-nav .side-nav__title');
    const t = titre.getBoundingClientRect(), st = getComputedStyle(titre);
    const marge = parseFloat(st.paddingLeft);
    const col = [t.left + marge, t.right - marge];
    const bloc = document.getElementById('tse-filter');
    const r = (e) => { const b = e.getBoundingClientRect(); return [b.left - col[0], b.right - col[1]].map((v) => Math.round(v * 10) / 10); };
    const tris = [...document.querySelectorAll('#tse-sort-row > button')];
    const onglets = document.getElementById('tse-mode-row').getBoundingClientRect();
    return {
      titre: [st.paddingLeft, st.paddingRight],
      colonne: Math.round((col[1] - col[0]) * 10) / 10,
      marges: [getComputedStyle(bloc).paddingLeft, getComputedStyle(bloc).paddingRight],
      barre: [onglets.left - t.left, t.right - onglets.right].map((v) => Math.round(v * 10) / 10),
      serie: r(document.querySelector('#tse-filter > .tse-serie')),
      stories: r(document.querySelector('#tse-filter > .tse-stories')),
      onglets: r(document.getElementById('tse-mode-row')),
      menus: r(document.querySelector('#tse-filter .tse-filter-row')),
      tris: [r(tris[0])[0], r(tris[tris.length - 1])[1]],
      /* L'écart MESURÉ entre deux boutons : la valeur calculée de « gap »
         reste l'expression « min(…) », non résolue. */
      ecart: Math.round((tris[1].getBoundingClientRect().left - tris[0].getBoundingClientRect().right) * 10) / 10,
      rapport: window.tse.panneau.rapport().alignement,
    };
  });
  const aligne = (m) => [m.serie, m.stories, m.onglets, m.menus, m.tris]
    .every(([g, d]) => Math.abs(g) <= 0.5 && Math.abs(d) <= 0.5);

  const capture = await bords();
  /* LA PRÉMISSE : le titre est bien asymétrique, comme sur la capture. Sans
     elle, un titre à 10 px des deux côtés laissait passer la règle de la
     4.23.1, qui prenait sa marge de droite. */
  ok('le décor reproduit la capture : un titre à 12 px de marge à gauche, 5 à droite',
     capture.titre.join() === '12px,5px', JSON.stringify(capture.titre));
  /* Mutants — la mesure retirée, la variable ignorée par la feuille, la
     marge intérieure DROITE du titre prise à droite (la 4.23.1) — 6 px des
     deux côtés, ou 12 d'un côté et 5 de l'autre : la capture. */
  ok('les marges du bloc sont mesurées sur le titre : 8 px de part et d\'autre',
     capture.marges.join() === '8px,8px' && capture.rapport.source === 'titre', JSON.stringify(capture));
  ok('…série, stories, onglets, menus et tris commencent avec le titre, et finissent à la même distance du bord opposé',
     aligne(capture) && capture.barre.join() === '12,12', JSON.stringify(capture));
  ok('…les six tris y tiennent, leur écart ramené à 9,6 px',
     capture.ecart === 9.6, String(capture.ecart));
  ok('…et le rapport le dit : la marge du titre, 12 px, de chaque côté, et rien ne déborde',
     capture.rapport.margeTitrePx === 12 && capture.rapport.margeGauchePx === 12
     && capture.rapport.margeDroitePx === 12
     && capture.rapport.trisDebordePx === 0 && capture.rapport.colonnePx === 216,
     JSON.stringify(capture.rapport));

  /* UNE COLONNE PLUS ÉTROITE : 16 px à gauche, 14 à droite. La marge de
     droite reste le miroir de celle de gauche — 16 —, et la rangée des tris
     ne déborde pas : c'est son écart qui cède. Mutants — l'écart fixe de
     10 px, la marge intérieure droite du titre. */
  const poserTitre = (css) => page.evaluate((c) => {
    document.getElementById('geometrie-twitch').textContent += ` #side-nav .side-nav__title { ${c} }`;
  }, css);
  await poserTitre('padding: 0 14px 0 16px;');
  await secouer();
  await wait(page, 400);
  const etroite = await bords();
  ok('dans une colonne de 208 px, la droite reste le miroir de la gauche, et l\'écart des tris cède',
     etroite.colonne === 208 && etroite.marges.join() === '12px,12px' && aligne(etroite)
     && etroite.barre.join() === '16,16' && etroite.ecart === 8
     && etroite.rapport.trisDebordePx === 0 && etroite.rapport.colonnePx === 208,
     JSON.stringify(etroite));

  /* PLUS ÉTROITE QUE SIX BOUTONS : 160 px. L'écart tombe à zéro, les boutons
     gardent leurs 28 px, et le rapport dit de combien ils débordent. */
  await poserTitre('padding: 0 40px;');
  await secouer();
  await wait(page, 400);
  const tropEtroite = await bords();
  ok('…plus étroite que six boutons, les tris débordent, et le rapport dit de combien',
     tropEtroite.colonne === 160 && tropEtroite.marges.join() === '36px,36px'
     && tropEtroite.ecart === 0 && tropEtroite.rapport.trisDebordePx === 4,
     JSON.stringify({ colonne: tropEtroite.colonne, marges: tropEtroite.marges, ecart: tropEtroite.ecart,
                      rapport: tropEtroite.rapport }));

  /* UN CONTENEUR DÉCENTRÉ : 6 px à gauche, 2 à droite — une barre de
     défilement, par exemple, qui prend sa place d'un seul côté. Le bloc n'est
     plus centré dans la barre, et ses deux marges diffèrent pour que ses
     contrôles, eux, le soient. Mutant — la marge de droite recopiée sur celle
     de gauche — les contrôles se décalent de 4 px. */
  await page.evaluate(() => { document.getElementById('geometrie-twitch').textContent +=
    ' #side-nav { padding: 0 2px 0 6px; } #side-nav .side-nav__title { margin: 0 -2px 0 -6px; padding: 0 5px 0 12px; }'; });
  await secouer();
  await wait(page, 400);
  const decentre = await bords();
  ok('dans un conteneur décentré, les deux marges du bloc diffèrent pour que ses contrôles restent symétriques',
     decentre.marges.join() === '6px,10px' && aligne(decentre) && decentre.barre.join() === '12,12'
     && decentre.rapport.margeGauchePx === 12 && decentre.rapport.margeDroitePx === 12,
     JSON.stringify(decentre));

  /* SANS TITRE MESURABLE, la feuille garde 6 px : titre masqué, titre dont
     la marge dépasse ce qu'une marge peut être, titre qui déborde du bloc. */
  const lireMarges = () => page.evaluate(() => {
    const bloc = document.getElementById('tse-filter');
    return { marges: [getComputedStyle(bloc).paddingLeft, getComputedStyle(bloc).paddingRight],
             variable: bloc.style.getPropertyValue('--tse-bloc-g'),
             rapport: window.tse.panneau.rapport().alignement };
  });
  /* En ligne : la règle qui met le titre en « flex » pour la roue pèse plus
     lourd qu'un sélecteur de décor. */
  await page.evaluate(() => { document.querySelector('#side-nav .side-nav__title').style.display = 'none'; });
  await secouer();
  await wait(page, 400);
  const masque = await lireMarges();
  await page.evaluate(() => { document.querySelector('#side-nav .side-nav__title').style.display = ''; });
  await poserTitre('padding: 0 60px;');
  await secouer();
  await wait(page, 400);
  const absurde = await lireMarges();
  await poserTitre('margin: 0 -8px 0 -10px; padding: 0;');
  await secouer();
  await wait(page, 400);
  const negatif = await lireMarges();
  /* Mutants — le repli de la feuille, l'une ou l'autre borne — une marge
     nulle, négative ou de 56 px. */
  ok('sans titre mesurable — masqué, d\'une marge qui n\'en est pas une, ou plus large que le bloc —, le bloc garde 6 px',
     masque.marges.join() === '6px,6px' && masque.variable === '' && masque.rapport.source === 'defaut'
     && absurde.marges.join() === '6px,6px' && absurde.variable === ''
     && negatif.marges.join() === '6px,6px' && negatif.variable === '',
     JSON.stringify({ masque: masque.marges, absurde: absurde.marges, negatif: negatif.marges }));
  /* Et le rapport, sur le titre absurde du conteneur décentré, dit ce qui
     reste : 60 px de titre, et des marges inégales — 12 d'un côté, 8 de
     l'autre —, puisque la feuille ne sait pas le décentrage. */
  ok('…et le rapport dit alors les marges qui restent, inégales',
     absurde.rapport.source === 'defaut' && absurde.rapport.margeTitrePx === 60
     && absurde.rapport.margeGauchePx === 12 && absurde.rapport.margeDroitePx === 8
     && absurde.rapport.colonnePx === 220,
     JSON.stringify(absurde.rapport));
  await page.close();
});

scenario('235. La carte sponsorisée obéit aux filtres de la liste suivie (4.33.0.11)', async () => {
  /* LE SECOND DÉFAUT DU SIGNALEMENT. Les filtres de catégorie et de langue
     ne touchaient qu'aux cartes dont le lien porte le marqueur des chaînes
     suivies, `data-test-selector="followed-channel"`. La carte sponsorisée
     d'une chaîne suivie n'en porte pas : son lien est
     `side-nav-card__link--promoted-followed`. Elle restait donc à l'écran
     sous n'importe quel filtre — « Slots » choisi, et une chaîne
     d'« Événements spéciaux » au milieu. */
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 1800_000).toISOString();
    window.__fx = {
      suivi1: { id: 'id-s1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: ['Français'] },
      promo1: { id: 'id-p1', createdAt: h, viewers: 5400, game: 'Special Events', tags: ['English'] },
    };
    window.__addCard('suivi1', 'Just Chatting', '400');
    window.__addPromotedCard('promo1', 'Special Events', '5,4 k', 'Savonia');
  });
  await attendre(page, () => ['suivi1', 'promo1'].every((l) =>
    !!document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`)), 15_000);
  const vues = () => page.evaluate(() => Object.fromEntries(['suivi1', 'promo1'].map((l) => {
    const c = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    return [l, !!c && c.getClientRects().length > 0];
  })));
  const choisir = (dd, val) => page.evaluate(([id, v]) => {
    const opt = [...document.querySelectorAll(`${id} .tse-dd-opt`)].find((o) => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, [dd, val]);
  const attendreOption = (dd, val) => attendre(page, ([id, v]) =>
    [...document.querySelectorAll(`${id} .tse-dd-opt`)].some((o) => (o.dataset.value || '') === v), 9000, [dd, val]);

  const avant = await vues();
  ok('a) sans filtre, les deux cartes sont à l\'écran', avant.suivi1 && avant.promo1, JSON.stringify(avant));

  await attendreOption('#tse-cat-dd', 'Just Chatting');
  await choisir('#tse-cat-dd', 'Just Chatting');
  await wait(page, 600);
  const cat = await vues();
  ok('b) catégorie « Just Chatting » : la carte sponsorisée, d\'une autre catégorie, s\'efface ; la suivie reste',
     cat.suivi1 && !cat.promo1, JSON.stringify(cat));

  await attendreOption('#tse-cat-dd', 'Special Events');
  await choisir('#tse-cat-dd', 'Special Events');
  await wait(page, 600);
  const sienne = await vues();
  ok('c) …et sous sa propre catégorie, c\'est elle qui reste',
     !sienne.suivi1 && sienne.promo1, JSON.stringify(sienne));

  await choisir('#tse-cat-dd', '');
  await attendreOption('#tse-lang-dd', 'Français');
  await choisir('#tse-lang-dd', 'Français');
  await wait(page, 600);
  const langue = await vues();
  ok('d) la langue aussi : sous « Français », la carte sponsorisée en anglais s\'efface',
     langue.suivi1 && !langue.promo1, JSON.stringify(langue));

  await choisir('#tse-lang-dd', '');
  await wait(page, 600);
  const apres = await vues();
  ok('e) les filtres retirés, elle revient', apres.suivi1 && apres.promo1, JSON.stringify(apres));
  await page.close();
});
