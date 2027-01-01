// Une carte de la barre : le pseudo, la catégorie, la durée, les pastilles
// — stream frais, subathon —, la carte sponsorisée.
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, RACINE } from '../support/banc.mjs';
import { fresh, hoverLogin, pageVariante } from '../support/pages.mjs';

scenario('85. La carte sans catégorie — le pseudo se recentre', async () => {
  /* TOUTES LES CHAÎNES N'ANNONCENT PAS DE CATÉGORIE. La rangée garde alors la
     hauteur que lui donne sa colonne de droite — spectateurs au-dessus, durée
     en dessous — pendant que la gauche n'a plus qu'une ligne, calée en haut.
     Le pseudo flotte au-dessus d'un vide.

     DEUX ASSERTIONS DE NATURES DIFFÉRENTES, ET IL FAUT LES DEUX. Le MARQUEUR
     est éprouvé sans rien supposer de Twitch : il vient de la réponse de
     TseChannels, qui fait autorité là où le DOM peut être en retard. La
     GÉOMÉTRIE, elle, ne peut se mesurer que dans une rangée mise en page — et
     ce harnais n'a pas la feuille de style de Twitch. Il en porte donc une
     modélisation, décrite en tête de page.html, et l'assertion qui s'en sert
     ne prouve que ceci : notre règle centre bien ce qu'elle vise. */
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      avecjeu: { id: 'a1', createdAt: h, viewers: 1000, game: 'Just Chatting', tags: [] },
      sansjeu: { id: 'a2', createdAt: h, viewers: 900,  game: null,            tags: [] },
    };
    window.__addCard('avecjeu', 'Just Chatting', '1 k');
    // Catégorie absente : Twitch n'écrit alors AUCUN <p>, il n'en écrit pas un
    // vide. Le harnais fait pareil (cf. __addCard).
    window.__addCard('sansjeu', '', '900');
  });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 2, 9000);
  await attendre(page, () => !!document.querySelector('[data-tse-nocat="true"]'), 9000);

  const etat = await page.evaluate(() => {
    const carte = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === l);
    const lire = (l) => {
      const c = carte(l);
      const meta = c.querySelector('[data-a-target="side-nav-card-metadata"]');
      const rangee = c.querySelector('.metacell');
      const m = meta.getBoundingClientRect(), r = rangee.getBoundingClientRect();
      const p = meta.querySelector('p').getBoundingClientRect();
      return {
        nocat: c.dataset.tseNocat || null,
        justify: getComputedStyle(meta).justifyContent,
        // Écart entre le centre du PSEUDO et le centre de la rangée.
        ecart: Math.round((p.top + p.height / 2) - (r.top + r.height / 2)),
        hauteurRangee: Math.round(r.height),
        hauteurMeta: Math.round(m.height),
        // Les deux marges de la boîte dans sa rangée. Égales, la boîte est
        // centrée — que sa hauteur soit celle de la rangée ou celle de son
        // contenu. C'est la propriété qu'on veut, et elle ne dit rien du
        // MOYEN employé pour l'obtenir.
        margeHaut: Math.round(m.top - r.top),
        margeBas: Math.round(r.bottom - m.bottom),
      };
    };
    return { avec: lire('avecjeu'), sans: lire('sansjeu') };
  });

  ok('la carte sans catégorie est marquée, celle qui en a une ne l\'est pas',
     etat.sans.nocat === 'true' && etat.avec.nocat === null, JSON.stringify(etat));
  ok('…et le marqueur vient de la réponse de l\'API, pas d\'un <p> vide',
     await page.evaluate(() => {
       const c = [...document.querySelectorAll('.side-nav-card')]
         .find(x => x.dataset.tseLogin === 'sansjeu');
       return c.querySelectorAll('[data-a-target="side-nav-card-metadata"] p').length;
     }) === 1, 'la carte porte un second <p>, le décor ne modélise pas le bon cas');
  /* ── CE QUE CETTE ASSERTION DISAIT, ET POURQUOI ELLE A CHANGÉ ────────────
     Elle exigeait que la boîte soit ÉTIRÉE à la hauteur de sa rangée — le
     moyen qu'employait la 3.98, et non le résultat attendu. La 4.3 centre la
     BOÎTE au lieu de l'étirer, parce qu'une rangée qui épingle sa colonne
     rendait l'étirement inopérant sur la vraie page (le pari, et son prix :
     deux versions vertes au banc et sans effet chez l'utilisateur).

     ON VÉRIFIE DONC LA PROPRIÉTÉ, PAS LE MOYEN : la boîte est à égale distance
     du haut et du bas de sa rangée. C'est vrai des deux mises en page — étirée,
     les deux marges valent zéro ; centrée, elles valent la même chose. Une
     assertion qui nomme le moyen interdit d'en changer sans la réécrire, et
     c'est exactement ce qui vient d'arriver. */
  ok('la metadata sans catégorie est à égale distance du haut et du bas de sa rangée',
     etat.sans.hauteurRangee > 0
     && Math.abs(etat.sans.margeHaut - etat.sans.margeBas) <= 1,
     JSON.stringify(etat.sans));
  ok('…et le pseudo y est CENTRÉ, à un pixel près',
     Math.abs(etat.sans.ecart) <= 1, JSON.stringify(etat.sans));
  /* La carte qui a une catégorie ne doit RIEN changer : c'est ce qui prouve
     que la règle vise le bon sous-ensemble et non toutes les cartes. */
  ok('la carte AVEC catégorie garde son pseudo en haut',
     etat.avec.ecart < -1 && etat.avec.justify !== 'center', JSON.stringify(etat.avec));
  await page.close();
});

