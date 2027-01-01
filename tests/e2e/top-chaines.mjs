// Top Chaînes : le classement mondial et par langue, les cartes fabriquées,
// et ce qui reste en place quand on revient aux suivis.
import { scenario, ok, wait, attendre, nz } from '../support/banc.mjs';
import { fresh, hoverLogin, pageVariante } from '../support/pages.mjs';

// ═════════════ 34. Chaînes globales — couche de données ═════════════
scenario('34. Chaînes globales — classer ce que l\'API refuse de classer', async () => {
  // Décor commun. 10 catégories d'amorce portant 40 streams (4000, 3900, …
  // 100 spectateurs, répartis en tourniquet), puis une 11e catégorie
  // AU-DESSUS du seuil et deux AU-DESSOUS.
  //
  //   T = 30e score après l'amorce      = 4000 − 29×100 = 1100
  //   « star » (2550) entre au classement → T monte à     1200
  //
  // Le stub rend `streams` EN DÉSORDRE, comme l'API réelle : si le module se
  // contentait de recopier l'ordre reçu, tout ce scénario tomberait.
  const decor = (page) => page.evaluate(() => {
    const cats = [];
    for (let i = 0; i < 10; i++) cats.push({ name: 'c' + i, viewers: 50_000 - i, streams: [] });
    for (let k = 0; k < 40; k++) {
      cats[k % 10].streams.push({ login: 's' + String(k).padStart(2, '0'),
                                  viewers: 4000 - k * 100 });
    }
    cats.push({ name: 'cAbove',  viewers: 5000, streams: [{ login: 'star',  viewers: 2550 }] });
    cats.push({ name: 'cBelow',  viewers: 900,  streams: [{ login: 'ghost', viewers: 900  }] });
    cats.push({ name: 'cBelow2', viewers: 500,  streams: [{ login: 'dust',  viewers: 500  }] });
    window.__cats = cats;
  });
  const catsAsked = (page) => page.evaluate(() => window.__calls.flatMap(c => c.cats || []));

  // ── a) la marche complète, et sa garantie d'exactitude ──────────────────
  {
    const page = await fresh();
    await decor(page);
    const rep = await page.evaluate(() => window.tse.global.on());
    ok('la marche s\'arrête sur la condition d\'exactitude, pas sur le budget',
       rep.complete === true, JSON.stringify(rep));
    ok('le seuil T vaut ce que l\'arithmétique prévoit', rep.threshold === 1200,
       String(rep.threshold));

    const top = await page.evaluate(() => window.tse.global.top(30).map(r => `${r.login}:${r.viewers}`));
    const nums = top.map(s => Number(s.split(':')[1]));
    ok('30 chaînes exactement', nums.length === 30, String(nums.length));
    ok('le classement est strictement décroissant — c\'est NOUS qui trions',
       nums.every((v, i) => !i || nums[i - 1] > v), top.join(' '));
    ok('la chaîne d\'une catégorie HORS amorce est bien montée au classement',
       top.some(s => s.startsWith('star:')), top.join(' '));
    ok('aucune chaîne des catégories sous T n\'apparaît',
       !top.some(s => /^(ghost|dust):/.test(s)), top.join(' '));

    // LE test d'exactitude : une catégorie sous T n'est pas seulement absente
    // du résultat, elle n'est même jamais INTERROGÉE. C'est là que se paie
    // l'inégalité viewers(stream) <= viewers(catégorie).
    const cats = await catsAsked(page);
    ok('les 10 catégories d\'amorce sont interrogées',
       [...Array(10).keys()].every(i => cats.includes('c' + i)), cats.join(','));
    ok('la 11e, au-dessus de T, l\'est aussi', cats.includes('cAbove'), cats.join(','));
    ok('celles sous T ne le sont JAMAIS',
       !cats.includes('cBelow') && !cats.includes('cBelow2'), cats.join(','));

    // Coût : deux requêtes groupées, et pas onze. Le découpage en deux est
    // inhérent — la descente a besoin du T calculé sur l'amorce.
    const posts = await page.evaluate(() => window.__calls
      .filter(c => (c.names || []).includes('TseCategoryTop')).length);
    ok('les 11 opérations catégorie tiennent en 2 requêtes groupées',
       posts === 2, String(posts));
    const forms = await page.evaluate(() => window.__calls
      .filter(c => (c.names || []).some(n => n === 'TseCategories' || n === 'TseCategoryTop'))
      .map(c => c.form));
    ok('aucune opération du mode global ne porte de hash',
       forms.length > 0 && forms.every(f => f === 'inline'), forms.join(','));
    await page.close();
  }

  // ── b) l'ordre rendu par `games` n'est pas cru sur parole ───────────────
  {
    const page = await fresh();
    await decor(page);
    // Le stub sert désormais la liste des catégories À L'ENVERS. Une API qui
    // viole déjà son contrat sur `streams` ne mérite pas qu'on lui fasse
    // confiance sur `games` : le module retrie, donc le résultat est le même.
    await page.evaluate(() => { window.__catsUnsorted = true; });
    const rep = await page.evaluate(() => window.tse.global.on());
    ok('même seuil malgré une liste de catégories servie à l\'envers',
       rep.threshold === 1200, String(rep.threshold));
    const cats = await catsAsked(page);
    ok('l\'amorce reste les 10 PLUS GROSSES catégories',
       [...Array(10).keys()].every(i => cats.includes('c' + i))
       && !cats.includes('cBelow2'), cats.join(','));
    const rows = await page.evaluate(() => window.tse.global.cats(13).map(c => c.viewers));
    ok('les catégories rendues à l\'appelant sont décroissantes',
       rows.every((v, i) => !i || rows[i - 1] >= v), rows.join(','));
    await page.close();
  }

  // ── c) passe légère : elle ne refait pas la marche ──────────────────────
  {
    const page = await fresh();
    await decor(page);
    await page.evaluate(() => window.tse.global.on());
    const avant = (await catsAsked(page)).length;
    // GLOBAL_STRUCT_TICK vaut 600 ms dans le harnais, la marche complète
    // 3 000 ms : la fenêtre observée ne contient donc que des passes légères.
    await wait(page, 1500);
    const apres = await catsAsked(page);
    const delta = apres.slice(avant);
    ok('une passe légère a bien eu lieu', delta.length > 0, String(delta.length));
    ok('elle n\'interroge que l\'amorce, pas toute la descente',
       delta.every(n => /^c[0-9]$/.test(n)), delta.join(','));
    await page.close();
  }

  // ── d) une catégorie qui franchit T est rattrapée au cycle suivant ──────
  {
    const page = await fresh();
    await decor(page);
    await page.evaluate(() => window.tse.global.on());
    ok('la chaîne dormante est absente au départ',
       !(await page.evaluate(() => window.tse.global.top(30).some(r => r.login === 'ghost'))));
    // cBelow explose : son total passe au-dessus de T, et son sommet avec.
    await page.evaluate(() => {
      const c = window.__cats.find(x => x.name === 'cBelow');
      c.viewers = 9000;
      c.streams = [{ login: 'ghost', viewers: 2000 }];
    });
    await wait(page, 1500);
    const cats = await catsAsked(page);
    ok('la catégorie qui vient de franchir T est interrogée',
       cats.includes('cBelow'), cats.join(','));
    const top = await page.evaluate(() => window.tse.global.top(30).map(r => `${r.login}:${r.viewers}`));
    ok('sa chaîne entre au classement, à sa place',
       top.includes('ghost:2000'), top.join(' '));
    // Décroissance LARGE et non stricte : deux chaînes peuvent parfaitement
    // afficher le même compteur, et l'exiger strict ferait échouer le test
    // sur une égalité légitime plutôt que sur un défaut de tri.
    const nums = top.map(s => Number(s.split(':')[1]));
    ok('le classement reste décroissant',
       nums.every((v, i) => !i || nums[i - 1] >= v), top.join(' '));
    await page.close();
  }

  // ── e) un compteur frais de TseChannels reclasse, sans requête de plus ──
  {
    const page = await fresh();
    await decor(page);
    // ORDRE IMPORTANT. La carte de s00 n'est posée qu'APRÈS la vérification
    // de l'état de départ. Elle l'était avant, et sa file TseChannels courait
    // alors contre la marche : sous charge, le compteur frais (12) arrivait
    // parfois AVANT l'assertion, qui trouvait s00 déjà rétrogradé et tombait.
    // Le défaut était dans la mise en scène, pas dans le classement — la
    // rétrogradation est précisément ce que le reste du bloc éprouve, il ne
    // faut donc pas la déclencher avant d'avoir constaté le point de départ.
    await page.evaluate(() => window.tse.global.on());
    ok('s00 est bien en tête après la marche',
       await page.evaluate(() => window.tse.global.top(1)[0]?.login) === 's00');
    // On fige la couche structurelle : seule la file TseChannels peut encore
    // faire bouger le classement. Sans ce gel, la marche suivante restaurerait
    // 4000 et le test mesurerait le hasard.
    const posts0 = await page.evaluate(() => {
      window.__globalFail = true;
      return window.__calls.length;
    });
    // MAINTENANT la sidebar apprend que s00 n'a plus que 12 spectateurs.
    await page.evaluate(() => {
      const h = new Date(Date.now() - 30 * 60_000).toISOString();
      window.__fx = { s00: { id: 'id-s00', createdAt: h, viewers: 12,
                             game: 'Just Chatting', tags: [] } };
      window.__addCard('s00', 'Just Chatting', '4 k');
    });
    await wait(page, 1200);
    const rang = await page.evaluate(() => {
      // 41 chaînes dans le pool (40 d'amorce + « star »). Demander 40
      // trancherait précisément celle qu'on cherche, une fois qu'elle est
      // tombée en dernière position.
      const t = window.tse.global.top(50);
      const i = t.findIndex(r => r.login === 's00');
      return { i, v: t[i]?.viewers ?? null, n: t.length };
    });
    ok('le compteur frais est appliqué', rang.v === 12, JSON.stringify(rang));
    ok('et il fait redescendre la chaîne au bon rang',
       rang.i === rang.n - 1, JSON.stringify(rang));
    // Aucune requête dédiée : le classement a voyagé dans le lot TseChannels.
    const dedies = await page.evaluate((n0) => window.__calls.slice(n0)
      .filter(c => (c.names || []).some(x => x === 'TseCategories' || x === 'TseCategoryTop'))
      .length, posts0);
    const lots = await page.evaluate((n0) => window.__calls.slice(n0)
      .filter(c => (c.names || []).includes('TseChannels')).length, posts0);
    ok('des lots TseChannels ont bien circulé', lots > 0, String(lots));
    ok('et le classement n\'a coûté aucune requête supplémentaire',
       dedies > 0, `${dedies} tentative(s) structurelle(s), toutes en échec forcé`);
    await page.close();
  }

  // ── e bis) fenêtre trop courte : le module refuse de se dire complet ────
  {
    // 100 catégories — la fenêtre entière — toutes AU-DESSUS du seuil. La
    // descente les visite toutes sans jamais croiser T, donc rien ne prouve
    // qu'une 101e catégorie, invisible, n'abrite pas un membre du top 30.
    // Le module doit le dire plutôt que de se déclarer exact.
    const page = await fresh();
    await page.evaluate(() => {
      window.__cats = [...Array(100)].map((_, i) => ({
        name: 'w' + i, viewers: 6000,
        streams: [5000, 4900, 4800, 4700].map((v, k) => ({ login: `w${i}_${k}`, viewers: v }))
      }));
    });
    const rep = await page.evaluate(() => window.tse.global.on());
    ok('le plancher de fenêtre est remonté', rep.windowFloor === 6000, JSON.stringify(rep));
    ok('il est au-dessus de T', rep.windowFloor > rep.threshold,
       `${rep.windowFloor} vs ${rep.threshold}`);
    ok('donc le classement n\'est PAS déclaré complet', rep.complete === false,
       JSON.stringify(rep));
    // Et il reste servi : incomplet ne veut pas dire inutilisable.
    const n = await page.evaluate(() => window.tse.global.top(30).length);
    ok('le classement reste servi malgré tout', n === 30, String(n));
    await page.close();
  }

  // ── g) échantillonnage de l'API : une absence isolée n'évince pas ───────
  {
    // MESURÉ en production : `streams(first: 30)` omet par intermittence une
    // chaîne qui devrait y figurer — rubius, 23 608 spectateurs, présent 4
    // appels sur 6 (●○●○●●). Sans tolérance, une telle chaîne clignoterait
    // dans le classement une passe sur trois.
    const page = await fresh();
    await decor(page);
    await page.evaluate(() => window.tse.global.on());
    const present = () => page.evaluate(() =>
      window.tse.global.top(40).some(r => r.login === 's00'));
    ok('la chaîne est au classement avant de disparaître des réponses', await present());

    // L'API cesse de la rendre. c0 est une catégorie d'amorce, donc chaque
    // passe légère l'interroge et constate l'absence.
    await page.evaluate(() => { window.__hidden = ['s00']; });
    // Passes à ~600 ms d'intervalle ; GLOBAL_MISS_CONFIRM en exige trois.
    await wait(page, 900);
    ok('une absence ne suffit pas à l\'évincer', await present());
    await wait(page, 600);
    ok('deux non plus', await present());
    await wait(page, 1100);
    ok('trois d\'affilée, en revanche, l\'évincent', !(await present()));
    const rep = await page.evaluate(() => window.tse.global.report());
    ok('les absences sont comptées dans le rapport', rep.misses >= 3, JSON.stringify(rep));
    ok('et l\'éviction aussi', rep.evicted >= 1, JSON.stringify(rep));

    // Elle revient dès que l'API la rend de nouveau — c'est bien une
    // tolérance, pas une liste noire.
    await page.evaluate(() => { window.__hidden = []; });
    await wait(page, 1200);
    ok('elle revient dès que l\'API la rend à nouveau', await present());
    await page.close();
  }

  // ── h) ne pas regarder n'est pas constater ──────────────────────────────
  {
    // « star » vit dans cAbove, que la passe légère n'interroge PAS : cette
    // catégorie n'est ni dans l'amorce, ni en train de franchir T. Son absence
    // des réponses ne doit donc RIEN compter contre elle.
    const page = await fresh();
    await decor(page);
    await page.evaluate(() => window.tse.global.on());
    await page.evaluate(() => { window.__hidden = ['star']; });
    // Quatre passes légères tiennent dans cette fenêtre — et la marche
    // complète, seule à redescendre jusqu'à cAbove, n'arrive qu'à 3 000 ms.
    await wait(page, 2400);
    const cats = await page.evaluate(() => window.__calls.flatMap(c => c.cats || []));
    const apresAmorce = cats.slice(11);   // au-delà de la marche initiale
    ok('les passes légères n\'ont pas interrogé sa catégorie',
       apresAmorce.length > 0 && !apresAmorce.includes('cAbove'), apresAmorce.join(','));
    ok('elle reste donc au classement, intacte',
       await page.evaluate(() => window.tse.global.top(40).some(r => r.login === 'star')));
    await page.close();
  }

  // ── f) panne confinée : la sidebar suivie ne tombe pas avec le global ───
  {
    const page = await fresh();
    await decor(page);
    const warns = [];
    page.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); });
    await page.evaluate(() => {
      const h = new Date(Date.now() - 30 * 60_000).toISOString();
      window.__fx = { alpha: { id: 'id-alpha', createdAt: h, viewers: 777,
                               game: 'Just Chatting', tags: [] } };
      window.__addCard('alpha', 'Just Chatting', '100');
      window.__globalFail = true;           // le global échoue dès le départ
      window.tse.global.on();
    });
    // GLOBAL_ERROR_COOLDOWN vaut 1 500 ms ici, et il faut GLOBAL_FAIL_DEGRADE
    // (3) échecs consécutifs pour que la cadence se replie.
    await wait(page, 5200);
    const rep = await page.evaluate(() => window.tse.global.report());
    ok('la cadence structurelle se replie d\'elle-même', rep.degraded === true,
       JSON.stringify(rep));
    ok('et le repli est annoncé en console', warns.some(w => /\[tse\]/.test(w)),
       warns.join(' | '));
    ok('le classement reste vide plutôt que faux', rep.pool === 0, String(rep.pool));
    // L'invariant qui compte : la sidebar « Chaînes suivies » n'a rien vu.
    const carte = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'alpha');
      return c ? nzText(c) : null;
      function nzText(card) { return card.querySelector('.tse-viewers')?.textContent ?? null; }
    });
    ok('la sidebar suivie continue de se rafraîchir normalement',
       nz(carte) === '777', String(carte));
    await page.close();
  }
});

// ═════════════ 35. Top Chaînes — la bascule et les cartes ═════════════
const S_MENU_ARIA = 'Choisir ce qui s\'affiche dans la barre latérale';

