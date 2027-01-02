// Les abonnements : le relevé dans la page de Twitch, ce qu'il en retient,
// et le décor d'une carte abonnée.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, erreurDePage, SUPPORT } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { fileText, PIXEL, fresh, freshTwitch, unhoverCard, hoverLogin, pageVariante, apercuDe } from '../support/pages.mjs';

// ═════════ 42. Abonnements — lus sur la page, jamais demandés ═════════
scenario('42. Abonnements — le tri « mes abos en tête », sans une requête', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  // Ce scénario éprouve la lecture PAR VISITE. Le relevé complet, testé
  // au scénario 43, verserait ses propres chaînes et fausserait les comptes.
  const SANS_PAGE = () => { window.__noSubsPage = true; };
  const decor = (page) => page.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx = {
      gros:      { id:'1', createdAt:h(120), viewers:9000, game:'Just Chatting', tags:[] },
      moyen:     { id:'2', createdAt:h(90),  viewers:4000, game:'Just Chatting', tags:[] },
      omvaldiane:{ id:'3', createdAt:h(30),  viewers:120,  game:'Just Chatting', tags:[] },
    };
    window.__addCard('gros',       'Just Chatting', '9 k');
    window.__addCard('moyen',      'Just Chatting', '4 k');
    window.__addCard('omvaldiane', 'Just Chatting', '120');
  });
  const boutons = (page) => page.evaluate(() =>
    [...document.querySelectorAll('#tse-sort-row button[data-tse-sort-mode]')]
      .map(b => ({ mode: b.dataset.tseSortMode, off: b.disabled, titre: b.title })));
  const ordre = (page) => page.evaluate(() =>
    [...document.querySelectorAll('#side-nav .side-nav-card')].map(c => c.dataset.tseLogin));

  // ── a) rien de connu : le bouton est là, à sa place, et il est grisé ────
  {
    const page = await freshTwitch(PLAYER, [], '/', SANS_PAGE);
    await decor(page);
    await wait(page, 1800);
    const b = await boutons(page);
    ok('six modes de tri, dans l\'ordre attendu',
       b.map(x => x.mode).join(',') === 'viewers,subs,popular,uptime,alpha,costream',
       b.map(x => x.mode).join(','));
    const sub = b.find(x => x.mode === 'subs');
    // Sans une seule chaîne repérée, le tri ne trierait rien : il doit se
    // griser et DIRE pourquoi, plutôt que d'offrir un bouton inerte.
    ok('grisé tant qu\'aucun abonnement n\'est repéré', sub?.off === true, JSON.stringify(sub));
    ok('et le survol explique pourquoi',
       /abonnement/i.test(sub?.titre || ''), sub?.titre);
    await page.close();
  }

  // ── b) sur la page d'une chaîne abonnée, l'extension le relève ──────────
  {
    const page = await freshTwitch(PLAYER, [], '/omvaldiane', SANS_PAGE);
    await decor(page);
    // Le marqueur MESURÉ sur Twitch : abonné → data-a-target="manage-sub-button".
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.setAttribute('data-a-target', 'manage-sub-button');
      b.textContent = 'Gérer';
      document.body.appendChild(b);
    });
    const avant = await page.evaluate(() => window.__calls.length);
    await wait(page, 1500);
    const memoire = await page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem('tse:subs') || 'null'); }
      catch { return 'illisible'; }
    });
    ok('l\'abonnement est mémorisé', !!memoire?.omvaldiane, JSON.stringify(memoire));
    ok('avec l\'état « abonné »', memoire?.omvaldiane?.[0] === 1, JSON.stringify(memoire));

    // LE point qui justifie toute cette voie : aucune requête n'a été émise
    // pour l'obtenir. Le statut a été LU sur la page, pas demandé au réseau.
    const requetes = await page.evaluate((k) => window.__calls.slice(k)
      .flatMap(c => c.names || []), avant);
    ok('aucune requête n\'a servi à l\'apprendre',
       !requetes.some(n => /sub/i.test(n)), JSON.stringify([...new Set(requetes)]));

    // ── c) le tri met l'abonné en tête, malgré ses 120 spectateurs ────────
    const b = await boutons(page);
    ok('le bouton s\'active une fois un abonnement connu',
       b.find(x => x.mode === 'subs')?.off === false, JSON.stringify(b));
    ok('avant le tri, l\'abonné est bon dernier',
       (await ordre(page)).at(-1) === 'omvaldiane', (await ordre(page)).join(','));
    await page.evaluate(() =>
      document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"]').click());
    await wait(page, 900);
    const apres = await ordre(page);
    ok('après le tri, il passe en tête', apres[0] === 'omvaldiane', apres.join(','));
    ok('et les autres gardent l\'ordre par spectateurs',
       apres.slice(1).join(',') === 'gros,moyen', apres.join(','));

    // ── d) une visite ultérieure corrige un désabonnement ─────────────────
    // C'est ce qui rend la mémoire honnête : on mémorise aussi le NON.
    await page.evaluate(() => {
      document.querySelector('[data-a-target="manage-sub-button"]').remove();
      const b = document.createElement('button');
      b.setAttribute('data-a-target', 'subscribe-button');
      document.body.appendChild(b);
    });
    await wait(page, 1200);
    const apresDesabo = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('tse:subs') || 'null'));
    ok('le désabonnement est enregistré à la visite suivante',
       apresDesabo?.omvaldiane?.[0] === 0, JSON.stringify(apresDesabo));
    await page.close();
  }

  // ── f) la pastille de comptage ─────────────────────────────────────────
  {
    const pastille = (page) => page.evaluate(() => {
      const el = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"] .tse-sort-count');
      return el ? el.textContent : null;
    });
    const page = await freshTwitch(PLAYER, [], '/omvaldiane', SANS_PAGE);
    await decor(page);
    await wait(page, 1500);
    ok('aucune pastille tant qu\'aucun abonnement n\'est connu',
       (await pastille(page)) === null, String(await pastille(page)));

    await page.evaluate(() => {
      const b = document.createElement('button');
      b.setAttribute('data-a-target', 'manage-sub-button');
      document.body.appendChild(b);
    });
    await wait(page, 1200);
    ok('elle affiche 1 dès le premier abonnement repéré',
       (await pastille(page)) === '1', String(await pastille(page)));

    // Deux abonnements de plus, injectés dans la mémoire : on teste le
    // COMPTAGE, pas une seconde fois la détection. « moyen » a une carte dans
    // la sidebar, « autrechaine » n'en a pas — et la pastille les compte tous
    // les deux, parce qu'elle dit à combien de chaînes on est abonné, pas
    // combien émettent.
    await page.evaluate(() => {
      const m = JSON.parse(localStorage.getItem('tse:subs'));
      m.moyen = [1, Date.now()];
      m.autrechaine = [1, Date.now()];
      localStorage.setItem('tse:subs', JSON.stringify(m));
    });
    await page.reload();
    await decor(page);
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.setAttribute('data-a-target', 'manage-sub-button');
      document.body.appendChild(b);
    });
    await wait(page, 1800);
    ok('et 3 quand trois abonnements sont connus, à l\'antenne ou non',
       (await pastille(page)) === '3', String(await pastille(page)));

    // La pastille ne doit pas entretenir de boucle de scan : son texte n'est
    // réécrit que s'il change. On vérifie que le nombre de scans se calme.
    const compte = () => page.evaluate(() => window.__calls.length);
    const a1 = await compte();
    await wait(page, 1500);
    const a2 = await compte();
    ok('elle n\'entretient pas de boucle de re-scan', a2 - a1 <= 4,
       `${a2 - a1} requête(s) en 1,5 s`);
    await page.close();
  }

  // ── e) hors d'une page de chaîne, on n'invente rien ─────────────────────
  {
    const page = await freshTwitch(PLAYER, [], '/directory', SANS_PAGE);
    await decor(page);
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.setAttribute('data-a-target', 'manage-sub-button');
      document.body.appendChild(b);
    });
    await wait(page, 1400);
    const memoire = await page.evaluate(() =>
      localStorage.getItem('tse:subs'));
    // « directory » est un chemin RÉSERVÉ : ce n'est pas une chaîne, et
    // enregistrer « abonné à directory » polluerait la mémoire pour toujours.
    ok('un chemin réservé n\'est jamais pris pour une chaîne',
       memoire === null || !JSON.parse(memoire).directory, String(memoire));
    await page.close();
  }
});

// ═════ 43. Relevé complet des abonnements via /subscriptions ═════
scenario('43. Abonnements — la liste complète, lue dans une iframe', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const memoire = (page) => page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('tse:subs') || 'null'); }
    catch { return null; }
  });

  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id:'1', createdAt:h, viewers:500, game:'G', tags:[] } };
    window.__addCard('omvaldiane', 'G', '500');
  });
  // Le relevé part PENDANT le chargement, et non après un délai : à 250 ms
  // l'iframe est déjà en place, alors que la page de test ne rendra ses
  // cartes qu'à 600 ms. Rien n'est donc encore mémorisé, mais le travail,
  // lui, a commencé.
  await wait(page, 250);
  const enCours = await page.evaluate(() => [...document.querySelectorAll('iframe')]
    .filter(f => (f.src || '').includes('/subscriptions')).length);
  ok('le relevé est en cours dès le chargement de la sidebar', enCours === 1, String(enCours));
  ok('et rien n\'est encore mémorisé', (await memoire(page)) === null,
     JSON.stringify(await memoire(page)));

  await attendre(page, () => !!localStorage.getItem('tse:substs'));
  const m = await memoire(page);
  const trouves = Object.keys(m || {}).sort();
  // Les trois onglets configurés : trois cartes en « paid », une en « gifts »,
  // une en « mobile ». La page de test en sert deux autres — « turbo » et
  // « expired » — qui ne doivent PAS remonter : un abonnement expiré n'en est
  // plus un, et le relevé étant additif, le lire marquerait « abonné » pour
  // 120 jours quelqu'un qu'on ne l'est plus.
  const abonnes = Object.entries(m || {}).filter(([, v]) => v[0] === 1).map(([k]) => k).sort();
  ok('les cinq abonnements des trois onglets sont relevés',
     abonnes.join(',') === 'clovo_mrt,etorvyn,omvaldiane,roivandre,zervane', JSON.stringify(abonnes));
  ok('Turbo n\'est pas lu', !trouves.includes('jamais_turbo'), JSON.stringify(trouves));
  // Les EXPIRÉS entrent en mémoire — c'est ce qui nourrit « anciennement
  // abonné » — mais jamais comme des abonnements en cours.
  ok('les expirés sont mémorisés sans être comptés pour abonnés',
     trouves.includes('jelvaine') && !abonnes.includes('jelvaine'), JSON.stringify(trouves));
  ok('et tous marqués « abonné »',
     abonnes.length === 5, JSON.stringify(m));

  // L'iframe est un moyen, pas une trace : elle ne doit rien laisser derrière.
  ok('aucune iframe ne reste accrochée à la page',
     await page.evaluate(() => document.querySelectorAll('iframe').length) === 0,
     String(await page.evaluate(() => document.querySelectorAll('iframe').length)));

  // La pastille suit : quatre abonnements connus, quatre sur le bouton.
  const pastille = () => page.evaluate(() => {
    const el = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"] .tse-sort-count');
    return el ? el.textContent : null;
  });
  // La pastille compte le TOTAL des abonnements connus, pas ceux qui émettent :
  // c'est un fait sur le compte, pas sur l'antenne. Cinq relevés, cinq
  // affichés, alors qu'une seule de ces chaînes a une carte dans la sidebar.
  // Les onglets rentrant l'un après l'autre depuis la 3.50, la pastille EXISTE
  // dès le premier — avec un compte partiel. On attend donc qu'elle se pose,
  // pas qu'elle apparaisse. L'attente est bornée : une pastille qui n'atteint
  // jamais la bonne valeur fait échouer l'assertion, simplement plus tard.
  await attendre(page, () => {
    const el = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"] .tse-sort-count');
    return el && el.textContent === '5';
  });
  ok('la pastille affiche le total des abonnements connus',
     (await pastille()) === '5', String(await pastille()));

  // Le relevé est horodaté : dans le TTL, il ne doit pas recommencer.
  const stamp = await page.evaluate(() => localStorage.getItem('tse:substs'));
  // L'horodatage porte le NUMÉRO DU LECTEUR qui l'a produit : « 2:<date> ».
  // C'est ce qui permet à une correction du relevé de périmer d'office les
  // relevés des versions antérieures, au lieu d'attendre six heures.
  ok('le relevé est horodaté, avec son numéro de lecteur',
     /^2:\d+$/.test(stamp || ''), String(stamp));
  await wait(page, 1500);
  ok('et ne recommence pas dans le délai',
     (await page.evaluate(() => localStorage.getItem('tse:substs'))) === stamp,
     'horodatage modifié');

  // Forcer le relevé doit, lui, repasser outre le délai.
  const forcees = await page.evaluate(() => window.tse.subs.refresh());
  ok('tse.subs.refresh() force un nouveau relevé',
     Array.isArray(forcees) && forcees.length === 5, JSON.stringify(forcees));
  await page.close();
});

scenario('44. Abonnements — le relevé part avec la sidebar, pas avec un minuteur', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const cadres = (page) => page.evaluate(() => [...document.querySelectorAll('iframe')]
    .filter(f => (f.src || '').includes('/subscriptions')).length);
  const stamp = (page) => page.evaluate(() => localStorage.getItem('tse:substs'));

  // ── a) Sidebar sans chaîne suivie : le relevé ne part JAMAIS. ──────────
  // C'est la garde « session déconnectée » : personne n'a de chaînes suivies
  // sans compte, donc la page authentifiée n'est jamais demandée. Une carte
  // de RECOMMANDATION ne compte pas — elle ne porte pas le marqueur « suivi ».
  {
    const page = await freshTwitch(PLAYER, [], '/');
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { reco1: { id: '9', createdAt: h, viewers: 20, game: 'G', tags: [] } };
      window.__addReco('reco1', 'G', '20');
    });
    await wait(page, 1500);
    ok('sans chaîne suivie, aucune iframe n\'est ouverte', (await cadres(page)) === 0,
       String(await cadres(page)));
    ok('et aucun relevé n\'est horodaté', (await stamp(page)) === null,
       String(await stamp(page)));

    // La première carte SUIVIE, elle, déclenche le relevé. Le même document,
    // le même instant : seule la nature de la carte a changé.
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx.omvaldiane = { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] };
      window.__addCard('omvaldiane', 'G', '500');
    });
    await wait(page, 300);
    ok('la première carte suivie déclenche le relevé', (await cadres(page)) === 1,
       String(await cadres(page)));
    await attendre(page, () => !!localStorage.getItem('tse:substs'));
    const su = await page.evaluate(() => Object.keys(
      JSON.parse(localStorage.getItem('tse:subs') || '{}')).sort().join(','));
    ok('et il aboutit',
       su === 'ansevaldorine,clovo_mrt,etorvyn,jelvaine,omvaldiane,roivandre,zervane', su);
    await page.close();
  }

  // ── b) Premier démarrage : le voile ATTEND le relevé. ──────────────────
  // Page d'abonnements ralentie à 500 ms par onglet (≈ 1,1 s pour les deux).
  // Sans retenue, le voile se lèverait dès la sidebar stable, ~350 ms après
  // le premier scan. À 700 ms, il doit donc être encore là.
  const LENT = () => { window.__subsDelay = 500; };
  {
    const page = await freshTwitch(PLAYER, [], '/', LENT);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
      window.__addCard('omvaldiane', 'G', '500');
    });
    // Sans retenue, le voile se lève dès la sidebar stable, ~350 ms après le
    // premier scan. Avec, il va jusqu'à son délai dur (1,2 s dans le harnais).
    // On mesure QUAND il s'est levé, pas s'il l'était à un instant choisi :
    // l'assertion ne dépend plus de la vitesse de la machine.
    // Le verrou est POSÉ — constaté, pas déduit. Il l'est au premier scan qui
    // voit une carte suivie, donc on l'attend au lieu de le lire à l'aveugle.
    let pose = [];
    for (let i = 0; i < 60; i++) {
      pose = await page.evaluate(() => window.tse.verrous());
      if (pose.includes('subs')) break;
      await wait(page, 40);
    }
    ok('rien en mémoire : le voile retient', pose.includes('subs'), JSON.stringify(pose));
    await attendre(page, () => window.__voileLeve !== null, 8000);
    const leve = await page.evaluate(() => window.__voileLeve);
    ok('et il attend le relevé', leve !== null && leve > 900,
       `voile levé après ${leve} ms`);
    // Et le délai dur reste souverain : la retenue ne peut pas l'éterniser
    // (1,2 s dans le harnais, 15 s en production).
    ok('mais le délai dur du voile reste souverain', leve !== null && leve < 4000,
       `voile levé après ${leve} ms`);
    await page.close();
  }

  // ── c) Démarrage suivant : rien à attendre. ────────────────────────────
  // Un abonnement est déjà connu du disque, donc la décoration est posée dès
  // la première carte. Faire patienter la sidebar pour un simple
  // rafraîchissement serait une rançon sans contrepartie — même page lente,
  // et cette fois le voile se lève à l'heure.
  {
    const TIEDE = () => {
      try {
        localStorage.setItem('tse:subs',
          JSON.stringify({ omvaldiane: [1, Date.now()] }));
        // Un démarrage TIÈDE, c'est un relevé qui a DÉJÀ abouti : son
        // horodatage est là, au format du lecteur courant. C'est lui, et non
        // la présence d'abonnements, qui dit qu'il n'y a rien à attendre.
        // Daté d'il y a 10 s, donc hors du TTL du harnais (4 s) : un
        // rafraîchissement de routine part quand même — et ne doit rien
        // retenir, puisque ce qu'il rafraîchit est déjà à l'écran.
        localStorage.setItem('tse:substs', '2:' + (Date.now() - 10_000));
      } catch { /* stockage refusé : le test échouera, et c'est correct */ }
    };
    const page = await freshTwitch(PLAYER, [], '/', TIEDE);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
      window.__addCard('omvaldiane', 'G', '500');
    });
    // On observe le VERROU, pas l'instant où le voile se lève. Le relevé fait
    // démarrer plusieurs pages en arrière-plan ; sous cette charge, le voile
    // peut atteindre son délai dur pour des raisons qui n'ont rien à voir avec
    // une retenue. Mesurer la décision plutôt que son effet rend l'assertion
    // indépendante de la machine — et c'est bien la décision qu'on a changée.
    let poses = null;
    for (let i = 0; i < 40; i++) {
      poses = await page.evaluate(() => window.tse.verrous());
      if (await page.evaluate(() => [...document.querySelectorAll('iframe')]
        .some(f => (f.src || '').includes('/subscriptions')))) break;
      await wait(page, 50);
    }
    ok('un abonnement déjà connu : le voile ne retient rien',
       Array.isArray(poses) && !poses.includes('subs'), JSON.stringify(poses));
    // Le rafraîchissement de routine, lui, part quand même — simplement sans
    // rien retenir. Les onglets partant ENSEMBLE depuis la 3.49, plusieurs
    // iframes coexistent, là où il n'y en avait qu'une à la fois.
    await attendre(page, () => [...document.querySelectorAll('iframe')]
      .some(f => (f.src || '').includes('/subscriptions')), 8000);
    ok('et le rafraîchissement de routine tourne quand même en arrière-plan',
       (await cadres(page)) >= 1, String(await cadres(page)));
    await page.close();
  }
});

