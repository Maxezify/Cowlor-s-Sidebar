// La frise des catégories d'un direct : le VOD, les clips, les coupures, les
// subathons.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, RACINE } from '../support/banc.mjs';
import { fresh, freshTwitch, hoverLogin, apercuDe } from '../support/pages.mjs';

scenario('78. Aperçu — la frise des catégories traversées', async () => {
  /* CE QUE CE BLOC SAIT ET QUE TWITCH NE MONTRE PAS. Les chapitres d'un
     stream n'existent, chez Twitch, que sur le VOD et après coup. Pour un live
     EN COURS, la suite des catégories traversées n'est affichée nulle part —
     alors que le pipeline la voit passer toutes les 30 s et la jetait.

     LA FRISE NE SAIT QUE CE QU'ELLE A VU, et c'est le point le plus délicat de
     l'affichage : un onglet ouvert à la troisième heure d'un live ignore les
     deux premières. Présenter le premier segment observé comme le début du
     live serait une invention. On connaît l'heure de départ du stream, donc la
     part non observée est MESURÉE et dessinée à sa vraie proportion. */
  const page = await freshTwitch();
  const DEBUT = Date.now() - 30 * 60_000;          // live commencé il y a 30 min
  await page.evaluate((d) => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(d).toISOString(),
                             viewers: 1000, game: 'Just Chatting', tags: [] } };
    window.__addCard('alpha', 'Just Chatting', '1 k');
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  const survoler = async () => {
    await hoverLogin(page, 'alpha');
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const relacher = async () => {
    await page.evaluate(() => {
      const c = document.querySelector('.side-nav-card');
      c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    });
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };
  // Bascule de catégorie : on change la fixture, on force un relevé, et on
  // attend que la CARTE porte la nouvelle catégorie — pas une durée fixe, qui
  // mentirait dès que la machine est chargée.
  const basculer = async (jeu) => {
    await page.evaluate((j) => { window.__fx.alpha.game = j; window.tse.rescan(); }, jeu);
    await attendre(page,
      (j) => document.querySelector('.side-nav-card')?.dataset.tseCategory === j, 8000, jeu);
  };
  const frise = () => page.evaluate(() => {
    const bloc = document.querySelector('.tse-preview__frise');
    if (!bloc) return null;
    return {
      parts: [...bloc.querySelectorAll('.tse-preview__frise-part')].map(p => ({
        poids: parseFloat(p.style.flex),
        inconnu: p.classList.contains('tse-preview__frise-part--inconnu'),
      })),
      lignes: [...bloc.querySelectorAll('.tse-preview__frise-ligne')].map(l => ({
        nom: l.querySelector('.tse-preview__frise-nom').textContent,
        duree: l.querySelector('.tse-preview__frise-duree')?.textContent || '',
        inconnu: l.classList.contains('tse-preview__frise-ligne--inconnu'),
        encours: l.classList.contains('tse-preview__frise-ligne--encours'),
      })),
      barreCachee: bloc.querySelector('.tse-preview__frise-barre')
                       .getAttribute('aria-hidden') === 'true',
    };
  });

  /* ── LE CAS OÙ LA FRISE N'A RIEN À DIRE ──────────────────────────────────
     Ce seuil a bougé DEUX fois, et les deux mouvements viennent de rapports
     d'utilisateur — c'est-à-dire de la seule source qui puisse trancher.

     D'abord un basculement était EXIGÉ. « Je n'ai pas la nouveauté », cinq
     minutes après l'installation : une fonctionnalité qui peut rester
     invisible des heures ne se distingue pas d'une fonctionnalité cassée.

     Puis le seuil est tombé à un segment, et l'affichage est devenu ceci :
     « non observé 2h52 / Discussions 3m ». Deuxième rapport : « il faut pas
     qu'on puisse avoir la partie non observé ». Il avait raison — cette
     barre-là ne dit rien du LIVE, elle dit que nous regardons depuis trois
     minutes.

     LE POINT D'ÉQUILIBRE est donc « avoir quelque chose à dire », et non
     « avoir vu un basculement » : deux segments, OU un prélude venu du VOD,
     OU un live vu depuis son début. Ce que l'on ne fait PAS, c'est prolonger
     la catégorie courante jusqu'au départ du stream pour faire disparaître le
     hachuré : un streamer qui a basculé cinq minutes avant qu'on ouvre Twitch
     se verrait attribuer sept heures d'une catégorie qu'il vient de prendre. */
  await survoler();
  ok('un live commencé avant nous, dont on ne connaît qu\'une catégorie, se tait',
     (await frise()) === null && (await apercuDe(page)) === 'alpha',
     'la frise a montré une barre presque entièrement hachurée');
  await relacher();

  /* Deux durées franchement différentes, pour que la proportion se mesure. */
  await basculer('Hades II');
  await wait(page, 1200);
  await basculer('Overwatch');
  await wait(page, 120);
  await survoler();

  const f = await frise();
  ok('après deux basculements, la frise apparaît',
     f !== null && f.lignes.length > 0, JSON.stringify(f));
  ok('…avec les trois catégories traversées, dans l\'ordre du temps',
     f.lignes.filter(l => !l.inconnu).map(l => l.nom).join(' → ')
       .includes('Hades II') && f.lignes.length === 4,
     JSON.stringify(f.lignes.map(l => l.nom)));
  ok('…la dernière étant marquée « en cours »',
     f.lignes[f.lignes.length - 1].encours === true
     && f.lignes.filter(l => l.encours).length === 1,
     JSON.stringify(f.lignes.map(l => [l.nom, l.encours])));

  /* ── L'AVEU À L'ÉCHELLE ─────────────────────────────────────────────────
     Trente minutes de live avant notre première vue : le segment hachuré doit
     exister ET peser trente minutes, pas un ornement de taille fixe. C'est ce
     qui distingue un aveu d'une décoration. */
  ok('la part NON OBSERVÉE est dessinée, et à sa taille réelle',
     f.parts[0].inconnu === true && f.parts[0].poids > 25 * 60_000
     && f.parts[0].poids < 35 * 60_000,
     JSON.stringify(f.parts[0]));
  ok('…et elle est nommée dans la liste, pas seulement dessinée',
     f.lignes[0].inconnu === true && /^\d+h\d\d$|^\d+m$/.test(f.lignes[0].duree),
     JSON.stringify(f.lignes[0]));
  /* LA PROPORTION, ÉPROUVÉE SUR DES DURÉES QU'ON A IMPOSÉES. Hadès II a duré
     1 200 ms de test, Overwatch 120 : le rapport doit se retrouver dans les
     largeurs, sans quoi la barre serait un ornement plutôt qu'une mesure.

     POURQUOI 1 200 ET NON 450, qui suffisait avant la 3.95 : le dernier
     segment est « en cours », donc son poids se calcule AU RENDU — et le rendu
     n'arrive plus qu'après le délai d'intention. Overwatch pèse désormais ses
     120 ms plus les 200 du délai, soit près du triple de ce qu'on croyait lui
     donner. L'écart imposé doit rester franc devant cette latence, sinon c'est
     elle que l'assertion mesure. La
     première rédaction de cette assertion attendait « le plus long est le
     premier » — c'était faux de MON propre test : le premier segment ne dure
     que le temps qui sépare la première observation du premier basculement,
     soit 75 ms ici. L'assertion mesurait mal ce que le test faisait. */
  ok('les segments pèsent leur durée : Hadès II tient plus du triple d\'Overwatch',
     f.parts.length === 4 && f.parts[2].poids > f.parts[3].poids * 2.5,
     JSON.stringify(f.parts.map(p => Math.round(p.poids))));
  /* La barre porte la couleur, la liste porte le sens. Une barre annoncée aux
     lecteurs d'écran ferait lire quatre div vides. */
  ok('la barre est décorative — c\'est la liste qui porte l\'information',
     f.barreCachee === true, 'la barre n\'est pas aria-hidden');

  /* ── CANONIQUE CONTRE LIBELLÉ, DANS LES DEUX SENS ────────────────────────
     Twitch rend deux noms pour une catégorie : `name` (canonique, stable) et
     `displayName` (traduit, variable). Comparer les LIBELLÉS ferait naître un
     faux segment au premier changement de langue de l'interface ; comparer
     seulement les canoniques sans mémoriser le libellé afficherait des noms
     anglais dans une interface française. Les deux sens comptent. */
  await relacher();
  const langue = await page.evaluate(() => (window.__lastAcceptLanguage || 'en').slice(0, 2));
  await page.evaluate((l) => {
    // MÊME canonique, libellé qui change : Twitch se met à traduire.
    window.__i18nCats['Overwatch'] = { [l]: 'Surveillance' };
    window.tse.rescan();
  }, langue);
  await wait(page, 400);
  await survoler();
  const f2 = await frise();
  ok('un LIBELLÉ qui change ne crée pas de segment — la comparaison est canonique',
     f2.lignes.length === 4, JSON.stringify(f2.lignes.map(l => l.nom)));
  ok('…mais c\'est bien le libellé traduit qui s\'affiche',
     f2.lignes[f2.lignes.length - 1].nom === 'Surveillance',
     JSON.stringify(f2.lignes[f2.lignes.length - 1].nom));

  await relacher();
  await page.evaluate((l) => {
    // DEUX canoniques différents, un SEUL libellé : le segment doit naître
    // quand même. C'est le test qui échouerait si l'on comparait les libellés.
    window.__i18nCats['Fortnite'] = { [l]: 'Surveillance' };
  }, langue);
  await basculer('Fortnite');
  await survoler();
  const f3 = await frise();
  ok('deux catégories qui portent le MÊME libellé restent deux segments',
     f3.lignes.length === 5
     && f3.lignes.slice(-2).every(l => l.nom === 'Surveillance'),
     JSON.stringify(f3.lignes.map(l => l.nom)));

  /* ── UNE NOUVELLE SESSION REPART DE ZÉRO ─────────────────────────────────
     L'identifiant de stream change à chaque redémarrage, et garder la frise
     ferait porter au nouveau live les durées de l'ancien.

     LE DÉCOR A DÛ CHANGER, ET C'EST LE PROPRE DE CE SCÉNARIO DE LE DIRE.
     L'identifiant change AUSSI à chaque reprise après coupure, et ce n'est
     donc plus lui qui décide : c'est l'ORIGINE du direct (cf. scénario 95).
     La rédaction d'avant se contentait de changer l'identifiant — ce qui
     décrit aujourd'hui une reprise, dont la frise est justement CONSERVÉE.
     Pour éprouver une vraie nouvelle session il faut donc une vraie coupure :
     on éteint la chaîne au-delà de la borne de reprise, puis on la rallume. */
  await relacher();
  await page.evaluate(() => {
    window.__avant = { ...window.__fx.alpha };
    window.__fx.alpha = null;
    window.tse.rescan();
  });
  await wait(page, 3400);          // au-delà de RECONNECT_GAP_MAX
  await page.evaluate(() => {
    window.__fx.alpha = { ...window.__avant, sid: 's-neuve',
                          createdAt: new Date().toISOString(), game: 'Just Chatting' };
    window.tse.rescan();
  });
  await attendre(page,
    () => document.querySelector('.side-nav-card')?.dataset.tseCategory === 'Just Chatting', 8000);
  await survoler();
  const f4 = await frise();
  ok('une nouvelle session repart d\'une seule catégorie',
     f4 !== null && f4.lignes.length === 1 && f4.lignes[0].encours === true,
     JSON.stringify(f4 && f4.lignes.map(l => l.nom)));
  /* Et sans part hachurée : le stream vient de commencer, on l'a vu depuis le
     début, il n'y a rien à avouer. C'est le seul cas où la frise est complète. */
  ok('…et sans part non observée, puisqu\'on l\'a vue depuis son début',
     f4.parts.length === 1 && f4.parts[0].inconnu === false,
     JSON.stringify(f4.parts));

  /* ── CE QUE LA 4.3 A RETOURNÉ, ET POURQUOI ───────────────────────────────
     Cette assertion disait l'inverse : une catégorie inconnue EFFAÇAIT la
     frise, « oubliée plutôt que remplie de trous ». Le raisonnement tenait sur
     l'instant et manquait le cas qui compte — un direct qui REPREND n'a pas
     encore de catégorie pendant les premières secondes, et le passé qu'on
     venait de préserver partait avec. Deux signalements l'ont montré : « il
     avait une frise avant, et il n'en a plus du tout quand il a repris », et
     une chaîne qui n'annonce jamais de catégorie n'avait jamais de frise.

     LE SILENCE NE DÉTRUIT PLUS, IL S'ABSTIENT : on n'ouvre pas de segment sur
     une catégorie qu'on ne connaît pas — se taire n'est pas inventer — mais ce
     qui est déjà observé reste. Le décor pose deux catégories AVANT le trou,
     sans quoi la frise se tairait pour une autre raison (un segment unique ne
     fait pas une frise) et l'assertion ne prouverait rien. */
  await relacher();
  await page.evaluate(() => { window.__fx.alpha.game = 'VALORANT'; window.tse.rescan(); });
  await wait(page, 600);
  await page.evaluate(() => { window.__fx.alpha.game = null; window.tse.rescan(); });
  await wait(page, 600);
  await survoler();
  const f5 = await frise();
  ok('une catégorie inconnue laisse la frise en place au lieu de la détruire',
     f5 !== null && f5.lignes.length === 2
     && f5.lignes.some(l => /VALORANT/.test(l.nom)),
     JSON.stringify(f5 && f5.lignes.map(l => l.nom)));

  await page.close();
});