scenario('35. Top Chaînes — basculer, afficher, revenir', async () => {
  const poser = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = {
      suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: [] },
      suivi2: { id: 'id-suivi2', createdAt: h, viewers: 300, game: 'Just Chatting', tags: [] },
    };
    window.__addCard('suivi1', 'Just Chatting', '400');
    window.__addCard('suivi2', 'Just Chatting', '300');
    // Une carte dans la section de recommandation « Chaînes live ».
    window.__fx.reco1 = { id: 'id-reco1', createdAt: h, viewers: 90,
                          game: 'Just Chatting', tags: [] };
    window.__addReco('reco1', 'Just Chatting', '90');
    // Un classement mondial volontairement petit et sans ambiguïté.
    window.__cats = [
      { name: 'g1', viewers: 90_000, streams: [
        { login: 'alpha', viewers: 50_000 }, { login: 'bravo', viewers: 30_000 }] },
      { name: 'g2', viewers: 40_000, streams: [
        { login: 'charlie', viewers: 25_000 }, { login: 'delta', viewers: 9_000 }] },
      { name: 'g3', viewers: 20_000, streams: [{ login: 'echo', viewers: 12_000 }] },
    ];
  });
  // La bascule est un onglet dans NOTRE bloc filtre. Pas de menu à ouvrir,
  // donc pas d'étape intermédiaire — un seul clic, toujours au même endroit.
  const clic = (page, mode) => page.evaluate((m) => {
    const b = document.querySelector(`#tse-mode-row [data-tse-mode="${m}"]`);
    if (!b) throw new Error('onglet de mode absent : ' + m);
    b.click();
  }, mode);
  const vue = (page) => page.evaluate(() => ({
    titre: document.querySelector('#side-nav .side-nav__title h3')?.textContent?.trim(),
    // L'en-tête natif doit rester masqué dans les deux modes.
    enteteMasque: document.querySelector('.followed-side-nav-header')
                    ?.getAttribute('data-tse-native-header') === 'hidden',
    actif: [...document.querySelectorAll('#tse-mode-row [data-tse-mode]')]
      .filter(b => b.getAttribute('aria-pressed') === 'true')
      .map(b => b.dataset.tseMode),
    mode:  document.body.classList.contains('tse-global-mode'),
    ready: document.body.classList.contains('tse-global-ready'),
    natif: window.__nativeSortOpened,
    // Cartes réellement VISIBLES, dans l'ordre du DOM.
    visibles: [...document.querySelectorAll('.side-nav-card')]
      .filter(c => getComputedStyle(c).display !== 'none')
      .map(c => c.dataset.tseLogin),
  }));

  {
    const page = await fresh();
    await poser(page);
    await wait(page, 1600);

    // ── a) le contrôle nous appartient, et Twitch n'est pas touché ───────
    // Largeur réelle de la barre latérale étendue de Twitch : c'est la seule
    // condition dans laquelle « libellé entier » veut dire quelque chose.
    await page.evaluate(() => {
      const nav = document.getElementById('side-nav');
      nav.style.width = '240px';
      nav.style.boxSizing = 'border-box';
      nav.style.padding = '0 8px';
    });
    await wait(page, 300);
    const ui = await page.evaluate(() => {
      const row = document.getElementById('tse-mode-row');
      const bar = document.getElementById('tse-filter');
      const cs = (el) => {
        const s = getComputedStyle(el);
        return { fond: s.backgroundColor, image: s.backgroundImage, couleur: s.color };
      };
      const actif   = row?.querySelector('[data-tse-mode][aria-pressed="true"]');
      const inactif = row?.querySelector('[data-tse-mode][aria-pressed="false"]');
      return row ? {
        dansFiltre: row.parentElement?.id === 'tse-filter',
        /* En tête du bloc, ou juste sous les puces de Twitch (série,
           stories), qui passent avant elle depuis la 4.22. */
        premier: [...(bar?.children || [])]
          .find((c) => !c.matches('.tse-serie, .tse-stories'))?.id === 'tse-mode-row',
        aria: row.getAttribute('aria-label'),
        // La bascule doit former UNE piste, à la même trame verticale que la
        // rangée de filtres juste en dessous.
        hauteur: Math.round(row.getBoundingClientRect().height),
        hauteurFiltres: Math.round(
          bar?.querySelector('.tse-filter-row')?.getBoundingClientRect().height || 0),
        filet: getComputedStyle(row).borderTopWidth,
        fondPiste: getComputedStyle(row).backgroundColor,
        actif:   actif   ? cs(actif)   : null,
        inactif: inactif ? cs(inactif) : null,
        onglets: [...row.querySelectorAll('[data-tse-mode]')].map(b => ({
          mode: b.dataset.tseMode,
          label: b.textContent,
          presse: b.getAttribute('aria-pressed'),
          // Débordement horizontal : > 0 signifie libellé coupé.
          coupe: b.scrollWidth - b.clientWidth })),
      } : null;
    });
    ok('la bascule est posée', !!ui, 'absente');
    ok('dans notre bloc filtre, que React ne reconstruit pas',
       ui?.dansFiltre === true, JSON.stringify(ui));
    ok('et en tête du bloc, sous les seules puces de Twitch',
       ui?.premier === true, JSON.stringify(ui));
    ok('le groupe annonce son rôle', ui?.aria === S_MENU_ARIA, ui?.aria);
    // Un contrôle segmenté, et non deux pastilles flottantes : la rangée
    // porte elle-même une surface et un filet, comme les listes déroulantes.
    ok('la bascule forme une piste, pas deux boutons posés sur le fond',
       ui?.filet === '1px' && ui?.fondPiste !== 'rgba(0, 0, 0, 0)',
       JSON.stringify({ filet: ui?.filet, fond: ui?.fondPiste }));
    ok('et elle s\'aligne sur la hauteur de la rangée de filtres',
       ui?.hauteur === ui?.hauteurFiltres,
       `bascule ${ui?.hauteur}px / filtres ${ui?.hauteurFiltres}px`);
    // Le mode courant doit se voir SANS lire le texte : l'invariant est que
    // les deux segments ne peuvent pas avoir le même rendu.
    ok('le segment actif se distingue du segment inactif',
       !!ui?.actif && !!ui?.inactif &&
       JSON.stringify(ui.actif) !== JSON.stringify(ui.inactif),
       JSON.stringify({ actif: ui?.actif, inactif: ui?.inactif }));
    ok('deux onglets, dans cet ordre',
       ui?.onglets.map(o => o.mode).join(',') === 'followed,global',
       JSON.stringify(ui?.onglets));
    ok('avec les libellés attendus',
       ui?.onglets.map(o => o.label).join(' | ') === 'Chaînes suivies | Top Chaînes',
       JSON.stringify(ui?.onglets));
    // LE point demandé : aucun libellé tronqué, à largeur réelle de sidebar.
    ok('aucun libellé n\'est coupé, à 240 px de barre latérale',
       ui?.onglets.every(o => o.coupe <= 0),
       JSON.stringify(ui?.onglets.map(o => o.label + ':' + o.coupe)));
    // Les deux libellés FRANÇAIS tiennent de toute façon : mesurer ceux-là
    // ne prouve rien sur la mise en page. On éprouve donc la RÈGLE, avec un
    // libellé plus long que ne le sera jamais aucune traduction.
    const large = await page.evaluate(() => {
      const b = document.querySelector('#tse-mode-row [data-tse-mode="followed"]');
      const avant = b.textContent;
      b.textContent = 'Kanäle, denen du folgst und mehr';
      void b.offsetWidth;                       // force le recalcul
      const coupe = b.scrollWidth - b.clientWidth;
      b.textContent = avant;
      return coupe;
    });
    ok('et la mise en page ne coupe pas même un libellé démesuré',
       large <= 0, `débordement de ${large}px`);
    // Un onglet ne doit JAMAIS porter le nom d'une section : DOM.followedSelector
    // cherche aria-label="Chaînes suivies" et prendrait le bouton pour la
    // section suivie — la sidebar se croirait alors vide.
    ok('aucun onglet n\'usurpe le libellé d\'une section',
       await page.evaluate(() => ![...document.querySelectorAll('#tse-mode-row [data-tse-mode]')]
         .some(b => b.hasAttribute('aria-label'))));
    ok('et la section suivie reste correctement identifiée',
       await page.evaluate(() => document.querySelector('[aria-label="Chaînes suivies"]')
         ?.querySelectorAll('.side-nav-card').length) === 2);
    ok('le mode courant est marqué actif',
       ui?.onglets[0].presse === 'true' && ui?.onglets[1].presse === 'false',
       JSON.stringify(ui?.onglets));

    /* Les stories : visibles en mode suivi — dans le bloc, en puce, depuis la
       4.23 (cf. scénario 169) —, absentes en Top Chaînes. « Visibles » veut
       donc dire : la rangée de Twitch OU sa puce. */
    const storiesVisible = () => page.evaluate(() => {
      const el = document.querySelector('[data-tse-stories="row"]');
      const puce = document.querySelector('#tse-filter > .tse-stories');
      if (!el) return null;
      return getComputedStyle(el).display !== 'none'
        || (!!puce && getComputedStyle(puce).display !== 'none');
    });
    ok('la rangée des stories est repérée', await storiesVisible() !== null);
    ok('et les stories restent visibles sur les chaînes suivies', await storiesVisible() === true);
    ok('le bloc marqué porte bien la vignette ET le libellé',
       await page.evaluate(() => {
         const el = document.querySelector('[data-tse-stories="row"]');
         return !!el?.querySelector('img') && /stories/i.test(el.textContent || '');
       }));
    ok('et il ne contient aucune carte',
       await page.evaluate(() => !document.querySelector('[data-tse-stories="row"] .side-nav-card')));

    // L'en-tête natif — titre ET bouton de tri — est masqué : plus de tri
    // Twitch en concurrence du nôtre, et plus de titre redondant.
    ok('l\'en-tête natif de Twitch est masqué',
       await page.evaluate(() => document.querySelector('.followed-side-nav-header')
         ?.getAttribute('data-tse-native-header') === 'hidden'));
    /* ── ASSERTION TOURNÉE PAR LA 4.12 ────────────────────────────────────
       Elle exigeait que le titre racine ne porte AUCUN bouton, et elle avait
       raison de le faire : la version qui y avait ancré la bascule de mode
       passait son temps à lutter contre React, qui remonte ce titre à chaque
       navigation — d'où la rangée d'onglets, dans un bloc que l'extension
       possède.

       LA 4.12 Y POSE UN BOUTON, ET UN SEUL : la roue qui ouvre le panneau.
       Ce qui était protégé n'était pas « zéro bouton » mais « pas de bascule
       de mode ici », et cette leçon-là tient toujours. L'assertion le dit
       maintenant en toutes lettres, au lieu de compter à zéro.

       ON NE COMPTE QUE LES NÔTRES. La 4.12.1 a donné à ce décor le bouton de
       repli que Twitch y range vraiment — c'est ce qui manquait pour voir que
       la roue se posait après lui. Compter TOUS les boutons du bloc
       reviendrait donc à compter ceux de Twitch, et à échouer le jour où ils
       en ajoutent un troisième qui ne nous regarde pas. */
    ok('le titre racine ne porte qu\'un bouton à nous, la roue, et aucune bascule de mode',
       await page.evaluate(() => {
         const bloc = document.querySelector('#side-nav .side-nav__title');
         const notres = [...bloc.querySelectorAll('button')]
           .filter((b) => b.id.startsWith('tse-') || b.className.includes('tse-'));
         return notres.length === 1
             && notres[0].id === 'tse-roue'
             && !notres[0].hasAttribute('data-tse-mode')
             /* Et le bouton de Twitch est TOUJOURS LÀ : on s'ajoute à son
                bloc, on ne le remplace pas. */
             && !!bloc.querySelector('#native-collapse');
       }));
    // On ne touche plus au bouton de Twitch : ni instrumentation, ni clic.
    ok('le bouton de tri natif n\'est plus instrumenté',
       await page.evaluate(() => !document.querySelector('[data-tse-mode-trigger]')));
    ok('et son gestionnaire n\'est jamais déclenché',
       await page.evaluate(() => window.__nativeSortOpened) === 0);

    // Recliquer l'onglet actif ne bascule pas : un mode est toujours actif.
    await clic(page, 'followed');
    ok('recliquer le mode actif est sans effet',
       await page.evaluate(() => !document.body.classList.contains('tse-global-mode')));

    const avant = await vue(page);
    ok('on part bien des chaînes suivies', avant.titre === 'Chaînes suivies', avant.titre);
    ok('et elles sont visibles',
       avant.visibles.includes('suivi1') && avant.visibles.includes('suivi2'),
       avant.visibles.join(','));

    // Un mode de tri non pertinent est choisi AVANT de basculer : le
    // classement mondial ne doit pas s'y soumettre. En alphabétique, « delta »
    // passerait devant « echo » — alors qu'il a moins de spectateurs.
    await page.evaluate(() =>
      document.querySelector('[data-tse-sort-mode="alpha"]')?.click());
    await wait(page, 300);

    // ── b) la bascule ────────────────────────────────────────────────────
    await clic(page, 'global');
    await wait(page, 1200);
    const apres = await vue(page);
    ok('le titre racine porte le nom du mode', apres.titre === 'Top Chaînes', apres.titre);
    ok('l\'en-tête natif reste masqué', apres.enteteMasque === true);
    ok('l\'onglet Top Chaînes devient actif',
       apres.actif.join(',') === 'global', apres.actif.join(','));
    ok('le menu natif n\'a toujours pas été atteint', apres.natif === 0, String(apres.natif));
    ok('les stories disparaissent en Top Chaînes',
       await storiesVisible() === false);
    // Les sections de recommandation de Twitch parlent de ce que l'utilisateur
    // SUIT : elles n'ont plus de rapport avec un classement mondial.
    const recoVisible = () => page.evaluate(() => {
      const sec = document.querySelector('.side-nav-section[aria-label="Chaînes live"]');
      return sec ? getComputedStyle(sec).display !== 'none' : null;
    });
    ok('les sections de recommandation sont masquées', await recoVisible() === false);
    ok('la ligne des modes de tri est masquée',
       await page.evaluate(() => {
         const r = document.getElementById('tse-sort-row');
         return !r || getComputedStyle(r).display === 'none';
       }));

    // ── c) les cartes du classement, dans l'ordre ────────────────────────
    ok('le classement est prêt', apres.ready === true, JSON.stringify(apres));
    ok('les cartes affichées sont celles du classement, dans l\'ordre',
       apres.visibles.join(',') === 'alpha,bravo,charlie,echo,delta',
       apres.visibles.join(','));
    ok('aucune chaîne suivie ne reste visible',
       !apres.visibles.includes('suivi1') && !apres.visibles.includes('suivi2'),
       apres.visibles.join(','));
    // Le compteur ne doit PAS être celui de la carte qui a servi de modèle.
    const compteur = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'alpha');
      return c?.querySelector('.tse-viewers')?.textContent ?? null;
    });
    ok('chaque carte porte SON compteur, pas celui du modèle',
       nz(compteur) === '50 k', String(compteur));

    // ── d) retour ────────────────────────────────────────────────────────
    await clic(page, 'followed');
    await wait(page, 600);
    const retour = await vue(page);
    ok('le titre revient', retour.titre === 'Chaînes suivies', retour.titre);
    ok('l\'onglet Chaînes suivies redevient actif',
       retour.actif.join(',') === 'followed', retour.actif.join(','));
    ok('le mode de tri choisi avant la bascule est retrouvé intact',
       await page.evaluate(() =>
         document.querySelector('[data-tse-sort-mode="alpha"]')?.getAttribute('aria-pressed'))
         === 'true');
    ok('les stories reviennent avec les chaînes suivies',
       await storiesVisible() === true);
    ok('et les sections de recommandation aussi', await recoVisible() === true);
    ok('les chaînes suivies réapparaissent',
       retour.visibles.includes('suivi1') && retour.visibles.includes('suivi2'),
       retour.visibles.join(','));
    ok('et les cartes du classement sont retirées du DOM',
       await page.evaluate(() =>
         document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length) === 0);

    // ── e) re-bascule sur un classement REFROIDI ─────────────────────────
    // Le pool n'est pas purgé en sortant du mode : y revenir reconstruit les
    // cartes à partir d'enregistrements dont l'horodatage a dépassé LIVE_TTL.
    // Le cache est alors périmé, la file TseChannels ne connaît pas ces
    // chaînes — et sans compteur écrit à la fabrication, chaque carte
    // afficherait celui de la chaîne qui lui a servi de modèle.
    // La couche structurelle est gelée : sans ce gel, la re-bascule
    // relancerait une marche qui, avec un stub instantané, rafraîchirait les
    // horodatages en 1 ms — et le cas « à froid » n'existerait jamais.
    await page.evaluate(() => { window.__globalFail = true; });
    await wait(page, 1500);          // > LIVE_TTL : les enregistrements refroidissent
    await clic(page, 'global');
    await wait(page, 400);           // court : avant qu'une nouvelle marche ne rafraîchisse
    const froid = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'alpha');
      return { compteur: c?.querySelector('.tse-viewers')?.textContent ?? null,
               // Texte brut joint au message d'échec : sans lui, un `null`
               // ne dirait pas QUEL chiffre s'affiche à la place.
               brut: (c?.textContent || '').replace(/\s+/g, ' ').trim() };
    });
    ok('même reconstruite à froid, la carte porte SON compteur',
       nz(froid.compteur) === '50 k', JSON.stringify(froid));
    await page.close();
  }

  // ── e) le bandeau d'honnêteté ────────────────────────────────────────────
  {
    const page = await fresh();
    await poser(page);
    await wait(page, 1600);
    await clic(page, 'global');
    await wait(page, 1200);
    ok('classement prouvé complet → aucun bandeau',
       await page.evaluate(() => !document.getElementById('tse-global-partial')));
    await page.close();
  }
  {
    // 100 catégories toutes au-dessus du seuil : la fenêtre est trop courte,
    // le classement est servi mais ne peut pas être déclaré complet.
    const page = await fresh();
    await page.evaluate(() => {
      window.__fx = {};
      window.__addCard('suivi1', 'Just Chatting', '400');
      window.__cats = [...Array(100)].map((_, i) => ({
        name: 'w' + i, viewers: 6000,
        streams: [5000, 4900, 4800, 4700].map((v, k) => ({ login: `w${i}_${k}`, viewers: v }))
      }));
    });
    await wait(page, 1600);
    await clic(page, 'global');
    await wait(page, 1500);
    const texte = await page.evaluate(() =>
      document.getElementById('tse-global-partial')?.textContent ?? null);
    ok('classement non prouvé complet → le bandeau le dit', !!texte, 'absent');
    ok('et il le dit dans la langue de l\'interface',
       (texte || '').startsWith('Classement partiel'), String(texte));
    await page.close();
  }
  // ── g) la bascule est couverte par le voile, pas subie à nu ─────────────
  {
    const page = await fresh();
    await poser(page);
    await page.evaluate(() => { window.__catDelay = 250; });
    await wait(page, 1600);                    // voile de démarrage levé
    ok('le voile de démarrage est bien retombé',
       await page.evaluate(() => !document.body.classList.contains('tse-loading')));

    // On observe un ORDRE, pas un état à un instant choisi. Prélever « le voile
    // est-il encore là ? » 450 ms après le clic revenait à parier que la
    // marche n'a pas fini — et sous charge, c'est le PRÉLÈVEMENT qui arrive en
    // retard, pas la marche qui va vite. Le témoin ci-dessous date les deux
    // événements dans la page elle-même : la question « le voile a-t-il tenu
    // jusqu'au classement ? » se répond alors sans dépendre d'aucune horloge
    // extérieure.
    await page.evaluate(() => {
      window.__ordre = { pret: null, leve: null };
      const t0 = Date.now();
      const mo = new MutationObserver(() => {
        const c = document.body.classList;
        if (window.__ordre.pret === null && c.contains('tse-global-ready')) {
          window.__ordre.pret = Date.now() - t0;
        }
        if (window.__ordre.leve === null && !c.contains('tse-loading')) {
          window.__ordre.leve = Date.now() - t0;
        }
      });
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      document.querySelector('#tse-mode-row [data-tse-mode="global"]').click();
    });
    ok('le voile se lève dès le clic',
       await page.evaluate(() => document.body.classList.contains('tse-loading')));

    // Sans le verrou, le voile retomberait AVANT le classement : la liste des
    // chaînes suivies est peuplée et stable, donc « présentable » au sens du
    // cycle de boot — alors même que le classement n'existe pas encore.
    await attendre(page, () => window.__ordre.leve !== null, 8000);
    const ordre = await page.evaluate(() => window.__ordre);
    ok('il tient tant que le classement n\'est pas rendu',
       ordre.pret !== null && ordre.leve !== null && ordre.pret <= ordre.leve,
       JSON.stringify(ordre));

    await wait(page, 1400);
    const apres = await page.evaluate(() => ({
      voile: document.body.classList.contains('tse-loading'),
      cartes: document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length,
    }));
    ok('puis retombe une fois les cartes posées',
       apres.voile === false, JSON.stringify(apres));
    ok('et le classement est bien là', apres.cartes > 0, JSON.stringify(apres));

    // Revenir est instantané : les cartes suivies n'ont jamais quitté le DOM.
    await clic(page, 'followed');
    ok('le retour ne rappelle aucun voile',
       await page.evaluate(() => !document.body.classList.contains('tse-loading')));
    await page.close();
  }

  // ── h) plus aucune chaîne suivie en direct : le mode marche quand même ──
  {
    // Le modèle de carte est cloné d'une carte native EN DIRECT. Sans mémoire
    // du modèle, un utilisateur dont personne ne streame ne verrait RIEN dans
    // Top Chaînes — alors que le classement mondial est parfaitement connu.
    const page = await fresh();
    await poser(page);
    await wait(page, 1500);
    await clic(page, 'global');
    await wait(page, 1200);
    ok('le classement s\'affiche une première fois',
       await page.evaluate(() =>
         document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length) > 0);

    await clic(page, 'followed');
    await wait(page, 400);
    // Toutes les cartes natives disparaissent du DOM : plus un seul modèle.
    await page.evaluate(() => {
      document.querySelectorAll('.side-nav-card').forEach(c => {
        if (c.dataset.tseGlobal !== 'true') c.remove();
      });
    });
    await wait(page, 400);
    ok('il ne reste aucune carte native à cloner',
       await page.evaluate(() => ![...document.querySelectorAll('.side-nav-card')]
         .some(c => c.dataset.tseGlobal !== 'true' && c.dataset.tseSynthetic !== 'true')));

    await clic(page, 'global');
    await wait(page, 1200);
    const n = await page.evaluate(() =>
      document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length);
    ok('le classement s\'affiche quand même, grâce au modèle mémorisé',
       n > 0, `${n} carte(s)`);
    await page.close();
  }

});

// ═════════════ 38. Monde + langue — une descente, pas un filtre ═════════════
scenario('38. Monde + langue — descendre en langue, pas filtrer un pool', async () => {
  // Le décor rend les deux approches DISCERNABLES, et c'est tout son objet.
  // Chaque grosse catégorie contient 30 chaînes anglaises devant 10 françaises
  // plus petites : la récolte toutes langues, plafonnée à 30 par l'API, ne
  // ramène donc AUCUNE française. Filtrer ce pool ne peut rendre que les trois
  // françaises de « frcat », seule catégorie où elles tiennent dans le top 30.
  // Une descente menée EN LANGUE, elle, demande à chaque catégorie son sommet
  // français et en trouve trente.
  const decor38 = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400,
                              game: 'Just Chatting', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    const cats = [];
    for (let i = 0; i < 9; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 9000 - i * 100 - k, tags: ['English'] });
      }
      for (let k = 0; k < 10; k++) {
        streams.push({ login: `fr${i}_${k}`, viewers: 3000 - i * 100 - k * 10, tags: ['Français'] });
      }
      cats.push({ name: 'c' + i, viewers: 500_000 - i, streams });
    }
    // Seule catégorie dont le top 30 toutes langues contient du français :
    // c'est elle qui fait exister « Français » dans la liste des langues.
    cats.push({ name: 'frcat', viewers: 499_990, streams: [
      { login: 'vis1', viewers: 100, tags: ['Français'] },
      { login: 'vis2', viewers: 90,  tags: ['Français'] },
      { login: 'vis3', viewers: 80,  tags: ['Français'] },
    ] });
    window.__cats = cats;
  });
  const logins = (page) => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map(c => c.dataset.tseLogin));
  const choisirLangue = (page, val) => page.evaluate((v) => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === v);
    if (!opt) throw new Error('langue absente : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);

  const page = await fresh();
  await decor38(page);
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(page, 1800);

  // ── a) le classement toutes langues ────────────────────────────────────
  const monde = await logins(page);
  ok('le classement mondial sert 30 chaînes', monde.length === 30, String(monde.length));
  ok('et elles sont anglaises, les françaises étant hors des top 30',
     monde.every(l => l.startsWith('en')), monde.slice(0, 3).join(','));
  ok('le classement est annoncé complet',
     await page.evaluate(() => window.tse.global.report().complete) === true);

  // ── b) « Français » est proposable, grâce au pool TOUTES LANGUES ───────
  const opts = await page.evaluate(() =>
    [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .filter(o => o.dataset.value).map(o => o.dataset.value));
  ok('la langue est proposée bien qu\'absente du top 30',
     opts.includes('Français'), opts.join(','));

  // ── c) la descente en langue ───────────────────────────────────────────
  await choisirLangue(page, 'Français');
  await wait(page, 2000);
  const fr = await logins(page);
  ok('trente chaînes françaises, et non les trois du pool',
     fr.length === 30, String(fr.length));
  ok('toutes françaises', fr.every(l => /^(fr\d|vis)/.test(l)), fr.slice(0, 3).join(','));
  // LE point : ces chaînes n'existaient nulle part dans le pool toutes
  // langues. Un filtre, quel qu'il soit, ne pouvait pas les inventer.
  ok('dont des chaînes que le pool toutes langues ne contenait pas',
     fr.some(l => !monde.includes(l) && l.startsWith('fr')), fr.join(','));
  ok('classées par audience', await page.evaluate(() => {
    const v = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map(c => Number(c.dataset.tseViewers));
    return v.every((x, i) => !i || v[i - 1] >= x);
  }));
  ok('la plus grosse est bien la plus grosse française',
     fr[0] === 'fr0_0', fr[0]);

  // ── d) l'exactitude est REVENDIQUÉE, car l'API a filtré ───────────────
  const rep = await page.evaluate(() => window.tse.global.report());
  ok('l\'API est créditée du filtre', rep.langApplied === true, JSON.stringify(rep));
  ok('et le classement reste annoncé complet', rep.complete === true, JSON.stringify(rep));
  ok('aucun bandeau d\'approximation',
     await page.evaluate(() => !document.getElementById('tse-global-partial')));

  // ── d bis) une langue non demandable dégrade, elle ne vide pas ─────────
  // Le stub ne connaît que FR, EN et DE : « IT » lui arrache la même erreur
  // qu'un code absent du schéma de Twitch. La descente ne peut alors pas
  // aboutir — et le pire serait qu'elle soit réclamée quand même, laissant la
  // barre latérale vide en attendant un classement qui n'arrivera jamais.
  await choisirLangue(page, '');
  await wait(page, 1200);
  await page.evaluate(() => {
    // « Italiano » n'est pas dans le pool : on l'y injecte le temps du test,
    // via une catégorie supplémentaire visible dans le top 30.
    window.__cats.push({ name: 'itcat', viewers: 499_985, streams: [
      { login: 'it1', viewers: 70, tags: ['Italiano'] }] });
  });
  await wait(page, 2000);
  const dispo = await page.evaluate(() =>
    [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].map(o => o.dataset.value));
  ok('la langue non demandable est bien proposée', dispo.includes('Italiano'),
     dispo.join(','));
  await choisirLangue(page, 'Italiano');
  await wait(page, 2500);
  const it = await logins(page);
  ok('la barre latérale n\'est PAS vide', it.length > 0, String(it.length));
  ok('elle sert le repli par tags', it.every(l => l.startsWith('it')), it.join(','));
  ok('et cesse de revendiquer l\'exactitude',
     await page.evaluate(() => window.tse.global.report().complete) === false);

  // ── e) revenir à « toutes les langues » est instantané ─────────────────
  await choisirLangue(page, '');
  ok('aucun voile au retour',
     await page.evaluate(() => !document.body.classList.contains('tse-loading')));
  await wait(page, 150);
  const retour = await logins(page);
  ok('le classement toutes langues est servi sans attendre le réseau',
     retour.length === 30 && retour.every(l => l.startsWith('en')), retour.slice(0, 3).join(','));
  await page.close();
});

