// Le co-stream : le combiné, sa signature, ses membres, sa pastille, et le
// curseur de la barre qui ouvre la salle.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, RACINE } from '../support/banc.mjs';
import { fresh, state, pageVariante } from '../support/pages.mjs';

// ═════════ 17. Badge collab — comportement préservé après optimisation ═════════
scenario('17. Badge collab — le pré-filtre ne change rien au comportement', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      solo:  { id:'1', createdAt:iso, viewers:1000, game:'G', tags:[] },
      duo:   { id:'2', createdAt:iso, viewers:2000, game:'G', tags:[] },
      trio:  { id:'3', createdAt:iso, viewers:3000, game:'G', tags:[] },
    };
    window.__addCard('solo', 'G', '1 k');
    // Forme « élément » : un nœud feuille dont tout le texte vaut « +3 ».
    const d = window.__addCard('duo', 'G', '2 k');
    const sp = document.createElement('span');
    sp.textContent = '+3';
    d.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
    /* ET SON PSEUDO N'A PAS LE CROCHET DE TWITCH. C'est le second signalement,
       sur la même chaîne : la disposition « En live avec » ne porte pas
       data-a-target="side-nav-title". Le repli de modèle ne servait alors à
       rien — le clonage renonçait juste après, et « Top Chaînes » restait vide
       avec « modele: repli » écrit dans le rapport. */
    d.querySelector('p[data-a-target="side-nav-title"]').removeAttribute('data-a-target');
    // Forme « texte en fin de nœud » : « Cat +2 » dans un même nœud texte.
    const t = window.__addCard('trio', 'G', '3 k');
    t.querySelector('p[title]').textContent = 'Cat +2';
  });
  await wait(page, 1500);
  const r = await page.evaluate(() => {
    const get = (l) => [...document.querySelectorAll('.side-nav-card')].find(c => c.dataset.tseLogin === l);
    const badge = (l) => get(l)?.querySelector('.tse-collab-badge')?.textContent ?? null;
    return {
      solo: badge('solo'), duo: badge('duo'), trio: badge('trio'),
      duoHidden: [...get('duo').querySelectorAll('span')].some(s => s.textContent === '+3' && s.style.display === 'none'),
      // Posée, elle ne se voit plus (4.24.0.33) : la barre dit le co-stream.
      duoVue: get('duo').querySelector('.tse-collab-badge')?.getClientRects().length ?? null
    };
  });
  ok('aucun badge sur une carte sans collab', r.solo === null, String(r.solo));
  ok('badge « 3 » détecté sur la forme élément', r.duo === '3', String(r.duo));
  ok('le « +3 » d\'origine est masqué', r.duoHidden === true);
  ok('…posé, il ne se voit pas : plus de pastille, la barre dit le co-stream', r.duoVue === 0, String(r.duoVue));
  // Forme TEXTE : le code d'origine consomme le « +N » (il tronque le nœud
  // texte), si bien que le badge n'est visible qu'au premier passage. Bug
  // PRÉEXISTANT, vérifié identique avant/après optimisation par cmp.mjs — on
  // fige ici le comportement constaté pour détecter toute dérive future.
  ok('forme texte : badge posé au premier passage puis consommé (bug préexistant)',
     r.trio === null, String(r.trio));
  const trioCat = await page.evaluate(() => {
    const t = [...document.querySelectorAll('.side-nav-card')].find(c => c.dataset.tseLogin === 'trio');
    return { title: t.querySelector('p[title]').getAttribute('title'), data: t.dataset.tseCategory };
  });
  ok('la catégorie fraîche est portée par title', trioCat.title === 'G', trioCat.title);
  ok('…et par data-tse-category (filtres)', trioCat.data === 'G', trioCat.data);

  // Le collab disparaît → le badge doit être nettoyé, pas rester périmé.
  await page.evaluate(() => {
    const d = [...document.querySelectorAll('.side-nav-card')].find(c => c.dataset.tseLogin === 'duo');
    [...d.querySelectorAll('span')].find(s => s.textContent === '+3')?.remove();
  });
  await wait(page, 1200);
  const after = await page.evaluate(() => {
    const d = [...document.querySelectorAll('.side-nav-card')].find(c => c.dataset.tseLogin === 'duo');
    return { badge: d.querySelector('.tse-collab-badge')?.textContent ?? null };
  });
  ok('badge nettoyé quand le collab disparaît', after.badge === null, String(after.badge));
  await page.close();
});

// ═════════════ 24. Co-stream — compteur combiné, ET tri cohérent ═════════════
scenario('24. Co-stream — Twitch affiche le combiné, et le tri doit le suivre', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    // mastu 10 616 propres / hctuan 1 166 propres, session combinée ~11 8xx.
    // Les leurres encadrent le groupe : un plus gros, deux plus petits — dont
    // un à 1 700, juste au-dessus de l'audience PROPRE de hctuan. Si le tri
    // retombait sur l'individuel, hctuan glisserait sous lui (le bug observé).
    window.__fx = {
      geant:  { id:'900',       createdAt:h, viewers:13000, game:'VALORANT',      tags:[] },
      mastu:  { id:'63936838',  createdAt:h, viewers:10616, game:'Just Chatting', tags:[] },
      hctuan: { id:'175560856', createdAt:h, viewers:1166,  game:'Just Chatting', tags:[] },
      moyen:  { id:'901',       createdAt:h, viewers:3000,  game:'VALORANT',      tags:[] },
      petit:  { id:'902',       createdAt:h, viewers:1700,  game:'VALORANT',      tags:[] },
    };
    const guests = [
      { id:'63936838',  login:'mastu',  viewers:10616, combined:11736 },
      { id:'175560856', login:'hctuan', viewers:1166,  combined:11821 },
    ];
    window.__gs = {
      '63936838':  { hostId:'63936838', hostLogin:'mastu', guests },
      '175560856': { hostId:'63936838', hostLogin:'mastu', guests },
    };
    // Posées dans le désordre : c'est bien l'extension qui doit classer.
    window.__addCard('geant',  'VALORANT',      '13 k');
    window.__addCard('mastu',  'Just Chatting', '11 k');
    window.__addCard('moyen',  'VALORANT',      '3 k');
    window.__addCard('petit',  'VALORANT',      '1,7 k');
    window.__addCard('hctuan', 'Just Chatting', '11 k');
  });
  await wait(page, 3000);
  const s = await state(page);
  const by = Object.fromEntries(s.map(c => [c.login, c]));
  // Chaque participant porte SON échantillon du compteur combiné.
  ok('mastu affiche le combiné, pas ses 10,6 k',  nz(by.mastu.shown) === '11,7 k',  by.mastu.shown);
  ok('hctuan affiche le combiné, pas ses 1,2 k',  nz(by.hctuan.shown) === '11,8 k', by.hctuan.shown);
  ok('la chaîne solo affiche sa propre audience', nz(by.moyen.shown) === '3 k',     by.moyen.shown);
  // Le nombre trié est CELUI QUI EST AFFICHÉ : sans ça, la liste paraît cassée.
  ok('le dataset de mastu suit l\'affichage',  by.mastu.viewers === '11736',  by.mastu.viewers);
  ok('le dataset de hctuan suit l\'affichage', by.hctuan.viewers === '11821', by.hctuan.viewers);
  ok('hors co-stream, rien ne change',         by.moyen.viewers === '3000',   by.moyen.viewers);
  // LE BUG RAPPORTÉ : deux co-streamers marqués du même nombre doivent se
  // suivre, pas se retrouver l'un en tête et l'autre au milieu des petits.
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].map(c => c.dataset.tseLogin));
  ok('ordre décroissant sur les nombres affichés',
     JSON.stringify(order) === JSON.stringify(['geant', 'hctuan', 'mastu', 'moyen', 'petit']),
     JSON.stringify(order));
  const iM = order.indexOf('mastu'), iH = order.indexOf('hctuan');
  ok('les deux co-streamers sont adjacents', Math.abs(iM - iH) === 1, `mastu=${iM} hctuan=${iH}`);
  ok('hctuan ne tombe pas sous le leurre à 1,7 k',
     iH < order.indexOf('petit'), JSON.stringify(order));
  await page.close();
});

// ═════════════ 26. Guest Star en panne — repli propre ═════════════
scenario('26. Guest Star en panne : repli propre, sans casse', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__gsMode = 'down';             // l'API Guest Star refuse
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = {
      mastu:  { id:'63936838',  createdAt:h, viewers:10616, game:'Just Chatting', tags:[] },
      hctuan: { id:'175560856', createdAt:h, viewers:1166,  game:'Just Chatting', tags:[] },
    };
    window.__addCard('mastu',  'Just Chatting', '11 k');
    window.__addCard('hctuan', 'Just Chatting', '11 k');
  });
  await wait(page, 2500);
  const s = await state(page);
  const by = Object.fromEntries(s.map(c => [c.login, c]));
  ok('les cartes restent affichées', s.length === 2 && s.every(c => !c.offline));
  ok('chacune retombe sur son audience propre', nz(by.mastu.shown) === '10,6 k', by.mastu.shown);
  ok('l\'autre aussi', nz(by.hctuan.shown) === '1,2 k', by.hctuan.shown);
  await page.close();
});

// ═════════════ 27. Session Guest Star SOLO — pas de compteur combiné ═════════════
scenario('27. Session solo — un host.id sans collaboration ne fabrique rien', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    // Forme observée sur trafic réel : session ouverte, UN seul participant
    // (l'hôte lui-même), et collaborationViewersCount à null — Twitch ne
    // calcule pas de combiné tant qu'il n'y a personne avec qui combiner.
    window.__fx = {
      theguill84: { id:'36318615', createdAt:h, viewers:739, game:'Minecraft', tags:[] },
      voisin:     { id:'99',       createdAt:h, viewers:739, game:'Minecraft', tags:[] },
    };
    window.__gs = {
      '36318615': { hostId:'36318615', hostLogin:'theguill84',
                    guests:[{ id:'36318615', login:'theguill84', viewers:739, combined:null }] },
    };
    window.__addCard('theguill84', 'Minecraft', '700');
    window.__addCard('voisin',     'Minecraft', '700');
  });
  await wait(page, 2500);
  const s = await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')].map(c => ({
    login: c.dataset.tseLogin, key: c.dataset.tseCostreamKey,
    viewers: c.dataset.tseViewers,
    shown: c.querySelector('.tse-viewers')?.textContent ?? null
  })));
  const by = Object.fromEntries(s.map(c => [c.login, c]));
  ok('l\'audience propre est affichée, pas de NaN', nz(by.theguill84.shown) === '739', by.theguill84.shown);
  ok('le dataset reste exact',                      by.theguill84.viewers === '739', by.theguill84.viewers);
  // Un host.id existe, mais il ne couvre qu'une carte : aucun groupe ne doit
  // naître, et surtout pas avec un voisin qui affiche le même nombre.
  ok('aucun groupe de co-stream fabriqué', !by.theguill84.key, JSON.stringify(by.theguill84));
  ok('le voisin au même compteur n\'est pas happé', !by.voisin.key, JSON.stringify(by.voisin));
  await page.close();
});

// ═════════════ 29. Palette co-stream — teintes réellement distinctes ═════════════
scenario('29. Palette — deux collaborations voisines doivent se distinguer', async () => {
  // Contrôle STATIQUE : la palette est une donnée, pas un comportement. On la
  // lit dans la source plutôt que de l'exposer au global pour les besoins du test.
  const source = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const block = source.slice(source.indexOf('const COSTREAM_PALETTE = ['));
  const entries = [...block.slice(0, block.indexOf('];')).matchAll(
    /color:\s*'#([0-9a-f]{6})'[^}]*?bg:\s*'rgba\((\d+),\s*(\d+),\s*(\d+),\s*0\.18\)'[^}]*?fade:\s*'rgba\((\d+),\s*(\d+),\s*(\d+),\s*0\.06\)'/gi)];

  ok('la palette est lisible et non vide', entries.length >= 4, `${entries.length} entrées`);

  const hexToRgb = (h) => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  const hue = (h) => {
    const [r, g, b] = hexToRgb(h).map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return 0;
    const t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (t * 60 + 360) % 360;
  };

  // 1) Les rgba doivent décrire EXACTEMENT la couleur hex de leur entrée.
  //    Une coquille ici passe inaperçue à la relecture : le liseré serait d'une
  //    couleur et son halo d'une autre.
  const mismatched = entries.filter(m => {
    const [r, g, b] = hexToRgb(m[1]);
    return +m[2] !== r || +m[3] !== g || +m[4] !== b
        || +m[5] !== r || +m[6] !== g || +m[7] !== b;
  }).map(m => '#' + m[1]);
  ok('chaque rgba correspond à son hex', mismatched.length === 0, mismatched.join(', '));

  // 2) Écart de teinte minimum sur le cercle, en incluant le retour au début.
  const hues = entries.map(m => hue(m[1])).sort((a, b) => a - b);
  let worst = 360, pair = '';
  for (let i = 0; i < hues.length; i++) {
    const a = hues[i], b = hues[(i + 1) % hues.length];
    const d = ((b - a) % 360 + 360) % 360;
    if (d < worst) { worst = d; pair = `${a.toFixed(0)}° ↔ ${b.toFixed(0)}°`; }
  }
  ok('aucune paire de teintes sous 40°', worst >= 40, `pire paire ${pair} = ${worst.toFixed(0)}°`);
  console.log(`     → ${entries.length} couleurs, écart minimum ${worst.toFixed(0)}°`);

  /* 3) LE TON DU THÈME CLAIR (4.24.0.34) : chaque entrée a le sien, de la même
     teinte (à un degré près), trois fois plus sombre que le fond clair de
     Twitch au moins — le contraste du WCAG pour ce qui se voit sans être du
     texte —, et l'encre noire du curseur y reste lisible (4,5:1). Le ton de
     la palette lui-même tombe sous 3:1 : c'est ce qui le rend nécessaire. */
  const lum = (h) => {
    const [r, g, b] = hexToRgb(h).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const rapport = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const clairs = [...block.slice(0, block.indexOf('];')).matchAll(/color:\s*'#([0-9a-f]{6})'[^}]*?clair:\s*'#([0-9a-f]{6})'/gi)];
  const ecartTeinte = (a, b) => { const d = Math.abs(hue(a) - hue(b)) % 360; return Math.min(d, 360 - d); };
  const fautifs = clairs.filter(([, c, k]) => ecartTeinte(c, k) > 1 || rapport(k, 'efeff1') < 3 || rapport(k, '0e0e10') < 4.5)
    .map(([, c, k]) => `#${c} → #${k} : ${ecartTeinte(c, k).toFixed(1)}°, ${rapport(k, 'efeff1').toFixed(2)}:1, encre ${rapport(k, '0e0e10').toFixed(2)}:1`);
  ok('chaque couleur a son ton du thème clair : même teinte, 3:1 contre le fond clair, l\'encre noire lisible',
     clairs.length === entries.length && fautifs.length === 0
     && clairs.every(([, c]) => rapport(c, 'efeff1') < 3),
     fautifs.join(' ; ') || `${clairs.length} tons`);
});

/* ═════════ LA PASTILLE N'AVAIT QU'UNE SOURCE, ET ELLE MANQUAIT SOUVENT ═══
   LE RAPPORT : « FrostyQc a le badge "En live avec…" et n'a pas la pastille
   sur son avatar, c'est normal ? » — en Top Chaînes, langue FR.

   NON. La pastille ne se lisait que dans le « +N » que Twitch écrit sur SA
   carte. Or en Top Chaînes les cartes sont des clones fabriqués, nettoyés par
   `scrubClone`, et Twitch n'écrit jamais de « +N » pour une chaîne qu'on ne
   suit pas : la pastille y était STRUCTURELLEMENT impossible.

   ET POURTANT L'EXTENSION SAVAIT. L'aperçu de la même carte affichait « En
   live avec DarthArcusal », lu dans le cache Guest Star — que le scan remplit
   pour toutes les cartes visibles, pas seulement au survol. L'information
   était en mémoire au moment où la carte était dessinée.

   RIEN À VOIR AVEC LA BARRE DE GROUPE, qui exige deux cartes visibles du même
   direct et reste donc absente ici : une barre qui REGROUPE n'a rien à relier
   sur une ligne seule. La pastille parle d'une chaîne, pas d'un ensemble. */
scenario('129. Pastille de co-stream — Guest Star, quand Twitch n\'écrit pas son « +N »', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const chaine = (id, jeu, v) => ({ id, createdAt: h, viewers: v, game: jeu, tags: [] });
    window.__cats = [{ name: 'Super Mario 64', viewers: 9000,
                       streams: [{ login: 'frosty', viewers: 8400 }] }];
    /* IDENTIFIANTS NUMÉRIQUES, ET CE N'EST PAS COSMÉTIQUE. `buildGuestStarOp`
       écarte tout identifiant non numérique (`/^[0-9]+$/`) et ne demande alors
       RIEN. Un décor à identifiants inventés produit donc zéro requête Guest
       Star, silencieusement — et l'assertion tombe en accusant le produit. */
    window.__fx = {
      frosty: chaine('8801', 'Super Mario 64', 8400),
      darth:  chaine('8802', 'Super Mario 64', 500),
      /* UNE CARTE DE TWITCH DOIT ÊTRE LÀ : Top Chaînes CLONE une carte native
         pour fabriquer les siennes, et sans modèle il n'en fabrique aucune. */
      modele: chaine('7001', 'Discussions', 1000),
      seule:  chaine('7002', 'Discussions', 900),
      /* Minuscules : `loginFromHref` abaisse la casse avant d'écrire
         `dataset.tseLogin`, et une clé capitalisée ne se retrouve plus. */
      avecn:  chaine('7003', 'Discussions', 800),
    };
    /* La session : darth héberge, frosty est invité. `mates` vaut donc
       exactement un pour frosty — l'hôte, lui-même exclu. */
    window.__gs = {
      '8801': { hostId: '8802', hostLogin: 'darth',
                guests: [{ id: '8801', login: 'frosty', viewers: 8400, combined: 8900 }] },
      /* avecn est DANS une session lui aussi, et Twitch écrit quand même son
         « +N ». Les deux sources se contredisent : c'est le cas qui fixe la
         priorité, et sans lui le repli pourrait la prendre sans qu'on le voie. */
      '7003': { hostId: '8802', hostLogin: 'darth',
                guests: [{ id: '7003', login: 'avecn', viewers: 800, combined: 900 }] },
    };
    window.__addCard('modele', 'Discussions', '1 k');
    window.__addCard('seule',  'Discussions', '900');
    const a = window.__addCard('avecn', 'Discussions', '800');
    const sp = document.createElement('span');
    sp.textContent = '+3';
    a.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 3, 12_000);
  await attendre(page, () => !!document.querySelector('.tse-collab-badge'), 12_000);

  const suivies = await page.evaluate(() => {
    const get = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l);
    const badge = (l) => (get(l) ? get(l).querySelector('.tse-collab-badge')?.textContent ?? null : 'pas de carte');
    return { seule: badge('seule'), avecN: badge('avecn') };
  });
  /* LE « +N » DE TWITCH RESTE PRIORITAIRE : c'est son nombre sur sa carte, et
     le repli n'est qu'un ajout. Inverser la priorité fait tomber celle-ci. */
  ok('le « +N » de Twitch garde la main sur une carte qui en porte un',
     suivies.avecN === '3', JSON.stringify(suivies));
  /* ET LA PASTILLE NE S'INVENTE PAS : hors session et sans « +N », rien. */
  ok('…et une chaîne hors session n\'en reçoit toujours aucune',
     suivies.seule === null, JSON.stringify(suivies));

  /* ── LE CAS DU RAPPORT : TOP CHAÎNES, CARTE FABRIQUÉE ───────────────────
     Aucun « +N » ne peut s'y trouver. Sans le repli Guest Star, la pastille y
     est impossible — c'est l'assertion qui tient tout ce scénario. */
  await page.evaluate(() => window.tse.global.on());
  await attendre(page,
    () => [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .some((c) => c.dataset.tseLogin === 'frosty'), 12_000);
  await attendre(page,
    () => !![...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'frosty')
      ?.querySelector('.tse-collab-badge'), 12_000);

  const top = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find((x) => x.dataset.tseLogin === 'frosty');
    return { fabriquee: c?.dataset.tseSynthetic === 'true',
             plus: /\+\s*\d/.test(c?.textContent || ''),
             badge: c?.querySelector('.tse-collab-badge')?.textContent ?? null,
             vue: c?.querySelector('.tse-collab-badge')?.getClientRects().length ?? null };
  });
  ok('la carte du classement est bien fabriquée, et ne porte aucun « +N »',
     top.fabriquee === true && top.plus === false, JSON.stringify(top));
  ok('…et elle porte pourtant la pastille, comptée sur Guest Star',
     top.badge === '1', JSON.stringify(top));
  /* UNE DONNÉE, PLUS UNE IMAGE (4.24.0.33) : la détection la lit, personne
     ne la voit — ni ici, ni nulle part. */
  ok('…une donnée, qui ne se voit pas, comme toutes depuis la 4.24.0.33',
     top.vue === 0, JSON.stringify(top));
  await page.close();
});

/* ═════════ EN SESSION, LE COMPTEUR PROPRE N'EST JAMAIS LE BON ════════════
   LE RAPPORT, QUATRIÈME REPRISE : six co-streamers « Aniimo » affichés à 4 k,
   dont TROIS quittent la liste. Et au rapport : misses 0, sousPlancher 0,
   creux 0, evicted 0 — littéralement rien n'avait quitté le pool.

   C'EST LE TROU LAISSÉ OUVERT PAR LA 4.13.6. Celle-ci préférait le compteur
   COMBINÉ de la session quand elle le connaissait ; sinon elle retombait sur
   le compteur PROPRE. Or sur une session à six, Twitch ne porte le
   `collaborationViewersCount` que pour CERTAINS participants. Les autres
   retombaient donc à quelques centaines et sortaient du top trente — trois
   gardaient 4 000, trois descendaient à 300.

   EN SESSION, LE COMPTEUR PROPRE N'EST JAMAIS LE BON NOMBRE : ce n'est pas
   celui que Twitch affiche, donc pas celui que la carte montre, donc pas celui
   qui doit trier. À défaut de combiné, on garde ce que le RÉPERTOIRE a dit.
   NE RIEN ÉCRIRE EST ICI LA BONNE ÉCRITURE. */
scenario('132. Co-stream — sans combiné, le classement garde le nombre du répertoire', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    /* LE RÉPERTOIRE REND LE COMBINÉ — 4 000 pour les deux co-streamers. */
    window.__cats = [{ name: 'Aniimo', viewers: 9000, streams: [
      { login: 'naguura', viewers: 4000 }, { login: 'tinkerleo', viewers: 4000 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    /* ET LA RÉPONSE DE CHAÎNE REND LE COMPTEUR PROPRE : 300 chacun. C'est
       l'écart qui fait tout — trié sur 300, un co-streamer passe sous une
       chaîne qui en affiche 900 tout en montrant 4 k. */
    window.__fx = { naguura: c('9201', 300), tinkerleo: c('9202', 300),
                    milieu: c('9203', 900), modele: c('9204', 800) };
    /* LA SESSION NE PORTE DE COMBINÉ QUE POUR NAGUURA. Pour tinkerleo, Twitch
       n'en donne pas — c'est le cas observé sur une session à six, et c'est le
       seul point qui les distingue dans ce décor. */
    const guests = [{ id: '9201', login: 'naguura', viewers: 300, combined: 4000 },
                    { id: '9202', login: 'tinkerleo', viewers: 300 }];
    window.__gs = { '9201': { hostId: '9200', hostLogin: 'aniimo', guests },
                    '9202': { hostId: '9200', hostLogin: 'aniimo', guests } };
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  /* ON ATTEND QUE LA RÉPONSE DE CHAÎNE SOIT PASSÉE : « milieu » n'est en
     session d'aucune sorte, son compteur propre EST son compteur affiché, et
     le voir posé prouve que le lot est arrivé. */
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '900'), 15_000);
  await wait(page, 1500);

  const vu = await page.evaluate(() => {
    const rang = window.tse.global.top(50).map((r) => `${r.login}:${r.viewers}`);
    const aff = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l)?.dataset.tseViewers ?? null;
    return { rang, naguura: aff('naguura'), tinkerleo: aff('tinkerleo'), milieu: aff('milieu') };
  });

  ok('le co-streamer dont la session donne son combiné le garde',
     vu.rang.includes('naguura:4000') && vu.naguura === '4000', JSON.stringify(vu));
  /* L'ASSERTION QUI TIENT TOUT : sans elle, tinkerleo retombe à 300 — mesuré. */
  ok('…et celui dont elle n\'en donne pas garde le nombre du répertoire',
     vu.rang.includes('tinkerleo:4000'), vu.rang.join(' '));
  ok('…sa carte l\'affiche aussi, au lieu de son compteur propre',
     vu.tinkerleo === '4000', String(vu.tinkerleo));
  /* LA CONSÉQUENCE VISIBLE, et c'est elle que l'utilisateur décrivait. */
  ok('…si bien qu\'aucun des deux ne passe sous une chaîne qui en affiche moins',
     vu.rang.indexOf('naguura:4000') < vu.rang.indexOf('milieu:900')
     && vu.rang.indexOf('tinkerleo:4000') < vu.rang.indexOf('milieu:900'),
     vu.rang.join(' '));
  /* ET LA RÈGLE NE DÉBORDE PAS : hors session, le compteur propre fait foi. */
  ok('…tandis qu\'une chaîne hors session garde bien le sien',
     vu.rang.includes('milieu:900') && vu.milieu === '900', JSON.stringify(vu));
  await page.close();
});