scenario('45. Abonnements — le tri se grise quand aucun abonné n\'émet', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  // Relevé complet coupé : ce scénario décide de la DISPONIBILITÉ du tri à
  // partir de ce qui est en mémoire, et la page /subscriptions y verserait
  // ses propres chaînes.
  const SANS_PAGE = () => { window.__noSubsPage = true; };
  // Deux abonnements connus dès le départ, dont un seul aura une carte.
  const MEMOIRE = () => {
    window.__noSubsPage = true;
    try {
      localStorage.setItem('tse:subs', JSON.stringify({
        omvaldiane: [1, Date.now()],
        absente:    [1, Date.now()],
      }));
    } catch { /* stockage refusé : le test échouera, et c'est correct */ }
  };
  const bouton = (page) => page.evaluate(() => {
    const b = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"]');
    const p = b && b.querySelector('.tse-sort-count');
    return b ? { off: b.disabled, titre: b.title, pastille: p ? p.textContent : null } : null;
  });

  // ── a) des abonnements connus, mais aucun à l'antenne ──────────────────
  {
    const page = await freshTwitch(PLAYER, [], '/', MEMOIRE);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { autre: { id: '9', createdAt: h, viewers: 300, game: 'G', tags: [] } };
      window.__addCard('autre', 'G', '300');
    });
    await wait(page, 1800);
    const b = await bouton(page);
    ok('deux abonnements connus, aucun en direct : le bouton est grisé',
       b?.off === true, JSON.stringify(b));
    // L'explication doit être la BONNE des deux : inviter à ouvrir une chaîne
    // quelqu'un dont le relevé est déjà fait serait un contresens.
    ok('et l\'explication parle du direct, pas du relevé',
       /direct/i.test(b?.titre || ''), b?.titre);
    // ET POURTANT la pastille reste, avec le total : le grisé dit « rien à
    // trier maintenant », la pastille dit « vous avez deux abonnements ». Les
    // effacer ensemble perdrait la seconde information avec la première.
    ok('mais la pastille reste, et donne le total', b?.pastille === '2', JSON.stringify(b));

    // La chaîne abonnée entre en direct : le bouton s'ouvre, sans rien d'autre
    // qu'une carte de plus. C'est ce qui donne des dents aux trois assertions
    // précédentes — le grisé vient bien de l'antenne, pas de la mémoire.
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx.omvaldiane = { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] };
      window.__addCard('omvaldiane', 'G', '500');
    });
    await wait(page, 1200);
    const c = await bouton(page);
    ok('un abonné passe en direct : le bouton s\'ouvre', c?.off === false, JSON.stringify(c));
  // Le survol donne le TOTAL, celui de la pastille — qui, elle, tronque au-delà
  // de 99 et ne dit pas ce qu'elle compte.
  ok('et son survol annonce le total des abonnements',
     /2 abonnements au total/.test(c?.titre || ''), String(c && c.titre));
    ok('et la pastille affiche toujours le total', c?.pastille === '2', JSON.stringify(c));

    // Puis il s'éteint. Twitch garde la carte quelques minutes ; l'extension,
    // elle, l'a déjà marquée hors ligne — et le tri redevient sans objet.
    await page.evaluate(() => {
      window.__fx.omvaldiane = null;
      const c2 = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'omvaldiane');
      c2.querySelector('.side-nav-card__avatar').classList.add('side-nav-card__avatar--offline');
    });
    await wait(page, 1500);
    const d = await bouton(page);
    ok('il s\'éteint : le bouton se regrise', d?.off === true, JSON.stringify(d));
    ok('sans que la pastille bouge', d?.pastille === '2', JSON.stringify(d));
    // La pastille doit être LISIBLE sur un bouton grisé, pas seulement
    // présente : l'opacité du grisé porte sur l'icône, pas sur le groupe — une
    // opacité posée sur le bouton emporterait la pastille avec elle.
    const opacites = await page.evaluate(() => {
      const b = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"]');
      return {
        bouton:   getComputedStyle(b).opacity,
        icone:    getComputedStyle(b.querySelector('svg')).opacity,
        pastille: getComputedStyle(b.querySelector('.tse-sort-count')).display,
      };
    });
    ok('et le grisé ne l\'éteint pas',
       opacites.bouton === '1' && opacites.icone !== '1' && opacites.pastille !== 'none',
       JSON.stringify(opacites));
    await page.close();
  }

  // ── b) rien en mémoire : l'autre explication ──────────────────────────
  {
    const page = await freshTwitch(PLAYER, [], '/', SANS_PAGE);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { autre: { id: '9', createdAt: h, viewers: 300, game: 'G', tags: [] } };
      window.__addCard('autre', 'G', '300');
    });
    await wait(page, 1800);
    const b = await bouton(page);
    ok('aucun abonnement connu : le bouton est grisé aussi', b?.off === true, JSON.stringify(b));
    ok('mais l\'explication invite à ouvrir une chaîne',
       /ouvrez|repér/i.test(b?.titre || ''), b?.titre);
    await page.close();
  }
});

scenario('46. Abonnements — un onglet vide ne coûte pas le garde-fou', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  // « gifts » et « mobile » ne rendront aucune carte : c'est le cas d'un compte
  // qui n'a que des abonnements payants. Rien ne distingue un onglet vide d'une
  // page lente, sinon la barre latérale — rendue par la même application.
  const VIDES = () => { window.__subsVides = ['gifts', 'mobile']; };
  const page = await freshTwitch(PLAYER, [], '/', VIDES);
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('omvaldiane', 'G', '500');
  });
  const debut = Date.now();
  // LE point de la levée anticipée : l'onglet peuplé rentre vite, les deux
  // onglets vides s'attardent jusqu'à leur apaisement. Le verrou du voile doit
  // tomber AVEC le premier — pas avec le dernier. On compare deux événements
  // entre eux (verrou levé / relevé horodaté) et non à une horloge : un onglet
  // vide n'a rien à montrer, il n'a donc rien à retenir.
  let verrouVu = false;
  let verrouLeveAvantLaFin = null;
  for (let i = 0; i < 300; i++) {
    const [verrous, stamp] = await page.evaluate(() => [
      window.tse.verrous(), localStorage.getItem('tse:substs')]);
    const pose = verrous.includes('subs');
    if (pose) verrouVu = true;
    // On ne conclut qu'APRÈS avoir vu le verrou posé : sans cette condition,
    // la boucle répondait « levé » au premier tour, avant même que le relevé
    // n'ait démarré — une assertion qui ne prouvait rien.
    if (verrouVu && !pose && verrouLeveAvantLaFin === null) verrouLeveAvantLaFin = !stamp;
    if (stamp) break;
    await wait(page, 50);
  }
  ok('la retenue a bien été posée', verrouVu === true, 'verrou jamais observé');
  const duree = Date.now() - debut;
  ok('le voile est levé dès le premier onglet peuplé, sans attendre les vides',
     verrouLeveAvantLaFin === true, String(verrouLeveAvantLaFin));
  const trouves = await page.evaluate(() => Object.keys(
    JSON.parse(localStorage.getItem('tse:subs') || '{}')).sort().join(','));
  ok('l\'onglet peuplé est relevé quand même',
     trouves === 'ansevaldorine,etorvyn,jelvaine,omvaldiane,roivandre', trouves);
  /* ── CE QUI SE MESURAIT EN DURÉE SE MESURE EN FAITS ─────────────────────
     Cette assertion bornait le relevé à 11 s, et la borne était juste tant que
     les onglets partaient ENSEMBLE — 5,2 s mesurées, 15 s sans l'apaisement.
     Depuis la 4.19.2 ils se lisent l'un après l'autre dans UNE page, et chaque
     onglet vide paie son apaisement : 11,1 s mesurées, sans défaut.

     SURTOUT, LA DURÉE NE DISTINGUE PLUS LE MUTANT. Un onglet vide qui
     attendrait le garde-fou ARRÊTERAIT désormais le relevé (cf. refresh), qui
     finirait donc plus tôt, pas plus tard. Ce qui distingue les deux, c'est
     ce que le bilan porte : quatre onglets lus, aucun n'est allé au garde-fou.
     La borne de durée reste, élargie, pour attraper une attente de trop. */
  const bilan46 = await page.evaluate(() =>
    (window.tse.panneau.rapport().relevesAbonnements.onglets || [])
      .map((o) => ({ onglet: o.onglet, expire: o.expire, texte: o.texte })));
  ok('et les deux onglets vides se sont conclus sans attendre le garde-fou',
     bilan46.length === 4 && bilan46.every((o) => !o.expire)
     && bilan46.filter((o) => o.texte).length === 2 && duree < 20_000,
     JSON.stringify({ duree, bilan46 }));
  ok('aucune iframe ne reste accrochée',
     await page.evaluate(() => document.querySelectorAll('iframe').length) === 0);
  await page.close();

  /* ── ET SI TWITCH DESSINAIT UN ONGLET VIDE SANS UN MOT ──────────────────
     Le relevé attend désormais que le panneau réponde avant de conclure. Si
     un onglet vide n'était qu'une image, il attendrait le garde-fou à chaque
     relevé. Rien ne dit que Twitch le fasse ; le relevé ne doit pas en
     dépendre. Une fois qu'un onglet a rendu quelque chose, les autres viennent
     du même lot : un panneau vide y est un onglet vide. Mutant — la preuve
     exigée de chaque onglet — : les deux onglets vides vont au garde-fou. */
  const MUETS = () => { window.__subsVides = ['gifts', 'mobile']; window.__subsVideMuet = true; };
  const pm = await freshTwitch(PLAYER, [], '/', MUETS);
  await pm.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('omvaldiane', 'G', '500');
  });
  await attendre(pm, () => !!localStorage.getItem('tse:substs'), 30_000);
  const muets = await pm.evaluate(() =>
    (window.tse.panneau.rapport().relevesAbonnements.onglets || [])
      .map((o) => ({ onglet: o.onglet, expire: o.expire, cartes: o.cartes })));
  ok('un onglet vide dessiné sans un mot ne coûte pas non plus le garde-fou',
     muets.length === 4 && muets.every((o) => !o.expire), JSON.stringify(muets));
  await pm.close();
});

scenario('48. Abonnements — l\'ancienneté, lue sans lire le français', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] },
      roivandre:  { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] },
    };
    window.__addCard('omvaldiane', 'G', '500');
    window.__addCard('roivandre', 'G', '400');
  });
  await attendre(page, () => !!localStorage.getItem('tse:substs'));
  await wait(page, 400);
  const mem = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('tse:subs') || '{}'));

  // LE point du scénario. La carte payante de « roivandre » porte QUATRE
  // nombres : 9 jours avant l'anniversaire, 4 mois au total, 3 mois à la
  // suite, une date d'expiration. Prendre le premier venu donnerait 9 ;
  // prendre le dernier « N mois » donnerait 3. Seule l'étiquette — apprise
  // sur une carte expirée, où elle est seule — donne 4.
  ok('l\'ancienneté totale est lue, pas le compte à rebours',
     mem.roivandre?.[2] === 4, JSON.stringify(mem.roivandre));
  ok('ni la série en cours', !!mem.roivandre && mem.roivandre[2] !== 3, JSON.stringify(mem.roivandre));
  ok('un abonnement d\'un mois est lu comme tel',
     mem.omvaldiane?.[2] === 1, JSON.stringify(mem.omvaldiane));

  // Les cartes expirées, elles, n'ont qu'une paire : c'est ce qui les rend
  // enseignables. On vérifie qu'elles sont relevées, et marquées « ancien ».
  ok('un ancien abonnement porte son ancienneté',
     mem.ansevaldorine?.[2] === 29, JSON.stringify(mem.ansevaldorine));
  ok('et la marque « ancien abonné »',
     mem.ansevaldorine?.[3] === 1, JSON.stringify(mem.ansevaldorine));
  ok('sans être compté comme abonné en cours',
     mem.ansevaldorine?.[0] === 0, JSON.stringify(mem.ansevaldorine));

  // Le réabonnement : « etorvyn » figure dans les expirés ET dans les payants.
  // La lecture des expirés ne doit pas dégrader un abonnement en cours — et
  // c'est bien pour ça qu'elle ne touche jamais à l'état d'abonnement.
  ok('une chaîne réabonnée reste abonnée', mem.etorvyn?.[0] === 1, JSON.stringify(mem.etorvyn));
  ok('avec son ancienneté', mem.etorvyn?.[2] === 12, JSON.stringify(mem.etorvyn));

  // L'ancienneté survit à une observation de visite, qui vient d'une AUTRE
  // source et n'a rien à dire sur le nombre de mois.
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.setAttribute('data-a-target', 'manage-sub-button');
    document.body.appendChild(b);
    history.pushState({}, '', '/roivandre');
  });
  await wait(page, 800);
  const apres = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('tse:subs') || '{}'));
  ok('une visite n\'efface pas l\'ancienneté',
     apres.roivandre?.[2] === 4, JSON.stringify(apres.roivandre));
  await page.close();
});

scenario('49. Abonnements — une liste qui s\'écrit par morceaux', async () => {
  {
    // Une liste React n'apparaît pas d'un bloc : le lien d'une carte peut être
    // rendu avant son ancienneté. Un relevé qui conclut au PREMIER passage où
    // il voit une carte lit donc la chaîne, et rien d'autre — l'étiquette n'est
    // jamais apprise, et plus aucun badge n'apparaît nulle part.
    const PLAYER = '<!doctype html><html><body>x</body></html>';
    const MORCEAUX = () => { window.__subsProgressif = 700; };
    const page = await freshTwitch(PLAYER, [], '/', MORCEAUX);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { roivandre: { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] } };
      window.__addCard('roivandre', 'G', '400');
    });
    await attendre(page, () => !!localStorage.getItem('tse:substs'), 20_000);
    await wait(page, 400);
    const mem = await page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));
    ok('les chaînes sont relevées malgré le rendu en deux temps',
       mem.roivandre?.[0] === 1, JSON.stringify(mem.roivandre));
    ok('et leur ancienneté aussi', mem.roivandre?.[2] === 4, JSON.stringify(mem.roivandre));
    ok('y compris celle apprise sur les expirés',
       mem.ansevaldorine?.[2] === 29, JSON.stringify(mem.ansevaldorine));
    await page.close();
  }

  // Une correction du relevé doit atteindre les mémoires déjà écrites. Un
  // horodatage laissé par un lecteur ANTÉRIEUR — la 3.48.0 relevait les chaînes
  // sans leur ancienneté — ne doit pas interdire le nouveau relevé pendant six
  // heures, sinon la correction ne se voit qu'au lendemain.
  {
    const PLAYER = '<!doctype html><html><body>x</body></html>';
    const VIEUX = () => {
      // Format nu, sans numéro de lecteur : celui d'avant la 3.48.1. Et tout
      // frais, donc parfaitement dans le TTL.
      try { localStorage.setItem('tse:substs', String(Date.now())); } catch {}
    };
    const page = await freshTwitch(PLAYER, [], '/', VIEUX);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { roivandre: { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] } };
      window.__addCard('roivandre', 'G', '400');
    });
    await attendre(page, () => /^2:/.test(localStorage.getItem('tse:substs') || ''), 20_000);
    const mem = await page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));
    ok('un relevé d\'un lecteur antérieur ne bloque pas la correction',
       mem.roivandre?.[2] === 4, JSON.stringify(mem.roivandre));
    ok('et le nouvel horodatage porte son numéro de lecteur',
       /^2:\d+$/.test(await page.evaluate(() => localStorage.getItem('tse:substs'))),
       await page.evaluate(() => localStorage.getItem('tse:substs')));

    // tse.reset() doit aussi emporter cet horodatage : effacer les abonnements
    // puis s'interdire d'aller les rechercher n'est pas une remise à zéro.
    await page.evaluate(() => window.tse.reset());
    ok('tse.reset() emporte l\'horodatage du relevé',
       (await page.evaluate(() => localStorage.getItem('tse:substs'))) === null,
       String(await page.evaluate(() => localStorage.getItem('tse:substs'))));
    await page.close();
  }

  // LE cas signalé : des abonnements DÉJÀ connus, mais un relevé produit par un
  // lecteur devenu périmé. La sidebar a donc de quoi s'afficher tout de suite —
  // et pourtant il manque l'ancienneté, que seul un nouveau relevé apportera.
  // Le voile doit le couvrir, sans quoi le badge arrive après lui.
  {
    const PLAYER = '<!doctype html><html><body>x</body></html>';
    const CONNUS_MAIS_PERIMES = () => {
      window.__subsDelay = 500;
      try {
        localStorage.setItem('tse:subs', JSON.stringify({ roivandre: [1, Date.now()] }));
        localStorage.setItem('tse:substs', String(Date.now()));   // format sans lecteur
      } catch { /* stockage refusé : le test échouera, et c'est correct */ }
    };
    const page = await freshTwitch(PLAYER, [], '/', CONNUS_MAIS_PERIMES);
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = { roivandre: { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] } };
      window.__addCard('roivandre', 'G', '400');
    });
    await attendre(page, () => window.__voileLeve !== null, 8000);
    const leve = await page.evaluate(() => window.__voileLeve);
    ok('abonnements connus mais relevé périmé : le voile attend quand même',
       leve !== null && leve > 900, `voile levé après ${leve} ms`);
    await page.close();
  }
});