// ═════════════ 40. Top Chaînes — ni trou dans la liste, ni barre en travers ═════════════
scenario('40. Top Chaînes — ce qui est demandé s\'affiche, et rien ne déborde', async () => {
  // Deux défauts observés en mode « Top Chaînes », de même racine : le code
  // continuait de traiter le classement comme une liste de chaînes suivies —
  // à filtrer, et dont les cartes masquées seraient encore là.
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    // Deux chaînes SUIVIES, en co-stream Guest Star avéré.
    window.__fx = {
      mastu:  { id: '63936838',  createdAt: h, viewers: 10616, game: 'Just Chatting', tags: [] },
      // Audience PROPRE choisie au-dessus du compteur combiné de mastu, tout
      // comme son propre combiné : quel que soit l'instant où la réponse Guest
      // Star arrive, hctuan se classe entre le dernier « fr » et les cartes
      // « mastu ». C'est ce qui rend l'adjacence — donc la mesure de la
      // jointure — reproductible d'une exécution à l'autre.
      hctuan: { id: '175560856', createdAt: h, viewers: 11900, game: 'Just Chatting', tags: [] },
    };
    const guests = [
      { id: '63936838',  login: 'mastu',  viewers: 10616, combined: 11736 },
      { id: '175560856', login: 'hctuan', viewers: 11900, combined: 11821 },
    ];
    window.__gs = {
      '63936838':  { hostId: '63936838', hostLogin: 'mastu', guests },
      '175560856': { hostId: '63936838', hostLogin: 'mastu', guests },
    };
    window.__addCard('mastu',  'Just Chatting', '11 k');
    window.__addCard('hctuan', 'Just Chatting', '11,9 k');

    // Le classement mondial. « fr* » DIFFUSE en français sans porter le tag
    // « Français » — c'est le cas courant, et exactement ce que Twitch sert
    // quand on demande broadcasterLanguages: [FR]. « tag1 » porte le tag :
    // c'est lui, et lui seul, qui fait exister « Français » dans la liste des
    // langues proposées (laquelle se lit sur le pool TOUTES LANGUES).
    const frs = [];
    for (let k = 0; k < 6; k++) {
      frs.push({ login: 'fr' + k, viewers: 30_000 - k * 1_000, lang: 'FR', tags: [] });
      // Ces chaînes RÉPONDENT aussi à TseChannels, qui fait autorité sur les
      // tags et rafraîchit toute carte affichée. Sans cette moitié du décor,
      // le tag posé par la descente survivrait indéfiniment et le défaut
      // resterait invisible.
      window.__fx['fr' + k] = { id: 'id-fr' + k, createdAt: h,
                                viewers: 30_000 - k * 1_000, game: 'g1', tags: [] };
    }
    window.__cats = [
      { name: 'g1', viewers: 90_000, streams: [
        { login: 'en1',  viewers: 50_000, tags: ['English'] },
        { login: 'tag1', viewers: 31_000, tags: ['Français'] },
        ...frs,
        // Une des deux chaînes suivies figure AUSSI au classement français :
        // le mode global lui fabrique alors une carte, tandis que la carte
        // native de Twitch reste là, masquée. Deux cartes pour une chaîne,
        // même clé de co-stream, l'une visible et l'autre non — la situation
        // qui produisait une barre de plusieurs centaines de pixels.
        { login: 'mastu', viewers: 11_000, lang: 'FR', tags: [] },
      ] },
    ];
  });
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(page, 1800);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === 'Français');
    if (!opt) throw new Error('« Français » absent de la liste des langues');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(page, 2500);

  const etat = () => page.evaluate(() => [...document.querySelectorAll('.side-nav-card')].map(c => ({
    login:   c.dataset.tseLogin,
    global:  c.dataset.tseGlobal === 'true',
    affiche: getComputedStyle(c).display !== 'none',
    cle:     c.dataset.tseCostreamKey || null,
    barre:   c.classList.contains('tse-costream'),
    h:       c.getBoundingClientRect().height,
    jt:      c.style.getPropertyValue('--tse-costream-jt'),
    jb:      c.style.getPropertyValue('--tse-costream-jb'),
  })));

  // ── a) une carte sans boîte n'est pas un membre de co-stream ───────────
  // L'invariant est énoncé sur le style CALCULÉ : c'est la seule façon de
  // vérifier que notre prédicat interne dit bien la même chose que la règle
  // CSS de classe qu'il recopie.
  const g0 = await etat();
  ok('le classement est bien à l\'écran au moment de la mesure',
     g0.filter(c => c.global && c.affiche).length >= 7,
     JSON.stringify(g0.map(c => [c.login, c.affiche])));
  const fantomes = g0.filter(c => !c.affiche && (c.cle || c.barre));
  ok('aucune carte masquée ne porte de marque de co-stream',
     fantomes.length === 0, JSON.stringify(fantomes));
  ok('et toute carte colorée est bien à l\'écran',
     g0.filter(c => c.cle).every(c => c.affiche),
     JSON.stringify(g0.filter(c => c.cle)));
  /* ── CE QUE LA 4.19 A RENVERSÉ ICI, ET POURQUOI C'EST PLUS FORT ─────────
     CETTE ASSERTION TENAIT « la carte de mastu n'est pas colorée toute
     seule » : hctuan ne diffuse pas en français, le filtre l'écartait du
     classement, et colorer mastu seul aurait annoncé un co-stream dont on ne
     montre pas l'autre moitié. L'utilisateur a tranché autrement — un
     co-stream amputé par le filtre est un co-stream faux — et depuis la 4.19
     la place se complète SOUS filtre de langue, chaque membre hors langue
     portant le drapeau de la sienne. Hctuan revient donc, mastu n'est plus
     seul, et exiger le contraire serait désormais exiger le défaut.

     ELLE EXIGE DÉSORMAIS L'INVERSE, ET C'EST MESURÉ. Hctuan ne figure NULLE
     PART dans `__cats` : sous filtre « Français » il ne peut arriver à
     l'écran que par la complétion de la place. Mutant posé et mesuré — un
     `if (state.languageFilter) return presents;` en tête de `completer`,
     c'est-à-dire le retour exact à la 4.18.1 — et la ligne tombe : plus
     aucun groupe à l'écran, hctuan disparu, mastu seul. C'est mot pour mot la
     capture « le co-stream devrait être composé de trois streamers, là il n'y
     en a que deux ».

     CE QUE JE N'AI PAS ÉCRIT ICI, ET POURQUOI. J'avais d'abord ajouté deux
     clauses générales — « aucune carte colorée n'est seule dans son groupe »
     et « toute carte portant la clé porte la couleur ». Vérification faite
     dans le code, ni l'une ni l'autre ne peut tomber : un groupe ne se
     constitue que de cartes `cardShown`, il n'est retenu qu'à partir de deux
     membres, et la classe et la clé sont posées sur la même carte dans la
     même boucle. Deux assertions vertes par construction valent moins que
     rien — elles font croire qu'on surveille. */
  const visibles = g0.filter(c => c.affiche);
  const tailleGroupe = new Map();
  for (const c of visibles) {
    if (!c.cle) continue;
    tailleGroupe.set(c.cle, (tailleGroupe.get(c.cle) || 0) + 1);
  }
  ok('sous filtre de langue, la place se complète et le groupe se dessine à deux',
     tailleGroupe.get('gs:63936838') === 2
     && visibles.some(c => c.login === 'hctuan' && c.barre),
     JSON.stringify({ groupes: [...tailleGroupe],
                      vus: visibles.map(c => [c.login, c.cle, c.barre]) }));

  // ── b) aucune barre ne déborde de sa carte ─────────────────────────────
  // L'extension d'une barre vaut la moitié de l'interstice entre deux cartes
  // voisines : quelques pixels. Mesurée contre un rectangle nul — celui d'une
  // carte masquée par une classe — elle valait la moitié de la page, soit un
  // trait vertical en travers de tout le classement.
  const debords = [];
  for (const c of g0) {
    for (const [nom, v] of [['jt', c.jt], ['jb', c.jb]]) {
      if (!v) continue;
      const px = Math.abs(parseFloat(v));
      if (px > Math.max(c.h, 1)) debords.push({ login: c.login, nom, px, h: c.h });
    }
  }
  ok('aucune barre ne s\'étend au-delà de la hauteur d\'une carte',
     debords.length === 0, JSON.stringify(debords));

  // ── c) le classement demandé s'affiche EN ENTIER ───────────────────────
  // La langue a été appliquée par l'API. La descente pose le tag canonique sur
  // ses enregistrements, mais TseChannels fait autorité sur les tags et le
  // remplace par les freeformTags réels — ici, aucun. En régime nominal la
  // marche réécrit l'entrée juste avant qu'elle ne périme (LIVE_TTL et
  // GLOBAL_STRUCT_TICK valent tous deux 30 s) : la fenêtre existe, mais elle
  // est étroite et l'attendre rendrait le test capricieux. On la force donc
  // en coupant les marches — l'entrée cesse d'être rafraîchie, périme, et
  // TseChannels reprend la main. C'est le même état, atteint à coup sûr.
  await page.evaluate(() => { window.__globalFail = true; });
  // Le témoin est la RÉPONSE elle-même : dès que TseChannels a parlé de ces
  // chaînes, le cache partagé porte leurs tags réels — aucun — et c'est cet
  // état-là que le filtre de langue voyait.
  let ecrase = false;
  for (let i = 0; i < 60 && !ecrase; i++) {
    ecrase = await page.evaluate(() => {
      const dits = new Set(window.__calls.flatMap(c => c.ops || []));
      return [0, 1, 2, 3, 4, 5].every(k => dits.has('fr' + k));
    });
    if (!ecrase) await wait(page, 200);
  }
  ok('TseChannels a répondu sur les chaînes du classement, sans tag de langue',
     ecrase);

  const g = await etat();
  const vus = g.filter(c => c.affiche).map(c => c.login);
  const attendus = ['tag1', 'fr0', 'fr1', 'fr2', 'fr3', 'fr4', 'fr5', 'mastu'];
  ok('le classement français reste affiché en entier',
     attendus.every(l => vus.includes(l)),
     `manquantes : ${attendus.filter(l => !vus.includes(l)).join(',') || '—'} / vues : ${vus.join(',')}`);
  ok('et aucune chaîne anglaise ne s\'y est glissée', !vus.includes('en1'), vus.join(','));
  ok('les cartes suivies, elles, restent effacées',
     g.filter(c => !c.global && c.affiche).length === 0,
     JSON.stringify(g.filter(c => !c.global && c.affiche)));

  // ── d) le retour en mode suivi rend le co-stream intact ────────────────
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="followed"]').click());
  await wait(page, 1200);
  const f = await etat();
  const parLogin = Object.fromEntries(f.filter(c => !c.global).map(c => [c.login, c]));
  ok('les deux co-streamers sont de nouveau regroupés',
     !!parLogin.mastu?.cle && parLogin.mastu.cle === parLogin.hctuan?.cle,
     JSON.stringify([parLogin.mastu, parLogin.hctuan]));
  ok('et bien colorés', parLogin.mastu?.barre === true && parLogin.hctuan?.barre === true,
     JSON.stringify([parLogin.mastu, parLogin.hctuan]));
  ok('la jointure est de quelques pixels, pas de quelques centaines',
     Math.abs(parseFloat(parLogin.mastu.jb || parLogin.mastu.jt || '0')) <= parLogin.mastu.h,
     JSON.stringify(parLogin.mastu));
  await page.close();
});

// ═════════ 41. Le classement n'écrit pas dans le cache des chaînes suivies ═════════
scenario('41. Cache — le mode global ne doit rien laisser derrière lui', async () => {
  // « mastu » est SUIVI et figure AUSSI au classement français. Deux
  // conséquences à vérifier, l'une visuelle et l'autre invisible :
  //   • une seule carte doit le servir — celle de Twitch, empruntée, et non
  //     une contrefaçon posée à côté d'une carte native masquée ;
  //   • la descente en langue pose le tag « Français » sur SON enregistrement
  //     (l'API vient d'affirmer la langue de diffusion), alors que TseChannels
  //     ne lui connaît aucun tag. Ce tag ne doit pas survivre au mode : sinon
  //     la chaîne repart rangée sous un filtre de langue qu'elle n'a jamais
  //     porté, dans une liste qui n'a rien demandé au classement.
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = {
      mastu: { id: 'id-mastu', createdAt: h, viewers: 12000, game: 'Just Chatting', tags: [] },
      zeta:  { id: 'id-zeta',  createdAt: h, viewers: 300,   game: 'Just Chatting', tags: ['English'] },
    };
    window.__addCard('mastu', 'Just Chatting', '12 k');
    window.__addCard('zeta',  'Just Chatting', '300');
    window.__cats = [{ name: 'g1', viewers: 90_000, streams: [
      { login: 'tag1',  viewers: 31_000, tags: ['Français'] },   // fait exister « Français »
      { login: 'mastu', viewers: 12_000, lang: 'FR', tags: [] }, // diffuse en FR, sans le tag
    ] }];
  });
  await wait(page, 1500);

  // ── a) en mode suivi, la langue proposée est celle des tags réels ───────
  const avant = await page.evaluate(() => ({
    langs: [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.dataset.tseLogin === 'mastu').map(c => c.dataset.tseLangs),
    options: [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].map(o => o.dataset.value),
  }));
  ok('au départ, la chaîne suivie ne porte aucune langue',
     avant.langs.length === 1 && avant.langs[0] === '', JSON.stringify(avant));
  ok('et « Français » n\'est pas proposé dans la liste suivie',
     avant.options.length > 0 && !avant.options.includes('Français'), avant.options.join(','));

  // ── b) une seule carte par chaîne dans le classement ───────────────────
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await wait(page, 1800);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === 'Français');
    if (!opt) throw new Error('« Français » absent de la liste des langues');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(page, 2500);
  const cartes = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.dataset.tseLogin === 'mastu')
      .map(c => ({ synthetique: c.dataset.tseSynthetic === 'true',
                   global: c.dataset.tseGlobal === 'true',
                   affiche: getComputedStyle(c).display !== 'none' })));
  ok('une seule carte sert la chaîne, pas deux', cartes.length === 1, JSON.stringify(cartes));
  ok('et c\'est celle de Twitch, empruntée plutôt que contrefaite',
     cartes[0]?.synthetique === false && cartes[0]?.global === true && cartes[0]?.affiche === true,
     JSON.stringify(cartes));

  // ── c) rien de tout cela ne doit rester en sortant ──────────────────────
  // On coupe TseChannels — et lui seul — avant de sortir, puis on attend une
  // marche complète de plus. L'horodatage du cache partagé est alors figé
  // pendant que celui du classement avance : c'est la condition exacte dans
  // laquelle une amorce écrite dans ce cache prend le dessus sur la réponse
  // de Twitch, et elle ne survient autrement qu'au hasard d'une course.
  // La coupure sert aussi après la bascule : plus rien ne peut effacer la
  // trace, donc ce que porte le cache est exactement ce que le mode global y
  // a laissé.
  const marches = () => page.evaluate(() => window.tse.global.report().walks);
  const avantMarche = await marches();
  await page.evaluate(() => { window.__failChannels = true; });
  for (let i = 0; i < 60 && (await marches()) <= avantMarche; i++) await wait(page, 200);
  ok('une marche a bien eu lieu pendant que TseChannels était coupé',
     (await marches()) > avantMarche, `${avantMarche} → ${await marches()}`);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="followed"]').click());
  await wait(page, 1500);
  const apres = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.dataset.tseLogin === 'mastu');
    return {
      n: cs.length,
      synthetique: cs.map(c => c.dataset.tseSynthetic === 'true'),
      marque: cs.map(c => c.dataset.tseGlobal ?? null),
      affiche: cs.map(c => getComputedStyle(c).display !== 'none'),
      langs: cs.map(c => c.dataset.tseLangs),
      options: [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].map(o => o.dataset.value),
    };
  });
  ok('la carte native est rendue, pas supprimée',
     apres.n === 1 && apres.synthetique[0] === false && apres.affiche[0] === true,
     JSON.stringify(apres));
  ok('elle ne porte plus la marque du classement',
     apres.marque[0] === null, JSON.stringify(apres));
  // LE point : le tag posé par la descente ne doit pas avoir déteint.
  ok('la chaîne suivie ne repart pas avec un tag posé par la descente',
     !(apres.langs[0] || '').includes('Français'), JSON.stringify(apres));
  ok('et la liste suivie ne propose toujours pas « Français »',
     !apres.options.includes('Français'), apres.options.join(','));
  await page.close();
});

scenario('86. Top Chaînes — le filtre qui ne rend personne le DIT', async () => {
  /* UN CLASSEMENT VIDE SOUS DES MENUS QUI ONT L'AIR DE MARCHER se lit comme
     une panne. Une catégorie croisée avec une langue peut n'avoir aucun
     direct — c'est un résultat, et il vaut une phrase.

     LE PIÈGE EST LE MOMENT. Le classement est vide pendant la fraction de
     seconde qui suit chaque changement de filtre, le temps que la passe
     correspondante arrive. Un message posé sur « la liste est vide » clignote
     donc à chaque clic avant de se démentir. C'est la moitié de ce scénario. */
  const page = await fresh();
  await page.evaluate(() => {
    /* La carte SPONSORISÉE est celle du signalement (4.33.0.11) : son lien
       ne porte pas le marqueur des cartes suivies, et le filtre de catégorie
       la laissait passer. La carte ordinaire, elle, s'effaçait sous le
       filtre — et cachait le défaut au banc. La troisième, `suivi2`, est
       une chaîne suivie DE la catégorie « empile » : le filtre de catégorie
       la laisse passer, et seul le mode « prêt » peut la masquer quand le
       classement de sa catégorie est vide. */
    const h = new Date(Date.now() - 1800_000).toISOString();
    window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: [] },
                    promo1: { id: 'id-promo1', createdAt: h, viewers: 5400, game: 'Special Events', tags: [] },
                    suivi2: { id: 'id-suivi2', createdAt: h, viewers: 300, game: 'empile', tags: [] } };
    window.__addCard('suivi1', 'Just Chatting', '400');
    window.__addPromotedCard('promo1', 'Special Events', '5,4 k', 'Savonia');
    window.__addCard('suivi2', 'empile', '300');
    const cats = [];
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 5; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 9000 - i * 100 - k, tags: ['English'] });
      }
      cats.push({ name: 'cat' + i, viewers: 100_000 - i, streams });
    }
    // Une catégorie SANS aucun direct : c'est elle qui doit produire le message.
    cats.push({ name: 'desert', viewers: 90_000, streams: [] });
    /* Et une catégorie dont TOUTES les chaînes empilent trois tags de langue :
       Twitch en rend, la lecture les écarte toutes (4.33.0.11). */
    cats.push({ name: 'empile', viewers: 80_000, streams: [0, 1, 2].map((k) =>
      ({ login: `empile${k}`, viewers: 7000 - k, tags: ['English', 'Deutsch', 'Español'] })) });
    window.__cats = cats;
  });
  await wait(page, 1500);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(1).length > 0, 9000);

  const message = () => page.evaluate(() => {
    const el = document.getElementById('tse-global-empty');
    return el ? { texte: el.textContent, apres: el.previousElementSibling?.id || null } : null;
  });
  ok('un classement peuplé n\'affiche aucun message',
     (await message()) === null);

  // Le menu se reconstruit au scan : on ATTEND l'option plutôt que de la
  // supposer présente à l'instant où le classement se peuple.
  await attendre(page, () => [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
    .some(o => o.dataset.value === 'desert'), 9000);
  await page.evaluate(() => {
    ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })([...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find((x) => x.dataset.value === 'desert'));
  });
  await attendre(page, () => !!document.getElementById('tse-global-empty'), 9000);
  const m = await message();
  ok('une catégorie sans le moindre direct affiche le message',
     !!m && m.texte.length > 0, JSON.stringify(m));
  ok('…et il est posé SOUS les commandes, après la rangée de tri',
     m.apres === 'tse-sort-row', JSON.stringify(m));
  ok('…dans la langue de l\'interface',
     m.texte === 'Aucune chaîne en direct avec ce filtre', JSON.stringify(m));

  /* ── ET SOUS LE MESSAGE, RIEN (4.33.0.11) ──────────────────────────────
     SIGNALÉ, CAPTURE À L'APPUI : « Top Chaînes », une catégorie qui ne rend
     personne, le message — et dessous, la carte d'une chaîne SUIVIE, d'une
     autre catégorie. Les cartes de Twitch ne s'effaçaient que si le
     classement comptait au moins une chaîne : vide, il rendait la liste
     suivie, sous un titre et un message qui disaient le contraire. Et le
     voile, retenu tant que le mode n'était pas « prêt », attendait son
     délai maximal avant de se lever. */
  const sous = await page.evaluate(() => {
    const vues = [...document.querySelectorAll('.side-nav-card')]
      .filter((c) => c.getClientRects().length > 0);
    const natives = ['suivi1', 'promo1'].map((l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l && c.dataset.tseGlobal !== 'true'));
    return { vues: vues.map((c) => c.dataset.tseLogin || '?'),
             natives: natives.filter(Boolean).length,
             verrous: window.tse.verrous() };
  });
  ok('…et SOUS le message, aucune carte : ni la chaîne suivie ni la sponsorisée ne reviennent sous « Top Chaînes »',
     sous.natives === 2 && sous.vues.length === 0, JSON.stringify(sous));
  ok('…et le voile n\'est plus retenu par le classement : il est résolu, vide',
     !sous.verrous.includes('global'), JSON.stringify(sous.verrous));
  /* LE RELEVÉ DE LA PASSE (4.33.0.11) : ce que Twitch a rendu, ce que la
     lecture a gardé. Ici, rien et rien. */
  const portee = () => page.evaluate(() => window.tse.global.report().portee);
  const pDesert = await portee();
  ok('…et le rapport dit ce que la passe a reçu, et gardé : rien, rien',
     pDesert?.categorie === 'desert' && pDesert.rendues === 0 && pDesert.retenues === 0,
     JSON.stringify(pDesert));

  /* LA SECONDE FAÇON DE NE RENDRE PERSONNE : Twitch rend des chaînes, et la
     lecture les écarte toutes — trois tags de langue chacune. Même message,
     même barre vide ; le rapport, lui, les distingue. */
  await attendre(page, () => [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
    .some(o => o.dataset.value === 'empile'), 9000);
  await page.evaluate(() => {
    ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })([...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find((x) => x.dataset.value === 'empile'));
  });
  await attendre(page, () => window.tse.global.report().portee?.categorie === 'empile', 9000);
  const pEmpile = await portee();
  const vuesEmpile = await page.evaluate(() => ({
    message: !!document.getElementById('tse-global-empty'),
    cartes: [...document.querySelectorAll('.side-nav-card')].filter((c) => c.getClientRects().length > 0).length }));
  ok('…une catégorie dont Twitch rend trois chaînes, toutes écartées pour empilement de langues : le message, aucune carte — pas même la chaîne suivie de cette catégorie —, et le rapport le dit : 3 rendues, 0 gardée',
     vuesEmpile.message && vuesEmpile.cartes === 0
     && pEmpile?.rendues === 3 && pEmpile.retenues === 0, JSON.stringify({ vuesEmpile, pEmpile }));

  /* IL DISPARAÎT quand la sélection redonne du monde. Sans cette assertion,
     un message qui ne s'effacerait jamais passerait pour un succès. */
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === '');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page, () => !document.getElementById('tse-global-empty'), 9000);
  ok('…et il s\'efface dès que la sélection redonne des chaînes',
     (await message()) === null);
  await page.close();

  /* ── ET CE QUI N'EST PAS UN RÉSULTAT : UNE PANNE ────────────────────────
     « Aucune chaîne ne correspond » et « je n'ai rien pu charger » donnent la
     même barre latérale vide, et la première phrase serait un mensonge sur la
     seconde. Sans marche aboutie, on ne dit rien — le voile, lui, est là pour
     ça. Cette assertion tient la garde qui le distingue : la retirer fait
     apparaître le message sur un réseau en panne. */
  {
    const p2 = await fresh();
    await p2.evaluate(() => {
      window.__globalFail = true;   // TseCategories et TseCategoryTop échouent
      window.__fx = { suivi1: { id: 'id-s1', createdAt: new Date(Date.now() - 1800_000).toISOString(),
                                viewers: 400, game: 'Just Chatting', tags: [] } };
      window.__addCard('suivi1', 'Just Chatting', '400');
      window.__cats = [{ name: 'cat0', viewers: 100_000, streams: [] }];
    });
    await wait(p2, 1500);
    await p2.evaluate(() =>
      document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await wait(p2, 3000);
    const vide = await p2.evaluate(() => (document.querySelector('#tse-mode-row [data-tse-mode="global"]')
      .getAttribute('aria-pressed') === 'true' ? window.tse.global.top(1).length : 'pas dans le Top Chaînes'));
    ok('un classement vide FAUTE DE RÉSEAU ne s\'annonce pas comme un résultat',
       vide === 0 && !(await p2.evaluate(() => !!document.getElementById('tse-global-empty'))),
       'le message est apparu alors qu\'aucune marche n\'a abouti');
    /* L'AUTRE MOITIÉ DE LA RÈGLE. Sans classement résolu, rien ne remplace la
       liste suivie, et rien ne dit pourquoi elle serait vide : elle reste. Un
       correctif qui effacerait les cartes de Twitch dès l'entrée dans le mode
       viderait la barre sur une panne, sans un mot. */
    const reste = await p2.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
      .some((c) => c.dataset.tseLogin === 'suivi1' && c.getClientRects().length > 0));
    ok('…et la liste suivie reste à l\'écran : rien de résolu ne la remplace', reste);
    await p2.close();
  }
});

