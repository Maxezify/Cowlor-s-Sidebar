// Les langues et les thèmes : les traductions, les largeurs, le clair et le
// sombre, le mouvement.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, erreurDePage, SUPPORT } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { URL_PAGE, fresh, state, hoverLogin } from '../support/pages.mjs';

// ═════════ 18. Cohérence des dix langues ═════════
scenario('18. Localisation — aucune langue ne peut diverger', async () => {
  // Une clé oubliée dans UNE seule langue fait planter tse.lag() ou
  // tse.roster() pour ses utilisateurs, sans que rien ne le signale : c'est
  // exactement ce qui était arrivé au portugais. Analyse statique de la source.
  const src = readFileSync(join(SUPPORT, 'content.test.js'), 'utf8');
  const block = src.match(/const STRINGS = Object\.freeze\(\{[\s\S]*?\n  \}\);/)[0];
  const keysOf = (lang) => {
    const b = block.match(new RegExp('\\n    ' + lang + ': Object\\.freeze\\(\\{([\\s\\S]*?)\\n    \\}\\)'));
    return b ? [...b[1].matchAll(/^      ([A-Za-z0-9_]+):/gm)].map(x => x[1]) : [];
  };
  const langs = ['fr', 'en', 'de', 'es', 'pt', 'it', 'pl', 'ru', 'ja', 'zh'];
  const ref = new Set(keysOf('fr'));
  let issues = [];
  for (const l of langs) {
    const k = keysOf(l), set = new Set(k);
    const missing = [...ref].filter(x => !set.has(x));
    const extra = k.filter(x => !ref.has(x));
    const dupes = k.filter((x, i) => k.indexOf(x) !== i);
    if (missing.length) issues.push(`${l} manque ${missing}`);
    if (extra.length) issues.push(`${l} en trop ${extra}`);
    if (dupes.length) issues.push(`${l} doublons ${dupes}`);
  }
  ok(`jeux de clés identiques dans les ${langs.length} langues`, ref.size > 0 && issues.length === 0, issues.join(' | '));
  ok(`même nombre de clés partout (${ref.size})`,
     langs.every(l => keysOf(l).length === ref.size),
     langs.map(l => `${l}=${keysOf(l).length}`).join(' '));
});