scenario('91. Le subathon — le reconnaître au titre, le dire sur la carte', async () => {
  /* DEUX MOITIÉS, ET ELLES NE SE PROUVENT PAS DE LA MÊME FAÇON. La RÈGLE est
     une fonction pure : on l'extrait de la source et on la nourrit de titres
     réels, ce qui permet d'en couvrir trente d'un coup. La CARTE, elle, ne se
     juge que dans un navigateur, à travers le vrai relevé — c'est là que se
     tiennent les défauts qu'une fonction pure ne peut pas avoir : la pose qui
     empile, la marque qui ne se défait pas, l'espace laissé derrière.

     POURQUOI CE SCÉNARIO EXISTE À CE POINT DE DÉTAIL. Cette détection ne
     tourne que sur ce que Twitch écrit dans le titre, et je n'ai aucun moyen
     de l'exécuter contre le vrai Twitch. Le banc est donc la SEULE preuve, et
     il doit valoir pour les langues où l'on diffuse — le numéro de jour ne
     s'écrit pas au même endroit en japonais qu'en anglais. */

  // ── LA RÈGLE, EXTRAITE DE LA SOURCE ET JOUÉE TELLE QUELLE ────────────────
  /* On n'en recopie pas une deuxième version : deux rédactions de la même
     expression finissent toujours par diverger d'un caractère, et c'est
     l'originale qu'il faut mettre en cause. */
  const srcTse = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const debRegle = srcTse.indexOf('  const RE_SUBATHON_NOM');
  const finRegle = srcTse.indexOf('  const TSE_CHANNELS_QUERY');
  const ctxRegle = createContext({});
  runInContext(srcTse.slice(debRegle, finRegle)
    + '\nglobalThis.__detecter = detecterSubathon;', ctxRegle);
  const detecter = ctxRegle.__detecter;
  ok('la règle s\'extrait de la source, et c\'est bien une fonction',
     debRegle > 0 && finRegle > debRegle && typeof detecter === 'function');

  /* « voie:jour » en une chaîne : le verdict ET la règle qui l'a rendu. Sans
     la voie, un cas passant par la mauvaise règle passerait inaperçu — et
     c'est exactement ce que le rapport de diagnostic aura à dire. */
  const dit = (t, tags = []) => {
    const r = detecter(t, tags);
    return r === null ? 'NON' : r.voie + ':' + r.jour;
  };
  const juger = (cas) => cas
    .filter(([t, tags, attendu]) => dit(t, tags) !== attendu)
    .map(([t, tags, attendu]) => `${JSON.stringify(t)}${tags.length ? ' ' + JSON.stringify(tags) : ''}`
      + ` -> ${dit(t, tags)} (attendu ${attendu})`);

  /* (a) LE TITRE NOMME L'ÉVÉNEMENT — il suffit, avec ou sans numéro. Les
     séparateurs sont ceux qu'on lit vraiment : « SUB-A-THON », « SUB A THON »,
     « sub_a_thon ». Et « 24H SUBATHON » est nommé sans être numéroté : la
     carte le marquera sans pastille, ce qui est la vérité. */
  const ecartsA = juger([
    ['SUBATHON DAY 12 | !socials',        [], 'nom:12'],
    ['[SUB-A-THON JOUR 3] on continue !', [], 'nom:3'],
    ['SUB A THON - Tag 7',                [], 'nom:7'],
    ['sub_a_thon Dia 4',                  [], 'nom:4'],
    ['subathon day9',                     [], 'nom:9'],
    ['SUBATHON DAY 9/30',                 [], 'nom:9'],
    ['Subathon',                          [], 'nom:null'],
    ['24H SUBATHON',                      [], 'nom:null'],
  ]);
  ok('le titre qui NOMME un subathon suffit — et son numéro est lu quand il y en a un',
     ecartsA.length === 0, ecartsA.join(' | '));

  /* (b) UN MOT EN « thon » NE SUFFIT PAS : il lui faut le numéro de jour.
     C'est la conjonction qui fait la justesse de la règle, et les deux
     dernières lignes sont là pour la prouver — « Marathon » est un jeu, et
     une soirée dessus n'est pas un événement de plusieurs jours. */
  const ecartsB = juger([
    ['!MOUSEATHON DAY 9 AHHHH 50% TO IMMUNE DEFICIENCY FOUNDATION', [], 'thon:9'],
    ['Kabathon dzien 8',    [], 'thon:8'],
    ['SLEEPATHON dia 2',    [], 'thon:2'],
    ['Marathon - Day 3',    [], 'thon:3'],
    ['Marathon avec les potes', [], 'NON'],
    ['Marathon',            [], 'NON'],
  ]);
  ok('un mot en « thon » ne vaut QUE s\'il est accompagné d\'un numéro de jour',
     ecartsB.length === 0, ecartsB.join(' | '));

  /* (c) LE TAG NE SUFFIT PAS NON PLUS. Twitch propose « Subathon » et
     « SubathonStream » ; on les ramène à leurs lettres avant de comparer,
     donc la casse et la ponctuation ne comptent pas. Les quatre lignes en
     écriture non latine sont le vrai enjeu de cette règle : le titre n'y
     porte aucun mot latin, et sans le tag rien ne le rattraperait. */
  const ecartsC = juger([
    ['Chill stream jour 5',  ['Subathon'],       'tag:5'],
    ['Chill stream Day 5',   ['subathonstream'], 'tag:5'],
    ['Chill stream Day 5',   ['Français', 'Subathon 2026'], 'tag:5'],
    ['サブアソン 9日目', ['Subathon'], 'tag:9'],
    ['第12天 挑战',                  ['subathon'], 'tag:12'],
    ['서브어톰 3일차',       ['SubathonStream'], 'tag:3'],
    ['Стрим день 21', ['Subathon'], 'tag:21'],
    ['Chill stream',         ['Subathon'],       'NON'],
    ['Chill stream Day 5',   ['Français', 'FPS'], 'NON'],
  ]);
  ok('le tag ne vaut QUE s\'il est accompagné d\'un numéro de jour, en toute écriture',
     ecartsC.length === 0, ecartsC.join(' | '));

  /* (d) CE QUI NE DOIT RIEN DÉCLENCHER. « Decathlon » et « Triathlon » se
     terminent en « hlon » et non en « thon » — la règle les laisse passer
     d'elle-même. Le mot NU « thon » est le poisson : deux lettres sont exigées
     devant lui, et « du thon jour 4 » ne décore rien.

     LA DERNIÈRE LIGNE EST UN FAUX POSITIF CONNU, ET IL EST ICI POUR ÊTRE VU.
     « Python » est un mot en « thon » : une série de code numérotée par jours
     sera prise pour un subathon. Le resserrer à « athon » le supprimerait au
     prix des noms fabriqués en « -thon » sans « a », que la règle demandée
     couvre expressément. On le nomme plutôt que de le taire — et si un jour
     il faut trancher autrement, cette ligne dira ce qu'on perd. */
  const ecartsD = juger([
    ['GTA RP tranquille',           [], 'NON'],
    ['Je mange du thon jour 4',     [], 'NON'],
    ['Decathlon sponsor day 2',     [], 'NON'],
    ['Triathlon day 2',             [], 'NON'],
    ['DAY 1 OF ASKING for a follow', [], 'NON'],
    [null,                          [], 'NON'],
    ['',                            ['Subathon'], 'NON'],
    ['Python - Day 3',              [], 'thon:3'],
  ]);
  ok('rien d\'autre ne déclenche — et le seul faux positif connu est nommé, pas tu',
     ecartsD.length === 0, ecartsD.join(' | '));

  // ── LA CARTE, DANS LE NAVIGATEUR, À TRAVERS LE VRAI RELEVÉ ───────────────
  /* VINGT-QUATRE CARACTÈRES, ce qui est une longueur de pseudo Twitch
     ordinaire et non un cas tordu : la colonne du nom fait environ 128 px,
     soit une quinzaine de caractères. Il DOIT dépasser, faute de quoi
     l'assertion sur l'abrègement ne prouverait rien. */
  const LONG = 'unpseudovraimenttreslong';
  const page = await fresh();
  /* LE DÉCOR NE CONTRAINT PAS LA LARGEUR, ET TWITCH SI. La colonne du pseudo
     fait environ 128 px dans la vraie sidebar ; la page de banc, elle, laisse
     la carte s'étendre sur toute la fenêtre, si bien qu'aucun pseudo n'y est
     jamais trop long et que la règle qu'on veut éprouver ne joue pas — mesuré :
     la pastille à 1062 px du bord, le nom jamais abrégé. On repose donc la
     contrainte réelle, et sur elle seule : c'est la seule chose qui manque au
     décor pour que le cas existe. */
  await page.addStyleTag({ content:
    '[data-a-target="side-nav-card-metadata"] { max-width: 128px; }' });
  /* ── LE TÉMOIN POSÉ SUR LE NŒUD DE TEXTE DE TWITCH ────────────────────────
     La seule chose qui distingue « déplacer » de « recopier » est l'IDENTITÉ
     du nœud, et une identité ne traverse pas la frontière du banc : elle se
     vérifie dans la page. On marque donc chaque nœud de texte de pseudo au
     moment où la carte paraît, d'une propriété que seul cet objet-là porte ;
     si l'enveloppe contient un nœud sans le témoin, c'est une copie — et
     React, qui écrit dans l'original, écrirait désormais dans un nœud
     détaché : le pseudo cesserait de suivre la chaîne affichée. */
  await page.evaluate((LONG) => {
    /* MÊME `createdAt` POUR « mouse » ET « ordi », ET C'EST LE POINT. La
       durée affichée doit être EXACTEMENT la même de part et d'autre : on la
       compare l'une à l'autre plutôt que de recopier un format, ce qui prouve
       que la pastille s'AJOUTE et ne réécrit rien. */
    const h = new Date(Date.now() - 1865 * 60_000).toISOString();     // 31 h 05
    const court = new Date(Date.now() - 74 * 60_000).toISOString();   //  1 h 14
    window.__fx = {
      mouse: { id:'1', createdAt:h, viewers:8400, game:'Watch Your Plastic Duck',
               tags:[], title:'!MOUSEATHON DAY 9 AHHHH 50% TO IMMUNE DEFICIENCY FOUNDATION' },
      nomme: { id:'2', createdAt:court, viewers:2100, game:'Just Chatting',
               tags:[], title:'24H SUBATHON' },
      partag:{ id:'3', createdAt:court, viewers:900,  game:'Just Chatting',
               tags:['Français', 'Subathon'], title:'Chill stream jour 5' },
      ordi:  { id:'4', createdAt:h, viewers:7800, game:'Just Chatting',
               tags:[], title:'GTA RP tranquille' },
      /* LE CAS LE PLUS LARGE QUE LA COLONNE AIT À PORTER, et il n'est pas
         théorique : un subathon de quatre mois affiche « J120 » devant une
         durée à trois chiffres. La colonne de droite prend sa largeur du
         NOMBRE DE SPECTATEURS, ici volontairement court ; le compteur y
         déborde donc franchement, et c'est la seule façon d'éprouver la règle
         qui l'empêche de se couper en deux. Avec « 8,4 k » au-dessus, la
         colonne était assez large pour que le défaut ne paraisse pas — le
         mutant qui retirait la règle a d'abord SURVÉCU, faute de ce décor. */
      [LONG]: { id:'5', createdAt:new Date(Date.now() - 10120 * 60_000).toISOString(),
               viewers:900, game:'Just Chatting', tags:[], title:'SUBATHON DAY 120' },
    };
    window.__addCard('mouse',  'Watch Your Plastic Duck', '8,4 k');
    window.__addCard('nomme',  'Just Chatting', '2,1 k');
    window.__addCard('partag', 'Just Chatting', '900');
    window.__addCard('ordi',   'Just Chatting', '7,8 k');
    window.__addCard(LONG,     'Just Chatting', '900');
    /* LA SESSION GUEST STAR SE POSE AVEC LE DÉCOR, ET NON PLUS TARD. Elle se
       relève par LOTS, au rythme des relevés : posée après le premier, le lot
       a déjà retenu « aucune session » et le badge ne paraît jamais. Elle sert
       tout en bas du scénario, où l'on vérifie que le pseudo de la chaîne en
       subathon reste « mouse » dans la phrase d'un badge. */
    window.__gs = { '4': { hostId: '4', hostLogin: 'ordi',
                           guests: [{ id: '1', login: 'mouse', combined: 9000 }] } };
    /* MARQUÉ ICI, ET PAS PLUS TARD. La décoration est asynchrone : au moment
       où ce bloc se termine, les <p> portent encore le nœud de texte que
       Twitch y a mis, et lui seul. Marquer après coup marquerait une copie
       éventuelle, ce qui ne prouverait rien. */
    for (const p of document.querySelectorAll('p[data-a-target="side-nav-title"]')) {
      for (const n of p.childNodes) if (n.nodeType === 3) n.__tseTemoin = true;
    }
  }, LONG);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 5);

  const lire = () => page.evaluate(() => {
    const out = {};
    for (const c of document.querySelectorAll('.side-nav-card')) {
      const up = c.querySelector('.tse-uptime');
      const t  = c.querySelector('p[data-a-target="side-nav-title"]');
      const pu = t && t.querySelector(':scope > .tse-subathon-jour');
      const nm = t && t.querySelector(':scope > .tse-subathon-nom');
      out[c.dataset.tseLogin] = {
        marquee:  c.dataset.tseSubathon === 'true',
        jour:     c.dataset.tseSubathonDay ?? null,
        /* AUCUN NŒUD N'EST INJECTÉ DANS LA CARTE. L'anneau qui s'y posait a
           été retiré ; ce compteur reste pour l'attester, parce qu'un signal
           supprimé qu'on cesse de mesurer revient tôt ou tard. */
        ajouts:   c.querySelectorAll(':scope > :not(a)').length,
        pastille: pu ? pu.textContent : null,
        /* LE PSEUDO TEL QUE LE RESTE DU CODE LE LIRA. Sur une carte de
           subathon le <p> porte aussi la pastille : son `textContent` vaut
           « SardocheJ9 », qui n'est le pseudo de personne. */
        titreTexte: t ? t.textContent : null,
        nomEnveloppe: nm ? nm.textContent : null,
        /* LE COMPTEUR D'ANCIENNETÉ, qui ne doit plus rien porter du tout —
           ni pastille, ni couleur à part, ni second nœud. */
        texte:    up ? up.textContent : null,
        noeuds:   up ? up.childNodes.length : 0,
        couleurDuree: up ? getComputedStyle(up).color : null,
        graisseDuree: up ? getComputedStyle(up).fontWeight : null,
        /* LES MESURES DE LA PASTILLE, prises sur le rendu et non déduites.
           La ligne de référence est celle du PSEUDO, contre lequel elle se
           pose désormais. */
        hauteurTitre: t ? +t.getBoundingClientRect().height.toFixed(2) : 0,
        corpsPastille: pu ? getComputedStyle(pu).fontSize : null,
        fondPastille:  pu ? getComputedStyle(pu).backgroundColor : null,
        bordPastille:  pu ? getComputedStyle(pu).borderTopWidth : null,
        /* CENTRÉE SUR LE NOM : on compare les MILIEUX des deux boîtes, seule
           mesure qui vaille pour un alignement demandé « au centre ». */
        ecartCentre: (pu && nm) ? +(
          (pu.getBoundingClientRect().top + pu.getBoundingClientRect().bottom) / 2
          - (nm.getBoundingClientRect().top + nm.getBoundingClientRect().bottom) / 2
        ).toFixed(2) : null,
        /* LA PASTILLE DÉBORDE-T-ELLE DU <p> ? C'est ce qui arrive sur un
           pseudo long si le nom refuse de rétrécir. */
        debordPastille: (pu && t) ? Math.round(
          pu.getBoundingClientRect().right - t.getBoundingClientRect().right) : null,
        nomAbrege: nm ? nm.scrollWidth > nm.clientWidth : null,
        /* LE MÉCANISME DE L'ELLIPSE, à défaut de son effet : le caractère « … »
           n'existe que dans les pixels, il n'ajoute aucun nœud et ne change
           aucun rectangle. On contrôle donc que les deux propriétés sont bien
           calculées sur l'enveloppe. Plus faible qu'un contrôle d'effet, et
           c'est dit — mais sans elles le nom serait coupé net par-dessus la
           pastille au lieu d'être abrégé devant elle. */
        coupeNom: nm ? getComputedStyle(nm).overflow + '/' + getComputedStyle(nm).textOverflow
                     : null,
        /* Le nœud de Twitch a-t-il SURVÉCU à l'enveloppement, ou a-t-il été
           recopié ? Le témoin ne voyage pas : une copie ne l'a pas. */
        noeudDorigine: nm ? [...nm.childNodes].some(n => n.nodeType === 3 && n.__tseTemoin)
                          : (t ? [...t.childNodes].some(n => n.nodeType === 3 && n.__tseTemoin)
                               : null),
        toutLeTexte: c.textContent,
      };
    }
    return out;
  });
  const v = await lire();

  ok('la carte d\'un subathon porte la pastille de son jour, contre le pseudo',
     v.mouse.marquee && v.mouse.pastille === 'J9' && v.mouse.jour === '9'
     && v.mouse.ajouts === 0 && v.mouse.nomEnveloppe === 'mouse',
     JSON.stringify(v.mouse));
  /* LA DURÉE EST LE RENSEIGNEMENT PRINCIPAL DE CETTE LIGNE, et la pastille ne
     doit pas l'abîmer. La comparaison est faite avec une carte ORDINAIRE de
     même ancienneté : si `ecrireUptime` écrasait le contenu au lieu de viser
     le nœud texte, les deux ne se ressembleraient plus. */
  /* ── LE COMPTEUR D'ANCIENNETÉ REDEVIENT CELUI DE TOUT LE MONDE ───────────
     Il a porté la pastille, puis une chaleur en braise, et les deux ont été
     retirés : un chiffre qu'on lit pour lui-même n'a pas à être repeint, et
     deux cartes voisines dont l'une est teinte ne se comparent plus. On exige
     donc l'identité STRICTE avec une carte ordinaire de même ancienneté —
     texte, nombre de nœuds, couleur et graisse. Quatre autres scénarios lisent
     ce texte : c'est l'invariant le plus chargé de la carte. */
  ok('…et le compteur d\'ancienneté est EXACTEMENT celui d\'une carte ordinaire',
     /^\d+h\d+$/.test(v.ordi.texte) && v.mouse.texte === v.ordi.texte
     && v.mouse.noeuds === 1
     && v.mouse.couleurDuree === v.ordi.couleurDuree
     && v.mouse.graisseDuree === v.ordi.graisseDuree,
     JSON.stringify({ subathon: v.mouse.texte, ordinaire: v.ordi.texte,
                      couleur: v.mouse.couleurDuree, ordCouleur: v.ordi.couleurDuree,
                      graisse: v.mouse.graisseDuree, noeuds: v.mouse.noeuds }));
  /* LE PSEUDO RESTE LISIBLE PAR LE RESTE DU CODE. Le <p> porte maintenant deux
     enfants, et son `textContent` vaut « mouseJ9 » : c'est l'enveloppe qu'il
     faut lire, et `displayNameFor` le fait — sans quoi l'aperçu titrerait une
     chaîne qui n'existe pas. */
  ok('…le pseudo se lit dans son enveloppe, et non collé au numéro de jour',
     v.mouse.titreTexte === 'mouseJ9' && v.mouse.nomEnveloppe === 'mouse',
     JSON.stringify({ p: v.mouse.titreTexte, nom: v.mouse.nomEnveloppe }));
  /* ENVELOPPER, C'EST DÉPLACER — JAMAIS RECOPIER. React tient une référence
     sur CE nœud de texte pour y écrire le pseudo. Le recopier dans un élément
     neuf et jeter l'original le ferait écrire dans un nœud détaché de la page,
     et le nom cesserait de suivre la chaîne que la carte affiche — un défaut
     qui ne se voit qu'après un recyclage de carte, c'est-à-dire jamais pendant
     qu'on l'écrit. Le témoin le dit tout de suite. */
  ok('…et l\'enveloppe DÉPLACE le nœud de Twitch, elle ne le recopie pas',
     v.mouse.noeudDorigine === true && v.ordi.noeudDorigine === true,
     JSON.stringify({ subathon: v.mouse.noeudDorigine, ordinaire: v.ordi.noeudDorigine }));
  /* ── LA PASTILLE SE MESURE, ELLE NE SE REGARDE PAS ────────────────────────
     Trois grandeurs, et chacune répond à une demande précise.

     LE CORPS. « À la même taille que le temps de stream » : les deux valeurs
     calculées doivent être ÉGALES, et non voisines. La feuille l'obtient par
     « font-size: inherit », si bien qu'elles ne peuvent plus diverger — mais
     c'est une propriété du rendu qu'on vérifie ici, pas une déclaration.

     LA HAUTEUR DE LIGNE. Une pastille bordée est plus haute que le texte nu ;
     si elle dépasse la ligne, la carte grandit et la colonne entière se
     décale d'un pixel — un défaut qui ne se voit que sur quinze cartes à la
     fois, c'est-à-dire jamais pendant qu'on l'écrit. On exige donc l'égalité
     STRICTE avec la ligne d'une carte ordinaire de même contenu.

     LE FOND. « Le fond de l'élément est la couleur de fond standard de la
     carte » : pas une couleur choisie qui lui ressemble — AUCUNE couleur, de
     sorte que la carte se voie au travers quel que soit son état (survol,
     abonné, sélection). Ce qui se mesure est donc une transparence totale. */
  ok('…au corps demandé, centrée sur le nom, sans grandir la rangée du pseudo',
     v.mouse.corpsPastille === '10px' && v.mouse.ecartCentre === 0
     && v.mouse.hauteurTitre === v.ordi.hauteurTitre,
     JSON.stringify({ corps: v.mouse.corpsPastille, ecartCentre: v.mouse.ecartCentre,
                      titre: v.mouse.hauteurTitre, ordinaire: v.ordi.hauteurTitre }));
  ok('…creuse et non pleine : un contour, et le fond de la carte au travers',
     v.mouse.fondPastille === 'rgba(0, 0, 0, 0)' && v.mouse.bordPastille === '1px',
     JSON.stringify({ fond: v.mouse.fondPastille, bord: v.mouse.bordPastille }));
  /* LE CAS QUI FAIT DÉBORDER LA COLONNE. « J120 » devant une durée à trois
     chiffres est plus large que la place que le nombre de spectateurs laisse ;
     sans règle, le compteur passe à la ligne et la carte double de hauteur —
     ce qui décale toute la colonne, et ne se voit qu'à quinze cartes. On exige
     donc que MÊME CELLE-LÀ tienne sur une ligne, à la hauteur d'une carte
     ordinaire. */
  /* ── LE PSEUDO LONG, ET CE QUI CÈDE ──────────────────────────────────────
     Le <p> du titre porte l'ellipse de Twitch. Tant que le pseudo y était un
     nœud de texte NU, il devenait sous flex un élément anonyme — et un élément
     anonyme ne peut pas recevoir « min-width: 0 », donc refuse de rétrécir :
     c'est la PASTILLE qui sortait de la boîte, mesurée à 98 px hors cadre, et
     disparaissait. Enveloppé, le nom s'abrège et la pastille reste entière.

     C'EST LE BON ARBITRAGE, et il n'est pas arbitraire : « J9 » abrégé ne veut
     plus rien dire, « UnPseudoTresLong… » se lit encore. On exige donc les
     deux à la fois — pastille dans le cadre, ET nom effectivement abrégé,
     faute de quoi le décor serait trop court pour prouver quoi que ce soit. */
  ok('…et un pseudo trop long abrège LE NOM, jamais la pastille',
     v[LONG].pastille === 'J120' && v[LONG].debordPastille <= 0
     && v[LONG].nomAbrege === true && v[LONG].coupeNom === 'hidden/ellipsis'
     && v[LONG].hauteurTitre === v.ordi.hauteurTitre,
     JSON.stringify({ debord: v[LONG].debordPastille, abrege: v[LONG].nomAbrege,
                      coupe: v[LONG].coupeNom,
                      titre: v[LONG].hauteurTitre, ordinaire: v.ordi.hauteurTitre }));
  /* UN SUBATHON PEUT NE PAS SE COMPTER. « 24H SUBATHON » nomme l'événement
     sans en numéroter le jour : la carte le marque et n'affiche pas de
     pastille. On ne montre pas un nombre qu'on n'a pas — et surtout on ne
     retombe pas sur « J1 » par défaut, ce qui serait une invention. */
  ok('un subathon NOMMÉ mais non numéroté garde sa chaleur et n\'invente pas de pastille',
     v.nomme.marquee && v.nomme.pastille === null
     && v.nomme.jour === null && v.nomme.noeuds === 1,
     JSON.stringify(v.nomme));
  ok('le tag « Subathon » décore la carte dès que le titre porte un numéro',
     v.partag.marquee && v.partag.pastille === 'J5' && v.partag.jour === '5',
     JSON.stringify(v.partag));
  /* LA CARTE ORDINAIRE EST LE VRAI RISQUE DE CE CHANTIER : c'est elle qu'il y
     a des milliers de fois, et c'est son compteur que quatre autres scénarios
     lisent. Un seul nœud, aucun attribut, aucun anneau. */
  ok('la carte ordinaire ne change pas d\'un caractère : un seul nœud, aucune marque',
     !v.ordi.marquee && v.ordi.ajouts === 0 && v.ordi.noeuds === 1
     && v.ordi.pastille === null,
     JSON.stringify(v.ordi));
  /* LE TITRE EST LU, JAMAIS ÉCRIT. Il n'entre dans l'extension que pour y
     chercher un motif, et seul un NOMBRE en ressort. Cette assertion est la
     seule qui le vérifie, et elle vaut d'être là : c'est du texte d'un tiers. */
  ok('rien du titre ne traverse jusqu\'à la carte — seul un nombre en ressort',
     !v.mouse.toutLeTexte.includes('MOUSEATHON')
     && !v.mouse.toutLeTexte.includes('IMMUNE')
     && !v.partag.toutLeTexte.includes('Chill'),
     JSON.stringify([v.mouse.toutLeTexte, v.partag.toutLeTexte]));

  /* LE RAPPORT EST LE SEUL ŒIL QU'ON AURA SUR LE VRAI TWITCH. `detectes` vient
     du cache, `marquees` du DOM : leur écart désignerait laquelle des deux
     moitiés est en panne. Et `voies` dit quelle règle porte les cas — ici les
     trois, une chacune, ce qui prouve que les trois chemins sont vivants. */
  const rap = await page.evaluate(() => window.tse.panneau.rapport().subathons);
  ok('le rapport compte ce que le DOM montre, et NOMME la règle qui a tranché',
     rap.detectes === 4 && rap.marquees === 4 && rap.sansJour === 1
     && rap.voies.nom === 2 && rap.voies.thon === 1 && rap.voies.tag === 1,
     JSON.stringify(rap));

  /* IDEMPOTENCE. La pose est rejouée à CHAQUE relevé — toutes les trente
     secondes en production, plusieurs fois par seconde ici. Une pose qui
     ajoute au lieu de converger empilerait un anneau par relevé, et le défaut
     ne se verrait qu'au bout de quelques minutes d'utilisation réelle. */
  await wait(page, 2500);
  const encore = await lire();
  ok('rejouée à chaque relevé, la marque n\'empile rien',
     encore.mouse.ajouts === 0 && encore.mouse.pastille === 'J9'
     && encore.mouse.nomEnveloppe === 'mouse'
     && encore.mouse.titreTexte === 'mouseJ9'
     && encore.mouse.texte === encore.ordi.texte,
     JSON.stringify(encore.mouse));
  /* ET LA DURÉE NE SE RETEINT PAS EN CHEMIN. Le premier relevé passe par
     `renderUptime`, les suivants par `refreshUptime` : une couleur reposée
     dans le second seulement ne se verrait pas sur un contrôle fait à
     l'ouverture. On revérifie donc APRÈS plusieurs relevés — c'est là qu'un
     mutant a survécu à la première rédaction. */
  ok('…et la durée n\'a pas repris de couleur à part en cours de route',
     encore.mouse.couleurDuree === encore.ordi.couleurDuree
     && encore.mouse.graisseDuree === encore.ordi.graisseDuree,
     JSON.stringify({ subathon: encore.mouse.couleurDuree,
                      ordinaire: encore.ordi.couleurDuree,
                      graisse: encore.mouse.graisseDuree }));

  /* ── LE PSEUDO TEL QUE LE RESTE DE L'EXTENSION LE LIT ────────────────────
     `displayNameFor` résout un login en pseudo affichable, et il le lit dans le
     <p> du titre — celui-là même qui porte maintenant la pastille. Lu en bloc,
     il rendrait « mouseJ9 », un pseudo qui n'est celui de personne, et ce nom-là
     part dans les badges de l'aperçu et dans les phrases de co-stream.

     C'EST LE SEUL ENDROIT OÙ LA CORRUPTION SE VERRAIT, et aucune autre
     assertion ne l'atteignait : le mutant qui relisait le <p> entier a survécu
     à tout le reste du scénario. On monte donc un Guest Star qui NOMME la
     chaîne de subathon depuis la carte d'une autre, et l'on lit le nom en gras
     du badge — exactement ce qu'un utilisateur verrait.

     ET CE CONTRÔLE SE PLACE AVANT CELUI QUI DÉFAIT LA MARQUE. Écrit après, il
     interrogeait une carte dont la pastille venait d'être retirée : le <p> y
     était redevenu un simple « mouse », et le mutant passait encore. Une
     assertion posée au mauvais moment du scénario ne prouve rien de plus
     qu'une assertion absente. */
  /* ── LEQUEL DES DEUX BADGES, ET POURQUOI ÇA NE CHANGE RIEN ICI ─────────
     CE CONTRÔLE LISAIT LE BADGE VIOLET, et la 4.16.0 l'a fait changer de
     place : le violet ne nomme plus que les membres ABSENTS de la barre, et
     « mouse » y a une carte — son nom part donc désormais dans le bleu. Le
     banc l'a dit en une ligne : « Co-stream avec mouse », le bon pseudo dans
     l'autre badge.

     LE SUJET DE CETTE ASSERTION N'EST NI L'UN NI L'AUTRE : c'est que
     `displayNameFor` lise le pseudo dans SON ENVELOPPE et non le <p> entier,
     qui rendrait « mouseJ9 ». On interroge donc le badge qui NOMME, quel
     qu'il soit — la règle de partage des deux badges a son propre scénario
     (150), et la mêler à celui-ci reviendrait à éprouver deux choses avec une
     assertion qui n'en dirait plus clairement aucune. */
  const BADGES_NOMMANTS = '.tse-preview__badge--squad, .tse-preview__badge--costream';
  await hoverLogin(page, 'ordi');
  await attendre(page, (sel) => !!document.querySelector(sel), 6000, BADGES_NOMMANTS);
  const nomBadge = await page.evaluate((sel) => {
    const b = document.querySelector(sel);
    return b ? { gras: b.querySelector('strong')?.textContent ?? null,
                 texte: b.textContent.trim() }
             : { gras: null, texte: null,
                 badgesVus: [...document.querySelectorAll('.tse-preview__badge')]
                   .map(x => x.className + ' :: ' + x.textContent.trim()).join(' | '),
                 apercu: !!document.querySelector('.tse-preview[data-tse-visible="true"]') };
  }, BADGES_NOMMANTS);
  ok('le pseudo d\'une chaîne en subathon reste « mouse » partout ailleurs',
     nomBadge.gras === 'mouse' && !nomBadge.texte.includes('J9'),
     JSON.stringify(nomBadge));
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find(x => x.dataset.tseLogin === 'ordi');
    c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
  });
  await attendre(page,
    () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);

  /* ET ELLE SE DÉFAIT. Un streamer retire « subathon » de son titre au milieu
     de sa diffusion ; React réutilise aussi la même carte d'une chaîne à
     l'autre. Une marque qui ne sait que se poser resterait sur une carte qui
     ne la mérite plus — et l'anneau, lui, se verrait. */
  await page.evaluate(() => { window.__fx.mouse.title = 'GTA RP tranquille'; });
  /* L'ATTENTE NE PORTE QUE SUR L'ATTRIBUT, et c'est délibéré : une attente
     fondée sur l'anneau la rendrait solidaire de la façon dont l'anneau est
     écrit, et une mutation SANS RAPPORT — retirer son `aria-hidden` — la
     ferait rendre la main tout de suite, sur un DOM qui n'a pas encore
     bougé. Les assertions qui suivent liraient alors un état intermédiaire
     et échoueraient pour la mauvaise raison. La mutation l'a montré. */
  await attendre(page, () => ![...document.querySelectorAll('.side-nav-card')]
    .find(c => c.dataset.tseLogin === 'mouse')?.dataset.tseSubathon, 6000);
  const apres = await lire();
  ok('le titre cesse de le dire : la pastille et l\'attribut partent ensemble',
     !apres.mouse.marquee && apres.mouse.pastille === null
     && apres.mouse.jour === null && apres.mouse.ajouts === 0,
     JSON.stringify(apres.mouse));
  /* LE DÉFAUT QUE CETTE LIGNE A TROUVÉ. L'espace qui séparait la pastille de
     la durée vit dans le nœud texte, pas dans la pastille : la retirer seule
     laissait « ␣31h05 » sur la carte jusqu'au relevé suivant. Comparer au
     texte d'une carte ordinaire le dit immédiatement ; un `includes` ne
     l'aurait pas vu. */
  /* LE <p> REND SON NŒUD DE TEXTE À SA PLACE, sans enveloppe et sans copie.
     C'est là que React écrit le pseudo : une enveloppe oubliée, ou un nœud
     recopié, et le nom cesserait de suivre la chaîne que la carte affiche. */
  ok('…et le <p> du pseudo retrouve EXACTEMENT la forme de toutes les autres cartes',
     apres.mouse.nomEnveloppe === null && apres.mouse.titreTexte === 'mouse'
     && apres.mouse.hauteurTitre === apres.ordi.hauteurTitre
     && apres.mouse.noeuds === 1 && apres.mouse.texte === apres.ordi.texte,
     JSON.stringify({ titre: apres.mouse.titreTexte, enveloppe: apres.mouse.nomEnveloppe,
                      duree: apres.mouse.texte }));
  const rapApres = await page.evaluate(() => window.tse.panneau.rapport().subathons);
  ok('…et le rapport le compte en moins, des deux côtés',
     rapApres.detectes === 3 && rapApres.marquees === 3 && rapApres.voies.thon === 0,
     JSON.stringify(rapApres));
  await page.close();
});