scenario('104. Top Chaînes avec une seule chaîne suivie, et elle est décorée', async () => {
  /* ── LE SIGNALEMENT ───────────────────────────────────────────────────────
     « Gros problème, on ne voit que IronMouse dans Top Chaînes. Actuellement
     elle est également la seule en live dans mes chaînes suivies. » Le rapport
     donnait la cause en deux chiffres : pool 2 124, fabriquées 0.

     LE MODE TOP CHAÎNES NE DESSINE PAS SES CARTES, IL LES CLONE. Il lui faut
     donc un MODÈLE — une carte native en direct — et il n'acceptait qu'une
     carte NEUTRE, pour ne pas transposer ses décorations sur une chaîne qui
     n'a rien à voir. Une seule chaîne suivie en direct, portant une pastille
     de collaboration : aucun modèle, et un classement mondial parfaitement
     connu qui ne s'affichait nulle part.

     ON NE REFUSE PLUS LA CARTE, ON LA NETTOIE. `scrubClone` retire désormais
     aussi les décorations de TWITCH — mini-avatars, pastilles de rôle, « +N »
     de collaboration — et la carte décorée devient un modèle de second choix.
     La carte SPONSORISÉE reste écartée : sa mise en page diffère.

     TROIS ASSERTIONS : que le classement s'affiche, que la carte fabriquée ne
     porte AUCUNE des marques du modèle, et que le modèle neutre reste préféré
     quand il en existe un. */
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = {
      // L'UNIQUE chaîne suivie en direct, et elle est décorée : collaboration
      // (« +2 » dans sa catégorie) et mini-avatar de co-stream.
      seule: { id: 's1', createdAt: iso, viewers: 900, game: 'Just Chatting', tags: [] },
    };
    window.__costreamHost = { seule: 'hote' };
    window.__addCard('seule', 'Discussions', '900');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/seule"]'));
    /* LE « +N » DANS SON PROPRE ÉLÉMENT, et non accolé à la catégorie. La
       différence décide du test : accolé, la pastille collab le RETIRE du
       texte, donc le clone est propre sans qu'on ait rien fait. Dans son
       propre élément, elle se contente de le MASQUER — et `scrubClone` efface
       les styles, si bien qu'un « +2 » reparaîtrait sur la carte fabriquée. */
    const sp = document.createElement('span');
    sp.textContent = '+2';
    d.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
    /* ET SON PSEUDO N'A PAS LE CROCHET DE TWITCH. C'est le second signalement,
       sur la même chaîne : la disposition « En live avec » ne porte pas
       data-a-target="side-nav-title". Le repli de modèle ne servait alors à
       rien — le clonage renonçait juste après, et « Top Chaînes » restait vide
       avec « modele: repli » écrit dans le rapport. */
    d.querySelector('p[data-a-target="side-nav-title"]').removeAttribute('data-a-target');
    const cats = [];
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `g${i}_${k}`, viewers: 5000 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    window.__cats = cats;
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await attendre(page,
    () => !!document.querySelector('.tse-collab-badge'), 9000);

  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-synthetic="true"]').length > 0, 9000);
  await wait(page, 900);

  const etat = await page.evaluate(() => {
    const faites = [...document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]')];
    return {
      fabriquees: faites.length,
      /* AUCUNE MARQUE DU MODÈLE NE DOIT AVOIR VOYAGÉ. Le « +2 » ferait naître
         une pastille de collaboration sur une chaîne qui ne collabore avec
         personne, et le mini-avatar ferait annoncer un co-stream inexistant. */
      collab: faites.filter(c => !!c.querySelector('.tse-collab-badge')).length,
      plus:   faites.filter(c => /\+\s*\d/.test(c.textContent || '')).length,
      mini:   faites.filter(c =>
        !!c.querySelector('img[alt^="Co-stream d\'un stream de "]')).length,
      icone:  faites.filter(c => !!c.querySelector('[class*="iconContainer--"]')).length,
      /* OÙ LE NOM ET LA CATÉGORIE ONT ÉTÉ ÉCRITS. Le repli choisit la ligne du
         pseudo sans le crochet de Twitch : s'il se trompait de ligne, le nom
         irait dans la catégorie — la carte resterait « fabriquée », les
         compteurs seraient verts, et elle afficherait n'importe quoi. */
      lignes: faites.slice(0, 1).map(c => [...c.querySelectorAll(
        '[data-a-target="side-nav-card-metadata"] p')].map(x => x.textContent.trim())),
    };
  });
  ok('le classement s\'affiche même quand l\'unique carte disponible est décorée',
     etat.fabriquees >= 10, JSON.stringify(etat));
  /* LE RAPPORT NE DOIT PLUS AVOIR DE RAISON DE RENONCER. Un « modele: repli »
     accompagné de « fabriquees 0 » ne disait pas ce qui avait manqué ; c'est
     l'écart qu'un utilisateur a rapporté deux fois de suite. */
  const refus = await page.evaluate(() =>
    window.tse.panneau.rapport().page.modeleRefus);
  ok('…et le rapport ne signale aucun renoncement du clonage',
     refus === null, String(refus));
  ok('…le nom et la catégorie sont écrits chacun sur sa ligne',
     JSON.stringify(etat.lignes[0] || []) === JSON.stringify(['g0_0', 'c0']),
     JSON.stringify(etat.lignes));
  ok('…et aucune des marques du modèle n\'a voyagé sur les cartes fabriquées',
     etat.collab === 0 && etat.plus === 0 && etat.mini === 0 && etat.icone === 0,
     JSON.stringify(etat));

  /* LE MODÈLE NEUTRE RESTE PRÉFÉRÉ, ET C'EST LE RAPPORT QUI LE DIT. Une fois
     les décorations nettoyées, les deux modèles produisent des cartes
     identiques : la préférence ne se lit donc nulle part dans le DOM. Elle
     n'est pas décorative pour autant — c'est l'assurance du jour où Twitch
     inventera une décoration que le nettoyage ne connaît pas — et le rapport
     nomme la voie employée, ce qui la rend observable ET utile sur le terrain. */
  const voieRepli = await page.evaluate(() => window.tse.panneau.rapport().page.modele);
  ok('…et le rapport dit que le modèle vient du repli, faute de carte neutre',
     voieRepli === 'repli', String(voieRepli));
  await page.evaluate((iso) => {
    window.__fx.propre = { id: 's2', createdAt: iso, viewers: 800,
                           game: 'Just Chatting', tags: [] };
    window.__addCard('propre', 'Discussions', '800');
    window.tse.rescan();
  }, h);
  await wait(page, 1200);
  /* ON PROVOQUE UN CLONAGE, ET CE N'EST PAS UN ARTIFICE. `modeleVoie` n'est
     écrit que quand une carte est RÉELLEMENT fabriquée : sans clone à faire,
     le rapport garde la dernière voie employée, ce qui est exact — il dit
     d'où vient le modèle en service, pas celui qu'on choisirait.

     Cette assertion mesurait donc la préférence PAR RICOCHET : jusqu'en
     4.13.6, un retour d'onglet détruisait toutes les cartes fabriquées, si
     bien qu'une reconstruction suivait chaque `rescan()` et recalculait la
     voie. Ce démontage était le défaut corrigé en 4.13.7 — et l'assertion en
     dépendait sans le dire. On retire donc une carte pour que la passe
     suivante ait quelque chose à cloner : c'est le moment, et le seul, où la
     préférence a un sens. */
  await page.evaluate(() => {
    document.querySelector('.side-nav-card[data-tse-synthetic="true"]')?.remove();
  });
  await wait(page, 1500);
  const voieNeutre = await page.evaluate(() => window.tse.panneau.rapport().page.modele);
  ok('…et le modèle neutre reprend la main au prochain clonage',
     voieNeutre === 'neutre', String(voieNeutre));

  /* ── LE TROISIÈME APPELANT DU REPÈRE, ET IL ÉCRIVAIT DÉJÀ FAUX ───────────
     `cardNameEl` sert aussi à l'aperçu, qui lit le pseudo SUR LA CARTE pour
     nommer un hôte de co-stream. Privé du crochet, il retombait sur la
     capitalisation du login : le badge annonçait « Co-stream de Seule » quand
     la carte de l'hôte, deux lignes plus haut, affichait « seule ». Personne
     ne l'a signalé — c'est précisément pourquoi il fallait l'attraper ici.

     ON AJOUTE DONC UNE TROISIÈME CARTE, co-streameuse de `seule`, et on la
     survole : le nom de l'hôte vient de la carte sans crochet. Elle arrive
     APRÈS les assertions de modèle, qu'elle fausserait en s'y mêlant. */
  await page.evaluate((iso) => {
    window.__costreamHost.duo = 'seule';
    window.__fx.duo = { id: 's3', createdAt: iso, viewers: 700,
                        game: 'Just Chatting', tags: [] };
    window.__addCard('duo', 'Discussions', '700');
    window.tse.rescan();
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]:not([data-tse-global])').length === 3, 9000);
  await hoverLogin(page, 'duo');
  await attendre(page,
    () => !!document.querySelector('.tse-preview__badge--costream strong'), 8000);
  const hote = await page.evaluate(() =>
    document.querySelector('.tse-preview__badge--costream strong')?.textContent ?? null);
  ok('…et l\'aperçu nomme l\'hôte avec le pseudo de SA carte, non la capitalisation du login',
     hote === 'seule', String(hote));

  await page.close();
});

/* ═════════ UNE RÉPONSE TRONQUÉE NE JUGE QUE CE QU'ELLE CONTENAIT ═════════
   LE DÉFAUT QU'UN RAPPORT DE TERRAIN A RÉVÉLÉ : « KyriaTV a disparu alors
   qu'elle était présente au tout début ». Elle n'était pas terminée — elle
   avait été ÉVINCÉE.

   TOUTES LES SOURCES DU CLASSEMENT SONT DES « TOP N ». La voie du tag demande
   les GLOBAL_TAG_MAX premières du monde ; la descente demande les
   GLOBAL_STREAMS_MAX premières de CHAQUE catégorie. Le pool, lui, en contient
   des centaines — 283 relevées chez l'utilisateur contre trente rendues par le
   tag. Sans plancher, chaque passe donnait donc une absence à deux cent
   cinquante chaînes bien vivantes, au seul motif qu'elles vivent sous le
   trentième rang. Trois passes, et tout ce qui est sous ce rang est évincé.

   « EN LICE » N'EST PAS « REGARDÉE ». Le raisonnement d'origine tenait que la
   requête du tag étant une, globale et ordonnée, une absence y était réelle.
   Le trou : être en lice et PERDRE ne dit rien d'autre que « je suis sous le
   rang trente ». */
scenario('125. Le classement — une réponse tronquée ne juge que ce qu\'elle contenait', async () => {

  const page = await fresh();
  await page.evaluate(() => {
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
    /* Deux chaînes françaises MODESTES. Elles entrent au pool par la descente
       — leur catégorie n'a qu'elles, la réponse est donc exhaustive — et se
       trouvent très en dessous du plancher du classement par tag. */
    cats.push({ name: 'frcat', viewers: 499_000, streams: [
      { login: 'petite1', viewers: 100, tags: ['Français'] },
      { login: 'petite2', viewers: 90,  tags: ['Français'] },
    ] });
    window.__cats = cats;
    /* Un classement par tag PLEIN — trente entrées, comme GLOBAL_TAG_MAX —
       dont la plus basse est à 1 000. C'est ce qui en fait une réponse
       TRONQUÉE : elle s'est arrêtée avant d'arriver aux petites. */
    const top = [];
    for (let k = 0; k < 30; k++) {
      top.push({ login: `fr${k}`, viewers: 5000 - k * 100, tags: ['Français'] });
    }
    window.__tagTop = { 'Français': top };
  });
  await wait(page, 2500);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.tse-mode-tab')].find(x => x.dataset.tseMode === 'global');
    if (b) b.click();
  });
  await wait(page, 2500);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find(o => (o.dataset.value || '') === 'Français');
    if (opt) { opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await wait(page, 3500);

  const g = await page.evaluate(() => {
    const r = window.tse.global.report();
    return { misses: r.misses, sousPlancher: r.sousPlancher, evicted: r.evicted,
             tagsServis: r.tags.servis,
             petites: window.tse.global.top(500)
               .filter((x) => x.login.startsWith('petite')).map((x) => x.login) };
  });
  ok('la voie du tag a bien répondu — sans quoi rien de ce qui suit ne prouve rien',
     g.tagsServis > 0, JSON.stringify(g));
  /* LE COMPTEUR QUI AURAIT MONTRÉ LE DÉFAUT SANS ATTENDRE UN RAPPORT. Il
     compte les absences qu'on REFUSE de compter : la réponse s'arrêtait avant
     d'arriver jusqu'à ces chaînes. */
  ok('les chaînes sous le plancher de la réponse ne prennent AUCUNE absence',
     g.misses === 0 && g.sousPlancher >= 2, JSON.stringify(g));
  ok('…elles restent donc au classement, et rien n\'est évincé',
     g.evicted === 0 && g.petites.length === 2, JSON.stringify(g));
  await page.close();
});

/* ═════════ UNE RÉPONSE SANS STREAM NE RETIRE PLUS PERSONNE ═══════════════
   LE RAPPORT, ET SA PRÉCISION DÉCISIVE : « KyriaTV a disparu de Top Chaînes »,
   puis « ça se produit quand je survole à la suite les cartes des streamers en
   co-stream ». Deux captures à quelques secondes d'écart : quatre chaînes
   « Discussions » à 3,6 k et 41 m — chiffres STRICTEMENT identiques, la
   signature d'un seul stream affiché quatre fois — présentes, puis disparues.

   ET LE RAPPORT DISAIT « evicted 0 ». C'est ce chiffre qui a désigné le
   coupable : la voie d'éviction documentée — trois confirmations, un compteur,
   un plancher de réponse depuis la 4.13.1 — n'était pas celle qui les
   retirait. Il en existait une seconde :

       if (viewers === null) { liste.splice(i, 1); return true; }

   Une seule réponse, aucune confirmation, AUCUN COMPTEUR. Un retrait qui ne
   s'inscrit nulle part est un retrait qu'aucun rapport ne peut désigner, et
   c'est ce qui l'a rendu introuvable pendant deux enquêtes.

   `viewers` vaut null quand `user(login).stream` est nul — c'est EXACTEMENT la
   réponse pour un invité en co-stream : le répertoire le liste, notre propre
   marche l'y a vu avec les chiffres de l'hôte, et il n'a pourtant pas de
   stream à lui. On donnait raison à la seconde source contre la première.

   Le survol ne causait pas le retrait : il l'AVANÇAIT. Chaque aperçu fermé
   programme un scan, chaque scan redemande les entrées périmées — survoler
   d'affilée un groupe de co-stream, c'est déclencher les requêtes sur
   exactement ces logins-là. */
scenario('128. Top Chaînes — une réponse sans stream ne retire plus personne', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const cats = [];
    for (let i = 0; i < 10; i++) cats.push({ name: 'c' + i, viewers: 50_000 - i, streams: [] });
    for (let k = 0; k < 40; k++) {
      cats[k % 10].streams.push({ login: 's' + String(k).padStart(2, '0'),
                                  viewers: 4000 - k * 100 });
    }
    window.__cats = cats;
  });
  await page.evaluate(() => window.tse.global.on());
  ok('s00 est en tête du classement au départ',
     await page.evaluate(() => window.tse.global.top(1)[0]?.login) === 's00');

  /* LA COUCHE STRUCTURELLE EST GELÉE : seule la file TseChannels peut encore
     agir. Sans ce gel, la marche suivante réinstallerait s00 et le scénario
     mesurerait le hasard plutôt que la règle. */
  await page.evaluate(() => {
    window.__globalFail = true;
    /* s00 DEVIENT UN INVITÉ : le répertoire le liste toujours — la marche
       gelée garde son entrée — mais sa réponse de chaîne est sans stream. */
    window.__fx = { s00: null };
    window.__addCard('s00', 'Just Chatting', '4 k');
  });
  await wait(page, 1200);

  const apres = await page.evaluate(() => {
    const t = window.tse.global.top(50);
    const r = window.tse.global.report();
    return { rang: t.findIndex((x) => x.login === 's00'),
             viewers: t.find((x) => x.login === 's00')?.viewers ?? null,
             creux: r.creux, evicted: r.evicted };
  });

  /* L'ASSERTION QUI TIENT TOUT. Remettre le `splice` fait tomber celle-ci, et
     elle seule suffit : c'est la disparition du rapport, rejouée. */
  ok('une réponse sans stream ne retire pas la chaîne du classement',
     apres.rang >= 0, JSON.stringify(apres));
  ok('…et elle ne lui invente pas non plus un compteur',
     apres.viewers === 4000, JSON.stringify(apres));
  /* CE QUI MANQUAIT AU RAPPORT. « evicted 0 » pendant que des chaînes
     disparaissaient : le désaccord n'était compté nulle part. */
  ok('…mais le désaccord est COMPTÉ, ce qu\'aucun chiffre ne disait',
     apres.creux > 0 && apres.evicted === 0, JSON.stringify(apres));

  /* ── ET QUAND LES DEUX SOURCES S'ACCORDENT, ON RETIRE ─────────────────────
     La marche cesse elle aussi de voir s00. Attendre deux absences de plus
     n'apprendrait rien : le creux tranche dès la première, et le retrait se
     compte comme tous les autres. */
  await page.evaluate(() => {
    window.__globalFail = false;
    for (const c of window.__cats) c.streams = c.streams.filter((s) => s.login !== 's00');
  });
  await attendre(page, () => !window.tse.global.top(50).some((r) => r.login === 's00'), 12_000);
  const fin = await page.evaluate(() => {
    const r = window.tse.global.report();
    return { present: window.tse.global.top(50).some((x) => x.login === 's00'),
             evicted: r.evicted };
  });
  ok('la marche cesse de la voir à son tour, et le creux tranche aussitôt',
     !fin.present, JSON.stringify(fin));
  ok('…et ce retrait-là se compte, contrairement à celui qu\'on a retiré',
     fin.evicted > 0, JSON.stringify(fin));
  await page.close();
});

/* ═════════ LE CLASSEMENT DOIT TRIER SUR LE NOMBRE QU'IL AFFICHE ══════════
   LE RAPPORT, TROISIÈME REPRISE : six co-streamers « Aniimo » affichés à
   2,9 k, et trois d'entre eux quittent leur place pendant qu'on les survole.
   Ni « creux », ni « sousPlancher », ni presque aucun « evicted » au rapport —
   parce qu'AUCUN RETRAIT N'AVAIT LIEU. Les deux correctifs précédents
   visaient des suppressions ; celui-ci ne supprime rien du tout.

   LA CARTE ET LE CLASSEMENT NE PARLAIENT PAS DU MÊME NOMBRE. En co-stream,
   Twitch montre à chaque participant le compteur COMBINÉ de la session, et
   c'est ce que la marche récolte au répertoire. Puis la réponse de chaîne
   arrive avec le compteur PROPRE — quelques centaines — et c'est lui qui
   entrait au classement, tandis que la carte continuait d'afficher le
   combiné. Une ligne montrait 2,9 k en étant triée sur 400.

   CE QUI SE VOIT ALORS N'EST PAS UNE DISPARITION MAIS UNE CHUTE : la ligne
   dégringole sous des lignes à trois cents, ou sort du top trente. De l'autre
   côté de l'écran, ça ne se distingue pas — et c'est pourquoi deux enquêtes
   ont cherché un retrait qui n'existait pas. */
scenario('130. Top Chaînes — le classement trie sur le nombre qu\'il affiche', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    /* LE RÉPERTOIRE REND LE COMBINÉ — 2 900 pour chacun des deux invités,
       exactement comme Twitch le fait. C'est ce nombre qui les place en tête. */
    window.__cats = [
      { name: 'Aniimo', viewers: 9000,
        streams: [{ login: 'shlorox', viewers: 2900 }, { login: 'tinkerleo', viewers: 2900 }] },
      { name: 'Autre', viewers: 4000,
        streams: [{ login: 'milieu', viewers: 800 }, { login: 'modele', viewers: 700 }] },
    ];
    /* ET LA RÉPONSE DE CHAÎNE REND LE COMPTEUR PROPRE : 400 chacun. C'est
       l'écart qui fait tout ce scénario — trié sur 400, tinkerleo passerait
       sous « milieu » (800) tout en affichant 2,9 k. */
    window.__fx = {
      shlorox:   c('9101', 400),
      tinkerleo: c('9102', 400),
      milieu:    c('9103', 800),
      modele:    c('9104', 700),
    };
    window.__gs = {
      '9101': { hostId: '9100', hostLogin: 'aniimo',
                guests: [{ id: '9101', login: 'shlorox',   viewers: 400, combined: 2900 },
                         { id: '9102', login: 'tinkerleo', viewers: 400, combined: 2900 }] },
      '9102': { hostId: '9100', hostLogin: 'aniimo',
                guests: [{ id: '9101', login: 'shlorox',   viewers: 400, combined: 2900 },
                         { id: '9102', login: 'tinkerleo', viewers: 400, combined: 2900 }] },
    };
    window.__addCard('modele', 'Autre', '700');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  /* ON ATTEND QUE LA RÉPONSE DE CHAÎNE SOIT PASSÉE, sans quoi on mesurerait
     l'amorce de la marche — c'est-à-dire l'état AVANT le défaut. « milieu »
     n'est en co-stream d'aucune sorte : son compteur propre EST son compteur
     affiché, et le voir posé prouve que le lot est arrivé. */
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '800'), 15_000);
  await wait(page, 1200);

  const vu = await page.evaluate(() => {
    const rang = window.tse.global.top(50).map((r) => `${r.login}:${r.viewers}`);
    const carte = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l);
    return { rang,
             affiche: { shlorox: carte('shlorox')?.dataset.tseViewers ?? null,
                        tinkerleo: carte('tinkerleo')?.dataset.tseViewers ?? null } };
  });

  ok('la carte d\'un co-streamer affiche bien le compteur combiné',
     vu.affiche.shlorox === '2900' && vu.affiche.tinkerleo === '2900',
     JSON.stringify(vu.affiche));
  /* L'ASSERTION QUI TIENT TOUT : remettre `entry.viewers` fait passer les deux
     à 400, et elle tombe. */
  ok('…et le classement porte LE MÊME nombre, pas le compteur propre',
     vu.rang.includes('shlorox:2900') && vu.rang.includes('tinkerleo:2900'),
     vu.rang.join(' '));
  /* LA CONSÉQUENCE VISIBLE, et c'est elle que l'utilisateur décrivait : triés
     sur 400, les deux passaient SOUS une chaîne qui en affiche 800. */
  ok('…si bien qu\'ils restent au-dessus d\'une chaîne qui en affiche moins',
     vu.rang.indexOf('shlorox:2900') < vu.rang.indexOf('milieu:800')
     && vu.rang.indexOf('tinkerleo:2900') < vu.rang.indexOf('milieu:800'),
     vu.rang.join(' '));
  /* ET HORS CO-STREAM, RIEN NE CHANGE : le compteur propre reste la vérité. */
  ok('…tandis qu\'une chaîne hors session garde son propre compteur',
     vu.rang.includes('milieu:800'), vu.rang.join(' '));
  await page.close();
});

/* ═════════ UN RETOUR D'ONGLET NE DÉTRUIT PAS CE QU'ON A POSÉ ═════════════
   LE RAPPORT : « je vois des cartes apparaître et disparaître dans les
   co-streams, notamment quand je change de fenêtre quelques secondes puis j'y
   reviens. » Et, au rapport de diagnostic, « evicted 0 » et « creux 0 » : rien
   n'était retiré du classement. Ce n'était donc pas un retrait de plus.

   `invalidateAndRescan` — le chemin du retour d'onglet — effaçait le pseudo de
   TOUTES les cartes, y compris celles que NOUS avons fabriquées. Or
   `syncGlobalCards` identifie les siennes par ce pseudo et retire celles qui
   n'en ont plus ; pour une carte fabriquée, « retirer » veut dire `remove()`.
   Un simple retour d'onglet détruisait donc les trente cartes du classement
   avant de les refabriquer.

   LE PSEUDO N'EST PAS LA MÊME CHOSE SUR LES DEUX. Sur une carte de Twitch il
   est une LECTURE, et l'effacer force à tout relire — c'est le but. Sur une
   carte que nous avons posée il est notre SEULE identité, et l'effacer ne
   relit rien : il perd la carte. */