scenario('79. Aperçu — le passé du live, comblé par les chapitres du VOD', async () => {
  /* « FAUDRA LE CONNAÎTRE MÊME SI ON N'ÉTAIT PAS SUR TWITCH. » La frise ne
     savait que ce qu'elle avait vu, et la capture d'un utilisateur le montrait
     crûment : « non observé 6h04 » écrasant deux segments de deux minutes.

     Il existe une source, et une seule. Twitch n'expose nulle part
     l'historique de catégories d'un stream EN COURS — mais si la chaîne
     archive ses diffusions, le VOD existe dès le début et gagne un « moment »
     à chaque changement de jeu.

     CE SCÉNARIO NE PROUVE PAS QUE LA REQUÊTE EST JUSTE. Elle n'a jamais été
     exécutée contre le vrai Twitch : la machine où elle a été écrite n'a pas
     accès à twitch.tv. Ce qu'il prouve, c'est que la FUSION est correcte et
     que TOUT échec retombe sans rien casser — y compris celui qui arriverait
     si la requête était fausse. C'est la seule garantie qu'on puisse donner
     sans exécuter, et c'est celle qui compte : au pire, l'utilisateur retrouve
     la frise d'aujourd'hui. */
  const page = await freshTwitch();
  const H = 60 * 60_000;
  const DEBUT = Date.now() - 3 * H;
  await page.evaluate((d) => {
    const iso = new Date(d).toISOString();
    const mk = (g) => ({ id: 'x', createdAt: iso, viewers: 900, game: g, tags: [] });
    window.__fx = { alpha: mk('Overwatch'), beta: mk('Overwatch'), gamma: mk('Overwatch'),
                    epsilon: mk('Overwatch'), zeta: mk('Overwatch'), eta: mk('Overwatch'),
                    theta: mk('Overwatch'), iota: mk('Overwatch'), kappa: mk('Overwatch'),
                    lambda: mk('Overwatch'),
                    delta: { id: 'x', createdAt: new Date().toISOString(),
                             viewers: 900, game: 'Overwatch', tags: [] } };
    window.__vod = {
      // Trois chapitres : le live a commencé sur Discussions.
      alpha: { createdAt: iso, chapitres: [
        { pos: 0, jeu: 'Just Chatting' },
        { pos: 24 * 60_000, jeu: 'Hades II' },
        { pos: 131 * 60_000, jeu: 'Overwatch' }] },
      // Ce que rendrait un champ que le schéma ne connaît pas.
      beta: 'erreur',
      // Une chaîne qui n'archive pas ses diffusions.
      gamma: 'sansvod',
      /* Un chapitre DANS LE FUTUR par rapport à notre observation. Ce n'est
         pas une lubie : la base de temps du VOD peut être postérieure au
         départ du stream, et les positions se traduisent alors en instants
         plus tardifs que la réalité. Sans garde, notre segment observé
         s'ajouterait APRÈS un chapitre qui commence plus tard que lui — une
         frise qui remonte le temps. */
      epsilon: { createdAt: iso, chapitres: [
        { pos: 0, jeu: 'Just Chatting' },
        { pos: 4 * 60 * 60_000, jeu: 'Hades II' }] },
      /* UN VOD QUI COUVRE LE LIVE ET NE PORTE AUCUN CHANGEMENT. C'est le cas
         que le premier rapport d'utilisateur a révélé — huit sur dix-neuf — et
         ce n'est pas un silence : les chapitres marquent les CHANGEMENTS, donc
         leur absence sur un enregistrement complet atteste que la catégorie
         n'a pas bougé. */
      zeta: { createdAt: iso, chapitres: [] },
      /* Le même, MAIS l'enregistrement a démarré bien après le live. Il ne
         couvre pas le début, donc il n'atteste rien de ce début. */
      eta: { createdAt: new Date(Date.now() - 10 * 60_000).toISOString(), chapitres: [] },
      // theta, iota et kappa n'exposent PAS archiveVideo : le repli s'en charge.
      theta: 'sansvod',
      iota: 'sansvod',
      kappa: 'sansvod',
      lambda: 'sansvod',
    };
    /* LE REPLI. `archiveVideo` a rendu null pour ces deux-là — ce qui peut
       vouloir dire « la chaîne n'archive pas », définitif, ou seulement que
       l'enregistrement en cours n'est pas exposé par CE champ. La seconde
       porte tranche : theta a bien une archive qui couvre son live, iota n'en
       a qu'une d'hier, qui ne prouve rien. */
    window.__vodRecent = {
      theta: { createdAt: iso, lengthSeconds: 3 * 3600, chapitres: [
        { pos: 0, jeu: 'Just Chatting' },
        { pos: 60 * 60_000, jeu: 'Hades II' }] },
      /* iota : le VOD d'il y a trente heures, long de quatre. Il s'est terminé
         vingt-six heures avant que ce live ne commence — aucun recouvrement,
         rejet juste. C'est le cas que la valeur absolue attrapait déjà. */
      iota: { createdAt: new Date(d - 30 * 60 * 60_000).toISOString(),
              lengthSeconds: 4 * 3600, chapitres: [] },
      /* lambda : LE CAS QUE LA VALEUR ABSOLUE JETAIT. L'enregistrement a
         commencé quarante minutes AVANT ce live et tourne toujours : c'est un
         stream qui a reconnecté, `stream.createdAt` est reparti, le VOD non.
         Il recouvre donc le live, et ses chapitres nous regardent. Le rapport
         d'un utilisateur a montré dix rejets de ce type, dont un à −39 min. */
      lambda: { createdAt: new Date(d - 40 * 60_000).toISOString(),
                lengthSeconds: 4 * 3600, chapitres: [
                  { pos: 0, jeu: 'Just Chatting' },
                  { pos: 20 * 60_000, jeu: 'Hades II' },
                  { pos: (40 + 90) * 60_000, jeu: 'Overwatch' }] },
      // kappa : rien du tout. La chaîne n'archive pas, un point c'est tout.
    };
    for (const l of ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta',
                     'theta', 'iota', 'kappa', 'lambda']) {
      window.__addCard(l, 'Overwatch', '900');
    }
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 11);

  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const relacher = async (login) => {
    await page.evaluate((l) => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === l)
        ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };
  const lignes = () => page.evaluate(() =>
    [...document.querySelectorAll('.tse-preview__frise-ligne')].map(l => ({
      nom: l.querySelector('.tse-preview__frise-nom').textContent,
      duree: l.querySelector('.tse-preview__frise-duree')?.textContent || '',
      inconnu: l.classList.contains('tse-preview__frise-ligne--inconnu'),
    })));
  const appelsVod = () => page.evaluate(() =>
    window.__calls.filter(c => (c.names || []).includes('TseVodChapters')).length);
  const bilan = () => page.evaluate(() => window.tse.panneau.rapport().reseau.chapitres);

  /* ── LE CAS QUI MOTIVE TOUT ──────────────────────────────────────────────── */
  await survoler('alpha');
  await attendre(page,
    () => document.querySelectorAll('.tse-preview__frise-ligne').length >= 3, 8000);
  const a = await lignes();
  ok('les chapitres du VOD comblent le passé : la frise part du début du live',
     a.length === 3 && !a.some(l => l.inconnu),
     JSON.stringify(a.map(l => l.nom + ' ' + l.duree)));
  /* Défensive : une assertion qui LÈVE au lieu d'échouer emporte le banc
     entier et masque les scénarios suivants. C'est arrivé ici même. */
  ok('…dans l\'ordre, avec les durées que les positions imposent',
     a.length === 3 && a[0].duree === '24m' && a[1].duree === '1h47',
     JSON.stringify(a.map(l => [l.nom, l.duree])));

  /* ── LA FUSION : CE QUE LES CHAPITRES NE SAVENT PAS ENCORE ────────────────
     Twitch met un moment à publier un chapitre. Un basculement observé APRÈS
     la récupération doit s'ajouter — sans quoi la frise serait figée à l'état
     du VOD, en retard sur ce qu'on voit. */
  await relacher('alpha');
  await page.evaluate(() => { window.__fx.alpha.game = 'Minecraft'; window.tse.rescan(); });
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .find(c => c.dataset.tseLogin === 'alpha')?.dataset.tseCategory === 'Minecraft', 8000);
  await survoler('alpha');
  await attendre(page,
    () => document.querySelectorAll('.tse-preview__frise-ligne').length >= 4, 8000);
  const b = await lignes();
  ok('un basculement observé APRÈS les chapitres s\'ajoute à leur suite',
     b.length === 4 && b[3].nom === 'Minecraft' && !b.some(l => l.inconnu),
     JSON.stringify(b.map(l => l.nom)));

  /* ── LES TROIS ÉCHECS, ET LE SEUL COMPORTEMENT ADMIS : NE RIEN CASSER ─────
     Aucun d'eux ne doit produire d'affichage faux. Comme la chaîne n'a qu'une
     catégorie observée et que son live a commencé avant nous, le repli correct
     est le SILENCE — le même que sans chapitres du tout. Ce qui doit parler,
     en revanche, ce sont les compteurs : c'est par eux, et par eux seuls,
     qu'on saura ce que Twitch a répondu. */
  await relacher('alpha');
  await survoler('beta');
  await wait(page, 900);
  /* L'APERÇU EST OUVERT, et il se vérifie : sans lui il n'y a pas de frise non
     plus, et un silence ne se distingue pas d'une panne. De même plus bas. */
  ok('une requête REFUSÉE par le schéma ne produit aucun affichage faux',
     (await lignes()).length === 0 && (await apercuDe(page)) === 'beta', JSON.stringify(await lignes()));
  const journal = await page.evaluate(() => window.tse.panneau.rapport().erreurs
    .filter(e => e.source === 'gql' || e.source === 'chapitres').map(e => e.message));
  ok('…et elle est CONSIGNÉE — c\'est ainsi qu\'on saura si la requête est fausse',
     journal.some(m => /erreurs GraphQL/.test(m)), JSON.stringify(journal));

  await relacher('beta');
  await survoler('gamma');
  await wait(page, 900);
  ok('une chaîne qui n\'archive pas ses diffusions ne produit rien non plus',
     (await lignes()).length === 0 && (await apercuDe(page)) === 'gamma', JSON.stringify(await lignes()));
  /* ── LE COMPTEUR, QUI EST LA VRAIE LEÇON DE CE SCÉNARIO ───────────────────
     Le premier rapport reçu après la mise en service portait « ERREURS (0) »
     et « echecs 0 ». On ne pouvait donc PAS savoir si la requête avait été
     envoyée, ni ce qu'elle avait rendu — trois causes possibles, trois
     réparations opposées, aucun moyen de choisir. Ces compteurs ferment cette
     question, et ils ne vont PAS au journal d'erreurs : une chaîne qui
     n'archive pas ses diffusions est un cas ordinaire, pas un défaut. C'est la
     leçon de l'onglet « mobile », appliquée avant de la répéter. */

  /* ── LA REQUÊTE QU'ON NE FAIT PAS ────────────────────────────────────────
     Une chaîne suivie depuis le début de son live n'a rien à combler. Une
     requête qui n'apprend rien est une requête de trop, et c'est la seule
     assertion qui empêche ce module de doubler le trafic de l'aperçu. */
  await relacher('gamma');
  const avant = await appelsVod();
  await survoler('delta');
  await wait(page, 900);
  ok('aucune requête pour un live vu depuis son début : rien à combler',
     (await appelsVod()) === avant && (await apercuDe(page)) === 'delta', `${await appelsVod()} appels contre ${avant}`);

  /* ── LE VOD QUI ATTESTE LA CONTINUITÉ ────────────────────────────────────
     C'est la réponse au deuxième rapport : « j'aimerais quand même avoir cette
     fonctionnalité même s'il y a une seule catégorie durant le stream ». On ne
     l'obtient PAS en prolongeant la catégorie courante par hypothèse — on
     l'obtient parce que l'enregistrement, qui couvre tout le live, ne porte
     aucun changement de jeu. C'est une preuve, pas une supposition. */
  await relacher('delta');
  await survoler('zeta');
  await attendre(page,
    () => document.querySelectorAll('.tse-preview__frise-ligne').length >= 1, 8000);
  const z = await lignes();
  ok('un VOD complet SANS changement fait remonter la frise au début du live',
     z.length === 1 && z[0].nom === 'Overwatch' && !z[0].inconnu,
     JSON.stringify(z));
  ok('…et la durée couvre le live entier, pas notre fenêtre d\'observation',
     /^3h0\d$/.test(z[0].duree.split(' ')[0]), JSON.stringify(z[0].duree));

  /* ── ET CELUI QUI N'ATTESTE RIEN ─────────────────────────────────────────
     L'enregistrement a démarré dix minutes après le live : l'absence de
     chapitre ne dit rien des trois heures précédentes. Sans cette garde, la
     preuve deviendrait une hypothèse déguisée. */
  await relacher('zeta');
  await survoler('eta');
  await wait(page, 900);
  ok('un VOD démarré APRÈS le live n\'atteste rien, et la frise se tait',
     (await lignes()).length === 0 && (await apercuDe(page)) === 'eta', JSON.stringify(await lignes()));

  /* ── LA SECONDE PORTE A ÉTÉ RETIRÉE, ET CE QUI LA COUVRAIT AVEC ────────
     QUATRE SOUS-TESTS VIVAIENT ICI — « theta » (le repli prend le relais),
     « iota » (l'archive d'hier n'est pas prise pour celle du live), « kappa »
     (aucune archive du tout) et « lambda » (un enregistrement antérieur qui
     RECOUVRE le live est retenu). Ils éprouvaient le repli par la liste des
     archives, que la 4.17.1 a retiré : quatre rapports de terrain, vingt et
     une tentatives, ZÉRO résultat, et jamais de justesse — l'archive trouvée
     était toujours celle d'un autre jour.

     ON LES RETIRE PLUTÔT QUE DE LES LAISSER VERDIR POUR RIEN. Deux d'entre
     eux — « iota » et « kappa » — passaient encore après le retrait, mais
     pour la mauvaise raison : ils assertent qu'on n'affiche RIEN, ce qui est
     désormais vrai sans qu'aucune garde n'ait à jouer. Une assertion qui ne
     peut plus échouer ne dit plus rien, et en garder deux de cette sorte
     apprendrait à leur faire confiance à tort.

     CE QUI N'EST DONC PLUS COUVERT, ET QUI SE DIT : le cas d'un stream ayant
     RECONNECTÉ dont l'enregistrement, commencé avant le live, le recouvre.
     Sans le repli, la frise s'en tient à `archiveVideo` — le chemin que les
     sous-tests « alpha » à « eta » ci-dessus éprouvent au complet. Si le
     besoin revenait, c'est ce paragraphe qu'il faudrait défaire, et les
     décors sont restés dans le harnais pour ça. */

  /* ── UNE FRISE NE REMONTE PAS LE TEMPS ──────────────────────────────────
     Le dernier chapitre est postérieur à notre propre observation. Notre
     segment ne doit PAS s'ajouter derrière lui : il commencerait avant ce qui
     le précède, et la durée du chapitre serait négative. La frise doit donc
     s'en tenir aux chapitres. */
  await relacher('eta');
  await survoler('epsilon');
  await attendre(page,
    () => document.querySelectorAll('.tse-preview__frise-ligne').length >= 2, 8000);
  const e = await lignes();
  ok('un segment observé ANTÉRIEUR au dernier chapitre n\'est pas ajouté',
     e.length === 2 && e[1].nom === 'Hades II'
     && !e.some(l => l.nom === 'Overwatch'),
     JSON.stringify(e.map(l => l.nom)));
  await relacher('epsilon');

  /* ── LES COMPTEURS, LUS QUAND TOUS LES CAS SONT PASSÉS ───────────────────
     Lus trop tôt, ils ne portent que sur les premiers survols — et une
     assertion qui mesure un état incomplet ne mesure rien. Ici, les sept
     issues ont toutes été rencontrées.

     ILS S'ADDITIONNENT, et ce n'était pas le cas : un rapport a affiché
     « demandes 16 » et des issues qui totalisaient 23, parce que `sansMoment`
     était incrémenté PUIS `continus` sur le même appel. Un lecteur qui
     additionne des compteurs et tombe à côté cesse, à juste titre, de leur
     faire confiance. (Elle valait « demandes moins les replis » tant que le
     repli existait ; il a été retiré, mesuré inutile sur vingt et une
     tentatives.) */
  const b1 = await bilan();
  ok('le rapport dit combien de fois les chapitres ont été DEMANDÉS',
     b1.demandes >= 6, JSON.stringify(b1));
  ok('…et sépare les issues : servies, attestées, sans VOD, sans stream',
     b1.servis >= 1 && b1.continus >= 1 && b1.sansVod >= 1
     && Object.prototype.hasOwnProperty.call(b1, 'sansStream'),
     JSON.stringify(b1));
  ok('…les sept issues sont exclusives, et leur somme vaut le nombre de demandes',
     b1.servis + b1.continus + b1.sansMoment + b1.inexploitables
     + b1.sansVod + b1.sansStream + b1.reseau === b1.demandes, JSON.stringify(b1));
  /* ── LES QUATRE ASSERTIONS DU REPLI SONT PARTIES AVEC LUI ─────────────
     Elles tenaient ses compteurs : tenté/servi, ses trois causes de rejet, le
     CÔTÉ du rejet avec son amplitude, et la somme. Chacune était bonne, et
     c'est même par elles qu'on a su que le repli ne servait à rien — « replis
     12, replisServis 0 » puis, rapport après rapport, vingt et une tentatives
     pour zéro résultat. Elles ont fait leur travail jusqu'au bout : elles ont
     condamné ce qu'elles mesuraient.

     LA SOMME DES SEPT ISSUES, juste au-dessus, s'en trouve simplifiée : elle
     valait « demandes moins les replis », qui comptaient des requêtes
     SUPPLÉMENTAIRES et non des issues. Elle vaut maintenant `demandes` tout
     court, et c'est une phrase de moins à tenir. */

  /* ── ET UNE SEULE PAR STREAM ─────────────────────────────────────────── */
  await relacher('delta');
  const avantB = await appelsVod();
  await survoler('alpha');
  await wait(page, 700);
  await relacher('alpha');
  await survoler('alpha');
  await wait(page, 700);
  ok('les chapitres sont mémorisés : deux survols, aucune requête de plus',
     (await appelsVod()) === avantB && (await apercuDe(page)) === 'alpha', `${await appelsVod()} appels contre ${avantB}`);

  await page.close();
});

scenario('82. Frise — elle ne doit pas s\'effacer parce que d\'autres chaînes arrivent', async () => {
  /* LA PANNE QUE LES COMPTEURS NE POUVAIENT PAS VOIR. Un rapport disait
     « y'a pas tous les Précédemment qui fonctionne », avec des compteurs de
     chapitres impeccables : 55 demandes, 0 erreur, 0 échec réseau. Ils
     n'avaient rien à se reprocher — ils ne comptent que les requêtes PARTIES.

     Le registre des frises était borné à quarante entrées. Or il n'est pas
     alimenté par la carte survolée : `suivreCategorie` reçoit CHAQUE login de
     CHAQUE lot, c'est-à-dire tout le cache de streams — 210 dans ce rapport,
     pour 128 cartes à l'écran. Les 170 en trop créaient chacune une frise en
     évinçant une autre, et trente secondes plus tard les mêmes revenaient sans
     se retrouver. Survoler une carte n'avait qu'une chance sur cinq de trouver
     une frise ; sans frise, il n'y a ni affichage ni requête de chapitres.

     ET L'ÉVICTION VISAIT LA PLUS RICHE. `Map` itère dans l'ordre de PREMIÈRE
     insertion et `set` ne déplace pas une clé existante : purger par la tête
     sortait la frise qui accumulait depuis le plus longtemps — exactement
     celle qui avait un passé à raconter.

     CE SCÉNARIO REPRODUIT LE SYMPTÔME, pas la cause supposée : on construit
     une frise, on fait arriver des chaînes, on regarde si elle est encore là.
     C'est ce que fait l'utilisateur.

     CE QU'IL N'ÉPROUVE PAS, ET POURQUOI JE LE DIS. Le passage de la purge FIFO
     à un « moins récemment observé » n'a AUCUN effet observable ici, et n'en
     aurait aucun dans un banc raisonnable. La purge par le volume ne se
     déclenche plus : la borne couvre le cache, et une chaîne qui s'éteint voit
     sa frise retirée nommément. La faire tomber demanderait de fabriquer plus
     de chaînes que le cache n'en garde — et à ce compte-là, AUCUNE politique
     ne sauve la frise qu'on regarde : on ne tient pas 601 entrées dans 500
     places. J'ai écrit puis jeté ce scénario-là plutôt que de le publier vert
     pour de mauvaises raisons. La réinsertion reste, parce qu'elle est juste
     et qu'elle ne coûte rien ; l'assertion de borne ci-dessous est ce qui
     garde la porte. */
  const page = await freshTwitch();
  const DEBUT = Date.now() - 30 * 60_000;
  await page.evaluate((d) => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(d).toISOString(),
                             viewers: 90_000, game: 'Just Chatting', tags: [] } };
    window.__addCard('alpha', 'Just Chatting', '90 k');
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  const survoler = async () => {
    await hoverLogin(page, 'alpha');
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const relacher = async () => {
    await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'alpha');
      c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    });
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };
  const basculer = async (jeu) => {
    await page.evaluate((j) => { window.__fx.alpha.game = j; window.tse.rescan(); }, jeu);
    await attendre(page, (j) => [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'alpha')?.dataset.tseCategory === j, 8000, jeu);
  };
  const lignes = () => page.evaluate(() => {
    const bloc = document.querySelector('.tse-preview__frise');
    if (!bloc) return null;
    return [...bloc.querySelectorAll('.tse-preview__frise-nom')].map(n => n.textContent);
  });

  /* Deux basculements : la frise a désormais un passé, et c'est ce passé qui
     doit survivre. */
  await basculer('Hades II');
  await wait(page, 400);
  await basculer('Overwatch');
  await wait(page, 120);
  await survoler();
  const avant = await lignes();
  ok('une frise construite sur deux basculements s\'affiche',
     !!avant && avant.length >= 3, JSON.stringify(avant));
  await relacher();

  /* L'AFFLUX. Deux cents chaînes de plus — bien moins que les 210 du rapport,
     et bien plus que les quarante places d'alors. Elles portent moins de
     spectateurs qu'alpha pour que le tri ne la déplace pas hors de portée. */
  const FLOT = 200;
  await page.evaluate((n) => {
    for (let i = 0; i < n; i++) {
      const l = 'flot' + i;
      window.__fx[l] = { id: 'f' + i, createdAt: new Date(Date.now() - 3600_000).toISOString(),
                         viewers: 100 + i, game: 'G' + (i % 5), tags: [] };
      window.__addCard(l, 'G' + (i % 5), '100');
    }
    window.tse.rescan();
  }, FLOT);
  // On attend que le pipeline ait RELEVÉ tout le monde : une carte décorée est
  // une carte passée par le cache, donc par `suivreCategorie`.
  await attendre(page,
    (n) => document.querySelectorAll('[data-tse-viewers]').length >= n + 1, 20_000, FLOT);
  await wait(page, 600);

  await survoler();
  const apres = await lignes();
  ok('…et elle est TOUJOURS là après deux cents chaînes de plus',
     !!apres && apres.length >= 3, JSON.stringify(apres));
  ok('…avec le même passé, et non un redémarrage à zéro',
     !!apres && !!avant && apres.slice(-3).join(' → ') === avant.slice(-3).join(' → '),
     `avant ${JSON.stringify(avant)} · après ${JSON.stringify(apres)}`);
  await relacher();

  /* Le rapport doit désormais pouvoir MONTRER cette panne s'il elle revient :
     `resident` contre `max`, et les survols par issue. */
  const bf = await page.evaluate(() => window.tse.panneau.rapport().frise);
  ok('le rapport dit combien de frises tiennent en mémoire, et pour quelle borne',
     bf && bf.resident >= FLOT && bf.max >= bf.resident,
     JSON.stringify(bf));
  ok('…et les survols sont comptés par issue, exclusivement',
     bf.survols >= 2 && bf.absentes + bf.vides + bf.peuplees === bf.survols,
     JSON.stringify(bf));
  /* LE COMPTEUR QUI AURAIT NOMMÉ LA PANNE, et le seul. Sous la borne fautive,
     les trois ci-dessus restent muets : `absentes` vaut zéro, `peuplees` deux.
     La frise d'alpha était bien présente au survol — recréée vide au relevé
     précédent. Seul le nombre d'évictions distingue un registre sain d'un
     registre qui tourne sur lui-même. */
  ok('…et aucune frise n\'a été évincée : le registre ne tourne pas sur lui-même',
     bf.evincees === 0, JSON.stringify(bf));
  await page.close();

  /* ── LA BORNE DOIT COUVRIR CE QUI L'ALIMENTE ─────────────────────────────
     Le scénario ci-dessus prouve le symptôme à deux cents chaînes. Il ne peut
     pas prouver la borne elle-même sans en fabriquer cinq cents, ce qui
     coûterait une minute de banc pour un renseignement qu'une lecture donne.
     Cette assertion-ci le dit à l'endroit où la faute se commet : le registre
     des frises suit le cache de streams, donc sa borne ne peut pas être plus
     petite que celle du cache. La ramener à quarante la fait tomber. */
  {
    const src = readFileSync(join(RACINE, 'content.js'), 'utf8');
    const lire = (nom) => {
      const m = new RegExp(nom + ':\\s*(\\d+)').exec(src);
      return m && Number(m[1]);
    };
    const frises = lire('CATEGORY_TRAIL_MAX');
    const streams = lire('LIVE_CACHE_MAX');
    ok('le registre des frises couvre le cache qui l\'alimente',
       frises >= 1 && streams >= 1 && frises >= streams,
       `CATEGORY_TRAIL_MAX=${frises}, LIVE_CACHE_MAX=${streams}`);
  }
});

