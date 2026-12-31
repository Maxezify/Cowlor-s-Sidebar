// Les archives YouTube et Repère, sur l'extension chargée et un faux YouTube.
import { readFileSync, writeFileSync, rmSync, mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { scenario, ok, wait, RACINE, SUPPORT, OUTILS } from '../support/banc.mjs';
import { SANS_RESEAU } from '../support/navigateur.mjs';
import { PIXEL } from '../support/pages.mjs';
import { brancherYoutube, CHAINES, uc } from '../support/youtube-factice.mjs';

/* ═════════ LES ARCHIVES YOUTUBE ET REPÈRE (4.33.0.27) ══════════════════════
   L'extension réelle, encore, comme au 211 : les archives vivent dans un
   monde isolé, parlent au fond de tâche et à un script posé dans des cadres
   youtube.com — rien de tout cela ne se simule en chargeant un fichier à la
   main. Twitch est page.html, YouTube est tests/support/youtube-factice.mjs, qui
   répond comme le site répond ; le script des cadres est le vrai.

   DEUX MONTAGES. Le premier garde le manifeste tel qu'il part : l'accès à
   YouTube y est facultatif, et n'a pas été donné. C'est lui qui prouve la
   promesse qui compte : avant un oui, rien n'est demandé, à personne. Le
   second a l'accord d'avance — la question du navigateur ne se presse pas
   d'ici —, et déroule tout le reste. */
scenario('242. Les archives YouTube et Repère — l\'accord, la barre, les playlists, la coche, la recherche dans ce qui se dit', async () => {
  const LIVRE = new Function(`return ${readFileSync(join(OUTILS, 'addon.mjs'), 'utf8')
    .match(/const LIVRE = (\[[\s\S]*?\]);/)[1]};`)();
  const decor = readFileSync(join(SUPPORT, 'page.html'), 'utf8')
    .replace(/<script src="\.\/adblock\.test\.js"><\/script>[\s\S]*?<\/body>/, '<main></main></body>');
  const T = JSON.parse(readFileSync(join(RACINE, 'archives', 'src', 'langues', 'fr.json'), 'utf8'));
  // Le panneau suit la langue du navigateur ; sans locale imposée, Chromium parle anglais.
  const MSG = JSON.parse(readFileSync(join(RACINE, '_locales', 'en', 'messages.json'), 'utf8'));
  const monter = async (accord) => {
    const dossier = mkdtempSync(join(tmpdir(), 'tse-archives-'));
    const ext = join(dossier, 'extension');
    mkdirSync(ext);
    for (const f of LIVRE) cpSync(join(RACINE, f), join(ext, f), { recursive: true });
    const man = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
    if (man.background?.scripts) man.background = { service_worker: man.background.scripts[0] };
    delete man.browser_specific_settings;
    if (accord) {
      man.permissions = man.optional_permissions;
      man.host_permissions = man.optional_host_permissions;
      delete man.optional_permissions;
      delete man.optional_host_permissions;
    }
    writeFileSync(join(ext, 'manifest.json'), JSON.stringify(man, null, 2));
    // Le voile du démarrage attend quinze secondes un relevé que ce décor ne rend pas : la bulle, elle, attend le voile.
    const voile = readFileSync(join(ext, 'content.js'), 'utf8').replace(/LOADING_TIMEOUT_MS:\s*15_000/, 'LOADING_TIMEOUT_MS: 1_200');
    writeFileSync(join(ext, 'content.js'), voile);
    const ctx = await chromium.launchPersistentContext(join(dossier, 'profil'), {
      ...SANS_RESEAU,
      ...(process.env.TSE_CHROMIUM ? { executablePath: process.env.TSE_CHROMIUM } : { channel: 'chromium' }),
      headless: true, viewport: { width: 1440, height: 900 },
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    await ctx.route('https://www.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: decor }));
    await ctx.route('https://static-cdn.jtvnw.net/**', (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
    const demandes = await brancherYoutube(ctx);
    await ctx.addInitScript(() => {
      if (location.hostname !== 'www.twitch.tv' || top !== window || localStorage.getItem('banc')) return;
      const t = Date.now();
      for (const [k, v] of Object.entries({ banc: '1', 'tse:indice': 'vu', 'tse:roue': 'vu',
        'tse:roster': JSON.stringify({ korbek: t, nyxolia: t - 1, petitorage: t - 2, selmie: t - 3, lunafjord: t - 4 }) })) localStorage.setItem(k, v);
    });
    // Une carte dans la barre : sans elle, le voile du démarrage attend quinze secondes.
    await ctx.addInitScript(() => {
      if (location.hostname !== 'www.twitch.tv' || top !== window) return;
      addEventListener('DOMContentLoaded', () => {
        window.__fx = { korbek: { id: 'k', createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] } };
        window.__addCard('korbek', 'G', '900');
      });
    });
    const page = await ctx.newPage();
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && /archives/.test(m.location().url)) erreurs.push(m.text()); });
    const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
    return { ctx, page, demandes, erreurs, id: new URL(sw.url()).host,
      fin: async () => { await ctx.close(); rmSync(dossier, { recursive: true, force: true }); } };
  };
  const quand = (p, f, arg, ms = 15_000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
  const textes = (p, sel) => p.locator(sel).allInnerTexts();
  /** Les réglages du panneau, dans une page de l'extension : le groupe des archives. */
  const reglages = async (m) => {
    const p = await m.ctx.newPage();
    p.on('pageerror', (e) => m.erreurs.push(e.message));
    await p.addInitScript(() => {
      // Une page de l'extension tient le rôle de la popup : l'onglet « affiché » reste celui de Twitch.
      const d = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (q) => {
        const moi = (await chrome.tabs.getCurrent()).id;
        return q.active ? (await d({})).filter((x) => x.id !== moi).slice(-1) : d(q);
      };
    });
    await p.goto(`chrome-extension://${m.id}/panneau.html`);
    await p.locator('.rail-item[data-id="options"]').click();
    await p.waitForSelector('[data-grp="archives"]', { timeout: 10_000 }).catch(() => {});
    return p;
  };

  /* ══ a) SANS ACCORD : UNE PROPOSITION, ET PAS UNE DEMANDE ════════════════ */
  const a = await monter(false);
  try {
    await a.page.goto('https://www.twitch.tv/');
    const proposee = await quand(a.page, () => !!document.querySelector('#tse-bulle-archives'));
    const dit = proposee ? await a.page.locator('#tse-bulle-archives').innerText() : '';
    await wait(a.page, 1_500);
    ok('a) sans accord : la bulle propose, dit ce qu\'elle demande, et rien n\'est parti vers YouTube ni pour les archives',
       proposee && dit.includes(T.bulleTexte) && dit.includes(T.autoriser) && dit.includes(T.nonMerci)
       && a.demandes.youtube.length === 0 && a.demandes.twitch.length === 0
       && await a.page.locator('#tse-archives-barre').count() === 0, JSON.stringify({ dit: dit.slice(0, 80), d: a.demandes }));
    await a.page.locator('#tse-bulle-archives').getByText(T.nonMerci).click();
    const refus = await a.page.evaluate(() => localStorage.getItem('tse:archives:refus'));
    await a.page.reload();
    await quand(a.page, () => !!document.getElementById('tse-roue'));
    await wait(a.page, 2_000);
    ok('…« Non merci » éteint les archives : la bulle ne revient pas, et toujours aucune demande',
       refus === a.id && await a.page.locator('#tse-bulle-archives').count() === 0
       && a.demandes.youtube.length + a.demandes.twitch.length === 0, JSON.stringify({ refus, d: a.demandes }));
    const pa = await reglages(a);
    const eteinte = await pa.evaluate(() => { const g = document.querySelector('#reglages').firstElementChild; const i = g.querySelector('input[type=checkbox]');
      return { premier: g.dataset.grp, allumee: i?.checked, bloquee: i?.disabled, lignes: g.querySelectorAll('.reg-ligne').length }; });
    ok('…et l\'option, en tête des réglages, se montre éteinte et prête à rallumer',
       eteinte.premier === 'archives' && eteinte.allumee === false && eteinte.bloquee === false && eteinte.lignes === 1, JSON.stringify(eteinte));
    await pa.close();
    /* ÉTEINTES, CE QU'ELLES ONT GARDÉ S'EFFACE ENCORE. Une réponse gardée du
       temps où elles servaient : éteindre l'option ne doit pas la rendre
       inatteignable. Mutant : le groupe s'arrête à l'interrupteur. */
    const base = (faire) => a.page.evaluate((faire) => new Promise((rendre, rater) => {
      const o = indexedDB.open('tse-archives', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('reponses', { keyPath: 'cle' }).createIndex('le', 'le');
      o.onerror = () => rater(o.error);
      o.onsuccess = () => { const s = o.result.transaction('reponses', 'readwrite').objectStore('reponses');
        const r = faire === 'poser' ? s.put({ cle: 'essai', le: Date.now(), v: 1 }) : s.count();
        r.onsuccess = () => { o.result.close(); rendre(r.result); }; };
    }), faire);
    const vides = await a.page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => /archives|repere/.test(n)));
    await base('poser');
    const pe = await reglages(a);
    await pe.locator('[data-grp="archives"]').getByRole('button', { name: MSG.ytEffacerNom.message }).click({ timeout: 6_000 }).catch(() => {});
    await pe.locator('[data-grp="archives"]').getByRole('button', { name: MSG.ytOuiEffacer.message }).click({ timeout: 3_000 }).catch(() => {});
    const effacee = await quand(pe, (t) => document.querySelector('[data-grp="archives"]')?.textContent.includes(t), MSG.ytEffaceFait.message, 6_000);
    ok('…éteintes, elles n\'ont rien créé sur cet ordinateur, et ce qui y serait resté s\'efface encore',
       vides.length === 0 && effacee && await base('compter') === 0, JSON.stringify({ vides, effacee, reste: await base('compter') }));
    await pe.close();
    /* LA TOUTE PREMIÈRE FOIS : la proposition est DANS la bulle de bienvenue. */
    await a.page.evaluate(() => { localStorage.removeItem('tse:archives:refus'); localStorage.removeItem('tse:roue'); });
    await a.page.reload();
    const jointe = await quand(a.page, () => !!document.querySelector('#tse-bulle .ta-bulle--jointe'));
    ok('…chez qui vient d\'installer, la proposition est dans la bulle de bienvenue, sans en ouvrir une seconde',
       jointe && await a.page.locator('#tse-bulle-archives').count() === 0);
    await a.page.locator('#tse-bulle .tse-bulle-croix').first().click();
    const ferme = await quand(a.page, (id) => localStorage.getItem('tse:archives:refus') === id, a.id, 6_000);
    ok('…refermer cette bulle sans répondre vaut un non', ferme && a.demandes.youtube.length === 0);
    ok('…sans une erreur', a.erreurs.length === 0, a.erreurs.join(' | '));
  } finally { await a.fin(); }

  /* ══ b) ACCORD DONNÉ : LA BARRE ═════════════════════════════════════════ */
  const b = await monter(true);
  try {
    const p = b.page;
    await p.goto('https://www.twitch.tv/');
    await quand(p, () => document.querySelectorAll('.ta-bl-carte').length === 9, null, 30_000);
    const barre = await p.evaluate(() => ({ titre: document.querySelector('.ta-bl-titre span')?.textContent,
      cartes: [...document.querySelectorAll('.ta-bl-carte')].map((x) => x.title.split('\n')[0].split(' · ')[1]),
      dans: document.querySelector('#tse-archives-barre')?.closest('.side-nav-section')?.getAttribute('aria-label'),
      derniere: document.querySelector('#tse-archives-barre')?.nextElementSibling === null,
      proposees: [...document.querySelectorAll('.side-nav-section')].filter((s) => s.getAttribute('aria-label') === 'Chaînes live').map((s) => getComputedStyle(s).display) }));
    ok('b) la barre : les dernières archives des chaînes suivies, la plus récente d\'abord, sans Short ni vidéo montée',
       barre.titre === T.dernieresArchives && JSON.stringify(barre.cartes) === JSON.stringify(['Soirée questions', 'Hollow Drift #3',
         'Le live de jeudi', 'Le live de mardi', 'Soirée aurores', 'Hollow Drift #2', 'Soirée dessin', 'Hollow Drift #1', 'Granite Siege, la nuit']), JSON.stringify(barre));
    /* LE NOM DE LA PLAYLIST, PAS CELUI DE LA VIDÉO (4.33.0.29). La première que
       YouTube donne et qui contient la vidéo, même si les archives ne la
       montrent pas — « Let’s play montés », d'une chaîne principale : on la
       nomme, on ne l'ouvre pas. Rangée nulle part, une vidéo garde son titre.
       Mutants — les seules playlists de rediffusions regardées ; le lien qui
       ouvre une playlist que les archives ne montrent pas. */
    const rangs = () => p.evaluate(() => [...document.querySelectorAll('.ta-bl-carte')].map((x) => [x.querySelector('small').textContent, new URL(x.href).searchParams.get('liste')]));
    const lieux = await rangs();
    const DRIFT = ['Hollow Drift — l’intégrale', 'PLkorbek00000001'];
    ok('…chaque carte dit la playlist où la vidéo a été ajoutée, et l\'ouvre si les archives la montrent ; rangée nulle part, la vidéo garde son titre',
       JSON.stringify(lieux) === JSON.stringify([['Soirée questions', null], DRIFT, ['Let’s play montés', null], ['VOD Twitch', 'PLnyxolia0000002'],
         ['Soirée aurores', null], DRIFT, ['Soirée dessin', null], DRIFT, ['Granite Siege', 'PLkorbek00000002']]), JSON.stringify(lieux));
    const violet = await p.evaluate(() => { document.documentElement.style.setProperty('--color-text-link', 'rgb(92, 22, 197)');
      const c = getComputedStyle(document.querySelector('.ta-bl-quand')).color; document.documentElement.style.removeProperty('--color-text-link'); return c; });
    ok('…« il y a… » prend la couleur que Twitch donne au nombre de spectateurs : celle des liens de la carte', violet === 'rgb(92, 22, 197)', violet);
    ok('…tout en bas des chaînes suivies', barre.dans === 'Chaînes suivies' && barre.derniere, JSON.stringify(barre));
    /* QUI N'A PAS DE REDIFFUSIONS N'EN EMPRUNTE PAS. Selmie est suivie : on lui
       connaît une chaîne sans rediffusion, celle d'un ami citée sur sa page
       Twitch, et celle d'une émission, trouvée par la recherche, qui la cite.
       Les trois sont lues — sans quoi ce contrôle ne prouverait rien — et
       aucune ne se montre sous son nom. Mutants : `estSienne` toujours vraie ;
       la chaîne partagée acceptée sans ressemblance. Le témoin, c'est
       « Soirée aurores », trouvée par la même recherche. */
    const lues = (id) => b.demandes.youtube.some((x) => x.includes(id));
    const siennes = await p.evaluate(() => [...document.querySelectorAll('.ta-bl-carte')].map((x) => new URL(x.href).searchParams.get('chaine')));
    ok('…qui n\'a pas de rediffusions n\'en emprunte ni à l\'ami cité sur sa page, ni à l\'émission qui la cite',
       lues(uc('ostrovik')) && lues(uc('duodusoir')) && siennes.includes('lunafjord') && !siennes.includes('selmie'), JSON.stringify({ siennes, ami: lues(uc('ostrovik')), emission: lues(uc('duodusoir')) }));
    const cadreCache = await p.evaluate(() => { const c = document.getElementById('tse-archives-lecteur'); const f = c?.matches('iframe') ? c : c?.querySelector('iframe');
      return f && { sandbox: f.getAttribute('sandbox'), sansCompte: f.hasAttribute('credentialless'), hote: new URL(f.src).host }; });
    ok('…et le cadre invisible qui lit YouTube n\'emporte pas le compte : sans cookie, sans script de la page',
       cadreCache?.sandbox === 'allow-same-origin' && cadreCache.sansCompte && cadreCache.hote === 'www.youtube.com', JSON.stringify(cadreCache));
    /* UN SEUL ONGLET LIT POUR TOUS. Ce qu'un autre onglet a gardé depuis doit
       s'afficher ici, sans rien redemander : on écrit à sa place une barre plus
       récente, puis l'on remet la bonne. Mutant : la mémoire de la page passe
       toujours avant ce qui est gardé. */
    const barreAilleurs = (n) => p.evaluate((n) => new Promise((rendre) => {
      const o = indexedDB.open('tse-archives', 1);
      o.onsuccess = () => { const s = o.result.transaction('reponses', 'readwrite').objectStore('reponses'); const r = s.getAll();
        r.onsuccess = () => { const g = r.result.find((x) => /^barre\d/.test(x.cle)); window.__cartes ??= g.v.cartes;
          s.put({ ...g, le: Date.now(), v: { ...g.v, cartes: window.__cartes.slice(0, n) } }).onsuccess = () => { o.result.close(); rendre(); }; }; };
    }), n);
    const avantAilleurs = b.demandes.youtube.length;
    await barreAilleurs(2);
    const reprise = await quand(p, () => document.querySelectorAll('.ta-bl-carte').length === 2, null, 9_000);
    ok('…ce qu\'un autre onglet a lu depuis se montre ici, sans rien redemander à YouTube', reprise && b.demandes.youtube.length === avantAilleurs,
       JSON.stringify({ cartes: await p.locator('.ta-bl-carte').count(), demandes: b.demandes.youtube.length - avantAilleurs }));
    await barreAilleurs(99);
    await quand(p, () => document.querySelectorAll('.ta-bl-carte').length === 9, null, 9_000);

    /* RANGÉE APRÈS COUP. Une vidéo de cinq heures, une playlist créée depuis :
       tout ce qui est gardé vieillit de trois heures, et la barre se relit. La
       nouvelle se nomme ; celles que l'on savait déjà rangées ne se
       redemandent pas. Mutants — la question posée une fois pour toutes ; les
       réponses d'avant oubliées. */
    const PETIT = CHAINES[uc('petitoragevod')];
    PETIT.listes = [{ id: 'PLpetitorage0001', titre: 'Les soirées', videos: [PETIT.videos[0]] }];
    const vieillir = (h) => p.evaluate((h) => new Promise((rendre) => {
      const o = indexedDB.open('tse-archives', 1);
      o.onsuccess = () => { const s = o.result.transaction('reponses', 'readwrite').objectStore('reponses'); const r = s.getAll();
        r.onsuccess = () => { for (const x of r.result) if (/^(barre|debut|onglet|liste)/.test(x.cle)) s.put({ ...x, le: x.le - h * 3600e3 });
          s.transaction.oncomplete = () => { o.result.close(); rendre(); }; }; };
    }), h);
    await p.goto('about:blank');
    await p.goto('https://www.twitch.tv/directory');
    await vieillir(3);
    const avantCoup = b.demandes.youtube.length;
    await p.reload();
    const rangee = await quand(p, () => [...document.querySelectorAll('.ta-bl-carte small')].some((x) => x.textContent === 'Les soirées'), null, 20_000);
    const redites = b.demandes.youtube.slice(avantCoup).filter((x) => /PLkorbek/.test(x));
    ok('…une vidéo rangée après coup prend le nom de sa playlist, et celles que l\'on savait rangées ne se redemandent pas',
       rangee && redites.length === 0 && (await rangs())[1][0] === DRIFT[0], JSON.stringify({ rangs: await rangs(), redites }));
    PETIT.listes = [];
    await vieillir(7);

    /* ══ c) LA PAGE : LES DERNIÈRES VIDÉOS D'ABORD, PUIS LES PLAYLISTS ══════ */
    await p.goto('https://www.twitch.tv/directory?tse=archives');
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length === 9, null, 30_000);
    const page1 = { onglets: await textes(p, '#tse-archives .ta-onglets a'), ici: await textes(p, '#tse-archives .ta-onglets a[aria-current]'), cartes: await textes(p, '#tse-archives .ta-grille .ta-carte h4') };
    await p.locator('#tse-archives .ta-onglets').getByText(T.playlists, { exact: true }).click();
    const adresse2 = await p.evaluate(() => new URL(location.href).searchParams.get('onglet'));
    ok('c) la page s\'ouvre sur « Dernières vidéos », le premier onglet ; « Playlists » vient après, à son adresse',
       JSON.stringify(page1.onglets) === JSON.stringify([T.dernieresVideos, T.playlists]) && JSON.stringify(page1.ici) === JSON.stringify([T.dernieresVideos])
       && page1.cartes[0] === 'Soirée questions' && adresse2 === 'playlists', JSON.stringify({ page1, adresse2 }));
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length === 5, null, 30_000);
    const cartes = await textes(p, '#tse-archives .ta-grille .ta-carte h4');
    ok('…« Playlists » : celles des chaînes de rediffusions, la seule playlist de rediffusions d\'une chaîne principale, toutes les vidéos de celle qui n\'en range aucune',
       JSON.stringify([...cartes].sort()) === JSON.stringify(['Granite Siege', 'Hollow Drift — l’intégrale', T.toutesVideos, T.toutesVideos, 'VOD Twitch'].sort()),
       JSON.stringify(cartes));
    /* « PAS SA CHAÎNE ». Dit depuis une carte, il vaut partout : la barre
       perdait la chaîne au bout d'une demi-heure, et les autres onglets à leur
       rechargement. Et la touche Tab laissait le menu ouvert derrière elle.
       Le verrou de lecture est tenu d'ici le temps du clic : personne ne peut
       relire la barre, et ce qui en disparaît ne vient donc que du choix. */
    const autre = await b.ctx.newPage();
    await autre.goto('https://www.twitch.tv/');
    await quand(autre, () => document.querySelectorAll('.ta-bl-carte').length === 9);
    await p.bringToFront();
    const laSienne = p.locator('#tse-archives .ta-carte', { has: p.locator('a[href*="chaine=lunafjord"]') }).first();
    await laSienne.hover();
    await laSienne.locator('.ta-menu > button').click();
    await p.locator('.ta-menu-liste').waitFor();
    await p.keyboard.press('Tab');
    const menuFerme = await p.locator('.ta-menu-liste').count() === 0;
    if (!menuFerme) await p.keyboard.press('Escape');
    await autre.evaluate(() => new Promise((pris) => void navigator.locks.request('tse-archives-barre', () => { pris(); return new Promise((r) => { window.__rendre = r; }); })));
    await laSienne.hover();
    await laSienne.locator('.ta-menu > button').click();
    await p.locator('.ta-menu-liste').getByText(T.pasSaChaine).click();
    const sans = (q) => quand(q, () => { const c = [...document.querySelectorAll('.ta-bl-carte')]; return c.length === 8 && !c.some((x) => /chaine=lunafjord/.test(x.href)); }, null, 9_000);
    const partout = [await sans(p), await sans(autre)];
    await autre.evaluate(() => window.__rendre());
    await wait(p, 6_000);
    partout.push(await sans(p));
    await autre.close();
    ok('…« Pas sa chaîne » se voit aussitôt dans la barre, ici et dans les autres onglets ; Tab ferme le menu',
       partout.every(Boolean) && menuFerme, JSON.stringify({ partout, menuFerme }));
    /* LA PROMESSE : tovarno a une chaîne YouTube et n'est pas suivie. Sa page
       ouverte à la main ne la fait pas lire davantage. */
    await p.goto('https://www.twitch.tv/directory?tse=archives&chaine=tovarno');
    await wait(p, 2_500);
    ok('…une chaîne que l\'on ne suit pas n\'a pas d\'archives : elle n\'est cherchée ni sur Twitch ni sur YouTube',
       await p.locator('#tse-archives .ta-carte:not(.ta-fantome)').count() === 0
       && !b.demandes.youtube.some((x) => /tovarno/i.test(x)) && !b.demandes.twitch.slice(0, -1).includes('tovarno'),
       JSON.stringify({ tw: b.demandes.twitch, yt: b.demandes.youtube.filter((x) => /tovarno/i.test(x)) }));

    /* ══ d) LA COCHE ════════════════════════════════════════════════════════
       La vidéo tourne pour de vrai, six fois plus vite. Mutants — la coche
       posée dès que la fin est atteinte ; la moitié regardée jamais exigée ;
       le compte montré sur une playlist dont on ne connaît pas toutes les
       vidéos. */
    const liste = 'PLkorbek00000001';
    const lecture = (video, t = 0) => `https://www.twitch.tv/directory?tse=archives&chaine=korbek&liste=${liste}&video=${video}${t ? `&t=${t}` : ''}`;
    const cochees = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tse:archives:vues') ?? '{}')));
    await p.goto(lecture('korbekVid02', 185));
    await quand(p, () => /«|#2/.test(document.querySelector('.ta-infos h1')?.textContent ?? ''));
    await wait(p, 6_000);
    const sautee = await cochees();
    await p.goto(lecture('korbekVid01', 80));
    const posee = await quand(p, () => 'korbekVid01' in JSON.parse(localStorage.getItem('tse:archives:vues') ?? '{}'), null, 60_000);
    ok('d) la coche se pose quand la vidéo a vraiment été regardée jusqu\'au bout, pas quand on saute à la fin',
       !sautee.includes('korbekVid02') && posee, JSON.stringify({ sautee, posee }));
    await p.goto(lecture('korbekVid03'));
    await quand(p, () => !!document.querySelector('.ta-infos-gestes'));
    await p.getByRole('button', { name: T.marquerVue }).first().click();
    const aLaMain = await cochees();
    await p.goto(`https://www.twitch.tv/directory?tse=archives&chaine=korbek&liste=${liste}`);
    const compte = await quand(p, () => /2\/3/.test(document.querySelector('#tse-archives .ta-avancee')?.textContent ?? ''));
    ok('…ou à la main ; et la playlist dit où l\'on en est, à côté de son titre',
       aLaMain.includes('korbekVid03') && compte, JSON.stringify({ aLaMain, dit: await textes(p, '.ta-avancee') }));

    /* ══ e) REPÈRE ══════════════════════════════════════════════════════════ */
    await p.goto(lecture('korbekVid02'));
    await quand(p, () => !!document.querySelector('.ta-rep input[type=search]'));
    await p.locator('.ta-rep-onglets').getByText(T.scopePlaylist).click();
    await p.locator('.ta-rep input[type=search]').fill('marteau de granite');
    await quand(p, () => document.querySelectorAll('.ta-rep .ta-passage').length === 2, null, 25_000);
    const passages = await textes(p, '.ta-rep .ta-passage time');
    ok('e) Repère : le mot prononcé est trouvé dans toute la playlist, à la seconde où il se dit, et non au début de la phrase',
       JSON.stringify([...passages].sort()) === JSON.stringify(['1:15', '2:21']), JSON.stringify(passages));
    await p.locator('.ta-rep .ta-passage', { hasText: '2:21' }).click();
    await quand(p, () => new URL(location.href).searchParams.get('video') === 'korbekVid01');
    const cadre = () => p.frames().find((f) => /\/embed\/korbekVid01/.test(f.url()));
    let ou = -1;
    for (let i = 0; i < 40 && ou < 130; i++) { await wait(p, 250); ou = await cadre()?.evaluate(() => document.querySelector('video')?.currentTime ?? -1).catch(() => -1) ?? -1; }
    ok('…et un clic ouvre la bonne vidéo juste avant ce moment', ou >= 130 && ou < 175, String(ou));
    /* Twitch n'annonce pas toujours sa langue avant le premier geste : une recherche lancée dans les premières secondes
       gardait son titre en anglais, au milieu d'une colonne redevenue française. */
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=playlists');
    await quand(p, () => !!document.querySelector('#tse-archives .ta-carte'));
    await p.locator('#tse-archives .ta-barre input').fill('granite');
    await p.locator('#tse-archives .ta-barre input').press('Enter');
    await quand(p, () => !!document.querySelector('.ta-rep-ou'));
    const titreFr = await textes(p, '.ta-rep-ou');
    const dit = (langue) => langue.archivesMot.replace('{mot}', 'granite');
    await p.evaluate(() => { document.querySelector('[aria-label="Chaînes suivies"]').setAttribute('aria-label', 'Kanäle, denen du folgst'); });
    const DE = JSON.parse(readFileSync(join(RACINE, 'archives', 'src', 'langues', 'de.json'), 'utf8'));
    const suivi = await quand(p, (x) => document.querySelector('.ta-rep-ou')?.textContent === x, dit(DE));
    ok('…la recherche lancée depuis la page principale dit où elle cherche, dans la langue que Twitch affiche, même annoncée après coup',
       titreFr[0] === dit(T) && suivi, JSON.stringify([titreFr, await textes(p, '.ta-rep-ou')]));
    await p.evaluate(() => { document.querySelector('[aria-label="Kanäle, denen du folgst"]').setAttribute('aria-label', 'Chaînes suivies'); });

    /* ══ f) LE LIEN DONNÉ À LA MAIN ═════════════════════════════════════════ */
    const o = await reglages(b);
    // La liste arrive par une seconde demande, après le champ.
    await o.waitForSelector('[data-grp="archives"] .yt-l', { timeout: 10_000 }).catch(() => {});
    const connus = await textes(o, '[data-grp="archives"] .yt-l b');
    await o.fill('[data-yt="login"]', 'nyxolia');
    await o.fill('[data-yt="url"]', 'youtube.com/@korbekvod');
    await o.press('[data-yt="url"]', 'Enter');
    await quand(o, () => document.querySelectorAll('[data-grp="archives"] .yt-ok button').length === 2);
    const question = await o.locator('[data-grp="archives"] .yt-ok').first().innerText().catch(() => '');
    await o.locator('[data-grp="archives"] .yt-ok button').first().click();
    const donnee = await quand(p, (id) => JSON.parse(localStorage.getItem('tse:archives:liens') ?? '{}').nyxolia?.vous?.id === id, uc('korbekvod'));
    ok('f) dans les options : les chaînes trouvées, et un lien donné à la main, vérifié avant d\'être pris',
       ['Korbek', 'Nyxolia', 'PetitOrage'].every((x) => connus.includes(x)) && question.includes('Korbek VOD') && donnee,
       JSON.stringify({ connus, question, donnee }));
    ok('…le tout sans une erreur', b.erreurs.length === 0, b.erreurs.join(' | '));
  } finally { await b.fin(); }
});