scenario('99. Le co-streamer sans catégorie — centrer une boîte qui n\'est pas vide', async () => {
  /* ── LE SIGNALEMENT ───────────────────────────────────────────────────────
     « Dans un co-stream, si l'un des streamers n'a pas mis de catégorie, il
     n'est pas centré verticalement. » La règle de la 3.98 existe pourtant, et
     le scénario 85 la tient : elle étire la boîte des métadonnées sur la
     hauteur de la rangée, puis centre son contenu.

     CE QU'ELLE SUPPOSAIT SANS LE DIRE : que le pseudo soit SEUL dans la boîte.
     C'est vrai d'une carte ordinaire. Ça ne l'est pas d'une carte de
     co-stream : Twitch y pose un mini-avatar DANS le bloc metadata — celui
     dont l'alt nomme l'hôte, et dont getCostreamInfo tire ce login. La boîte
     fait alors deux lignes même sans catégorie ; la centrer ne déplace rien.

     CE QUE CE SCÉNARIO TIENT, et pourquoi il en faut cinq assertions : la
     géométrie du cas signalé ; le fait que la règle ne DÉBORDE pas sur la
     carte de co-stream qui a une catégorie ; le fait qu'un masquage n'est pas
     une perte — l'hôte reste lisible dans le DOM, donc l'aperçu le dira ; et
     le garde-fou, qui est la seule assertion à parler d'un Twitch futur. */
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      duoavec:  { id: 'c1', createdAt: h, viewers: 900, game: 'Just Chatting', tags: [] },
      duosans:  { id: 'c2', createdAt: h, viewers: 800, game: null,            tags: [] },
      solosans: { id: 'c3', createdAt: h, viewers: 700, game: null,            tags: [] },
      figee:    { id: 'c5', createdAt: h, viewers: 650, game: null,            tags: [] },
      nohook:   { id: 'c4', createdAt: h, viewers: 600, game: null,            tags: [] },
      /* UN SUBATHON SANS CATÉGORIE. Les deux conditions se rencontrent
         rarement, et c'est précisément pour cela qu'un audit était nécessaire :
         la règle qui vide la metadata d'une carte sans catégorie masquait tout
         ce qui n'est pas le <p> du pseudo — or la pastille du jour ET
         l'enveloppe du nom vivent DEDANS. La carte perdait son nom. */
      subsanscat: { id: 'c6', createdAt: h, viewers: 550, game: null, tags: [],
                    title: 'SUBATHON JOUR 3 — on continue' },
      /* ET UN SUBATHON DONT LE PSEUDO N'A PAS SON CROCHET, comme les cartes
         « En live avec » que Twitch rend autrement. Signalement : jour 14 dans
         l'aperçu, aucune pastille sur la carte. */
      subsanshook: { id: 'c7', createdAt: h, viewers: 500, game: 'Just Chatting',
                     tags: [], title: 'MOUSEATHON DAY 14' },
    };
    // Trois cartes de CO-STREAM (mini-avatar dans la metadata), une ordinaire.
    window.__costreamHost = { duoavec: 'hote', duosans: 'hote', nohook: 'hote' };
    /* LA RANGÉE ÉPINGLÉE, et c'est le cas qui a coûté deux versions. Une
       correction qui se contente de DEMANDER l'étirement de la colonne perd
       contre une règle de Twitch qui l'épingle en haut : verte au banc,
       sans effet sur la vraie page. Le harnais épingle donc pour de bon. */
    window.__rangeeFigee = ['figee'];
    window.__addCard('duoavec',  'Just Chatting', '900');
    window.__addCard('duosans',  '', '800');
    window.__addCard('solosans', '', '700');
    window.__addCard('figee',    '', '650');
    window.__addCard('nohook',   '', '600');
    window.__addCard('subsanscat', '', '550');
    window.__addCard('subsanshook', 'Just Chatting', '500');
    /* LE GARDE-FOU N'A DE SENS QUE SI ON PEUT LE DÉCLENCHER. La règle épargne
       ce qui porte le hook du pseudo ; si Twitch le retirait, elle n'aurait
       plus rien à épargner et effacerait la carte. On retire donc le hook sur
       UNE carte, et on vérifie qu'elle garde son texte. */
    for (const l of ['nohook', 'subsanshook']) {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.querySelector(`a[href="/${l}"]`))
        .querySelector('p[data-a-target="side-nav-title"]')
        .removeAttribute('data-a-target');
    }
  });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 7, 9000);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-nocat="true"]').length === 5, 9000);

  const etat = await page.evaluate(() => {
    const carte = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector(`a[href="/${l}"]`));
    const lire = (l) => {
      const c = carte(l);
      const rangee = c.querySelector('.metacell');
      // Le pseudo : par le hook quand il existe, par le premier <p> sinon —
      // c'est justement la carte dont on a retiré le hook qu'il faut mesurer.
      const p = c.querySelector('p[data-a-target="side-nav-title"]')
             || c.querySelector('[data-a-target="side-nav-card-metadata"] p');
      const r = rangee.getBoundingClientRect(), pr = p.getBoundingClientRect();
      const mini = c.querySelector('[data-a-target="side-nav-card-metadata"] .tse-mini');
      const cat  = c.querySelector('[data-a-target="side-nav-card-metadata"] p[title]');
      return {
        // Écart entre le centre du PSEUDO et le centre de la rangée.
        ecart: Math.round((pr.top + pr.height / 2) - (r.top + r.height / 2)),
        pseudoVisible: pr.height > 0 && (p.textContent || '').trim() === l,
        miniAffiche: !!mini && getComputedStyle(mini).display !== 'none',
        // L'hôte se lit-il encore dans le DOM, masqué ou non ?
        hote: !!c.querySelector('img[alt^="Co-stream d\'un stream de "]'),
        catAffichee: !!cat && getComputedStyle(cat).display !== 'none'
                     && (cat.textContent || '').trim(),
        hauteurRangee: Math.round(r.height),
      };
    };
    return { duoavec: lire('duoavec'), duosans: lire('duosans'),
             solosans: lire('solosans'), figee: lire('figee'),
             nohook: lire('nohook') };
  });

  /* LE CAS SIGNALÉ. Une carte de co-stream sans catégorie : le mini-avatar
     cesse d'occuper une ligne, et le pseudo se retrouve au milieu. */
  ok('le pseudo d\'un co-streamer sans catégorie est centré, à un pixel près',
     Math.abs(etat.duosans.ecart) <= 1 && etat.duosans.hauteurRangee > 0,
     JSON.stringify(etat.duosans));
  ok('…parce que le mini-avatar du co-stream n\'occupe plus de ligne',
     etat.duosans.miniAffiche === false && etat.solosans.miniAffiche === false,
     JSON.stringify({ duo: etat.duosans.miniAffiche, solo: etat.solosans.miniAffiche }));
  /* MASQUER N'EST PAS PERDRE. Le CSS ne change rien à ce que lisent
     querySelector et textContent : l'hôte reste extractible, donc l'aperçu
     au survol continue de dire « Co-stream de … ». */
  ok('…et l\'hôte reste lisible dans le DOM, donc l\'aperçu le dira encore',
     etat.duosans.hote === true, JSON.stringify(etat.duosans));
  /* LA RÈGLE NE DÉBORDE PAS. Elle ne vise que les cartes marquées sans
     catégorie ; celle qui en a une garde la sienne, mini-avatar compris.
     « Discussions » et non « Just Chatting » : la catégorie affichée est le
     libellé TRADUIT, celui que l'extension écrit depuis la réponse. */
  ok('la carte de co-stream AVEC catégorie n\'est pas touchée',
     etat.duoavec.catAffichee === 'Discussions' && etat.duoavec.miniAffiche === true,
     JSON.stringify(etat.duoavec));
  /* LA RANGÉE QUI ÉPINGLE SA COLONNE. C'est le cas que deux versions ont
     manqué : demander l'étirement ne suffit pas, il faut centrer la BOÎTE et
     passer devant la règle de Twitch. Cette assertion-ci est la seule du
     scénario qui distingue la correction de la 4.3 de celle de la 3.98. */
  ok('…et il l\'est aussi quand la rangée épingle sa colonne en haut',
     Math.abs(etat.figee.ecart) <= 1, JSON.stringify(etat.figee));
  /* ── L'ASSERTION EST TOURNÉE, ET C'EST UN AUDIT QUI L'A EXIGÉ ──────────
     Elle disait : « sans le hook du pseudo, la règle s'efface au lieu
     d'effacer la carte ». C'était vrai, et c'était un aveu — la règle était
     INERTE sur les cartes décorées, c'est-à-dire sur le décor EXACT du
     signalement qui l'a fait écrire. Trois versions ont cru corriger un
     centrage qui ne s'appliquait pas là où il était demandé.

     LA RÈGLE SUIT DÉSORMAIS NOTRE PROPRE MARQUE, posée par le scan sur la
     ligne que `cardNameEl` retrouve. Le garde-fou demeure — si la ligne
     n'était pas trouvée, la règle resterait inerte — mais il ne se déclenche
     plus sur une carte que Twitch a simplement décorée. On exige donc les
     DEUX : le texte est là, ET la carte est centrée comme ses voisines. */
  ok('une carte sans le hook garde son texte ET se centre comme les autres',
     etat.nohook.pseudoVisible === true && Math.abs(etat.nohook.ecart) <= 1,
     JSON.stringify(etat.nohook));

  /* ── CE QU'UN AUDIT A TROUVÉ, ET QUE PERSONNE N'AURAIT SIGNALÉ ───────────
     La règle ci-dessus vide la metadata d'une carte sans catégorie. Elle
     épargnait le <p> du pseudo et ses ANCÊTRES, et masquait tout le reste —
     y compris ce qui vit DEDANS. Or le pseudo d'une carte de subathon n'est
     pas un texte nu : c'est une enveloppe et une pastille, toutes deux posées
     dans le <p>. La carte perdait donc son nom, et il aurait fallu qu'un
     subathon sans catégorie se présente pour que ça se voie. */
  await attendre(page,
    () => !!document.querySelector('[data-tse-subathon-day]'), 9000);
  const sub = await page.evaluate(() => {
    const carte = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector(`a[href="/${l}"]`));
    const lire = (l) => {
      const c = carte(l);
      const nom = c.querySelector('.tse-subathon-nom');
      const puce = c.querySelector('.tse-subathon-jour');
      const vu = (x) => !!x && getComputedStyle(x).display !== 'none'
                     && x.getBoundingClientRect().height > 0;
      return { jour: c.dataset.tseSubathonDay || null,
               nomVu: vu(nom), nomTexte: (nom?.textContent || '').trim(),
               puceVue: vu(puce), puceTexte: (puce?.textContent || '').trim() };
    };
    return { sanscat: lire('subsanscat'), sanshook: lire('subsanshook') };
  });
  ok('un subathon sans catégorie garde son pseudo visible',
     sub.sanscat.nomVu === true && sub.sanscat.nomTexte === 'subsanscat',
     JSON.stringify(sub.sanscat));
  ok('…et sa pastille du jour, qui vit dans le même <p>',
     sub.sanscat.puceVue === true && sub.sanscat.puceTexte === 'J3',
     JSON.stringify(sub.sanscat));
  /* LE REPLI DU CROCHET. Une carte dont le pseudo n'a pas son
     data-a-target — comme les cartes « En live avec » de Twitch — recevait sa
     détection de subathon sans jamais recevoir sa pastille. */
  ok('un subathon dont le pseudo n\'a pas son crochet reçoit quand même sa pastille',
     sub.sanshook.jour === '14' && sub.sanshook.puceTexte === 'J14',
     JSON.stringify(sub.sanshook));

  await page.close();
});

/* ═════════ LA CHAÎNE QUI N'ANNONCE AUCUNE CATÉGORIE ═════════════════════
   Signalement sur la 4.5.2 : « j'ai plus de cartes dans Top Chaînes quand je
   n'ai plus qu'une seule qui a *en live avec* ». Le rapport disait, mot pour
   mot, ce que ce scénario reproduit : « modele: repli », « modeleRefus:
   pseudo », « fabriquees 0 ».

   LE REPLI DE LA 4.5.2 SE MORDAIT LA QUEUE. Il écartait « la catégorie » en
   la demandant à `cardCategoryEl` — dont le DERNIER repli est « le premier
   <p> de la metadata », c'est-à-dire LE PSEUDO dès que la chaîne n'annonce
   aucune catégorie. Sur une carte sans crochet ET sans catégorie, une garde
   écartait le nom, l'autre la catégorie, et il ne restait rien à écrire.

   ET LE DÉFAUT EN CACHAIT UN SECOND, qui ne se serait vu qu'après. La même
   confusion faisait lire le pseudo comme catégorie : la fabrication écrivait
   donc le NOM, puis la CATÉGORIE par-dessus, dans le même <p>. Trente cartes
   nommées d'après leur catégorie — un « Top Chaînes » plein, et faux. */
scenario('105. Une chaîne sans catégorie, et sans le crochet du pseudo', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    /* L'UNIQUE CHAÎNE SUIVIE EN DIRECT, dans le décor exact du signalement :
       une carte « En live avec » — donc sans data-a-target="side-nav-title" —
       qui n'annonce AUCUNE catégorie. Twitch ne rend alors pas un <p> vide :
       il ne rend pas de <p> du tout, et la metadata n'a plus qu'une ligne. */
    window.__fx = { seule: { id: 's1', createdAt: iso, viewers: 900,
                             game: null, tags: [] } };
    window.__costreamHost = { seule: 'hote' };
    window.__addCard('seule', null, '900');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/seule"]'));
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
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await wait(page, 1500);

  const etat = await page.evaluate(() => {
    const p = window.tse.panneau.rapport().page;
    const faites = [...document.querySelectorAll(
      '.side-nav-card[data-tse-synthetic="true"]')];
    return {
      fabriquees: faites.length, modele: p.modele, refus: p.modeleRefus,
      /* CE QUE LA CARTE FABRIQUÉE PORTE VRAIMENT. Le compte de cartes ne suffit
         pas : une fabrication qui écrit la catégorie par-dessus le nom les
         fabrique toutes, et les compteurs restent verts. */
      lignes: faites.slice(0, 1).map(c => [...c.querySelectorAll(
        '[data-a-target="side-nav-card-metadata"] p')].map(x => x.textContent.trim())),
      // La carte NATIVE, elle, ne doit pas s'être vu inventer une catégorie.
      categorieNative: [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === 'seule')?.dataset.tseCategory ?? null,
    };
  });
  ok('le classement s\'affiche même quand la seule carte n\'a pas de catégorie',
     etat.fabriquees >= 10, JSON.stringify(etat));
  ok('…et le rapport nomme le modèle au lieu de n\'en trouver aucun',
     etat.modele === 'repli' && etat.refus === null, JSON.stringify(etat));
  ok('…et la carte fabriquée porte le PSEUDO, que rien n\'est venu écraser',
     JSON.stringify(etat.lignes[0] || []) === JSON.stringify(['g0_0']),
     JSON.stringify(etat.lignes));
  /* UNE CARTE SANS CATÉGORIE N'A PAS DE CATÉGORIE. Le repli lisait le pseudo :
     `data-tse-category` valait « seule », et les filtres s'y appliquaient. */
  ok('…et la chaîne sans catégorie n\'en a pas vu naître une à son nom',
     etat.categorieNative !== 'seule', String(etat.categorieNative));
  await page.close();
});

/* ═════════ LE MODÈLE MÉMORISÉ, ET CE QUI LUI VOLAIT LA PLACE ═══════════
   Le second choix de modèle, ajouté en 4.5.1, passe AVANT le modèle mémorisé.
   S'il se révèle inexploitable, la fabrication rend null et le clonage
   abandonne pour de bon : le rapport dit qu'un modèle a été trouvé, et rien
   n'en sort. C'est la forme générale du défaut rapporté deux fois de suite,
   et elle survivrait à la correction du cas particulier.

   ON EXIGE DONC DU CANDIDAT ce que la fabrication exigera de son clone. La
   carte que Twitch rend dans une disposition qu'on ne sait pas lire — ici, le
   pseudo dans un <span> — n'est ni adoptée ni MÉMORISÉE : elle laisse la place
   au modèle relevé plus tôt dans la session. */
scenario('106. Le modèle mémorisé reprend la main sur un candidat illisible', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  const lot = (pref) => {
    const cats = [];
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `${pref}${i}_${k}`, viewers: 5000 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    return cats;
  };
  await page.evaluate(({ iso, cats }) => {
    window.__fx = {
      propre:  { id: 's1', createdAt: iso, viewers: 800, game: 'Just Chatting', tags: [] },
      bizarre: { id: 's2', createdAt: iso, viewers: 900, game: 'Just Chatting', tags: [] },
    };
    /* C'EST LE TRI QUI DÉCIDE DE L'ORDRE, ET DONC DU TEST. Les deux boucles de
       modèle prennent le PREMIER candidat neutre, et l'extension range les
       cartes par spectateurs : la carte illisible doit donc être la PLUS
       REGARDÉE, sans quoi la carte propre passe devant et le garde n'a plus
       rien à écarter. Rédigé d'abord sur l'ordre d'insertion, ce décor laissait
       survivre le mutant qui retire le garde. */
    window.__addCard('bizarre', 'Discussions', '900');
    window.__addCard('propre', 'Discussions', '800');
    // Une chaîne suivie encore hors ligne : elle servira à éprouver l'AUTRE
    // boucle de modèle, celle des cartes en avance sur Twitch.
    window.__addCard('dormant', 'Discussions', 'Déconnecté', false);
    /* LA CARTE QUE LE CLONAGE NE SAIT PAS LIRE. Elle est bien native, bien en
       direct et parfaitement NEUTRE — elle serait donc élue modèle du premier
       coup — mais son pseudo vit dans un <span>. Aucune ligne à réécrire, donc
       aucun clone exploitable, et rien ne se fabriquait plus nulle part. */
    const b = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/bizarre"]'));
    b.querySelectorAll('[data-a-target="side-nav-card-metadata"] p').forEach((p) => {
      const s = document.createElement('span');
      s.textContent = p.textContent;
      for (const a of [...p.attributes]) s.setAttribute(a.name, a.value);
      p.replaceWith(s);
    });
    window.__cats = cats;
  }, { iso: h, cats: lot('g') });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 2, 9000);

  /* ── L'AUTRE BOUCLE DE MODÈLE : LES CARTES EN AVANCE SUR TWITCH ────────
     Même sélection, même défaut, et aucune mémoire pour la rattraper. Si la
     carte illisible est élue, plus une seule chaîne n'est posée en avance —
     et le rapport n'en dit rien, puisqu'il n'y a pas de carte à compter. */
  await page.evaluate(() => {
    window.__fx.dormant = { id: 's3', createdAt: new Date().toISOString(),
                            viewers: 500, game: 'Just Chatting', tags: [] };
  });
  await attendre(page,
    () => !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'), 6000);
  const avance = await page.evaluate(() =>
    !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'));
  ok('la carte en avance est posée, la carte illisible n\'ayant pas pris le modèle',
     avance === true, String(avance));

  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-synthetic="true"]').length > 0, 9000);
  await wait(page, 900);
  const un = await page.evaluate(() => ({
    modele: window.tse.panneau.rapport().page.modele,
    fabriquees: document.querySelectorAll('[data-tse-synthetic="true"]').length,
  }));
  ok('la carte neutre LISIBLE sert de modèle, et non la première venue',
     un.modele === 'neutre' && un.fabriquees >= 10, JSON.stringify(un));

  /* ELLE DISPARAÎT, et il ne reste que celle qu'on ne sait pas lire. Le
     palmarès change au même instant : sans modèle exploitable, les nouvelles
     chaînes ne seraient jamais posées — et le classement mentirait en silence
     au lieu de rester vide, ce qui est pire. */
  await page.evaluate((cats) => {
    delete window.__fx.propre;
    [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.querySelector('a[href="/propre"]')).forEach(c => c.remove());
    window.__cats = cats;
    window.tse.rescan();
  }, lot('h'));
  await attendre(page,
    () => window.tse.global.top(30).some(r => r.login.startsWith('h')), 9000);
  await wait(page, 1500);
  const deux = await page.evaluate(() => {
    const p = window.tse.panneau.rapport().page;
    const faites = [...document.querySelectorAll('[data-tse-synthetic="true"]')];
    return { modele: p.modele, refus: p.modeleRefus, fabriquees: faites.length,
             neufs: faites.filter(c => (c.dataset.tseLogin || '').startsWith('h')).length };
  });
  ok('…et quand il ne reste qu\'une carte illisible, le modèle mémorisé reprend la main',
     deux.modele === 'memoire', JSON.stringify(deux));
  ok('…si bien que le classement continue de suivre le palmarès',
     deux.neufs >= 10 && deux.refus === null, JSON.stringify(deux));
  await page.close();
});

