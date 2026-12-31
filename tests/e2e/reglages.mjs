// Les réglages : leur table, l'onglet Options, la roue crantée.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { fresh } from '../support/pages.mjs';

/* ═════════ LES RÉGLAGES — LA TABLE, ET CE QU'ELLE STOCKE ═════════════════
   Vingt-deux réglages font quelques milliards de configurations, et aucun banc
   ne les couvre. Ce qu'on peut éprouver, et qui vaut plus qu'un échantillon de
   combinaisons, ce sont les INVARIANTS de la mécanique :

     — un défaut de « choix » qui ne serait pas dans sa propre liste rendrait le
       réglage impossible à poser, sans que rien ne le dise ;
     — une valeur refusée doit laisser l'ancienne en place, pas un trou ;
     — le stockage ne doit contenir QUE des écarts, et disparaître quand il n'y
       en a plus. C'est ce qui permet à un défaut de changer un jour sans
       s'imposer à ceux qui l'avaient touché.

   LE DERNIER EST LE PLUS IMPORTANT DES TROIS et il se vérifie sur la CLÉ, pas
   sur le comportement : une clé absente est la preuve qu'aucun défaut n'a été
   gravé dans le navigateur de personne. */
scenario('117. Les réglages — la table, ses défauts, et ce que le stockage retient', async () => {
  const page = await fresh();
  await wait(page, 300);

  const table = await page.evaluate(() => {
    const defs = window.tse.panneau('options').defs;
    const defauts = window.tse.options.defauts();
    const horsListe = Object.entries(defs)
      .filter(([, d]) => d.type === 'choix')
      .filter(([id, d]) => !d.valeurs.includes(defauts[id]))
      .map(([id]) => id);
    const jeuxNonVides = Object.entries(defs)
      .filter(([, d]) => d.type === 'jeu')
      .filter(([id]) => defauts[id].length !== 0)
      .map(([id]) => id);
    return { n: Object.keys(defs).length, horsListe, jeuxNonVides,
             cle: localStorage.getItem('tse:options') };
  });
  ok('la table porte ses trente-sept réglages', table.n === 37, String(table.n));
  /* CELUI-CI A UNE CIBLE PRÉCISE : trois défauts sont lus dans CFG plutôt que
     recopiés — apercuQualite, abosPeriode et topN. Changer une de ces trois
     constantes sans toucher à la liste des valeurs permises rendrait le
     réglage impossible à poser, et l'interface l'afficherait pourtant. */
  ok('…et chaque défaut de choix appartient à sa propre liste de valeurs',
     table.horsListe.length === 0, table.horsListe.join(', '));
  /* CE COMPTE EST ÉCRIT EN TOUTES LETTRES À DEUX ENDROITS, dans douze
     langues : la phrase du panneau qui remet tout par défaut, et la fiche du
     Store qui présente l'onglet Options. Rien ne les y reliait : la 4.22.0 a
     ajouté un réglage, et les vingt-quatre phrases disaient encore
     « dix-neuf » — trouvé en cherchant le mot dans le dépôt, pas par le banc.
     Le compte et les mots vont désormais ensemble : ajouter un réglage fait
     tomber cette assertion tant que les phrases n'ont pas suivi.
     LE NOMBRE ET SON NOM, pas le nombre seul : « dwadzieścia » figure ailleurs
     dans la fiche polonaise, et le mutant qui remettait « dix-neuf » dans la
     phrase des réglages survivait. */
  /* Vingt et un depuis la 4.24.0.7 (le compteur de la salle), vingt-deux
     depuis la 4.24.0.17 (l'alignement automatique), vingt et un de nouveau
     depuis la 4.24.0.33 (la pastille de collaboration, partie avec elle) :
     les phrases de la 4.24.0.16, reprises mot pour mot. En russe et en
     polonais, le nom s'accorde au nombre — « одна настройка », « jeden
     ustawień » — et la phrase est tournée pour que le même mot se lise dans
     les deux. */
  /* Vingt-huit depuis la 4.26.0 : les sept réglages de la page d'accueil ;
     vingt-neuf depuis la 4.26.0.2 : la vidéo de la tête de l'accueil ;
     trente depuis la 4.27.0 : « Vos rendez-vous » ; trente et un depuis la
     4.28.0 : « Une étiquette par carte » ; trente-deux depuis la 4.30.0 :
     « Pendant votre absence » ; trente-trois depuis la 4.31.0 : « Parce que
     vous regardez souvent… » ; trente-quatre depuis la 4.32.0 : « Ranger
     l'accueil de Twitch » ; trente-cinq depuis la 4.32.0.4 : « Chaînes
     écartées du Top 10 » ; trente-six depuis la 4.33.0 : « Zapping » ;
     trente-sept depuis la 4.33.0.6 : « Les étiquettes rebondissent », qui
     pulsent depuis la 4.33.0.7. En
     polonais et en russe, à partir de cinq, le génitif pluriel — et, en
     polonais, le verbe au singulier. */
  const TRENTE_SEPT = { de: 'siebenunddreißig Einstellungen', en: 'thirty-seven settings',
                        es: 'treinta y siete ajustes', es_419: 'treinta y siete ajustes', fr: 'trente-sept réglages',
                        it: 'trentasette impostazioni', ja: '37 個の設定', pl: 'trzydzieści siedem ustawień',
                        pt_BR: 'trinta e sete configurações', pt_PT: 'trinta e sete definições',
                        ru: 'тридцать семь настроек', zh_CN: '三十七项设置' };
  const muettes = Object.entries(TRENTE_SEPT).flatMap(([loc, mot]) => [
    JSON.parse(readFileSync(join(RACINE, '_locales', loc, 'messages.json'), 'utf8'))
      .optResetText.message.includes(mot) ? null : `panneau ${loc}`,
    readFileSync(join(RACINE, 'store', `description-${loc.replace('_', '-')}.txt`), 'utf8')
      .includes(mot) ? null : `fiche ${loc}`,
  ]).filter(Boolean);
  ok('…et le panneau comme la fiche du Store en annoncent autant, dans les douze langues',
     table.n === 37 && muettes.length === 0, muettes.join(', ') || String(table.n));
  /* CELLE-CI SE LIT SUR LE FICHIER SOURCE, et c'est le fond du sujet : la
     constante de production vaut six heures, mais tests/outils/build.mjs la réécrit à
     quatre secondes pour que le relevé des abonnements soit éprouvable. La
     page chargée par le banc ne peut donc PAS répondre à la question posée
     ici. Le premier jet dérivait le défaut du réglage de cette constante ; le
     banc a montré du premier coup que le défaut devenait 0,0011 — absent de sa
     propre liste, impossible à poser, introuvable dans le menu.

     LES DEUX SONT DONC SÉPARÉS, et cette assertion garde la seule chose qui
     les relie encore : en production, ils disent la même durée. Changer la
     constante pour huit heures sans toucher au réglage ferait diverger ce que
     le menu affiche de ce que le produit attend. */
  {
    const src = readFileSync(join(RACINE, 'content.js'), 'utf8');
    const ttl = /SUBS_PAGE_TTL:\s*(\d+) \* (\d+) \* ([\d_]+)/.exec(src);
    const def = /abosPeriode:\s*\{ defaut: (\d+)/.exec(src);
    const heures = ttl
      ? Number(ttl[1]) * Number(ttl[2]) * Number(ttl[3].replace(/_/g, '')) / 3_600_000
      : null;
    ok('…et le défaut des heures dit la même durée que la constante de production',
       heures !== null && def !== null && heures === Number(def[1]),
       JSON.stringify({ heures, defaut: def && def[1] }));
  }
  ok('…les jeux partent vides, c\'est-à-dire tout actif',
     table.jeuxNonVides.length === 0, table.jeuxNonVides.join(', '));
  ok('…et rien n\'est écrit tant que rien n\'est touché', table.cle === null,
     String(table.cle));

  /* ── CE QUI S'ÉCRIT, ET CE QUI NE S'ÉCRIT PAS ───────────────────────── */
  const ecrit = await page.evaluate(() => {
    window.tse.options.poser('duree', false);
    const apres = JSON.parse(localStorage.getItem('tse:options') || 'null');
    window.tse.options.poser('duree', true);
    return { apres, retour: localStorage.getItem('tse:options') };
  });
  ok('poser un écart n\'écrit QUE cet écart',
     !!ecrit.apres && Object.keys(ecrit.apres).length === 1 && ecrit.apres.duree === false,
     JSON.stringify(ecrit.apres));
  ok('…et revenir au défaut retire la clé au lieu d\'écrire « {} »',
     ecrit.retour === null, String(ecrit.retour));

  /* ── CE QUI VIENT DU DEHORS ─────────────────────────────────────────── */
  const refus = await page.evaluate(() => {
    const avant = window.tse.options();
    const r = {
      horsListe: window.tse.options.poser('topN', 5000),
      mauvaisType: window.tse.options.poser('duree', 'oui'),
      inconnu: window.tse.options.poser('nexistePas', true),
      jeuSale: window.tse.options.poser('badges', ['hype', 'inventé', 'hype']),
    };
    return { r, topN: window.tse.options().topN, duree: window.tse.options().duree,
             badges: window.tse.options().badges, avantTopN: avant.topN };
  });
  ok('une valeur hors liste est refusée, et l\'ancienne tient',
     refus.r.horsListe === false && refus.topN === refus.avantTopN,
     JSON.stringify(refus));
  ok('…un mauvais type aussi', refus.r.mauvaisType === false && refus.duree === true,
     JSON.stringify(refus.r));
  ok('…un identifiant inconnu aussi', refus.r.inconnu === false, String(refus.r.inconnu));
  /* UN JEU SE NETTOIE AU LIEU D'ÊTRE REFUSÉ, et la nuance compte : un import
     venu d'une version antérieure peut nommer un badge disparu. Le refuser en
     bloc perdrait les dix autres ; on garde ce qu'on reconnaît. */
  ok('…mais un jeu se nettoie : membres inconnus retirés, doublons fondus',
     refus.badges.length === 1 && refus.badges[0] === 'hype',
     JSON.stringify(refus.badges));

  /* ── LE STOCKAGE QUI MENT ───────────────────────────────────────────── */
  const sale = await page.evaluate(() => {
    localStorage.setItem('tse:options', '{"topN":9999,"theme":"rose","duree":false}');
    /* On relit comme le ferait un autre onglet : c'est le seul chemin par
       lequel du JSON arbitraire entre en cours de vie. */
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:options' }));
    const v = window.tse.options();
    return { topN: v.topN, theme: v.theme, duree: v.duree };
  });
  ok('un stockage corrompu ne passe pas : chaque champ est validé séparément',
     sale.topN === 30 && sale.theme === 'auto' && sale.duree === false,
     JSON.stringify(sale));
  await page.evaluate(() => { localStorage.removeItem('tse:options');
                              window.tse.options.remettre(); });
  await page.close();
});

/* ═════════ TOUT PAR DÉFAUT = LE COMPORTEMENT D'AVANT ═════════════════════
   C'est l'invariant qui protège les mille assertions écrites avant les
   réglages, et il ne repose pas sur des valeurs bien choisies : il repose sur
   des attributs ABSENTS. Tout le bloc CSS des réglages est écrit en
   « html[data-tse-off~="…"] » ; sans attribut sur la racine, pas un de ces
   sélecteurs ne s'apparie, et la feuille est celle d'avant au caractère près.

   ON LE VÉRIFIE DANS LES DEUX SENS : l'attribut est absent au départ, et il
   apparaît avec EXACTEMENT le jeton attendu quand on coupe quelque chose. Un
   contrôle qui ne ferait que constater l'absence passerait sur un produit où
   plus rien ne s'éteint. */
scenario('118. Les réglages qui passent par la feuille — absents par défaut, exacts quand ils agissent', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 95 * 60_000).toISOString(),
                             viewers: 900, game: 'Just Chatting', tags: [] } };
    window.__addCard('alpha', 'Just Chatting', '900');
  });
  await wait(page, 1200);

  const vierge = await page.evaluate(() => ({
    off: document.documentElement.getAttribute('data-tse-off'),
    or: document.documentElement.getAttribute('data-tse-or'),
    apercu: document.documentElement.getAttribute('data-tse-apercu'),
    dureeVisible: getComputedStyle(document.querySelector('.tse-uptime')).display,
  }));
  ok('aucun attribut de réglage sur la racine tant que rien n\'est touché',
     vierge.off === null && vierge.or === null && vierge.apercu === null,
     JSON.stringify(vierge));
  ok('…et la durée s\'affiche, comme avant les réglages',
     vierge.dureeVisible !== 'none', vierge.dureeVisible);

  /* ── UN INTERRUPTEUR : LE JETON, PUIS L'EFFET ───────────────────────── */
  const coupe = await page.evaluate(() => {
    window.tse.options.poser('duree', false);
    return { off: document.documentElement.getAttribute('data-tse-off'),
             display: getComputedStyle(document.querySelector('.tse-uptime')).display };
  });
  ok('couper la durée pose son jeton, et lui seul',
     coupe.off === 'duree', String(coupe.off));
  /* LA MESURE QUI COMPTE. Un jeton posé ne prouve pas qu'une règle existe :
     c'est le style CALCULÉ qui dit si l'œil voit encore la durée. Le mutant
     qui retire la règle CSS laisse le jeton intact et tombe ici. */
  ok('…et la durée disparaît vraiment', coupe.display === 'none', coupe.display);

  /* ── « VIENT DE DÉMARRER » EST DEUX CHOSES ──────────────────────────────
     Le réglage ne retirait que la barre, et un utilisateur a demandé que tous
     les éléments partent. Le lavis violet du fond de carte se voit autant que
     la barre — c'est même lui qui la fait remarquer. On exige donc les deux,
     et sur le style calculé : le mutant qui ne neutralise qu'une des deux
     déclarations de fond tombe ici. */
  const frais = await page.evaluate(() => {
    window.tse.options.remettre();
    const c = document.querySelector('.side-nav-card');
    c.classList.add('tse-fresh');
    /* LA BARRE EST LE DÉCOR que le script pose sur une carte fraîche depuis
       la 4.25.0.9 (cf. poserDecor). Posé ici à la main, comme la classe, le
       temps d'une lecture : c'est la feuille qu'on éprouve. */
    let barre = c.querySelector(':scope > .tse-frais-deco');
    if (!barre) {
      barre = document.createElement('span');
      barre.className = 'tse-deco tse-frais-deco';
      c.appendChild(barre);
    }
    const avant = { barre: getComputedStyle(barre).display,
                    lavis: getComputedStyle(c).backgroundImage };
    window.tse.options.poser('fresh', false);
    return { avant, apres: { barre: getComputedStyle(barre).display,
                             lavis: getComputedStyle(c).backgroundImage } };
  });
  ok('une carte fraîche porte sa barre ET son lavis',
     frais.avant.barre !== 'none' && frais.avant.lavis !== 'none', JSON.stringify(frais.avant));
  ok('…et les couper retire les deux, pas seulement la barre',
     frais.apres.barre === 'none' && frais.apres.lavis === 'none', JSON.stringify(frais.apres));

  /* ── …ET RIEN DE PLUS : LE CO-STREAM RESTE (4.25.0.10) ──────────────────
     Une carte fraîche peut être aussi en co-stream. Réglage allumé, le
     direct frais l'emporte : sa barre, son lavis. Réglage éteint, elle doit
     redevenir la carte de co-stream qu'elle est — la 4.25.0.9 lui retirait
     tout, la barre du groupe comprise. La référence est la même carte, au
     même instant, sans la classe « fraîche » : la barre (le ::before), sa
     couleur, sa lueur, sa place et le lavis doivent lui être identiques, en
     sombre comme en clair, où la barre prend le ton approfondi du groupe.
     Une seule évaluation, synchrone : aucun balayage ne passe entre deux
     lectures. */
  const croise = await page.evaluate(() => {
    const c = document.querySelector('.side-nav-card');
    c.classList.add('tse-fresh', 'tse-costream');
    c.style.setProperty('--tse-costream-color', 'rgb(0, 200, 255)');
    c.style.setProperty('--tse-costream-color-clair', 'rgb(0, 90, 140)');
    const lire = () => {
      const b = getComputedStyle(c, '::before');
      return { barre: b.display, couleur: b.backgroundColor, lueur: b.boxShadow, largeur: b.width,
               haut: b.top, bas: b.bottom, lavis: getComputedStyle(c).backgroundImage };
    };
    const releve = {};
    for (const t of ['dark', 'light']) {
      window.tse.options.remettre();
      window.tse.options.poser('theme', t);
      const allume = lire();
      window.tse.options.poser('fresh', false);
      const eteint = lire();
      c.classList.remove('tse-fresh');
      const reference = lire();
      c.classList.add('tse-fresh');
      releve[t] = { theme: document.documentElement.getAttribute('data-tse-theme'), allume, eteint, reference };
    }
    c.classList.remove('tse-costream');
    c.style.removeProperty('--tse-costream-color');
    c.style.removeProperty('--tse-costream-color-clair');
    window.tse.options.remettre();
    return releve;
  });
  const GROUPE = { dark: 'rgb(0, 200, 255)', light: 'rgb(0, 90, 140)' };
  ok('…mais sur une carte fraîche en co-stream, les couper rend la carte de co-stream — sa barre, à la couleur du groupe, et son lavis, en sombre comme en clair',
     ['dark', 'light'].every((t) => croise[t].theme === t && croise[t].eteint.barre === 'block'
       && croise[t].eteint.couleur === GROUPE[t]
       && JSON.stringify(croise[t].eteint) === JSON.stringify(croise[t].reference)),
     JSON.stringify(croise));
  ok('…et allumé, le direct frais garde le dessus : pas de barre du groupe, le lavis du direct frais',
     ['dark', 'light'].every((t) => croise[t].allume.barre === 'none' && croise[t].allume.lavis !== 'none'
       && croise[t].allume.lavis !== croise[t].reference.lavis),
     JSON.stringify(Object.fromEntries(['dark', 'light'].map((t) => [t, croise[t].allume]))));

  /* ── CE QUI RESTE PREND TOUTE LA LIGNE ──────────────────────────────────
     ASSERTION TOURNÉE, ET C'EST UN SECOND RETOUR QUI L'A EXIGÉ. Elle
     demandait que le filtre survivant se RECENTRE — la première réponse à
     « il reste collé au bord ». Centrer corrigeait l'alignement et laissait
     la moitié de la barre vide ; l'utilisateur a demandé mieux, que le
     survivant REMPLISSE la ligne. On mesure donc une largeur, pas un
     alignement : le champ restant doit couvrir la rangée entière.

     LE TRI, LUI, RESTE CENTRÉ : ses six boutons ne s'étirent pas, et les
     étaler à deux mettrait un bouton dans chaque coin. Les deux rangées n'ont
     pas la même réponse parce qu'elles n'ont pas le même problème. */
  const remplissage = await page.evaluate(() => {
    window.tse.options.remettre();
    const lire = () => {
      const r = (s) => { const e = document.querySelector(s);
        const b = e.getBoundingClientRect(); return Math.round(b.width); };
      const nom = document.querySelector('.tse-dd--lang .tse-dd-current .tse-dd-nom');
      return { tri: getComputedStyle(document.querySelector('.tse-sort-row')).justifyContent,
               rangee: r('.tse-filter-row'), cat: r('.tse-filter-field--cat'),
               lang: r('.tse-filter-field--lang'),
               nom: nom ? nom.textContent : null,
               nomVisible: nom ? getComputedStyle(nom).display !== 'none' : null };
    };
    const plein = lire();
    window.tse.options.poser('filtreCategorie', false);
    const sansCat = lire();
    window.tse.options.remettre();
    window.tse.options.poser('filtreLangue', false);
    return { plein, sansCat, sansLang: lire() };
  });
  ok('les boutons de tri sont centrés, quel que soit leur nombre',
     remplissage.plein.tri === 'center', remplissage.plein.tri);
  ok('…le filtre langue prend toute la ligne quand la catégorie part',
     remplissage.sansCat.cat === 0
     && remplissage.sansCat.lang === remplissage.sansCat.rangee,
     JSON.stringify(remplissage.sansCat));
  ok('…et le filtre catégorie en fait autant quand la langue part',
     remplissage.sansLang.lang === 0
     && remplissage.sansLang.cat === remplissage.sansLang.rangee,
     JSON.stringify(remplissage.sansLang));
  /* LE NOM EST TOUJOURS CONSTRUIT, JAMAIS TOUJOURS MONTRÉ. C'est ce qui
     permet à la bascule du réglage de n'exiger aucune reconstruction du
     menu — et c'est exactement ce qu'on vérifie : présent des deux côtés,
     visible d'un seul. */
  ok('le nom de la langue est dans le DOM même quand il ne se voit pas',
     remplissage.plein.nom === remplissage.sansCat.nom
     && typeof remplissage.plein.nom === 'string' && remplissage.plein.nom.length > 0,
     JSON.stringify([remplissage.plein.nom, remplissage.sansCat.nom]));
  ok('…et il n\'apparaît que dans la ligne élargie',
     remplissage.plein.nomVisible === false && remplissage.sansCat.nomVisible === true,
     JSON.stringify([remplissage.plein.nomVisible, remplissage.sansCat.nomVisible]));

  /* ── UN JEU : UN MEMBRE, UN JETON PRÉFIXÉ ───────────────────────────── */
  const jeu = await page.evaluate(() => {
    window.tse.options.remettre();
    window.tse.options.poser('badges', ['hype']);
    window.tse.options.poser('tris', ['alpha']);
    return document.documentElement.getAttribute('data-tse-off');
  });
  ok('un membre de jeu devient un jeton préfixé, pas son nom nu',
     jeu === 'badge-hype tri-alpha', String(jeu));

  /* ── UN CHOIX : SON PROPRE ATTRIBUT, ET RIEN QUAND IL VAUT SON DÉFAUT ─ */
  const choix = await page.evaluate(() => {
    window.tse.options.remettre();
    const neutre = document.documentElement.getAttribute('data-tse-or');
    window.tse.options.poser('abonnes', 'discret');
    const pose = document.documentElement.getAttribute('data-tse-or');
    window.tse.options.poser('abonnes', 'plein');
    return { neutre, pose, retire: document.documentElement.getAttribute('data-tse-or') };
  });
  ok('un choix qui vaut son défaut n\'écrit aucun attribut',
     choix.neutre === null && choix.retire === null, JSON.stringify(choix));
  ok('…et il en écrit un dès qu\'il s\'en écarte', choix.pose === 'discret', String(choix.pose));

  /* ── CHAQUE RÉGLAGE « css » EST NOMMÉ PAR UNE RÈGLE, ET RÉCIPROQUEMENT ──
     L'AUDIT A CHERCHÉ CE TROU À LA MAIN, ce qui n'est bon qu'une fois. Un
     réglage marqué « css: true » dont aucune règle ne porte le jeton est un
     interrupteur qui ne fait RIEN : il s'affiche, il se coche, il s'écrit au
     stockage, et rien ne bouge. Aucune des assertions précédentes ne
     l'attraperait — elles éprouvent les réglages qu'elles nomment, pas ceux
     qu'on ajoutera.

     ON LIT LA FEUILLE RENDUE, PAS LA SOURCE : « document.styleSheets » dit ce
     que le navigateur a réellement accepté, là où une lecture du fichier
     compterait aussi les règles qu'une faute de syntaxe aurait fait tomber.

     LES DEUX CHOIX SONT HORS DE CE CONTRAT et pour une raison qui se dit :
     « abonnes » et « apercuTaille » portent une VALEUR, pas un interrupteur ;
     ils ont leur propre attribut, et le scénario les couvre plus haut. */
  const contratCss = await page.evaluate(() => {
    const defs = window.tse.panneau('options').defs;
    const jetons = new Set();
    for (const f of document.styleSheets) {
      let regles = [];
      try { regles = [...f.cssRules]; } catch { continue; }
      for (const r of regles) {
        for (const m of (r.selectorText || '').matchAll(/data-tse-off~="([a-zA-Z-]+)"/g)) {
          jetons.add(m[1]);
        }
      }
    }
    const attendus = [];
    for (const [id, d] of Object.entries(defs)) {
      if (!d.css) continue;
      if (d.type === 'bool') attendus.push(id);
      else if (d.type === 'jeu') {
        const prefixe = id === 'badges' ? 'badge-' : 'tri-';
        for (const m of d.valeurs) attendus.push(prefixe + m);
      }
    }
    return { sansRegle: attendus.filter((t) => !jetons.has(t)),
             orphelines: [...jetons].filter((t) => !attendus.includes(t)),
             n: attendus.length };
  });
  ok(`chacun des ${contratCss.n} jetons de réglage est nommé par une règle de la feuille`,
     contratCss.sansRegle.length === 0, contratCss.sansRegle.join(', '));
  ok('…et aucune règle ne vise un jeton que plus aucun réglage ne produit',
     contratCss.orphelines.length === 0, contratCss.orphelines.join(', '));

  /* ── ET LE CHEMIN DU RETOUR ─────────────────────────────────────────── */
  const retour = await page.evaluate(() => {
    window.tse.options.poser('duree', false);
    window.tse.options.remettre();
    return { off: document.documentElement.getAttribute('data-tse-off'),
             display: getComputedStyle(document.querySelector('.tse-uptime')).display };
  });
  ok('tout remettre par défaut rend la page à son état d\'origine',
     retour.off === null && retour.display !== 'none', JSON.stringify(retour));
  await page.close();
});