scenario('131. Top Chaînes — un retour d\'onglet ne détruit pas les cartes qu\'on a posées', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    window.__cats = [{ name: 'Aniimo', viewers: 9000, streams: [
      { login: 'shlorox', viewers: 2900 }, { login: 'tinkerleo', viewers: 2800 },
      { login: 'milieu', viewers: 700 }, { login: 'modele', viewers: 600 }] }];
    window.__fx = { shlorox: c('9101', 400), tinkerleo: c('9102', 400),
                    milieu: c('9103', 700), modele: c('9104', 600) };
    /* La carte native sert de MODÈLE au clonage, et le classement l'emprunte
       aussi pour elle-même : c'est elle qui ressortait EN DOUBLE. */
    window.__addCard('modele', 'Aniimo', '600');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => document.querySelectorAll('.side-nav-card').length >= 4, 12_000);
  await wait(page, 1500);

  /* ON MARQUE LES CARTES AVANT, et c'est ce qui distingue « conservée » de
     « refabriquée à l'identique ». Un simple relevé de pseudos ne le dirait
     pas : la reconstruction rend les mêmes noms, sur d'autres nœuds. */
  const avant = await page.evaluate(() => {
    const cartes = [...document.querySelectorAll('.side-nav-card')];
    cartes.forEach((c, i) => { c.dataset.tseTemoin = 't' + i; });
    return cartes.map((c) => `${c.dataset.tseLogin}/${c.dataset.tseSynthetic === 'true' ? 'fab' : 'nat'}`);
  });
  ok('le décor porte bien des cartes fabriquées ET une carte native',
     avant.filter((x) => x.endsWith('/fab')).length >= 2
     && avant.some((x) => x.endsWith('/nat')), JSON.stringify(avant));

  /* L'ABSENCE, plus longue que REVISIT_RELOAD_MS (1 500 ms sous les durées du
     banc) : c'est le seuil au-delà duquel le retour invalide et reconstruit. */
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(page, 2200);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(page, 3000);

  const apres = await page.evaluate(() => {
    const cartes = [...document.querySelectorAll('.side-nav-card')];
    const logins = cartes.map((c) => c.dataset.tseLogin ?? null);
    return { logins,
             temoins: cartes.filter((c) => c.dataset.tseTemoin).length,
             sansLogin: logins.filter((l) => !l).length,
             doublons: logins.length - new Set(logins).size };
  });

  /* L'ASSERTION QUI TIENT TOUT : mesurée avant le correctif, la carte native
     empruntée ressortait accompagnée de son clone refabriqué. */
  ok('aucune carte n\'est dupliquée par le retour d\'onglet',
     apres.doublons === 0, JSON.stringify(apres));
  ok('…aucune ne perd son pseudo au passage',
     apres.sansLogin === 0, JSON.stringify(apres));
  /* ET ELLES N'ONT PAS ÉTÉ REFABRIQUÉES : ce sont les MÊMES nœuds, ceux qu'on
     a marqués. Sans ce témoin, un démontage-remontage passerait pour un
     non-événement. */
  ok('…et ce sont les mêmes nœuds, pas des cartes refaites à l\'identique',
     apres.temoins === apres.logins.length && apres.temoins >= 4,
     JSON.stringify(apres));
  await page.close();
});

/* ═════════ UNE CARTE FABRIQUÉE EST UNE CARTE COMME LES AUTRES ════════════
   AUDIT DEMANDÉ : « que les cartes clonées sur Top Chaînes soient identiques à
   une carte normale ». Ce scénario EST l'audit, figé.

   LA MÉTHODE : deux chaînes aux données RIGOUREUSEMENT identiques — même
   compteur, même ancienneté, même catégorie, même langue. L'une a une carte de
   Twitch, que le classement emprunte ; l'autre n'en a pas, et sa carte est
   donc CLONÉE. On compare les deux au même instant, dans le même mode.

   CE QUI A LE DROIT DE DIFFÉRER, et rien d'autre :
     • `tseSynthetic`   — le marqueur lui-même ;
     • `tseTwitchOrder` — l'ordre de Twitch, dont une carte fabriquée ne fait
       délibérément pas partie (elle décalerait l'indice des suivantes) ;
     • `tseLangs`       — le filtre de langue des cartes, dont TOUTE carte du
       classement est exemptée (cf. applyCardFilter) ; l'absence est donc sans
       effet, et la présence sur la native est un reliquat du mode suivi.

   CE QUE CET AUDIT A TROUVÉ : la carte fabriquée n'annonçait RIEN aux lecteurs
   d'écran. `scrubClone` retirait la phrase de Twitch — à raison, elle portait
   le compteur de la chaîne source — mais concluait qu'on ne saurait pas la
   réécrire. La phrase est pourtant déjà dans la bonne langue : seul le nombre
   était faux. */
scenario('134. Top Chaînes — une carte fabriquée est indiscernable d\'une carte native', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 125 * 60_000).toISOString();
    const c = (id) => ({ id, createdAt: h, viewers: 2000, game: 'Art',
                         tags: ['Français'], title: 'Jour 12 du subathon !' });
    window.__cats = [{ name: 'Art', viewers: 90_000, streams: [
      { login: 'jumeaunat', viewers: 2000 }, { login: 'jumeaufab', viewers: 2000 }] }];
    window.__fx = { jumeaunat: c('7401'), jumeaufab: c('7402'),
                    /* Le modèle à cloner : sans carte native, rien n'est fabriqué. */
                    modele: { id: '7404', createdAt: h, viewers: 400,
                              game: 'Discussions', tags: [] } };
    /* ABONNÉ AUX DEUX : la décoration « abonné » doit voyager aussi. */
    try {
      localStorage.setItem('tse:subs', JSON.stringify({
        jumeaunat: [1, Date.now()], jumeaufab: [1, Date.now()] }));
    } catch { /* stockage refusé : les assertions le diront */ }
    window.__addCard('modele', 'Discussions', '400');
    window.__addCard('jumeaunat', 'Art', '2 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 2, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'jumeaufab' && c.dataset.tseViewers), 15_000);
  await wait(page, 1500);

  const vu = await page.evaluate(() => {
    const trouve = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l);
    const TOLERE = new Set(['tseSynthetic', 'tseTwitchOrder', 'tseLangs']);
    const empreinte = (card, login) => {
      if (!card) return null;
      const norm = (s) => (s ?? '').replace(new RegExp(login, 'gi'), '<login>');
      const statut = card.querySelector('.side-nav-card__live-status');
      return {
        data: Object.fromEntries(Object.entries({ ...card.dataset })
          .filter(([k]) => !TOLERE.has(k)).map(([k, v]) => [k, norm(v)]).sort()),
        classes: [...card.classList].sort().join(' '),
        injections: [...card.querySelectorAll('[class^="tse-"], [class*=" tse-"]')]
          .map((n) => `${n.className}:${norm(n.textContent).trim()}`).sort(),
        href: norm(card.querySelector('a[href^="/"]')?.getAttribute('href')),
        structure: [
          !!card.querySelector('a[data-a-target="side-nav-card"]'),
          !!card.querySelector('a[data-test-selector="followed-channel"]'),
          !!card.querySelector('.tw-image-avatar'),
          !!card.querySelector('[data-a-target="side-nav-card-metadata"]'),
          !!card.querySelector('.side-nav-card__metadata'),
          !!card.querySelector('p[data-a-target="side-nav-title"]'),
          !!card.querySelector('.side-nav-card__live-status'),
          !!card.querySelector('.tw-channel-status-indicator'),
        ].join(','),
        /* CE QUE LE LECTEUR D'ÉCRAN ENTEND, en regard de ce que l'œil lit. */
        annonce: [...(statut?.querySelectorAll('*') || [])]
          .filter((n) => !n.children.length && n.getAttribute('aria-hidden') !== 'true'
                      && !String(n.className).includes('tse-'))
          .map((n) => n.textContent.trim()).filter(Boolean),
        oeil: card.querySelector('.tse-viewers')?.textContent ?? null,
      };
    };
    const nat = trouve('jumeaunat'), fab = trouve('jumeaufab');
    return {
      decor: { natSynth: nat?.dataset.tseSynthetic === 'true',
               natEmpruntee: nat?.dataset.tseGlobal === 'true',
               fabSynth: fab?.dataset.tseSynthetic === 'true' },
      nat: empreinte(nat, 'jumeaunat'), fab: empreinte(fab, 'jumeaufab'),
    };
  });

  /* LE DÉCOR D'ABORD : sans lui, tout le reste comparerait deux clones. */
  ok('le décor oppose bien une carte native empruntée à une carte fabriquée',
     vu.decor.natEmpruntee === true && vu.decor.natSynth === false
     && vu.decor.fabSynth === true, JSON.stringify(vu.decor));

  const champs = ['data', 'classes', 'injections', 'href', 'structure'];
  for (const champ of champs) {
    ok(`…et leur « ${champ} » est identique`,
       JSON.stringify(vu.nat?.[champ]) === JSON.stringify(vu.fab?.[champ]),
       `native: ${JSON.stringify(vu.nat?.[champ])}\n            fabriquée: ${JSON.stringify(vu.fab?.[champ])}`);
  }

  /* L'ÉCART QUE CET AUDIT A TROUVÉ, et qu'aucune des lignes ci-dessus ne
     couvrait avant lui : la carte fabriquée n'annonçait rien du tout. */
  ok('…la carte fabriquée annonce son compteur aux lecteurs d\'écran',
     vu.fab?.annonce.length > 0 && vu.fab.annonce.some((t) => t.includes(vu.fab.oeil)),
     JSON.stringify({ annonce: vu.fab?.annonce, oeil: vu.fab?.oeil }));
  /* ET LE DÉFAUT SYMÉTRIQUE, sur la carte native : l'œil lisait notre
     compteur, le lecteur d'écran annonçait celui de Twitch. */
  ok('…et la native annonce le nombre qu\'elle AFFICHE, pas celui de Twitch',
     vu.nat?.annonce.some((t) => t.includes(vu.nat.oeil)),
     JSON.stringify({ annonce: vu.nat?.annonce, oeil: vu.nat?.oeil }));
  await page.close();
});

/* ═════════ UN POOL SANS RÉSERVE ÉVINCE CE QUE RIEN NE REMPLACE ═══════════
   DEUX RAPPORTS DE TERRAIN À QUATRE-VINGT-CINQ SECONDES D'INTERVALLE, et c'est
   leur ÉCART qui nomme le défaut. Le premier, la liste entière en place :

     pool 223 · threshold 959 · evicted 0

   Le second, pris juste après un changement de langue, avec un groupe de
   co-stream de trois chaînes disparu de l'affichage :

     pool 29 · threshold 0 · evicted 7 · walks 6 · light 6

   LE POOL EST PASSÉ DE 223 À 29, et la chaîne de causes est mécanique :

     1. un changement de langue emprunte LA VOIE DU TAG, qui repart d'un pool
        VIDE — les chaînes portées ne sont pas celles de la nouvelle langue ;
     2. cette voie le remplit avec la réponse du tag, plafonnée par l'API à
        GLOBAL_TAG_MAX = 30. Le pool a donc EXACTEMENT la profondeur de ce
        qu'il affiche, et pas une chaîne de plus ;
     3. `nthViewers` rend zéro quand le pool est plus court que le top : il n'y
        a pas de trentième rang. `threshold` vaut donc 0 ;
     4. la passe légère ne s'élargit que `if (threshold > 0)` — elle ne
        s'élargit donc JAMAIS, et ne visite plus que ses dix catégories
        d'amorce. Le pool reste à plat jusqu'à la marche complète suivante,
        cent cinquante secondes plus tard ;
     5. dans ce pool, le plancher de réponse ne protège plus PERSONNE : il dit
        « sous ce compteur, la réponse s'était arrêtée », et il n'y a personne
        en dessous. Chaque échantillonnage de Twitch — mesuré, documenté dix
        mille lignes plus haut : « rubius présent quatre fois sur six » — compte
        alors comme une vraie absence. Trois passes, et la chaîne est évincée,
        sans rien derrière pour la remplacer.

   LES CO-STREAMS PARTENT EN GROUPE, ET C'EST STRUCTUREL. Leurs membres
   portent tous le compteur COMBINÉ — un nombre haut, donc toujours au-dessus
   du plancher — et le répertoire range volontiers la session sous un seul
   participant. Les autres sont absents tout en ayant l'air d'avoir dû y être.
   Le groupe entier disparaît d'un coup, ce que le terrain décrit mot pour mot :
   « y'a encore des co-streams qui disparaissent quand y'a une update ».

   CE SCÉNARIO REJOUE LA SÉQUENCE EXACTE : pool profond, changement de langue,
   puis des passes où le trio est absent du répertoire. */
scenario('138. Top Chaînes — un pool sans réserve n\'évince plus ce que rien ne remplace', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    /* UNE DESCENTE PROFONDE D'ABORD : quinze catégories bien remplies, de quoi
       donner au pool la réserve qu'il avait dans le premier rapport. */
    const cats = [];
    for (let i = 0; i < 15; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `en${i}_${k}`, viewers: 9000 - i * 100 - k,
                       tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 500_000 - i, streams });
    }
    /* DEUX FRANÇAISES MODESTES, et elles ne sont pas décoratives : le menu de
       langue n'offre que ce que le pool contient. Sans elles, l'option
       « Français » n'existe pas et le scénario mesurerait un clic dans le
       vide — ce qu'il a fait au premier essai. */
    cats.push({ name: 'frcat', viewers: 499_000, streams: [
      { login: 'petite1', viewers: 100, tags: ['Français'] },
      { login: 'petite2', viewers: 90,  tags: ['Français'] },
    ] });
    window.__cats = cats;
    window.__tagTop = {};
  });
  await wait(page, 2500);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.tse-mode-tab')]
      .find((x) => x.dataset.tseMode === 'global');
    if (b) b.click();
  });
  await attendre(page, () => window.tse.global.report().pool > 100, 15_000);
  const profond = await page.evaluate(() => {
    const r = window.tse.global.report();
    return { pool: r.pool, threshold: r.threshold };
  });
  ok('au départ le pool a de la réserve, et un seuil',
     profond.pool > 100 && profond.threshold > 0, JSON.stringify(profond));

  /* ── LE CHANGEMENT DE LANGUE, ET LA VOIE DU TAG QUI APLATIT ──────────────
     Trente entrées, comme l'API les plafonne, dont LE TRIO DE CO-STREAM : même
     catégorie, même compteur combiné, comme Twitch les rend. */
  await page.evaluate(() => {
    /* VINGT-NEUF, PAS TRENTE, et c'est tout le scénario. `nthViewers` rend
       zéro quand le pool est PLUS COURT que le top : à trente pile, le seuil
       vaut 2 100 et la garde ne se déclenche pas. Le terrain a rendu 29 — une
       entrée écartée par `readStream`, un empileur de tags — et c'est ce 29
       qui met le seuil à zéro. Le premier jet de ce scénario en posait trente
       et ne reproduisait rien. */
    const top = [];
    for (let k = 0; k < 26; k++) {
      top.push({ login: `fr${k}`, viewers: 5000 - k * 100, game: 'c0',
                 tags: ['Français'] });
    }
    for (const l of ['duoA', 'duoB', 'duoC']) {
      top.push({ login: l, viewers: 2100, game: 'c0', tags: ['Français'] });
    }
    window.__tagTop = { 'Français': top };
  });
  /* L'OPTION EST ATTENDUE, PUIS SON CLIC EST CONSTATÉ. Cliquer sans vérifier
     a donné, au premier essai, trois assertions vertes sur un décor qui
     n'avait pas changé de langue du tout. */
  await attendre(page, () => !![...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
    .find((o) => (o.dataset.value || '') === 'Français'), 15_000);
  const clique = await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find((o) => (o.dataset.value || '') === 'Français');
    if (!opt) return false;
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  });
  ok('le menu offre bien la langue, et le clic porte',
     clique === true, String(clique));
  await attendre(page, () => window.tse.global.report().tags.servis > 0, 15_000);
  await wait(page, 500);
  const aPlat = await page.evaluate(() => {
    const r = window.tse.global.report();
    return { pool: r.pool, threshold: r.threshold, servis: r.tags.servis,
             trio: window.tse.global.top(500)
               .filter((x) => x.login.startsWith('duo')).length };
  });
  /* LA PRÉMISSE DU SCÉNARIO. Sans elle, tout ce qui suit mesurerait autre
     chose : c'est bien un pool de la profondeur de l'affichage, sans seuil. */
  ok('la voie du tag laisse un pool sans réserve, et sans seuil',
     aPlat.servis > 0 && aPlat.pool <= 30 && aPlat.threshold === 0
     && aPlat.trio === 3, JSON.stringify(aPlat));

  /* ── ET MAINTENANT TWITCH ÉCHANTILLONNE ─────────────────────────────────
     Le trio sort du répertoire ET du classement par tag, comme le fait une
     session que Twitch range sous son seul hôte. On laisse passer LARGEMENT
     plus que GLOBAL_MISS_CONFIRM passes. */
  await page.evaluate(() => {
    window.__tagTop['Français'] = window.__tagTop['Français']
      .filter((x) => !x.login.startsWith('duo'));
    for (const c of window.__cats) {
      c.streams = (c.streams || []).filter((x) => !x.login.startsWith('duo'));
    }
  });
  /* ON LAISSE PASSER LE TEMPS QU'IL FAUT POUR ÉVINCER, PAS UN DÉLAI ROND.
     Mesuré sur le mutant : trois passes légères suffisent — « misses 9,
     evicted 3 », les trois d'un coup. On attend donc la disparition, et c'est
     de NE PAS l'obtenir que l'assertion tire sa force. */
  await attendre(page,
    () => window.tse.global.top(500)
            .filter((x) => x.login.startsWith('duo')).length < 3, 25_000);

  const apres = await page.evaluate(() => {
    const r = window.tse.global.report();
    return { pool: r.pool, evicted: r.evicted, sansReserve: r.sansReserve,
             misses: r.misses,
             trio: window.tse.global.top(500)
               .filter((x) => x.login.startsWith('duo')).map((x) => x.login) };
  });
  /* L'ASSERTION QUI PORTE LE RAPPORT. Remettre l'éviction sans réserve la fait
     tomber, et elle seule suffit : c'est le groupe disparu, rejoué. */
  ok('le groupe de co-stream survit à l\'échantillonnage dans un pool sans réserve',
     apres.trio.length === 3, JSON.stringify(apres));
  ok('…rien n\'est évincé tant que le pool n\'a pas de réserve',
     apres.evicted === 0, JSON.stringify(apres));
  /* ET LE REFUS SE COMPTE. « evicted 0 » pendant que des chaînes
     disparaissaient, c'est ce qui avait rendu le premier rapport muet : le
     nombre qui aurait tout dit n'existait pas. */
  /* LES ABSENCES SONT BIEN COMPTÉES — ce n'est pas elles qu'on refuse. La
     garde est au RETRAIT, pas au constat : une chaîne peut accumuler ses
     absences sans qu'on la retire d'un pool qui n'a pas de quoi la remplacer.
     Le jour où le pool se recreuse, elles redeviennent décisives. */
  ok('…et le refus de retirer est LUI-MÊME compté, ce qu\'aucun chiffre ne disait',
     apres.sansReserve > 0 && apres.misses > 0, JSON.stringify(apres));

  /* ── LA PASSE LÉGÈRE RECREUSE, AU LIEU D'ATTENDRE LA MARCHE COMPLÈTE ─────
     C'est l'autre moitié du correctif, et elle se mesure à part : sans elle,
     la garde ci-dessus se contenterait de FIGER un pool à plat. */
  ok('…et le pool se recreuse au lieu de rester à la profondeur de l\'affichage',
     apres.pool > aPlat.pool, JSON.stringify({ avant: aPlat.pool, apres: apres.pool }));
  await page.close();
});

/* ═════════ UN CO-STREAM OCCUPE UNE PLACE, PAS CINQ ══════════════════════
   DEMANDÉ APRÈS UNE CAPTURE QUI NE LAISSAIT AUCUN DOUTE : « affiche l'ensemble
   des streamers d'un co-stream, MAIS considère l'ensemble d'un co-stream comme
   UNE place. S'il y a du coup 38 cartes, ce n'est pas grave — l'important est
   d'avoir les 30 meilleures PLACES. »

   CE QUE LA CAPTURE MONTRAIT, et qui est le vrai défaut : un groupe de cinq
   COUPÉ EN DEUX par une chaîne étrangère. Les membres d'une session portent
   chacun leur propre échantillon du compteur combiné — 4 795, 4 788, 4 782 —
   et un solo à 4 785 vient se glisser au milieu. Trié chaîne par chaîne, le
   groupe se disloque à l'écran, barre de liaison comprise.

   DEUX COUCHES À TENIR, ET LE SCÉNARIO LES TIENT TOUTES LES DEUX : le
   CLASSEMENT compte des places (les cinq membres sortent ensemble, et ne
   consomment qu'un rang), et l'ORDRE DES CARTES dit la même chose (le groupe
   se range à la position de son meilleur membre). Corriger l'une sans l'autre
   laisserait le défaut visible.

   UNE PLACE VIENT DE GUEST STAR, ET DE LUI SEUL. La première rédaction
   acceptait aussi la proximité des compteurs — celle qui protège déjà le
   combiné. Mesuré au banc sur ce décor : elle rangeait « p1:3000 », « p2:2900 »
   et « p3:2800 » dans une seule place. Trois chaînes sans rapport fondues en un
   groupe, et deux vraies places de moins à l'écran. Les deux questions ne se
   ressemblent que de loin : « ce compteur est-il un combiné ? » est une
   PROTECTION, dont le faux positif coûte un rafraîchissement retardé ; « ces
   chaînes sont-elles le même direct ? » est une STRUCTURE, dont le faux
   positif cache de vraies chaînes. */