/* ═════════ LA SIGNATURE DE CO-STREAM EST DANS LE RÉPERTOIRE ══════════════
   LE RAPPORT, CINQUIÈME REPRISE, ET SA PRÉCISION DÉCISIVE : « ils ont été 5,
   puis pendant une demi-seconde ils sont passés à 3, puis revenus à 5. Puis là
   ils ne sont plus que 3. Je n'ai pas quitté la fenêtre. »

   UNE OSCILLATION, ET C'EST CE MOT QUI A TOUT DONNÉ. `LIVE_TTL` et
   `GLOBAL_STRUCT_TICK` valent TOUS DEUX 30 s : la marche remonte les
   co-streamers au compteur du répertoire, le lot de chaînes les fait retomber
   à leur compteur propre, la marche suivante les remonte. Deux sources qui
   gagnent à tour de rôle, et le classement qui bat avec elles. Mesuré :

       classement : lyritvjamie:4900   ← restauré par la marche
       carte      : lyritvjamie=300    ← dégradé par le lot de chaînes

   ET AUCUN GARDE-FOU GUEST STAR NE POUVAIT L'ATTRAPER. Pour ces
   participants-là, Twitch répond `session: null` alors que son PROPRE
   répertoire les affiche tous au même compteur. Quatre correctifs ont cherché
   le signal chez Guest Star ; il n'y est pas.

   LE RÉPERTOIRE, LUI, LE DIT. Plusieurs chaînes d'une même catégorie portant
   EXACTEMENT le même compteur, c'est la signature d'un combiné — celle-là même
   que ce produit utilise déjà pour regrouper les cartes. */
scenario('133. Co-stream — la signature du répertoire tient quand Guest Star se tait', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    /* DEUX CHAÎNES AU MÊME COMPTEUR dans la même catégorie : la signature. */
    window.__cats = [{ name: 'Aniimo', viewers: 9000, streams: [
      { login: 'naguura', viewers: 4900 }, { login: 'lyritvjamie', viewers: 4900 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    /* Leurs compteurs PROPRES sont dérisoires. « milieu », lui, n'a pas de
       jumeau : son compteur frais (950) doit continuer de s'appliquer — c'est
       la fraîcheur que le scénario 34 garantit, et qu'on ne sacrifie pas. */
    window.__fx = { naguura: c('9301', 300), lyritvjamie: c('9302', 300),
                    milieu: c('9303', 950), modele: c('9304', 800) };
    /* GUEST STAR NE CONNAÎT QUE NAGUURA. Pour lyritvjamie, `session: null` —
       et c'est exactement ce que le terrain a montré. */
    window.__gs = { '9301': { hostId: '9300', hostLogin: 'aniimo',
      guests: [{ id: '9301', login: 'naguura', viewers: 300, combined: 4900 }] } };
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '950'), 15_000);

  const lire = () => page.evaluate(() => {
    const aff = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l)?.dataset.tseViewers ?? null;
    return { rang: window.tse.global.top(50).map((r) => `${r.login}:${r.viewers}`),
             naguura: aff('naguura'), lyri: aff('lyritvjamie'), milieu: aff('milieu') };
  });
  const un = await lire();

  ok('la chaîne que Guest Star connaît garde son combiné',
     un.rang.includes('naguura:4900') && un.naguura === '4900', JSON.stringify(un));
  /* L'ASSERTION QUI TIENT TOUT : Guest Star se tait sur elle, et c'est la
     signature du répertoire — deux chaînes au même compteur — qui la sauve. */
  ok('…et celle sur laquelle il se tait garde le nombre du répertoire',
     un.rang.includes('lyritvjamie:4900'), un.rang.join(' '));
  ok('…sa carte aussi, au lieu de son compteur propre',
     un.lyri === '4900', String(un.lyri));
  /* LA FRAÎCHEUR ORDINAIRE N'EST PAS SACRIFIÉE : sans jumeau, le compteur
     frais du lot continue de reclasser, ce que le scénario 34 exige. */
  ok('…tandis qu\'une chaîne sans jumeau reçoit bien son compteur frais',
     un.rang.includes('milieu:950') && un.milieu === '950', JSON.stringify(un));

  /* ── ET ÇA NE BAT PAS : VINGT RELEVÉS, PLUS UN SEUL ─────────────────────
     CE BLOC DÉCRIVAIT UN DÉFAUT SANS LE CORRIGER. Un relevé unique, quatre
     secondes plus tard, éprouvait « la valeur à cet instant » et non « la
     valeur ne bat pas » ; remplacé le temps d'une mesure par vingt relevés
     espacés de deux cents millisecondes, il montrait un battement RÉEL : un à
     deux relevés sur vingt portaient « milieu:900 » — le répertoire — au lieu
     de « 950 », le compteur frais. La marche reconstruisait le classement
     depuis son pool, et le répertoire, plus récent en date de lecture,
     écrasait l'audience de TseChannels, plus juste en contenu.
     CORRIGÉ EN 4.21.0 (cf. `propres`), et devenu urgent : la signature
     démentie rend leur audience fraîche à des chaînes qu'elle figeait, qui
     battaient à leur tour. Les vingt relevés sont donc l'assertion. Mutant —
     la publication qui reprend le répertoire, comme avant — : « milieu:900 »
     revient, un ou deux relevés sur vingt. */
  const releves = [];
  for (let i = 0; i < 20; i++) {
    releves.push(await lire());
    await wait(page, 200);
  }
  const battus = releves.filter((d) => !(d.rang.includes('lyritvjamie:4900') && d.lyri === '4900'
    && d.rang.includes('naguura:4900') && d.milieu === '950' && d.rang.includes('milieu:950')));
  ok('…et rien de tout cela ne bat d\'un cycle à l\'autre, sur vingt relevés',
     battus.length === 0, JSON.stringify(battus.slice(0, 2)));
  await page.close();
});

/* ═════════ CE QUE LA SESSION COMPTE, ET CE QUE LA LISTE MONTRE ═══════════
   CINQ VERSIONS ONT CHERCHÉ POURQUOI UN CO-STREAMER « DISPARAÎT » de Top
   Chaînes sans pouvoir trancher, faute du seul chiffre qui départage les deux
   causes possibles :

     • il A ÉTÉ CLASSÉ PUIS PERDU — c'est notre fuite, et ça se répare ;
     • il N'A JAMAIS ÉTÉ CLASSÉ — le répertoire de Twitch ne le range pas dans
       la langue demandée, et il n'y a rien à réparer chez nous.

   LES DEUX SE RESSEMBLENT À L'ÉCRAN : deux cartes groupées portant chacune une
   pastille qui annonce plus de participants qu'il n'y a de lignes. La pastille
   vient de la session (Guest Star), le groupe vient des cartes présentes, et
   rien ne réconciliait les deux.

   `classesNonAffichees` est ce chiffre, et lui seul nous accuse. */
scenario('135. Co-stream — la session et la liste se comptent séparément', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const trio = ['aa', 'bb', 'absent'];
    /* ── QUATRE MEMBRES, ET DEUX ESPÈCES D'ABSENTS ────────────────────────
       « absent » porte un combiné : depuis la 4.15.7 il est classé dessus,
       comme Twitch l'affiche, et il obtient donc une carte. « petit », lui,
       n'en a pas — Twitch rend `collaborationViewersCount: null` sur certains
       participants, c'est observé — et il reste donc sous la coupe sur son
       audience propre. C'est le cas SAIN que `sousLaCoupe` décrit, et il
       fallait le distinguer du défaut : jusqu'ici ce décor n'en jouait qu'un
       seul, celui que la 4.15.7 a corrigé. */
    const guests = [
      ...trio.map((l, i) => ({ id: '80' + i, login: l, viewers: 300, combined: 1300 })),
      { id: '803', login: 'petit', viewers: 40, combined: null }];
    /* CINQUANTE CHAÎNES au-dessus du seuil : « absent », à quarante
       spectateurs dans une autre catégorie, ne peut pas entrer au top 30. Sans
       ce bruit, le décor classerait tout et ne jouerait plus le cas. */
    const bruit = [...Array(50)].map((_, i) => ({ login: 'n' + i, viewers: 900 - i }));
    window.__cats = [
      { name: 'VALORANT', viewers: 90_000, streams: [
        { login: 'aa', viewers: 1300 }, { login: 'bb', viewers: 1300 },
        { login: 'modele', viewers: 1200 }, ...bruit] },
      { name: 'Discussions', viewers: 80, streams: [
        { login: 'absent', viewers: 40 }, { login: 'petit', viewers: 40 }] },
    ];
    window.__fx = Object.fromEntries([
      ['aa', { id: '800', createdAt: h(60), viewers: 300, game: 'VALORANT', tags: [] }],
      ['bb', { id: '801', createdAt: h(490), viewers: 300, game: 'VALORANT', tags: [] }],
      ['absent', { id: '802', createdAt: h(120), viewers: 40, game: 'Discussions', tags: [] }],
      ['petit', { id: '803', createdAt: h(120), viewers: 40, game: 'Discussions', tags: [] }],
      ['modele', { id: '812', createdAt: h(30), viewers: 1200, game: 'VALORANT', tags: [] }],
      ...bruit.map((x) => [x.login, { id: 'b' + x.login, createdAt: h(30),
                                      viewers: x.viewers, game: 'VALORANT', tags: [] }]),
    ]);
    /* La session compte CINQ membres : l'hôte et les quatre invités. */
    window.__gs = Object.fromEntries(trio.map((l, i) =>
      ['80' + i, { hostId: '8000', hostLogin: 'hote', guests }]));
    window.__addCard('modele', 'VALORANT', '1,2 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => (window.tse.panneau.rapport().coStream?.groupes || 0) > 0, 15_000);
  await wait(page, 1500);

  const vu = await page.evaluate(() => ({
    bilan: window.tse.panneau.rapport().coStream,
    absentClasse: window.tse.global.top(30).some((r) => r.login === 'absent'),
    absentAffiche: !![...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'absent'),
    pastilles: [...document.querySelectorAll('.side-nav-card.tse-costream')]
      .map((c) => c.querySelector('.tse-collab-badge')?.textContent ?? null),
  }));

  /* LE DÉCOR JOUE BIEN LE CAS : la pastille annonce plus de participants qu'il
     n'y a de lignes groupées — la contradiction même du rapport de terrain.
     QUATRE LIGNES DEPUIS LA 4.24.0.30, ET NON PLUS TROIS : « petit », que ce
     décor n'interroge pas pour lui-même (pas d'entrée Guest Star à son nom),
     était dans la place du classement — l'index de ses camarades — et hors de
     la barre. C'était, sans qu'on l'ait vu, le défaut signalé en Top Chaînes
     (cf. 195) ; il rejoint désormais la barre. L'hôte, sans fiche, reste
     hors ligne : cinq participants, quatre lignes. */
  ok('la pastille annonce plus de participants que la liste n\'en montre',
     vu.pastilles.length === 4 && vu.pastilles.every((x) => x === '4'),
     JSON.stringify(vu.pastilles));
  /* ── CE QUE LA 4.15.7 A RENVERSÉ ICI, ET POURQUOI C'EST JUSTE ───────────
     CETTE ASSERTION EXIGEAIT LE CONTRAIRE : que « absent », membre de session
     connu du pool, reste hors du classement et hors de l'écran. Elle décrivait
     donc le défaut comme un contrat. Le rapport de terrain l'a dit autrement —
     « des co-streams non visibles sur Top Chaînes » — et la règle de la maison
     tranche depuis la 4.13.6 : le nombre qui TRIE est celui qui est AFFICHÉ,
     et en session Twitch affiche le combiné. Un membre dont on connaît le
     combiné a donc sa place au classement, carte comprise. */
  ok('…et le membre dont on connaît le combiné est classé dessus, et affiché',
     vu.absentClasse === true && vu.absentAffiche === true, JSON.stringify(vu));

  /* LE BILAN REND COMPTE DE TOUS LES MEMBRES, SANS EN PERDRE : c'est ce qui
     rend ses trois nombres lisibles ensemble plutôt qu'un à un. */
  const b = vu.bilan;
  ok('le bilan compte la session entière, et chaque membre dans une seule case',
     b.groupes === 1 && b.membres === 5
     && b.affiches + b.horsClassement + b.sousLaCoupe
        + b.classesNonAffichees === b.membres,
     JSON.stringify(b));
  /* ── QUATRE CASES, ET LA QUATRIÈME EST CELLE QUI MANQUAIT ────────────────
     L'ASSERTION PORTAIT L'ANCIENNE CONFUSION, et c'est elle qui m'a égaré sur
     un rapport de terrain. « horsClassement » rangeait ensemble deux choses
     que tout sépare : une chaîne que la MARCHE ne connaît pas, et une chaîne
     parfaitement connue, retombée sous le trentième rang parce qu'elle a
     perdu son compteur combiné. J'ai lu « horsClassement 9 » comme « neuf
     inconnues » alors que c'était le second cas — celui qui désignait le
     défaut de la 4.14.2.

     ICI LE DÉCOR PORTE LES DEUX : un membre que le répertoire ignore, et un
     membre connu mais sous la coupe. Les compter à part est ce qui rend le
     bilan lisible ; les confondre, c'est ce qui a coûté deux versions.

     ── ET LA 4.18 A VIDÉ LA TROISIÈME CASE, PAR CONSTRUCTION ──────────────
     Cette assertion exigeait « sousLaCoupe 1 ». Elle ne le peut plus, et ce
     n'est pas une régression : depuis qu'un co-stream occupe UNE place,
     l'ensemble de ses membres sort avec elle. « petit » était sous la coupe
     parce qu'on le triait sur son audience PROPRE ; il est désormais affiché
     parce qu'il appartient à la place — c'est mot pour mot la demande de
     l'utilisateur, « affiche l'ensemble des streamers d'un co-stream ».

     CE QUE LES CASES VEULENT DIRE MAINTENANT, en mode « Top Chaînes » : rien,
     ou presque, pour une session que Guest Star connaît — la 4.18.1 complète
     les places avec les membres que le répertoire ne rend PAS, donc même
     « horsClassement » se vide. Les quatre cases gardent tout leur sens en
     mode SUIVI, où aucune complétion n'a lieu, et sous filtre de langue, où
     l'on s'abstient de compléter faute de connaître la langue d'un membre. */
  ok('…et il sépare « inconnu de la marche » de ce que la place fait remonter',
     b.affiches === 5 && b.horsClassement === 0 && b.sousLaCoupe === 0,
     JSON.stringify(b));
  /* ── L'ASSERTION DU COMPTEUR AVEUGLE EST PARTIE AVEC SA CONDITION ──────
     `sousLaCoupeAvecCombine` a été écrit contre un angle mort : il lisait le
     cache des CARTES pour retrouver l'identifiant d'un membre qui, par
     définition de cette branche, n'en a pas. Il valait donc zéro quoi qu'il
     arrive, et un rapport portant « sousLaCoupe 14 · sousLaCoupeAvecCombine 0 »
     se lisait « rien d'anormal ». Une assertion vivait ici pour dire qu'il
     valait zéro PARCE QUE C'ÉTAIT VRAI.

     ELLE NE PEUT PLUS ÉCHOUER. Depuis que le co-stream occupe une place,
     « petit » n'est plus sous la coupe : `sousLaCoupe` vaut zéro, donc
     `sousLaCoupeAvecCombine` aussi, mécaniquement. Une assertion qui ne peut
     plus être fausse n'est plus une assertion — la garder apprendrait à lui
     faire confiance à tort, ce que ce fichier a déjà payé trois fois.

     CE QUI LA REMPLACE EXISTE DÉJÀ : le scénario 143 tient la moitié qui
     compte — un membre SANS carte dont le combiné est connu — et c'est là que
     l'angle mort se verrait revenir. */
  /* ET SUR UNE LISTE SAINE, AUCUNE FUITE : toute chaîne au classement a sa
     carte. C'est ce zéro que le terrain devra confirmer — ou démentir. */
  ok('…et aucun membre classé ne reste sans carte',
     b.classesNonAffichees === 0, JSON.stringify(b));
  await page.close();
});

/* ═════════ LA SIGNATURE SE LIT COMME L'ŒIL LA LIT ═══════════════════════
   LA 4.13.9 COMPARAIT LES VALEURS EXACTES, et un rapport de terrain l'a mise
   en défaut : trois co-streamers affichés « 1,1 k » n'ont PAS le même nombre
   exact. Twitch échantillonne le compteur combiné une fois par participant, et
   les relevés diffèrent de quelques unités.

   LA LEÇON ÉTAIT DÉJÀ DANS LE PRODUIT, dix mille lignes plus bas, au-dessus de
   l'heuristique qui regroupe les cartes : « deux valeurs exactes voisines
   (1 663 / 1 661) ne doivent pas faire échouer un regroupement que Twitch
   affiche comme identique. » La signature du classement l'ignorait — elle ne
   protégeait donc que les sessions qui n'en avaient pas besoin.

   MESURÉ AVANT CORRECTIF, sur le décor ci-dessous :
       relevé 1 : milieu:900, modele:800, bb:300, aa:300, cc:300
       relevé 2 : bb:1148, aa:1101, cc:1093, milieu:900, modele:800
   Les trois tombent à leur compteur propre, la marche les remonte, et ainsi de
   suite — l'oscillation, exactement. */
