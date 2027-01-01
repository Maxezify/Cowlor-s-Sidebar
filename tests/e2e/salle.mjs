// La salle multistream : la grille, le son, les chats, la fermeture, et l'état
// du calage qu'elle affiche.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, RACINE } from '../support/banc.mjs';
import { MOTEUR } from '../support/navigateur.mjs';
import { freshTwitch, pageVariante } from '../support/pages.mjs';
import { S_LECTEUR_SONDE } from '../support/sonde.mjs';

/* ═════════ LA SALLE MULTISTREAM — LE MOTEUR ════════════════════════════════
   PHASE 1 DU MULTISTREAM, PREMIÈRE ÉTAPE (4.24.0.6). La salle s'ouvre d'ici
   par la console ; la barre colorée viendra ensuite. Tout ce qu'elle suppose
   a été MESURÉ sur le vrai Twitch en phase 0 — le banc éprouve ce qu'elle en
   fait, sur des lecteurs factices qui parlent le protocole du pont :
     — chaque lecteur a son bouton son et son bouton lecture ; « charlie »
       montre une pub (les repères relevés sur le vrai Twitch) quatre
       secondes ;
     — le chat intégré est servi par la même origine, et dit sa chaîne ;
     — la page joue une vidéo, que la salle doit mettre en pause et rendre.
   Puis la grille à deux tailles de fenêtre, le banc, l'onglet caché, les
   trois façons de fermer, et les gardes du pont dans son rôle de salle. */