/* ═════════ LES RÉGLAGES QUI NE PASSENT PAS PAR LA FEUILLE ════════════════
   Quatre d'entre eux changent du COMPORTEMENT, pas de l'apparence, et ceux-là
   ne peuvent pas se vérifier sur un attribut. On les éprouve chacun par ce
   qu'il produit : un texte qui change de forme, un aperçu qui ne s'ouvre pas,
   un thème qui cesse de suivre Twitch, une requête qui ne part plus. */
scenario('119. Les réglages de comportement — mesurés sur ce qu\'ils produisent', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 259 * 60_000).toISOString(),
                             viewers: 900, game: 'Just Chatting', tags: [] } };
    window.__addCard('alpha', 'Just Chatting', '900');
  });
  await wait(page, 1200);

  const lireDuree = () => page.evaluate(() =>
    document.querySelector('.tse-uptime')?.textContent ?? null);

  ok('la durée se dit « 4h19 » par défaut', (await lireDuree()) === '4h19', await lireDuree());
  /* LE FORMAT SE VOIT SANS RECHARGEMENT : poser le réglage programme un scan
     ordinaire, pas une réinitialisation sous voile. */
  await page.evaluate(() => window.tse.options.poser('dureeFormat', 'colon'));
  await wait(page, 700);
  ok('…« 4:19 » quand on le demande', (await lireDuree()) === '4:19', await lireDuree());
  await page.evaluate(() => window.tse.options.poser('dureeFormat', 'min'));
  await wait(page, 700);
  ok('…et « 259 min » sur l\'autre', (await lireDuree()) === '259 min', await lireDuree());

  /* ── LE THÈME FORCÉ CESSE DE SUIVRE TWITCH ──────────────────────────── */
  const theme = await page.evaluate(() => {
    window.tse.options.remettre();
    document.documentElement.setAttribute('data-a-theme', 'dark');
    const suivi = document.documentElement.getAttribute('data-tse-theme');
    window.tse.options.poser('theme', 'light');
    const force = document.documentElement.getAttribute('data-tse-theme');
    /* ON BOUSCULE TWITCH PENDANT QUE LE RÉGLAGE TIENT : c'est tout l'objet du
       mode forcé, et l'observateur de racine pourrait le défaire. */
    document.documentElement.setAttribute('data-a-theme', 'dark');
    return { suivi, force, apresSecousse: document.documentElement.getAttribute('data-tse-theme') };
  });
  ok('« auto » suit le thème de Twitch', theme.suivi === 'dark', JSON.stringify(theme));
  /* ── FORCER N'EST PAS SUIVRE, ET LA FEUILLE DOIT CESSER D'EMPRUNTER ─────
     En « auto », nos surfaces se servent chez Twitch — « var(--color-…) » —
     et c'est le bon comportement. Forcé, cette délégation se retourne : un
     utilisateur a demandé le clair pendant que Twitch restait sombre, et nos
     textes sont passés au noir sur des fonds restés noirs. On mesure donc le
     FOND et la COULEUR rendus de la barre, pas la déclaration : la seconde
     moitié du défaut — une variable qui ne rattrape pas un « color » déjà
     hérité — ne se voit que là. */
  const forces = await page.evaluate(() => {
    const nav = document.querySelector('#side-nav');
    const lire = () => ({ fond: getComputedStyle(nav).backgroundColor,
                          texte: getComputedStyle(nav).color,
                          force: document.documentElement.hasAttribute('data-tse-force') });
    window.tse.options.remettre();
    document.documentElement.setAttribute('data-a-theme', 'dark');
    const auto = lire();
    window.tse.options.poser('theme', 'light');
    return { auto, force: lire() };
  });
  const clair = (c) => { const m = /(\d+), (\d+), (\d+)/.exec(c || ''); return m
    ? (0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3]) > 128 : null; };
  ok('en « auto », le drapeau de forçage n\'est pas posé',
     forces.auto.force === false, JSON.stringify(forces.auto));
  /* FORCER CE QUE TWITCH FAIT DÉJÀ NE DOIT RIEN FAIRE, et « rien » se mesure :
     pas d'attribut, et un fond IDENTIQUE à celui du mode auto. Un signalement
     l'a exigé — forcé en sombre sur un Twitch déjà sombre, la barre devenait
     plus foncée que d'habitude, nos repeintures s'ajoutant aux siennes. */
  const memeQueAuto = await page.evaluate(() => {
    const nav = document.querySelector('#side-nav');
    const lire = () => ({ force: document.documentElement.hasAttribute('data-tse-force'),
                          fond: getComputedStyle(nav).backgroundColor });
    window.tse.options.remettre();
    document.documentElement.setAttribute('data-a-theme', 'dark');
    const auto = lire();
    window.tse.options.poser('theme', 'dark');
    return { auto, force: lire() };
  });
  ok('forcer le thème que Twitch porte déjà ne pose aucun attribut',
     memeQueAuto.force.force === false, JSON.stringify(memeQueAuto.force));
  ok('…et laisse la barre exactement comme en « auto »',
     memeQueAuto.force.fond === memeQueAuto.auto.fond, JSON.stringify(memeQueAuto));
  ok('…forcé en clair, la barre reçoit un fond CLAIR et une encre SOMBRE',
     forces.force.force === true && clair(forces.force.fond) === true
     && clair(forces.force.texte) === false, JSON.stringify(forces.force));
  ok('…et le forcer le remplace, même quand Twitch se rappelle à nous',
     theme.force === 'light' && theme.apresSecousse === 'light', JSON.stringify(theme));

  /* ── L'APERÇU COUPÉ NE S'ARME MÊME PAS ──────────────────────────────── */
  const apercu = await page.evaluate(async () => {
    window.tse.options.remettre();
    const carte = document.querySelector('.side-nav-card');
    const survoler = () => carte.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    survoler();
    await new Promise(r => setTimeout(r, 600));
    const ouvert = !!document.querySelector('.tse-preview');
    document.querySelector('.tse-preview')?.remove();
    window.tse.options.poser('apercu', false);
    survoler();
    await new Promise(r => setTimeout(r, 600));
    return { ouvert, coupe: !!document.querySelector('.tse-preview'),
             voileCoupe: document.body.classList.contains('tse-preview-active') };
  });
  ok('l\'aperçu s\'ouvre au survol quand il est actif', apercu.ouvert === true,
     JSON.stringify(apercu));
  /* LE VOILE RESTE POSÉ. « .tw-dialog-layer » est le conteneur modal que
     Twitch pose sous son propre tooltip de carte ; l'extension le masque
     pendant le survol via ce drapeau. L'interrupteur, d'abord placé avant
     lui, RENDAIT donc à Twitch un tooltip masqué depuis toujours : « quand
     on décoche l'aperçu on a quand même une petite fenêtre horizontale ».
     Un interrupteur qui ramène quelque chose n'est pas un interrupteur. */
  ok('…et le coupant, le voile qui masque le tooltip de Twitch reste posé',
     apercu.voileCoupe === true, JSON.stringify(apercu));
  /* CELUI-CI EST LE VRAI : coupé, RIEN ne doit s'armer — ni minuteur, ni
     préchargement, ni requête de métadonnées. Un aperçu qui préparerait son
     contenu en coulisses serait un réglage menteur, et le seul à pouvoir s'en
     apercevoir regarderait son trafic réseau. */
  ok('…et coupé, il ne s\'ouvre pas du tout', apercu.coupe === false,
     JSON.stringify(apercu));
  await page.evaluate(() => window.tse.options.remettre());
  await page.close();
});