scenario('136. Co-stream — la signature du classement se lit comme l\'œil la lit', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = (min) => new Date(Date.now() - min * 60_000).toISOString();
    /* TROIS COMBINÉS VOISINS MAIS DISTINCTS — 1101, 1148, 1093 — qui
       s'affichent TOUS « 1,1 k ». C'est le relevé de Twitch, et c'est le seul
       point qui distingue ce décor de celui du scénario 133. */
    window.__cats = [{ name: 'VALORANT', viewers: 90_000, streams: [
      { login: 'aa', viewers: 1101 }, { login: 'bb', viewers: 1148 },
      { login: 'cc', viewers: 1093 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    const c = (id, min) => ({ id, createdAt: h(min), viewers: 300,
                              game: 'VALORANT', tags: [] });
    window.__fx = {
      aa: c('950', 60), bb: c('951', 490), cc: c('952', 120),
      milieu: { id: '953', createdAt: h(30), viewers: 900, game: 'VALORANT', tags: [] },
      modele: { id: '954', createdAt: h(30), viewers: 800, game: 'VALORANT', tags: [] },
    };
    /* GUEST STAR NE DIT RIEN D'EUX : c'est la signature du répertoire, et elle
       seule, qui doit les tenir. */
    window.__addCard('modele', 'VALORANT', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '900'), 15_000);

  const rang = () => page.evaluate(() =>
    window.tse.global.top(10).map((r) => `${r.login}:${r.viewers}`));
  const un = await rang();
  ok('les trois co-streamers gardent le nombre du répertoire',
     ['aa:1101', 'bb:1148', 'cc:1093'].every((x) => un.includes(x)), un.join(' '));
  /* LA CONSÉQUENCE VISIBLE : sans le correctif, les trois passent SOUS une
     chaîne qui en affiche 900 — mesuré. */
  ok('…et aucun ne passe sous une chaîne qui en affiche moins',
     ['aa:1101', 'bb:1148', 'cc:1093']
       .every((x) => un.indexOf(x) < un.indexOf('milieu:900')), un.join(' '));
  await wait(page, 4000);
  const deux = await rang();
  ok('…et rien ne bat d\'un cycle à l\'autre',
     ['aa:1101', 'bb:1148', 'cc:1093'].every((x) => deux.includes(x))
     && deux.includes('milieu:900'), deux.join(' '));
  await page.close();

  /* ── ET LE COMPTEUR QUI ÉTAIT AVEUGLE LÀ OÙ LE BUG VIT ───────────────────
     Le bilan de la 4.13.11 ne parcourait que les GROUPES ACTIFS, or un groupe
     n'est actif qu'à partir de DEUX cartes visibles. Une session réduite à un
     seul membre à l'écran — le cas même qu'on cherche — n'était comptée nulle
     part : le premier rapport de terrain a rendu « pastilles 3 » sur les
     cartes et un bilan rigoureusement à zéro. */
  const p2 = await fresh();
  await p2.evaluate(() => {
    const h = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const trio = ['seulvu', 'part1', 'part2'];
    /* ── LES DEUX ABSENTS N'ONT PAS DE COMBINÉ, ET C'EST LE CAS QU'ON JOUE ──
       Twitch rend `collaborationViewersCount: null` pour certains
       participants d'une même session — c'est observé, et c'est écrit au-dessus
       de la requête. Ces deux-là restent donc sous la coupe sur leur audience
       propre, ce qui est le cas SAIN. Depuis la 4.15.7, un membre dont le
       combiné est connu remonte au classement et obtient une carte : lui donner
       un combiné ici ferait deux membres visibles, donc un groupe dessiné, et
       le scénario cesserait de jouer la session réduite à UN seul visible. */
    const guests = [
      { id: '900', login: 'seulvu', viewers: 300, combined: 1300 },
      { id: '901', login: 'part1', viewers: 40, combined: null },
      { id: '902', login: 'part2', viewers: 40, combined: null }];
    const bruit = [...Array(50)].map((_, i) => ({ login: 'n' + i, viewers: 900 - i }));
    window.__cats = [
      { name: 'VALORANT', viewers: 90_000, streams: [
        { login: 'seulvu', viewers: 1300 }, { login: 'modele', viewers: 1200 }, ...bruit] },
      { name: 'Discussions', viewers: 80, streams: [
        { login: 'part1', viewers: 40 }, { login: 'part2', viewers: 40 }] },
    ];
    window.__fx = Object.fromEntries([
      ['seulvu', { id: '900', createdAt: h(60), viewers: 300, game: 'VALORANT', tags: [] }],
      ['part1', { id: '901', createdAt: h(490), viewers: 40, game: 'Discussions', tags: [] }],
      ['part2', { id: '902', createdAt: h(120), viewers: 40, game: 'Discussions', tags: [] }],
      ['modele', { id: '912', createdAt: h(30), viewers: 1200, game: 'VALORANT', tags: [] }],
      ...bruit.map((x) => [x.login, { id: 'b' + x.login, createdAt: h(30),
                                      viewers: x.viewers, game: 'VALORANT', tags: [] }]),
    ]);
    window.__gs = Object.fromEntries(trio.map((l, i) =>
      ['90' + i, { hostId: '9000', hostLogin: 'hote', guests }]));
    window.__addCard('modele', 'VALORANT', '1,2 k');
  });
  await attendre(p2, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await p2.evaluate(() => window.tse.global.on());
  await attendre(p2, () => (window.tse.panneau.rapport().coStream?.sessions || 0) > 0, 15_000);
  await wait(p2, 1200);

  const vu = await p2.evaluate(() => ({
    bilan: window.tse.panneau.rapport().coStream,
    dessines: document.querySelectorAll('.side-nav-card.tse-costream').length,
  }));
  /* ── CE QUE LA 4.18 A CHANGÉ ICI, ET POURQUOI C'EST LA DEMANDE ─────────
     CETTE ASSERTION EXIGEAIT « groupes 0 · dessines 0 » : une session dont un
     seul membre était visible ne dessinait rien, et le scénario existait pour
     qu'elle soit COMPTÉE malgré tout. Depuis qu'un co-stream occupe UNE place,
     ses deux membres sous la coupe sortent avec elle — le groupe se dessine,
     et il ne reste absent que celui dont la marche ignore jusqu'à l'existence.

     LE SUJET DU SCÉNARIO SURVIT ENTIER : une session est vue et comptée même
     quand tous ses membres ne sont pas là. Ce qui change est le NOMBRE de
     membres que la liste peut montrer, et c'est précisément la correction
     demandée — « affiche l'ensemble des streamers d'un co-stream ». */
  ok('la session est vue, et la place fait remonter ses membres sous la coupe',
     vu.bilan.sessions === 1 && vu.bilan.groupes === 1 && vu.dessines === 3,
     JSON.stringify(vu));
  /* ── ET LA 4.18.1 A VIDÉ LA DERNIÈRE CASE ─────────────────────────────
     Cette assertion tenait « il reste le seul que la marche ignore ». Elle ne
     le peut plus : la place se complète désormais avec les membres que le
     répertoire ne rend pas, et c'est précisément la demande — « le co-stream
     devrait être composé de trois streamers, là il n'y en a que deux ». En
     mode « Top Chaînes » et hors filtre de langue, une session connue de
     Guest Star est donc affichée ENTIÈRE. */
  ok('…et il ne reste plus personne dehors',
     vu.bilan.affiches === 4 && vu.bilan.horsClassement === 0
     && vu.bilan.sousLaCoupe === 0
     && vu.bilan.classesNonAffichees === 0, JSON.stringify(vu.bilan));
  /* MÊME RAISON QU'AU SCÉNARIO 135 : l'assertion qui vivait ici tenait
     « aucun des deux n'y est avec un combiné connu ». Les deux ne sont plus
     sous la coupe — la place les en a sortis — et le compteur vaut donc zéro
     mécaniquement. Retirée plutôt que laissée verdir sur du vide. */
  await p2.close();
});

/* ═════════ UNE SESSION QUI MAIGRIT N'EST PAS UNE SESSION QUI FINIT ═══════
   LE DÉFAUT QUE DEUX CAPTURES ONT NOMMÉ, ET QUE TROIS RAPPORTS N'ONT PAS SU
   DIRE. Le rapport de terrain était complet et il disait vrai : « pool 707,
   evicted 0, creux 0, sansReserve 0 ». Aucun des chemins de retrait n'avait
   servi. Et pourtant, d'une capture à l'autre à une minute d'intervalle, un
   groupe de cinq co-streamers « Valheim, 4 k » tombait à deux, et un groupe
   de quatre « WARDOGS, 1,9 k » tombait à un.

   CE SONT LES CAPTURES QUI PORTENT LA PREUVE : la pastille d'un survivant
   passe de « 4 » à « 2 », et son compteur de 1,9 k à 1,7 k. La session n'avait
   pas disparu — elle avait MAIGRI, dans le cache.

   LE CHEMIN, DANS L'ORDRE :

     1. le lot Guest Star rend une liste d'invités plus courte ;
     2. `flushGuestStar` écrivait cette liste telle quelle, et pour les chaînes
        dont la réponse ne portait plus rien, il écrivait « pas de session » —
        mates vidés, combiné à null, hôte à null ;
     3. le lot de chaînes suivant lit alors `getCollabViewers` à null et
        `getHostId` à null, et écrit le compteur PROPRE au classement : trois
        cents spectateurs là où le combiné en affichait quatre mille ;
     4. la carte sort du top 30. Rien n'a été évincé, rien n'a été creusé :
        elle est simplement tombée.

   ET LA GARDE DE SIGNATURE NE POUVAIT PAS L'ARRÊTER. Elle protège les
   compteurs PARTAGÉS par au moins deux entrées. Or le combiné rétréci est
   écrit AVEC AUTORITÉ — c'est le combiné, il fait foi — donc il baisse le
   compteur d'un membre ; les autres cessent alors de partager sa valeur, et
   la garde se relâche au moment précis où elle servirait. C'est une cascade,
   et elle s'arrête d'elle-même quand il ne reste qu'un ou deux membres : ce
   que les deux captures montrent, exactement.

   CE SCÉNARIO PREND LA FIN DE LA CASCADE, qui est la partie mesurable : un
   duo, dont l'un reçoit un combiné rétréci et l'autre plus de session du
   tout. Mutant — la garde retirée — les deux pastilles disparaissent ; avec,
   elles tiennent, et le classement garde le nombre du répertoire. */
scenario('139. Co-stream — une session qui maigrit ne se perd pas d\'un coup', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Valheim', tags: [] });
    /* DEUX CO-STREAMERS AU MÊME COMBINÉ, et leurs audiences propres sont
       dérisoires : c'est tout l'écart que le défaut exploite. « milieu » sert
       de témoin de fraîcheur ordinaire, comme au scénario 133. */
    window.__cats = [{ name: 'Valheim', viewers: 9000, streams: [
      { login: 'unaa', viewers: 4000 }, { login: 'unbb', viewers: 4000 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    window.__fx = { unaa: c('9401', 300), unbb: c('9402', 300),
                    milieu: c('9404', 950), modele: c('9405', 800) };
    const guests = [
      { id: '9401', login: 'unaa', viewers: 300, combined: 4000 },
      { id: '9402', login: 'unbb', viewers: 300, combined: 4000 }];
    window.__gs = {
      '9401': { hostId: '9400', hostLogin: 'unaa', guests },
      '9402': { hostId: '9400', hostLogin: 'unaa', guests } };
    window.__addCard('modele', 'Valheim', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '950'), 15_000);
  await wait(page, 1500);

  const lire = () => page.evaluate(() => {
    const aff = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l)?.dataset.tseViewers ?? null;
    const r = window.tse.panneau.rapport().coStream;
    return { rang: window.tse.global.top(50)
               .filter((x) => x.login.startsWith('un')).map((x) => `${x.login}:${x.viewers}`),
             cartes: ['unaa', 'unbb'].map(aff),
             pastilles: [...document.querySelectorAll('.side-nav-card.tse-costream')]
               .map((c) => c.querySelector('.tse-collab-badge')?.textContent ?? null),
             gardees: r.gardees, chutes: r.chutes };
  });
  const plein = await lire();
  /* LA PRÉMISSE : sans elle, tout ce qui suit mesurerait un décor sans
     co-stream, et serait vert pour rien. */
  ok('les deux co-streamers portent le combiné, et leur pastille',
     plein.rang.length === 2 && plein.rang.every((x) => x.endsWith(':4000'))
     && plein.pastilles.length === 2, JSON.stringify(plein));

  /* ── LA SESSION MAIGRIT ─────────────────────────────────────────────────
     Twitch ne rend plus que l'hôte dans la liste d'invités, avec un combiné
     plus petit ; pour l'autre membre, la réponse ne porte plus de session.
     C'est mot pour mot ce que les captures montrent. On attend PLUS que
     GUEST_STAR_TTL, sans quoi aucun lot ne repart et le décor ne joue rien —
     ce qui a rendu le premier jet de ce scénario vert pour rien. */
  await page.evaluate(() => {
    window.__gs = { '9401': { hostId: '9400', hostLogin: 'unaa',
      guests: [{ id: '9401', login: 'unaa', viewers: 300, combined: 1700 }] } };
  });
  await attendre(page, () => (window.tse.panneau.rapport().coStream?.gardees || 0) > 0, 40_000);
  await wait(page, 1500);
  const maigre = await lire();

  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant : « pastilles: [] ». */
  ok('la session rétrécie ne détruit pas les sessions connues',
     maigre.pastilles.length === 2, JSON.stringify(maigre));
  ok('…et le membre sur lequel Guest Star se tait garde le nombre du répertoire',
     maigre.rang.includes('unbb:4000') && maigre.cartes[1] === '4000',
     JSON.stringify(maigre));
  /* LE COMBINÉ FRAIS DE LA CHAÎNE INTERROGÉE, LUI, EST CRU : c'est la seule
     chose de cette réponse qui porte sur ELLE, et la refuser figerait le
     compteur d'une session qui rétrécit pour de bon. */
  ok('…tandis que le combiné frais de la chaîne interrogée est bien pris',
     maigre.cartes[0] === '1700', JSON.stringify(maigre.cartes));
  /* ET LE REFUS SE COMPTE, comme sousPlancher, creux et sansReserve avant lui.
     C'est le quatrième chemin de retrait, et le premier qui se voyait sur une
     capture d'écran sans se voir dans aucun rapport. */
  /* SEUL « gardees » PORTE LE CONTRAT ICI. La première écriture exigeait aussi
     « chutes > 0 », et c'était une erreur d'assertion : qu'un compteur révisé à
     la baisse passe par setViewers pendant CE scénario dépend de l'ordre des
     deux files, pas de la garde qu'on éprouve. Vu vert sur une branche et
     rouge sur l'autre, à décor identique — une assertion qui dépend du hasard
     ne mesure rien, et affaiblit celle d'à côté en la rendant suspecte. */
  ok('…et la garde se compte au rapport, ce qu\'aucun chiffre ne disait',
     maigre.gardees > 0, JSON.stringify(maigre));
  await page.close();
});

/* ═════════ LE RÉPERTOIRE CONTRE LE COMBINÉ, ET LE PIÈGE SANS RETOUR ══════
   LE DERNIER ÉCRIVAIN QUI N'ÉTAIT NI GARDÉ NI COMPTÉ. Trois versions ont
   cherché ce défaut ; c'est un rapport ÉQUIPÉ DES COMPTEURS DE LA 4.14.2 qui
   l'a désigné, par pure élimination :

     sousLaCoupe 8 · horsClassement 0 · chutes 2 · chuteMax 24
     chutesHorsEcran 0 · evicted 0 · gardees 0 · pool 753

   Douze membres de session, quatre affichés, HUIT dans le pool sous le
   trentième rang. Rien d'évincé, aucune session perdue, et aucune chute de
   compteur digne de ce nom — vingt-quatre spectateurs au maximum. Les huit
   avaient donc perdu leur combiné SANS passer par `setViewers`, qui est le
   seul endroit où vivent les trois gardes et les trois compteurs.

   IL NE RESTAIT QU'UN CHEMIN. `harvest` écrit le répertoire dans le pool par
   `pool.set(login, rec)`, en REMPLAÇANT l'enregistrement entier. Ni la garde
   de signature, ni celle de la réserve, ni le compteur de chutes ne voient
   passer cette écriture. Or le répertoire range couramment une session sous
   son seul hôte : les autres participants y figurent avec leur audience
   PROPRE — trois cents au lieu de quatre mille — et retombent sous la coupe.

   ET C'EST UN PIÈGE, PAS UN SCINTILLEMENT. Le combiné n'arrive que par la voie
   des CARTES, et une chaîne sous le trentième rang n'a pas de carte. Rien ne
   peut donc la relever : elle reste en bas jusqu'à ce que le répertoire change
   d'avis. Les captures le montrent — cinq co-streamers « Valheim, 4,1 k »,
   puis un seul, et les quatre autres jamais revenus.

   DEUX RÉGLAGES DU DÉCOR ONT ÉTÉ NÉCESSAIRES, et chacun a d'abord donné un
   scénario vert pour rien :

     — LA RÉPONSE PAR CATÉGORIE EST PLAFONNÉE À TRENTE. Dans une seule
       catégorie chargée de bruit, les membres à trois cents n'y figurent même
       pas : le décor jouait leur ABSENCE du pool, pas leur chute sous la
       coupe. Le bruit vit donc dans sa propre catégorie ;
     — IL FAUT UNE AMORCE PAR CARTE SUIVIE. Guest Star n'est résolu que pour
       les chaînes qui ont une carte ; sans cette amorce, la session n'est
       jamais connue et le décor joue son absence au lieu du blocage. */
scenario('140. Co-stream — le combiné connu prime sur ce que le répertoire raconte', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Valheim', tags: [] });
    const bruit = [];
    for (let k = 0; k < 35; k++) bruit.push({ login: 'n' + k, viewers: 2000 - k * 20 });
    /* LE RÉPERTOIRE RANGE LA SESSION SOUS SON HÔTE : unaa y figure avec le
       combiné, unbb et uncc avec leur audience propre. C'est le seul point du
       décor qui compte, et c'est ce que le terrain montre. */
    window.__cats = [
      { name: 'Autre', viewers: 200_000, streams: bruit },
      { name: 'Valheim', viewers: 90_000, streams: [
        { login: 'unaa', viewers: 4000 },
        { login: 'unbb', viewers: 300 }, { login: 'uncc', viewers: 300 },
        { login: 'modele', viewers: 800 }] }];
    window.__fx = Object.fromEntries([
      ['unaa', c('9401', 300)], ['unbb', c('9402', 300)], ['uncc', c('9403', 300)],
      ['modele', c('9405', 800)],
      ...bruit.map((x) => [x.login, { id: 'b' + x.login, createdAt: h,
                                      viewers: x.viewers, game: 'Autre', tags: [] }]),
    ]);
    const guests = [
      { id: '9401', login: 'unaa', viewers: 300, combined: 4000 },
      { id: '9402', login: 'unbb', viewers: 300, combined: 4000 },
      { id: '9403', login: 'uncc', viewers: 300, combined: 4000 }];
    window.__gs = {
      '9401': { hostId: '9400', hostLogin: 'unaa', guests },
      '9402': { hostId: '9400', hostLogin: 'unaa', guests },
      '9403': { hostId: '9400', hostLogin: 'unaa', guests } };
    window.__addCard('unaa', 'Valheim', '4 k');
    window.__addCard('unbb', 'Valheim', '300');
    window.__addCard('uncc', 'Valheim', '300');
    window.__addCard('modele', 'Valheim', '800');
  });
  /* L'AMORCE : on attend que Guest Star soit RÉSOLU, pas qu'un délai passe. */
  await attendre(page,
    () => document.querySelectorAll('.side-nav-card.tse-costream').length >= 2, 15_000);
  await page.evaluate(() => window.tse.global.on());
  await wait(page, 4000);

  const vu = await page.evaluate(() => {
    const g = window.tse.global.report();
    const co = window.tse.panneau.rapport().coStream;
    return { top: window.tse.global.top(30)
               .filter((x) => x.login.startsWith('un')).map((x) => `${x.login}:${x.viewers}`),
             tous: window.tse.global.top(999)
               .filter((x) => x.login.startsWith('un')).map((x) => `${x.login}:${x.viewers}`),
             bas: g.repertoireBas, haut: g.repertoireHaut,
             sousLaCoupe: co.sousLaCoupe, piegees: co.sousLaCoupeAvecCombine };
  });

  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant : « unaa:4000 » seul au top, et
     « uncc:300, unbb:300 » dans le pool — sous la coupe, sans retour. */
  ok('les membres que le répertoire range bas gardent le combiné de leur session',
     vu.top.length === 3 && vu.top.every((x) => x.endsWith(':4000')),
     JSON.stringify(vu));
  ok('…aucun ne reste piégé sous la coupe avec un combiné connu',
     vu.piegees === 0, JSON.stringify(vu));
  /* ET L'ÉCART SE COMPTE : sans ce nombre, l'assertion ci-dessus serait vraie
     aussi le jour où le répertoire se mettrait à rendre le combiné tout seul,
     et le banc ne mesurerait plus rien. */
  ok('…et le désaccord entre le répertoire et le combiné est COMPTÉ',
     vu.bas > 0 && vu.haut === 0, JSON.stringify(vu));
  await page.close();
});

/* ═════════ LE COMBINÉ D'UN MEMBRE QU'ON N'INTERROGERA JAMAIS ══════════════
   RAPPORT DE TERRAIN : « des co-streams non visibles sur Top Chaînes », avec
   « sousLaCoupe 14 » — quatorze membres de session connus du classement mais
   retombés sous la coupe, donc triés sur leur audience PROPRE au lieu du
   combiné que Twitch affiche.

   CE QUI REND CE CAS PARTICULIER : on n'interroge Guest Star que sur des
   identifiants connus, et on ne connaît que ceux des chaînes ayant une carte.
   Un membre sous la coupe n'a pas de carte ; AUCUNE requête ne partira jamais
   pour lui. Sa seule source possible est la réponse obtenue pour un autre
   membre — qui porte bien son identifiant et son combiné, et dont on ne
   gardait que le login et le nom.

   LE DÉCOR REPREND CELUI DU SCÉNARIO 139, qui fait provablement partir la
   requête, et lui ajoute un troisième membre SANS entrée de chaîne et sans
   carte. Le répertoire ne lui donne que cent vingt spectateurs. */
scenario('143. Co-stream — le combiné d\'un membre qu\'on n\'interrogera jamais', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Valheim', tags: [] });
    window.__cats = [{ name: 'Valheim', viewers: 9000, streams: [
      { login: 'unaa', viewers: 4000 }, { login: 'unbb', viewers: 4000 },
      { login: 'sanscarte', viewers: 120 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    /* « sanscarte » n'a PAS d'entrée ici, et c'est tout le scénario. */
    window.__fx = { unaa: c('9401', 300), unbb: c('9402', 300),
                    milieu: c('9404', 950), modele: c('9405', 800) };
    const guests = [
      { id: '9401', login: 'unaa', viewers: 300, combined: 4000 },
      { id: '9402', login: 'unbb', viewers: 300, combined: 4000 },
      { id: '9403', login: 'sanscarte', viewers: 120, combined: 4000 }];
    window.__gs = {
      '9401': { hostId: '9400', hostLogin: 'unaa', guests },
      '9402': { hostId: '9400', hostLogin: 'unaa', guests } };
    window.__addCard('modele', 'Valheim', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '950'), 15_000);
  await attendre(page, () => window.tse.global.top(50)
    .some((r) => r.login === 'sanscarte' && r.viewers === 4000), 12_000);

  const vu = await page.evaluate(() => {
    const appels = (window.__calls || []).flatMap((a) => a.names || []);
    return { gs: appels.filter((n) => /GuestStar/.test(n)).length,
             membres: window.tse.global.top(50)
               .filter((x) => ['unaa', 'unbb', 'sanscarte'].includes(x.login))
               .map((x) => `${x.login}:${x.viewers}`) };
  });
  /* LA PRÉMISSE : sans requête Guest Star, tout le reste mesurerait un décor
     sans session et serait vert pour rien. */
  ok('la session a bien été résolue pour les membres qui ont une carte',
     vu.gs >= 1 && vu.membres.includes('unaa:4000') && vu.membres.includes('unbb:4000'),
     JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — les combinés des autres membres
     jetés, comme avant — « sanscarte:120 » : l'audience propre, donc la sortie
     du classement, donc la carte qui n'apparaît jamais. */
  ok('…et le membre sans carte est classé sur le combiné, pas sur son audience propre',
     vu.membres.includes('sanscarte:4000'), JSON.stringify(vu));
  await page.close();
});

/* ═════════ LA SIGNATURE DU COMBINÉ N'A PAS DE FRONTIÈRE ══════════════════
   LE SIGNALEMENT REVIENT POUR LA TROISIÈME FOIS, et cette fois avec le détail
   qui manquait : « il est réapparu et revenu à la normale quelques secondes
   après ». Disparue puis revenue — donc pas évincée, pas éteinte : RÉTROGRADÉE,
   le temps qu'une marche la restaure.

   LE RAPPORT LE DÉSIGNAIT AVEC LE COMPTEUR ÉCRIT POUR ÇA :
       sousLaCoupe 3 · sousLaCoupeAvecCombine 3
       chutes 131 · chuteMax 14326 · chutesHorsEcran 16
   Trois membres dont on CONNAÎT le combiné, et qui sont quand même sous la
   coupe — « c'est le défaut, en un seul nombre », dit le commentaire qui l'a
   posé. Et seize cartes sorties de l'écran par une chute de compteur.

   LA GARDE EXISTE POURTANT : un compteur PROPRE n'a pas le droit d'écraser une
   entrée qui porte la signature d'un combiné. Elle reconnaissait cette
   signature à l'ÉGALITÉ DU NOMBRE AFFICHÉ — et c'est là qu'elle cède, parce
   qu'un nombre affiché a des frontières. Les deux valeurs que le code cite
   lui-même en exemple le montrent :

       11 736 → « 11,7 k »        11 821 → « 11,8 k »

   Deux membres d'une même session, deux signatures, aucun jumeau, aucune
   protection. La capture du terrain montre le même groupe coupé en deux :
   « 17 k · 17 k · 16,9 k · 16,9 k ».

   LE BANC NE POUVAIT PAS LE VOIR : le scénario 133 pose 4900 et 4900, des
   compteurs STRICTEMENT identiques, c'est-à-dire le seul cas que la garde
   savait traiter. Celui-ci joue les nombres du terrain. */
scenario('149. Co-stream — la signature tient malgré l\'échantillonnage de Twitch', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    /* LES DEUX NOMBRES DU TERRAIN, ET PAS DEUX NOMBRES ÉGAUX. Twitch
       échantillonne le combiné une fois par participant ; l'écart est de 0,7 %
       et il suffit à les mettre de part et d'autre d'un arrondi. */
    window.__cats = [{ name: 'Aniimo', viewers: 30_000, streams: [
      { login: 'naguura', viewers: 11_736 }, { login: 'lyritvjamie', viewers: 11_821 },
      { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
    window.__fx = { naguura: c('9301', 300), lyritvjamie: c('9302', 300),
                    milieu: c('9303', 950), modele: c('9304', 800) };
    window.__gs = {};   // Guest Star se tait : `session: null`, comme le terrain
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  /* On attend la FRAÎCHEUR de « milieu » : elle prouve que le lot de chaînes
     est passé, donc que les compteurs propres ont bien été proposés au
     classement. Sans elle, on mesurerait un classement que rien n'a attaqué. */
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .some((c) => c.dataset.tseLogin === 'milieu' && c.dataset.tseViewers === '950'), 15_000);
  const vu = await page.evaluate(() => {
    const aff = (l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l)?.dataset.tseViewers ?? 'ABSENTE';
    const g = window.tse.panneau.rapport().global;
    return { naguura: aff('naguura'), lyritvjamie: aff('lyritvjamie'),
             milieu: aff('milieu'), chutes: g.chutes, chuteMax: g.chuteMax };
  });
  /* LA PRÉMISSE, ET ELLE EST LA MOITIÉ DU SCÉNARIO : la fraîcheur ordinaire
     ne doit PAS être sacrifiée à la garde. « milieu » n'a pas de jumeau, son
     compteur frais doit s'appliquer — c'est ce que le scénario 34 garantit et
     qu'une tolérance trop large casserait en silence. */
  ok('une chaîne sans jumeau garde son compteur frais',
     vu.milieu === '950', JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la signature comparée sur le
     nombre affiché — les deux tombent à « 300 », leur audience propre, avec
     « chuteMax 11521 ». C'est la disparition que l'utilisateur voit, et la
     marche suivante les restaure : « revenu à la normale quelques secondes
     après ». */
  ok('…et les deux membres d\'une même session gardent leur combiné',
     vu.naguura === '11736' && vu.lyritvjamie === '11821' && vu.chutes === 0,
     JSON.stringify(vu));
  await page.close();
});

/* ═════════ LE COMBINÉ D'UN MEMBRE QU'ON N'INTERROGERA JAMAIS ═════════════
   LE SIGNALEMENT, EN UNE QUESTION : « il y a un co-stream de trois et on n'en
   voit que deux en carte — pourquoi PestilenceRIOT n'est pas visible ? »

   ET LE RAPPORT LE CHIFFRAIT avec le compteur écrit pour ça :
       sousLaCoupe 6 · sousLaCoupeAvecCombine 6
   Six membres dont on CONNAÎT le combiné, et qui restent sous la coupe.

   LA BOUCLE SE REFERMAIT SUR ELLE-MÊME. `readStream` sait déjà qu'un combiné
   connu prime sur ce que le répertoire raconte — c'est la 4.14.3 — mais il le
   cherche À LA CLÉ DE LA CHAÎNE ELLE-MÊME, dans le cache Guest Star. Or on
   n'interroge Guest Star que sur les chaînes qui ont une CARTE. Un membre sans
   carte n'a donc pas d'entrée ; le répertoire le range à son audience propre,
   quelques centaines ; il reste sous le trentième rang ; donc il n'a pas de
   carte ; donc on ne l'interroge pas. Rien ne pouvait rouvrir ce cercle.

   OR ON LE CONNAÎT DÉJÀ : la réponse Guest Star d'un membre qui a une carte
   porte la liste de TOUS ses camarades, chacun avec son combiné. Rien de neuf
   n'est demandé à Twitch — on cesse de ranger cette moitié-là sous une clé que
   personne n'interroge. */
scenario('151. Co-stream — le combiné fait entrer au classement un membre sans carte', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    /* « hote » a une carte, donc Guest Star sera interrogé SUR LUI. « absent »
       est son camarade : aucune carte, donc jamais interrogé, et le répertoire
       le range à son audience propre. Trois chaînes ordinaires s'intercalent
       entre les deux nombres, pour que la place au classement se voie. */
    window.__cats = [{ name: 'Aniimo', viewers: 90_000, streams: [
      { login: 'hote', viewers: 11_736 }, { login: 'absent', viewers: 300 },
      { login: 'g1', viewers: 9_000 }, { login: 'g2', viewers: 8_000 },
      { login: 'g3', viewers: 7_000 }, { login: 'modele', viewers: 800 }] }];
    window.__fx = { hote: c('1', 11_736), absent: c('2', 300), g1: c('3', 9_000),
                    g2: c('4', 8_000), g3: c('5', 7_000), modele: c('6', 800) };
    window.__gs = { 1: { hostId: '1', hostLogin: 'hote', guests: [
      { id: '1', login: 'hote', viewers: 11_736, combined: 11_736 },
      { id: '2', login: 'absent', viewers: 300, combined: 11_736 }] } };
    window.__addCard('hote', 'Aniimo', '11,7 k');
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await attendre(page, () => window.tse.global.top(10)
    .some((r) => r.login === 'g1' && r.viewers === 9000), 15_000);
  await wait(page, 2500);     // laisse Guest Star répondre et la marche publier
  const vu = await page.evaluate(() => ({
    rang: window.tse.global.top(10).map((r) => `${r.login}:${r.viewers}`),
    repertoireBas: window.tse.panneau.rapport().global.repertoireBas }));
  /* LA PRÉMISSE : le décor tient bien un classement peuplé, sans quoi « absent
     est en tête » serait vrai d'une liste de deux. */
  ok('le classement est peuplé et les chaînes ordinaires y sont à leur place',
     ['g1:9000', 'g2:8000', 'g3:7000'].every((x) => vu.rang.includes(x)),
     JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE SIGNALEMENT. Mutant — le combiné cherché par le
     seul identifiant — « absent:300 », bon dernier derrière « modele:800 »,
     et « repertoireBas 0 » : le répertoire n'a jamais été corrigé. */
  ok('…et le membre sans carte porte son combiné, donc sa place',
     vu.rang.includes('absent:11736')
     && vu.rang.indexOf('absent:11736') < vu.rang.indexOf('g1:9000')
     && vu.repertoireBas > 0,
     JSON.stringify(vu));
  await page.close();
});

/* ═════════ DIRE POURQUOI IL EST LÀ, ET QUI N'Y EST PAS ══════════════════
   DEUX DEMANDES, NÉES DE LA MÊME LIMITE DE LA 4.18.1.

   LA PREMIÈRE : sous filtre de langue, un membre de co-stream qui ne porte pas
   la langue choisie était CACHÉ, faute de savoir quoi dire de lui. Un co-stream
   amputé par le filtre est un co-stream faux ; la bonne réponse n'était pas de
   le cacher mais de dire POURQUOI il est là. « Le drapeau de SA langue sur la
   carte, à droite du pseudo. Si subathon, entre le pseudo et le logo. »

   LA SECONDE : « si un streamer fait partie d'un co-stream mais n'est pas en
   live, il faudrait avertir l'utilisateur. » La réponse Guest Star le disait
   DÉJÀ — elle demande `stream` par participant, et il vaut null pour qui
   participe sans diffuser — et on le jetait. Aucune requête nouvelle.

   TROIS CONSÉQUENCES, ET LE SCÉNARIO LES TIENT TOUTES :
     — pas de carte pour qui ne diffuse pas (« Top Chaînes » classe des chaînes
       EN DIRECT ; lui en donner une lui prêterait le compteur du groupe) ;
     — la pastille de l'avatar continue de compter la SESSION, donc elle
       annonce plus de monde que la liste n'en montre ;
     — l'aperçu raccorde les deux nombres en nommant les absents, et « En live
       avec » cesse de nommer des gens qui ne sont pas en live. */
scenario('154. Co-stream — le drapeau de l\'autre langue, et qui ne diffuse pas', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    const streams = [
      { login: 'gros1', viewers: 13_400, tags: ['Français'] },
      { login: 'hote', viewers: 10_600, tags: ['Français'] },
      /* LE MEMBRE D'UNE AUTRE LANGUE. Il n'a pas le tag demandé : sans la
         place, le filtre l'écarterait — et le co-stream serait amputé. */
      { login: 'ru', viewers: 10_600, tags: ['Русский'] },
      ...Array.from({ length: 6 }, (_, i) => ({ login: 'b' + i, viewers: 9000 - i * 100,
                                                tags: ['Français'] })),
      { login: 'modele', viewers: 800, tags: ['Français'] },
    ];
    window.__cats = [{ name: 'Dota 2', viewers: 200_000, streams }];
    window.__fx = {}; window.__gs = {};
    for (const st of streams) {
      window.__fx[st.login] = { id: String(800_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'Dota 2', tags: st.tags,
                                // « ru » est AUSSI en subathon : le drapeau doit se
                                // glisser ENTRE le pseudo et la pastille du jour.
                                title: st.login === 'ru' ? 'SUBATHON DAY 12 | !socials'
                                                         : 'Stream' };
    }
    const idDe = (l) => window.__fx[l].id;
    const guests = [
      { id: idDe('hote'), login: 'hote', viewers: 10_600, combined: 10_600 },
      { id: idDe('ru'), login: 'ru', viewers: 10_600, combined: 10_600 },
      /* `sansStream` : DANS la session, sans diffuser. C'est ce que Twitch rend
         pour l'invité d'un Guest Star qui n'a pas de chaîne en direct. */
      { id: '777222', login: 'muet', viewers: null, combined: null, sansStream: true },
    ];
    for (const l of ['hote', 'ru']) {
      window.__gs[idDe(l)] = { hostId: idDe('hote'), hostLogin: 'hote', guests };
    }
    window.__addCard('modele', 'Dota 2', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await wait(page, 2500);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find((o) => (o.dataset.value || '') === 'Français');
    if (!opt) throw new Error('« Français » absent de la liste des langues');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page, () => !!document.querySelector('.tse-lang-mark'), 10_000);
  await wait(page, 800);
  const vu = await page.evaluate(() => ({
    visibles: [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')]
      .filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin),
    muetAffiche: !![...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'muet'),
    drapeaux: [...document.querySelectorAll('.tse-lang-mark')]
      .map((m) => m.closest('.side-nav-card')?.dataset.tseLogin + ':' + m.dataset.langue),
    lus: [...document.querySelectorAll('.tse-lang-mark')].map((m) => [m.getAttribute('role'), m.getAttribute('aria-label') === m.dataset.langue,
      m.firstElementChild?.getAttribute('aria-hidden')].join(' ')),
    ordre: (() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'ru');
      const p = c?.querySelector('p[data-a-target="side-nav-title"]');
      return p ? [...p.children].map((e) => e.className) : null;
    })(),
    // L'écart entre le nom et le drapeau, sur cette carte EN SUBATHON (4.20.1).
    ecart: (() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'ru');
      const nom = c?.querySelector('.tse-subathon-nom');
      const marque = c?.querySelector('.tse-lang-mark');
      return nom && marque ? marque.getBoundingClientRect().left - nom.getBoundingClientRect().right
        : null;
    })(),
    pastille: [...document.querySelectorAll('.side-nav-card')]
      .filter((c) => c.dataset.tseLogin === 'hote')
      .map((c) => c.querySelector('.tse-collab-badge')?.textContent ?? null),
  }));
  /* LA PRÉMISSE : le filtre est bien actif et il a bien trié. Sans elle, « ru
     est visible » serait vrai d'une liste que rien n'a filtrée. */
  ok('le filtre « Français » est actif et la liste lui obéit',
     vu.visibles.includes('hote') && vu.visibles.includes('b0')
     && !vu.visibles.includes('muet'), JSON.stringify(vu.visibles));
  /* L'ASSERTION QUI PORTE LA PREMIÈRE DEMANDE. Mutant — la complétion
     abstenue sous filtre, comme en 4.18.1 — « ru » disparaît et le co-stream
     se montre amputé. Seul sur la carte, le drapeau se dit aussi : une image
     nommée par sa langue, son dessin tu (4.33.0.17). Mutant — la marque sans
     nom. */
  ok('…mais le membre d\'une autre langue reste là, avec le drapeau de la sienne',
     vu.visibles.includes('ru') && vu.drapeaux.length === 1
     && vu.drapeaux[0] === 'ru:Русский' && vu.lus[0] === 'img true true', JSON.stringify([vu.drapeaux, vu.lus]));
  /* LA POSITION DEMANDÉE, AU MOT PRÈS : « à droite du pseudo ; si subathon,
     entre le pseudo et le logo subathon ». Mutant — le drapeau ajouté en fin
     de <p> sans égard pour la pastille — l'ordre devient nom · jour · drapeau. */
  ok('…posé entre le pseudo et la pastille de subathon',
     JSON.stringify(vu.ordre)
       === JSON.stringify(['tse-subathon-nom', 'tse-lang-mark', 'tse-subathon-jour']),
     JSON.stringify(vu.ordre));
  /* L'ÉCART DE LA RANGÉE, ET PAS UN DE PLUS (4.20.1). Mutant — la marge du
     drapeau posée sur toutes les cartes — : huit pixels ici, le double de ce
     que le pseudo laisse à la pastille. */
  ok('…à quatre pixels du pseudo, l\'écart de la rangée, sans marge en plus',
     vu.ecart !== null && Math.abs(vu.ecart - 4) <= 0.5, String(vu.ecart));
  /* L'ASSERTION QUI PORTE LA SECONDE DEMANDE. Mutant — `enLigne` ignoré —
     « muet » reçoit une carte portant le compteur du groupe, sur une chaîne
     qui ne diffuse pas. */
  ok('…et celui qui ne diffuse pas n\'a aucune carte, la pastille comptant la session',
     vu.muetAffiche === false && vu.pastille.length === 1 && vu.pastille[0] === '2',
     JSON.stringify({ muet: vu.muetAffiche, pastille: vu.pastille }));

  // ── ET L'APERÇU RACCORDE LES DEUX NOMBRES ────────────────────────────
  await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
    .find((c) => c.dataset.tseLogin === 'hote')
    ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })));
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--muet'), 8000);
  const badges = await page.evaluate(() => {
    const t = (sel) => document.querySelector(sel)?.textContent?.trim() || null;
    return { bleu: t('.tse-preview__badge--costream'),
             violet: t('.tse-preview__badge--squad'),
             muet: t('.tse-preview__badge--muet') };
  });
  ok('l\'aperçu nomme celui qui est dans la session sans diffuser',
     /muet/.test(badges.muet || ''), JSON.stringify(badges));
  /* ET « EN LIVE AVEC » CESSE DE MENTIR : il nommait tous les participants,
     y compris ceux qui ne diffusent pas. Ici il n'a personne à nommer — le
     seul autre membre visible est déjà au badge bleu — et il se tait. */
  ok('…et « En live avec » ne nomme plus personne qui ne soit en live',
     badges.violet === null && /ru/.test(badges.bleu || ''),
     JSON.stringify(badges));
  await page.close();
});