scenario('51. Abonnements — la carte d\'une chaîne abonnée', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] },
      inconnue:   { id: '2', createdAt: h, viewers: 900, game: 'G', tags: [] },
      etorvyn:    { id: '3', createdAt: h, viewers: 700, game: 'G', tags: [] },
    };
    window.__addCard('omvaldiane', 'G', '500');
    window.__addCard('inconnue', 'G', '900');
    /* UNE TROISIÈME CARTE, ABONNÉE ET SANS LE CROCHET DE TWITCH. L'or du nom
       était écrit pour p[data-a-target=side-nav-title] : sur une carte décorée
       — « En live avec », co-stream, et sur TOUTE carte fabriquée par clonage
       d'une telle carte — il ne s'appliquait pas, en silence. Personne ne l'a
       signalé ; c'est un audit qui l'a trouvé, en recensant ce qui dépendait
       encore de ce crochet. */
    window.__addCard('etorvyn', 'G', '700');
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/etorvyn"]'))
      .querySelector('p[data-a-target="side-nav-title"]')
      .removeAttribute('data-a-target');
  });
  await attendre(page, () => !!localStorage.getItem('tse:substs'));
  await wait(page, 400);   // le scan qui applique la décoration suit le relevé

  const marque = (login) => page.evaluate((l) => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === l);
    if (!c) return null;
    /* LES DÉCORS SONT DES ÉLÉMENTS DEPUIS LA 4.25.0.9 (cf. poserDecor) : la
       lueur est un calque de la carte, l'anneau et le souffle un décor de
       l'avatar. On lit ce que chacun de leurs morceaux anime, dans l'ordre. */
    const lueur = c.querySelector(':scope > .tse-lueur-deco');
    const lueurSt = lueur ? getComputedStyle(lueur) : null;
    const av = c.querySelector('.side-nav-card__avatar figure, .side-nav-card__avatar .tw-avatar');
    const anims = (els) => [...els].map((e) => getComputedStyle(e).animationName).join(',') || 'none';
    /* LE NOM EST DÉSIGNÉ PAR UNE CLASSE, comme la catégorie et pour la même
       raison : le crochet d'automatisation de Twitch manque sur les cartes
       décorées, et une feuille de style qui s'y accroche cesse de s'appliquer
       sans rien dire. Lire ici par la MARQUE, c'est aussi vérifier qu'elle est
       posée — sans elle, nomStyle serait null et tout ce bloc tomberait. */
    const nom = c.querySelector('p.tse-nom');
    const nomStyle = nom ? getComputedStyle(nom) : null;
    // La catégorie est désormais DÉSIGNÉE par une classe, posée en JS d'après
    // cardCategoryEl() : plus de cascade à recopier ici non plus.
    const cat = c.querySelector('.tse-sub-cat');
    const catStyle = cat ? getComputedStyle(cat) : null;
    return {
      classe:    c.classList.contains('tse-sub'),
      phase:     c.style.getPropertyValue('--tse-sub-phase'),
      anim:      lueur ? anims(lueur.children) : 'none',
      pointeur:  lueurSt ? lueurSt.pointerEvents : null,
      // La lueur se peint SOUS le contenu : un z-index négatif dans le
      // contexte d'empilement de la carte. C'est ce qui lui permet de
      // cohabiter avec le fond de « frais » et du co-stream.
      plan:      lueurSt ? lueurSt.zIndex : null,
      avatar:    av ? anims(av.querySelectorAll(':scope > .tse-sub-deco > .tse-sub-deco__anneau > span')) : null,
      nomAnim:   nomStyle ? nomStyle.animationName : null,
      nomFill:   nomStyle ? nomStyle.webkitTextFillColor : null,
      nomPoids:  nomStyle ? nomStyle.fontWeight : null,
      nomImage:  nomStyle ? nomStyle.backgroundImage : null,
      nomFiltre: nomStyle ? nomStyle.filter : null,
      catTexte:  cat ? cat.textContent : null,
      catAnim:   catStyle ? catStyle.animationName : null,
      catFill:   catStyle ? catStyle.webkitTextFillColor : null,
      catImage:  catStyle ? catStyle.backgroundImage : null,
      catFiltre: catStyle ? catStyle.filter : null,
      avSouffle: av ? anims(av.querySelectorAll(':scope > .tse-sub-deco > .tse-sub-deco__souffle > span')) : null,
    };
  }, login);

  const abo = await marque('omvaldiane');
  const non = await marque('inconnue');
  const sansCrochet = await marque('etorvyn');
  ok('la chaîne abonnée porte la marque', abo && abo.classe === true, JSON.stringify(abo));
  ok('la chaîne non abonnée ne la porte pas', non && non.classe === false, JSON.stringify(non));
  // La décoration EXISTE vraiment côté rendu : quatre calques animés sous la
  // carte, un anneau et un souffle sur l'avatar. Sans ça, la classe ne
  // prouverait rien.
  ok('la lueur de fond est animée, ses quatre calques chacun à son pas',
     abo?.anim === 'tse-lueur-voile,tse-lueur-nappe-1,tse-lueur-nappe-2,tse-lueur-nappe-3', String(abo && abo.anim));
  // Elle se peint SOUS le contenu de la carte, et sous la barre de gauche de
  // « frais » et du co-stream : c'est ce plan négatif qui rend la cohabitation
  // possible sans une seule règle de départage.
  ok('et posée sous le contenu de la carte', abo?.plan === '-1', String(abo && abo.plan));
  // Le nom passe à l'or, et le dégradé le traverse.
  ok('le nom porte le dégradé doré',
     /linear-gradient/.test(abo?.nomImage || ''), String(abo && abo.nomImage));
  ok('en découpe dans le texte',
     (abo?.nomFill || '').includes('rgba(0, 0, 0, 0)'), String(abo && abo.nomFill));
  ok('et il est mis en gras', abo?.nomPoids === '700', String(abo && abo.nomPoids));
  /* ET LA MÊME CHOSE SANS LE CROCHET DE TWITCH. C'est l'assertion qui manquait :
     l'or tenait à un attribut que Twitch ne pose pas sur les cartes décorées,
     ni sur aucune carte fabriquée par clonage de l'une d'elles. */
  ok('une carte abonnée SANS le crochet de Twitch reçoit le même or',
     !!sansCrochet && sansCrochet.nomImage === abo?.nomImage
     && sansCrochet.nomPoids === '700', JSON.stringify(sansCrochet));
  // La catégorie reçoit le même traitement, en plus sourd et plus lent : les
  // deux rangs doivent rester distincts, sans quoi la hiérarchie que Twitch
  // installe par la taille et la couleur s'aplatit.
  ok('la catégorie est bien celle visée, pas le nom',
     abo?.catTexte === 'G', String(abo && abo.catTexte));
  ok('elle porte elle aussi le dégradé', /linear-gradient/.test(abo?.catImage || ''),
     String(abo && abo.catImage));
  ok('en découpe dans le texte',
     (abo?.catFill || '').includes('rgba(0, 0, 0, 0)'), String(abo && abo.catFill));
  /* LE NOM PORTE EN PLUS UN HALO, LA CATÉGORIE NON : c'est cette différence
     qui tient la hiérarchie. Le reflet qui défilait dans les lettres et le
     battement du halo sont FIGÉS depuis la 4.25.0.9, et c'est une décision :
     un dégradé découpé au texte ne se déplace qu'en se repeignant, et le
     compositeur n'anime pas un filtre d'ombre partout. */
  ok('le nom porte en plus un halo, figé',
     /drop-shadow/.test(abo?.nomFiltre || '') && abo?.nomAnim === 'none', `${abo && abo.nomFiltre} — ${abo && abo.nomAnim}`);
  ok('et rien ne défile plus dans les lettres, ni du nom ni de la catégorie',
     abo?.nomAnim === 'none' && abo?.catAnim === 'none', `${abo && abo.nomAnim} / ${abo && abo.catAnim}`);
  ok('la catégorie, elle, n\'a pas de halo',
     abo?.catFiltre === 'none', String(abo && abo.catFiltre));
  ok('la catégorie d\'une chaîne non abonnée n\'est même pas marquée',
     non !== null && non.catAnim === null, String(non && non.catAnim));
  // La catégorie est DÉSIGNÉE par cardCategoryEl, plus cherchée par un
  // sélecteur qui exigeait un attribut title : c'est ce qui la met à l'abri
  // du défaut signalé sur l'avatar. On vérifie qu'elle porte bien la marque
  // et que c'est le bon élément.
  ok('la catégorie est marquée par la fonction de référence',
     await page.evaluate(() => {
       const c = [...document.querySelectorAll('.side-nav-card')]
         .find(x => x.dataset.tseLogin === 'omvaldiane');
       const marque = c.querySelectorAll('.tse-sub-cat');
       return marque.length === 1 && marque[0].textContent === 'G';
     }));
  ok('le nom d\'une chaîne non abonnée est laissé tel quel',
     non?.nomAnim === 'none' && non.nomPoids !== '700',
     JSON.stringify(non && { a: non.nomAnim, p: non.nomPoids }));
  // L'avatar garde son anneau : c'est le SEUL élément qui subsiste en mode
  // réduit, où il n'y a ni fond ni nom à colorer.
  ok('l\'avatar garde son anneau tournant', abo?.avatar === 'tse-sub-turn',
     String(abo && abo.avatar));
  ok('et son halo respire, deux ombres en fondu', abo?.avSouffle === 'tse-sub-souffle-creux,tse-sub-souffle-plein',
     String(abo && abo.avSouffle));
  ok('la chaîne non abonnée n\'a pas d\'anneau d\'avatar',
     non?.avatar === 'none', String(non && non.avatar));
  ok('et le décor ne capte pas les clics', !!abo && abo.pointeur === 'none',
     String(abo && abo.pointeur));
  ok('la chaîne non abonnée n\'anime rien', !!non && non.anim === 'none',
     String(non && non.anim));

  // La phase vient du LOGIN, pas du rang : elle doit survivre à un changement
  // de tri. Sans quoi l'animation repartirait de zéro à chaque reclassement.
  const avant = abo.phase;
  ok('la phase est posée', /^\d+$/.test(avant), String(avant));
  await page.evaluate(() => {
    const b = document.querySelector('#tse-sort-row [data-tse-sort-mode="subs"]');
    if (b) b.click();
  });
  await wait(page, 400);
  const apresTri = await marque('omvaldiane');
  ok('et ne bouge pas quand le tri change', apresTri.phase === avant,
     avant + ' -> ' + apresTri.phase);
  ok('la marque non plus', apresTri.classe === true, JSON.stringify(apresTri));

  /* MOUVEMENT RÉDUIT : L'EXTENSION N'EN PARLE PLUS. Jusqu'à la 4.14.0 une
     feuille entière éteignait le décor sous « prefers-reduced-motion ». Elle
     n'existe plus : c'est une demande, après comparaison des deux moutures
     côte à côte. Le contrat change donc de forme, et il en sort RENFORCÉ.
     « Ça s'arrête » se vérifiait sur un état ; « rien ne change » se vérifie
     sur la différence entre deux relevés, et retombe dès qu'une seule règle
     réduite reparaît — y compris une règle qu'on n'aurait pas pensé à
     interroger ici. Supprimer les assertions aurait laissé le trou ouvert. */
  const libre = await marque('omvaldiane');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const calme = await marque('omvaldiane');
  const bouge = ['anim', 'nomAnim', 'catAnim', 'avatar', 'avSouffle',
                 'nomFiltre', 'catFiltre', 'pointeur', 'plan'];
  const ecarts = bouge.filter((k) => calme[k] !== libre[k]);
  ok('mouvement réduit : le décor est rigoureusement le même qu\'en mouvement libre',
     ecarts.length === 0,
     JSON.stringify(Object.fromEntries(ecarts.map((k) => [k, [libre[k], calme[k]]]))));
  // Et ce « même » est bien un décor vivant, pas deux fois rien : l'invariance
  // ci-dessus serait vraie aussi si tout était éteint des deux côtés.
  ok('le fond anime toujours', calme.anim === libre.anim && calme.anim.startsWith('tse-lueur-voile'), String(calme.anim));
  ok('le nom garde son or et son halo', /linear-gradient/.test(calme.nomImage || '') && /drop-shadow/.test(calme.nomFiltre || ''),
     `${calme.nomImage} — ${calme.nomFiltre}`);
  ok('la catégorie aussi', /linear-gradient/.test(calme.catImage || ''), String(calme.catImage));
  ok('et la catégorie reste marquée', calme.catTexte === 'G', String(calme.catTexte));
  ok('l\'avatar garde son anneau', calme.avatar === 'tse-sub-turn',
     String(calme.avatar));
  ok('et son halo respire encore', calme.avSouffle === 'tse-sub-souffle-creux,tse-sub-souffle-plein',
     String(calme.avSouffle));
  ok('mais la marque demeure', calme.classe === true, JSON.stringify(calme));
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // La décoration suit la CHAÎNE, pas la carte : React recycle ses cartes
  // d'une chaîne à l'autre, et une marque oubliée décorerait un inconnu.
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find(x => x.dataset.tseLogin === 'omvaldiane');
    c.querySelector('a[href="/omvaldiane"]').setAttribute('href', '/recyclee');
  });
  await wait(page, 600);
  const recyclee = await marque('recyclee');
  ok('carte recyclée sur une autre chaîne : la marque tombe',
     !!recyclee && recyclee.classe === false, JSON.stringify(recyclee));
  await page.close();
});

/* ═════════ UNE PAGE PAR RELEVÉ, ET LES ONGLETS SE CHANGENT DEDANS ═══════════
   CE SCÉNARIO AFFIRMAIT LE CONTRAIRE — « les onglets partent ensemble » — et
   c'était alors la règle : une page Twitch par onglet, quatre à la fois, pour
   tenir sous la retenue du voile. La console d'un utilisateur a montré ce que
   chacune de ces pages demandait en se chargeant : UN lot, cinq opérations —
   payés, offerts, mobiles, tous, expirés. Chaque page rapatriait les cinq
   listes pour n'en afficher qu'une, et chacune passait le contrôle d'intégrité
   de Twitch — celui qui, ce jour-là, refusait tout.

   ON CHARGE DONC UNE FOIS, ET ON CLIQUE. Ce qui se mesure ici : une seule page
   chargée, jamais deux iframes à la fois, les onglets suivants lus « par
   bascule », et le repli — une page par onglet, l'un après l'autre — quand la
   page n'offre pas d'onglet à cliquer.

   ET ON CLIQUE CE QUE TWITCH DESSINE VRAIMENT. La 4.19.2 cherchait des liens
   « ?tab= » d'après une capture ; la console de l'utilisateur a montré des
   <button role="tab"> sans adresse, et son rapport, quatre onglets « page ».
   Le décor a pris la forme réelle, et les cas f, g, h éprouvent ce qu'un
   bouton sans adresse oblige à prouver : que le clic a pris, et que la place
   cliquée est la bonne. */