/* ═════════ QUAND TWITCH TITRE AUSSI LA LIGNE DU PSEUDO ═════════════════
   Le repérage du pseudo a été corrigé trois fois, et chaque rapport suivant
   l'a démenti. La 4.5.3 ramenait le repère à un seul critère — « la ligne qui
   ne porte pas de `title` », la catégorie portant toujours le sien. Il est
   juste, et il est FRAGILE : Twitch pose aussi un `title` sur le pseudo quand
   il le tronque. Les deux lignes en portent alors un, le critère unique ne les
   départage plus — il les écarte TOUTES — et la carte entière est refusée.

   DEUX REPÈRES VALENT MIEUX QU'UN, et le second est un filet : à défaut de
   ligne sans `title`, la PREMIÈRE du groupe. Le pseudo est au-dessus de la
   catégorie dans toutes les dispositions connues de Twitch, et il n'y a ici
   qu'une ligne à se tromper.

   LE MÊME `title` TROMPAIT `cardCategoryEl`, qui prenait « le premier p[title] »
   — donc le pseudo. La chaîne se voyait ranger sous une catégorie à son propre
   nom, et la carte fabriquée portait sa catégorie à la place de son pseudo. */
scenario('107. Twitch titre les deux lignes, et le repère unique ne suffit plus', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = { seule: { id: 's1', createdAt: iso, viewers: 900,
                             game: 'Just Chatting', tags: [] } };
    window.__costreamHost = { seule: 'hote' };
    window.__addCard('seule', 'Discussions', '900');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/seule"]'));
    /* LE DÉCOR EXACT : pas de crochet d'automatisation — la disposition « En
       live avec » —, et un `title` sur le pseudo comme sur la catégorie. */
    const nom = d.querySelector('p[data-a-target="side-nav-title"]');
    nom.removeAttribute('data-a-target');
    nom.setAttribute('title', 'seule');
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
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await wait(page, 1500);

  const etat = await page.evaluate(() => {
    const p = window.tse.panneau.rapport().page;
    const faites = [...document.querySelectorAll(
      '.side-nav-card[data-tse-synthetic="true"]')];
    return {
      fabriquees: faites.length, modele: p.modele, refus: p.modeleRefus,
      sortie: p.sortie,
      lignes: faites.slice(0, 1).map(c => [...c.querySelectorAll(
        '[data-a-target="side-nav-card-metadata"] p')].map(x => x.textContent.trim())),
      categorieNative: [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === 'seule')?.dataset.tseCategory ?? null,
      // Le recensement doit VOIR ce décor : c'est lui qui devra trancher la
      // prochaine fois, et une mesure qu'on n'éprouve pas ne mesure rien.
      recense: window.tse.panneau.rapport().lignes,
    };
  });
  ok('le classement s\'affiche quand les DEUX lignes portent un title',
     etat.fabriquees >= 10, JSON.stringify(etat));
  ok('…et la carte fabriquée porte le pseudo, non la catégorie',
     JSON.stringify(etat.lignes[0] || []) === JSON.stringify(['g0_0', 'c0']),
     JSON.stringify(etat.lignes));
  /* LA CHAÎNE NE SE RANGE PAS SOUS SON PROPRE NOM. C'est l'autre moitié du
     même défaut, et elle ne se voyait nulle part : les filtres s'appliquaient
     à une catégorie qui n'existe pas. */
  ok('…et la chaîne garde SA catégorie, et non son pseudo pour catégorie',
     etat.categorieNative === 'Just Chatting', String(etat.categorieNative));
  ok('…et le rapport dit que la passe est allée jusqu\'au bout',
     etat.sortie === 'ok' && etat.refus === null, JSON.stringify(etat));
  /* LE RECENSEMENT DOIT DIRE CE DÉCOR, sans quoi il ne servira pas le jour où
     il faudra trancher : une carte, aucun crochet, deux lignes toutes deux
     titrées, et un pseudo retrouvé quand même. */
  ok('…et le recensement du balisage décrit ce décor sans se tromper',
     etat.recense.crochet === 0 && etat.recense.p2 === 1
     && etat.recense.toutesTitrees === 1 && etat.recense.sansNom === 0
     && etat.recense.nomTitre === 1,
     JSON.stringify(etat.recense));
  await page.close();
});

/* ═════════ TWITCH SORT LE PSEUDO DU GROUPE ═════════════════════════════
   Signalement : « le nom de streamer et sa catégorie sur Top Chaînes sont
   inversés ». Et pour la première fois, le rapport portait de quoi répondre
   sans deviner — le recensement ajouté la veille disait :

     crochet  9 / 10     ← le crochet d'automatisation est bien là
     p1       10         ← mais le groupe nom+catégorie n'a qu'UNE ligne

   Ce groupe en a toujours porté DEUX. Twitch en a sorti le pseudo : il vit
   désormais à côté, dans le bloc marqué, et `.side-nav-card__metadata` ne
   porte plus que la catégorie. Les neuf cartes qui gardent le crochet ne s'en
   ressentent pas ; la dixième — une carte décorée, celle qui sert justement de
   modèle — cherchait son pseudo DANS le groupe, et n'y trouvait que la
   catégorie. La carte fabriquée portait donc sa catégorie en guise de pseudo,
   et son pseudo en guise de catégorie.

   TROIS RÉDACTIONS ONT CHERCHÉ UN ATTRIBUT, et le terrain les a démenties
   l'une après l'autre. C'est L'ORDRE qui désigne le pseudo, et lui seul : il
   est la première ligne, dans toutes les dispositions observées. */
scenario('109. Twitch sort le pseudo du groupe, et les deux lignes s\'inversent', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = { yugi: { id: 's1', createdAt: iso, viewers: 4700,
                            game: 'Rocket League', tags: [] } };
    window.__addCard('yugi', 'Rocket League', '4,7 k');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/yugi"]'));
    /* LE BALISAGE RELEVÉ SUR LE TERRAIN, et il tient en une ligne : le pseudo
       SORT de `.side-nav-card__metadata`, qui ne garde que la catégorie. */
    const boite = d.querySelector('[data-a-target="side-nav-card-metadata"]');
    const groupe = d.querySelector('.side-nav-card__metadata');
    const nom = d.querySelector('p[data-a-target="side-nav-title"]');
    // Carte DÉCORÉE : pas de crochet — c'est elle qui sert de modèle, et c'est
    // la seule des dix pour qui le repérage comptait.
    nom.removeAttribute('data-a-target');
    nom.setAttribute('title', 'Yugi');
    boite.insertBefore(nom, groupe);
    window.__cats = [{ name: 'WARDOGS', viewers: 400_000, streams:
      Array.from({ length: 30 }, (_, k) => ({ login: 'w' + k, viewers: 31_000 - k,
                                              tags: ['English'] })) }];
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await wait(page, 1500);

  const etat = await page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    const faites = [...document.querySelectorAll(
      '.side-nav-card[data-tse-synthetic="true"]')];
    return {
      fabriquees: faites.length, sortie: r.page.sortie,
      lignes: faites.slice(0, 1).map(c => [...c.querySelectorAll(
        '[data-a-target="side-nav-card-metadata"] p')].map(x => x.textContent.trim())),
      recense: r.lignes,
    };
  });
  ok('le classement s\'affiche quand Twitch a sorti le pseudo du groupe',
     etat.fabriquees >= 10 && etat.sortie === 'ok', JSON.stringify(etat));
  /* LE DÉFAUT SIGNALÉ, ET IL NE SE VOIT QUE LÀ. Compter les cartes ne dit rien :
     elles étaient toutes fabriquées, et toutes fausses. */
  ok('…et le pseudo est sur la PREMIÈRE ligne, la catégorie sur la seconde',
     JSON.stringify(etat.lignes[0] || []) === JSON.stringify(['w0', 'WARDOGS']),
     JSON.stringify(etat.lignes));
  /* ET LE RECENSEMENT NOMME LE DÉPLACEMENT. C'est lui qui a permis de répondre
     du premier coup ; il doit donc dire ce décor, sans quoi il ne servira pas
     la prochaine fois que Twitch déplacera quelque chose. */
  ok('…et le recensement dit que le pseudo a quitté le groupe',
     etat.recense.p1 === 1 && etat.recense.b2 === 1
     && etat.recense.nomHorsGroupe === 1 && etat.recense.sansNom === 0,
     JSON.stringify(etat.recense));
  await page.close();
});

/* ═════════ AUCUN ATTRIBUT NE DÉSIGNE LE PSEUDO ═════════════════════════
   Le scénario précédent reproduit le balisage du terrain, où les DEUX lignes
   portent un `title`. L'ancienne heuristique — « le pseudo est la ligne sans
   title » — y rend le même résultat que la règle d'ordre, par accident : elle
   ne trouve rien et retombe sur la première ligne. Elle survivait donc au banc.

   CELUI-CI LA DÉPARTAGE. Une carte où seul le PSEUDO porte un `title` — Twitch
   le pose dès qu'il tronque, et une catégorie courte n'en a pas besoin — et
   l'heuristique désigne alors la CATÉGORIE, avec aplomb. C'est la troisième
   fois qu'un attribut prétend désigner le pseudo et se trompe ; cette
   assertion existe pour qu'il n'y en ait pas de quatrième. */
scenario('110. Aucun attribut ne désigne le pseudo — seul l\'ordre le fait', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = { zora: { id: 's1', createdAt: iso, viewers: 900,
                            game: 'Just Chatting', tags: [] } };
    window.__addCard('zora', 'Discussions', '900');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/zora"]'));
    const nom = d.querySelector('p[data-a-target="side-nav-title"]');
    nom.removeAttribute('data-a-target');   // carte décorée : pas de crochet
    nom.setAttribute('title', 'zora');      // le pseudo est titré…
    d.querySelector('p[title="Discussions"]').removeAttribute('title'); // …la catégorie non
    window.__cats = [{ name: 'c0', viewers: 400_000, streams:
      Array.from({ length: 30 }, (_, k) => ({ login: 'g' + k, viewers: 5000 - k,
                                              tags: ['English'] })) }];
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await wait(page, 1500);

  const etat = await page.evaluate(() => {
    const faites = [...document.querySelectorAll(
      '.side-nav-card[data-tse-synthetic="true"]')];
    return {
      fabriquees: faites.length,
      lignes: faites.slice(0, 1).map(c => [...c.querySelectorAll(
        '[data-a-target="side-nav-card-metadata"] p')].map(x => x.textContent.trim())),
    };
  });
  ok('le classement s\'affiche quand seul le pseudo porte un title',
     etat.fabriquees >= 10, JSON.stringify(etat));
  ok('…et c\'est bien le pseudo qui est écrit sur la première ligne',
     JSON.stringify(etat.lignes[0] || []) === JSON.stringify(['g0', 'c0']),
     JSON.stringify(etat.lignes));
  await page.close();
});

/* ═════════ LE CSS S'ACCROCHAIT AU CROCHET DE TWITCH ════════════════════
   Signalement : « le symbole Subathon à côté du nom du streamer est collé à
   lui », et la précision qui donne la cause — « côté Top Chaînes, quand il n'y
   a qu'une chaîne suivie ».

   LE JS AVAIT APPRIS À SE PASSER DU CROCHET, PAS LA FEUILLE DE STYLE. Quatre
   règles visaient la ligne du pseudo par p[data-a-target=side-nav-title].
   La pastille se posait donc bien — `cardNameEl` retrouve la ligne — mais la
   règle qui met cette ligne en « display: flex » avec un « gap: 4px » ne
   s'appliquait pas. Sans gap, la pastille touche le nom.

   ET LE DÉFAUT VOYAGE AVEC LE CLONE. Une chaîne suivie unique et décorée sert
   de modèle à Top Chaînes ; ses trente cartes fabriquées n'ont donc pas le
   crochet non plus. C'est là que l'utilisateur l'a vu, et nulle part ailleurs.

   ON MESURE L'ÉCART, PAS LA FEUILLE DE STYLE. Lire « gap » sur l'élément dirait
   que la déclaration est là ; seule la géométrie dit que les deux boîtes ne se
   touchent pas. */
scenario('111. La pastille de subathon n\'est plus collée au pseudo', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__cats = [{ name: 'cSub', viewers: 9000,
                       streams: [{ login: 'mouseglobal', viewers: 8400 }] }];
    window.__fx = {
      mouseglobal: { id: 'g1',
        createdAt: new Date(Date.now() - 2277 * 60_000).toISOString(),
        viewers: 8400, game: 'Just Chatting', tags: [],
        title: '!MOUSEATHON DAY 10 AHHHH' },
      seule: { id: 'm',
        createdAt: new Date(Date.now() - 60 * 60_000).toISOString(),
        viewers: 1000, game: 'Just Chatting', tags: [], title: 'rien' },
    };
    window.__addCard('seule', 'Discussions', '1 k');
    /* L'UNIQUE CHAÎNE SUIVIE EST DÉCORÉE, donc sans crochet — c'est le décor
       du signalement, et c'est ce qui fait voyager le défaut sur les trente
       cartes fabriquées, qui sont ses clones. */
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/seule"]'));
    d.querySelector('p[data-a-target="side-nav-title"]').removeAttribute('data-a-target');
  });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => !!document.querySelector(
    '.side-nav-card[data-tse-synthetic="true"] .tse-subathon-jour'), 12000);
  await wait(page, 600);

  const etat = await page.evaluate(() => {
    const c = document.querySelector('.side-nav-card[data-tse-synthetic="true"][data-tse-subathon-day]');
    const puce = c && c.querySelector('.tse-subathon-jour');
    const nom  = c && c.querySelector('.tse-subathon-nom');
    if (!puce || !nom) return { manque: true };
    const rn = nom.getBoundingClientRect(), rp = puce.getBoundingClientRect();
    return {
      // L'écart VISUEL : du bord droit du nom au bord gauche de la pastille.
      ecart: Math.round(rp.left - rn.right),
      // Elles doivent rester sur la MÊME ligne : un espace obtenu en poussant
      // la pastille à l'étage du dessous ne serait pas une correction.
      memeLigne: Math.abs(Math.round(rp.top - rn.top)) <= 4,
      marquee: !!c.querySelector('p.tse-nom'),
    };
  });
  ok('la carte fabriquée porte la marque que le CSS suit, faute de crochet',
     etat.marquee === true, JSON.stringify(etat));
  ok('…et la pastille de subathon ne touche plus le pseudo',
     etat.ecart >= 3 && etat.ecart <= 12, JSON.stringify(etat));
  ok('…sans avoir été renvoyée à la ligne pour autant',
     etat.memeLigne === true, JSON.stringify(etat));
  await page.close();
});

/* ═════════ LA RÈGLE QUI POUVAIT EFFACER LE PSEUDO ══════════════════════
   Trouvée par l'audit, pas par un signalement — et c'est ce qui la rend digne
   d'un scénario. Twitch peut afficher une 3e ligne (le titre du direct) dans le
   bloc metadata ; on la masque en visant « tout frère suivant du groupe ».

   CETTE RÈGLE A ÉTÉ ÉCRITE QUAND LE GROUPE PORTAIT LES DEUX LIGNES. Tout ce
   qui le suivait était alors forcément un intrus. Depuis, Twitch a SORTI le
   pseudo du groupe — le recensement du rapport l'a montré en un nombre — et il
   se trouve qu'il le pose AVANT. Un frère précédent n'est pas atteint par « ~ » :
   la règle ne fait donc rien de mal aujourd'hui.

   LE JOUR OÙ L'ORDRE CHANGERAIT, elle effacerait le pseudo de TOUTES les
   cartes, d'un coup et sans un mot — le genre de panne qu'aucun compteur ne
   voit. Ce scénario joue ce jour-là. */
scenario('112. Le pseudo posé après le groupe n\'est pas effacé par la 3e ligne', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((iso) => {
    window.__fx = { apres: { id: 's1', createdAt: iso, viewers: 900,
                             game: 'Just Chatting', tags: [] } };
    window.__addCard('apres', 'Discussions', '900');
    const d = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/apres"]'));
    const boite = d.querySelector('[data-a-target="side-nav-card-metadata"]');
    const nom = d.querySelector('p[data-a-target="side-nav-title"]');
    nom.removeAttribute('data-a-target');
    // Le pseudo SORT du groupe, et se pose APRÈS lui — l'ordre inverse de
    // celui qu'on observe aujourd'hui.
    boite.appendChild(nom);
    /* ET LA 3e LIGNE DE TWITCH EST LÀ AUSSI, sans quoi le scénario ne
       vérifierait que la moitié : la règle doit continuer de la masquer. */
    const titreDirect = document.createElement('div');
    titreDirect.textContent = '[DROPS] rediffusion';
    boite.insertBefore(titreDirect, nom);
  }, h);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await wait(page, 600);

  const etat = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find(x => x.dataset.tseLogin === 'apres');
    const nom = c && c.querySelector('p.tse-nom');
    const troisieme = c && [...c.querySelectorAll(
      '[data-a-target="side-nav-card-metadata"] > div')]
      .find(e => /rediffusion/.test(e.textContent || ''));
    const vu = (e) => !!e && getComputedStyle(e).display !== 'none'
                   && !!e.getBoundingClientRect().height;
    return { nomTrouve: !!nom, nomVisible: vu(nom),
             nomTexte: nom ? (nom.textContent || '').trim() : null,
             troisiemeVisible: vu(troisieme), troisiemeTrouvee: !!troisieme };
  });
  ok('le pseudo posé après le groupe garde sa marque',
     etat.nomTrouve === true && etat.nomTexte === 'apres', JSON.stringify(etat));
  ok('…et il reste visible, là où la règle l\'effaçait',
     etat.nomVisible === true, JSON.stringify(etat));
  ok('…tandis que la 3e ligne de Twitch, elle, est toujours masquée',
     etat.troisiemeTrouvee === true && etat.troisiemeVisible === false,
     JSON.stringify(etat));
  await page.close();
});

/* ═════════ LE BATTEMENT DU STREAM FRAIS ═══════════════════════════════
   Signalement : « peux-tu faire un clignotement plus visible pour les nouveaux
   streams qui sont violet ? On le remarque à peine. » Il allait de 0,7 à 1
   d'opacité — trente pour cent d'écart sur une barre de trois pixels, dans une
   colonne qui en compte quinze.

   ON MESURE L'AMPLITUDE, PAS LA DÉCLARATION. Lire « animation-name » sur
   l'élément dirait que le battement existe ; seul l'échantillonnage dit qu'on
   le VOIT. On parcourt donc un cycle entier — dont la durée est lue sur
   l'animation elle-même, jamais recopiée — et l'on regarde ce que l'opacité et
   la largeur rendue ont parcouru.

   CE SCÉNARIO A CHANGÉ DE PROMESSE EN 4.14. Il s'appelait « visible, et
   immobile sur demande » : un audit avait trouvé que cette barre était la
   seule animation à ignorer « prefers-reduced-motion », et on l'y avait
   arrêtée. Le bloc entier a depuis été retiré sur demande — les deux
   navigateurs ne rendaient pas la même chose, un seul relayant le réglage du
   système. Ce qui est éprouvé ici est donc le battement lui-même ; son
   INVARIANCE face à ce réglage est éprouvée plus bas, par le scénario qui
   mesure les deux régimes et exige qu'ils soient identiques. */