scenario('152. Top Chaînes — un co-stream occupe une place, pas cinq', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    /* LES CINQ ÉCHANTILLONS DU TERRAIN, et le solo qui se glisse au milieu :
       4 785 tombe entre 4 788 et 4 782. C'est le seul point du décor qui
       compte, et sans lui le scénario serait vert sans rien mesurer. */
    const grp = [['m1', 4795], ['m2', 4788], ['m3', 4782], ['m4', 4776], ['m5', 4771]];
    const streams = [
      { login: 'gros1', viewers: 9000 }, { login: 'gros2', viewers: 8000 },
      ...grp.map(([l, v]) => ({ login: l, viewers: v })),
      { login: 'intrus', viewers: 4785 },
      { login: 'p1', viewers: 3000 }, { login: 'p2', viewers: 2900 },
      { login: 'p3', viewers: 2800 }, { login: 'modele', viewers: 800 },
    ];
    window.__cats = [{ name: 'MLBB', viewers: 90_000, streams }];
    window.__fx = {}; window.__gs = {};
    /* IDENTIFIANTS NUMÉRIQUES, et ce n'est pas un détail de décor : la
       résolution Guest Star ne part pas sur un identifiant d'une autre forme,
       et le banc rendait alors « aucune requête Guest Star » — donc aucune
       session, donc aucune place. Mesuré en cherchant pourquoi. */
    for (const st of streams) {
      window.__fx[st.login] = { id: String(700_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'MLBB', tags: [] };
    }
    const idDe = (l) => window.__fx[l].id;
    const guests = grp.map(([l, v]) => ({ id: idDe(l), login: l, viewers: v, combined: v }));
    for (const [l] of grp) {
      window.__gs[idDe(l)] = { hostId: idDe('m1'), hostLogin: 'm1', guests };
    }
    window.__addCard('modele', 'MLBB', '800');
    for (const [l, v] of grp) window.__addCard(l, 'MLBB', String(v));
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => window.tse.global.top(5)
    .filter((r) => /^m\d$/.test(r.login)).length >= 5, 15_000);
  await wait(page, 1500);
  const vu = await page.evaluate(() => ({
    top5: window.tse.global.top(5).map((r) => r.login),
    cartes: [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map((c) => c.dataset.tseLogin),
  }));
  const rang = (l) => vu.cartes.indexOf(l);
  /* LA PRÉMISSE : cinq places demandées rendent NEUF chaînes — deux solos, les
     cinq du groupe, puis le suivant. Sans elle, « le groupe est contigu »
     serait vrai d'une liste qui n'en contiendrait qu'un membre. */
  ok('cinq places rendent neuf chaînes : le groupe compte pour une',
     vu.top5.length === 9 && ['m1', 'm2', 'm3', 'm4', 'm5'].every((l) => vu.top5.includes(l)),
     JSON.stringify(vu.top5));
  /* L'ASSERTION QUI PORTE LA DEMANDE. Mutant — le classement compté chaîne par
     chaîne — « top5 » rend cinq chaînes et s'arrête à « intrus », les trois
     derniers membres du groupe restant dehors. */
  ok('…et l\'intrus ne coupe plus le groupe en deux',
     rang('m5') < rang('intrus') && rang('m1') < rang('m2')
     && rang('m2') < rang('m3') && rang('m3') < rang('m4') && rang('m4') < rang('m5'),
     JSON.stringify(vu.cartes));
  /* ET LES SOLOS NE BOUGENT PAS. Sans ce témoin, un tri qui mettrait tous les
     groupes en tête passerait aussi — ce n'est pas ce qui a été demandé. */
  ok('…tandis que les solos gardent leur rang au compteur',
     rang('gros1') < rang('gros2') && rang('gros2') < rang('m1')
     && rang('intrus') < rang('p1') && rang('p1') < rang('p2'),
     JSON.stringify(vu.cartes));
  await page.close();
});

/* ═════════ UNE PLACE EST COMPLÈTE, OU ELLE N'EST PAS UNE PLACE ══════════
   SIGNALÉ AINSI : « où est Lukawaaa ? le co-stream devrait être composé de
   trois streamers, là il n'y en a que deux. »

   LES DEUX AUTRES ÉTAIENT BIEN LÀ, groupés, à leur rang : la place de la 4.18
   faisait son travail. Le troisième était introuvable parce qu'il n'est dans
   AUCUN classement — le répertoire de Twitch ne l'a jamais rendu, ni en tête
   de sa catégorie ni ailleurs, et `setViewers` ne CRÉE jamais d'entrée. Une
   règle de tri ne peut pas faire apparaître ce qui n'existe nulle part.

   ON COMPLÈTE DONC LA PLACE avec ce que Guest Star a déjà dit : il nomme les
   participants et donne leur combiné. Rien de neuf n'est demandé à Twitch. Le
   reste — catégorie, ancienneté, avatar — arrive par la voie ordinaire dès que
   la carte existe.

   ET CELA NE TOUCHE PAS LE POOL, délibérément : un enregistrement que le
   répertoire ne rend jamais accumulerait ses absences et se ferait évincer en
   trois passes. La complétion vit à l'AFFICHAGE, là où la question se pose.

   LE DÉCOR EST CELUI DU TERRAIN, ET C'EST TOUT SON INTÉRÊT : « luka » EXISTE
   — il a un stream, une catégorie, Twitch répond pour lui — mais aucun sommet
   de catégorie ne le rend. Sans cette nuance le scénario mesurerait une chaîne
   inexistante, ce qui n'est pas le cas signalé. */
