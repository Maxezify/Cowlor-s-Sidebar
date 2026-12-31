// Le rapport de diagnostic : ce qu'il sait nommer, et ce qu'il transporte.
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { URL_PAGE, freshTwitch } from '../support/pages.mjs';

// ═════════ 71. Le diagnostic — le voit-on jamais détecter quoi que ce soit ? ═════════
scenario('71. Diagnostic — il doit crier au bon moment, et se taire au bon moment', async () => {
  /* CE SCÉNARIO VIENT D'UN RAPPORT RÉEL. Un utilisateur a reçu « des sélecteurs
     critiques ne correspondent plus au DOM de Twitch » — l'auto-diagnostic, qui
     est le filet de sécurité de tout le produit. Or jusqu'ici le banc n'en
     disait qu'UNE chose, et dans un seul sens : « aucune casse sur un décor
     sain ». Une sonde câblée en dur sur 'ok' aurait passé ce test pour
     toujours, et le filet n'aurait retenu personne.

     Les deux directions comptent autant l'une que l'autre :

       — une sonde qui ne détecte RIEN laisse l'extension se dégrader en
         silence, ce qu'elle existe précisément pour empêcher ;
       — une sonde qui crie À TORT est pire qu'absente : elle apprend à
         ignorer les suivantes, y compris la vraie.

     Le second cas n'est pas théorique. La sonde `followedSection` rendait
     « cassé » dès que la section « Chaînes suivies » manquait — c'est-à-dire
     aussi pour une session DÉCONNECTÉE et pour un compte qui NE SUIT PERSONNE,
     deux situations parfaitement normales où le markup de Twitch n'a rien
     changé. Elle utilise désormais le même signal neutre que `cardClass` : le
     nombre de liens de chaîne dans la barre. */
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

  const sonde = (id) => page.evaluate((n) =>
    (window.tse.diagnose().find(p => p.id === n) || {}), id);

  const sain = await sonde('followedSection');
  ok('sur un décor sain, la sonde de section répond « ok »',
     sain.status === 'ok', JSON.stringify(sain));

  /* ── LA SONDE DU PSEUDO, AJOUTÉE PAR UN AUDIT ──────────────────────────
     La ligne du pseudo a changé d'emplacement DEUX FOIS en une série de
     versions, et six fonctions ont cessé de la trouver à chaque fois. Aucune
     sonde ne la regardait : le rapport annonçait « tous les sélecteurs
     critiques répondent » pendant que Top Chaînes était vide. */
  const nomSain = await sonde('cardName');
  ok('la sonde de la ligne du pseudo répond « ok », et elle est critique',
     nomSain.status === 'ok' && nomSain.critical === true, JSON.stringify(nomSain));
  /* ON LA CASSE POUR DE VRAI : ni crochet, ni <p> à trouver. C'est le seul
     moyen de distinguer une sonde qui regarde de une sonde qui acquiesce. */
  await page.evaluate(() => {
    for (const c of document.querySelectorAll('.side-nav-card')) {
      for (const q of c.querySelectorAll('[data-a-target="side-nav-card-metadata"] p')) {
        const sp = document.createElement('span');
        sp.textContent = q.textContent;
        q.replaceWith(sp);
      }
    }
  });
  const nomCasse = await sonde('cardName');
  ok('…et « broken » dès que la ligne n\'est plus trouvable',
     nomCasse.status === 'broken', JSON.stringify(nomCasse));
  // On remet le décor d'aplomb : la suite du scénario mesure autre chose.
  await page.evaluate(() => {
    for (const c of document.querySelectorAll('.side-nav-card')) {
      for (const sp of c.querySelectorAll('[data-a-target="side-nav-card-metadata"] span')) {
        if (sp.classList.length) continue;
        const q = document.createElement('p');
        q.textContent = sp.textContent;
        sp.replaceWith(q);
      }
    }
  });

  /* ── LE SENS POSITIF : casser pour de vrai, et voir la sonde le dire ────
     On retire les DEUX prises de la section — l'aria-label et la classe du
     bandeau — puisque followedSection() a un repli sur la seconde. Une seule
     des deux ne prouverait rien : c'est le repli, et non la sonde, qu'on
     mesurerait. */
  await page.evaluate(() => {
    /* UNE BARRE VRAIMENT PEUPLÉE. Le signal neutre de la sonde est le nombre de
       liens de chaîne, et le décor du harnais n'en porte que DEUX — sous le
       seuil de trois. Sans ces liens, le cas « peuplée » n'était jamais
       atteint et l'assertion mesurait l'autre branche sans le dire : elle a
       échoué en rendant 'na' là où elle attendait 'broken'.

       On ajoute des <a> nus, et non des cartes : c'est exactement ce que la
       sonde compte — un signal indépendant de nos propres classes, choisi pour
       distinguer « Twitch a renommé son markup » de « la barre est vide ». */
    const nav = document.getElementById('side-nav');
    for (let i = 0; i < 5; i++) {
      const a = document.createElement('a');
      a.href = '/chaine' + i;
      nav.appendChild(a);
    }
    const sec = document.querySelector('.side-nav-section[aria-label]');
    sec.removeAttribute('aria-label');
    sec.querySelectorAll('[class*="followed-side-nav-header"]')
       .forEach(e => { e.className = 'entete-neutre'; });
    /* ── ET LA TROISIÈME PRISE, DEPUIS LA 3.92 ─────────────────────────
       Ce décor retirait les DEUX prises connues : l'aria-label et la classe du
       bandeau. Il en existe une troisième — le marqueur que Twitch pose sur
       SES cartes suivies, sur lequel `followedSection()` se rabat désormais
       quand aucun candidat libellé ne porte de carte. La laisser en place
       reviendrait à mesurer ce repli au lieu de la sonde, ce qui est
       exactement ce que le commentaire ci-dessus interdit : c'est bien la
       sonde qu'on éprouve, et une sonde ne peut crier que si l'extension a
       RÉELLEMENT perdu la section. On retire donc les trois. */
    document.querySelectorAll('a[data-test-selector="followed-channel"]')
      .forEach(a => a.setAttribute('data-test-selector', 'recommended-channel'));
  });
  const cassee = await sonde('followedSection');
  ok('section introuvable sur une barre PEUPLÉE : la sonde dit « cassé »',
     cassee.status === 'broken' && cassee.critical === true, JSON.stringify(cassee));

  /* ── LE SENS NÉGATIF : une barre vide n'est pas une casse ───────────────
     Même DOM, même section absente — mais plus de cartes ni de liens. C'est
     la sidebar d'un visiteur déconnecté. La sonde ne doit rien affirmer. */
  await page.evaluate(() => {
    document.querySelectorAll('#side-nav a[href^="/"]').forEach(a => a.removeAttribute('href'));
  });
  const vide = await sonde('followedSection');
  ok('même section absente, mais barre quasi vide : « non applicable », pas « cassé »',
     vide.status === 'na', JSON.stringify(vide));

  /* ── L'AVERTISSEMENT, ET SA MÉMOIRE ───────────────────────────────────
     Trois questions d'un coup, et TOUT tient dans UNE SEULE évaluation. Ce
     n'est pas un raccourci : l'auto-diagnostic tourne aussi sur le tour
     d'entretien, accéléré à 1,2 s dans le banc. Un comptage réparti sur
     plusieurs allers-retours verrait ce tour consommer l'incident entre deux
     mesures, et le test échouerait une fois sur deux sur du code sain. Rien
     ne peut s'intercaler dans une évaluation synchrone.

       1. l'avertissement NOMME-T-IL la sonde fautive ? Le rapport d'origine
          ne montrait que la phrase générique : la page « Erreurs » du
          navigateur retient le console.warn et pas le console.table imprimé
          juste après ;
       2. ne crie-t-il qu'UNE FOIS par incident ? Répété tous les tours
          d'entretien, il deviendrait du bruit ;
       3. se RÉARME-T-IL une fois l'incident résolu ? Sans quoi la deuxième
          panne serait silencieuse — le pire des trois défauts. */
  const memoire = await page.evaluate(() => {
    const sec = document.querySelector('.side-nav-section');
    /* LES TROIS PRISES, et non plus deux : depuis la 3.92, `followedSection()`
       se rabat sur le marqueur que Twitch pose sur ses cartes suivies. En
       laisser une seule intacte ferait mesurer le repli au lieu de la sonde. */
    const marqueurs = () => [...document.querySelectorAll(
      'a[data-test-selector="followed-channel"], a[data-test-selector="recommended-channel"]')];
    const casser  = () => { sec.removeAttribute('aria-label');
                            sec.querySelectorAll('[class*="followed-side-nav-header"]')
                               .forEach(e => { e.className = 'entete-neutre'; });
                            marqueurs().forEach(a =>
                              a.setAttribute('data-test-selector', 'recommended-channel')); };
    const reparer = () => { sec.setAttribute('aria-label', 'Chaînes suivies');
                            marqueurs().forEach(a =>
                              a.setAttribute('data-test-selector', 'followed-channel')); };
    // Une barre PEUPLÉE : c'est la condition pour que l'absence de section
    // vaille rupture. On rend leurs liens aux cartes.
    document.querySelectorAll('#side-nav a:not([href])').forEach(a => a.setAttribute('href', '/x'));
    /* ET LE VOILE DOIT ÊTRE LEVÉ. runSelectorHealthCheck sort immédiatement
       tant que body porte `tse-loading` — c'est délibéré côté produit : pendant
       le chargement les cartes ne sont pas rendues, et toute sonde répondrait
       n'importe quoi. Or les mutations qu'on vient de faire sur #side-nav
       relancent un cycle de voile. On le lève donc ici, ce qui reproduit la
       seule situation où ce contrôle s'exécute en production. Sans cette
       ligne, les trois assertions qui suivent mesuraient un garde-fou et non
       la mémoire de l'alerte — elles rendaient zéro avertissement. */
    document.body.classList.remove('tse-loading');

    const vrai = console.warn;
    const dits = [];
    console.warn = (...a) => { dits.push(a.join(' ')); };
    try {
      // État de départ connu : réparé, et la mémoire remise à zéro.
      reparer(); window.tse.diagnose.auto();
      const avant = dits.length;
      /* ── UNE SEULE LECTURE NE DIT RIEN, ET C'EST LE QUATRIÈME POINT ──────
         RAPPORT DE TERRAIN : l'alerte a été criée sur une sidebar EN TRAIN
         d'être rebâtie — « /?lang=fr », un rechargement après changement de
         langue, pendant lequel Twitch remonte ses liens avant l'en-tête de
         section. Le rapport pris juste après donnait la sonde « ok ».

         C'est exactement ce décor-ci : section sans étiquette, marqueurs
         retournés, sept liens en place. La seule chose qui manquait au
         produit était de CONFIRMER avant de conclure — ce que fait le reste
         du fichier partout ailleurs. */
      casser();  window.tse.diagnose.auto();       // ← une lecture : rien
      const uneSeule = dits.length - avant;
      reparer(); window.tse.diagnose.auto();       // ← réparée entre-temps
      const bref = dits.length - avant;

      casser();
      window.tse.diagnose.auto();
      window.tse.diagnose.auto();                  // ← confirmée : doit crier
      const premier = dits.length - avant - bref;
      window.tse.diagnose.auto();
      window.tse.diagnose.auto();                  // ← ne doit plus rien dire
      const repetitions = dits.length - avant - bref - premier;
      reparer(); window.tse.diagnose.auto();       // ← résolution : réarmement
      casser();
      window.tse.diagnose.auto();
      window.tse.diagnose.auto();                  // ← doit crier de nouveau
      const rearme = dits.length - avant - bref - premier - repetitions;
      return { uneSeule, bref, premier, repetitions, rearme,
               texte: dits[avant + bref] || '' };
    } finally { console.warn = vrai; reparer(); }
  });
  ok('l\'avertissement nomme la sonde fautive, pas seulement « des sélecteurs »',
     /followedSection/.test(memoire.texte) && /followedSelector/.test(memoire.texte),
     JSON.stringify(memoire.texte).slice(0, 200));
  /* ── ET LE QUATRIÈME POINT, VENU DU TERRAIN ───────────────────────────
     Mutant — l'alerte sur la première lecture, comme avant — « uneSeule 1 » :
     une sidebar qui se rebâtit est annoncée « peut-être partiellement
     cassée », et l'utilisateur apprend à ignorer l'alerte suivante. */
  ok('une rupture BRÈVE ne dit rien : une seule lecture n\'est pas un verdict',
     memoire.uneSeule === 0 && memoire.bref === 0, JSON.stringify(memoire));
  ok('il est émis une fois à l\'incident CONFIRMÉ, puis se tait',
     memoire.premier === 1 && memoire.repetitions === 0, JSON.stringify(memoire));
  ok('…et se réarme une fois l\'incident résolu, pour la panne suivante',
     memoire.rearme === 1, JSON.stringify(memoire));

  await page.close();
});