scenario('53. Abonnements — une seule page par relevé, l\'étiquette est retenue', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const poser = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { roivandre: { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] } };
    window.__addCard('roivandre', 'G', '400');
  });
  /* Nombre maximal d'iframes /subscriptions coexistant pendant tout le relevé,
     relevé jusqu'à l'horodatage. */
  const suivre = (page) => page.evaluate(async () => {
    let pic = 0;
    const t0 = Date.now(), etapes = history.length;
    while (!localStorage.getItem('tse:substs') && Date.now() - t0 < 20_000) {
      pic = Math.max(pic, [...document.querySelectorAll('iframe')]
        .filter((f) => (f.src || '').includes('/subscriptions')).length);
      await new Promise((r) => setTimeout(r, 50));
    }
    const r = window.tse.panneau.rapport().relevesAbonnements;
    return { pic, chargements: window.__subsChargements || 0,
             lus: (r.onglets || []).map((o) => `${o.onglet}:${o.voie}`),
             preuves: [...new Set((r.onglets || []).map((o) => o.preuve).filter(Boolean))],
             bascule: r.bascule, etapes: history.length - etapes,
             mem: JSON.parse(localStorage.getItem('tse:subs') || '{}') };
  });
  const COURANTS = 'clovo_mrt,etorvyn,omvaldiane,roivandre,zervane';
  const abonnes = (mem) => Object.entries(mem).filter(([, v]) => v[0] === 1)
    .map(([k]) => k).sort().join(',');

  // ── a) profil neuf : les expirés d'abord, dans LA page ; puis un clic chacun
  {
    const page = await freshTwitch(PLAYER, [], '/');
    await poser(page);
    const vu = await suivre(page);
    /* L'ASSERTION QUI PORTE LE CHANGEMENT. Mutant — l'ancienne volée — : pic
       de trois ou quatre, et autant de chargements. */
    ok('une seule page Twitch est chargée pour tout le relevé',
       vu.chargements === 1 && vu.pic === 1, JSON.stringify(vu));
    // Étiquette inconnue : l'onglet des expirés passe d'abord, et c'est lui
    // qu'on charge ; les trois autres s'ouvrent d'un clic.
    /* Mutant — l'ancienne recherche de liens « ?tab= » — : aucun onglet
       trouvé, quatre pages chargées. */
    ok('…les expirés d\'abord, puis chaque onglet d\'un clic dans la même page',
       vu.lus.join(' ') === 'expired:page paid:bascule gifts:bascule mobile:bascule',
       JSON.stringify(vu.lus));
    ok('…chaque clic prouvé par l\'adresse, et aucune bascule abandonnée',
       vu.preuves.join() === 'adresse' && vu.bascule === '',
       JSON.stringify({ preuves: vu.preuves, bascule: vu.bascule }));
    // L'historique est celui de l'onglet entier : trois clics dans le cadre caché y laissaient trois étapes, et « Précédent » n'y faisait rien voir (4.33.0.33).
    ok('…sans laisser une étape dans l\'historique de l\'onglet', vu.etapes === 0, String(vu.etapes));
    /* ET RIEN N'EST PERDU EN ROUTE : les cinq abonnements en cours des trois
       onglets, et pas un expiré de plus — c'est la bascule qu'on éprouve ici,
       celle qui lirait l'onglet d'avant si elle se pressait. */
    ok('…et le relevé est complet, sans un expiré parmi les abonnés',
       abonnes(vu.mem) === COURANTS, abonnes(vu.mem));
    const etiq = await page.evaluate(() => localStorage.getItem('tse:submois'));
    ok('l\'étiquette apprise est mémorisée',
       etiq === 'Nombre total de mois abonné :', String(etiq));
    await page.evaluate(() => window.tse.reset());
    ok('et tse.reset() l\'emporte',
       (await page.evaluate(() => localStorage.getItem('tse:submois'))) === null,
       String(await page.evaluate(() => localStorage.getItem('tse:submois'))));
    await page.close();
  }

  // ── b) étiquette connue : les abonnements en cours passent devant ─────────
  // Ce sont eux que la sidebar affiche, et leur arrivée lève le voile.
  {
    const SU = () => {
      try { localStorage.setItem('tse:submois', 'Nombre total de mois abonné :'); } catch {}
    };
    const page = await freshTwitch(PLAYER, [], '/', SU);
    await poser(page);
    const vu = await suivre(page);
    ok('l\'étiquette connue : les abonnements en cours d\'abord, les expirés à la fin',
       vu.lus.join(' ') === 'paid:page gifts:bascule mobile:bascule expired:bascule'
       && vu.chargements === 1, JSON.stringify(vu));
    await wait(page, 400);
    const mem = await page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));
    ok('et l\'ancienneté est lue quand même', mem.roivandre?.[2] === 4,
       JSON.stringify(mem.roivandre));
    await page.close();
  }

  // ── c) une page sans onglets à cliquer : on recharge, un onglet à la fois ─
  // Le filet. Si Twitch cessait de présenter ses onglets comme des onglets, le
  // relevé ne doit rien perdre — il redevient ce qu'il était, en séquence.
  {
    const SANS = () => { window.__subsSansBascule = true; };
    const page = await freshTwitch(PLAYER, [], '/', SANS);
    await poser(page);
    const vu = await suivre(page);
    ok('sans onglet à cliquer, chaque onglet a sa page — une à la fois',
       vu.chargements === 4 && vu.pic === 1
       && vu.lus.every((x) => x.endsWith(':page')), JSON.stringify(vu));
    /* LA 4.19.2 SE TAISAIT ICI. Mutant — la raison non consignée — : le
       rapport dit quatre « page » et rien d'autre. */
    ok('…et le rapport dit pourquoi : aucun onglet dans la page',
       vu.bascule === 'aucun onglet dans la page', JSON.stringify(vu.bascule));
    ok('…et le relevé reste complet', abonnes(vu.mem) === COURANTS, abonnes(vu.mem));
    await page.close();
  }

  // ── d) une page qui redessine LENTEMENT après le clic ────────────────────
  /* Deux secondes entre le changement d'adresse et le nouveau panneau — plus
     que la stabilité exigée d'une liste (900 ms au banc). Pendant ce temps,
     ce sont les cartes de l'onglet D'AVANT qui sont à l'écran : les expirés,
     sur un profil neuf. Mutant — le refus des cartes identiques à l'onglet
     précédent retiré — : les trois expirés sont lus comme « Vos abonnements »,
     et dorés. */
  {
    const LENT = () => { window.__subsRedessin = 2_000; };
    const page = await freshTwitch(PLAYER, [], '/', LENT);
    await poser(page);
    const vu = await suivre(page);
    ok('une page lente à redessiner ne fait pas lire l\'onglet d\'avant',
       abonnes(vu.mem) === COURANTS && vu.chargements === 1,
       JSON.stringify({ abonnes: abonnes(vu.mem), lus: vu.lus }));
    /* ET LE RAPPORT NE LES COMPTE PAS NON PLUS. Pendant ces deux secondes, les
       cartes de l'onglet d'avant sont à l'écran ; les compter au « plus haut
       atteint » ferait écrire « 3 carte(s) · 1 chaîne(s) » pour les offerts. */
    const lignes = await page.evaluate(() =>
      (window.tse.panneau.rapport().relevesAbonnements.onglets || [])
        .map((o) => ({ onglet: o.onglet, cartes: o.cartes, logins: o.logins })));
    ok('…et chaque onglet annonce exactement les cartes qu\'il a lues',
       lignes.length === 4 && lignes.every((o) => o.cartes === o.logins),
       JSON.stringify(lignes));
    await page.close();
  }

  // ── e) des liens qui ne changent pas d'onglet ────────────────────────────
  /* Le clic part, l'adresse ne bouge pas. Le relevé l'apprend en
     SUBS_PAGE_SWITCH, note la bascule refusée, et recharge — pour cet
     onglet et tous les suivants, sans réessayer. */
  {
    const MUET = () => { window.__subsClicMuet = true; };
    const page = await freshTwitch(PLAYER, [], '/', MUET);
    await poser(page);
    const vu = await suivre(page);
    ok('un clic qui ne change rien fait recharger, sans rien perdre',
       abonnes(vu.mem) === COURANTS
       && vu.lus.join(' ') === 'expired:page paid:bascule refusée paid:page gifts:page mobile:page',
       JSON.stringify({ abonnes: abonnes(vu.mem), lus: vu.lus }));
    ok('…et le rapport dit que l\'onglet n\'a pas changé',
       /^l'onglet n'a pas changé en \d+ ms$/.test(vu.bascule || ''), JSON.stringify(vu.bascule));
    await page.close();
  }

  // ── f) l'onglet change, l'adresse NON ────────────────────────────────────
  /* Rien ne dit encore si le vrai Twitch tient son adresse à jour quand on
     clique un onglet. S'il ne le fait pas, le bouton cliqué devenu « choisi »
     est le seul témoin. Mutant — ce témoin retiré — : chaque clic est refusé
     et la page rechargée quatre fois. */
  {
    const FIXE = () => { window.__subsAdresseFixe = true; };
    const page = await freshTwitch(PLAYER, [], '/', FIXE);
    await poser(page);
    const vu = await suivre(page);
    ok('une adresse qui ne suit pas le clic : aria-selected suffit, une seule page',
       vu.chargements === 1
       && vu.lus.join(' ') === 'expired:page paid:bascule gifts:bascule mobile:bascule'
       && vu.preuves.join() === 'aria-selected',
       JSON.stringify({ lus: vu.lus, preuves: vu.preuves, chargements: vu.chargements }));
    ok('…et le relevé est complet, sans un expiré parmi les abonnés',
       abonnes(vu.mem) === COURANTS, abonnes(vu.mem));
    await page.close();
  }

  // ── g) Twitch AJOUTE un onglet, en deuxième place ────────────────────────
  /* Adresse muette, étiquette connue : la page s'ouvre sur « Vos abonnements »,
     premier à sa place comme avant, et le choisi le confirme. Tout ce qui suit
     est décalé d'un cran. Seul le compte des onglets le voit. Mutant — le
     compte retiré — : le deuxième bouton, le nouveau, est lu comme les
     abonnements offerts, et sa chaîne dorée. */
  {
    const PLUS = () => {
      window.__subsAdresseFixe = true;
      window.__subsOngletEnPlus = true;
      try { localStorage.setItem('tse:submois', 'Nombre total de mois abonné :'); } catch {}
    };
    const page = await freshTwitch(PLAYER, [], '/', PLUS);
    await poser(page);
    const vu = await suivre(page);
    ok('un septième onglet : on ne clique pas, on recharge — et on le dit',
       vu.bascule === '7 onglet(s) dans la page, 6 attendus'
       && vu.lus.every((x) => x.endsWith(':page')),
       JSON.stringify({ bascule: vu.bascule, lus: vu.lus }));
    ok('…et rien d\'étranger n\'est doré', abonnes(vu.mem) === COURANTS, abonnes(vu.mem));
    await page.close();
  }

  // ── h) Twitch RÉORDONNE ses onglets ──────────────────────────────────────
  /* Six onglets, mais les expirés en tête et les payés en queue. Profil neuf :
     la page s'ouvre sur les expirés, que la page dit choisis en PREMIÈRE
     place — là où l'ordre connu attend « Vos abonnements ». Mutant — le
     contrôle du choisi retiré — : le premier bouton est cliqué pour « paid »,
     c'est celui des expirés, déjà choisi, et ses cartes finissent dorées. */
  {
    const ORDRE = () => {
      window.__subsAdresseFixe = true;
      window.__subsOrdre = ['expired', 'gifts', 'mobile', 'turbo', 'other', 'paid'];
    };
    const page = await freshTwitch(PLAYER, [], '/', ORDRE);
    await poser(page);
    const vu = await suivre(page);
    ok('des onglets réordonnés : la place ne s\'accorde pas, on recharge',
       vu.bascule === 'la page dit choisi l\'onglet n° 1, « expired » attendu'
       && vu.lus.every((x) => x.endsWith(':page')),
       JSON.stringify({ bascule: vu.bascule, lus: vu.lus }));
    ok('…et pas un expiré n\'est doré', abonnes(vu.mem) === COURANTS, abonnes(vu.mem));
    await page.close();
  }

  // ── i) deux onglets échangés, et l'adresse le dit ────────────────────────
  /* « offerts » et « mobiles » permutés : « Vos abonnements » reste premier,
     le choisi est à sa place, le compte est juste — aucune preuve d'avant le
     clic ne voit rien. Le bouton cliqué pour les offerts devient bien le
     choisi, mais l'adresse, elle, dit « mobile ». Mutant — l'adresse partie
     ailleurs n'est plus un démenti — : chaque chaîne prend l'origine de
     l'autre. */
  {
    const ECHANGE = () => {
      window.__subsOrdre = ['paid', 'mobile', 'gifts', 'turbo', 'other', 'expired'];
      try { localStorage.setItem('tse:submois', 'Nombre total de mois abonné :'); } catch {}
    };
    const page = await freshTwitch(PLAYER, [], '/', ECHANGE);
    await poser(page);
    const vu = await suivre(page);
    ok('une adresse qui nomme un autre onglet dément le clic, et le rapport la cite',
       vu.bascule === 'l\'adresse dit « mobile », « gifts » attendu'
       && vu.lus.join(' ') === 'paid:page gifts:bascule refusée gifts:page mobile:page expired:page',
       JSON.stringify({ bascule: vu.bascule, lus: vu.lus }));
    ok('…et chaque chaîne garde son origine',
       vu.mem.zervane?.[4] === 'mobile' && vu.mem.clovo_mrt?.[4] === 'gifts',
       JSON.stringify({ zervane: vu.mem.zervane, clovo_mrt: vu.mem.clovo_mrt }));
    await page.close();
  }
});

scenario('54. Abonnements — l\'origine est retenue, la teinte reste l\'or', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] },  // payant
      clovo_mrt:  { id: '5', createdAt: h, viewers: 150, game: 'G', tags: [] },  // offert
      zervane:    { id: '6', createdAt: h, viewers: 840, game: 'G', tags: [] },  // mobile
      inconnue:   { id: '4', createdAt: h, viewers: 900, game: 'G', tags: [] },
    };
    for (const l of ['omvaldiane', 'clovo_mrt', 'zervane', 'inconnue']) {
      window.__addCard(l, 'G', '100');
    }
  });
  await attendre(page, () => !!localStorage.getItem('tse:substs'));
  await wait(page, 500);

  const mem = await page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));
  // L'origine est le CINQUIÈME champ de la forme compacte. Aucune interface ne
  // s'en sert — la teinte par origine a été essayée puis retirée — mais elle
  // est relevée sans requête supplémentaire et tse.subs() la montre.
  ok('l\'onglet d\'origine est mémorisé', mem.omvaldiane?.[4] === 'paid',
     JSON.stringify(mem.omvaldiane));
  ok('un abonnement offert le sait', mem.clovo_mrt?.[4] === 'gifts', JSON.stringify(mem.clovo_mrt));
  ok('un abonnement mobile aussi', mem.zervane?.[4] === 'mobile', JSON.stringify(mem.zervane));
  ok('les expirés ne posent pas d\'origine', !!mem.ansevaldorine && !mem.ansevaldorine[4],
     JSON.stringify(mem.ansevaldorine));
  ok('et tse.subs() la rend lisible',
     (await page.evaluate(() => window.tse.subs().find(e => e.login === 'clovo_mrt')?.origine))
       === 'gifts');

  // L'OR POUR TOUS, quelle que soit l'origine : c'est ce que l'interface dit.
  const teinte = (login) => page.evaluate((l) => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === l);
    return c ? getComputedStyle(c).getPropertyValue('--tse-sub-or').trim() : null;
  }, login);
  const teintes = [await teinte('omvaldiane'), await teinte('clovo_mrt'), await teinte('zervane')];
  ok('les trois origines portent le même or', new Set(teintes).size === 1,
     JSON.stringify(teintes));
  ok('et c\'est bien de l\'or', /255,\s*196,\s*92/.test(teintes[0] || ''), String(teintes[0]));
  ok('aucune carte ne porte d\'attribut d\'origine',
     await page.evaluate(() => document.querySelectorAll('[data-tse-sub-src]').length) === 0);
  await page.close();
});

scenario('55. Abonnements — l\'anneau suit l\'avatar, quelle que soit sa forme', async () => {
  // Twitch ne rend pas toujours le même markup d'avatar : avatarOf() en
  // couvre cinq formes. Le CSS n'en recopiait que trois — d'où un anneau
  // présent sur une carte et absent sur sa voisine, pour la même raison
  // invisible : un <figure> ici, un simple <div class="tw-avatar"> là.
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const NU = () => {
    window.__noSubsPage = true;
    // Quatre cartes, quatre formes d'avatar. La dernière — hors du bloc
    // habituel ET sans <figure> — est celle qu'aucun sélecteur de la feuille
    // de style n'atteignait : c'est la quatrième branche de avatarOf().
    window.__avatarNu = ['clovo_mrt', 'domingo'];
    window.__avatarStories = ['hasanabi', 'domingo'];
    try {
      localStorage.setItem('tse:subs', JSON.stringify({
        etorvyn: [1, Date.now()], clovo_mrt: [1, Date.now()],
        hasanabi: [1, Date.now()], domingo: [1, Date.now()],
      }));
    } catch { /* stockage refusé : le test échouera, et c'est correct */ }
  };
  const page = await freshTwitch(PLAYER, [], '/', NU);
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      etorvyn:   { id: '3', createdAt: h, viewers: 2600, game: 'G', tags: [] },
      clovo_mrt: { id: '5', createdAt: h, viewers: 174,  game: 'G', tags: [] },
      hasanabi:  { id: '7', createdAt: h, viewers: 29800, game: 'G', tags: [] },
      domingo:   { id: '8', createdAt: h, viewers: 14200, game: 'G', tags: [] },
    };
    window.__addCard('etorvyn', 'G', '2,6 k');
    window.__addCard('clovo_mrt', 'G', '174');
    window.__addCard('hasanabi', 'G', '29,8 k');
    window.__addCard('domingo', 'G', '14,2 k');
  });
  await wait(page, 1800);

  const anneau = (login) => page.evaluate((l) => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === l);
    if (!c) return null;
    // La cascade COMPLÈTE de avatarOf() : c'est elle qui fait autorité sur
    // « où est l'avatar », et c'est elle que la décoration doit suivre.
    const av = c.querySelector('.side-nav-card__avatar figure')
            || c.querySelector('.side-nav-card__avatar .tw-avatar')
            || c.querySelector('figure.tw-avatar')
            || c.querySelector('.tw-avatar')
            || c.querySelector('img.tw-image-avatar')?.closest('figure, .tw-avatar, div');
    if (!av) return { forme: 'introuvable' };
    /* L'anneau et le souffle sont le décor de l'avatar depuis la 4.25.0.9 —
       un élément posé DANS l'avatar que avatarOf() désigne : c'est donc là,
       et nulle part ailleurs, qu'on le cherche. */
    const decor = av.querySelector(':scope > .tse-sub-deco');
    const tour = decor?.querySelector(':scope > .tse-sub-deco__anneau > span');
    const souffle = decor ? [...decor.querySelectorAll(':scope > .tse-sub-deco__souffle > span')] : [];
    return {
      forme:  av.tagName.toLowerCase(),
      anneau: !!decor && getComputedStyle(decor).display !== 'none',
      anim:   tour ? getComputedStyle(tour).animationName : 'none',
      halo:   souffle.map((e) => getComputedStyle(e).animationName).join(',') || 'none',
      decors: c.querySelectorAll('.tse-sub-deco').length,
    };
  }, login);

  const avecFigure = await anneau('etorvyn');
  const sansFigure = await anneau('clovo_mrt');
  const horsBloc  = await anneau('hasanabi');
  ok('le harnais sert bien trois formes différentes',
     avecFigure?.forme === 'figure' && sansFigure?.forme === 'div'
     && horsBloc?.forme === 'figure',
     JSON.stringify([avecFigure?.forme, sansFigure?.forme, horsBloc?.forme]));
  ok('l\'avatar enveloppé d\'un <figure> porte l\'anneau',
     avecFigure?.anneau === true && avecFigure?.anim === 'tse-sub-turn',
     JSON.stringify(avecFigure));
  ok('celui qui n\'en a pas le porte aussi',
     sansFigure?.anneau === true && sansFigure?.anim === 'tse-sub-turn',
     JSON.stringify(sansFigure));
  ok('et son halo respire de même', sansFigure?.halo === 'tse-sub-souffle-creux,tse-sub-souffle-plein',
     JSON.stringify(sansFigure));
  // LE cas signalé : un avatar rendu hors du bloc habituel — une chaîne qui
  // publie des stories — n'avait pas d'anneau, alors que sa voisine en avait un.
  ok('et celui qui est rendu hors du bloc habituel aussi',
     horsBloc?.anneau === true && horsBloc?.anim === 'tse-sub-turn',
     JSON.stringify(horsBloc));
  ok('avec son halo', horsBloc?.halo === 'tse-sub-souffle-creux,tse-sub-souffle-plein', JSON.stringify(horsBloc));
  // LA forme qu'aucun sélecteur n'atteignait : hors du bloc ET sans <figure>.
  const nulPart = await anneau('domingo');
  ok('et celui qui cumule les deux différences aussi',
     nulPart?.anneau === true && nulPart?.anim === 'tse-sub-turn', JSON.stringify(nulPart));
  // La marque suit l'avatar, et elle est UNIQUE dans la carte : une carte
  // recyclée ne doit pas garder l'ancienne.
  ok('une seule marque d\'avatar par carte, et un seul décor',
     await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
       .every(c => c.querySelectorAll('.tse-sub-avatar').length <= 1
                && c.querySelectorAll('.tse-sub-deco').length <= 1)));
  // La marque doit TOMBER quand la carte cesse d'être abonnée — sinon un
  // anneau doré survivrait sur une chaîne quelconque, la carte ayant été
  // recyclée par React.
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find(x => x.dataset.tseLogin === 'etorvyn');
    c.querySelector('a[href="/etorvyn"]').setAttribute('href', '/recyclee');
  });
  await wait(page, 600);
  ok('et elle tombe quand la carte change de chaîne, son décor avec elle',
     await page.evaluate(() => {
       const c = [...document.querySelectorAll('.side-nav-card')]
         .find(x => x.dataset.tseLogin === 'recyclee');
       return !!c && c.querySelectorAll('.tse-sub-avatar').length === 0
         && c.querySelectorAll('.tse-deco').length === 0;
     }));
  await page.close();
});