scenario('113. Le battement du stream frais — visible, et le même pour tous', async () => {
  const page = await fresh();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => {
    window.__fx = { neuf: { id: 's1', createdAt: new Date().toISOString(),
                            viewers: 900, game: 'Just Chatting', tags: [] } };
    window.__addCard('neuf', 'Discussions', '900');
  });
  await attendre(page,
    () => !!document.querySelector('.side-nav-card.tse-fresh'), 9000);

  const mesure = await page.evaluate(async () => {
    /* LA BARRE EST LE DÉCOR DE LA CARTE depuis la 4.25.0.9 (cf. poserDecor) :
       c'est lui qui bat — opacité et échelle —, et ses étages portent la
       lueur. */
    const c = document.querySelector('.side-nav-card.tse-fresh > .tse-frais-deco');
    if (!c) return { sansAnimation: true, sansBarre: true };
    /* LA DURÉE SE LIT SUR L'ANIMATION, ELLE NE SE RECOPIE PAS. Écrite en dur,
       elle mentirait dès que le cycle changerait de vitesse — et c'est
       précisément ce qui vient d'arriver. */
    const anim = document.getAnimations().find(a => a.effect?.target === c);
    if (!anim) return { sansAnimation: true };
    const duree = anim.effect.getComputedTiming().duration;
    const ops = [], largeurs = [];
    const debut = performance.now();
    while (performance.now() - debut < duree * 1.1) {
      const st = getComputedStyle(c);
      ops.push(parseFloat(st.opacity));
      // La largeur RENDUE : le scaleX ne change pas « width », il change ce
      // qu'on voit. Lire la matrice de transformation est la seule mesure qui
      // dise la même chose que l'œil.
      const m = new DOMMatrixReadOnly(st.transform);
      largeurs.push(parseFloat(st.width) * m.a);
      await new Promise(requestAnimationFrame);
    }
    return { duree, opMin: Math.min(...ops), opMax: Math.max(...ops),
             lMin: Math.min(...largeurs), lMax: Math.max(...largeurs) };
  });
  ok('la barre du stream frais bat vraiment, et l\'opacité parcourt un large écart',
     !mesure.sansAnimation && mesure.opMin <= 0.4 && mesure.opMax >= 0.95,
     JSON.stringify(mesure));
  /* L'ÉCART EST CE QUI REND LE SIGNAL VISIBLE, et l'ancien n'en avait pas
     assez : 0,7 → 1 est un rapport de 1,4 ; on en exige plus du double. */
  ok('…d\'un rapport d\'au moins deux et demi, là où l\'ancien battement valait 1,4',
     !mesure.sansAnimation && (mesure.opMax / mesure.opMin) >= 2.5,
     JSON.stringify(mesure));
  /* ET ELLE RESPIRE EN LARGEUR. Une barre de trois pixels qui ne fait que
     changer d'opacité reste une barre de trois pixels ; celle-ci en fait six
     à son sommet, sans provoquer la moindre mise en page. */
  ok('…et la barre s\'élargit visiblement au passage, sans changer sa « width »',
     !mesure.sansAnimation && (mesure.lMax - mesure.lMin) >= 2,
     JSON.stringify(mesure));

  /* ── MOUVEMENT RÉDUIT : L'EXTENSION NE S'EN MÊLE PLUS ───────────────────
     TROISIÈME TOUR DE CES DEUX ASSERTIONS, et le dernier. La 4.7 arrêtait ce
     battement net ; un utilisateur l'a signalé trois fois, et sa commande a
     fini par rendre « mouvementReduit: true, animations: 0 » — barre présente,
     immobile. La 4.9 a donc coupé le MOUVEMENT (scaleX) en gardant l'OPACITÉ,
     en s'appuyant sur la WCAG, qui définit l'animation de mouvement comme
     celle qui crée l'illusion d'un déplacement et exclut explicitement les
     changements d'opacité. Ces deux lignes mesuraient ce compromis.

     LE COMPROMIS LUI-MÊME EST TOMBÉ EN 4.14.0, et par la même voie : la
     mouture Firefox n'avait jamais reçu ce bloc, les deux ont été comparées
     côte à côte, et c'est celle SANS bloc qui a été retenue. Plus une seule
     règle sous « prefers-reduced-motion » dans tout le produit.

     ON NE SUPPRIME PAS POUR AUTANT : on retourne la mesure. Comparer le relevé
     réduit au relevé libre est plus exigeant que constater un arrêt, car
     l'égalité tombe dans les DEUX sens — si une règle réduite reparaissait,
     ou si le battement libre changeait sans que celui-ci suive. */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wait(page, 300);
  const calme = await page.evaluate(async () => {
    const c = document.querySelector('.side-nav-card.tse-fresh > .tse-frais-deco');
    // La lueur est celle du dernier étage, le plus large.
    const lire = () => { const st = getComputedStyle(c);
      const m = new DOMMatrixReadOnly(st.transform);
      return { o: parseFloat(st.opacity), l: parseFloat(st.width) * (m.a || 1),
               ombre: getComputedStyle(c.lastElementChild).boxShadow }; };
    const anim = document.getAnimations().find(a => a.effect?.target === c);
    const duree = anim ? anim.effect.getComputedTiming().duration : 2000;
    let oMin = 9, oMax = -1, lMin = 9e9, lMax = -1, ombre = '';
    const fin = performance.now() + duree * 1.1;
    while (performance.now() < fin) {
      const v = lire();
      oMin = Math.min(oMin, v.o); oMax = Math.max(oMax, v.o);
      lMin = Math.min(lMin, v.l); lMax = Math.max(lMax, v.l); ombre = v.ombre;
      await new Promise(requestAnimationFrame);
    }
    return { anims: anim ? 1 : 0, duree, oMin, oMax,
             lMin: +lMin.toFixed(2), lMax: +lMax.toFixed(2), ombre };
  });
  const memeCadence = calme.anims === 1 && calme.duree === mesure.duree;
  ok('mouvement réduit : le battement bat à la MÊME cadence qu\'en mouvement libre',
     memeCadence, JSON.stringify({ libre: mesure.duree, calme: calme.duree,
                                   anims: calme.anims }));
  /* Et de la même amplitude, en opacité COMME EN LARGEUR : c'est la largeur
     qui portait tout l'écart entre les deux moutures, puisque c'est elle que
     le bloc supprimé figeait. Un dixième de pixel de tolérance, pour le seul
     échantillonnage par rAF. */
  ok('…et de la même amplitude, l\'élargissement de la barre y compris',
     Math.abs((calme.lMax - calme.lMin) - (mesure.lMax - mesure.lMin)) < 0.15
     && calme.lMax - calme.lMin >= 2
     && Math.abs(calme.oMin - mesure.opMin) < 0.06
     && Math.abs(calme.oMax - mesure.opMax) < 0.06
     && calme.ombre !== 'none',
     JSON.stringify({ largeurs: [[mesure.lMin, mesure.lMax], [calme.lMin, calme.lMax]],
                      opacites: [[mesure.opMin, mesure.opMax], [calme.oMin, calme.oMax]] }));
  await page.close();
});

/* ═════════ FAIRE DIRE À LA PAGE CE QU'ON NE PEUT PAS Y VOIR ════════════
   « Toujours pas de clignotement côté Chrome » est arrivé deux fois, et j'y ai
   répondu deux fois par une hypothèse — la seconde étant que le navigateur
   rapportait « mouvement réduit ». Aucune des deux n'était vérifiable d'ici :
   cette machine ne joint pas Twitch, et un battement ne se prouve pas par un
   raisonnement.

   QUATRE NOMBRES REMPLACENT LES DEUX HYPOTHÈSES. Le rapport dit désormais
   combien de cartes sont fraîches, combien d'animations portent la barre, dans
   quel état elles sont, et si l'utilisateur a demandé l'immobilité. Chacune de
   ces quatre réponses ferme une branche entière de l'enquête, et aucune ne
   demande à être devinée.

   ET UNE COMMANDE POUR L'AMPLITUDE, parce qu'un instantané ne suffit pas : une
   animation peut tourner et ne rien montrer. « await tse.battement() » relève
   le rendu image par image sur un cycle entier — durée lue sur l'animation,
   jamais recopiée — et rend l'écart d'opacité réellement parcouru.

   CE SCÉNARIO ÉPROUVE LE DIAGNOSTIC LUI-MÊME, dans ses trois situations. Un
   diagnostic qu'on ne mesure pas ment aussi bien qu'un autre — ce dépôt en a
   livré deux qui regardaient à côté, et c'est un audit qui les a trouvés. */
scenario('116. Le battement se constate — le rapport et la commande le disent', async () => {
  const page = await fresh();
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  /* ── SITUATION 1 : AUCUNE CHAÎNE FRAÎCHE ────────────────────────────────
     C'est la réponse la plus banale, et celle qu'aucune hypothèse n'aurait
     produite : il n'y a rien à voir parce qu'il n'y a rien à montrer. */
  await page.evaluate(() => {
    window.__fx = { vieux: { id: 'v', createdAt: new Date(Date.now() - 6 * 3600e3).toISOString(),
                             viewers: 900, game: 'Just Chatting', tags: [] } };
    window.__addCard('vieux', 'Discussions', '900');
  });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  const rien = await page.evaluate(async () => ({
    rapport: window.tse.panneau.rapport().page.battement,
    mesure: await window.tse.battement(),
  }));
  ok('sans chaîne fraîche, le rapport le dit et la commande le nomme',
     rien.rapport.fraiches === 0 && rien.rapport.animations === 0
     && /aucune chaîne/.test(rien.mesure.verdict),
     JSON.stringify(rien));

  /* ── SITUATION 2 : LE BATTEMENT TOURNE ──────────────────────────────────
     Le cas nominal. On exige que la commande mesure une AMPLITUDE, pas
     seulement qu'elle trouve une animation. */
  await page.evaluate(() => {
    window.__fx.neuf = { id: 'n', createdAt: new Date().toISOString(),
                         viewers: 800, game: 'Just Chatting', tags: [] };
    window.__addCard('neuf', 'Discussions', '800');
  });
  await attendre(page,
    () => !!document.querySelector('.side-nav-card.tse-fresh'), 9000);
  const vivant = await page.evaluate(async () => ({
    rapport: window.tse.panneau.rapport().page.battement,
    mesure: await window.tse.battement(),
  }));
  ok('quand une chaîne est fraîche, le rapport compte la carte et l\'animation',
     vivant.rapport.fraiches >= 1 && vivant.rapport.animations >= 1
     && vivant.rapport.etat === 'running', JSON.stringify(vivant.rapport));
  ok('…et la commande mesure l\'amplitude réellement parcourue',
     vivant.mesure.rapport >= 2.5 && vivant.mesure.opaciteMin <= 0.4
     && vivant.mesure.largeurMax - vivant.mesure.largeurMin >= 2,
     JSON.stringify(vivant.mesure));
  ok('…et son verdict le dit en toutes lettres',
     /le battement est bien là/.test(vivant.mesure.verdict), vivant.mesure.verdict);

  /* ── SITUATION 3 : ELLE TOURNE, ET ON NE VOIT RIEN ──────────────────────
     La branche pour laquelle cette commande existe. Une animation peut être
     présente, en cours, à la bonne durée — et parfaitement invisible, parce
     que son amplitude est plate. C'est exactement ce qu'un rapport
     d'instantané ne peut PAS dire, et c'est le défaut que l'utilisateur
     décrit : « ça ne clignote pas », sans que rien ne paraisse cassé.

     ON APLATIT LES ARRÊTS SANS TOUCHER À L'ANIMATION : même nom, même durée,
     même état « running ». Seule l'amplitude disparaît. */
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.id = 'aplatir';
    st.textContent = '@keyframes tse-fresh-pulse {'
      + '0%, 100% { opacity: 1; transform: scaleX(1); }'
      + '50% { opacity: 1; transform: scaleX(1); } }';
    document.head.appendChild(st);
  });
  await wait(page, 200);
  const plat = await page.evaluate(async () => ({
    rapport: window.tse.panneau.rapport().page.battement,
    mesure: await window.tse.battement(),
  }));
  ok('une animation qui tourne mais ne montre rien est NOMMÉE comme telle',
     plat.rapport.etat === 'running' && /AMPLITUDE PLATE/.test(plat.mesure.verdict),
     JSON.stringify({ etat: plat.rapport.etat, verdict: plat.mesure.verdict,
                      rapport: plat.mesure.rapport }));
  await page.evaluate(() => document.getElementById('aplatir').remove());
  await wait(page, 200);

  /* ── SITUATION 4 : LE RÉGLAGE SYSTÈME NE CHANGE PLUS RIEN ────────────────
     CETTE SITUATION A CHANGÉ DE SENS EN 4.14, et l'assertion avec elle. Le
     bloc « prefers-reduced-motion » a été retiré sur demande : « retire le CSS
     qui réduit les animations sur Chrome ; sur Firefox il n'y est pas et c'est
     parfait ». Les deux navigateurs ne rendaient pas la même chose parce qu'un
     seul relayait le réglage du système.

     ON NE SE CONTENTE PAS DE RETIRER L'ANCIENNE ASSERTION : on exige
     l'INVARIANCE, qui est plus forte. La barre doit battre EXACTEMENT pareil
     que le système demande moins de mouvement ou non — sans quoi il resterait
     quelque part une règle qu'on croirait partie. */
  const avant = await page.evaluate(async () => await window.tse.battement());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wait(page, 300);
  const calme = await page.evaluate(async () => ({
    rapport: window.tse.panneau.rapport().page,
    mesure: await window.tse.battement(),
  }));
  ok('le navigateur dit bien que le mouvement réduit est demandé',
     calme.rapport.mouvementReduit === true && calme.rapport.battement.animations === 1,
     JSON.stringify(calme.rapport.battement));
  /* L'ASSERTION QUI TIENT LE RETRAIT : même verdict, même amplitude. Remettre
     le bloc de mouvement réduit fait diverger les deux et la fait tomber. */
  ok('…et la barre bat exactement comme sans ce réglage',
     calme.mesure.verdict === avant.verdict
     && Math.abs(calme.mesure.rapport - avant.rapport) < 0.25,
     JSON.stringify({ avant: avant.verdict, avantRapport: avant.rapport,
                      apres: calme.mesure.verdict, apresRapport: calme.mesure.rapport }));
  await page.close();
});

/* ═════════ LA CARTE ET LA FRISE DISENT LE MÊME NOMBRE ════════════════════
   DEUX DÉFAUTS SIGNALÉS ENSEMBLE, ET C'EST LA MÊME DURÉE QUI EST EN CAUSE.

   1) « LE TEMPS SUR LA CARTE NE SE MET PAS AUTOMATIQUEMENT À JOUR — IL SE MET
   QUAND ON PASSE LA SOURIS. » Capture à l'appui : une chaîne à « 10h15 », puis
   « 57h32 » dès l'aperçu ouvert. Ce n'était PAS un défaut de rafraîchissement,
   et c'est pour cela que le minuteur de la carte n'y pouvait rien : il faisait
   battre la bonne mécanique sur la mauvaise origine. Une coupure survenue
   AVANT l'ouverture de la page n'est dans aucune mémoire — ni la nôtre, qui
   n'existait pas, ni celle de Twitch, qui ne sert que le tronçon courant.
   Seule l'archive le dit, et la sonde qui la lit ne partait qu'au survol.

   2) « BEAUCOUP DE CARTES ONT ENVIRON UNE MINUTE DE DÉCALAGE AVEC
   PRÉCÉDEMMENT. » La cause tient en un nombre : CATEGORY_TRAIL_TOLERANCE vaut
   QUATRE-VINGT-DIX SECONDES. `inconnuMs` mesure la part non observée du
   direct ; sous la tolérance on la met à zéro — à juste titre, une seconde de
   hachuré ne dit rien — mais on la mettait à zéro SANS LA RENDRE À PERSONNE.
   Le total de la frise vaut `inconnuMs + Σ segments` : cette part disparaissait
   donc du total, tandis que la carte, qui compte depuis l'origine, ne perdait
   rien. Deux durées pour un même direct, l'écart valant l'oubli.

   CE SCÉNARIO MESURE LES DEUX, ET LE SECOND EXIGE DEUX DÉCORS : un écart
   au-dessus de la tolérance, qui passait déjà, et un écart en dessous, qui est
   le cas signalé. Sans le premier, on ne saurait pas si le correctif a cassé
   la part non observée légitime. */