// ═════════ 72. Le journal d'erreurs ═════════
scenario('72. Erreurs — ce que le rapport ne pouvait pas dire', async () => {
  /* CE MODULE N'EXISTAIT PAS, et son absence était le plus grand trou du
     rapport de diagnostic. L'extension ne consignait AUCUNE erreur : ni
     window.onerror, ni un seul console.error, et vingt-quatre `catch {}`
     muets. Un utilisateur dont l'historique se vide à chaque rechargement —
     quota de stockage dépassé — n'avait aucune trace de la cause, et personne
     ne pouvait la lui demander.

     LES DEUX DIRECTIONS COMPTENT AUTANT, et la seconde davantage. Le monde
     MAIN est PARTAGÉ avec le JavaScript de Twitch : un journal sans filtre se
     remplirait de centaines d'exceptions qui ne nous concernent pas, et
     chasserait les nôtres de sa fenêtre. Un journal noyé ne vaut pas mieux
     qu'un journal absent — il coûte seulement plus cher à lire. */
  const page = await browser.newPage();
  page.on('pageerror', () => {});   // on PROVOQUE des erreurs ici : elles sont l'objet du test
  /* UN RELEVÉ RÉCENT, et il faut dire pourquoi. Ce scénario affirme qu'une
     page saine ne consigne RIEN — l'affirmation ne vaut que si tout ce qui
     tourne peut réussir. Or le relevé d'abonnements ouvre une iframe sur
     `location.origin + '/subscriptions'`, et `location.origin` vaut la
     chaîne "null" sur un document file:// : il échoue toujours ici, et
     désormais il le DIT. C'est un artefact du harnais, pas du produit.
     On pose donc un horodatage frais — l'état de quelqu'un qui a relevé il
     y a cinq minutes — ce qui écarte le relevé par le chemin normal du
     TTL, sans rien désactiver. */
  await page.addInitScript(() => {
    try { localStorage.setItem('tse:substs', '2:' + Date.now()); } catch { /* file:// */ }
  });
  await page.goto(URL_PAGE);
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { alpha: { id: 'a', createdAt: h, viewers: 1000, game: 'Art', tags: [] } };
    window.__addCard('alpha', 'Art', '1 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  /* ── LE JALON DE DÉMARRAGE, qui est le PREMIER maillon de tout ce qui
     précède ────────────────────────────────────────────────────────────────
     Un rapport d'utilisateur est revenu avec « expiration » pour tout
     contenu : port branché, page muette, et rien pour dire laquelle des deux
     pannes c'était — content.js jamais entré, ou content.js tombé en route.
     Le jalon les sépare, et il ne peut le faire que si les trois maillons
     tiennent : content.js l'écrit sur <html>, bridge.js le lit depuis le monde
     ISOLATED (scénario 73), le panneau l'imprime (scénario 70). Ici, le
     premier — sans lui les deux autres n'observent rien. */
  const boot = await page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    const e = r.demarrage.etapes;
    return {
      marque: document.documentElement.getAttribute('data-tse-boot'),
      etape: r.demarrage.etape,
      dureeMs: r.demarrage.dureeMs,
      dernierJalon: e.length ? e[e.length - 1].ms : null,
      age: r.ancienneteMs,
    };
  });
  ok('content.js pose son jalon sur <html>, et il va jusqu\'à « pret »',
     boot.marque === 'pret', JSON.stringify(boot.marque));
  ok('…et le rapport porte la même étape, pour être lisible sans le DOM',
     boot.etape === 'pret', JSON.stringify(boot.etape));
  /* LA DURÉE DOIT ÊTRE UNE DURÉE. Elle était calculée à la LECTURE du
     rapport — `Date.now() - début` — donc elle valait l'âge de la page,
     déjà donné deux lignes plus haut : un rapport d'utilisateur affichait
     « pret (44303 ms) » sur une page ouverte depuis 44 s. Un champ qui a
     l'air d'une mesure sans en être une est pire qu'un champ absent : on
     le lit, et on en conclut quelque chose de faux. Elle est maintenant
     figée au jalon franchi, ce qui se vérifie de deux façons. */
  /* ── ASSERTION REFAITE : ON ÉPROUVE LA PROPRIÉTÉ, PAS UNE MARGE ────────
     La rédaction d'avant comparait la durée à l'ÂGE de la page, moins deux
     cents millisecondes : `dureeMs < age - 200`. C'est une marge, pas une
     preuve, et elle dépend de la vitesse à laquelle le banc atteint sa
     lecture. Elle a fini par échouer sur du code sain — relevé
     « dureeMs 45, age 208 » sur une machine chargée, où 45 < 8 est faux.
     Une assertion qui tombe sur un produit juste est pire qu'une assertion
     absente : on apprend à l'ignorer.

     CE QU'ON VEUT DIRE EST EXACT ET NE DÉPEND D'AUCUNE HORLOGE : la durée
     est FIGÉE. On la lit deux fois, séparées par une attente, et on exige
     qu'elle n'ait pas bougé — pendant que l'âge de la page, lui, a
     augmenté. Une durée recalculée à la lecture ne peut pas satisfaire les
     deux à la fois. */
  await wait(page, 300);
  const relu = await page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    return { dureeMs: r.demarrage.dureeMs, age: r.ancienneteMs };
  });
  ok('…et la durée de démarrage est FIGÉE au jalon, pas relue à l\'arrivée',
     boot.dureeMs === boot.dernierJalon
     && relu.dureeMs === boot.dureeMs
     && relu.age > boot.age,
     JSON.stringify({ boot, relu }));

  const journal = () => page.evaluate(() => window.tse.panneau.rapport().erreurs);

  const vierge = await journal();
  ok('sur une page saine, le journal est vide — et c\'est une information',
     Array.isArray(vierge) && vierge.length === 0, JSON.stringify(vierge).slice(0, 160));

  /* ── LE QUOTA DE STOCKAGE ──────────────────────────────────────────────
     Le cas qui a motivé ce module : localStorage.setItem lève, le `catch`
     avale, et l'utilisateur voit son historique disparaître à chaque
     rechargement sans que rien n'explique pourquoi.

     PREMIÈRE ÉCRITURE DE CE TEST, il appelait tse.reset() en boucle et
     n'obtenait rien : reset() n'écrit pas, il appelle removeItem. Les points
     instrumentés sont les ÉCRITURES. On passe donc par le roster, qui se
     sérialise sur le tour d'entretien — le seul chemin qui produise vraiment
     un setItem sans rien simuler d'autre. */
  const quota = await page.evaluate(async () => {
    const vrai = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
    };
    try {
      // Chaque carte neuve salit le roster ; le tour d'entretien le sérialise,
      // et l'écriture échoue. Trois fois : la MÊME panne, trois fois.
      for (const nom of ['gamma', 'delta', 'epsilon']) {
        window.__fx[nom] = { id: nom, createdAt: new Date(Date.now() - 600_000).toISOString(),
                             viewers: 100, game: 'Art', tags: [] };
        window.__addCard(nom, 'Art', '100');
        await new Promise(r => setTimeout(r, 1500));   // > MAINTENANCE_TICK accéléré
      }
    } finally { Storage.prototype.setItem = vrai; }
    return window.tse.panneau.rapport().erreurs;
  });
  const stockage = (quota || []).filter(e => e.source === 'stockage');
  ok('un quota de stockage dépassé laisse enfin une trace',
     stockage.length > 0 && /Quota/.test(stockage[0].message),
     JSON.stringify(quota).slice(0, 220));
  /* CE QU'ON ÉPROUVE ICI, c'est qu'une panne répétée occupe UNE ligne et
     porte son compte — pas que le journal n'en contienne qu'une. La
     première rédaction confondait les deux, et elle est tombée dès qu'un
     second point d'écriture a été instrumenté sous le même quota : elle
     mesurait le nombre de sites instrumentés, pas le dédoublonnage. */
  const rosterQuota = stockage.filter(e => /roster/.test(e.message));
  ok('…et la même panne répétée est COMPTÉE, pas empilée',
     rosterQuota.length === 1 && rosterQuota[0].n > 1
     && new Set(stockage.map(e => e.message)).size === stockage.length,
     JSON.stringify(stockage.map(e => ({ m: e.message, n: e.n }))));

  /* ── LE FILTRE, dans les deux sens ─────────────────────────────────────
     Une exception levée par un script qui n'est PAS le nôtre ne doit pas
     entrer. C'est ce qui sépare un journal lisible d'un déversoir : le monde
     MAIN est partagé, et Twitch y lève des exceptions par dizaines. */
  const avant = (await journal()).length;
  await page.evaluate(() => {
    const sc = document.createElement('script');
    sc.textContent = 'setTimeout(function(){ throw new Error("erreur de Twitch"); }, 0);';
    document.head.appendChild(sc);
  });
  await wait(page, 300);
  const apresTwitch = await journal();
  ok('une exception venue du JavaScript de Twitch n\'entre PAS dans le journal',
     apresTwitch.length === avant && !apresTwitch.some(e => /Twitch/.test(e.message)),
     JSON.stringify(apresTwitch.map(e => e.message)).slice(0, 200));

  /* ── …ET LA NÔTRE, ELLE, DOIT ENTRER ───────────────────────────────────
     L'autre moitié du filtre, et la plus facile à casser sans s'en rendre
     compte : un filtre trop serré ne retiendrait plus rien, et le journal
     serait vide pour une raison qu'aucun test ne dirait.

     ON NE PASSE PAS PAR window.onerror, ET C'EST TOUT L'OBJET DE CE BLOC.
     Mesuré ici même : une exception de notre script arrive au gestionnaire
     `error` sous la forme « Script error. », filename et pile VIDES — masquage
     cross-origin, qui vaut aussi en production puisque notre code vient de
     chrome-extension:// et la page de https://www.twitch.tv. Le filtre par URL
     ne peut donc pas la reconnaître.

     C'est la GARDE qui la rattrape : elle enveloppe nos points d'entrée et ne
     dépend d'aucune origine. On la déclenche par le pont, dont une demande
     inconnue est un défaut réel — panneau et page sont livrés ensemble. */
  const nôtre = await page.evaluate(() => new Promise((res) => {
    window.postMessage({ tse: 'tse-panneau-req', id: 4242, section: 'ça-nexiste-pas' }, '*');
    setTimeout(() => res(window.tse.panneau.rapport().erreurs), 200);
  }));
  ok('…mais un défaut venu de NOTRE code y entre, sans dépendre de l\'origine',
     nôtre.some(e => e.source === 'panneau' && /ça-nexiste-pas/.test(e.message)),
     JSON.stringify(nôtre.map(e => `${e.source}:${e.message}`)).slice(0, 220));

  /* ── LE JOURNAL EST BORNÉ ──────────────────────────────────────────────
     Quarante entrées au plus. Sans borne, une extension laissée ouverte une
     journée finirait par tenir en mémoire tout ce qui a jamais mal tourné.

     Les messages sont DISTINCTS à dessein : le dédoublonnage masquerait
     autrement ce qu'on mesure. Et on exige que le journal soit PLEIN — une
     borne vérifiée sur un journal vide ne vérifie rien, et c'est exactement ce
     que faisait la première version de ce test : elle passait sur zéro
     entrée. */
  const borne = await page.evaluate(() => new Promise((res) => {
    for (let i = 0; i < 80; i++) {
      window.postMessage({ tse: 'tse-panneau-req', id: 5000 + i, section: 'inconnue-' + i }, '*');
    }
    setTimeout(() => res(window.tse.panneau.rapport().erreurs), 400);
  }));
  ok('le journal est borné, et il est bien PLEIN quand on le mesure',
     borne.length === 40, `${borne.length} entrées après 80 défauts distincts`);
  ok('…et ce sont les PLUS RÉCENTES qui restent',
     /inconnue-79/.test(borne[borne.length - 1].message)
     && !borne.some(e => /inconnue-0\b/.test(e.message)),
     JSON.stringify([borne[0].message, borne[borne.length - 1].message]));

  await page.close();
});