scenario('57. Mémoire — un abonnement en cours passe avant un abonnement révolu', async () => {
  // Depuis que l'onglet des expirés est lu, des dizaines d'entrées arrivent
  // dans la même milliseconde que les abonnements en cours. Trier la purge sur
  // la seule date perdait alors des abonnements ACTIFS — ceux qui portent le
  // tri, la pastille et le style — au profit de révolus qui ne nourrissent
  // qu'un badge au survol.
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const TROP = () => {
    window.__noSubsPage = true;
    const m = {};
    const t = Date.now();
    // 420 révolus, au-delà de la borne de 400, tous datés du même instant.
    for (let i = 0; i < 420; i++) m['revolu' + i] = [0, t, 3, 1];
    // Et cinq abonnements EN COURS, noyés dedans.
    for (let i = 0; i < 5; i++) m['actif' + i] = [1, t];
    try { localStorage.setItem('tse:subs', JSON.stringify(m)); } catch {}
  };
  const page = await freshTwitch(PLAYER, [], '/', TROP);
  await wait(page, 1200);
  const vue = await page.evaluate(() => window.tse.subs());
  const actifs = vue.filter(e => e.sub).map(e => e.login).sort();
  ok('la mémoire est bien ramenée sous la borne', vue.length <= 400, String(vue.length));
  ok('et les cinq abonnements en cours ont tous survécu',
     actifs.join(',') === 'actif0,actif1,actif2,actif3,actif4', JSON.stringify(actifs));
  await page.close();
});