/* ═════════ L'ONGLET OPTIONS — LA PRÉSENTATION EST UN CONTRAT ═════════════
   Le panneau ne porte pas la table des réglages : il la reçoit. Ce qu'il porte,
   c'est un ORDRE — GROUPES_OPT — et cet ordre est la seule chose qui puisse se
   désynchroniser de content.js sans que rien ne le dise. Un réglage oublié d'un
   groupe n'apparaîtrait nulle part ; un identifiant fantôme dans un groupe
   n'afficherait rien. Ni l'un ni l'autre ne jette d'erreur.

   ON COMPARE DONC LES DEUX ENSEMBLES, dans les deux sens, et on le fait à
   travers le DOM RÉELLEMENT PEINT plutôt qu'en relisant la table : c'est la
   différence entre vérifier une déclaration et vérifier un résultat. */
scenario('120. L\'onglet Options — chaque réglage a sa ligne, et son contrôle', async () => {

  const stub = (msg) => {
    const T = (k, sub) => {
      const m = msg[k] ? msg[k].message : k;
      if (sub === undefined) return m;
      const args = Array.isArray(sub) ? sub : [sub];
      return m.replace(/\$(\d)/g, (_, i) => args[Number(i) - 1] ?? '');
    };
    /* LA TABLE DU FAUX EST CELLE DU PRODUIT, recopiée ici une seule fois :
       c'est la seule recopie du banc, et elle est délibérée — le panneau doit
       être éprouvé SANS content.js, puisque c'est ainsi qu'il tourne. Le
       scénario 117 tient l'autre bout, sur la vraie table. */
    const DEFS = {
      apercu: { defaut: true, type: 'bool' },
      apercuVideo: { defaut: true, type: 'bool' },
      apercuQualite: { defaut: '360p30', type: 'choix',
                       valeurs: ['160p30', '360p30', '480p30', '720p60'] },
      apercuTaille: { defaut: 'normal', type: 'choix', valeurs: ['petit', 'normal', 'grand'] },
      badges: { defaut: [], type: 'jeu',
                valeurs: ['ccl', 'costream', 'squad', 'sub', 'exsub', 'sponsor',
                          'hype', 'discount', 'switch', 'reprise', 'subathon'] },
      duree: { defaut: true, type: 'bool' },
      dureeFormat: { defaut: 'hm', type: 'choix', valeurs: ['hm', 'colon', 'min'] },
      fresh: { defaut: true, type: 'bool' },
      salle: { defaut: true, type: 'bool' },
      salleAuto: { defaut: true, type: 'bool' },
      accueil: { defaut: true, type: 'bool' },
      accueilTete: { defaut: 'heros', type: 'choix', valeurs: ['twitch', 'heros', 'rien'],
                     sous: ['accueil'] },
      accueilVideo: { defaut: true, type: 'bool', sous: ['accueil'] },
      accueilUne: { defaut: true, type: 'bool', sous: ['accueil'] },
      accueilTop: { defaut: true, type: 'bool', sous: ['accueil'] },
      accueilTopLangue: { defaut: 'interface', type: 'choix', valeurs: ['interface', 'toutes'],
                          sous: ['accueil', 'accueilTop'] },
      accueilTopEcartees: { defaut: [], type: 'liste', max: 20, sous: ['accueil', 'accueilTop'] },
      accueilApercu: { defaut: true, type: 'bool', sous: ['accueil', 'apercu'] },
      accueilDebut: { defaut: true, type: 'bool', sous: ['accueil'] },
      abonnes: { defaut: 'plein', type: 'choix', valeurs: ['plein', 'discret', 'aucun'] },
      subathonJour: { defaut: true, type: 'bool' },
      stories: { defaut: 'integree', type: 'choix', valeurs: ['twitch', 'integree', 'masquee'] },
      serie: { defaut: 'integree', type: 'choix', valeurs: ['twitch', 'integree', 'masquee'] },
      abosPeriode: { defaut: 6, type: 'choix', valeurs: [3, 6, 12, 24] },
      topN: { defaut: 30, type: 'choix', valeurs: [10, 30, 50] },
      topOnglet: { defaut: true, type: 'bool' },
      tris: { defaut: [], type: 'jeu',
              valeurs: ['viewers', 'subs', 'popular', 'uptime', 'alpha', 'costream'] },
      filtreCategorie: { defaut: true, type: 'bool' },
      filtreLangue: { defaut: true, type: 'bool' },
      theme: { defaut: 'auto', type: 'choix', valeurs: ['auto', 'dark', 'light'] },
    };
    const valeurs = {};
    for (const [id, d] of Object.entries(DEFS)) {
      valeurs[id] = Array.isArray(d.defaut) ? d.defaut.slice() : d.defaut;
    }
    window.__defs = DEFS;
    window.__poses = [];
    const paquet = () => {
      const modifies = Object.entries(DEFS).filter(([id, d]) => (Array.isArray(d.defaut)
        ? valeurs[id].length !== 0 : valeurs[id] !== d.defaut)).map(([id]) => id);
      return { defs: DEFS, valeurs, defauts: Object.fromEntries(
                 Object.entries(DEFS).map(([id, d]) => [id, d.defaut])),
               modifies, resume: { reglages: Object.keys(DEFS).length,
                                   modifies: modifies.length } };
    };
    window.chrome = {
      i18n: { getMessage: T, getUILanguage: () => 'fr' },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: {
        getManifest: () => ({ version: '9.9.9' }),
        sendMessage: (m) => {
          if (m.type === 'tse-panneau-etat') return Promise.resolve({ ok: true, ponts: [1] });
          if (m.action === 'setOption') {
            window.__poses.push(m.arg);
            valeurs[m.arg.id] = m.arg.valeur;
            return Promise.resolve({ ok: true, data: { ok: true, ...paquet() } });
          }
          if (m.action === 'resetOptions') {
            for (const [id, d] of Object.entries(DEFS)) {
              valeurs[id] = Array.isArray(d.defaut) ? d.defaut.slice() : d.defaut;
            }
            return Promise.resolve({ ok: true, data: { ok: true, ...paquet() } });
          }
          if (m.section === 'options') return Promise.resolve({ ok: true, data: paquet() });
          return Promise.resolve({ ok: true, data: { colonnes: ['login'], lignes: [], resume: {} } });
        },
      },
    };
  };

  const messages = JSON.parse(readFileSync(join(RACINE, '_locales', 'fr', 'messages.json'), 'utf8'));
  const page = await browser.newPage({ viewport: { width: 760, height: 580 } });
  page.on('pageerror', erreurDePage);
  await page.addInitScript(stub, messages);
  await page.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
  await attendre(page, () => document.querySelectorAll('.rail-item').length > 0);
  await page.evaluate(() => [...document.querySelectorAll('.rail-item')]
    .find((b) => b.dataset.id === 'options').click());
  await attendre(page, () => !document.getElementById('reglages').hidden, 6000);

  const vue = await page.evaluate(() => {
    const lignes = [...document.querySelectorAll('#reglages [data-reg]')];
    return {
      peints: lignes.map((l) => l.dataset.reg),
      /* Le contrôle est ce qui prouve que la ligne SERT : une ligne sans
         interrupteur ni menu ni case est un libellé, pas un réglage. */
      sansControle: lignes.filter((l) => !l.querySelector('input, select'))
                          .map((l) => l.dataset.reg),
      groupes: [...document.querySelectorAll('#reglages .reg-groupe')].length,
      cases: document.querySelectorAll('#reglages [data-reg="badges"] .reg-case').length,
      tris: document.querySelectorAll('#reglages [data-reg="tris"] .reg-case').length,
      menus: document.querySelectorAll('#reglages .reg-menu').length,
      /* Une clé rendue telle quelle est la signature d'un libellé manquant :
         « optApercuVideo » au lieu de « Flux vidéo en direct ». */
      brutes: lignes.map((l) => l.querySelector('.reg-nom').textContent)
                    .filter((t) => /^opt[A-Z]/.test(t)),
      tuiles: [...document.querySelectorAll('#resume .tuile-val')].map((t) => t.textContent),
      serie: [...document.querySelectorAll('#reglages [data-reg="serie"] option')].map((o) => o.textContent),
      stories: [...document.querySelectorAll('#reglages [data-reg="stories"] option')].map((o) => o.textContent),
      nomStories: document.querySelector('#reglages [data-reg="stories"] .reg-nom')?.textContent,
      voisine: document.querySelector('#reglages [data-reg="serie"]')?.previousElementSibling?.dataset.reg,
    };
  });
  /* LE CONTRAT SE VÉRIFIE PAR LE CONTENU, PAS PAR LE COMPTE. Deux erreurs
     opposées — un réglage oublié d'un groupe, un identifiant fantôme dans un
     autre — se compensent exactement dans un total. On compare donc les deux
     ensembles membre à membre, dans les deux sens. */
  const contrat = await page.evaluate((peints) => {
    const table = Object.keys(window.__defs);
    return { oublies: table.filter((id) => !peints.includes(id)),
             fantomes: peints.filter((id) => !table.includes(id)) };
  }, vue.peints);

  ok('les réglages de la page ont chacun leur ligne',
     contrat.oublies.length === 0, contrat.oublies.join(', '));
  ok('…et aucune ligne fantôme : l\'ordre du panneau couvre exactement la table',
     contrat.fantomes.length === 0, contrat.fantomes.join(', '));
  ok('…chacune porte un contrôle, pas seulement un libellé',
     vue.sansControle.length === 0, vue.sansControle.join(', '));
  ok('…et aucun libellé ne sort en clé brute',
     vue.brutes.length === 0, vue.brutes.join(', '));
  ok('les onze badges et les six tris ont leurs cases',
     vue.cases === 11 && vue.tris === 6, JSON.stringify([vue.cases, vue.tris]));
  /* LA SÉRIE DE VISIONNAGE (4.22.0) SE RANGE AVEC LES STORIES — ce que
     Twitch affiche — et ses trois états se disent en mots. Mutant — les trois
     mots retirés de MOTS_VALEUR — le menu propose « twitch », « integree »,
     « masquee ». */
  /* LES STORIES AUSSI, depuis la 4.23.0 : un choix à trois états, et un nom
     féminin — « Rangée des stories » — pour que « Intégrée » et « Masquée »
     s'y accordent comme pour la série. Mutant — l'ancien libellé — « Stories :
     Intégrée ». */
  ok('la rangée des stories dit aussi ses trois états, sous un nom qui s\'accorde',
     vue.stories.join('|') === 'Comme Twitch|Intégrée|Masquée' && vue.nomStories === 'Rangée des stories',
     JSON.stringify({ menu: vue.stories, nom: vue.nomStories }));
  ok('la série de visionnage suit les stories, et son menu dit ses trois états en mots',
     vue.voisine === 'stories' && vue.serie.join('|') === 'Comme Twitch|Intégrée|Masquée',
     JSON.stringify({ voisine: vue.voisine, menu: vue.serie }));
  ok('les cartouches disent le compte, et zéro modifié au départ',
     vue.tuiles[0] === '30' && vue.tuiles[1] === '0', JSON.stringify(vue.tuiles));

  /* ── CE QUI PART VERS LA PAGE ───────────────────────────────────────── */
  await page.evaluate(() => document.querySelector(
    '#reglages [data-reg="duree"] input').click());
  await attendre(page, () => window.__poses.length > 0, 4000);
  const pose = await page.evaluate(() => window.__poses[window.__poses.length - 1]);
  ok('cocher un interrupteur envoie son identifiant et un booléen',
     pose.id === 'duree' && pose.valeur === false, JSON.stringify(pose));

  /* UN JEU ENVOIE CE QU'ON RETIRE, pas ce qu'on garde : le retournement se
     fait dans le panneau, une fois, et c'est ici qu'on le constate. */
  await page.evaluate(() => document.querySelector(
    '#reglages [data-reg="badges"] .reg-case input').click());
  await attendre(page, () => window.__poses.length > 1, 4000);
  const poseJeu = await page.evaluate(() => window.__poses[window.__poses.length - 1]);
  ok('décocher un badge envoie la liste de ce qu\'on RETIRE',
     poseJeu.id === 'badges' && Array.isArray(poseJeu.valeur)
     && poseJeu.valeur.length === 1 && poseJeu.valeur[0] === 'ccl',
     JSON.stringify(poseJeu));

  /* UN MENU REND SON TYPE D'ORIGINE. La valeur d'un <option> est toujours une
     chaîne ; « 30 » n'est pas 30, et la validation de la page refuserait la
     chaîne sans que l'interface le montre. */
  await page.evaluate(() => {
    const sel = document.querySelector('#reglages [data-reg="topN"] select');
    /* ON LE FOCALISE D'ABORD, parce que c'est ce qu'un utilisateur fait : on
       ne change pas un menu sans l'avoir atteint. Sans ce focus, l'assertion
       du rattrapage plus bas mesurait un décor que le banc n'avait pas posé —
       elle a échoué sur du code sain, ce qui est la pire sorte d'échec. */
    sel.focus();
    sel.value = '50';
    sel.dispatchEvent(new Event('change'));
  });
  await attendre(page, () => window.__poses.length > 2, 4000);
  const poseNombre = await page.evaluate(() => window.__poses[window.__poses.length - 1]);
  ok('un menu de nombres renvoie un NOMBRE, pas la chaîne de son <option>',
     poseNombre.id === 'topN' && poseNombre.valeur === 50
     && typeof poseNombre.valeur === 'number', JSON.stringify(poseNombre));

  /* ── LE POINT DES MODIFIÉS, ET LE FOCUS QUI SURVIT ──────────────────── */
  const apres = await page.evaluate(() => ({
    points: document.querySelectorAll('#reglages .reg-ligne--modifie').length,
    tuiles: [...document.querySelectorAll('#resume .tuile-val')].map((t) => t.textContent),
    focus: document.activeElement.closest('[data-reg]')?.dataset.reg ?? null,
  }));
  ok('les lignes modifiées se marquent', apres.points === 3, JSON.stringify(apres.points));
  /* REPEINDRE DÉTRUIT L'ÉLÉMENT QU'ON VIENT D'ACTIONNER. Sans le rattrapage du
     focus, cocher trois cases de suite au clavier devient impossible — le
     focus retombe sur le corps du document après la première. */
  ok('…et le focus reste sur le réglage qu\'on vient de toucher',
     apres.focus === 'topN', String(apres.focus));

  /* ── LE MASQUAGE DES DIAGNOSTICS ──────────────────────────────────────
     ASSERTION TOURNÉE : ces cinq chapitres ne servent qu'à signaler un
     problème, et les montrer à tout le monde donnait au panneau l'air d'un
     outil de débogage. Ils partent donc MASQUÉS, et c'est l'interrupteur qui
     les rallume. On éprouve le chemin dans ce sens-là. */
  const diag = await page.evaluate(() => {
    const visible = () => [...document.querySelectorAll('.rail-item')]
      .filter((b) => b.dataset.groupe === 'grpDiag')
      .filter((b) => getComputedStyle(b).display !== 'none').length;
    const titres = () => [...document.querySelectorAll('.rail-groupe')]
      .filter((h) => h.dataset.groupe === 'grpDiag')
      .filter((h) => getComputedStyle(h).display !== 'none').length;
    const avant = { items: visible(), titre: titres() };
    /* On vise le groupe par son marqueur, pas par son rang : un groupe inséré
       plus haut aurait fait cliquer sur autre chose, et l'assertion aurait
       échoué en accusant le mauvais coupable. */
    document.querySelector('#reglages [data-grp="panneau"]')
      .querySelectorAll('input.reg-bascule')[0].click();
    return { avant, apres: { items: visible(), titre: titres() } };
  });
  ok('les cinq chapitres de diagnostic sont masqués d\'emblée, titre compris',
     diag.avant.items === 0 && diag.avant.titre === 0, JSON.stringify(diag.avant));
  ok('…et l\'interrupteur les rallume tous les cinq',
     diag.apres.items === 5 && diag.apres.titre === 1, JSON.stringify(diag.apres));

  /* ── CE QUI NE DOIT PLUS DÉBORDER ──────────────────────────────────────
     LE DÉFAUT DE LA 4.10.0, ET IL SE MESURE EN UN NOMBRE. Les cases sont
     posées en absolu par-dessus leur piste ; sans ancêtre positionné,
     « absolu » se rapporte au document. Les dix-neuf cases se retrouvaient à
     des centaines de pixels du haut, « documentElement.scrollHeight » passait
     de 580 à 2033, et une popup de barre d'outils se dimensionne là-dessus :
     une fenêtre de sept cents pixels, cartouches et pied hors champ.

     ON MESURE LE DOCUMENT, PAS LA RÈGLE. « position: relative » sur le
     libellé se vérifierait en lisant le style ; ce qui compte est qu'aucun
     élément ne sorte de la fenêtre, quelle qu'en soit la cause. */
  const debord = await page.evaluate(() => ({
    hauteur: document.documentElement.scrollHeight,
    /* LA SECONDE ASSERTION A DÛ ÊTRE REFAITE, et l'erreur mérite d'être dite :
       elle comptait d'abord les éléments dont le bas dépassait 620 px dans la
       FENÊTRE. Or « #reglages » défile : tout ce qui est sous la ligne de
       flottaison dépasse légitimement, et le relevé en trouvait quarante-
       trois sur un produit sain. Une assertion qui échoue sur du code juste
       est pire qu'une assertion absente — on apprend à l'ignorer.

       CE QU'ON VEUT NOMMER EST PRÉCIS : un élément posé en absolu SANS
       ancêtre positionné se rapporte au bloc conteneur initial, c'est-à-dire
       au document. « offsetParent » le dit sans détour, et rien d'autre ne
       peut le satisfaire par accident. */
    orphelins: [...document.querySelectorAll('#reglages *')]
      .filter((e) => getComputedStyle(e).position === 'absolute')
      .filter((e) => !e.offsetParent || e.offsetParent === document.body)
      .map((e) => e.tagName + '.' + (e.parentElement?.className || '?')),
  }));
  ok('le document ne dépasse pas la fenêtre de la popup',
     debord.hauteur <= 580, JSON.stringify(debord.hauteur));
  ok('…et aucun élément posé en absolu ne se rapporte au document lui-même',
     debord.orphelins.length === 0, JSON.stringify(debord.orphelins.slice(0, 4)));

  /* UNE LIGNE QUI DÉPEND D'UN RÉGLAGE COUPÉ SE GRISE, ET DIT POURQUOI (4.26.0).
     Le panneau ne tient aucune liste : il lit `sous` dans la table de la page.
     « Enrichir l'accueil » coupé grise ses huit réglages, et eux seuls ; « Top
     10 » coupé, accueil rallumé, ne grise que la langue du Top et ses chaînes
     écartées (4.32.0.4). Mutants — la
     ligne grisée par le seul premier parent de `sous` (la langue du Top reste
     vive sous « Top 15 » coupé) ; le titre qui nomme l'identifiant au lieu du
     libellé (« accueil »). */
  const grises = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#reglages .reg-ligne--sans-effet')]
    .map((l) => [l.dataset.reg, l.title])));
  await page.evaluate(() => document.querySelector('#reglages [data-reg="accueil"] input').click());
  await attendre(page, () => document.querySelectorAll('#reglages .reg-ligne--sans-effet').length > 0, 4000);
  const g1 = await grises();
  const motif = 'Sans effet tant que « Enrichir l\'accueil de Twitch » est coupé';
  ok('« Enrichir l\'accueil » coupé : ses huit réglages se grisent, et eux seuls, en disant pourquoi',
     JSON.stringify(Object.keys(g1).sort()) === JSON.stringify(['accueilApercu', 'accueilDebut',
       'accueilTete', 'accueilTop', 'accueilTopEcartees', 'accueilTopLangue', 'accueilUne', 'accueilVideo']) && Object.values(g1).every((t) => t === motif), JSON.stringify(g1));
  const encore = await page.evaluate(() => {
    const l = document.querySelector('#reglages [data-reg="accueilUne"]');
    return { actif: !l.querySelector('input').disabled, opacite: getComputedStyle(l.querySelector('.reg-ctrl')).opacity };
  });
  ok('…une ligne grisée reste modifiable : on prépare un réglage avant d\'allumer celui qui le gouverne',
     encore.actif && encore.opacite === '0.5', JSON.stringify(encore));
  await page.evaluate(() => {
    document.querySelector('#reglages [data-reg="accueil"] input').click();
  });
  await attendre(page, () => document.querySelectorAll('#reglages .reg-ligne--sans-effet').length === 0, 4000);
  await page.evaluate(() => document.querySelector('#reglages [data-reg="accueilTop"] input').click());
  await attendre(page, () => document.querySelectorAll('#reglages .reg-ligne--sans-effet').length > 0, 4000);
  const g2 = await grises();
  ok('« Top 15 » coupé, accueil allumé : seules la langue du Top et ses chaînes écartées se grisent',
     JSON.stringify(g2) === JSON.stringify({ accueilTopLangue: 'Sans effet tant que « Top 15 » est coupé',
                                             accueilTopEcartees: 'Sans effet tant que « Top 15 » est coupé' }), JSON.stringify(g2));
  await page.evaluate(() => document.querySelector('#reglages [data-reg="accueilTop"] input').click());
  await attendre(page, () => document.querySelectorAll('#reglages .reg-ligne--sans-effet').length === 0, 4000);

  /* LA LISTE DE PSEUDOS (4.32.0.4) : un champ, « Ajouter » ou Entrée, une
     puce par pseudo et sa croix. On y tape un pseudo, « @pseudo » ou
     l'adresse de la chaîne, plusieurs à la fois ; ce qui n'en est pas un est
     dit, et rendu au champ ; un doublon est dit ; le focus reste au champ.
     La page revoit tout (cf. 227 g) : ici, ce que le panneau lui envoie.
     Mutants — l'adresse prise telle quelle ; le refus muet ; le doublon
     renvoyé ; la croix qui retire tout. */
  const liste = () => page.evaluate(() => {
    const l = document.querySelector('#reglages [data-reg="accueilTopEcartees"]');
    return { champ: l.querySelector('.reg-liste-champ')?.value, actif: !l.querySelector('.reg-liste-champ')?.disabled,
             bouton: l.querySelector('.reg-liste-ajouter')?.textContent, puces: [...l.querySelectorAll('.reg-liste-nom')].map((x) => x.textContent),
             croix: [...l.querySelectorAll('.reg-liste-retirer')].map((x) => x.getAttribute('aria-label')),
             messages: [...l.querySelectorAll('.reg-liste-message')].map((x) => x.textContent),
             modifie: l.classList.contains('reg-ligne--modifie'), focus: document.activeElement?.className,
             nom: l.querySelector('.reg-nom')?.textContent, poses: window.__poses.filter((x) => x.id === 'accueilTopEcartees') };
  });
  const l0 = await liste();
  ok('la liste des chaînes écartées : un champ, « Ajouter », aucune puce, la ligne non modifiée',
     l0.champ === '' && l0.actif && l0.bouton === 'Ajouter' && l0.puces.length === 0 && !l0.modifie
     && l0.nom === 'Chaînes écartées du Top 15', JSON.stringify(l0));
  /* L'IME (4.33.0.10) : Entrée qui CONFIRME une composition — japonais,
     chinois — n'ajoute rien ; c'est `isComposing` qui le dit (Modern Web
     Guidance, « ime-safe-enter-submit »). Mutant — le test ôté : « kestrel »
     ajouté en pleine composition. */
  await page.fill('#reglages [data-reg="accueilTopEcartees"] .reg-liste-champ', 'kestrel');
  await page.evaluate(() => document.querySelector('#reglages [data-reg="accueilTopEcartees"] .reg-liste-champ')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
  await wait(page, 400);
  const lIme = await liste();
  ok('…Entrée qui confirme une composition (IME) n\'ajoute rien : « kestrel » reste au champ, rien n\'est envoyé',
     lIme.champ === 'kestrel' && lIme.puces.length === 0 && lIme.poses.length === 0, JSON.stringify(lIme));
  await page.fill('#reglages [data-reg="accueilTopEcartees"] .reg-liste-champ', '@Tavor, https://www.twitch.tv/Brune/videos zéphyr! tavor');
  await page.press('#reglages [data-reg="accueilTopEcartees"] .reg-liste-champ', 'Enter');
  await attendre(page, () => document.querySelectorAll('#reglages [data-reg="accueilTopEcartees"] .reg-liste-nom').length === 2, 4000);
  const l1 = await liste();
  ok('…Entrée : « @pseudo » et l\'adresse de la chaîne lus comme des pseudos, en minuscules ; le reste dit, et rendu au champ ; le focus au champ',
     JSON.stringify(l1.poses.map((x) => x.valeur)) === '[["tavor","brune"]]' && JSON.stringify(l1.puces) === '["tavor","brune"]'
     && l1.champ === 'zéphyr!' && l1.focus === 'reg-liste-champ' && l1.modifie
     && JSON.stringify(l1.messages) === JSON.stringify(['Pas un pseudo Twitch : zéphyr! — des lettres, des chiffres et _, comme dans l\'adresse de la chaîne.',
                                                        'Déjà dans la liste : tavor'])
     && JSON.stringify(l1.croix) === '["Retirer tavor","Retirer brune"]', JSON.stringify(l1));
  await page.fill('#reglages [data-reg="accueilTopEcartees"] .reg-liste-champ', 'brune');
  await page.click('#reglages [data-reg="accueilTopEcartees"] .reg-liste-ajouter');
  await attendre(page, () => document.querySelectorAll('#reglages [data-reg="accueilTopEcartees"] .reg-liste-message').length === 1, 4000);
  const l2 = await liste();
  ok('…« Ajouter » un pseudo déjà là : dit, rien d\'envoyé', l2.poses.length === 1
     && JSON.stringify(l2.messages) === '["Déjà dans la liste : brune"]', JSON.stringify(l2));
  await page.click('#reglages [data-reg="accueilTopEcartees"] .reg-liste-retirer');
  await attendre(page, () => document.querySelectorAll('#reglages [data-reg="accueilTopEcartees"] .reg-liste-nom').length === 1, 4000);
  const l3 = await liste();
  ok('…sa croix retire une puce, et elle seule', JSON.stringify(l3.poses[l3.poses.length - 1].valeur) === '["brune"]'
     && JSON.stringify(l3.puces) === '["brune"]', JSON.stringify(l3));
  /* PLEINE : vingt — la borne que la page donne (`max`) — et le champ se
     ferme, en le disant. Mutant — le champ ouvert à la borne. */
  await page.evaluate(() => {
    const v = Array.from({ length: 20 }, (_, i) => 'plein' + i);
    window.chrome.runtime.sendMessage({ action: 'setOption', arg: { id: 'accueilTopEcartees', valeur: v } });
  });
  await page.evaluate(() => document.querySelector('.rail-item[data-id="options"]').click());
  await attendre(page, () => document.querySelectorAll('#reglages [data-reg="accueilTopEcartees"] .reg-liste-nom').length === 20, 4000);
  const l4 = await liste();
  ok('…vingt au plus : le champ se ferme, et le dit', !l4.actif && JSON.stringify(l4.messages) === '["20 au plus : retirez-en une pour en ajouter une autre."]',
     JSON.stringify({ actif: l4.actif, messages: l4.messages }));

  /* ── LES RÉGLAGES, LUS PAR UN LECTEUR D'ÉCRAN (4.33.0.14) ─────────────────
     Chaque réglage est nommé par son libellé et décrit par sa phrase ; les
     interrupteurs sont des « switch », visibles en couleurs forcées.
     Mutants — le nom ôté d'un interrupteur ; le rôle « switch » ôté ; la
     règle des couleurs forcées ôtée. */
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.evaluate(() => document.querySelector('.rail-item[data-id="options"]').click());
  await attendre(page, () => document.querySelectorAll('#reglages .reg-ligne').length > 10, 4000);
  const reglages = await page.evaluate(() => {
    const texte = (ids) => (ids || '').split(/\s+/).filter(Boolean).map((i) => document.getElementById(i)?.textContent.trim() || '').join(' ').trim();
    const ctrls = [...document.querySelectorAll('.reg-ligne input, .reg-ligne select, .reg-ligne [role="group"]')]
      .filter((c) => !c.closest('[role="group"]') || c.getAttribute('role') === 'group');
    return { n: ctrls.length,
             sansNom: ctrls.filter((c) => !texte(c.getAttribute('aria-labelledby'))).map((c) => c.outerHTML.slice(0, 80)),
             sansDesc: ctrls.filter((c) => c.hasAttribute('aria-describedby') && !texte(c.getAttribute('aria-describedby'))).length,
             bascules: document.querySelectorAll('input.reg-bascule').length };
  });
  const interrupteurs = await page.getByRole('switch').count();
  const nommes = await page.evaluate(() => [...document.querySelectorAll('input.reg-bascule')]
    .every((i) => i.getAttribute('role') === 'switch' || 'switch' in i));
  ok('chaque réglage est nommé par son libellé, décrit par sa phrase ; les interrupteurs sont des « switch »',
     reglages.n >= 20 && reglages.sansNom.length === 0 && reglages.sansDesc === 0
     && reglages.bascules >= 10 && interrupteurs === reglages.bascules && nommes,
     JSON.stringify({ ...reglages, interrupteurs }));
  /* En couleurs forcées, le navigateur repeint fonds et cadres aux couleurs
     du système — et le curseur, un pseudo-élément, prendrait le fond de la
     piste : invisible. Il doit se distinguer de la piste, et une case cochée
     d'une case qui ne l'est pas. */
  await page.emulateMedia({ forcedColors: 'active' });
  const force = await page.evaluate(() => {
    const lire = (i) => ({ piste: getComputedStyle(i).backgroundColor, cadre: getComputedStyle(i).borderTopColor,
                           curseur: getComputedStyle(i, '::after').backgroundColor });
    const toutes = [...document.querySelectorAll('input.reg-bascule')];
    const oui = toutes.find((i) => i.checked), non = toutes.find((i) => !i.checked);
    return { oui: oui && lire(oui), non: non && lire(non) };
  });
  await page.emulateMedia({ forcedColors: 'none' });
  ok('…et en couleurs forcées, le curseur de l\'interrupteur se voit sur sa piste, et coché se distingue de non coché',
     !!force.oui && !!force.non && force.oui.curseur !== force.oui.piste && force.non.curseur !== force.non.piste
     && force.oui.piste !== force.non.piste && force.non.cadre !== force.non.piste, JSON.stringify(force));
  await page.close();
});