/* ═════════ UNE CHUTE DIT CE QUI EST TOMBÉ ═══════════════════════════════
   LE RAPPORT DE TERRAIN portait « chuteMax 49 744 », et rien pour dire ce qui
   était tombé. Deux choses se cachent sous ce seul nombre : une chaîne qui
   PERD SON COMBINÉ de co-stream et redevient son audience propre — un
   changement de nature du nombre — et une audience propre qui baisse. Et une
   troisième, que Guest Star rend visible : le combiné lui-même qui baisse.

   LE DÉCOR JOUE LES TROIS, dans l'ordre : « g1 » dont l'audience propre est
   sous ce que le répertoire annonçait ; « hote » et « absent » dont le combiné
   passe de 11 736 à 10 000 ; puis la session qui finit, et chacun retombe à
   son audience propre. */
scenario('161. Co-stream — une chute dit sa nature, et la plus grande son contexte', async () => {
  /* Guest Star à 1,5 s, comme au scénario 155 : une session qui finit doit se
     voir finir pendant le scénario, pas trente secondes après. */
  const { page, ratees } = await pageVariante([
    [/GUEST_STAR_TTL:\s*30_000/, 'GUEST_STAR_TTL: 1_500'],
    [/GUEST_STAR_ERROR_COOLDOWN:\s*30_000/, 'GUEST_STAR_ERROR_COOLDOWN: 1_500'],
  ]);
  ok('la variante porte bien ses deux constantes réduites', ratees.length === 0,
     JSON.stringify(ratees));
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    window.__cats = [{ name: 'Aniimo', viewers: 90_000, streams: [
      { login: 'hote', viewers: 11_736 }, { login: 'absent', viewers: 300 },
      { login: 'g1', viewers: 9_000 }, { login: 'g2', viewers: 6_000 },
      { login: 'modele', viewers: 800 }] }];
    window.__fx = { hote: c('1', 11_736), absent: c('2', 300), g1: c('3', 7_000),
                    g2: c('4', 6_000), modele: c('6', 800) };
    const session = { hostId: '1', hostLogin: 'hote', guests: [
      { id: '1', login: 'hote', viewers: 450, combined: 11_736 },
      { id: '2', login: 'absent', viewers: 300, combined: 11_736 }] };
    window.__session = { 1: session, 2: session };
    window.__gs = {};
    window.__addCard('hote', 'Aniimo', '11,7 k');
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  const rang = (l, v) => page.evaluate(([x, n]) => window.tse.global.top(10)
    .some((r) => r.login === x && r.viewers === n), [l, v]);
  const chutes = () => page.evaluate(() => {
    const c = window.tse.panneau.rapport().coStream;
    return { parNature: c.chutesParNature, plusGrande: c.plusGrandeChute, max: c.chuteMax };
  });
  /* LE RÉPERTOIRE SE TAIT DÈS SA PREMIÈRE PUBLICATION. Le décor garde ses
     nombres d'avant, que le vrai Twitch aurait mis à jour : le laisser
     republier ferait écrire au classement des nombres qu'aucune chaîne ne porte
     plus. Seules les deux voies qu'on éprouve bougent — Guest Star et
     l'audience propre.
     ET LA SESSION NE SE DÉCLARE QU'APRÈS (4.33.0.30). Sur une machine lente,
     une seconde publication passait session connue : elle voyait deux chaînes
     au même nombre, les marquait « combinées », et seule la publication
     suivante lève cette marque — celle que le décor venait de faire taire. Les
     deux membres gardaient 10 000 pour de bon, et le scénario tombait. */
  await attendre(page, () => window.tse.global.top(10).some((r) => r.login === 'absent' && r.viewers === 300), 15_000);
  await page.evaluate(() => { window.__catDelay = 600_000; });
  await wait(page, 700);
  await page.evaluate(() => { window.__gs = window.__session; });
  // 1) l'audience propre de g1 descend sous ce que le répertoire disait ;
  //    les deux membres portent le combiné de la session.
  await attendre(page, () => ['g1:7000', 'hote:11736', 'absent:11736'].every((x) =>
    window.tse.global.top(10).some((r) => `${r.login}:${r.viewers}` === x)), 15_000);
  // 2) le combiné baisse
  await page.evaluate(() => {
    for (const g of window.__gs[1].guests) g.combined = 10_000;
  });
  await attendre(page, () => ['hote:10000', 'absent:10000'].every((x) =>
    window.tse.global.top(10).some((r) => `${r.login}:${r.viewers}` === x)), 15_000);
  // 3) la session finit : chacun redevient son audience propre
  await page.evaluate(() => { window.__fx.hote.viewers = 450; window.__gs = {}; });
  await attendre(page, () => ['hote:450', 'absent:300'].every((x) =>
    window.tse.global.top(10).some((r) => `${r.login}:${r.viewers}` === x)), 20_000);
  const vu = await chutes();
  /* LA PRÉMISSE : les trois temps ont eu lieu, sans quoi une nature absente
     ne prouverait rien. */
  ok('le décor a joué les trois chutes',
     await rang('g1', 7000) && await rang('hote', 450) && await rang('absent', 300),
     JSON.stringify(vu));
  /* Mutants — la nature tirée du seul `autorite` ; le combiné du répertoire
     non retenu comme tel — : la session finie passe pour une audience qui
     baisse, et le rapport retombe dans l'ambiguïté qu'il existe pour lever. */
  ok('chaque nature a son compte et son maximum',
     vu.parNature?.propre?.n >= 1 && vu.parNature.propre.max === 2_000
     && vu.parNature.combine?.n >= 1 && vu.parNature.combine.max === 1_736
     && vu.parNature.perteCombine?.n >= 1 && vu.parNature.perteCombine.max === 9_700,
     JSON.stringify(vu.parNature));
  /* Mutant — la plus grande non retenue — : le rapport ne dit plus laquelle
     porte « chuteMax ». */
  ok('…et la plus grande dit ce qu\'elle était : un combiné perdu, de 10 000 à 300',
     vu.plusGrande?.nature === 'perteCombine' && vu.plusGrande.avant === 10_000
     && vu.plusGrande.apres === 300 && vu.plusGrande.perte === vu.max,
     JSON.stringify(vu.plusGrande));
  await page.close();

  /* ── LA NATURE NAÎT AUSSI LÀ OÙ LE NOMBRE NAÎT ─────────────────────────
     Deux sources que `setViewers` ne voit pas passer. La MARCHE pose le
     combiné qu'elle connaît — ici Guest Star tombe en panne, plus aucune
     écriture de combiné par `setViewers`, et seule la marche republie. La
     SIGNATURE du répertoire reconnaît deux jumeaux sans aucun Guest Star.
     Mutants — l'une ou l'autre source qui ne dit pas que son nombre est un
     combiné — : zéro au classement, et une fin de session tombée juste après
     une republication passerait pour une audience qui baisse. */
  const combinesAuClassement = (p) => p.evaluate(() =>
    window.tse.panneau.rapport().coStream.combinesAuClassement);
  const publications = (p) => p.evaluate(() => {
    const g = window.tse.panneau.rapport().global;
    return (g.walks || 0) + (g.light || 0);
  });
  {
    const { page: pm } = await pageVariante([
      [/GUEST_STAR_TTL:\s*30_000/, 'GUEST_STAR_TTL: 1_500'],
      [/GUEST_STAR_ERROR_COOLDOWN:\s*30_000/, 'GUEST_STAR_ERROR_COOLDOWN: 1_500'],
    ]);
    await pm.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
      /* LES DEUX MEMBRES DANS DEUX CATÉGORIES : la signature du répertoire,
         qui groupe par catégorie, ne peut rien reconnaître — seule la marche
         sait que leurs nombres sont des combinés. */
      window.__cats = [
        { name: 'Aniimo', viewers: 90_000, streams: [
          { login: 'hote', viewers: 11_736 }, { login: 'g1', viewers: 9_000 },
          { login: 'modele', viewers: 800 }] },
        { name: 'Autre', viewers: 5_000, streams: [{ login: 'absent', viewers: 300 }] }];
      window.__fx = { hote: c('1', 11_736), absent: { ...c('2', 300), game: 'Autre' },
                      g1: c('3', 9_000), modele: c('6', 800) };
      const session = { hostId: '1', hostLogin: 'hote', guests: [
        { id: '1', login: 'hote', viewers: 450, combined: 11_736 },
        { id: '2', login: 'absent', viewers: 300, combined: 11_736 }] };
      window.__gs = { 1: session, 2: session };
      window.__addCard('modele', 'Aniimo', '800');
    });
    await attendre(pm, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
    await pm.evaluate(() => window.tse.global.on());
    await attendre(pm, () => window.tse.global.top(10).some((r) => r.login === 'absent' && r.viewers === 11736), 15_000);
    await pm.evaluate(() => { window.__gsMode = 'down'; });
    const avant = await publications(pm);
    await attendre(pm, (n) => {
      const g = window.tse.panneau.rapport().global;
      return (g.walks || 0) + (g.light || 0) >= n + 2;
    }, 10_000, avant);
    const vuM = { publications: (await publications(pm)) - avant, combines: await combinesAuClassement(pm) };
    ok('la marche qui republie un combiné le dit combiné',
       vuM.publications >= 2 && vuM.combines === 2, JSON.stringify(vuM));
    await pm.close();
  }
  /* ── GUEST STAR QUI CONFIRME LE NOMBRE DU RÉPERTOIRE ────────────────────
     La marche publie AVANT que la session ne soit connue : le nombre de « hote »
     est nu. Puis la marche se tait, et Guest Star annonce un combiné ÉGAL à ce
     nombre — rien ne bouge, sauf sa nature. Mutant — l'égalité qui rend la main
     sans rien marquer — : un seul combiné au classement, et la fin de session
     de « hote » passerait pour une audience qui baisse. */
  {
    const { page: pe } = await pageVariante([
      [/GUEST_STAR_TTL:\s*30_000/, 'GUEST_STAR_TTL: 1_500'],
      [/GUEST_STAR_ERROR_COOLDOWN:\s*30_000/, 'GUEST_STAR_ERROR_COOLDOWN: 1_500'],
    ]);
    await pe.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
      window.__cats = [{ name: 'Aniimo', viewers: 90_000, streams: [
        { login: 'hote', viewers: 11_736 }, { login: 'absent', viewers: 300 },
        { login: 'g1', viewers: 9_000 }, { login: 'modele', viewers: 800 }] }];
      window.__fx = { hote: c('1', 11_736), absent: c('2', 300), g1: c('3', 9_000),
                      modele: c('6', 800) };
      window.__gs = {};
      window.__addCard('hote', 'Aniimo', '11,7 k');
      window.__addCard('modele', 'Aniimo', '800');
    });
    await attendre(pe, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
    await pe.evaluate(() => window.tse.global.on());
    await attendre(pe, () => window.tse.global.top(10).some((r) => r.login === 'hote' && r.viewers === 11736)
      && window.tse.global.top(10).some((r) => r.login === 'absent' && r.viewers === 300), 15_000);
    await pe.evaluate(() => { window.__catDelay = 600_000; });
    await wait(pe, 700);
    const avantSession = await combinesAuClassement(pe);
    await pe.evaluate(() => {
      const session = { hostId: '1', hostLogin: 'hote', guests: [
        { id: '1', login: 'hote', viewers: 450, combined: 11_736 },
        { id: '2', login: 'absent', viewers: 300, combined: 11_736 }] };
      window.__gs = { 1: session, 2: session };
    });
    await attendre(pe, () => window.tse.global.top(10).some((r) => r.login === 'absent' && r.viewers === 11736), 15_000);
    await wait(pe, 400);
    const vuE = { avantSession, apres: await combinesAuClassement(pe) };
    ok('…et un combiné égal au nombre du répertoire en change la nature',
       vuE.avantSession === 0 && vuE.apres === 2, JSON.stringify(vuE));
    await pe.close();
  }
  {
    const ps = await fresh();
    await ps.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
      window.__cats = [{ name: 'Aniimo', viewers: 30_000, streams: [
        { login: 'naguura', viewers: 11_736 }, { login: 'lyritvjamie', viewers: 11_821 },
        { login: 'milieu', viewers: 900 }, { login: 'modele', viewers: 800 }] }];
      window.__fx = { naguura: c('9301', 300), lyritvjamie: c('9302', 300),
                      milieu: c('9303', 900), modele: c('9304', 800) };
      window.__gs = {};
      window.__addCard('modele', 'Aniimo', '800');
    });
    await attendre(ps, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
    await ps.evaluate(() => window.tse.global.on());
    await attendre(ps, () => window.tse.panneau.rapport().coStream.combinesAuClassement >= 2, 10_000);
    const vuS = await combinesAuClassement(ps);
    ok('…et la signature du répertoire aussi, sans aucun Guest Star', vuS === 2, String(vuS));
    await ps.close();
  }
});

/* ═════════ LE DRAPEAU NE COLLE PAS AU PSEUDO ════════════════════════════
   SIGNALÉ CAPTURE À L'APPUI : « peux-tu mettre un tout petit espace entre le
   pseudo et le drapeau ; je le trouve un peu collé ». La carte de la capture
   n'est pas en subathon : son <p> n'est pas une rangée flex, et le drapeau
   suivait le texte du pseudo sans rien entre eux. Le scénario 154 tient
   l'autre cas — en subathon, l'écart de la rangée suffit. */
scenario('162. Co-stream — un petit espace entre le pseudo et le drapeau', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    const streams = [
      { login: 'hote', viewers: 10_600, tags: ['Français'] },
      { login: 'kiyo', viewers: 10_600, tags: ['Deutsch'] },
      ...Array.from({ length: 4 }, (_, i) => ({ login: 'b' + i, viewers: 9000 - i * 100,
                                                tags: ['Français'] })),
      { login: 'modele', viewers: 800, tags: ['Français'] },
    ];
    window.__cats = [{ name: 'Dota 2', viewers: 200_000, streams }];
    window.__fx = {}; window.__gs = {};
    for (const st of streams) {
      window.__fx[st.login] = { id: String(700_000 + st.viewers), createdAt: h,
                                viewers: st.viewers, game: 'Dota 2', tags: st.tags,
                                title: 'Stream' };
    }
    const idDe = (l) => window.__fx[l].id;
    const guests = [
      { id: idDe('hote'), login: 'hote', viewers: 10_600, combined: 10_600 },
      { id: idDe('kiyo'), login: 'kiyo', viewers: 10_600, combined: 10_600 },
    ];
    for (const l of ['hote', 'kiyo']) {
      window.__gs[idDe(l)] = { hostId: idDe('hote'), hostLogin: 'hote', guests };
    }
    window.__addCard('modele', 'Dota 2', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  await wait(page, 2500);
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')]
      .find((o) => (o.dataset.value || '') === 'Français');
    if (!opt) throw new Error('« Français » absent de la liste des langues');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page, () => !!document.querySelector('.tse-lang-mark'), 10_000);
  await wait(page, 500);
  const vu = await page.evaluate(() => {
    // La carte AFFICHÉE : une copie masquée mesurerait zéro partout.
    const c = [...document.querySelectorAll('.side-nav-card')]
      .find((x) => x.dataset.tseLogin === 'kiyo' && x.getClientRects().length > 0);
    const p = c?.querySelector('p[data-a-target="side-nav-title"]');
    const marque = p?.querySelector('.tse-lang-mark');
    // Le pseudo est un texte nu : on mesure son dernier caractère visible.
    const texte = p && [...p.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!texte || !marque) return { subathon: c?.dataset.tseSubathonDay ?? null, ecart: null };
    const fin = texte.textContent.replace(/\s+$/, '').length;
    const r = document.createRange();
    r.setStart(texte, 0); r.setEnd(texte, fin);
    return { subathon: c.dataset.tseSubathonDay ?? null,
             ecart: marque.getBoundingClientRect().left - r.getBoundingClientRect().right };
  });
  /* LA PRÉMISSE : la carte n'est PAS en subathon — c'est le cas de la
     capture, et le seul où l'espace manquait. Mutants — la marge retirée ; le
     sélecteur ramené à une classe — : zéro pixel, le drapeau collé au pseudo ;
     ou le drapeau sous le pseudo, sur sa propre ligne, qu'une règle du décor
     (« .metacell span { display: block } ») met en bloc. */
  ok('sans subathon, le drapeau se tient à quatre pixels du pseudo',
     vu.subathon === null && vu.ecart !== null && Math.abs(vu.ecart - 4) <= 0.5,
     JSON.stringify(vu));
  await page.close();
});

