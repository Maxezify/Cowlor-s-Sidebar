// L'aperçu au survol : la vignette, le lecteur, l'anti-pub, les badges.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, RACINE, SUPPORT } from '../support/banc.mjs';
import { fresh, freshTwitch, hoverCard, unhoverCard, hoverLogin, apercuDe } from '../support/pages.mjs';

// ═════════════ 28. Anti-pub — inerte hors iframe ═════════════
scenario('28. Anti-pub — chargé avec la sidebar, mais strictement inerte en top-level', async () => {
  const page = await fresh();
  const probe = await page.evaluate(() => ({
    // Le fichier a-t-il seulement été chargé ? Sans ça, tout le reste du
    // scénario passerait pour de mauvaises raisons.
    loaded:    typeof TSE_ADBLOCK_ENABLED !== 'undefined' && TSE_ADBLOCK_ENABLED === true,
    api:       typeof window.vaft2,
    marker1:   typeof window.vaftVersion,
    marker2:   typeof window.twitchAdSolutionsVersion,
    fetchKept: window.fetch === window.__mockFetch,
    workerNative: /\[native code\]/.test(String(window.Worker))
  }));
  ok('le module est bien chargé', probe.loaded === true, JSON.stringify(probe));
  ok('aucune API console posée', probe.api === 'undefined', probe.api);
  ok('le marqueur vaftVersion n\'est pas revendiqué', probe.marker1 === 'undefined', probe.marker1);
  ok('ni twitchAdSolutionsVersion', probe.marker2 === 'undefined', probe.marker2);
  // Les deux crochets que pose le module : ni l'un ni l'autre hors iframe.
  ok('fetch n\'est pas accroché',  probe.fetchKept === true, JSON.stringify(probe));
  ok('Worker n\'est pas accroché', probe.workerNative === true, String(probe.workerNative));
  await page.close();
});

// ═════════════ 30. Aperçu — révélé à la PREMIÈRE IMAGE, pas au `load` ═════════════
scenario('30. Aperçu — l\'iframe n\'apparaît qu\'une fois une image affichée', async () => {
  // Le lecteur Twitch est remplacé par une page servie depuis la VRAIE origine
  // player.twitch.tv (interception réseau) : la garde d'hôte du pont s'applique
  // donc pour de bon, et le message franchit une frontière cross-origin réelle.
  // Les modules sont chargés par <script src>, dans l'ordre du manifeste, et
  // servis par la route de player.twitch.tv — donc à la bonne origine.
  const fakePlayer = (withVideo) => `<!doctype html><html><body>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
    <script>
      ${withVideo ? `
      // Vidéo RÉELLE : un canvas animé capturé en MediaStream. Les images sont
      // donc réellement présentées, ce qui est la seule façon de déclencher
      // requestVideoFrameCallback pour de vrai.
      // La video et son flux existent TOUT DE SUITE, et play() est appele
      // aussitot : l'evenement playing et readyState peuvent donc partir tres
      // tot. Mais le canvas n'est dessine qu'apres un delai, donc AUCUNE image
      // n'est presentee avant. C'est exactement ce qui separe << la lecture a
      // demarre >> de << il y a quelque chose a voir >>.
      const c = document.createElement('canvas');
      c.width = 32; c.height = 18;
      const ctx = c.getContext('2d');
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true;
      v.srcObject = c.captureStream(25);
      document.body.appendChild(v);
      v.play().catch(() => {});
      window.__firstDrawAt = null;
      setTimeout(() => {
        window.__firstDrawAt = performance.now();
        setInterval(() => {
          ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
          ctx.fillRect(0, 0, 32, 18);
        }, 40);
      }, 700);
      ` : '/* aucune vidéo : le signal n\'arrivera jamais */'}
    </script>
  </body></html>`;

  const loadedState = (page) => page.evaluate(() => {
    const f = document.querySelector('.tse-preview__iframe');
    return f ? (f.dataset.tseLoaded ?? null) : 'pas-d-iframe';
  });

  // ── a) cas nominal : le pont signale, le parent dévoile ──────────────────
  {
    const page = await freshTwitch(fakePlayer(true));
    await page.evaluate(() => {
      window.__fx = { alpha: { id:'1', createdAt:new Date(Date.now()-3600_000).toISOString(),
                               viewers:1000, game:'G', tags:[] } };
      window.__addCard('alpha', 'G', '1 k');
    });
    await wait(page, 2000);  // laisse le voile de chargement se lever
    await hoverCard(page, 0);

    // 300 ms : la lecture a démarré, mais le canvas n'est pas encore dessiné.
    // Si le code se contentait de `playing` ou de readyState, il dévoilerait ICI.
    await wait(page, 300);
    const early = await loadedState(page);
    ok('rien n\'est dévoilé avant qu\'une image existe', early !== 'true', String(early));

    // On ATTEND le dévoilement au lieu de l'échantillonner à date fixe. Le
    // premier dessin a lieu à 700 ms et le filet de sécurité à 1500 ms, mais
    // sous charge un « attendre 1000 ms » s'étire : le prélèvement tombait
    // avant que le message de l'iframe n'ait été traité, et l'assertion
    // constatait un non-dévoilement qui n'existait pas. L'attente est bornée —
    // si le dévoilement n'a jamais lieu, elle expire et l'assertion tombe.
    await attendre(page, () => {
      const f = document.querySelector('.tse-preview__iframe');
      return !!f && f.dataset.tseLoaded === 'true';
    }, 6000);
    const late = await loadedState(page);
    ok('dévoilée dès la première image', late === 'true', String(late));
    await page.close();
  }

  // ── b) le signal n'arrive jamais : le filet doit prendre le relais ───────
  {
    const page = await freshTwitch(fakePlayer(false));
    await page.evaluate(() => {
      window.__fx = { beta: { id:'2', createdAt:new Date(Date.now()-3600_000).toISOString(),
                              viewers:1000, game:'G', tags:[] } };
      window.__addCard('beta', 'G', '1 k');
    });
    await wait(page, 2000);
    await hoverCard(page, 0);

    await wait(page, 900);
    const before = await loadedState(page);
    ok('le filet ne se déclenche pas trop tôt', before !== 'true', String(before));

    // Le filet se déclenche à PREVIEW_REVEAL_FALLBACK_MS (1500 ms). On l'ATTEND
    // au lieu de prélever après 1400 ms de plus : sous charge, ce prélèvement
    // arrive avant que le minuteur de la page n'ait été servi. Borné — sans
    // filet, l'attente expire et l'assertion tombe.
    await attendre(page, () => {
      const f = document.querySelector('.tse-preview__iframe');
      return !!f && f.dataset.tseLoaded === 'true';
    }, 6000);
    const after = await loadedState(page);
    ok('sans signal, le filet dévoile quand même', after === 'true', String(after));
    await page.close();
  }

  // ── c) aucun écouteur postMessage ne doit s'accumuler d'un survol à l'autre
  {
    const page = await freshTwitch(fakePlayer(true));
    await page.evaluate(() => {
      const h = new Date(Date.now() - 3600_000).toISOString();
      window.__fx = {
        un:   { id:'1', createdAt:h, viewers:1000, game:'G', tags:[] },
        deux: { id:'2', createdAt:h, viewers:900,  game:'G', tags:[] },
      };
      // Compte les écouteurs 'message' posés sur window.
      window.__msgListeners = 0; window.__msgPoses = 0;
      const add = window.addEventListener.bind(window);
      const rem = window.removeEventListener.bind(window);
      window.addEventListener = (t, ...rest) => { if (t === 'message') { window.__msgListeners++; window.__msgPoses++; } return add(t, ...rest); };
      window.removeEventListener = (t, ...rest) => { if (t === 'message') window.__msgListeners--; return rem(t, ...rest); };
      window.__addCard('un',   'G', '1 k');
      window.__addCard('deux', 'G', '900');
    });
    await wait(page, 2000);
    for (let i = 0; i < 4; i++) {
      await hoverCard(page, i % 2);
      await wait(page, 400);
      await unhoverCard(page, i % 2);
    }
    await wait(page, 600);
    const [leaked, poses] = await page.evaluate(() => [window.__msgListeners, window.__msgPoses]);
    ok('aucun écouteur laissé derrière après 4 survols', poses >= 4 && leaked <= 1, `${poses} posé(s), ${leaked} restant(s)`);
    await page.close();
  }
});

// ═════════════ 31. Vignette — cache utilisable, et pas de rectangle noir ═════════════
scenario('31. Vignette — l\'URL doit être stable, et l\'attente ne doit pas être noire', async () => {
  const cdnUrls = [];
  // Ouvert AVANT la page : depuis le préchargement, les premières miniatures
  // partent sans qu'aucun survol n'ait eu lieu. La fenêtre doit les couvrir.
  const t0 = Date.now();
  /* Hors de l'accueil : depuis la 4.32.0.1, la bannière y prend la première
     suivie en direct même sans visite — alpha —, et demande ses propres
     images (1280 × 720, 320 × 180) à d'autres tranches. Ce scénario parle de
     la vignette de l'aperçu, et d'elle seule. */
  const page = await freshTwitch('<!doctype html><html><body>lecteur</body></html>', cdnUrls, '/directory');
  await page.evaluate(() => {
    window.__fx = {
      alpha: { id:'1', createdAt:new Date(Date.now()-3600_000).toISOString(), viewers:1000, game:'G', tags:[] },
      beta:  { id:'2', createdAt:new Date(Date.now()-3600_000).toISOString(), viewers:900,  game:'G', tags:[] },
    };
    window.__addCard('alpha', 'G', '1 k');
    window.__addCard('beta',  'G', '900');
  });
  await wait(page, 2000);

  // Trois survols d'alpha, entrecoupés d'un passage sur beta.
  for (const i of [0, 1, 0, 0]) {
    await hoverCard(page, i);
    await wait(page, 350);
    await unhoverCard(page, i);
    await wait(page, 150);
  }

  const alphaUrls = cdnUrls.filter(u => u.includes('live_user_alpha'));
  ok('la vignette d\'alpha a bien été demandée', alphaUrls.length >= 2, `${alphaUrls.length} demande(s)`);
  // LE point : DANS UNE MÊME TRANCHE, l'URL ne doit pas changer d'un survol à
  // l'autre — sinon le navigateur ne peut jamais rien resservir de son cache,
  // ce qui était le cas avec un horodatage à la milliseconde. Formulé par
  // tranche et non dans l'absolu : une tranche FINIT par changer, c'est même
  // sa raison d'être, et le harnais l'accélère justement pour l'observer.
  const distinct = [...new Set(alphaUrls)];
  const parTranche = new Map();
  for (const u of distinct) {
    const b = u.split('?_=')[1];
    if (!parTranche.has(b)) parTranche.set(b, []);
    parTranche.get(b).push(u);
  }
  const multiples = [...parTranche].filter(([, urls]) => urls.length > 1);
  ok('une seule URL par tranche', multiples.length === 0,
     multiples.map(([b, urls]) => `${b}: ${urls.length}`).join(' | '));
  ok('l\'URL ne change QUE d\'une tranche à l\'autre',
     distinct.length === parTranche.size, `${distinct.length} URLs / ${parTranche.size} tranche(s)`);

  // La tranche doit valoir Math.floor(now / PREVIEW_THUMB_CACHE_MS) : on vérifie
  // la FORMULE, pas seulement la stabilité — deux survols rapprochés seraient
  // stables même avec une tranche d'une seconde. La durée est relue dans la
  // source plutôt que recopiée ici, pour que le test suive si elle change.
  // Lue dans le fichier RÉELLEMENT exécuté : le harnais accélère cette
  // constante, comparer à la source ferait échouer le test sur un chiffre qui
  // n'est pas celui qui tourne.
  const declared = /PREVIEW_THUMB_CACHE_MS:\s*([\d_]+)/
    .exec(readFileSync(join(SUPPORT, 'content.test.js'), 'utf8'));
  ok('la durée de tranche est déclarée', !!declared, String(declared));
  const slice = Number(declared[1].replaceAll('_', ''));
  // Comparée à la FENÊTRE pendant laquelle les survols ont eu lieu, et non à
  // l'instant de l'assertion : le scénario dure plusieurs secondes, et à
  // l'échelle accélérée du harnais la tranche a le temps de changer entre les
  // deux. Une tolérance en dur masquerait le problème au lieu de le poser.
  const bornes = [Math.floor(t0 / slice), Math.floor(Date.now() / slice)];
  const vues = [...parTranche.keys()].map(Number);
  ok(`les tranches vues tombent dans la fenêtre des survols (${slice / 1000} s)`,
     vues.every(b => b >= bornes[0] && b <= bornes[1]),
     `${vues.join(', ')} hors de [${bornes[0]}, ${bornes[1]}]`);

  // La taille demandée au CDN doit venir des constantes CDN, pas de la largeur
  // du popup : les deux ont été découplées, et rien ne doit les recoller sans
  // qu'on s'en aperçoive — un changement de mise en page changerait alors
  // l'objet réclamé au réseau.
  const conf = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const w = /PREVIEW_THUMB_CDN_W:\s*(\d+)/.exec(conf);
  const h = /PREVIEW_THUMB_CDN_H:\s*(\d+)/.exec(conf);
  ok('les dimensions CDN sont déclarées à part', !!w && !!h, `${w && w[1]}x${h && h[1]}`);
  ok('l\'URL demandée porte bien ces dimensions',
     distinct[0].includes(`-${w[1]}x${h[1]}.jpg`), distinct[0]);

  // L'attente ne doit pas se présenter comme un rectangle noir.
  await hoverCard(page, 0);
  // La vignette apparaît EN FONDU. Prélever son opacité 300 ms après le survol
  // revenait à l'attraper en pleine transition : 0,885 relevé sous charge, pour
  // un seuil de 0,9. On attend donc la fin du fondu — bornée. Le seuil garde
  // ses dents : une vignette qui resterait invisible ne l'atteindrait jamais.
  await attendre(page, () => {
    const i = document.querySelector('.tse-preview__thumb');
    return !!i && i.dataset.tseLoaded === 'true' && Number(getComputedStyle(i).opacity) > 0.9;
  }, 5000);
  const look = await page.evaluate(() => {
    const wrap = document.querySelector('.tse-preview__thumb-wrap');
    const img = document.querySelector('.tse-preview__thumb');
    return { bg: wrap ? getComputedStyle(wrap).backgroundColor : null,
             loaded: img ? (img.dataset.tseLoaded ?? null) : null,
             opacity: img ? getComputedStyle(img).opacity : null };
  });
  ok('le fond d\'attente n\'est pas noir', look.bg !== 'rgb(0, 0, 0)', String(look.bg));
  ok('la vignette est marquée chargée', look.loaded === 'true', String(look.loaded));
  ok('…et donc visible', Number(look.opacity) > 0.9, String(look.opacity));
  await page.close();
});