/* ═════════ SE FAIRE TROUVER, DEPUIS LA BARRE LATÉRALE ════════════════════
   Depuis Chrome 89, une extension fraîchement installée n'est PAS dans la barre
   d'outils : elle est rangée derrière le bouton « pièce de puzzle ». Tout ce que
   ce produit sait faire vivait donc derrière un clic que personne ne savait
   pouvoir donner.

   LA RÉPONSE EST UN SECOND CHEMIN, POSÉ LÀ OÙ L'UTILISATEUR REGARDE DÉJÀ :
   une roue crantée dans le titre de la barre latérale. Trois choses peuvent mal
   tourner, et aucune ne se verrait sans contrôle :

     — la roue n'est PAS REPOSÉE quand React remonte le titre, et disparaît à
       la première navigation interne ;
     — elle est posée DANS le <h3>, que « renameRootTitle » réécrit à chaque
       passe : elle s'efface une fois par seconde ;
     — le titre n'est pas mis en « flex », et la roue tombe sous le titre au
       lieu de se poser à sa droite. */
scenario('121. La roue crantée — dans le titre, et elle y reste', async () => {

  const page = await fresh();
  const poser = () => page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                             viewers: 900, game: 'G', tags: [] } };
    window.__addCard('alpha', 'G', '900');
  });
  await poser();
  await wait(page, 1500);

  const vue = await page.evaluate(() => {
    const r = document.getElementById('tse-roue');
    const t = document.querySelector('#side-nav .side-nav__title');
    const st = t && getComputedStyle(t);
    return {
      presente: !!r,
      /* À CÔTÉ DU <h3>, PAS DEDANS. « renameRootTitle » écrit `textContent` sur
         le <h3> à chaque passe : une roue posée dedans serait effacée une fois
         par seconde, et le seul symptôme serait un bouton qui clignote. */
      apresH3: !!(r && r.previousElementSibling
                    && r.previousElementSibling.tagName === 'H3'),
      dansTitre: !!(t && r && t.contains(r)),
      /* ── CE QUE LE DÉCOR TAISAIT, ET QUE LE TERRAIN A PAYÉ ─────────────
         La première rédaction faisait `appendChild`. Avec un <h3> SEUL dans
         le bloc, c'est indiscernable de « juste après le titre » — et le
         décor n'avait qu'un <h3>. Sur le vrai Twitch, ce bloc porte aussi le
         bouton de repli de la barre : la roue se posait donc après lui, à
         l'extrême droite, collée au chevron plutôt qu'au titre.

         ON MESURE DEUX CHOSES QUI TOMBENT ENSEMBLE : l'ordre des nœuds, et
         l'ÉCART en pixels entre la fin du titre et le début de la roue. Le
         premier seul se satisferait d'une marge automatique qui repousse la
         roue à l'autre bout ; le second seul se satisferait d'un titre qui
         se trouve court ce jour-là. */
      ordre: t ? [...t.children].map((e) => e.id || e.tagName) : null,
      ecart: (() => {
        const h3 = t && t.querySelector('h3');
        if (!h3 || !r) return null;
        return Math.round(r.getBoundingClientRect().left
                        - h3.getBoundingClientRect().right);
      })(),
      marque: t && t.getAttribute('data-tse-roue'),
      flex: st && st.display,
      /* Un bouton sans nom accessible n'est pas trouvable au lecteur d'écran,
         et celui-ci s'adresse d'abord à qui ne sait pas où chercher. */
      nom: r && r.getAttribute('aria-label'),
      infobulle: r && r.getAttribute('title'),
      type: r && r.getAttribute('type'),
      /* L'emoji est décoratif : le nom est sur le bouton, et le laisser lisible
         ferait annoncer « rouage » par-dessus. */
      dent: r && r.querySelector('.tse-roue-dent[aria-hidden="true"]')
              ? r.querySelector('.tse-roue-dent').textContent : null,
    };
  });
  ok('la roue est posée dans le titre de la barre latérale',
     vue.presente === true && vue.dansTitre === true, JSON.stringify(vue));
  ok('…à CÔTÉ du <h3>, que le renommage réécrit à chaque passe',
     vue.apresH3 === true, JSON.stringify(vue));
  /* COLLÉE AU TITRE, ET LE BOUTON DE REPLI DE TWITCH RESTE À SA DROITE.
     Douze pixels : le vide qu'une gouttière de rangée laisse, pas celui que
     laisse une barre latérale entière. */
  ok('…collée à droite du titre, devant le bouton de repli de Twitch',
     vue.ordre && vue.ordre[0] === 'H3' && vue.ordre[1] === 'tse-roue'
     && vue.ordre[2] === 'native-collapse'
     && vue.ecart !== null && vue.ecart >= 0 && vue.ecart <= 12,
     JSON.stringify(vue.ordre) + ' écart ' + vue.ecart);
  ok('…le titre porte notre marqueur et passe en rangée',
     vue.marque === 'true' && vue.flex === 'flex', JSON.stringify(vue));
  ok('…elle a un nom accessible, une infobulle, et une dent muette',
     typeof vue.nom === 'string' && vue.nom.length > 5 && vue.infobulle === vue.nom
     && vue.type === 'button' && vue.dent === '\u2699\uFE0F', JSON.stringify(vue));
  /* ── LA DENT EST DANS UN <span>, ET C'EST STRUCTUREL ───────────────────
     Le bouton porte le battement du premier lancement, qui anime
     « transform: scale ». La rotation au survol anime « transform » elle
     aussi : posée sur le MÊME élément, elle écraserait le battement et la roue
     cesserait de battre dès qu'on l'approche.

     ON ÉPROUVE LA RÈGLE, PAS SON EFFET, et c'est délibéré : le survol ne se
     simule pas au clavier ni au message — « :hover » ne répond qu'à un vrai
     pointeur, que ce banc ne déplace pas. Ce qui peut casser est l'endroit où
     la règle est POSÉE, et c'est cela qu'on lit.

     ASSERTION REFAITE : elle lisait « transitionProperty », et la 4.13 est
     passée d'une transition à une animation continue — une roue crantée est
     symétrique, un demi-tour la ramenait sur elle-même sans que rien ne se
     voie. L'ancienne lecture rendait « all » sur un produit sain. */
  ok('…et la rotation est déclarée sur la dent, pas sur le bouton qui bat',
     !!vue.dent
     && /\.tse-roue:hover \.tse-roue-dent[\s\S]{0,120}animation: tse-roue-tourne/
          .test(readFileSync(join(RACINE, 'content.js'), 'utf8'))
     && !/\.tse-roue:hover \{[\s\S]{0,120}animation: tse-roue-tourne/
          .test(readFileSync(join(RACINE, 'content.js'), 'utf8')),
     JSON.stringify(vue.dent));

  /* ── CE QUE REACT EMPORTE, LA PASSE SUIVANTE LE REPOSE ─────────────────
     C'est le mode de panne le plus probable de tout ce scénario : Twitch est
     une application à page unique, et son titre est remonté à chaque
     navigation interne. Une roue posée une seule fois disparaîtrait au premier
     clic sur une chaîne, sans erreur, sans trace. */
  const repose = await page.evaluate(async () => {
    const t = document.querySelector('#side-nav .side-nav__title');
    /* On rejoue exactement ce que fait React : le titre est REMPLACÉ par un
       nœud neuf, pas vidé. Vider aurait laissé le même élément en place et
       n'aurait donc pas éprouvé la garde « contains ». */
    const neuf = document.createElement('div');
    neuf.className = t.className;
    neuf.appendChild(document.createElement('h3'));
    t.replaceWith(neuf);
    const apresPerte = !document.getElementById('tse-roue');
    await new Promise((r) => setTimeout(r, 1600));
    const r2 = document.getElementById('tse-roue');
    return { apresPerte, revenue: !!r2,
             dansLeNeuf: !!(r2 && neuf.contains(r2)),
             /* Une seule : reposer sans retirer l'ancienne donnerait deux
                boutons, dont un orphelin dans un nœud détaché. */
             combien: document.querySelectorAll('#tse-roue, .tse-roue').length };
  });
  ok('un titre remplacé par React emporte la roue…',
     repose.apresPerte === true, JSON.stringify(repose));
  ok('…et la passe suivante la repose, une seule fois, dans le titre neuf',
     repose.revenue === true && repose.dansLeNeuf === true && repose.combien === 1,
     JSON.stringify(repose));
  await page.close();
});