scenario('142. La durée d\'un direct — la carte et la frise disent le même nombre', async () => {

  /* ── 1. L'ORIGINE SANS SURVOL ────────────────────────────────────────── */
  {
    const page = await fresh();
    await page.evaluate(() => {
      const neuf  = new Date(Date.now() - 60_000).toISOString();          // tronçon : 1 min
      const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();    // archive : 5 h
      window.__fx = { revenu: { id: 'r1', sid: 's-r1', createdAt: neuf,
                                viewers: 900, game: 'VALORANT', tags: [] } };
      /* La PREMIÈRE archive est celle du direct en cours ; c'est la SECONDE
         qui raccorde. Le trou visé est de 1,2 s — cf. le scénario 102 pour la
         raison de ce chiffre : `lengthSeconds` est un entier de secondes. */
      window.__vodRecent = {
        revenu: [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] },
        ],
      };
      window.__addCard('revenu', 'VALORANT', '900');
    });
    /* ON N'OUVRE JAMAIS L'APERÇU DE CETTE CARTE, et c'est tout le scénario :
       la durée doit être juste sans que personne ne la survole. */
    await attendre(page, () => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'revenu');
      return /h/.test(c?.querySelector('.tse-uptime')?.textContent || '');
    }, 12_000);
    const vu = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'revenu');
      const r = window.tse.panneau.rapport().reseau.chapitres.reprise;
      return { duree: c?.querySelector('.tse-uptime')?.textContent || '',
               survols: window.tse.panneau.rapport().frise.survols,
               sondes: r.sondes, adoptees: r.adoptees };
    });
    /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la sonde rendue au seul
       survol — la carte affiche « 1m » au lieu de « 5h00 ». */
    ok('la carte porte la durée du direct entier sans qu\'on l\'ait survolée',
       /^5h/.test(vu.duree), JSON.stringify(vu));
    /* ET C'EST BIEN SANS SURVOL : sans ce témoin, l'assertion ci-dessus
       passerait aussi le jour où un survol se glisserait dans le décor. */
    ok('…et aucun survol n\'a eu lieu — c\'est la sonde du lot qui a servi',
       vu.survols === 0 && vu.sondes >= 1 && vu.adoptees >= 1, JSON.stringify(vu));
    await page.close();
  }

  /* ── 2. LA CARTE ET LA FRISE, AU MÊME NOMBRE ─────────────────────────── */
  {
    const page = await fresh();
    await page.evaluate(() => {
      const h3    = new Date(Date.now() - 3 * 3600_000).toISOString();
      const court = new Date(Date.now() - 3 * 3600_000 - 60_000).toISOString();
      window.__fx = {
        /* ÉCART LARGE : le premier chapitre tombe une heure après le départ,
           bien au-dessus de la tolérance. La part non observée est réelle, et
           elle doit le rester — c'est le témoin de non-régression. */
        large: { id: 'a1', sid: 's-a1', createdAt: h3, viewers: 900, game: 'Rust', tags: [] },
        /* ÉCART SERRÉ : une minute, SOUS les quatre-vingt-dix secondes de
           tolérance. C'est le cas signalé, et lui seul. */
        serre: { id: 'a2', sid: 's-a2', createdAt: court, viewers: 800, game: 'Rust', tags: [] },
      };
      window.__vod = {
        large: { chapitres: [{ pos: 0, jeu: 'Just Chatting' }, { pos: 3600_000, jeu: 'Rust' }] },
        serre: { chapitres: [{ pos: 60_000, jeu: 'Rust' }] },
      };
      window.__addCard('large', 'Rust', '900');
      window.__addCard('serre', 'Rust', '800');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 2, 12_000);
    await wait(page, 1500);

    const mesurer = async (login) => {
      await hoverLogin(page, login);
      await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
      await wait(page, 300);
      const r = await page.evaluate((l) => {
        const c = [...document.querySelectorAll('.side-nav-card')]
          .find((x) => x.dataset.tseLogin === l);
        return { carte: c?.querySelector('.tse-uptime')?.textContent || '',
                 frise: document.querySelector('.tse-preview__frise-total')?.textContent || '' };
      }, login);
      await page.evaluate((l) => {
        [...document.querySelectorAll('.side-nav-card')]
          .find((x) => x.dataset.tseLogin === l)
          ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
      }, login);
      await attendre(page,
        () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 4000);
      return r;
    };

    const large = await mesurer('large');
    const serre = await mesurer('serre');
    /* LE TÉMOIN D'ABORD : un écart franc passait déjà, et doit continuer. */
    ok('au-dessus de la tolérance, la carte et la frise s\'accordaient déjà',
       large.carte === large.frise && /^3h/.test(large.carte), JSON.stringify(large));
    /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — le filet non rendu au premier
       segment — « carte 3h01 » contre « frise 3h00 ». */
    ok('…et sous la tolérance elles s\'accordent aussi, ce qui n\'était pas le cas',
       serre.carte === serre.frise && /^3h01/.test(serre.carte), JSON.stringify(serre));
    await page.close();
  }

  /* ── 3. TOUTES LES CARTES, ET PAS SEULEMENT LES PREMIÈRES ─────────────────
     LE DÉFAUT QUE CE BLOC TIENT. Le lot choisissait ses sondes AVANT les
     gardes de la sonde, sur le seul critère « cette chaîne a un direct ».
     L'ordre du lot étant celui de la liste, donc stable, le budget retombait
     à chaque cycle sur LES MÊMES chaînes — déjà sondées, refusées en une
     ligne — et plus aucune origine n'était apprise après le premier relevé.

     IL FAUT PLUS DE CARTES QUE LE BUDGET D'UN LOT, sans quoi le défaut
     n'existe pas : c'est pourquoi le bloc 1, avec sa chaîne unique, passait
     déjà. Quatorze pour un budget de douze — le rapport de terrain en portait
     vingt-quatre, et c'est le même dépassement. Le décompte du budget se lit
     donc ici : ce bloc tombe si RECONNECT_PROBE_PER_BATCH atteint quatorze
     sans que la sélection soit corrigée, ce qui est exactement ce qu'on veut
     qu'il dise — la couverture ne doit pas dépendre du budget d'un lot. */
  {
    const page = await fresh();
    const N = 20;
    /* ── ON ATTEND QUE LE VOILE SOIT TOMBÉ, ET C'EST LE SUJET ─────────────
       Ce bloc mesure la cadence de CROISIÈRE. Sous le voile, la sonde dispose
       d'une bourse à part, dépensée d'un coup (cf. scénario 144) : y mesurer
       la croisière reviendrait à reprocher à la règle de ne pas s'appliquer là
       où elle ne s'applique pas. Le banc l'a pris tout seul — « pointe 20 »
       alors que la croisière en permet douze. */
    await attendre(page, () => !document.body.classList.contains('tse-loading'), 12_000);
    await page.evaluate((n) => {
      const neuf  = new Date(Date.now() - 60_000).toISOString();          // tronçon : 1 min
      const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();    // archive : 5 h
      window.__fx = {};
      window.__vodRecent = {};
      for (let i = 0; i < n; i++) {
        const l = 'revenu' + i;
        window.__fx[l] = { id: 'r' + i, sid: 's-r' + i, createdAt: neuf,
                           viewers: 900 - i, game: 'VALORANT', tags: [] };
        // Même raccord que le bloc 1 : trou de 1,2 s entre l'archive d'avant
        // et le départ du tronçon courant (cf. scénario 102).
        window.__vodRecent[l] = [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] },
        ];
        window.__addCard(l, 'VALORANT', String(900 - i));
      }
    }, N);
    /* AUCUN SURVOL ICI NON PLUS, et plusieurs cycles de relevé pour laisser
       au défaut toutes ses chances : s'il suffisait d'attendre, il n'y aurait
       rien à corriger. */
    await attendre(page, () => {
      const cs = [...document.querySelectorAll('.side-nav-card')]
        .filter((x) => /^revenu\d+$/.test(x.dataset.tseLogin || ''));
      return cs.length >= 20
        && cs.every((c) => /^5h/.test(c.querySelector('.tse-uptime')?.textContent || ''));
    }, 15_000);
    const vu = await page.evaluate(() => {
      const cs = [...document.querySelectorAll('.side-nav-card')]
        .filter((x) => /^revenu\d+$/.test(x.dataset.tseLogin || ''));
      const r = window.tse.panneau.rapport().reseau.chapitres.reprise;
      /* LA FORME ET LA CADENCE DES REQUÊTES, et pas seulement leur résultat.
         Voir plus bas pourquoi l'une et l'autre sont tenues ici. */
      const envois = (window.__calls || [])
        .filter((a) => (a.names || []).includes('TseVodRecent'));
      const lots = envois.map((a) => a.names.filter((n) => n === 'TseVodRecent').length);
      /* ── ET ON ÉCARTE CE QUI EST PARTI SOUS LE VOILE ───────────────────
         Ce bloc attend la chute du voile avant de poser ses cartes, et cela
         suffisait… jusqu'au jour où un second cycle s'est intercalé sur un
         banc chargé : « pointe 16 » là où la croisière en permet douze, sans
         qu'aucune règle n'ait été enfreinte — la bourse du voile a la sienne.
         L'assertion épousait donc une hypothèse au lieu de mesurer un fait.
         Le harnais date désormais chaque appel de l'état du voile, et on ne
         garde que la croisière : ce qu'on prétend mesurer. */
      const croisiere = envois.filter((a) => !a.voile);
      /* LA POINTE : combien de sondes ont tenu dans la fenêtre la plus
         chargée. C'est exactement la grandeur que la règle borne, et elle ne
         se lit pas dans une liste — d'où l'horodatage posé par le harnais.
         SUR 1,8 s, ET NON LES DEUX SECONDES DE LA FENÊTRE : l'extension compte
         au départ, le harnais à l'arrivée, et il n'y a que vingt
         millisecondes de marge entre deux fenêtres. Un à-coup de quarante sur
         la première sonde, et l'on lisait « pointe 13 » pour douze départs. */
      const ts = croisiere.map((a) => a.t).sort((x, y) => x - y);
      let pointe = 0;
      for (let i = 0; i < ts.length; i++) {
        const dans = ts.filter((t) => t >= ts[i] && t < ts[i] + 1800).length;
        if (dans > pointe) pointe = dans;
      }
      return { durees: cs.map((c) => c.querySelector('.tse-uptime')?.textContent || ''),
               survols: window.tse.panneau.rapport().frise.survols,
               sondes: r.sondes, adoptees: r.adoptees, differees: r.differees,
               plusGrosLot: lots.length ? Math.max(...lots) : 0, lots: lots.length,
               enCroisiere: croisiere.length, pointe };
    });
    /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — le budget pris avant les
       gardes — douze cartes sur vingt affichent « 5h00 », les huit autres
       restent à « 1m », indéfiniment. */
    ok('les vingt cartes portent la durée du direct entier, pas seulement les premières',
       vu.durees.length === 20 && vu.durees.every((d) => /^5h/.test(d)), JSON.stringify(vu));
    /* ET LE COMPTE LE DIT AUSSI : vingt sondes parties, vingt origines
       adoptées, zéro survol. Sans ce témoin, l'assertion ci-dessus passerait
       le jour où les durées viendraient d'ailleurs. */
    ok('…apprises par le lot, sans un seul survol',
       vu.survols === 0 && vu.sondes >= 20 && vu.adoptees >= 20,
       JSON.stringify({ ...vu, durees: undefined }));
    /* ── ET CHACUNE DANS SA PROPRE REQUÊTE ────────────────────────────────
       CE QUE LE DÉCOR NE PEUT PAS MONTRER, ET QU'IL FAUT DONC ÉCRIRE. Le
       harnais répond à tout, groupé ou non : les deux formes y passent au
       vert. Le terrain, lui, en refuse une, et deux rapports l'ont chiffré —
       une opération par requête, 8 sondes servies sur 8 ; douze par requête,
       5 sur 48, le reste en « service error ». Aucune origine apprise.

       CETTE ASSERTION NE MESURE DONC PAS UN COMPORTEMENT, ELLE TIENT UNE
       FORME. Elle existe pour qu'on ne regroupe pas une seconde fois, un jour
       où l'idée paraîtra de nouveau économique — et elle dira alors, au banc
       et non chez l'utilisateur, que la forme a changé. */
    ok('…et chaque sonde part dans sa propre requête, comme le terrain l\'exige',
       vu.lots >= 20 && vu.plusGrosLot === 1,
       JSON.stringify({ lots: vu.lots, plusGrosLot: vu.plusGrosLot }));
    /* ── ET SIX PAR FENÊTRE DE TEMPS, NON PAR LOT ─────────────────────────
       « SIX PAR LOT » VOULAIT DIRE « SIX PAR CYCLE », et ce n'est pas ce que
       ça disait. Un lot part dès qu'une carte réclame une chaîne inconnue du
       cache — donc bien plus souvent qu'un cycle, et sans répit en Top
       Chaînes. Le rapport de terrain l'a chiffré : une sonde toutes les deux
       secondes, et Twitch qui en refusait un tiers.

       CE QUE CETTE ASSERTION MESURE EST LA CADENCE, et rien d'autre : la
       fenêtre la plus chargée de tout le scénario. Elle a demandé un
       horodatage au harnais, parce qu'une cadence ne se lit pas dans une
       liste d'appels. Mutant — le budget repris par lot — « pointe 14 » là où
       la règle en permet six. */
    ok('…et la fenêtre de temps borne la cadence, que le lot soit gros ou non',
       vu.pointe <= 12 && vu.differees > 0 && vu.enCroisiere >= 12,
       JSON.stringify({ pointe: vu.pointe, differees: vu.differees,
                        enCroisiere: vu.enCroisiere }));
    await page.close();
  }

  /* ── 4. UNE MINUTE D'ÉCART ENTRE DEUX NOMBRES QUI SONT LE MÊME ────────────
     SIGNALÉ AINSI : « beaucoup de cartes ont environ une minute de décalage
     avec la partie Précédemment ». LA CAUSE TIENT EN UN VERBE : le total de
     la frise s'ARRONDISSAIT là où la carte TRONQUE, alors que les deux
     mesurent le même écart à maintenant. Un direct portait donc deux durées,
     à deux centimètres l'une de l'autre.

     LE RETARD D'AFFICHAGE, LUI, A ÉTÉ ÉCARTÉ PAR LA MESURE. Le compteur ne
     bat qu'à la minute, ce qui semblait un second coupable — mais chaque
     balayage réécrit la durée depuis le dataset (cf. applyChannelData), et
     REFRESH_TICK en programme un toutes les cinq secondes. La carte n'est
     donc jamais en retard de plus de cinq secondes sur elle-même, et on n'a
     rien changé de ce côté-là.

     LA PHASE EST CHOISIE, ET NON SUBIE. L'écart n'existe qu'au-delà de la
     demi-minute — en deçà, arrondi et troncature tombent sur le même nombre
     et le défaut se cache. Le décor pose donc le départ quarante secondes
     après une minute pleine : la mesure a lieu une ou deux secondes plus
     tard, et il reste dix-huit secondes de marge avant que la phase ne
     change de camp. */
  {
    const page = await fresh();
    await page.evaluate(() => {
      window.__fx = { phase: { id: 'p1', sid: 's-p1', viewers: 900, game: 'Rust', tags: [],
                               createdAt: new Date(Date.now() - 3 * 3600_000 - 40_000).toISOString() } };
      window.__vod = { phase: { chapitres: [{ pos: 0, jeu: 'Rust' }] } };
      window.__addCard('phase', 'Rust', '900');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
    await attendre(page, () => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'phase');
      return /^3h00/.test(c?.querySelector('.tse-uptime')?.textContent || '');
    }, 9000);
    await hoverLogin(page, 'phase');
    await attendre(page, () => !!document.querySelector('.tse-preview__frise'), 9000);
    await wait(page, 300);
    const vu = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'phase');
      /* LA LIGNE DE LÉGENDE DE LA CATÉGORIE EN COURS. Le décor n'en a qu'une,
         et elle couvre donc tout le direct : ce qu'elle annonce EST le total,
         et les deux se lisent l'un sous l'autre. */
      const encours = document.querySelector(
        '.tse-preview__frise-ligne--encours .tse-preview__frise-duree');
      return { carte: c?.querySelector('.tse-uptime')?.textContent || '',
               frise: document.querySelector('.tse-preview__frise-total')?.textContent || '',
               ligne: (encours?.textContent || '').split('·')[0].trim() };
    });
    /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — le total rendu par
       `formatDuree` — « carte 3h00 » contre « frise 3h01 ». */
    ok('passé la demi-minute, la frise ne prend pas une minute d\'avance sur la carte',
       vu.carte === vu.frise && /^3h00/.test(vu.carte), JSON.stringify(vu));
    /* ── ET LA LIGNE DU DESSOUS COMPTE COMME LES DEUX AUTRES ───────────────
       SECOND RAPPORT, sur la même capture : « le uptime sur la carte est
       pareil que celui à côté de Précédemment, cependant on peut voir une
       différence d'une minute sur le temps en dessous de la frise ». La 4.15.2
       n'avait corrigé que le TOTAL ; la ligne de la catégorie en cours, elle,
       arrondissait encore — et sur une frise à une seule catégorie, cette
       ligne est le total. Mutant — la ligne rendue par `formatDuree` —
       « frise 3h00 » contre « ligne 3h01 ». */
    ok('…et la ligne de la catégorie en cours non plus, elle qui EST ce total',
       vu.ligne === vu.frise && /^3h00/.test(vu.ligne), JSON.stringify(vu));
    await page.close();
  }
});

/* ═════════ LA CARTE SPONSORISÉE, RANGÉE PAR SES PIÈCES ════════════════════
   SIGNALÉ PAR DEUX CAPTURES, sur une carte « Sponsorisé • <marque> » en
   co-stream.
     — 4.21.2 : l'avatar et le compteur côte à côte en colonne 1, le pseudo et
       la catégorie empilés en colonne 2, la colonne 3 vide ; et un rapport qui
       comptait cette carte dans `sansNom`.
     — 4.21.3 : la grille en place, « mieux mais pas parfait » : le pseudo 6 px
       plus à gauche que ses voisines, 24 px entre pseudo et catégorie au lieu
       de 17, et une carte haute de près de deux rangées.

   LE DÉCOR EST LE DOM RÉEL de la carte, relevé sur Twitch par l'utilisateur,
   noms inventés. Sa mise en page native est MODÉLISÉE dans page.html : le
   « !important » qui faisait perdre les règles d'avant, et les marges propres
   à la carte sponsorisée. Une carte ORDINAIRE est modélisée ici, à la manière
   de Twitch — rangée de 42 px, avatar de 30, texte à 10 px de lui — et c'est
   contre elle que « parfaite » se mesure : au pixel, pièce par pièce. */