/* ═════════ LE RAFRAÎCHISSEMENT LIT LE COMBINÉ QU'UN CAMARADE A DONNÉ ════════
   UN RAPPORT DE TERRAIN, NOMMÉ PAR LA 4.20.0 : « perteCombine · 6281 → 2055 ·
   sortieEcran true », alors que Guest Star n'avait lâché aucune session ni vu
   aucune maigrir. La marche lisait le combiné d'un membre dans la réponse de
   son camarade ; le lot de chaînes ne lisait que la réponse À SA PROPRE CLÉ,
   et y trouvait « pas de session ». Il écrivait donc l'audience propre, que la
   marche suivante corrigeait — une carte qui sort de l'écran et y revient.

   LE DÉCOR : « absent » a une carte en Top Chaînes, Guest Star ne rend rien à
   sa clé, et la réponse de « hote » le liste avec le combiné de la session.
   « absent » diffuse dans UNE AUTRE CATÉGORIE : la signature du répertoire,
   qui ne compare qu'à l'intérieur d'une catégorie, ne peut pas le protéger —
   sans quoi elle masquerait le défaut, comme au premier essai de ce scénario. */
scenario('163. Co-stream — le rafraîchissement lit le combiné qu\'un camarade a donné', async () => {
  const { page } = await pageVariante([
    [/GUEST_STAR_TTL:\s*30_000/, 'GUEST_STAR_TTL: 1_500'],
    [/GUEST_STAR_ERROR_COOLDOWN:\s*30_000/, 'GUEST_STAR_ERROR_COOLDOWN: 1_500'],
  ]);
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Aniimo', tags: [] });
    window.__cats = [
      { name: 'Aniimo', viewers: 90_000, streams: [
        { login: 'hote', viewers: 11_736 }, { login: 'g1', viewers: 9_000 },
        { login: 'g2', viewers: 8_000 }, { login: 'modele', viewers: 800 }] },
      { name: 'Autre', viewers: 5_000, streams: [{ login: 'absent', viewers: 300 }] }];
    window.__fx = { hote: c('1', 11_736), absent: { ...c('2', 300), game: 'Autre' },
                    g1: c('3', 9_000), g2: c('4', 8_000), modele: c('6', 800) };
    // Une session connue à la clé de l'hôte SEULEMENT.
    window.__gs = { 1: { hostId: '1', hostLogin: 'hote', guests: [
      { id: '1', login: 'hote', viewers: 11_736, combined: 11_736 },
      { id: '2', login: 'absent', viewers: 300, combined: 11_736 }] } };
    window.__addCard('hote', 'Aniimo', '11,7 k');
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  /* LE COMBINÉ D'ABORD CONNU. Avant la première réponse de Guest Star, la
     marche n'a que le répertoire — 300 — et c'est juste : on ne sait encore
     rien de la session. La question est ce qui se passe APRÈS. */
  await attendre(page, () => window.tse.global.top(10).some((r) => r.login === 'absent' && r.viewers === 11736)
    && [...document.querySelectorAll('.side-nav-card')]
      .some((c) => c.dataset.tseLogin === 'absent' && c.dataset.tseViewers === '11736'), 15_000);
  /* Puis on regarde pendant six secondes, toutes les 100 ms : le classement
     ET la carte. Un seul échantillon passerait entre deux écritures. */
  const vu = await page.evaluate(async () => {
    const vus = { classement: new Set(), carte: new Set() };
    const t0 = Date.now();
    while (Date.now() - t0 < 6_000) {
      const r = window.tse.global.top(10).find((x) => x.login === 'absent');
      if (r) vus.classement.add(r.viewers);
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.dataset.tseLogin === 'absent' && x.getClientRects().length > 0);
      if (c?.dataset.tseViewers) vus.carte.add(c.dataset.tseViewers);
      await new Promise((ok) => setTimeout(ok, 100));
    }
    const co = window.tse.panneau.rapport().coStream;
    return { classement: [...vus.classement], carte: [...vus.carte],
             pertes: co.chutesParNature.perteCombine.n };
  });
  /* LA PRÉMISSE : « absent » a bien une carte, donc passe par le lot de
     chaînes — sans quoi rien ne pourrait écrire son audience propre. */
  ok('le membre a une carte, rafraîchie par le lot de chaînes',
     vu.carte.length >= 1, JSON.stringify(vu));
  /* Mutant — le lot qui ne lit que la clé de la chaîne, comme avant — :
     « 300 » paraît au classement, et une perte de combiné est comptée. */
  ok('…et le classement ne lui écrit jamais son audience propre',
     vu.classement.length >= 1 && !vu.classement.includes(300) && vu.pertes === 0,
     JSON.stringify(vu));
  /* Mutant — la carte qui ne lit que la clé de la chaîne — : elle affiche
     « 300 » pendant que le classement dit onze mille. */
  ok('…ni la carte', !vu.carte.includes('300'), JSON.stringify(vu.carte));
  await page.close();
});

/* ═════════ LA SIGNATURE SE PROUVE PAR L'AUDIENCE PROPRE ═════════════════
   LE RAPPORT DE LA 4.20.0 L'A CHIFFRÉ : 665 combinés au classement sur 1 677,
   puis 107 sur 196, pour deux sessions réelles. La signature — deux chaînes
   voisines d'une catégorie — prenait pour un co-stream toute paire de chaînes
   ordinaires à moins d'une graduation l'une de l'autre, et figeait leur
   compteur sur celui du répertoire.

   TROIS TEMPS, UN DÉCOR : deux voisines ordinaires (audience propre ≈ leur
   nombre du répertoire), deux membres d'une vraie session que Guest Star
   tait (300 contre onze mille), puis ces deux-là dont les échantillons du
   combiné s'écartent d'un cran — la frontière qui faisait tomber les
   co-streamers en 4.16.0. */
scenario('164. Co-stream — la signature du combiné se prouve par l\'audience propre', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v, game) => ({ id, createdAt: h, viewers: v, game, tags: [] });
    window.__cats = [
      { name: 'Aniimo', viewers: 30_000, streams: [
        { login: 'naguura', viewers: 11_736 }, { login: 'lyritvjamie', viewers: 11_821 },
        { login: 'modele', viewers: 800 }] },
      { name: 'Rust', viewers: 20_000, streams: [
        { login: 'voisin1', viewers: 5_000 }, { login: 'voisin2', viewers: 5_040 },
        /* DEUX VOISINES DONT ON N'AURA JAMAIS L'AUDIENCE PROPRE — Twitch ne
           rend rien pour elles. Le soupçon reste un soupçon : c'est l'état
           de la plupart des chaînes du pool, celles qui n'ont pas de carte. */
        { login: 'muet1', viewers: 3_000 }, { login: 'muet2', viewers: 3_050 }] }];
    window.__fx = { naguura: c('9301', 300, 'Aniimo'), lyritvjamie: c('9302', 300, 'Aniimo'),
                    modele: c('9304', 800, 'Aniimo'),
                    voisin1: c('9401', 4_800, 'Rust'), voisin2: c('9402', 5_040, 'Rust') };
    window.__gs = {};   // Guest Star se tait : la signature est seule à juger
    window.__addCard('modele', 'Aniimo', '800');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => window.tse.global.on());
  const etat = () => page.evaluate(() => {
    const top = Object.fromEntries(window.tse.global.top(10).map((r) => [r.login, r.viewers]));
    const co = window.tse.panneau.rapport().coStream;
    return { top, combines: co.combinesAuClassement, supposees: co.signaturesSupposees,
             confirmees: co.signaturesConfirmees, refutees: co.signaturesRefutees,
             pertes: co.chutesParNature.perteCombine.n };
  });

  // ── a) deux voisines ordinaires : le soupçon est démenti ─────────────────
  await attendre(page, () => window.tse.global.top(10).some((r) => r.login === 'voisin1' && r.viewers === 4800)
    && window.tse.panneau.rapport().coStream.signaturesConfirmees >= 2, 15_000);
  const a = await etat();
  /* Mutant — pas de démenti, la proximité protège seule comme avant — :
     « voisin1 » reste figé à 5 000, le nombre du répertoire, et son audience
     fraîche n'arrive jamais. */
  ok('deux voisines ordinaires : le soupçon est démenti, leur audience fraîche s\'écrit',
     a.top.voisin1 === 4800 && a.refutees >= 2, JSON.stringify(a));
  /* ET ELLE TIENT : vingt relevés, pendant que la marche republie. Mutant —
     la publication qui reprend le répertoire — : « voisin1 » bat entre 4 800
     et 5 000, ce que la signature, en le figeant, masquait jusqu'ici. */
  const voisin = [];
  for (let i = 0; i < 20; i++) {
    voisin.push(await page.evaluate(() => window.tse.global.top(10)
      .find((r) => r.login === 'voisin1')?.viewers ?? null));
    await wait(page, 200);
  }
  ok('…et elle tient d\'une marche à l\'autre, sur vingt relevés',
     voisin.every((v) => v === 4800), JSON.stringify(voisin));

  // ── b) une vraie session que Guest Star tait : le soupçon est confirmé ───
  /* Mutants — la preuve non retenue ; le soupçon compté comme preuve ; les
     soupçons comptés sans ôter les preuves — : les deux membres retombent à
     300, ou le rapport compte les deux muettes parmi les combinés, ou parmi
     les supposées les deux membres déjà prouvés. */
  ok('deux membres d\'une session tue : confirmés, protégés, seuls comptés combinés',
     a.top.naguura === 11736 && a.top.lyritvjamie === 11821
     && a.confirmees === 2 && a.combines === 2 && a.supposees === 2,
     JSON.stringify(a));

  // ── c) la frontière : les deux échantillons s'écartent d'un cran ─────────
  /* Le répertoire publie désormais 12 500 pour l'un : plus aucune proximité,
     plus de soupçon. Mutant — la preuve qui ne survit pas à la publication —
     : l'audience propre (300) écrase le combiné, la carte tombe. */
  const avant = await page.evaluate(() => {
    const g = window.tse.panneau.rapport().global;
    return (g.walks || 0) + (g.light || 0);
  });
  await page.evaluate(() => { window.__cats[0].streams[1].viewers = 12_500; });
  await attendre(page, (n) => {
    const g = window.tse.panneau.rapport().global;
    return (g.walks || 0) + (g.light || 0) >= n + 2
      && window.tse.global.top(10).some((r) => r.login === 'lyritvjamie' && r.viewers === 12500);
  }, 15_000, avant);
  await wait(page, 1_500);
  const c = await etat();
  ok('…et la preuve survit à la signature perdue : aucun membre ne tombe',
     c.top.lyritvjamie === 12500 && c.top.naguura === 11736 && c.pertes === 0
     && c.confirmees === 2, JSON.stringify(c));

  // ── d) la session finit : le répertoire retombe, l'audience le rejoint ───
  /* « naguura » redevient une chaîne seule : le répertoire dit 400, son
     audience 380. La preuve est démentie, et la petite chute qui suit est
     celle d'une audience propre. Mutant — le démenti qui laisse la nature
     « combiné » — : vingt spectateurs de moins comptés comme un combiné perdu. */
  await page.evaluate(() => {
    window.__cats[0].streams[0].viewers = 400;
    window.__fx.naguura.viewers = 380;
  });
  await attendre(page, () => window.tse.global.top(20).some((r) => r.login === 'naguura' && r.viewers === 380), 15_000);
  await wait(page, 800);
  const d = await etat();
  ok('la session finie : la preuve est démentie, la chute est propre',
     d.top.naguura === 380 && d.pertes === 0 && d.confirmees === 1 && d.refutees >= c.refutees + 1,
     JSON.stringify(d));

  // ── e) une chaîne seule entre en co-stream, et Guest Star se tait ────────
  /* « solo » a une carte et une audience fraîche (2 000). Puis le répertoire
     la montre à 9 000, voisine de « jumeau » à 9 050 : un co-stream que
     Guest Star ne dit pas. Mutant — la publication qui préfère l'audience
     fraîche sans regarder l'écart — : « solo » reste à 2 000, la signature ne
     voit jamais le combiné, et la carte n'est jamais protégée. */
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx.solo = { id: '9501', createdAt: h, viewers: 2_000, game: 'Rust', tags: [] };
    window.__fx.jumeau = { id: '9502', createdAt: h, viewers: 7_000, game: 'Rust', tags: [] };
    window.__cats[1].streams.push({ login: 'solo', viewers: 2_000 });
  });
  await attendre(page, () => window.tse.global.top(20).some((r) => r.login === 'solo' && r.viewers === 2000), 15_000);
  await wait(page, 1_500);   // l'audience fraîche de « solo » est désormais connue
  await page.evaluate(() => {
    window.__cats[1].streams.find((x) => x.login === 'solo').viewers = 9_000;
    window.__cats[1].streams.push({ login: 'jumeau', viewers: 9_050 });
  });
  await attendre(page, () => window.tse.global.top(20).some((r) => r.login === 'solo' && r.viewers === 9000)
    && window.tse.panneau.rapport().coStream.signaturesConfirmees >= 3, 15_000);
  await wait(page, 1_500);
  const e = await etat();
  ok('une chaîne seule qui entre en co-stream tu est reconnue, et protégée',
     e.top.solo === 9000 && e.top.jumeau === 9050 && e.confirmees === 3,
     JSON.stringify(e));

  // ── f) le classement d'une seule catégorie tient de la même façon ────────
  /* Il se publie par son propre chemin, depuis son propre pool. Mutant — ce
     chemin-là qui reprend le répertoire — : « voisin1 » y bat entre 4 800 et
     5 000, pendant que le classement du monde tient. */
  const passes = () => page.evaluate(() => window.tse.panneau.rapport().global.scoped || 0);
  const avantScope = await passes();
  await page.evaluate(() => {
    const opt = [...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')]
      .find((o) => (o.dataset.value || '') === 'Rust');
    if (!opt) throw new Error('« Rust » absent de la liste des catégories');
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page, (n) => (window.tse.panneau.rapport().global.scoped || 0) >= n + 2
    && window.tse.global.top(10).some((r) => r.login === 'voisin1' && r.viewers === 4800), 15_000, avantScope);
  const dansScope = [];
  for (let i = 0; i < 20; i++) {
    dansScope.push(await page.evaluate(() => window.tse.global.top(10)
      .find((r) => r.login === 'voisin1')?.viewers ?? null));
    await wait(page, 200);
  }
  ok('…et dans le classement d\'une seule catégorie aussi, sur vingt relevés',
     (await passes()) >= avantScope + 2 && dansScope.every((v) => v === 4800),
     JSON.stringify({ passes: (await passes()) - avantScope, dansScope }));
  await page.close();
});

/* ═════════ TOUT LE CO-STREAM DEPUIS LA BARRE, ET LA BARRE D'UNE CHAÎNE SEULE ═
   LE SIGNALEMENT (4.24.0.28), sur une capture : quatre chaînes suivies en
   barre, « Regarder les 4 » — et six personnes dans le co-stream, dont deux
   qu'on ne suit pas. Demandé : regarder les quatre, ou les six, d'un geste,
   depuis la barre latérale. Puis, dans la foulée : la pastille d'une chaîne
   seule de son co-stream devenait le « ▶ ».
   ET DEPUIS LA 4.24.0.33, DEMANDÉ : « plus de pastille du tout […] une seule
   barre colorée sur le streamer en costream qui est le seul que l'on suit,
   avec le rond "▶" au milieu » — et ce rond redessiné, « petit, à peine
   visible et pas bien intégré à la barre colorée ». Aucune pastille ne se
   voit plus, nulle part, salle coupée comme allumée ; une chaîne seule de
   son co-stream a SA barre, à la couleur de sa session, et le nœud au milieu
   quand d'autres membres diffusent ; le réglage de la pastille est parti
   avec elle.
   DEPUIS LA 4.24.0.34, LE CURSEUR DE LA PISTE (cf. le 197) : la gélule, sa
   pilule — « Les 4 suivis » — et, au bout, la bulle des visages de ceux
   qu'on ne suit pas, qui se soude à la pilule quand on va vers elle :
   « Tous les 6 ». Elle remplace les deux boutons en colonne.

   LE DÉCOR rejoue la capture, et ce qu'elle ne montrait pas :
     — « aube », « brume », « cime », « dune » suivies, en barre ; « ecume » et
       « flot » dans la session, non suivies, qui diffusent ; « givre », invité
       qui ne diffuse pas sur sa chaîne — rien à ouvrir pour lui ;
     — « hale », seule suivie d'une session de huit : six qui diffusent hors
       d'elle (la salle n'en prend que six en tout), et « jade » qui ne
       diffuse pas ;
     — « kilo », dont le seul camarade ne diffuse pas : sa barre, sans nœud ;
     — « solo » : un « +2 » de Twitch et aucune session connue — sa barre, sans
       nœud ;
     — « vif », qui vient de démarrer — sa barre est rouge —, et « vif2 »
       qu'on ne suit pas : l'encre du nœud passe au blanc.
   Les constantes de production, comme au 176 : un balayage de trop doit se
   remarquer. */