scenario('87. La troisième porte — les clips, pour qui n\'archive pas', async () => {
  /* UN QUART DES SURVOLS N'A AUCUN ENREGISTREMENT. Un rapport : dix-neuf
     chaînes sur soixante-dix-sept, dont cinq sans la moindre archive. Ces
     chaînes ne permettent pas le replay ; leur passé n'existe nulle part sous
     forme de VOD. Restent les clips, seule trace publique de ce qu'une chaîne
     diffusait à un instant passé.

     CE QU'UN CLIP PROUVE : sa date et sa catégorie, donc « à cet instant, elle
     était là-dessus ». CE QU'IL NE PROUVE PAS : ce qui s'est passé entre deux
     clips. Un segment ne commence donc qu'au PREMIER clip d'une suite portant
     la même catégorie — jamais avant — et la part qui précède reste avouée.

     LA PRÉSENTATION EN DÉCOULE. Une frise de clips ne se lit pas comme une
     frise de chapitres : ses bornes sont des minorants. Elle le DIT. */
  const page = await freshTwitch();
  const DEBUT = Date.now() - 240 * 60_000;          // live commencé il y a 4 h
  await page.evaluate((d) => {
    window.__fx = { sansvod: { id: 'sv', createdAt: new Date(d).toISOString(),
                               viewers: 1200, game: 'Hades II', tags: [] } };
    window.__addCard('sansvod', 'Hades II', '1,2 k');
    /* « sansvod » = un stream bien vivant, mais AUCUN archiveVideo. Un login
       absent de `__vod` voudrait dire « aucun stream », ce qui est un tout
       autre cas et n'atteint jamais la troisième porte. */
    window.__vod = { sansvod: 'sansvod' }; window.__vodRecent = {};
    window.__clips = { sansvod: [
      { jeu: 'Just Chatting', ilYaMin: 230 },
      { jeu: 'Just Chatting', ilYaMin: 215 },
      { jeu: 'Hades II',      ilYaMin: 150 },
      { jeu: 'Hades II',      ilYaMin: 40 },
    ] };
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  await hoverLogin(page, 'sansvod');
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  const f = await page.evaluate(() => {
    const bloc = document.querySelector('.tse-preview__frise');
    return {
      clips: bloc.classList.contains('tse-preview__frise--clips'),
      source: bloc.querySelector('.tse-preview__frise-source')?.textContent || null,
      total: bloc.querySelector('.tse-preview__frise-total').textContent,
      lignes: [...bloc.querySelectorAll('.tse-preview__frise-ligne')].map(l => ({
        nom: l.querySelector('.tse-preview__frise-nom').textContent,
        duree: l.querySelector('.tse-preview__frise-duree')?.textContent || '',
        inconnu: l.classList.contains('tse-preview__frise-ligne--inconnu'),
      })),
      /* LES COULEURS SE COMPARENT APRÈS NORMALISATION. Une propriété
         personnalisée rend le TEXTE écrit — « #3ddc84 » — quand
         `style.backgroundColor` rend la forme calculée du navigateur —
         « rgb(61, 220, 132) ». Les deux désignent la même couleur et ne sont
         pas la même chaîne : comparer les textes bruts faisait échouer une
         assertion sur une différence de notation, pas de teinte. On passe donc
         chacune par le moteur, qui rend une forme unique. */
      parts: (() => {
        const sonde = document.createElement('span');
        const teinte = (v) => {
          if (!v) return '';
          sonde.style.color = ''; sonde.style.color = v;
          return sonde.style.color;
        };
        return [...bloc.querySelectorAll('.tse-preview__frise-part')].map(p => ({
          inconnu: p.classList.contains('tse-preview__frise-part--inconnu'),
          flou:  p.classList.contains('tse-preview__frise-part--flou'),
          large: p.style.getPropertyValue('--tse-flou').trim(),
          vers:  teinte(p.style.getPropertyValue('--tse-flou-vers').trim()),
          de:    teinte(p.style.getPropertyValue('--tse-flou-de').trim()),
          couleur: teinte(p.style.backgroundColor),
          couture: getComputedStyle(p).boxShadow,
          /* LA HACHURE A ÉTÉ RETIRÉE : elle assombrissait les couleurs d'un
             ruban dont toute la fonction est de les faire correspondre à une
             légende, et ce qu'elle avouait est mieux dit par la vague et le
             fondu. Un motif répété qui reviendrait ici serait une régression,
             et rien d'autre ne l'attraperait. */
          hachuree: getComputedStyle(p).backgroundImage.includes('repeating'),
        }));
      })(),
    };
  });
  ok('une chaîne sans enregistrement obtient tout de même une frise',
     f.lignes.length >= 3, JSON.stringify(f));
  ok('…qui porte les deux catégories que les clips attestent, dans l\'ordre',
     f.lignes.filter(l => !l.inconnu).map(l => l.nom).join(' → ')
       === 'Discussions → Hades II', JSON.stringify(f.lignes));
  ok('…et DIT qu\'elle vient des clips, parce qu\'elle ne se lit pas pareil',
     f.clips === true && f.source === 'd\'après les clips', JSON.stringify(f));
  ok('…la part antérieure au premier clip étant nommée pour ce qu\'elle est',
     f.lignes[0].inconnu === true && f.lignes[0].nom === 'avant le premier clip',
     JSON.stringify(f.lignes[0]));

  /* ── LA BORNE QU'ON NE SAIT PAS PLACER, ET SA LARGEUR EXACTE ─────────────
     LE DÉCOR DONNE UN NOMBRE VÉRIFIABLE À LA MAIN, et c'est pour cela qu'on
     l'éprouve ici plutôt que sur une frise inventée. Les clips tombent à
     −230 et −215 pour « Discussions », puis à −150 et −40 pour « Hades II ».
     Le segment Discussions est donc dessiné de −230 à −150, soit 80 minutes ;
     mais le DERNIER clip qui prouve « Discussions » date de −215, et le
     PREMIER qui prouve « Hades II » de −150. Entre les deux — 65 minutes — le
     basculement a eu lieu sans que rien ne dise quand.

     65 sur 80 font 81,25 % du segment, et c'est cette proportion-là que le
     ruban doit estomper : ni une largeur forfaitaire, ni le segment entier.
     Une tolérance d'un dixième de point absorbe l'arrondi à deux décimales
     que le rendu écrit ; elle ne laisserait passer aucune autre règle.

     LE FONDU VA VERS LA COULEUR DU SUIVANT, et part de la sienne : ce sont
     les deux bouts d'une rampe opaque, et les intervertir donnerait une borne
     qui fond dans le mauvais sens — visuellement plausible, et fausse. */
  const douteuse = f.parts[1];
  ok('la borne que les clips ne datent pas est estompée, et à sa largeur RÉELLE',
     douteuse.flou === true
     && Math.abs(parseFloat(douteuse.large) - 81.25) < 0.1,
     JSON.stringify({ large: douteuse.large, parts: f.parts.map(p => p.flou) }));
  ok('…d\'une teinte à l\'autre, dans le sens du temps',
     douteuse.de === douteuse.couleur
     && douteuse.vers === f.parts[2].couleur && douteuse.vers !== douteuse.de,
     JSON.stringify({ de: douteuse.de, vers: douteuse.vers,
                      suivante: f.parts[2].couleur }));
  /* LA COUTURE SE TAIT LÀ OÙ L'ON DOUTE. Un trait net tracé au milieu du
     fondu réaffirmerait la minute que le fondu vient de retirer : les deux se
     contredisaient à un pixel d'écart, et la capture l'a montré. */
  ok('…et la couture ne redessine pas la rupture qu\'on vient d\'effacer',
     f.parts[2].couture === 'none' && f.parts[0].couture === 'none',
     JSON.stringify(f.parts.map(p => p.couture)));
  /* ── LA PART INCONNUE S'ESTOMPE SUR TOUTE SA LARGEUR ────────────────────
     Elle ne se réduit pas à « du temps qu'aucun clip ne couvre ». Le premier
     segment commence au premier clip qui le PROUVE ; la catégorie, elle, avait
     commencé avant — quelque part entre le départ du direct et ce clip. Cet
     intervalle douteux est donc la part inconnue TOUT ENTIÈRE, d'où 100 % :
     le fondu ne dit pas « c'était cette catégorie », il dit « ça l'est devenu
     quelque part là-dedans ». La hachure reste par-dessus, parce que le fondu
     ne rachète pas l'ignorance.

     LA DERNIÈRE PART, ELLE, N'A RIEN À ESTOMPER : elle finit à maintenant,
     qui est certain. Deux parts estompées sur trois, et pas trois. */
  /* ── LA VAGUE, ET CE QU'ELLE QUALIFIE EXACTEMENT ────────────────────────
     Sur une frise de clips, la durée d'une catégorie est une APPROCHE : ses
     bornes sont les instants où un clip prouve qu'elle était en cours, et le
     vrai début est antérieur. « ~2h28 » le dit en un caractère.

     ELLE NE SE POSE PAS SUR TOUT, ET C'EST CE QUI LUI DONNE SON SENS. La part
     « avant le premier clip » va du départ du direct au premier clip : deux
     instants CONNUS, donc une durée exacte. Le total de l'en-tête est la durée
     du direct, exacte elle aussi. Une vague posée partout serait décorative ;
     posée sur le seul approché, elle se lit. On exige donc les deux sens —
     présente sur les catégories, ABSENTE sur les deux durées exactes — faute
     de quoi un préfixe collé à toutes les durées passerait le contrôle. */
  const lignesClips = f.lignes;
  ok('la vague ne marque que les durées APPROCHÉES, et les deux exactes s\'en passent',
     lignesClips.filter(l => !l.inconnu).every(l => l.duree.startsWith('~'))
     && lignesClips.filter(l => !l.inconnu).length >= 2
     && !lignesClips.find(l => l.inconnu).duree.startsWith('~')
     && !f.total.startsWith('~'),
     JSON.stringify({ total: f.total, lignes: lignesClips.map(l => [l.nom, l.duree]) }));
  ok('…la part antérieure au premier clip s\'estompe, elle, sur TOUTE sa largeur',
     f.parts[0].flou === true && parseFloat(f.parts[0].large) === 100
     && f.parts[0].vers === f.parts[1].couleur,
     JSON.stringify({ large: f.parts[0].large, vers: f.parts[0].vers,
                      premiere: f.parts[1].couleur }));
  ok('…tandis que la part en cours n\'a pas de borne après elle',
     f.parts[2].flou === false,
     JSON.stringify(f.parts.map(p => ({ inconnu: p.inconnu, flou: p.flou }))));
  /* AUCUNE PART N'EST HACHURÉE, PAS MÊME L'INCONNUE. C'est une frise de clips,
     celle qui l'était le plus : ses parts ET sa part inconnue portaient chacune
     leur propre hachure. Zéro sur les trois, et le contrôle vaut pour toutes
     les frises puisque c'est ici qu'il y en avait le plus. */
  ok('…et plus aucune part n\'est hachurée, sur la frise qui l\'était le plus',
     f.parts.every(p => !p.hachuree),
     JSON.stringify(f.parts.map(p => p.hachuree)));

  const b = await page.evaluate(() => window.tse.panneau.rapport().reseau.chapitres);
  ok('le rapport compte la troisième porte à part, par issue',
     b.clips === 1 && b.clipsServis === 1
     && b.clipsServis + b.clipsHorsSujet + b.clipsRefus + b.clipsErreur === b.clips,
     JSON.stringify(b));
  await page.close();

  /* ── ET QUAND LE SCHÉMA REFUSE ───────────────────────────────────────── */
  {
    const p2 = await freshTwitch();
    await p2.evaluate((d) => {
      window.__fx = { sansvod: { id: 'sv2', createdAt: new Date(d).toISOString(),
                                 viewers: 1200, game: 'Hades II', tags: [] } };
      window.__addCard('sansvod', 'Hades II', '1,2 k');
      window.__vod = { sansvod: 'sansvod' }; window.__vodRecent = {};
      window.__clips = { sansvod: 'erreur' };
    }, DEBUT);
    // La forme en jeu AVANT le refus : c'est son changement qu'on éprouve.
    const avantForme = await p2.evaluate(() =>
      window.tse.panneau.rapport().reseau.chapitres.clipsForme);
    await attendre(p2, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
    await hoverLogin(p2, 'sansvod');
    await attendre(p2,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    await wait(p2, 1500);
    ok('un refus se solde par le silence, jamais par une frise inventée',
       (await p2.evaluate(() => !!document.querySelector('.tse-preview__frise'))) === false
       && (await apercuDe(p2)) === 'sansvod');
    const b2 = await p2.evaluate(() => window.tse.panneau.rapport().reseau.chapitres);
    /* UNE RÉPONSE ARRIVÉE ET PORTEUSE D'ERREURS N'EST PAS UN INCIDENT RÉSEAU,
       et les confondre a coûté cinq tentatives identiques : Twitch a répondu
       cinq fois « server error » à la même forme de requête, et l'extension
       l'a redemandée telle quelle à chaque chaîne. Le refus doit se compter
       comme un refus — et faire AVANCER le candidat. */
    ok('…et il est consigné comme REFUS, non comme incident réseau',
       b2.clips === 1 && b2.clipsRefus === 1 && b2.clipsErreur === 0
       && b2.clipsServis === 0 && b2.clipsHorsSujet === 0,
       JSON.stringify(b2));
    ok('…et la forme essayée a changé : on ne redemande pas la même',
       typeof b2.clipsForme === 'string' && b2.clipsForme !== avantForme,
       `${avantForme} puis ${b2.clipsForme}`);
    await p2.close();
  }
});

scenario('90. La frise d\'un subathon — une ligne par catégorie, pas par basculement', async () => {
  /* LE CAS VIENT D'UN UTILISATEUR, ET IL EST RÉEL. Une chaîne en subathon :
     un direct qui ne s'arrête pas. Trente et une heures sur la capture reçue,
     quinze basculements, dont HUIT retours à « Discussions » — entre deux
     jeux, une streameuse repasse par sa catégorie de discussion. La frise
     comptait chaque retour comme une entrée neuve et faisait deux fois la
     hauteur de la vignette.

     ET LA LISTE N'ÉTAIT PAS BORNÉE. CATEGORY_TRAIL_SEGMENTS plafonne le
     registre OBSERVÉ à douze ; les chapitres du VOD, eux, arrivent tous. D'où
     quinze lignes là où douze étaient la limite supposée — et cent sur une
     diffusion de plusieurs jours. Ce scénario tient les deux bouts : ce que la
     liste montre, et ce que le ruban supporte.

     LES DURÉES SONT CELLES DE LA CAPTURE, à la minute près, de sorte que les
     sommes attendues ci-dessous soient vérifiables à la main. */
  const MIN = 60_000;
  const SUB = [
    ['Just Chatting', 14], ['We Were Here Together', 177], ['Just Chatting', 96],
    ['Watch Your Plastic Duck', 434], ['Just Chatting', 88], ['ROBLOX', 160],
    ['Just Chatting', 166], ['Grounded 2', 1], ['How to Fish', 297],
    ['Just Chatting', 17], ['A Weird Game About Sausage', 204], ['Just Chatting', 5],
    ['Welcome to Elderfield', 80], ['Just Chatting', 60], ['Watch Your Plastic Duck', 68],
  ];
  const TOTAL_MIN = SUB.reduce((n, s) => n + s[1], 0);          // 1867 = 31 h 07

  const page = await freshTwitch();
  await page.evaluate(([SUB, TOTAL_MIN, MIN]) => {
    const debut = Date.now() - TOTAL_MIN * MIN;
    const iso = (t) => new Date(t).toISOString();
    /* Positions cumulées : le chapitre n° i commence à la somme des durées
       qui le précèdent. Le dernier court jusqu'à maintenant. */
    let pos = 0;
    const chapitres = SUB.map(([jeu, min]) => {
      const c = { pos: pos * MIN, jeu };
      pos += min;
      return c;
    });
    /* Douze catégories DISTINCTES : au-delà de la palette, le repli entre en
       jeu. La dernière est la plus COURTE et se trouve être celle en cours —
       elle doit survivre au repli malgré sa durée. */
    const variete = Array.from({ length: 12 }, (_, k) => ({
      pos: k * 100 * MIN, jeu: 'Jeu ' + (k + 1),
    }));
    /* CENT SOIXANTE BASCULEMENTS, ET LE NOMBRE EST MESURÉ, PAS CHOISI. Le
       ruban fait 456 px dans un popup de 480 ; sous l'ancienne largeur
       plancher de quatre pixels, il faut donc dépasser 114 traits pour qu'il
       déborde. Une première rédaction en posait cent : l'assertion passait —
       et elle passait SANS RIEN PROUVER, quatre cents pixels tenant encore
       dans quatre cent cinquante-six. La mutation l'a dit. Cent soixante
       traits demandent 644 px sous l'ancienne règle : le débordement est
       alors certain, et c'est lui qu'on mesure.

       Ce n'est pas un décor extravagant : un subathon de deux semaines à
       une douzaine de basculements par jour y arrive. */
    const cent = Array.from({ length: 160 }, (_, k) => ({
      pos: k * 30 * MIN, jeu: k % 2 ? 'Just Chatting' : 'Jeu ' + (k % 9),
    }));

    window.__fx = {
      mouse:  { id: 's-mouse',  createdAt: iso(debut), viewers: 8400,
                game: 'Watch Your Plastic Duck', tags: [] },
      simple: { id: 's-simple', createdAt: iso(Date.now() - 155 * MIN), viewers: 900,
                game: 'VALORANT', tags: [] },
      varie:  { id: 's-varie',  createdAt: iso(Date.now() - 1200 * MIN), viewers: 700,
                game: 'Jeu 12', tags: [] },
      cent:   { id: 's-cent',   createdAt: iso(Date.now() - 4830 * MIN), viewers: 600,
                game: 'Jeu 1', tags: [] },
    };
    window.__addCard('mouse',  'Watch Your Plastic Duck', '8,4 k');
    window.__addCard('simple', 'VALORANT', '900');
    window.__addCard('varie',  'Jeu 12', '700');
    window.__addCard('cent',   'Jeu 1', '600');
    window.__vod = {
      mouse:  { createdAt: iso(debut), chapitres },
      // Deux catégories, aucun retour : le cas ordinaire ne doit RIEN payer.
      simple: { createdAt: iso(Date.now() - 155 * MIN),
                chapitres: [{ pos: 0, jeu: 'League of Legends' },
                            { pos: 95 * MIN, jeu: 'VALORANT' }] },
      varie:  { createdAt: iso(Date.now() - 1200 * MIN), chapitres: variete },
      cent:   { createdAt: iso(Date.now() - 4830 * MIN), chapitres: cent },
    };
    window.__vodRecent = {}; window.__clips = {};
  }, [SUB, TOTAL_MIN, MIN]);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 4);

  const lire = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
    const vu = await page.evaluate(() => {
      const bloc = document.querySelector('.tse-preview__frise');
      if (!bloc) return null;
      const barre = bloc.querySelector('.tse-preview__frise-barre');
      const l0 = bloc.querySelector('.tse-preview__frise-ligne');
      const n0 = l0.querySelector('.tse-preview__frise-nom');
      const f0 = l0.querySelector('.tse-preview__frise-fois');
      const d0 = l0.querySelector('.tse-preview__frise-duree');
      return {
        total: bloc.querySelector('.tse-preview__frise-total').textContent,
        parts: barre.querySelectorAll('.tse-preview__frise-part').length,
        debord: Math.round(barre.scrollWidth - barre.clientWidth),
        /* AUCUNE BORNE ESTOMPÉE sur une frise de chapitres : chaque heure y
           est donnée par Twitch, et un fondu y avouerait un doute qu'on n'a
           pas. Le compte doit être exactement zéro. */
        flous: barre.querySelectorAll('.tse-preview__frise-part--flou').length,
        /* LA GÉOMÉTRIE DE LA PREMIÈRE LIGNE, MESURÉE SUR LE TEXTE ET NON SUR
           LA BOÎTE. C'est la correction que la mutation a imposée : sous
           l'ancienne règle, la boîte du nom s'étirait sur tout l'espace libre
           — 392 px pour un texte de soixante-dix — et le « ×7 » suivait cette
           boîte à cinq pixels. Comparer les BORDS DE BOÎTE donnait donc cinq
           pixels dans les deux cas, et l'assertion passait sans rien prouver.
           Ce qui se voit est la distance au TEXTE : une plage la donne, une
           boîte ne la donne pas. */
        ecartNom: f0 && n0 ? (() => {
          const t = [...n0.childNodes].find(x => x.nodeType === 3);
          if (!t) return null;
          const r = document.createRange(); r.selectNodeContents(t);
          return Math.round(f0.getBoundingClientRect().left - r.getBoundingClientRect().right);
        })() : null,
        ecartDuree: f0 && d0 ? Math.round(d0.getBoundingClientRect().left
                                          - f0.getBoundingClientRect().right) : null,
        /* L'ÉCART DE LIGNE DE BASE entre le « ×N » et le nom qu'il compte. Le
           « ×N » est écrit plus petit ; centrés verticalement, deux corps
           différents ne reposent pas sur la même ligne. La sonde est une boîte
           de hauteur nulle en « vertical-align: baseline », dont le bord
           inférieur EST la ligne de base — comparer des rectangles de glyphes
           de corps différents ne dirait rien, leurs bas ne coïncidant jamais. */
        ecartBase: (f0 && n0) ? (() => {
          const sonde = () => { const i = document.createElement('i');
            i.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
            return i; };
          const a = sonde(), b = sonde();
          n0.appendChild(a); f0.appendChild(b);
          const d = b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom;
          a.remove(); b.remove();
          return +d.toFixed(2);
        })() : null,
        bordDuree: d0 && barre ? Math.round(barre.getBoundingClientRect().right
                                            - d0.getBoundingClientRect().right) : null,
        lignes: [...bloc.querySelectorAll('.tse-preview__frise-ligne')].map((l) => ({
          nom: l.querySelector('.tse-preview__frise-nom').textContent,
          duree: l.querySelector('.tse-preview__frise-duree')?.textContent || '',
          fois: l.querySelector('.tse-preview__frise-fois')?.textContent || '',
          teinte: l.querySelector('.tse-preview__frise-puce').style.backgroundColor,
          encours: l.classList.contains('tse-preview__frise-ligne--encours'),
          autres: l.classList.contains('tse-preview__frise-ligne--autres'),
        })),
      };
    });
    await page.evaluate((l) => {
      const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === l);
      c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
    return vu;
  };

  /* ── LE SUBATHON ────────────────────────────────────────────────────────── */
  const sub = await lire('mouse');
  ok('quinze basculements ne font plus quinze lignes, mais huit catégories',
     sub !== null && sub.lignes.length === 8 && sub.parts === 15,
     sub ? `${sub.lignes.length} ligne(s), ${sub.parts} trait(s)` : '(aucune frise)');
  /* LA SOMME EST LE RENSEIGNEMENT QUE LA LISTE NE DONNAIT PAS. Sept passages
     par « Discussions » pèsent 7 h 26 ; deux par Plastic Duck, 8 h 22 — un
     chiffre que personne n'additionnait. */
  const parNom = Object.fromEntries(sub.lignes.map((l) => [l.nom, l]));
  ok('…chaque catégorie porte la SOMME de ses passages, et leur nombre',
     parNom.Discussions?.duree === '7h26' && parNom.Discussions?.fois === '×7'
     && parNom['Watch Your Plastic Duck']?.duree.startsWith('8h22')
     && parNom['Watch Your Plastic Duck']?.fois === '×2',
     JSON.stringify(sub.lignes.map((l) => [l.nom, l.duree, l.fois])));
  /* L'ORDRE EST CELUI DE LA PREMIÈRE APPARITION, et il n'est pas décoratif :
     c'est ce qui permet de suivre le ruban de gauche à droite et de retrouver
     les lignes dans le même ordre. Un tri par durée mettrait Plastic Duck en
     tête et casserait la correspondance. */
  ok('…dans l\'ordre de PREMIÈRE apparition, celui du ruban',
     sub.lignes.map((l) => l.nom).join(' → ')
       === 'Discussions → We Were Here Together → Watch Your Plastic Duck → ROBLOX'
        + ' → Grounded 2 → How to Fish → A Weird Game About Sausage → Welcome to Elderfield',
     JSON.stringify(sub.lignes.map((l) => l.nom)));
  ok('…une seule ligne est « en cours », et c\'est la catégorie du moment',
     sub.lignes.filter((l) => l.encours).length === 1
     && sub.lignes.find((l) => l.encours).nom === 'Watch Your Plastic Duck',
     JSON.stringify(sub.lignes.filter((l) => l.encours).map((l) => l.nom)));
  ok('…et le total couvre bien les trente et une heures',
     sub.total === '31h07', sub.total);
  /* ── LE « ×N » APPARTIENT AU NOM, PAS À LA DURÉE ─────────────────────────
     Il était rejeté contre la colonne des durées : le nom portait
     « flex: 1 1 auto » et prenait tout l'espace libre, si bien que « ×7 » se
     retrouvait à l'autre bout de la ligne, à trois centimètres de la
     catégorie qu'il compte. « Discussions ×7 » est UNE information ; la
     couper en deux morceaux éloignés obligeait l'œil à faire le chemin.

     LA MESURE PORTE SUR LE TEXTE, et c'est la mutation qui l'a exigé. Écrite
     sur les bords de boîte, elle rendait cinq pixels quelle que soit la règle
     — la boîte du nom s'étirant avec l'espace libre, le « ×7 » la suit de près
     tout en étant loin du mot. L'assertion passait alors sans rien prouver, et
     j'ai failli en conclure que la correction était inutile. Sur le texte,
     l'écart vaut cinq pixels avec la règle et plus de trois cents sans elle. */
  ok('« ×7 » se lit contre le nom qu\'il compte, et non contre la durée',
     sub.ecartNom !== null && sub.ecartNom < sub.ecartDuree && sub.ecartNom <= 6,
     JSON.stringify({ auNom: sub.ecartNom, aLaDuree: sub.ecartDuree }));
  /* ── ET IL REPOSE SUR LA MÊME LIGNE QUE LUI ──────────────────────────────
     Un utilisateur l'a vu avant le banc : « les ×8 ou ×2 ne sont pas bien
     alignés avec les catégories ». Le « ×N » fait 10,5 px contre 12 pour le
     nom ; la rangée les centrait, et deux corps différents centrés ne reposent
     pas sur la même ligne — mesuré, 0,81 px d'écart. Moins d'un pixel, et
     parfaitement visible, parce qu'une liste en donne huit exemplaires l'un
     sous l'autre et que l'œil lit la colonne, pas la ligne. On exige donc
     l'égalité STRICTE des lignes de base. */
  ok('…et il repose EXACTEMENT sur la ligne de base du nom, malgré son corps plus petit',
     sub.ecartBase === 0, `${sub.ecartBase} px d'écart de ligne de base`);
  /* ET LA COLONNE DES DURÉES NE BOUGE PAS. C'est elle que l'œil parcourt
     verticalement ; le nom ne la poussait plus une fois qu'il a cessé de
     s'étirer, d'où le « margin-left: auto » qui la remet au bord. */
  ok('…et la durée reste collée au bord droit, comme la colonne l\'exige',
     sub.bordDuree === 0, `${sub.bordDuree} px du bord`);
  /* SUR UNE FRISE DE CHAPITRES, RIEN NE S'ESTOMPE — pas même la part en tête.
     Le VOD donne l'heure du premier changement comme celle des suivants : il
     n'y a aucune borne douteuse à avouer, et en dessiner une serait avouer un
     doute qu'on n'a pas. C'est l'exact pendant de la frise de clips, où deux
     parts sur trois s'estompent. */
  ok('…aucune borne n\'est estompée : les chapitres donnent l\'heure exacte',
     sub.flous === 0, `${sub.flous} part(s) estompée(s)`);
  /* ET AUCUNE VAGUE NON PLUS. Le pendant de l'assertion des clips : une frise
     de chapitres donne des heures, pas des approches. Sans ce contrôle, un
     préfixe posé sur toutes les frises passerait pour une correction. */
  ok('…ni aucune vague : une durée de chapitre n\'est pas une approche',
     sub.lignes.every(l => !l.duree.startsWith('~')),
     JSON.stringify(sub.lignes.map(l => l.duree)));

  /* ── LE CAS ORDINAIRE NE PAIE RIEN ──────────────────────────────────────── */
  const simple = await lire('simple');
  ok('un direct sans retour rend exactement ce qu\'il rendait : deux lignes, aucun « × »',
     simple.lignes.length === 2 && simple.parts === 2
     && simple.lignes.every((l) => l.fois === ''),
     JSON.stringify(simple.lignes.map((l) => [l.nom, l.duree, l.fois])));

  /* ── AU-DELÀ DE LA PALETTE, LE REPLI ────────────────────────────────────── */
  const varie = await lire('varie');
  const repli = varie.lignes.find((l) => l.autres);
  ok('douze catégories distinctes : huit lignes, puis une ligne de repli',
     varie.lignes.length === 9 && !!repli && repli.duree !== '',
     JSON.stringify(varie.lignes.map((l) => [l.nom, l.duree])));
  /* LA CATÉGORIE EN COURS SURVIT AU REPLI, quelle que soit sa durée. Ici elle
     est la DERNIÈRE et la plus courte : triée sur la seule durée, elle serait
     tombée — et le survol n'aurait plus répondu à la question qu'on lui pose. */
  ok('…la catégorie EN COURS est gardée même quand elle est la plus courte',
     varie.lignes.some((l) => l.encours && !l.autres),
     JSON.stringify(varie.lignes.map((l) => [l.nom, l.encours])));
  /* LE DÉFAUT QUE LA CAPTURE A TROUVÉ. La palette s'épuise à huit ; servie
     dans l'ordre chronologique, elle donnait à une ligne AFFICHÉE la teinte
     d'une autre ligne affichée. Une légende dont deux entrées se ressemblent
     ne légende plus rien. */
  const teintes = varie.lignes.filter((l) => !l.autres).map((l) => l.teinte);
  ok('…et les huit lignes affichées ont huit teintes DISTINCTES',
     teintes.length === 8 && new Set(teintes).size === 8,
     JSON.stringify(teintes));

  /* ── CENT BASCULEMENTS : LE RUBAN NE DÉBORDE PAS ────────────────────────── */
  const cent = await lire('cent');
  /* La largeur plancher des parts était fixe : cent fois quatre pixels
     dépassent la largeur du popup, et le ruban étant en débordement caché,
     les derniers segments — dont celui EN COURS — disparaissaient sans un
     mot. La mesure est directe : ce qui dépasse, en pixels.

     CENT SOIXANTE ET UN, ET NON CENT SOIXANTE : le décor pose cent soixante
     chapitres de VOD, et notre PROPRE observation en ajoute un. Le dernier
     chapitre est « Discussions », la carte porte « Jeu 1 » — deux catégories
     différentes, donc un segment de plus, celui que nous avons vu nous-mêmes.
     J'attendais le compte rond ; le banc a eu raison, et le compte exact vaut
     mieux qu'une inégalité qui laisserait aussi passer une frise tronquée. */
  /* UN PIXEL EST TOLÉRÉ, ET LE CHIFFRE VIENT D'UNE MESURE. Flexbox répartit
     en sous-pixels puis arrondit chaque part ; sur cent soixante et une, les
     arrondis s'additionnent en une fraction de pixel, et `scrollWidth` étant
     entier, il la rend comme 1. Mesuré en isolation : la somme exacte des
     parts vaut 455,3 px pour 456 de large — rien ne dépasse réellement.
     L'écart qu'on garde est celui qui compte : 188 px sous l'ancienne règle,
     soit une quarantaine de segments avalés, contre au plus un pixel
     aujourd'hui. Exiger zéro serait exiger que le moteur de rendu compte en
     nombres exacts, ce qu'il ne fait pas. */
  ok('cent soixante basculements tiennent dans le ruban, sans rien rogner à sa fin',
     cent.parts === 161 && cent.debord <= 1,
     `${cent.parts} trait(s), ${cent.debord} px de débordement`);
  ok('…et la liste, elle, reste à neuf lignes',
     cent.lignes.length === 9, `${cent.lignes.length} ligne(s)`);
  await page.close();
});

scenario('95. La reprise après coupure — un badge, une barre, et une frise qui ne recommence pas', async () => {
  /* ── CE QUE CE SCÉNARIO GARDE ────────────────────────────────────────────
     `createdAt` mesure la SESSION, pas le direct. Un streamer qui perd sa
     connexion et revient repart de zéro, et la barre violette « vient de
     démarrer » s'allume sur un live qui en est à sa sixième heure. Ce n'est
     pas une information approximative, c'est la seule du produit qui affirmait
     le CONTRAIRE de la vérité : « tu n'as rien raté » à quelqu'un qui a tout
     raté.

     QUATRE CAS, ET IL FAUT LES QUATRE. Deux disent ce que la règle doit
     attraper, deux ce qu'elle ne doit pas : une règle qui ne se trompe jamais
     dans un sens se trompe toujours dans l'autre, et c'est le sur-déclenchement
     qui coûterait le plus cher ici — un badge « reprise » sur une chaîne qui
     vient réellement d'ouvrir serait pire que pas de badge du tout. */
  const page = await fresh();
  const h = (min) => new Date(Date.now() - min * 60_000).toISOString();
  await page.evaluate((debuts) => {
    window.__fx = {
      coupe:   { id: 'c1', sid: 's-coupe-1',  createdAt: debuts.vieux, viewers: 900,
                 game: 'Just Chatting', tags: [] },
      longue:  { id: 'c3', sid: 's-longue-1', createdAt: debuts.vieux, viewers: 700,
                 game: 'Just Chatting', tags: [] },
      agee:    { id: 'c4', sid: 's-agee-1',   createdAt: debuts.vieux, viewers: 600,
                 game: 'Just Chatting', tags: [] },
      brieve:  { id: 'c5', sid: 's-brieve-1', createdAt: debuts.vieux, viewers: 500,
                 game: 'Just Chatting', tags: [] },
      // Un subathon, reconnu à son titre. Il redémarrera comme les autres —
      // et ne devra PAS être compté comme une coupure (cf. plus bas).
      marathon: { id: 'c6', sid: 's-marathon-1', createdAt: debuts.vieux, viewers: 400,
                  game: 'Just Chatting', tags: [],
                  title: 'SUBATHON JOUR 6 — on continue !' },
    };
    // « neuve » a une carte dès le départ mais AUCUNE entrée dans __fx : elle
    // est donc hors ligne, comme une chaîne suivie qui n'émet pas encore.
    for (const l of ['coupe', 'neuve', 'longue', 'agee', 'brieve', 'marathon']) {
      window.__addCard(l, 'Discussions', '900');
    }
  }, { vieux: h(360) });
  // Cinq : « neuve » a sa carte, et n'émet pas encore.
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 5);

  const etat = (login) => page.evaluate((l) => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === l);
    return c ? { frais: c.classList.contains('tse-fresh'),
                 debut: c.dataset.tseStartedAt,
                 duree: c.querySelector('.tse-uptime')?.textContent || '' } : null;
  }, login);
  const compteurs = () => page.evaluate(() => window.tse.panneau.rapport().compteurs);
  const bilanFrise = () => page.evaluate(() => window.tse.panneau.rapport().frise);

  /* Reprend le direct d'une chaîne : nouvel identifiant de stream, nouveau
     départ. C'est exactement ce que Twitch sert après une reconnexion. */
  const reprendre = (login, ilYaMin, n = 2) => page.evaluate(([l, iso, k]) => {
    window.__fx[l].sid = 's-' + l + '-' + k;
    window.__fx[l].createdAt = iso;
    window.tse.rescan();
  }, [login, new Date(Date.now() - ilYaMin * 60_000).toISOString(), n]);

  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    return page.evaluate(() => [...document.querySelectorAll('.tse-preview__badge')]
      .map(b => ({ classe: b.className, texte: b.textContent.trim() })));
  };
  /* Ce que la frise de l'aperçu affiche, lu après coup : l'aperçu est un
     singleton, il faut donc l'avoir ouvert sur la bonne carte. */
  const frise = () => page.evaluate(() => {
    const f = document.querySelector('.tse-preview__frise');
    if (!f) return null;
    const t = (sel) => f.querySelector(sel)?.textContent.trim() || '';
    return {
      total:    t('.tse-preview__frise-total'),
      coupures: t('.tse-preview__frise-coupures'),
      marques:  [...f.querySelectorAll('.tse-preview__frise-coupure')]
        .map(m => ({ gauche: parseFloat(m.style.left), large: parseFloat(m.style.width) })),
      lignes:   [...f.querySelectorAll('.tse-preview__frise-ligne')]
        .map(li => li.textContent.trim()),
    };
  });
  const changerJeu = (login, jeu) => page.evaluate(([l, j]) => {
    window.__fx[l].game = j;
    window.tse.rescan();
  }, [login, jeu]);
  const relacher = async (login) => {
    await page.evaluate((l) => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === l)
        ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };

  /* ── 1. LA REPRISE ───────────────────────────────────────────────────────
     Six heures de direct, une coupure, et le revoilà avec un compteur à zéro. */
  const avant = await etat('coupe');
  ok('avant la coupure, la carte n\'est évidemment pas « fraîche »',
     avant !== null && avant.frais === false, JSON.stringify(avant));

  /* ── UNE FRISE À SAUVER ──────────────────────────────────────────────────
     Un seul segment ne fait pas une frise : le bloc se tait quand il n'aurait
     à raconter que notre propre fenêtre d'observation. On fait donc basculer
     la chaîne une fois AVANT la coupure — c'est le cas réaliste, et c'est le
     seul décor où « la frise n'a pas recommencé » veut dire quelque chose. */
  await changerJeu('coupe', 'Elden Ring');
  await wait(page, 900);
  await survoler('coupe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const friseAvant = await frise();
  await relacher('coupe');
  ok('avant la coupure, la frise porte les deux catégories et aucune coupure',
     friseAvant !== null && friseAvant.lignes.length >= 2
     && friseAvant.lignes.some(l => /Elden Ring/.test(l))
     && friseAvant.coupures === '' && friseAvant.marques.length === 0,
     JSON.stringify(friseAvant));

  await reprendre('coupe', 0);
  await attendre(page, async () => true);
  await wait(page, 900);           // le temps d'un relevé à la cadence du banc

  const apres = await etat('coupe');
  /* L'ASSERTION QUI COMPTE. Sans la correction, `createdAt` vaut « maintenant »
     et la barre violette s'allume — le produit dirait « vient de démarrer »
     d'un live commencé il y a six heures. */
  ok('une reprise ne rallume pas la barre « vient de démarrer »',
     apres !== null && apres.frais === false,
     JSON.stringify(apres));

  /* ── LA CARTE COMPTE LE DIRECT, ET C'EST LE TROISIÈME TOUR DE CETTE LIGNE ─
     ELLE A DIT LES DEUX CHOSES TOUR À TOUR, et il faut dire pourquoi elle
     s'arrête ici. Premier tour : le compteur devait repartir de l'origine.
     Deuxième tour : non, la carte compte la SESSION comme Twitch, et l'aperçu
     porte le direct entier — « deux vérités pour une même chose valent moins
     qu'une seule bien placée ».

     LE TERRAIN A TRANCHÉ, CAPTURE À L'APPUI : une carte annonçait « 3h41 »
     pendant que l'aperçu, juste en dessous, annonçait « 10h11 · 1 coupure »
     pour le même direct. Les deux vérités étaient donc tenues QUAND MÊME —
     simplement, c'est l'utilisateur qui devait les réconcilier. Le raisonnement
     du deuxième tour était juste et sa conclusion fausse : il supposait qu'on
     pouvait n'en montrer qu'une.

     ENTRE SUIVRE TWITCH ET RÉPONDRE À LA QUESTION QU'ON SE POSE — « depuis
     combien de temps il diffuse » — c'est la seconde qui gagne. */
  ok('…et le compteur de la carte garde le départ du DIRECT, non celui du tronçon',
     apres !== null && apres.debut === avant.debut,
     JSON.stringify({ avant: avant.debut, apres: apres && apres.debut,
                      duree: apres && apres.duree }));
  /* ET ÇA SE VOIT À L'ÉCRAN, pas seulement dans le dataset : une durée en
     minutes seules serait le compteur du tronçon, qui vient de repartir. */
  ok('…ce qui se lit sur la carte en heures, et non en minutes de tronçon',
     apres !== null && /h/.test(apres.duree),
     JSON.stringify({ duree: apres && apres.duree }));

  const badges = await survoler('coupe');
  const reprise = badges.find(b => b.classe.includes('tse-preview__badge--reprise'));
  ok('…et l\'aperçu le dit, dans un badge',
     !!reprise && reprise.texte.length > 0, JSON.stringify(badges));
  /* LE VERT DU BASCULEMENT, ET PAS UNE SECONDE TEINTE. C'est la même espèce de
     nouvelle, et le scénario 60 exige qu'un TYPE de badge ait une couleur à
     lui : en inventer une pour celui-ci irait contre ce qu'il protège. La
     classe `--reprise` nomme la chose ; c'est `--switch` qui la colore. */
  ok('…en portant le vert du badge de basculement, et non une teinte de plus',
     !!reprise && reprise.classe.includes('tse-preview__badge--switch'),
     reprise && reprise.classe);
  await relacher('coupe');

  ok('le rapport compte la reprise', (await compteurs()).reprises === 1,
     JSON.stringify(await compteurs()));

  /* ══ LA FRISE TRAVERSE LA COUPURE ══════════════════════════════════════════
     C'est la moitié qui manquait, et c'était la plus visible : l'identifiant
     de stream change à chaque reprise, et la frise repartait donc de zéro. Un
     spectateur qui survolait après une coupure de trois minutes ne voyait plus
     rien du direct — « Précédemment sur ce live » recommençait à la sixième
     heure, ce qui est exactement le contraire de ce que ce bloc promet.

     TROIS CHOSES À ÉPROUVER, et elles se cassent séparément : le passé est
     gardé, le total couvre toujours le direct entier, et la coupure est DITE
     — en toutes lettres dans l'en-tête, et d'un trait sur le ruban. */
  await survoler('coupe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const friseApres = await frise();
  await relacher('coupe');

  ok('la frise n\'a pas recommencé : les catégories d\'avant la coupure y sont encore',
     friseApres !== null
     && friseApres.lignes.some(l => /Elden Ring/.test(l))
     && friseApres.lignes.length >= friseAvant.lignes.length,
     JSON.stringify({ avant: friseAvant && friseAvant.lignes, apres: friseApres && friseApres.lignes }));

  /* LE TOTAL EST LA SEULE DURÉE JUSTE DU PRODUIT, et c'est ici qu'on l'exige.
     La carte compte la session — deux minutes — et c'est assumé ; l'en-tête de
     la frise, lui, couvre le direct entier, coupure comprise. Six heures, et
     non deux minutes, sur la même chaîne au même instant. */
  ok('…et son total couvre toujours le direct entier, pas le tronçon',
     friseApres !== null && /^(\d+)h\d\d$/.test(friseApres.total)
     && Number(/^(\d+)h/.exec(friseApres.total)[1]) >= 5,
     JSON.stringify({ total: friseApres && friseApres.total, carte: apres && apres.duree }));

  /* LE FAIT, ET NON LA NOUVELLE. Le badge s'éteint au bout de dix minutes ;
     le compte des coupures, lui, appartient au direct et reste tant qu'il
     dure. Une marque sur le ruban par coupure, à sa place. */
  ok('…avec le compte des coupures en tête, et un trait sur le ruban',
     friseApres !== null && /\b1\b/.test(friseApres.coupures)
     && friseApres.coupures !== '' && friseApres.marques.length === 1
     && friseApres.marques[0].gauche >= 0 && friseApres.marques[0].gauche <= 100,
     JSON.stringify({ coupures: friseApres && friseApres.coupures,
                      marques: friseApres && friseApres.marques }));

  /* LA CHAÎNE DE REPRISES. Un direct qui saute deux fois ne redémarre pas deux
     fois : le total doit encore couvrir depuis la première origine, et le
     compte passer à deux. C'est l'origine MÉMORISÉE qu'on reprend, et non le
     départ du tronçon d'avant — sans quoi chaque coupure grignoterait un
     tronçon de direct. */
  await reprendre('coupe', 0, 3);
  await wait(page, 900);
  await survoler('coupe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const frise2 = await frise();
  await relacher('coupe');
  ok('une deuxième coupure s\'ajoute au compte et au ruban, sans toucher au total',
     frise2 !== null && /\b2\b/.test(frise2.coupures) && frise2.marques.length === 2
     && /^(\d+)h\d\d$/.test(frise2.total)
     && Number(/^(\d+)h/.exec(frise2.total)[1]) >= 5,
     JSON.stringify({ coupures: frise2 && frise2.coupures, total: frise2 && frise2.total,
                      marques: frise2 && frise2.marques.length }));

  /* ── 2. CE QUI N'EST PAS UNE REPRISE ─────────────────────────────────────
     Trois façons de sur-déclencher, trois gardes, et chacune se mute seule. */

  /* a) LE CAS ORDINAIRE, et le plus important des trois : une chaîne suivie
        qui passe en direct. Jamais vue en ligne auparavant, donc aucune
        mémoire à reprendre — son départ est le sien, et la barre violette doit
        s'allumer comme avant. Si la règle mordait ici, elle éteindrait le
        signal « vient de démarrer » sur toutes les chaînes qui démarrent : une
        régression bien plus grave que le défaut réparé.

        La première rédaction éprouvait autre chose : elle faisait RAJEUNIR un
        direct sans changer son identifiant de stream. Cela ne peut pas
        arriver — `createdAt` appartient au stream, s'il change c'est que le
        stream a changé — et le cas ne décrivait donc rien de réel. */
  await page.evaluate(() => {
    window.__fx.neuve = { id: 'c2', sid: 's-neuve-1', createdAt: new Date().toISOString(),
                          viewers: 800, game: 'Just Chatting', tags: [] };
    window.tse.rescan();
  });
  await wait(page, 900);
  const neuve = await etat('neuve');
  const badgesNeuve = await survoler('neuve');
  ok('une chaîne qui passe en direct garde sa barre « vient de démarrer »',
     neuve !== null && neuve.frais === true && (await apercuDe(page)) === 'neuve'
     && !badgesNeuve.some(b => b.classe.includes('--reprise')),
     JSON.stringify({ neuve, badges: badgesNeuve.map(b => b.texte) }));
  await relacher('neuve');

  /* a bis) LA COUPURE QU'ON VOIT PASSER. Les cas ci-dessus changent
        d'identifiant d'un relevé à l'autre : la chaîne n'est jamais observée
        hors ligne, ce qui est le cas le plus fréquent à trente secondes de
        cadence. Mais une coupure de trois minutes tombe sur cinq ou six
        relevés, et la frise était alors détruite au premier — il ne restait
        plus rien à raccorder au retour. C'est la RETENUE qu'on éprouve ici, et
        elle ne se voit que sur une chaîne qu'on a vraiment vue s'éteindre. */
  await changerJeu('brieve', 'Minecraft');
  await wait(page, 900);
  await page.evaluate(() => { window.__fx.brieve = null; window.tse.rescan(); });
  await wait(page, 700);            // hors ligne, mais sous RECONNECT_GAP_MAX
  await page.evaluate(() => {
    window.__fx.brieve = { id: 'c5', sid: 's-brieve-2',
                           createdAt: new Date().toISOString(), viewers: 500,
                           game: 'Minecraft', tags: [] };
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('brieve');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const friseBrieve = await frise();
  await relacher('brieve');
  ok('une coupure VUE PASSER ne détruit pas la frise : elle est retenue, puis reprise',
     friseBrieve !== null && friseBrieve.lignes.some(l => /Minecraft/.test(l))
     && /\b1\b/.test(friseBrieve.coupures) && friseBrieve.marques.length === 1,
     JSON.stringify(friseBrieve));

  /* b) La coupure LONGUE. Au-delà de RECONNECT_GAP_MAX, une chaîne qui revient
        ouvre un nouveau direct : « vient de démarrer » redevient vrai, et il
        n'y a plus rien à corriger.

        IL FAUT VRAIMENT LA COUPER, et la première rédaction ne le faisait pas :
        elle attendait 3,2 s en laissant la chaîne EN LIGNE, puis changeait son
        identifiant. Or la mémoire du dernier direct se rafraîchit à chaque
        relevé tant que la chaîne émet — l'écart mesuré restait donc celui d'un
        relevé, jamais 3,2 s, et le test disait « coupure longue » en n'en
        ayant produit aucune. C'est le décor qui était faux, pas la règle : elle
        avait raison de voir une reprise. On la met donc hors ligne pour de
        bon, ce qui est la seule façon d'arrêter cette mémoire. */
  await changerJeu('longue', 'Valorant');
  await wait(page, 900);
  await page.evaluate(() => { window.__fx.longue = null; window.tse.rescan(); });
  await wait(page, 3400);          // hors ligne, bien au-delà de RECONNECT_GAP_MAX
  await page.evaluate(() => {
    window.__fx.longue = { id: 'c3', sid: 's-longue-2',
                           createdAt: new Date().toISOString(), viewers: 700,
                           game: 'Just Chatting', tags: [] };
    window.tse.rescan();
  });
  await wait(page, 900);
  const longue = await etat('longue');
  ok('après une coupure LONGUE, le direct est neuf et sa barre s\'allume',
     longue !== null && longue.frais === true, JSON.stringify(longue));

  /* LA RETENUE EST BORNÉE, et c'est ce qui empêche le registre de se remplir
     de chaînes éteintes. Passé GAP, la frise est lâchée : la chaîne qui revient
     en ouvre une NEUVE, qui repart de son propre départ. Deux catégories
     avaient pourtant été observées avant la coupure ; les revoir ici voudrait
     dire que la retenue ne s'arrête jamais.

     LE BLOC NE DISPARAÎT PAS POUR AUTANT, et c'est une distinction qui compte :
     un direct qu'on suit depuis sa première seconde a une frise dès son unique
     catégorie — c'est la règle posée au scénario 87, et elle n'a rien à voir
     avec celle-ci. Ce qu'on exige, c'est qu'elle ait TOUT OUBLIÉ : pas de
     Valorant, et un total qui se compte en minutes et non en heures. */
  await survoler('longue');
  await wait(page, 400);
  const friseLongue = await frise();
  await relacher('longue');
  ok('…et sa frise a bien été lâchée en route : elle repart de zéro',
     friseLongue !== null
     && !friseLongue.lignes.some(l => /Valorant/.test(l))
     && /^\d+m$/.test(friseLongue.total) && friseLongue.coupures === '',
     JSON.stringify(friseLongue));

  /* ── ET LE REGISTRE, LUI, S'EST VIDÉ ─────────────────────────────────────
     L'assertion ci-dessus ne dit PAS que la frise retenue a été relâchée : la
     comparaison d'origine suffirait à la faire repartir de zéro même si le
     registre gardait la vieille entrée jusqu'à la fin des temps. Ce qui se
     joue ici n'est donc pas l'affichage mais la MÉMOIRE — une retenue sans
     borne remplirait `frises` de chaînes éteintes, et rien à l'écran ne le
     dirait jamais. Le rapport, lui, le dit : `retenues` compte les frises
     entrées en attente, `lachees` celles que l'attente a fini par emporter. */
  const bf = await bilanFrise();
  ok('…et le registre a relâché ce qu\'il retenait — la retenue est bornée',
     bf.retenues >= 2 && bf.lachees >= 1 && bf.lachees < bf.retenues,
     JSON.stringify({ retenues: bf.retenues, lachees: bf.lachees,
                      resident: bf.resident }));

  /* b bis) LE SUBATHON, QUI NE COUPE PAS MAIS RECOMMENCE ───────────────────
        Twitch impose de relancer une diffusion au moins toutes les
        quarante-huit heures. Un subathon est donc FAIT de redémarrages, et
        chacun ressemble trait pour trait à une reprise : identifiant neuf,
        compteur à zéro, quelques minutes d'interruption. Les chaîner
        produirait une frise de plusieurs jours — illisible par construction,
        le ruban n'ayant que quelques centaines de pixels — et un compte de
        coupures qui alarmerait sur une routine.

        Le numéro de jour, lui, continue de dire où en est l'événement : c'est
        la pastille qui porte la durée longue, et elle la porte mieux qu'un
        ruban. */
  await changerJeu('marathon', 'Elden Ring');
  await wait(page, 900);
  await reprendre('marathon', 0);
  await wait(page, 900);
  const badgesMarathon = await survoler('marathon');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 5000);
  const friseMarathon = await frise();
  await relacher('marathon');
  ok('un subathon qui redémarre n\'est pas une reprise : ni badge, ni compte',
     !badgesMarathon.some(b => b.classe.includes('--reprise'))
     && badgesMarathon.some(b => b.classe.includes('--subathon'))
     && friseMarathon?.coupures === '',
     JSON.stringify({ badges: badgesMarathon.map(b => b.texte),
                      coupures: friseMarathon && friseMarathon.coupures }));
  /* La frise d'avant portait DEUX catégories et six heures ; celle d'après
     n'en porte qu'une, celle du moment, et se compte en minutes. C'est bien un
     nouveau direct, pas la suite de l'ancien. */
  ok('…et sa frise repart avec lui, au lieu de s\'étendre sur des jours',
     friseMarathon?.lignes.length === 1 && /^\d+m$/.test(friseMarathon.total),
     JSON.stringify(friseMarathon));

  /* c) Le direct qui revient AVEC DE L'ÂGE. Identifiant neuf, coupure courte,
        mais un départ qui ne date pas d'aujourd'hui : il n'y a pas de compteur
        reparti de zéro, donc rien à corriger, donc rien à annoncer. C'est la
        garde qui borne le dégât — on ne marque jamais une reprise qu'on ne
        serait pas en train de réparer. */
  await reprendre('agee', 180);
  await wait(page, 900);
  const agee = await etat('agee');
  const badgesAgee = await survoler('agee');
  ok('un direct qui revient avec trois heures au compteur n\'est pas une reprise',
     agee !== null && agee.frais === false && (await apercuDe(page)) === 'agee'
     && !badgesAgee.some(b => b.classe.includes('--reprise')),
     JSON.stringify({ agee, badges: badgesAgee.map(b => b.texte) }));
  await relacher('agee');

  await page.close();
});

scenario('97. Le passé d\'avant la coupure, et le basculement qu\'on n\'a pas vu passer', async () => {
  /* ── DEUX CHOSES QUE LE VOD SAIT ET QUE NOUS IGNORONS ─────────────────────
     Ce scénario éprouve une correction et un ajout, qui ont la même racine :
     l'enregistrement en sait plus que nous, et on s'interdisait de le lire.

     LA CORRECTION. La 3.99 refusait toute demande de chapitres dès qu'une
     coupure était connue, au motif que Twitch ouvre un enregistrement par
     session. La prémisse était fausse, et ce dépôt portait déjà la preuve du
     contraire : `segmentsDuVod` traite nommément « un enregistrement qui
     commence AVANT le stream courant : c'est le cas d'une reconnexion, où le
     VOD continue pendant que createdAt repart », et un rapport d'utilisateur
     l'avait mesuré à trente-neuf minutes. Le passé d'avant la coupure est donc
     enregistré — il suffisait de dater la demande sur l'ORIGINE du direct et
     non sur le départ du tronçon.

     L'AJOUT. Le badge « Vient de passer sur … » naissait d'une observation :
     deux relevés, même identifiant, deux catégories. Il manquait donc
     exactement là où il sert — on ouvre Twitch, on survole, la frise dit
     « 7m · en cours » et rien ne le signale. Les chapitres du VOD datent ce
     basculement à la seconde ; le badge peut s'en déduire. */
  const page = await freshTwitch();
  const M = 60_000;
  const ORIGINE = Date.now() - 240 * M;             // direct commencé il y a 4 h

  await page.evaluate((o) => {
    const iso = new Date(o).toISOString();
    window.__fx = {
      // Le direct qui va se couper : quatre heures, trois catégories, et la
      // dernière prise à l'instant (l'instant exact est posé plus bas).
      coupe: { id: 'c1', sid: 's-coupe-1', createdAt: iso, viewers: 900,
               game: 'Valorant', tags: [] },
      // « neuf » n'entre en direct qu'au moment de son épreuve : il faut que
      // son unique catégorie soit prise À L'INSTANT, sinon le refus qu'on
      // éprouve serait acquis par l'âge et non par la règle (cf. plus bas).
      // Une chaîne qui n'archive pas : son passé ne tient qu'aux clips, dont
      // les bornes sont des minorants.
      clipe: { id: 'c3', sid: 's-clipe-1', createdAt: iso, viewers: 200,
               game: 'Hades II', tags: [] },
      // Un basculement qui date d'une heure : la frise le porte, le badge non.
      vieux: { id: 'c4', sid: 's-vieux-1', createdAt: iso, viewers: 400,
               game: 'Overwatch', tags: [] },
      // Une chaîne dont l'enregistrement commence APRÈS notre arrivée — celle
      // qui a activé l'archivage en cours de route. Son VOD est posé plus bas,
      // une fois qu'on l'a déjà observée un moment.
      tardif: { id: 'c5', sid: 's-tardif-1', createdAt: iso, viewers: 500,
                game: 'Minecraft', tags: [] },
    };
    window.__vod = {
      coupe: { createdAt: iso, chapitres: [
        { pos: 0,          jeu: 'Just Chatting' },
        { pos: 180 * 60_000, jeu: 'Elden Ring' },
        { pos: 233 * 60_000, jeu: 'Valorant' }] },
      clipe: 'sansvod',
      vieux: { createdAt: iso, chapitres: [
        { pos: 0,           jeu: 'Just Chatting' },
        { pos: 180 * 60_000, jeu: 'Overwatch' }] },
    };
    window.__vodRecent = {};
    /* Le dernier clip date de MAINTENANT — le stub les horodate à la requête,
       donc il l'est encore au survol. Sans cela, le refus des frises de clips
       serait acquis par l'âge du segment et non par sa nature, et la règle
       qu'on croit éprouver ne le serait pas. */
    window.__clips = { clipe: [
      { jeu: 'Just Chatting', ilYaMin: 200 },
      { jeu: 'Just Chatting', ilYaMin: 160 },
      { jeu: 'Hades II',      ilYaMin: 0.01 }] };
    for (const l of ['coupe', 'neuf', 'clipe', 'vieux', 'tardif']) {
      window.__addCard(l, l, '900');
    }
  }, ORIGINE);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 4);

  const survoler = async (login) => {
    await page.evaluate(() => {
      for (const c of document.querySelectorAll('.side-nav-card')) {
        c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
      }
    });
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const vue = () => page.evaluate(() => {
    const f = document.querySelector('.tse-preview__frise');
    return {
      lignes: f ? [...f.querySelectorAll('.tse-preview__frise-nom')].map(n => n.textContent) : null,
      total: f ? f.querySelector('.tse-preview__frise-total').textContent : null,
      coupures: f ? (f.querySelector('.tse-preview__frise-coupures')?.textContent || '') : null,
      badges: [...document.querySelectorAll('.tse-preview__badge')]
        .map(b => ({ classe: b.className, texte: b.textContent.trim(),
                     frise: b.dataset.tseBasculeFrise === 'true' })),
    };
  });

  /* ── 1. LE PASSÉ, AVANT MÊME LA COUPURE ──────────────────────────────────
     Rien n'a été observé : l'onglet vient de s'ouvrir. Les trois catégories
     ne peuvent venir que des chapitres.

     LE DERNIER CHAPITRE EST DATÉ JUSTE AVANT LE SURVOL, et ce n'est pas du
     confort de décor. CATEGORY_SWITCH_TTL vaut dix minutes en production et
     deux secondes et demie dans ce banc : un chapitre « vieux de sept minutes »
     y serait périmé, et l'assertion sur le badge passerait ou tomberait pour
     une raison qui n'a rien à voir avec ce qu'elle prétend éprouver. On pose
     donc l'instant du basculement à la seconde où l'on va survoler. */
  await page.evaluate((o) => {
    const ch = window.__vod.coupe.chapitres;
    ch[ch.length - 1].pos = Date.now() - o - 200;
  }, ORIGINE);
  await survoler('coupe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  await attendre(page, () => document.querySelectorAll('.tse-preview__frise-nom').length >= 3, 9000);
  const avant = await vue();
  ok('les chapitres du VOD rendent les trois catégories du direct',
     avant.lignes !== null && avant.lignes.length === 3
     && /Just Chatting|Discussions/.test(avant.lignes[0])
     && /Elden Ring/.test(avant.lignes[1]) && /Valorant/.test(avant.lignes[2]),
     JSON.stringify(avant.lignes));

  /* L'AJOUT, ET SA RAISON D'ÊTRE : aucun basculement n'a été OBSERVÉ ici —
     l'extension vient d'arriver. Le badge ne peut donc venir que de la frise,
     et sa marque le dit. */
  const badgeAvant = avant.badges.find(b => b.classe.includes('--switch'));
  ok('…et le dernier, tout frais, met le badge « vient de passer sur »',
     !!badgeAvant && badgeAvant.frise === true && /Valorant/.test(badgeAvant.texte),
     JSON.stringify(avant.badges));

  /* ── 2. LA COUPURE, ET CE QU'ELLE NE DOIT PAS EMPORTER ───────────────────
     Nouvel identifiant, compteur à zéro, et le VOD qui continue : c'est ce que
     Twitch sert après une reconnexion. La frise doit garder ses quatre heures. */
  await page.evaluate(() => {
    document.querySelectorAll('.side-nav-card').forEach(c =>
      c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })));
    window.__fx.coupe.sid = 's-coupe-2';
    window.__fx.coupe.createdAt = new Date().toISOString();
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('coupe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  await attendre(page, () => document.querySelectorAll('.tse-preview__frise-nom').length >= 3, 9000);
  const apres = await vue();
  ok('après la coupure, les chapitres d\'AVANT sont toujours là',
     apres.lignes !== null && apres.lignes.length === 3
     && /Elden Ring/.test(apres.lignes[1]) && /Valorant/.test(apres.lignes[2]),
     JSON.stringify(apres.lignes));
  /* SANS LA CORRECTION, la demande partait sur le départ du TRONÇON : les
     trois chapitres, tous antérieurs, se repliaient sur cet instant et la
     frise ne montrait plus que quelques minutes. Le total est donc l'assertion
     qui tient la correction. */
  ok('…et le total couvre les quatre heures, pas les deux minutes du tronçon',
     apres.total !== null && /^(\d+)h\d\d$/.test(apres.total)
     && Number(/^(\d+)h/.exec(apres.total)[1]) >= 3,
     JSON.stringify({ total: apres.total, coupures: apres.coupures }));

  /* ── 3. CE QUI NE MÉRITE PAS LE BADGE ────────────────────────────────────
     Deux refus, et chacun éviterait une affirmation fausse. */

  /* a) UN DÉBUT N'EST PAS UN BASCULEMENT. Une seule catégorie, prise à
        l'instant parce que le direct commence à l'instant : dire « vient de
        passer sur Minecraft » ferait croire qu'il a changé quand il a
        commencé. Le direct naît ici même, pour que son unique segment tombe
        DANS la fenêtre du badge — sans quoi le refus serait acquis par l'âge. */
  await page.evaluate(() => {
    window.__fx.neuf = { id: 'c2', sid: 's-neuf-1',
                         createdAt: new Date().toISOString(),
                         viewers: 300, game: 'Minecraft', tags: [] };
    window.tse.rescan();
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 5, 6000);
  await survoler('neuf');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const neuf = await vue();
  ok('un direct qui vient de commencer n\'a pas « vient de passer sur »',
     neuf.lignes !== null && !neuf.badges.some(b => b.classe.includes('--switch')),
     JSON.stringify({ lignes: neuf.lignes, badges: neuf.badges.map(b => b.texte) }));

  /* b) UNE FRISE DE CLIPS NE BORNE PAS, ELLE MINORE. Le dernier clip a trois
        minutes, mais la catégorie avait commencé avant — de combien, rien ne
        le dit. Déduire « vient de passer » d'un minorant, c'est affirmer une
        heure qu'on n'a pas. */
  await survoler('clipe');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  await wait(page, 600);
  const clipe = await vue();
  ok('une frise de CLIPS ne met pas le badge : ses bornes sont des minorants',
     clipe.lignes !== null && clipe.lignes.length >= 2
     && !clipe.badges.some(b => b.classe.includes('--switch')),
     JSON.stringify({ lignes: clipe.lignes, badges: clipe.badges.map(b => b.texte) }));

  /* c) UN BASCULEMENT D'IL Y A UNE HEURE N'EST PAS UNE NOUVELLE. La frise le
        porte — c'est son métier — mais le badge annonce ce qui VIENT de se
        passer, et il a la même péremption que celui qu'on observe. */
  await survoler('vieux');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  await attendre(page, () => document.querySelectorAll('.tse-preview__frise-nom').length >= 2, 9000);
  const vieux = await vue();
  ok('un basculement ancien reste dans la frise, sans badge',
     vieux.lignes !== null && vieux.lignes.length === 2
     && !vieux.badges.some(b => b.classe.includes('--switch')),
     JSON.stringify({ lignes: vieux.lignes, badges: vieux.badges.map(b => b.texte) }));

  /* ── 4. LE VOD EN RETARD SUR NOUS ────────────────────────────────────────
     Une chaîne qui active l'archivage en cours de diffusion : son
     enregistrement commence APRÈS notre première observation. Le raccord pose
     les chapitres d'abord puis n'ajoute nos segments que s'ils sont
     postérieurs — les nôtres, plus anciens, tombaient donc dans le vide. Ce
     que nous avons vu de nos yeux doit rester devant ce que le VOD raconte. */
  await page.evaluate(() => {
    window.__vod.tardif = { createdAt: new Date().toISOString(),
                            chapitres: [{ pos: 0, jeu: 'Overwatch' }] };
    window.__fx.tardif.game = 'Overwatch';
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('tardif');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
  await attendre(page, () => document.querySelectorAll('.tse-preview__frise-nom').length >= 2, 9000);
  const tardif = await vue();
  /* La part non observée ouvre la liste — le live a quatre heures et nous
     n'en avons vu que la fin. Ce qui compte ici est l'ORDRE des deux
     catégories, et surtout la présence de la nôtre. */
  const ordre = (tardif.lignes || []).filter(n => /Minecraft|Overwatch/.test(n));
  ok('un VOD commencé après nous ne fait pas disparaître ce qu\'on a observé',
     ordre.length === 2 && /Minecraft/.test(ordre[0]) && /Overwatch/.test(ordre[1]),
     JSON.stringify(tardif.lignes));

  await page.close();
});

scenario('101. Une catégorie absente ne détruit pas la frise', async () => {
  /* ── LA LIGNE QUI EFFAÇAIT TOUT ──────────────────────────────────────────
     `suivreCategorie` jetait le registre entier dès qu'un relevé rendait un
     direct EN LIGNE sans catégorie : « rien ne dit ce qu'on regarde ». Le
     raisonnement tenait sur l'instant et manquait le cas qui compte — un
     direct qui REPREND n'a pas encore de catégorie pendant les premières
     secondes. Le badge de reprise se posait, puis la ligne suivante jetait le
     passé que la reprise venait de préserver.

     SIGNALEMENT : « il avait une frise avant, et il n'en a plus du tout quand
     il a repris. » Deux symptômes, une seule ligne : la chaîne qui n'annonce
     JAMAIS de catégorie n'avait jamais de frise non plus.

     TROIS CAS, ET ILS SE CASSENT SÉPARÉMENT : la traversée d'un trou de
     catégorie, la reprise dont le premier relevé est muet, et le fait que le
     trou n'ouvre PAS de segment — se taire n'est pas inventer. */
  const page = await fresh();
  const h = (min) => new Date(Date.now() - min * 60_000).toISOString();
  await page.evaluate((vieux) => {
    window.__fx = {
      trou:    { id: 't1', sid: 's-trou-1',   createdAt: vieux, viewers: 900,
                 game: 'Just Chatting', tags: [] },
      revient: { id: 't2', sid: 's-revient-1', createdAt: vieux, viewers: 800,
                 game: 'Just Chatting', tags: [] },
    };
    window.__addCard('trou',    'Discussions', '900');
    window.__addCard('revient', 'Discussions', '800');
  }, h(180));
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 2);

  const changerJeu = (login, jeu) => page.evaluate(([l, j]) => {
    window.__fx[l].game = j;
    window.tse.rescan();
  }, [login, jeu]);
  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const relacher = async (login) => {
    await page.evaluate((l) => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === l)
        ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };
  const frise = () => page.evaluate(() => {
    const f = document.querySelector('.tse-preview__frise');
    if (!f) return null;
    return {
      total:  f.querySelector('.tse-preview__frise-total')?.textContent.trim() || '',
      lignes: [...f.querySelectorAll('.tse-preview__frise-ligne')]
        .map(li => li.textContent.trim()),
    };
  });

  /* ── 1. LE TROU DE CATÉGORIE ─────────────────────────────────────────────
     Deux catégories observées, puis un relevé muet, puis la catégorie revient.
     Sans la correction, le relevé muet efface les deux. */
  await changerJeu('trou', 'Elden Ring');
  await wait(page, 900);
  await changerJeu('trou', null);
  await wait(page, 900);
  await survoler('trou');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const pendant = await frise();
  await relacher('trou');
  ok('un relevé sans catégorie ne détruit pas la frise accumulée',
     pendant !== null && pendant.lignes.length >= 2
     && pendant.lignes.some(l => /Elden Ring/.test(l)),
     JSON.stringify(pendant));

  /* ET IL N'OUVRE PAS DE SEGMENT. Se taire n'est pas inventer : on ne sait pas
     que la catégorie a changé, donc la dernière s'étend. Une frise qui
     gagnerait une ligne à chaque trou dirait un basculement qui n'a pas eu
     lieu. */
  await changerJeu('trou', 'Elden Ring');
  await wait(page, 900);
  await survoler('trou');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const apresTrou = await frise();
  await relacher('trou');
  ok('…et il n\'ouvre aucun segment : la catégorie qui revient est la même',
     apresTrou !== null
     && apresTrou.lignes.filter(l => /Elden Ring/.test(l)).length === 1,
     JSON.stringify(apresTrou));

  /* ── 2. LA REPRISE DONT LE PREMIER RELEVÉ EST MUET ───────────────────────
     C'est le cas signalé, et il tient en trois temps : on observe, la chaîne
     coupe, elle revient SANS catégorie. La frise doit traverser les trois. */
  await changerJeu('revient', 'VALORANT');
  await wait(page, 900);
  await page.evaluate(() => { window.__fx.revient = null; window.tse.rescan(); });
  await wait(page, 600);
  await page.evaluate((iso) => {
    window.__fx.revient = { id: 't2', sid: 's-revient-2', createdAt: iso,
                            viewers: 800, game: null, tags: [] };
    window.tse.rescan();
  }, new Date().toISOString());
  await wait(page, 900);
  await survoler('revient');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  const apresReprise = await frise();
  const badges = await page.evaluate(() =>
    [...document.querySelectorAll('.tse-preview__badge')].map(b => b.className));
  await relacher('revient');
  ok('une reprise dont le premier relevé n\'a pas de catégorie garde sa frise',
     apresReprise !== null && apresReprise.lignes.length >= 2
     && apresReprise.lignes.some(l => /VALORANT/.test(l)),
     JSON.stringify(apresReprise));
  /* LE BADGE ET LA FRISE VONT ENSEMBLE, et c'est ce que le défaut séparait :
     le badge se posait — il ne dépend pas de la catégorie — et la frise
     disparaissait dans la même microtâche. */
  ok('…et son badge de reprise, qui n\'a jamais cessé de s\'afficher',
     badges.some(c => /tse-preview__badge--reprise/.test(c)), JSON.stringify(badges));
  /* L'ORIGINE A SURVÉCU : le total couvre les trois heures du direct, et non
     les quelques secondes du tronçon. C'est ce que la frise existe pour dire. */
  ok('…et le total couvre le direct entier, pas le tronçon d\'après la coupure',
     apresReprise !== null && /\dh/.test(apresReprise.total),
     JSON.stringify(apresReprise));

  await page.close();
});

scenario('102. La coupure qu\'on n\'a pas vue passer — la demander à Twitch', async () => {
  /* ── CE QUE LA MÉMOIRE NE PEUT PAS SAVOIR ────────────────────────────────
     Tout le dispositif de reprise repose sur une OBSERVATION : pour savoir
     qu'un direct a repris, il fallait l'avoir vu en ligne avant la coupure,
     dans cette page-ci. Un onglet ouvert pendant la coupure, un rechargement,
     une chaîne qu'on ne suit pas — et le direct repart de zéro.

     LE SIGNALEMENT VENAIT AVEC SA PREUVE : une chaîne coupée trois minutes,
     reprise, et rien. Or la page « Vidéos » de cette chaîne portait les deux
     enregistrements côte à côte — celui d'avant, terminé, et celui d'après, en
     cours. Ce que nous n'avons pas vu, Twitch l'a archivé.

     LE CRITÈRE EST UN RACCORD : l'archive précédente doit se TERMINER dans la
     fenêtre de reprise avant le départ du direct courant. Trois cas le
     cassent séparément — le raccord lui-même, la fenêtre, et l'exception du
     subathon — et un quatrième vérifie qu'on ramène AUSSI le passé.

     ATTENTION À L'ÉCHELLE. `RECONNECT_GAP_MAX` vaut dix minutes en production
     et 2,5 SECONDES dans ce banc (cf. tests/outils/build.mjs). Les trous ci-dessous
     sont donc exprimés en secondes : un trou de 1 s est une reprise, un trou
     de 10 s n'en est pas une. Les écrire en minutes rendrait les deux hors
     fenêtre, et les deux assertions passeraient sans rien prouver. */
  const page = await fresh();
  const ilYa = (ms) => new Date(Date.now() - ms).toISOString();

  await page.evaluate(({ neuf, vieux, vieilDepart, milieu, troisHeures }) => {
    // Les quatre chaînes viennent de démarrer : c'est la seule situation où la
    // sonde part, et c'est celle d'un onglet ouvert pendant la coupure.
    const mk = (id, titre) => ({ id, sid: 's-' + id, createdAt: neuf, viewers: 900,
                                 game: 'VALORANT', tags: [],
                                 ...(titre ? { title: titre } : {}) });
    window.__fx = {
      revenu:   mk('r1'),
      loin:     mk('r2'),
      marathon: mk('r3', 'SUBATHON JOUR 12 — on continue'),
      sansvod:  mk('r4'),
      muette:   mk('r5'),
      /* LE CAS PAYO. Le direct tourne depuis DEUX HEURES après une coupure de
         rien du tout. La 4.3 ne le sondait pas — une garde exigeait un direct
         de moins de dix minutes — et le rapport de l'utilisateur l'a dit en un
         chiffre : « sondes 1 » sur deux cent vingt-neuf survols. L'âge du
         direct et le trou entre les deux tronçons sont deux durées sans
         rapport : la seconde ne bouge plus jamais. */
      ancien:   { id: 'r6', sid: 's-r6', createdAt: vieilDepart, viewers: 900,
                  game: 'VALORANT', tags: [] },
      /* DEUX COUPURES. Le signalement le décrit en une phrase : « il a déjà eu
         une coupure, qui s'est bien affichée ; il en a eu une deuxième, et là
         plus rien ». La sonde ne remontait qu'UN cran de la chaîne. */
      double:   mk('r7'),
      /* LE TRONÇON COURANT A SON PROPRE PASSÉ, et il doit survivre à la
         coupure suivante comme celui des tronçons d'avant. Trois heures de
         direct, des chapitres de VOD, AUCUNE archive qui raccorde : rien ici
         ne vient de la sonde, tout vient de la requête de chapitres. */
      garde:    { id: 'r8', sid: 's-r8', createdAt: troisHeures, viewers: 900,
                  game: 'Rust', tags: [] },
      /* LE MÊME CAS QUE « ancien », DANS L'AUTRE ORDRE. Deux réponses lancées
         ensemble ne reviennent pas dans un ordre garanti, et le passé doit
         arriver entier quel que soit celui qui gagne. Celui-ci est survolé
         SANS retard — la sonde répond la première ; « ancien » est survolé
         avec, et les chapitres arrivent avant elle. Un seul des deux ordres
         laisse survivre un mutant différent. */
      croise:   { id: 'r9', sid: 's-r9', createdAt: vieilDepart, viewers: 900,
                  game: 'VALORANT', tags: [] },
    };
    /* CINQ HEURES D'ARCHIVE, terminées juste avant le départ du direct : c'est
       le tronçon d'avant. Les chapitres qu'elle porte sont le passé que plus
       aucune observation ne peut rattraper. */
    /* ── LE TROU SE VISE, IL NE SE SUBIT PAS ────────────────────────────────
       `lengthSeconds` est un ENTIER de secondes : la fin d'une archive n'est
       donc connue qu'à une demi-seconde près. Viser un trou de zéro le rendait
       NÉGATIF une fois sur deux — et un trou négatif est rejeté, donc le
       raccord sautait selon l'heure qu'il était. Le banc l'a montré en
       changeant de valeur quand un cas s'est ajouté devant.

       On vise donc 1,2 s : avec l'arrondi, le trou réel tient dans [0,7 ; 1,7],
       très à l'intérieur de la fenêtre de 2,5 s du banc, et très en dehors
       pour le cas « hors fenêtre », visé à dix secondes. */
    const archiveAvant = (debutISO, borneISO, chapitres) => ({
      createdAt: debutISO,
      lengthSeconds: Math.round(
        (Date.parse(borneISO) - 1_200 - Date.parse(debutISO)) / 1000),
      chapitres,
    });
    const archive = (ecartMs, chapitres) => ({
      createdAt: vieux,
      lengthSeconds: Math.round(
        (Date.parse(neuf) - ecartMs - Date.parse(vieux)) / 1000),
      chapitres,
    });
    const passe = [{ pos: 0, jeu: 'Just Chatting' },
                   { pos: 2 * 3600_000, jeu: 'Elden Ring' }];
    window.__vodRecent = {
      // La PREMIÈRE archive est celle du direct en cours : elle commence avec
      // lui, donc elle ne raccorde rien. C'est la SECONDE qu'il faut trouver —
      // une implémentation qui ne regarderait que la plus récente échoue ici.
      revenu:   [{ createdAt: neuf, lengthSeconds: 60, chapitres: [] },
                 archive(1_200, passe)],
      // Terminée dix secondes avant le départ : au-delà de la fenêtre.
      loin:     [archive(10_000, passe)],
      marathon: [archive(1_200, passe)],
      sansvod:  [],
      // Une archive qui raccorde, mais SANS le moindre chapitre : on apprend
      // l'origine et la coupure, rien du contenu.
      muette:   [archive(1_200, [])],
      /* L'archive d'avant s'est terminée une seconde avant le départ de ce
         direct-là — c'est-à-dire il y a deux heures et une seconde. Le trou
         vaut toujours une seconde. */
      ancien:   [{ createdAt: vieilDepart, lengthSeconds: 7200, chapitres: [] },
                 archiveAvant(vieux, vieilDepart, passe)],
      croise:   [{ createdAt: vieilDepart, lengthSeconds: 7200, chapitres: [] },
                 archiveAvant(vieux, vieilDepart, passe)],
      /* TROIS ARCHIVES, DONC DEUX COUPURES. La chaîne se remonte de proche en
         proche : le direct courant raccorde au tronçon du milieu, qui raccorde
         lui-même au premier. Le passé le plus ancien — « Just Chatting » — n'est
         atteignable qu'au SECOND cran, et c'est lui qui prouve que la chaîne
         est remontée en entier plutôt qu'à moitié.
           t-5h      ┤ premier tronçon (Just Chatting, puis Elden Ring)
           t-1h -1s  ┤ fin, coupure d'une seconde
           t-1h      ┤ tronçon du milieu (Rocket League)
           t-1s      ┤ fin, coupure d'une seconde
           maintenant┤ tronçon courant */
      garde:    [],
      double:   [{ createdAt: neuf, lengthSeconds: 60, chapitres: [] },
                 archiveAvant(milieu, neuf, [{ pos: 0, jeu: 'Rocket League' }]),
                 archiveAvant(vieux, milieu, passe)],
    };
    /* Les chapitres du tronçon COURANT de « garde », servis par TseVodChapters
       et non par la liste des archives. */
    /* LA SONDE RÉPOND APRÈS LES CHAPITRES, et c'est l'ordre qu'il faut jouer :
       l'autre vient tout seul. Le passé du tronçon courant est alors rangé sous
       l'origine d'AVANT l'adoption, et il faut le reporter sous celle d'après —
       sans quoi la sonde l'écrase en arrivant. Un réseau ne garantit pas
       l'ordre de deux réponses ; du code juste dans un seul des deux ordres est
       faux la moitié du temps. */
    window.__retardOp = {};
    window.__vod = {
      garde:  { createdAt: troisHeures, chapitres: [
        { pos: 0, jeu: 'Minecraft' }, { pos: 2 * 3600_000, jeu: 'Rust' }] },
      /* Les chapitres du tronçon COURANT de « ancien », qui arrivent par la
         requête ordinaire pendant que la sonde ramène ceux de la chaîne. Les
         deux doivent se retrouver dans la même frise : c'est ce qui éprouve à
         la fois l'accumulation et le report sous la nouvelle origine. */
      ancien: { createdAt: vieilDepart, chapitres: [{ pos: 0, jeu: 'Fortnite' }] },
      croise: { createdAt: vieilDepart, chapitres: [{ pos: 0, jeu: 'Apex Legends' }] },
    };
    for (const l of ['revenu', 'loin', 'marathon', 'sansvod', 'muette', 'ancien',
                     'double', 'garde', 'croise']) {
      window.__addCard(l, 'VALORANT', '900');
    }
  }, { neuf: ilYa(1_000), vieux: ilYa(5 * 3600_000),
       vieilDepart: ilYa(2 * 3600_000), milieu: ilYa(3600_000 + 1_000),
       troisHeures: ilYa(3 * 3600_000) });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 9);

  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  };
  const relacher = async (login) => {
    await page.evaluate((l) => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === l)
        ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };
  /* « sur » : la chaîne de l'aperçu ouvert. Une absence de badge ou de frise ne
     se lit que sur un aperçu qui s'est bien ouvert. */
  const vue = async () => ({ sur: await apercuDe(page), ...await page.evaluate(() => {
    const f = document.querySelector('.tse-preview__frise');
    return {
      badges: [...document.querySelectorAll('.tse-preview__badge')].map(b => b.className),
      frise: f ? {
        total:    f.querySelector('.tse-preview__frise-total')?.textContent.trim() || '',
        coupures: f.querySelector('.tse-preview__frise-coupures')?.textContent.trim() || '',
        marques:  f.querySelectorAll('.tse-preview__frise-coupure').length,
        lignes:   [...f.querySelectorAll('.tse-preview__frise-ligne')]
          .map(li => li.textContent.trim()),
      } : null,
    };
  }) });

  /* ── 1. LE RACCORD ───────────────────────────────────────────────────────
     L'archive d'avant s'est terminée une seconde avant le départ du direct.
     C'est une reprise, et nous ne l'avons jamais vue. */
  await survoler('revenu');
  await attendre(page,
    () => !!document.querySelector('.tse-preview__badge--reprise'), 6000);
  await attendre(page,
    () => /coupure/.test(document.querySelector('.tse-preview__frise')?.textContent || ''),
    6000);
  await wait(page, 300);
  const revenu = await vue();
  await relacher('revenu');
  ok('un direct dont l\'archive d\'avant raccorde gagne son badge de reprise',
     revenu.badges.some(c => /tse-preview__badge--reprise/.test(c)),
     JSON.stringify(revenu.badges));
  ok('…et son compte de coupures, sur une coupure que personne n\'a observée',
     /1/.test(revenu.frise?.coupures || '') && revenu.frise?.marques >= 1,
     JSON.stringify(revenu.frise));
  /* LE PASSÉ VIENT AVEC. Les chapitres de l'archive d'avant sont ce que le
     direct a traversé, datés par Twitch. Sans eux le badge dirait « il a été
     coupé » sur une frise qui ne montre que la dernière seconde. */
  ok('…et la frise porte le passé d\'avant la coupure, pas le seul tronçon d\'après',
     revenu.frise !== null && /\dh/.test(revenu.frise.total)
     && revenu.frise.lignes.some(l => /Elden Ring/.test(l)),
     JSON.stringify(revenu.frise));

  /* ── 1 bis. LA COUPURE SUIVANTE NE DOIT RIEN EFFACER ─────────────────────
     Le passé ramené par la sonde était rangé sous l'identifiant de STREAM. À
     la coupure suivante cet identifiant change — c'est la définition même
     d'une reprise — et tout disparaissait avec lui. Le signalement : « il a
     déjà eu une coupure, qui s'est bien affichée ; il en a eu une deuxième, et
     là plus rien ».

     ON OBSERVE DONC LA SECONDE COUPURE, à la suite de celle qu'on a adoptée :
     nouvel identifiant, nouveau départ. La frise doit garder le passé de la
     première ET compter la seconde. */
  await page.evaluate(() => {
    window.__fx.revenu.sid = 's-r1-suite';
    window.__fx.revenu.createdAt = new Date().toISOString();
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('revenu');
  await attendre(page,
    () => /coupure/.test(document.querySelector('.tse-preview__frise')?.textContent || ''),
    6000);
  await wait(page, 300);
  const suite = await vue();
  await relacher('revenu');
  ok('une seconde coupure n\'efface pas le passé ramené pour la première',
     suite.frise !== null && suite.frise.lignes.some(l => /Elden Ring/.test(l)),
     JSON.stringify(suite.frise && suite.frise.lignes));
  ok('…et elle s\'ajoute au compte au lieu de le remplacer',
     /2/.test(suite.frise?.coupures || ''), JSON.stringify(suite.frise));

  /* ── 2. LA FENÊTRE ───────────────────────────────────────────────────────
     Dix secondes de trou, quatre fois la fenêtre du banc : ce n'est pas une
     reprise, c'est un autre direct. Un raccord sans borne ferait passer pour
     une reprise l'archive d'avant-hier. */
  await survoler('loin');
  await wait(page, 900);
  const loin = await vue();
  await relacher('loin');
  ok('une archive terminée hors de la fenêtre ne fait pas une reprise',
     loin.sur === 'loin' && !loin.badges.some(c => /tse-preview__badge--reprise/.test(c)),
     JSON.stringify(loin.badges));

  /* ── 3. L'EXCEPTION DU SUBATHON ──────────────────────────────────────────
     Twitch force un redémarrage toutes les 48 h : ce n'est pas une coupure.
     L'exception vaut pour la sonde comme pour l'observation directe, sans quoi
     la sonde la contournerait par la porte de derrière.

     CE QUE CETTE ASSERTION PROUVE DEPUIS LA 4.15.12, ET CE QU'ELLE NE PROUVE
     PLUS. La garde s'est déplacée EN AMONT : la sonde ne part plus du tout sur
     un subathon (scénario 148), si bien que « pas de badge » s'obtient ici
     sans que `adopterReprise` ait eu à refuser quoi que ce soit. L'assertion
     tiendrait donc même si SA garde à lui disparaissait.

     ON LA GARDE QUAND MÊME, et on écrit pourquoi : c'est la défense de
     dernier rang. Une chaîne peut devenir un subathon APRÈS avoir été sondée
     — le titre change en cours de direct — et c'est alors ce refus-là, et lui
     seul, qui empêche le badge. Le scénario 148 tient l'autre moitié : que la
     requête ne parte pas. Les deux ensemble disent « ni dépensé, ni adopté ». */
  await survoler('marathon');
  await wait(page, 900);
  const marathon = await vue();
  await relacher('marathon');
  ok('un subathon qui redémarre n\'est pas une reprise, même par la sonde',
     marathon.sur === 'marathon' && !marathon.badges.some(c => /tse-preview__badge--reprise/.test(c)),
     JSON.stringify(marathon.badges));

  /* ── 4. AUCUNE ARCHIVE DU TOUT ───────────────────────────────────────────
     Une chaîne qui n'archive pas ses diffusions rend une liste vide. Ce n'est
     ni une panne ni un refus : la sonde part, elle est servie, et elle ne
     trouve rien. Le cas est ordinaire et ne doit rien casser. */
  await survoler('sansvod');
  await wait(page, 900);
  const sansvod = await vue();
  await relacher('sansvod');
  ok('une chaîne sans la moindre archive ne fait ni reprise ni dégât',
     sansvod.sur === 'sansvod' && !sansvod.badges.some(c => /tse-preview__badge--reprise/.test(c)),
     JSON.stringify(sansvod.badges));

  /* ── 5. L'ORIGINE RECALÉE, ET CE QU'ELLE EMPÊCHE ─────────────────────────
     Une archive qui raccorde mais ne porte AUCUN chapitre : on apprend
     l'origine et la coupure, rien du contenu. C'est le seul décor où le
     recalage de la frise sur l'origine se voie — ailleurs, les chapitres
     d'avant la portent déjà.

     SANS LUI, la frise garde le départ du TRONÇON et annonce « 0m » sur un
     direct de cinq heures : elle ne se tait pas, elle se trompe. Avec lui,
     elle constate qu'elle n'a rien observé de ces cinq heures et se tait —
     ce que ce module fait partout ailleurs plutôt que de combler par
     hypothèse. L'assertion accepte donc les deux issues honnêtes et refuse la
     seule qui mente. */
  await survoler('muette');
  await wait(page, 900);
  const muette = await vue();
  await relacher('muette');
  ok('une archive sans chapitre ne fait pas dire « 0m » à un direct de cinq heures',
     muette.sur === 'muette' && (muette.frise === null || /\dh/.test(muette.frise.total)),
     JSON.stringify(muette.frise));

  /* ── 5 bis. LES DEUX SOURCES, DANS L'ORDRE NATUREL ───────────────────────
     La sonde répond la première, puis les chapitres du tronçon courant : ces
     derniers doivent se ranger sous l'origine que l'adoption vient de poser,
     et non sous celle qu'ils connaissaient au départ de la requête. C'est
     l'ordre opposé à celui du cas suivant, et chacun laisse survivre un mutant
     que l'autre tue. */
  await survoler('croise');
  await attendre(page,
    () => /Apex/.test(document.querySelector('.tse-preview__frise')?.textContent || ''),
    6000);
  await wait(page, 300);
  const croise = await vue();
  await relacher('croise');
  ok('les deux sources du passé se rejoignent quand la sonde répond la première',
     croise.frise !== null
     && croise.frise.lignes.some(l => /Elden Ring/.test(l))
     && croise.frise.lignes.some(l => /Apex/.test(l)),
     JSON.stringify(croise.frise && croise.frise.lignes));

  /* ── 6. LE DIRECT ANCIEN — LE CAS QUI A COÛTÉ UNE VERSION ────────────────
     Deux heures de direct après une coupure d'une seconde. La 4.3 ne le
     sondait pas : une garde confondait l'ÂGE du direct courant avec le TROU
     entre les deux tronçons. Le premier grandit sans cesse, le second est
     figé dans le passé.

     PAS DE BADGE, ET C'EST JUSTE : « Reprise après coupure » est une nouvelle,
     elle s'éteint au bout de dix minutes. Le FAIT, lui, appartient au direct
     entier — c'est la frise qui le porte, et c'est elle qu'on vérifie ici.

     ET L'ORDRE INVERSE DU CAS PRÉCÉDENT : les chapitres arrivent AVANT la
     sonde. Le passé du tronçon courant est alors rangé sous l'origine d'avant
     l'adoption, et c'est la sonde qui doit le reprendre. */
  await page.evaluate(() => { window.__retardOp = { TseVodRecent: 200 }; });
  await survoler('ancien');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  // La sonde répond APRÈS les chapitres (cf. __retardOp) : la frise paraît une
  // première fois sans elle, et c'est la seconde forme qu'on mesure.
  await attendre(page,
    () => /coupure/.test(document.querySelector('.tse-preview__frise')?.textContent || ''),
    6000);
  await wait(page, 300);
  const ancien = await vue();
  await relacher('ancien');
  ok('un direct de deux heures gagne sa coupure comme un direct d\'une seconde',
     /1/.test(ancien.frise?.coupures || ''), JSON.stringify(ancien.frise));
  ok('…et son passé d\'avant la coupure, qui ne dépend pas de son âge',
     ancien.frise !== null && ancien.frise.lignes.some(l => /Elden Ring/.test(l)),
     JSON.stringify(ancien.frise));
  /* DEUX SOURCES, UNE SEULE FRISE. « Elden Ring » vient de la chaîne d'archives
     rapportée par la sonde ; « Fortnite » vient de la requête de chapitres
     ordinaire, partie AVANT que l'adoption ne déplace l'origine. Les deux
     doivent y être : le passé s'accumule, et il est reporté sous la nouvelle
     origine au lieu d'être abandonné sous l'ancienne. */
  ok('…et les deux sources du passé se retrouvent dans la même frise',
     ancien.frise !== null && ancien.frise.lignes.some(l => /Fortnite/.test(l)),
     JSON.stringify(ancien.frise && ancien.frise.lignes));
  /* LE BADGE NE SE RALLUME PAS POUR AUTANT : son horodatage est celui du
     tronçon, pas celui de la découverte. Sans quoi une coupure vieille de deux
     heures s'annoncerait comme une nouvelle pendant dix minutes de plus. */
  ok('…sans rallumer un badge que la nouvelle a cessé d\'être',
     ancien.sur === 'ancien' && !ancien.badges.some(c => /tse-preview__badge--reprise/.test(c)),
     JSON.stringify(ancien.badges));

  /* ── 7. DEUX COUPURES, ET LA CHAÎNE SE REMONTE EN ENTIER ─────────────────
     C'est le signalement : la première coupure s'affichait, la seconde faisait
     tout disparaître. La sonde ne remontait qu'un cran — elle cherchait
     l'archive qui raccorde au départ du direct, et s'arrêtait là.

     TROIS ASSERTIONS, ET ELLES SE CASSENT SÉPARÉMENT : le COMPTE des coupures,
     le nombre de MARQUES sur le ruban, et le passé du tronçon le plus ancien —
     « Just Chatting », qui n'est atteignable qu'au SECOND cran. Une chaîne
     remontée à moitié donne le bon compte de rien du tout mais perd ce
     passé-là, et c'est ce qu'un seul compteur ne dirait pas. */
  await survoler('double');
  await attendre(page,
    () => /coupure/.test(document.querySelector('.tse-preview__frise')?.textContent || ''),
    6000);
  await wait(page, 300);
  const deux = await vue();
  await relacher('double');
  ok('un direct coupé deux fois annonce DEUX coupures, pas une',
     /2/.test(deux.frise?.coupures || ''), JSON.stringify(deux.frise));
  ok('…et le ruban porte deux marques, une par coupure',
     deux.frise?.marques === 2, JSON.stringify(deux.frise));
  /* LE SECOND CRAN. « Rocket League » vient du tronçon du milieu, atteignable
     au premier cran ; « Just Chatting » vient du plus ancien, qui n'existe que
     si la chaîne a été remontée jusqu'au bout. */
  ok('…et la frise porte le passé des DEUX tronçons d\'avant',
     deux.frise !== null
     && deux.frise.lignes.some(l => /Rocket League/.test(l))
     && deux.frise.lignes.some(l => /Discussions|Just Chatting/.test(l)),
     JSON.stringify(deux.frise && deux.frise.lignes));

  /* ── 8. LE PASSÉ DU TRONÇON COURANT SURVIT AUSSI ─────────────────────────
     Les deux cas précédents portent un passé venu de la SONDE. Celui-ci vient
     de la requête de chapitres ordinaire — trois heures de direct observées
     tard, aucune archive qui raccorde — et il doit traverser la coupure
     suivante par le même chemin. Sans quoi le produit garderait le passé des
     tronçons qu'il n'a pas vus et perdrait celui qu'il a demandé lui-même. */
  await survoler('garde');
  await attendre(page,
    () => !!document.querySelector('.tse-preview__frise-ligne'), 6000);
  await wait(page, 600);
  const avantCoupureGarde = await vue();
  await relacher('garde');
  ok('les chapitres du tronçon courant arrivent bien dans la frise',
     avantCoupureGarde.frise !== null
     && avantCoupureGarde.frise.lignes.some(l => /Minecraft/.test(l)),
     JSON.stringify(avantCoupureGarde.frise && avantCoupureGarde.frise.lignes));
  /* L'ARCHIVE SUIT LE TRONÇON, comme sur le vrai Twitch : le nouvel
     enregistrement ne sait rien de ce qui précède la coupure. Sans ce
     remplacement, une seconde requête de chapitres rapporterait le passé
     toute seule et l'assertion ne prouverait rien. */
  await page.evaluate(() => {
    window.__fx.garde.sid = 's-r8-suite';
    window.__fx.garde.createdAt = new Date().toISOString();
    window.__vod.garde = { createdAt: new Date().toISOString(),
                           chapitres: [{ pos: 0, jeu: 'Rust' }] };
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('garde');
  await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 6000);
  await wait(page, 400);
  const apresCoupureGarde = await vue();
  await relacher('garde');
  ok('…et ils survivent à la coupure, comme ceux des tronçons d\'avant',
     apresCoupureGarde.frise !== null
     && apresCoupureGarde.frise.lignes.some(l => /Minecraft/.test(l)),
     JSON.stringify(apresCoupureGarde.frise && apresCoupureGarde.frise.lignes));

  /* UN VRAI NOUVEAU DIRECT REPART VIERGE. Le passé est rangé par ORIGINE
     précisément pour cela : une chaîne éteinte au-delà de la fenêtre de
     reprise, puis rallumée, commence un autre direct — lui resservir les
     chapitres de la veille daterait le live d'hier. L'invalidation ne demande
     aucune purge : la clé ne correspond plus, et c'est tout. */
  await page.evaluate(() => { window.__fx.garde = null; window.tse.rescan(); });
  await wait(page, 3400);            // au-delà de la fenêtre de reprise du banc
  await page.evaluate(() => {
    window.__fx.garde = { id: 'r8', sid: 's-r8-neuf',
                          createdAt: new Date().toISOString(),
                          viewers: 900, game: 'Rust', tags: [] };
    window.__vod.garde = null;
    window.tse.rescan();
  });
  await wait(page, 900);
  await survoler('garde');
  await wait(page, 900);
  const neufDirect = await vue();
  await relacher('garde');
  ok('un vrai nouveau direct ne réhérite pas du passé de la veille',
     neufDirect.sur === 'garde'
     && (neufDirect.frise === null || !neufDirect.frise.lignes.some(l => /Minecraft/.test(l))),
     JSON.stringify(neufDirect.frise && neufDirect.frise.lignes));

  /* ── 9. CE QUE LA SONDE A COÛTÉ ET RAPPORTÉ ──────────────────────────────
     Le rapport est le seul œil qu'on ait sur ce mécanisme depuis une vraie
     page. `sondes` compte les directs jeunes interrogés — quatre, un par
     chaîne — et `adoptees` ceux qui ont gagné leur origine : un seul.

     ── CE CHIFFRE A CHANGÉ EN 4.15.12, ET PAS POUR ARRANGER LE BANC ────────
     Il disait « trouvees 6 · adoptees 5 », et cet écart d'une unité était LE
     SUBATHON : sondé, son chaînage trouvé, puis jeté par l'adoption. Le banc
     tenait donc en place une requête gâchée — c'est la troisième fois qu'une
     assertion de ce fichier se révèle être le contrat du défaut plutôt que
     celui du produit, et ça se reconnaît à ceci qu'elle épouse un nombre sans
     dire d'où il vient.

     LES DEUX RAPPORTS DE TERRAIN PORTAIENT LE MÊME ÉCART — « trouvees 5 ·
     adoptees 4 » puis « trouvees 4 · adoptees 3 », avec « subathons.detectes
     1 » les deux fois. La garde est maintenant en amont (scénario 148), donc
     le subathon n'est plus sondé du tout.

     ET ON EXIGE DÉSORMAIS L'ÉGALITÉ, ce qui vaut mieux qu'un nombre : tant
     que tout ce qui est trouvé est adopté, aucune sonde n'a été dépensée pour
     une réponse qu'on jette. Un écart qui reviendrait ici voudrait dire
     quelque chose, au lieu d'être le bruit de fond qu'il était. */
  const bilan = await page.evaluate(() =>
    window.tse.panneau.rapport().reseau.chapitres.reprise);
  ok('le rapport dit ce que la sonde a demandé et ce qu\'elle a trouvé',
     bilan && bilan.sondes >= 9 && bilan.trouvees === 5
     && bilan.trouvees === bilan.adoptees && bilan.chaines === 1,
     JSON.stringify(bilan));
  /* UNE SEULE FOIS PAR SESSION DE STREAM. Le survol se répète, la requête non :
     sans cette garde, chaque passage de souris relancerait la même opération
     pour la même réponse.

     ON RE-SURVOLE UNE CHAÎNE QUI N'A RIEN DONNÉ, et c'est tout l'intérêt : sur
     une chaîne adoptée, la garde « déjà chaînée » suffirait à elle seule et
     l'assertion passerait même sans registre des sondes. La première rédaction
     re-survolait l'adoptée ; le mutant qui retirait le registre survivait. */
  const rouverts = [];
  for (const l of ['loin', 'sansvod']) {
    await survoler(l);
    await wait(page, 600);
    rouverts.push(await apercuDe(page));
    await relacher(l);
  }
  const apres = await page.evaluate(() =>
    window.tse.panneau.rapport().reseau.chapitres.reprise);
  ok('…et elle ne repart pas au survol suivant : une opération par session',
     apres.sondes === bilan.sondes && rouverts.join() === 'loin,sansvod', JSON.stringify({ rouverts, ...apres }));

  await page.close();
});

/* ═════════ LA SONDE NE SE DÉPENSE PAS SUR UN SUBATHON ════════════════════
   DEUX RAPPORTS DE TERRAIN DE SUITE, LE MÊME ÉCART D'UNE UNITÉ :
       trouvees 5 · adoptees 4 · subathons.detectes 1
       trouvees 4 · adoptees 3 · subathons.detectes 1
   Une chaîne dont la sonde trouvait bien son chaînage, et dont l'adoption le
   jetait ensuite.

   `adopterReprise` REFUSE LES SUBATHONS, et il a raison : un direct qui ne
   s'arrête pas n'a pas de « reprise après coupure », ses interruptions ne
   veulent pas dire la même chose. Mais il refusait APRÈS la requête, quand
   elle était déjà partie et déjà payée.

   ET LE COMMENTAIRE DU LOT ANNONÇAIT LA GARDE : « une chaîne dont il n'y a
   rien à apprendre — déjà sondée, déjà chaînée, SUBATHON ». Elle n'était
   écrite nulle part dans le code. Même classe de défaut que la borne du
   verrou du scénario 146 : une phrase qui décrit un comportement que le
   programme n'a pas.

   CE QUE ÇA COÛTAIT : une requête sur le point d'entrée qu'on rationne — le
   même dont on vient de ramener le refus de 40,7 % à 21 % — une place de la
   bourse du voile, et le voile retenu pour une réponse qu'on allait jeter.

   ET LE RAPPORT Y GAGNE UN TÉMOIN : `trouvees` et `adoptees` s'accordent
   désormais, si bien qu'un écart entre eux veut enfin dire quelque chose. */
scenario('148. La sonde d\'origine — rien à apprendre d\'un subathon', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const neuf  = new Date(Date.now() - 60_000).toISOString();
    const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
    window.__fx = {}; window.__vodRecent = {};
    /* TROIS CHAÎNES ORDINAIRES ET UNE EN SUBATHON, toutes avec le MÊME
       chaînage : c'est ce qui rend la mesure concluante — la seule chose qui
       distingue la quatrième est son titre. */
    for (const l of ['rev0', 'rev1', 'rev2', 'thonneur']) {
      window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                         viewers: 900, game: 'Rust', tags: [],
                         title: l === 'thonneur' ? 'SUBATHON DAY 12 | !socials' : 'Stream' };
      window.__vodRecent[l] = [
        { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
        { createdAt: vieux,
          lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
          chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
      window.__addCard(l, 'Rust', '900');
    }
    window.__sondes = [];
    const vrai = window.fetch;
    window.fetch = async (url, opt) => {
      for (const o of JSON.parse(opt.body)) {
        if (o.operationName === 'TseVodRecent') window.__sondes.push(o.variables.login);
      }
      return vrai(url, opt);
    };
  });
  await attendre(page, () =>
    window.tse.panneau.rapport().reseau.chapitres.reprise.adoptees >= 3, 10_000);
  await wait(page, 400);      // laisse une sonde de trop le temps de partir
  const vu = await page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    return { sondes: window.__sondes,
             surLeThon: window.__sondes.filter(l => l === 'thonneur').length,
             subathons: r.subathons?.detectes,
             trouvees: r.reseau.chapitres.reprise.trouvees,
             adoptees: r.reseau.chapitres.reprise.adoptees };
  });
  /* LA PRÉMISSE, EN DEUX MOITIÉS. Le subathon doit être RECONNU — sans quoi
     on mesurerait une chaîne ordinaire — et les trois autres doivent être
     sondées, sans quoi « zéro sonde sur le thon » serait vrai pour la
     mauvaise raison. */
  ok('le subathon est reconnu, et les chaînes ordinaires sont bien sondées',
     vu.subathons === 1 && vu.sondes.length >= 3
     && ['rev0', 'rev1', 'rev2'].every(l => vu.sondes.includes(l)),
     JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la garde retirée —
     « surLeThon 1 », et « trouvees 4 · adoptees 3 » : l'écart d'une unité des
     deux rapports de terrain, reproduit à l'identique. */
  ok('…mais pas une seule sonde n\'est partie sur le subathon',
     vu.surLeThon === 0 && vu.trouvees === vu.adoptees, JSON.stringify(vu));
  await page.close();
});