scenario('166. La carte sponsorisée — une carte ordinaire, au pixel', async () => {

  const page = await fresh();
  /* Un abonnement connu d'avance, pour qu'une carte DORÉE puisse se trouver
     devant la carte ordinaire au second temps (cf. plus bas). */
  await page.evaluate(() => localStorage.setItem('tse:subs', JSON.stringify({ dore: [3, Date.now()] })));
  await page.reload();
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = `
      #cards { width: 240px; }
      .side-nav-card__link:not(.side-nav-card__link--promoted-followed) {
        display: flex; align-items: center; box-sizing: border-box; height: 42px; padding: 0 10px; }
      .side-nav-card__avatar { flex-shrink: 0; }
      .side-nav-card__avatar .tw-avatar, .side-nav-card__avatar img { display: block; width: 30px; height: 30px; }
      .mainblock { flex: 1; min-width: 0; padding-left: 10px; }
      .mainblock .metacell { align-items: center; }
      .metacell > [data-a-target="side-nav-card-metadata"] { min-width: 0; }
      .side-nav-card__metadata p { font-family: Arial, sans-serif; }
      .side-nav-card__metadata p[data-a-target="side-nav-title"] {
        font-size: 14px; font-weight: 700; line-height: 17px; }
      .side-nav-card__metadata p[title] { font-size: 13px; line-height: 17px; margin-top: 2px;
                                           color: rgb(173, 173, 184); }
      .metacell .side-nav-card__live-status { min-height: 0; margin-left: 6px; }`;
    document.head.appendChild(st);
    const h = new Date(Date.now() - 58 * 60_000).toISOString();
    window.__fx = {
      soleil: { id: '71', createdAt: h, viewers: 3100, game: 'Just Chatting', tags: [] },
      lune:   { id: '72', createdAt: h, viewers: 900,  game: 'Just Chatting', tags: [] },
      etoile: { id: '73', createdAt: h, viewers: 1200, game: 'Minecraft', tags: [] },
      duo:    { id: '74', createdAt: h, viewers: 9000, game: 'Valorant', tags: [] },
      vide:   { id: '75', createdAt: h, viewers: 8000, game: null, tags: [] },
      dore:   { id: '76', createdAt: h, viewers: 7000, game: 'Minecraft', tags: [] },
      jour:   { id: '77', createdAt: h, viewers: 6000, game: 'Minecraft', tags: [],
                title: 'SUBATHON JOUR 3 — on continue' },
    };
    window.__addPromotedCard('soleil', 'Discussions', '3,1 k', 'Savonia');
    window.__addPromotedCard('lune', null, '900', 'Savonia');
  });
  await attendre(page, () => ['soleil', 'lune'].every((l) =>
    !!document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`)), 15_000);
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
  await wait(page, 500);

  /* Chaque pièce par rapport au LIEN de sa carte : [gauche, haut, largeur,
     hauteur], et la typographie des deux lignes. Les mêmes lectures pour la
     carte sponsorisée et pour l'ordinaire. */
  const geo = (login) => page.evaluate((l) => {
    const c = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    if (!c) return null;
    const a = c.querySelector('a');
    const lr = a.getBoundingClientRect();
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
      return [b.left - lr.left, b.top - lr.top, b.width, b.height].map((v) => Math.round(v * 10) / 10); };
    const t = (e) => { if (!e) return null; const st = getComputedStyle(e);
      return [st.fontSize, st.fontWeight, st.lineHeight, st.color, st.fontFamily, st.letterSpacing].join(' '); };
    const nom = c.querySelector('p.tse-nom');
    const cat = c.querySelector('p[title]:not(.tse-nom)');
    const statut = c.querySelector('.side-nav-card__live-status');
    /* L'écart entre le BLOC de texte — la boîte de métadonnées d'une carte
       ordinaire, la cellule du pseudo d'une carte rangée — et le compteur.
       C'est lui qui borne une ellipse ; un bord droit ne se comparerait pas,
       les deux compteurs n'ayant pas la même largeur. */
    const bloc = c.querySelector('[data-a-target="side-nav-card-metadata"]') || nom;
    const vu = (sel) => { const e = c.querySelector(sel); return !!e && e.getClientRects().length > 0; };
    return {
      largeur: Math.round(lr.width), hauteur: Math.round(lr.height * 10) / 10,
      avatar: r(c.querySelector('.tw-avatar')), nom: r(nom), cat: r(cat), statut: r(statut),
      statutDroite: statut ? Math.round((lr.right - statut.getBoundingClientRect().right) * 10) / 10 : null,
      blocStatut: bloc && statut ? Math.round((statut.getBoundingClientRect().left
        - bloc.getBoundingClientRect().right) * 10) / 10 : null,
      typoNom: t(nom), typoCat: t(cat),
      tseNom: !!c.querySelector('[class*="promoted-followed-card__title"] p.tse-nom'),
      gabarit: c.classList.contains('tse-promu-gabarit'),
      // Par leur place, comme le produit : l'alt se traduit (cf. 205).
      decor: vu('[class*="promoted-followed-card__sponsorship"]') || vu('.tw-avatar ~ img')
             || vu('.tw-avatar ~ div'),
    };
  }, login);

  /* ── PREMIER TEMPS : AUCUNE CARTE ORDINAIRE À MESURER ────────────────────
     La grille de la 4.21.2 sert de repli : les pièces en trois colonnes, sur
     les marges de Twitch. C'est aussi le décor de la première capture, et
     c'est donc ici que le rapport doit savoir la reconnaître. */
  const s0 = await geo('soleil');
  const l0 = await geo('lune');
  const x = (m, k, i) => m?.[k]?.[i];
  const troisColonnes = (m) => !!m?.avatar && !!m?.nom && !!m?.statut
    && x(m, 'nom', 0) - (x(m, 'avatar', 0) + x(m, 'avatar', 2)) >= 6
    && x(m, 'nom', 0) - (x(m, 'avatar', 0) + x(m, 'avatar', 2)) <= 14
    && x(m, 'statut', 0) >= x(m, 'nom', 0) + x(m, 'nom', 2) - 1 && m.statutDroite <= 12;
  /* Mutant — la carte sponsorisée oubliée par cardNameEl — le rapport retombe
     à `sansNom`, et rien ne se range. */
  ok('la carte sponsorisée a une ligne de pseudo, comme les autres',
     !!s0?.tseNom && !!l0?.tseNom, JSON.stringify({ soleil: s0?.tseNom, lune: l0?.tseNom }));
  /* Mutant — le « !important » retiré de l'aplatissement — la première
     capture, trait pour trait : le compteur collé à l'avatar, la catégorie
     sous lui. */
  ok('…sans carte ordinaire à mesurer, ses pièces se rangent quand même en trois colonnes',
     troisColonnes(s0) && !s0.gabarit && !!s0.cat && Math.abs(x(s0, 'cat', 0) - x(s0, 'nom', 0)) <= 1
     && x(s0, 'cat', 1) < x(s0, 'avatar', 1) + x(s0, 'avatar', 3),
     JSON.stringify(s0));
  /* Mutant — la rangée unique du pseudo sans catégorie retirée — il reste
     collé en haut de l'avatar au lieu d'être centré dessus. */
  ok('…et sans catégorie, le pseudo se centre sur l\'avatar',
     troisColonnes(l0) && Math.abs((x(l0, 'nom', 1) + x(l0, 'nom', 3) / 2)
                                   - (x(l0, 'avatar', 1) + x(l0, 'avatar', 3) / 2)) <= 2,
     JSON.stringify(l0));
  ok('…et le décor publicitaire reste masqué : bandeau, logo, croix',
     s0?.decor === false && l0?.decor === false, JSON.stringify({ s: s0?.decor, l: l0?.decor }));

  /* LA MARQUE N'EST PAS PERDUE : l'aperçu la dit, et c'est pour cela qu'on
     peut la retirer de la carte. */
  await hoverLogin(page, 'soleil');
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 8000);
  const badges = await page.evaluate(() =>
    [...document.querySelectorAll('.tse-preview__badge')].map((b) => b.textContent.trim()));
  ok('…et l\'aperçu dit toujours qui sponsorise',
     badges.includes('Sponsorisé par Savonia'), JSON.stringify(badges));
  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="soleil"]')
    ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })));

  /* LE RAPPORT VOIT LA CARTE, ET VOIT LA CAPTURE. Deux relevés : la carte
     rangée, puis la même carte où une feuille plus forte que la nôtre rend
     leur « flex » aux deux blocs de Twitch qui le portaient — ce qui s'est
     passé sur le terrain. Le second doit dire « aplatis < plats » et
     « categorieSousAvatar », sans quoi ce bloc ne saurait pas reconnaître, sur
     la vraie page, le défaut qu'il mesure. */
  const promues = () => page.evaluate(() => window.tse.panneau.rapport().promues);
  const bon = await promues();
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.id = 'force-twitch';
    st.textContent = 'html body .side-nav-card .ljZXzA.tse-promu-plat, '
      + 'html body .side-nav-card .geLFjm.tse-promu-plat { display: flex !important; }';
    document.head.appendChild(st);
  });
  await wait(page, 100);
  const casse = await promues();
  await page.evaluate(() => document.getElementById('force-twitch').remove());
  const lignes = Object.values(bon?.squelette || {});
  ok('le rapport compte les cartes sponsorisées, rangées et aplaties',
     bon?.cartes === 2 && bon.formees === 2 && bon.gabarits === 0 && bon.sansNom === 0 && bon.plats > 0
     && bon.aplatis === bon.plats && bon.categorieSousAvatar === 0,
     JSON.stringify({ ...bon, squelette: lignes.length }));
  ok('…et il reconnaît la capture quand une feuille plus forte défait la nôtre',
     casse?.plats === bon.plats && casse.aplatis === casse.plats - 4
     && casse.categorieSousAvatar === 1,
     JSON.stringify({ ...casse, squelette: undefined }));
  /* LE SQUELETTE NE DIT RIEN DE PERSONNEL : ni le pseudo, ni la marque, ni
     une adresse — des balises et des classes stables. */
  ok('…et son squelette porte la structure, sans un mot de texte',
     lignes.length >= 10 && lignes.some((y) => y.includes('side-nav-promoted-followed-card__title'))
     && lignes.every((y) => !/soleil|Savonia|https?:/.test(y)),
     JSON.stringify(lignes.slice(0, 6)));
  /* DANS L'ORDRE DU DOCUMENT, le lien d'abord. Trouvé à la 4.23.0 : à clés
     de deux chiffres, JavaScript rangeait « 10 », « 11 »… EN TÊTE de l'objet,
     et un squelette de plus de neuf nœuds se lisait à partir du dixième. */
  ok('…lu dans l\'ordre du document, à partir du lien',
     lignes.length >= 10 && lignes[0].startsWith('a.side-nav-card__link')
     && lignes.slice(1).every((y) => y.startsWith('· ')),
     JSON.stringify(Object.keys(bon?.squelette || {}).slice(0, 4)));

  /* ── SECOND TEMPS : UNE CARTE ORDINAIRE ARRIVE ───────────────────────────
     Elle sert de gabarit, et la carte sponsorisée doit lui être identique AU
     PIXEL : hauteur, avatar, pseudo, catégorie, compteur, et la typographie
     des deux lignes. C'est l'assertion qui porte la seconde capture.

     ET ELLE ARRIVE DERNIÈRE, derrière trois cartes qui n'en sont pas une —
     un co-stream (trois lignes), une chaîne sans catégorie (pseudo centré),
     une chaîne abonnée (pseudo doré) — que le gabarit doit passer : en
     mesurer une, c'est copier sa décoration sur la carte sponsorisée. Et
     derrière un subathon, qui, lui, CONVIENT : sa pastille tient dans
     l'interligne, et c'est lui qui sert de gabarit. L'égalité avec la carte
     ordinaire le prouve au pixel. */
  await page.evaluate(() => {
    window.__costreamHost = { duo: 'hote' };
    window.__addCard('duo', 'Valorant', '9 000');
    window.__addCard('vide', null, '8 000');
    window.__addCard('dore', 'Minecraft', '7 000');
    window.__addCard('jour', 'Minecraft', '6 000');
    window.__addCard('etoile', 'Minecraft', '1 200');
  });
  await attendre(page, () => ['duo', 'vide', 'dore', 'jour', 'etoile'].every((l) =>
    !!document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`))
    && !!document.querySelector('.side-nav-card[data-tse-login="dore"].tse-sub')
    && !!document.querySelector('.side-nav-card[data-tse-login="jour"][data-tse-subathon-day]')
    && !!document.querySelector('.side-nav-card[data-tse-login="soleil"].tse-promu-gabarit'), 15_000);
  await wait(page, 500);
  /* LA PRÉMISSE : les quatre cartes de devant portent bien ce qui les écarte.
     Sans elle, les mutants des exclusions ne mesureraient rien. */
  const devant = await page.evaluate(() => {
    const c = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    const ordre = [...document.querySelectorAll('.side-nav-card')].map((x) => x.dataset.tseLogin);
    return { duo: !!c('duo')?.querySelector('img[alt^="Co-stream"]'),
             vide: !!c('vide') && !c('vide').querySelector('p[title]'),
             dore: !!c('dore')?.classList.contains('tse-sub'),
             jour: !!c('jour')?.dataset.tseSubathonDay,
             avant: ['duo', 'vide', 'dore', 'jour'].every((l) => ordre.indexOf(l) < ordre.indexOf('etoile')) };
  });
  ok('…quatre cartes décorées la précèdent : co-stream, sans catégorie, abonnée, et un subathon',
     Object.values(devant).every(Boolean), JSON.stringify(devant));
  const e = await geo('etoile');
  const s = await geo('soleil');
  const l = await geo('lune');
  const pareil = (a, b) => Array.isArray(a) && Array.isArray(b)
    && a.every((v, i) => Math.abs(v - b[i]) <= 1);
  const ecarts = (m) => ({
    hauteur: [m?.hauteur, e?.hauteur], avatar: [m?.avatar, e?.avatar],
    nom: [m?.nom, e?.nom], cat: [m?.cat, e?.cat],
    statut: [[x(m, 'statut', 1), m?.statutDroite], [x(e, 'statut', 1), e?.statutDroite]],
    blocStatut: [m?.blocStatut, e?.blocStatut] });
  /* Mutants — une valeur du gabarit ignorée (la hauteur, la marge d'un
     enrobage, l'écart de l'avatar au pseudo, l'interligne) — la seconde
     capture, à l'une de ses mesures près. */
  ok('avec une carte ordinaire à mesurer, la carte sponsorisée lui est identique au pixel',
     !!s?.gabarit && Math.abs(s.hauteur - e.hauteur) <= 1 && pareil(s.avatar, e.avatar)
     && pareil(s.nom?.slice(0, 2), e.nom?.slice(0, 2)) && Math.abs(x(s, 'nom', 3) - x(e, 'nom', 3)) <= 1
     && pareil(s.cat?.slice(0, 2), e.cat?.slice(0, 2)) && Math.abs(x(s, 'cat', 3) - x(e, 'cat', 3)) <= 1
     && Math.abs(x(s, 'statut', 1) - x(e, 'statut', 1)) <= 1
     && Math.abs(s.statutDroite - e.statutDroite) <= 1
     && Math.abs(s.blocStatut - e.blocStatut) <= 1,
     JSON.stringify(ecarts(s)));
  /* LE PAS DE LA RANGÉE, et pas seulement la carte. Une marge qui fuit hors
     de la carte — marge d'enrobage fusionnée à travers un lien sans
     rembourrage — ne déplace rien DANS la carte : elle écarte la suivante.
     Mesuré de la carte précédente à la suivante, contre une carte ordinaire.
     Mutant — la marge de l'enrobage laissée à Twitch — deux pixels de trop. */
  const pas = await page.evaluate(() => {
    /* La carte SUIVANTE À L'ÉCRAN, et non dans l'ordre d'insertion : le tri
       par spectateurs range les cartes à sa guise. */
    const tops = [...document.querySelectorAll('.side-nav-card')]
      .map((c) => c.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top)
      .sort((u, v) => u - v);
    /* De la carte PRÉCÉDENTE à la SUIVANTE : une marge qui fuit par le haut
       décale la carte elle-même, et c'est l'écart au-dessus qui grandit. */
    const encadre = (l) => { const t = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`)
      .getBoundingClientRect().top;
      const p = [...tops].reverse().find((u) => u < t - 0.5), n = tops.find((u) => u > t + 0.5);
      return p === undefined || n === undefined ? null : Math.round((n - p) * 10) / 10; };
    return { sponsorisee: encadre('soleil'), ordinaire: encadre('dore') };
  });
  ok('…et elle occupe une rangée, ni plus ni moins, entre ses voisines',
     pas.sponsorisee !== null && Math.abs(pas.sponsorisee - pas.ordinaire) <= 1, JSON.stringify(pas));
  /* Mutant — la typographie du gabarit retirée — le pseudo garde l'interligne
     de 24 px de la carte sponsorisée. */
  ok('…jusqu\'à la police et à l\'interligne de ses deux lignes',
     s?.typoNom === e?.typoNom && s?.typoCat === e?.typoCat,
     JSON.stringify({ nom: [s?.typoNom, e?.typoNom], cat: [s?.typoCat, e?.typoCat] }));
  ok('…et sans catégorie, à la même hauteur de rangée, le pseudo centré sur l\'avatar',
     !!l?.gabarit && Math.abs(l.hauteur - e.hauteur) <= 1
     && Math.abs(x(l, 'nom', 0) - x(e, 'nom', 0)) <= 1
     && Math.abs((x(l, 'nom', 1) + x(l, 'nom', 3) / 2) - (x(l, 'avatar', 1) + x(l, 'avatar', 3) / 2)) <= 1,
     JSON.stringify({ lune: l, etoile: e?.nom }));
  const mesure = await promues();
  ok('…et le rapport le dit : deux gabarits, zéro pixel d\'écart au pseudo et à la hauteur',
     mesure?.gabarits === 2 && mesure.ecartNomPx === 0 && mesure.ecartHauteurPx === 0,
     JSON.stringify({ gabarits: mesure?.gabarits, ecartNomPx: mesure?.ecartNomPx,
                      ecartHauteurPx: mesure?.ecartHauteurPx }));

  /* CE QUI N'EST PLUS UNE CARTE SPONSORISÉE REDEVIENT CELLE DE TWITCH : sidebar
     réduite, carte qui perd sa pièce, carte qui perd sa sponsorisation. Et le
     gabarit s'en va avec la grille. */
  const marques = (login) => page.evaluate((y) => {
    const c = document.querySelector(`.side-nav-card[data-tse-login="${y}"]`);
    if (!c) return -1;
    return c.querySelectorAll('[class*="tse-promu"]').length
      + (c.classList.contains('tse-promu-gabarit') ? 1 : 0)
      + (c.style.getPropertyValue('--tse-pg-h') ? 1 : 0);
  }, login);
  const secouer = () => page.evaluate(() => {
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
  });
  await page.evaluate(() => document.body.classList.add('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !document.querySelector('[class*="tse-promu"]'), 8000);
  const repliee = await marques('soleil');
  await page.evaluate(() => document.body.classList.remove('side-nav--collapsed'));
  await secouer();
  await attendre(page, () => !!document.querySelector('.tse-promu-grille'), 8000);
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
  const depliee = await marques('soleil');
  /* Mutant — la garde « sidebar réduite » retirée — la grille déplie ce que
     Twitch replie. */
  ok('sidebar réduite, la carte redevient celle de Twitch ; dépliée, elle se range à nouveau',
     repliee === 0 && depliee > 0, JSON.stringify({ repliee, depliee }));

  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="lune"] '
    + '[class*="promoted-followed-card__title"]').remove());
  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="soleil"] a')
    .classList.remove('side-nav-card__link--promoted-followed'));
  await secouer();
  await attendre(page, () => !document.querySelector('[class*="tse-promu"]'), 8000);
  const sansNom = await marques('lune');
  const sansSponso = await marques('soleil');
  /* Mutant — la carte rangée laissée telle quelle quand elle cesse de
     l'être — une grille à trou, ou la grille d'une carte ordinaire. */
  ok('…et une carte qui perd son pseudo ou sa sponsorisation perd la grille et le gabarit',
     sansNom === 0 && sansSponso === 0, JSON.stringify({ sansNom, sansSponso }));
  await page.close();
});

/* ═════════ LA PUCE NE RELANCE PAS DE BALAYAGE ═════════════════════════════
   Elle vit DANS la barre latérale, que l'observateur surveille : toute
   écriture de nœud y programme un balayage, qui repasse par syncSerie. Une
   écriture inconditionnelle — texte, ou puce replacée en tête alors qu'elle y
   est — et la boucle ne s'arrête plus. Mesuré comme le scénario 156, au
   réveil de production. */
scenario('168. Les puces de Twitch — au repos, elles ne relancent aucun balayage', async () => {
  const { page, ratees } = await pageVariante([
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
  ]);
  ok('la variante porte le réveil, la fraîcheur et le relevé de production',
     ratees.length === 0, JSON.stringify(ratees));
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {};
    for (let i = 0; i < 6; i++) {
      window.__fx['s' + i] = { id: String(610_000 + i), createdAt: h,
                               viewers: 3000 - i * 100, game: 'G', tags: [] };
      window.__addCard('s' + i, 'G', String(3000 - i * 100));
    }
    window.__addSerie('Protégez votre série, série de 3\u00a0streams chez Vesper0');
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && !!document.querySelector('#tse-filter > .tse-serie')
    && !!document.querySelector('#tse-filter > .tse-stories')
    && window.tse.panneau.rapport().relevesAbonnements?.horodatage > 0, 15_000);
  await page.evaluate(async () => {
    const lire = () => window.tse.panneau.rapport().page.balayages.total;
    const t0 = Date.now();
    let dernier = lire(), depuis = Date.now();
    while (Date.now() - t0 < 10_000 && Date.now() - depuis < 1_500) {
      await new Promise((r) => setTimeout(r, 100));
      const n = lire();
      if (n !== dernier) { dernier = n; depuis = Date.now(); }
    }
  });
  const avant = await page.evaluate(() => window.tse.panneau.rapport().page.balayages.total);
  await wait(page, 4000);
  const apres = await page.evaluate(() => ({
    total: window.tse.panneau.rapport().page.balayages.total,
    puce: !!document.querySelector('#tse-filter > .tse-serie .tse-serie-nombre')?.textContent,
    /* La puce des stories vit dans le même bloc, avec son texte, son nombre
       et sa pile : le décor porte la rangée, elle est donc mesurée ici aussi. */
    stories: !!document.querySelector('#tse-filter > .tse-stories .tse-stories-nombre')?.textContent
      && document.querySelectorAll('#tse-filter > .tse-stories .tse-stories-pile img').length > 0,
  }));
  ok('les deux puces sont posées, nombres écrits, et au repos il ne passe pas plus de balayages que le réveil n\'en commande',
     apres.puce && apres.stories && apres.total - avant <= 2,
     JSON.stringify({ n: apres.total - avant, puce: apres.puce, stories: apres.stories }));
  await page.close();
});

/* ═════════ LE ROUGE DU DIRECT, MESURÉ SUR TWITCH (4.24.0) ══════════════
   DEMANDÉ SUR CAPTURE : que la barre d'un stream qui vient de démarrer soit
   rouge et non plus violette — « c'est un peu plus visible, et ça fait
   référence à la couleur du bouton rouge lorsqu'un live est en cours ».

   LE ROUGE N'EST PAS RECOPIÉ, il est lu sur la pastille « en direct » des
   cartes de Twitch. Le décor n'en colore aucune : la première moitié éprouve
   donc le REPLI (#eb0400), la seconde colore la pastille d'un rouge qui n'est
   pas celui du repli — celui de la capture, #ff0e00 — et exige que tout le
   signal le suive : la barre, son halo, le lavis du fond, et la carte qui est
   à la fois fraîche et en co-stream. Puis ce qu'il ne faut PAS mesurer : une
   pastille translucide, une pastille hors de la barre latérale. Et qu'une
   mesure identique ne réécrive rien sur <html>. */
scenario('171. Le stream frais — le rouge de la pastille « en direct »', async () => {
  const page = await fresh();
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      neuf:  { id: '171', createdAt: new Date().toISOString(), viewers: 900, game: 'Just Chatting', tags: [] },
      vieux: { id: '172', createdAt: h, viewers: 400, game: 'Minecraft', tags: [] },
    };
    window.__addCard('neuf', 'Discussions', '900');
    window.__addCard('vieux', 'Minecraft', '400');
  });
  await attendre(page, () => !!document.querySelector('.side-nav-card.tse-fresh')
    && !document.body.classList.contains('tse-loading'), 15_000);
  await wait(page, 300);
  /* LA FEUILLE FOND LE FOND DES PASTILLES en 300 ms (le survol progressif
     couvre les descendants des cartes) : chaque changement de couleur du
     décor est une transition, pendant laquelle la mesure s'abstient — c'est
     éprouvé à la fin. Ailleurs, on la mène à son terme avant de balayer. */
  const finir = () => page.evaluate(() => {
    document.querySelectorAll('.tw-channel-status-indicator')
      .forEach((p) => p.getAnimations().forEach((a) => a.finish()));
  });
  /* Une secousse, puis un balayage ENTIER, compté par le rapport : une
     attente fixe relisait parfois avant lui, sur une machine chargée. */
  const balayer = () => page.evaluate(async () => {
    const total = () => window.tse.panneau.rapport().page.balayages.total;
    const avant = total();
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
    const fin = Date.now() + 10_000;
    while (total() === avant && Date.now() < fin) await new Promise((r) => setTimeout(r, 50));
  });
  /* Tout ce qui porte le signal, lu en valeurs calculées. Le lavis s'écrit
     par « color-mix », que Chromium rend en « color(srgb r g b / a) » : on le
     ramène à des entiers 0–255 pour le comparer à la pastille. */
  const lire = () => page.evaluate(() => {
    const vers = (s) => {
      let m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(s);
      if (m) return [m[1], m[2], m[3]].map((v) => Math.round(v * 255)).concat(m[4] === undefined ? 1 : +m[4]);
      m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(s);
      return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : s;
    };
    const arrets = (img) => (img.match(/color\(srgb [^)]+\)|rgba?\([^)]+\)/g) || []).map(vers);
    const c = document.querySelector('.side-nav-card.tse-fresh');
    /* LA BARRE PEINTE EST LE DÉCOR depuis la 4.25.0.9 (cf. poserDecor), et son
       halo est celui de ses étages : on lit le dernier, le plus large. Le
       ::before ne se peint plus, mais il garde la couleur que le curseur de
       la salle lit sur lui — elle est relevée à part, et doit être la même. */
    const etage = c.querySelector(':scope > .tse-frais-deco > span:last-child');
    const avant = etage ? getComputedStyle(etage) : { backgroundColor: '', boxShadow: '' };
    const pseudo = vers(getComputedStyle(c, '::before').backgroundColor);
    /* La carte fraîche ET en co-stream : les deux classes posées le temps
       d'une lecture — le style se calcule sur-le-champ, avant que le
       balayage suivant ne les retire. */
    c.classList.add('tse-costream');
    c.style.setProperty('--tse-costream-color', '#4d8cff');
    const co = { barre: vers(getComputedStyle(c, '::before').backgroundColor),
                 lavis: arrets(getComputedStyle(c).backgroundImage) };
    c.classList.remove('tse-costream');
    c.style.removeProperty('--tse-costream-color');
    return {
      variable: document.documentElement.style.getPropertyValue('--tse-direct'),
      barre: vers(avant.backgroundColor),
      pseudo,
      halo: (avant.boxShadow.match(/rgba?\([^)]+\)/g) || []).map(vers),
      lavis: arrets(getComputedStyle(c).backgroundImage),
      co,
      rapport: window.tse.panneau.rapport().page.battement.rouge,
    };
  });
  const signal = (m, rgb) => {
    const meme = (v, a) => Array.isArray(v) && v.slice(0, 3).join() === rgb.join()
      && Math.abs(v[3] - a) < 0.005;
    return meme(m.barre, 1) && meme(m.pseudo, 1) && m.halo.length === 2 && m.halo.every((v) => meme(v, 1))
      && m.lavis.length === 3 && meme(m.lavis[0], 0.18) && meme(m.lavis[1], 0.06)
      && m.lavis[2][3] === 0
      && meme(m.co.barre, 1) && m.co.lavis.length === 3
      && meme(m.co.lavis[0], 0.18) && meme(m.co.lavis[1], 0.06);
  };

  /* ── LE REPLI : aucune pastille colorée ─────────────────────────────── */
  const repli = await lire();
  /* Mutants — le repli changé, le violet rétabli, un lavis qui ne suit pas,
     la carte co-stream fraîche laissée au violet ; et une pastille
     transparente PRISE pour mesure, qui éteindrait la barre. */
  ok('sans pastille colorée, la barre, son halo et le lavis prennent le rouge de Twitch, #eb0400',
     repli.variable === '' && signal(repli, [235, 4, 0]), JSON.stringify(repli));
  ok('…et le rapport le dit : aucun rouge lu',
     repli.rapport === null, JSON.stringify(repli.rapport));

  /* ── LA MESURE : la pastille de la capture, #ff0e00 ─────────────────── */
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.id = 'pastille-twitch';
    st.textContent = '#side-nav .tw-channel-status-indicator { display: inline-block; width: 8px; height: 8px; background-color: #ff0e00; }';
    document.head.appendChild(st);
  });
  await finir();
  await balayer();
  const mesure = await lire();
  /* Mutants — la mesure retirée, ou jamais appelée par le balayage. */
  ok('la pastille « en direct » colorée, tout le signal prend SON rouge, mesuré',
     mesure.variable === 'rgb(255, 14, 0)' && signal(mesure, [255, 14, 0]), JSON.stringify(mesure));
  ok('…et le rapport donne le rouge lu',
     mesure.rapport === 'rgb(255, 14, 0)', JSON.stringify(mesure.rapport));

  /* ── UNE MESURE IDENTIQUE NE RÉÉCRIT RIEN ───────────────────────────── */
  const mutations = await page.evaluate(() => {
    window.__mutHtml = 0;
    window.__obsHtml = new MutationObserver((l) => { window.__mutHtml += l.length; });
    window.__obsHtml.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  }).then(async () => {
    for (let i = 0; i < 4; i++) await balayer();
    return page.evaluate(() => { window.__obsHtml.disconnect(); return window.__mutHtml; });
  });
  /* La norme le garantit (CSSOM ne réécrit pas une déclaration égale) ; ce
     qui la contournerait — retirer puis reposer la variable — ferait deux
     mutations de <html> par balayage. */
  ok('quatre balayages sur la même pastille : pas une écriture sur <html>',
     mutations === 0, String(mutations));

  /* ── CE QUI NE SE MESURE PAS ────────────────────────────────────────── */
  /* Une pastille translucide dit autre chose que le rouge du direct ; une
     pastille HORS de la barre latérale — placée avant elle dans le document,
     là où une requête sans portée la trouverait d'abord — n'est pas celle
     des cartes. Dans les deux cas, la dernière mesure reste. */
  await page.evaluate(() => {
    document.getElementById('pastille-twitch').textContent =
      '#side-nav .tw-channel-status-indicator { display: inline-block; width: 8px; height: 8px; background-color: rgba(0, 200, 0, 0.5); }';
  });
  await finir();
  await balayer();
  const translucide = await lire();
  await page.evaluate(() => {
    document.getElementById('pastille-twitch').textContent =
      '#side-nav .tw-channel-status-indicator { display: inline-block; width: 8px; height: 8px; background-color: #ff0e00; }'
      + ' #ailleurs .tw-channel-status-indicator { display: inline-block; width: 8px; height: 8px; background-color: #00c800; }';
    const d = document.createElement('div');
    d.id = 'ailleurs';
    d.innerHTML = '<div class="side-nav-card"><span class="tw-channel-status-indicator"></span></div>';
    document.body.prepend(d);
  });
  await finir();
  await balayer();
  const ailleurs = await lire();
  /* Mutants — l'exigence d'opacité retirée (la barre passerait au vert
     translucide), la portée à la barre latérale retirée (au vert plein). */
  ok('une pastille translucide, ou hors de la barre latérale, ne remplace pas la mesure',
     translucide.variable === 'rgb(255, 14, 0)' && signal(translucide, [255, 14, 0])
     && ailleurs.variable === 'rgb(255, 14, 0)' && signal(ailleurs, [255, 14, 0]),
     JSON.stringify({ translucide: translucide.variable, ailleurs: ailleurs.variable }));

  /* ── UNE PASTILLE EN PLEINE TRANSITION ──────────────────────────────────
     Un changement de thème la ferait passer d'un rouge à l'autre par des
     teintes intermédiaires, OPAQUES : l'exigence d'opacité ne les arrête pas.
     Le décor étire la transition à une minute, vers un bleu franc, en deux
     marches dont la première tombe tout de suite : la pastille montre ainsi,
     dès le balayage, une teinte de passage opaque — ni le rouge, ni le bleu.
     Tant qu'elle court, la mesure ne bouge pas ; menée à son terme, elle
     suit. */
  await page.evaluate(() => {
    document.getElementById('pastille-twitch').textContent =
      '#side-nav .tw-channel-status-indicator { display: inline-block; width: 8px; height: 8px; background-color: #0000ff; transition: background-color 60s steps(2, jump-start); }';
  });
  await balayer();
  const enCours = await page.evaluate(() => ({
    variable: document.documentElement.style.getPropertyValue('--tse-direct'),
    pastille: getComputedStyle(document.querySelector('#side-nav .tw-channel-status-indicator')).backgroundColor,
  }));
  await finir();
  await balayer();
  const arrivee = await page.evaluate(() => document.documentElement.style.getPropertyValue('--tse-direct'));
  /* Mutant — la garde de transition retirée : la mesure prendrait la teinte
     de passage, opaque, que la pastille montre à cet instant. */
  ok('une pastille en pleine transition ne se mesure pas ; arrivée, elle se mesure',
     /^rgb\(\d+, \d+, \d+\)$/.test(enCours.pastille)
     && !['rgb(255, 14, 0)', 'rgb(0, 0, 255)'].includes(enCours.pastille)
     && enCours.variable === 'rgb(255, 14, 0)' && arrivee === 'rgb(0, 0, 255)',
     JSON.stringify({ enCours, arrivee }));
  await page.close();
});

/* ═════════ LA CARTE SPONSORISÉE, DANS TOUTES LES LANGUES ══════════════════
   SIGNALÉ SUR CAPTURES (4.24.0.43), en anglais, allemand, espagnol, italien,
   portugais et japonais, le balisage de quatre d'entre elles à l'appui :
   « seul le français est nickel ». La croix « en collaboration avec » et le
   logo de la marque se visaient par leur texte alternatif, que Twitch
   traduit : selon la langue, la croix restait au-dessus de l'avatar, le logo
   sur le pseudo ou sur la carte suivante, et l'aperçu perdait son badge
   « Sponsorisé par ». Le 166 ne jouait que le français.

   LE DÉCOR EST LE BALISAGE RELEVÉ, langue par langue (cf. __promuLangues),
   noms inventés. S'y ajoute « xx » : une langue qu'aucune table ne connaît,
   un logo servi d'ailleurs que des campagnes, et une décoration inédite à
   côté de l'avatar — ce que Twitch pourrait poser demain. */
scenario('205. La carte sponsorisée dans toutes les langues — ni croix ni logo sur la carte, la marque dans l\'aperçu', async () => {
  const CARTES = { fr: 'aurore', en: 'brise', es: 'cumulus', it: 'delta', ja: 'embrun', xx: 'flocon' };
  const logoAttendu = (lg, l) => (lg === 'xx' ? `https://cdn/marques/${l}.png`
    : `https://cdn/sponsorships-campaign-assets/C${l}/ASSET_TYPE_ADVERTISER_LOGO/A${l}`);
  const secouer = (page) => page.evaluate(() => {
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
  });
  const page = await fresh();
  await page.evaluate((C) => {
    // La carte ordinaire, modélisée comme au 166 : c'est elle qui sert de gabarit.
    const st = document.createElement('style');
    st.textContent = `
      #cards { width: 240px; }
      .side-nav-card__link:not(.side-nav-card__link--promoted-followed) {
        display: flex; align-items: center; box-sizing: border-box; height: 42px; padding: 0 10px; }
      .side-nav-card__avatar { flex-shrink: 0; }
      .side-nav-card__avatar .tw-avatar, .side-nav-card__avatar img { display: block; width: 30px; height: 30px; }
      .mainblock { flex: 1; min-width: 0; padding-left: 10px; }
      .mainblock .metacell { align-items: center; }
      .metacell > [data-a-target="side-nav-card-metadata"] { min-width: 0; }
      .side-nav-card__metadata p { font-family: Arial, sans-serif; }
      .side-nav-card__metadata p[data-a-target="side-nav-title"] {
        font-size: 14px; font-weight: 700; line-height: 17px; }
      .side-nav-card__metadata p[title] { font-size: 13px; line-height: 17px; margin-top: 2px;
                                           color: rgb(173, 173, 184); }
      .metacell .side-nav-card__live-status { min-height: 0; margin-left: 6px; }`;
    document.head.appendChild(st);
    const h = new Date(Date.now() - 58 * 60_000).toISOString();
    window.__fx = {};
    let v = 9000;
    for (const [lg, login] of Object.entries(C)) {
      window.__fx[login] = { id: 'p' + login, createdAt: h, viewers: v, game: 'Just Chatting', tags: [] };
      window.__addPromotedCard(login, 'Discussions', String(v), 'Savonia', lg);
      v -= 500;
    }
    window.__fx.ordinaire = { id: 'po', createdAt: h, viewers: 500, game: 'Minecraft', tags: [] };
    window.__addCard('ordinaire', 'Minecraft', '500');
  }, CARTES);
  await attendre(page, (C) => Object.values(C).concat('ordinaire').every((l) =>
    !!document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`))
    && Object.values(C).every((l) =>
      !!document.querySelector(`.side-nav-card[data-tse-login="${l}"].tse-promu-gabarit`)), 15_000, CARTES);
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
  await wait(page, 500);

  /* Ce que montre chaque carte À CÔTÉ de son avatar — la croix, le cadre du
     logo, la décoration inédite —, son bandeau, et sa géométrie contre celle
     de la carte ordinaire : hauteur, position du pseudo. */
  const lire = () => page.evaluate((C) => {
    const geo = (c) => {
      const lr = c.querySelector('a').getBoundingClientRect();
      const n = c.querySelector('p.tse-nom').getBoundingClientRect();
      return [lr.height, n.left - lr.left, n.top - lr.top];
    };
    const g0 = geo(document.querySelector('.side-nav-card[data-tse-login="ordinaire"]'));
    const out = {};
    for (const [lg, login] of Object.entries(C)) {
      const c = document.querySelector(`.side-nav-card[data-tse-login="${login}"]`);
      const av = c.querySelector('.tw-avatar');
      out[lg] = {
        vus: [...av.parentElement.children].filter((e) => e !== av && e.getClientRects().length > 0)
          .map((e) => e.tagName.toLowerCase() + (e.querySelector('img') ? '>img' : '')),
        bandeau: (c.querySelector('.side-nav-card-promoted-bottom')?.getClientRects().length ?? 0) > 0,
        ecart: geo(c).map((x, i) => Math.round((x - g0[i]) * 10) / 10),
      };
    }
    return out;
  }, CARTES);
  const cartes = await lire();
  const propre = (m) => m && m.vus.length === 0 && !m.bandeau && m.ecart.every((x) => Math.abs(x) <= 1);
  /* Mutant — les règles d'avant, par l'alt — en anglais le logo sur le
     pseudo, en espagnol la croix au-dessus de l'avatar : les captures. */
  ok('a) dans les six langues, la carte sponsorisée est une carte ordinaire : ni croix, ni logo, ni bandeau, et le pseudo à sa place au pixel',
     Object.values(cartes).every(propre),
     JSON.stringify(Object.fromEntries(Object.entries(cartes).filter(([, m]) => !propre(m)))));

  /* b) LA MARQUE N'EST PAS PERDUE : l'aperçu la dit, avec son logo et sa
     couleur, quelle que soit la langue de Twitch. Le nom vient du bandeau, le
     logo de son adresse — ou, servi d'ailleurs, de sa place dans un cadre
     coloré. Mutants — le logo cherché par son alt ; le cadre oublié. */
  const badgeDe = async (login) => {
    await attendre(page, () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 8000);
    await hoverLogin(page, login);
    await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 8000);
    await wait(page, 300);
    const b = await page.evaluate(() => {
      const e = document.querySelector('.tse-preview[data-tse-visible="true"] .tse-preview__badge--sponsor');
      return e ? { texte: e.textContent.trim(),
                   logo: e.querySelector('.tse-preview__sponsor-logo img')?.getAttribute('src') ?? null,
                   fond: e.querySelector('.tse-preview__sponsor-logo')?.style.background ?? null } : null;
    });
    await page.evaluate((l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`)
      ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })), login);
    return b;
  };
  const badges = {};
  for (const [lg, login] of Object.entries(CARTES)) badges[lg] = await badgeDe(login);
  const badgeJuste = (lg) => badges[lg]?.texte === 'Sponsorisé par Savonia'
    && badges[lg].logo === logoAttendu(lg, CARTES[lg]) && badges[lg].fond === 'rgb(7, 21, 58)';
  ok('b) …et l\'aperçu dit qui sponsorise, dans les six langues : la marque, son logo et sa couleur',
     Object.keys(CARTES).every(badgeJuste),
     JSON.stringify(Object.fromEntries(Object.keys(CARTES).filter((lg) => !badgeJuste(lg)).map((lg) => [lg, badges[lg]]))));

  /* c) CE QUE L'EXTENSION POSE n'est jamais pris pour un décor de Twitch,
     même là où la grille écarte tout le reste. Mutant — la garde retirée. */
  await page.evaluate((l) => {
    const av = document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tw-avatar`);
    const n = document.createElement('span');
    n.className = 'tse-banc-a-nous';
    n.textContent = '•';
    av.parentElement.appendChild(n);
  }, CARTES.xx);
  await secouer(page);
  await wait(page, 600);
  const aNous = await page.evaluate(() => {
    const n = document.querySelector('.tse-banc-a-nous');
    const r = { vu: !!n && n.getClientRects().length > 0, decor: !!n?.classList.contains('tse-promu-decor') };
    n?.remove();
    return r;
  });
  ok('c) ce que l\'extension pose à côté de l\'avatar n\'est jamais écarté comme un décor',
     aNous.vu && !aNous.decor, JSON.stringify(aNous));
  await secouer(page);
  await wait(page, 400);

  /* d) AU RAPPORT : les six cartes, rien de visible qui ne soit une pièce,
     ce que la grille a écarté — croix, cadre et bandeau de chacune, et la
     décoration inédite —, et les cinq logos trouvés par leur adresse. */
  const rapport = await page.evaluate(() => window.tse.panneau.rapport().promues);
  ok('d) au rapport : six cartes rangées, aucun intrus dans la grille, dix-neuf décors écartés, cinq logos par leur adresse',
     rapport?.cartes === 6 && rapport.formees === 6 && rapport.intrus === 0 && rapport.decors === 19
     && rapport.logos === 5,
     JSON.stringify({ ...rapport, squelette: undefined }));

  /* e) SIDEBAR RÉDUITE, la grille se défait (cf. 166) et ses marques avec
     elle : la croix et le logo restent masqués par la feuille seule, dans
     les cinq langues relevées. La PRÉMISSE se lit sur « xx », dont le logo
     ne vient pas des campagnes : lui reparaît, preuve que rien d'autre ne
     masque ce qui est à côté de l'avatar. Mutant — les règles de la feuille
     retirées, la grille seule. */
  await page.evaluate(() => document.body.classList.add('side-nav--collapsed'));
  await secouer(page);
  await attendre(page, () => !document.querySelector('[class*="tse-promu"]'), 8000);
  const reduite = await lire();
  await page.evaluate(() => document.body.classList.remove('side-nav--collapsed'));
  ok('e) sidebar réduite, la grille défaite : ni croix ni logo pour les cinq langues relevées — et l\'inconnue montre ce que la feuille seule ne masque pas',
     ['fr', 'en', 'es', 'it', 'ja'].every((lg) => reduite[lg].vus.length === 0)
     && reduite.xx.vus.includes('div>img'),
     JSON.stringify(Object.fromEntries(Object.entries(reduite).map(([lg, m]) => [lg, m.vus]))));
  /* b) bis — UNE CARTE DONT LE LOGO MANQUE garde son badge : le nom vient du
     bandeau, et rien ne dépend de l'image. Joué en dernier, le logo retiré ne
     fausse aucun compte. Mutant — pas de logo, pas de badge. */
  await page.evaluate((l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tw-avatar ~ div`)?.remove(),
                      CARTES.it);
  await secouer(page);
  await wait(page, 400);
  const sansLogo = await badgeDe(CARTES.it);
  ok('b) …et une marque sans logo garde son badge, sans l\'image',
     sansLogo?.texte === 'Sponsorisé par Savonia' && sansLogo.logo === null, JSON.stringify(sansLogo));
  await page.close();

  /* f) TOP CHAÎNES NE CLONE JAMAIS UNE CARTE SPONSORISÉE. Une carte « sans
     décoration » sert de modèle aux cartes fabriquées ; la sponsorisée sans
     catégorie ne se reconnaissait qu'à son logo, par l'alt — en anglais,
     elle passait pour neutre, et c'est sa mise en page que chaque carte
     fabriquée aurait copiée. Elle est ici la première de la liste, devant
     une carte ordinaire. Mutant — l'alt rétabli dans isPlainCard. */
  const p2 = await fresh();
  await p2.evaluate(() => {
    const h = new Date(Date.now() - 58 * 60_000).toISOString();
    window.__fx = {
      brise: { id: 'q1', createdAt: h, viewers: 9000, game: null, tags: [] },
      ordinaire: { id: 'q2', createdAt: h, viewers: 500, game: 'Minecraft', tags: [] },
    };
    window.__addPromotedCard('brise', null, '9000', 'Savonia', 'en');
    window.__addCard('ordinaire', 'Minecraft', '500');
    const cats = [];
    for (let i = 0; i < 2; i++) {
      const streams = [];
      for (let k = 0; k < 20; k++) streams.push({ login: `g${i}_${k}`, viewers: 5000 - k, tags: ['English'] });
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    window.__cats = cats;
  });
  await attendre(p2, () => ['brise', 'ordinaire'].every((l) =>
    !!document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`)), 15_000);
  const premiere = await p2.evaluate(() => document.querySelector('.side-nav-card')?.dataset.tseLogin ?? null);
  await p2.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(p2, () => document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]').length >= 10, 12_000);
  await wait(p2, 900);
  const top = await p2.evaluate(() => {
    const faites = [...document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]')];
    return { fabriquees: faites.length,
             sponsorisees: faites.filter((c) => !!c.querySelector('a[class*="--promoted-followed"], '
               + '[class*="promoted-followed-card__"], .side-nav-card-promoted-bottom')).length,
             modele: window.tse.panneau.rapport().page.modele };
  });
  ok('f) Top Chaînes : la carte sponsorisée sans catégorie, en anglais et en tête, ne sert jamais de modèle',
     premiere === 'brise' && top.fabriquees >= 10 && top.sponsorisees === 0 && top.modele === 'neutre',
     JSON.stringify({ premiere, ...top }));
  await p2.close();
});