scenario('194. Tout le co-stream depuis la barre, et la barre d\'une chaîne seule — plus de pastille', async () => {
  const { page, ratees } = await pageVariante([
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
    /* La salle prête au bout de 400 ms, et non trois secondes : ses lecteurs
       sont des pages vides ici, qui ne joueront jamais. Le délai réel, au 197. */
    [/SALLE_PRETE_MAX_MS:\s*3_000\b/, 'SALLE_PRETE_MAX_MS:    400'],
  ], null, '/directory');
  ok('la variante porte le réveil, la fraîcheur, le relevé de production et une salle vite prête',
     ratees.length === 0, JSON.stringify(ratees));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route('https://player.twitch.tv/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' }));
  await page.route('https://www.twitch.tv/embed/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }));
  /* La bulle de bienvenue, qui s'ouvre quand elle veut, passerait devant un
     nœud de la barre réduite : elle n'est pas le sujet, elle est rangée. */
  await page.addStyleTag({ content: '#side-nav { width: 240px; overflow-x: hidden; }'
    + ' #root.side-nav--collapsed #side-nav { width: 50px; } #tse-bulle { display: none !important; }' });
  /* LES DÉBUTS SONT CHOISIS POUR LE TRI PAR DURÉE, plus bas : « dune » a
     démarré bien après les autres, et « kilo » se glissera entre elle et sa
     barre — elle s'en détachera. Ceux qu'on ne suit pas ont leur fiche : la
     salle demande à Twitch si les streams qu'elle montre sont en direct. */
  await page.evaluate(() => {
    const il = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const c = (id, v, min) => ({ id, createdAt: il(min), viewers: v, game: 'Valheim', tags: [] });
    window.__fx = {
      solo: c('9401', 50000, 180),
      aube: c('9411', 9000, 60), brume: c('9412', 8900, 59), cime: c('9413', 8800, 58), dune: c('9414', 8700, 20),
      ecume: c('9415', 700, 61), flot: c('9416', 600, 62),
      hale: c('9421', 5000, 120), iris: c('9422', 20000, 130), kaki: c('9423', 900, 131), lilas: c('9424', 800, 132),
      mauve: c('9425', 700, 133), nacre: c('9426', 600, 134), ocre: c('9427', 500, 135),
      kilo: c('9431', 3000, 40),
      vif: c('9441', 1000, 3), vif2: c('9442', 400, 4),
    };
    const m = (id, login, viewers, combined, sansStream) =>
      ({ id, login, viewers, combined, ...(sansStream ? { sansStream: true } : {}) });
    // L'ordre de la session : celui que Twitch rendrait, et que « tout » suit.
    const sept = [m('9411', 'aube', 9000, 40000), m('9412', 'brume', 8900, 40000), m('9415', 'ecume', 700, 40000),
                  m('9413', 'cime', 8800, 40000), m('9417', 'givre', 0, null, true), m('9416', 'flot', 600, 40000),
                  m('9414', 'dune', 8700, 40000)];
    const huit = [m('9422', 'iris', 20000, 30000), m('9421', 'hale', 5000, 30000), m('9428', 'jade', 0, null, true),
                  m('9423', 'kaki', 900, 30000), m('9424', 'lilas', 800, 30000), m('9425', 'mauve', 700, 30000),
                  m('9426', 'nacre', 600, 30000), m('9427', 'ocre', 500, 30000)];
    const deux = [m('9431', 'kilo', 3000, 3500), m('9432', 'lune', 0, null, true)];
    const vifs = [m('9441', 'vif', 1000, 1400), m('9442', 'vif2', 400, 1400)];
    window.__gs = {};
    for (const g of sept) window.__gs[g.id] = { hostId: '9411', hostLogin: 'aube', guests: sept };
    for (const g of huit) window.__gs[g.id] = { hostId: '9422', hostLogin: 'iris', guests: huit };
    for (const g of deux) window.__gs[g.id] = { hostId: '9431', hostLogin: 'kilo', guests: deux };
    for (const g of vifs) window.__gs[g.id] = { hostId: '9441', hostLogin: 'vif', guests: vifs };
    for (const [l, v] of [['solo', '50 k'], ['aube', '40 k'], ['brume', '40 k'], ['cime', '40 k'], ['dune', '40 k'],
                          ['hale', '30 k'], ['kilo', '3,5 k'], ['vif', '1,4 k']]) {
      const carte = window.__addCard(l, 'Valheim', v);
      if (l === 'solo') {
        const sp = document.createElement('span');
        sp.textContent = '+2';
        carte.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
      }
    }
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && document.querySelectorAll('.side-nav-card.tse-costream').length === 8
    && !!document.querySelector('#tse-noeuds .tse-noeud__bulle')
    && document.querySelectorAll('#tse-noeuds .tse-noeud').length === 3, 15_000);
  await wait(page, 300);

  const lire = () => page.evaluate(() => {
    const carte = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    // Ce que porte une carte : sa pastille (une donnée), et sa barre.
    const decor = (l) => {
      const c = carte(l);
      const b = c ? c.querySelector('.tse-collab-badge') : null;
      return { texte: b ? b.textContent : null, vue: !!b && b.getClientRects().length > 0,
               barre: !!c && c.classList.contains('tse-costream'), cle: c ? (c.dataset.tseCostreamKey ?? null) : null,
               couleur: c ? getComputedStyle(c, '::before').backgroundColor : null,
               jointe: !!c && (c.classList.contains('tse-costream-join-top') || c.classList.contains('tse-costream-join-bottom')) };
    };
    const tous = [...document.querySelectorAll('#tse-noeuds .tse-noeud')];
    // Celui de la barre : le seul qui offre tout le co-stream.
    const n = tous.find((x) => x.classList.contains('tse-noeud--choix')) || null;
    // Sa bulle et sa zone de visée, juste après lui (4.24.0.34).
    const bulle = n && n.nextElementSibling?.classList.contains('tse-noeud__bulle') ? n.nextElementSibling : null;
    const zone = bulle && bulle.nextElementSibling?.classList.contains('tse-noeud__zone') ? bulle.nextElementSibling : null;
    const forme = (el) => {
      const cs = getComputedStyle(el);
      return `${el.offsetWidth}×${el.offsetHeight} `
        + [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(' ');
    };
    const texte = (el, sel) => {
      const t = el.querySelector(sel);
      return t ? { texte: t.textContent, vu: getComputedStyle(t).opacity } : null;
    };
    const rn = n ? n.getBoundingClientRect() : null;
    /* LES CURSEURS DES CARTES SEULES (4.24.0.33) : sur LEUR barre — au milieu
       de la carte, à son bord gauche —, à sa couleur, une gélule. */
    const seules = tous.filter((x) => x !== n).map((p) => {
      const membres = p.dataset.tseNoeud.split(' ');
      const c = carte(membres[0]);
      const rc = c ? c.getBoundingClientRect() : null;
      const r = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      const cx = r.left + 4.5, cy = r.top + r.height / 2;
      const touche = document.elementFromPoint(cx, cy);
      const et = p.querySelector('.tse-noeud__etiquette--barre');
      return { membres, aria: p.getAttribute('aria-label'), presse: p.getAttribute('aria-pressed'),
               pilule: p.classList.contains('tse-noeud--intention'), arret: p.classList.contains('tse-noeud--arret'),
               etiquette: getComputedStyle(et).opacity, texte: et.textContent, titre: p.title,
               // Le texte de la pilule, où la souris le prend.
               surTexte: { x: r.left + 30, y: cy },
               focus: document.activeElement === p, focusVisible: p.matches(':focus-visible'),
               milieu: rc ? Math.round((cy - (rc.top + rc.bottom) / 2) * 10) / 10 : null,
               gauche: rc ? Math.round((r.left - rc.left) * 10) / 10 : null,
               forme: forme(p), largeur: r.width,
               fond: cs.backgroundColor, encre: cs.color,
               barre: c ? getComputedStyle(c, '::before').backgroundColor : null,
               reduit: p.classList.contains('tse-noeud--reduit'),
               dessus: !!touche && (touche === p || p.contains(touche)), x: cx, y: cy };
    });
    const cartes = {};
    for (const l of ['solo', 'aube', 'brume', 'cime', 'dune', 'hale', 'kilo', 'vif']) cartes[l] = decor(l);
    const couche = document.getElementById('tse-noeuds');
    return {
      noeud: n ? { barre: n.dataset.tseNoeud, tous: n.dataset.tseTous ?? null, aria: n.getAttribute('aria-label'),
                   titre: n.title, presse: n.getAttribute('aria-pressed'),
                   pilule: n.classList.contains('tse-noeud--intention'), soudee: n.classList.contains('tse-noeud--tous'),
                   a: texte(n, '.tse-noeud__etiquette--barre'), b: texte(n, '.tse-noeud__etiquette--tous'),
                   arret: n.classList.contains('tse-noeud--arret'), charge: n.classList.contains('tse-noeud--charge'),
                   reduit: n.classList.contains('tse-noeud--reduit'), forme: forme(n),
                   x: rn.left + 4.5, y: rn.top + rn.height / 2, gauche: rn.left, droite: rn.right } : null,
      bulle: bulle ? (() => {
        const r = bulle.getBoundingClientRect();
        return { sortie: bulle.classList.contains('tse-noeud__bulle--sortie'), soudee: bulle.classList.contains('tse-noeud__bulle--soudee'),
                 opacite: getComputedStyle(bulle).opacity,
                 visages: [...bulle.querySelectorAll('.tse-noeud__visage')].map((v) => v.dataset.tseLogin),
                 nom: bulle.getAttribute('aria-label'), presse: bulle.getAttribute('aria-pressed'), tab: bulle.tabIndex,
                 gauche: r.left, droite: r.right, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })() : null,
      zone: zone ? (() => {
        const r = zone.getBoundingClientRect();
        return { active: zone.classList.contains('tse-noeud__zone--active'), curseur: getComputedStyle(zone).cursor,
                 gauche: r.left, droite: r.right, hauteur: r.height };
      })() : null,
      noeuds: tous.length,
      bulles: document.querySelectorAll('#tse-noeuds .tse-noeud__bulle').length,
      seules, cartes, calque: couche ? getComputedStyle(couche).display : null,
      pastillesVues: [...document.querySelectorAll('.tse-collab-badge')].filter((b) => b.getClientRects().length).length,
      focus: document.activeElement?.className || null,
      selection: String(getSelection()),
      apercu: !!document.querySelector('.tse-preview[data-tse-visible="true"]'),
    };
  });
  const salle = () => page.evaluate(() => ({
    ouverte: !!document.getElementById('tse-salle'),
    chaines: [...document.querySelectorAll('#tse-salle .tse-salle__tuile, #tse-salle .tse-salle__remplacant')]
      .map((t) => t.dataset.tseSalleChaine).join(),
    origine: window.tse.salle.rapport().origine, fermeture: window.tse.salle.rapport().fermeture,
    chemin: location.pathname,
  }));
  const seuleDe = (e, l) => e.seules.find((p) => p.membres[0] === l);
  const vers = async (p) => { if (p && Number.isFinite(p.x)) await page.mouse.move(p.x, p.y); };
  const clic = async (p, maj = false) => {
    if (!p || !Number.isFinite(p.x)) return;
    if (maj) await page.keyboard.down('Shift');
    await page.mouse.click(p.x, p.y);
    if (maj) await page.keyboard.up('Shift');
    await wait(page, 300);
  };
  const loin = async () => { await page.mouse.move(900, 700); await wait(page, 200); };
  // La salle prête : la variante en borne l'attente à 400 ms (cf. plus haut).
  const prete = () => wait(page, 450);
  const gelule = (p) => !!p && p.forme === '9×18 4.5px 4.5px 4.5px 4.5px' && !p.pilule;

  const e1 = await lire();
  /* Mutants — l'invité qui ne diffuse pas compté ; ceux qu'on ne suit pas
     oubliés (pas de bulle) ; la bulle visible au repos. Pas d'infobulle sur
     le curseur, barre étendue (4.24.0.29). */
  ok('la barre des quatre suivis garde son curseur ; tout le co-stream y ajoute les deux qu\'on ne suit pas — pas l\'invité qui ne diffuse pas : leurs visages, dans une bulle qui attend',
     e1.noeud?.barre === 'aube brume cime dune'
     && e1.noeud?.tous === 'aube brume cime dune ecume flot' && e1.bulles === 1
     && e1.bulle?.visages.join() === 'ecume,flot' && !e1.bulle.sortie && e1.bulle.opacite === '0' && e1.bulle.tab === -1
     && e1.zone?.active === false && gelule(e1.noeud) && e1.noeud.a?.vu === '0'
     && /aube/.test(e1.noeud?.aria) && /dune/.test(e1.noeud?.aria) && !/ecume/.test(e1.noeud?.aria)
     && /ecume/.test(e1.bulle.nom) && /flot/.test(e1.bulle.nom) && !/givre/.test(e1.bulle.nom)
     && e1.noeud?.titre === '',
     JSON.stringify({ noeud: e1.noeud, bulle: e1.bulle, zone: e1.zone, n: e1.bulles }));
  /* PLUS DE PASTILLE DU TOUT (4.24.0.33) : sur la barre, sur une carte seule,
     sur celle dont personne d'autre ne diffuse, sur un « +2 » de Twitch sans
     session. L'ÉLÉMENT RESTE, son nombre dedans : la détection de secours et
     le rapport le lisent. Mutants — la règle de la feuille rendue
     conditionnelle (salle allumée seulement, ou sous une barre seulement) ;
     l'élément retiré au lieu d'être masqué. */
  const vus = (e) => Object.fromEntries(Object.entries(e.cartes).map(([l, p]) => [l, [p.texte, p.vue, p.barre, p.cle, p.couleur]]));
  ok('aucune pastille ne se voit plus — sur la barre, sur une carte seule, sans session ; l\'élément reste, son nombre dedans',
     e1.pastillesVues === 0 && Object.values(e1.cartes).every((p) => !p.vue)
     && ['aube', 'brume', 'cime', 'dune'].every((l) => e1.cartes[l].texte === '6')
     && e1.cartes.hale.texte === '7' && e1.cartes.kilo.texte === '1' && e1.cartes.solo.texte === '2' && e1.cartes.vif.texte === '1',
     JSON.stringify(vus(e1)));
  /* UNE SEULE BARRE COLORÉE SUR LE STREAMER EN CO-STREAM QUI EST LE SEUL QUE
     L'ON SUIT. « hale », « kilo », « solo », « vif » : chacune la sienne, à la
     couleur de sa session — cinq sessions, cinq couleurs —, sans clé de
     groupe (le tri « co-stream » et la jonction ne la prennent pas), jamais
     jointe à sa voisine. Mutants — la carte seule laissée sans barre ; la
     clé de groupe posée sur elle (elle rejoindrait un groupe au tri) ; la
     couleur prise sans réserve (deux sessions de même couleur). */
  const couleurs = ['aube', 'hale', 'kilo', 'solo'].map((l) => e1.cartes[l].couleur);
  ok('chaque chaîne seule de son co-stream a sa barre, à la couleur de sa session, sans clé de groupe ni jonction',
     ['aube', 'brume', 'cime', 'dune'].every((l) => e1.cartes[l].barre && e1.cartes[l].cle === 'gs:9411'
       && e1.cartes[l].couleur === e1.cartes.aube.couleur)
     && ['hale', 'kilo', 'solo', 'vif'].every((l) => e1.cartes[l].barre && e1.cartes[l].cle === null && !e1.cartes[l].jointe)
     && new Set(couleurs).size === 4 && couleurs.every((x) => /^rgb\(/.test(x || '')),
     JSON.stringify(vus(e1)));
  const h1 = seuleDe(e1, 'hale'), v1 = seuleDe(e1, 'vif');
  /* LE CURSEUR AU MILIEU DE LA BARRE SEULE, une gélule. Mutants — le curseur
     au coin de l'avatar, comme le « ▶ » de la 4.24.0.28 ; les six de la salle
     dépassés (la session en a sept qui diffusent avec elle) ; « jade »
     compté ; un curseur posé sur une barre sans personne à ouvrir (« kilo »,
     « solo »). */
  ok('« hale », seule de son co-stream : le curseur au milieu de sa barre, une gélule à sa couleur, qui ouvrira elle et cinq autres — la salle en prend six',
     e1.noeuds === 3 && e1.seules.length === 2 && !!h1 && h1.membres.join() === 'hale,iris,kaki,lilas,mauve,nacre'
     && Math.abs(h1.milieu) <= 1 && Math.abs(h1.gauche) <= 0.5 && gelule(h1) && h1.fond === h1.barre
     && h1.dessus && h1.presse === 'false' && h1.etiquette === '0'
     && /hale/.test(h1.aria) && /nacre/.test(h1.aria) && !/jade|ocre/.test(h1.aria)
     && !seuleDe(e1, 'kilo') && !seuleDe(e1, 'solo'),
     JSON.stringify(e1.seules));
  /* L'ENCRE SUIT LA BARRE (4.24.0.33) : le noir de Twitch sur la palette, le
     blanc sur le rouge d'un direct qui vient de démarrer — 4,6:1 contre 4,2:1.
     Mutant — l'encre noire partout. */
  ok('l\'encre suit la barre : noire sur la couleur de « hale », blanche sur le rouge de « vif », qui vient de démarrer',
     h1?.encre === 'rgb(14, 14, 16)' && !!v1 && v1.encre === 'rgb(255, 255, 255)' && v1.fond === v1.barre
     && /^rgb\((2[0-9]{2}), ([0-9]{1,2}), ([0-9]{1,2})\)$/.test(v1.fond || '') && gelule(v1)
     && Math.abs(v1.milieu) <= 1 && Math.abs(v1.gauche) <= 0.5 && v1.membres.join() === 'vif,vif2',
     JSON.stringify({ hale: [h1?.encre, h1?.fond], vif: v1 }));
  /* DANS L'ORDRE DE LA LISTE, AUSSI AU CLAVIER (4.24.0.33) : la tabulation
     suit l'ordre des curseurs dans leur calque, chacun suivi de sa bulle et
     de sa zone (4.24.0.34). (L'ordre après un tri, plus bas.) */
  const ordreCalque = () => page.evaluate(() => [...document.getElementById('tse-noeuds').children]
    .map((c) => (c.classList.contains('tse-noeud__bulle') ? 'bulle' : c.classList.contains('tse-noeud__zone') ? 'zone'
      : c.dataset.tseNoeud.split(' ')[0])));
  const ordre1 = await ordreCalque();
  ok('les curseurs sont rangés dans l\'ordre de leurs barres, la bulle et la zone derrière le leur — l\'ordre de la tabulation',
     ordre1.join() === 'aube,bulle,zone,hale,zone,vif,zone', ordre1.join());

  // ── Les visages, à la souris ──────────────────────────────────────────────
  await vers(e1.noeud);
  await wait(page, 900);
  const e2 = await lire();
  /* LA PILULE ET SA BULLE (4.24.0.34). « Les 4 suivis » ; à son bout, quatre
     pixels plus loin, la bulle des deux visages ; et posée sur les deux, la
     zone de visée — de la gélule au bout de la bulle, six pixels de plus
     au-dessus et au-dessous, la main. Mutants — la bulle qui ne sort pas ;
     collée à la pilule avant qu'on aille vers elle ; la zone absente. */
  ok('survolée, la gélule s\'étire — « Les 4 suivis » — et la bulle éclot à son bout ; la zone de visée posée sur les deux, l\'aperçu fermé',
     e2.noeud?.pilule && e2.noeud.a?.texte === 'Les 4 suivis' && e2.noeud.a?.vu === '1' && !e2.noeud.soudee
     && e2.bulle?.sortie && e2.bulle.opacite === '1' && e2.bulle.tab === 0
     && e2.bulle.gauche - e2.noeud.droite >= 3 && e2.bulle.gauche - e2.noeud.droite <= 5
     && e2.zone?.active && e2.zone.curseur === 'pointer' && e2.zone.hauteur === 34
     && Math.abs(e2.zone.gauche - e2.noeud.gauche) <= 0.5 && e2.zone.droite >= e2.bulle.droite - 1
     && !e2.apercu,
     JSON.stringify({ noeud: e2.noeud, bulle: e2.bulle, zone: e2.zone, apercu: e2.apercu }));
  if (e2.bulle) await page.mouse.move(e2.bulle.x, e2.bulle.y, { steps: 12 });
  await wait(page, 500);
  const e3 = await lire();
  /* VERS LES VISAGES, ILS ENTRENT : l'écart se ferme, la bulle se soude au
     bout de la pilule, qui dit « Tous les 6 » — et son nom, les six.
     Mutants — la pilule qui ne change pas de texte ; la bulle qui ne se
     soude pas. */
  ok('vers les visages, ils entrent : la bulle se soude au bout de la pilule, qui dit « Tous les 6 » et nomme les six',
     e3.noeud?.soudee && e3.bulle?.soudee && e3.noeud.b?.texte === 'Tous les 6' && e3.noeud.b?.vu === '1'
     && e3.noeud.a?.vu === '0' && Math.abs(e3.bulle.gauche - e3.noeud.droite) <= 0.5
     && /ecume/.test(e3.noeud.aria) && /flot/.test(e3.noeud.aria) && !e3.apercu,
     JSON.stringify({ noeud: e3.noeud, bulle: e3.bulle }));
  /* LA VISÉE NE SUIT PAS L'IMAGE. Soudée, la bulle a reculé vers la gauche :
     le pointeur posé là où était son bout n'est plus sur elle. Une visée
     prise sur les éléments rendrait la main à la pilule, qui décollerait la
     bulle, qui reviendrait sous le pointeur — un clignotement. Vingt
     relevés, toutes les 30 ms : soudée, toujours. Mutant — la zone retirée,
     la visée sur la bulle elle-même. */
  if (e2.bulle) await page.mouse.move(e2.bulle.droite - 2, e2.bulle.y, { steps: 4 });
  const tenue = await page.evaluate(async () => {
    const out = [];
    for (let i = 0; i < 20; i++) {
      const n = document.querySelector('#tse-noeuds .tse-noeud--choix');
      out.push(n && n.classList.contains('tse-noeud--tous') ? 1 : 0);
      await new Promise((r) => setTimeout(r, 30));
    }
    return out.join('');
  });
  if (e2.noeud) await page.mouse.move(e2.noeud.gauche + 20, e2.noeud.y, { steps: 8 });
  await wait(page, 500);
  const e3b = await lire();
  ok('la visée ne suit pas l\'image : au bout d\'où la bulle soudée est partie, rien ne clignote ; revenu sur la pilule, elle se décolle',
     !!e2.bulle && !!e3.bulle && e3.bulle.droite < e2.bulle.droite - 1 && tenue === '1'.repeat(20)
     && e3b.noeud?.pilule && !e3b.noeud.soudee && !e3b.bulle?.soudee && e3b.noeud.a?.vu === '1'
     && e3b.bulle.gauche - e3b.noeud.droite >= 3,
     JSON.stringify({ avant: e2.bulle?.droite, soudee: e3.bulle?.droite, tenue, retour: [e3b.noeud, e3b.bulle] }));
  /* L'anneau ne tourne que 400 ms : sous charge, une lecture prise après le
     clic arrivait la salle déjà prête. Chaque état du curseur est donc noté
     au moment où il se peint ; le premier après le clic est celui qu'on juge. */
  await page.evaluate(() => {
    window.__etats = [];
    const relever = () => {
      const n = document.querySelector('#tse-noeuds .tse-noeud--choix');
      if (!n) return;
      const a = (c) => n.classList.contains(`tse-noeud--${c}`);
      window.__etats.push({ presse: n.getAttribute('aria-pressed'), charge: a('charge'), arret: a('arret'), pilule: a('intention'),
                            bulle: n.nextElementSibling?.getAttribute('aria-pressed') ?? null });
    };
    window.__etatsObs = new MutationObserver(relever);
    window.__etatsObs.observe(document.getElementById('tse-noeuds'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-pressed'] });
  });
  await clic(e2.bulle);
  const o1 = await salle();
  await attendre(page, () => window.__etats.some((x) => x.arret), 5_000);
  const ouvre = await page.evaluate(() => { window.__etatsObs.disconnect(); return window.__etats.find((x) => x.presse === 'true' && !x.pilule) || {}; });
  const e4 = await lire();
  await prete();
  const e4p = await lire();
  await loin();
  const e4b = await lire();
  /* L'OUVERTURE (4.24.0.34) : la pilule rentre, l'anneau tourne et le ▶
     attend ; la salle prête, ■ — la gélule et la bulle enfoncées. Mutants —
     le clic côté visages qui ouvre la barre ; l'ordre de la session perdu ;
     l'anneau absent ; le ■ avant la salle prête. */
  ok('« Tous les 6 » ouvre les six, la barre d\'abord : l\'anneau tourne, ▶ ; prête, ■ — le curseur et la bulle enfoncés',
     o1.ouverte && o1.chaines === 'aube,brume,cime,dune,ecume,flot' && o1.origine === 'noeud' && o1.chemin === '/directory'
     && ouvre.presse === 'true' && ouvre.bulle === 'true' && ouvre.charge && !ouvre.arret
     && e4p.noeud?.arret && !e4p.noeud.charge,
     JSON.stringify({ o1, ouvre, e4p: e4p.noeud }));
  /* ET LE CLIC DE SOURIS NE GARDE PAS LE FOCUS, la souris partie, tout se
     replie. Mutant — le focus laissé (la pilule resterait, :focus-visible
     à la première touche). */
  ok('cliqué à la souris, rien ne garde le focus ; la souris partie, la pilule et la bulle rentrent',
     !/tse-noeud/.test(e4.focus || '') && !e4b.noeud?.pilule && !e4b.bulle?.sortie && e4b.zone?.active === false,
     JSON.stringify({ focus: e4.focus, apres: [e4b.noeud, e4b.bulle, e4b.zone] }));
  await clic(e4.noeud);
  const o2 = await salle();
  const e5 = await lire();
  // Mutant — le curseur enfoncé pour sa barre seulement : il rouvrirait les quatre.
  ok('un clic sur la gélule enfoncée referme la salle de tout le co-stream, et tout se relève',
     !o2.ouverte && o2.fermeture === 'noeud' && e5.noeud?.presse === 'false' && e5.bulle?.presse === 'false' && !e5.noeud.arret,
     JSON.stringify({ o2, presses: [e5.noeud?.presse, e5.bulle?.presse] }));

  // La souris repart et revient : restée sur la gélule après le clic, elle n'y entre pas de nouveau.
  await loin();
  await vers(e5.noeud);
  await wait(page, 400);
  const e6 = await lire();
  await clic({ x: e6.noeud ? e6.noeud.gauche + 30 : NaN, y: e6.noeud?.y });
  const o3 = await salle();
  await prete();
  const e7 = await lire();
  /* UNE ANCRE DE SÉLECTION dans la liste, comme après un clic dans un texte :
     Maj+clic aurait de quoi étendre la sélection jusqu'au curseur. Chromium
     ne le fait pas sur un bouton — c'est ce que la ligne mesure, sans garde. */
  await page.evaluate(() => {
    const t = document.querySelector('.side-nav-card[data-tse-login="solo"] [data-a-target="side-nav-card-metadata"]');
    if (t) getSelection().collapse(t, 0);
  });
  await clic(e7.noeud, true);
  const o4 = await salle();
  await prete();
  const e8 = await lire();
  await clic(e8.noeud, true);
  const o5 = await salle();
  await page.evaluate(() => getSelection().removeAllRanges());
  await loin();
  /* Mutants — Maj+clic ignoré (il refermerait la salle des quatre) ; le
     second Maj+clic qui rouvre. Le symbole de la pilule dit sa salle : ■ sur
     « Les 4 suivis », ouverte. */
  ok('« Les 4 suivis » ouvre la barre ; Maj+clic passe à tout le co-stream, un second Maj+clic referme — sans rien sélectionner',
     o3.ouverte && o3.chaines === 'aube,brume,cime,dune' && e7.noeud?.presse === 'true' && e7.bulle?.presse === 'false' && e7.noeud.arret
     && o4.ouverte && o4.chaines === 'aube,brume,cime,dune,ecume,flot' && e8.bulle?.presse === 'true'
     && e8.selection === '' && !o5.ouverte && o5.fermeture === 'noeud',
     JSON.stringify({ o3, o4, o5, sel: e8.selection }));

  // ── Au clavier ────────────────────────────────────────────────────────────
  /* Le curseur atteint À LA TABULATION — c'est ce qui le rend
     :focus-visible —, quarante pas au plus depuis le début de la page. LA
     SOURIS LOIN : restée dessus, son survol l'étirerait à la place du focus.
     CELUI DE LA BARRE, celui qui a une bulle. */
  await loin();
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  let pas = 0;
  while (pas < 40 && !(await page.evaluate(() => document.activeElement?.classList.contains('tse-noeud--choix')))) {
    await page.keyboard.press('Tab');
    pas += 1;
  }
  const k1 = await lire();
  await page.keyboard.press('Tab');
  await wait(page, 250);
  const k2 = await lire();
  await page.keyboard.press('Enter');
  await wait(page, 300);
  const o6 = await salle();
  const k3 = await lire();
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 200);
  /* Pas de délai au clavier : la tabulation dit l'intention. ET ENTRÉE NE
     REPLIE RIEN : la bulle qui a le focus reste visible, soudée. Mutants — la
     bulle hors de la tabulation ; son focus qui ne la soude pas ; le focus
     laissé sur une bulle repliée, invisible. */
  ok('au clavier : le curseur s\'étire au focus, la tabulation passe à la bulle — soudée, « Tous les 6 » —, Entrée ouvre les six et ne replie rien',
     /(^| )tse-noeud( |$)/.test(k1.focus || '') && k1.noeud?.pilule && k1.bulle?.sortie && k1.bulle.tab === 0 && !k1.noeud.soudee
     && /tse-noeud__bulle/.test(k2.focus || '') && k2.noeud?.soudee && k2.noeud.b?.texte === 'Tous les 6'
     && o6.ouverte && o6.chaines === 'aube,brume,cime,dune,ecume,flot'
     && /tse-noeud__bulle/.test(k3.focus || '') && k3.noeud?.pilule && k3.noeud.soudee && k3.bulle?.sortie,
     JSON.stringify({ pas, k1: [k1.focus, k1.noeud, k1.bulle], k2: [k2.focus, k2.noeud], o6, k3: [k3.focus, k3.noeud, k3.bulle] }));

  // ── Le curseur de la carte seule ──────────────────────────────────────────
  await page.evaluate(() => document.activeElement?.blur());
  const e9 = await lire();
  await vers(seuleDe(e9, 'hale'));
  await wait(page, 900);
  const e10 = await lire();
  const h10 = seuleDe(e10, 'hale');
  /* Mutants — la pilule jamais étirée ; le curseur dans la carte (son survol
     ouvrirait l'aperçu) ; l'infobulle du navigateur sur la carte. */
  ok('survolé, le curseur de « hale » s\'étire et dit « Regarder les 6 » ; l\'aperçu reste fermé, pas d\'infobulle',
     h10?.pilule && h10.etiquette === '1' && h10.texte === 'Regarder les 6' && h10.largeur > 40
     && gelule(seuleDe(e9, 'hale')) && !e10.apercu && h10.titre === '' && h10.encre === 'rgb(14, 14, 16)',
     JSON.stringify({ h10, avant: seuleDe(e9, 'hale'), apercu: e10.apercu }));
  // Le clic sur le TEXTE de la pilule : la zone le prend.
  await clic(h10?.surTexte);
  const o7 = await salle();
  const e11 = await lire();
  await vers(seuleDe(e11, 'hale'));
  await prete();
  const e11b = await lire();
  // Une touche de la salle — la première tuile prend le son —, comme on règle une salle.
  await page.keyboard.press('1');
  await wait(page, 300);
  const e11c = await lire();
  const s11 = seuleDe(e11b, 'hale'), s11c = seuleDe(e11c, 'hale');
  /* SIGNALÉ, CAPTURE À L'APPUI (4.24.0.29) : « "Regarder les 2" reste quand
     on est dans ce salon […] ça cache une partie de la carte ». Le bouton
     gardait le focus après le clic, et la première touche de la salle le
     rendait :focus-visible. Depuis la 4.24.0.34, la pilule rentre au clic,
     et la souris restée là ne la rouvre pas. Mutants — le focus laissé ; la
     pilule rouverte sous la souris restée. */
  ok('dans la salle du curseur de « hale » : replié, ■ une fois prête, même survolé ; ni focus ni :focus-visible après une touche',
     o7.ouverte && o7.chaines === 'hale,iris,kaki,lilas,mauve,nacre'
     && s11?.presse === 'true' && !s11.pilule && s11.etiquette === '0' && s11.arret
     && !seuleDe(e11, 'hale')?.focus && !s11c?.focus && !s11c?.focusVisible && !s11c?.pilule,
     JSON.stringify({ o7, survol: s11, apresTouche: s11c, focus: e11c.focus }));
  await clic(seuleDe(e11c, 'hale'));
  const o8 = await salle();
  const e12 = await lire();
  /* Mutants — le clic qui suit le lien de la carte ; l'interrupteur absent
     (la clé d'une carte seule est la carte : comparée aux chaînes de la
     salle, elle ne la reconnaîtrait jamais). */
  ok('un clic sur le curseur de « hale » l\'ouvre avec cinq de sa session ; enfoncé, un second clic referme',
     o7.ouverte && o7.chaines === 'hale,iris,kaki,lilas,mauve,nacre' && o7.chemin === '/directory'
     && seuleDe(e11, 'hale')?.presse === 'true' && e11.noeud?.presse === 'false'
     && !o8.ouverte && o8.fermeture === 'noeud' && seuleDe(e12, 'hale')?.presse === 'false'
     && !seuleDe(e12, 'hale')?.arret,
     JSON.stringify({ o7, o8, presse: [seuleDe(e11, 'hale')?.presse, seuleDe(e12, 'hale')?.presse] }));
  await loin();

  // ── Rien qui boucle ───────────────────────────────────────────────────────
  const calme = await page.evaluate(async () => {
    const lireB = () => window.tse.panneau.rapport().page.balayages.total;
    const t0 = Date.now();
    let dernier = lireB(), depuis = Date.now();
    while (Date.now() - t0 < 10_000 && Date.now() - depuis < 1_500) {
      await new Promise((r) => setTimeout(r, 100));
      const n = lireB();
      if (n !== dernier) { dernier = n; depuis = Date.now(); }
    }
    return { atteint: Date.now() - depuis >= 1_500, apresMs: Date.now() - t0 };
  });
  const b0 = await page.evaluate(() => window.tse.panneau.rapport().page.balayages.total);
  await wait(page, 2500);
  const b1 = await page.evaluate(() => window.tse.panneau.rapport().page.balayages.total);
  /* Mutants — la bulle et la zone replacées après leur curseur, les visages
     ou le texte de la pilule réécrits, à chaque balayage : chaque fois un
     enfant qui change. */
  ok('posés, la bulle, ses visages et les curseurs des cartes seules n\'entretiennent aucun balayage',
     calme.atteint && b1 - b0 <= 1, JSON.stringify({ calme, balayages: b1 - b0 }));

  // ── Un tri détache « dune » ───────────────────────────────────────────────
  await page.evaluate(() => document.querySelector('#tse-sort-row [data-tse-sort-mode="uptime"]')?.click());
  await attendre(page, () => [...document.querySelectorAll('#tse-noeuds .tse-noeud')]
    .some((n) => n.dataset.tseNoeud === 'cime brume aube')
    && document.querySelectorAll('#tse-noeuds .tse-noeud').length === 4, 6000);
  await wait(page, 300);
  const t1 = await lire();
  const ordre2 = await ordreCalque();
  await vers(t1.noeud);
  await wait(page, 400);
  const t2 = await lire();
  await loin();
  const d1 = seuleDe(t1, 'dune');
  /* LES SUIVIS D'ABORD : « dune », suivie, passe avant « ecume » et « flot »
     dans tout le co-stream, bien que la session la nomme en dernier — son
     visage en tête de la bulle ; et son curseur ouvre ses trois suivies avant
     les deux autres. DÉTACHÉE, ELLE GARDE SA CLÉ ET SA COULEUR — celles de son
     groupe —, et sa barre, d'une carte, porte son curseur au milieu.
     Mutants — l'ordre de la session seul ; le curseur qui oublie les suivies
     détachées ; le curseur de la carte détachée posé ailleurs que sur sa
     barre. */
  ok('un tri détache « dune » : la barre en compte trois, « dune » d\'abord dans tout le co-stream — et dans la bulle ; « dune » a son curseur au milieu de sa barre, ses suivies en tête',
     t1.noeud?.tous === 'cime brume aube dune ecume flot' && t2.noeud?.a?.texte === 'Les 3 suivis'
     && t2.noeud?.b?.texte === 'Tous les 6' && t2.bulle?.visages.join() === 'dune,ecume,flot'
     && d1?.membres.join() === 'dune,aube,brume,cime,ecume,flot' && Math.abs(d1.milieu) <= 1 && Math.abs(d1.gauche) <= 0.5
     && gelule(d1) && d1.dessus && d1.fond === t1.cartes.aube.couleur
     && t1.cartes.dune.cle === 'gs:9411' && !t1.cartes.dune.jointe && !t1.cartes.dune.vue,
     JSON.stringify({ noeud: t1.noeud, pilule: [t2.noeud?.a, t2.noeud?.b, t2.bulle?.visages], dune: d1, cartes: vus(t1) }));
  /* LE TRI RÉORDONNE LES CARTES, ET LES CURSEURS AVEC ELLES : « vif » (trois
     minutes), « dune » (vingt), la barre, « hale » (deux heures). Un curseur
     restait où il était né — la tabulation aurait suivi l'ordre d'avant.
     Mutant — les curseurs laissés dans l'ordre où ils sont nés. */
  ok('après le tri, les curseurs suivent le nouvel ordre de la liste — la tabulation aussi',
     ordre2.join() === 'vif,zone,dune,zone,cime,bulle,zone,hale,zone', ordre2.join());

  // ── Le réglage, et celui qui n'est plus ───────────────────────────────────
  const poser = (id, v) => page.evaluate(([i, x]) => window.tse.options.poser(i, x), [id, v]);
  await poser('salle', false);
  await wait(page, 300);
  const r1 = await lire();
  // Un clic qui atteindrait quand même la bulle masquée n'ouvre rien, et ne compte pas pour tout le co-stream.
  const masque = await page.evaluate(async () => {
    document.querySelector('#tse-noeuds .tse-noeud__bulle')?.click();
    await new Promise((r) => setTimeout(r, 300));
    return { ouverte: !!document.getElementById('tse-salle'), chemin: location.pathname };
  });
  // « collab », la pastille, n'est plus un réglage : refusé, sans rien toucher.
  const collab = await poser('collab', false);
  await wait(page, 300);
  const r2 = await lire();
  const off = await page.evaluate(() => document.documentElement.getAttribute('data-tse-off') || '');
  await poser('salle', true);
  await wait(page, 300);
  const r3 = await lire();
  const barres = (e) => Object.values(e.cartes).filter((p) => p.barre).length;
  /* Mutants — la règle de la feuille rendue au multistream (les nombres
     reviendraient, salle coupée, comme jusqu'à la 4.24.0.32) ; la barre de la
     carte seule rangée sous le réglage de la salle ; le réglage de la
     pastille gardé. */
  ok('multistream coupé : plus de curseur, les huit barres restent — celles des cartes seules comprises —, aucune pastille ne revient ; « collab » n\'est plus un réglage',
     r1.calque === 'none' && barres(r1) === 8 && r1.pastillesVues === 0
     && collab === false && !/collab/.test(off) && r2.pastillesVues === 0
     && r3.calque !== 'none' && barres(r3) === 8 && r3.pastillesVues === 0 && seuleDe(r3, 'hale')?.dessus === true
     && !masque.ouverte && masque.chemin === '/directory',
     JSON.stringify({ masque, collab, off, r1: [r1.calque, vus(r1)], r3: [r3.calque, barres(r3), seuleDe(r3, 'hale')?.dessus] }));
  const rapport = await page.evaluate(() => {
    const r = window.tse.panneau.rapport();
    return { lignes: r.lignes, seules: r.coStream?.seules, noeuds: r.salle.noeuds };
  });
  /* Le rapport : les pastilles posées (huit, l'élément reste), aucune qui se
     voie ; les barres des cartes seules de la section suivie — « hale »,
     « kilo », « solo », « vif » ; « dune », détachée, est d'un groupe. */
  ok('le rapport compte les pastilles posées, aucune qui se voie, et les barres des cartes seules',
     rapport.lignes.pastilles === 8 && rapport.lignes.pastillesVues === 0 && rapport.seules === 4,
     JSON.stringify({ lignes: rapport.lignes, seules: rapport.seules }));
  const bilan = rapport.noeuds;
  const visagesDemandes = await page.evaluate(() => window.__calls.filter((c) => c.op === 'TseVisages').map((c) => c.ops));

  // ── La barre réduite ──────────────────────────────────────────────────────
  await page.evaluate(() => {
    document.getElementById('root').classList.add('side-nav--collapsed');
    const d = document.createElement('div');
    document.getElementById('cards').appendChild(d);
    d.remove();
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && document.querySelectorAll('#tse-noeuds .tse-noeud.tse-noeud--reduit').length === 4, 8000);
  await wait(page, 300);
  const c1 = await lire();
  await vers(c1.noeud);
  await wait(page, 400);
  const c2 = await lire();
  await vers(seuleDe(c1, 'hale'));
  await wait(page, 300);
  const c3 = await lire();
  await loin();
  await clic(c1.noeud, true);
  const o9 = await salle();
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 200);
  /* Mutants — la pilule et la bulle montrées dans une barre large d'un
     avatar ; le curseur d'une carte seule qui ne suit pas sa barre réduite ;
     l'infobulle retirée aussi en barre réduite, où elle est seule à nommer
     les chaînes et le raccourci. */
  ok('barre réduite : ni pilule ni bulle au survol, l\'infobulle à la place — Maj+clic ouvre tout le co-stream ; les curseurs des cartes seules au milieu de leur barre',
     c1.noeud?.reduit && !c2.noeud?.pilule && !c2.bulle?.sortie && c2.zone?.active === false
     && c1.noeud?.titre.includes('Maj+clic : tout le co-stream (6)') && /cime/.test(c1.noeud?.titre)
     && c1.seules.length === 3 && c1.seules.every((p) => p.reduit && Math.abs(p.milieu) <= 1 && Math.abs(p.gauche) <= 0.5
       && gelule(p) && p.dessus && /ensemble/.test(p.titre))
     && !seuleDe(c3, 'hale')?.pilule && seuleDe(c3, 'hale')?.etiquette === '0'
     && o9.ouverte && o9.chaines === 'cime,brume,aube,dune,ecume,flot',
     JSON.stringify({ noeud: c1.noeud, survol: [c2.noeud, c2.bulle], seules: c1.seules, hale: seuleDe(c3, 'hale'), o9 }));
  await page.evaluate(() => {
    document.getElementById('root').classList.remove('side-nav--collapsed');
    const d = document.createElement('div');
    document.getElementById('cards').appendChild(d);
    d.remove();
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && !!document.querySelector('#tse-noeuds .tse-noeud:not(.tse-noeud--reduit)'), 8000);

  // ── Top Chaînes ───────────────────────────────────────────────────────────
  await page.evaluate(() => {
    const v = (login, viewers) => ({ login, viewers });
    window.__cats = [{ name: 'Valheim', viewers: 400000, streams: [
      v('solo', 50000), v('aube', 40000), v('brume', 40000), v('ecume', 40000), v('cime', 40000), v('flot', 40000),
      v('dune', 40000), v('hale', 30000), v('kilo', 3500)] }];
    window.tse.global.on();
  });
  await attendre(page, () => document.body.classList.contains('tse-global-ready')
    && document.querySelectorAll('.side-nav-card[data-tse-global="true"] .tse-collab-badge').length >= 2, 15_000);
  await wait(page, 600);
  const g1 = await page.evaluate(() => {
    const top = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')];
    const badges = top.map((c) => c.querySelector('.tse-collab-badge')).filter(Boolean);
    const de = (l) => top.find((c) => c.dataset.tseLogin === l);
    return { cartes: top.length, badges: badges.length, vus: badges.filter((b) => b.getClientRects().length).length,
             // Une barre sans clé de groupe : celle d'une carte seule.
             seules: top.filter((c) => c.classList.contains('tse-costream') && !c.dataset.tseCostreamKey).map((c) => c.dataset.tseLogin),
             kilo: !!de('kilo')?.querySelector('.tse-collab-badge') && !de('kilo').classList.contains('tse-costream'),
             hale: de('hale')?.dataset.tseCostreamKey ?? null,
             completee: top.some((c) => c.dataset.tseLogin === 'iris'),
             lignes: window.tse.panneau.rapport().lignes.pastillesVues };
  });
  await page.evaluate(() => window.tse.global.off());
  /* LE RÉPERTOIRE DU DÉCOR NE REND AUCUN CAMARADE DE « hale » : Top Chaînes
     complète sa place quand même (cf. `completer`), avec le même critère que
     le nœud — qui diffuse. Elle y est donc en barre, jamais seule. « kilo »,
     dont le camarade ne diffuse pas, y reste seule de sa session : pas de
     barre en Top Chaînes, qui place déjà tout ce qui diffuse. Mutant — la
     garde du classement retirée de la barre d'une carte seule. */
  ok('Top Chaînes : aucune pastille ne se voit, aucune barre de carte seule ; la place de « hale », complétée, fait une barre',
     g1.cartes >= 10 && g1.badges >= 2 && g1.vus === 0 && g1.seules.length === 0 && g1.kilo && g1.lignes === 0
     && g1.completee && g1.hale === 'gs:9422', JSON.stringify(g1));

  // ── Le rapport ────────────────────────────────────────────────────────────
  /* Avant la barre réduite : une barre à bulle, deux curseurs de cartes
     seules au départ, trois après le tri ; neuf clics (les visages, la
     gélule, « suivis », deux Maj+clic, Entrée sur la bulle, celui qui atteint
     la bulle masquée, et les deux sur celui de « hale ») ; trois salles de
     tout le co-stream (les visages, Maj+clic, Entrée — le second Maj+clic
     referme, la bulle masquée n'ouvre rien). Les visages : trois après le
     tri (« dune », « ecume », « flot »), tous avec leur adresse — celle de
     « dune », suivie, vient du cache de ses cartes ; les deux autres, d'UN
     lot de la requête des visages, qui n'a demandé qu'eux. Mutants — les
     curseurs des cartes seules comptés avec ceux des barres ; une salle
     refusée comptée comme ouverte ; les visages redemandés à chaque balayage,
     ou ceux qu'on suit demandés aussi. */
  ok('le rapport compte les curseurs des barres et ceux des cartes seules, les bulles, les clics, les salles sur tout le co-stream, et les visages',
     bilan?.affiches === 1 && bilan?.seules === 3 && bilan?.choix === 1 && bilan?.clics === 9 && bilan?.tous === 3
     && bilan?.visages === 3 && bilan?.avatars === 3 && bilan?.lotsVisages === 1
     && JSON.stringify(visagesDemandes) === JSON.stringify([['ecume', 'flot']])
     && !('pastilles' in (bilan || {})),
     JSON.stringify({ bilan, visagesDemandes }));
  await page.close();

  /* PAS DE COULEUR QUI CHANGE AU DÉMARRAGE (4.24.0.33). Une carte qui porte
     le « +1 » de Twitch dès son arrivée, et dont Guest Star ne répond qu'au
     bout de trois secondes : tant qu'il n'a pas répondu, elle n'a pas de
     barre — elle aurait la couleur d'une session supposée, puis celle de la
     vraie. Sa couleur, relevée toutes les 50 ms pendant huit secondes, ne
     change qu'une fois : de rien à celle de sa session. Mutant — l'attente
     retirée. */
  const p3 = await fresh();
  await p3.evaluate(() => {
    window.__retardOp = { TseGuestStar: 3000, GuestStarBatchCollaborationQuery: 3000 };
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Rust', tags: [] });
    window.__fx = { lent: c('9701', 900), lent2: c('9702', 400) };
    const G = [{ id: '9702', login: 'lent2', viewers: 400, combined: 1300 }, { id: '9701', login: 'lent', viewers: 900, combined: 1300 }];
    window.__gs = { 9701: { hostId: '9702', hostLogin: 'lent2', guests: G } };
    const carte = window.__addCard('lent', 'Rust', '1,3 k');
    const sp = document.createElement('span');
    sp.textContent = '+1';
    carte.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
    window.__couleurs = [];
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = document.querySelector('.side-nav-card[data-tse-login="lent"]');
      const v = k && k.classList.contains('tse-costream') ? k.style.getPropertyValue('--tse-costream-color') : '';
      const der = window.__couleurs[window.__couleurs.length - 1];
      if (!der || der[1] !== v) window.__couleurs.push([Date.now() - t0, v]);
      if (Date.now() - t0 > 8000) clearInterval(id);
    }, 50);
  });
  await wait(p3, 8500);
  const demarrage = await p3.evaluate(() => ({ couleurs: window.__couleurs,
    gs: window.__calls.filter((c) => c.op === 'TseGuestStar').length }));
  await p3.close();
  const teintes = demarrage.couleurs.map(([, v]) => v).filter(Boolean);
  ok('pas de couleur qui change au démarrage : sans réponse de Guest Star, pas de barre ; puis celle de sa session, une seule fois',
     demarrage.gs >= 1 && teintes.length === 1 && demarrage.couleurs[demarrage.couleurs.length - 1][1] === teintes[0]
     && demarrage.couleurs.filter(([, v]) => v).every(([t]) => t >= 2500),
     JSON.stringify(demarrage));
});

/* ═════════ LE CURSEUR DE LA PISTE (4.24.0.34) ═══════════════════════════════
   DEMANDÉ : un « ▶ » « visible mais pas omniprésent », des animations
   « quali » — l'arrivée au survol, l'ouverture, la fermeture, « à chaque fois,
   pour tous les co-streams » ; pour les deux boutons, les visages, tous, sans
   « +N » ; et l'indice d'accueil, une fois par installation. Le dossier de la
   piste C en fixe les paliers, les durées et les courbes : ce scénario les LIT
   sur les styles calculés, et mesure les délais sur la page elle-même.
   LE DÉCOR : « pic » et « pac » suivies, en barre ; « x1 » à « x4 », de leur
   session, qu'on ne suit pas et qui diffusent — « x3 » sans avatar chez
   Twitch. Puis deux co-streams qui se forment ensemble. Les constantes de
   production, et la salle prête au vrai délai : trois secondes, ses lecteurs
   étant des pages vides — sauf quand l'un d'eux dit qu'il joue. */
scenario('197. Le curseur de la piste — paliers, délais, anneau, naissance, visages, indice d\'accueil', async () => {
  const variante = [
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
  ];
  const { page, ratees } = await pageVariante(variante, null, '/directory');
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
    window.__fx = { pic: c('9801', 3000, 90), pac: c('9802', 2900, 80) };
    const m = (id, login, viewers) => ({ id, login, viewers, combined: 9000 });
    const S = [m('9801', 'pic', 3000), m('9802', 'pac', 2900), m('9811', 'x1', 900), m('9812', 'x2', 800),
               m('9813', 'x3', 700), m('9814', 'x4', 600)];
    window.__gs = { 9801: { hostId: '9801', hostLogin: 'pic', guests: S }, 9802: { hostId: '9801', hostLogin: 'pic', guests: S } };
    window.__sansVisage = ['x3'];
    window.__addCard('pic', 'Rust', '9 k');
    window.__addCard('pac', 'Rust', '9 k');
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && !!document.querySelector('#tse-noeuds .tse-noeud--choix'), 15_000);
  await wait(page, 800);

  const lire = () => page.evaluate(() => {
    const n = document.querySelector('#tse-noeuds .tse-noeud--choix');
    if (!n) return null;
    const cs = getComputedStyle(n);
    const g = getComputedStyle(n.querySelector('.tse-noeud__symbole'));
    const b = n.nextElementSibling;
    const z = b.nextElementSibling;
    const r = n.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const an = getComputedStyle(n.querySelector('.tse-noeud__anneau'));
    const carte = document.querySelector('.side-nav-card[data-tse-login="pic"]');
    return {
      cls: [...n.classList].filter((c) => c !== 'tse-noeud').map((c) => c.replace('tse-noeud--', '')).sort().join(' '),
      forme: `${n.offsetWidth}×${n.offsetHeight} ${cs.borderTopLeftRadius}`,
      durees: cs.transitionDuration, courbes: cs.transitionTimingFunction, retards: cs.transitionDelay,
      proprietes: cs.transitionProperty,
      ombre: cs.boxShadow, fond: cs.backgroundColor, encre: cs.color, bord: `${cs.borderTopWidth} ${cs.borderTopStyle}`,
      symbole: `${g.width}×${g.height}`, decoupe: g.clipPath, symboleForce: g.forcedColorAdjust,
      pilule: cs.getPropertyValue('--tse-pilule-a').trim(),
      etiquette: n.querySelector('.tse-noeud__etiquette--barre').offsetWidth,
      animation: cs.animationName,
      anneau: { opacite: an.opacity, animation: an.animationName },
      largeur: r.width, x: r.left + 4.5, y: r.top + r.height / 2, gauche: r.left,
      bulle: { sortie: b.classList.contains('tse-noeud__bulle--sortie'), transform: getComputedStyle(b).transform,
               texte: b.textContent, x: rb.left + rb.width / 2,
               visages: [...b.querySelectorAll('.tse-noeud__visage')].map((v) => {
                 const img = v.querySelector('img');
                 return { l: v.dataset.tseLogin, initiale: v.firstChild.nodeValue, src: img.getAttribute('src'),
                          vu: !img.hidden && getComputedStyle(img).display !== 'none' };
               }) },
      zone: !!z && z.classList.contains('tse-noeud__zone'),
      barre: { fond: getComputedStyle(carte, '::before').backgroundColor, ombre: getComputedStyle(carte, '::before').boxShadow },
    };
  });
  const loin = async () => { await page.mouse.move(1500, 900); await wait(page, 500); };
  // Une carte de la barre, loin de la gélule : le co-stream survolé, pas le curseur.
  const surCarte = () => page.evaluate(() => {
    const r = document.querySelector('.side-nav-card[data-tse-login="pac"]').getBoundingClientRect();
    return { x: r.left + r.width * 0.75, y: r.top + r.height * 0.75 };
  });
  /* Un relevé de la page : chaque changement de classe d'un curseur, daté.
     `__journal(nom)` arme l'écoute ; on relit `__evts`. */
  await page.evaluate(() => {
    window.__journal = () => {
      window.__evts = [];
      const t0 = performance.now();
      if (window.__mo) window.__mo.disconnect();
      window.__mo = new MutationObserver((ms) => {
        for (const m of ms) {
          const n = m.target;
          if (m.type !== 'attributes' || !n.classList || !n.classList.contains('tse-noeud')) continue;
          const avant = new Set((m.oldValue || '').split(/\s+/));
          for (const c of n.classList) if (!avant.has(c)) window.__evts.push({ t: Math.round(performance.now() - t0), c, on: true,
            durees: getComputedStyle(n).transitionDuration, courbes: getComputedStyle(n).transitionTimingFunction,
            retards: getComputedStyle(n).transitionDelay, d: n.style.getPropertyValue('--tse-d'),
            y: n.getBoundingClientRect().top, cle: n.dataset.tseNoeud, animation: getComputedStyle(n).animationName });
          for (const c of avant) if (c && !n.classList.contains(c)) window.__evts.push({ t: Math.round(performance.now() - t0), c, on: false, cle: n.dataset.tseNoeud });
        }
      });
      window.__mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
      return t0;
    };
  });
  const journal = () => page.evaluate(() => window.__evts);

  // ── Les trois paliers ─────────────────────────────────────────────────────
  const a0 = await lire();
  const c1 = await surCarte();
  await page.mouse.move(c1.x, c1.y);
  await wait(page, 450);
  const a1 = await lire();
  /* AU REPOS, la gélule : neuf sur dix-huit, le symbole de cinq sur six, pas
     de lueur ; CE QUI SE REPLIE, en accélérant. L'ÉVEIL quand le pointeur
     entre dans le co-stream — une de ses cartes, pas le curseur : treize sur
     vingt-deux, la lueur de la barre ; CE QUI S'OUVRE, en décélérant.
     Mutants — l'éveil au seul survol du curseur ; les durées de l'ouverture
     prises pour le repli. */
  const ACCEL = 'cubic-bezier(0.55, 0, 1, 0.45)', SORTIE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  ok('au repos, une gélule de 9 × 18 sans lueur ; une carte du co-stream survolée l\'éveille : 13 × 22, la lueur de la barre — durées et courbes du dossier',
     a0?.forme === '9×18 4.5px' && a0.symbole === '5px×6px' && a0.ombre === 'none' && a0.cls === 'choix'
     && a0.durees === '0.14s, 0.112s, 0.14s, 0.112s, 0.08s, 0.12s' && a0.courbes.startsWith(`${ACCEL}, ${ACCEL}, ${ACCEL}, linear`)
     && a0.decoupe === 'polygon(16% 6%, 96% 50%, 96% 50%, 16% 94%)'
     && a1?.forme === '13×22 6.5px' && a1.symbole === '6px×7px' && /9px/.test(a1.ombre) && !/rgba\(0, 0, 0, 0\)/.test(a1.ombre)
     && a1.durees === '0.16s, 0.16s, 0.16s, 0.16s, 0.08s, 0.12s' && a1.courbes.startsWith(`${SORTIE}, ${SORTIE}`)
     && a1.cls === 'choix eveil',
     JSON.stringify({ a0, a1 }));

  // ── Le délai d'intention ──────────────────────────────────────────────────
  await page.mouse.move(a1.x, a1.y);
  const delai = await page.evaluate(async () => {
    const n = document.querySelector('#tse-noeuds .tse-noeud--choix');
    const vu = (ms) => new Promise((r) => setTimeout(() => r(n.classList.contains('tse-noeud--intention')), ms));
    const tot = await vu(40);
    const tard = await vu(280);
    return { tot, tard };
  });
  await wait(page, 400);
  const a2 = await lire();
  /* TENU 150 MS, il s'étire : à 40 ms rien, à 320 ms la pilule, longue de son
     texte et de ce qui le précède (14,5 px) ; arrondie de moitié ; s'étirant
     en 200 ms. La bulle sortie, à l'échelle 1. Mutants — l'intention sans
     délai ; une pilule de longueur fixe. */
  ok('tenu 150 ms sur la gélule, il s\'étire : rien à 40 ms, la pilule à 320 ms — longue de son texte, en 200 ms ; la bulle sortie',
     delai.tot === false && delai.tard === true
     && a2?.cls === 'choix eveil intention' && Math.abs(a2.largeur - (14.5 + a2.etiquette)) < 0.05 && / 11px$/.test(a2.forme)
     && a2.pilule === `${14.5 + a2.etiquette}px` && a2.durees === '0.2s, 0.16s, 0.2s, 0.16s, 0.08s, 0.12s'
     && a2.bulle.sortie && a2.bulle.transform === 'matrix(1, 0, 0, 1, 0, -11)' && a2.zone,
     JSON.stringify({ delai, a2 }));
  /* LE BALAYAGE : un pointeur qui traverse la gélule en 50 ms ne l'étire
     pas. Mutant — le délai retiré. */
  await loin();
  await page.evaluate(() => window.__journal());
  await page.mouse.move(a1.x, a1.y);
  await wait(page, 50);
  await page.mouse.move(1500, 900);
  await wait(page, 400);
  const balayage = (await journal()).filter((e) => e.c === 'tse-noeud--intention');
  ok('un pointeur qui traverse la gélule en 50 ms ne l\'étire pas',
     balayage.length === 0, JSON.stringify(balayage));

  // ── La grâce, et le repli ─────────────────────────────────────────────────
  await page.mouse.move(a1.x, a1.y);
  await wait(page, 500);
  await page.evaluate(() => window.__journal());
  // Hors de la zone (six pixels de plus que la pilule, au-dessus et au-dessous), et retour.
  await page.mouse.move(a1.x + 40, a1.y - 26);
  await wait(page, 30);
  await page.mouse.move(a1.x + 20, a1.y);
  await wait(page, 300);
  const grace = await journal();
  const g1 = await lire();
  await page.evaluate(() => {
    window.__journal();
    const z = document.querySelector('#tse-noeuds .tse-noeud--choix ~ .tse-noeud__zone');
    window.__sortie = null;
    z.addEventListener('pointerleave', () => { window.__sortie = performance.now(); }, { once: true });
    window.__t0Journal = performance.now();
  });
  await page.mouse.move(1500, 900);
  await wait(page, 500);
  const repli = await page.evaluate(() => {
    const fin = window.__evts.find((e) => e.c === 'tse-noeud--intention' && !e.on);
    const debut = window.__evts.find((e) => e.c === 'tse-noeud--repli' && e.on);
    return { apres: fin && window.__sortie !== null ? Math.round(fin.t - (window.__sortie - window.__t0Journal)) : null,
             durees: debut?.durees, courbes: debut?.courbes, retards: debut?.retards };
  });
  /* LE POINTEUR A 80 MS POUR REVENIR : sorti trente millisecondes et revenu,
     rien ne rentre ; sorti pour de bon, la pilule rentre au bout de la grâce
     — en 140 ms, en accélérant, et cent millisecondes après la bulle (le
     dernier sorti rentre le premier). Mutants — la grâce retirée ; le repli
     aux durées de l'ouverture ; la pilule qui rentre avec la bulle. */
  ok('la grâce : sorti 30 ms et revenu, rien ne rentre ; parti, la pilule rentre au bout de 80 ms — en 140 ms, en accélérant, après la bulle',
     !grace.some((e) => e.c === 'tse-noeud--repli' || (e.c === 'tse-noeud--intention' && !e.on)) && /intention/.test(g1?.cls || '')
     && repli.apres !== null && repli.apres >= 70 && repli.apres <= 200
     && repli.durees === '0.14s, 0.112s, 0.14s, 0.112s, 0.08s, 0.12s' && (repli.courbes || '').startsWith(`${ACCEL}, ${ACCEL}, ${ACCEL}, linear`)
     && repli.retards === '0.1s, 0.1s, 0.1s, 0s, 0s, 0s',
     JSON.stringify({ grace, repli }));

  // ── Les visages ───────────────────────────────────────────────────────────
  /* TOUS LES VISAGES, PAS DE « +N » (demandé) : les quatre qu'on ne suit pas,
     dans l'ordre de la session — et dans la bulle rien d'autre que « + » et
     leurs initiales. Les avatars de Twitch, chargés ; « x3 », qui n'en a pas,
     garde son initiale. UNE requête, qui n'a demandé qu'eux ; et pas dans
     Guest Star, dont les barres dépendent. Mutants — deux visages et un
     « +2 » ; l'initiale cachée sous une image vide ; la requête refaite à
     chaque balayage ; le champ ajouté à Guest Star. */
  const vis = a2?.bulle.visages || [];
  const lots = await page.evaluate(() => window.__calls.filter((c) => c.op === 'TseVisages').map((c) => c.ops));
  const gsSource = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const gsOp = gsSource.slice(gsSource.indexOf('const buildGuestStarOp'), gsSource.indexOf('const flushGuestStar'));
  ok('tous les visages, sans « +N » : les quatre qu\'on ne suit pas, leurs avatars — « x3 » son initiale —, d\'une requête à part qui n\'a demandé qu\'eux',
     vis.map((v) => v.l).join() === 'x1,x2,x3,x4' && a2.bulle.texte === '+XXXX'
     && vis.every((v) => v.initiale === 'X')
     && ['x1', 'x2', 'x4'].every((l) => vis.find((v) => v.l === l)?.vu && /static-cdn\.jtvnw\.net/.test(vis.find((v) => v.l === l)?.src || ''))
     && vis.find((v) => v.l === 'x3')?.vu === false && vis.find((v) => v.l === 'x3')?.src === null
     && JSON.stringify(lots) === JSON.stringify([['x1', 'x2', 'x3', 'x4']])
     && gsOp.length > 0 && !/profileImageURL/.test(gsOp),
     JSON.stringify({ vis, texte: a2?.bulle.texte, lots }));

  // ── L'ouverture : l'anneau, puis ■ et le rebond ───────────────────────────
  await page.mouse.move(a1.x, a1.y);
  await wait(page, 500);
  await page.evaluate(() => window.__journal());
  await page.mouse.click(a1.x + 25, a1.y);
  await wait(page, 250);
  const o1 = await lire();
  await wait(page, 3300);
  const o2 = await lire();
  const ev1 = await journal();
  const rap1 = await page.evaluate(() => window.tse.salle.rapport());
  const tCharge = ev1.find((e) => e.c === 'tse-noeud--charge' && e.on)?.t;
  const tPrete = ev1.find((e) => e.c === 'tse-noeud--charge' && !e.on)?.t;
  const tArret = ev1.find((e) => e.c === 'tse-noeud--arret' && e.on)?.t;
  const tPop = ev1.find((e) => e.c === 'tse-noeud--pop' && e.on)?.t;
  /* LA SALLE S'OUVRE : la pilule rentre, l'anneau paraît et tourne ; le ▶
     attend. PRÊTE — ici au bout des trois secondes, ses lecteurs ne disant
     rien —, l'anneau s'efface, ▶ devient ■, et un rebond la salue. Le
     rapport dit ce qui l'a rendue prête, et quand. Mutants — l'anneau absent,
     ou sans fin ; le ■ avant la salle prête ; le rebond oublié. */
  ok('l\'ouverture : l\'anneau tourne et ▶ attend ; trois secondes plus tard, la salle prête, ■ et le rebond — le rapport dit « délai »',
     o1?.cls.includes('charge') && !o1.cls.includes('arret') && !o1.cls.includes('intention') && o1.anneau.opacite === '0.9'
     && o1.anneau.animation === 'tse-tour' && o1.decoupe === 'polygon(16% 6%, 96% 50%, 96% 50%, 16% 94%)'
     && rap1.ouverte && Number.isFinite(tCharge) && Number.isFinite(tPrete) && tPrete - tCharge >= 2800 && tPrete - tCharge <= 3400
     && Number.isFinite(tArret) && Math.abs(tArret - tPrete) <= 50 && Number.isFinite(tPop) && Math.abs(tPop - tPrete) <= 50
     && o2?.cls.includes('arret') && o2.cls.includes('salle') && !o2.cls.includes('charge') && o2.anneau.opacite === '0'
     && /^délai · (2[89]\d\d|3[0-3]\d\d) ms$/.test(rap1.prete || ''),
     JSON.stringify({ o1: o1 && [o1.cls, o1.anneau], o2: o2 && [o2.cls, o2.anneau], tCharge, tPrete, tArret, tPop, prete: rap1.prete }));
  await page.keyboard.press('Escape');
  await loin();
  const o3 = await lire();
  // Mutant — la fermeture qui laisse le ■ ou le filet d'encre.
  ok('la fermeture, par Échap : ■ redevient ▶, le filet s\'éteint, la gélule se rendort',
     o3?.cls === 'choix' && o3.forme === '9×18 4.5px', JSON.stringify(o3));
  /* UN CLIC SUR LA GÉLULE AVANT QU'ELLE S'ÉTIRE, la souris restée dessus :
     elle n'y entre pas de nouveau, et un mouvement suffit à la rouvrir — le
     délai se réarme. Mutant — le délai armé à l'entrée seulement : la pilule
     ne reviendrait qu'en sortant. */
  await page.mouse.move(a1.x, a1.y);
  await page.mouse.click(a1.x, a1.y);
  await wait(page, 300);
  const r0 = await page.evaluate(() => window.tse.salle.rapport().ouverte);
  await page.keyboard.press('Escape');
  await wait(page, 300);
  const r1 = await lire();
  await page.mouse.move(a1.x, a1.y + 2);
  await wait(page, 400);
  const r2 = await lire();
  await loin();
  ok('un clic sur la gélule avant qu\'elle s\'étire ouvre la salle ; la souris restée dessus, un mouvement rouvre la pilule',
     r0 === true && !/intention/.test(r1?.cls || '') && /intention/.test(r2?.cls || ''),
     JSON.stringify({ r0, r1: r1?.cls, r2: r2?.cls }));

  // ── L'annulation, et la salle prête quand un lecteur joue ─────────────────
  await page.mouse.move(a1.x, a1.y);
  await wait(page, 500);
  await page.mouse.click(a1.x + 25, a1.y);
  await wait(page, 300);
  await page.mouse.click(a1.x + 25, a1.y);
  await wait(page, 300);
  const an1 = await lire();
  const anR = await page.evaluate(() => window.tse.salle.rapport());
  await loin();
  /* UN CLIC PENDANT QUE LA SALLE S'OUVRE L'ANNULE : elle se referme,
     l'anneau s'efface, le ▶ reste. Mutant — le second clic ignoré pendant
     le chargement. */
  ok('un clic pendant l\'anneau annule : la salle se referme, ▶ reste',
     !anR.ouverte && anR.fermeture === 'noeud' && !an1?.cls.includes('charge') && !an1?.cls.includes('arret'),
     JSON.stringify({ an1: an1?.cls, ferme: anR.fermeture }));
  await page.mouse.move(a1.x, a1.y);
  await wait(page, 500);
  await page.evaluate(() => window.__journal());
  await page.mouse.click(a1.x + 25, a1.y);
  await wait(page, 400);
  const lecteur = page.frames().find((f) => /player\.twitch\.tv/.test(f.url()) && /channel=pic/.test(f.url()));
  if (lecteur) await lecteur.evaluate(() => parent.postMessage({ tse: 'tse:salle-etat', etat: { lecture: true } }, '*'));
  await wait(page, 300);
  const lu = await lire();
  const ev2 = await journal();
  const rap2 = await page.evaluate(() => window.tse.salle.rapport());
  await page.keyboard.press('Escape');
  await loin();
  /* LA PREMIÈRE TUILE QUI JOUE REND LA SALLE PRÊTE, sans attendre le
     délai : le pont le dit. Mutant — l'anneau qui attend toujours ses trois
     secondes. */
  const p0 = ev2.find((e) => e.c === 'tse-noeud--charge' && e.on)?.t, p1 = ev2.find((e) => e.c === 'tse-noeud--charge' && !e.on)?.t;
  ok('une tuile qui joue rend la salle prête aussitôt : l\'anneau s\'arrête, ■ — le rapport dit « lecture »',
     !!lecteur && lu?.cls.includes('arret') && !lu.cls.includes('charge') && Number.isFinite(p0) && Number.isFinite(p1) && p1 - p0 < 1500
     && /^lecture · \d+ ms$/.test(rap2.prete || ''),
     JSON.stringify({ lecteur: !!lecteur, lu: lu?.cls, p0, p1, prete: rap2.prete }));

  // ── La naissance ──────────────────────────────────────────────────────────
  await page.evaluate(() => window.__journal());
  await page.evaluate(() => {
    // Des débuts distincts : le tri par durée, plus bas, ne mêle pas deux barres.
    const c = (id, v, min) => ({ id, createdAt: new Date(Date.now() - min * 60_000).toISOString(), viewers: v, game: 'Rust', tags: [] });
    Object.assign(window.__fx, { na1: c('9821', 20000, 70), na2: c('9822', 19000, 69), mo1: c('9831', 1500, 30), mo2: c('9832', 1400, 29) });
    const A = [{ id: '9821', login: 'na1', viewers: 20000, combined: 39000 }, { id: '9822', login: 'na2', viewers: 19000, combined: 39000 }];
    const B = [{ id: '9831', login: 'mo1', viewers: 1500, combined: 2900 }, { id: '9832', login: 'mo2', viewers: 1400, combined: 2900 }];
    for (const g of A) window.__gs[g.id] = { hostId: '9821', hostLogin: 'na1', guests: A };
    for (const g of B) window.__gs[g.id] = { hostId: '9831', hostLogin: 'mo1', guests: B };
    for (const [l, v] of [['na1', '39 k'], ['na2', '39 k'], ['mo1', '2,9 k'], ['mo2', '2,9 k']]) window.__addCard(l, 'Rust', v);
  });
  await attendre(page, () => document.querySelectorAll('#tse-noeuds .tse-noeud').length === 3, 15_000);
  await wait(page, 800);
  const nes = (await journal()).filter((e) => e.c === 'tse-noeud--naissance');
  const nees = nes.filter((e) => e.on).sort((a, b) => a.y - b.y);
  const finies = nes.filter((e) => !e.on);
  /* DEUX CO-STREAMS QUI SE FORMENT ENSEMBLE : leurs gélules naissent depuis
     le trait, de haut en bas, quarante millisecondes d'écart — puis la classe
     s'en va. Mutants — la naissance oubliée ; sans cascade ; la classe laissée
     (l'animation rejouerait au moindre style recalculé). */
  ok('deux co-streams qui se forment ensemble : leurs gélules naissent depuis le trait, de haut en bas, 40 ms d\'écart',
     nees.length === 2 && nees.map((e) => e.d).join() === '0ms,40ms' && nees.every((e) => e.animation === 'tse-noeud-naissance')
     && finies.length === 2,
     JSON.stringify(nes));
  /* UN TRI QUI RÉORDONNE DES BARRES INCHANGÉES : par durée, « mo » (une
     demi-heure) puis « na » passent devant « pic » et « pac » — les mêmes
     barres, les mêmes membres, un autre ordre. Les curseurs suivent, la
     tabulation aussi, sans qu'aucun ne naisse ni ne parte. Mutant — le
     rangement refait seulement quand le nombre de curseurs change. */
  const ordres = () => page.evaluate(() => {
    const ns = [...document.getElementById('tse-noeuds').children].filter((c) => c.classList.contains('tse-noeud'));
    const cle = (n) => n.dataset.tseNoeud.split(' ').sort().join('+');
    return { dom: ns.map(cle).join(), ecran: [...ns].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(cle).join() };
  });
  const avantTri = await ordres();
  await page.evaluate(() => document.querySelector('#tse-sort-row [data-tse-sort-mode="uptime"]')?.click());
  await wait(page, 1500);
  const apresTri = await ordres();
  ok('un tri qui réordonne des barres inchangées : les curseurs suivent l\'ordre de l\'écran — la tabulation aussi',
     avantTri.dom === avantTri.ecran && apresTri.dom === apresTri.ecran && apresTri.ecran !== avantTri.ecran
     && apresTri.dom.split(',').sort().join() === avantTri.dom.split(',').sort().join() && apresTri.dom.split(',').length === 3,
     JSON.stringify({ avantTri, apresTri }));

  // ── Le thème clair ────────────────────────────────────────────────────────
  const sombre = await lire();
  // Sans balayage demandé : le thème de Twitch bascule, rien d'autre.
  await page.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'light'));
  await wait(page, 400);
  const c2 = await surCarte();
  await page.mouse.move(c2.x, c2.y);
  await wait(page, 450);
  const clair = await lire();
  await page.evaluate(() => document.documentElement.setAttribute('data-a-theme', 'dark'));
  await wait(page, 300);
  await page.evaluate(() => window.tse.rescan());
  await loin();
  /* EN CLAIR, LE TON APPROFONDI (3:1 contre le fond, au moins) et pas de
     lueur — sur la barre comme sur la gélule ; l'encre reste noire. La
     palette les donne par paire (cf. le 29). Le thème bascule SANS balayage :
     la gélule relit la couleur peinte d'elle-même. Mutants — le ton clair
     oublié ; la lueur gardée ; la gélule restée à la couleur sombre jusqu'au
     balayage suivant. */
  const PAIRES = { 'rgb(245, 197, 24)': 'rgb(167, 133, 7)', 'rgb(126, 224, 129)': 'rgb(38, 159, 42)',
                   'rgb(38, 212, 200)': 'rgb(28, 154, 145)', 'rgb(77, 140, 255)': 'rgb(67, 133, 255)',
                   'rgb(199, 125, 255)': 'rgb(185, 93, 255)', 'rgb(255, 122, 138)': 'rgb(255, 62, 85)' };
  ok('en thème clair, la barre et sa gélule prennent le ton approfondi, sans lueur ; l\'encre reste noire',
     !!PAIRES[sombre?.barre.fond] && clair?.barre.fond === PAIRES[sombre.barre.fond] && clair.barre.ombre === 'none'
     && clair.fond === clair.barre.fond && clair.encre === 'rgb(14, 14, 16)' && /eveil/.test(clair.cls)
     && (clair.ombre === 'none' || /^rgba\(0, 0, 0, 0\)/.test(clair.ombre)),
     JSON.stringify({ sombre: sombre?.barre, clair: clair && [clair.barre, clair.fond, clair.ombre, clair.encre] }));

  // ── Le mouvement réduit, le contraste forcé ───────────────────────────────
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await wait(page, 200);
  const reduit = await lire();
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
  await wait(page, 200);
  const force = await lire();
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' });
  /* MOUVEMENT RÉDUIT : des fondus seulement — ni étirement, ni échelle, ni
     anneau tournant. CONTRASTE FORCÉ : le système retire les fonds ; un
     contour, et le symbole à la couleur du texte des boutons. Mutants — la
     règle du mouvement réduit oubliée ; la bulle qui garde son échelle ; le
     contour oublié. */
  ok('mouvement réduit : des fondus seulement, la bulle sans échelle ; contraste forcé : un contour, le symbole à la couleur système',
     reduit?.proprietes === 'opacity' && reduit.bulle.transform === 'matrix(1, 0, 0, 1, 0, -11)'
     && force?.bord === '1px solid' && force.symboleForce === 'none',
     JSON.stringify({ reduit: reduit && [reduit.proprietes, reduit.bulle.transform], force: force && [force.bord, force.symboleForce] }));
  await page.close();

  // ── L'indice d'accueil ────────────────────────────────────────────────────
  /* UNE INSTALLATION NEUVE : la clé retirée avant qu'aucune carte n'arrive
     — le produit la lit au moment de jouer. Le rechargement, plus bas, la
     laisse : il retrouve ce que l'indice a écrit. */
  const { page: p2 } = await pageVariante(variante, null, '/directory');
  await p2.evaluate(() => localStorage.removeItem('tse:indice'));
  await p2.setViewportSize({ width: 1920, height: 1080 });
  await p2.addStyleTag({ content: '#side-nav { width: 240px; overflow-x: hidden; } #tse-bulle { display: none !important; }' });
  const decorIndice = () => p2.evaluate(() => {
    window.__evts = [];
    const t0 = performance.now();
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'childList') {
          for (const x of m.addedNodes) if (x.classList?.contains('tse-noeud')) window.__evts.push({ t: performance.now() - t0, c: 'ne' });
          continue;
        }
        const n = m.target;
        if (!n.classList?.contains('tse-noeud')) continue;
        const avant = new Set((m.oldValue || '').split(/\s+/));
        for (const c of ['tse-noeud--eveil', 'tse-noeud--intention']) {
          if (n.classList.contains(c) !== avant.has(c)) window.__evts.push({ t: performance.now() - t0, c, on: n.classList.contains(c) });
        }
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { qa: { id: '9851', createdAt: h, viewers: 900, game: 'Rust', tags: [] },
                    qb: { id: '9852', createdAt: h, viewers: 800, game: 'Rust', tags: [] } };
    const Q = [{ id: '9851', login: 'qa', viewers: 900, combined: 1700 }, { id: '9852', login: 'qb', viewers: 800, combined: 1700 }];
    window.__gs = { 9851: { hostId: '9851', hostLogin: 'qa', guests: Q }, 9852: { hostId: '9851', hostLogin: 'qa', guests: Q } };
    window.__addCard('qa', 'Rust', '1,7 k');
    window.__addCard('qb', 'Rust', '1,7 k');
  });
  await decorIndice();
  await attendre(p2, () => !!document.querySelector('#tse-noeuds .tse-noeud'), 15_000);
  await wait(p2, 4500);
  const i1 = await p2.evaluate(() => ({ evts: window.__evts, cle: localStorage.getItem('tse:indice'),
                                        rapport: window.tse.panneau.rapport().salle.noeuds.indice }));
  await p2.reload();
  await decorIndice();
  await attendre(p2, () => !!document.querySelector('#tse-noeuds .tse-noeud'), 15_000);
  await wait(p2, 4000);
  const i2 = await p2.evaluate(() => ({ evts: window.__evts, cle: localStorage.getItem('tse:indice'),
                                        rapport: window.tse.panneau.rapport().salle.noeuds.indice }));
  await p2.close();
  const ne = i1.evts.find((e) => e.c === 'ne')?.t;
  const ev = i1.evts.find((e) => e.c === 'tse-noeud--eveil' && e.on)?.t;
  const io = i1.evts.find((e) => e.c === 'tse-noeud--intention' && e.on)?.t;
  const ifin = i1.evts.find((e) => e.c === 'tse-noeud--intention' && !e.on)?.t;
  /* LA PREMIÈRE FOIS QU'UN CURSEUR PARAÎT, IL JOUE SEUL CE QUE LE SURVOL
     FERA : il s'éveille 600 ms après sa naissance, s'étire 160 ms plus tard,
     tient deux secondes et demie, se replie ; la clé l'a retenu. RECHARGÉE,
     la page ne le rejoue pas — ni étirement, ni éveil sans pointeur.
     Mutants — l'indice jamais joué ; la clé jamais écrite (il rejouerait à
     chaque page) ; une tenue sans fin. */
  const pres = (x, cible, tol) => Number.isFinite(x) && Math.abs(x - cible) <= tol;
  ok('l\'indice d\'accueil, une fois par installation : éveil à 600 ms, la pilule 2,4 s, puis repli ; rechargée, la page ne le rejoue pas',
     Number.isFinite(ne) && pres(ev - ne, 600, 200) && pres(io - ne, 760, 200) && pres(ifin - io, 2400, 250)
     && i1.cle === 'vu' && i1.rapport === 'joué'
     && !i2.evts.some((e) => e.c === 'tse-noeud--intention' || e.c === 'tse-noeud--eveil') && i2.cle === 'vu' && i2.rapport === 'vu',
     JSON.stringify({ i1, i2: [i2.evts, i2.cle, i2.rapport] }));
});