// ═════════ 64. Les cinq langues ajoutées ═════════
scenario('64. Localisation — italien, polonais, russe, japonais, chinois', async () => {
  /* La parité des clés (scénario 18) dit qu'aucune table n'a de trou. Elle ne
     dit rien de ce qui compte ici : que la langue se DÉTECTE, et que ce qui
     s'affiche soit juste dans cette langue.

     a) La DÉTECTION s'observe par un effet mesurable plutôt que par une
        variable interne : la clé `locale` de chaque table pilote le formatage
        des nombres. Si la table choisie est la bonne, 29339 s'écrit avec le
        séparateur du pays ; sinon, avec celui de l'anglais.

     b) Le PLURIEL SLAVE est le point aveugle du lot. Le français et l'anglais
        n'ont que deux formes ; le polonais et le russe en ont TROIS, et la
        troisième reprend la main sur 11-14 malgré leur chiffre des unités.
        Aucune relecture non slavophone ne repère une branche fausse — seul un
        tableau de valeurs le fait. Il est écrit à la main d'après la
        grammaire, JAMAIS recopié de la sortie du code : un tableau produit par
        le code ne ferait que confirmer son propre bug. */

  // ── a) la détection, lue dans deux effets mesurables ─────────────────────
  /* Le libellé français est RETIRÉ du DOM, et c'est le cœur du montage. La
     détection consulte d'abord les libellés natifs de Twitch ; le harnais en
     porte un en français, qui gagnerait sur html.lang et rendrait le test muet
     — première écriture de ce scénario, six assertions vertes en apparence et
     « 29,3 k » partout, c'est-à-dire du français.

     Sans ce libellé, on reproduit exactement la situation d'un utilisateur
     italien, polonais, russe, japonais ou chinois : l'interface de Twitch est
     dans une langue dont l'extension ne connaît AUCUN libellé, la détection
     passe donc par html.lang, et la sidebar tient sur son ancre structurelle
     (followed-side-nav-header). Les deux mécanismes de repli sont éprouvés
     ensemble, ce qui est bien ce qu'on veut vérifier. */
  const rendusDe = async (htmlLang, langueNavigateur = null) => {
    const page = await browser.newPage(langueNavigateur ? { locale: langueNavigateur } : {});
    page.on('pageerror', erreurDePage);
    await page.goto(URL_PAGE);
    await page.evaluate((l) => {
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = l;
      window.__fx = { alpha: { id: '1', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                               viewers: 29339, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '29 339');
    }, htmlLang);
    await wait(page, 2000);
    const s = await state(page);
    const onglet = await page.evaluate(() =>
      document.querySelector('.tse-mode-tab')?.textContent ?? null);
    await page.close();
    return { nombre: nz(s[0]?.shown ?? ''), onglet };
  };

  /* Deux signaux, et il faut les deux. Le LIBELLÉ prouve que c'est la bonne
     table qui est branchée ; le NOMBRE prouve que sa clé `locale` est juste —
     une table peut être choisie correctement et porter un mauvais code de
     locale, auquel cas les chiffres sortiraient dans la convention d'un autre
     pays sans que le texte le laisse voir.

     Les formats sont relevés DANS CHROMIUM, et il fallait le faire : l'ICU de
     Node rend « 29,3K » pour l'italien là où celle du navigateur rend
     « 29.339 ». Une valeur attendue prise dans le mauvais moteur fait échouer
     un test qui n'a rien à reprocher au code — c'est arrivé ici. Le japonais
     et le chinois comptent par myriades (2.9万), le polonais et le russe
     écrivent leur abréviation en toutes lettres.
     L'ITALIEN A DEUX FORMES, selon l'ICU du navigateur (4.32.0.4) : celle de
     Chromium 153 a pris l'abréviation que Node avait déjà, « 29,3K » ; les
     précédentes rendaient « 29.339 ». Les deux sont écrites ici à la main, et
     aucune n'est celle de l'anglais (« 29.3K ») : une table branchée sur une
     mauvaise locale échoue toujours. */
  for (const [htmlLang, libelle, nombre, nom] of [
    ['it-IT', 'Canali seguiti',        ['29.339', '29,3K'], 'italien'],
    ['pl-PL', 'Obserwowane kanały',    '29,3 tys.', 'polonais'],
    ['ru-RU', 'Отслеживаемые каналы',  '29,3 тыс.', 'russe'],
    ['ja-JP', 'フォロー中のチャンネル',      '2.9万',      'japonais'],
    ['zh-CN', '关注的频道',              '2.9万',      'chinois'],
  ]) {
    const r = await rendusDe(htmlLang);
    ok(`${nom} : le libellé vient de la bonne table`, r.onglet === libelle, String(r.onglet));
    ok(`${nom} : et sa clé locale formate les nombres du pays (${[].concat(nombre).join(' ou ')})`,
       [].concat(nombre).includes(r.nombre), r.nombre);
  }

  /* LE CHINOIS TRADITIONNEL N'EST PAS LE NÔTRE (4.25.0.8). Notre table est
     en chinois simplifié ; zh-TW, zh-HK et zh-Hant prennent donc l'anglais,
     comme toute langue que nous ne parlons pas — ce que la fiche promet, et
     ce que fait déjà le panneau, que chrome.i18n sert avec l'anglais à
     défaut. Jusqu'à la 4.25.0.7, le préfixe « zh » leur donnait le chinois
     simplifié. Le compteur, lui, garde l'écriture de Twitch : « 2.9萬 », le
     萬 traditionnel, relevé dans Chromium — jusque-là il prenait l'anglais
     américain, la locale de la table qu'on croyait la leur. */
  const tw = await rendusDe('zh-TW');
  ok('zh-TW (chinois traditionnel) prend l\'anglais, pas notre chinois simplifié',
     tw.onglet === 'Followed Channels', String(tw.onglet));
  ok('…et ses compteurs gardent l\'écriture de Twitch (2.9萬)', tw.nombre === '2.9萬', tw.nombre);
  const hant = await rendusDe('zh-Hant-HK');
  ok('zh-Hant-HK aussi : l\'anglais', hant.onglet === 'Followed Channels', String(hant.onglet));

  /* Et une langue vraiment inconnue retombe sur l'anglais — le défaut, qui
     doit rester atteignable maintenant que neuf préfixes le précèdent. */
  const xx = await rendusDe('xx-XX');
  ok('une langue inconnue retombe toujours sur l\'anglais',
     xx.onglet === 'Followed Channels', String(xx.onglet));

  /* LE CAS DE LA DEMANDE (4.25.0.8) : « Pour les langues non disponibles, la
     langue par défaut soit l'anglais et pas le français. » Un Twitch suédois
     sous un navigateur français : la page déclare « sv-SE », que nous ne
     parlons pas, et navigator.language dit « fr-FR ». Jusqu'à la 4.25.0.7,
     detectLanguage consultait le navigateur et l'extension parlait français.
     Le compteur reste à l'écriture suédoise : c'est la langue de Twitch. Les
     deux autres cas ferment les portes voisines : une page qui ne déclare
     encore rien, et « frr », le frison, que l'ancien `startsWith('fr')`
     prenait pour du français. */
  const sv = await rendusDe('sv-SE', 'fr-FR');
  ok('un Twitch suédois sous un navigateur français : l\'anglais, pas le français',
     sv.onglet === 'Followed Channels', String(sv.onglet));
  ok('…et son compteur reste à l\'écriture suédoise (29,3 tn)', sv.nombre === '29,3 tn', sv.nombre);
  const vide = await rendusDe('', 'fr-FR');
  ok('une page sans langue déclarée, sous un navigateur français : l\'anglais aussi',
     vide.onglet === 'Followed Channels', String(vide.onglet));
  const frr = await rendusDe('frr', 'fr-FR');
  ok('« frr » (le frison) n\'est pas du français : l\'anglais',
     frr.onglet === 'Followed Channels', String(frr.onglet));
  /* Le revers, pour qu'aucune de ces assertions ne passe par un Twitch qui
     ne parlerait plus que l'anglais : un Twitch français reste français,
     sous un navigateur anglais. */
  const fr = await rendusDe('fr-FR', 'en-US');
  ok('…et un Twitch français, sous un navigateur anglais, reste français',
     fr.onglet === 'Chaînes suivies', String(fr.onglet));

  // ── b) le pluriel slave, par analyse statique ────────────────────────────
  {
    const src = readFileSync(join(SUPPORT, 'content.test.js'), 'utf8');
    const regle = src.match(/const plurielSlave = \([\s\S]*?\n {2}\};/)[0];
    const subMonthsDe = (lang) => {
      const bloc = src.match(new RegExp('\\n    ' + lang + ': Object\\.freeze\\(\\{([\\s\\S]*?)\\n    \\}\\)'))[1];
      return bloc.match(/uiBadgeSubMonths:\s*(\(n\) => `[^`]*`)/)[1];
    };
    const fabriquer = (lang) => new Function(`${regle}\nreturn ${subMonthsDe(lang)};`)();

    /* LES FORMES SONT ÉCRITES EN CAPITALES, comme le badge les affiche depuis
       que sa valeur est détachée par une puce (« Subskrypcja • 5 MIESIĘCY »).
       Ce n'est pas la casse qu'on éprouve ici mais la RÈGLE DE PLURIEL, qui
       ne change pas : trois formes, et le piège des 11-14. La recopier en
       minuscules aurait fait échouer douze comparaisons sur une question de
       typographie, ce qui aurait masqué la seule qui compte. */
    const attendus = {
      pl: { 1: '1 MIESIĄC', 2: '2 MIESIĄCE', 4: '4 MIESIĄCE', 5: '5 MIESIĘCY',
            11: '11 MIESIĘCY', 12: '12 MIESIĘCY', 14: '14 MIESIĘCY',
            21: '21 MIESIĄC', 22: '22 MIESIĄCE', 25: '25 MIESIĘCY',
            111: '111 MIESIĘCY', 122: '122 MIESIĄCE' },
      ru: { 1: '1 МЕСЯЦ', 2: '2 МЕСЯЦА', 4: '4 МЕСЯЦА', 5: '5 МЕСЯЦЕВ',
            11: '11 МЕСЯЦЕВ', 12: '12 МЕСЯЦЕВ', 14: '14 МЕСЯЦЕВ',
            21: '21 МЕСЯЦ', 22: '22 МЕСЯЦА', 25: '25 МЕСЯЦЕВ',
            111: '111 МЕСЯЦЕВ', 122: '122 МЕСЯЦА' },
    };
    for (const [lang, table] of Object.entries(attendus)) {
      const f = fabriquer(lang);
      const faux = [];
      for (const [n, attendu] of Object.entries(table)) {
        const rendu = f(Number(n));
        if (!rendu.endsWith(attendu)) faux.push(`${n} → « ${rendu} », attendu « …${attendu} »`);
      }
      ok(`pluriel ${lang} : les trois formes, y compris le piège des 11-14`,
         faux.length === 0, faux.join(' | '));
    }
  }
});

/* ═════════ UNE GARANTIE ÉCRITE QUI NE TENAIT PAS ═══════════════════════
   Trouvée par l'audit, en croisant chaque @keyframes du produit avec le bloc
   « prefers-reduced-motion ». Les deux arcs-en-ciel du subathon — la pastille
   sur la carte, le badge dans l'aperçu — continuaient de tourner chez qui
   demande explicitement l'immobilité, pour deux raisons différentes :

     — la PASTILLE est déclarée sur trois classes, l'annulation sur une seule :
       la spécificité l'emportait ;
     — le BADGE est déclaré plus bas dans la feuille, à spécificité égale :
       l'ordre l'emportait.

   CE N'EST PAS UN DÉTAIL DE STYLE. Ces deux animations changent de teinte huit
   fois par seconde et demie, soit 5,3 fois par seconde, et le seul réglage par
   lequel un utilisateur peut demander qu'elles se calment ne les atteignait
   pas. La garantie était écrite, et elle ne tenait pas.

   CE QUE LE RÉGLAGE VAUT A CHANGÉ DEUX FOIS. La 4.9 a remplacé l'arrêt par un
   RALENTISSEMENT à huit secondes le tour ; la 4.14.0 a retiré le bloc entier,
   après comparaison des moutures Chrome et Firefox — cette dernière ne l'avait
   jamais reçu, et c'est elle qui a été jugée juste. Il n'existe plus une seule
   règle « prefers-reduced-motion » dans le produit.

   LE DÉFAUT D'ORIGINE RESTE POURTANT COUVERT, et mieux qu'avant. On ne mesure
   plus « ralenti », on mesure l'ÉGALITÉ entre les deux relevés : si une règle
   réduite revenait — par spécificité, par ordre de feuille, ou écrite exprès —
   les deux cadences divergeraient et ces lignes tomberaient. C'est exactement
   la bascule que l'audit d'alors cherchait, prise par l'autre bout. */
scenario('114. Mouvement réduit — les arcs-en-ciel tournent comme partout ailleurs', async () => {
  const page = await fresh();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.__fx = { thon: { id: 's1',
      createdAt: new Date(Date.now() - 2277 * 60_000).toISOString(),
      viewers: 900, game: 'Just Chatting', tags: [],
      title: '!SUBATHON DAY 10 ahhh' } };
    window.__addCard('thon', 'Discussions', '900');
  });
  await attendre(page, () => !!document.querySelector('.tse-subathon-jour'), 12000);
  await hoverLogin(page, 'thon');
  await attendre(page,
    () => !!document.querySelector('.tse-preview__badge--subathon'), 8000);

  const lire = () => page.evaluate(() => {
    const p = document.querySelector('.tse-subathon-jour');
    const b = document.querySelector('.tse-preview__badge--subathon');
    const st = (e) => e ? getComputedStyle(e) : null;
    /* LA DURÉE SE LIT SUR LE STYLE CALCULÉ, jamais recopiée : c'est le seul
       nombre qui distingue « ralenti » de « à pleine vitesse », et le
       recopier ferait mesurer au banc sa propre copie. */
    const sec = (e) => { const d = st(e)?.animationDuration || '0s';
      return d.endsWith('ms') ? parseFloat(d) / 1000 : parseFloat(d); };
    /* LA PASTILLE TOURNE PAR SES COPIES depuis la 4.25.0.9 : huit couleurs
       fixes dont les opacités se partagent l'instant. Sa cadence est celle
       de ses copies, sa couleur VUE leur somme pondérée. */
    const copies = p ? [...p.querySelectorAll('.tse-subathon-teintes > span')] : [];
    const vue = [0, 0, 0];
    for (const c of copies) {
      const cs = getComputedStyle(c), w = parseFloat(cs.opacity);
      cs.color.match(/[\d.]+/g).slice(0, 3).map(Number).forEach((v, k) => { vue[k] += w * v; });
    }
    return { puceAnim: copies.length ? st(copies[0]).animationName : 'none', badgeAnim: st(b)?.animationName,
             puceDuree: copies.length ? sec(copies[0]) : 0, badgeDuree: sec(b),
             puceCoul: copies.length ? 'rgb(' + vue.map(Math.round).join(', ') + ')' : null, badgeCoul: st(b)?.color,
             puceTexte: (p?.textContent || '').trim(),
             anims: document.getAnimations().length };
  });
  const a = await lire();
  /* UNE DEMI-PÉRIODE, PAS UNE PÉRIODE ENTIÈRE. L'attente valait 1 500 ms du
     temps où le cycle réduit durait huit secondes ; à pleine cadence, c'est
     EXACTEMENT sa période, et les deux échantillons retombent sur la même
     teinte. Une attente commensurable au cycle qu'elle mesure ne mesure rien. */
  await wait(page, 500);
  const b = await lire();

  ok('mouvement réduit : les deux arcs-en-ciel tournent encore',
     a.puceAnim !== 'none' && a.badgeAnim !== 'none', JSON.stringify(a));
  /* LA MESURE QUI COMPTE. Une durée lue ne dit pas qu'on voie quelque chose :
     c'est la COULEUR qui le dit. Un tiers de tour suffit largement. */
  ok('…et leur couleur dérive pour de bon',
     a.puceCoul !== b.puceCoul && a.badgeCoul !== b.badgeCoul,
     JSON.stringify({ a: [a.puceCoul, a.badgeCoul], b: [b.puceCoul, b.badgeCoul] }));
  /* ON NE TOUCHE PAS AU MOUVEMENT, ON NE PERD PAS L'INFORMATION NON PLUS. */
  ok('…et la pastille garde sa marque, jour compris',
     /\d/.test(a.puceTexte), JSON.stringify(a.puceTexte));

  /* ── ET LA MÊME CHOSE, AU CENTIÈME PRÈS, QUAND LE MOUVEMENT EST AUTORISÉ ─
     C'est ici que le défaut d'origine serait repris : une règle réduite qui
     reparaîtrait, par spécificité ou par ordre de feuille, ferait diverger ces
     deux durées. L'égalité stricte est le contrat. */
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await wait(page, 200);
  const c1 = await lire();
  await wait(page, 500);
  const c2 = await lire();
  ok('mouvement autorisé : exactement la même cadence, à la milliseconde',
     c1.puceDuree === a.puceDuree && c1.badgeDuree === a.badgeDuree,
     JSON.stringify({ reduit: [a.puceDuree, a.badgeDuree],
                      libre: [c1.puceDuree, c1.badgeDuree] }));
  ok('…et c\'est bien une cadence vive des deux côtés, pas deux fois l\'immobilité',
     c1.puceAnim !== 'none' && c1.badgeAnim !== 'none'
     && c1.puceDuree > 0 && c1.puceDuree <= 2 && c1.badgeDuree <= 2
     && (c1.puceCoul !== c2.puceCoul || c1.badgeCoul !== c2.badgeCoul),
     JSON.stringify({ durees: [c1.puceDuree, c1.badgeDuree],
                      couleurs: [c1.puceCoul, c2.puceCoul] }));
  await page.close();
});

/* ═════════ LES DEUX THÈMES DE TWITCH ═══════════════════════════════════
   « Il existe un thème clair sur Twitch. J'aimerais que tu adaptes
   automatiquement entièrement l'extension. » Cette feuille n'en connaissait
   qu'un : ses surfaces étaient écrites en dur pour le sombre, si bien qu'en
   clair l'extension posait des panneaux noirs au milieu d'une page blanche.

   CE QUI SE MESURE ICI N'EST PAS L'ASPECT, C'EST LA LISIBILITÉ. Une capture
   ne prouve rien — elle montre ce qu'on veut y voir — et « adapté » n'est pas
   une opinion : c'est un rapport de contraste. On relève donc, sur chaque
   texte que l'extension dessine, le contraste contre son fond RÉELLEMENT
   composé — les badges sont translucides, leur fond n'est pas la surface du
   panneau mais le mélange des deux — et l'on exige le seuil AA dans les deux
   thèmes.

   LE HARNAIS POSE LES VARIABLES DE TWITCH, sans quoi ces nombres ne voudraient
   rien dire : la première rédaction relevait du texte clair « sur du gris 153 »
   — le fond du harnais — et déclarait tout bon. C'est en donnant à la page
   les deux palettes de Twitch que trois défauts sont apparus, dont un qui
   datait du thème SOMBRE. */
scenario('115. Le thème clair — chaque texte tient le seuil, dans les deux thèmes', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                             viewers: 900, game: 'Just Chatting', tags: [] } };
    window.__addCard('alpha', 'Discussions', '900');
  });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 1, 9000);
  await hoverLogin(page, 'alpha');
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 8000);
  /* UN BADGE DE CHAQUE ESPÈCE, POSÉ À LA MAIN. Les réunir tous dans un même
     aperçu ne se produit pas dans la vie ; c'est pourtant la seule façon de
     les mesurer d'un coup, et chacun est mesuré contre SON propre fond. */
  await page.evaluate(() => {
    const z = document.querySelector('.tse-preview__badges')
           || document.querySelector('.tse-preview__body');
    for (const m of ['hype', 'discount', 'costream', 'squad', 'sponsor', 'sub',
                     'exsub', 'ccl', 'switch', 'subathon', '']) {
      const b = document.createElement('span');
      b.className = 'tse-preview__badge' + (m ? ' tse-preview__badge--' + m : '');
      b.textContent = 'Aa'; z.appendChild(b);
    }
  });
  await wait(page, 200);

  const mesurer = () => page.evaluate(() => {
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const L = (r) => 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]);
    const rgb = (s) => { const m = /(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+([\d.]+))?/.exec(s || '');
      return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
    const over = (f, b) => f[3] >= 1 ? f : [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3]));
    const ratio = (a, b) => { const la = L(a), lb = L(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    /* LE FOND EFFECTIF SE REMONTE : un badge translucide sur un panneau opaque
       ne se juge pas contre sa propre déclaration de fond. */
    const fondDe = (el) => {
      let e = el; const pile = [];
      while (e) { const c = rgb(getComputedStyle(e).backgroundColor);
        if (c && c[3] > 0) pile.push(c);
        if (c && c[3] >= 1) break; e = e.parentElement; }
      let f = [255, 255, 255];
      for (let i = pile.length - 1; i >= 0; i--) f = over(pile[i], f);
      return f;
    };
    /* LE TEXTE D'UN FILTRE. Sans <select> personnalisable (Firefox), celui du
       <select> est transparent, et c'est la surface posée dessus qu'on lit. */
    const lire = (sel) => { const e = document.querySelector(sel); if (!e) return null;
      const fond = fondDe(e), lu = e.parentElement.querySelector(':scope > .tse-dd-bouton') || e;
      return { sel, c: +ratio(over(rgb(getComputedStyle(lu).color), fond), fond).toFixed(2) }; };
    const badges = [...document.querySelectorAll('.tse-preview__badge')]
      .map(b => '.' + [...b.classList].filter(c => c.startsWith('tse-preview__badge')).join('.'));
    /* L'ENCRE : UNE MESURE DE SENS, PAS DE VALEUR. Une trentaine de surfaces
       de cette feuille sont posées « à l'encre » — un lavis dont seules les
       composantes basculent. Vérifier la variable, c'est vérifier une
       déclaration ; ce qui compte est que le lavis ÉCLAIRCISSE en sombre et
       ASSOMBRISSE en clair. Le badge neutre est exactement cela : un fond
       d'encre à 8 % sur le panneau, et rien d'autre. */
    const neutre = [...document.querySelectorAll('.tse-preview__badge')]
      .find(b => ![...b.classList].some(c => c.startsWith('tse-preview__badge--')));
    const panneau = rgb(getComputedStyle(
      (neutre || document.body).closest('.tse-preview') || document.body).backgroundColor)
      || [255, 255, 255];
    const lavis = neutre ? over(rgb(getComputedStyle(neutre).backgroundColor), panneau) : null;
    return {
      theme: document.documentElement.getAttribute('data-tse-theme'),
      rapport: window.tse.panneau.rapport().page.theme,
      encreEclaircit: lavis ? L(lavis) > L(panneau) : null,
      cibles: ['.tse-dd-btn', '.tse-sort-toggle', '.tse-mode-tab[aria-pressed="false"]',
               '.tse-viewers', '.tse-uptime', '.tse-preview__title',
               ...new Set(badges)].map(lire).filter(Boolean),
    };
  });

  const sombre = await mesurer();
  ok('le thème sombre est reconnu, posé sur la racine, et dit par le rapport',
     sombre.theme === 'dark' && sombre.rapport === 'dark', JSON.stringify(sombre.theme));
  ok('…et chacun des textes de l\'extension y tient le seuil AA',
     sombre.cibles.length >= 15 && sombre.cibles.every(c => c.c >= 4.5),
     JSON.stringify(sombre.cibles.filter(c => c.c < 4.5)));

  /* LE BASCULEMENT SE FAIT SANS RECHARGEMENT — c'est un interrupteur du menu
     de Twitch, et la page ne bouge pas autour. Un thème qui n'arriverait qu'au
     prochain survol laisserait l'aperçu noir sur une page devenue blanche. */
  await page.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'light'));
  await wait(page, 300);
  const clair = await mesurer();
  ok('le passage en clair est vu sans rechargement',
     clair.theme === 'light' && clair.rapport === 'light', JSON.stringify(clair.theme));
  ok('…et chacun des textes y tient le seuil AA lui aussi',
     clair.cibles.length >= 15 && clair.cibles.every(c => c.c >= 4.5),
     JSON.stringify(clair.cibles.filter(c => c.c < 4.5)));
  /* ET L'ENCRE A CHANGÉ DE SENS. Sans cette assertion, une encre restée
     blanche passait tout le reste du scénario : les textes tiennent leur
     seuil, et trente lavis deviennent invisibles sans qu'un seul contraste
     bouge. Le mutant qui la fige a survécu à la première rédaction. */
  ok('…et l\'encre a changé de sens : elle éclaircit en sombre, elle assombrit en clair',
     sombre.encreEclaircit === true && clair.encreEclaircit === false,
     JSON.stringify({ sombre: sombre.encreEclaircit, clair: clair.encreEclaircit }));

  /* L'ARC-EN-CIEL SE MESURE SUR TOUT SON TOUR. Sa couleur de repos ne dit rien
     des sept autres : la première rédaction n'avait vérifié qu'elle, et la
     sonde a saisi le badge en plein cycle à 4,45:1 — sous le seuil, un
     huitième du temps. On échantillonne donc le tour entier. */
  const pire = await page.evaluate(async () => {
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const L = (r) => 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]);
    const rgb = (s) => { const m = /(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+([\d.]+))?/.exec(s || '');
      return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
    const over = (f, b) => f[3] >= 1 ? f : [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3]));
    const ratio = (a, b) => { const la = L(a), lb = L(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const e = document.querySelector('.tse-preview__badge--subathon');
    const panneau = rgb(getComputedStyle(e.closest('.tse-preview')).backgroundColor) || [255, 255, 255];
    const anim = document.getAnimations().find(a => a.effect?.target === e);
    const duree = anim ? anim.effect.getComputedTiming().duration : 1500;
    let pire = 99;
    const fin = performance.now() + duree * 1.1;
    while (performance.now() < fin) {
      const st = getComputedStyle(e);
      const fond = over(rgb(st.backgroundColor), panneau);
      pire = Math.min(pire, ratio(over(rgb(st.color), fond), fond));
      await new Promise(requestAnimationFrame);
    }
    return +pire.toFixed(2);
  });
  ok('…et l\'arc-en-ciel du subathon tient le seuil sur TOUT son tour, pas seulement au repos',
     pire >= 4.5, `pire image : ${pire}:1`);

  /* ── UN TEXTE PEINT PAR UN DÉGRADÉ ÉCHAPPE À TOUTE LECTURE DE COULEUR ────
     C'EST LE TROU QUI A LAISSÉ PASSER LE RECTANGLE BLANC. Tout ce scénario
     mesure « color ». Le pseudo d'une chaîne abonnée n'en a pas : il est
     rempli par un dégradé découpé au texte, et son « -webkit-text-fill-color »
     vaut « transparent ». Le relevé le lisait donc comme un texte invisible et
     l'écartait, dans les deux thèmes — y compris en sombre, où il est parfait.
     Le contrôle passait en ne regardant rien.

     LA MÉTHODE EXISTAIT DÉJÀ, quatre lignes plus haut : l'arc-en-ciel du
     subathon se vérifie sur TOUS ses arrêts, parce qu'aucun instantané ne
     suffit. On l'applique ici. Les arrêts se lisent sur le style CALCULÉ —
     jamais recopiés de la feuille — et chacun doit tenir le seuil sur le fond
     réellement composé sous lui.

     ON ÉPROUVE LES DEUX CHEMINS DU CLAIR : celui que Twitch donne, et celui
     que le réglage force. La 4.8 avait repeint toute la feuille et laissé l'or
     derrière ; le forcé a simplement rendu le défaut visible plus tôt. */
  const orAbonne = async () => page.evaluate(() => {
    const c = document.querySelector('.side-nav-card');
    if (!c) return null;
    c.classList.add('tse-sub');
    c.querySelector('p[title]')?.classList.add('tse-sub-cat');
    const lum = (v) => { const t = v.map((x) => { const y = x / 255;
      return y <= 0.03928 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4); });
      return 0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]; };
    const rap = (a, d) => { const x = lum(a), y = lum(d);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const fondOpaque = (e) => { let n = e;
      while (n) { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/
          .exec(getComputedStyle(n).backgroundColor);
        if (m && (m[4] === undefined || +m[4] > 0.5)) return [+m[1], +m[2], +m[3]];
        n = n.parentElement; }
      return [255, 255, 255]; };
    const mesure = (sel) => { const e = document.querySelector(sel); if (!e) return null;
      const st = getComputedStyle(e);
      const arrets = [...(st.backgroundImage || '').matchAll(/rgba?\((\d+), (\d+), (\d+)/g)]
        .map((m) => [+m[1], +m[2], +m[3]]);
      if (!arrets.length) return null;
      const d = fondOpaque(e);
      return { n: arrets.length,
               pire: +Math.min(...arrets.map((a) => rap(a, d))).toFixed(2),
               // Voir plus bas : des arrêts justes ne disent pas OÙ ils sont peints.
               decoupe: st.backgroundClip === 'text' || st.webkitBackgroundClip === 'text' }; };
    return { nom: mesure('.side-nav-card.tse-sub p.tse-nom'),
             cat: mesure('.side-nav-card.tse-sub .tse-sub-cat') };
  });

  await page.evaluate(() => { document.documentElement.setAttribute('data-a-theme', 'light');
                              window.tse.options.remettre(); });
  await wait(page, 300);
  const orClair = await orAbonne();
  await page.evaluate(() => { document.documentElement.setAttribute('data-a-theme', 'dark');
                              window.tse.options.poser('theme', 'light'); });
  await wait(page, 300);
  const orForce = await orAbonne();
  await page.evaluate(() => { window.tse.options.remettre(); });
  await wait(page, 300);
  const orSombre = await orAbonne();

  /* Le nombre d'arrêts entre au contrat : un dégradé réduit à une seule
     couleur tiendrait n'importe quel seuil sans plus rien vouloir dire. */
  ok('le pseudo d\'une chaîne abonnée est bien peint par un dégradé à plusieurs arrêts',
     !!orSombre && !!orSombre.nom && orSombre.nom.n >= 4
     && !!orSombre.cat && orSombre.cat.n >= 4, JSON.stringify(orSombre));
  ok('…et chacun de ses arrêts tient le seuil AA en thème sombre',
     !!orSombre && orSombre.nom.pire >= 4.5 && orSombre.cat.pire >= 4.5,
     JSON.stringify(orSombre));
  ok('…comme en clair donné par Twitch, où il valait 1,08:1',
     !!orClair && !!orClair.nom && orClair.nom.pire >= 4.5
     && !!orClair.cat && orClair.cat.pire >= 4.5, JSON.stringify(orClair));
  ok('…et en clair FORCÉ, sur le fond que le réglage impose',
     !!orForce && !!orForce.nom && orForce.nom.pire >= 4.5
     && !!orForce.cat && orForce.cat.pire >= 4.5, JSON.stringify(orForce));
  /* ── DES ARRÊTS JUSTES, PEINTS AU MAUVAIS ENDROIT (4.21.1) ──────────────
     LES TROIS ASSERTIONS DU DESSUS PASSAIENT pendant que la capture montrait
     deux PAVÉS BRUNS à la place du pseudo et de la catégorie. Elles lisent les
     couleurs du dégradé, et ces couleurs étaient bonnes ; ce qui ne l'était
     pas, c'est la SURFACE où il est peint. Les règles du clair posaient le
     raccourci « background: », qui remet la découpe à « border-box » : le
     dégradé remplissait la boîte, les lettres restaient transparentes.

     Mutant — le raccourci remis dans l'une des deux règles du clair — les
     deux modes clairs tombent, le sombre reste vert : le défaut du terrain,
     et seulement lui. */
  ok('…et dans les trois modes, le dégradé est DÉCOUPÉ AUX LETTRES — sinon, c\'est un pavé',
     [orSombre, orClair, orForce].every((m) => m?.nom?.decoupe && m?.cat?.decoupe),
     JSON.stringify({ sombre: [orSombre?.nom?.decoupe, orSombre?.cat?.decoupe],
                      clair: [orClair?.nom?.decoupe, orClair?.cat?.decoupe],
                      force: [orForce?.nom?.decoupe, orForce?.cat?.decoupe] }));
  await page.close();
});

/* ═════════ 204. Le titre à la taille de sa langue ═════════
   DEMANDÉ, CAPTURES À L'APPUI : « Followed Channels » est long ; « Canales
   que sigues », « Obserwowane kanały », « Отслеживаемые каналы » et
   « フォロー中のチャンネル » aussi. Sur les captures, le russe passait à la
   ligne, la roue sous la flèche de repli ; le polonais menait la roue sur la
   flèche. Le décor rejoue la ligne de Twitch — Inter gras à 18 px, une barre
   de 240 px — et sa flèche de plusieurs façons.
   « LES TITRES N'ONT PAS CHANGÉ » (4.24.0.42), captures de la 4.24.0.41 à
   l'appui : le russe coupé à 18 px, la roue sur la flèche en russe et en
   polonais. La 4.24.0.41 comptait la place sur les enfants du bloc du
   titre ; le décor y mettait la flèche, Twitch non. La flèche se joue donc
   désormais de quatre façons : dans le flux de la ligne ; posée par-dessus,
   enfant du bloc ; posée par-dessus, SŒUR du bloc — la 4.24.0.41 y rend
   trait pour trait les captures ; posée par-dessus depuis HORS de la barre.
   Et un moteur qui ne rendrait, d'un titre coupé, que sa partie visible :
   on ne peut pas observer d'ici celui de l'utilisateur.
   CE QUI SE MESURE :
     a) les vingt titres — dix langues, deux modes — sur une ligne, entiers,
        la roue après le titre et avant la flèche, dans les quatre cas — la
        flèche trouvée par son bord, dans la barre ou au bout de la ligne ;
     b) la taille de Twitch quand le titre tient, au pixel ; sinon juste ce
        qu'il faut de moins, jamais sous 12 px — et les cinq signalés réduits ;
     g) le moteur qui coupe : les cinq signalés réduits et entiers quand même ;
     h) une feuille qui marque sa taille « !important » : le titre se règle ;
     c) la langue qui change : le titre suit, et retrouve la taille de Twitch ;
     d) réglé, il ne s'écrit plus : aucune écriture de style ensuite ;
     e) trop étroit même à 12 px : une ligne et l'ellipse, la roue toujours
        devant la flèche ;
     f) le rapport : la langue, les tailles, les deux mesures, la place, ce
        qui la borne, la ligne.
   Mutants — l'ajustement retiré ; la flèche par-dessus ignorée ; la roue
   oubliée dans la place ; la taille native retenue au premier balayage ; le
   titre libre de passer à la ligne ; la largeur non bornée ; la largeur
   rendue ; et, en 4.24.0.42, la place comptée sur les seuls enfants du bloc,
   les sondages retirés, la mesure par canevas retirée, la taille posée sans
   « !important ». */
scenario('204. Le titre de la barre à la taille de sa langue — une ligne, entier, la roue devant la flèche, où qu\'elle soit', async () => {
  const LANGUES = ['fr-FR', 'en-US', 'de-DE', 'es-ES', 'pt-BR', 'it-IT', 'pl-PL', 'ru-RU', 'ja-JP', 'zh-CN'];
  /* `fleche` : « flux » (dans la ligne), « dessus » (enfant du bloc, posée
     par-dessus), « dehors » (sœur du bloc, posée par-dessus), « ailleurs »
     (hors de la barre, fixée sur le bout de la ligne). `coupeRange` : le
     moteur qui ne rend d'un titre coupé que sa partie visible. */
  /* LE VOILE DOIT SE LEVER APRÈS LA MISE EN PLACE (4.25.0.7). Sous la charge
     du banc complet, la page attendait parfois sa feuille et sa carte plus
     longtemps que le délai maximal du voile — 1,2 s au banc : il se levait
     seul, et i) lisait le titre du décor nu, 11,7 px, la taille d'un <h3>
     sans feuille. Rouge deux fois en trois passes, vert seul ; aucune
     écriture de l'extension en cause — elle ne descend jamais sous 12 px. La
     page est rouverte, trois fois au plus : ce que i) éprouve, c'est le
     titre réglé SOUS le voile, encore faut-il qu'il y en ait un. */
  const ouvrir = async (lang, o = {}) => {
    for (let essai = 1; ; essai++) {
      const { page, tot } = await ouvrirUne(lang, o);
      if (!tot || essai >= 3) return page;
      await page.close();
    }
  };
  const ouvrirUne = async (lang, { fleche = 'flux', largeur = 240, coupeRange = false, important = false } = {}) => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    /* LE TITRE AUX TROIS INSTANTS DU VOILE (4.24.0.43) : SOUS lui — relevé
       dans le retrait même de la classe, avant qu'il ait lieu —, À SA LEVÉE —
       au premier microtâche après la tâche qui l'a retirée, donc avant toute
       image —, puis les écritures de style qui suivent. `__avantLevee` est le
       crochet de la flèche tardive : elle paraît dans ce même retrait, après
       le dernier balayage, sans qu'aucune mutation de la barre ne la signale. */
    await page.addInitScript(() => {
      window.__sousVoile = null; window.__levee = null; window.__ecrituresApres = 0;
      const lire = () => {
        const h3 = document.querySelector('#side-nav .side-nav__title h3');
        return h3 ? { px: parseFloat(getComputedStyle(h3).fontSize) } : null;
      };
      const vrai = DOMTokenList.prototype.remove;
      DOMTokenList.prototype.remove = function (...noms) {
        if (window.__sousVoile === null && noms.includes('tse-loading') && document.body
            && this === document.body.classList && this.contains('tse-loading')) {
          window.__sousVoile = lire();
          window.__avantLevee?.();
        }
        return vrai.apply(this, noms);
      };
      const mo = new MutationObserver(() => {
        if (window.__levee !== null || window.__sousVoile === null) return;
        if (document.body.classList.contains('tse-loading')) return;
        window.__levee = lire();
        const h3 = document.querySelector('#side-nav .side-nav__title h3');
        if (h3) new MutationObserver((l) => { window.__ecrituresApres += l.length; })
          .observe(h3, { attributes: true, attributeFilter: ['style'] });
      });
      const armer = () => {
        if (!document.documentElement) { setTimeout(armer, 0); return; }
        mo.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['class'] });
      };
      armer();
    });
    await page.goto(URL_PAGE);
    // La feuille de la ligne arrive APRÈS les premiers balayages, comme celle de Twitch peut le faire.
    const tot = await page.evaluate(([l, f, w, c, imp]) => {
      // Le voile déjà levé avant la mise en place : la page est à rouvrir (cf. `ouvrir`).
      const tot = window.__sousVoile !== null;
      if (c) {
        /* Ce qu'un moteur rendrait des seuls glyphes VISIBLES d'un titre coupé :
           la boîte, moins la place de l'ellipse. Rendre la boîte entière ne
           suffisait pas à jouer le cas — la marge d'un pixel y faisait encore
           descendre le titre, d'un demi-pixel par balayage. */
        const vrai = Range.prototype.getBoundingClientRect;
        Range.prototype.getBoundingClientRect = function () {
          const b = vrai.call(this);
          const n = this.commonAncestorContainer;
          const el = n.nodeType === 1 ? n : n.parentElement;
          const vu = el?.clientWidth ?? b.width;
          return new DOMRect(b.x, b.y, b.width > vu + 0.5 ? Math.max(0, vu - 12) : b.width, b.height);
        };
      }
      const st = document.createElement('style');
      st.textContent = `#side-nav { width: ${w}px; position: relative; } #side-nav .side-nav__title { padding: 0 10px; position: relative; }`
        + ` #side-nav .side-nav__title h3 { font: 600 18px Inter, sans-serif${imp ? ' !important' : ''}; margin: 0; line-height: 24px; }`
        + ' #native-collapse { width: 30px; height: 30px; flex: 0 0 auto; }'
        + (f === 'dessus' || f === 'dehors' ? ' #native-collapse { position: absolute; right: 10px; top: 0; }' : '');
      document.head.appendChild(st);
      const fl = document.getElementById('native-collapse');
      const ligne = document.querySelector('#side-nav .side-nav__title');
      if (f === 'dehors') ligne.after(fl);
      // Hors de la barre, et qui SUIT la ligne, image par image, comme le ferait une vraie.
      const suivre = () => {
        const r = document.querySelector('#side-nav .side-nav__title')?.getBoundingClientRect();
        if (r) {
          const css = `position: fixed; z-index: 50; left: ${r.right - 10 - 30}px; top: ${r.top}px; width: 30px; height: 30px;`;
          if (fl.style.cssText !== css) fl.style.cssText = css;
        }
        requestAnimationFrame(suivre);
      };
      if (f === 'ailleurs') {
        document.body.appendChild(fl);
        suivre();
      }
      // La même, mais qui ne paraît qu'au dernier instant du voile.
      if (f === 'tardive') {
        fl.remove();
        window.__avantLevee = () => { document.body.appendChild(fl); suivre(); };
      }
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = l;
      window.__fx = { alpha: { id: '1', createdAt: new Date(Date.now() - 3600_000).toISOString(), viewers: 900, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '900');
      return tot;
    }, [lang, fleche, largeur, coupeRange, important]);
    // Le voile levé : sous lui, rien n'est touchable, et les sondages attendent.
    await attendre(page, () => !document.body.classList.contains('tse-loading'), 5000);
    await wait(page, 900);
    return { page, tot };
  };
  const mesurer = (page) => page.evaluate(() => {
    const ligne = document.querySelector('#side-nav .side-nav__title');
    const h3 = ligne.querySelector('h3'), roue = document.getElementById('tse-roue'), fleche = document.getElementById('native-collapse');
    const R = (e) => e.getBoundingClientRect();
    /* LA ROUE PAR SA MISE EN PAGE (4.24.0.43). Au premier lancement elle bat —
       « transform: scale » jusqu'à 1,18, autour de son centre — et sa boîte
       rendue va de 26 à 30,7 px selon l'instant : la place mesurée ici
       dépendait de la phase du battement, et un titre japonais qui tient à
       un pixel près passait pour trop long une fois sur deux. Le produit
       compte la largeur de mise en page ; le banc aussi. */
    const posee = (e) => { const b = R(e), c = (b.left + b.right) / 2, w = e.offsetWidth;
                           return [c - w / 2, c + w / 2]; };
    // Ce que le texte demanderait à la taille de Twitch, mesuré à part : une sonde, pas le titre lui-même.
    const demande = (px) => {
      const sonde = document.createElement('span');
      sonde.className = 'sonde-arrondie';            // l'espacement de k), quand il est posé
      sonde.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:600 ${px}px Inter, sans-serif`;
      sonde.textContent = h3.textContent;
      document.body.appendChild(sonde);
      const w = sonde.getBoundingClientRect().width;
      sonde.remove();
      return w;
    };
    const px = parseFloat(getComputedStyle(h3).fontSize);
    return { texte: h3.textContent, px, a18: demande(18), audessus: demande(px + 0.5),
             hauteur: R(h3).height, coupe: h3.scrollWidth > h3.clientWidth + 1,
             h3: [R(h3).left, R(h3).right], roue: posee(roue), fleche: [R(fleche).left, R(fleche).right],
             fin: R(ligne).right - 10, voie: window.tse.panneau.rapport().titre?.voie ?? null,
             sousVoile: window.__sousVoile?.px ?? null, levee: window.__levee?.px ?? null,
             ecrituresApres: window.__ecrituresApres };
  });
  const juste = (m) => m.hauteur <= 24 * 1.5 && !m.coupe
    && m.roue[0] >= m.h3[1] - 0.5 && m.roue[1] <= m.fleche[0] + 0.5 && m.fleche[1] <= m.fin + 0.5;
  const FACONS = ['flux', 'dessus', 'dehors', 'ailleurs'];
  const releves = Object.fromEntries(FACONS.map((f) => [f, []]));
  for (const fleche of FACONS) {
    for (const lang of LANGUES) {
      const page = await ouvrir(lang, { fleche });
      releves[fleche].push({ lang, mode: 'suivies', ...(await mesurer(page)) });
      await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]')?.click());
      await wait(page, 600);
      /* Hors de la barre, la flèche suit la ligne une image APRÈS le balayage
         qui l'a déplacée : c'est le suivant qui la retrouve. */
      if (fleche === 'ailleurs') {
        await attendre(page, () => window.tse.panneau.rapport().titre?.voie === 'sonde', 8000);
        await wait(page, 300);
      }
      releves[fleche].push({ lang, mode: 'top', ...(await mesurer(page)) });
      await page.close();
    }
  }
  const dire = (L) => L.map((m) => `${m.lang} ${m.mode} ${m.px}px ${m.voie}${juste(m) ? '' : ' ✗'} « ${m.texte} »`).join(' · ');
  const voies = { flux: 'ligne', dessus: 'dessus', dehors: 'dessus', ailleurs: 'sonde' };
  const enOrdre = (f) => releves[f].length === 20 && releves[f].every((m) => juste(m) && m.voie === voies[f]);
  ok('a) flèche dans le flux : les vingt titres sur une ligne, entiers, la roue après le titre et avant la flèche',
     enOrdre('flux'), dire(releves.flux.filter((m) => !juste(m) || m.voie !== voies.flux)));
  ok('a) flèche posée par-dessus, enfant du bloc du titre : les vingt aussi, la flèche trouvée par son bord',
     enOrdre('dessus'), dire(releves.dessus.filter((m) => !juste(m) || m.voie !== voies.dessus)));
  ok('a) flèche SŒUR du bloc, comme sur les captures de la 4.24.0.41 : les vingt aussi, la flèche trouvée dans la barre',
     enOrdre('dehors'), dire(releves.dehors.filter((m) => !juste(m) || m.voie !== voies.dehors)));
  ok('a) flèche venue de HORS de la barre : les vingt aussi, la flèche trouvée au bout de la ligne',
     enOrdre('ailleurs'), dire(releves.ailleurs.filter((m) => !juste(m) || m.voie !== voies.ailleurs)));
  /* b) LA PLACE, mesurée sur la ligne et non lue dans le code : de l'entrée
     du titre au bord de la ligne, moins la roue, la flèche et leurs deux
     écarts. Un titre qui y tient à 18 px garde 18 px ; un autre descend, et
     pas plus que de raison : un demi-pixel au-dessus, il ne tiendrait plus.
     Cela se mesure (4.33.0.17) : la règle de trois d'avant ne valait que là
     où la largeur suit la taille. */
  const tous = FACONS.flatMap((f) => releves[f]);
  const tailleJuste = (m) => {
    const place = m.fin - m.h3[0] - (m.roue[1] - m.roue[0]) - (m.fleche[1] - m.fleche[0]) - 2 * 6;
    if (m.a18 <= place - 1) return m.px === 18;
    if (m.px === 12) return true;
    return m.px > 12 && m.px < 18 && place - (m.h3[1] - m.h3[0]) >= -0.5 && m.audessus > place - 1;
  };
  const signales = ['en-US', 'es-ES', 'pl-PL', 'ru-RU', 'ja-JP'];
  ok('b) la taille de Twitch quand le titre tient ; sinon juste ce qu\'il faut de moins, jamais sous 12 px — et les cinq signalés réduits, le français intact',
     tous.every(tailleJuste) && tous.every((m) => m.px >= 12)
     && signales.every((l) => tous.filter((m) => m.lang === l && m.mode === 'suivies').every((m) => m.px < 18))
     && tous.filter((m) => m.lang === 'fr-FR').every((m) => m.px === 18),
     tous.filter((m) => !tailleJuste(m)).map((m) => `${m.lang}/${m.mode} ${m.px}px ✗ (${m.voie}, texte à 18 px `
       + `${Math.round(m.a18)}, place ${Math.round(m.fin - m.h3[0] - (m.roue[1] - m.roue[0]) - (m.fleche[1] - m.fleche[0]) - 12)})`).join(' · '));

  /* i) LE TITRE EST PRÊT SOUS LE VOILE (4.24.0.43). Signalé sur captures :
     « les titres deviennent plus petits après le voile ». Les sondages qui
     trouvent une flèche venue d'ailleurs attendaient la levée : le titre se
     montrait à la taille de Twitch, puis rapetissait au premier balayage
     suivant. Les quatre façons, les dix langues : la taille relevée sous le
     voile, celle de la levée et la finale sont la même, et rien ne s'écrit
     après. Mutant — les sondages qui attendent la levée. */
  const prets = FACONS.flatMap((f) => releves[f].filter((m) => m.mode === 'suivies').map((m) => ({ f, ...m })));
  const pret = (m) => m.sousVoile === m.px && m.levee === m.px && m.ecrituresApres === 0;
  ok('i) sous le voile déjà, le titre a sa taille finale — et la garde à sa levée, sans une écriture après : quatre façons, dix langues',
     prets.length === 40 && prets.every(pret),
     prets.filter((m) => !pret(m)).map((m) => `${m.f}/${m.lang} sous ${m.sousVoile} · levée ${m.levee}`
       + ` · fin ${m.px} · ${m.ecrituresApres} écriture(s)`).join(' | '));

  /* j) LA FLÈCHE QUI ARRIVE APRÈS LE DERNIER BALAYAGE. Hors de la barre,
     elle ne déclenche rien : un balayage ne naît que d'une mutation DANS la
     barre. Elle paraît ici dans le retrait même du voile — sous lui, le titre
     était donc juste à la taille de Twitch, et c'est la levée qui doit le
     régler, avant la première image. Puis un balayage forcé : rien ne
     change. Mutant — le réglage à la levée retiré. */
  const tardives = [];
  for (const lang of ['en-US', 'ru-RU', 'ja-JP']) {
    const page = await ouvrir(lang, { fleche: 'tardive' });
    await page.evaluate(() => {
      const t = document.createElement('div');
      document.getElementById('cards').appendChild(t);
      t.remove();
    });
    await wait(page, 600);
    tardives.push({ lang, mode: 'tardive', ...(await mesurer(page)) });
    await page.close();
  }
  ok('j) une flèche venue d\'ailleurs au dernier instant du voile : le titre réglé à sa levée même, et plus touché ensuite',
     tardives.every((m) => m.sousVoile > m.levee && m.levee === m.px && juste(m) && tailleJuste(m)
                         && m.voie === 'sonde' && m.ecrituresApres === 0),
     tardives.map((m) => `${m.lang} sous ${m.sousVoile} · levée ${m.levee} · fin ${m.px} · ${m.voie}`
       + ` · ${m.ecrituresApres} écriture(s)${juste(m) ? '' : ' ✗'}`).join(' | '));

  /* g) LE MOTEUR QUI COUPE. Flèche dans le flux, c'est là qu'il mord : le
     titre y prend la place exacte, et un texte coupé mesuré par sa partie
     visible y paraît tenir — 18 px, coupé, pour toujours. Mutant — la mesure
     par canevas retirée. */
  const coupes = [];
  for (const lang of signales) {
    const page = await ouvrir(lang, { fleche: 'flux', coupeRange: true });
    coupes.push({ lang, ...(await mesurer(page)) });
    await page.close();
  }
  ok('g) un moteur qui ne rendrait d\'un titre coupé que sa partie visible : les cinq signalés réduits et entiers quand même',
     coupes.every((m) => juste(m) && m.px < 18 && tailleJuste(m)), dire(coupes));

  /* k) CHAQUE LETTRE ARRONDIE AU PIXEL (4.33.0.17). Trouvé par les machines de
     GitHub, où le titre japonais demande autant de place à 13,5 px qu'à 14. La
     règle de trois disait que 13,5 tenait, la mesure à 13,5 disait 13, et
     celle-ci 13,5 de nouveau : la taille changeait à chaque balayage, et une
     fois sur deux le titre passait à la ligne. Un espacement ramène ici chaque
     lettre au pixel entier, quelle que soit la police de la machine. Neuf
     largeurs de barre, cinq balayages chacune : la plus grande taille qui
     tienne, et, posée, plus une écriture. Mutant — la taille prise à la règle
     de trois, sans vérifier. */
  {
    const page = await ouvrir('ja-JP', { fleche: 'flux' });
    const balayer = () => page.evaluate(async () => {
      const d = document.createElement('div'), n = window.tse.panneau.rapport().page.balayages.total;
      document.getElementById('cards').appendChild(d); d.remove();
      for (let i = 0; i < 60 && window.tse.panneau.rapport().page.balayages.total === n; i++) await new Promise((r) => { setTimeout(r, 50); });
      return parseFloat(getComputedStyle(document.querySelector('#side-nav .side-nav__title h3')).fontSize);
    });
    const poses = [];
    for (let largeur = 234; largeur <= 258; largeur += 3) {
      await page.evaluate((w) => {
        const st = document.getElementById('arrondi') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'arrondi' }));
        st.textContent = `#side-nav { width: ${w}px !important; } #side-nav .side-nav__title h3, .sonde-arrondie { letter-spacing: calc(round(up, 1em, 1px) - 1em) !important; }`;
      }, largeur);
      await balayer();
      await page.evaluate(() => {
        window.__obsTitre?.disconnect();
        window.__ecrituresTitre = 0;
        window.__obsTitre = new MutationObserver((l) => { window.__ecrituresTitre += l.length; });
        window.__obsTitre.observe(document.querySelector('#side-nav .side-nav__title h3'), { attributes: true, attributeFilter: ['style'] });
      });
      const tailles = [];
      for (let i = 0; i < 4; i++) tailles.push(await balayer());
      poses.push({ largeur, tailles, ecritures: await page.evaluate(() => window.__ecrituresTitre), ...(await mesurer(page)) });
    }
    await page.close();
    ok('k) des lettres arrondies au pixel : la plus grande taille qui tienne, sur une ligne, et la même d\'un balayage à l\'autre — neuf largeurs de barre',
       poses.every((m) => juste(m) && tailleJuste(m) && m.px === m.tailles[0] && new Set(m.tailles).size === 1 && m.ecritures === 0)
       && new Set(poses.map((m) => m.px)).size >= 3,
       JSON.stringify(poses.map((m) => [m.largeur, m.px, m.tailles.join('/'), `${m.ecritures} écriture(s)`, juste(m), tailleJuste(m), Math.round(m.audessus)])));
  }

  /* h) UNE FEUILLE QUI MARQUERAIT SA TAILLE « !important ». Rien ne dit que
     Twitch ne le fera pas ; le style en ligne, lui, l'emporte s'il l'est
     aussi. Mutant — la taille posée sans « !important ». */
  {
    const page = await ouvrir('ru-RU', { fleche: 'dehors', important: true });
    const m = await mesurer(page);
    ok('h) une feuille qui marque sa taille « !important » : le titre russe se règle quand même, entier, la roue devant la flèche',
       juste(m) && m.px < 18 && tailleJuste(m), dire([{ lang: 'ru-RU', mode: 'suivies', ...m }]));
    await page.close();
  }

  // ── c) d) f) : une page, deux langues ─────────────────────────────────────
  {
    const page = await ouvrir('ru-RU', { fleche: 'dehors' });
    const ru = await mesurer(page);
    // d) réglé : plus une écriture de style sur le titre, deux secondes durant.
    await page.evaluate(() => {
      window.__ecrituresTitre = 0;
      new MutationObserver((l) => { window.__ecrituresTitre += l.length; })
        .observe(document.querySelector('#side-nav .side-nav__title h3'), { attributes: true, attributeFilter: ['style'] });
    });
    await wait(page, 2000);
    const ecritures = await page.evaluate(() => window.__ecrituresTitre);
    const rapportRu = await page.evaluate(() => window.tse.panneau.rapport().titre);
    await page.evaluate(() => { document.documentElement.lang = 'fr-FR'; });
    await attendre(page, () => document.querySelector('#side-nav .side-nav__title h3')?.textContent === 'Chaînes suivies', 10_000);
    await wait(page, 400);
    const fr = await mesurer(page);
    const inline = await page.evaluate(() => document.querySelector('#side-nav .side-nav__title h3').style.fontSize);
    ok('c) la langue change : le titre russe, réduit, devient « Chaînes suivies » et retrouve la taille de Twitch, sans style à nous',
       ru.px < 18 && juste(ru) && fr.texte === 'Chaînes suivies' && fr.px === 18 && inline === '' && juste(fr),
       JSON.stringify({ ru: [ru.texte, ru.px], fr: [fr.texte, fr.px], inline }));
    ok('d) réglé une fois, le titre ne s\'écrit plus : aucune écriture de style en deux secondes',
       ecritures === 0, `${ecritures} écriture(s)`);
    ok('f) au rapport : la langue, la taille native et celle posée, les deux mesures du texte, la place, ce qui la borne — la flèche, nommée —, et la ligne',
       rapportRu?.langue === 'ru' && rapportRu.natifPx === 18 && rapportRu.posePx === ru.px && rapportRu.coupe === false
       && rapportRu.placePx > 0 && rapportRu.textePx > rapportRu.placePx && rapportRu.calculePx === rapportRu.posePx
       && rapportRu.toilePx > 0 && Math.abs(rapportRu.toilePx - rapportRu.rangePx) < 2
       && rapportRu.voie === 'dessus' && /^button#native-collapse\[/.test(rapportRu.obstacle || '') && rapportRu.obstacleGauchePx > 0
       && /button#tse-roue \d+px/.test(rapportRu.ligne || ''),
       JSON.stringify(rapportRu));
    await page.close();
  }

  // ── e) trop étroit même à 12 px ───────────────────────────────────────────
  {
    const page = await ouvrir('ru-RU', { fleche: 'dehors', largeur: 190 });
    const m = await mesurer(page);
    ok('e) trop étroit même à 12 px : le russe reste sur une ligne, à 12 px, coupé d\'une ellipse ; la roue toujours devant la flèche',
       m.px === 12 && m.coupe && m.hauteur <= 24 * 1.5 && m.roue[0] >= m.h3[1] - 0.5 && m.roue[1] <= m.fleche[0] + 0.5,
       JSON.stringify(m));
    await page.close();
  }

  // ── g) la mesure du texte se retient (4.25.0.10) ──────────────────────────
  {
    /* Chaque balayage règle le titre, et remesurait son texte au canevas pour
       la même largeur. Elle se retient tant que rien ne la change ; une police
       qui finit de charger, ou un texte neuf, la font refaire. Les mesures sont
       comptées au canevas, que le titre seul emploie ; les balayages, par le
       rapport, chacun provoqué par une mutation de la barre. Mutants — la clé
       sans le texte ; sans le compteur des polices ; la mesure jamais retenue. */
    const page = await ouvrir('ru-RU', { fleche: 'dehors' });
    await page.evaluate(() => {
      window.__mesures = 0;
      const vrai = CanvasRenderingContext2D.prototype.measureText;
      CanvasRenderingContext2D.prototype.measureText = function (t) { window.__mesures += 1; return vrai.call(this, t); };
    });
    const balayer = async (n) => {
      for (let i = 0; i < n; i++) {
        const avant = await page.evaluate(() => {
          const d = document.createElement('div');
          document.getElementById('cards').appendChild(d);
          d.remove();
          return window.tse.panneau.rapport().page.balayages.total;
        });
        await attendre(page, (k) => window.tse.panneau.rapport().page.balayages.total > k, 5000, avant);
      }
      return page.evaluate(() => window.__mesures);
    };
    const auRepos = await balayer(3);
    const pxRepos = (await mesurer(page)).px;
    await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
    const apresPolice = await balayer(1);
    const ensuite = await balayer(2);
    await page.evaluate(() => { document.documentElement.lang = 'pl-PL'; });
    await attendre(page, () => document.querySelector('#side-nav .side-nav__title h3')?.textContent === 'Obserwowane kanały', 10_000);
    await balayer(1);
    const pl = await mesurer(page);
    const apresTexte = await page.evaluate(() => window.__mesures);
    ok('g) d\'un balayage à l\'autre, le titre ne remesure pas son texte : trois balayages, aucune mesure, la même taille',
       auRepos === 0 && pxRepos < 18, JSON.stringify({ auRepos, pxRepos }));
    ok('…mais une police chargée le fait remesurer, une fois, et un texte neuf aussi — le polonais trouve sa taille',
       apresPolice >= 1 && apresPolice <= 4 && ensuite === apresPolice && apresTexte > ensuite && juste(pl) && pl.texte === 'Obserwowane kanały',
       JSON.stringify({ apresPolice, ensuite, apresTexte, pl: [pl.texte, pl.px] }));
    await page.close();
  }
});

/* ═════════ UN TWITCH DANS UNE LANGUE QUE L'EXTENSION NE PARLE PAS ══════════
   DEMANDÉ APRÈS LA 4.24.0.43 : « traite complètement les repères qui
   dépendent encore de la langue ». L'audit a trouvé deux familles.

   CE QUI SE LISAIT DANS UN TEXTE TRADUIT : l'alt du mini-avatar d'un
   co-streamer, seul signe qu'une carte n'était pas neutre ; le libellé
   « déconnecté », cherché dans tout le texte de la carte, titre du direct
   compris ; les abréviations des compteurs, cinq connues sur trente.

   CE QUI S'ÉCRIVAIT DANS LA LANGUE DE NOS LIBELLÉS et non dans celle de
   Twitch : les catégories (cf. 65) et les compteurs. Un Twitch suédois
   recevait de l'anglais au format américain, un Twitch d'Espagne le format
   mexicain.

   Les attendus de format se calculent DANS LA PAGE, par l'`Intl` de Chromium
   (cf. 64 : l'ICU de Node n'écrit pas toujours comme celle du navigateur). */
scenario('206. Un Twitch dans une langue que l\'extension ne parle pas — ses compteurs, son texte accessible, ses co-streams, ses titres', async () => {
  const monter = async (lang, poser) => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.goto(URL_PAGE);
    await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* refusé */ } });
    await page.evaluate(([l, f]) => {
      // Le libellé natif du décor est français, et gagnerait sur la page (cf. 64).
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = l;
      window.__h = new Date(Date.now() - 3600_000).toISOString();
      new Function(f)();
    }, [lang, `(${poser})()`]);
    return page;
  };

  /* a) LE COMPTEUR S'ÉCRIT COMME CELUI DE TWITCH. Suédois, coréen et turc
     n'ont pas de libellés chez nous ; l'espagnol d'Espagne n'a pas le format
     du mexicain ; le japonais sert de témoin. Mutant — la locale de nos
     libellés. */
  const formats = [];
  for (const lang of ['sv-SE', 'ko-KR', 'tr', 'es-ES', 'es-MX', 'ja-JP']) {
    const page = await monter(lang, () => {
      window.__fx = { alpha: { id: '1', createdAt: window.__h, viewers: 18234, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '18234');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1, 10_000);
    await wait(page, 300);
    formats.push(await page.evaluate((l) => ({
      lang: l, vu: document.querySelector('.tse-viewers')?.textContent ?? null,
      attendu: new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 1 }).format(18234),
      twitch: window.tse.panneau.rapport().langue?.twitch ?? null,
    }), lang));
    await page.close();
  }
  ok('a) le compteur s\'écrit dans la langue de Twitch, sa région comprise : suédois, coréen, turc, Espagne, Mexique, japonais',
     formats.every((f) => f.vu === f.attendu && f.twitch === f.lang),
     JSON.stringify(formats));

  /* a bis) LA LANGUE DE TWITCH SE RETIENT, ET SE RELIT (4.25.0.10). Elle se
     calcule une fois tant que ni la langue de la page ni la nôtre ne bougent.
     Chacune des deux, changée seule, doit la faire recalculer : la page passe
     d'Espagne au Mexique, la nôtre restant l'espagnol ; puis notre langue
     passe du français à l'allemand — le libellé natif français disparaît —
     sans que la page change. Mutants — la mémoire sans la langue de la page ;
     sans la nôtre. */
  const relue = await (async () => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.goto(URL_PAGE);
    await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* refusé */ } });
    const balayer = async () => {
      const avant = await page.evaluate(() => {
        const d = document.createElement('div');
        document.getElementById('cards').appendChild(d);
        d.remove();
        return window.tse.panneau.rapport().page.balayages.total;
      });
      await attendre(page, (k) => window.tse.panneau.rapport().page.balayages.total > k, 5000, avant);
      await wait(page, 100);
    };
    const lire = (l) => page.evaluate((x) => ({ vu: document.querySelector('.tse-viewers')?.textContent ?? null,
      attendu: new Intl.NumberFormat(x, x.startsWith('de') ? {} : { notation: 'compact', maximumFractionDigits: 1 }).format(18234) }), l);
    // Page d'Espagne, libellé natif ôté : notre langue est l'espagnol.
    await page.evaluate(() => {
      document.querySelector('.side-nav-section').removeAttribute('aria-label');
      document.documentElement.lang = 'es-ES';
      window.__fx = { alpha: { id: '1', createdAt: new Date(Date.now() - 3600_000).toISOString(), viewers: 18234, game: 'G', tags: [] } };
      window.__addCard('alpha', 'G', '18234');
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1, 10_000);
    await balayer();
    const espagne = await lire('es-ES');
    await page.evaluate(() => { document.documentElement.lang = 'es-MX'; });
    await balayer();
    const mexique = await lire('es-MX');
    // Page allemande, libellé natif français : notre langue est le français…
    await page.evaluate(() => {
      document.documentElement.lang = 'de-DE';
      document.querySelector('.side-nav-section').setAttribute('aria-label', 'Chaînes suivies');
    });
    await balayer();
    const francais = await lire('fr-FR');
    // …puis le libellé part : la nôtre devient l'allemand, la page n'a pas bougé.
    await page.evaluate(() => { document.querySelector('.side-nav-section').removeAttribute('aria-label'); });
    await balayer();
    const allemand = await lire('de-DE');
    await page.close();
    return { espagne, mexique, francais, allemand };
  })();
  ok('a bis) la langue de Twitch se recalcule quand la page en change, et quand la nôtre en change — l\'une sans l\'autre',
     Object.values(relue).every((x) => x.vu === x.attendu) && relue.espagne.vu !== relue.mexique.vu
     && relue.francais.vu !== relue.allemand.vu,
     JSON.stringify(relue));

  /* b) ET IL SE LIT DANS LA SIENNE, tant que l'API n'a pas répondu — ici,
     jamais. Japonais par myriades, russe en toutes lettres : « 17.9万 » et
     « 1,2 млн » valaient zéro, et la chaîne la plus regardée finissait en
     bas de la liste. Mutant — les cinq suffixes d'avant. */
  const lus = {};
  for (const [lang, cartes, ordre] of [
    ['ja-JP', [['un', '6286'], ['deux', '2.6万'], ['trois', '17.9万']], 'trois,deux,un'],
    ['ru-RU', [['un', '9870'], ['deux', '18,2 тыс.'], ['trois', '1,2 млн']], 'trois,deux,un'],
  ]) {
    const page = await monter(lang, `() => {
      window.__failNext = 9999;
      for (const [l, v] of ${JSON.stringify(cartes)}) window.__addCard(l, 'G', v);
    }`);
    await wait(page, 2500);
    lus[lang] = { ordre: await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
      .map((c) => c.dataset.tseLogin).filter(Boolean).join(',')), attendu: ordre };
    await page.close();
  }
  ok('b) sans l\'API, les compteurs de Twitch se lisent dans sa langue : « 17.9万 » devant « 2.6万 » devant « 6286 », « 1,2 млн » devant « 18,2 тыс. »',
     Object.values(lus).every((x) => x.ordre === x.attendu), JSON.stringify(lus));

  /* c) LE TEXTE DU LECTEUR D'ÉCRAN : le nombre entier, suffixe compris.
     « 17.9万人の視聴者 » devenait « 18万万人の視聴者 », « 18,2 тыс. зрителей »
     « 20,5 тыс.тыс. зрителей ». Les cas, et ce que chacun éprouve :
       — japonais et russe : le nombre que Twitch affiche à côté ;
       — puis le nombre qu'on y a soi-même écrit, quand l'API change d'avis
         sans que Twitch ait redessiné la carte — et la phrase COLLÉE, comme
         le relevé anglais l'écrit (« 859viewers ») : « 180Kviewers » ;
       — un suffixe écrit autrement qu'à côté (« 17.9 万 ») : le repli ;
       — un nombre plein, dont l'espace qui suit ne doit pas tomber.
     Mutants — l'expression d'avant ; chaque voie retirée. */
  const accessibles = [];
  for (const [lang, visuel, phrase, compte, puis] of [
    ['ja-JP', '17.9万', '17.9万人の視聴者', 180000, 250000],
    ['ru-RU', '18,2 тыс.', '18,2 тыс. зрителей', 20500, null],
    ['en-US', '179K', '179Kviewers', 180000, 250000],
    ['ja-JP', '17.9万', '17.9 万人の視聴者', 180000, null],
    ['en-US', '179K', '179,000 viewers', 180000, null],
  ]) {
    const page = await monter(lang, `() => {
      window.__fx = { alpha: { id: '1', createdAt: window.__h, viewers: ${compte}, game: 'G', tags: [] } };
      const c = window.__addCard('alpha', 'G', ${JSON.stringify(visuel)});
      c.querySelector('.sr-only').textContent = ${JSON.stringify(phrase)};
    }`);
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1, 10_000);
    await wait(page, 400);
    const lire = () => page.evaluate((l) => ({
      lang: l, texte: document.querySelector('.sr-only')?.textContent ?? null,
      nombre: document.querySelector('.tse-viewers')?.textContent ?? null }), lang);
    const r = await lire();
    if (puis) {
      await page.evaluate((v) => { window.__fx.alpha.viewers = v; }, puis);
      await attendre(page, (v) => document.querySelector('[data-tse-viewers]')?.dataset.tseViewers === String(v), 10_000, puis);
      await wait(page, 300);
      r.ensuite = await lire();
    }
    accessibles.push(r);
    await page.close();
  }
  const [ja, ru, colle, espace, plein] = accessibles;
  ok('c) le texte du lecteur d\'écran prend le nombre entier, suffixe compris — japonais, russe, collé, espacé, plein',
     ja.texte === `${ja.nombre}人の視聴者` && ja.ensuite?.texte === `${ja.ensuite?.nombre}人の視聴者`
     && ja.ensuite?.nombre !== ja.nombre
     && ru.texte === `${ru.nombre} зрителей`
     && colle.texte === `${colle.nombre}viewers` && colle.ensuite?.texte === `${colle.ensuite?.nombre}viewers`
     && colle.ensuite?.nombre !== colle.nombre
     && espace.texte === `${espace.nombre}人の視聴者` && plein.texte === `${plein.nombre} viewers`,
     JSON.stringify(accessibles));

  /* c bis) RIEN À RECALER QUAND RIEN N'A BOUGÉ (4.25.0.10). Chaque balayage
     reparcourait le bloc du compteur de chaque carte pour y réécrire le
     nombre déjà écrit. Trois balayages où rien ne change n'en parcourent plus
     aucun — le parcours se compte par `querySelectorAll('*')`, que lui seul
     emploie. Et la phrase que Twitch rend de nouveau, avec SON nombre, est
     recalée au balayage suivant : le texte du bloc fait partie de ce qui est
     comparé. Mutants — la comparaison sans le texte du bloc ; le parcours
     jamais sauté. */
  {
    const page = await monter('ja-JP', `() => {
      window.__fx = { alpha: { id: '1', createdAt: window.__h, viewers: 180000, game: 'G', tags: [] } };
      const c = window.__addCard('alpha', 'G', '17.9万');
      c.querySelector('.sr-only').textContent = '17.9万人の視聴者';
    }`);
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1, 10_000);
    await wait(page, 400);
    await page.evaluate(() => {
      window.__parcours = 0;
      const vrai = Element.prototype.querySelectorAll;
      Element.prototype.querySelectorAll = function (s) {
        // Un bloc de compteur d'une carte de Twitch ; les clones ont leur propre nettoyage.
        if (s === '*' && this.closest?.('.side-nav-card') && !this.closest('[data-tse-synthetic="true"]')) window.__parcours += 1;
        return vrai.call(this, s);
      };
    });
    const balayer = async (n) => {
      for (let i = 0; i < n; i++) {
        const avant = await page.evaluate(() => {
          const d = document.createElement('div');
          document.getElementById('cards').appendChild(d);
          d.remove();
          return window.tse.panneau.rapport().page.balayages.total;
        });
        await attendre(page, (k) => window.tse.panneau.rapport().page.balayages.total > k, 5000, avant);
      }
    };
    await balayer(3);
    const repos = await page.evaluate(() => ({ parcours: window.__parcours,
      texte: document.querySelector('.sr-only').textContent, nombre: document.querySelector('.tse-viewers').textContent }));
    /* Twitch redessine sa phrase, avec son nombre à lui. Le recalage suit le
       balayage qui applique les données de la chaîne — tout de suite si elles
       sont fraîches, au retour de leur requête sinon : on l'attend, cinq
       secondes au plus, au lieu de le lire juste après le balayage. */
    await page.evaluate(() => { document.querySelector('.sr-only').textContent = '17.9万人の視聴者'; });
    await balayer(1);
    await attendre(page, () => document.querySelector('.sr-only').textContent
      === `${document.querySelector('.tse-viewers').textContent}人の視聴者`, 5000);
    const redessin = await page.evaluate(() => ({ parcours: window.__parcours,
      texte: document.querySelector('.sr-only').textContent, nombre: document.querySelector('.tse-viewers').textContent }));
    ok('c bis) trois balayages où rien ne bouge ne reparcourent aucun bloc de compteur — et la phrase reste juste',
       repos.parcours === 0 && repos.texte === `${repos.nombre}人の視聴者` && repos.nombre !== '17.9万',
       JSON.stringify(repos));
    ok('…mais la phrase que Twitch redessine avec son nombre est recalée au balayage suivant',
       redessin.parcours >= 1 && redessin.texte === `${redessin.nombre}人の視聴者`, JSON.stringify(redessin));
    await page.close();
  }

  /* d) LE CO-STREAMER, RECONNU À SA PLACE. L'alt de son mini-avatar est ici
     dans une langue qu'aucune table ne connaît. Il ne sert pas de gabarit à
     la carte sponsorisée, qui reste à la hauteur d'une carte ordinaire ; et
     quand il est la SEULE carte en direct, les cartes que Top Chaînes en
     fabrique ne portent pas l'avatar de son hôte. Mutants — l'alt rétabli
     dans isPlainCard ; dans le nettoyage des clones. */
  const pg = await monter('fr', () => {
    // La carte ordinaire de Twitch, modélisée comme au 166.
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
    window.__fx = {
      duo:    { id: 'd1', createdAt: window.__h, viewers: 9000, game: 'G', tags: [] },
      soleil: { id: 'd2', createdAt: window.__h, viewers: 3100, game: 'Just Chatting', tags: [] },
      etoile: { id: 'd3', createdAt: window.__h, viewers: 1200, game: 'G', tags: [] },
    };
    window.__costreamHost = { duo: 'hote' };
    window.__addCard('duo', 'G', '9 000');
    document.querySelector('.side-nav-card .tse-mini img').setAttribute('alt', 'Kunelsendo de hote');
    window.__addPromotedCard('soleil', 'Discussions', '3,1 k', 'Savonia', 'xx');
    window.__addCard('etoile', 'G', '1 200');
  });
  await attendre(pg, () => !!document.querySelector('.side-nav-card[data-tse-login="soleil"].tse-promu-gabarit'), 15_000);
  await wait(pg, 500);
  /* Le pseudo par rapport à son lien : c'est ce que le gabarit recopie. Sur
     la carte du co-streamer, le mini-avatar ajoute une ligne et le pseudo
     monte — la PRÉMISSE, sans quoi la carte ne serait pas un mauvais gabarit. */
  const pseudos = await pg.evaluate(() => {
    const pos = (l) => {
      const c = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
      const a = c.querySelector('a').getBoundingClientRect(), n = c.querySelector('p.tse-nom').getBoundingClientRect();
      return [Math.round((n.left - a.left) * 10) / 10, Math.round((n.top - a.top) * 10) / 10,
              Math.round(a.height * 10) / 10];
    };
    return { duo: pos('duo'), soleil: pos('soleil'), etoile: pos('etoile') };
  });
  await pg.close();
  const pareil = (u, v) => u.every((x, i) => Math.abs(x - v[i]) <= 1);
  ok('d) le co-streamer à l\'alt inconnu ne sert pas de gabarit : la carte sponsorisée prend la mesure d\'une carte ordinaire',
     pareil(pseudos.soleil, pseudos.etoile) && Math.abs(pseudos.duo[1] - pseudos.etoile[1]) > 2,
     JSON.stringify(pseudos));

  const p2 = await monter('fr', () => {
    window.__fx = { duo: { id: 'e1', createdAt: window.__h, viewers: 9000, game: 'G', tags: [] } };
    window.__costreamHost = { duo: 'hote' };
    window.__addCard('duo', 'G', '9 000');
    document.querySelector('.side-nav-card .tse-mini img').setAttribute('alt', 'Kunelsendo de hote');
    const cats = [];
    for (let i = 0; i < 2; i++) {
      const streams = [];
      for (let k = 0; k < 20; k++) streams.push({ login: `g${i}_${k}`, viewers: 5000 - k, tags: ['English'] });
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    window.__cats = cats;
  });
  await attendre(p2, () => !!document.querySelector('.side-nav-card[data-tse-login="duo"] .tse-uptime'), 15_000);
  await p2.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(p2, () => document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]').length >= 10, 12_000);
  await wait(p2, 900);
  const top = await p2.evaluate(() => {
    const faites = [...document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]')];
    return { fabriquees: faites.length,
             avatarsHote: faites.filter((c) => !!c.querySelector('[data-a-target="side-nav-card-metadata"] img')).length,
             modele: window.tse.panneau.rapport().page.modele };
  });
  await p2.close();
  ok('d) …et seul en direct, il sert de modèle sans prêter l\'avatar de son hôte aux cartes fabriquées',
     top.fabriquees >= 10 && top.avatarsHote === 0 && top.modele === 'repli', JSON.stringify(top));

  /* e) LE TITRE DU DIRECT N'EST PAS UN ÉTAT. Twitch écrit parfois le titre
     en troisième ligne ; « going offline soon », « déconnecté demain » ou
     « desconectado » y faisaient passer une chaîne EN DIRECT pour hors
     ligne, et la masquaient. Mutant — le libellé d'avant. */
  const p3 = await monter('fr', () => {
    window.__fx = { titre: { id: 'f1', createdAt: window.__h, viewers: 900, game: 'G', tags: [] } };
    const c = window.__addCard('titre', 'G', '900');
    const ligne = document.createElement('div');
    ligne.innerHTML = '<p>going offline soon — déconnecté demain</p>';
    c.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(ligne);
    window.__addCard('dort', 'G', 'Déconnecté', false);
  });
  await wait(p3, 2500);
  const etats = await p3.evaluate(() => Object.fromEntries([...document.querySelectorAll('.side-nav-card')]
    .map((c) => [(c.querySelector('a')?.getAttribute('href') || '').slice(1), c.dataset.tseOffline === 'true'])));
  await p3.close();
  ok('e) un titre de direct qui dit « offline » ne masque pas la chaîne ; la chaîne hors ligne, elle, l\'est toujours',
     etats.titre === false && etats.dort === true, JSON.stringify(etats));

  /* f) LA SECTION SUIVIE SANS SA CLASSE NI SON LIBELLÉ : followedSection la
     retrouve par ses cartes, et le masquage des sections le sait désormais.
     Un filtre posé ne la cache plus. Mutant — la section reconnue à sa seule
     classe ou à son libellé. */
  const p4 = await monter('sv-SE', () => {
    // Plus une classe « followed-side-nav-header », ni sur l'en-tête ni sur ce qu'il contient.
    for (const e of document.querySelectorAll('.side-nav-section [class*="followed-side-nav-header"]')) {
      e.className = [...e.classList].filter((k) => !k.includes('followed-side-nav-header')).join(' ');
    }
    window.__fx = {
      un:   { id: 'g1', createdAt: window.__h, viewers: 900, game: 'G', tags: [] },
      deux: { id: 'g2', createdAt: window.__h, viewers: 800, game: 'H', tags: [] },
    };
    window.__addCard('un', 'G', '900');
    window.__addCard('deux', 'H', '800');
  });
  await attendre(p4, () => !!document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="G"]'), 10_000);
  await p4.evaluate(() => ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })(document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="G"]')));
  await wait(p4, 800);
  const section = await p4.evaluate(() => {
    const s = document.querySelector('#cards').closest('.side-nav-section');
    return { masquee: s.classList.contains('tse-section-hidden'),
             visibles: [...s.querySelectorAll('.side-nav-card')].filter((c) => c.getClientRects().length > 0).length };
  });
  await p4.close();
  ok('f) sans classe d\'en-tête ni libellé connu, la section suivie reste visible sous un filtre',
     !section.masquee && section.visibles === 1, JSON.stringify(section));
});