scenario('175. La salle multistream — grille, son, chat, pub, page dessous, onglet caché, fermeture', async () => {
  const lecteur = `<!doctype html><html><body style="margin:0">
    <video id="v" autoplay muted playsinline style="width:320px;height:180px"></video>
    <button data-a-target="player-mute-unmute-button">son</button>
    <button data-a-target="player-play-pause-button">lecture</button>
    <div id="root"></div>
    <script>
      /* L'INSTANCE DU LECTEUR DE TWITCH, IMITÉE (4.24.0.10) : là où le pont
         la cherche — le composant qui porte « mediaPlayerInstance », sous la
         racine React de #root —, avec l'échelle de qualités d'une chaîne, et
         une latence. « alpha » n'a pas de 360p : c'est l'échelle RÉELLE que le
         pont doit lire, pas une échelle supposée. */
      (() => {
        const ch = new URLSearchParams(location.search).get('channel');
        const echelle = (ch === 'alpha' ? [160, 480, 720, 1080] : [160, 360, 480, 720, 1080])
          .map((h) => ({ name: h + (h >= 720 ? 'p60' : 'p30'), height: h, width: Math.round(h * 16 / 9),
                         framerate: h >= 720 ? 60 : 30 }));
        let courante = null, auto = true;
        window.__lecteur = { poses: 0,
          getQualities: () => echelle, getQuality: () => courante,
          setQuality: (q) => { courante = q; auto = false; window.__lecteur.poses++; },
          isAutoQualityMode: () => auto, setAutoQualityMode: (b) => { auto = !!b; },
          getLiveLatency: () => ({ alpha: 2, bravo: 3.5, charlie: 2.4 })[ch] ?? 2.2,
          getBufferDuration: () => 1.8 };
        // « tardif » monte son lecteur quand le test le dit, pas au chargement.
        window.__monter = () => {
          document.getElementById('root').__reactContainer$faux = { stateNode: null, sibling: null,
            child: { stateNode: { setPlayerActive() {}, props: { mediaPlayerInstance: window.__lecteur } },
                     child: null, sibling: null } };
        };
        if (ch !== 'tardif') window.__monter();
      })();
    </script>
    <script>
      window.__id = Math.random();
      const canal = new URLSearchParams(location.search).get('channel');
      const v = document.getElementById('v');
      const c = document.createElement('canvas');
      c.width = 32; c.height = 18;
      const ctx = c.getContext('2d');
      ctx.fillRect(0, 0, 32, 18);
      v.srcObject = c.captureStream(25);
      v.play().catch(() => {});
      setInterval(() => { ctx.fillStyle = '#' + Math.floor(Math.random() * 16777215)
        .toString(16).padStart(6, '0'); ctx.fillRect(0, 0, 32, 18); }, 40);
      window.__clics = { son: 0, lecture: 0 };
      document.querySelector('[data-a-target="player-mute-unmute-button"]').addEventListener('click', () => {
        window.__clics.son++; v.muted = !v.muted;
      });
      document.querySelector('[data-a-target="player-play-pause-button"]').addEventListener('click', () => {
        window.__clics.lecture++; if (v.paused) v.play().catch(() => {}); else v.pause();
      });
      /* LA PUB POSÉE, PUIS RETIRÉE (4.24.0.27) — et non plus cachée : au
         journal de la troisième sonde, ses repères n'existent que pendant
         elle. Posée quand le banc le dit. */
      window.__pubPoser = (ms) => {
        const pub = document.createElement('div');
        pub.dataset.aTarget = 'video-ad-label';
        pub.style.cssText = 'width:40px;height:10px';
        pub.textContent = 'Pub';
        document.body.appendChild(pub);
        setTimeout(() => pub.remove(), ms);
      };
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;
  const page = await freshTwitch(lecteur);
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route('https://www.twitch.tv/embed/**', (route) => {
    const chaine = route.request().url().split('/embed/')[1].split('/')[0];
    route.fulfill({ contentType: 'text/html; charset=utf-8',
                    body: `<!doctype html><html><body><p id="chaine">${chaine}</p></body></html>` });
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
  // La barre latérale du décor prend toute la largeur : on lui rend celle de
  // Twitch, sans quoi la salle n'aurait nulle part où se poser.
  await page.addStyleTag({ content: '#side-nav { width: 240px; }' });

  // La page joue une vidéo : la salle doit la mettre en pause, puis la rendre.
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 9;
    const ctx = c.getContext('2d');
    ctx.fillRect(0, 0, 16, 9);
    window.__peintre = setInterval(() => { ctx.fillStyle = ctx.fillStyle === '#000000' ? '#ffffff' : '#000000';
      ctx.fillRect(0, 0, 16, 9); }, 40);
    const v = document.createElement('video');
    v.id = 'video-page';
    v.muted = true; v.srcObject = c.captureStream(25);
    document.body.appendChild(v);
    await Promise.race([v.play().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  });

  /* Un clic qui ne trouve pas sa cible ne lève pas : sous un mutant qui la
     retire, c'est l'assertion suivante qui doit le dire, pas une exception. */
  const cliquer = (sel) => page.click(sel, { timeout: 3000 }).catch(() => {});

  // ── Ce qu'elle refuse d'ouvrir ──────────────────────────────────────────
  const refus = await page.evaluate(() => ({
    vide: window.tse.salle.ouvrir(),
    faux: window.tse.salle.ouvrir('Nom Invalide!'),
    boite: !!document.getElementById('tse-salle'),
  }));
  ok('sans chaîne, ou avec un nom qui n\'en est pas un, la salle ne s\'ouvre pas',
     !!refus.vide.erreur && /nom invalide!/i.test(refus.faux.erreur || '') && refus.boite === false,
     JSON.stringify(refus));

  // ── Ce qu'elle ouvre ────────────────────────────────────────────────────
  const ouverte = await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'Bravo', 'charlie'));
  // Lit la salle telle qu'elle est À L'ÉCRAN : les tuiles, le banc, le chat.
  const lireSalle = () => page.evaluate(() => {
    const boite = document.getElementById('tse-salle');
    if (!boite) return null;
    const nav = document.querySelector('#side-nav').getBoundingClientRect();
    const b = boite.getBoundingClientRect();
    const scene = boite.querySelector('.tse-salle__scene').getBoundingClientRect();
    const tuiles = [...boite.querySelectorAll('.tse-salle__tuile')].map((t) => {
      const f = t.querySelector('iframe');
      const r = f.getBoundingClientRect();
      const u = new URL(f.src);
      return {
        chaine: t.dataset.tseSalleChaine, nom: f.name, l: Math.round(r.width), h: Math.round(r.height),
        x: Math.round(r.left), y: Math.round(r.top), droite: Math.round(r.right), bas: Math.round(r.bottom),
        url: [u.origin, u.searchParams.get('channel'), u.searchParams.get('parent'), u.searchParams.get('muted'),
              u.searchParams.get('autoplay'), u.searchParams.get('controls')].join('|'),
        allow: f.getAttribute('allow'),
        son: t.classList.contains('tse-salle__tuile--son'),
        // Plus de contour sur la tuile qui a le son (4.24.0.27).
        trait: `${getComputedStyle(t).boxShadow}|${getComputedStyle(t).outlineStyle}`,
        prise: !t.querySelector('.tse-salle__prise').hidden,
        // Rien sur le lecteur (4.24.0.23) : son iframe et sa prise, rien d'autre.
        enfants: [...t.children].map((e) => e.localName + (e.className ? `.${e.className}` : '')).join('|'),
      };
    });
    const chats = [...boite.querySelectorAll('iframe[name="tse-salle-chat"]')].map((f) => f.src.split('?')[0]);
    return {
      gauche: Math.round(b.left), haut: Math.round(b.top), navDroite: Math.round(nav.right),
      scene: { x: Math.round(scene.left), y: Math.round(scene.top), droite: Math.round(scene.right), bas: Math.round(scene.bottom) },
      tuiles, chats,
      banc: [...boite.querySelectorAll('.tse-salle__remplacant')].map((x) => x.dataset.tseSalleChaine),
      chatVisible: !boite.querySelector('.tse-salle__chat--droite').hidden,
      /* L'en-tête du chat, et s'il porte le haut-parleur ; les onglets à
         l'écran — le chat affiché entre crochets ; le son dans la pastille,
         s'il s'y montre (4.24.0.27). */
      tete: boite.querySelector('.tse-salle__chat--droite .tse-salle__chat-tete')?.textContent ?? null,
      teteSon: !!boite.querySelector('.tse-salle__chat--droite .tse-salle__chat-tete--son .tse-salle__icone-son svg'),
      onglets: (() => {
        const l = boite.querySelector('.tse-salle__onglets');
        if (!l || l.hidden || getComputedStyle(l).display === 'none') return null;
        return [...l.querySelectorAll('[role="tab"]')].map((b) => (b.getAttribute('aria-selected') === 'true' ? `[${b.textContent}]` : b.textContent)).join(' ');
      })(),
      pastilleSon: (() => {
        const e = boite.querySelector('.tse-salle__tete .tse-salle__son');
        return e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0 ? e.textContent : null;
      })(),
      videoPage: document.getElementById('video-page').paused,
      // La ligne d'en-tête, et où vivent le titre et les commandes (4.24.0.9).
      ligneTete: !boite.querySelector('.tse-salle__tete').hidden,
      titreDans: boite.querySelector('.tse-salle__titre')
        .closest('.tse-salle__tete, .tse-salle__chat--gauche, .tse-salle__chat--droite')?.classList[1] || 'tete',
      boutonDans: boite.querySelector('.tse-salle__bouton-chat')
        .closest('.tse-salle__tete, .tse-salle__chat--gauche, .tse-salle__chat--droite')?.classList[1] || 'tete',
      boutonTexte: boite.querySelector('.tse-salle__bouton-chat').textContent,
      fermer: !!boite.querySelector('.tse-salle__fermer'),
    };
  });
  // Les invariants d'une grille : aucune tuile sous le minimum de Twitch, en
  // 16/9, dans la scène, sans chevauchement.
  const grilleSaine = (s) => s.tuiles.every((t) => t.l >= 400 && t.h >= 300 && t.h === Math.floor(t.l * 9 / 16)
      && t.x >= s.scene.x && t.y >= s.scene.y && t.droite <= s.scene.droite && t.bas <= s.scene.bas)
    && s.tuiles.every((a, i) => s.tuiles.every((b, j) => i === j
      || a.droite <= b.x || b.droite <= a.x || a.bas <= b.y || b.bas <= a.y));
  const s1 = await lireSalle();
  /* Mutants — le nom du lecteur perdu (le pont n'y prend pas son rôle), le
     parent, le muet ou la lecture automatique oubliés, la salle posée sur la
     barre latérale ou sous la barre du haut, la grille qui passe sous le
     minimum. */
  /* 4.24.0.23 : plus d'étiquette « 1 · chaîne · Son » sur l'image, à la
     demande — le contour violet suffit. Mutant — l'étiquette remise. */
  ok('trois streams : trois tuiles nommées, muettes au départ, rien posé sur leurs lecteurs, dans une grille saine à droite de la barre',
     ouverte.membres.join() === 'alpha,bravo,charlie' && !!s1 && s1.tuiles.length === 3 && s1.banc.length === 0
     && s1.gauche === s1.navDroite && s1.haut === 50
     && s1.tuiles.every((t) => t.nom === 'tse-salle' && /autoplay/.test(t.allow || ''))
     && s1.tuiles[0].url === 'https://player.twitch.tv|alpha|www.twitch.tv|true|true|'
     && s1.tuiles.every((t) => t.enfants === 'iframe|button.tse-salle__prise')
     && grilleSaine(s1),
     JSON.stringify({ ouverte, s1 }));
  /* PLUS DE LIGNE PLEINE LARGEUR QUAND LE CHAT EST LÀ (4.24.0.9) : le titre
     et les commandes en haut de sa colonne, la scène dès le haut de la salle.
     Mutant — la ligne gardée (quarante pixels pris aux lecteurs). */
  /* 4.24.0.10 : plus de bouton « Fermer · Échap » (Échap, le nœud et la
     navigation ferment), et le bouton du chat dit ce qu'il fera. */
  ok('avec le chat, plus de ligne d\'en-tête : titre et « Masquer le chat » en haut de sa colonne, pas de « Fermer », la scène dès le haut',
     s1.ligneTete === false && s1.titreDans === 'tse-salle__chat--droite' && s1.boutonDans === 'tse-salle__chat--droite'
     && s1.boutonTexte === 'Masquer le chat' && s1.fermer === false && s1.scene.y === 50,
     JSON.stringify({ ligne: s1.ligneTete, titre: s1.titreDans, bouton: [s1.boutonDans, s1.boutonTexte], fermer: s1.fermer, scene: s1.scene }));
  /* LA DERNIÈRE RANGÉE CENTRÉE (4.24.0.9) : trois tuiles en deux colonnes,
     la troisième au milieu, pas sous la première. Mutant — le décalage oublié. */
  const [ta, tb, tc] = s1.tuiles;
  ok('trois tuiles en deux colonnes : la troisième centrée sous les deux autres',
     !!tc && tc.y > ta.y && Math.abs((tc.x + tc.droite) / 2 - (ta.x + tb.droite) / 2) <= 1,
     JSON.stringify(s1.tuiles.map((t) => [t.chaine, t.x, t.droite, t.y])));
  /* Mutant — la vidéo de la page laissée à jouer sous la salle. */
  ok('la vidéo que jouait la page est mise en pause',
     s1.videoPage === true, JSON.stringify({ videoPage: s1.videoPage }));

  // ── Le son (P4 tenu) : la première tuile, puis par clic, puis au clavier ──
  const etatDe = () => page.evaluate(() => window.tse.salle.rapport());
  await attendre(page, () => window.tse.salle.rapport().tuiles?.alpha?.muet === false
    && !!window.tse.salle.rapport().tuiles?.alpha?.ordre, 8000);
  const r1 = await etatDe();
  const s2 = await lireSalle();
  /* Mutants — le son jamais donné à l'ouverture, donné avant que le lecteur
     ait une vidéo (perdu), donné à tous ; le chat qui ne suit pas le son. */
  ok('à l\'ouverture, la première tuile a le son, par le bouton de son lecteur ; son chat est le seul chargé',
     r1.son === 'alpha' && r1.tuiles.alpha.muet === false && /^son · bouton · ok$/.test(r1.tuiles.alpha.ordre || '')
     && r1.tuiles.bravo.muet === true && r1.tuiles.charlie.muet === true
     && s2.tuiles[0].son && !s2.tuiles[0].prise && s2.tuiles.slice(1).every((t) => !t.son && t.prise)
     && s2.chats.join() === 'https://www.twitch.tv/embed/alpha/chat' && r1.chat === 'alpha',
     JSON.stringify({ r1, tuiles: s2.tuiles.map((t) => [t.chaine, t.son, t.prise]), chats: s2.chats }));
  /* PLUS DE CONTOUR SUR LA TUILE QUI A LE SON (4.24.0.27), à la demande :
     c'est l'en-tête du chat qui le dit — « Son de alpha », le haut-parleur
     devant —, au-dessus des onglets d'un chat qu'on ne sait pas partagé,
     celui affiché choisi. Mutants — le contour remis ; « Chat de … »
     revenu ; le haut-parleur oublié ; les onglets jamais montrés. */
  ok('plus de contour violet : l\'en-tête du chat dit « Son de alpha », et les onglets sont là, celui du chat affiché choisi',
     s2.tuiles.every((t) => t.trait === 'none|none') && s2.tete === 'Son de alpha' && s2.teteSon === true
     && s2.onglets === '[alpha] bravo charlie' && r1.chatTitre === 'Son de alpha' && r1.onglets === '[alpha] bravo charlie'
     && r1.chatChoisi === null,
     JSON.stringify({ traits: s2.tuiles.map((t) => [t.chaine, t.trait]), tete: s2.tete, son: s2.teteSon, onglets: s2.onglets,
                      rapport: [r1.chatTitre, r1.onglets, r1.chatChoisi] }));

  // Un vrai clic sur la tuile de « bravo ».
  await cliquer('#tse-salle [data-tse-salle-chaine="bravo"] .tse-salle__prise');
  await attendre(page, () => window.tse.salle.rapport().tuiles?.bravo?.muet === false
    && window.tse.salle.rapport().tuiles?.alpha?.muet === true, 8000);
  const r2 = await etatDe();
  const s3 = await lireSalle();
  /* Mutants — la prise qui ne donne rien, le silence oublié aux autres, le
     chat qui reste sur l'ancienne tuile ou qui s'ajoute au lieu de changer. */
  ok('un clic sur une tuile muette lui donne le son, rend les autres muettes, et le chat la suit — aucun onglet choisi encore',
     r2.son === 'bravo' && r2.tuiles.bravo.muet === false && r2.tuiles.alpha.muet === true
     && s3.chats.join() === 'https://www.twitch.tv/embed/bravo/chat'
     && s3.tete === 'Son de bravo' && s3.onglets === 'alpha [bravo] charlie',
     JSON.stringify({ r2, chats: s3.chats, tete: s3.tete, onglets: s3.onglets }));

  // La touche 3, puis une touche frappée dans un champ, qui ne compte pas.
  await page.keyboard.press('3');
  await attendre(page, () => window.tse.salle.rapport().tuiles?.charlie?.muet === false, 8000);
  const r3 = await etatDe();
  await page.evaluate(() => {
    const champ = document.createElement('input');
    champ.id = 'champ-essai';
    document.body.appendChild(champ);
    champ.focus();
  });
  await page.keyboard.press('1');
  await wait(page, 600);
  const r4 = await etatDe();
  await page.evaluate(() => { document.getElementById('champ-essai').remove(); document.body.focus(); });
  /* Mutants — les touches ignorées, ou prises même dans un champ de saisie. */
  ok('la touche 3 donne le son à la troisième tuile ; une touche frappée dans un champ ne touche à rien',
     r3.son === 'charlie' && r3.tuiles.charlie.muet === false && r4.son === 'charlie',
     JSON.stringify({ r3: r3.son, r4: r4.son }));

  // ── LE CHAT CHOISI, SANS TOUCHER AU SON (4.24.0.27) ─────────────────────────
  /* À la demande : « choisir le chat d'un streamer sans devoir changer le
     son de la salle ». Un vrai clic sur l'onglet de « alpha » : son chat,
     et le son reste à « charlie ». Puis la touche 2 donne le son à
     « bravo » : le chat choisi reste — le MÊME, pas rechargé. Mutants —
     l'onglet qui donne aussi le son ; le chat qui suit encore le son une
     fois choisi ; l'onglet du chat affiché pas marqué. */
  const idChat = (marquer = false) => page.evaluate((m) => {
    const f = document.querySelector('#tse-salle iframe[name="tse-salle-chat"]');
    if (!f) return null;
    try { if (m) f.contentWindow.__marque = Math.random(); return f.contentWindow.__marque ?? null; } catch { return null; }
  }, marquer);
  await idChat(true);
  await cliquer('#tse-salle .tse-salle__onglet[data-tse-salle-chaine="alpha"]');
  await wait(page, 400);
  const o1 = { salle: await lireSalle(), rapport: await etatDe() };
  const marqueAlpha = await idChat(true);
  await page.keyboard.press('2');
  await attendre(page, () => window.tse.salle.rapport().son === 'bravo', 8000);
  await wait(page, 400);
  const o2 = { salle: await lireSalle(), rapport: await etatDe(), marque: await idChat() };
  ok('un onglet change le chat sans toucher au son ; choisi, le chat reste quand le son passe à une autre tuile — le même, pas rechargé',
     o1.salle.chats.join() === 'https://www.twitch.tv/embed/alpha/chat' && o1.rapport.son === 'charlie'
     && o1.rapport.tuiles.charlie.muet === false && o1.salle.tete === 'Son de charlie'
     && o1.salle.onglets === '[alpha] bravo charlie' && o1.rapport.chatChoisi === 'alpha' && o1.rapport.chatsChoisis === 1
     && o2.rapport.son === 'bravo' && o2.salle.chats.join() === 'https://www.twitch.tv/embed/alpha/chat'
     && marqueAlpha !== null && o2.marque === marqueAlpha && o2.salle.tete === 'Son de bravo'
     && o2.salle.onglets === '[alpha] bravo charlie',
     JSON.stringify({ o1: [o1.salle.chats, o1.rapport.son, o1.salle.tete, o1.salle.onglets, o1.rapport.chatChoisi, o1.rapport.chatsChoisis],
                      o2: [o2.rapport.son, o2.salle.chats, o2.salle.tete, o2.salle.onglets], marques: [marqueAlpha, o2.marque] }));
  /* LE CLAVIER, COMME DES ONGLETS : une liste d'onglets, un seul dans
     l'ordre de tabulation — celui du chat affiché —, les flèches, Début et
     Fin de l'un à l'autre SANS rien charger ; Entrée choisit. Et la console :
     tse.salle.chat(). Mutants — les flèches qui chargent en passant ; le
     tabindex qui ne suit pas ; la console qui accepte une chaîne absente. */
  const focus = () => page.evaluate(() => document.activeElement?.dataset?.tseSalleChaine ?? null);
  await page.focus('#tse-salle .tse-salle__onglet[aria-selected="true"]').catch(() => {});
  const f0 = await focus();
  await page.keyboard.press('ArrowRight');
  const f1 = await focus();
  const chatF1 = (await lireSalle()).chats.join();
  await page.keyboard.press('End');
  const f2 = await focus();
  await page.keyboard.press('ArrowRight');
  const f3 = await focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  const f4 = await focus();
  await page.keyboard.press('Enter');
  await wait(page, 400);
  const o3 = { salle: await lireSalle(), rapport: await etatDe() };
  const aria = await page.evaluate(() => {
    const l = document.querySelector('#tse-salle .tse-salle__onglets');
    return { role: l.getAttribute('role'), label: l.getAttribute('aria-label'),
             tabs: [...l.children].map((b) => `${b.getAttribute('role')}:${b.getAttribute('aria-selected')}:${b.tabIndex}:${b.getAttribute('aria-controls')}`),
             cible: !!document.getElementById(l.children[0].getAttribute('aria-controls')) };
  }).catch(() => ({ tabs: [] }));
  const consoleChat = await page.evaluate(() => ({ faux: window.tse.salle.chat('personne'), bon: window.tse.salle.chat('Charlie') }));
  await wait(page, 300);
  const o4 = { salle: await lireSalle(), rapport: await etatDe() };
  ok('les onglets au clavier — flèches, Début, Fin sans rien charger, Entrée pour choisir —, en liste d\'onglets accessible ; et tse.salle.chat()',
     f0 === 'alpha' && f1 === 'bravo' && chatF1 === 'https://www.twitch.tv/embed/alpha/chat' && f2 === 'charlie' && f3 === 'alpha'
     && f4 === 'bravo' && o3.salle.chats.join() === 'https://www.twitch.tv/embed/bravo/chat' && o3.rapport.chatChoisi === 'bravo'
     && o3.rapport.son === 'bravo' && aria.role === 'tablist' && aria.label === 'Choisir le chat' && aria.cible
     && aria.tabs.join() === 'tab:false:-1:tse-salle-chat-droite,tab:true:0:tse-salle-chat-droite,tab:false:-1:tse-salle-chat-droite'
     && !!consoleChat.faux.erreur && consoleChat.bon.chat === 'charlie'
     && o4.salle.chats.join() === 'https://www.twitch.tv/embed/charlie/chat' && o4.salle.onglets === 'alpha bravo [charlie]'
     && o4.rapport.son === 'bravo' && o4.rapport.chatsChoisis === 3,
     JSON.stringify({ focus: [f0, f1, f2, f3, f4], chatF1, o3: [o3.salle.chats, o3.rapport.chatChoisi], aria, consoleChat,
                      o4: [o4.salle.chats, o4.salle.onglets, o4.rapport.son, o4.rapport.chatsChoisis] }));
  // Le son rendu à « charlie », pour la suite.
  await page.keyboard.press('3');
  await attendre(page, () => window.tse.salle.rapport().son === 'charlie', 8000);

  // ── La pub, par les repères relevés sur le vrai Twitch ────────────────────
  // Vue pendant qu'elle passe — pas seulement comptée après coup —, et rien
  // posé pour autant sur le lecteur (4.24.0.23) : Twitch la dit lui-même.
  await page.frames().find((f) => f.url().includes('channel=charlie') && !f.isDetached())
    ?.evaluate(() => window.__pubPoser(4000)).catch(() => null);
  await attendre(page, () => {
    const r = window.tse.salle.rapport().tuiles?.charlie;
    if (r?.pub === true) {
      window.__pubVue = true;
      window.__pubEnfants = [...document.querySelector('#tse-salle [data-tse-salle-chaine="charlie"]').children].length;
    }
    return r?.pubsVues >= 1 && window.__pubVue === true;
  }, 10_000);
  const pubVue = await page.evaluate(() => window.__pubVue === true && window.__pubEnfants === 2);
  await attendre(page, () => window.tse.salle.rapport().tuiles?.charlie?.pubsVues >= 1
    && window.tse.salle.rapport().tuiles?.charlie?.pub === false, 10_000);
  const r5 = await etatDe();
  const s5 = await lireSalle();
  /* Mutants — la pub jamais lue, comptée à chaque relevé. */
  ok('la pub de « charlie » est vue pendant qu\'elle passe et comptée une fois — sans rien poser sur son lecteur',
     pubVue === true && r5.tuiles.charlie.pubsVues === 1 && r5.tuiles.alpha.pubsVues === 0
     && s5.tuiles.every((t) => t.enfants === 'iframe|button.tse-salle__prise'),
     JSON.stringify({ pubVue, charlie: r5.tuiles.charlie, alpha: r5.tuiles.alpha }));

  /* LA QUALITÉ DES LECTEURS (4.24.0.10) : plus d'automatique. Tuiles de
     655 × 368 à une densité de 1 → 368 px d'écran ; la plus proche, en
     proportion, dans l'échelle de CHAQUE chaîne : 360p pour bravo et
     charlie, 480p pour alpha, qui n'a pas de 360p — puis UN CRAN AU-DESSUS
     (4.24.0.19) : 480p, et 720p pour alpha. Posée une fois. L'URL porte la
     préférence usuelle, un cran au-dessus aussi ; la latence de chaque
     lecteur est relevée (étude de la synchronisation) et l'écart entre eux
     calculé. */
  await attendre(page, () => ['alpha', 'bravo', 'charlie'].every((ch) => window.tse.salle.rapport().tuiles?.[ch]?.qualite), 8000);
  await wait(page, 3500);
  const q1 = await page.evaluate(() => ({
    r: window.tse.salle.rapport(),
    url: document.querySelector('#tse-salle .tse-salle__tuile iframe')?.src || '',
  }));
  const poses = await page.frames().find((f) => f.url().includes('channel=alpha'))
    ?.evaluate(() => window.__lecteur.poses).catch(() => null);
  /* Mutants — la qualité jamais posée (le lecteur reste en automatique),
     l'échelle supposée au lieu de lue, la pose répétée à chaque relevé ; le
     cran au-dessus oublié, dans le pont ou dans l'URL. La proportion contre
     les pixels, c'est la fenêtre de portable qui la départage, plus bas. */
  ok('la qualité : plus d\'automatique, un cran au-dessus de la plus proche de la hauteur des tuiles, dans l\'échelle de chaque chaîne, posée une fois',
     q1.r.qualiteCible === 368 && q1.r.tuiles.bravo.qualite === '480p30' && q1.r.tuiles.charlie.qualite === '480p30'
     && q1.r.tuiles.alpha.qualite === '720p60'
     && ['alpha', 'bravo', 'charlie'].every((ch) => q1.r.tuiles[ch].auto === false && q1.r.tuiles[ch].lecteur === true)
     && /[?&]quality=480p30(&|$)/.test(q1.url) && poses === 1,
     JSON.stringify({ cible: q1.r.qualiteCible, q: Object.fromEntries(Object.entries(q1.r.tuiles).map(([k, t]) => [k, [t.qualite, t.auto, t.lecteur]])),
                      url: q1.url.split('?')[1], poses }));
  ok('…et la latence de chaque lecteur est relevée, avec l\'écart entre le plus en avance et le plus en retard',
     q1.r.tuiles.alpha.latence === 2 && q1.r.tuiles.bravo.latence === 3.5 && q1.r.tuiles.charlie.latence === 2.4
     && q1.r.ecartLatence === 1.5 && q1.r.tuiles.alpha.tampon === 1.8,
     JSON.stringify({ l: Object.fromEntries(Object.entries(q1.r.tuiles).map(([k, t]) => [k, [t.latence, t.tampon]])), ecart: q1.r.ecartLatence }));
  // ── L'onglet caché : pas de spectateur fantôme ─────────────────────────────
  const joue = (chaine) => page.frames().find((f) => f.url().includes('channel=' + chaine))
    ?.evaluate(() => !document.getElementById('v').paused).catch(() => null);
  const cacher = (oui) => page.evaluate((o) => {
    if (o) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else {
      delete document.hidden;
      delete document.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, oui);
  await cacher(true);
  await wait(page, 500);
  const cache = { alpha: await joue('alpha'), bravo: await joue('bravo'), charlie: await joue('charlie') };
  await cacher(false);
  await wait(page, 500);
  const revu = { alpha: await joue('alpha'), bravo: await joue('bravo'), charlie: await joue('charlie') };
  const r6 = await etatDe();
  /* Mutants — rien de mis en pause, la tuile qui a le son mise en pause elle
     aussi, les tuiles jamais relancées au retour. */
  ok('onglet caché : les tuiles muettes s\'arrêtent, celle qui a le son continue ; au retour, toutes rejouent',
     cache.alpha === false && cache.bravo === false && cache.charlie === true
     && revu.alpha === true && revu.bravo === true && revu.charlie === true && r6.pausesCachees === 2,
     JSON.stringify({ cache, revu, pausesCachees: r6.pausesCachees }));

  // ── Une fenêtre d'ordinateur portable : le banc, et aucun lecteur rechargé ─
  const ids = async () => Object.fromEntries(await Promise.all(['alpha', 'bravo', 'charlie'].map(async (ch) => {
    const f = page.frames().find((x) => x.url().includes('channel=' + ch) && !x.isDetached());
    return [ch, f ? await f.evaluate(() => window.__id).catch(() => null) : null];
  })));
  const avantIds = await ids();
  /* 1366 × 658 : la fenêtre d'un écran de 1366 × 768. AVEC le chat, une
     seule tuile tiendrait ; SANS, deux. La salle prend le plus de streams :
     deux tuiles, pas de chat, et le troisième stream au banc. */
  await page.setViewportSize({ width: 1366, height: 658 });
  await attendre(page, () => document.querySelectorAll('#tse-salle .tse-salle__remplacant').length > 0, 5000);
  const s7 = await lireSalle();
  const r7 = await etatDe();
  const apresIds = await ids();
  const restees = s7.tuiles.map((t) => t.chaine);
  /* Mutants — la grille qui ne se refait pas, qui passe sous le minimum, qui
     garde le chat au prix d'un stream, qui sort la tuile qui a le son, ou qui
     recharge les lecteurs qui restent en les déplaçant dans le document. */
  /* SANS CHAT NON PLUS, PLUS DE LIGNE (4.24.0.10) — SIGNALÉ : « la marge du
     haut » restait quand on retirait le chat. Le titre et « Afficher le chat »
     vont dans une pastille posée sur la scène ; la scène part du haut.
     Mutants — la pastille jamais montrée, la ligne revenue. */
  /* Et le son, sans chat pour le dire, dans la pastille (4.24.0.27). Mutant —
     la pastille muette sur le son. */
  ok('sans chat, plus de ligne non plus : le titre, le son et « Afficher le chat » dans une pastille, la scène dès le haut',
     s7.ligneTete === true && s7.titreDans === 'tete' && s7.boutonDans === 'tete'
     && s7.boutonTexte === 'Afficher le chat' && s7.scene.y === 50 && s7.pastilleSon === `Son de ${r7.son}`
     && s1.pastilleSon === null,
     JSON.stringify({ pastille: s7.ligneTete, titre: s7.titreDans, bouton: [s7.boutonDans, s7.boutonTexte], scene: s7.scene,
                      son: [s7.pastilleSon, r7.son, s1.pastilleSon] }));
  /* LA PLUS PROCHE EN PROPORTION (4.24.0.10). Tuiles de 549 × 308 : pour
     alpha (160, 480, 720, 1080), 160p est à 148 px et 480p à 172 — mais 160p
     serait agrandie près de deux fois, 480p réduite d'un tiers. 480p, et un
     cran au-dessus : 720p reste, sans nouvelle pose. Mutant — l'écart en
     pixels : 160p, et 480p un cran au-dessus. */
  // Le temps qu'un relevé porte l'ordre, et qu'un autre en rapporte l'effet.
  await wait(page, 3500);
  const r7q = await etatDe();
  const posesApres = await page.frames().find((f) => f.url().includes('channel=alpha') && !f.isDetached())
    ?.evaluate(() => window.__lecteur.poses).catch(() => null);
  ok('fenêtre de portable : la qualité suit la nouvelle hauteur, la plus proche en proportion, sans reposer ce qui n\'a pas changé',
     r7q.qualiteCible === 308 && r7q.tuiles.alpha?.qualite === '720p60' && r7q.tuiles.charlie?.qualite === '480p30'
     && posesApres === 1,
     JSON.stringify({ cible: r7q.qualiteCible, alpha: r7q.tuiles.alpha?.qualite, charlie: r7q.tuiles.charlie?.qualite, posesApres }));
  ok('fenêtre de portable : deux streams plutôt que le chat, le troisième au banc, le son gardé, rien de rechargé',
     s7.tuiles.length === 2 && s7.banc.length === 1 && s7.chatVisible === false && s7.chats.length === 0
     && r7.chatMasque === true && r7.chatVoulu === 'auto' && restees.includes('charlie')
     && grilleSaine(s7) && restees.every((ch) => apresIds[ch] !== null && apresIds[ch] === avantIds[ch]),
     JSON.stringify({ tuiles: s7.tuiles.map((t) => [t.chaine, t.l, t.h]), banc: s7.banc, chat: s7.chatVisible,
                      grille: r7.grille, avantIds, apresIds }));

  /* UNE FENÊTRE BASSE : c'est la hauteur, cette fois, qui borne les tuiles —
     et le banc en prend sa part. 1846 × 466 : deux tuiles, le chat, un
     remplaçant ; la grille doit se calculer SUR la hauteur que le banc lui
     laisse (590 × 331), sans quoi ses tuiles (618 × 347) débordent de la
     scène. Mutant — la place du banc jamais retirée à la grille.
     466 ET PLUS 506 depuis la 4.24.0.9 : la salle n'a plus de ligne d'en-tête
     quand le chat est là, et à 506 ses quarante pixels rendus laissaient la
     largeur borner les tuiles — la fenêtre ne mesurait plus le banc. */
  await page.setViewportSize({ width: 1846, height: 466 });
  await attendre(page, () => window.tse.salle.rapport().chatMasque === false, 5000);
  const sBasse = await lireSalle();
  const rBasse = await etatDe();
  ok('fenêtre basse : la grille se calcule sur la hauteur que le banc lui laisse, et tient dans la scène',
     sBasse.tuiles.length === 2 && sBasse.banc.length === 1 && sBasse.chatVisible === true
     && rBasse.grille === '2×1 · 590×331' && grilleSaine(sBasse),
     JSON.stringify({ grille: rBasse.grille, scene: sBasse.scene, tuiles: sBasse.tuiles.map((t) => [t.chaine, t.l, t.h, t.bas]) }));
  await page.setViewportSize({ width: 1366, height: 658 });
  await attendre(page, () => window.tse.salle.rapport().chatMasque === true, 5000);
  const s7b = await lireSalle();

  // Un clic sur le banc : ce stream entre dans la grille, avec le son.
  const choisi = s7b.banc[0];
  await cliquer(`#tse-salle .tse-salle__remplacant[data-tse-salle-chaine="${choisi}"]`);
  await attendre(page, (ch) => window.tse.salle.rapport().tuiles?.[ch]?.muet === false, 8000, choisi);
  const r8 = await etatDe();
  const s8 = await lireSalle();
  /* Mutants — le banc qui ne fait rien, le remplacé qui garde sa place, le
     nouveau venu sans le son. */
  ok('un clic sur le banc fait entrer ce stream dans la grille, avec le son ; le remplacé passe au banc',
     r8.son === choisi && s8.tuiles.some((t) => t.chaine === choisi) && !s8.banc.includes(choisi)
     && s8.tuiles.length + s8.banc.length === 3 && r8.remplacements === 1 && grilleSaine(s8),
     JSON.stringify({ choisi, r8: { son: r8.son, banc: r8.banc }, tuiles: s8.tuiles.map((t) => t.chaine), banc: s8.banc }));

  // ── Le bouton du chat : retirer le chat, puis le forcer ──────────────────
  await page.setViewportSize({ width: 1920, height: 1080 });
  await attendre(page, () => document.querySelectorAll('#tse-salle .tse-salle__tuile').length === 3
    && document.querySelectorAll('#tse-salle iframe[name="tse-salle-chat"]').length === 1, 5000);
  const avantBouton = await lireSalle();
  await cliquer('#tse-salle .tse-salle__bouton-chat');
  const sansChat = { salle: await lireSalle(), rapport: await etatDe() };
  await cliquer('#tse-salle .tse-salle__bouton-chat');
  const avecChat = { salle: await lireSalle(), rapport: await etatDe() };
  /* Mutants — le bouton qui ne fait rien, ou dont le choix est écrasé par le
     calcul automatique ; le chat retiré mais laissé chargé. */
  // Remis sur le chat choisi plus haut (4.24.0.27) — sur celui du son, si aucun ne l'est.
  ok('« Masquer le chat » retire le chat — déchargé, pas seulement caché —, « Afficher le chat » le remet sur le chat choisi',
     avantBouton.tuiles.length === 3 && avantBouton.chatVisible === true
     && sansChat.salle.chatVisible === false && sansChat.salle.chats.length === 0 && sansChat.rapport.chatVoulu === 'non'
     && sansChat.salle.tuiles.length === 3 && grilleSaine(sansChat.salle)
     && avecChat.salle.chatVisible === true && avecChat.rapport.chatVoulu === 'oui'
     && avecChat.salle.chats.join() === `https://www.twitch.tv/embed/${avecChat.rapport.chatChoisi || avecChat.rapport.son}/chat`
     && avecChat.rapport.chatChoisi === 'charlie',
     JSON.stringify({ sansChat: { v: sansChat.salle.chatVisible, n: sansChat.salle.chats.length, c: sansChat.rapport.chatVoulu },
                      avecChat: { v: avecChat.salle.chatVisible, chats: avecChat.salle.chats, son: avecChat.rapport.son } }));

  // ── Fermer : Échap ; la page reprend ─────────────────────────────────────
  await page.keyboard.press('Escape');
  const ferme = await page.evaluate(() => ({
    boite: !!document.getElementById('tse-salle'),
    cadres: document.querySelectorAll('iframe[name="tse-salle"], iframe[name="tse-salle-chat"]').length,
    rapport: window.tse.salle.rapport(),
  }));
  await wait(page, 400);
  const videoRendue = await page.evaluate(() => !document.getElementById('video-page').paused);
  /* Mutants — Échap ignoré, la boîte ou ses lecteurs laissés, le bilan perdu,
     la vidéo de la page jamais rendue. */
  ok('Échap ferme la salle : plus rien d\'elle dans la page, son bilan reste, la vidéo de la page reprend',
     ferme.boite === false && ferme.cadres === 0 && ferme.rapport.ouverte === false
     && ferme.rapport.fermeture === 'echap' && ferme.rapport.pagePausee === 1 && videoRendue === true,
     JSON.stringify({ ferme, videoRendue }));

  // Changer de page ferme la salle.
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'bravo'));
  await page.evaluate(() => history.pushState({}, '', '/une-autre-page'));
  await attendre(page, () => !document.getElementById('tse-salle'), 5000);
  const nav = await page.evaluate(() => ({ boite: !!document.getElementById('tse-salle'),
    fermeture: window.tse.salle.rapport().fermeture }));
  /* Mutant — le pas de la salle qui ne regarde pas l'adresse : elle
     resterait posée sur une page qui n'est plus celle où on l'a ouverte. */
  ok('changer de page ferme la salle', nav.boite === false && nav.fermeture === 'navigation', JSON.stringify(nav));

  /* LE LECTEUR CHERCHÉ UNE MINUTE, PAS PLUS (4.24.0.10). « tardif » monte le
     sien après l'ouverture : le pont le trouve quand même. Un second
     « tardif », dont l'horloge a sauté d'une minute avant qu'il ne se monte,
     n'est plus cherché : quand Twitch a changé son arbre, le parcourir à
     chaque relevé ne coûterait que du temps. Mutants — la recherche sans
     borne ; une recherche unique, qui manquerait le lecteur monté tard. */
  const cadreTardif = () => page.frames().find((f) => f.url().includes('channel=tardif') && !f.isDetached());
  const lecteurTardif = () => page.evaluate(() => window.tse.salle.rapport().tuiles?.tardif?.lecteur ?? null);
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'tardif'));
  await attendre(page, () => window.tse.salle.rapport().tuiles?.tardif?.lecteur === false, 8000);
  const avantMontage = await lecteurTardif();
  await cadreTardif()?.evaluate(() => window.__monter()).catch(() => null);
  await attendre(page, () => window.tse.salle.rapport().tuiles?.tardif?.lecteur === true, 5000);
  const monteTard = await lecteurTardif();
  await page.keyboard.press('Escape');
  await attendre(page, () => !document.getElementById('tse-salle'), 5000);
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'tardif'));
  await attendre(page, () => window.tse.salle.rapport().tuiles?.tardif?.lecteur === false, 8000);
  await cadreTardif()?.evaluate(() => {
    const maintenant = Date.now.bind(Date);
    Date.now = () => maintenant() + 61_000;
    window.__monter();
  }).catch(() => null);
  await wait(page, 2500);
  const horsDelai = await lecteurTardif();
  await page.keyboard.press('Escape');
  ok('le lecteur de Twitch est cherché une minute : trouvé monté tard, plus cherché passé ce délai',
     avantMontage === false && monteTard === true && horsDelai === false,
     JSON.stringify({ avantMontage, monteTard, horsDelai }));

  // ── Le pont, dans son rôle de salle, se tait ailleurs ─────────────────────
  const lecteurRenard = lecteur.replace('/cadres.test.js', '/cadres.firefox.test.js')
    .replace('/adblock.test.js', '/adblock.firefox.test.js');
  await page.route((url) => url.hostname === 'player.twitch.tv' && url.searchParams.get('channel') === 'renard',
    (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: lecteurRenard }));
  await page.route('https://tiers.example/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html><body>
      <iframe name="tse-salle" id="tiers" src="https://player.twitch.tv/?channel=tiers&parent=tiers.example"></iframe>
      <iframe name="tse-salle" id="renard" src="https://player.twitch.tv/?channel=renard&parent=tiers.example"></iframe>
      <script>
        window.__recus = 0;
        addEventListener('message', (e) => { if (e.data && e.data.tse === 'tse:salle-etat') window.__recus++; });
      </script>
    </body></html>` }));
  await page.goto('https://tiers.example/');
  await wait(page, 1500);
  await page.evaluate(() => {
    for (const id of ['tiers', 'renard']) {
      for (const ordre of ['son', 'pause']) {
        document.getElementById(id).contentWindow.postMessage({ tse: 'tse:salle-ordre', ordre }, '*');
      }
    }
  });
  await wait(page, 2500);
  const recus = await page.evaluate(() => window.__recus);
  const clics = async (canal) => {
    const f = page.frames().find((x) => x.url().includes('channel=' + canal));
    try { return await f.evaluate(() => ({ clics: window.__clics, muet: document.getElementById('v').muted,
                                           joue: !document.getElementById('v').paused })); }
    catch { return null; }
  };
  const cTiers = await clics('tiers'), cRenard = await clics('renard');
  /* Mutants — le contrôle du parent retiré ; celui de l'origine d'un ordre
     retiré (sous Firefox, où le nom seul éveille le pont, le site tiers
     couperait la lecture et rendrait le son). */
  ok('le nom de la salle sur un site tiers : aucun état ne lui parvient, aucun ordre n\'est suivi — Firefox compris',
     recus === 0 && !!cTiers && cTiers.clics.son === 0 && cTiers.clics.lecture === 0 && cTiers.muet === true
     && !!cRenard && cRenard.clics.son === 0 && cRenard.clics.lecture === 0 && cRenard.muet === true && cRenard.joue === true,
     JSON.stringify({ recus, cTiers, cRenard }));
  await page.close();
});

/* ═════════ LE NŒUD SUR LA BARRE — LA SALLE EN UN CLIC ═════════════════════
   PHASE 1 DU MULTISTREAM, DEUXIÈME ÉTAPE (4.24.0.7). Le compteur « ▶ 3 » posé
   au milieu de chaque barre de co-stream ouvre la salle avec les chaînes de la
   barre. Tout ce qu'il promet se mesure ici :
     — SA PLACE, au pixel : au milieu de la barre, sur son bord gauche, à sa
       couleur, entier dans une liste qui ne déborde pas ;
     — SON CALQUE, hors des cartes : le survoler n'ouvre pas l'aperçu, le
       cliquer ne suit pas le lien de la carte ;
     — UN INTERRUPTEUR : un clic ouvre, un second referme, et l'état enfoncé
       suit la salle quelle que soit la façon de la fermer ;
     — RIEN QUI BOUCLE : un balayage le pose, et aucun balayage n'en naît ;
     — IL SUIT LA BARRE sans balayage quand la section change de taille — le
       cas qu'aucun observateur de la barre ne voit ;
     — une barre qui perd un membre, le réglage, la barre réduite, le rapport.

   LES CONSTANTES DE PRODUCTION, comme au scénario 156 : à la cadence du banc,
   les balayages légitimes masqueraient la boucle qu'on cherche, et un
   placement qui ne tiendrait qu'aux balayages passerait pour le suivi. */
scenario('176. Le curseur de la salle — sur la barre au pixel, un interrupteur, sans boucle', async () => {
  /* SUR LA PAGE DE LA SALLE (4.24.0.8) : le nœud y ouvre la salle sur place.
     D'ailleurs, il y mène d'abord — c'est le scénario 177 qui l'éprouve. */
  const { page, ratees } = await pageVariante([
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
  ], null, '/directory');
  ok('la variante porte le réveil, la fraîcheur et le relevé de production',
     ratees.length === 0, JSON.stringify(ratees));
  // Une fenêtre de bureau : les trois streams d'une barre tiennent dans la salle.
  await page.setViewportSize({ width: 1920, height: 1080 });
  // Les lecteurs et le chat de la salle : des pages vides suffisent ici.
  await page.route('https://player.twitch.tv/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' }));
  await page.route('https://www.twitch.tv/embed/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }));
  /* LA LISTE NE DÉBORDE PAS, comme celle de Twitch : un nœud posé un pixel à
     gauche de la carte y serait rogné. Réduite, elle a la largeur d'un avatar. */
  await page.addStyleTag({ content: '#side-nav { width: 240px; overflow-x: hidden; }'
    + ' #root.side-nav--collapsed #side-nav { width: 50px; }' });
  /* DEUX CO-STREAMS SUIVIS, trois et deux membres, entre deux chaînes seules :
     « fjord » au-dessus de tout (c'est elle qu'on fera grandir), « gypse »
     sous tout. Les audiences les rangent sans ambiguïté, propres ou combinées.
     LES DÉBUTS SONT CHOISIS POUR LE TRI PAR DURÉE : « cirrus » a démarré bien
     après les autres (mais au-delà des dix minutes du rouge), et ce tri la
     détachera de sa barre ; celle du duo s'y retournera. */
  await page.evaluate(() => {
    const il = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const c = (id, v, min) => ({ id, createdAt: il(min), viewers: v, game: 'Valheim', tags: [] });
    window.__fx = { fjord: c('7601', 30000, 180), astra: c('7611', 9000, 60), boreal: c('7612', 8900, 59),
                    cirrus: c('7613', 8800, 20), delta: c('7621', 5000, 58), eole: c('7622', 4900, 57),
                    gypse: c('7631', 1000, 120) };
    const trio = [['7611', 'astra', 9000], ['7612', 'boreal', 8900], ['7613', 'cirrus', 8800]]
      .map(([id, login, viewers]) => ({ id, login, viewers, combined: 26700 }));
    const duo = [['7621', 'delta', 5000], ['7622', 'eole', 4900]]
      .map(([id, login, viewers]) => ({ id, login, viewers, combined: 9900 }));
    window.__gs = {};
    for (const g of trio) window.__gs[g.id] = { hostId: '7611', hostLogin: 'astra', guests: trio };
    for (const g of duo) window.__gs[g.id] = { hostId: '7621', hostLogin: 'delta', guests: duo };
    for (const [l, v] of [['fjord', '30 k'], ['astra', '26,7 k'], ['boreal', '26,7 k'], ['cirrus', '26,7 k'],
                          ['delta', '9,9 k'], ['eole', '9,9 k'], ['gypse', '1 000']]) {
      window.__addCard(l, 'Valheim', v);
    }
  });
  // Le voile levé : tant qu'il est là, la barre est transparente aux clics.
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && document.querySelectorAll('.side-nav-card.tse-costream').length === 5
    && document.querySelectorAll('#tse-noeuds .tse-noeud').length === 2, 15_000);
  await wait(page, 300);

  const lire = () => page.evaluate(() => {
    const carte = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    const nav = document.getElementById('side-nav').getBoundingClientRect();
    const couche = document.getElementById('tse-noeuds');
    // Le prochain élément RENDU : l'en-tête de Twitch, masqué, n'a pas de place.
    let suivant = couche ? couche.nextElementSibling : null;
    while (suivant && !suivant.getClientRects().length) suivant = suivant.nextElementSibling;
    /* SA BARRE : la suite de cartes jointes qui part de sa première chaîne —
       une seule carte pour le nœud d'une carte seule (4.24.0.33), dont les
       autres chaînes ne sont pas sur la barre. */
    const affichees = [...document.querySelectorAll('.side-nav-card')]
      .filter((c) => getComputedStyle(c).display !== 'none' && !c.parentElement.closest('.side-nav-card'));
    const barreDe = (premiere) => {
      const run = [premiere];
      for (let i = affichees.indexOf(premiere); i >= 0 && affichees[i].classList.contains('tse-costream-join-bottom')
           && affichees[i + 1]; i++) run.push(affichees[i + 1]);
      return run;
    };
    const noeuds = [...document.querySelectorAll('#tse-noeuds .tse-noeud')].map((n) => {
      const membres = n.dataset.tseNoeud.split(' ');
      // Une carte partie — un nœud en retard sur sa barre : rien à mesurer.
      if (!carte(membres[0])) return { membres, orpheline: true };
      const run = barreDe(carte(membres[0]));
      const cartes = [run[0], run[run.length - 1]];
      const haut = cartes[0].getBoundingClientRect();
      const bas = cartes[1].getBoundingClientRect();
      const r = n.getBoundingClientRect();
      const cs = getComputedStyle(n);
      const cy = (r.top + r.bottom) / 2;
      const touche = document.elementFromPoint(r.left + 3, cy);
      const etq = n.querySelector('.tse-noeud__etiquette--barre');
      return {
        membres, logins: run.map((c) => c.dataset.tseLogin),
        /* CE QUE LE CURSEUR MONTRE (4.24.0.34) : étiré en pilule ou non, et
           son texte — dans la pilule, visible ou transparent. */
        pilule: n.classList.contains('tse-noeud--intention'),
        etiquette: getComputedStyle(etq).opacity,
        texte: etq.textContent,
        symbole: getComputedStyle(n.querySelector('.tse-noeud__symbole')).display,
        aria: n.getAttribute('aria-label'), presse: n.getAttribute('aria-pressed'),
        milieu: Math.round((cy - (haut.top + bas.bottom) / 2) * 10) / 10,
        gauche: Math.round((r.left - haut.left) * 10) / 10,
        entier: (touche === n || n.contains(touche)) && r.left >= nav.left && r.right <= nav.right,
        fond: cs.backgroundColor,
        encre: cs.color,
        barre: getComputedStyle(cartes[0], '::before').backgroundColor,
        reduit: n.classList.contains('tse-noeud--reduit'),
        /* LA GÉLULE (4.24.0.34) : neuf pixels sur dix-huit au repos, les coins
           arrondis de moitié. La taille du bouton, que l'échelle de la
           naissance ne change pas. */
        forme: `${n.offsetWidth}×${n.offsetHeight} `
          + [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(' '),
        largeur: r.width,
        // Le milieu de la gélule, étirée ou non : c'est là que le pointeur la prend.
        x: r.left + 4.5, y: cy, haut: Math.round(cy),
      };
    });
    return {
      noeuds, calques: document.querySelectorAll('#tse-noeuds').length,
      calque: couche ? { h: couche.getBoundingClientRect().height,
                         ecart: suivant ? suivant.getBoundingClientRect().top
                                          - couche.getBoundingClientRect().top : null,
                         affiche: getComputedStyle(couche).display } : null,
      ordre: [...document.querySelectorAll('.side-nav-card')]
        .filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin),
    };
  });
  // Le nœud de la barre où est la chaîne (pas celui d'une carte seule qui l'ouvrirait aussi).
  const noeud = (e, chaine) => e.noeuds.find((n) => (n.logins || []).includes(chaine));
  // Les gestes ne lèvent jamais : un nœud absent est un échec d'assertion,
  // pas une exception qui emporterait le scénario.
  const vers = async (n) => { if (n && Number.isFinite(n.x)) await page.mouse.move(n.x, n.y); };
  const e1 = await lire();
  const t1 = noeud(e1, 'astra'), d1 = noeud(e1, 'delta');
  /* Mutants — le milieu pris sur la première carte seule, le bord gauche
     décalé hors de la liste (rogné), la couleur par défaut au lieu de celle
     de la barre, le calque qui prend de la hauteur ; la pilule étirée au
     repos, ou son texte qui s'y voit (4.24.0.34 : « visible mais pas
     omniprésent ») ; la languette de la 4.24.0.33 revenue à la place de la
     gélule. L'ENCRE : le noir de Twitch sur ces deux couleurs de la palette. */
  const gelule = (n) => !!n && n.forme === '9×18 4.5px 4.5px 4.5px 4.5px' && !n.pilule && n.etiquette === '0';
  ok('un curseur par barre, au milieu de la barre et sur son bord gauche, entier, à sa couleur : une gélule au repos, le symbole seul',
     e1.calques === 1 && e1.noeuds.length === 2 && !!t1 && !!d1
     && t1.membres.join() === 'astra,boreal,cirrus' && d1.membres.join() === 'delta,eole'
     && gelule(t1) && gelule(d1)
     && e1.noeuds.every((n) => Math.abs(n.milieu) <= 1 && Math.abs(n.gauche) <= 0.5 && n.entier
       && n.fond === n.barre && n.encre === 'rgb(14, 14, 16)' && n.presse === 'false' && n.symbole !== 'none')
     && t1.fond !== d1.fond && e1.calque.h === 0 && e1.calque.ecart === 0,
     JSON.stringify(e1));
  /* Ce que lit un lecteur d'écran : les chaînes, en toutes lettres. */
  ok('son nom accessible dit les chaînes qu\'il ouvre',
     /astra/.test(t1?.aria) && /boreal/.test(t1?.aria) && /cirrus/.test(t1?.aria) && /ensemble/.test(t1?.aria),
     t1?.aria);

  /* SUR LE TRAIT, OÙ QU'IL SOIT (4.24.0.33). Le rond de la 4.24.0.10 se
     centrait sur le trait quand la liste lui laissait de la place à gauche de
     la carte, et s'appuyait sinon sur le bord de la liste. Le curseur part du
     trait, toujours : une marge intérieure de 10 px dans la barre du décor
     décale la carte, et il la suit. Mutant — l'ancien placement, centré sur
     le trait (hors de la carte ici). */
  // Un style ne relance pas de balayage : on en demande un, qui replace.
  await page.evaluate(() => { document.getElementById('side-nav').style.paddingLeft = '10px'; window.tse.rescan(); });
  await wait(page, 600);
  const decale = await lire();
  await page.evaluate(() => { document.getElementById('side-nav').style.removeProperty('padding-left'); window.tse.rescan(); });
  await wait(page, 600);
  ok('la gélule part du trait, et le suit quand la liste décale la carte',
     decale.noeuds.length === 2 && decale.noeuds.every((n) => Math.abs(n.gauche) <= 0.5 && n.entier && gelule(n)),
     JSON.stringify(decale.noeuds.map((n) => [n.membres[0], n.forme, n.gauche, n.entier])));

  // ── Le survol : la pilule, et pas l'aperçu ────────────────────────────────
  await vers(t1);
  await wait(page, 900);
  // Visible : l'aperçu fermé reste dans la page, masqué (data-tse-visible).
  const survol = await page.evaluate(() => ({
    apercu: !!document.querySelector('.tse-preview[data-tse-visible="true"]') }));
  const e2 = await lire();
  /* LA PRÉMISSE : le même geste sur la carte ouvre bien l'aperçu — sans elle,
     « pas d'aperçu » serait vrai d'un décor qui n'en ouvre jamais. */
  const boite = await page.evaluate(() => {
    const r = document.querySelector('.side-nav-card[data-tse-login="boreal"]').getBoundingClientRect();
    return { x: r.left + r.width * 0.7, y: r.top + r.height / 2 };
  });
  await page.mouse.move(boite.x, boite.y);
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 4000);
  const surCarte = await page.evaluate(() => !!document.querySelector('.tse-preview[data-tse-visible="true"]'));
  await page.mouse.move(900, 700);
  await attendre(page, () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 4000);
  /* Mutants — le curseur posé DANS la carte : son survol ouvrirait
     l'aperçu ; la pilule qui ne s'étire pas, ou n'y écrit rien. */
  ok('survolé, il s\'étire en pilule et dit « Regarder les 3 » ; l\'aperçu, que la carte ouvre, reste fermé',
     survol.apercu === false && surCarte === true
     && noeud(e2, 'astra')?.pilule === true && noeud(e2, 'astra')?.etiquette === '1'
     && noeud(e2, 'astra')?.texte === 'Regarder les 3' && noeud(e2, 'astra')?.largeur > 40,
     JSON.stringify({ survol, surCarte, astra: noeud(e2, 'astra') }));

  // ── L'interrupteur ────────────────────────────────────────────────────────
  const salle = () => page.evaluate(() => ({
    ouverte: !!document.getElementById('tse-salle'),
    chaines: [...document.querySelectorAll('#tse-salle .tse-salle__tuile, #tse-salle .tse-salle__remplacant')]
      .map((t) => t.dataset.tseSalleChaine),
    rapport: window.tse.salle.rapport(),
    presses: Object.fromEntries([...document.querySelectorAll('.tse-noeud')]
      .map((n) => [n.dataset.tseNoeud.split(' ')[0], n.getAttribute('aria-pressed')])),
    chemin: location.pathname,
  }));
  const cliquerNoeud = async (premier) => {
    const n = noeud(await lire(), premier);
    if (n && Number.isFinite(n.x)) await page.mouse.click(n.x, n.y);
    await wait(page, 300);
  };
  await cliquerNoeud('astra');
  const o1 = await salle();
  /* Mutants — le clic qui ne fait rien, qui ouvre les chaînes dans un autre
     ordre que la barre, qui suit le lien de la carte ; l'état jamais enfoncé. */
  ok('un clic ouvre la salle avec les chaînes de la barre, dans son ordre, sans quitter la page',
     o1.ouverte && o1.chaines.join() === 'astra,boreal,cirrus' && o1.rapport.origine === 'noeud'
     && o1.rapport.son === 'astra' && o1.presses.astra === 'true' && o1.presses.delta === 'false'
     && o1.chemin === '/directory',
     JSON.stringify(o1));
  await cliquerNoeud('astra');
  const o2 = await salle();
  /* Mutant — le second clic qui rouvre la salle (et recharge ses lecteurs). */
  ok('un second clic la referme, et le nœud se relève',
     !o2.ouverte && o2.rapport.fermeture === 'noeud'
     && o2.presses.astra === 'false' && o2.presses.delta === 'false',
     JSON.stringify(o2));

  await cliquerNoeud('astra');
  await page.keyboard.press('Escape');
  await wait(page, 200);
  const o3 = await salle();
  await cliquerNoeud('astra');
  await cliquerNoeud('delta');
  const o4 = await salle();
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 200);
  const o5 = await salle();
  /* Mutants — l'état relu au clic seulement (Échap et la console le
     laisseraient enfoncé), la salle d'une autre barre prise pour la sienne. */
  ok('l\'état enfoncé suit la salle : Échap, une autre barre, la console',
     !o3.ouverte && o3.rapport.fermeture === 'echap' && o3.presses.astra === 'false'
     && o4.ouverte && o4.chaines.join() === 'delta,eole' && o4.presses.delta === 'true' && o4.presses.astra === 'false'
     && !o5.ouverte && o5.presses.delta === 'false' && o5.presses.astra === 'false',
     JSON.stringify({ o3: o3.presses, o4: [o4.chaines, o4.presses], o5: o5.presses }));

  /* LE CALAGE PAR LE SON (4.24.0.17, 4.24.0.21) : une salle ouverte par le
     nœud le lance, réglage allumé — l'écoute avec. Réglage coupé : pas de
     calage ; rallumé, il démarre ; recoupé, il s'arrête, l'écoute avec. La
     console, elle, n'en lance pas (cf. le 179). Mutants — le calage jamais
     lancé à l'ouverture ; lancé malgré le réglage ; le réglage qui ne
     l'arrête pas ; ni ne le relance. */
  const auto1 = o1.rapport.calage, auto2 = o2.rapport.calage;
  await page.evaluate(() => window.tse.options.poser('salleAuto', false));
  await cliquerNoeud('astra');
  const sansAuto = (await salle()).rapport.calage;
  await page.evaluate(() => window.tse.options.poser('salleAuto', true));
  const rallume = (await salle()).rapport;
  await page.evaluate(() => window.tse.options.poser('salleAuto', false));
  const recoupe = (await salle()).rapport;
  await page.evaluate(() => { window.tse.options.poser('salleAuto', true); window.tse.salle.fermer(); });
  ok('ouverte par le nœud, la salle lance le calage par le son — et le réglage le coupe, le relance',
     /^actif/.test(auto1?.etat || '') && auto1?.origine === 'ouverture' && o1.rapport.ecoute?.actif === true
     && auto2?.etat === 'arrêté : salle fermée' && sansAuto === null
     && /^actif/.test(rallume.calage?.etat || '') && rallume.calage?.origine === 'reglage' && rallume.ecoute?.actif === true
     && recoupe.calage?.etat === 'arrêté : réglage' && recoupe.ecoute?.actif === false,
     JSON.stringify({ auto1, auto2, sansAuto, rallume: [rallume.calage, rallume.ecoute?.actif], recoupe: [recoupe.calage, recoupe.ecoute?.actif] }));

  // ── Rien qui boucle ───────────────────────────────────────────────────────
  /* UNE ACCALMIE : une seconde et demie sans balayage, dix secondes au plus
     pour l'obtenir — le démarrage et le relevé des abonnements ont droit à
     leur activité ; une boucle n'en laisse jamais. */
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
  /* Mutants — le nœud rattaché au calque, ou le calque replacé en tête de
     section, à chaque balayage : chaque fois un enfant ajouté, chaque fois
     un balayage de plus. */
  ok('posés, les nœuds n\'entretiennent aucun balayage',
     calme.atteint && b1 - b0 <= 1, JSON.stringify({ calme, balayages: b1 - b0 }));

  // ── La section grandit sans balayage : le nœud suit ───────────────────────
  /* UN ESSAI SANS BALAYAGE, jusqu'à quatre tentatives : le réveil de
     production passe toutes les cinq secondes, et un balayage tombé dans la
     fenêtre ferait le travail à la place du suivi. L'essai retenu est le
     premier où le compteur n'a pas bougé. */
  const fjord = (px) => page.evaluate((v) => {
    const c = document.querySelector('.side-nav-card[data-tse-login="fjord"]');
    if (!c) return;
    if (v) c.style.paddingTop = v; else c.style.removeProperty('padding-top');
  }, px);
  const balayages = () => page.evaluate(() => window.tse.panneau.rapport().page.balayages.total);
  let avantPousse = null, apresPousse = null, propre = false, essais = 0;
  while (!propre && essais < 4) {
    essais += 1;
    avantPousse = await lire();
    const bA = await balayages();
    await fjord('40px');
    await wait(page, 400);
    apresPousse = await lire();
    propre = (await balayages()) === bA;
    await fjord(null);
    await wait(page, 400);
  }
  /* Mutant — le placement rejoué aux balayages seulement : le nœud resterait
     quarante pixels au-dessus de sa barre. */
  ok('la section grandit sans balayage : les nœuds descendent avec leur barre',
     propre && apresPousse.noeuds.length === 2
     && apresPousse.noeuds.every((n) => Math.abs(n.milieu) <= 1)
     && noeud(apresPousse, 'astra')?.haut - noeud(avantPousse, 'astra')?.haut >= 39,
     JSON.stringify({ propre, essais, avant: avantPousse.noeuds.map((n) => [n.haut, n.milieu]),
                      apres: apresPousse.noeuds.map((n) => [n.haut, n.milieu]) }));

  // ── Un tri détache un membre, un autre retourne une barre ─────────────────
  await page.evaluate(() => document.querySelector('#tse-sort-row [data-tse-sort-mode="uptime"]')?.click());
  await attendre(page, () => [...document.querySelectorAll('.tse-noeud')]
    .some((n) => n.dataset.tseNoeud === 'boreal astra')
    && [...document.querySelectorAll('.tse-noeud')].some((n) => n.dataset.tseNoeud.startsWith('cirrus ')), 5000);
  await wait(page, 300);
  const e5 = await lire();
  const e5duo = noeud(e5, 'delta'), e5c = noeud(e5, 'cirrus');
  /* Mutants — le curseur d'une barre disparue jamais retiré (il dirait
     encore « 3 » et ouvrirait une chaîne partie) ; le curseur gardé dans son
     ancien ordre (il ouvrirait la salle à l'envers de la barre). « cirrus »,
     DÉTACHÉE, A SA BARRE — d'une carte, à la couleur de son groupe — ET SON
     CURSEUR au milieu (4.24.0.33 ; un « ▶ » sur l'avatar depuis la
     4.24.0.28), qui l'ouvre avec ceux qui diffusent de sa session. La
     barre restante, elle, offre tout le co-stream — « cirrus » diffuse —, et
     sa pilule dit « Les 2 suivis » (4.24.0.34). */
  ok('un tri détache « cirrus » : son ancien nœud part, la barre restante en compte deux ; le duo retourné suit son nouvel ordre ; « cirrus » a le sien sur sa barre',
     e5.ordre.slice(0, 5).join() === 'cirrus,eole,delta,boreal,astra'
     && e5.noeuds.length === 3 && e5.noeuds.every((n) => Math.abs(n.milieu) <= 1 && Math.abs(n.gauche) <= 0.5)
     && !e5.noeuds.some((n) => n.membres.length === 3 && n.logins.length === 3)
     && noeud(e5, 'astra')?.texte === 'Les 2 suivis' && noeud(e5, 'astra')?.membres.join() === 'boreal,astra'
     && e5duo?.membres.join() === 'eole,delta' && /eole.*delta/.test(e5duo?.aria)
     && e5c?.logins.join() === 'cirrus' && e5c?.membres.join() === 'cirrus,astra,boreal' && e5c?.texte === 'Regarder les 3'
     && e5c?.fond === noeud(e5, 'astra')?.fond,
     JSON.stringify({ ordre: e5.ordre, noeuds: e5.noeuds.map((n) => [n.membres, n.logins, n.texte, n.milieu, n.gauche, n.fond, n.aria]) }));

  // ── Le réglage : le système multistream (4.24.0.9) ────────────────────────
  // Une salle ouverte au moment où on le coupe : elle se ferme avec lui.
  await page.evaluate(() => window.tse.salle.ouvrir('astra', 'boreal'));
  await page.evaluate(() => window.tse.options.poser('salle', false));
  await wait(page, 300);
  const coupe = await lire();
  const salleCoupee = await page.evaluate(() => ({ ouverte: !!document.getElementById('tse-salle'),
    fermeture: window.tse.salle.rapport().fermeture }));
  // Un clic qui atteindrait quand même le nœud masqué n'ouvre rien.
  const clicMasque = await page.evaluate(async () => {
    document.querySelector('.tse-noeud')?.click();
    await new Promise((r) => setTimeout(r, 300));
    return { ouverte: !!document.getElementById('tse-salle'), chemin: location.pathname };
  });
  await page.evaluate(() => window.tse.options.poser('salle', true));
  await wait(page, 300);
  const remis = await lire();
  /* Mutants — la règle du réglage oubliée (les nœuds resteraient), la salle
     ouverte laissée quand le système est coupé. */
  ok('le réglage « Salle multistream » coupé : plus aucun nœud, la salle ouverte se ferme ; remis, les nœuds reviennent',
     coupe.calque?.affiche === 'none' && coupe.noeuds.every((n) => !n.entier)
     && salleCoupee.ouverte === false && salleCoupee.fermeture === 'reglage'
     && clicMasque.ouverte === false && clicMasque.chemin === '/directory'
     && !!remis.calque && remis.calque.affiche !== 'none' && remis.noeuds.length === 3 && remis.noeuds.every((n) => n.entier),
     JSON.stringify({ coupe: coupe.calque, salleCoupee, clicMasque, remis: remis.noeuds.map((n) => n.entier) }));

  // ── La barre réduite ──────────────────────────────────────────────────────
  await page.evaluate(() => {
    document.getElementById('root').classList.add('side-nav--collapsed');
    // Twitch reconstruit ses cartes en basculant : c'est cette mutation-là
    // qui porte la détection (cf. scénario 37).
    const d = document.createElement('div');
    document.getElementById('cards').appendChild(d);
    d.remove();
  });
  // La bascule relance un cycle, voile compris : on attend qu'il se lève.
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && [...document.querySelectorAll('.tse-noeud')].length === 3
    && [...document.querySelectorAll('.tse-noeud')].every((n) => n.classList.contains('tse-noeud--reduit')), 8000);
  await wait(page, 300);
  const e6 = await lire();
  await vers(noeud(e6, 'astra'));
  await wait(page, 300);
  const e7 = await lire();
  await page.mouse.move(900, 700);
  /* Mutant — le mode réduit ignoré (la pilule déborderait d'une barre large
     d'un avatar). */
  ok('barre réduite : la gélule seule, sans pilule même au survol, entière et sur sa barre',
     e6.noeuds.length === 3 && e6.noeuds.every((n) => n.reduit && n.symbole !== 'none' && !n.pilule && n.etiquette === '0'
       && n.entier && Math.abs(n.milieu) <= 1 && Math.abs(n.gauche) <= 0.5)
     && noeud(e7, 'astra')?.pilule === false && noeud(e7, 'astra')?.etiquette === '0',
     JSON.stringify({ e6: e6.noeuds, survol: noeud(e7, 'astra') }));

  // ── Le rapport ────────────────────────────────────────────────────────────
  const rap = await page.evaluate(() => window.tse.panneau.rapport().salle);
  /* Mutant — les clics jamais comptés. Sept : quatre sur le trio (ouvrir,
     refermer, ouvrir avant Échap, ouvrir), un sur le duo, celui qui ouvre la
     salle alignement automatique coupé (4.24.0.17), et celui qui atteint le
     nœud masqué, système coupé (4.24.0.9) — compté, sans effet. */
  /* Et ce qui dira, sur le vrai Twitch, si le calque décale la liste : la
     section du décor est une boîte ordinaire, l'écart est nul. */
  ok('le rapport compte les nœuds posés et les clics reçus, et mesure l\'écart du calque',
     rap.noeuds?.affiches === 2 && rap.noeuds?.seules === 1 && rap.noeuds?.clics === 7 && rap.ouverte === false && rap.fermeture === 'reglage'
     && /^block · gap /.test(rap.noeuds?.section) && rap.noeuds?.ecart === 0,
     JSON.stringify(rap.noeuds));
  await page.close();
});

/* ═════════ LA SALLE, APRÈS SON PREMIER RAPPORT RÉEL ═══════════════════════
   QUATRE RETOURS DE TERRAIN SUR LA 4.24.0.7, captures et rapport à l'appui,
   et ce scénario les tient tous (4.24.0.8) :
     — OUVERTE DEPUIS LA PAGE D'UN STREAMER, elle se posait par-dessus : son
       adresse restait, son lecteur vivait dessous. Le nœud mène désormais
       la salle sur « Parcourir », par une vraie navigation ;
     — LE SON ÉTAIT COUPÉ À L'ARRIVÉE : « son · deja · sans-effet ». Le
       lecteur de Twitch se remet en muet APRÈS l'apparition de sa vidéo ;
       le lecteur factice « tardif » fait de même, et « rebelle » se recoupe
       à chaque fois — la relance doit être bornée, et céder à l'utilisateur ;
     — À DEUX STREAMS, les marges restaient vides : le chat de l'autre y
       prend place, sauf si les deux chats sont un Chat partagé — « sa » et
       « sb » servent le même ;
     — LES MENUS DE LA BARRE DU HAUT S'OUVRAIENT COUPÉS : la salle se place
       sous elle, et au-dessus de la page. */
scenario('177. La salle — la page du stream quittée, le son tenu, deux chats, les menus de Twitch', async () => {
  const lecteur = `<!doctype html><html><body style="margin:0">
    <video id="v" autoplay muted playsinline style="width:320px;height:180px"></video>
    <button data-a-target="player-mute-unmute-button">son</button>
    <button data-a-target="player-play-pause-button">lecture</button>
    <div id="root"></div>
    <script>
      /* L'INSTANCE DU LECTEUR DE TWITCH, IMITÉE (4.24.0.10) : là où le pont
         la cherche — le composant qui porte « mediaPlayerInstance », sous la
         racine React de #root —, avec l'échelle de qualités d'une chaîne, et
         une latence. « alpha » n'a pas de 360p : c'est l'échelle RÉELLE que le
         pont doit lire, pas une échelle supposée. */
      (() => {
        const ch = new URLSearchParams(location.search).get('channel');
        const echelle = (ch === 'alpha' ? [160, 480, 720, 1080] : [160, 360, 480, 720, 1080])
          .map((h) => ({ name: h + (h >= 720 ? 'p60' : 'p30'), height: h, width: Math.round(h * 16 / 9),
                         framerate: h >= 720 ? 60 : 30 }));
        let courante = null, auto = true;
        window.__lecteur = { poses: 0,
          getQualities: () => echelle, getQuality: () => courante,
          setQuality: (q) => { courante = q; auto = false; window.__lecteur.poses++; },
          isAutoQualityMode: () => auto, setAutoQualityMode: (b) => { auto = !!b; },
          getLiveLatency: () => ({ alpha: 2, bravo: 3.5, charlie: 2.4 })[ch] ?? 2.2,
          getBufferDuration: () => 1.8 };
        document.getElementById('root').__reactContainer$faux = { stateNode: null, sibling: null,
          child: { stateNode: { setPlayerActive() {}, props: { mediaPlayerInstance: window.__lecteur } },
                   child: null, sibling: null } };
      })();
    </script>
    <script>
      const canal = new URLSearchParams(location.search).get('channel');
      const v = document.getElementById('v');
      const c = document.createElement('canvas');
      c.width = 32; c.height = 18;
      const ctx = c.getContext('2d');
      ctx.fillRect(0, 0, 32, 18);
      v.srcObject = c.captureStream(25);
      v.play().catch(() => {});
      window.__clics = { son: 0 };
      document.querySelector('[data-a-target="player-mute-unmute-button"]').addEventListener('click', () => {
        window.__clics.son++; v.muted = !v.muted;
      });
      document.querySelector('[data-a-target="player-play-pause-button"]').addEventListener('click', () => {
        if (v.paused) v.play().catch(() => {}); else v.pause();
      });
      // « tardif » : non muet à l'apparition, puis muet — Twitch qui applique
      // son réglage après coup, ce que le premier rapport réel a montré. Une
      // fois sa vidéo lancée (4.33.0.29) : Firefox met en pause celle qu'on
      // démute avant qu'elle soit chargée, faute de savoir qu'elle est muette,
      // et rien ne la relançait — la tuile avait le son, en pause.
      if (canal === 'tardif') v.addEventListener('playing', () => {
        v.muted = false; setTimeout(() => { v.muted = true; }, 900);
      }, { once: true });
      // « rebelle » : se recoupe à chaque fois qu'on lui rend le son.
      if (canal === 'rebelle') v.addEventListener('volumechange', () => {
        if (!v.muted) setTimeout(() => { v.muted = true; }, 300);
      });
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;
  // La largeur de Twitch pour la barre, posée à CHAQUE chargement : la salle
  // change de page, et un style ajouté après coup ne survivrait pas.
  const page = await freshTwitch(lecteur, [], '/zephyr', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  /* LES CHATS : trente messages chacun, un toutes les 120 ms. « sa » et
     « sb » servent LE MÊME (un Chat partagé), les autres chacun le sien. */
  await page.route('https://www.twitch.tv/embed/**', (route) => {
    const chaine = route.request().url().split('/embed/')[1].split('/')[0];
    const graine = ['sa', 'sb'].includes(chaine) ? 'commun' : chaine;
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><body>
      <p id="chaine">${chaine}</p><div id="lignes"></div>
      <script>
        window.__id = Math.random();
        let n = 0;
        const t = setInterval(() => {
          const d = document.createElement('div');
          d.className = 'chat-line__message';
          d.textContent = '${graine}_u' + n + ': message ' + n;
          document.getElementById('lignes').appendChild(d);
          if (++n >= 30) clearInterval(t);
        }, 120);
      </script></body></html>` });
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);

  // ── LA PAGE DU STREAM QUITTÉE ─────────────────────────────────────────────
  // La page d'un streamer : son lecteur joue.
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 9;
    c.getContext('2d').fillRect(0, 0, 16, 9);
    const v = document.createElement('video');
    v.id = 'video-page';
    v.muted = true; v.srcObject = c.captureStream(25);
    document.body.appendChild(v);
    await Promise.race([v.play().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    const h = new Date(Date.now() - 3600_000).toISOString();
    const f = (id, v2) => ({ id, createdAt: h, viewers: v2, game: 'Valheim', tags: [] });
    window.__fx = { tardif: f('7701', 9000), calme: f('7702', 8900), solo: f('7703', 100) };
    const duo = [['7701', 'tardif', 9000], ['7702', 'calme', 8900]]
      .map(([id, login, viewers]) => ({ id, login, viewers, combined: 17900 }));
    window.__gs = { '7701': { hostId: '7701', hostLogin: 'tardif', guests: duo },
                    '7702': { hostId: '7701', hostLogin: 'tardif', guests: duo } };
    for (const [l, x] of [['tardif', '17,9 k'], ['calme', '17,9 k'], ['solo', '100']]) window.__addCard(l, 'Valheim', x);
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && !!document.querySelector('#tse-noeuds .tse-noeud'), 15_000);
  await wait(page, 300);
  const noeud = await page.evaluate(() => {
    const n = document.querySelector('#tse-noeuds .tse-noeud');
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, membres: n.dataset.tseNoeud };
  });
  if (noeud) await page.mouse.click(noeud.x, noeud.y);
  await attendre(page, () => location.pathname === '/directory' && !!document.getElementById('tse-salle'), 15_000);
  /* La salle s'ouvre dès la barre latérale posée ; si sa largeur n'est pas
     encore la bonne, le pas suivant de la salle redispose les tuiles — c'est
     cette disposition-là qu'on lit. */
  await attendre(page, () => document.querySelectorAll('#tse-salle .tse-salle__tuile').length === 2, 5000);
  const arrivee = await page.evaluate(() => ({
    chemin: location.pathname,
    videoPage: !!document.getElementById('video-page'),
    salle: !!document.getElementById('tse-salle'),
    chaines: [...document.querySelectorAll('#tse-salle .tse-salle__tuile')].map((t) => t.dataset.tseSalleChaine),
    rapport: window.tse.salle.rapport(),
    attente: sessionStorage.getItem('tse:salle-attente'),
  }));
  /* Mutants — la salle ouverte sur place (l'adresse et le lecteur du
     streamer restent), la demande perdue au chargement, ou laissée dans
     l'onglet (elle rouvrirait la salle au prochain chargement). */
  ok('depuis la page d\'un streamer, le nœud mène la salle sur « Parcourir » : plus d\'adresse ni de lecteur du stream',
     noeud?.membres === 'tardif calme' && arrivee.chemin === '/directory' && arrivee.salle
     && arrivee.videoPage === false && arrivee.chaines.join() === 'tardif,calme'
     && arrivee.rapport.origine === 'noeud' && Number.isFinite(arrivee.rapport.arriveeMs)
     && arrivee.rapport.arriveeMs < 20_000 && arrivee.attente === null,
     JSON.stringify({ noeud, ...arrivee, rapport: { origine: arrivee.rapport.origine, arriveeMs: arrivee.rapport.arriveeMs } }));
  // Twitch réécrit ses paramètres : ce n'est pas un changement de page.
  await page.evaluate(() => history.replaceState({}, '', '/directory?sort=RELEVANCE'));
  await wait(page, 1500);
  const reecrite = await page.evaluate(() => !!document.getElementById('tse-salle'));
  /* Mutant — l'adresse entière comparée au lieu du chemin. */
  ok('…et un paramètre réécrit par Twitch ne la ferme pas', reecrite === true, String(reecrite));

  // ── LE SON TENU ───────────────────────────────────────────────────────────
  await attendre(page, () => window.tse.salle.rapport().tuiles?.tardif?.sonTenu === true, 15_000);
  const tenu = await page.evaluate(() => window.tse.salle.rapport().tuiles?.tardif);
  const lecteurTardif = await page.frames().find((f) => f.url().includes('channel=tardif'))
    ?.evaluate(() => ({ muet: document.getElementById('v').muted, clics: window.__clics.son })).catch(() => null);
  /* Mutant — l'ordre donné une seule fois, dès la vidéo : c'est le rapport
     réel, « son · deja · sans-effet », et la tuile reste muette. */
  ok('le lecteur qui se remet en muet après coup : l\'ordre est relancé, et le son tient',
     tenu?.sonTenu === true && tenu?.muet === false && tenu?.sonEssais >= 1
     && /^son · bouton · ok$/.test(tenu?.ordre || '') && lecteurTardif?.muet === false,
     JSON.stringify({ tenu, lecteurTardif }));

  // ── DEUX CHATS DANS LES MARGES ────────────────────────────────────────────
  const lireSalle = () => page.evaluate(() => {
    const boite = document.getElementById('tse-salle');
    if (!boite) return null;
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), droite: Math.round(r.right), l: Math.round(r.width) }; };
    const cote = (cls) => {
      const b = boite.querySelector(cls);
      const f = b && b.querySelector('iframe');
      let id = null;
      try { id = f && f.contentWindow.__id; } catch { /* ignore */ }
      return { visible: !!b && !b.hidden, chaine: f ? decodeURIComponent(f.src.split('/embed/')[1].split('/')[0]) : null, id,
               tete: b ? b.querySelector('.tse-salle__chat-tete')?.textContent ?? null : null,
               ...(b && !b.hidden ? rect(b) : {}) };
    };
    return {
      gauche: cote('.tse-salle__chat--gauche'), droite: cote('.tse-salle__chat--droite'),
      scene: rect(boite.querySelector('.tse-salle__scene')),
      tuiles: [...boite.querySelectorAll('.tse-salle__tuile')].map((t) => ({ chaine: t.dataset.tseSalleChaine, ...rect(t) })),
      chats: boite.querySelectorAll('iframe[name="tse-salle-chat"]').length,
      titreDans: boite.querySelector('.tse-salle__titre')
        .closest('.tse-salle__tete, .tse-salle__chat--gauche, .tse-salle__chat--droite')?.classList[1] || 'tete',
      boutonDans: boite.querySelector('.tse-salle__bouton-chat')
        .closest('.tse-salle__tete, .tse-salle__chat--gauche, .tse-salle__chat--droite')?.classList[1] || 'tete',
      boutonTexte: boite.querySelector('.tse-salle__bouton-chat').textContent,
      fermer: !!boite.querySelector('.tse-salle__fermer'),
      rapport: window.tse.salle.rapport(),
    };
  });
  // Les tuiles collées aux chats : la marge de base de la scène, pas plus.
  const collees = (s) => s.tuiles.length > 0
    && Math.min(...s.tuiles.map((t) => t.x)) - s.scene.x === 8
    && s.scene.droite - Math.max(...s.tuiles.map((t) => t.droite)) === 8;
  await attendre(page, () => window.tse.salle.rapport().chatPartage === false, 10_000);
  const deux = await lireSalle();
  const dansScene = (s) => s.tuiles.every((t) => t.x >= s.scene.x && t.droite <= s.scene.droite);
  /* Mutants — le second chat jamais posé, posé en rognant les tuiles, ou
     tenu pour partagé ; la comparaison qui ne tranche jamais. */
  ok('deux streams, deux chats distincts : l\'autre chat dans la marge de gauche, les tuiles dans la scène',
     !!deux && deux.chats === 2 && deux.gauche.visible && deux.droite.visible
     && deux.droite.chaine === 'tardif' && deux.gauche.chaine === 'calme'
     // 4.24.0.27 : la colonne du stream qui a le son dit « Son de … », l'autre nomme son chat.
     && deux.droite.tete === 'Son de tardif' && deux.gauche.tete === 'Chat de calme' && deux.rapport.onglets === null
     && deux.gauche.droite <= deux.scene.x && dansScene(deux)
     && deux.rapport.chatPartage === false && /^\d+ messages · 0 communs$/.test(deux.rapport.chatsCompares || ''),
     JSON.stringify(deux && { gauche: deux.gauche, droite: deux.droite, scene: deux.scene, tuiles: deux.tuiles,
                              partage: deux.rapport.chatPartage, compare: deux.rapport.chatsCompares }));
  /* LES CHATS REMPLISSENT LES MARGES, ET PORTENT LE TITRE ET LES COMMANDES
     (4.24.0.9) : les deux colonnes se partagent la place que la grille laisse,
     les tuiles s'y collent ; le titre en haut de celle de gauche, les
     commandes en haut de celle de droite. Mutants — les marges laissées
     vides, le partage inégal, le titre ou les commandes restés ailleurs.
     ET LA HAUTEUR RENDUE AUX LECTEURS, au pixel : 1920 × 1080 et une barre
     de 248 px laissent 1672 × 1030 à la salle, 1315 × 1014 à la grille avec
     un chat et sans ligne d'en-tête — deux tuiles empilées de 897 × 504. La
     ligne d'en-tête comptée quand même en ferait 862 × 484 (mutant). */
  ok('deux chats : ils remplissent les marges à parts égales, le titre à gauche, les commandes à droite, et la hauteur va aux lecteurs',
     !!deux && collees(deux) && Math.abs(deux.gauche.l - deux.droite.l) <= 2 && deux.gauche.l > 341
     && deux.rapport.grille === '1×2 · 897×504'
     // 504 px d'écran : 480p, la plus proche en proportion (4.24.0.10), et un cran au-dessus (4.24.0.19).
     && deux.rapport.tuiles.tardif?.qualite === '720p60' && deux.rapport.tuiles.calme?.qualite === '720p60'
     && deux.titreDans === 'tse-salle__chat--gauche' && deux.boutonDans === 'tse-salle__chat--droite'
     && /^\d+ · \d+$/.test(deux.rapport.chatsPx || ''),
     JSON.stringify(deux && { g: deux.gauche.l, d: deux.droite.l, scene: deux.scene, tuiles: deux.tuiles,
                              titre: deux.titreDans, bouton: deux.boutonDans, px: deux.rapport.chatsPx,
                              grille: deux.rapport.grille }));
  // Le son change de tuile : les deux chats restent où ils sont.
  await page.click('#tse-salle .tse-salle__tuile[data-tse-salle-chaine="calme"] .tse-salle__prise', { timeout: 3000 }).catch(() => {});
  await wait(page, 600);
  const apresSon = await lireSalle();
  /* Mutant — le chat de droite qui suit encore le son : les deux se
     rechargeraient à chaque changement, et perdraient leurs messages. */
  /* …et « Son de … » passe à la colonne de « calme » (4.24.0.27). Mutant —
     l'en-tête du son figé à droite. */
  ok('…et le son qui change de tuile ne déplace ni ne recharge aucun des deux ; « Son de calme » passe à gauche',
     apresSon?.rapport.son === 'calme' && apresSon.droite.chaine === 'tardif' && apresSon.gauche.chaine === 'calme'
     && apresSon.droite.id === deux.droite.id && apresSon.gauche.id === deux.gauche.id
     && apresSon.gauche.tete === 'Son de calme' && apresSon.droite.tete === 'Chat de tardif'
     && apresSon.rapport.chatTitreGauche === 'Son de calme' && apresSon.rapport.chatTitre === 'Chat de tardif',
     JSON.stringify(apresSon && { son: apresSon.rapport.son, g: [apresSon.gauche.chaine, apresSon.gauche.id === deux.gauche.id],
                                  d: [apresSon.droite.chaine, apresSon.droite.id === deux.droite.id] }));
  /* SANS CHAT, PLUS DE LIGNE NON PLUS (4.24.0.10). « Masquer le chat » : les
     deux tuiles empilées prennent toute la hauteur — 1656 × 1014 pour la
     grille, 897 × 504 —, le titre et « Afficher le chat » passent dans la
     pastille posée sur la scène. Une ligne d'en-tête comptée en ferait
     862 × 484 (mutant). Puis « Afficher le chat » rend les deux chats. */
  await page.click('#tse-salle .tse-salle__bouton-chat', { timeout: 3000 }).catch(() => {});
  await wait(page, 400);
  const sansChat = await lireSalle();
  await page.click('#tse-salle .tse-salle__bouton-chat', { timeout: 3000 }).catch(() => {});
  await wait(page, 600);
  const rendus = await lireSalle();
  ok('« Masquer le chat » : toute la hauteur aux lecteurs, le titre et « Afficher le chat » dans la pastille ; puis les deux chats reviennent',
     sansChat?.chats === 0 && sansChat.rapport.grille === '1×2 · 897×504' && sansChat.titreDans === 'tete'
     && sansChat.boutonDans === 'tete' && sansChat.boutonTexte === 'Afficher le chat'
     && rendus?.chats === 2 && rendus.boutonTexte === 'Masquer le chat' && rendus.boutonDans === 'tse-salle__chat--droite',
     JSON.stringify({ sans: sansChat && [sansChat.chats, sansChat.rapport.grille, sansChat.titreDans, sansChat.boutonDans, sansChat.boutonTexte],
                      rendus: rendus && [rendus.chats, rendus.boutonTexte, rendus.boutonDans] }));

  /* L'APERÇU QUI RESTAIT (4.24.0.9). SIGNALÉ : ouvert au survol d'une carte,
     il restait affiché quand la souris partait vers les lecteurs. Le chat de
     gauche est une iframe collée à la barre : le pointeur y entre sans qu'un
     seul mouvement parvienne à la page, dont la dernière position connue est
     encore sur la carte. Un saut direct de la carte à ce chat le reproduit. */
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = { ...(window.__fx || {}), apercu: { id: '7790', createdAt: h, viewers: 500, game: 'Valheim', tags: [] } };
    window.__addCard('apercu', 'Valheim', '500');
  });
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && !!document.querySelector('.side-nav-card[data-tse-login="apercu"] .tse-uptime'), 10_000);
  const carteApercu = await page.evaluate(() => {
    const r = document.querySelector('.side-nav-card[data-tse-login="apercu"]')?.getBoundingClientRect();
    return r ? { x: r.left + r.width * 0.6, y: r.top + r.height / 2 } : null;
  });
  if (carteApercu) await page.mouse.move(carteApercu.x, carteApercu.y);
  // Visible : l'aperçu fermé reste dans la page, masqué (data-tse-visible).
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 5000);
  const cible = await page.evaluate(() => {
    const r = document.querySelector('#tse-salle .tse-salle__chat--gauche')?.getBoundingClientRect();
    if (!r) return null;
    const x = Math.round(r.left + 60), y = Math.round(window.innerHeight - 80);
    return { x, y, surIframe: document.elementFromPoint(x, y)?.localName === 'iframe',
             apercu: !!document.querySelector('.tse-preview[data-tse-visible="true"]') };
  });
  if (cible) await page.mouse.move(cible.x, cible.y);
  await wait(page, 800);
  const apercuApres = await page.evaluate(() => !!document.querySelector('.tse-preview[data-tse-visible="true"]'));
  /* Mutant — le dernier survol ignoré : la position figée sur la carte
     ferait croire à une réconciliation, et l'aperçu resterait. */
  ok('l\'aperçu ouvert se ferme quand la souris passe de la carte à un chat de la salle',
     !!cible && cible.apercu === true && cible.surIframe === true && apercuApres === false,
     JSON.stringify({ carteApercu, cible, apercuApres }));
  await page.mouse.move(1000, 500);

  // Une fenêtre basse : deux tuiles côte à côte, plus de marge pour un chat.
  await page.setViewportSize({ width: 1920, height: 700 });
  await wait(page, 3500);
  const basse = await lireSalle();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await wait(page, 3500);
  const haute = await lireSalle();
  /* Mutant — la marge jamais mesurée : le second chat rognerait les tuiles. */
  /* Un seul chat d'un duo qu'on sait distinct : les deux onglets
     (4.24.0.27), celui du chat affiché — le son — choisi. */
  ok('sans marge assez large, un seul chat, et ses deux onglets ; la marge revenue, le second aussi — et la qualité suit la taille des tuiles',
     basse?.chats === 1 && !basse.gauche.visible && dansScene(basse)
     && basse.rapport.onglets === 'tardif [calme]' && basse.droite.tete === 'Son de calme' && haute.rapport.onglets === null
     && haute?.chats === 2 && haute.gauche.visible && dansScene(haute)
     // La qualité suit la taille des tuiles : 368 px → 360p, 504 px → 480p — un cran au-dessus, 480p et 720p.
     && basse.rapport.tuiles.tardif?.qualite === '480p30' && haute.rapport.tuiles.tardif?.qualite === '720p60',
     JSON.stringify({ basse: basse && { chats: basse.chats, tuiles: basse.tuiles, scene: basse.scene, q: basse.rapport.tuiles.tardif?.qualite },
                      haute: haute && { chats: haute.chats, q: haute.rapport.tuiles.tardif?.qualite } }));

  // Un Chat partagé : les deux chats sont le même, celui de gauche s'en va.
  const avantPartage = await page.evaluate(() => {
    window.tse.salle.ouvrir('sa', 'sb');
    const b = document.getElementById('tse-salle');
    return { chats: b.querySelectorAll('iframe[name="tse-salle-chat"]').length,
             l: [...b.querySelectorAll('.tse-salle__tuile')].map((t) => Math.round(t.getBoundingClientRect().width)),
             x: [...b.querySelectorAll('.tse-salle__tuile')].map((t) => Math.round(t.getBoundingClientRect().left)) };
  });
  await attendre(page, () => window.tse.salle.rapport().chatPartage === true, 10_000);
  await wait(page, 300);
  const partage = await lireSalle();
  /* Mutants — la comparaison qui ne voit jamais le partage (deux fois le même
     chat), ou le chat de gauche laissé après ; les tuiles non recentrées. */
  ok('un Chat partagé : prouvé par ses messages, un seul chat reste — qui prend toute la marge —, les tuiles gardent leur taille',
     avantPartage.chats === 2 && partage?.chats === 1 && !partage.gauche.visible && partage.droite.chaine === 'sa'
     && partage.tuiles.map((t) => t.l).join() === avantPartage.l.join()
     && collees(partage) && partage.titreDans === 'tse-salle__chat--droite'
     && partage.boutonDans === 'tse-salle__chat--droite' && dansScene(partage)
     && /^\d+ messages · \d+ communs$/.test(partage.rapport.chatsCompares || ''),
     JSON.stringify({ avantPartage, apres: partage && { chats: partage.chats, tuiles: partage.tuiles, compare: partage.rapport.chatsCompares } }));

  /* AU-DESSUS D'UN CHAT PARTAGÉ, OÙ EST LE SON (4.24.0.23), à la demande :
     « Chat de sa » ne disait rien d'un chat qui est celui des deux. L'en-tête
     nomme la tuile qui a le son — « Son : sa » —, et la suit quand le son
     passe à « sb ». Le chat, lui, reste : c'est le même, le recharger lui
     coûterait ses messages. Sans chat partagé, chaque colonne garde
     « Chat de … » (plus haut). Mutants — l'en-tête d'avant ; l'en-tête figé
     au premier son ; le chat rechargé au changement de son. */
  await page.evaluate(() => window.tse.salle.son(1));
  await attendre(page, () => window.tse.salle.rapport().son === 'sb', 8000);
  await wait(page, 1500);
  const partage2 = await lireSalle();
  /* « Son de … » (4.24.0.27), et pas d'onglet : partagé, le chat est celui
     de tous. Mutant — les onglets montrés sur un chat partagé. */
  ok('au-dessus du chat partagé, l\'en-tête dit où est le son, et le suit — « Son de sa », puis « Son de sb » —, sans onglet, le chat gardé sans rechargement',
     partage?.droite.tete === 'Son de sa' && partage.rapport.chatTitre === 'Son de sa' && partage.rapport.onglets === null
     && partage2?.droite.tete === 'Son de sb' && partage2.rapport.chatTitre === 'Son de sb' && partage2.rapport.onglets === null
     && partage2.droite.chaine === 'sa' && partage2.droite.id != null && partage2.droite.id === partage.droite.id
     && partage2.chats === 1 && partage2.rapport.chatPartage === true,
     JSON.stringify({ avant: partage && [partage.droite.tete, partage.rapport.chatTitre, partage.droite.id],
                      apres: partage2 && [partage2.droite.tete, partage2.rapport.chatTitre, partage2.droite.chaine, partage2.droite.id, partage2.chats] }));

  // ── LA RELANCE BORNÉE, ET QUI CÈDE À L'UTILISATEUR ────────────────────────
  await page.evaluate(() => window.tse.salle.ouvrir('rebelle', 'solo'));
  await attendre(page, () => window.tse.salle.rapport().tuiles?.rebelle?.sonEssais >= 5, 16_000);
  await wait(page, 3000);
  const borne = await page.evaluate(() => window.tse.salle.rapport().tuiles?.rebelle);
  /* Mutant — la relance sans borne : un lecteur qui se recoupe serait
     relancé à vie. */
  ok('un lecteur qui se recoupe toujours : cinq relances, pas une de plus',
     borne?.sonEssais === 5 && borne?.sonTenu === false, JSON.stringify(borne));
  await page.evaluate(() => window.tse.salle.ouvrir('rebelle', 'calme'));
  await attendre(page, () => window.tse.salle.rapport().tuiles?.rebelle?.sonEssais >= 2, 10_000);
  const avantGeste = await page.evaluate(() => window.tse.salle.rapport().tuiles?.rebelle?.sonEssais);
  // Un vrai clic de l'utilisateur, DANS le lecteur.
  await page.frames().find((f) => f.url().includes('channel=rebelle') && !f.isDetached())
    ?.click('#v', { timeout: 3000 }).catch(() => {});
  await wait(page, 6000);
  const apresGeste = await page.evaluate(() => window.tse.salle.rapport().tuiles?.rebelle);
  /* Mutant — le geste ignoré : la salle continuerait de rendre le son à un
     lecteur que l'utilisateur vient de toucher. */
  ok('…et un geste de l\'utilisateur dans le lecteur arrête la relance',
     Number.isFinite(avantGeste) && apresGeste?.sonTenu === true && apresGeste.sonEssais <= avantGeste + 1
     && apresGeste.sonEssais < 5,
     JSON.stringify({ avantGeste, apresGeste }));

  // ── UNE DEMANDE NE VAUT QU'UNE FOIS, ET PAS LONGTEMPS ─────────────────────
  await page.evaluate(() => window.tse.salle.fermer());
  await page.reload();
  await wait(page, 2500);
  const rechargee = await page.evaluate(() => !!document.getElementById('tse-salle'));
  await page.evaluate(() => sessionStorage.setItem('tse:salle-attente',
    JSON.stringify({ membres: ['tardif', 'calme'], t: Date.now() - 60_000 })));
  await page.reload();
  await wait(page, 2500);
  const perimee = await page.evaluate(() => ({ salle: !!document.getElementById('tse-salle'),
    attente: sessionStorage.getItem('tse:salle-attente') }));
  /* Mutants — la demande relue à chaque chargement, ou sans limite d'âge. */
  ok('une demande consommée ne rouvre rien au rechargement, une demande périmée non plus',
     rechargee === false && perimee.salle === false && perimee.attente === null, JSON.stringify({ rechargee, perimee }));
  // Le système coupé dans le panneau (4.24.0.9) : une demande fraîche non plus.
  await page.evaluate(() => {
    window.tse.options.poser('salle', false);
    sessionStorage.setItem('tse:salle-attente', JSON.stringify({ membres: ['tardif', 'calme'], t: Date.now() }));
  });
  await page.reload();
  await wait(page, 2500);
  const systemeCoupe = await page.evaluate(() => ({ salle: !!document.getElementById('tse-salle'),
    attente: sessionStorage.getItem('tse:salle-attente') }));
  await page.evaluate(() => window.tse.options.poser('salle', true));
  /* Mutant — le réglage ignoré à l'arrivée : la salle s'ouvrirait quand même. */
  ok('le système coupé dans le panneau : une demande fraîche n\'ouvre rien, et elle est effacée',
     systemeCoupe.salle === false && systemeCoupe.attente === null, JSON.stringify(systemeCoupe));

  /* LA DENSITÉ DE L'ÉCRAN (4.24.0.10) : la qualité vise les pixels
     d'ÉCRAN. À une densité de 1,5, des tuiles de 504 px CSS en font 756 :
     720p, pas 480p — et un cran au-dessus (4.24.0.19), 1080p. À 2,5, 1260 :
     1080p est la plus proche ET la plus haute — rien au-dessus, elle reste.
     Mutants — la hauteur CSS seule ; rien de posé au sommet de l'échelle. */
  const densite = async (d) => {
    await page.evaluate((x) => {
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => x });
      window.tse.salle.ouvrir('calme', 'solo');
    }, d);
    await attendre(page, () => window.tse.salle.rapport().tuiles?.calme?.qualite === '1080p60', 8000);
    const x = await page.evaluate(() => {
      const r = window.tse.salle.rapport();
      return { cible: r.qualiteCible, calme: r.tuiles?.calme?.qualite, grille: r.grille };
    });
    await page.evaluate(() => { delete window.devicePixelRatio; window.tse.salle.fermer(); });
    return x;
  };
  const dense = await densite(1.5);
  const tresDense = await densite(2.5);
  ok('la qualité vise les pixels d\'écran : à une densité de 1,5, 504 px deviennent 756, et 1080p, un cran au-dessus de 720p ; à 2,5, 1080p, le sommet',
     dense.grille === '1×2 · 897×504' && dense.cible === 756 && dense.calme === '1080p60'
     && tresDense.cible === 1260 && tresDense.calme === '1080p60', JSON.stringify({ dense, tresDense }));

  // ── SOUS LA BARRE DU HAUT DE TWITCH ───────────────────────────────────────
  /* Une barre du haut comme celle de Twitch — fixe, à son propre niveau —,
     un de ses menus ouvert par-dessus la zone de la salle, et un élément de
     la page qui a son propre niveau, plus bas. */
  await page.evaluate(() => {
    const nav = document.createElement('nav');
    nav.dataset.aTarget = 'top-nav-container';
    nav.style.cssText = 'position:fixed;top:0;left:0;right:0;height:50px;z-index:1000;background:#18181b';
    const menu = document.createElement('div');
    menu.id = 'menu-twitch';
    menu.style.cssText = 'position:absolute;top:50px;right:20px;width:300px;height:400px;background:#333';
    nav.appendChild(menu);
    document.body.appendChild(nav);
    const page2 = document.createElement('div');
    page2.id = 'flottant';
    page2.style.cssText = 'position:fixed;left:900px;top:500px;width:200px;height:100px;z-index:5;background:#f00';
    document.body.appendChild(page2);
    window.tse.salle.ouvrir('calme', 'solo');
  });
  await wait(page, 300);
  const pile = await page.evaluate(() => {
    const au = (id) => { const r = document.getElementById(id).getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
    const boite = document.getElementById('tse-salle');
    return { empilement: window.tse.salle.rapport().empilement,
             menuDevant: au('menu-twitch')?.id === 'menu-twitch',
             pageDessous: boite.contains(au('flottant')) };
  });
  /* Mutants — la salle restée à 8000 (le menu coupé, le défaut signalé), ou
     posée au niveau même de la barre (la salle, venue après, passerait
     devant ses menus). */
  ok('la salle se place sous la barre du haut : ses menus passent devant, la page reste dessous',
     pile.empilement?.z === 999 && pile.empilement?.barre === 1000 && pile.empilement?.voie === 'repere'
     && pile.empilement?.couverte === null && pile.menuDevant && pile.pageDessous,
     JSON.stringify(pile));
  await page.evaluate(() => {
    const g = document.createElement('div');
    g.id = 'geant';
    g.style.cssText = 'position:fixed;left:300px;top:100px;width:1500px;height:900px;z-index:2000;background:#00f';
    document.body.appendChild(g);
    window.tse.salle.ouvrir('calme', 'solo');
  });
  await wait(page, 300);
  const couverte = await page.evaluate(() => window.tse.salle.rapport().empilement);
  /* Mutant — la vérification oubliée : la page passerait devant la salle. */
  ok('…et si un élément de la page passe devant, elle remonte, et le rapport le nomme',
     couverte?.z === 8000 && couverte?.couverte === 'div#geant', JSON.stringify(couverte));
  await page.close();
});

/* ═════════ LE STREAM QUI S'ARRÊTE (4.24.0.22) ════════════════════════════════
   À la demande : un stream qui passe hors ligne quitte la salle — trois
   deviennent deux ; de deux, la salle se ferme sur la page de celui qui
   reste. La preuve est celle de Twitch — la requête anonyme de la barre —,
   jamais celle du lecteur ; et il en faut deux relevés, à vingt-cinq
   secondes d'écart au vrai, 0,8 s ici, relus chaque seconde (trente au
   vrai). */
scenario('187. Le stream qui s\'arrête — retiré de la salle sur deux relevés de Twitch ; de deux, la page de celui qui reste', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  /* La page peut naviguer — c'est ce qu'on attend au bout, et ce que fait
     trop tôt une règle fautive : rien ici ne doit lever, l'assertion dira
     ce qui manque. */
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true).catch(() => false);
  const evts = (r) => Object.values(r.instant?.evenements || {});
  const journal = (r) => Object.values(r.calage?.journal || {});
  const direct = (login) => page.evaluate((l) => {
    window.__fx[l] = { id: 'id-' + l, createdAt: new Date(Date.now() - 3_600_000).toISOString(), viewers: 900, game: 'G', tags: [] };
  }, login).catch(() => {});

  /* « ON NE SAIT PAS » NE COMPTE POUR RIEN. Trois membres que la réponse
     de Twitch omet : la salle les a demandés — dans la requête de la barre,
     pas une autre —, et six secondes plus tard, personne n'est dit hors
     ligne. Mutant — l'inconnu pris pour hors ligne. */
  await page.evaluate(() => window.tse.salle.ouvrir('tau', 'upsilon', 'phi'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await wait(page, 6_000);
  const r0 = await rapport();
  const demandes = await page.evaluate(() => window.__calls.filter((c) => ['tau', 'upsilon', 'phi'].every((l) => c.ops.includes(l)))
    .map((c) => c.op)).catch(() => []);
  ok('« on ne sait pas » ne compte pour rien : trois membres que Twitch omet, demandés par la requête de la barre, et personne n\'est dit hors ligne',
     r0.membres === 3 && r0.horsLigne === null && r0.retirees === null && !evts(r0).some((x) => /hors ligne/.test(x))
     && demandes.length >= 3 && demandes.every((op) => op === 'TseChannels'),
     JSON.stringify({ membres: r0.membres, horsLigne: r0.horsLigne, retirees: r0.retirees, demandes }));

  /* TROIS DEVIENNENT DEUX. Tous en direct, le calage lancé : « tau » a le
     son, et c'est la référence. Puis « tau » s'arrête : dite hors ligne une
     fois — « à confirmer » —, retirée au relevé d'après, 0,8 s au moins
     plus tard. Sa tuile part, le son passe à « upsilon », la grille et
     le titre passent à deux ; le calage oublie ce qu'il savait d'elle, et
     repart sur sa nouvelle référence. Mutants — un relevé hors ligne suffit
     ; la tuile qui avait le son gardée ; le calage qui ne l'oublie pas. */
  for (const l of ['tau', 'upsilon', 'phi']) await direct(l);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  await tant(() => (window.tse.salle.rapport().ecoute?.calculs || 0) >= 2, 60_000);
  const rA0 = await rapport();
  await page.evaluate(() => { window.__fx.tau = null; }).catch(() => {});
  const parti = await tant(() => /^tau à \+\d+ s$/.test(window.tse.salle.rapport().retirees || ''), 20_000);
  await wait(page, 1_500);
  const rA = await rapport();
  const eA = evts(rA);
  const iA = eA.findIndex((x) => / · tau · hors ligne selon Twitch — à confirmer$/.test(x));
  const jA = eA.findIndex((x) => / · tau · hors ligne — retirée de la salle$/.test(x));
  const tA = (i) => Number((/^\+([\d.]+) s/.exec(eA[i] || '') || [])[1]);
  const titreA = await page.evaluate(() => document.querySelector('#tse-salle .tse-salle__titre')?.textContent || '').catch(() => '');
  const cadreTau = page.frames().some((f) => f.url().includes('channel=tau') && !f.isDetached());
  ok('trois deviennent deux : « tau », hors ligne à deux relevés de 0,8 s d\'écart au moins, quitte la salle — sa tuile, son son, sa référence — ; le titre et la grille passent à deux',
     rA0.son === 'tau' && rA0.membres === 3 && parti && rA.membres === 2 && Object.keys(rA.tuiles || {}).sort().join() === 'phi,upsilon'
     && !cadreTau && rA.son === 'upsilon' && iA >= 0 && jA > iA && tA(jA) - tA(iA) >= 0.8 && rA.horsLigne === null
     && /· 2 streams$/.test(titreA) && /^(1×2|2×1) · /.test(rA.grille || '') && rA.grille !== rA0.grille,
     JSON.stringify({ son0: rA0.son, parti, membres: rA.membres, tuiles: Object.keys(rA.tuiles || {}), son: rA.son, grille0: rA0.grille, grille: rA.grille,
                      titreA, cadreTau, evenements: eA.slice(-12) }));
  await tant(() => Object.keys(window.tse.salle.rapport().ecoute?.paires || {}).includes('upsilon~phi'), 30_000);
  const rA2 = await rapport();
  ok('le calage oublie « tau » : le journal le dit, la référence passe à « upsilon », et l\'écoute ne garde que la paire qui reste',
     journal(rA2).some((x) => /tau : hors ligne — retirée de la salle$/.test(x))
     && journal(rA2).some((x) => /référence nouvelle : upsilon \(la tuile qui a le son\), tout se remesure$/.test(x))
     && Object.keys(rA2.ecoute?.paires || {}).join() === 'upsilon~phi' && /^actif/.test(rA2.calage?.etat || ''),
     JSON.stringify({ journal: journal(rA2).slice(-8), paires: Object.keys(rA2.ecoute?.paires || {}), etat: rA2.calage?.etat }));

  /* DEUX RELEVÉS, PAS DEUX LECTURES DU MÊME. « upsilon » dite hors ligne une
     fois ; puis le réseau tombe : ce qu'on relit d'elle n'est plus que
     l'entrée du cache — le même relevé, servi encore pendant la pause
     d'erreur —, ou « on ne sait pas ». Six secondes : elle reste. Puis le réseau revient, et « upsilon »
     en direct — un streamer qui se reconnecte : elle reste, et le constat
     est oublié. Mutants — un relevé relu compté deux fois ; le retour en
     direct qui n'efface rien. */
  const vue = await page.evaluate(async () => {
    window.__fx.upsilon = null;
    for (const t0 = Date.now(); Date.now() - t0 < 15_000; await new Promise((f) => setTimeout(f, 20))) {
      if (window.tse.salle.rapport().horsLigne === 'upsilon') { window.__failNext = 1e6; return true; }
    }
    return false;
  }).catch(() => false);
  await wait(page, 6_000);
  const rB = await rapport();
  await page.evaluate(() => { window.__failNext = 0; }).catch(() => {});
  await direct('upsilon');
  const oublie = await tant(() => window.tse.salle.rapport().horsLigne === null, 15_000);
  await wait(page, 3_000);
  const rC = await rapport();
  ok('deux relevés, pas deux lectures du même : le réseau tombé, « upsilon » reste ; revenue en direct, elle reste, et le constat est oublié',
     vue && rB.membres === 2 && rB.horsLigne === 'upsilon' && rB.retirees === rA.retirees
     && oublie && rC.membres === 2 && rC.horsLigne === null && rC.retirees === rA.retirees,
     JSON.stringify({ vue, b: { membres: rB.membres, horsLigne: rB.horsLigne, retirees: rB.retirees },
                      c: { membres: rC.membres, horsLigne: rC.horsLigne, retirees: rC.retirees } }));

  /* DE DEUX, UN : « phi » s'arrête, la salle se ferme, et l'on arrive sur
     la page de « upsilon ». Mutant — la salle fermée sans redirection. */
  await page.evaluate(() => { window.__fx.phi = null; }).catch(() => {});
  const va = await page.waitForURL(/\/upsilon$/, { timeout: 20_000 }).then(() => true).catch(() => false);
  await wait(page, 1_500);
  const rD = await page.evaluate(() => window.tse?.salle?.rapport?.() ?? null).catch(() => null);
  const salleD = await page.$('#tse-salle').catch(() => null);
  ok('de deux, un : « phi » partie, la salle se ferme, et l\'on arrive sur la page de « upsilon »',
     va && new URL(page.url()).pathname === '/upsilon' && rD?.ouverte === false && !salleD,
     JSON.stringify({ va, url: page.url(), rD }));
  await page.close();
});

/* ═════════ L'AUDIT DU MULTISTREAM (4.24.0.24) ══════════════════════════════
   Ce que l'audit a trouvé, et que rien n'éprouvait :
     — une tuile SORTIE DE LA GRILLE — la fenêtre qui rétrécit, le banc — y
       revenait avec un autre lecteur, et le calage la croyait toujours
       « calée », sur l'historique de l'ancien ;
     — l'ONGLET CACHÉ mettait les tuiles muettes en pause sans délier leur
       relation à la référence, et le son se corrélait pour rien ;
     — l'AVERTISSEMENT DE CONTENU, levé dans l'aperçu, ne l'était pas dans
       la salle : une tuile restait sur son écran, la prise sur elle ;
     — le rapport ne disait ni ce que la salle coûte, ni la charge de ses
       lecteurs, ni ce qu'un déplacement avait obtenu.
   Ici, à l'échelle 0,1 du calage : « xray », la référence ; « mike », une
   voix 0,3 s derrière ; « lima », muette. */
scenario('189. L\'audit — la tuile sortie de la grille oubliée, l\'onglet caché qui délie, l\'avertissement levé, la charge au rapport', async () => {

  /* LA CORRÉLATION PAR LA TRANSFORMÉE DE FOURIER, jugée sur le code même :
     ses sommes contre la somme directe d'avant, décalage par décalage, sur
     trois cents enveloppes — décalées jusqu'à ±5,5 s, bruitées, à deux voix,
     coupées de silences, plates, de six à quarante secondes. Pas un pic
     différent, r à 10⁻⁹ près ; et sur vingt secondes, au moins deux fois
     plus vite. Mutants — la transformée trop courte (les décalages se
     replient) ; le conjugué oublié. (Le silence, lui, transformé ou non,
     donne des sommes nulles exactement : le sauter n'est qu'une économie.)
     DEPUIS LA 4.24.0.32, la somme directe écarte les mêmes silences communs
     que la corrélation (silencesCommuns) : c'est la transformée qu'on juge
     ici, pas ce qu'on lui donne. */
  const srcCorr = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const corr = (() => {
    const i = srcCorr.indexOf('    const variations = (env, t0, n, masques = null) => {'), j = srcCorr.indexOf('    // La latence attendue entre deux tuiles');
    try {
      return new Function('CFG', `${srcCorr.slice(i, j)}\nreturn { correler, variations, silencesCommuns };`)(
        { SALLE_ECOUTE_PAS_MS: 10, SALLE_ECOUTE_FENETRE_MS: 20_000, SALLE_ECOUTE_MAX_MS: 6_000, SALLE_ECOUTE_MIN_MS: 6_000 });
    } catch (e) { return { erreur: String(e) }; }
  })();
  const directe = (ea, eb) => {
    if (ea.length < 3 || eb.length < 3) return null;
    const A = [...ea].sort((p, q) => p[0] - q[0]), B = [...eb].sort((p, q) => p[0] - q[0]);
    const fin = Math.min(A[A.length - 1][0], B[B.length - 1][0]), debut = Math.max(A[0][0], B[0][0], fin - 20_000);
    if (fin - debut < 6_000) return null;
    const m = corr.silencesCommuns(A, B).filter(([m0, m1]) => m1 >= debut && m0 <= fin);
    const n = Math.floor((fin - debut) / 10) + 1, a = corr.variations(A, debut, n, m), b = corr.variations(B, debut, n, m), rs = [];
    for (let L = -600; L <= 600; L++) {
      let s = 0, k = 0;
      for (let i = Math.max(0, L); i < Math.min(a.length, b.length + L); i++) { s += a[i] * b[i - L]; k++; }
      rs.push(k >= a.length / 2 ? s / k : NaN);
    }
    const v = rs.filter((r) => !Number.isNaN(r)), moy = v.reduce((x, y) => x + y, 0) / v.length;
    const et = Math.sqrt(v.reduce((x, y) => x + (y - moy) ** 2, 0) / v.length) || 1, pics = [];
    rs.forEach((r, i) => { if (!Number.isNaN(r) && !(rs[i - 1] > r) && !(rs[i + 1] > r)) pics.push({ ms: (i - 600) * 10, r }); });
    pics.sort((p, q) => q.r - p.r);
    const p2 = pics.find((p) => Math.abs(p.ms - pics[0].ms) >= 50) || null;
    return { ms: pics[0].ms, r: pics[0].r, z: (pics[0].r - moy) / et, ms2: p2 ? p2.ms : null, r2: p2 ? p2.r : null };
  };
  let graine = 189;
  const alea = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };
  const source = (dur, plate) => Array.from({ length: Math.ceil(dur / 30) }, () => (plate ? -8 : Math.round((-3 - 4 * alea()) * 1000) / 1000));
  const enveloppe = (src, dec, bruit, t0, dur, silence, deux) => {
    const l = [];
    for (let t = 0; t < dur; t += 21.333) {
      const k = Math.floor((t - dec) / 30);
      let v = k >= 0 && k < src.length ? src[k] : -8;
      const k2 = Math.floor((t - dec - deux) / 30);
      if (deux && k2 >= 0 && k2 < src.length) v = Math.max(v, src[k2] - 0.7);
      if (silence && t > silence[0] && t < silence[1]) v = -8;
      l.push([Math.round((t0 + t) * 10) / 10, Math.round((v + bruit * (alea() - 0.5)) * 1000) / 1000]);
    }
    return l;
  };
  let casCorr = 0, ecartsCorr = 0, dR = 0;
  for (let k = 0; k < 300 && corr.correler; k++) {
    const dur = 6_000 + alea() * 34_000, src = source(dur + 8_000, k % 50 === 0);
    const ea = enveloppe(src, 0, [0, 0.05, 0.5, 2][k % 4], 1_000, dur, null, 0);
    const eb = k % 13 === 0 ? enveloppe(source(dur + 8_000, true), 0, 0, 1_000, dur, null, 0)
      : enveloppe(src, Math.round((alea() - 0.5) * 11_000), [0, 0.05, 0.5, 2][k % 4], 1_000 + alea() * 500, dur,
        k % 7 === 0 ? [dur * 0.3, dur * 0.6] : null, k % 3 === 0 ? Math.round((alea() - 0.5) * 1_400) : 0);
    const x = directe(ea, eb), y = corr.correler(ea, eb);
    if (!x && !y) continue;
    casCorr += 1;
    if (!x || !y || x.ms !== y.ms || x.ms2 !== y.ms2) { ecartsCorr += 1; continue; }
    dR = Math.max(dR, Math.abs(x.r - y.r), Math.abs((x.r2 ?? 0) - (y.r2 ?? 0)), Math.abs(x.z - y.z) / 100);
  }
  const vingt = [enveloppe(source(30_000), 0, 0.3, 0, 21_000, null, 0), enveloppe(source(30_000), 300, 0.3, 0, 21_000, null, 0)];
  const chrono = (f) => { for (let i = 0; i < 5; i++) f(...vingt); const t0 = performance.now(); for (let i = 0; i < 20; i++) f(...vingt); return (performance.now() - t0) / 20; };
  const [tDirecte, tFourier] = corr.correler ? [chrono(directe), chrono(corr.correler)] : [NaN, NaN];
  ok('la corrélation par la transformée de Fourier rend les pics de la somme directe — trois cents enveloppes —, et deux fois plus vite au moins',
     casCorr >= 250 && ecartsCorr === 0 && dR < 1e-9 && tFourier * 2 <= tDirecte,
     JSON.stringify({ erreur: corr.erreur, casCorr, ecartsCorr, dR, tDirecte, tFourier }));
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  const evenements = (r) => Object.values(r.instant?.evenements || {});
  const gestes = (r) => journal(r).filter((x) => / → /.test(x));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const calee = (ms) => tant(() => window.tse.salle.rapport().calage?.tuiles?.mike === 'calée', ms);

  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'lima', 'mike'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await cadre('lima')?.evaluate(() => { for (let i = 0; i < 3; i++) window.__taireVoix(i, 0); }).catch(() => null);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const cA = await calee(300_000);
  const rA = await rapport();

  /* LE RAPPORT DIT CE QUE LA SALLE COÛTE, et ce que ses lecteurs portent :
     la durée de ses pas et de son écoute, mesurée — par paire —, les
     tâches longues par coupable, le débit et les images perdues de chaque
     lecteur, les blocs que sa capture reçoit ; et un déplacement dit ce
     qu'il a obtenu — le recul de « xray », calage du lecteur compris
     (0,15 s au faux). Plus d'horloge à 50 Hz, plus de niveaux, plus de
     sonde. Firefox ne dit ni ses tâches longues — et le rapport le dit,
     au lieu d'annoncer « 0 » — ni les images d'une vidéo de capture, dont
     le décor est fait. Mutants — le coût jamais compté ; la position d'un
     essai jamais lue ; les tâches longues à « 0 » sous Firefox. */
  const finRecul = evenements(rA).map((x) => /xray · fin de recul · position [\d.]+ → [\d.]+ en [\d.]+ s : (-?[\d.]+) s/.exec(x)).find(Boolean);
  const t = rA.tuiles || {};
  const sondeLa = await page.evaluate(() => 'sonde' in (window.tse || {})).catch(() => null);
  ok('au rapport : le coût de la salle, les tâches longues par coupable, la charge de chaque lecteur, le recul obtenu',
     cA && /^[\d.]+ ms en moyenne · [\d.]+ au plus · \d+ fois$/.test(rA.charge?.pas || '')
     && /^[\d.]+ ms en moyenne · [\d.]+ au plus · \d+ fois · [\d.]+ ms par paire$/.test(rA.charge?.ecoute || '')
     && (MOTEUR === 'firefox' ? rA.charge?.tachesLongues === 'non mesurées par ce navigateur'
       : /^page \d+ · \d+ ms ; lecteurs \d+ · \d+ ms ; chats \d+ · \d+ ms ; autres \d+ · \d+ ms$/.test(rA.charge?.tachesLongues || ''))
     && ['xray', 'lima', 'mike'].every((ch) => (MOTEUR === 'firefox' ? t[ch]?.imagesPerdues === null : /^[\d.]+ % de \d+$/.test(t[ch]?.imagesPerdues || '')) && 'debitKbps' in (t[ch] || {})
       && / · blocs \d+\/10 s/.test(t[ch]?.ecoute || '') && t[ch]?.avertissement === null)
     && !!finRecul && Number(finRecul[1]) < -0.1 && Number(finRecul[1]) > -0.7
     && sondeLa === false && !('horloge' in (t.xray?.serie || {}))
     && !('ecartHorloge' in (rA.instant || {})) && !/niveaux/.test(JSON.stringify(rA.ecoute?.paires || {})),
     JSON.stringify({ cA, charge: rA.charge, finRecul: finRecul && finRecul[0],
                      tuiles: Object.fromEntries(Object.entries(t).map(([k, x]) => [k, [x.imagesPerdues, x.debitKbps, x.ecoute, x.avertissement]])) }));

  /* LA FENÊTRE RÉTRÉCIT : deux tuiles tiennent, « mike » sort de la grille
     — son lecteur est détruit. Le calage l'oublie : son état, sa paire, sa
     mesure, et le journal le dit. La fenêtre revenue, « mike » revient
     avec un lecteur neuf : LIBRE, et non « calée » sur la foi de l'ancien ;
     remesurée, elle se recale — sans un geste, rien n'ayant bougé ici.
     Mutant — la tuile sortie jamais oubliée : revenue, elle est « calée »
     d'emblée, son ancien historique dans sa paire. */
  await page.setViewportSize({ width: 1366, height: 658 });
  await attendre(page, () => !window.tse.salle.rapport().tuiles?.mike, 8_000);
  const rB = await rapport();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await attendre(page, () => !!window.tse.salle.rapport().tuiles?.mike, 8_000);
  const rC = await rapport();
  ok('une tuile sortie de la grille est oubliée du calage ; revenue, son lecteur neuf est libre, sans son ancien historique',
     !rB.tuiles?.mike && !('mike' in (rB.calage?.tuiles || {})) && !rB.ecoute?.paires?.['xray~mike']
     && journal(rB).some((x) => /mike : sortie de la grille — oubliée$/.test(x)) && rB.charge?.sorties === 1
     && evenements(rB).some((x) => /mike · sortie de la grille — son lecteur détruit/.test(x))
     && rC.calage?.tuiles?.mike === 'libre' && !rC.ecoute?.historique?.['xray~mike'],
     JSON.stringify({ tuilesB: Object.keys(rB.tuiles || {}), etatsB: rB.calage?.tuiles, sorties: rB.charge?.sorties,
                      etatsC: rC.calage?.tuiles, histC: rC.ecoute?.historique?.['xray~mike'] }));
  const cC = await calee(300_000);
  const rC2 = await rapport();
  ok('…et, remesurée, elle se recale sans un geste',
     cC && gestes(rC2).length === gestes(rA).length,
     JSON.stringify({ cC, gestes: gestes(rC2), etats: rC2.calage?.tuiles }));

  /* L'ONGLET CACHÉ : les tuiles muettes en pause, et leur relation à la
     référence n'est plus connue — « mike » redevient libre. Rien ne s'y
     corrèle : douze secondes cachées, pas un calcul de plus. Revenu, la
     reprise délie encore, et l'écoute reprend.
     Mutants — la pause qui laisse la tuile « calée » ; les calculs qui
     continuent onglet caché. */
  const cacher = (oui) => page.evaluate((o) => {
    if (o) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else {
      delete document.hidden;
      delete document.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, oui);
  await cacher(true);
  await wait(page, 1_000);
  const rD = await rapport();
  await wait(page, 12_000);
  const rE = await rapport();
  await cacher(false);
  const reprise = await tant((n) => (window.tse.salle.rapport().ecoute?.calculs || 0) > n, 20_000, rE.ecoute?.calculs || 0);
  const rF = await rapport();
  ok('onglet caché : la tuile mise en pause est déliée, et pas un calcul du son tant qu\'il l\'est ; revenu, l\'écoute reprend',
     rD.calage?.tuiles?.mike === 'libre' && rD.pausesCachees >= 1
     && rE.ecoute?.calculs === rD.ecoute?.calculs && rE.charge?.ecoute === rD.charge?.ecoute
     && reprise
     && evenements(rF).some((x) => /onglet caché/.test(x)) && evenements(rF).some((x) => /onglet revenu/.test(x)),
     JSON.stringify({ etatD: rD.calage?.tuiles, pauses: rD.pausesCachees, calculs: [rD.ecoute?.calculs, rE.ecoute?.calculs, rF.ecoute?.calculs],
                      cout: [rD.charge?.ecoute, rE.charge?.ecoute], etatF: rF.calage?.tuiles }));

  /* LE BANC AUSSI. La fenêtre rétrécie, « mike » sort de nouveau ; un clic
     sur sa vignette la fait revenir à la place de la tuile muette entendue
     il y a le plus longtemps — « lima », qui sort à son tour, et que le
     calage oublie de même. Mutant — la tuile remplacée jamais oubliée. */
  await page.setViewportSize({ width: 1366, height: 658 });
  await attendre(page, () => !!document.querySelector('#tse-salle .tse-salle__remplacant[data-tse-salle-chaine="mike"]'), 8_000);
  await page.evaluate(() => document.querySelector('#tse-salle .tse-salle__remplacant[data-tse-salle-chaine="mike"]')?.click());
  await attendre(page, () => !!window.tse.salle.rapport().tuiles?.mike && !window.tse.salle.rapport().tuiles?.lima, 8_000);
  const rH = await rapport();
  ok('une tuile remplacée depuis le banc sort de la grille, et le calage l\'oublie aussi',
     !!rH.tuiles?.mike && !rH.tuiles?.lima && rH.son === 'mike' && rH.charge?.sorties === 3
     && evenements(rH).some((x) => /lima · sortie de la grille — son lecteur détruit/.test(x)) && !rH.ecoute?.paires?.['xray~lima'],
     JSON.stringify({ tuiles: Object.keys(rH.tuiles || {}), son: rH.son, sorties: rH.charge?.sorties, paires: Object.keys(rH.ecoute?.paires || {}) }));
  await page.evaluate(() => window.tse.salle.fermer()).catch(() => {});
  await page.setViewportSize({ width: 1920, height: 1080 });

  /* L'AVERTISSEMENT DE CONTENU, LEVÉ COMME DANS L'APERÇU. « gate » montre
     l'écran d'acquittement de Twitch, qu'un clic sur son bouton lève ;
     « tetu » le garde, et remonte un bouton neuf à chaque clic, comme React.
     Un clic par bouton, cinq au plus ; au rapport, vu et levé, ou encore à
     l'écran. Mutants — l'avertissement jamais levé ; les clics sans borne. */
  const LECTEUR_GATE = `<!doctype html><html><body style="margin:0">
    <video id="v" muted playsinline style="width:320px;height:180px"></video>
    <button data-a-target="player-mute-unmute-button">son</button>
    <div id="voile" data-a-target="content-classification-gate-overlay" style="position:absolute;inset:0;background:#222">
      <button data-a-target="content-classification-gate-overlay-start-watching-button" style="width:120px;height:30px">Commencer</button>
    </div>
    <script>
      (() => {
        const ch = new URLSearchParams(location.search).get('channel');
        window.__clicsGate = 0;
        const v = document.getElementById('v');
        const c = document.createElement('canvas');
        c.width = 32; c.height = 18; c.getContext('2d').fillRect(0, 0, 32, 18);
        v.srcObject = c.captureStream(10);
        const armer = (b) => b.addEventListener('click', () => {
          window.__clicsGate += 1;
          if (ch === 'tetu') { const n = b.cloneNode(true); b.replaceWith(n); armer(n); return; }
          document.getElementById('voile').remove();
          v.play().catch(() => {});
        });
        armer(document.querySelector('[data-a-target="content-classification-gate-overlay-start-watching-button"]'));
      })();
    </script>
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
  </body></html>`;
  await page.route((url) => url.hostname === 'player.twitch.tv' && ['gate', 'tetu'].includes(url.searchParams.get('channel')),
    (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: LECTEUR_GATE }));
  await page.evaluate(() => window.tse.salle.ouvrir('gate', 'tetu'));
  await wait(page, 9_000);
  const rG = await rapport();
  const dans = async (ch) => cadre(ch)?.evaluate(() => ({ clics: window.__clicsGate, voile: !!document.getElementById('voile') })).catch(() => null);
  const g = await dans('gate'), tt = await dans('tetu');
  ok('l\'avertissement de contenu est levé dans la salle, comme dans l\'aperçu — un clic par bouton, cinq au plus',
     rG.tuiles?.gate?.avertissement === 'levé · 1 clic(s)' && g?.clics === 1 && g?.voile === false
     && rG.tuiles?.tetu?.avertissement === 'à l\'écran · 5 clic(s)' && tt?.clics === 5 && tt?.voile === true
     && evenements(rG).some((x) => /gate · avertissement de contenu à l'écran — levé, comme dans l'aperçu/.test(x)),
     JSON.stringify({ gate: [rG.tuiles?.gate?.avertissement, g], tetu: [rG.tuiles?.tetu?.avertissement, tt] }));
  await page.close();
});

/* ═════════ OÙ EN EST LE CALAGE, À GAUCHE DU BOUTON DU CHAT (4.25.0.11-12) ═══
   DEMANDÉ DEUX FOIS. D'abord « à droite de "Pas de points de chaîne dans la
   salle", mets l'état du calage en direct, sois précis » ; puis, une capture
   à l'appui, « mets-le finalement sur la partie droite, à gauche du bouton
   "Masquer le chat". Il faudrait que l'ensemble des infos tiennent dans ce
   petit espace ». Les scénarios du calage (182 à 184) relèvent ce que
   l'en-tête dit pendant qu'il travaille. Celui-ci éprouve sa place, ses deux
   lignes, les états où le calage ne travaille pas, les dispositions de la
   salle, et que la forme la plus serrée tient, dans les dix langues, dans la
   colonne la plus étroite que la salle donne à un chat.
   La police est celle de Twitch, Inter : les largeurs sont celles du vrai. */
scenario('214. L\'état du calage à gauche du bouton du chat — deux lignes entières, chaque état, chaque disposition, dix langues', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; } body { font-family: Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
  /* CE QUE L'EN-TÊTE MONTRE, ET OÙ. `deborde` : une ligne dont le texte est
     plus large que sa boîte — lu sur la plage du texte, au pixel près. */
  const lire = () => page.evaluate(() => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    if (!el) return null;
    const rect = (e) => e.getBoundingClientRect();
    const vu = (e) => !!e && getComputedStyle(e).display !== 'none' && rect(e).width > 0
      && !e.closest('[hidden]') && getComputedStyle(e.closest('.tse-salle__titre-bloc') || e).display !== 'none';
    const plage = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
    const l1 = el.querySelector('.tse-salle__calage-l1'), l2 = el.querySelector('.tse-salle__calage-l2');
    // Le bouton et la ligne se cherchent où ils sont, pas où l'état devrait être : un état mal placé échoue, il ne plante pas.
    const bouton = document.querySelector('#tse-salle .tse-salle__bouton-chat');
    const haut = el.closest('.tse-salle__haut, .tse-salle__tete') || el.parentElement;
    const titre = haut.querySelector('.tse-salle__titre'), note = haut.querySelector('.tse-salle__note');
    const point = el.querySelector('.tse-salle__calage-point');
    const rc = rect(el), rb = rect(bouton), rh = rect(haut), st = getComputedStyle(haut);
    const aff = window.tse.salle.rapport().calageAffiche;
    return {
      texte: aff?.texte, ton: el.dataset.ton, titreInfo: el.title, aff,
      lignes: [l1.textContent, l2.hidden ? '' : l2.textContent],
      deborde: [l1, l2].some((e) => !e.hidden && e.firstChild && plage(e) > rect(e).width + 0.5),
      visible: vu(el), point: getComputedStyle(point).backgroundColor, pointMuet: point.getAttribute('aria-hidden'),
      avantBouton: el.nextElementSibling === bouton, ecartBouton: Math.round((rb.left - rc.right) * 10) / 10,
      milieu: Math.abs((rc.top + rc.bottom) / 2 - (rb.top + rb.bottom) / 2),
      dedans: rc.left >= rh.left + parseFloat(st.paddingLeft) - 0.5 && rb.right <= rh.right - parseFloat(st.paddingRight) + 0.5,
      dansHaut: !!el.closest('.tse-salle__haut'), dansPastille: !!el.closest('.tse-salle__tete'),
      colonne: haut.closest('.tse-salle__chat--droite') ? 'droite' : haut.closest('.tse-salle__chat--gauche') ? 'gauche' : 'pastille',
      titreVu: vu(titre), titreEntier: !titre || !vu(titre) || plage(titre) <= rect(titre).width + 0.5,
      titreAvant: !vu(titre) || rect(titre).right <= rc.left - 9.5,
      noteVue: vu(note), noteLarge: vu(note) ? Math.round(rect(note).width) : 0, hautLarge: Math.round(rh.width),
    };
  });
  const texteVaut = (motif, ms = 15_000) => tant((m) => new RegExp(m).test(window.tse.salle.rapport().calageAffiche?.texte || ''), ms, motif.source);
  const GRIS = 'rgb(173, 173, 184)', AMBRE = 'rgb(245, 166, 35)';
  const memes = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* a) SA PLACE. Deux streams sur 1920 px : deux chats, le titre en haut de
     celui de gauche, les commandes en haut de celui de droite — c'est la
     capture de la demande. L'état y est juste avant le bouton, à dix pixels,
     centré sur lui, dans la colonne ; deux lignes entières. Le point est muet
     pour la synthèse vocale. La salle vient de la console : rien ne lance le
     calage — « Calage / non démarré », en gris ; le rapport garde ce qui est
     affiché, et pourquoi (`voisins` : rien d'autre sur la ligne).
     Mutants — l'état laissé à droite de la note ; posé après le bouton. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'quebec'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 2, 20_000);
  const a = await lire();
  ok('à gauche de « Masquer le chat », dans la colonne de droite : « Calage / non démarré », deux lignes entières, point gris',
     !!a && a.visible && a.dansHaut && a.colonne === 'droite' && a.avantBouton && Math.abs(a.ecartBouton - 10) <= 1
     && a.milieu <= 1 && a.dedans && !a.deborde && a.pointMuet === 'true'
     && memes(a.lignes, ['Calage', 'non démarré']) && a.ton === 'coupe' && a.point === GRIS
     && a.titreInfo === 'Calage non démarré' && a.texte === 'Calage non démarré'
     && memes(a.aff?.lignes, a.lignes) && a.aff?.voisins === 'colonne' && a.aff?.forme === 0,
     JSON.stringify(a));

  /* b) LE RÉGLAGE : coupé, l'en-tête le dit ; rallumé, la salle de la console
     ne repart pas seule — « non démarré » de nouveau, pas « coupé ». */
  await page.evaluate(() => window.tse.options.poser('salleAuto', false));
  const coupe = await texteVaut(/^Calage coupé dans les réglages$/);
  const b1 = await lire();
  await page.evaluate(() => window.tse.options.poser('salleAuto', true));
  const rallume = await texteVaut(/^Calage non démarré$/);
  ok('le réglage coupé : « Calage coupé / dans les réglages » ; rallumé, « Calage / non démarré » de nouveau',
     coupe && memes(b1.lignes, ['Calage coupé', 'dans les réglages']) && !b1.deborde
     && rallume && memes((await lire()).lignes, ['Calage', 'non démarré']), JSON.stringify(b1));

  /* c) LANCÉ : sur quoi il se cale, puis la tuile et son état — en ambre.
     L'infobulle détaille : le repère, chaque tuile en phrase entière, la
     règle des calculs, les corrections. */
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const ecoute = await texteVaut(/^Calage sur xray · quebec à l'écoute( [0-3]\/3)?$/);
  const c1 = await lire();
  const lignesC = (c1?.titreInfo || '').split('\n');
  ok('lancé : « Calage sur xray / quebec : à l\'écoute x/3 », en ambre, et l\'infobulle le détaille',
     ecoute && c1.lignes[0] === 'Calage sur xray' && /^quebec : à l'écoute( [0-3]\/3)?$/.test(c1.lignes[1]) && !c1.deborde
     && c1.ton === 'travail' && c1.point === AMBRE
     && lignesC[0] === 'Repère : xray, la tuile qui a le son — les autres se calent sur elle.'
     && /^quebec à l'écoute( [0-3]\/3)?$/.test(lignesC[1] || '') && /^x\/3 : /.test(lignesC[2] || '')
     && lignesC[3] === 'Corrections faites : 0',
     JSON.stringify(c1));

  /* d) UNE PUB : sur le repère, tout attend — en gris ; sur l'autre tuile,
     elle seule est dite en pub. */
  await cadre('xray')?.evaluate(() => window.__pub(9000)).catch(() => null);
  const pubRef = await texteVaut(/^Calage en pause : xray, qui a le son, est en pub$/);
  const d1 = await lire();
  await tant(() => !/en pub/.test(window.tse.salle.rapport().calageAffiche?.texte || ''), 20_000);
  await cadre('quebec')?.evaluate(() => window.__pub(9000)).catch(() => null);
  const pubTuile = await texteVaut(/^Calage sur xray · quebec en pub$/);
  const d2 = await lire();
  ok('une pub sur le repère : « Calage en pause / xray, le repère, en pub », en gris ; sur l\'autre : « quebec : en pub »',
     pubRef && memes(d1.lignes, ['Calage en pause', 'xray, le repère, en pub']) && d1.ton === 'pause' && d1.point === GRIS && !d1.deborde
     && pubTuile && memes(d2.lignes, ['Calage sur xray', 'quebec : en pub']), JSON.stringify({ d1, d2 }));
  await tant(() => !/en pub/.test(window.tse.salle.rapport().calageAffiche?.texte || ''), 20_000);

  /* e) ARRÊTÉ à la console : « Calage / arrêté ». Relancé, puis coupé par le
     réglage : « coupé » ; le réglage rallumé, la salle de la console reste
     arrêtée — l'en-tête ne dit plus « coupé ». */
  await page.evaluate(() => window.tse.salle.auto(false));
  const arrete = await texteVaut(/^Calage arrêté$/);
  const e1 = await lire();
  await page.evaluate(() => window.tse.salle.auto(0.1));
  await texteVaut(/^Calage sur xray · /);
  await page.evaluate(() => window.tse.options.poser('salleAuto', false));
  const coupe2 = await texteVaut(/^Calage coupé dans les réglages$/);
  await page.evaluate(() => window.tse.options.poser('salleAuto', true));
  const arrete2 = await texteVaut(/^Calage arrêté$/);
  const e2 = await lire();
  ok('arrêté : « Calage / arrêté » ; coupé par le réglage, puis le réglage rallumé sans relance : « arrêté »',
     arrete && memes(e1.lignes, ['Calage', 'arrêté']) && coupe2 && arrete2 && memes(e2.lignes, ['Calage', 'arrêté']) && e2.ton === 'coupe',
     JSON.stringify({ e1, e2 }));

  /* f) LE SON PASSE À L'AUTRE TUILE : elle devient le repère après quinze
     secondes d'écoute — à l'échelle 1 —, et l'en-tête compte le temps qui
     reste. */
  await page.evaluate(() => window.tse.salle.auto(1));
  await texteVaut(/^Calage sur xray · /);
  await page.evaluate(() => window.tse.salle.son(1));
  const bascule = await texteVaut(/^Calage : quebec a le son, et devient le repère dans ([1-9]|1[0-5]) s$/);
  const f1 = await lire();
  ok('le son passe à « quebec » : « Calage en pause / quebec repère dans N s », en gris',
     bascule && f1.lignes[0] === 'Calage en pause' && /^quebec repère dans ([1-9]|1[0-5]) s$/.test(f1.lignes[1])
     && f1.ton === 'pause' && f1.point === GRIS && !f1.deborde, JSON.stringify(f1));
  await page.evaluate(() => window.tse.salle.auto(false));

  /* g) SANS CAPTURE DU SON, le calage ne démarre pas, et l'en-tête dit
     pourquoi. On retire `captureStream` le temps de l'essai. */
  const capture = await page.evaluate(() => {
    window.__captureStream = HTMLMediaElement.prototype.captureStream;
    delete HTMLMediaElement.prototype.captureStream;
    return { refus: window.tse.salle.auto(0.1).erreur || null };
  });
  const indispo = await texteVaut(/^Calage indisponible : ce navigateur ne capture pas le son$/);
  const g1 = await lire();
  await page.evaluate(() => { HTMLMediaElement.prototype.captureStream = window.__captureStream; });
  ok('sans capture du son : « Calage indisponible / son non capturable », en gris',
     !!capture.refus && indispo && memes(g1.lignes, ['Calage indisponible', 'son non capturable']) && g1.ton === 'coupe' && !g1.deborde,
     JSON.stringify({ capture, g1 }));

  /* h) SANS CHAT, la salle n'a plus de colonne : le titre et le bouton
     passent dans la pastille en haut à droite, et l'état s'y tait — comme
     la note. Le chat revenu, il revient à gauche du bouton, et se remesure.
     Mutant — l'état affiché dans la pastille. */
  await page.click('#tse-salle .tse-salle__bouton-chat');
  const sansChat = await tant(() => !!document.querySelector('#tse-salle .tse-salle__tete .tse-salle__calage'), 5_000);
  const h1 = await lire();
  await page.click('#tse-salle .tse-salle__bouton-chat');
  const avecChat = await tant(() => !!document.querySelector('#tse-salle .tse-salle__haut .tse-salle__calage'), 5_000);
  const h2 = await lire();
  ok('sans chat, l\'état se tait dans la pastille ; le chat revenu, il revient à gauche du bouton, entier',
     sansChat && h1.dansPastille && !h1.visible && avecChat && h2.visible && h2.avantBouton && h2.colonne === 'droite' && !h2.deborde
     && h2.aff?.voisins === 'colonne',
     JSON.stringify({ h1, h2 }));

  /* l) UNE POLICE ARRIVÉE APRÈS COUP change la largeur des lettres sans
     changer leur texte : rien dans ce que l'en-tête dit n'a bougé, et
     pourtant il doit se remesurer (cf. `loadingdone`). On l'imite : les
     lettres des deux lignes s'élargissent, puis la fin d'un chargement de
     police s'annonce, comme le navigateur le fait. L'état — indisponible,
     immobile — ne tient plus nulle part : le rapport le dit coupé. Les
     lettres rendues, il tient de nouveau.
     Mutant — la police chargée ignorée. */
  const large = await page.addStyleTag({ content: '.tse-salle__calage-l1, .tse-salle__calage-l2 { letter-spacing: 40px !important; }' });
  await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
  const remesuree = await tant(() => window.tse.salle.rapport().calageAffiche?.coupee === true, 5_000);
  await large.evaluate((e) => e.remove());
  await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
  const rendue = await tant(() => window.tse.salle.rapport().calageAffiche?.coupee !== true, 5_000);
  ok('une police chargée après coup : l\'en-tête se remesure, sans que rien de ce qu\'il dit ait changé',
     remesuree && rendue && !(await lire()).deborde, JSON.stringify(await lire()));

  /* m) LA FENÊTRE CHANGE, L'ÉTAT NON : la salle se redispose — deux chats à
     1920 px, un seul à 1280, le titre alors sur la même ligne — et l'en-tête
     se remesure sur-le-champ, sans attendre d'avoir autre chose à dire ;
     rélargie, il revient seul avec le bouton.
     Mutant — pas de remesure après une disposition. */
  await page.setViewportSize({ width: 1280, height: 720 });
  const redisposee = await tant(() => window.tse.salle.rapport().calageAffiche?.voisins !== 'colonne', 5_000);
  const m1 = await lire();
  await page.setViewportSize({ width: 1920, height: 1080 });
  const elargie = await tant(() => window.tse.salle.rapport().calageAffiche?.voisins === 'colonne', 5_000);
  const m2 = await lire();
  ok('la fenêtre rétrécie, un seul chat : l\'en-tête se remesure aussitôt, le titre entier à sa gauche ; rélargie, il revient seul avec le bouton',
     redisposee && ['note', 'titre'].includes(m1.aff?.voisins) && m1.titreVu && m1.titreEntier && m1.titreAvant && !m1.deborde && m1.dedans
     && elargie && m2.colonne === 'droite' && !m2.deborde && m2.dedans,
     JSON.stringify({ m1, m2 }));

  /* i) TOUTES LES DISPOSITIONS. Deux à six streams, de 1920 à 1280 px : un
     chat ou deux, une colonne de 340 px ou plus. Le calage lancé, l'en-tête
     écrit ce qu'il écrit — et dans chacune, aucune ligne ne déborde, l'état
     est à dix pixels avant le bouton, dans la colonne ; le titre, s'il est là,
     est entier et à sa gauche ; la note, si elle est là, a ses 60 px ; et ce
     que le rapport dit avoir fait (`voisins`) est ce qu'on voit. Avec un seul
     chat, la note puis le titre cèdent la place avant que l'état soit coupé.
     Mutants — pas de mesure (la phrase coupée) ; le titre jamais retiré. */
  const dispositions = [];
  for (const [w, h, n] of [[1920, 1080, 2], [1920, 1080, 3], [1920, 1080, 4], [1920, 1080, 6], [1600, 900, 2], [1366, 768, 2], [1280, 720, 2], [1280, 720, 3]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((k) => window.tse.salle.ouvrir(...['xray', 'quebec', 'mike', 'india', 'papa', 'uniform'].slice(0, k)), n);
    await attendre(page, () => (window.tse.salle.rapport().instant?.releves || 0) >= 2, 20_000);
    await page.evaluate(() => window.tse.salle.auto(0.1));
    await wait(page, 7_000);
    const x = await lire();
    const chat = !!x && !x.dansPastille;
    const v = x?.aff?.voisins;
    const accord = !chat || (v === 'colonne' ? x.colonne === 'droite' && !x.titreVu
      : v === 'note' ? x.titreVu && x.noteVue : v === 'titre' ? x.titreVu && !x.noteVue : v === 'seul' ? !x.titreVu && !x.noteVue : false);
    dispositions.push({ w, n, chat, v, forme: x?.aff?.forme, lignes: x?.lignes, haut: x?.hautLarge,
                        bon: !chat || (x.visible && !x.deborde && x.avantBouton && Math.abs(x.ecartBouton - 10) <= 1 && x.dedans
                                       && x.titreEntier && x.titreAvant && (!x.noteVue || x.noteLarge >= 59) && accord && !x.aff.coupee) });
  }
  ok('dans chaque disposition — 2 à 6 streams, 1920 à 1280 px —, l\'état tient entier à gauche du bouton, et le titre ne cède que s\'il le faut',
     dispositions.every((d) => d.bon) && dispositions.some((d) => d.chat && d.v === 'colonne') && dispositions.some((d) => d.chat && d.v !== 'colonne'),
     JSON.stringify(dispositions));
  /* DEUX STREAMS — la salle de la capture —, la forme la plus riche partout :
     le repère, la tuile par son nom, son état. La note cède sa place avant
     que l'état perde un mot. Mutant — la note gardée au prix de la forme. */
  ok('…et à deux streams, la forme entière — « Calage sur xray / quebec : … » — dans chacune des quatre largeurs',
     dispositions.filter((d) => d.n === 2).length === 4
     && dispositions.filter((d) => d.n === 2).every((d) => d.chat && d.forme === 0 && d.lignes?.[0] === 'Calage sur xray' && /^quebec : /.test(d.lignes?.[1] || '')),
     JSON.stringify(dispositions.filter((d) => d.n === 2)));
  await page.setViewportSize({ width: 1920, height: 1080 });

  /* j) LA FORME LA PLUS SERRÉE TIENT PARTOUT, DANS LES DIX LANGUES. La
     colonne la plus étroite qu'un chat reçoit est de 340 px
     (SALLE_CHAT_PX) ; on y retire ses marges, le bouton du chat dans cette
     langue, l'écart, le point — avec les fontes calculées du vrai bouton et
     des vraies lignes. Chaque état — vingt états de tuile dans les deux sens,
     le compte de plusieurs tuiles, les huit états où le calage ne travaille
     pas, le tout calé —, avec les nombres les plus larges qu'il porte
     (9,99 s ; 45,25 s pour un écart ; 6/6 ; 20/20 s ; 15 s), doit y tenir sur
     ses deux lignes sans nom de chaîne. C'est la promesse : quel que soit
     l'état, quelle que soit la langue, ce qui s'affiche est entier.
     Mutant — une forme courte rallongée. */
  const srcContenu = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const STRINGS_214 = new Function(`${srcContenu.match(/const plurielSlave = [\s\S]*?\n {2}\};/)[0]}\n`
    + `${srcContenu.match(/const STRINGS = Object\.freeze\(\{[\s\S]*?\n {2}\}\);/)[0]}; return STRINGS;`)();
  const CAUSES = ['pub', 'retombee', 'ecart', 'calee', 'laissee', 'recul', 'tampon', 'arriere', 'loin', 'verif', 'ecoute', 'voix', 'echo',
                  'ambigu', 'aligne', 'verifAligne', 'verifConfirmer', 'confirmer', 'repereRecul', 'repereTampon'];
  const SALLE = ['nonDemarre', 'coupe', 'arrete', 'indispo', 'seule', 'ecoute', 'refPub', 'bascule'];
  const langues = Object.entries(STRINGS_214).map(([l, S]) => {
    const nb = (x) => new Intl.NumberFormat(S.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x);
    const formes = [[S.uiCalToutCourt, '']];
    for (const c of CAUSES) for (const avance of [true, false]) {
      formes.push([S.uiCalMot, S.uiCalCourt({ cause: c, s: nb(['ecart', 'loin', 'retombee'].includes(c) ? 45.25 : 9.99), avance, x: 6, m: 6, el: 20, tot: 20, max: 3 })]);
    }
    for (let k = 0; k <= 5; k++) formes.push([S.uiCalMot, S.uiCalCompte(k, 5)]);
    for (const k of SALLE) formes.push([S.uiCalMot, S.uiCalSalle(k, { s: 15 })[1]]);
    return { l, bouton: S.uiSalleChatMasquer, formes };
  });
  const budget = await page.evaluate((L) => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    const bouton = document.querySelector('#tse-salle .tse-salle__bouton-chat');
    const haut = bouton.closest('.tse-salle__haut, .tse-salle__tete'), commandes = bouton.parentElement;
    const l1 = el.querySelector('.tse-salle__calage-l1'), l2 = el.querySelector('.tse-salle__calage-l2');
    const point = el.querySelector('.tse-salle__calage-point');
    const px = (v) => parseFloat(v) || 0;
    const mesure = (texte, modele) => {
      const s = document.createElement('span');
      const cs = getComputedStyle(modele);
      s.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
      s.textContent = texte;
      document.getElementById('tse-salle').appendChild(s);
      const w = s.getBoundingClientRect().width;
      s.remove();
      return w;
    };
    const sh = getComputedStyle(haut), sb = getComputedStyle(bouton);
    const marge = px(sh.paddingLeft) + px(sh.paddingRight) + px(getComputedStyle(commandes).columnGap)
      + point.getBoundingClientRect().width + px(getComputedStyle(el).columnGap) + 1;
    const trop = [];
    for (const x of L) {
      const b = mesure(x.bouton, bouton) + px(sb.paddingLeft) + px(sb.paddingRight) + px(sb.borderLeftWidth) + px(sb.borderRightWidth);
      const place = 340 - marge - b;
      for (const [a, c] of x.formes) {
        const w1 = mesure(a, l1), w2 = c ? mesure(c, l2) : 0;
        if (w1 > place || w2 > place) trop.push(`${x.l} (${Math.round(place)} px) « ${a} / ${c} » ${Math.round(Math.max(w1, w2))} px`);
      }
    }
    return { trop, n: L.reduce((s, x) => s + x.formes.length, 0) };
  }, langues);
  ok('dans les dix langues, chaque état tient en entier dans la colonne la plus étroite, à côté de « Masquer le chat »',
     budget.n === 10 * (1 + 40 + 6 + 8) && budget.trop.length === 0, JSON.stringify(budget));

  /* k) UNE TUILE SEULE : rien à caler contre quoi — en pause, et il le dit.
     Mutant — « tout est calé » sur une salle d'une tuile. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray'));
  // Une tuile seule ne fait pas de tour : il en faut deux pour un écart.
  await attendre(page, () => (window.tse.salle.rapport().instant?.releves || 0) >= 2, 20_000);
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const seule = await texteVaut(/^Calage en pause : une seule tuile à l'écran$/);
  const k1 = await lire();
  /* La première ligne entière si elle tient dans la place, « Calage » sinon :
     cela dépend de la police de la machine — 85 px, juste assez pour Inter,
     pas pour Liberation Sans. La largeur se mesure donc ici. */
  const large1 = await page.evaluate(() => {
    const l1 = document.querySelector('#tse-salle .tse-salle__calage-l1'), s = document.createElement('span'), cs = getComputedStyle(l1);
    s.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
    s.textContent = 'Calage en pause';
    document.getElementById('tse-salle').appendChild(s);
    const w = s.getBoundingClientRect().width;
    s.remove();
    return w;
  });
  ok('une tuile seule : « Calage en pause / une seule tuile », en gris — « Calage » seul là où la première ligne ne tiendrait pas',
     seule && memes(k1.lignes, [large1 <= k1.aff.place ? 'Calage en pause' : 'Calage', 'une seule tuile']) && k1.ton === 'pause' && !k1.deborde, JSON.stringify(k1));
  await page.close();
});