scenario('73. Le transport — les trois sauts doivent se comprendre', async () => {
  /* CE SCÉNARIO EXISTE PARCE QUE SON ABSENCE A LAISSÉ PASSER UNE FONCTION QUI
     NE MARCHAIT PAS DU TOUT. Le rapport de diagnostic ne pouvait PAS
     fonctionner : le panneau envoyait `{ rapport: true }`, background.js
     recopiait la demande champ par champ — `section`, `action`, `arg` — et
     jetait `rapport` en silence ; bridge.js exigeait ensuite `section` ou
     `action` et rendait la main sans répondre. La demande n'arrivait nulle
     part, et le panneau attendait 35 secondes pour n'afficher que son propre
     bloc TRANSPORT. Un utilisateur l'a signalé, avec un rapport de quinze
     lignes à l'appui.

     LE BANC ÉTAIT VERT. Les 25 assertions du scénario 70 branchent le panneau
     sur un `chrome` de substitution qui répond directement — donc sautent
     exactement les deux fichiers qui se contredisaient. Ce n'est pas un trou
     de couverture au sens des lignes exécutées : la ligne fautive était
     couverte par le scénario 69, côté page. C'est un trou de CONTRAT — trois
     fichiers énuméraient chacun la même liste de champs, et il suffisait
     qu'un seul en oublie un.

     On charge donc les VRAIS background.js et bridge.js, dans un contexte
     `vm`, autour d'un couple de ports factices. Ce qu'on éprouve n'est pas
     leur comportement pris un par un : c'est qu'une demande entre d'un bout
     et ressorte à l'autre AVEC LES MÊMES CHAMPS. */
  const contexteTransport = ({ marque = 'pret', firefox = false } = {}) => {
    const journal = { versPage: [], cibles: [], reponses: [] };
    let ecouteurPage = null;      // l'écouteur 'message' posé par bridge.js
    let onConnect = null;
    /* Le fond a deux écouteurs depuis la 4.33.0.27 — le panneau, les archives.
       Le navigateur les appelle tous, et retient la réponse de celui qui en
       donne une : le second ne doit pas masquer le premier. */
    const ecouteursFond = [];
    const onMessageFond = (...a) => ecouteursFond.map((l) => l(...a)).find((x) => x !== undefined);
    /* Le côté fond du dernier port ouvert, et ce que `lastError` vaut — et
       combien de fois on l'a lu (4.24.0.26, cf. plus bas). */
    let coteFondDernier = null, erreurPort = null, lecturesErreur = 0;

    /* Un couple de ports : ce que `chrome.runtime.connect()` rend d'un côté,
       ce que `onConnect` reçoit de l'autre. Les deux se parlent en direct —
       c'est tout ce qu'un port est. */
    const couple = (tabId) => {
      const f = { auts: [], fins: [] }, b = { auts: [], fins: [] };
      const faire = (moi, autre, sender) => ({
        name: 'tse-panneau',
        sender,
        postMessage: (m) => { for (const l of autre.auts) l(m); },
        disconnect:  ()  => { for (const l of autre.fins) l(); },
        onMessage:    { addListener: (l) => moi.auts.push(l) },
        onDisconnect: { addListener: (l) => moi.fins.push(l) },
      });
      coteFondDernier = b;
      return [faire(f, b, undefined), faire(b, f, { tab: { id: tabId } })];
    };

    /* LE FAUX « chrome » DOIT PORTER CE QUE LE VRAI PORTE, sans quoi il ne
       simule plus rien. La leçon a été apprise à la 4.11 : un écouteur
       « onInstalled » ajouté à background.js a fait lever « Cannot read
       properties of undefined » AU CHARGEMENT DU FICHIER, parce que ce décor-ci
       ne portait pas l'API. Le décor était incomplet, pas le code — et la
       tentation de garder l'appel derrière un « ?. » aurait silencieusement
       avalé un navigateur qui ne porterait pas cette API.

       CET ÉCOUTEUR A DISPARU À LA 4.12 avec l'onglet d'installation ; ce qui
       reste est la règle, et elle vaut pour la prochaine API que le fond
       touchera. Elle a resservi à la 4.33.0.27 : les archives écoutent les
       permissions, l'installation et le démarrage. Et à la 4.33.0.28 : elles
       lisent dans le manifeste ce que Firefox doit demander en plus — le vrai
       manifeste de cet arbre-ci, donc. */
    const manifeste = JSON.parse(readFileSync(join(RACINE, 'manifest.json'), 'utf8'));
    const muet = { addListener: () => {} };
    const chromeFond = {
      runtime: {
        onConnect: { addListener: (l) => { onConnect = l; } },
        onMessage: { addListener: (l) => { ecouteursFond.push(l); } },
        onInstalled: muet, onStartup: muet,
        getURL: (c) => 'chrome-extension://tse/' + c,
        getManifest: () => manifeste,
        get lastError() { lecturesErreur++; return erreurPort; },
      },
      permissions: { onAdded: muet, onRemoved: muet },
    };
    const ctxFond = createContext({
      chrome: chromeFond,
      /* `browser` n'existe QUE sur Firefox, et c'est ce qui fait basculer le
         dialecte de réponse. On le définit ou non selon la cible simulée. */
      ...(firefox ? { browser: chromeFond } : {}),
      setTimeout, clearTimeout, Date, console,
    });
    runInContext(readFileSync(join(RACINE, 'background.js'), 'utf8'), ctxFond);

    const fen = {
      addEventListener: (t, l) => { if (t === 'message') ecouteurPage = l; },
      postMessage: (m, cible) => { journal.versPage.push(m); journal.cibles.push(cible); },
    };
    fen.top = fen;                             // cadre principal : la garde passe
    const ctxPont = createContext({
      window: fen,
      document: {
        hidden: false,
        readyState: 'complete',
        documentElement: { getAttribute: () => marque },
        addEventListener: () => {},
      },
      location: { hostname: 'www.twitch.tv', origin: 'https://www.twitch.tv' },
      chrome: {
        runtime: {
          connect: () => {
            const [cotePont, coteFond] = couple(7);
            onConnect(coteFond);
            return cotePont;
          },
        },
      },
      setTimeout, clearTimeout, Date, console,
    });
    runInContext(readFileSync(join(RACINE, 'bridge.js'), 'utf8'), ctxPont);

    /* Le geste du panneau, à l'identique : c'est `demander()` qui pose cette
       enveloppe, et c'est elle qu'on doit reproduire pour que le test porte. */
    const depuisPanneau = (charge, tabId = 7) => new Promise((res) => {
      const rendu = onMessageFond({ type: 'tse-panneau', tabId, ...charge }, {},
                                  (r) => { journal.reponses.push(r); res(r); });
      journal.rendu = rendu;
      /* Les deux dialectes : Chrome rend `true` et répond par le rappel,
         Firefox rend une PROMESSE et ignore le rappel. Le harnais doit lire
         les deux, sans quoi il ne pourrait éprouver que celui qu'il connaît. */
      if (rendu && typeof rendu.then === 'function') {
        rendu.then((r) => { journal.reponses.push(r); res(r); });
      } else if (rendu === false && !journal.reponses.length) res(undefined);
    });
    // La page répond, dans le monde MAIN : bridge.js écoute la même fenêtre.
    const pageRepond = (charge) =>
      ecouteurPage({ source: fen, data: { tse: 'tse-panneau-res', ...charge } });

    /* LA PAGE ENTRE DANS LE CACHE AVANT/ARRIÈRE, et c'est Chrome qui ferme
       le canal : il prévient le bout qui reste — le fond — en posant
       `lastError` le temps de ses écouteurs. Rend le nombre de lectures. */
    const fermerParLeCache = () => {
      const avant = lecturesErreur;
      erreurPort = { message: 'The page keeping the extension port is moved into back/forward cache, so the message channel is closed.' };
      for (const l of coteFondDernier.fins) l();
      erreurPort = null;
      return lecturesErreur - avant;
    };

    return { journal, depuisPanneau, pageRepond, fermerParLeCache,
             etat: () => new Promise((res) => {
               onMessageFond({ type: 'tse-panneau-etat' }, {}, res);
             }) };
  };

  /* ── LE DÉFAUT LUI-MÊME ─────────────────────────────────────────────────── */
  {
    const t = contexteTransport();
    const p = t.depuisPanneau({ rapport: true });
    ok('la demande de rapport ATTEINT la page (le défaut signalé)',
       t.journal.versPage.length === 1 && t.journal.versPage[0].rapport === true,
       JSON.stringify(t.journal.versPage));
    /* ADRESSÉE À LA PAGE, PAS À « * » (4.25.0.10) : la même fenêtre, nommée
       par son origine. Mutant — le pont revenu à « * ». */
    ok('…adressée à l\'origine de la page, et non à « * »',
       t.journal.cibles.length === 1 && t.journal.cibles[0] === 'https://www.twitch.tv',
       JSON.stringify(t.journal.cibles));
    t.pageRepond({ id: t.journal.versPage[0]?.id, ok: true, data: { genere: 42 } });
    const r = await p;
    ok('…et sa réponse revient intacte jusqu\'au panneau',
       r && r.ok === true && r.data && r.data.genere === 42, JSON.stringify(r));
    /* Les observations du pont n'étaient jointes qu'aux ÉCHECS, et le
       rapport d'un utilisateur dont tout marchait affichait donc « le pont
       n'a pas répondu » — sur une réponse qu'il venait de rendre. Un champ
       de diagnostic qui ment dans le cas nominal fait douter des autres. */
    ok('…accompagnée de ce que le pont voit, MÊME quand tout va bien',
       r.observations && r.observations.marque === 'pret'
       && r.observations.pont === 'branché', JSON.stringify(r.observations));
  }

  /* ── LE CACHE AVANT/ARRIÈRE, CÔTÉ FOND (4.24.0.26) ───────────────────────
     Un utilisateur a lu, dans la liste d'erreurs de l'extension, « Unchecked
     runtime.lastError: The page keeping the extension port is moved into
     back/forward cache ». La 4.4.0 avait fait lire la cause au pont ; Chrome
     la donne aussi à l'autre bout, le worker, qui ne la lisait pas. Mutant —
     l'écouteur de déconnexion du fond qui ne la lit pas. */
  {
    const t = contexteTransport();
    const avant = await t.etat();
    const lues = t.fermerParLeCache();
    const apres = await t.etat();
    ok('la page entre dans le cache avant/arrière : le fond LIT la cause de la fermeture, et oublie le port',
       avant.ponts.length === 1 && lues >= 1 && apres.ponts.length === 0,
       JSON.stringify({ avant: avant.ponts, lues, apres: apres.ponts }));
  }

  /* ── LA CLASSE, PAS L'INSTANCE ──────────────────────────────────────────
     Corriger `rapport` sans corriger la recopie champ par champ aurait laissé
     le prochain champ tomber dans le même trou. On éprouve donc un nom que
     personne n'a écrit nulle part : s'il traverse, c'est que plus aucun des
     deux sauts ne tient de liste. */
  {
    const t = contexteTransport();
    const p = t.depuisPanneau({ champInedit: 'xyz', arg: 3 });
    ok('un champ que ni background.js ni bridge.js ne connaissent traverse quand même',
       t.journal.versPage[0]?.champInedit === 'xyz' && t.journal.versPage[0]?.arg === 3,
       JSON.stringify(t.journal.versPage[0]));
    t.pageRepond({ id: t.journal.versPage[0].id, ok: false, erreur: 'x',
                   observations: { marque: 'pret' }, partiel: { etape: 'i18n' } });
    const r = await p;
    ok('…et les champs d\'EXPLICATION de la réponse aussi (observations, partiel)',
       r?.observations?.marque === 'pret' && r?.partiel?.etape === 'i18n',
       JSON.stringify(r));
  }

  /* ── PAS DE CONTENT.JS : ON LE DIT TOUT DE SUITE ───────────────────────── */
  {
    const t = contexteTransport({ marque: null });
    const r = await t.depuisPanneau({ rapport: true });
    ok('sans le jalon de content.js, le pont répond SANS attendre l\'expiration',
       r && r.ok === false && r.erreur === 'page-absente', JSON.stringify(r));
    ok('…et il n\'a rien envoyé à une page qui n\'écoute pas',
       t.journal.versPage.length === 0, `${t.journal.versPage.length} envoi(s)`);
    ok('…en disant ce qu\'il voit à la place (hôte, readyState, pont)',
       r.observations && r.observations.hote === 'www.twitch.tv'
       && r.observations.etat === 'complete' && r.observations.pont === 'branché',
       JSON.stringify(r.observations));
  }

  /* ── LES DEUX DIALECTES DE RÉPONSE ────────────────────────────────────────
     Une réponse asynchrone à `runtime.onMessage` se signale de deux façons qui
     s'excluent : Chrome veut `return true` plus `sendResponse`, Firefox veut
     une PROMESSE. Ce fichier ne parlait que le premier. Je n'ai pas pu
     l'exécuter sur un vrai Firefox — il n'y en a pas sur cette machine — donc
     le code ne PARIE plus : il parle les deux, et c'est ici qu'on l'exige. */
  {
    const t = contexteTransport();
    const p = t.depuisPanneau({ rapport: true });
    ok('sur Chrome, l\'écouteur rend `true` et répond par sendResponse',
       t.journal.rendu === true, JSON.stringify(String(t.journal.rendu)));
    t.pageRepond({ id: t.journal.versPage[0].id, ok: true, data: { genere: 1 } });
    ok('…et la réponse arrive bien par ce chemin-là', (await p)?.ok === true);
  }
  {
    const t = contexteTransport({ firefox: true });
    const p = t.depuisPanneau({ rapport: true });
    ok('sur Firefox, il rend une PROMESSE — `true` n\'y suffit pas',
       !!t.journal.rendu && typeof t.journal.rendu.then === 'function',
       JSON.stringify(String(t.journal.rendu)));
    t.pageRepond({ id: t.journal.versPage[0].id, ok: true, data: { genere: 2 } });
    const r = await p;
    ok('…et cette promesse porte la réponse, sans passer par sendResponse',
       r && r.ok === true && r.data.genere === 2, JSON.stringify(r));
  }

  /* ── L'ONGLET SANS PONT, ET L'ÉTAT DU WORKER ───────────────────────────── */
  {
    const t = contexteTransport();
    const r = await t.depuisPanneau({ rapport: true }, 999);
    ok('un onglet sans pont rend « absent », et nomme les ponts connus',
       r && r.erreur === 'absent' && /7/.test(r.detail || ''), JSON.stringify(r));
    const e = await t.etat();
    ok('le worker sait se décrire sans passer par le pont',
       e && e.ok === true && e.ponts.join() === '7' && typeof e.workerMs === 'number',
       JSON.stringify(e));
  }
});