// ═════════════ 32. Aperçu — l'échelle de qualité doit être plafonnée ═════════════
scenario('32. Qualité — le jeton d\'accès doit être demandé en « autoplay »', async () => {
  // Le type de lecteur porté par la requête de jeton décide de l'ÉCHELLE que
  // Twitch renvoie. On vérifie ici la réécriture de bout en bout, à travers le
  // vrai code du module, et non la seule valeur de la constante.
  const tokenBodies = [];
  const player = `<!doctype html><html><body>
    <script src="/adblock.test.js"></script>
    <script>
      // Requête de jeton telle que le lecteur de Twitch l'émet, avec le type
      // que porterait notre iframe. Le module doit la réécrire au passage.
      setTimeout(() => {
        fetch('https://gql.twitch.tv/gql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([{
            operationName: 'PlaybackAccessToken',
            variables: { isLive: true, login: 'alpha', isVod: false, vodID: '',
                         playerType: 'site', platform: 'web' }
          }])
        }).catch(() => {});
      }, 200);
    </script>
  </body></html>`;

  const page = await freshTwitch(player);
  await page.route('https://gql.twitch.tv/**', (route) => {
    try { tokenBodies.push(JSON.parse(route.request().postData() || '[]')); } catch { /* ignore */ }
    route.fulfill({ contentType: 'application/json',
                    body: JSON.stringify([{ data: { streamPlaybackAccessToken: null } }]) });
  });
  await page.evaluate(() => {
    window.__fx = { alpha: { id:'1', createdAt:new Date(Date.now()-3600_000).toISOString(),
                             viewers:1000, game:'G', tags:[] } };
    window.__addCard('alpha', 'G', '1 k');
  });
  await wait(page, 2000);
  await hoverCard(page, 0);
  await wait(page, 1500);

  const ops = tokenBodies.flat().filter(o => o?.operationName === 'PlaybackAccessToken');
  ok('la requête de jeton a bien été émise', ops.length >= 1, `${ops.length} requête(s)`);
  const types = [...new Set(ops.map(o => o?.variables?.playerType))];
  // 'site' serait la valeur d'origine : si elle survit, la réécriture n'a pas eu
  // lieu et l'échelle n'est pas plafonnée.
  ok('le type est réécrit en « autoplay »',
     types.length === 1 && types[0] === 'autoplay', JSON.stringify(types));

  // Et la constante doit rester en accord avec ce que le test vient de prouver.
  const declared = /ForceAccessTokenPlayerType:\s*'([a-z_]+)'/
    .exec(readFileSync(join(RACINE, 'adblock.js'), 'utf8'));
  ok('la constante déclare bien autoplay', declared && declared[1] === 'autoplay',
     declared ? declared[1] : 'introuvable');
  /* AU-DELÀ DE 360p, L'ÉCHELLE ENTIÈRE (4.32.0.2). Le plafond suit la qualité
     que l'URL du lecteur demande : un aperçu réglé en 720p60 — comme la
     bannière de l'accueil, qui porte ce même nom de frame — demande son
     jeton en « popout », le type d'amont. La bannière restait sinon en 360p,
     quoi qu'on lui pose : signalé, rapport à l'appui. Mutant — le plafond
     pour tous. */
  await unhoverCard(page, 0);
  await wait(page, 400);
  await page.evaluate(() => window.tse.options.poser('apercuQualite', '720p60'));
  tokenBodies.length = 0;
  await hoverCard(page, 0);
  await wait(page, 1500);
  const ops2 = tokenBodies.flat().filter(o => o?.operationName === 'PlaybackAccessToken');
  const types2 = [...new Set(ops2.map(o => o?.variables?.playerType))];
  const url2 = await page.evaluate(() => document.querySelector('iframe[name="tse-apercu"]')?.src || null);
  ok('…mais un lecteur qui demande plus que 360p (ici 720p60) a l\'échelle entière : « popout »',
     ops2.length >= 1 && types2.length === 1 && types2[0] === 'popout' && /quality=720p60/.test(url2 || ''),
     JSON.stringify({ types2, url2 }));
  await page.close();
});

// ═════════════ 33. Préchargement des miniatures ═════════════
scenario('33. Préchargement — réchauffer pendant les périodes calmes', async () => {
  const poser = (page) => page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      un:     { id:'1', createdAt:h, viewers:1000, game:'G', tags:[] },
      deux:   { id:'2', createdAt:h, viewers:900,  game:'G', tags:[] },
      trois:  { id:'3', createdAt:h, viewers:800,  game:'G', tags:[] },
      eteint: null,                       // hors direct : pas de miniature
    };
    ['un', 'deux', 'trois'].forEach(l => window.__addCard(l, 'G', '1 k'));
    window.__addCard('eteint', 'G', '0', false);
    // Carte en direct mais ABSENTE de __fx : l'API ne la connaît pas, donc le
    // cache non plus. C'est la situation des sections « Chaînes live » et
    // « Les spectateurs de… », que le scan n'interroge jamais.
    window.__addCard('recommandee', 'G', '2 k');
    // Et une carte hors ligne pour l'API SEULEMENT le temps qu'elle le
    // confirme : tant que le DOM la montre en direct, la réchauffer est le bon
    // choix — c'est l'affichage qui fait foi pour ce que l'utilisateur peut
    // survoler.
    window.__addCard('grisee', 'G', '0', false);
  });
  const logins = (urls) => urls.map(u => u.split('live_user_')[1]?.split('-')[0]);

  // ── a) le pointeur est ailleurs : la passe doit tourner ──────────────────
  {
    const cdn = [];
    const page = await freshTwitch('<!doctype html><html><body>x</body></html>', cdn);
    await poser(page);
    await wait(page, 2500);   // aucun survol, souris jamais déplacée
    const vus = new Set(logins(cdn));
    ok('les chaînes en direct sont réchauffées',
       ['un', 'deux', 'trois'].every(l => vus.has(l)), [...vus].join(', '));
    // Une chaîne hors direct n'a pas de miniature : la demander donnerait un 404.
    ok('une chaîne hors direct n\'est pas demandée', !vus.has('eteint'), [...vus].join(', '));
    // Sections hors « suivis » : la carte est en direct dans le DOM, mais
    // l'extension ne l'a jamais interrogée. Elle doit quand même être servie.
    ok('une carte live inconnue de l\'API est réchauffée', vus.has('recommandee'), [...vus].join(', '));
    ok('une carte à l\'avatar grisé est écartée', !vus.has('grisee'), [...vus].join(', '));
    await page.close();
  }

  // ── b) l'URL préchargée doit être CELLE du survol, au caractère près ─────
  //     C'est le mode de panne évident : un écart d'un caractère et la passe
  //     réchaufferait le vide, sans que rien ne le signale.
  {
    const cdn = [];
    const page = await freshTwitch('<!doctype html><html><body>x</body></html>', cdn);
    await poser(page);
    // Se caler sur un DÉBUT de tranche. Sinon, à l'échelle accélérée du
    // harnais, la tranche peut basculer entre la passe et le survol : le popup
    // demanderait alors légitimement une URL neuve, et le test conclurait à
    // tort que la passe a réchauffé autre chose.
    const slice = Number(/PREVIEW_THUMB_CACHE_MS:\s*([\d_]+)/
      .exec(readFileSync(join(SUPPORT, 'content.test.js'), 'utf8'))[1].replaceAll('_', ''));
    await wait(page, slice - (Date.now() % slice) + 60);
    await wait(page, 900);            // la passe tourne dans la tranche neuve
    // Sélection par TRANCHE, pas par index : la marge de calage suffit à ce
    // qu'un réveil ait déjà lancé la passe, et un découpage positionnel
    // laisserait ces requêtes-là hors du compte.
    const tranche = Math.floor(Date.now() / slice);
    const preloadees = cdn.filter(u => u.includes('live_user_un-') && u.endsWith('?_=' + tranche));
    ok('« un » a bien été préchargée', preloadees.length >= 1, String(preloadees.length));

    const avant = cdn.length;
    await hoverLogin(page, 'un');
    await wait(page, 400);
    const src = await page.evaluate(() =>
      document.querySelector('.tse-preview__thumb')?.src ?? null);
    ok('le popup demande une URL déjà préchargée',
       preloadees.includes(src), `${src}\n     vs ${preloadees[preloadees.length - 1]}`);
    // On ne peut PAS vérifier ici « aucune requête en plus » : sous interception
    // réseau, Playwright sert chaque requête lui-même et le cache HTTP du
    // navigateur n'est jamais consulté. Ce qui reste observable, et qui est le
    // vrai invariant : le survol ne réclame aucune URL INÉDITE. S'il en
    // réclamait une, c'est que la passe aurait réchauffé autre chose que ce
    // qu'il demande — la panne silencieuse qu'on veut exclure.
    const inedites = cdn.slice(avant).filter(u => !cdn.slice(0, avant).includes(u));
    ok('le survol ne réclame aucune URL inédite', inedites.length === 0, inedites.join(' | '));
    await page.close();
  }

  // ── c) la porte, dans les DEUX sens ─────────────────────────────────────
  {
    const cdn = [];
    const page = await freshTwitch('<!doctype html><html><body>x</body></html>', cdn);
    const box = await page.locator('#side-nav').boundingBox();
    ok('la sidebar a une géométrie', !!box, JSON.stringify(box));
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await poser(page);

    // ATTENDRE que le navigateur reconnaisse le survol. Chromium ne recalcule
    // pas :hover à la réception du mousemove mais au prochain événement : juste
    // après mouse.move, matches(':hover') répond encore false pendant plusieurs
    // centaines de millisecondes. Mesurer sans cette attente reviendrait à
    // observer une fenêtre où la porte est légitimement ouverte, et à conclure
    // qu'elle ne ferme pas.
    const reconnu = await page.waitForFunction(
      () => document.querySelector('#side-nav')?.matches(':hover') === true,
      null, { timeout: 5000 }).then(() => true, () => false);
    ok('le survol est reconnu par le navigateur', reconnu);

    // Porte FERMÉE : deux chaînes neuves, jamais préchargées, apparaissent
    // alors que le pointeur est sur la sidebar. Rien ne doit partir.
    const avant = cdn.length;
    await page.evaluate(() => {
      const h = new Date(Date.now() - 3600_000).toISOString();
      window.__fx.quatre = { id:'4', createdAt:h, viewers:700, game:'G', tags:[] };
      window.__fx.cinq   = { id:'5', createdAt:h, viewers:600, game:'G', tags:[] };
      window.__addCard('quatre', 'G', '700');
      window.__addCard('cinq',   'G', '600');
    });
    await wait(page, 1200);
    const pendant = logins(cdn.slice(avant));
    ok('rien n\'est réchauffé tant que le pointeur est sur la sidebar',
       !pendant.includes('quatre') && !pendant.includes('cinq'), pendant.join(', '));

    // Porte OUVERTE : on sort, la passe doit reprendre — et reprendre LÀ où
    // elle s'était arrêtée, donc servir précisément ces deux-là.
    await page.mouse.move(box.x + box.width + 200, box.y + 400);
    await page.waitForFunction(
      () => document.querySelector('#side-nav')?.matches(':hover') === false,
      null, { timeout: 5000 });
    await wait(page, 1500);
    const apres = logins(cdn.slice(avant));
    ok('la passe reprend dès la sortie',
       apres.includes('quatre') && apres.includes('cinq'), apres.join(', '));
    await page.close();
  }

  // ── d) changement de tranche : le registre est purgé, la passe repart ────
  {
    const cdn = [];
    const page = await freshTwitch('<!doctype html><html><body>x</body></html>', cdn);
    await poser(page);
    await wait(page, 2000);
    const tranches1 = new Set(cdn.map(u => u.split('?_=')[1]));
    await wait(page, 4000);          // la tranche du harnais dure 3 s
    const tranches2 = new Set(cdn.map(u => u.split('?_=')[1]));
    ok('la passe repart à la tranche suivante', tranches2.size > tranches1.size,
       `${tranches1.size} → ${tranches2.size} tranche(s)`);
    // Sans purge du registre, la seconde tranche n'aurait rien redemandé.
    //
    // On ATTEND que la tranche la plus récente soit complète au lieu de la
    // prélever au vol : elle vient peut-être de commencer, et n'avoir que deux
    // chaînes sur trois à cet instant ne dit rien de la purge. L'attente est
    // bornée — si la purge n'a pas lieu, elle expire et l'assertion tombe avec
    // ce qui a été vu.
    let vus = new Set();
    for (let i = 0; i < 50; i++) {
      const tr = new Set(cdn.map(u => u.split('?_=')[1]));
      const derniere = [...tr].sort().pop();
      vus = new Set(logins(cdn.filter(u => u.endsWith(derniere))));
      if (['un', 'deux', 'trois'].every(l => vus.has(l))) break;
      await wait(page, 100);
    }
    ok('toutes les chaînes sont redemandées après la purge',
       ['un', 'deux', 'trois'].every(l => vus.has(l)), [...vus].join(', '));
    await page.close();
  }
});

scenario('50. Aperçu — le badge d\'abonnement', async () => {
  const PLAYER = '<!doctype html><html><body>x</body></html>';
  const page = await freshTwitch(PLAYER, [], '/');
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      roivandre:     { id: '2', createdAt: h, viewers: 400, game: 'G', tags: [] },
      ansevaldorine: { id: '3', createdAt: h, viewers: 300, game: 'G', tags: [] },
      inconnue:      { id: '4', createdAt: h, viewers: 200, game: 'G', tags: [] },
    };
    window.__addCard('roivandre', 'G', '400');
    window.__addCard('ansevaldorine', 'G', '300');
    window.__addCard('inconnue', 'G', '200');
  });
  await attendre(page, () => !!localStorage.getItem('tse:substs'));
  await wait(page, 500);

  const badge = async (login) => {
    await hoverLogin(page, login);
    await wait(page, 500);
    const b = await page.evaluate(() => {
      const el = document.querySelector('.tse-preview__badge--sub, .tse-preview__badge--exsub');
      return { classe: el?.className ?? null, texte: el?.textContent.trim() ?? null };
    });
    b.sur = await apercuDe(page);
    await unhoverCard(page, 0);
    await wait(page, 200);
    return b;
  };

  const abo = await badge('roivandre');
  /* Et son échéance à la suite, depuis la 4.20.0 (cf. scénario 158). */
  ok('un abonnement en cours affiche sa durée',
     abo?.texte === 'Abonné • 4 MOIS • Prochain anniversaire dans 9 jours', JSON.stringify(abo));
  ok('avec la teinte « abonné »',
     (abo?.classe || '').includes('--sub'), JSON.stringify(abo));

  const ancien = await badge('ansevaldorine');
  ok('un ancien abonnement le dit, au passé',
     ancien?.texte === 'Ancien abonné • 29 MOIS', JSON.stringify(ancien));
  ok('avec sa propre teinte, désaturée',
     (ancien?.classe || '').includes('--exsub'), JSON.stringify(ancien));

  // Une chaîne dont on ne sait rien : PAS de badge. Un « Abonné » sans durée
  // n'apprendrait rien que le filet doré de la carte ne dise déjà.
  const rien = await badge('inconnue');
  ok('une chaîne sans historique n\'affiche aucun badge', rien.sur === 'inconnue' && rien.texte === null, JSON.stringify(rien));

  /* ── LA LIGNE DE TWITCH, PONCTUÉE COMME LES NÔTRES ──────────────────────
     Twitch injecte sous certaines cartes une ligne à lui — une série de
     visionnage, par exemple — que l'aperçu reprend en badge. Elle arrive avec
     son nombre collé à sa phrase : « Série de visionnage 1 ». Dans une rangée
     où tous nos badges séparent leur intitulé de leur valeur par une puce
     (« Abonné • 4 MOIS », « Subathon • JOUR 12 »), cette seule ligne se lisait
     comme un objet d'une autre espèce.

     ON NE LA RETRADUIT PAS, ET C'EST LE SUJET DE L'ASSERTION. Recomposer la
     phrase de Twitch en dix langues à partir d'une chaîne qu'on ne peut pas
     lire d'ici serait inventer dix traductions ; on se contente de détacher le
     NOMBRE FINAL, qui est un nombre partout. Les mots restent les siens. */
  await page.evaluate(() => {
    const carte = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'inconnue');
    const rangee = document.createElement('div');
    rangee.innerHTML = '<p>Série de visionnage 1</p>';
    carte.querySelector('.mainblock').appendChild(rangee);
    window.tse.rescan();
  });
  await wait(page, 600);
  /* L'aperçu est un SINGLETON : re-survoler la carte déjà survolée ne le
     rouvre pas. On relâche pour de bon avant de redemander. */
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.dataset.tseLogin === 'inconnue')
      ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
  });
  await attendre(page,
    () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  await hoverLogin(page, 'inconnue');
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  await wait(page, 300);
  const ligne = await page.evaluate(() =>
    [...document.querySelectorAll('.tse-preview__badge')]
      .map(b => b.textContent.trim()).find(t => /visionnage/.test(t)) || null);
  ok('une ligne de Twitch prend la puce des autres badges, sans être retraduite',
     ligne === 'Série de visionnage • 1', JSON.stringify(ligne));
  await page.close();
});