scenario('75. Abonnements — un relevé vide et une session expirée ne sont pas la même chose', async () => {
  /* LA CAUSE N°1 D'UN RELEVÉ VIDE CHEZ QUELQU'UN QUI A DES ABONNEMENTS : la
     page /subscriptions exige d'être connecté, et Twitch renvoie ailleurs
     quand la session a expiré. L'extension rendait alors une liste vide —
     rigoureusement indiscernable de « vous n'avez aucun abonnement ». Deux
     verdicts opposés sous la même apparence, et rien nulle part pour trancher.

     DEUX FORMES, ET ELLES NE SE RÉPARENT PAS PAREIL :
       — la page répond, mais ailleurs. Le chemin est LISIBLE, et il porte
         l'information : « /login » dit une session expirée ;
       — la page n'est même pas lisible. `contentWindow.location` jette une
         SecurityError, et on ne sait rien de plus que « ce n'est pas nous ».

     Sur la première, la simulation mérite un mot. Une redirection HTTP servie
     par le harnais n'arrive nulle part — la cible du 302 n'est pas
     ré-interceptée —, et chaque moteur en fait autre chose. Le document servi
     change donc son propre chemin par `history.replaceState` :
     l'observable dont dépend le produit — `contentWindow.location.pathname`,
     même origine, différent de '/subscriptions' — est reproduit exactement,
     et c'est le seul observable qu'il lise. Pour la seconde, le document est
     servi en bac à sable (« Content-Security-Policy: sandbox ») : son origine
     est opaque, et le lire jette une SecurityError, sous les deux moteurs. */
  const relever = async (mode, connus = 0) => {
    const page = await browser.newPage();
    page.on('pageerror', () => {});
    /* La mémoire d'avant le relevé. C'est elle qui décide si « rien
       trouvé » est une panne ou le compte de quelqu'un sans abonnement. */
    await page.addInitScript((n) => {
      try {
        const m = {};
        for (let i = 0; i < n; i++) m['abo' + i] = [1, Date.now()];
        localStorage.setItem('tse:subs', JSON.stringify(m));
      } catch { /* stockage refusé */ }
    }, connus);
    await page.route('https://www.twitch.tv/**', (route) => {
      const url = route.request().url();
      const name = url.split('/').pop().split('?')[0];
      if (name.endsWith('.js')) {
        return route.fulfill({ contentType: 'application/javascript; charset=utf-8',
                               body: fileText(name) });
      }
      if (url.includes('/subscriptions')) {
        return mode === 'chemin'
          ? route.fulfill({ contentType: 'text/html; charset=utf-8',
              body: '<!doctype html><meta charset="utf-8">'
                  + '<script>history.replaceState(null, "", "/login");</script>' })
          : route.fulfill({ contentType: 'text/html; charset=utf-8',
              headers: { 'content-security-policy': 'sandbox' },
              body: '<!doctype html><meta charset="utf-8">' });
      }
      return route.fulfill({ contentType: 'text/html; charset=utf-8',
                             body: fileText('page.html') });
    });
    await page.route('https://static-cdn.jtvnw.net/**',
                     (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
    await page.goto('https://www.twitch.tv/alpha');
    await page.evaluate(() => {
      const h = new Date(Date.now() - 3600_000).toISOString();
      window.__fx = { alpha: { id: 'a', createdAt: h, viewers: 1000, game: 'Art', tags: [] } };
      window.__addCard('alpha', 'Art', '1 k');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
    /* ON ATTEND LA FIN DU RELEVÉ, pas sa première erreur. La rédaction
       précédente lisait le journal dès qu'une entrée `abonnements` paraissait,
       c'est-à-dire au premier onglet renvoyé — donc AVANT le verdict d'ensemble,
       qui ne se rend qu'à la fin. Elle faisait échouer l'assertion qui le
       cherche, et surtout elle rendait VIDE celle qui vérifie son silence : on
       constatait une absence qui n'avait pas encore eu lieu.
       L'horodatage est écrit juste avant ce verdict, dans le même bloc
       synchrone : le voir frais, c'est savoir que le relevé est allé au bout. */
    const t0 = await page.evaluate(() => {
      const t = Date.now();
      window.tse.subs.refresh();
      return t;
    });
    await attendre(page,
      (d) => window.tse.panneau.rapport().relevesAbonnements.horodatage >= d, 30_000, t0);
    const abo = await page.evaluate(() => window.tse.panneau.rapport().erreurs
      .filter(e => e.source === 'abonnements').map(e => ({ m: e.message, d: e.detail })));
    await page.close();
    return abo;
  };

  const parChemin = await relever('chemin', 3);
  ok('une session expirée est NOMMÉE, avec le chemin où Twitch a renvoyé',
     parChemin.some(e => /renvoyé vers \/login/.test(e.m)), JSON.stringify(parChemin));
  ok('…et l\'onglet fautif est nommé — trois onglets sont relevés, trois verdicts possibles',
     parChemin.some(e => /onglet « \w+ »/.test(e.m)), JSON.stringify(parChemin.map(e => e.m)));
  ok('…et le détail oriente vers la bonne réparation',
     parChemin.some(e => /session expirée/.test(e.d || '')),
     JSON.stringify(parChemin.map(e => e.d)));

  /* ── LE VERDICT DU RELEVÉ ENTIER, ET SON SILENCE ─────────────────────────
     Une première rédaction consignait « onglet vide » pour CHAQUE onglet sans
     carte. L'onglet « mobile » l'est pour presque tout le monde — les
     abonnements achetés dans une application mobile sont rares — et le premier
     rapport reçu portait donc une ligne rouge qui ne disait rien. Un journal
     qu'on apprend à ignorer ne sert plus. Le verdict ne se rend qu'à la fin,
     et seulement quand les deux chiffres se contredisent. */
  ok('un relevé entier sans résultat est signalé QUAND on connaissait des abonnements',
     parChemin.some(e => /relevé complet sans résultat, 3 abonnement\(s\)/.test(e.m)),
     JSON.stringify(parChemin.map(e => e.m)));

  const sansMemoire = await relever('chemin', 0);
  ok('…et il se TAIT pour un compte sans abonnement, où « rien » est la bonne réponse',
     !sansMemoire.some(e => /relevé complet sans résultat/.test(e.m)),
     JSON.stringify(sansMemoire.map(e => e.m)));
  ok('…sans pour autant taire la redirection, qui reste une panne dans les deux cas',
     sansMemoire.some(e => /renvoyé vers \/login/.test(e.m)),
     JSON.stringify(sansMemoire.map(e => e.m)));

  const parOrigine = await relever('opaque');
  ok('un cadre devenu illisible est distingué d\'un cadre qui répond ailleurs',
     parOrigine.some(e => /origine illisible/.test(e.m))
     && !parOrigine.some(e => /renvoyé vers/.test(e.m)), JSON.stringify(parOrigine));
  ok('…et il nomme l\'exception, qui est tout ce qu\'on sait de lui',
     parOrigine.some(e => /SecurityError/.test(e.d || '')),
     JSON.stringify(parOrigine.map(e => e.d)));
});

/* ═════════ UN SÉLECTEUR MORT NE DOIT PAS RENDRE « ZÉRO » EN SILENCE ══════
   LE RAPPORT : « le système de récupération des abonnements ne fonctionne
   plus, je fais le bouton et rien ne se passe. » Le relevé tournait pourtant —
   horodatage à jour, « en attente : false » — et rendait ZÉRO sur un compte
   qui portait douze abonnements une heure plus tôt.

   LE GARDE-FOU EXISTAIT, ET IL ÉTAIT AVEUGLE. Il jugeait sur la MÉMOIRE :

       if (!trouves.length) { const connus = …; if (connus) erreurs.noter(…) }

   « zéro trouvé, zéro connu » étant le compte de quelqu'un sans abonnement, il
   se taisait — et la mémoire venait justement d'être effacée. Deux pannes
   rendaient le même chiffre, et une seule était dite.

   LA PAGE SAIT MIEUX QUE NOUS, ET C'EST LE SEUL TÉMOIN QUI TIENNE. Un onglet
   qui s'est AFFICHÉ — sa barre latérale est là, donc l'application de Twitch
   est debout — et où le sélecteur n'accroche RIEN ne décrit pas un compte
   vide. Ce verdict ne dépend d'aucune mémoire, donc aucun effacement ne peut
   l'aveugler.

   PUIS UN SECOND RAPPORT A MONTRÉ QU'IL Y AVAIT DEUX CAUSES, PAS UNE. La page
   affichait, en toutes lettres, « Impossible d'afficher vos abonnements pour
   le moment » : sa PROPRE requête avait échoué. Zéro carte, page parfaitement
   rendue, et notre sélecteur parfaitement valide. Accuser le sélecteur là
   aurait envoyé la recherche exactement du mauvais côté.

   D'OÙ LE TÉMOIN SUPPLÉMENTAIRE : ce que Twitch a ÉCRIT à la place des
   cartes. Quand il écrit quelque chose, on le recopie et on s'arrête là —
   aucune déduction de notre part ne vaut la phrase de la page. Les deux décors
   ci-dessous ne diffèrent QUE par cela, et le relevé doit les séparer. */
scenario('127. Abonnements — zéro carte, deux causes, et le relevé les sépare', async () => {

  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const amorcer = () => {
    /* MÉMOIRE VIDE, comme après un « Effacer l'historique » — la condition
       exacte dans laquelle l'ancien garde-fou se taisait. */
    localStorage.clear();
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('omvaldiane', 'G', '500');
  };
  const relever = async (p) => {
    await p.evaluate(amorcer);
    await attendre(p, () => !!localStorage.getItem('tse:substs'), 25_000);
    return p.evaluate(() => {
      const r = window.tse.panneau.rapport();
      return { onglets: r.relevesAbonnements.onglets || [],
               connus: window.tse.panneau('subs').lignes.length,
               erreurs: r.erreurs.map((e) => `${e.message || ''} ${e.detail || ''}`) };
    });
  };

  /* ── 1. LE SÉLECTEUR MORT ────────────────────────────────────────────────
     Twitch renomme son attribut : la page rend EXACTEMENT les mêmes cartes,
     sous un autre nom, et n'écrit aucun message. */
  const RENOMME = () => { window.__subCardAttr = 'subscription-card-v2'; };
  const pageMorte = await freshTwitch(PLAYER, [], '/', RENOMME);
  const vu = await relever(pageMorte);

  /* CE QUE LE BILAN DOIT PORTER, et c'est lui qui rend les pannes
     distinguables : une page qui n'a jamais chargé n'a pas montré sa barre ;
     une page affichée, barre présente, zéro carte, est autre chose. */
  const affiches = vu.onglets.filter((o) => o.charge && o.barre && o.noeuds > 0);
  ok('le bilan dit, onglet par onglet, ce que la page a montré',
     vu.onglets.length >= 3 && affiches.length >= 1,
     JSON.stringify(vu.onglets));
  ok('…les onglets se sont bien affichés, et n\'ont rendu aucune carte',
     affiches.length >= 1 && affiches.every((o) => o.cartes === 0),
     JSON.stringify(affiches));
  /* L'ASSERTION QUI TIENT TOUT : la mémoire est vide, donc l'ancien verdict se
     taisait. Le nouveau parle quand même, parce qu'il regarde la page. */
  ok('…et le relevé le DIT, alors même que la mémoire était vide',
     vu.connus === 0
     && vu.erreurs.some((e) => /aucun ne rend/.test(e) && /subscription-card/.test(e)),
     JSON.stringify(vu.erreurs));
  /* ── ET IL LE DIT SANS RECOPIER LA LISTE ────────────────────────────────
     Les cartes sont là, sous un autre nom : le panneau EST la liste des
     abonnements. Sa « phrase » verserait les noms des chaînes suivies dans un
     rapport qui promet de n'en porter aucune — c'est ce que faisait la lecture
     de `main` jusqu'à la 4.19.1. On compte les liens de chaînes à la place, et
     ce nombre suffit à désigner le sélecteur. */
  const NOMS = /omvaldiane|roivandre|etorvyn|jelvaine|ansevaldorine|clovo_mrt|zervane/;
  ok('…en désignant le sélecteur par les liens qu\'il n\'accroche pas',
     vu.erreurs.some((e) => /lien\(s\) de chaîne dans la page, aucun dans une carte/.test(e)),
     JSON.stringify(vu.erreurs));
  ok('…et sans qu\'un seul nom de chaîne ne passe dans le rapport',
     !NOMS.test(JSON.stringify(vu.onglets)) && !NOMS.test(JSON.stringify(vu.erreurs)),
     JSON.stringify({ textes: vu.onglets.map((o) => o.texte), erreurs: vu.erreurs }));
  await pageMorte.close();

  /* ── 2. LA PAGE QUE TWITCH REFUSE DE SERVIR ──────────────────────────────
     Le sélecteur est INTACT. La page s'affiche, et met un message là où les
     cartes auraient dû être. Le relevé rend zéro — correctement — et doit
     recopier la phrase plutôt que d'inventer un coupable. */
  const PHRASE = 'Impossible d\'afficher vos abonnements pour le moment.';
  const REFUS = () => {
    window.__subsMessage = 'Impossible d\'afficher vos abonnements pour le moment.';
  };
  const pageRefus = await freshTwitch(PLAYER, [], '/', REFUS);
  const vu2 = await relever(pageRefus);
  const muets = vu2.onglets.filter((o) => o.charge && o.barre);

  /* LA PHRASE, ET ELLE SEULE : ni le titre ni les libellés des onglets, que
     la page affiche au-dessus et que la 4.19.1 recopiait en tête. */
  ok('la phrase de Twitch est relevée, onglet par onglet',
     muets.length >= 1 && muets.every((o) => o.cartes === 0 && o.texte === PHRASE),
     JSON.stringify(vu2.onglets));
  /* ET ELLE PREND LE PAS SUR NOTRE DÉDUCTION. Sans cette assertion, le relevé
     accuserait son propre sélecteur d'une panne qui ne le concerne pas — et
     c'est précisément la fausse piste que le rapport de terrain a créée. */
  ok('…et le verdict la recopie au lieu d\'accuser notre sélecteur',
     vu2.erreurs.some((e) => e.includes(PHRASE))
     && !vu2.erreurs.some((e) => /ne correspond plus|à revérifier/.test(e)),
     JSON.stringify(vu2.erreurs));
  /* LA BARRE LATÉRALE NE DOIT PAS PARTIR AVEC. La phrase vient de `main` seul :
     un repli sur le document entier verserait la barre — ses en-têtes, et donc
     ses pseudonymes — dans un journal que l'utilisateur nous enverra ensuite.
     « Chaînes suivies » est le premier texte du document : un repli sur `body`
     le ferait apparaître en tête de chaque phrase relevée. */
  ok('…sans emporter avec elle le contenu de la barre latérale',
     muets.every((o) => !/Chaînes suivies|Afficher plus/.test(o.texte)),
     JSON.stringify(muets.map((o) => o.texte)));
  await pageRefus.close();
});

/* ═════════ UN DÉCOR QUI BOUCLE, OU QUI SAUTE ═════════════════════════════
   SIGNALÉ DEPUIS LE TERRAIN, CAPTURE À L'APPUI : « j'aimerais que les effets
   CSS soient parfaitement bouclés, ce qui n'est pas le cas sur le fond de ce
   type de carte ». Le fond de la carte abonnée, quinze secondes le tour.

   TROIS DE SES QUATRE NAPPES N'ARRIVAIENT PAS OÙ ELLES PARTAIENT — 0 % d'un
   côté, 100 % de l'autre — et avec un fond qui ne se répète pas, ce sont deux
   points différents de la carte. Quinze secondes de dérive lente, puis un saut
   sec. La quatrième bouclait déjà : le remède était posé à côté du défaut.

   RIEN NE TENAIT CE CONTRAT. Le banc mesurait la couleur, la vitesse, le plan
   d'empilement de ce décor — jamais sa COUTURE, qui n'existe qu'à une image du
   cycle et qu'aucune capture ne montre. Ce scénario la mesure, et il ne tient
   aucune liste : il demande à chaque animation quelles propriétés elle touche,
   par `getKeyframes()`, et compare le rendu à la première et à la dernière
   image. Une animation ajoutée demain est donc couverte sans qu'on y pense.

   UNE EXCEPTION, ET ELLE SE PROUVE AU LIEU DE S'EXCUSER. Une valeur qui
   diffère aux deux bouts n'est pas forcément une couture : elle peut être
   hors cadre. Ce cas-là n'est pas inscrit sur une liste d'exemptions — il est
   CALCULÉ, en pixels rendus, par l'assertion qui suit. Le jour où il cesse
   d'être vrai, il tombe du côté des coutures. (Il y en avait une seconde,
   l'or du nom qui avançait d'une tuile : il est figé depuis la 4.25.0.9.) */
scenario('137. Le décor de la carte abonnée — chaque cycle revient où il est parti', async () => {
  /* UNE VRAIE CARTE ABONNÉE, depuis la 4.25.0.9 : ses décors sont des
     éléments que le script pose (cf. poserDecor), et une classe posée à la
     main n'en ferait naître aucun. Le relevé d'abonnements est donc posé
     avant le chargement. */
  const page = await fresh();
  await page.evaluate(() => localStorage.setItem('tse:subs', JSON.stringify({ abo: [1, Date.now()] })));
  await page.reload();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { abo: { id: '1', createdAt: h, viewers: 900, game: 'G', tags: [] } };
    window.__addCard('abo', 'G', '900');
  });
  await attendre(page, () => !!document.querySelector('.side-nav-card.tse-sub > .tse-lueur-deco')
    && !!document.querySelector('.tse-sub-avatar > .tse-sub-deco')
    && document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);

  const releve = await page.evaluate(() => {
    const carte = [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'abo');
    if (!carte) return { erreur: 'carte absente' };
    const IGNORE = new Set(['offset', 'computedOffset', 'easing', 'composite']);
    const vues = [];
    for (const a of carte.getAnimations({ subtree: true })) {
      const cible = a.effect.target;
      const pseudo = a.effect.pseudoElement || null;
      const duree = a.effect.getComputedTiming().duration;
      if (!Number.isFinite(duree) || duree <= 0) continue;
      const props = new Set();
      for (const k of a.effect.getKeyframes())
        for (const nom of Object.keys(k)) if (!IGNORE.has(nom)) props.add(nom);
      /* LE DÉBUT D'UN CYCLE, PAS CELUI DE L'HORLOGE : chaque carte a sa phase,
         un retard négatif. Une heure courante de zéro tombe au milieu d'un
         cycle, et la « dernière image » une milliseconde plus loin — sur une
         carte de mille deux cents pixels, une nappe y avance déjà d'un
         dixième de pixel, et c'est elle qu'on aurait mesurée. Et pas le
         PREMIER cycle : avec un retard négatif, son début tombe avant l'heure
         zéro, où l'animation ne s'applique pas encore. On lit le second, qui
         est le même. */
      const retard = a.effect.getTiming().delay || 0;
      const lire = (t) => {
        a.currentTime = retard + duree + t;
        const st = getComputedStyle(cible, pseudo);
        return [...props].map((n) => n.startsWith('--')
          ? st.getPropertyValue(n).trim() : String(st[n]));
      };
      /* LA DERNIÈRE IMAGE, PAS LE REBOUCLAGE : à `duree` exacte le moteur a
         déjà repassé à zéro, et tout paraîtrait boucler. Un centième de
         milliseconde avant, on lit ce que l'œil voit juste avant le saut. */
      const debut = lire(0);
      const fin = lire(duree - 0.01);
      /* UNE VALEUR SE COMPARE TERME PAR TERME, et d'abord comme du texte. Une
         matrice de transformation en porte six : les fondre en une seule
         chaîne dirait « ça diffère » sans dire OÙ.

         PUIS COMME DES NOMBRES : quinze secondes d'interpolation laissent un
         résidu de virgule flottante qui n'est pas une couture. Le
         cinquantième de pixel est large pour ce résidu, et mille fois trop
         serré pour une nappe qui ne reviendrait pas où elle est partie. */
      const couches = (x, y) => {
        if (x === y) return [];
        const a2 = x.split(','), b2 = y.split(',');
        if (a2.length !== b2.length) return [-1];
        const dur = [];
        for (let i = 0; i < a2.length; i++) {
          if (a2[i].trim() === b2[i].trim()) continue;
          // « matrix(0.03769 » : le nombre, sans le nom de la fonction.
          const nombre = (x) => parseFloat(x.replace(/^[^\d.+-]+/, ''));
          const u = nombre(a2[i]), v = nombre(b2[i]);
          if (Number.isFinite(u) && Number.isFinite(v) && Math.abs(u - v) < 0.02) continue;
          dur.push(i);
        }
        return dur;
      };
      vues.push({ nom: a.animationName, duree, props: [...props],
        coutures: [...props].map((n, i) => {
          const dur = couches(debut[i], fin[i]);
          return dur.length ? { prop: n, couches: dur, debut: debut[i], fin: fin[i] } : null;
        }).filter(Boolean) });
    }
    return { vues };
  });

  // Le décor doit EXISTER, sans quoi « aucune couture » serait vrai pour rien.
  const noms = (releve.vues || []).map((v) => v.nom);
  const DECOR = ['tse-lueur-voile', 'tse-lueur-nappe-1', 'tse-lueur-nappe-2', 'tse-lueur-nappe-3',
                 'tse-sub-turn', 'tse-sub-souffle-creux', 'tse-sub-souffle-plein'];
  ok('la carte abonnée porte bien ses animations de décor',
     DECOR.every((n) => noms.includes(n)), JSON.stringify(noms));

  /* LA COUTURE DU FOND — celle qui a été signalée. Chaque nappe est un calque
     qui glisse depuis la 4.25.0.9 : les trois nappes sont celles qui
     sautaient, et c'est ici, et nulle part ailleurs, que le défaut signalé
     reviendrait se déclarer. Le voile de balayage, lui, a le droit de
     différer — l'assertion suivante prouve pourquoi. */
  const nappes = (releve.vues || []).filter((v) => /^tse-lueur-nappe-/.test(v.nom));
  const sautent = nappes.length === 3
    ? nappes.filter((v) => v.coutures.length).map((v) => [v.nom, v.coutures])
    : [['nappes manquantes', nappes.length]];
  ok('la lueur de fond revient exactement où elle est partie, nappe par nappe',
     sautent.length === 0, JSON.stringify({ sautent }));

  /* ET TOUT LE RESTE DU DÉCOR, sans liste à tenir : ce qui reste après
     l'exception calculée plus bas doit être vide. */
  const autres = (releve.vues || [])
    .filter((v) => v.nom !== 'tse-lueur-voile')
    .filter((v) => v.coutures.length);
  ok('…et aucune autre animation du décor ne saute en fin de cycle',
     autres.length === 0, JSON.stringify(autres));

  /* ── L'EXCEPTION : LE BALAYAGE EST HORS CADRE AUX DEUX BOUTS ───────────
     Il ne boucle pas, il n'a pas à boucler : il traverse la carte une fois par
     cycle et attend le suivant en coulisse. « En coulisse » n'est pas une
     opinion — on mesure la boîte RENDUE du calque, transformation comprise,
     contre celle de la lueur, et on exige qu'elles ne se touchent pas. Le
     retour au départ est sec, et il ne se voit pas parce qu'il se fait
     entièrement en dehors. */
  const balayage = await page.evaluate(() => {
    const carte = [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'abo');
    const voile = carte?.querySelector(':scope > .tse-lueur-deco > span:first-child');
    const a = voile?.getAnimations().find((x) => x.animationName === 'tse-lueur-voile');
    if (!a) return { erreur: 'lueur absente' };
    const cadre = voile.parentElement.getBoundingClientRect();
    const ou = (t) => {
      a.currentTime = t;
      const r = voile.getBoundingClientRect();
      return { W: +cadre.width.toFixed(1), gauche: +(r.left - cadre.left).toFixed(1),
               droite: +(r.right - cadre.left).toFixed(1) };
    };
    const d = a.effect.getComputedTiming().duration;
    return { debut: ou(0), fin: ou(d - 1) };
  });
  const dehors = (x) => x && (x.droite <= 0 || x.gauche >= x.W);
  ok('le balayage est entièrement hors de la carte à la première image comme à la dernière',
     dehors(balayage.debut) && dehors(balayage.fin),
     JSON.stringify(balayage));

  /* ── L'OR DU NOM NE BOUGE PLUS (4.25.0.9) ───────────────────────────────
     Son reflet avançait d'exactement une tuile par cycle, et c'était la
     seconde exception de ce scénario. Il est FIGÉ, par décision : un dégradé
     découpé au texte ne se déplace qu'en se repeignant. On vérifie donc qu'il
     n'a plus d'animation, et qu'il reste à l'origine de son dégradé. */
  const or = await page.evaluate(() => {
    const nom = [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'abo')?.querySelector('p.tse-nom');
    if (!nom) return { erreur: 'nom absent' };
    const st = getComputedStyle(nom);
    return { anime: st.animationName, x: st.backgroundPositionX, taille: parseFloat(st.backgroundSize) };
  });
  ok('l\'or du nom est figé à l\'origine de son dégradé',
     or.anime === 'none' && parseFloat(or.x) === 0 && or.taille === 300, JSON.stringify(or));
  await page.close();
});

/* ═════════ DEUX ONGLETS TWITCH NE RELÈVENT PAS DEUX FOIS ═════════════════
   QUESTION VENUE DU TERRAIN : « le relevé d'abonnement se fait dès
   l'initialisation ? » La réponse mesurée est NON dans le cas courant — le
   garde de période rend la main sans rien charger — et OUI dans deux cas qui
   le méritent : une extension fraîchement installée, et un relevé plus vieux
   que la période choisie.

   MAIS LA QUESTION EN A OUVERT UNE AUTRE, et celle-là cachait un défaut.
   L'horodatage est écrit à la FIN du relevé, et c'est voulu : il veut dire
   « un relevé est allé à son terme », et quiconque le lit doit trouver le
   résultat déjà en mémoire. Entre le début et la fin, il vaut donc encore
   l'ancienne date — et une seconde page Twitch qui démarre pendant ce temps
   la lit, la croit périmée, et part à son tour.

   MESURÉ : deux onglets ouverts ensemble sur un profil neuf chargeaient HUIT
   pages de Twitch en cachette au lieu de quatre. Une session restaurée à cinq
   onglets en aurait chargé vingt.

   POURQUOI CE SCÉNARIO SERT SA PROPRE PAGE, et c'est le point qui a failli
   me faire conclure l'inverse. Tout ce banc travaille en `file://`, où CHAQUE
   PAGE A SON PROPRE `localStorage` : deux pages y sont deux mondes, aucune ne
   voit l'horodatage de l'autre, et le défaut y est donc à la fois invisible
   et impossible à corriger. Ma première mesure a montré « huit iframes » avec
   le correctif en place, et j'ai cru le correctif inopérant — alors que le
   décor ne pouvait rien mesurer du tout.

   Il faut donc une ORIGINE, et une seule pour les deux pages : un serveur
   local, et deux onglets du MÊME contexte — `browser.newPage()` en ouvre un
   par page, ce qui recloisonne le stockage et reproduit le même piège. */
scenario('141. Abonnements — deux onglets ouverts ensemble ne relèvent qu\'une fois', async () => {
  const { createServer } = await import('node:http');
  const { extname } = await import('node:path');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
                  '.json': 'application/json', '.css': 'text/css' };
  const serveur = createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
    try {
      const corps = readFileSync(join(SUPPORT, rel));
      res.writeHead(200, { 'Content-Type': TYPES[extname(rel)] || 'application/octet-stream' });
      res.end(corps);
    } catch { res.writeHead(404); res.end('non'); }
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${serveur.address().port}/page.html`;

  /* UNE PAGE PAR RELEVÉ, depuis la 4.19.2 : les onglets se lisent dans la
     même, d'un clic — et les pages de ce serveur ne rendant rien, le relevé
     s'arrête d'ailleurs au premier garde-fou. La borne n'est donc plus le
     nombre d'onglets, mais UN. Deux relevés en doublon en chargeraient deux :
     c'est ce que la borne doit voir, et le nombre d'onglets l'aurait laissé
     passer. */
  const PAGES_PAR_RELEVE = 1;

  const ctx = await browser.newContext();
  const poser = (p) => p.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { roivandre: { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] } };
    window.__addCard('roivandre', 'G', '400');
  });
  try {
    const a = await ctx.newPage();
    const b2 = await ctx.newPage();
    let na = 0, nb = 0;
    /* ON COMPTE LES IFRAMES À LA SOURCE, pas dans le rapport. Le premier jet
       lisait `rapport().abonnements`, qui n'existe pas — le champ s'appelle
       `relevesAbonnements` — et rendait donc « zéro onglet » partout, y
       compris là où quatre pages venaient de se charger. Un instrument muet
       est pire qu'aucun : il confirme ce qu'on espère. */
    a.on('frameattached', () => { na += 1; });
    b2.on('frameattached', () => { nb += 1; });
    a.on('pageerror', erreurDePage);
    b2.on('pageerror', erreurDePage);

    await a.goto(base);
    /* LES DEUX PARTAGENT BIEN UNE ORIGINE. Sans cette vérification, le
       scénario entier peut passer au vert sur un décor qui ne mesure rien. */
    await a.evaluate(() => localStorage.setItem('tse:temoin', 'A'));
    await b2.goto(base);
    const partage = await b2.evaluate(() => localStorage.getItem('tse:temoin'));
    ok('les deux onglets partagent bien un stockage — sans quoi rien n\'est mesuré',
       partage === 'A', String(partage));

    /* UN RELEVÉ DE ROUTINE, ET NON UNE INSTALLATION NEUVE. La première
       écriture de ce scénario partait d'un profil vierge — et c'était le
       mauvais décor, découvert par un rapport de terrain : le TOUT PREMIER
       relevé ne se fait plus disputer par personne, parce qu'il n'a lieu
       qu'une fois et que l'utilisateur attend devant un écran vide. Le bail
       garde ce qu'il a toujours eu à garder : le relevé qui REVIENT toutes
       les six heures, et dont le doublon se répète. */
    await a.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('tse:substs', '2:' + (Date.now() - 30_000));
    });
    na = 0; nb = 0;
    // Deux onglets, départ simultané : une session restaurée.
    await Promise.all([a.reload(), b2.reload()]);
    await Promise.all([poser(a), poser(b2)]);
    /* ON ATTEND LA CONDITION, PAS UN DÉLAI ROND. La première écriture posait
       neuf secondes, soit à peu près le pire cas d'un relevé au banc — abandon
       à six secondes, apaisement à 2,6 — et l'assertion de l'horodatage est
       tombée sur un relevé qui n'avait pas fini. Un délai qui frôle la durée
       qu'il attend ne mesure pas cette durée, il la tire au sort. */
    await attendre(a, () => {
      const r = window.tse.panneau.rapport().relevesAbonnements || {};
      return (r.horodatage || 0) > 0;
    }, 20_000);
    await wait(a, 800);   // laisse l'onglet rangé lire l'horodatage partagé

    const lire = (p) => p.evaluate(() => {
      const r = window.tse.panneau.rapport().relevesAbonnements || {};
      return { onglets: (r.onglets || []).length, differes: r.differes || 0,
               horodatage: r.horodatage || 0 };
    });
    const ra = await lire(a);
    const rb = await lire(b2);
    const totalIframes = na + nb;
    const releveurs = [ra, rb].filter((x) => x.onglets > 0).length;
    const rangés = [ra, rb].filter((x) => x.differes > 0).length;

    /* L'ASSERTION QUI PORTE LA MESURE. Mutant — le bail retiré — les deux
       relèvent, et le total passe à huit. */
    ok('un seul des deux onglets relève, l\'autre se range',
       releveurs === 1 && rangés === 1,
       JSON.stringify({ a: ra, b: rb, iframes: [na, nb] }));
    /* ET ON COMPTE LES PAGES RÉELLEMENT CHARGÉES : l'assertion ci-dessus
       serait vraie aussi le jour où plus personne ne relèverait du tout. */
    ok('…et le nombre de pages Twitch chargées en cachette ne double pas',
       totalIframes > 0 && totalIframes <= PAGES_PAR_RELEVE,
       `${totalIframes} iframe(s) pour ${PAGES_PAR_RELEVE} page par relevé`);
    /* LE RELEVÉ A BIEN ABOUTI, et les deux pages le savent : l'horodatage est
       partagé, donc celle qui s'est rangée n'en refera pas un dans la foulée. */
    ok('…et l\'horodatage du relevé est visible des DEUX onglets',
       ra.horodatage > 0 && rb.horodatage === ra.horodatage,
       JSON.stringify({ a: ra.horodatage, b: rb.horodatage }));

    /* ── ET LE TOUT PREMIER RELEVÉ NE SE FAIT BLOQUER PAR RIEN ────────────
       LE RAPPORT DE TERRAIN, REJOUÉ AU CHIFFRE PRÈS. Un bail laissé par une
       page morte — rechargement, navigation, onglet fermé au mauvais instant
       — bloquait le premier relevé d'une installation neuve, et rien ne
       réessayait : « horodatage : jamais », aucun onglet, aucune erreur, et
       un utilisateur qui attend plusieurs minutes devant un panneau vide.

       DEUX CORRECTIFS SE MESURENT ICI D'UN COUP : le premier relevé ignore le
       bail, et le bail se rend au départ de la page. Le second ne suffisait
       pas — il ne peut rien pour un bail déjà laissé par une page d'AVANT. */
    const neuf = await ctx.newPage();
    let nn = 0;
    neuf.on('frameattached', () => { nn += 1; });
    neuf.on('pageerror', erreurDePage);
    await neuf.goto(base);
    await neuf.evaluate(() => {
      localStorage.clear();                       // installation neuve
      localStorage.setItem('tse:subsrun', 'pagemorte:' + Date.now());
    });
    await neuf.reload();
    nn = 0;
    await poser(neuf);
    await attendre(neuf, () => {
      const r = window.tse.panneau.rapport().relevesAbonnements || {};
      return (r.horodatage || 0) > 0;
    }, 20_000);
    const vuNeuf = await neuf.evaluate(() => {
      const r = window.tse.panneau.rapport().relevesAbonnements || {};
      return { horodatage: r.horodatage || 0, differes: r.differes || 0,
               onglets: (r.onglets || []).length };
    });
    /* AU MOINS UN ONGLET VISITÉ, et non plus deux. Les pages de ce serveur ne
       rendent rien — un 404 — et depuis la 4.19.2 un onglet qui va au bout de
       son garde-fou arrête le relevé : les suivants seraient la même page. La
       preuve reste entière — le mutant du bail bloquant ne visite rien, et
       n'horodate rien. */
    ok('un bail laissé par une page morte ne bloque pas le PREMIER relevé',
       vuNeuf.horodatage > 0 && vuNeuf.onglets >= 1 && nn >= 1,
       JSON.stringify({ ...vuNeuf, iframes: nn }));
    ok('…et il part sans même se ranger une fois',
       vuNeuf.differes === 0, JSON.stringify(vuNeuf));
  } finally {
    await ctx.close();
    await new Promise((r) => serveur.close(r));
  }
});

/* ═════════ L'ONGLET LE PLUS LOURD NE SE LIT PAS DEUX FOIS ════════════════
   RAPPORT DE TERRAIN, DEUX LIGNES JUMELLES dans le relevé des abonnements :
       onglet expired  affiché · 5331 nœuds · barre oui · 74 carte(s)
       onglet expired  affiché · 5309 nœuds · barre oui · 74 carte(s)
   Le même onglet, la même moisson, deux chargements de page complets.

   LA CAUSE TIENT DANS L'ORDRE DE DEUX LIGNES. Le relevé lit les expirés SEULS
   et EN PREMIER quand il ne connaît pas encore l'étiquette de l'ancienneté —
   c'est sur leurs cartes, les plus simples, qu'elle s'apprend. Puis la ligne
   suivante décidait de relire les expirés « si l'étiquette est connue »… ce
   que la passe précédente venait justement de rendre vrai. Toujours vraie,
   donc, et l'onglet le plus lourd du relevé repartait pour un tour.

   IL N'Y AVAIT RIEN À ALLER RECHERCHER : `mois(carte, true)` apprend
   l'étiquette ET rend l'ancienneté dans le même passage, donc la première
   lecture est complète — les deux lignes du rapport rendent bien les mêmes
   soixante-quatorze chaînes. Ce qui manquait, c'est qu'on RETIENNE ce qui a
   été lu, au lieu de relire un état qui a changé entre-temps.

   LE COÛT N'EST PAS THÉORIQUE : ce relevé tient le voile (verrou « subs »),
   et cet onglet-là est le plus gros de tous. */
scenario('147. Le relevé — l\'onglet des expirés ne se lit qu\'une fois', async () => {
  /* LES LECTURES SE COMPTENT AU RAPPORT, plus aux iframes. Depuis la 4.19.2
     les onglets se lisent dans UNE page, d'un clic : compter les cadres par
     leur `src` ne verrait plus que le premier. Le bilan du relevé porte, lui,
     une ligne par onglet LU — c'est exactement ce que ce scénario compte. */
  const page = await freshTwitch('<!doctype html><html><body>x</body></html>', [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('omvaldiane', 'G', '500');
  });
  /* On attend le relevé À SON TERME — son horodatage — et non une durée. */
  await attendre(page, () => !!localStorage.getItem('tse:substs'), 15_000);
  await wait(page, 500);     // laisse une éventuelle lecture de trop se poser
  const vu = await page.evaluate(() => {
    const lus = (window.tse.panneau.rapport().relevesAbonnements.onglets || [])
      .map((o) => o.onglet);
    return { lus, expired: lus.filter((t) => t === 'expired').length,
             subs: (window.tse.subs() || []).length };
  });
  /* LA PRÉMISSE : le relevé est bien allé chercher ses onglets, expirés
     compris. Sans cela, « un seul expired » passerait pour une réussite. */
  ok('le relevé a bien visité ses onglets, expirés compris',
     vu.expired >= 1 && vu.lus.length >= 4, JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la relecture conditionnée à
     l'étiquette, que la passe d'avant vient d'apprendre — deux « expired »,
     soit l'onglet le plus lourd relu pour rien, sous le voile. */
  ok('…et il n\'a lu l\'onglet le plus lourd qu\'une seule fois',
     vu.expired === 1, JSON.stringify(vu));
  await page.close();
});

/* ═════════ TWITCH REFUSE SA PROPRE PAGE, ET LE RELEVÉ LE DIT ═════════════
   SIGNALÉ AINSI : « ironmouse n'est pas en doré », rapport à l'appui — quatre
   onglets « affichés · 1098 nœuds · 0 carte », et pour toute explication « la
   page dit : Abonnements Vos abonnements Abonnements offerts… ». Puis une
   capture : sur la vraie page, Twitch écrivait « Impossible d'afficher vos
   abonnements pour le moment », et la console portait « failed integrity
   check » sur ses cinq requêtes.

   TROIS DÉFAUTS DE NOTRE CÔTÉ, et ce scénario les tient tous :
     — le relevé concluait « vide » sur une barre d'onglets SANS PANNEAU,
       avant que Twitch n'écrive sa phrase ;
     — il recopiait le titre et les onglets comme « ce que la page dit » ;
     — un relevé vide interdisait le suivant pour six heures.
   Le premier décor fait arriver la phrase APRÈS le délai d'apaisement — la
   variante porte un garde-fou de 12 s pour qu'elle arrive avant lui. */
scenario('157. Abonnements — Twitch refuse sa page : le relevé le dit, et revient plus tôt', async () => {
  const PHRASE = 'Impossible d\'afficher vos abonnements pour le moment.';
  const poser = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { omvaldiane: { id: '1', createdAt: h, viewers: 500, game: 'G', tags: [] } };
    window.__addCard('omvaldiane', 'G', '500');
  });
  const lire = (page) => page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    return { onglets: r.relevesAbonnements.onglets || [],
             vides: r.relevesAbonnements.videsDeSuite,
             prochain: r.relevesAbonnements.prochainDansMs,
             stamp: localStorage.getItem('tse:substs'),
             erreurs: r.erreurs.filter((e) => e.source === 'abonnements')
               .map((e) => `${e.message || ''} ${e.detail || ''}`) };
  });

  // ── a) la phrase arrive tard : on l'attend, et on ne recopie qu'elle ─────
  // L'amorce est un TEXTE : elle s'exécute dans chaque frame, avant tout
  // script de la page — l'iframe des abonnements comprise.
  const { page: pa, ratees } = await pageVariante(
    [[/SUBS_PAGE_TIMEOUT:\s*6_000\b/, 'SUBS_PAGE_TIMEOUT:    12_000']],
    `window.__subsMessage = ${JSON.stringify(PHRASE)}; window.__subsMessageRetard = 4500;`);
  ok('la variante porte son garde-fou allongé', ratees.length === 0, JSON.stringify(ratees));
  await poser(pa);
  await attendre(pa, () => !!localStorage.getItem('tse:substs'), 40_000);
  const va = await lire(pa);
  const premier = va.onglets[0] || {};
  /* LA PRÉMISSE : la page s'est affichée, barre et onglets compris, et n'a
     rendu aucune carte — le rapport de terrain, à l'identique. */
  ok('la page s\'affiche avec ses onglets et ne rend aucune carte',
     premier.charge && premier.barre && premier.cartes === 0, JSON.stringify(premier));
  /* L'ASSERTION DU PREMIER DÉFAUT. Mutant — l'apaisement qui court sur un
     panneau blanc — : le relevé conclut avant la phrase, et `texte` est vide. */
  ok('…le relevé attend que le panneau réponde, et relève la phrase de Twitch',
     premier.texte === PHRASE, JSON.stringify(premier.texte));
  /* L'ASSERTION DU SECOND. Mutant — `main.innerText` — : « Abonnements Vos
     abonnements Abonnements offerts… » en tête de la phrase. */
  ok('…sans le titre ni les libellés des onglets',
     va.onglets.every((o) => !/Vos abonnements|Abonnements offerts/.test(o.texte || '')),
     JSON.stringify(va.onglets.map((o) => o.texte)));
  ok('…et le verdict la recopie telle quelle',
     va.erreurs.some((e) => e.includes(`la page dit : « ${PHRASE} »`)), JSON.stringify(va.erreurs));
  /* L'ASSERTION DU TROISIÈME. Mutant — l'horodatage d'avant, sans compteur — :
     « 2:<date> », et le prochain relevé dans quatre secondes (six heures en
     production) au lieu d'une (quinze minutes). */
  ok('…et ce relevé vide est compté : le prochain viendra plus tôt',
     /^2:\d+:1$/.test(va.stamp || '') && va.vides === 1 && va.prochain <= 1_000,
     JSON.stringify({ stamp: va.stamp, vides: va.vides, prochain: va.prochain }));
  await pa.close();

  // ── b) la page ne rend jamais rien sous ses onglets : on s'arrête là ─────
  // Et c'est ce qui borne le coût d'une panne : les autres onglets sont la
  // même page, ils échoueraient pareil, un garde-fou chacun.
  const BLANC = () => {
    try { window.__subsBlanc = localStorage.getItem('test:blanc') !== '0'; }
    catch { window.__subsBlanc = true; }
  };
  const pb = await freshTwitch('<!doctype html><html><body>x</body></html>', [], '/', BLANC);
  await poser(pb);
  await attendre(pb, () => !!localStorage.getItem('tse:substs'), 20_000);
  const vb = await lire(pb);
  /* AU SECOND PANNEAU BLANC D'AFFILÉE, et pas au premier : un onglet vide que
     Twitch dessinerait sans un mot ressemblerait au premier. Mutant — aucun
     arrêt — : quatre onglets de six secondes chacun. */
  ok('une page blanche sous ses onglets arrête le relevé au second',
     vb.onglets.length === 2 && vb.onglets.every((o) => o.blanc === true),
     JSON.stringify(vb.onglets));
  ok('…et le dit, sans accuser notre sélecteur',
     vb.erreurs.some((e) => /rien sous ses onglets/.test(e))
     && vb.erreurs.some((e) => /n'a rien rendu sous ses onglets/.test(e))
     && !vb.erreurs.some((e) => /ne correspond plus|à revérifier/.test(e)),
     JSON.stringify(vb.erreurs));

  // ── c) le relevé revient plus tôt, double son attente, puis se remet à zéro
  /* Rechargée après UNE seconde — l'attente d'un premier relevé vide au banc —
     la page relève à nouveau. Mutant — la période ordinaire — : rien avant
     quatre secondes. */
  await wait(pb, 1_300);
  await pb.reload();
  await poser(pb);
  const repart = await pb.waitForFunction(() => [...document.querySelectorAll('iframe')]
    .some((f) => (f.src || '').includes('/subscriptions')), null, { timeout: 2_500 })
    .then(() => true, () => false);
  ok('un relevé vide revient avant la période ordinaire', repart === true, String(repart));
  await attendre(pb, () => /:2$/.test(localStorage.getItem('tse:substs') || ''), 20_000);
  const vc = await lire(pb);
  ok('…un second échec double l\'attente', /^2:\d+:2$/.test(vc.stamp || '')
     && vc.prochain > 1_000 && vc.prochain <= 2_000,
     JSON.stringify({ stamp: vc.stamp, prochain: vc.prochain }));
  // Twitch répond de nouveau : un relevé qui voit des cartes remet le compte à zéro.
  await pb.evaluate(() => localStorage.setItem('test:blanc', '0'));
  await wait(pb, 2_200);
  await pb.reload();
  await poser(pb);
  await attendre(pb, () => /^2:\d+$/.test(localStorage.getItem('tse:substs') || ''), 20_000);
  const vd = await lire(pb);
  const abonnes = await pb.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('tse:subs') || '{}'))
    .filter(([, v]) => v[0] === 1).length);
  ok('…et quand Twitch répond, le relevé reprend tout et remet le compte à zéro',
     /^2:\d+$/.test(vd.stamp || '') && vd.vides === 0 && abonnes === 5,
     JSON.stringify({ stamp: vd.stamp, vides: vd.vides, abonnes }));
  await pb.close();
});

/* ═════════ L'ÉCHÉANCE AU BADGE, LUE SANS LIRE LE FRANÇAIS ══════════════════
   DEMANDÉ AINSI : « Abonné • 51 MOIS • Prochain anniversaire dans 9 jours »
   pour un abonnement payé, « Abonné • 1 MOIS • Expire dans 8 jours » pour un
   offert. Les cartes du décor sont celles du vrai Twitch, relevées le
   24/09/2026 : l'anniversaire en jours, le donateur, l'ancienneté, la série,
   la date — et « (dans N jours) » en texte nu à côté.

   CE QUI SE MESURE : la bonne ligne choisie par sa place et son unité, la
   date d'expiration retrouvée en l'écrivant, le compte refait à l'affichage,
   et le silence quand on ne sait pas. */
scenario('158. Abonnements — l\'échéance au badge : l\'anniversaire d\'un payé, la fin d\'un offert', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const CHAINES = ['omvaldiane', 'roivandre', 'etorvyn', 'clovo_mrt', 'zervane'];
  const poser = (page) => page.evaluate((ch) => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {};
    ch.forEach((l, i) => {
      window.__fx[l] = { id: String(i + 1), createdAt: h, viewers: 500 - i, game: 'G', tags: [] };
      window.__addCard(l, 'G', String(500 - i));
    });
  }, CHAINES);
  const badge = async (page, login) => {
    await hoverLogin(page, login);
    await wait(page, 500);
    const t = (await apercuDe(page)) !== login ? 'aperçu fermé' : await page.evaluate(() =>
      document.querySelector('.tse-preview__badge--sub')?.textContent.trim() ?? null);
    await unhoverCard(page, 0);
    await wait(page, 200);
    return t;
  };
  // Minuit local dans `j` jours, calculé dans la page : c'est son horloge qui compte.
  const dans = (page, j) => page.evaluate((n) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime();
  }, j);
  const memoire = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));

  // ── a) le décor tel que Twitch le sert ───────────────────────────────────
  /* Deux écarts de plus, que Twitch peut produire : des dates qui arrivent
     après le reste des cartes, l'une après l'autre, et un abonnement offert en
     attente derrière un payé — roivandre, dans les deux onglets. */
  {
    const TARD = () => {
      window.__subsDatesTardives = { roivandre: 850, clovo_mrt: 2_000 };
      window.__subsOffertEnPlus = true;
    };
    const page = await freshTwitch(PLAYER, [], '/', TARD);
    await poser(page);
    await attendre(page, () => /^2:\d+$/.test(localStorage.getItem('tse:substs') || ''), 20_000);
    await wait(page, 400);
    const mem = await memoire(page);
    const expiration = await page.evaluate(() => {
      const a = new Date(); a.setHours(0, 0, 0, 0);
      const d = new Date(a.getFullYear(), a.getMonth() + 1, 12);
      return { ms: d.getTime(), jours: Math.round((d - a) / 86_400_000) };
    });
    /* LA DATE, PAS LE COMPTE : le sixième champ est un minuit local. Mutant —
       le relevé qui prend la date du « 2 » dans « 12 » — : dix jours d'avance. */
    ok('un abonnement offert retient SA date d\'expiration, le 12 du mois prochain',
       mem.clovo_mrt?.[5] === expiration.ms,
       JSON.stringify({ lu: mem.clovo_mrt, attendu: expiration.ms }));
    /* Mutant — les dates hors de la signature de stabilité — : la liste se
       croit finie 900 ms après ses cartes, entre deux dates, et le dernier
       offert n'a plus d'échéance. */
    ok('des dates qui arrivent carte par carte sont toutes attendues',
       mem.clovo_mrt?.[5] > 0, JSON.stringify(mem.clovo_mrt));
    /* LE PREMIER ONGLET SERT L'ORIGINE, ET L'ÉCHÉANCE AVEC ELLE. La 3.52 le
       promettait et laissait gagner le dernier. Mutant — cette promesse
       retirée, comme avant la 4.20.0 — : roivandre devient un offert, et
       l'expiration du cadeau en attente remplace son anniversaire. */
    ok('un payé doublé d\'un offert en attente garde SON anniversaire',
       mem.roivandre?.[4] === 'paid' && mem.roivandre?.[5] === await dans(page, 9),
       JSON.stringify(mem.roivandre));
    ok('un abonnement mobile retient son anniversaire, comme un payé',
       mem.zervane?.[5] === await dans(page, 3), JSON.stringify(mem.zervane));
    ok('un expiré ne retient aucune échéance', !!mem.jelvaine && mem.jelvaine[5] === undefined,
       JSON.stringify(mem.jelvaine));
    /* LE RAPPORT LE DIT SANS QU'ON SURVOLE UN BADGE (4.21.0) : par onglet, les
       échéances lues sur les chaînes lues — rien pour les expirés —, et au
       total les abonnements dont l'échéance est connue. Mutants — le compte
       par onglet non posé ; le total absent — : le rapport se tait sur la
       question que la 4.20.0 n'a pas pu trancher d'ici. */
    const lu = await page.evaluate(() => {
      const r = window.tse.panneau.rapport();
      return { onglets: Object.fromEntries((r.relevesAbonnements.onglets || [])
                 .map((o) => [o.onglet, `${o.echeances}/${o.logins}`])),
               total: r.compteurs.echeances };
    });
    ok('le rapport compte les échéances lues, onglet par onglet et au total',
       lu.onglets.paid === '3/3' && lu.onglets.gifts === '2/2' && lu.onglets.mobile === '1/1'
       && lu.onglets.expired === 'undefined/3' && lu.total === 5, JSON.stringify(lu));
    /* LE TEXTE DEMANDÉ, mot pour mot. Mutant — l'origine ignorée — : l'offert
       dit « Prochain anniversaire dans 23 jours », qui est vrai et n'est pas
       ce qu'on lui demande. */
    ok('l\'offert : « Expire dans N jours »',
       await badge(page, 'clovo_mrt') === `Abonné • 2 MOIS • Expire dans ${expiration.jours} jours`,
       String(await page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs')).clovo_mrt)));
    ok('le jour même : « Anniversaire aujourd\'hui »',
       await badge(page, 'omvaldiane') === 'Abonné • 1 MOIS • Anniversaire aujourd\'hui');
    ok('et un jour, au singulier',
       await badge(page, 'etorvyn') === 'Abonné • 12 MOIS • Prochain anniversaire dans 1 jour');
    await page.close();
  }

  // ── b) deux lignes chiffrées AVANT l'anniversaire ────────────────────────
  /* La série, en mois, et une date d'abonnement. Mutants — l'unité non
     comparée, puis le nombre unique non exigé — : la série (3) ou le jour de
     la date (3 mars) passent pour l'anniversaire. */
  {
    const AVANT = () => { window.__subsAvantAnniv = true; };
    const page = await freshTwitch(PLAYER, [], '/', AVANT);
    await poser(page);
    await attendre(page, () => /^2:\d+$/.test(localStorage.getItem('tse:substs') || ''), 20_000);
    await wait(page, 400);
    const mem = await memoire(page);
    ok('ni la série ni une date ne passent pour l\'anniversaire',
       mem.roivandre?.[5] === await dans(page, 9) && mem.roivandre?.[2] === 4,
       JSON.stringify(mem.roivandre));
    await page.close();
  }

  // ── c) une date, recomptée à l'affichage ; passée, elle se tait ──────────
  /* Aucun relevé ici : la page des abonnements est coupée, la mémoire posée à
     la main. Mutants — le sixième champ non relu ; une échéance passée
     affichée quand même — : le badge perd son échéance, ou compte sous zéro. */
  {
    const POSEE = () => {
      window.__noSubsPage = true;
      const minuit = (j) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + j); return d.getTime(); };
      try {
        localStorage.setItem('tse:subs', JSON.stringify({
          roivandre: [1, Date.now(), 4, 0, 'paid', minuit(3)],
          etorvyn:   [1, Date.now(), 12, 0, 'paid', minuit(-1)],
          clovo_mrt: [1, Date.now(), 2, 0, 'gifts', minuit(8)],
        }));
        localStorage.setItem('tse:substs', '2:' + Date.now());
      } catch { /* stockage refusé : le test échouera, et c'est correct */ }
    };
    const page = await freshTwitch(PLAYER, [], '/', POSEE);
    await poser(page);
    await wait(page, 600);
    ok('une échéance mémorisée se recompte à l\'affichage',
       await badge(page, 'roivandre') === 'Abonné • 4 MOIS • Prochain anniversaire dans 3 jours'
       && await badge(page, 'clovo_mrt') === 'Abonné • 2 MOIS • Expire dans 8 jours');
    ok('une échéance passée se tait, le reste du badge demeure',
       await badge(page, 'etorvyn') === 'Abonné • 12 MOIS');
    await page.close();
  }
});

/* ═════════ LA FIN PASSÉE : PLUS ABONNÉ, ANCIEN ABONNÉ (4.24.0.36) ══════════
   DEMANDÉ AINSI : « vérifie que quand l'échéance est passée, on n'a plus le
   badge abonné, et on a le badge ancien abonné. J'ai l'impression que
   certains étaient considérés comme abonnés mais avec une échéance passée. »
   C'ÉTAIT VRAI. Le relevé, additif, n'écrivait jamais « non abonné » : un
   abonnement offert venu à son terme quittait l'onglet des offerts pour celui
   des expirés, qui ne touchait qu'à l'ancienneté — et la chaîne restait
   « abonnée » cent vingt jours, le filet doré et le badge avec, à moins
   d'ouvrir sa page. Entre deux relevés, rien ne regardait la date non plus.

   CE QUI SE MESURE :
     a) le relevé rend à leur passé les chaînes que l'onglet des expirés liste
        et qu'aucun onglet en cours ne liste — pas celle qui figure dans les
        deux (réabonnée), pas celle qui n'est nulle part (l'absence ne prouve
        rien) ;
     b) un onglet en cours resté blanc, et le relevé ne juge de rien ;
     c) sans relevé, la date suffit : un offert expiré hier, un payé qu'on ne
        renouvelle plus et dont la fin est passée, sont d'anciens abonnés ; le
        jour même, « Expire aujourd'hui » ; un anniversaire passé, lui, est un
        renouvellement ;
     d) le relevé apprend l'étiquette d'une fin sur les cartes offertes et la
        retrouve sur une carte payée — même au premier relevé, où les payés
        se lisent AVANT les offerts ; sans offert, rien à comparer.
   Mutants — les révolus jamais jugés ; jugés sur un onglet blanc ; la
   chaîne réabonnée rendue à son passé ; leur échéance gardée ; la fin passée
   ignorée ; le jour même déjà fini ; l'anniversaire passé pris pour une fin ;
   la fin passée sans « ancien abonné » ; la fin d'un payé jugée à la lecture
   de la carte ; le septième champ jamais relu ; le compte au rapport. */
scenario('199. Abonnements — la fin passée : plus abonné, ancien abonné', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const CHAINES = ['omvaldiane', 'roivandre', 'etorvyn', 'clovo_mrt', 'zervane', 'jelvaine', 'ansevaldorine', 'kavrel'];
  const poser = (page) => page.evaluate((ch) => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {};
    ch.forEach((l, i) => {
      window.__fx[l] = { id: String(i + 1), createdAt: h, viewers: 500 - i, game: 'G', tags: [] };
      window.__addCard(l, 'G', String(500 - i));
    });
  }, CHAINES);
  // Le texte des deux badges d'abonnement de l'aperçu, au survol de la chaîne.
  const badges = async (page, login) => {
    await hoverLogin(page, login);
    await wait(page, 500);
    const t = (await apercuDe(page)) !== login ? { sub: 'aperçu fermé', ex: 'aperçu fermé' } : await page.evaluate(() => ({
      sub: document.querySelector('.tse-preview__badge--sub')?.textContent.trim() ?? null,
      ex: document.querySelector('.tse-preview__badge--exsub')?.textContent.trim() ?? null,
    }));
    await unhoverCard(page, 0);
    await wait(page, 200);
    return t;
  };
  // Les chaînes dont la carte porte le décor d'abonné.
  const dorees = (page) => page.evaluate(() => [...document.querySelectorAll('.side-nav-card.tse-sub')]
    .map((c) => c.dataset.tseLogin).filter(Boolean).sort().join(','));
  const dans = (page, j) => page.evaluate((n) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime();
  }, j);
  const memoire = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tse:subs') || '{}'));
  const releve = (page) => attendre(page, () => /^2:\d+$/.test(localStorage.getItem('tse:substs') || ''), 30_000);
  const bilan = (page) => page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    return { revolus: r.relevesAbonnements?.revolus,
             lus: Object.fromEntries((r.relevesAbonnements?.onglets || []).map((o) => [o.onglet, !!o.lu])),
             finies: r.compteurs?.finies };
  });
  /* Une mémoire d'avant ce relevé : quatre chaînes notées abonnées.
       — « jelvaine », payé, l'anniversaire passé il y a trois jours : les
         expirés seuls la listent — elle ne s'est pas renouvelée ;
       — « ansevaldorine », une entrée de l'ancienne forme, sans échéance :
         les expirés seuls la listent ;
       — « etorvyn », dans les expirés ET dans les payés : réabonnée ;
       — « kavrel », dans aucun onglet : l'absence ne prouve rien.
     Le script d'amorce tourne dans CHAQUE document, l'iframe du relevé
     comprise : la mémoire ne s'écrit que dans la page du haut — l'iframe la
     réécrirait sous le relevé —, le décor de la page des abonnements se
     règle partout (`__subsBlancOnglets`, au b). Écrit en TEXTE : la page ne
     reçoit que la source du script, sans les variables d'ici.
     L'ÉTIQUETTE DE L'ANCIENNETÉ EST DÉJÀ CONNUE, comme après tout premier
     relevé : les onglets se lisent alors dans l'ordre de tous les jours —
     payés, offerts, mobiles, PUIS les expirés —, et le jugement des révolus
     suit le dernier onglet lu, qui n'a rien rebalayé. Sur une page neuve,
     les expirés passent d'abord, et le balayage différé du dernier onglet en
     cours couvrait un jugement qui n'aurait pas rebalayé la barre lui-même. */
  const AVANT = (blancs) => new Function(`
    ${blancs ? `window.__subsBlancOnglets = ${JSON.stringify(blancs)};` : ''}
    if (window.top !== window) return;
    const minuit = (j) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + j); return d.getTime(); };
    try {
      localStorage.setItem('tse:submois', 'Nombre total de mois abonné :');
      localStorage.setItem('tse:subs', JSON.stringify({
        jelvaine:      [1, Date.now() - 2 * 86400000, 1, 0, 'paid', minuit(-3)],
        ansevaldorine: [1, Date.now() - 5 * 86400000, 29, 0],
        etorvyn:       [1, Date.now() - 86400000, 12, 0, 'paid', minuit(1)],
        kavrel:        [1, Date.now(), 3, 0, 'paid', minuit(5)],
      }));
    } catch { /* stockage refusé : le test échouera, et c'est correct */ }
  `);

  // ── a) le relevé rend à leur passé les chaînes des expirés ───────────────
  {
    const page = await freshTwitch(PLAYER, [], '/', AVANT(null));
    await poser(page);
    const fait = await releve(page);
    /* LE DÉCOR, LU AVANT TOUT SURVOL : un survol rebalaie la barre, et
       couvrirait un jugement qui ne la ferait pas rebalayer lui-même. Le
       relevé fini, la barre doit suivre d'elle-même. Mutant — le jugement
       sans nouveau balayage — : les deux révolues gardent leur décor. */
    await wait(page, 300);
    const d = await dorees(page);
    await wait(page, 300);
    const mem = await memoire(page);
    const b = await bilan(page);
    /* Rendues à leur passé : plus abonnées, anciennes, sans l'échéance de
       l'abonnement fini. Restées : la réabonnée — son anniversaire relu — et
       celle qu'aucun onglet ne nomme. Mutants — les révolus jamais jugés ;
       la réabonnée rendue à son passé ; l'échéance gardée. */
    ok('le relevé rend à leur passé les chaînes que seuls les expirés listent — ni la réabonnée, ni celle qu\'aucun onglet ne nomme',
       fait && JSON.stringify(mem.jelvaine?.slice(2)) === '[1,1,"paid"]' && mem.jelvaine?.[0] === 0
       && JSON.stringify(mem.ansevaldorine?.slice(2)) === '[29,1]' && mem.ansevaldorine?.[0] === 0
       && mem.etorvyn?.[0] === 1 && mem.etorvyn?.[3] === 1 && mem.etorvyn?.[5] === await dans(page, 1)
       && mem.kavrel?.[0] === 1
       && b.revolus === 2 && b.lus.paid && b.lus.gifts && b.lus.mobile,
       JSON.stringify({ fait, mem, b }));
    /* Ce qui se voit : le décor d'abonné quitte les deux révolues, le badge
       devient « Ancien abonné ». */
    const vuJ = await badges(page, 'jelvaine');
    const vuE = await badges(page, 'etorvyn');
    ok('…leur carte perd le décor d\'abonné, leur aperçu dit « Ancien abonné », la réabonnée reste abonnée',
       !d.split(',').includes('jelvaine') && !d.split(',').includes('ansevaldorine')
       && d.split(',').includes('etorvyn') && d.split(',').includes('kavrel')
       && vuJ.sub === null && vuJ.ex === 'Ancien abonné • 1 MOIS'
       && vuE.sub === 'Abonné • 12 MOIS • Prochain anniversaire dans 1 jour' && vuE.ex === null,
       JSON.stringify({ d, vuJ, vuE }));
    await page.close();
  }

  // ── b) un onglet en cours resté blanc : rien n'est jugé ──────────────────
  /* « mobile » se montre et ne rend RIEN dessous, pas même son message : on
     ne sait pas s'il est vide. Une chaîne qu'il listerait passerait pour
     révolue — on ne juge donc de rien. Mutant — un onglet blanc compté pour
     lu. */
  {
    const page = await freshTwitch(PLAYER, [], '/', AVANT(['mobile']));
    await poser(page);
    const fait = await releve(page);
    await wait(page, 600);
    const mem = await memoire(page);
    const b = await bilan(page);
    ok('un onglet en cours resté blanc, et le relevé ne juge de rien : « non jugé »',
       fait && b.revolus === null && b.lus.paid && b.lus.gifts && b.lus.mobile === false
       && mem.jelvaine?.[0] === 1 && mem.ansevaldorine?.[0] === 1 && mem.etorvyn?.[0] === 1
       && (await dorees(page)).split(',').includes('jelvaine'),
       JSON.stringify({ fait, b, mem }));
    await page.close();
  }

  // ── c) sans relevé, la date suffit ───────────────────────────────────────
  /* La page des abonnements coupée, la mémoire posée à la main :
       — « clovo_mrt », offert, expiré hier ;
       — « zervane », offert, expire aujourd'hui ;
       — « roivandre », payé qu'on ne renouvelle plus (le septième champ), sa
         fin passée avant-hier ;
       — « omvaldiane », payé qu'on ne renouvelle plus, fin dans cinq jours ;
       — « etorvyn », payé, l'anniversaire passé hier : un renouvellement.
     Mutants — la fin passée ignorée ; le jour même déjà fini ; l'anniversaire
     passé pris pour une fin ; la fin sans « ancien abonné » ; le septième
     champ jamais relu ; le compte au rapport. */
  {
    const POSEE = () => {
      window.__noSubsPage = true;
      const minuit = (j) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + j); return d.getTime(); };
      try {
        localStorage.setItem('tse:subs', JSON.stringify({
          clovo_mrt:  [1, Date.now(), 2, 0, 'gifts', minuit(-1)],
          zervane:    [1, Date.now(), 7, 0, 'gifts', minuit(0)],
          roivandre:  [1, Date.now(), 4, 0, 'paid', minuit(-2), 1],
          omvaldiane: [1, Date.now(), 1, 0, 'paid', minuit(5), 1],
          etorvyn:    [1, Date.now(), 12, 0, 'paid', minuit(-1)],
        }));
        localStorage.setItem('tse:substs', '2:' + Date.now());
      } catch { /* stockage refusé : le test échouera, et c'est correct */ }
    };
    const page = await freshTwitch(PLAYER, [], '/', POSEE);
    await poser(page);
    await wait(page, 600);
    const d = (await dorees(page)).split(',');
    const vus = {};
    for (const l of ['clovo_mrt', 'zervane', 'roivandre', 'omvaldiane', 'etorvyn']) vus[l] = await badges(page, l);
    /* Le tableau du panneau dit ce que la barre montre : `sub` et `ancien` —
       « abonné : oui » à côté d'une échéance passée, c'est ce qui se voyait.
       `note` garde ce que la mémoire a noté. Mutant — le `sub` noté, et non
       celui de la barre. */
    const lignes = await page.evaluate(() => Object.fromEntries((window.tse.subs() || [])
      .map((e) => [e.login, `${e.fin ? 'fin' : '-'}/${e.finie ? 'finie' : '-'}/${e.sub ? 'abonné' : '-'}`
        + `/${e.ancien ? 'révolu' : '-'}/${e.note ? 'noté' : '-'}`])));
    const b = await bilan(page);
    ok('un offert expiré hier, un payé non renouvelé dont la fin est passée : plus de décor d\'abonné, « Ancien abonné » à l\'aperçu',
       !d.includes('clovo_mrt') && !d.includes('roivandre')
       && vus.clovo_mrt.sub === null && vus.clovo_mrt.ex === 'Ancien abonné • 2 MOIS'
       && vus.roivandre.sub === null && vus.roivandre.ex === 'Ancien abonné • 4 MOIS',
       JSON.stringify({ d, vus }));
    ok('le jour même, encore abonné : « Expire aujourd\'hui » ; une fin à venir : « Expire dans 5 jours »',
       d.includes('zervane') && vus.zervane.sub === 'Abonné • 7 MOIS • Expire aujourd\'hui'
       && d.includes('omvaldiane') && vus.omvaldiane.sub === 'Abonné • 1 MOIS • Expire dans 5 jours',
       JSON.stringify({ d, vus }));
    ok('un anniversaire passé est un renouvellement : toujours abonné, l\'échéance se tait',
       d.includes('etorvyn') && vus.etorvyn.sub === 'Abonné • 12 MOIS' && vus.etorvyn.ex === null,
       JSON.stringify(vus.etorvyn));
    ok('tse.subs() et le tableau du panneau disent ce que la barre montre, la fin et la fin passée ; le rapport compte celles qui attendent le relevé',
       lignes.clovo_mrt === 'fin/finie/-/révolu/noté' && lignes.roivandre === 'fin/finie/-/révolu/noté'
       && lignes.zervane === 'fin/-/abonné/-/noté' && lignes.omvaldiane === 'fin/-/abonné/-/noté'
       && lignes.etorvyn === '-/-/abonné/-/noté' && b.finies === 2,
       JSON.stringify({ lignes, finies: b.finies }));
    await page.close();
  }

  // ── d) le relevé apprend la fin d'un payé ────────────────────────────────
  /* « roivandre » ne renouvelle plus son abonnement payé : sa carte porte
     l'étiquette de la date d'un offert. Au tout premier relevé, les expirés
     d'abord, puis les payés, puis les offerts : l'étiquette s'apprend APRÈS
     la carte qu'elle doit juger. Mutant — la fin jugée à la lecture de la
     carte — : roivandre garde son anniversaire. Puis sans aucun offert : rien
     à comparer, la date reste un anniversaire. */
  {
    const page = await freshTwitch(PLAYER, [], '/', () => { window.__subsPayeFin = ['roivandre']; });
    await poser(page);
    const fait = await releve(page);
    await wait(page, 600);
    const mem = await memoire(page);
    const fin = await page.evaluate(() => localStorage.getItem('tse:subfin'));
    const vu = await badges(page, 'roivandre');
    ok('le relevé retrouve sur une carte payée l\'étiquette de fin d\'un offert : « Expire dans 8 jours »',
       fait && mem.roivandre?.[4] === 'paid' && mem.roivandre?.[5] === await dans(page, 8) && mem.roivandre?.[6] === 1
       && mem.omvaldiane?.[6] === undefined && mem.clovo_mrt?.[6] === 1
       && fin === 'vos avantages arrivent à expiration le'
       && vu.sub === 'Abonné • 4 MOIS • Expire dans 8 jours',
       JSON.stringify({ fait, roivandre: mem.roivandre, omvaldiane: mem.omvaldiane, clem: mem.clovo_mrt, fin, vu }));
    await page.close();
    const sans = await freshTwitch(PLAYER, [], '/', () => { window.__subsPayeFin = ['roivandre']; window.__subsVides = ['gifts']; });
    await poser(sans);
    const fait2 = await releve(sans);
    await wait(sans, 600);
    const mem2 = await memoire(sans);
    ok('…sans offert jamais vu, rien à comparer : la date reste un anniversaire',
       fait2 && mem2.roivandre?.[5] === await dans(sans, 9) && mem2.roivandre?.[6] === undefined
       && (await sans.evaluate(() => localStorage.getItem('tse:subfin'))) === null,
       JSON.stringify({ fait2, roivandre: mem2.roivandre }));
    await sans.close();
  }
});