scenario('74. Erreurs — la taxonomie, et ce qu\'elle rend visible', async () => {
  /* CE SCÉNARIO EXISTE PARCE QUE « le rapport porte les erreurs » ÉTAIT VRAI
     ET NE VOULAIT PRESQUE RIEN DIRE. Le journal existait ; ce qui le
     remplissait, non. Sur les cinquante-deux `catch` du fichier, sept étaient
     instrumentés — et pas ceux qui comptent.

     Le trou le plus large : `post()`, l'unique point de passage du réseau,
     repliait CINQ échecs sur une même sentinelle muette. Un 429, un 5xx, un
     abandon au délai, un `fetch` qui rejette et un corps illisible se lisaient
     tous comme un cache vide. C'est LA panne la plus probable d'une extension
     dont tout l'affichage dépend d'une API tierce, et le rapport n'en disait
     pas un mot. Ce qui suit exige que chacune ait son nom. */
  const page = await freshTwitch();
  page.on('pageerror', () => {});
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { alpha: { id: 'a', createdAt: h, viewers: 1000, game: 'Art', tags: [] } };
    window.__addCard('alpha', 'Art', '1 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  /* Chaque levier se consomme en un appel : on arme, on force un balayage, et
     on attend que le journal ait GRANDI — pas une durée fixe, qui mentirait
     dès que la machine est chargée. */
  const provoquer = async (etat) => {
    const avant = await page.evaluate(() => window.tse.panneau.rapport().erreurs.length);
    await page.evaluate((e) => { Object.assign(window, e); window.tse.rescan(); }, etat);
    await attendre(page, (n) => window.tse.panneau.rapport().erreurs.length > n, 6000, avant);
  };
  await provoquer({ __httpStatus: 429 });
  await provoquer({ __abort: true });
  await provoquer({ __badJson: true });
  await provoquer({ __failNext: 1 });
  await provoquer({ __gqlErrors: true });

  const gql = await page.evaluate(() =>
    window.tse.panneau.rapport().erreurs.filter(e => e.source === 'gql').map(e => e.message));
  const porte = (m) => gql.some(x => x.includes(m));
  ok('un statut HTTP est recopié tel quel — 429 ne se répare pas comme un 503',
     porte('HTTP 429'), JSON.stringify(gql));
  ok('un abandon au délai est nommé abandon, et dit son délai',
     gql.some(x => /^abandon après \d+ ms$/.test(x)), JSON.stringify(gql));
  ok('un corps illisible n\'est pas confondu avec une panne de réseau',
     porte('corps illisible'), JSON.stringify(gql));
  ok('un fetch qui rejette est nommé échec de fetch',
     porte('échec de fetch'), JSON.stringify(gql));
  /* CELUI-CI EST LE PLUS SOURNOIS : HTTP 200, transport parfait, et un corps
     qui ne porte que des refus. Rien dans la couche réseau ne bronchait, et le
     cache restait vide sans la moindre trace. Il NOMME l'opération refusée
     (4.25.0.7) : un rapport réel en a montré vingt-sept sous une seule ligne,
     dont trois que rien ne rattachait à une requête. */
  ok('un 200 porteur d\'erreurs GraphQL est consigné, sans rien changer au flux — et nomme l\'opération refusée',
     gql.some((x) => /^réponse 200 avec erreurs GraphQL \(Tse\w+(, Tse\w+)*\)$/.test(x)), JSON.stringify(gql));

  const res = await page.evaluate(() => window.tse.panneau.rapport().reseau);
  ok('le rapport dit combien d\'appels ont été passés, et combien ont échoué',
     res.appels >= 5 && res.echecs >= 4, JSON.stringify(res));
  ok('…et depuis quand le dernier a réussi — zéro appel et zéro succès se ressemblaient',
     Number.isFinite(res.dernierSuccesIlYaMs), JSON.stringify(res.dernierSuccesIlYaMs));

  /* ── LES COMPTEURS SURVIVENT À CE QUE LA FENÊTRE LAISSE TOMBER ─────────── */
  const bilan = await page.evaluate(async () => {
    const av = window.tse.panneau.rapport().bilanErreurs.total;
    for (let i = 0; i < 80; i++) {
      window.postMessage({ tse: 'tse-panneau-req', id: 9000 + i, section: 'noyade-' + i }, '*');
    }
    await new Promise(r => setTimeout(r, 400));
    const r = window.tse.panneau.rapport();
    return { av, total: r.bilanErreurs.total, sources: r.bilanErreurs.sources,
             journal: r.erreurs.length,
             gqlEncore: r.erreurs.some(e => e.source === 'gql') };
  });
  ok('quatre-vingts défauts n\'entrent pas dans une fenêtre de quarante',
     bilan.journal === 40, `${bilan.journal} entrées`);
  ok('…mais le TOTAL, lui, les compte tous — la fenêtre ne ment plus par omission',
     bilan.total >= bilan.av + 80, JSON.stringify({ av: bilan.av, total: bilan.total }));
  ok('…et la fenêtre a bien évincé les erreurs réseau — sans quoi le total ne prouve rien',
     bilan.gqlEncore === false, 'des entrées gql sont encore dans le journal');
  ok('…et chaque famille garde son compte, sa première et sa dernière apparition',
     bilan.sources.some(s => s.source === 'gql' && s.n >= 5
                             && s.premiere > 0 && s.derniere >= s.premiere),
     JSON.stringify(bilan.sources.find(s => s.source === 'gql')));

  /* ── DEUX DÉFAUTS QUI ALTERNENT NE DOIVENT PAS VIDER LE JOURNAL ─────────
     Le dédoublonnage ne comparait qu'à la DERNIÈRE entrée. Deux problèmes qui
     se succèdent — un échec réseau et le repli qui le suit — se réinsèrent
     alors l'un l'autre indéfiniment et chassent tout le reste en quelques
     secondes. La comparaison porte maintenant sur toute la liste. */
  const alterne = await page.evaluate(async () => {
    for (let i = 0; i < 60; i++) {
      window.postMessage({ tse: 'tse-panneau-req', id: 20000 + i,
                           section: i % 2 ? 'ping' : 'pong' }, '*');
    }
    await new Promise(r => setTimeout(r, 400));
    const j = window.tse.panneau.rapport().erreurs;
    return { deux: j.filter(e => /ping|pong/.test(e.message)),
             autres: j.filter(e => /noyade-/.test(e.message)).length };
  });
  ok('deux défauts qui alternent tiennent en DEUX entrées, comptées',
     alterne.deux.length === 2 && alterne.deux.every(e => e.n === 30),
     JSON.stringify(alterne.deux.map(e => [e.message, e.n])));
  ok('…donc ils n\'ont chassé personne du journal',
     alterne.autres > 0, `${alterne.autres} entrées antérieures survivantes`);

  /* ── LES SONDES CASSÉES ENTRENT AU JOURNAL ────────────────────────────────
     Twitch qui change son markup est la panne la plus probable de ce produit —
     c'est la raison d'être des sondes. Elle n'apparaissait pourtant pas dans
     le bloc ERREURS : elle ne se lisait que dans le tableau des sondes, qui
     donne l'état de MAINTENANT. Un rapport pris après un rechargement réussi
     n'en gardait aucune trace. */
  const sondes = await page.evaluate(() => {
    const vrai = console.warn; console.warn = () => {};
    try {
      /* On casse `followedSection`, et PAS `#side-nav` : sans racine, le
         contrôle sort avant d'avoir sondé quoi que ce soit, et l'assertion
         mesurerait un garde-fou. Le seuil de la sonde demande par ailleurs
         une barre peuplée — le harnais n'a que deux liens — d'où les cinq
         ancres ajoutées, et le voile levé comme au scénario 71. */
      const nav = document.getElementById('side-nav');
      for (let i = 0; i < 5; i++) {
        const a = document.createElement('a'); a.href = '/x' + i; nav.appendChild(a);
      }
      const sec = document.querySelector('.side-nav-section[aria-label]');
      sec.removeAttribute('aria-label');
      sec.querySelectorAll('[class*="followed-side-nav-header"]')
         .forEach(e => { e.className = 'entete-neutre'; });
      /* La troisième prise, depuis la 3.92 : le marqueur de Twitch, sur lequel
         `followedSection()` se rabat. Une sonde ne peut crier que si
         l'extension a réellement perdu la section. */
      document.querySelectorAll('a[data-test-selector="followed-channel"]')
        .forEach(a => a.setAttribute('data-test-selector', 'recommended-channel'));
      document.body.classList.remove('tse-loading');
      /* DEUX LECTURES, parce qu'une seule n'est plus un verdict : une rupture
         se confirme avant de s'annoncer (cf. scénario 71). Le journal ne doit
         donc porter la trace QUE d'un incident confirmé — c'est la même
         exigence, vue depuis l'autre bout. */
      window.tse.diagnose.auto();
      window.tse.diagnose.auto();
      return window.tse.panneau.rapport().erreurs.filter(e => e.source === 'sondes');
    } finally { console.warn = vrai; }
  });
  ok('une sonde critique cassée est DATÉE au journal, pas seulement affichée',
     sondes.length > 0 && sondes.some(e => /followedSection/.test(e.message)),
     JSON.stringify(sondes.map(e => e.message)));

  await page.close();

  /* ── LE STOCKAGE : LA LECTURE COMPTE AUTANT QUE L'ÉCRITURE ────────────────
     Les quatre ÉCRITURES étaient instrumentées, les quatre LECTURES non. C'est
     pourtant la lecture qui explique « mon historique a disparu » : un JSON
     corrompu par une écriture interrompue se lit comme une mémoire vide, et
     l'extension repartait de zéro sans un mot. On empoisonne les quatre
     magasins AVANT le chargement de la page — c'est le seul moment où load()
     tourne. */
  const poison = await freshTwitch(undefined, [], '/', () => {
    try {
      for (const k of ['tse:visits', 'tse:subs', 'tse:roster', 'tse:livelag']) {
        localStorage.setItem(k, '{ceci n\'est pas du JSON');
      }
    } catch { /* stockage refusé : le test s'en apercevra */ }
  });
  poison.on('pageerror', () => {});
  await attendre(poison, () => !!(window.tse && window.tse.panneau));
  const lectures = await poison.evaluate(() =>
    window.tse.panneau.rapport().erreurs
      .filter(e => e.source === 'stockage').map(e => e.message));
  ok('les QUATRE magasins signalent leur lecture illisible, chacun par son nom',
     ['visites', 'abonnements', 'roster', 'mesures']
       .every(m => lectures.some(x => x.includes('lecture ' + m))),
     JSON.stringify(lectures));

  /* ── EFFACER, ET SAVOIR QUE ÇA N'A PAS EFFACÉ ─────────────────────────── */
  const efface = await poison.evaluate(() => {
    const vrai = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function () {
      throw new DOMException('refusé', 'SecurityError');
    };
    try { window.tse.reset(); } catch { /* on veut le journal, pas l'exception */ }
    finally { Storage.prototype.removeItem = vrai; }
    return window.tse.panneau.rapport().erreurs
      .filter(e => /effacement/.test(e.message)).map(e => e.message);
  });
  ok('un effacement refusé est consigné — « j\'ai effacé et ça revient » s\'instruit',
     efface.length > 0 && efface.some(m => /SecurityError/.test(m)),
     JSON.stringify(efface));

  await poison.close();
});