// ═════════ 58. Aperçu — l'interstitielle de classification est levée ═════════
scenario('58. Aperçu — l\'écran « Commencer à regarder » ne doit plus figer la vignette', async () => {
  /* Le lecteur étiqueté, reproduit d'après la capture du 02/09/2026 : un
     sur-cadre [data-a-target="content-classification-gate-overlay"] contenant
     le bouton « Commencer à regarder ». La vidéo n'existe QU'APRÈS le clic —
     c'est tout le problème qu'on corrige : sans clic, aucune image, donc aucun
     signal de première image, donc une vignette figée pour toujours.

     `cedeAuClic` sépare les deux mondes : à true le bouton fait son office ;
     à false il est là mais ne ferme rien, ce qui modélise le jour où Twitch
     changera son interstitielle sans changer le nom du bouton. Le harnais ne
     peut pas prédire ce jour-là ; il peut vérifier qu'on y dégrade proprement. */
  const lecteurEtiquete = (cedeAuClic) => `<!doctype html><html><body>
    <div data-a-target="content-classification-gate-overlay">
      <p>Le contenu de cette chaîne est destiné à certains publics</p>
      <button data-a-target="content-classification-gate-overlay-start-watching-button">
        Commencer à regarder
      </button>
      <button data-a-target="content-classification-gate-overlay-go-home-button">
        Aller sur l'accueil
      </button>
    </div>
    <script>
      /* L'écouteur est posé AVANT les modules, et l'ordre est tout sauf un
         détail : à l'inverse, le pont cliquait un bouton encore sourd, la
         modale ne se fermait pas, et le harnais accusait le produit d'un défaut
         qui n'était que le sien. Sur le vrai Twitch, React attache son
         gestionnaire en rendant l'interstitielle — donc bien avant qu'un
         script tiers ne puisse cliquer. */
      window.__clics = 0;
      const zone = document.querySelector('[data-a-target="content-classification-gate-overlay"]');
      zone.querySelector('button').addEventListener('click', () => {
        window.__clics++;
        ${cedeAuClic ? `
        zone.remove();
        // La vidéo n'arrive qu'ici : c'est l'acquittement qui la débloque.
        const c = document.createElement('canvas');
        c.width = 32; c.height = 18;
        const ctx = c.getContext('2d');
        const v = document.createElement('video');
        v.autoplay = true; v.muted = true; v.playsInline = true;
        v.srcObject = c.captureStream(25);
        document.body.appendChild(v);
        v.play().catch(() => {});
        setInterval(() => {
          ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
          ctx.fillRect(0, 0, 32, 18);
        }, 40);
        ` : '/* le bouton ne ferme rien : la modale tient bon */'}
      });
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;

  const etatIframe = (page) => page.evaluate(() => {
    const f = document.querySelector('.tse-preview__iframe');
    return f ? (f.dataset.tseLoaded ?? 'posee') : 'pas-d-iframe';
  });
  // Le compteur de clics vit dans l'iframe : on va le chercher par sa frame.
  const clics = async (page) => {
    const f = page.frames().find(x => x.url().startsWith('https://player.twitch.tv/'));
    if (!f) return -1;
    try { return await f.evaluate(() => window.__clics ?? -1); } catch { return -1; }
  };
  const poserCarte = (page, login) => page.evaluate((l) => {
    window.__fx = { [l]: { id:'1', createdAt:new Date(Date.now()-3600_000).toISOString(),
                           viewers:1000, game:'G', tags:[],
                           // L'étiquette qui, jusqu'ici, suffisait à supprimer l'iframe.
                           ccl: [{ id: 'MatureGame' }] } };
    window.__addCard(l, 'G', '1 k');
  }, login);

  // ── a) l'interstitielle cède : la vidéo part, l'aperçu se dévoile ────────
  {
    const page = await freshTwitch(lecteurEtiquete(true));
    await poserCarte(page, 'alpha');
    await wait(page, 2000);
    await hoverCard(page, 0);

    // Avant tout : l'iframe doit exister. Jusqu'à la 3.54, une étiquette de
    // classification la faisait annuler — c'est le renoncement qu'on lève.
    await attendre(page, () => !!document.querySelector('.tse-preview__iframe'), 4000);
    ok('une chaîne étiquetée reçoit bien une iframe',
       (await etatIframe(page)) !== 'pas-d-iframe', await etatIframe(page));

    // La question qui compte pour l'œil : rien ne doit changer AVANT que la
    // vidéo ne parte. La vignette est dans le même conteneur que l'iframe, qui
    // se pose PAR-DESSUS et reste transparente jusqu'à sa première image — le
    // même enchaînement que sur une chaîne sans étiquette. C'est structurel, pas
    // une affaire d'instant : on le vérifie comme tel.
    const socle = await page.evaluate(() => {
      const wrap = document.querySelector('.tse-preview__thumb-wrap');
      const img = wrap && wrap.querySelector('.tse-preview__thumb');
      const f = wrap && wrap.querySelector('.tse-preview__iframe');
      return { vignette: !!img, chargee: img ? (img.dataset.tseLoaded ?? null) : null,
               memeConteneur: !!(img && f) };
    });
    ok('la vignette est posée sous l\'iframe, comme sans modale',
       socle.vignette && socle.memeConteneur && socle.chargee === 'true',
       JSON.stringify(socle));

    await attendre(page, () => {
      const f = document.querySelector('.tse-preview__iframe');
      return !!f && f.dataset.tseLoaded === 'true';
    }, 8000);
    ok('et elle se dévoile, donc la vidéo joue', (await etatIframe(page)) === 'true',
       await etatIframe(page));

    const n = await clics(page);
    ok('le bouton « Commencer à regarder » a bien été cliqué', n >= 1, String(n));
    ok('et une seule fois, sans boucle', n === 1, String(n));
    await page.close();
  }

  /* ── a bis) L'ORDRE DE LA PRODUCTION : la <video> AVANT la modale ─────────

     Le cas qui a échappé à la 3.55, et le seul qui compte vraiment : Twitch
     pose son élément <video> avec le lecteur, puis rend l'écran d'acquittement
     par-dessus. La veille du pont s'arrêtait alors juste avant — « une vidéo
     est sous surveillance, aucune modale à l'écran, il n'y a plus rien à
     faire » — et la modale apparaissait dans une frame que plus personne ne
     regardait. Le harnais ne pouvait pas le voir : il rendait sa modale
     d'emblée, donc AVANT la vidéo.

     La <video> est ici présente dès le départ mais SANS flux : readyState 0,
     aucun `playing`. Elle ne reçoit son canvas qu'au clic. C'est exactement ce
     que fait un lecteur bloqué par son écran d'acquittement. */
  {
    const lecteurVideoDAbord = `<!doctype html><html><body>
      <video id="v" autoplay muted playsinline></video>
      <script>
        window.__clics = 0;
        window.__modaleA = null;
        // La modale n'arrive qu'APRÈS : 400 ms, largement de quoi laisser la
        // veille se retirer si elle a le droit de le faire.
        setTimeout(() => {
          const zone = document.createElement('div');
          zone.setAttribute('data-a-target', 'content-classification-gate-overlay');
          zone.innerHTML = '<p>destiné à certains publics</p>' +
            '<button data-a-target="content-classification-gate-overlay-start-watching-button"' +
            ' style="width:120px;height:32px">Commencer à regarder</button>';
          document.body.appendChild(zone);
          window.__modaleA = performance.now();
          zone.querySelector('button').addEventListener('click', () => {
            window.__clics++;
            zone.remove();
            const c = document.createElement('canvas');
            c.width = 32; c.height = 18;
            const ctx = c.getContext('2d');
            const v = document.getElementById('v');
            v.srcObject = c.captureStream(25);
            v.play().catch(() => {});
            setInterval(() => {
              ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
              ctx.fillRect(0, 0, 32, 18);
            }, 40);
          });
        }, 400);
      </script>
      <script src="/adblock.test.js"></script>
      <script src="/cadres.test.js"></script>
    </body></html>`;

    const page = await freshTwitch(lecteurVideoDAbord);
    await poserCarte(page, 'omega');
    await wait(page, 2000);
    await hoverCard(page, 0);

    await attendre(page, () => {
      const f = document.querySelector('.tse-preview__iframe');
      return !!f && f.dataset.tseLoaded === 'true';
    }, 9000);
    /* Dévoilée ET en train de jouer. La seule chose dévoilée ne prouve rien :
       sous la régression, le filet ordinaire dévoilait AUSSI — sauf qu'il
       dévoilait la modale. C'est la lecture effective qui sépare les deux. */
    const lecture = await (async () => {
      const f = page.frames().find(x => x.url().startsWith('https://player.twitch.tv/'));
      if (!f) return null;
      try {
        return await f.evaluate(() => {
          const v = document.getElementById('v');
          return v ? { pause: v.paused, pret: v.readyState } : null;
        });
      } catch { return null; }
    })();
    ok('modale rendue APRÈS la vidéo : l\'aperçu se dévoile ET la vidéo joue',
       (await etatIframe(page)) === 'true'
       && !!lecture && lecture.pause === false && lecture.pret >= 2,
       JSON.stringify({ iframe: await etatIframe(page), lecture }));
    const n = await clics(page);
    ok('et le bouton a bien été cliqué, la veille ne s\'était pas retirée',
       n === 1, String(n));

    // Le journal de diagnostic doit raconter la même histoire, dans l'ordre.
    const journal = await page.evaluate(() => window.tse.apercu().map(e => e.evt));
    ok('le journal note le pont, la modale, puis la première image',
       journal.includes('pont') && journal.includes('modale')
       && journal.indexOf('modale') < journal.indexOf('premiere-image'),
       JSON.stringify(journal));
    await page.close();
  }

  /* ── a ter) LE NŒUD <video> EST REMPLACÉ APRÈS L'ACQUITTEMENT ────────────

     Un lecteur ne garde pas forcément le même élément vidéo d'un bout à
     l'autre : quand la source repart — ce qui est précisément ce que fait
     l'acquittement de l'interstitielle — Twitch peut jeter son <video> et en
     poser un neuf. Le pont surveillait « une vidéo, la première trouvée » ; il
     restait alors accroché à un nœud détaché, où `playing` n'arrive jamais.
     Aucune première image annoncée, donc le filet d'interstitielle rend la main
     à la vignette — au moment même où la vidéo joue à côté, dans l'autre nœud.

     Le harnais force ce remplacement au clic. Sans le correctif, l'iframe
     disparaît ; avec, elle se dévoile et c'est le NOUVEAU nœud qui joue. */
  {
    const lecteurVideoRemplacee = `<!doctype html><html><body>
      <video id="v1" autoplay muted playsinline></video>
      <script>
        window.__clics = 0;
        setTimeout(() => {
          const zone = document.createElement('div');
          zone.setAttribute('data-a-target', 'content-classification-gate-overlay');
          zone.innerHTML = '<p>destiné à certains publics</p>' +
            '<button data-a-target="content-classification-gate-overlay-start-watching-button"' +
            ' style="width:120px;height:32px">Commencer à regarder</button>';
          document.body.appendChild(zone);
          zone.querySelector('button').addEventListener('click', () => {
            window.__clics++;
            zone.remove();
            // Le point du scénario : l'ancien nœud s'en va, un neuf le remplace.
            document.getElementById('v1').remove();
            const c = document.createElement('canvas');
            c.width = 32; c.height = 18;
            const ctx = c.getContext('2d');
            const v = document.createElement('video');
            v.id = 'v2';
            v.autoplay = true; v.muted = true; v.playsInline = true;
            v.srcObject = c.captureStream(25);
            document.body.appendChild(v);
            v.play().catch(() => {});
            setInterval(() => {
              ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
              ctx.fillRect(0, 0, 32, 18);
            }, 40);
          });
        }, 400);
      </script>
      <script src="/adblock.test.js"></script>
      <script src="/cadres.test.js"></script>
    </body></html>`;

    const page = await freshTwitch(lecteurVideoRemplacee);
    await poserCarte(page, 'sigma');
    await wait(page, 2000);
    await hoverCard(page, 0);

    await attendre(page, () => {
      const f = document.querySelector('.tse-preview__iframe');
      return !!f && f.dataset.tseLoaded === 'true';
    }, 9000);
    const relais = await (async () => {
      const f = page.frames().find(x => x.url().startsWith('https://player.twitch.tv/'));
      if (!f) return null;
      try {
        return await f.evaluate(() => {
          const v = document.querySelector('video');
          return v ? { id: v.id, pause: v.paused, pret: v.readyState } : null;
        });
      } catch { return null; }
    })();
    ok('un <video> remplacé est repris en surveillance : l\'aperçu joue quand même',
       (await etatIframe(page)) === 'true'
       && !!relais && relais.id === 'v2' && relais.pause === false && relais.pret >= 2,
       JSON.stringify({ iframe: await etatIframe(page), relais }));
    await page.close();
  }

  // ── b) l'interstitielle tient bon : retour à la vignette, pas de modale ──
  {
    const page = await freshTwitch(lecteurEtiquete(false));
    await poserCarte(page, 'beta');
    await wait(page, 2000);
    await hoverCard(page, 0);

    await attendre(page, () => !!document.querySelector('.tse-preview__iframe'), 4000);
    ok('l\'iframe est tentée malgré tout', (await etatIframe(page)) !== 'pas-d-iframe',
       await etatIframe(page));

    // Le filet ORDINAIRE (1,5 s) dévoilerait ici. Il ne doit pas : ce qu'il
    // dévoilerait n'est pas un lecteur noir mais une modale en travers de
    // l'aperçu. C'est l'assertion qui distingue les deux filets.
    await wait(page, 2000);
    ok('le filet ordinaire ne dévoile pas la modale', (await etatIframe(page)) !== 'true',
       await etatIframe(page));

    // Et pendant ces deux secondes, ce que l'utilisateur voit est la vignette :
    // l'iframe est bien là, mais transparente. C'est ce qui distingue « pas
    // encore de vidéo » de « une modale en travers de l'aperçu ».
    const dessous = await page.evaluate(() => {
      const img = document.querySelector('.tse-preview__thumb');
      const f = document.querySelector('.tse-preview__iframe');
      return { chargee: img ? (img.dataset.tseLoaded ?? null) : null,
               opaciteIframe: f ? getComputedStyle(f).opacity : null };
    });
    ok('la vignette reste visible et l\'iframe transparente',
       dessous.chargee === 'true' && dessous.opaciteIframe === '0',
       JSON.stringify(dessous));

    // Et le filet d'interstitielle rend la main à la vignette.
    await attendre(page, () => !document.querySelector('.tse-preview__iframe'), 6000);
    ok('l\'iframe est retirée, la vignette reprend la main',
       (await etatIframe(page)) === 'pas-d-iframe', await etatIframe(page));
    const vignette = await page.evaluate(() =>
      !!document.querySelector('.tse-preview__thumb'));
    ok('et la vignette est toujours là pour la remplacer', vignette, String(vignette));
    await page.close();
  }
});

// ═════════ 59. Aperçu — le badge des étiquettes de classification ═════════
scenario('59. Aperçu — ce que l\'interstitielle disait, le badge le dit maintenant', async () => {
  /* Lever l'écran d'acquittement sans afficher les étiquettes reviendrait à
     SUPPRIMER l'information au lieu de la déplacer. Ce scénario vérifie qu'elle
     est bien déplacée — et qu'un identifiant inconnu ne fuit pas brut dans
     l'interface. Le harnais tourne en français : les libellés attendus sont
     ceux de la table française. */
  const PLAYER_NU = '<!doctype html><html><body>lecteur</body></html>';
  const badgeCcl = (page) => page.evaluate(() => {
    const b = document.querySelector('.tse-preview__badge--ccl');
    if (!b) return null;
    const zone = b.parentElement;
    return {
      texte: b.querySelector('.tse-preview__badge-text').textContent.trim(),
      // Un avertissement se lit avant le contexte : il doit être le premier.
      premier: zone.firstElementChild === b,
      // La composition interne du badge, dans l'ordre du DOM.
      enfants: [...b.children].map(n => ({
        classe: n.className, texte: n.textContent.trim(),
        muet: n.getAttribute('aria-hidden'),
      })),
    };
  });
  const poser = (page, fixtures) => page.evaluate((fx) => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {};
    for (const [login, ccl] of Object.entries(fx)) {
      window.__fx[login] = { id: 'id-' + login, createdAt: h, viewers: 1000,
                             game: 'G', tags: [], ccl };
      window.__addCard(login, 'G', '1 k');
    }
  }, fixtures);

  {
    const page = await freshTwitch(PLAYER_NU);
    await poser(page, {
      alpha: [{ id: 'MatureGame' }],
      beta:  [{ id: 'Gambling' }, { id: 'SexualThemes' }],
      gamma: [{ id: 'UneEtiquetteQueTwitchAjouteraUnJour' }],
      delta: [],
    });
    await wait(page, 2000);

    await hoverCard(page, 0);
    await attendre(page, () => !!document.querySelector('.tse-preview__badge--ccl'), 5000);
    const un = await badgeCcl(page);
    ok('une étiquette connue est traduite', un && un.texte === 'Jeux matures',
       JSON.stringify(un));
    ok('et le badge passe en tête des autres', !!un && un.premier === true,
       JSON.stringify(un));
    /* Le pictogramme encadre le texte des DEUX côtés. À gauche seulement, il
       passerait pour une puce de liste ; de part et d'autre, il fait un
       panneau. Et il est aria-hidden : une synthèse vocale doit lire « Jeux
       matures », pas « avertissement Jeux matures avertissement ». */
    const marques = (un && un.enfants) || [];
    ok('un pictogramme ⚠️ de chaque côté du texte, muet pour les lecteurs d\'écran',
       marques.length === 3
       && marques[0].classe === 'tse-preview__badge-mark' && marques[0].texte === '⚠️'
       && marques[1].classe === 'tse-preview__badge-text'
       && marques[2].classe === 'tse-preview__badge-mark' && marques[2].texte === '⚠️'
       && marques[0].muet === 'true' && marques[2].muet === 'true',
       JSON.stringify(marques));
    /* ATTENDRE LA FERMETURE, PUIS LA RÉOUVERTURE, et pas seulement le badge.
       Le popup est un singleton : il reste dans le document, invisible, avec
       les badges de la carte précédente. « il existe un badge CCL » était donc
       vrai AVANT que la carte suivante n'ait rendu quoi que ce soit, et cette
       attente-là se satisfaisait du badge de la carte d'avant. Elle passait par
       chance tant que l'aperçu s'ouvrait dans l'instant ; le délai d'intention
       de la 3.95 a fait apparaître ce qu'elle mesurait vraiment. Le repère
       juste est la VISIBILITÉ, que open() ne pose qu'après avoir reconstruit
       toute la rangée de badges. */
    await unhoverCard(page, 0);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);

    await hoverCard(page, 1);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 5000);
    await attendre(page, () => !!document.querySelector('.tse-preview__badge--ccl'), 5000);
    const deux = await badgeCcl(page);
    ok('deux étiquettes tiennent dans un seul badge',
       !!deux && deux.texte === 'Jeux d\'argent · Thèmes sexuels', JSON.stringify(deux));
    await unhoverCard(page, 1);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);

    await hoverCard(page, 2);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 5000);
    await attendre(page, () => !!document.querySelector('.tse-preview__badge--ccl'), 5000);
    const trois = await badgeCcl(page);
    // Le point qui compte : « UneEtiquetteQueTwitchAjouteraUnJour » dans une
    // interface française serait pire que rien.
    ok('une étiquette inconnue passe au libellé générique, jamais son identifiant',
       !!trois && trois.texte === 'Contenu classifié', JSON.stringify(trois));
    await unhoverCard(page, 2);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);

    await hoverCard(page, 3);
    await wait(page, 1500);
    const quatre = { sur: await apercuDe(page), badge: await badgeCcl(page) };
    ok('et une chaîne sans étiquette n\'a pas de badge du tout', quatre.sur === 'delta' && quatre.badge === null,
       JSON.stringify(quatre));
    await page.close();
  }
});

// ═════════ 60. Aperçu — chaque type de badge a SA couleur ═════════
scenario('60. Aperçu — chaque type de badge a sa couleur, et elles sont distinctes', async () => {
  /* Le défaut que ce scénario existe pour empêcher est déjà arrivé : le badge
     d'étiquettes est né ambre, à 2° de teinte du badge hype train — la même
     couleur à l'œil, sur deux badges qui peuvent coexister. Personne ne l'avait
     vu, parce que « ambre » et « orange » sont deux mots différents et que
     personne n'avait sorti la calculatrice.

     Deux choses sont vérifiées, et il faut les deux :
      a) chaque type a une couleur DÉFINIE — une classe sans règle héritera du
         gris de base sans que rien ne proteste ;
      b) les couleurs sont DISTINCTES — deux règles peuvent exister et dire la
         même chose.

     Le type « other » (ligne annexe non identifiée, cf. markExtraRows) est
     volontairement absent de la liste : il n'a pas de modificateur et tombe sur
     le gris de base, ce qui est sa couleur définie. */
  const TYPES = ['hype', 'discount', 'costream', 'squad', 'sponsor', 'sub', 'exsub', 'ccl'];

  const page = await freshTwitch('<!doctype html><html><body>lecteur</body></html>');
  await wait(page, 2000);
  const releve = await page.evaluate((types) => {
    // Les badges sont mesurés DANS le popup : sa couleur de fond compose les
    // fonds translucides, et c'est la composition qui se voit, pas le rgba.
    const hote = document.createElement('div');
    hote.className = 'tse-preview';
    hote.style.cssText = 'opacity:1;left:0;top:0';
    hote.innerHTML = '<div class="tse-preview__body"><div class="tse-preview__badges">' +
      types.map(t => `<span class="tse-preview__badge tse-preview__badge--${t}">x</span>`).join('') +
      '<span class="tse-preview__badge">base</span>' +
      '</div></div>';
    document.body.appendChild(hote);
    const lus = [...hote.querySelectorAll('.tse-preview__badge')].map(el => {
      const cs = getComputedStyle(el);
      return { fond: cs.backgroundColor, texte: cs.color };
    });
    const popup = getComputedStyle(hote).backgroundColor;
    hote.remove();
    return { lus, popup };
  }, TYPES);

  const rgba = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const composer = ([r, g, b, a = 1], base) =>
    [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
  const teinte = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return null;                       // gris : pas de teinte à comparer
    const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2)
                                                                    : ((r - g) / d + 4);
    return Math.round(h * 60);
  };
  const ecart = (a, b) => { const d = Math.abs(a - b) % 360; return Math.round(d > 180 ? 360 - d : d); };
  const fondPopup = rgba(releve.popup);
  const base = releve.lus[TYPES.length];       // le badge sans modificateur
  const badges = TYPES.map((t, i) => ({
    type: t,
    fond: releve.lus[i].fond, texte: releve.lus[i].texte,
    hFond: teinte(composer(rgba(releve.lus[i].fond), fondPopup)),
    hTexte: teinte(rgba(releve.lus[i].texte)),
  }));

  // a) une couleur DÉFINIE : ni le fond ni le texte ne doivent être ceux du
  //    badge de base, sinon la classe n'a simplement pas de règle.
  const sansRegle = badges.filter(b => b.fond === base.fond || b.texte === base.texte);
  ok('les huit types de badge ont chacun une couleur définie',
     sansRegle.length === 0, JSON.stringify(sansRegle.map(b => b.type)));

  // b) DISTINCTES : deux règles peuvent exister et dire la même chose.
  const doublons = [];
  for (let i = 0; i < badges.length; i++) for (let j = i + 1; j < badges.length; j++) {
    if (badges[i].fond === badges[j].fond) doublons.push([badges[i].type, badges[j].type, 'fond']);
    if (badges[i].texte === badges[j].texte) doublons.push([badges[i].type, badges[j].type, 'texte']);
  }
  ok('et aucune paire ne partage exactement la même couleur',
     doublons.length === 0, JSON.stringify(doublons));

  /* c) L'écart de TEINTE, qui est ce que l'œil lit vraiment, avec le seuil de
        20° sous lequel deux teintes cessent d'être deux couleurs.

        Trois paires en sont dispensées, et aucune ne l'est par commodité :

         • sub ↔ exsub (2°) — c'est le MÊME or à dessein. « Abonné » et « ancien
           abonné » sont le même signal, l'un désaturé ; les distinguer par la
           teinte contredirait ce qu'ils disent.

         • hype ↔ sub (13°) et hype ↔ exsub (15°) — les deux teintes sont
           ANCRÉES hors de la palette : l'orange du hype est celui de Twitch
           (rgb 255,105,5), l'or du badge d'abonnement est celui du filet des
           cartes abonnées (--tse-sub-or, 38°), qui existe précisément pour
           qu'on reconnaisse le signal d'une surface à l'autre. Les écarter
           demanderait de rompre l'un des deux ancrages — un arbitrage de
           produit, pas une correction, et il n'a pas été rendu.

        La différence avec l'ambre que le rouge remplace est là : l'ambre
        n'était ancrée à rien. Elle était libre, et elle s'était posée à 2° du
        hype train. Cette liste ne doit donc s'allonger que pour une couleur
        qui, elle aussi, tient à quelque chose d'extérieur. */
  const ANCREES = new Set(['sub|exsub', 'hype|sub', 'hype|exsub']);
  const trop = [];
  for (let i = 0; i < badges.length; i++) for (let j = i + 1; j < badges.length; j++) {
    const a = badges[i], b = badges[j];
    if (ANCREES.has(`${a.type}|${b.type}`)) continue;
    if (a.hTexte == null || b.hTexte == null) continue;
    const d = ecart(a.hTexte, b.hTexte);
    if (d < 20) trop.push([a.type, b.type, d + '°']);
  }
  ok('aucune paire librement choisie sous 20° de teinte',
     trop.length === 0, JSON.stringify(trop));

  /* d) La paire qui a motivé le rouge, nommée explicitement. Le badge
        d'étiquettes et le hype train peuvent coexister sur la même chaîne, et
        ils étaient à 2°. Sur le TEXTE comme sur le FOND : la 3.55 les avait
        rapprochés des deux côtés à la fois. */
  const ccl = badges.find(b => b.type === 'ccl');
  const hype = badges.find(b => b.type === 'hype');
  ok('le badge d\'étiquettes est franchement rouge, loin de l\'orange du hype train',
     ecart(ccl.hTexte, hype.hTexte) >= 20 && ecart(ccl.hFond, hype.hFond) >= 20
     && (ccl.hTexte >= 330 || ccl.hTexte <= 10),
     JSON.stringify({ texte: [ccl.hTexte, hype.hTexte, ecart(ccl.hTexte, hype.hTexte) + '°'],
                      fond:  [ccl.hFond,  hype.hFond,  ecart(ccl.hFond,  hype.hFond)  + '°'] }));
  await page.close();
});

// ═════════ 61. Firefox — le pont privé des API que Chrome a en plus ═════════
scenario('61. Firefox — l\'aperçu tient sans les API que Chrome a en plus', async () => {
  /* Ce dépôt ne peut pas lancer Firefox : la politique réseau de
     l'environnement bloque le téléchargement du binaire de Playwright. On ne
     va donc PAS prétendre avoir vérifié le portage bout en bout. Ce qu'on peut
     faire — et qui vaut mieux qu'une lecture — c'est reproduire dans Chromium
     les manques exacts de Firefox et regarder le code s'en sortir.

     Deux API que Chrome a et que Firefox n'a pas au plancher déclaré (140),
     retirées par DEUX mécanismes différents, et la différence n'est pas un
     détail de mise en œuvre :

      • location.ancestorOrigins — jamais implémentée par Firefox avant ~148
        (Mozilla la tenait pour une fuite de vie privée). Le pont s'en sert
        pour VISER son postMessage ; sans elle, il retombe sur les deux
        origines que le manifeste déclare. Depuis la 4.24.0.1, le pont ET
        l'anti-pub s'en servent aussi pour reconnaître le parent de l'aperçu ;
        sans elle, le nom de l'iframe tranche seul. C'est LA divergence du portage, et
        un repli cassé ne se verrait nulle part : l'aperçu ne se dévoilerait
        simplement jamais sous Firefox.

        Elle est [LegacyUnforgeable] — propriété propre, non configurable —
        donc impossible à retirer depuis la page. Le retrait se fait à la
        construction, sur une copie (cf. tests/outils/build.mjs), et ce scénario
        charge ces variantes : /cadres.firefox.test.js et
        /adblock.firefox.test.js.

      • requestVideoFrameCallback — arrivée en Firefox 132, donc présente au
        plancher. Elle est tout de même retirée ici, et celle-là POUR DE VRAI
        depuis la page : le réglage media.rvfc.enabled peut la couper, et la
        course à trois signaux du pont doit tenir sur les deux qui restent.

     Le décor est VÉRIFIÉ avant tout le reste (window.__fxSansApi). La première
     version de ce scénario croyait retirer ancestorOrigins par `delete` et ne
     retirait rien : ses deux assertions vertes ne testaient personne. */
  const lecteurFirefox = `<!doctype html><html><body>
    <script>
      // rVFC vit sur le prototype et s'y supprime pour de bon. ancestorOrigins,
      // elle, résiste — c'est la variante de build qui s'en charge.
      delete HTMLVideoElement.prototype.requestVideoFrameCallback;
      window.__fxSansApi = {
        rvfc: !('requestVideoFrameCallback' in HTMLVideoElement.prototype),
      };
    </script>
    <script>
      const c = document.createElement('canvas');
      c.width = 32; c.height = 18;
      const ctx = c.getContext('2d');
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true;
      v.srcObject = c.captureStream(25);
      document.body.appendChild(v);
      v.play().catch(() => {});
      setInterval(() => {
        ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
        ctx.fillRect(0, 0, 32, 18);
      }, 40);
    </script>
    <script src="/adblock.firefox.test.js"></script>
    <script src="/cadres.firefox.test.js"></script>
  </body></html>`;

  const page = await freshTwitch(lecteurFirefox);
  await page.evaluate(() => {
    window.__fx = { renard: { id: 'r1', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                              viewers: 1000, game: 'G', tags: [] } };
    window.__addCard('renard', 'G', '1 k');
  });
  await wait(page, 2000);
  await hoverCard(page, 0);

  await attendre(page, () => {
    const f = document.querySelector('.tse-preview__iframe');
    return !!f && f.dataset.tseLoaded === 'true';
  }, 9000);

  // D'abord : le décor est-il bien celui qu'on croit ? Un `delete` qui aurait
  // échoué rendrait tout le reste du scénario complaisant.
  const decor = await (async () => {
    const f = page.frames().find(x => x.url().startsWith('https://player.twitch.tv/'));
    if (!f) return null;
    try {
      return await f.evaluate(async () => ({
        rvfc: window.__fxSansApi?.rvfc ?? null,
        /* La SUBSTITUTION elle-même, lue dans le source servi : un nom de
           fichier ne prouve pas qu'on y a retiré ancestorOrigins. */
        substituee: await Promise.all(['/cadres.firefox.test.js', '/adblock.firefox.test.js']
          .map((u) => fetch(u).then((r) => r.text())
            .then((t) => t.includes('const a = undefined; /* Firefox < 148 */')
              && !t.includes('const a = location.ancestorOrigins;'))))
          .then((l) => l.every(Boolean)),
        // La variante de build est-elle bien celle qui tourne ? On lit la
        // ligne substituée dans le source servi, pas une intention.
        variante: [...document.scripts].some(s => s.src.endsWith('/cadres.firefox.test.js')),
        /* Et celle de l'anti-pub (4.24.0.1) : sa garde lit ancestorOrigins
           elle aussi, et doit se contenter du nom de l'aperçu sans elle. */
        varianteAnti: [...document.scripts].some(s => s.src.endsWith('/adblock.firefox.test.js')),
        anti: typeof window.twitchAdSolutionsVersion,
      }));
    } catch { return null; }
  })();
  ok('le décor est bien celui qu\'on croit : rVFC retirée, variante Firefox chargée',
     !!decor && decor.rvfc === true && decor.variante === true && decor.varianteAnti === true
     && decor.substituee === true,
     JSON.stringify(decor));
  /* Mutant — sans ancestorOrigins, la garde de l'anti-pub refuserait tout :
     l'aperçu n'aurait plus d'anti-pub sous Firefox, sans que rien ne se voie. */
  ok('sans ancestorOrigins, l\'anti-pub s\'éveille quand même dans l\'aperçu, sur son seul nom',
     !!decor && decor.anti === 'number', JSON.stringify(decor));

  const etat = await page.evaluate(() => {
    const f = document.querySelector('.tse-preview__iframe');
    return f ? (f.dataset.tseLoaded ?? 'posee') : 'pas-d-iframe';
  });
  ok('sans ancestorOrigins ni rVFC, l\'aperçu se dévoile quand même',
     etat === 'true', etat);

  /* Le postMessage a bien traversé : c'est LE point du repli d'origines. Le
     journal ne peut porter « pont » que si un message est arrivé au parent,
     donc si la cible de repli était la bonne. */
  const journal = await page.evaluate(() => window.tse.apercu().map(e => e.evt));
  ok('le pont a parlé et la première image est passée par les origines de repli',
     journal.includes('pont') && journal.includes('premiere-image'),
     JSON.stringify(journal));
  await page.close();
});

// ═════════ 63. Basculement de catégorie ═════════
scenario('63. Aperçu — « Vient de passer sur … », et seulement quand c\'en est un', async () => {
  /* Twitch n'annonce nulle part qu'une chaîne vient de changer de catégorie :
     l'information naît de la COMPARAISON de deux relevés, que le pipeline fait
     déjà toutes les 30 s et jetait jusqu'ici.

     Tout le scénario porte sur la DISTINCTION demandée : un basculement en
     cours de session mérite le badge, un début de stream non. La différence se
     lit sur `stream.id`, que le harnais sait maintenant piloter (`sid`).

     Le badge est aussi PÉRISSABLE, et sa péremption est vérifiée par le temps
     réel du navigateur — pas par une horloge simulée : le harnais accélère les
     cadences du pipeline, jamais Date.now(). On abaisse donc le TTL depuis la
     page pour que dix minutes tiennent dans un test. */
  const page = await freshTwitch('<!doctype html><html><body>lecteur</body></html>');
  const badgeSwitch = (page) => page.evaluate(() => {
    const b = document.querySelector('.tse-preview__badge--switch');
    if (!b) return null;
    const zone = b.parentElement;
    return { texte: b.textContent.trim(),
             gras: b.querySelector('strong')?.textContent ?? null,
             premier: zone.firstElementChild === b };
  });

  const h = () => new Date(Date.now() - 3600_000).toISOString();
  await page.evaluate((ts) => {
    const vieux = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      // Bascule en cours de session : même sid, catégorie qui change.
      renard:  { id: 'r', sid: 's-fixe', createdAt: vieux, viewers: 1000, game: 'Pêche', tags: [] },
      // Nouvelle session : le sid changera EN MÊME TEMPS que la catégorie.
      blaireau:{ id: 'b', sid: 'sess-1',  createdAt: vieux, viewers: 900,  game: 'Pêche', tags: [] },
      // Témoin : ne bouge pas du tout.
      loutre:  { id: 'l', sid: 's-loutre', createdAt: vieux, viewers: 800, game: 'Pêche', tags: [] },
    };
    window.__addCard('renard', 'Pêche', '1 k');
    window.__addCard('blaireau', 'Pêche', '900');
    window.__addCard('loutre', 'Pêche', '800');
  }, h());
  await wait(page, 2500);

  // ── a) le témoin, avant tout : aucun badge sans changement ──────────────
  await hoverCard(page, 2);
  await wait(page, 1500);
  ok('une chaîne qui ne change pas de catégorie n\'a pas de badge',
     (await apercuDe(page)) === 'loutre' && (await badgeSwitch(page)) === null, JSON.stringify([await apercuDe(page), await badgeSwitch(page)]));
  await unhoverCard(page, 2);

  // ── b) LE cas : bascule en cours de session ─────────────────────────────
  await page.evaluate(() => { window.__fx.renard.game = 'Elden Ring'; });
  await attendre(page, () => (window.tse.bascules?.() || []).length > 0, 6000);
  await hoverCard(page, 0);
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--switch'), 5000);
  const bascule = await badgeSwitch(page);
  ok('un changement en cours de session affiche « Vient de passer sur … »',
     !!bascule && bascule.texte === 'Vient de passer sur Elden Ring', JSON.stringify(bascule));
  ok('le nom du jeu est en gras, via la fente',
     !!bascule && bascule.gras === 'Elden Ring', JSON.stringify(bascule?.gras));
  ok('et le badge est en tête : une nouvelle se lit avant le contexte',
     !!bascule && bascule.premier === true, JSON.stringify(bascule));
  await unhoverCard(page, 0);

  // ── c) un DÉBUT de stream n'est pas un basculement ──────────────────────
  /* Le sid change en même temps que la catégorie : c'est une nouvelle session,
     pas un streamer qui bascule. C'est exactement la confusion que le badge ne
     doit pas faire, et le seul point où `stream.id` gagne son existence. */
  await page.evaluate(() => {
    window.__fx.blaireau.sid = 'sess-2';
    window.__fx.blaireau.game = 'Minecraft';
  });
  await wait(page, 3000);
  await hoverCard(page, 1);
  await wait(page, 1500);
  const debut = { sur: await apercuDe(page), badge: await badgeSwitch(page) };
  ok('une NOUVELLE session ne déclenche pas le badge, même si la catégorie diffère',
     debut.sur === 'blaireau' && debut.badge === null, JSON.stringify(debut));
  await unhoverCard(page, 1);

  /* ── d) la péremption ────────────────────────────────────────────────────

     Le badge est PÉRISSABLE, et c'est la moitié de son comportement : celui
     qui ne s'efface pas finit par mentir sur la fraîcheur de ce qu'il annonce.

     tests/outils/build.mjs ramène CATEGORY_SWITCH_TTL de dix minutes à 2,5 s, comme
     il le fait pour les autres durées de production. C'est donc la MÊME
     horloge et le MÊME code qui périment l'entrée — on ne déplace pas un
     horodatage à la main.

     Ce cas a d'ailleurs corrigé sa première écriture : le basculement de (b)
     avait déjà péri pendant les 3 s du cas (c), et l'assertion « encore
     frais » tombait. Elle mesurait l'ordre du scénario, pas le registre. D'où
     un basculement NEUF, déclenché ici. */
  await page.evaluate(() => { window.__fx.loutre.game = 'Factorio'; });
  await attendre(page, () =>
    window.tse.bascules().some(b => b['passée sur'] === 'Factorio'), 6000);
  const frais = await page.evaluate(() =>
    window.tse.bascules().find(b => b['passée sur'] === 'Factorio') ?? null);
  ok('un basculement neuf est listé, avec sa catégorie et son âge',
     !!frais && frais['il y a (s)'] >= 0, JSON.stringify(frais));

  await hoverCard(page, 2);
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--switch'), 5000);
  ok('et son badge est bien à l\'écran avant la péremption',
     (await badgeSwitch(page))?.texte === 'Vient de passer sur Factorio',
     JSON.stringify(await badgeSwitch(page)));
  await unhoverCard(page, 2);

  await wait(page, 3000);
  const apres = await page.evaluate(() =>
    window.tse.bascules().filter(b => b['passée sur'] === 'Factorio').length);
  ok('passé le délai, le basculement n\'est plus listé', apres === 0, String(apres));

  await hoverCard(page, 2);
  await wait(page, 1500);
  ok('et le badge a disparu de l\'aperçu', (await apercuDe(page)) === 'loutre' && (await badgeSwitch(page)) === null,
     JSON.stringify([await apercuDe(page), await badgeSwitch(page)]));
  await page.close();
});

scenario('76. Aperçu — la souris qui sort de la fenêtre par la gauche', async () => {
  /* RAPPORT D'UTILISATEUR, second écran à GAUCHE : l'aperçu restait affiché
     après que la souris eut quitté la fenêtre, et plus rien ne le refermait
     jamais.

     LA CAUSE EST LE GARDE-FOU LUI-MÊME. Le `mouseleave` d'une carte relit
     `elementFromPoint(lastMouseX, lastMouseY)` pour distinguer un vrai
     départ d'une réconciliation React — Twitch déplace ses cartes, ce qui
     émet un mouseleave parasite alors que la souris n'a pas bougé. Or
     `lastMouse*` ne bouge qu'au rythme des `mousemove` REÇUS, et il n'en
     arrive plus une fois le pointeur hors de la fenêtre : la dernière
     position connue est celle du bord. La barre latérale touchant le bord
     GAUCHE, cette position est encore sur la carte — le garde-fou concluait
     « toujours dessus » et gardait l'aperçu ouvert.

     LES DEUX SENS SONT ÉPROUVÉS ICI, et le second davantage : un correctif
     qui refermerait aussi sur une réconciliation aurait rendu l'aperçu
     inutilisable pendant que Twitch trie sa barre — c'est-à-dire tout le
     temps. */
  const page = await freshTwitch();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { alpha: { id: 'a', createdAt: h, viewers: 1000, game: 'Art', tags: [] } };
    window.__addCard('alpha', 'Art', '1 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
  const carte = await page.evaluate(() => {
    const r = document.querySelector('.side-nav-card').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const centreY = carte.y + carte.h / 2;
  const visible = () => page.evaluate(() =>
    !!document.querySelector('.tse-preview[data-tse-visible="true"]'));
  const survoler = async () => {
    await page.mouse.move(carte.x + carte.w / 2, centreY);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    return visible();
  };

  ok('un survol ouvre bien l\'aperçu — sans quoi le reste ne prouverait rien',
     await survoler(), 'aperçu non ouvert au survol');

  /* LA CONDITION EXACTE DU DÉFAUT, ET ELLE SE VÉRIFIE — sans quoi l'assertion
     qui suit passerait sans rien prouver. Ce qui piège le garde-fou n'est pas
     la coordonnée 0 : c'est que la DERNIÈRE position reçue soit encore sur la
     carte. En production la barre touche le bord gauche, donc c'est le cas ;
     dans le harnais la carte commence à quelques pixels du bord, et viser le
     bord littéral aurait produit un test vert et vide. On part donc du dernier
     point INTÉRIEUR à la carte, ce qui reproduit l'état exact du défaut : plus
     aucun mousemove ne viendra, et `lastMouse*` reste sur la carte. */
  const dernierPoint = Math.round(carte.x + 2);
  const surLaCarte = await page.evaluate(([x, y]) => {
    const u = document.elementFromPoint(x, y);
    const c = document.querySelector('.side-nav-card');
    return !!(u && c.contains(u));
  }, [dernierPoint, centreY]);
  ok('…et la dernière position avant la sortie est bien SUR la carte (la condition du défaut)',
     surLaCarte === true, 'sans cela le garde-fou refermerait de lui-même : test vide');

  await page.mouse.move(dernierPoint, centreY);
  await page.mouse.move(-8, centreY);
  await wait(page, 400);
  ok('la souris sortie de la fenêtre referme l\'aperçu',
     (await visible()) === false, 'aperçu resté ouvert après la sortie');

  /* ── L'AUTRE SENS : ce qui ne doit PAS refermer ────────────────────────── */
  ok('un nouveau survol rouvre normalement', await survoler(), 'aperçu non rouvert');
  await page.evaluate(() => {
    // Détache puis rattache la carte sous une souris IMMOBILE : c'est ce que
    // fait React, et c'est ce que le garde-fou existe pour absorber.
    const c = document.querySelector('.side-nav-card');
    c.parentElement.appendChild(c);
  });
  await wait(page, 400);
  ok('…et une carte détachée puis rattachée sous une souris immobile ne le referme pas',
     (await visible()) === true, 'l\'anti-fantôme a été cassé par le correctif');

  await page.close();
});

scenario('80. Aperçu — l\'ordre du corps : les badges ensemble, la frise en dernier', async () => {
  /* RAPPORT D'UTILISATEUR : « j'ai l'impression que le badge Mature est en
     dessous de la partie Précédemment. Mais le [il devrait être] au même
     endroit que les badges. »

     C'était exact, et la cause est une duplication. TROIS fonctions créaient la
     zone des badges, toutes trois par `appendChild` sur le corps du popup —
     juste tant que la frise n'existait pas. Or la frise est ajoutée en
     dernier, et le badge « Contenu classé » arrive APRÈS elle : il attend la
     réponse de TsePreview, qui est asynchrone. La zone se créait alors sous la
     frise, et le badge avec elle.

     Trois copies d'une même règle finissent toujours par diverger. Elle
     n'existe plus qu'à un endroit, et cette assertion la tient. */
  const page = await freshTwitch();
  const DEBUT = Date.now() - 2 * 60 * 60_000;
  await page.evaluate((d) => {
    const iso = new Date(d).toISOString();
    window.__fx = { alpha: { id: 'a', createdAt: iso, viewers: 900,
                             game: 'Just Chatting', tags: [],
                             // Ce qui déclenche le badge, et il arrive TARD.
                             ccl: [{ id: 'MatureGame' }] } };
    window.__addCard('alpha', 'Just Chatting', '900');
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 1);

  /* LA FRISE DOIT ÊTRE LÀ AVANT LE BADGE, sans quoi le test ne porte pas sur
     le défaut signalé. La première rédaction la faisait naître d'une requête
     de chapitres — donc APRÈS le badge — et l'ordre était bon par accident :
     la mutation qui casse l'insertion ne la faisait pas échouer. On provoque
     donc un basculement, ce qui donne deux segments OBSERVÉS et une frise
     construite dès le rendu, synchrone. Le badge « Contenu classé », lui,
     attend la réponse de TsePreview. */
  await page.evaluate(() => { window.__fx.alpha.game = 'Overwatch'; window.tse.rescan(); });
  await attendre(page, () => document.querySelector('.side-nav-card')
    ?.dataset.tseCategory === 'Overwatch', 8000);

  await hoverLogin(page, 'alpha');
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
  // On attend que LES DEUX soient là : le badge tardif et la frise.
  ok('la frise est posée DÈS le rendu — c\'est la condition du défaut',
     await page.evaluate(() => !!document.querySelector('.tse-preview__frise')),
     'sans frise au rendu, le badge tardif ne pourrait pas passer dessous');
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--ccl'), 8000);

  const ordre = await page.evaluate(() => {
    const corps = document.querySelector('.tse-preview__body');
    const badge = corps.querySelector('.tse-preview__badge--ccl');
    // L'écart VISUEL entre deux blocs : du bas de l'un au haut de l'autre.
    // Mesuré sur le rendu, pas lu dans la feuille de style — une marge peut
    // s'ajouter à un gap flex sans que rien ne le dise dans la règle.
    const ecart = (a, b) =>
      Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom);
    const titre = corps.querySelector('.tse-preview__title');
    const zone = corps.querySelector('.tse-preview__badges');
    const frise = corps.querySelector('.tse-preview__frise');
    return {
      enfants: [...corps.children].map(e => e.className.split(' ')[0]),
      badgeDansLaZone: !!badge && !!badge.closest('.tse-preview__badges'),
      zones: corps.querySelectorAll('.tse-preview__badges').length,
      dernier: corps.lastElementChild?.className.split(' ')[0] || null,
      titreBadges: ecart(titre, zone),
      badgesFilet: ecart(zone, frise),
    };
  });
  ok('le badge « Contenu classé », arrivé tard, rejoint la ZONE des badges',
     ordre.badgeDansLaZone === true, JSON.stringify(ordre.enfants));
  ok('…et il n\'a pas fabriqué une seconde zone au passage',
     ordre.zones === 1, `${ordre.zones} zones de badges`);
  ok('…la frise restant le DERNIER élément du corps',
     ordre.dernier === 'tse-preview__frise', JSON.stringify(ordre.enfants));
  /* ── LES DEUX RESPIRATIONS SONT ÉGALES ───────────────────────────────────
     Signalé à l'œil : « la marge entre le titre et les badges doit être la
     même que celle entre le badge et le filet ». Elle ne l'était pas — le
     corps est une colonne flex à 6 px de gap, et la frise y ajoutait 9 px de
     marge propre, soit quinze au lieu de six. Deux endroits décidaient d'un
     même espacement ; il n'y en a plus qu'un. */
  ok('…et les deux respirations sont ÉGALES : titre→badges = badges→filet',
     ordre.titreBadges === ordre.badgesFilet && ordre.titreBadges > 0,
     JSON.stringify({ titreBadges: ordre.titreBadges, badgesFilet: ordre.badgesFilet }));
  /* La VALEUR, et pas seulement l'égalité. Six pixels ont été jugés trop
     serrés à l'usage ; dix ont été demandés. Une assertion qui ne vérifierait
     que l'égalité laisserait les deux dériver ensemble sans rien dire. */
  ok('…et elles valent les dix pixels demandés',
     ordre.titreBadges === 10, `${ordre.titreBadges} px`);

  await page.close();
});

scenario('93. Le subathon dans l\'aperçu — un badge, un arc-en-ciel, et pas un clignotement', async () => {
  /* ── CE QUE CE SCÉNARIO GARDE ────────────────────────────────────────────
     Trois demandes d'un même retour d'usage, et elles ne se vérifient pas de
     la même façon : un badge est du DOM, un arc-en-ciel est une animation dont
     seuls les pixels comptent, et un clignotement ne se voit qu'en rejouant le
     cycle de relevé qui le produisait. */
  const page = await fresh();
  await page.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx = {
      mouse: { id: '1', createdAt: h(2277), viewers: 8400, game: 'Just Chatting',
               tags: [], title: '!MOUSEATHON DAY 10 AHHHH' },
      nomme: { id: '2', createdAt: h(74), viewers: 2100, game: 'Just Chatting',
               tags: [], title: '24H SUBATHON' },
      ordi:  { id: '3', createdAt: h(74), viewers: 7800, game: 'Just Chatting',
               tags: [], title: 'GTA RP tranquille' },
    };
    window.__addCard('mouse', 'Discussions', '8,4 k');
    window.__addCard('nomme', 'Discussions', '2,1 k');
    window.__addCard('ordi',  'Discussions', '7,8 k');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 3);

  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    await wait(page, 400);
  };
  const quitter = async (login) => {
    await page.evaluate((l) => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.dataset.tseLogin === l)
        ?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };

  /* ── LE BADGE ────────────────────────────────────────────────────────── */
  await survoler('mouse');
  const avec = await page.evaluate(() => {
    const b = document.querySelector('.tse-preview__badge--subathon');
    return b ? { texte: b.textContent.trim(),
                 rang: [...document.querySelectorAll('.tse-preview__badge')].indexOf(b) }
             : null;
  });
  ok('une chaîne en subathon porte un badge qui en donne le jour',
     avec !== null && avec.texte === 'Subathon • JOUR 10', JSON.stringify(avec));
  await quitter('mouse');

  /* UN SUBATHON NOMMÉ SANS NUMÉRO garde son badge et n'invente pas de jour.
     « Subathon • JOUR null » serait le seul défaut que ce cas puisse produire,
     et il se produirait sur un titre parfaitement ordinaire — « 24H SUBATHON »
     nomme l'événement sans le compter. Le libellé connaît donc son cas nul. */
  await survoler('nomme');
  const sansJour = await page.evaluate(() =>
    document.querySelector('.tse-preview__badge--subathon')?.textContent.trim() ?? null);
  ok('…et un subathon non numéroté garde le badge sans inventer de jour',
     sansJour === 'Subathon', JSON.stringify(sansJour));
  await quitter('nomme');

  await survoler('ordi');
  const sans = await page.evaluate(() =>
    !!document.querySelector('.tse-preview__badge--subathon'));
  const surOrdi = await apercuDe(page);
  ok('…et une chaîne ordinaire n\'en porte aucun', surOrdi === 'ordi' && !sans, `${surOrdi} ${sans}`);
  await quitter('ordi');

  /* ── L'ARC-EN-CIEL, ÉCHANTILLONNÉ SUR TOUT SON CYCLE ──────────────────────
     C'est ici que le contrôle doit être plus qu'un coup d'œil. Le navigateur
     interpole en sRGB entre deux arrêts : le MILIEU d'un segment n'est ni
     l'un ni l'autre, et deux couleurs voisines peuvent se croiser en une
     teinte plus sombre que les deux. Contrôler les huit arrêts écrits dans la
     feuille ne dirait donc rien du chemin entre eux.

     ET LA CLARTÉ NE SE DEVINE PAS DE LA TEINTE : à clarté HSL égale, un bleu
     pèse trois fois moins qu'un jaune en luminance. Un arc-en-ciel écrit sans
     mesure s'éteint sur le bleu et le violet — c'est exactement le défaut que
     ce contrôle existe pour attraper.

     On rejoue donc l'animation pas à pas, on lit la couleur CALCULÉE à chaque
     pas, et on calcule le contraste comme le ferait un outil d'accessibilité.
     Quarante pas sur douze secondes : un tous les trois dixièmes. */
  await survoler('mouse');
  const arc = await page.evaluate(async () => {
    const lum = (c) => {
      const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number)
        .map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contraste = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    /* LE FOND DU BADGE EST TRANSLUCIDE : le texte ne se lit pas sur la couleur
       écrite, mais sur sa COMPOSITION par-dessus le fond de l'aperçu. Un
       contraste calculé sur la couleur brute serait faux — et faux dans le
       sens rassurant, ce qui est le pire. */
    const composer = (couche, dessous) => {
      const c = couche.match(/[\d.]+/g).map(Number);
      const d = dessous.match(/[\d.]+/g).slice(0, 3).map(Number);
      const a = c.length > 3 ? c[3] : 1;
      return 'rgb(' + c.slice(0, 3).map((v, i) => v * a + d[i] * (1 - a)).join(', ') + ')';
    };
    const badge = document.querySelector('.tse-preview__badge--subathon');
    const puce  = document.querySelector('.tse-subathon-jour');
    const fondApercu = getComputedStyle(document.querySelector('.tse-preview')).backgroundColor;
    const anims = document.getAnimations();
    /* LA DURÉE SE LIT SUR L'ANIMATION, ELLE NE SE RECOPIE PAS. Écrite en dur,
       elle a menti dès que le cycle a changé de vitesse : l'échantillonnage
       parcourait alors huit tours au lieu d'un, deux arrêts par pas, et le
       contrôle du fondu tombait sur un code parfaitement sain. Un banc qui
       recopie une constante du produit mesure sa propre copie. */
    const duree = anims.reduce((m, a) =>
      Math.max(m, Number(a.effect.getComputedTiming().duration) || 0), 0);
    /* LE PLUS GRAND SAUT D'UNE IMAGE À L'AUTRE, en distance RGB. C'est ce qui
       distingue un FONDU d'une succession de paliers, et compter les couleurs
       distinctes ne le distingue pas : la première rédaction le faisait, et un
       mutant qui remplaçait le fondu par « steps(8) » lui a survécu. Sur
       quarante pas et huit arrêts, un fondu ne parcourt qu'un cinquième de
       segment par pas ; des paliers font le segment entier d'un coup. */
    let pireBadge = Infinity, pirePuce = Infinity, maxBadge = 0, maxSaut = 0;
    let precedente = null;
    const vues = new Set();
    for (let i = 0; i < 40; i++) {
      anims.forEach(a => { a.pause(); a.currentTime = i * duree / 40; });
      await new Promise(r => requestAnimationFrame(r));
      const cb = getComputedStyle(badge);
      const rb = contraste(cb.color, composer(cb.backgroundColor, fondApercu));
      /* LA PASTILLE NE SE PEINT PLUS ELLE-MÊME depuis la 4.25.0.9 : ses huit
         copies le font, chacune de sa couleur, et leurs opacités se
         partagent l'instant. La couleur VUE est donc leur somme pondérée —
         celle que le navigateur interpolait quand la pastille était animée. */
      const vue = [0, 0, 0];
      for (const copie of puce.querySelectorAll('.tse-subathon-teintes > span')) {
        const cs = getComputedStyle(copie);
        const w = parseFloat(cs.opacity);
        cs.color.match(/[\d.]+/g).slice(0, 3).map(Number).forEach((v, k) => { vue[k] += w * v; });
      }
      const rp = contraste('rgb(' + vue.join(', ') + ')', getComputedStyle(puce.closest('.side-nav-card')
        ? document.body : document.body).backgroundColor || 'rgb(24, 24, 27)');
      pireBadge = Math.min(pireBadge, rb); maxBadge = Math.max(maxBadge, rb);
      pirePuce = Math.min(pirePuce, rp);
      const v = cb.color.match(/[\d.]+/g).slice(0, 3).map(Number);
      if (precedente) {
        maxSaut = Math.max(maxSaut, Math.hypot(...v.map((x, k) => x - precedente[k])));
      }
      precedente = v;
      vues.add(cb.color);
    }
    anims.forEach(a => a.play());
    return { pireBadge: +pireBadge.toFixed(2), maxBadge: +maxBadge.toFixed(2),
             pirePuce: +pirePuce.toFixed(2), maxSaut: +maxSaut.toFixed(1),
             vues: vues.size, duree,
             anime: !!badge.getAnimations().length };
  });
  /* DEUX PROPRIÉTÉS, ET IL LES FAUT TOUTES DEUX — chacune seule laisse passer
     un défaut que l'autre attrape :

       • il TRAVERSE. Sans cela, une animation supprimée laisserait le badge sur
         sa couleur de repos, parfaitement contrastée et parfaitement immobile :
         le contrôle du contraste passerait, celui du saut aussi. Le mutant qui
         retire l'animation a survécu à la première rédaction pour cette raison,
         et `anims.length` ne le voyait pas — la pastille, elle, était toujours
         animée. On interroge donc LE BADGE.

       • il FOND. Quarante pas pour huit arrêts : un fondu avance d'un cinquième
         de segment par pas, des paliers franchissent le segment d'un coup. Le
         seuil est posé entre les deux et loin de chacun.

     Compter les couleurs ne suffit pas non plus : un « steps(8) » posé ENTRE
     chaque arrêt en rend soixante-quatre, ce qui fond encore — cette mutation
     n'était pas un défaut, et c'est « steps(1) » qui en est un. */
  ok('la couleur traverse l\'arc-en-ciel, et elle y fond au lieu d\'y sauter',
     arc.anime && arc.vues >= 20 && arc.maxSaut <= 45, JSON.stringify(arc));
  /* LE CONTRASTE TENU SUR TOUT LE CHEMIN. La famille des badges tient entre
     6,38 et 7,67:1 ; l'arc-en-ciel doit y rester à chacun des quarante pas,
     et non seulement à ses arrêts. Le plancher d'un petit texte est 4,5:1 :
     on exige la fourchette de la famille, qui est bien plus étroite. */
  ok('…et le contraste du badge reste dans la fourchette de ses voisins, à chaque pas',
     arc.pireBadge >= 6.38 && arc.maxBadge <= 7.67,
     `${arc.pireBadge} à ${arc.maxBadge}:1 (famille : 6,38 à 7,67)`);
  ok('…la pastille de la carte ne s\'éteint sur aucune teinte',
     arc.pirePuce >= 4.5, `${arc.pirePuce}:1 au pire`);
  await quitter('mouse');
  await page.close();

  /* ── LE CLIGNOTEMENT DE « TOP CHAÎNES » ──────────────────────────────────
     « En Top Chaînes, l'élément J… clignote toutes les 30 secondes. » La cause
     n'est pas dans l'animation : c'est l'AMORCE du mode. Une carte du
     classement est décorée deux fois par relevé — d'abord avec une entrée
     bâtie à la main depuis le classement, puis avec la réponse de TseChannels.
     Le classement ne demande pas les titres (il en pèserait mille six cents
     pour une marque décorative), donc son amorce n'a rien à dire du subathon —
     et une absence de champ se lisait comme « ce n'en est pas un ». La
     pastille tombait à l'amorce et revenait à la réponse. Une fois par relevé,
     indéfiniment.

     ON L'ÉCHANTILLONNE IMAGE PAR IMAGE, et c'est la seule façon de l'attraper :
     le trou dure le temps d'un aller-retour réseau. Deux relevés complets sous
     les durées accélérées du banc, une lecture à chaque rafraîchissement
     d'écran, et l'on compte les images où la pastille a disparu APRÈS être
     apparue. Zéro est la seule réponse acceptable. */
  {
    const p2 = await fresh();
    await p2.evaluate(() => {
      window.__cats = [{ name: 'cSub', viewers: 9000,
                         streams: [{ login: 'mouseglobal', viewers: 8400 }] }];
      window.__fx = {
        mouseglobal: { id: 'g1',
          createdAt: new Date(Date.now() - 2277 * 60_000).toISOString(),
          viewers: 8400, game: 'Just Chatting', tags: [],
          title: '!MOUSEATHON DAY 10 AHHHH' },
        /* UNE CARTE DE TWITCH DOIT ÊTRE LÀ, et ce n'est pas un artifice de
           décor : le mode Top Chaînes CLONE une carte native pour fabriquer
           les siennes. Sans modèle, il n'en fabrique aucune, et le scénario
           ne mesurerait rien du tout — c'est ce qui est arrivé à la première
           rédaction, qui veillait sur une sidebar vide. */
        modele: { id: 'm',
          createdAt: new Date(Date.now() - 60 * 60_000).toISOString(),
          viewers: 1000, game: 'Just Chatting', tags: [], title: 'rien' },
      };
      window.__addCard('modele', 'Discussions', '1 k');
    });
    await attendre(p2, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
    await p2.evaluate(() => window.tse.global.on());
    await attendre(p2, () => !!document.querySelector('.tse-subathon-jour'), 12000);

    const veille = await p2.evaluate(() => new Promise((resolve) => {
      const fin = performance.now() + 3000;
      let images = 0, absences = 0, jours = new Set();
      const pas = () => {
        const p = document.querySelector('.side-nav-card[data-tse-global="true"] .tse-subathon-jour');
        images++;
        if (!p) absences++; else jours.add(p.textContent);
        if (performance.now() < fin) requestAnimationFrame(pas);
        else resolve({ images, absences, jours: [...jours] });
      };
      requestAnimationFrame(pas);
    }));
    ok('en Top Chaînes, la pastille ne disparaît plus une seule image sur deux relevés',
       veille.absences === 0 && veille.images > 60
       && veille.jours.length === 1 && veille.jours[0] === 'J10',
       JSON.stringify(veille));
    await p2.close();
  }
});

scenario('94. L\'aperçu au survol — un délai d\'intention, et ce qu\'il filtre', async () => {
  /* ── CE QUE CE SCÉNARIO GARDE ────────────────────────────────────────────
     `mouseenter` appelait `open()` sans détour. Descendre la liste pour aller
     ailleurs ouvrait donc un aperçu PAR CARTE FRANCHIE, chacun payé d'un
     rendu, d'une requête TsePreview et d'un journal écrasé. Le délai
     d'intention de la 3.95 répare ça, et ce scénario tient les quatre
     comportements qui le composent — parce qu'ils se cassent séparément.

     LE POINTEUR EST UN VRAI POINTEUR. Les autres scénarios fabriquent des
     MouseEvent à la main, ce qui suffit tant qu'on regarde ce que fait un
     handler. Ici c'est le NAVIGATEUR qui doit décider quelles cartes sont
     entrées et lesquelles sont quittées, et dans quel ordre — un événement
     fabriqué court-circuiterait précisément la mécanique qu'on éprouve.
     D'où `page.mouse.move`, et des coordonnées relevées sur le rendu. */
  const page = await fresh();
  await page.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx = {};
    for (const l of ['un', 'deux', 'trois', 'quatre', 'cinq']) {
      window.__fx[l] = { id: 'i-' + l, createdAt: h(90), viewers: 500,
                         game: 'Just Chatting', tags: [] };
      window.__addCard(l, 'Discussions', '500');
    }
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 5);
  /* ATTENDRE QUE LE VOILE SE LÈVE, et ce n'est pas une précaution de confort :
     le voile de chargement couvre la barre, et un VRAI pointeur ne traverse
     pas un élément posé par-dessus. Tant qu'il est là, aucune carte ne reçoit
     d'entrée — le scénario passait donc ses cinq premières assertions sans
     avoir rien survolé du tout. Un MouseEvent fabriqué, lui, aurait ignoré le
     voile et n'aurait rien appris. C'est le prix du vrai pointeur, et il se
     paie une fois. */
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 8000);

  const centres = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].map((c) => {
      const r = c.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }));
  // Un point FRANCHEMENT hors de la liste, pour poser et reposer le pointeur
  // entre deux épreuves sans frôler une carte au passage.
  const ailleurs = { x: 900, y: 40 };

  const visible = () => page.evaluate(() =>
    !!document.querySelector('.tse-preview[data-tse-visible="true"]'));
  const survol = () => page.evaluate(() => window.tse.panneau.rapport().survol);
  const demandes = () => page.evaluate(() =>
    window.__calls.filter(c => (c.names || []).includes('TsePreview')).length);
  const remiseAZero = () => page.evaluate(() => { window.__calls.length = 0; });

  await page.mouse.move(ailleurs.x, ailleurs.y);
  await remiseAZero();

  /* ── LA TRAVERSÉE ────────────────────────────────────────────────────────
     Soixante millisecondes par carte : c'est ce qu'un pointeur passe sur une
     rangée de 42 px lorsqu'il descend à 700 px/s, soit un geste ordinaire.
     Bien en deçà des 200 ms du délai, donc rien ne doit s'ouvrir — et c'est
     la première fois qu'on le demande. */
  const vuPendant = [];
  for (const c of centres) {
    await page.mouse.move(c.x, c.y);
    await wait(page, 60);
    /* RELEVÉ PENDANT, ET PAS SEULEMENT APRÈS. La première forme de cette
       assertion regardait l'écran une fois la traversée finie, où l'aperçu
       s'était de toute façon refermé : elle survivait au défaut qu'elle était
       censée décrire. Ce que l'utilisateur voit, c'est la série de battements
       PENDANT le geste ; c'est donc elle qu'il faut relever. */
    vuPendant.push(await visible());
  }
  await page.mouse.move(ailleurs.x, ailleurs.y);
  await wait(page, 600);          // largement au-delà du délai

  ok('traverser la liste n\'ouvre aucun aperçu, pas même le temps d\'un battement',
     vuPendant.every(v => v === false) && (await visible()) === false,
     JSON.stringify(vuPendant));
  /* L'ASSERTION QUI COMPTE VRAIMENT. Un aperçu qu'on n'affiche pas mais dont
     on a quand même payé la requête n'aurait rien réparé : le défaut était
     autant une dépense qu'une gêne. */
  ok('…et n\'émet aucune requête d\'aperçu', (await demandes()) === 0,
     `${await demandes()} requête(s) TsePreview`);
  const apresTraversee = await survol();
  ok('…ce que le rapport dit en toutes lettres',
     apresTraversee.armes >= 5 && apresTraversee.ouverts === 0
     && apresTraversee.delaiMs > 0,
     JSON.stringify(apresTraversee));

  /* ── L'INTENTION ─────────────────────────────────────────────────────────
     L'autre moitié du contrat, et celle qu'un délai trop long casserait sans
     qu'aucune des assertions précédentes ne bronche. */
  await page.mouse.move(centres[1].x, centres[1].y);
  await attendre(page,
    () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  ok('une carte tenue sous le pointeur ouvre bien l\'aperçu', await visible());
  ok('…et c\'est elle, et elle seule, qui a coûté la requête',
     (await demandes()) >= 1 && (await survol()).ouverts === 1,
     JSON.stringify({ demandes: await demandes(), survol: await survol() }));

  /* ── LE DÉPART PENDANT L'ATTENTE ─────────────────────────────────────────
     LE PIÈGE, et il a bien failli être posé. Le handler de sortie se gardait
     par `card !== currentCard` : sur une carte encore en attente, il ne
     reconnaissait rien et laissait le minuteur courir jusqu'au bout. L'aperçu
     se serait ouvert APRÈS le départ du pointeur — plus tard que le défaut
     qu'on répare, et sur une carte que l'utilisateur ne désigne plus. */
  await page.mouse.move(ailleurs.x, ailleurs.y);
  await attendre(page,
    () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  const avantDepart = (await survol()).ouverts;
  await page.mouse.move(centres[3].x, centres[3].y);
  await wait(page, 100);          // la moitié du délai : l'attente est en cours
  await page.mouse.move(ailleurs.x, ailleurs.y);
  await wait(page, 700);          // trois fois et demie le délai
  ok('repartir pendant l\'attente n\'ouvre rien, ni maintenant ni plus tard',
     (await visible()) === false && (await survol()).ouverts === avantDepart,
     JSON.stringify(await survol()));

  /* ── LA SORTIE DE LA FENÊTRE PENDANT L'ATTENTE ───────────────────────────
     Le troisième chemin d'annulation, et il ne passe pas par la carte : c'est
     le `mouseleave` de <html>, celui qui ne se produit que lorsque le pointeur
     quitte vraiment la page. Sans lui, un minuteur armé survivrait au pointeur
     qui l'a armé — plus aucun événement ne viendrait, et l'aperçu s'ouvrirait
     sur un écran que personne ne regarde.

     ICI L'ÉVÉNEMENT EST POSÉ, ET C'EST LA SEULE FAÇON. Ailleurs dans ce
     scénario le pointeur est un vrai pointeur ; pas pour cette épreuve-là,
     parce qu'elle est irreproductible autrement. `mouse.move(-8, y)` fait
     dispatcher au navigateur un `mousemove` À CETTE POSITION : la dernière
     position connue devient extérieure, la sortie de la carte se voit donc
     toute seule, et le handler de <html> n'a plus rien à rattraper — mesuré,
     le mutant qui le vide passe ce test sans broncher. Le défaut réel est
     l'inverse : sur une machine à deux écrans, le curseur part sur l'écran de
     gauche et la page ne reçoit PLUS AUCUN mousemove, si bien que la dernière
     position connue est encore sur la carte. C'est cet état-là qu'on pose —
     le signal que le navigateur envoie, comme on pose `visibilitychange`
     juste en dessous. */
  const avantSortie = (await survol()).ouverts;
  await page.mouse.move(centres[4].x, centres[4].y);
  await wait(page, 60);           // l'attente court, bien en deçà du délai
  await page.evaluate(() =>
    document.documentElement.dispatchEvent(new MouseEvent('mouseleave')));
  await wait(page, 700);
  ok('quitter la fenêtre pendant l\'attente ne laisse rien s\'ouvrir',
     (await visible()) === false && (await survol()).ouverts === avantSortie,
     JSON.stringify(await survol()));

  /* ── L'ONGLET QUI PASSE EN ARRIÈRE-PLAN PENDANT L'ATTENTE ────────────────
     Le quatrième chemin. Un minuteur armé ne doit pas ouvrir un aperçu — ni
     partir en requête — sur un onglet que personne ne regarde plus. On pose le
     SIGNAL que le navigateur enverrait ; c'est lui que l'extension lit. */
  const cacher = (p, c) => p.evaluate((v) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v });
    Object.defineProperty(document, 'visibilityState',
      { configurable: true, get: () => (v ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, c);
  const avantCache = (await survol()).ouverts;
  await page.mouse.move(centres[2].x, centres[2].y);
  await wait(page, 60);
  await cacher(page, true);
  await wait(page, 700);
  ok('un onglet qui s\'efface pendant l\'attente n\'ouvre rien non plus',
     (await visible()) === false && (await survol()).ouverts === avantCache,
     JSON.stringify(await survol()));
  await cacher(page, false);

  /* ── LA MODALE DE TWITCH, PENDANT L'ATTENTE ──────────────────────────────
     LE DÉFAUT QU'UN UTILISATEUR A VU AVANT CE BANC. Twitch pose une
     `.tw-dialog-layer` au survol d'une carte — le conteneur React de son
     propre tooltip d'aperçu. L'extension la masque par
     `body.tse-preview-active`, et ce drapeau était posé par open(). Tant que
     le survol ouvrait dans l'instant, les deux moments se confondaient ; le
     délai d'intention a ouvert entre eux deux dixièmes de seconde pendant
     lesquels la modale de Twitch apparaissait seule. Une petite fenêtre grise,
     juste avant l'aperçu.

     ON MESURE L'EFFET, PAS LE DRAPEAU. Vérifier que <body> porte la classe
     dirait que l'intention est là, pas que la règle mord : un sélecteur mal
     écrit passerait. On injecte donc une vraie `.tw-dialog-layer` et on lit le
     `display` que le navigateur lui calcule. C'est aussi la première fois que
     ce masquage est éprouvé — il n'existait dans aucun décor du banc, ce qui
     est précisément pourquoi la régression est passée. */
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'tw-dialog-layer';
    d.id = 'sonde-modale';
    d.textContent = 'modale de Twitch';
    document.body.appendChild(d);
  });
  const modale = () => page.evaluate(() =>
    getComputedStyle(document.getElementById('sonde-modale')).display);

  await page.mouse.move(ailleurs.x, ailleurs.y);
  await wait(page, 700);          // le voile se lève avec retard
  ok('hors survol, la modale de Twitch reste la sienne',
     (await modale()) !== 'none', await modale());

  await page.mouse.move(centres[0].x, centres[0].y);
  await wait(page, 60);           // PENDANT l'attente : l'aperçu n'est pas là
  const pendantAttente = await modale();
  const apercuPasEncore = await visible();
  ok('dès l\'entrée du pointeur, et avant même l\'aperçu, elle est masquée',
     pendantAttente === 'none' && apercuPasEncore === false,
     JSON.stringify({ modale: pendantAttente, apercu: apercuPasEncore }));

  /* ET ELLE DOIT REVENIR. Le voile posé plus tôt se paie ici : une simple
     traversée de la liste ne doit pas laisser Twitch sans ses modales — le
     menu utilisateur et les paramètres passent par la même couche. */
  await page.mouse.move(ailleurs.x, ailleurs.y);
  await attendre(page,
    () => getComputedStyle(document.getElementById('sonde-modale')).display !== 'none',
    3000);
  ok('…et une attente abandonnée la lui rend',
     (await modale()) !== 'none', await modale());

  /* ── CE QUE CE SCÉNARIO NE PROUVE PAS, ET POURQUOI ───────────────────────
     L'attente est aussi protégée contre la RÉCONCILIATION REACT : une carte
     déplacée sous un pointeur immobile ne doit ni annuler le minuteur ni le
     réarmer. Deux gardes le tiennent — le test anti-fantôme du `mouseleave`,
     partagé avec l'aperçu déjà ouvert, et le `card === pendingCard` de
     l'entrée.

     Aucun des deux n'est éprouvé ici, et ce n'est pas un oubli : ils sont
     INATTEIGNABLES depuis ce banc. Mesuré, sur ce moteur, pointeur immobile
     au centre d'une carte :

       parentElement.appendChild(carte)   → aucun événement
       remove() puis append() même tâche  → aucun événement
       remove(), deux images, append()    → « enter » seul
       display:none puis retour           → « leave » puis « enter »

     Or c'est la PREMIÈRE forme que produisent Twitch et applySorting, et elle
     n'émet rien du tout : il n'y a pas de fantôme à absorber. Les deux gardes
     restent — ils coûtent une ligne chacun et la quatrième forme, elle, existe
     — mais on n'écrira pas ici d'assertion qui passerait sans rien toucher.
     C'est le même relevé qui montre que l'assertion « une carte détachée puis
     rattachée ne referme pas l'aperçu » du scénario 76 ne touche rien non plus. */

  await page.close();
});

/* ═════════ LES DEUX BADGES NE DISENT PAS LA MÊME CHOSE ═══════════════════
   SIGNALÉ COMME UN DOUBLON, CAPTURE À L'APPUI : le badge bleu disait
   « Co-stream avec LittleBigWhale » et le violet « En live avec
   LittleBigWhale », l'un sous l'autre, pour la même personne.

   ILS RÉPONDENT POURTANT À DEUX QUESTIONS DIFFÉRENTES, et c'est ce qui les
   départage. Le bleu dit AVEC QUI DE CETTE LISTE la chaîne diffuse — il parle
   de ce que l'utilisateur a sous les yeux. Le violet dit qui d'AUTRE est dans
   la session sans y figurer — il parle de ce que la liste ne peut pas montrer.

   D'OÙ LA RÈGLE, telle que l'utilisateur l'a posée : en « Top Chaînes », où le
   groupe est affiché au complet, le violet n'a plus rien à dire et disparaît ;
   en « Chaînes suivies », les membres suivis vont au bleu et les autres au
   violet. Les deux listes se partagent la MÊME source — les membres que Guest
   Star rend — pour qu'aucun nom ne tombe entre les deux. */
scenario('150. Aperçu — le bleu nomme ce qu\'on voit, le violet ce qu\'on ne voit pas', async () => {

  /* Trois membres d'une même session ; seul le nombre de CARTES change d'un
     cas à l'autre. C'est ce qui rend la mesure concluante : rien d'autre ne
     bouge. */
  const jouer = async (cartes) => {
    const page = await fresh();
    await page.evaluate((cartes) => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Rust', tags: [] });
      const guests = [
        { id: '1', login: 'alpha', viewers: 300, combined: 9000 },
        { id: '2', login: 'beta',  viewers: 300, combined: 9000 },
        { id: '3', login: 'gamma', viewers: 300, combined: 9000 }];
      window.__gs = { 1: { hostId: '1', hostLogin: 'alpha', guests },
                      2: { hostId: '1', hostLogin: 'alpha', guests },
                      3: { hostId: '1', hostLogin: 'alpha', guests } };
      window.__fx = { alpha: c('1', 9000), beta: c('2', 9000), gamma: c('3', 9000) };
      for (const l of cartes) window.__addCard(l, 'Rust', '9 k');
    }, cartes);
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 10_000);
    await wait(page, 1200);
    await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === 'alpha')
      ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })));
    await attendre(page, () => !!document.querySelector('.tse-preview__badge--costream, .tse-preview__badge--squad'), 6000);
    await wait(page, 400);
    const vu = await page.evaluate(() => {
      const t = (s) => document.querySelector(s)?.textContent?.trim() || null;
      return { bleu: t('.tse-preview__badge--costream'),
               violet: t('.tse-preview__badge--squad') };
    });
    await page.close();
    return vu;
  };

  const tous  = await jouer(['alpha', 'beta', 'gamma']);
  const deux  = await jouer(['alpha', 'beta']);

  /* ── ET « DANS LA BARRE » N'EST PAS « QUELQUE PART DANS LA BARRE » ──────
     SIGNALÉ, AVEC L'HYPOTHÈSE JUSTE : « je vois que LittleBigWhale est en
     co-stream avec JulietteArz, mais je ne suis pas JulietteArz — peut-être
     parce qu'elle est présente plus bas dans "Chaînes live" ? »

     C'était exactement ça. La barre latérale de Twitch ne contient pas que la
     liste suivie : elle porte aussi « Chaînes live » et « Catégories
     recommandées », dont les cartes ont la MÊME classe. Un co-streamer qui y
     figurait passait pour visible dans la liste, et son nom partait au badge
     bleu — celui qui dit « de cette liste ». */
  const ailleurs = await (async (survole) => {
    const page = await fresh();
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Rust', tags: [] });
      const guests = [
        { id: '1', login: 'lbw', viewers: 2100, combined: 2100 },
        { id: '2', login: 'juliettearz', viewers: 2000, combined: 2100 }];
      window.__gs = { 1: { hostId: '1', hostLogin: 'lbw', guests },
                      2: { hostId: '1', hostLogin: 'lbw', guests } };
      window.__fx = { lbw: c('1', 2100), juliettearz: c('2', 2100) };
      window.__addCard('lbw', 'Rust', '2,1 k');          // dans la liste suivie
      window.__addReco('juliettearz', 'Rust', '2 k');    // dans « Chaînes live »
    });
    await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 10_000);
    await wait(page, 1200);
    await page.evaluate((l) => [...document.querySelectorAll('.side-nav-card')]
      .find((c) => c.dataset.tseLogin === l)
      ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })), survole);
    await attendre(page, () => !!document.querySelector('.tse-preview__badge--costream, .tse-preview__badge--squad'), 6000);
    await wait(page, 400);
    const vu = await page.evaluate(() => {
      const t = (s) => document.querySelector(s)?.textContent?.trim() || null;
      return { bleu: t('.tse-preview__badge--costream'),
               violet: t('.tse-preview__badge--squad'),
               recoVue: !!document.querySelector('#reco .side-nav-card') };
    });
    await page.close();
    return vu;
  });
  const depuisSuivies = await ailleurs('lbw');
  const depuisLive    = await ailleurs('juliettearz');

  /* LA PRÉMISSE : le bleu nomme bien ce qui est à l'écran. Sans elle,
     « le violet a disparu » serait vrai d'un aperçu vide. */
  ok('le bleu nomme les membres que la barre affiche',
     /beta/.test(tous.bleu || '') && /gamma/.test(tous.bleu || ''),
     JSON.stringify(tous));
  /* L'ASSERTION QUI PORTE LA DEMANDE. Mutant — le violet listant tous les
     membres, comme avant — « Co-stream avec beta, gamma » ET « En live avec
     beta, gamma » : les deux mêmes noms, l'un sous l'autre, exactement la
     capture de l'utilisateur. */
  ok('…et quand ils y sont TOUS, le violet n\'a plus rien à dire',
     tous.violet === null, JSON.stringify(tous));
  /* L'AUTRE MOITIÉ DE LA RÈGLE, et elle est indispensable : sans elle, un
     violet supprimé purement et simplement passerait aussi. */
  ok('…mais le membre absent de la barre, lui, est nommé par le violet seul',
     /beta/.test(deux.bleu || '') && !/gamma/.test(deux.bleu || '')
     && /gamma/.test(deux.violet || '') && !/beta/.test(deux.violet || ''),
     JSON.stringify(deux));
  /* LA PRÉMISSE DU TROISIÈME CAS : le décor a bien posé une carte HORS de la
     liste suivie. Sans elle, « le bleu ne la nomme pas » serait vrai d'une
     carte qui n'existe nulle part. */
  ok('le décor pose bien une carte hors de la liste, dans « Chaînes live »',
     depuisSuivies.recoVue === true, JSON.stringify(depuisSuivies));
  /* L'ASSERTION QUI PORTE LE PREMIER SIGNALEMENT. Mutant — la recherche portée
     sur le document entier — « Co-stream avec juliettearz » au bleu et rien au
     violet : la capture de l'utilisateur, à l'identique. */
  ok('…et une chaîne qui n\'est QUE là n\'est pas « de cette liste »',
     depuisSuivies.bleu === null && /juliettearz/i.test(depuisSuivies.violet || ''),
     JSON.stringify(depuisSuivies));
  /* ET LE MÊME SIGNALEMENT VU DE L'AUTRE CÔTÉ : « sur la partie "Chaînes
     live", JulietteArz a le badge bleu ». Viser la liste suivie en dur
     corrigeait le cas où le MEMBRE était ailleurs et laissait entier celui où
     c'est la carte SURVOLÉE qui l'est. Mutant — la section suivie en dur —
     « Co-stream avec lbw » au bleu depuis une carte de « Chaînes live ». */
  ok('…et depuis « Chaînes live », c\'est la liste suivie qui devient l\'ailleurs',
     depuisLive.bleu === null && /lbw/i.test(depuisLive.violet || ''),
     JSON.stringify(depuisLive));
});

/* ═════════ CE QUI TOURNE DANS UN LECTEUR NE VAUT QUE POUR L'APERÇU ═════════
   PHASE 0 DU MULTISTREAM (4.24.0.1). Le manifeste injecte l'extension dans
   TOUT lecteur player.twitch.tv, sur n'importe quel site. Jusqu'ici, le module
   anti-pub et le pont d'aperçu agissaient dans chacun : un lecteur Twitch
   intégré ailleurs voyait sa pub bloquée et son interstitielle levée, quand
   la fiche du Store promet un blocage « à la vignette d'aperçu au survol, et à
   rien d'autre ». Une salle multistream, faite de lecteurs intégrés, en
   aurait hérité.

   L'aperçu porte désormais un NOM, et les deux modules n'agissent que dans une
   frame qui le porte, posée par une page twitch.tv. Trois lecteurs, servis par
   la même page de lecteur factice :
     — l'aperçu, posé par le survol : les deux modules s'éveillent ;
     — un lecteur SANS ce nom dans la même page twitch.tv (une future tuile de
       la salle, ou un lecteur intégré par Twitch lui-même) : aucun ;
     — un lecteur qui porte ce nom, mais dans la page d'un site tiers (un
       domaine réservé, .example) : aucun non plus, le nom ne suffit pas.
   Le lecteur factice affiche une interstitielle de classification qui compte
   ses clics : c'est ce que le pont lèverait. Cliquée, elle se ferme et la
   vidéo part, comme sur Twitch — l'aperçu se dévoile alors et reste en
   place, au lieu de rendre la main à sa vignette pendant qu'on le lit. */
scenario('172. Phase 0 — l\'anti-pub et le pont n\'agissent que dans l\'aperçu', async () => {
  /* Les deux valeurs que les deux fichiers doivent partager : adblock.js,
     chargé le premier, ne peut pas lire les constantes de cadres.js et les
     recopie. Lues dans les SOURCES, comme la palette du scénario 29. */
  const srcContenu = readFileSync(join(RACINE, 'cadres.js'), 'utf8');
  const srcAnti = readFileSync(join(RACINE, 'adblock.js'), 'utf8');
  const nomContenu = /const TSE_PREVIEW_FRAME_NAME = '([^']+)';/.exec(srcContenu)?.[1];
  const parentsContenu = /const TSE_PREVIEW_PARENTS = \[([^\]]+)\];/.exec(srcContenu)?.[1]
    .match(/'[^']+'/g).map((x) => x.slice(1, -1)).sort().join(' ');
  const nomAnti = /if \(window\.name !== '([^']+)'\) return;/.exec(srcAnti)?.[1];
  const parentsAnti = (/if \(a && a\.length && ([^)]*)\) return;/.exec(srcAnti)?.[1] || '')
    .match(/'[^']+'/g)?.map((x) => x.slice(1, -1)).sort().join(' ');
  ok('adblock.js recopie exactement le nom de l\'aperçu et ses parents',
     !!nomContenu && nomContenu === nomAnti && !!parentsContenu && parentsContenu === parentsAnti,
     JSON.stringify({ nomContenu, nomAnti, parentsContenu, parentsAnti }));

  const lecteur = `<!doctype html><html><body>
    <div data-a-target="content-classification-gate-overlay">
      <button data-a-target="content-classification-gate-overlay-start-watching-button"
              style="width:120px;height:32px">Commencer à regarder</button>
    </div>
    <script>
      window.__clics = 0;
      document.querySelector('button').addEventListener('click', () => {
        window.__clics++;
        document.querySelector('[data-a-target="content-classification-gate-overlay"]').remove();
        const c = document.createElement('canvas');
        c.width = 32; c.height = 18;
        const ctx = c.getContext('2d');
        const v = document.createElement('video');
        v.autoplay = true; v.muted = true; v.playsInline = true;
        v.srcObject = c.captureStream(25);
        document.body.appendChild(v);
        v.play().catch(() => {});
        setInterval(() => { ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215)
          .toString(16).padStart(6, '0'); ctx.fillRect(0, 0, 32, 18); }, 40);
      });
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;
  const page = await freshTwitch(lecteur);
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  /* Les messages du pont, écoutés dans la page et rangés par lecteur : le
     parent ne peut rien voir d'autre d'une frame cross-origin. */
  await page.evaluate(() => {
    window.__pont = [];
    addEventListener('message', (e) => {
      if (typeof e.data?.tse !== 'string') return;
      const de = [...document.querySelectorAll('iframe')].find((f) => f.contentWindow === e.source);
      window.__pont.push({ tse: e.data.tse, de: de ? (de.name || '(sans nom)') : '?' });
    });
    window.__fx = { apercu1: { id: '1721', createdAt: new Date(Date.now() - 3600_000).toISOString(),
                               viewers: 1000, game: 'G', tags: [] } };
    window.__addCard('apercu1', 'G', '1 k');
  });
  await wait(page, 1500);
  await hoverCard(page, 0);
  await attendre(page, () => !!document.querySelector('.tse-preview__iframe'), 6000);
  // Le lecteur sans nom, posé par la page twitch.tv elle-même.
  await page.evaluate(() => {
    const f = document.createElement('iframe');
    f.src = 'https://player.twitch.tv/?channel=tuile&parent=www.twitch.tv';
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:400px;height:300px';
    document.body.appendChild(f);
  });
  /* Chaque lecteur est lu après lui avoir laissé le temps d'agir : son
     chargement, puis une seconde et demie — ou, pour l'aperçu, le clic
     attendu, qui arrive bien avant. */
  const lire = async (canal) => {
    let f = null;
    for (let i = 0; i < 40 && !f; i++) {
      f = page.frames().find((x) => x.url().includes('channel=' + canal));
      if (!f) await wait(page, 100);
    }
    if (!f) return null;
    await f.waitForLoadState('load').catch(() => {});
    await f.waitForFunction(() => window.__clics > 0, null, { timeout: 1500 }).catch(() => {});
    try {
      return await f.evaluate(() => ({
        nom: window.name,
        anti: typeof window.twitchAdSolutionsVersion,
        worker: /\[native code\]/.test(String(window.Worker)),
        clics: window.__clics,
      }));
    } catch { return null; }
  };
  const apercu = await lire('apercu1');
  const tuile = await lire('tuile');
  const pont = await page.evaluate(() => window.__pont);
  /* Mutants — le nom jamais posé par l'aperçu, ou posé autrement que la garde
     ne l'attend : l'aperçu perdrait ses deux modules. */
  ok('l\'aperçu porte son nom, et les deux modules s\'y éveillent : anti-pub, pont, interstitielle levée',
     !!apercu && apercu.nom === nomContenu && apercu.anti === 'number' && apercu.worker === false
     && apercu.clics === 1 && pont.some((m) => m.de === nomContenu && m.tse === 'tse:preview-hello'),
     JSON.stringify({ apercu, pont }));
  /* Mutants — la garde du nom retirée d'adblock.js, puis du pont : le lecteur
     sans nom retrouverait l'anti-pub, ou son interstitielle serait levée. */
  ok('un lecteur sans ce nom, dans la même page twitch.tv : ni anti-pub, ni pont, ni clic',
     !!tuile && tuile.nom === '' && tuile.anti === 'undefined' && tuile.worker === true
     && tuile.clics === 0 && !pont.some((m) => m.de === '(sans nom)'),
     JSON.stringify({ tuile, pont }));

  // ── Le même nom, dans la page d'un site tiers ──────────────────────────
  await page.route('https://journal.example/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html><body>
      <iframe name="${nomContenu}" src="https://player.twitch.tv/?channel=imposteur&parent=journal.example"
              style="width:400px;height:300px"></iframe>
      <script>
        window.__pont = [];
        addEventListener('message', (e) => { if (typeof e.data?.tse === 'string') window.__pont.push(e.data.tse); });
      </script>
    </body></html>`,
  }));
  await page.goto('https://journal.example/');
  const imposteur = await lire('imposteur');
  const pontTiers = await page.evaluate(() => window.__pont);
  /* Mutants — le contrôle du parent retiré d'adblock.js, puis du pont : un
     site tiers qui nomme son iframe comme l'aperçu en recevrait l'anti-pub, ou
     verrait son interstitielle levée et l'extension se signaler à lui. */
  ok('le même nom sur un site tiers : ni anti-pub, ni pont, ni clic — le parent compte',
     !!imposteur && imposteur.nom === nomContenu && imposteur.anti === 'undefined'
     && imposteur.worker === true && imposteur.clics === 0 && pontTiers.length === 0,
     JSON.stringify({ imposteur, pontTiers }));
  await page.close();
});

scenario('223. L\'aperçu sans récap (4.32.0.1) — ni « Depuis … », ni clips du direct, ni demande à Twitch', async () => {
  /* Le récap de la 4.29.0 — « Depuis 18:02 : 1h20 Discussions → 2h40 Elden
     Ring », puis « 6 clips · le plus vu : … » — est retiré à la demande :
     « superflu ». Ce qui reste de l'aperçu ne bouge pas : la frise, qu'il
     lisait, est toujours là, dernière du corps. nyx est partie il y a
     quatre heures — Discussions, puis Elden Ring, d'après ses chapitres —,
     et des clips du direct existent : rien ne les demande plus. */
  const M = 60_000, H = 60 * M;
  const p = await freshTwitch(undefined, [], '/');
  await p.evaluate(([M, H]) => {
    const iso = (t) => new Date(t).toISOString();
    const now = Date.now();
    window.__fx = { nyx: { id: 'x', createdAt: iso(now - 4 * H), viewers: 5000, game: 'Elden Ring', tags: [] } };
    window.__vod = { nyx: { createdAt: iso(now - 4 * H), chapitres: [{ pos: 0, jeu: 'Just Chatting' }, { pos: 80 * M, jeu: 'Elden Ring' }] } };
    window.__addCard('nyx', 'Elden Ring', '5000');
  }, [M, H]);
  await attendre(p, () => document.querySelectorAll('[data-tse-viewers]').length === 1);
  await hoverLogin(p, 'nyx');
  await attendre(p, () => !!document.querySelector('.tse-preview[data-tse-visible="true"] .tse-preview__frise'), 8000);
  await wait(p, 1500);
  const r = await p.evaluate(() => {
    const corps = document.querySelector('.tse-preview__body');
    return { recap: document.querySelectorAll('.tse-preview__recap, .tse-preview__recap-ligne').length,
             depuis: /Depuis \d/.test(corps.textContent), dernier: corps.lastElementChild?.className.split(' ')[0] || null,
             appels: window.__calls.filter((c) => (c.names || []).some((n) => /Recap/.test(n))).length,
             rapport: 'recap' in (window.tse.panneau.rapport().reseau || {}) };
  });
  ok('l\'aperçu d\'un direct à deux catégories : sa frise, dernière du corps, et ni « Depuis … » ni ligne de clips',
     r.recap === 0 && !r.depuis && r.dernier === 'tse-preview__frise', JSON.stringify(r));
  ok('…ni demande de ses clips à Twitch, ni ligne au rapport', r.appels === 0 && !r.rapport, JSON.stringify(r));
  await p.close();
});