scenario('153. Top Chaînes — le membre que le répertoire ne rend jamais', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    const streams = [
      { login: 'gros1', viewers: 13_400 }, { login: 'gros2', viewers: 12_300 },
      { login: 'gpk', viewers: 10_600 }, { login: 'shachlos', viewers: 10_600 },
      ...Array.from({ length: 8 }, (_, i) => ({ login: 'b' + i, viewers: 9000 - i * 100 })),
      { login: 'modele', viewers: 800 },
    ];
    window.__cats = [{ name: 'Dota 2', viewers: 200_000, streams }];
    window.__fx = {}; window.__gs = {};
    for (const st of streams) {
      window.__fx[st.login] = { id: String(800_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'Dota 2', tags: [] };
    }
    /* « luka » existe sur Twitch — stream, catégorie, réponse — mais l'annuaire
       ne le rend dans AUCUN sommet de catégorie : le répertoire range la
       session sous l'hôte. C'est le cas du terrain, et le seul point du décor
       qui compte. */
    window.__fx.luka = { id: '999111', createdAt: h, viewers: 250,
                         game: 'Dota 2', tags: [] };
    const idDe = (l) => window.__fx[l].id;
    const guests = [
      { id: idDe('gpk'), login: 'gpk', viewers: 10_600, combined: 10_600 },
      { id: idDe('shachlos'), login: 'shachlos', viewers: 10_600, combined: 10_600 },
      { id: '999111', login: 'luka', viewers: 250, combined: 10_600 },
    ];
    for (const l of ['gpk', 'shachlos']) {
      window.__gs[idDe(l)] = { hostId: idDe('gpk'), hostLogin: 'gpk', guests };
    }
    // Twitch répond aussi pour le troisième dès qu'on l'interroge : c'est ce
    // qui permet au groupe de se DESSINER, et non seulement d'exister.
    window.__gs['999111'] = { hostId: idDe('gpk'), hostLogin: 'gpk', guests };
    window.__addCard('modele', 'Dota 2', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => window.tse.global.top(4)
    .some((r) => r.login === 'luka'), 15_000);
  await wait(page, 1500);
  const vu = await page.evaluate(() => ({
    top4: window.tse.global.top(4).map((r) => `${r.login}:${r.viewers}`),
    cartes: [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .map((c) => c.dataset.tseLogin),
    groupees: [...document.querySelectorAll('.side-nav-card.tse-costream')]
      .map((c) => c.dataset.tseLogin),
  }));
  /* LA PRÉMISSE : les deux membres que le répertoire rend sont bien là, à leur
     rang. Sans elle, « les trois y sont » serait vrai d'une liste vide. */
  ok('les deux membres que le répertoire rend sont au classement',
     vu.top4.includes('shachlos:10600') && vu.top4.includes('gpk:10600'),
     JSON.stringify(vu.top4));
  /* L'ASSERTION QUI PORTE LE SIGNALEMENT. Mutant — la place laissée
     incomplète — « luka » n'apparaît ni au classement ni à l'écran, et le
     groupe se dessine à deux : la capture de l'utilisateur, à l'identique. */
  ok('…et le troisième, que le répertoire ignore, est complété par la session',
     vu.top4.includes('luka:10600') && vu.cartes.includes('luka'),
     JSON.stringify({ top4: vu.top4, cartes: vu.cartes.slice(0, 6) }));
  /* ET IL EST DESSINÉ AVEC LES AUTRES, pas seulement présent. Un membre
     complété mais laissé hors du groupe afficherait un co-stream qu'on ne
     reconnaît pas comme tel. */
  ok('…et le groupe se dessine à trois, contigus',
     ['shachlos', 'gpk', 'luka'].every((l) => vu.groupees.includes(l))
     && Math.max(...['shachlos', 'gpk', 'luka'].map((l) => vu.cartes.indexOf(l)))
        - Math.min(...['shachlos', 'gpk', 'luka'].map((l) => vu.cartes.indexOf(l))) === 2,
     JSON.stringify({ groupees: vu.groupees, cartes: vu.cartes.slice(0, 6) }));
  await page.close();
});

/* ═════════ UNE PLACE NE SE DISSOUT PAS PENDANT QU'ON LA REDEMANDE ════════
   TROUVÉ EN LISANT UN RAPPORT, ET MESURÉ AVANT D'ÊTRE CRU. L'index qui dit
   « ce membre appartient à telle session » expirait à GUEST_STAR_TTL — l'instant
   même où l'entrée Guest Star est jugée périmée et remise en file. Le temps que
   la réponse revienne, plus aucun membre n'avait de session : la place se
   dissolvait, chaque membre reprenait un rang à lui, et les dernières places du
   classement étaient poussées hors de l'écran. Puis tout revenait.

   MESURÉ SUR CE DÉCOR, TTL RÉDUIT À 1,5 s : à chaque expiration, `top(30)`
   passe de 32 enregistrements à 30 pendant ~340 ms, et deux cartes quittent
   l'écran. En production, toutes les trente secondes, pour chaque co-stream.

   LE RAPPORT ENTRE LES DEUX CONSTANTES EST CELUI DE LA PRODUCTION (1:1) : la
   marge donnée à l'index — un TTL de plus, de quoi traverser une pause
   d'erreur — n'est pas gonflée par l'accélération. */
scenario('155. Top Chaînes — une place ne se dissout pas pendant qu\'on la redemande', async () => {
  const { page, ratees } = await pageVariante([
    [/GUEST_STAR_TTL:\s*30_000/, 'GUEST_STAR_TTL: 1_500'],
    [/GUEST_STAR_ERROR_COOLDOWN:\s*30_000/, 'GUEST_STAR_ERROR_COOLDOWN: 1_500'],
  ]);
  ok('la variante porte bien ses deux constantes réduites', ratees.length === 0,
     JSON.stringify(ratees));
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    const streams = [
      { login: 'a1', viewers: 20_000 }, { login: 'a2', viewers: 19_900 },
      { login: 'a3', viewers: 19_800 },
      ...Array.from({ length: 40 }, (_, i) => ({ login: 'b' + i, viewers: 15_000 - i * 100 })),
    ];
    /* DEUX CATÉGORIES : la marche en demande trente par catégorie, et il faut
       plus de trente chaînes au pool pour qu'une place de trois en rende
       trente-deux. Sur une seule, le pool plafonne à trente et le scénario ne
       mesurerait rien — c'est arrivé au premier essai. */
    window.__cats = [
      { name: 'Dota 2', viewers: 900_000, streams: streams.filter((x, i) => i % 2 === 0) },
      { name: 'Chess', viewers: 800_000, streams: streams.filter((x, i) => i % 2 === 1) },
      { name: 'Autre', viewers: 10, streams: [{ login: 'modele', viewers: 800 }] },
    ];
    window.__fx = {}; window.__gs = {};
    for (const st of [...streams, { login: 'modele', viewers: 800 }]) {
      window.__fx[st.login] = { id: String(800_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'Dota 2', tags: [] };
    }
    const idDe = (l) => window.__fx[l].id;
    /* Les trois membres ont une carte d'emblée : ils partent dans le MÊME lot
       Guest Star, donc expirent ensemble. C'est le pire cas — un membre
       interrogé plus tard rafraîchirait l'index de toute la session à
       contretemps, et masquerait le trou. */
    const guests = ['a1', 'a2', 'a3'].map((l) => ({ id: idDe(l), login: l,
      viewers: window.__fx[l].viewers, combined: 20_000 }));
    for (const l of ['a1', 'a2', 'a3']) {
      window.__gs[idDe(l)] = { hostId: idDe('a1'), hostLogin: 'a1', guests };
    }
    window.__addCard('modele', 'Dota 2', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => document.querySelectorAll('.side-nav-card.tse-costream').length === 3,
                 15_000);
  await wait(page, 800);
  const premisse = await page.evaluate(() => ({
    pool: window.tse.global.report().pool,
    top: window.tse.global.top(30).length,
    cles: [...document.querySelectorAll('.side-nav-card.tse-costream')]
      .map((c) => c.dataset.tseCostreamKey),
  }));
  /* LA PRÉMISSE : la place existe et compte pour une — trente places, trente-
     deux chaînes. Sans elle, « elle ne se dissout pas » serait vrai d'une place
     qui n'a jamais existé. */
  ok('la place de trois compte pour une : trente places, trente-deux chaînes',
     premisse.pool > 32 && premisse.top === 32
     && premisse.cles.length === 3 && new Set(premisse.cles).size === 1,
     JSON.stringify(premisse));

  const trace = await page.evaluate(async () => {
    const n0 = window.__calls.filter((c) => c.op === 'TseGuestStar').length;
    const out = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 7_000) {
      out.push({ top: window.tse.global.top(30).length,
                 ecran: [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
                   .filter((c) => getComputedStyle(c).display !== 'none').length });
      await new Promise((r) => setTimeout(r, 25));
    }
    return { out, requetes: window.__calls.filter((c) => c.op === 'TseGuestStar').length - n0 };
  });
  /* LE DÉCOR JOUE BIEN LES EXPIRATIONS : sept secondes à 1,5 s de TTL, donc au
     moins trois redemandes. Sans elles, la stabilité ne prouverait rien. */
  ok('…le TTL expire bel et bien pendant la mesure, et la session est redemandée',
     trace.requetes >= 3, `${trace.requetes} requête(s) Guest Star`);
  /* L'ASSERTION QUI PORTE LE DÉFAUT. Mutant — l'index expiré à GUEST_STAR_TTL
     pile, c'est-à-dire la 4.19.0 — : une cinquantaine d'échantillons à 30 sur
     280, et autant d'écrans à 30 cartes. */
  const dissous = trace.out.filter((s) => s.top !== 32).length;
  const ecran = trace.out.filter((s) => s.ecran !== 32).length;
  ok('…et la place ne s\'est jamais dissoute, ni au classement ni à l\'écran',
     dissous === 0 && ecran === 0,
     `${dissous} classement(s) et ${ecran} écran(s) sur ${trace.out.length} échantillons`);

  /* NI NE CASSE LE CLASSEMENT EN EXPIRANT PENDANT QU'IL SE FAIT (4.33.0.17).
     Le rangement lisait deux fois la session de chaque chaîne ; finie entre
     les deux lectures, il levait — vu une fois ici même, machine chargée. On
     la fait finir à la première lecture de l'heure, à la deuxième, et ainsi
     de suite. Mutant — la clé relue pour ranger. */
  const expirations = await page.evaluate(() => {
    const vrai = Date.now, tailles = [], erreurs = [];
    for (let saut = 0; saut < 40; saut++) {
      let lectures = 0;
      Date.now = () => vrai.call(Date) + (lectures++ >= saut ? 3_600_000 : 0);
      try { tailles.push(window.tse.global.top(30).length); } catch (e) { erreurs.push(`${saut} : ${e.message}`); } finally { Date.now = vrai; }
    }
    return { tailles: [...new Set(tailles)].sort(), erreurs };
  });
  ok('…et la session qui finit pendant que le classement se fait ne le casse pas, à aucune lecture de l\'heure',
     expirations.erreurs.length === 0 && expirations.tailles.includes(30) && expirations.tailles.includes(32)
     && expirations.tailles.every((n) => n >= 30 && n <= 32), JSON.stringify(expirations));

  /* ET ELLE SE DÉFAIT QUAND LA SESSION FINIT. La marge ne doit pas devenir une
     colle : Guest Star cesse de rendre la session, la fin est confirmée en
     GUEST_STAR_DROP_CONFIRM réponses, plus rien ne rafraîchit l'index, et la
     place se rend. Mutant — un index qui n'expire jamais — : trente-deux pour
     toujours. */
  await page.evaluate(() => { window.__gs = {}; });
  await attendre(page, () => window.tse.global.top(30).length === 30, 15_000);
  const apres = await page.evaluate(() => window.tse.global.top(30).length);
  ok('…mais elle se défait quand la session finit', apres === 30, String(apres));
  await page.close();
});

/* ═════════ L'AVATAR QUE PERSONNE NE POSAIT ════════════════════════════════
   SIGNALÉ PAR UNE CAPTURE (4.21.1) : dans « Top Chaînes », deux cartes
   montraient à la place de l'avatar le DÉBUT DE LEUR PSEUDO — « Snu »,
   « Low4 ». Le texte de remplacement d'une image sans source.

   Les deux étaient des membres de co-stream COMPLÉTÉS par la session (4.18.1,
   scénario 153) : le répertoire ne les rend pas, leur enregistrement n'a donc
   pas d'avatar. Le 153 le disait en toutes lettres — « le reste, catégorie,
   ancienneté, AVATAR, arrive par la voie ordinaire » — et ne le mesurait pas.
   La voie ordinaire l'apportait au cache ; personne ne le posait sur la carte.

   LE DÉCOR EST CELUI DU 153, avec deux leviers :
     — TseChannels COUPÉ d'abord : c'est l'instant où la carte existe sans que
       personne ait encore dit son avatar, celui que la capture a figé ;
     — le répertoire sert pour chaque chaîne une AUTRE adresse d'avatar que
       TseChannels. Rien ne garantit qu'elles coïncident, et une carte qui
       prendrait l'une puis l'autre rechargerait son image à chaque passe.
   Et une carte de TWITCH sans source d'avatar : l'extension n'y touche pas. */
scenario('165. Top Chaînes — le membre complété reçoit son avatar, et le garde', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    const streams = [
      { login: 'gros1', viewers: 13_400 }, { login: 'gros2', viewers: 12_300 },
      { login: 'gpk', viewers: 10_600 }, { login: 'shachlos', viewers: 10_600 },
      ...Array.from({ length: 8 }, (_, i) => ({ login: 'b' + i, viewers: 9000 - i * 100 })),
      { login: 'modele', viewers: 800 },
    ];
    window.__cats = [{ name: 'Dota 2', viewers: 200_000, streams }];
    window.__fx = {}; window.__gs = {};
    for (const st of streams) {
      window.__fx[st.login] = { id: String(800_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'Dota 2', tags: [] };
    }
    window.__fx.luka = { id: '999111', createdAt: h, viewers: 250,
                         game: 'Dota 2', tags: [] };
    const idDe = (l) => window.__fx[l].id;
    const guests = [
      { id: idDe('gpk'), login: 'gpk', viewers: 10_600, combined: 10_600 },
      { id: idDe('shachlos'), login: 'shachlos', viewers: 10_600, combined: 10_600 },
      { id: '999111', login: 'luka', viewers: 250, combined: 10_600 },
    ];
    for (const l of ['gpk', 'shachlos']) {
      window.__gs[idDe(l)] = { hostId: idDe('gpk'), hostLogin: 'gpk', guests };
    }
    window.__gs['999111'] = { hostId: idDe('gpk'), hostLogin: 'gpk', guests };
    window.__avatarRepertoire = 'rep-';
    window.__addCard('modele', 'Dota 2', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  /* La carte de Twitch perd la source de son avatar, et la coupure commence :
     à partir d'ici, rien de ce que TseChannels sait n'arrive plus. */
  await page.evaluate(() => {
    document.querySelector('.side-nav-card a[href="/modele"]')?.closest('.side-nav-card')
      ?.querySelector('img')?.removeAttribute('src');
    window.__failChannels = true;
    window.tse.global.on();
  });
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
    .some((c) => c.dataset.tseLogin === 'luka'), 15_000);
  await wait(page, 800);

  const avatars = () => page.evaluate(() => Object.fromEntries(
    [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].map((c) => {
      const img = c.querySelector('img.tw-image-avatar, .side-nav-card__avatar img');
      return [c.dataset.tseLogin, { src: img?.getAttribute('src') ?? null,
                                    alt: img?.getAttribute('alt') ?? null,
                                    synth: c.dataset.tseSynthetic === 'true' }];
    })));
  const coupe = await avatars();
  /* Chaque changement de source est noté à partir d'ici, carte par carte :
     « garder son image » se mesure en changements, pas en instantanés. */
  await page.evaluate(() => {
    window.__changementsAvatar = [];
    new MutationObserver((ms) => { for (const m of ms) {
      const c = m.target.closest('.side-nav-card');
      window.__changementsAvatar.push([c?.dataset.tseLogin, m.target.getAttribute('src')]);
    } }).observe(document.body, { attributes: true, attributeFilter: ['src'], subtree: true });
  });

  /* LA PRÉMISSE : la carte du membre complété existe, fabriquée, et le
     répertoire a bien donné leur avatar aux autres. */
  ok('le membre complété a sa carte, et les cartes du répertoire leur avatar',
     coupe.luka?.synth === true && coupe.gros1?.src === 'https://cdn/rep-gros1.png',
     JSON.stringify({ luka: coupe.luka, gros1: coupe.gros1 }));
  /* L'INSTANT DE LA CAPTURE. Mutant — le texte de remplacement laissé au
     pseudo — la carte montre « luka » tronqué là où l'avatar manque. */
  ok('…sans avatar connu, la carte ne montre PAS de pseudo tronqué à sa place',
     coupe.luka?.src === null && coupe.luka?.alt === '',
     JSON.stringify(coupe.luka));

  await page.evaluate(() => { window.__failChannels = false; });
  await attendre(page, () => {
    const c = [...document.querySelectorAll('.side-nav-card')].find((x) => x.dataset.tseLogin === 'luka');
    return !!c?.querySelector('img')?.getAttribute('src');
  }, 15_000);
  await wait(page, 2500);   // plusieurs passes : une hésitation aurait le temps de se voir
  const apres = await avatars();
  const changements = await page.evaluate(() => window.__changementsAvatar);
  const de = (l) => changements.filter(([x]) => x === l).map(([, s]) => s);

  /* L'ASSERTION QUI PORTE LE SIGNALEMENT. Mutant — la réparation retirée de
     applyChannelData — la carte garde son trou jusqu'à sa sortie du
     classement : la capture, à l'identique. */
  ok('…et dès que TseChannels répond, il reçoit SON avatar, et son texte revient avec',
     apres.luka?.src === 'https://cdn/api-luka.png' && !!apres.luka?.alt,
     JSON.stringify(apres.luka));
  /* Mutant — la réparation posée même quand une image est déjà là — les
     cartes du répertoire passent à l'adresse de TseChannels, puis reviennent
     à chaque amorce : une image rechargée à chaque passe. */
  ok('…et une carte qui a déjà son avatar le garde : aucune image ne change de source',
     apres.gros1?.src === 'https://cdn/rep-gros1.png'
     && ['gros1', 'gros2', 'gpk', 'shachlos'].every((l) => de(l).length === 0)
     && de('luka').length === 1,
     JSON.stringify({ gros1: apres.gros1?.src, changements: changements.slice(0, 8) }));
  /* Mutant — la garde « carte fabriquée » retirée — la carte de Twitch reçoit
     une source que Twitch ne lui a pas donnée. */
  ok('…et la carte de Twitch, elle, n\'est jamais touchée',
     apres.modele?.synth === false && apres.modele?.src === null,
     JSON.stringify(apres.modele));
  await page.close();
});

/* ═════════ LA BARRE ENTIÈRE EN TOP CHAÎNES, ET « CHAÎNES LIVE » ═════════════
   DEUX SIGNALEMENTS (4.24.0.30), captures à l'appui :
     — EN TOP CHAÎNES, « Regarder les 5 » | « Tout le co-stream · 6 », et la
       sixième carte juste au-dessus, au même compteur, sans barre. « Ce n'est
       pas possible : on devrait avoir toutes les cartes des co-streams. »
       La place du classement lisait l'INDEX de session (ce que n'importe quel
       membre en dit), la barre la seule réponse de la carte : une chaîne que
       sa propre réponse ne dit pas en session — ici l'hôte, que le décor ne
       sert pas pour lui-même — était dans la place et hors de la barre ;
     — DANS « CHAÎNES LIVE », deux membres voisins d'un même co-stream avec
       chacun sa pastille : la logique de la liste suivie doit s'y appliquer.
   DEPUIS LA 4.24.0.33, plus de pastille : une chaîne seule de son co-stream
   dans sa section a SA barre, à la couleur de sa session, et son nœud au
   milieu — dans la liste suivie comme dans « Chaînes live ».
   LE DÉCOR :
     — suivies : « solo » ; « tete », « ami », « amie », d'une même session
       dont « tete » est l'hôte, SANS réponse à son nom ; dans la session aussi
       « loin » (qu'on ne suit pas, qui diffuse) et « muet » (invité sans
       stream) ;
     — « Chaînes live » : « loin » et « loin2 » d'abord — même session que la
       barre suivie, juste sous elle, de l'autre côté de l'en-tête —, puis « rouge1 »
       et « rouge2 », d'une session dont « rouge3 » diffuse sans carte,
       « rouge4 » n'a pas de stream, et dont l'hôte « rouge0 » — que Twitch ne
       nomme pas parmi ses invités, `enLigne` inconnu — est une chaîne suivie
       HORS LIGNE ; puis « seul1 », dont un camarade, « seulf », est une
       chaîne suivie, et l'autre, « seul2 », diffuse sans carte. */
scenario('195. La barre entière en Top Chaînes, et le co-stream dans « Chaînes live »', async () => {
  const { page, ratees } = await pageVariante([
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
  ], null, '/directory');
  ok('la variante porte le réveil, la fraîcheur et le relevé de production',
     ratees.length === 0, JSON.stringify(ratees));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route('https://player.twitch.tv/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' }));
  await page.route('https://www.twitch.tv/embed/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }));
  await page.addStyleTag({ content: '#side-nav { width: 240px; overflow-x: hidden; } #tse-bulle { display: none !important; }' });
  await page.evaluate(() => {
    const il = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const c = (id, v, min) => ({ id, createdAt: il(min), viewers: v, game: 'Rust', tags: [] });
    window.__fx = {
      solo: c('9501', 9000, 100), tete: c('9511', 2000, 90), ami: c('9512', 1500, 80), amie: c('9513', 1400, 70),
      loin: c('9514', 100, 60), loin2: c('9517', 90, 61), rouge0: null, seulf: c('9533', 300, 25),
      rouge1: c('9521', 3000, 50), rouge2: c('9522', 2900, 40), rouge3: c('9523', 100, 30),
      seul1: c('9531', 800, 20), seul2: c('9532', 100, 10),
    };
    const m = (id, login, viewers, combined, sansStream) =>
      ({ id, login, viewers, combined, ...(sansStream ? { sansStream: true } : {}) });
    const G = [m('9511', 'tete', 2000, 5000), m('9512', 'ami', 1500, 5000), m('9513', 'amie', 1400, 5000),
               m('9514', 'loin', 100, 5000), m('9517', 'loin2', 90, 5000), m('9515', 'muet', 0, null, true)];
    const R = [m('9521', 'rouge1', 3000, 6000), m('9522', 'rouge2', 2900, 6000), m('9523', 'rouge3', 100, 6000),
               m('9524', 'rouge4', 0, null, true)];
    // Un combiné de 7 k : « seulf » se range AU-DESSUS de la barre suivie, qui
    // finit donc la liste — juste au-dessus de « Chaînes live ».
    const Sx = [m('9531', 'seul1', 800, 7000), m('9533', 'seulf', 300, 7000), m('9532', 'seul2', 100, 7000)];
    window.__gs = {};
    // « tete », l'hôte, n'a PAS d'entrée à son nom : sa propre réponse ne dit pas la session.
    for (const id of ['9512', '9513', '9514', '9517']) window.__gs[id] = { hostId: '9511', hostLogin: 'tete', guests: G };
    // L'hôte « rouge0 » n'est pas parmi les invités : son `enLigne` reste inconnu.
    for (const id of ['9521', '9522']) window.__gs[id] = { hostId: '9520', hostLogin: 'rouge0', guests: R };
    for (const id of ['9531', '9533']) window.__gs[id] = { hostId: '9531', hostLogin: 'seul1', guests: Sx };
    for (const [l, v] of [['solo', '9 k'], ['tete', '5 k'], ['ami', '5 k'], ['amie', '5 k'], ['seulf', '7 k']]) {
      window.__addCard(l, 'Rust', v);
    }
    window.__addCard('rouge0', 'Rust', '', false);
    for (const [l, v] of [['loin', '5 k'], ['loin2', '5 k'], ['rouge1', '6 k'], ['rouge2', '6 k'], ['seul1', '7 k']]) {
      window.__addReco(l, 'Rust', v);
    }
  });
  const live = '.side-nav-section[aria-label="Chaînes live"]';
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && document.querySelectorAll('#tse-noeuds .tse-noeud').length === 2
    && document.querySelectorAll('.side-nav-section[aria-label="Chaînes live"] .tse-noeud').length === 3, 20_000);
  await wait(page, 400);

  const lire = () => page.evaluate((live) => {
    const sec = document.querySelector(live);
    const carte = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    const etat = (l) => {
      const c = carte(l);
      const b = c?.querySelector('.tse-collab-badge');
      return c ? { barre: c.classList.contains('tse-costream'), cle: c.dataset.tseCostreamKey ?? null,
                   jointe: c.classList.contains('tse-costream-join-top') || c.classList.contains('tse-costream-join-bottom'),
                   couleur: c.style.getPropertyValue('--tse-costream-color') || null,
                   pastille: b ? b.textContent : null, pastilleVue: !!b && b.getClientRects().length > 0 } : null;
    };
    const noeud = (n) => {
      if (!n) return null;
      const r = n.getBoundingClientRect();
      // Les deux textes de la pilule (4.24.0.34) : celui de la barre, celui de tout le co-stream.
      const txt = (sel) => n.querySelector(sel)?.textContent ?? null;
      const bulle = n.nextElementSibling?.classList.contains('tse-noeud__bulle') ? n.nextElementSibling : null;
      return { barre: n.dataset.tseNoeud, tous: n.dataset.tseTous ?? null, presse: n.getAttribute('aria-pressed'),
               calque: n.parentElement?.id || n.parentElement?.className, x: r.left + 4.5, y: r.top + r.height / 2,
               suivis: txt('.tse-noeud__etiquette--barre'), toutTexte: txt('.tse-noeud__etiquette--tous'),
               visages: bulle ? [...bulle.querySelectorAll('.tse-noeud__visage')].map((v) => v.dataset.tseLogin).join() : null,
               section: n.closest('.side-nav-section')?.getAttribute('aria-label') };
    };
    /* Les curseurs des cartes seules (4.24.0.33) : sur la barre de leur
       carte — au milieu, au bord gauche —, à sa couleur. */
    const seules = (racine) => [...racine.querySelectorAll('.tse-noeud')].filter((p) => {
      const l = p.dataset.tseNoeud.split(' ')[0];
      return ['seulf', 'seul1'].includes(l);
    }).map((p) => {
      const r = p.getBoundingClientRect();
      const c = carte(p.dataset.tseNoeud.split(' ')[0]);
      const rc = c ? c.getBoundingClientRect() : null;
      return { membres: p.dataset.tseNoeud, vue: r.width > 0, x: r.left + 4.5, y: r.top + r.height / 2,
               milieu: rc ? Math.round(((r.top + r.bottom) / 2 - (rc.top + rc.bottom) / 2) * 10) / 10 : null,
               gauche: rc ? Math.round((r.left - rc.left) * 10) / 10 : null,
               fond: getComputedStyle(p).backgroundColor,
               barre: c ? getComputedStyle(c, '::before').backgroundColor : null,
               section: p.closest('.side-nav-section')?.getAttribute('aria-label') };
    });
    const parMembre = (racine, l) => [...(racine?.querySelectorAll('.tse-noeud') || [])]
      .find((n) => n.dataset.tseNoeud.split(' ').includes(l) && !['seulf', 'seul1'].includes(n.dataset.tseNoeud.split(' ')[0]));
    const r = window.tse.panneau.rapport();
    return {
      suivie: noeud(parMembre(document.getElementById('tse-noeuds'), 'ami')),
      live: noeud(parMembre(sec, 'rouge1')),
      liveLoin: noeud(parMembre(sec, 'loin')),
      seulesLive: sec ? seules(sec) : [], seulesSuivies: seules(document.getElementById('tse-noeuds') || document.body),
      calques: [...document.querySelectorAll('.tse-noeuds')].map((c) => [c.id || '-', c.parentElement?.getAttribute('aria-label')]),
      cartes: Object.fromEntries(['solo', 'tete', 'ami', 'amie', 'seulf', 'loin', 'loin2', 'rouge1', 'rouge2', 'seul1'].map((l) => [l, etat(l)])),
      jointures: Object.fromEntries(['amie', 'loin'].map((l) => {
        const c = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
        return [l, c ? [c.classList.contains('tse-costream-join-top'), c.classList.contains('tse-costream-join-bottom')] : null];
      })),
      liveVisible: !!sec && getComputedStyle(sec).display !== 'none',
      // La dernière carte AFFICHÉE de la liste suivie : la voisine, par-dessus l'en-tête, de la première de « Chaînes live ».
      derniereSuivie: [...(document.querySelector('.side-nav-section[aria-label="Chaînes suivies"]')?.querySelectorAll('.side-nav-card') || [])]
        .filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin).pop() ?? null,
      rattachees: r.coStream?.rattachees, recommandations: r.coStream?.recommandations,
      groupes: r.coStream?.groupes, noeuds: r.salle?.noeuds, seules: r.coStream?.seules,
    };
  }, live);
  const fl = (liste, premier) => liste.find((p) => p.membres.split(' ')[0] === premier);
  const salle = () => page.evaluate(() => ({
    ouverte: !!document.getElementById('tse-salle'),
    chaines: [...document.querySelectorAll('#tse-salle .tse-salle__tuile, #tse-salle .tse-salle__remplacant')]
      .map((t) => t.dataset.tseSalleChaine).join(),
  }));

  const e1 = await lire();
  /* L'HÔTE SANS RÉPONSE À SON NOM, RELIÉ PAR CE QUE SES CAMARADES DISENT :
     la barre des trois suivies, et sa pastille — une donnée, qui ne se voit
     plus — comptée sur l'index (cinq camarades, « muet » compris : elle dit
     avec combien de personnes). « tout » ajoute « loin » et « loin2 » — leurs
     visages dans la bulle —, pas « muet », sans stream. Mutants — la barre
     sur la seule réponse de la carte ; la pastille de l'hôte sur sa seule
     réponse. */
  ok('l\'hôte que sa propre réponse ne dit pas en session rejoint la barre de ses camarades ; « tout » sans l\'invité muet',
     e1.suivie?.barre?.split(' ').sort().join() === 'ami,amie,tete'
     && e1.suivie?.tous?.split(' ').slice(3).join() === 'loin,loin2'
     && e1.suivie?.suivis === 'Les 3 suivis' && e1.suivie?.toutTexte === 'Tous les 5' && e1.suivie?.visages === 'loin,loin2'
     && e1.cartes.tete?.barre && e1.cartes.tete?.cle === 'gs:9511' && e1.cartes.tete?.pastille === '5' && !e1.cartes.tete?.pastilleVue
     && e1.rattachees?.horsSession >= 1 && e1.rattachees?.total >= 1,
     JSON.stringify({ suivie: e1.suivie, tete: e1.cartes.tete, rattachees: e1.rattachees }));
  /* « CHAÎNES LIVE », LA MÊME LOGIQUE : la barre des deux voisines, son
     curseur dans un calque à elle (et non celui de la liste suivie), sa
     pilule « Regarder les 2 » — elles ne sont pas « suivies » —, « Tous les
     3 » soudée au visage de « rouge3 » : sans « rouge4 », sans stream, et sans
     l'hôte « rouge0 », dont on ne sait pas s'il diffuse mais dont la carte
     est hors ligne ; leurs pastilles invisibles, toujours dans la carte ;
     « seul1 », seule de sa session, sa barre et son curseur au milieu.
     Mutants — les sections de recommandation ignorées ; un seul calque ;
     « Les 2 suivis » ; leurs cartes seules oubliées ; l'hôte hors ligne
     compté. */
  ok('« Chaînes live » : la barre des deux voisines, son curseur dans son calque, « Regarder les 2 » | « Tous les 3 » ; « seul1 », sa barre et son curseur',
     e1.live?.barre === 'rouge1 rouge2' && e1.live?.tous === 'rouge1 rouge2 rouge3'
     && e1.live?.section === 'Chaînes live' && e1.live?.calque === 'tse-noeuds'
     && e1.live?.suivis === 'Regarder les 2' && e1.live?.toutTexte === 'Tous les 3' && e1.live?.visages === 'rouge3'
     && e1.cartes.rouge1?.barre && e1.cartes.rouge1?.jointe && e1.cartes.rouge1?.cle === 'gs:9520'
     && e1.cartes.rouge1?.pastille === '4' && !e1.cartes.rouge1?.pastilleVue && !e1.cartes.rouge2?.pastilleVue
     && fl(e1.seulesLive, 'seul1')?.membres === 'seul1 seulf seul2' && fl(e1.seulesLive, 'seul1')?.vue
     && Math.abs(fl(e1.seulesLive, 'seul1')?.milieu) <= 1 && Math.abs(fl(e1.seulesLive, 'seul1')?.gauche) <= 0.5
     && fl(e1.seulesLive, 'seul1')?.fond === fl(e1.seulesLive, 'seul1')?.barre
     && JSON.stringify(e1.calques) === JSON.stringify([['tse-noeuds', 'Chaînes suivies'], ['-', 'Chaînes live']])
     && e1.noeuds?.calques === 2 && e1.recommandations?.groupes === 2 && e1.recommandations?.seules === 1,
     JSON.stringify({ live: e1.live, rouge1: e1.cartes.rouge1, seules: e1.seulesLive, calques: e1.calques, rec: e1.recommandations }));
  /* DEUX SECTIONS NE SE RELIENT PAS. « loin » et « loin2 », de la même
     session que la barre suivie, ouvrent « Chaînes live » juste sous elle, de
     l'autre côté de l'en-tête : deux barres, une par section, à la MÊME
     couleur (la session), et rien qui passe d'une liste à l'autre — « amie »,
     au bas de la sienne, ne se prolonge pas vers « loin ». « seulf », suivie,
     seule de sa session dans la liste suivie, et « seul1 », seule dans
     « Chaînes live » : chacune SA barre, à la couleur de leur session — la
     même —, sans clé de groupe, et son nœud. Mutants — la jointure
     par-dessus l'en-tête ; un groupe formé à cheval sur deux sections (qui
     donnerait une clé à « seulf » et « seul1 ») ; la couleur de la carte
     seule prise hors de sa session. */
  ok('deux sections ne se relient pas : une barre par section, à la couleur de la session ; chacune des deux seules, sa barre et son nœud',
     e1.liveLoin?.barre === 'loin loin2' && e1.liveLoin?.section === 'Chaînes live'
     && e1.liveLoin?.suivis === 'Regarder les 2' && e1.liveLoin?.tous?.split(' ').slice(2).join() === 'tete,ami,amie'
     && e1.cartes.loin?.barre && e1.cartes.loin?.couleur === e1.cartes.amie?.couleur
     && e1.derniereSuivie === 'amie' && e1.jointures.amie?.[1] === false && e1.jointures.loin?.[0] === false
     && e1.cartes.seulf?.barre && e1.cartes.seul1?.barre && e1.cartes.seulf?.cle === null && e1.cartes.seul1?.cle === null
     && !e1.cartes.seulf?.jointe && !e1.cartes.seul1?.jointe
     && !!e1.cartes.seulf?.couleur && e1.cartes.seulf.couleur === e1.cartes.seul1?.couleur
     && e1.cartes.seulf.couleur !== e1.cartes.amie?.couleur && e1.cartes.seulf.couleur !== e1.cartes.rouge1?.couleur
     && fl(e1.seulesSuivies, 'seulf')?.membres === 'seulf seul1 seul2'
     && Math.abs(fl(e1.seulesSuivies, 'seulf')?.milieu) <= 1 && Math.abs(fl(e1.seulesSuivies, 'seulf')?.gauche) <= 0.5
     && e1.seules === 1
     && e1.cartes.amie?.couleur && e1.cartes.rouge1?.couleur && e1.cartes.amie.couleur !== e1.cartes.rouge1.couleur,
     JSON.stringify({ liveLoin: e1.liveLoin, loin: e1.cartes.loin, amie: e1.cartes.amie, jointures: e1.jointures,
                      seulf: e1.cartes.seulf, seul1: e1.cartes.seul1, seulesSuivies: e1.seulesSuivies, seules: e1.seules }));

  /* L'APERÇU D'UNE CARTE DE « CHAÎNES LIVE » : le bleu (« de cette liste »)
     nomme « loin2 », sa voisine de barre ; le violet, ceux qui diffusent
     ailleurs — les trois suivies. Mutant — les camarades lus dans la liste
     suivie : « tete », « ami », « amie » au bleu, puisqu'ils portent la même
     clé de session. */
  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="loin"]')
    ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })));
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--costream'), 6000);
  await wait(page, 400);
  const apercu = await page.evaluate(() => {
    const t = (sel) => document.querySelector(sel)?.textContent?.trim() || null;
    return { bleu: t('.tse-preview__badge--costream'), violet: t('.tse-preview__badge--squad') };
  });
  await page.mouse.move(900, 700);
  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="loin"]')
    ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })));
  await wait(page, 400);
  ok('l\'aperçu d\'une carte de « Chaînes live » : le bleu nomme sa voisine de barre, le violet les suivies',
     /loin2/i.test(apercu.bleu || '') && !/tete|ami/i.test(apercu.bleu || '')
     && /tete/i.test(apercu.violet || '') && /amie/i.test(apercu.violet || ''),
     JSON.stringify(apercu));

  // La salle depuis « Chaînes live », le nœud de la barre puis celui de la carte seule.
  if (e1.live) await page.mouse.click(e1.live.x, e1.live.y);
  await wait(page, 400);
  const o1 = await salle();
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 300);
  const s1 = fl(e1.seulesLive, 'seul1');
  if (s1) await page.mouse.click(s1.x, s1.y);
  await wait(page, 400);
  const o2 = await salle();
  await page.evaluate(() => window.tse.salle.fermer());
  await page.mouse.move(900, 700);
  await wait(page, 300);
  // Mutant — le calque de la section suivie seul : le nœud de « Chaînes live » placé ailleurs que sur sa barre.
  ok('depuis « Chaînes live », le nœud de la barre ouvre ses deux voisines, celui de « seul1 » elle et ses camarades',
     o1.ouverte && o1.chaines === 'rouge1,rouge2' && o2.ouverte && o2.chaines === 'seul1,seulf,seul2',
     JSON.stringify({ o1, o2 }));

  // ── Un filtre de catégorie masque « Chaînes live » : rien n'y reste ───────
  await page.evaluate(() => ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })([...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
    .find((x) => x.dataset.value === 'Rust')));
  await attendre(page, () => getComputedStyle(document.querySelector('.side-nav-section[aria-label="Chaînes live"]')).display === 'none', 6000);
  await wait(page, 600);
  const f1 = await lire();
  await page.evaluate(() => ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })(document.querySelector('#tse-cat-dd .tse-dd-opt[data-value=""]')));
  await wait(page, 600);
  /* Mutant — les sections masquées parcourues : des nœuds et des barres
     seules posés pour des cartes qu'on ne voit pas. */
  ok('un filtre masque « Chaînes live » : aucun nœud n\'y reste, la liste suivie garde les siens',
     !f1.liveVisible && !f1.live && f1.seulesLive.length === 0 && f1.suivie?.barre?.split(' ').length === 3
     && f1.recommandations?.cartes === 0 && f1.recommandations?.seules === 0,
     JSON.stringify({ live: f1.live, seules: f1.seulesLive, suivie: f1.suivie, rec: f1.recommandations }));

  // ── Top Chaînes : la place entière, la barre entière, pas de « tout » ─────
  await page.evaluate(() => {
    /* La carte hors ligne de « rouge0 » quitte la liste, comme Twitch finit
       par retirer ses cartes « Déconnecté(e) » : Top Chaînes complète sa place
       avec une carte à lui, qui se découvre hors ligne. */
    document.querySelector('.side-nav-card[data-tse-login="rouge0"]')?.remove();
    const v = (login, viewers) => ({ login, viewers });
    window.__cats = [{ name: 'Rust', viewers: 100000, streams: [
      v('solo', 9000), v('rouge1', 6000), v('rouge2', 6000), v('ami', 5000), v('amie', 5000), v('loin', 5000),
      v('loin2', 5000), v('seul1', 7000)] }];
    window.tse.global.on();
  });
  await attendre(page, () => document.body.classList.contains('tse-global-ready')
    && [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].some((c) => c.dataset.tseLogin === 'tete')
    && !!document.querySelector('#tse-noeuds .tse-noeud'), 20_000);
  await wait(page, 1200);
  const g1 = await page.evaluate(() => {
    const top = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .filter((c) => getComputedStyle(c).display !== 'none');
    const noeuds = [...document.querySelectorAll('.tse-noeud')].map((n) => ({ barre: n.dataset.tseNoeud, tous: n.dataset.tseTous ?? null }));
    const r = window.tse.panneau.rapport();
    return { ordre: top.map((c) => c.dataset.tseLogin), barres: top.filter((c) => c.classList.contains('tse-costream')).map((c) => c.dataset.tseLogin),
             noeuds, choix: document.querySelectorAll('.tse-noeud__bulle').length,
             // Une barre sans clé de groupe : celle d'une carte seule — jamais en Top Chaînes.
             seules: top.filter((c) => c.classList.contains('tse-costream') && !c.dataset.tseCostreamKey).map((c) => c.dataset.tseLogin),
             incomplet: r.salle?.noeuds?.classementIncomplet, rattachees: r.coStream?.rattachees };
  });
  await page.evaluate(() => window.tse.global.off());
  /* LE SIGNALEMENT, REJOUÉ : la place de la session — l'hôte « tete », que
     le répertoire du décor ne rend même pas, complété — et la barre qui la
     relie ENTIÈRE ; aucun choix « tout » en Top Chaînes ; aucun membre qui
     diffuse ne manque à une barre du classement. Mutants — la barre sur la
     seule réponse de la carte (« tete » hors barre, et tout le co-stream
     offert en plus — exactement la capture) ; « tout » offert au
     classement. */
  const placeT = g1.noeuds.find((n) => n.barre.split(' ').includes('ami'));
  ok('Top Chaînes : la place de l\'hôte sans réponse propre, reliée entière par sa barre — pas de « Tout le co-stream »',
     ['tete', 'ami', 'amie', 'loin'].every((l) => g1.barres.includes(l))
     && placeT?.barre.split(' ').sort().join() === 'ami,amie,loin,loin2,tete' && placeT?.tous === null
     && g1.choix === 0 && g1.seules.length === 0 && g1.incomplet === 0 && g1.rattachees?.horsSession >= 1
     && !g1.ordre.includes('rouge0'),
     JSON.stringify(g1));
  await page.close();

  /* LE TRI « CO-STREAM » NE COMPTE QUE LA LISTE SUIVIE : il range les
     cartes suivies, et une liste suivie sans co-stream le dit — même quand
     « Chaînes live » en montre un. Mutant — les groupes de toutes les
     sections comptés. */
  const p2 = await fresh();
  await p2.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Rust', tags: [] });
    window.__fx = { solo: c('9601', 900), r1: c('9611', 600), r2: c('9612', 500) };
    const R = [{ id: '9611', login: 'r1', viewers: 600, combined: 1100 }, { id: '9612', login: 'r2', viewers: 500, combined: 1100 }];
    window.__gs = { 9611: { hostId: '9611', hostLogin: 'r1', guests: R }, 9612: { hostId: '9611', hostLogin: 'r1', guests: R } };
    window.__addCard('solo', 'Rust', '900');
    window.__addReco('r1', 'Rust', '1,1 k');
    window.__addReco('r2', 'Rust', '1,1 k');
  });
  await attendre(p2, () => document.querySelectorAll('#reco .side-nav-card.tse-costream').length === 2, 12_000);
  await wait(p2, 400);
  const tri = await p2.evaluate(() => ({
    bouton: document.querySelector('#tse-sort-row [data-tse-sort-mode="costream"]')?.disabled ?? null,
    noeud: !!document.querySelector('.side-nav-section[aria-label="Chaînes live"] .tse-noeud') }));
  await p2.close();
  ok('le tri « co-stream » reste indisponible quand seule « Chaînes live » en montre un',
     tri.bouton === true && tri.noeud === true, JSON.stringify(tri));
});

/* ═════════ 202. Une catégorie se désigne par son identifiant ═════════
   SIGNALÉ, CAPTURE À L'APPUI : en Top Chaînes, une chaîne à 11 630
   spectateurs — « SILENT HILL 2 », le remake — absente d'un top trente qui
   descendait jusqu'à 5 600. Sa catégorie pesait deux fois le seuil : la
   descente la visitait. Mais elle la demandait par son NOM, et Twitch connaît
   un second jeu qui ne diffère que par la casse, celui de 2001. Si le serveur
   résout le nom sans la casse, la réponse décrit l'autre jeu — et la récolte
   la prenait pour la catégorie demandée : ses streams, et son total.

   CE QUE FAIT TWITCH D'UN TEL NOM NE SE VOIT PAS D'ICI : le décor joue le
   pire cas (`__nomsSansCasse`), où le premier jeu dont le nom coïncide sans
   la casse répond.

   CE QUI SE MESURE :
     a) résolution exacte : la vedette au classement, les catégories
        demandées par identifiant, rien d'écarté, le classement complet ;
     b) le pire cas : par identifiant, la vedette y est quand même ;
     c) le pire cas, et la forme par identifiant refusée par le schéma : la
        récolte retombe sur le nom, reconnaît que la réponse parle d'un autre
        jeu, l'écarte et le compte — ni ses streams, ni son total ne passent
        pour ceux du remake, et le classement ne se dit plus complet ;
     d) la forme refusée, sans homonyme : le nom suffit, rien n'est perdu ;
     e) le pire cas, la catégorie choisie au menu : sa vedette en tête, et
        les comptes de langues de l'autre jeu ne passent pas pour les siens.
   Mutants — la catégorie par son nom ; le jeu répondu jamais vérifié ; la
   complétude sans les catégories non lues ; la portée par son nom ; le
   comptage des langues sans vérification ; le repli jamais pris. */
scenario('202. Top Chaînes — une catégorie se désigne par son identifiant : l\'homonyme à la casse près ne cache plus sa vedette', async () => {
  const decor = (page, { sansCasse = false, refusId = false } = {}) => page.evaluate(({ sansCasse, refusId }) => {
    window.__nomsSansCasse = sansCasse;
    window.__refusIdJeu = refusId;
    const cats = [];
    for (let i = 0; i < 10; i++) cats.push({ name: 'c' + i, viewers: 50_000 - i, streams: [] });
    for (let k = 0; k < 40; k++) {
      cats[k % 10].streams.push({ login: 's' + String(k).padStart(2, '0'), viewers: 4000 - k * 100 });
    }
    // Le jeu de 2001, PREMIER dans le décor : c'est lui qu'un nom résolu sans la casse rend.
    cats.push({ name: 'Silent Hill 2', viewers: 120,
                streams: [{ login: 'ancien', viewers: 120, tags: ['Deutsch'] }] });
    // Le remake, et sa vedette, qui pèse deux fois le seuil.
    cats.push({ name: 'SILENT HILL 2', viewers: 13_000,
                streams: [{ login: 'vedette', viewers: 11_630, tags: ['English'] },
                          { login: 'suivant', viewers: 1_370, tags: ['English'] }] });
    window.__cats = cats;
  }, { sansCasse, refusId });
  const lire = (page) => page.evaluate(() => {
    const r = window.tse.global.report();
    return {
      top: window.tse.global.top(30).map((x) => x.login),
      remake: window.tse.global.cats(20).find((c) => c.canonique === 'SILENT HILL 2')?.viewers ?? null,
      par: r.categoriesPar, homonymes: r.homonymes, sansJeu: r.sansJeu, nonLues: r.nonLues, complete: r.complete,
      parId: window.__calls.reduce((n, c) => n + (c.parId || 0), 0),
    };
  });
  const passe = async (opts) => {
    const page = await fresh();
    await decor(page, opts);
    await page.evaluate(() => window.tse.global.on());
    const r = await lire(page);
    await page.close();
    return r;
  };

  const a = await passe({});
  ok('a) résolution exacte : la vedette en tête, les catégories demandées par identifiant, rien d\'écarté, le classement complet',
     a.top[0] === 'vedette' && a.par === 'id' && a.parId > 0 && a.homonymes === 0 && a.sansJeu === 0
     && a.nonLues === 0 && a.complete === true, JSON.stringify(a));

  /* LE PIRE CAS. Mutant — la catégorie par son nom : le remake se résout en
     jeu de 2001, et la vedette n'est nulle part. */
  const b = await passe({ sansCasse: true });
  ok('b) le nom résolu sans la casse : par identifiant, la vedette y est quand même, au total du remake',
     b.top[0] === 'vedette' && !b.top.includes('ancien') && b.remake === 13_000 && b.homonymes === 0 && b.complete === true,
     JSON.stringify(b));

  /* LE PIRE CAS, ET LA FORME PAR IDENTIFIANT REFUSÉE. Mutants — le jeu
     répondu jamais vérifié (le total du remake devient 120, la chaîne de
     2001 entre au classement) ; la complétude sans les catégories non lues. */
  const c = await passe({ sansCasse: true, refusId: true });
  ok('c) la forme refusée et l\'homonyme : la récolte retombe sur le nom, écarte la réponse d\'un autre jeu, la compte, et ne se dit plus complète',
     c.par === 'nom' && c.homonymes >= 1 && c.nonLues === 1 && c.complete === false
     && !c.top.includes('ancien') && !c.top.includes('vedette') && c.remake === 13_000, JSON.stringify(c));

  /* LA FORME REFUSÉE SANS HOMONYME. Mutant — le repli jamais pris : plus
     aucune catégorie n'est lue. */
  const d = await passe({ refusId: true });
  ok('d) la forme par identifiant refusée, les noms exacts : le repli sur le nom suffit, rien n\'est perdu',
     d.par === 'nom' && d.top[0] === 'vedette' && d.homonymes === 0 && d.complete === true, JSON.stringify(d));

  // ── e) le pire cas, la catégorie choisie au menu ────────────────────────
  {
    const page = await fresh();
    await decor(page, { sansCasse: true });
    await page.evaluate(() => window.tse.global.on());
    await wait(page, 800);
    await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await attendre(page, () => !!document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="SILENT HILL 2"]'), 8000);
    const avant = await page.evaluate(() => window.tse.global.report().homonymes);
    await page.evaluate(() => ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })(document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="SILENT HILL 2"]')));
    await attendre(page, () => (window.tse.global.report().scope || '').startsWith('SILENT HILL 2')
      && window.tse.global.top(30).length > 0, 8000);
    await wait(page, 1500);
    const e = await page.evaluate(() => {
      const r = window.tse.global.report();
      return { top: window.tse.global.top(30).map((x) => x.login), homonymes: r.homonymes,
               langues: [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
                 .map((o) => `${o.dataset.value || '∅'}:${o.querySelector('.tse-dd-n')?.textContent.trim() || ''}`).join(' ') };
    });
    /* Mutants — la portée par son nom (« ancien » en tête) ; le comptage des
       langues sans vérification (l'allemand de 2001 compté pour le remake). */
    ok('e) la catégorie choisie au menu : sa vedette en tête ; les langues de l\'autre jeu ne passent pas pour les siennes',
       e.top[0] === 'vedette' && !e.top.includes('ancien') && !/Deutsch:\s*120/.test(e.langues)
       && e.homonymes > avant, JSON.stringify({ ...e, avant }));
    await page.close();
  }
});

/* ═════════ 203. La langue choisie tient ═════════
   SIGNALÉ, RAPPORT À L'APPUI : en passant d'une langue à l'autre dans Top
   Chaînes, arrivé au suédois, des cartes qui ne sont pas suédoises, puis en
   quelques secondes le classement mondial — le suédois sorti du menu ; au
   rapport, `mesures.connues 800` et la langue vide. Rejoué sur la 4.24.0.40 :
   sept langues visitées, puis le suédois — sa mesure portait le registre à
   son plafond et en chassait les trente et une mesures du monde, qui font la
   liste du menu langue ; la sélection, validée contre ce menu, retombait sur
   « toutes les langues ». Le second chemin, trouvé en cherchant le premier :
   une langue choisie dans la liste suivie, Top Chaînes ouvert avant que les
   mesures n'arrivent — défaite au premier balayage.
   CE QUI SE MESURE :
     a) la prémisse : huit langues visitées, le plafond mord à la neuvième ;
     b) le suédois, neuvième, tient : choisi à chaque relevé trois secondes
        durant, et les cartes, une fois le voile levé, toutes suédoises ;
     c) le menu le garde, choisi, et garde les langues que seul le monde
        connaît — ni visitées ni au pool ;
     d) une mesure évincée se refait : revenu au français, le premier visité,
        ses chiffres du menu catégorie reviennent sans attendre cinq minutes ;
     e) le second chemin : la langue tient, et le menu la montre choisie
        avant même que les mesures n'arrivent ; ses cartes viennent ensuite ;
     f) une langue choisie juste avant que le voile de la précédente ne se
        lève (4.33.0.30) : il reste jusqu'à ses cartes. C'est b) qui l'a
        trouvé, une fois de loin en loin : le suédois cliqué dans les
        dernières millisecondes du voile de l'italien, qui se levait quand
        même sur ce que le clic venait de rendre caduc.
   Mutants — la sélection validée contre ce que le menu connaît ; la langue
   choisie hors du menu ; le monde dans le registre commun ; l'horloge d'une
   mesure évincée gardée ; la demande de voile ignorée pendant un cycle, sans
   annuler la levée qu'il comptait. */
scenario('203. Top Chaînes — la langue choisie tient : ni le plafond des mesures, ni un menu en retard ne la défont', async () => {
  // Clique la langue si le menu la propose ; rend false sinon, sans lever : l'assertion le dira.
  const choisirLangue = (page, v) => page.evaluate((x) => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].find((o) => (o.dataset.value || '') === x);
    if (!opt) return false;
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, v);
  const menu = (page) => page.evaluate(() => {
    const opts = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')];
    return { offertes: opts.map((o) => o.dataset.value).filter(Boolean),
             choisie: opts.find((o) => o.selected)?.dataset.value || '' };
  });
  const cartes = (page) => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].map((c) => c.dataset.tseLogin));

  // ── a) à d) : le parcours du rapport ────────────────────────────────────
  {
    const VISITES = ['Français', 'Deutsch', 'Čeština', 'Español', 'Nederlands', 'Polski', 'Português', 'Italiano'];
    const page = await fresh();
    await page.evaluate((visites) => {
      const h = new Date(Date.now() - 30 * 60_000).toISOString();
      window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: [] } };
      window.__addCard('suivi1', 'Just Chatting', '400');
      window.__codesEnPlus = { NL: 'Nederlands', PL: 'Polski', PT: 'Português', IT: 'Italiano', SV: 'Svenska' };
      /* Cent catégories : la mesure d'une langue en prend cent places. Les dix
         premières portent trente chaînes anglaises — tout le pool mondial —,
         et chaque autre langue quatre chaînes plus bas, hors de ce pool. */
      const cats = [];
      for (let i = 0; i < 100; i++) {
        const streams = [];
        if (i < 10) for (let k = 0; k < 30; k++) streams.push({ login: `en${i}_${k}`, viewers: 50_000 - i * 1000 - k, tags: ['English'] });
        cats.push({ name: 'c' + String(i).padStart(2, '0'), viewers: i < 10 ? 2_000_000 - i * 10_000 : 20_000 - i, streams });
      }
      // Les langues visitées, le suédois, et deux que seul le monde connaîtra.
      [...visites, 'Svenska', 'Dansk', 'Norsk'].forEach((tag, j) => {
        for (let k = 0; k < 4; k++) cats[10 + j * 4 + k].streams.push({ login: `l${j}_${k}`, viewers: 900 - k * 10, tags: [tag] });
      });
      window.__cats = cats;
    }, VISITES);
    await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await attendre(page, () => window.tse.global.report().mesures.monde === 31, 15_000);
    const visitees = [];
    const proposee = (x) => [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].some((o) => o.dataset.value === x);
    for (const [i, L] of VISITES.entries()) {
      await attendre(page, proposee, 8000, L);
      visitees.push(await choisirLangue(page, L));
      await attendre(page, (x) => window.tse.global.report().worldLang === x, 20_000, L);
      await attendre(page, (n) => window.tse.global.report().mesures.connues >= n, 15_000, 100 * (i + 1));
    }
    const avant = await page.evaluate(() => window.tse.global.report().mesures);
    await attendre(page, proposee, 3000, 'Svenska');
    const menuAvant = await menu(page);
    /* LE VOILE DE L'ITALIEN D'ABORD LEVÉ : le délai maximal du banc, 1,2 s
       comptées depuis son début, pouvait tomber entre le clic et les cartes.
       Le clic donné sous le voile, c'est f) qui le joue. */
    await attendre(page, () => !document.body.classList.contains('tse-loading'), 5000);
    const suedois = await choisirLangue(page, 'Svenska');
    const releves = [];
    for (let i = 0; i < 30; i++) {
      releves.push(await page.evaluate(() => ({
        langue: window.tse.global.report().language,
        voile: document.body.classList.contains('tse-loading'),
        cartes: [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].map((c) => c.dataset.tseLogin),
      })));
      await wait(page, 100);
    }
    const apres = await page.evaluate(() => window.tse.global.report().mesures);
    /* LA PRÉMISSE. Sans elle, b et c passeraient sur un registre qui n'a rien
       chassé. Mutant — le monde dans le registre commun : à la huitième
       langue, il est chassé, et le suédois n'est plus au menu. */
    ok('a) huit langues visitées, huit cents mesures ; le suédois au menu, et le plafond mord à la neuvième',
       visitees.every(Boolean) && avant.connues === 800 && avant.monde === 31 && avant.evincees === 0
       && menuAvant.offertes.includes('Svenska') && suedois === true && apres.evincees >= 100 && apres.connues === 800,
       JSON.stringify({ visitees, avant, apres, menuAvant: menuAvant.offertes.length, suedois }));
    const leves = releves.filter((r) => !r.voile);
    ok('b) le suédois tient : choisi à chaque relevé, trois secondes durant ; à l\'écran, une fois le voile levé, rien que des chaînes suédoises',
       releves.every((r) => r.langue === 'Svenska') && leves.length > 0
       && leves.every((r) => r.cartes.length === 4 && r.cartes.every((l) => /^l8_/.test(l))),
       JSON.stringify({ langues: [...new Set(releves.map((r) => r.langue))], leves: leves.length, cartes: leves.at(-1)?.cartes }));
    const menuApres = await menu(page);
    ok('c) le menu garde le suédois, choisi, et les langues que seul le monde connaît',
       menuApres.choisie === 'Svenska' && ['Svenska', 'Dansk', 'Norsk'].every((l) => menuApres.offertes.includes(l)),
       JSON.stringify(menuApres));
    /* d) LE FRANÇAIS, PREMIER VISITÉ, a vu ses cent mesures chassées par le
       suédois. Mutant — l'horloge gardée : son relevé ne repart qu'au bout
       de cinq minutes, et le menu catégorie reste sans chiffres. */
    const k = await page.evaluate(() => window.__calls.length);
    await attendre(page, proposee, 8000, 'Français');
    await choisirLangue(page, 'Français');
    await attendre(page, () => window.tse.global.report().worldLang === 'Français', 20_000);
    await attendre(page, () => !!document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="c10"] .tse-dd-n'), 8000);
    const d = await page.evaluate((k0) => ({
      remesure: window.__calls.slice(k0).filter((c) => c.names.includes('TseCatLangCount'))
        .flatMap((c) => c.langs).filter((l) => l === 'FR').length,
      chiffre: document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="c10"] .tse-dd-n')?.textContent || null,
    }), k);
    ok('d) une mesure chassée se refait : revenu au français, son relevé repart, et ses chiffres reviennent au menu catégorie',
       d.remesure === 100 && !!d.chiffre, JSON.stringify(d));
    await page.close();
  }

  // ── e) le second chemin : une langue choisie dans la liste suivie ─────────
  {
    const page = await fresh();
    await page.evaluate(() => {
      const h = new Date(Date.now() - 30 * 60_000).toISOString();
      window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: ['Suomi'] },
                      suivi2: { id: 'id-suivi2', createdAt: h, viewers: 300, game: 'Just Chatting', tags: ['English'] } };
      window.__addCard('suivi1', 'Just Chatting', '400');
      window.__addCard('suivi2', 'Just Chatting', '300');
      window.__codesEnPlus = { FI: 'Suomi' };
      // Les mesures du monde arrivent tard, la descente aussi : le premier balayage de Top Chaînes ne sait rien.
      window.__retardOp = { TseTagCount: 2000 };
      window.__catDelay = 800;
      const cats = [];
      for (let i = 0; i < 12; i++) {
        const streams = [];
        for (let n = 0; n < 30; n++) streams.push({ login: `en${i}_${n}`, viewers: 50_000 - i * 1000 - n, tags: ['English'] });
        if (i >= 10) for (let n = 0; n < 3; n++) streams.push({ login: `fi${i}_${n}`, viewers: 700 - n, tags: ['Suomi'] });
        cats.push({ name: 'c' + i, viewers: 2_000_000 - i * 10_000, streams });
      }
      window.__cats = cats;
    });
    await attendre(page, () => !!document.querySelector('#tse-lang-dd .tse-dd-opt[data-value="Suomi"]'), 10_000);
    const suivie = await choisirLangue(page, 'Suomi');
    await wait(page, 400);
    await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await wait(page, 400);
    const tot = await page.evaluate(() => ({ langue: window.tse.global.report().language,
                                             monde: window.tse.global.report().mesures.monde }));
    const menuTot = await menu(page);
    await attendre(page, () => window.tse.global.top(30).length > 0, 10_000);
    await wait(page, 300);
    const fin = { langue: await page.evaluate(() => window.tse.global.report().language), cartes: await cartes(page) };
    /* Mutants — la sélection validée contre ce que le menu connaît (défaite
       au premier balayage) ; la langue choisie hors du menu (le menu ne la
       montre pas avant que les mesures n'arrivent). */
    ok('e) une langue choisie dans la liste suivie, Top Chaînes ouvert avant les mesures : elle tient, le menu la montre choisie, puis ses chaînes viennent',
       suivie === true && tot.monde === 0 && tot.langue === 'Suomi' && menuTot.choisie === 'Suomi'
       && fin.langue === 'Suomi' && fin.cartes.length === 6 && fin.cartes.every((l) => /^fi/.test(l)),
       JSON.stringify({ suivie, tot, menuTot, fin }));
    await page.close();
  }

  // ── f) la seconde langue, cliquée juste avant que le voile de la première ne se lève ──
  {
    const LANGUES = ['Italiano', 'Svenska', 'Polski', 'Dansk'];
    const page = await fresh();
    await page.evaluate((langues) => {
      const h = new Date(Date.now() - 30 * 60_000).toISOString();
      window.__fx = { suivi1: { id: 'id-suivi1', createdAt: h, viewers: 400, game: 'Just Chatting', tags: [] } };
      window.__addCard('suivi1', 'Just Chatting', '400');
      window.__codesEnPlus = { IT: 'Italiano', SV: 'Svenska', PL: 'Polski', DA: 'Dansk' };
      const cats = [];
      for (let i = 0; i < 30; i++) {
        const streams = [];
        if (i < 10) for (let k = 0; k < 30; k++) streams.push({ login: `en${i}_${k}`, viewers: 50_000 - i * 1000 - k, tags: ['English'] });
        cats.push({ name: 'c' + String(i).padStart(2, '0'), viewers: i < 10 ? 2_000_000 - i * 10_000 : 20_000 - i, streams });
      }
      langues.forEach((tag, j) => {
        for (let k = 0; k < 4; k++) cats[10 + j * 4 + k].streams.push({ login: `f${j}_${k}`, viewers: 900 - k * 10, tags: [tag] });
      });
      window.__cats = cats;
    }, LANGUES);
    await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    const proposees = (l) => l.every((x) => [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].some((o) => o.dataset.value === x));
    await attendre(page, proposees, 15_000, LANGUES);
    const tours = [];
    for (const [j, L] of LANGUES.slice(1).entries()) {
      await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
      /* LE CLIC SE CALE SUR LA LEVÉE ELLE-MÊME, reconnue à ce qu'elle note au
         journal : on clique MARGE ms avant qu'elle ne parte — un clic met
         45 ms à faire son balayage. Chaque tour repart de l'italien : une
         langue déjà choisie ne relance rien. Le délai maximal retrouve ici
         ses quinze secondes : à 1,2 s, celui du banc levait le voile avant la
         stabilité, et parfois avant les cartes. Chaque image est relevée
         ensuite, jusqu'aux cartes de la langue cliquée. */
      tours.push(await page.evaluate(([premiere, seconde, attendu]) => new Promise((fini) => {
        const MARGE = 2;
        const poser = window.setTimeout, oter = window.clearTimeout;
        const voile = () => document.body.classList.contains('tse-loading');
        const choisir = (x) => {
          const o = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].find((y) => y.dataset.value === x);
          o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const a = { sousVoile: null, images: 0, decouvertes: 0, arrivees: false };
        let levee = 0, clic = 0;
        const rendre = () => { window.setTimeout = poser; window.clearTimeout = oter; window.__catDelay = 0; fini(a); };
        const secours = poser(rendre, 6000);
        const image = () => {
          const l = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].map((c) => c.dataset.tseLogin);
          const bonnes = l.length === 4 && l.every((x) => x.startsWith(attendu));
          a.images += 1;
          if (!voile() && !bonnes) a.decouvertes += 1;
          if (bonnes && !voile()) { a.arrivees = true; oter(secours); rendre(); return; }
          requestAnimationFrame(image);
        };
        window.setTimeout = (fn, ms, ...reste) => {
          if (/'levée', 'délai maximal'/.test(String(fn))) return poser(fn, 15_000, ...reste);
          const id = poser(fn, ms, ...reste);
          if (a.sousVoile === null && /'levée', 'stabilité'/.test(String(fn))) {
            levee = id; oter(clic);
            clic = poser(() => { a.sousVoile = voile(); window.__catDelay = 40; choisir(seconde); image(); }, ms - MARGE);
          }
          return id;
        };
        window.clearTimeout = (id) => { if (id && id === levee) { oter(clic); levee = 0; } return oter(id); };
        choisir(premiere);
      }), [LANGUES[0], L, `f${j + 1}_`]));
    }
    /* `sousVoile` est la prémisse : cliqué sous le voile, et avant sa levée.
       Mutant — la demande ignorée sans annuler la levée : les chaînes suivies
       restent à vue, sans voile, le temps de la descente. */
    ok('f) une langue choisie juste avant que le voile de la précédente ne se lève : il reste, et rien d\'autre ne se montre avant ses chaînes',
       tours.length === 3 && tours.every((r) => r.sousVoile === true && r.arrivees && r.decouvertes === 0 && r.images > 5),
       JSON.stringify(tours));
    await page.close();
  }
});
