// Les archives YouTube et Repère, sur l'extension chargée et un faux YouTube.
import { readFileSync, writeFileSync, rmSync, mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { scenario, ok, wait, RACINE, SUPPORT, OUTILS } from '../support/banc.mjs';
import { SANS_RESEAU } from '../support/navigateur.mjs';
import { PIXEL, ecouterFond, listeErreurs } from '../support/pages.mjs';
import { brancherYoutube, CHAINES, DERNIERES, pageListe, suiteListe, TWITCH, uc, DESCRIPTIONS, LIVES, SOUS_TITRES } from '../support/youtube-factice.mjs';

const T = JSON.parse(readFileSync(join(RACINE, 'archives', 'src', 'langues', 'fr.json'), 'utf8'));
// Le panneau suit la langue du navigateur ; sans locale imposée, Chromium parle anglais.
const MSG = JSON.parse(readFileSync(join(RACINE, '_locales', 'en', 'messages.json'), 'utf8'));
/** L'extension chargée, Twitch et YouTube factices. `avant` casse des réponses de YouTube (cf. brancherYoutube) ; `hate` raccourcit des délais d'archives.js ; `suivies`, les chaînes suivies, dont la liste vient d'être lue en entier. ; `gardes`, ce que le stockage de la page contient déjà. */
const monter = async (accord, { avant, hate = [], suivies, gardes = {} } = {}) => {
  const LIVRE = new Function(`return ${readFileSync(join(OUTILS, 'addon.mjs'), 'utf8')
    .match(/const LIVRE = (\[[\s\S]*?\]);/)[1]};`)();
  const decor = readFileSync(join(SUPPORT, 'page.html'), 'utf8')
    .replace(/<script src="\.\/adblock\.test\.js"><\/script>[\s\S]*?<\/body>/, '<main></main></body>');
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
  let archives = readFileSync(join(ext, 'archives.js'), 'utf8');
  for (const [quoi, de, vers] of hate) {
    if (archives.split(de).length !== 2) throw new Error(`délai introuvable dans archives.js : ${quoi}`);
    archives = archives.replace(de, vers);
  }
  if (hate.length) writeFileSync(join(ext, 'archives.js'), archives);
  const ctx = await chromium.launchPersistentContext(join(dossier, 'profil'), {
    ...SANS_RESEAU,
    ...(process.env.TSE_CHROMIUM ? { executablePath: process.env.TSE_CHROMIUM } : { channel: 'chromium' }),
    headless: true, viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  await ctx.route('https://www.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: decor }));
  await ctx.route('https://static-cdn.jtvnw.net/**', (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
  const demandes = await brancherYoutube(ctx, avant);
  await ctx.addInitScript(({ suivies, gardes }) => {
    if (location.hostname !== 'www.twitch.tv' || top !== window || localStorage.getItem('banc')) return;
    const t = Date.now();
    for (const [k, v] of Object.entries({ banc: '1', 'tse:indice': 'vu', 'tse:roue': 'vu',
      'tse:roster': JSON.stringify(Object.fromEntries((suivies ?? ['korbek', 'nyxolia', 'petitorage', 'selmie', 'lunafjord']).map((l, i) => [l, t - i]))),
      ...(suivies && { 'tse:archives:releve': String(t - 900_000), 'tse:suiviests': `1:${t}:0` }), ...gardes })) localStorage.setItem(k, v);
  }, { suivies, gardes });
  // Une carte dans la barre : sans elle, le voile du démarrage attend quinze secondes.
  await ctx.addInitScript(() => {
    if (location.hostname !== 'www.twitch.tv' || top !== window) return;
    addEventListener('DOMContentLoaded', () => {
      window.__fx = { korbek: { id: 'k', createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] } };
      window.__addCard('korbek', 'G', '900');
    });
  });
  const liste = await listeErreurs(ctx);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  // Les avertissements aussi : Chrome les range parmi les « Erreurs » de l'extension, où l'utilisateur les lit (4.33.0.31).
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && /^chrome-extension:/.test(m.location().url)) erreurs.push(`${m.type()} ${m.text()} (${m.location().url.split('/').pop()}:${m.location().lineNumber + 1})`); });
  const { sw, fautes } = await ecouterFond(ctx);
  return { ctx, page, demandes, erreurs, toutes: async () => [...erreurs, ...await fautes(), ...await liste()], id: new URL(sw.url()).host,
    fin: async () => { await ctx.close(); rmSync(dossier, { recursive: true, force: true }); } };
};
const quand = (p, f, arg, ms = 15_000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const textes = (p, sel) => p.locator(sel).allInnerTexts();
/** La même attente, quand la réponse est dans un cadre. */
const quandCadre = async (p, f, ms = 10_000) => { for (const fin = Date.now() + ms; Date.now() < fin; await wait(p, 150)) if (await f().catch(() => false)) return true; return false; };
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
    const fautes = await a.toutes();
    ok('…sans une erreur', fautes.length === 0, fautes.join(' | '));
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
       barre.titre === T.dernieresArchives && JSON.stringify(barre.cartes) === JSON.stringify(DERNIERES), JSON.stringify(barre));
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
    await quand(p, () => !!document.querySelector('#tse-archives .ta-onglets a[aria-current]'));
    const page1 = { onglets: await textes(p, '#tse-archives .ta-onglets a'), ici: await textes(p, '#tse-archives .ta-onglets a[aria-current]') };
    await p.locator('#tse-archives .ta-onglets').getByText(T.dernieresVideos, { exact: true }).click();
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length === 9, null, 30_000);
    const page2 = { onglet: await p.evaluate(() => new URL(location.href).searchParams.get('onglet')), cartes: await textes(p, '#tse-archives .ta-grille .ta-carte h4') };
    await p.locator('#tse-archives .ta-onglets').getByText(T.playlists, { exact: true }).click();
    const adresse2 = await p.evaluate(() => new URL(location.href).searchParams.get('onglet'));
    ok('c) la page s\'ouvre sur « Chaînes favorites », le premier onglet ; les autres viennent après, chacun à son adresse',
       JSON.stringify(page1.onglets) === JSON.stringify([T.favoris, T.dernieresVideos, T.playlists, T.jeux, T.decouvrir, T.maListe]) && JSON.stringify(page1.ici) === JSON.stringify([T.favoris])
       && page2.onglet === 'videos' && page2.cartes[0] === 'Soirée questions' && adresse2 === 'playlists', JSON.stringify({ page1, page2, adresse2 }));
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
    autre.on('pageerror', (e) => b.erreurs.push(e.message));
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
       await p.locator('#tse-archives').isVisible() && await p.locator('#tse-archives .ta-carte:not(.ta-fantome)').count() === 0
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
    const plein = await cadre()?.evaluate(() => document.fullscreenEnabled).catch((e) => e.message);
    ok('…et le lecteur a le droit au plein écran', plein === true, String(plein));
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
    const fautes = await b.toutes();
    ok('…le tout sans une erreur', fautes.length === 0, fautes.join(' | '));
  } finally { CHAINES[uc('petitoragevod')].listes = []; await b.fin(); }
}, { moteur: 'chromium' });

/* ═════════ LES ARCHIVES QUAND YOUTUBE RÉPOND MAL (4.33.0.30) ═══════════════
   Ce que l'audit des archives a trouvé, et que le 242 ne pouvait pas voir :
   tout y répond, et rien n'y dure plus d'une minute. Ici, des réponses se
   perdent, et trois délais d'archives.js sont raccourcis : la minute qui
   rafraîchit les dates, les vingt secondes données au cadre caché pour se
   présenter, les deux minutes sans demande après lesquelles il se ferme. */
scenario('243. Les archives quand YouTube répond mal — le cadre caché remplacé, les réponses perdues dites et redemandées, rien qui saute sous la main', async () => {
  const HATE = [
    ['la minute', /(?<=update\(minute\), )6e4/, '3e3'],
    ['l\'attente du cadre', /(?<=this\.perdu = true;\s*ko\(muet\(\)\);\s*\}, )2e4/, '3e3'],
    ['le repos du cadre', 'SIESTE = 12e4', 'SIESTE = 4e3'],
  ];
  const ACC = 'https://www.twitch.tv/directory?tse=archives';
  const fiche = (c) => c.evaluate((x) => x.textContent.replace(/\s+/g, ' ').trim());
  const vieilles = (liste, page) => Array.from({ length: 97 }, (_, i) => ({ id: `${liste.slice(-1)}p${page}v${String(i).padStart(3, '0')}xxx`, titre: `Vieille soirée ${page}.${i}`, duree: '2:00:00' }));
  const KORBEK = CHAINES[uc('korbekvod')], HOLLOW = 'PLkorbek00000001', GRANITE = 'PLkorbek00000002';

  /* ══ a) UNE PAGE OUVERTE, DES RÉPONSES QUI SE PERDENT ════════════════════ */
  const casse = new Set(['cadre']);
  let cadres = 0;
  // Une vidéo que Korbek n'a rangée nulle part, et deux playlists de plusieurs centaines de vidéos.
  KORBEK.videos = [{ id: 'korbekSeule', titre: 'Le live rangé nulle part', duree: '4:00:00', le: Date.now() - 1_800_000 }, ...KORBEK.listes.flatMap((l) => l.videos)];
  const c = await monter(true, { hate: HATE, avant: (chemin, corps) => {
    if (chemin === '/embed/' && ++cadres && casse.delete('cadre')) return 'coupe';
    if (chemin === '/youtubei/v1/search') return 403;
    const [liste, page = 0] = corps.continuation?.split('#') ?? [/^VL(PLkorbek\d+)$/.exec(corps.browseId ?? '')?.[1]];
    if (!liste) return undefined;
    if (casse.has(page ? 'suite' : liste)) return 500;
    const suite = page < 3 ? `${liste}#${Number(page) + 1}` : undefined;
    const l = KORBEK.listes.find((x) => x.id === liste);
    return page ? suiteListe(vieilles(liste, page), suite) : pageListe(l.titre, [...l.videos, ...vieilles(liste, 0)], suite);
  } });
  try {
    const p = c.page;
    await p.goto(`${ACC}&onglet=videos`);
    const venues = await quand(p, () => document.querySelectorAll('#tse-archives .ta-carte').length >= 8, null, 25_000);
    ok('a) le cadre caché qui n\'a pas pu se charger est remplacé : les archives arrivent quand même', venues && cadres >= 2, JSON.stringify({ venues, cadres }));

    /* LA RECHERCHE REFUSÉE, et elle seule : le reste de YouTube répond. Deux streamers en ont besoin, la page et la barre la
       demandent toutes deux. Mutant : trois refus de suite, et plus rien n'est demandé pendant dix minutes. */
    await quand(p, () => [...document.querySelectorAll('#tse-archives .ta-note')].some((x) => x.textContent.includes('LunaFjord')), null, 20_000);
    const recherches = c.demandes.youtube.filter((x) => x.startsWith('/youtubei/v1/search')).length;
    const silence = await p.evaluate(() => localStorage.getItem('tse:archives:repos'));
    const notes = await textes(p, '#tse-archives .ta-note');
    ok('…YouTube refuse la recherche : on n\'insiste pas, qui en dépendait est nommé, et le reste continue d\'être lu',
       recherches >= 1 && recherches <= 2 && silence === null && notes.some((x) => x.includes('LunaFjord')), JSON.stringify({ recherches, silence, notes }));

    /* LA PAGE SE TIENT. Mutant : toute la grille refaite à chaque minute. */
    const carte = p.locator('#tse-archives .ta-carte').first();
    await carte.evaluate((x) => { window.__carte = x; });
    await carte.locator('.ta-menu button').first().click();
    await wait(p, 3_600);
    const tenue = await p.evaluate(() => ({ memeCarte: window.__carte.isConnected, menu: document.querySelectorAll('.ta-menu-liste').length, clavier: !!document.activeElement.closest('.ta-menu-liste') }));
    ok('…une minute passe : la carte reste en place, son menu reste ouvert, et le clavier ne le quitte pas', tenue.memeCarte && tenue.menu === 1 && tenue.clavier, JSON.stringify(tenue));
    await p.keyboard.press('Escape');

    /* UNE COCHE POSÉE AILLEURS repeint la section de la barre. Mutant : tout y est remplacé, et le clavier repart du début de la page. */
    const enBarre = p.locator('.ta-bl-carte').nth(1);
    await enBarre.focus();
    const garde = await p.evaluate(() => {
      const a = document.activeElement, id = new URL(a.href).searchParams.get('video');
      localStorage.setItem('tse:archives:vues', JSON.stringify({ [id]: 1 }));
      dispatchEvent(new StorageEvent('storage', { key: 'tse:archives:vues' }));
      const b = document.activeElement;
      return { avant: a.getAttribute('href'), apres: b.getAttribute('href'), cochee: !!b.querySelector?.('time svg') };
    });
    ok('…dans la barre, une coche posée depuis un autre onglet se montre sans faire perdre sa place au clavier', garde.avant === garde.apres && garde.cochee, JSON.stringify(garde));

    const parti = await quand(p, () => !document.getElementById('tse-archives-lecteur'), null, 15_000);
    ok('…plus rien à demander : le cadre caché, et la mémoire qu\'il prend, sont rendus', parti);

    /* OUVRIR UNE VIDÉO NE DÉROULE PAS TOUT. Rangée nulle part, elle faisait lire toutes les playlists jusqu'au bout. */
    const avant = c.demandes.youtube.length;
    await p.locator('#tse-archives .ta-carte', { hasText: 'rangé nulle part' }).locator('a.ta-carte-titre').click();
    await quand(p, () => document.querySelector('.ta-infos h1')?.textContent.trim() === 'Le live rangé nulle part');
    await wait(p, 2_500);
    const redemande = c.demandes.youtube.slice(avant).filter((x) => x.startsWith('/youtubei/'));
    ok('…il revient à la demande suivante ; et ouvrir une vidéo rangée nulle part ne déroule pas toutes les playlists',
       await p.locator('.ta-infos h1').innerText() === 'Le live rangé nulle part' && !redemande.some((x) => /#\d/.test(x)) && redemande.length <= 6, JSON.stringify({ n: redemande.length, redemande: redemande.slice(0, 8).map((x) => x.slice(0, 90)) }));

    /* UNE PLAYLIST QUE YOUTUBE NE REND PAS n'est pas une playlist disparue. */
    casse.add(GRANITE);
    await p.goto('https://www.twitch.tv/');
    // La barre vient de la lire : on l'oublie, pour que la question se repose.
    await p.evaluate((cle) => new Promise((rendre) => { const o = indexedDB.open('tse-archives', 1); o.onsuccess = () => {
      const x = o.result.transaction('reponses', 'readwrite'); x.objectStore('reponses').delete(cle); x.oncomplete = () => { o.result.close(); rendre(); }; }; }), `liste:${GRANITE}`);
    await p.goto(`${ACC}&chaine=korbek&liste=${GRANITE}`);
    await quand(p, () => document.querySelector('#tse-archives .ta-vide'), null, 20_000);
    const dit = await fiche(p.locator('#tse-archives .ta-vide')).catch(() => '');
    casse.delete(GRANITE);
    await p.locator('#tse-archives .ta-vide').getByRole('button', { name: T.retry }).click({ timeout: 3_000 }).catch(() => {});
    const rendue = await quand(p, () => document.querySelectorAll('#tse-archives .ta-carte').length > 1);
    ok('b) une playlist que YouTube ne rend pas est dite illisible, non « partie », et se redemande d\'un bouton',
       dit.includes(T.illisibles) && !dit.includes(T.listePartie) && rendue, JSON.stringify({ dit, rendue }));

    casse.add('suite');
    await p.goto(`${ACC}&chaine=korbek&liste=${HOLLOW}`);
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-carte').length >= 60);
    await p.evaluate(() => { localStorage.setItem('tse:archives:vues', '{"korbekVid01":1}'); dispatchEvent(new StorageEvent('storage', { key: 'tse:archives:vues' })); });
    const derouler = (f, arg) => p.waitForFunction(([f, arg]) => { const x = document.querySelector('.ta-corps'); x.scrollTop = x.scrollHeight; return new Function(`return (${f})`)()(arg); }, [String(f), arg], { timeout: 12_000, polling: 150 }).then(() => true, () => false);
    const coupee = await derouler(() => !!document.querySelector('#tse-archives .ta-note button'));
    const partielle = { cartes: await p.locator('#tse-archives .ta-carte').count(), tete: await fiche(p.locator('#tse-archives .ta-etagere-tete')) };
    casse.delete('suite');
    await p.locator('#tse-archives .ta-note').getByRole('button', { name: T.retry }).click({ timeout: 3_000 }).catch(() => {});
    const suivie = await derouler((n) => document.querySelectorAll('#tse-archives .ta-carte').length === n, 3 + 4 * 97);
    ok('…la suite d\'une longue playlist ne vient pas : cela se dit, on ne compte pas « 1/100 », et un bouton la redemande, jusqu\'au bout',
       coupee && partielle.cartes === 100 && !/1\/\d/.test(partielle.tete) && suivie, JSON.stringify({ coupee, partielle, suivie: await p.locator('#tse-archives .ta-carte').count() }));

    await p.goto(`${ACC}&chaine=korbek&liste=PLnyxolia0000002`);
    await quand(p, () => document.querySelector('#tse-archives .ta-carte'));
    const nommee = { titre: await fiche(p.locator('#tse-archives .ta-etagere-tete h2')), filtre: await p.evaluate(() => document.querySelector('#tse-archives .ta-tri select')?.selectedOptions[0]?.textContent) };
    ok('…une playlist ouverte par son adresse, que la chaîne n\'annonce pas, garde son nom, dans la page et dans le filtre', nommee.titre === 'VOD Twitch' && nommee.filtre === 'VOD Twitch', JSON.stringify(nommee));
    const fautes = await c.toutes();
    ok('…sans une erreur', fautes.length === 0, fautes.join(' | '));
  } finally { delete KORBEK.videos; await c.fin(); }

  /* ══ c) UNE CHAÎNE QUI NE RÉPOND PAS, UN LIEN AJOUTÉ, L'OPTION ÉTEINTE ═══ */
  let muette = true;
  const petit = uc('petitoragevod').slice(2);
  /* Ce que le fond de tâche dit à la page de son accès attend, sur demande : `retenue`, puis `rendue`. */
  const TARD = [['la réponse du fond', /type: "tse-archives-fond",\s*action: "etat"\s*\}\)/,
    '$&.then(async (r) => { while (sessionStorage.getItem("fond") === "retenue") await new Promise((k) => setTimeout(k, 50)); sessionStorage.setItem("fond", "rendue"); return r; })']];
  const d = await monter(true, { hate: TARD, avant: (chemin, corps) => (muette && (corps.browseId === `VLUU${petit}` || corps.browseId === `VLUULF${petit}`) ? 500 : undefined) });
  try {
    const p = d.page;
    await p.addInitScript(() => addEventListener('DOMContentLoaded', () => {
      if (location.hostname !== 'www.twitch.tv' || top !== window) return;
      const x = document.createElement('div');
      x.innerHTML = '<nav><div><a data-a-target="browse-link" href="/directory"><p>Parcourir</p></a></div></nav>';
      document.body.prepend(x.firstChild);
    }));
    const siennes = (login, n) => quand(p, ([l, n]) => document.querySelectorAll(`#tse-archives .ta-carte a.ta-carte-titre[href*="chaine=${l}"]`).length === n, [login, n], 20_000);
    await p.goto(`${ACC}&onglet=playlists`);
    await quand(p, () => [...document.querySelectorAll('#tse-archives .ta-note button')].length > 0, null, 25_000);
    const notes = await textes(p, '#tse-archives .ta-note');
    muette = false;
    await p.locator('#tse-archives .ta-note', { hasText: 'PetitOrage' }).getByRole('button', { name: T.retry }).click({ timeout: 3_000 }).catch(() => {});
    ok('c) une chaîne qui n\'a pas répondu est nommée, au lieu de manquer sans un mot, et se redemande',
       notes.some((x) => x.includes('PetitOrage')) && await siennes('petitorage', 1), JSON.stringify(notes));

    await p.evaluate(() => history.pushState({}, '', '/directory?tse=archives&chaine=selmie'));
    await p.locator('.ta-coller input').fill('https://www.youtube.com/@ostrovik');
    await p.locator('.ta-coller button').click();
    const surPage = await quand(p, () => document.querySelectorAll('#tse-archives .ta-carte').length > 0);
    await p.evaluate(() => history.pushState({}, '', '/directory?tse=archives&onglet=playlists'));
    ok('…un lien donné sur la page d\'un streamer le fait entrer aussitôt dans la page principale', surPage && await siennes('selmie', 1), JSON.stringify({ surPage, cartes: await textes(p, '#tse-archives .ta-carte h4') }));

    const retrait = () => p.evaluate(() => document.querySelector('[data-a-target="browse-link"]')?.hasAttribute('data-tse-repos'));
    await quand(p, () => document.querySelector('#tse-archives-haut'));
    const avantOption = await retrait();
    const o = await reglages(d);
    await o.waitForSelector('[data-grp="archives"] .yt-l', { timeout: 10_000 }).catch(() => {});
    /* LA PAGE TWITCH S'EN VA entre la vérification du lien et le « oui » : le panneau ne doit pas faire comme si c'était pris. */
    await o.fill('[data-yt="login"]', 'nyxolia');
    await o.fill('[data-yt="url"]', 'youtube.com/@korbekvod');
    await o.press('[data-yt="url"]', 'Enter');
    await quand(o, () => document.querySelectorAll('[data-grp="archives"] .yt-ok button').length === 2);
    const ici = p.url();
    await p.goto('about:blank');
    await o.locator('[data-grp="archives"] .yt-ok button').first().click();
    const averti = await quand(o, (t) => document.querySelector('[data-grp="archives"]').textContent.includes(t), MSG.ytMuette.message, 8_000);
    ok('…dans les options, un lien que la page Twitch n\'a pas pu prendre se dit, et ce que l\'on avait tapé reste',
       averti && await o.inputValue('[data-yt="login"]') === 'nyxolia' && /korbekvod/.test(await o.inputValue('[data-yt="url"]')), JSON.stringify({ averti }));
    await o.close();
    await p.goto(ici);
    await p.evaluate(() => sessionStorage.setItem('fond', 'retenue'));
    await p.reload();
    await quand(p, () => document.querySelector('#tse-archives-haut'));
    const q = await reglages(d);
    // Tant que le panneau ne sait pas où en est l'option, son interrupteur est gris et éteint : « éteins-le » n'aurait rien cliqué.
    await quand(q, () => { const i = document.querySelector('[data-grp="archives"] input[type=checkbox]'); return i && i.checked && !i.disabled; });
    await q.locator('[data-grp="archives"] input[type=checkbox]').first().setChecked(false, { force: true });
    const sansBouton = await quand(p, () => !document.querySelector('#tse-archives-haut'), null, 8_000);
    ok('…éteindre l\'option rend « Parcourir » à lui-même : sans le bouton « Archives », il ne reste pas en retrait', avantOption && sansBouton && !(await retrait()), JSON.stringify({ avantOption, sansBouton, apres: await retrait() }));
    /* LA RÉPONSE PARTIE AVANT LE CLIC ARRIVE APRÈS LUI : elle dit « accès donné », et l'option éteinte se rallumait seule (4.33.0.32). */
    const retenue = await p.evaluate(() => sessionStorage.getItem('fond') === 'retenue' && sessionStorage.removeItem('fond') === undefined);
    await quand(p, () => sessionStorage.getItem('fond') === 'rendue');
    const revenu = await quand(p, () => document.querySelector('#tse-archives-haut'), null, 2_500);
    ok('…et une réponse du fond de tâche partie avant ce choix ne la rallume pas', retenue && !revenu && await p.evaluate(() => localStorage.getItem('tse:archives:acces')) === 'non', JSON.stringify({ retenue, revenu }));
    const fautes = await d.toutes();
    ok('…le tout sans une erreur', fautes.length === 0, fautes.join(' | '));
  } finally { await d.fin(); }
}, { moteur: 'chromium' });

/* ═════════ LA PAGE ARCHIVES SE REMPLIT À MESURE (4.33.0.31) ════════════════
   Elle attendait que la dernière chaîne suivie ait répondu pour montrer la
   première carte : sur 185 chaînes, douze secondes de page vide au retour, et
   une ligne qui semblait finie. Ici, une chaîne ne répond pas tant que l'on
   n'a pas ouvert la porte : tout ce qui est vu avant l'est sans elle. */
scenario('245. La page Archives se remplit à mesure — les cartes avant la dernière chaîne, sans signe de chargement, rien sous une souris qui vise, le reste en défilant, et tout aussitôt au retour', async () => {
  const JOUR = 86_400_000;
  const soirs = ['soir0', 'soir1', 'soir2'];
  for (const [i, l] of soirs.entries()) {
    TWITCH[l] = [`Soir${i}`, 'VOD', `https://www.youtube.com/channel/${uc(`${l}vod`)}`];
    CHAINES[uc(`${l}vod`)] = { titre: `Soir${i} VOD`, listes: [], videos: Array.from({ length: 12 }, (_, k) => ({
      id: `soir${i}Vod0${String(k).padStart(2, '0')}`, titre: `Soirée ${i}.${k}`, duree: '3:00:00', le: Date.now() - (4 + k * 2 + i / 3) * JOUR })) };
  }
  const videosDe = (c) => CHAINES[uc(c)].videos ?? [...new Set(CHAINES[uc(c)].listes.flatMap((l) => l.videos))];
  const classees = (...chaines) => chaines.flatMap(videosDe).sort((a, b) => b.le - a.le).map((v) => v.titre);
  const SANS = classees('korbekvod', 'orvikreplay', ...soirs.map((l) => `${l}vod`));
  const nyxolia = CHAINES[uc('nyxolia')].listes.find((l) => l.titre === 'VOD Twitch').videos;
  let ouvrir;
  const porte = new Promise((r) => { ouvrir = r; });
  let retour;
  const m = await monter(true, { suivies: ['korbek', 'nyxolia', 'orvik', 'tessaly', ...soirs],
    avant: async (chemin, corps) => { if (/@nyxolia$/.test(corps.url ?? '')) await porte; await retour; } });
  try {
    const p = m.page;
    await p.setViewportSize({ width: 1100, height: 640 });
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=videos');
    const lire = () => p.evaluate(() => ({
      titres: [...document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4')].map((x) => x.textContent.trim()),
      ligne: document.querySelector('#tse-archives .ta-note--compte')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      anneau: !!document.querySelector('#tse-archives .ta-note--compte .ta-anneau')?.getAnimations().length,
      haut: Math.round(document.querySelector('#tse-archives .ta-grille')?.getBoundingClientRect().top ?? 0),
      fantomes: document.querySelectorAll('#tse-archives .ta-fantome').length }));
    const dit = (cle, o) => T[cle].replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, n, un, des) => (o[n] > 1 ? des : un)).replace(/\{(\w+)\}/g, (_, n) => o[n]).replace(/\s+/g, ' ');
    const fini = dit('compteChaines', { n: 7, m: 6 });
    const pret = (n, ligne) => quand(p, ([n, ligne]) => document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4').length === n
      && document.querySelector('#tse-archives .ta-note--compte')?.innerText.replace(/\s+/g, ' ').trim() === ligne, [n, ligne], 25_000);

    await quand(p, (t) => JSON.stringify([...document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4')].map((x) => x.textContent.trim())) === t, JSON.stringify(SANS.slice(0, 24)), 25_000);
    await pret(24, '');
    const avant = await lire();
    ok('une chaîne ne répond pas encore : les vidéos des autres sont déjà là, la plus récente d\'abord',
       JSON.stringify(avant.titres) === JSON.stringify(SANS.slice(0, 24)), JSON.stringify(avant));
    ok('…et rien ne dit qu\'elle charge encore : ni anneau, ni compte qui défile ; seulement des places en attente, après les cartes',
       !avant.anneau && avant.ligne === '' && avant.fantomes > 0, JSON.stringify({ ...avant, titres: undefined }));
    ok('…une chaîne de rediffusions qui ne cite que la principale est retrouvée ; celle qui cite la principale d\'un autre ne l\'est pas',
       avant.titres.includes('Nuit blanche') && !avant.titres.includes('Un live de Tessaly') && !avant.titres.includes('Le best of monté'), JSON.stringify(avant.titres));

    await p.locator('#tse-archives').getByText(T.playlists, { exact: true }).first().click();
    const listes = await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4').length === 6, null, 15_000);
    const l = await lire();
    ok('…l\'autre onglet se remplit de même, sans l\'attendre non plus', listes && !l.anneau && l.ligne === '', JSON.stringify(l));
    await p.locator('#tse-archives').getByText(T.dernieresVideos, { exact: true }).first().click();
    await pret(24, '');

    /* LA DERNIÈRE ARRIVE PENDANT QUE LA SOURIS BOUGE SUR LES CARTES. Mutants :
       la page la glisse aussitôt sous la souris ; ou ne la pose plus jamais. */
    const premiere = p.locator('#tse-archives .ta-grille .ta-carte').first();
    await premiere.evaluate((x) => { window.__carte = x; });
    const b = await premiere.boundingBox();
    const t0 = Date.now();
    let su, posee;
    for (let i = 0; Date.now() - t0 < 20_000 && !posee; i++) {
      await p.mouse.move(b.x + 40 + (i % 20) * 4, b.y + 60);
      if (i === 3) ouvrir();
      const e = await p.evaluate(([t, fini]) => ({ su: document.querySelector('#tse-archives .ta-note--compte')?.innerText.replace(/\s+/g, ' ').trim() === fini, la: [...document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4')].some((x) => x.textContent.trim() === t) }), [nyxolia[0].titre, fini]);
      if (e.su) su ??= Date.now();
      if (e.la) posee = Date.now();
      await wait(p, 60);
    }
    const attente = posee - su;
    ok('la dernière répond pendant que la souris vise une carte : rien ne bouge sous elle, et au bout de quatre secondes la page reprend quand même',
       attente > 2_000 && attente < 9_000, JSON.stringify({ attente }));
    const TOUT = [...SANS, ...nyxolia.map((v) => v.titre)].length;
    const ordre = (await lire()).titres;
    const attendu = [...['korbekvod', 'orvikreplay', ...soirs.map((x) => `${x}vod`)].flatMap(videosDe), ...nyxolia].sort((x, y) => y.le - x.le).map((v) => v.titre);
    ok('…elle a pris sa place parmi les autres, qui n\'ont pas été refaites', JSON.stringify(ordre) === JSON.stringify(attendu.slice(0, 24)) && await p.evaluate(() => window.__carte.isConnected), JSON.stringify(ordre));
    await pret(24, fini);
    const apres = await lire();
    ok('…et le compte arrive à sa place, sans pousser les cartes', apres.ligne === fini && !apres.anneau && apres.haut === avant.haut, JSON.stringify({ avant: avant.haut, ...apres, titres: undefined }));

    /* LE RESTE EST SU, ET PAS POSÉ : des centaines de cartes d'un coup figeraient la page. */
    await p.locator('#tse-archives input').first().fill(attendu.at(-1));
    const filtree = await quand(p, (t) => { const c = [...document.querySelectorAll('#tse-archives .ta-grille .ta-carte h4')]; return c.length === 1 && c[0].textContent.trim() === t; }, attendu.at(-1), 6_000);
    await p.locator('#tse-archives input').first().fill('');
    await pret(24, fini);
    await p.mouse.move(5, 5);
    for (let i = 0; i < 12 && (await lire()).titres.length < TOUT; i++) { await p.locator('#tse-archives .ta-grille > :last-child').scrollIntoViewIfNeeded(); await wait(p, 250); }
    const bout = await lire();
    ok('vingt-quatre cartes d\'abord : le filtre trouve aussi les suivantes, et elles se posent en défilant, jusqu\'à la dernière',
       filtree && JSON.stringify(bout.titres) === JSON.stringify(attendu) && bout.fantomes === 0, JSON.stringify({ filtree, n: bout.titres.length, sur: TOUT, fantomes: bout.fantomes }));

    /* LE LENDEMAIN (4.33.0.34). Tout ce que garde cet ordinateur est trop
       vieux, et YouTube ne répond pas encore : la page montre quand même ce
       que l'on savait, sans rien qui tourne. Puis le neuf s'y glisse. */
    await wait(p, 500);
    await p.goto('https://www.twitch.tv/directory');
    await p.evaluate(() => new Promise((r) => { const o = indexedDB.open('tse-archives'); o.onsuccess = () => { const t = o.result.transaction('reponses', 'readwrite'), st = t.objectStore('reponses'), q = st.getAll(); q.onsuccess = () => { for (const x of q.result) st.put({ ...x, le: x.le - 13 * 3_600_000 }); }; t.oncomplete = () => { o.result.close(); r(); }; }; }));
    let repondre;
    retour = new Promise((r) => { repondre = r; });
    const NEUVE = { id: 'soir0Vod0new', titre: 'Mise en ligne cette nuit', duree: '2:00:00', le: Date.now() - 3_600_000 };
    CHAINES[uc('soir0vod')].videos.unshift(NEUVE);
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=videos');
    const tenue = await pret(24, fini), sue = await lire();
    ok('au retour, tout ce que l\'on savait est là sans attendre YouTube, son compte aussi, et rien ne tourne',
       tenue && JSON.stringify(sue.titres) === JSON.stringify(attendu.slice(0, 24)) && !sue.anneau && sue.haut === apres.haut, JSON.stringify(sue));
    await p.goto('https://www.twitch.tv/directory?tse=archives&chaine=soir1');
    const sienne = await quand(p, () => document.querySelectorAll('#tse-archives .ta-carte:not(.ta-fantome) h4').length >= 6, null, 8_000);
    ok('…la page d\'une chaîne de même', sienne && await p.evaluate(() => document.querySelector('#tse-archives h1')?.textContent.trim()) === 'Soir1', JSON.stringify(await p.evaluate(() => document.querySelector('#tse-archives')?.innerText.slice(0, 200))));
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=videos');
    await pret(24, fini);
    repondre();
    const glissee = await quand(p, (t) => document.querySelector('#tse-archives .ta-grille .ta-carte h4')?.textContent.trim() === t, NEUVE.titre, 20_000);
    ok('…puis la vidéo mise en ligne depuis se glisse en tête', glissee && JSON.stringify((await lire()).titres.slice(1, 24)) === JSON.stringify(attendu.slice(0, 23)), JSON.stringify(await lire()));
    for (const o of ['favoris', 'jeux']) {
      await p.evaluate((t) => [...document.querySelectorAll('#tse-archives .ta-onglets a')].find((a) => a.textContent.trim() === t).click(), T[o]);
      await quand(p, () => !document.querySelector('#tse-archives .ta-fantome'), null, 10_000);
    }
    const fautes = await m.toutes();
    ok('…le tout sans une erreur', fautes.length === 0, fautes.join(' | '));
  } finally { for (const l of soirs) { delete TWITCH[l]; delete CHAINES[uc(`${l}vod`)]; } await m.fin(); }
}, { moteur: 'chromium' });

/* ══ L'ONGLET « CHAÎNES FAVORITES » (4.33.0.31) ══════════════════════════════
   Ses deux sources sont celles de la barre : les visites et les abonnements
   que l'extension a notés. Tovarno est la plus regardée, et n'est pas suivie ;
   Selmie vient ensuite, et n'a pas d'archives ; l'abonnement offert à
   LunaFjord a pris fin : aucune des trois n'a d'étagère. */
scenario('246. Les chaînes favorites — les plus regardées puis les abonnements, l\'or de la barre, chacune à sa place dès le départ, la page vide qui dit pourquoi', async () => {
  const JOUR = 86_400_000, t = Date.now();
  const il_y_a = (...jours) => jours.map((j) => t - j * JOUR);
  const TITRES = {
    PetitOrage: ['Soirée questions', 'Soirée dessin'], Korbek: ['Hollow Drift #3', 'Hollow Drift #2', 'Hollow Drift #1', 'Granite Siege, la nuit'],
    Orvik: ['Nuit blanche'], Nyxolia: ['Le live de jeudi', 'Le live de mardi'] };
  let ouvrir;
  const porte = new Promise((r) => { ouvrir = r; });
  let muette = true;
  const m = await monter(true, { suivies: ['nyxolia', 'korbek', 'lunafjord', 'selmie', 'orvik', 'petitorage'],
    gardes: {
      'tse:visits': JSON.stringify({ korbek: il_y_a(1, 20), petitorage: il_y_a(0, 1), selmie: il_y_a(0, 0, 0), tovarno: il_y_a(0, 0, 0, 0, 0, 0) }),
      'tse:subs': JSON.stringify({ korbek: [1, t, 2], nyxolia: [1, t, 12], orvik: [1, t, 30], lunafjord: [1, t, 40, 0, 'gifts', t - 2 * JOUR], petitorage: [0, t, 7, 1] }) },
    avant: async (chemin, corps) => {
      if (/@nyxolia$/.test(corps.url ?? '')) await porte;
      return muette && corps.browseId === uc('petitoragevod') ? 500 : undefined;
    } });
  try {
    const p = m.page;
    await p.goto('https://www.twitch.tv/directory?tse=archives');
    const lire = () => p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-favoris > .ta-rayon')].map((x) => [
      x.querySelector('.ta-nom')?.textContent ?? '…', [...x.querySelectorAll('.ta-carte:not(.ta-fantome) h4')].map((h) => h.textContent.trim()), !!x.querySelector('.ta-fantome')]));
    const pret = (noms, ms = 25_000) => quand(p, (n) => JSON.stringify([...document.querySelectorAll('#tse-archives .ta-favoris > .ta-rayon')].map((x) => (x.querySelector('.ta-fantome') ? '…' : '') + (x.querySelector('.ta-nom')?.textContent ?? ''))) === n, JSON.stringify(noms), ms);
    const note = () => p.evaluate(() => ({ texte: document.querySelector('#tse-archives .ta-note--compte')?.innerText.trim(), anneau: !!document.querySelector('#tse-archives .ta-note--compte .ta-anneau') }));

    // Nyxolia ne répond pas encore, et PetitOrage a échoué.
    await pret(['Korbek', 'Orvik', '…Nyxolia']);
    const avant = await lire(), dit = await note();
    ok('une étagère par chaîne, la plus regardée en haut, puis l\'abonnement le plus ancien ; celle qui n\'a pas répondu garde sa place, sans une phrase de trop',
       JSON.stringify(avant) === JSON.stringify([['Korbek', TITRES.Korbek, false], ['Orvik', TITRES.Orvik, false], ['Nyxolia', [], true]]) && dit.texte === undefined, JSON.stringify({ avant, dit }));
    await p.evaluate(() => { window.__carte = document.querySelector('#tse-archives .ta-favoris .ta-carte'); });
    ouvrir();
    const venue = await pret(['Korbek', 'Orvik', 'Nyxolia']);
    const ratee = await p.locator('#tse-archives .ta-note', { hasText: 'PetitOrage' }).waitFor({ timeout: 8_000 }).then(() => true, () => false);
    muette = false;
    await p.locator('#tse-archives .ta-note', { hasText: 'PetitOrage' }).getByText(T.retry).click({ timeout: 5_000 }).catch(() => {});
    const revenue = await pret(['PetitOrage', 'Korbek', 'Orvik', 'Nyxolia']);
    ok('…elle se remplit à sa place ; une chaîne muette est nommée, et « Réessayer » la met à la sienne, tout en haut, sans refaire les autres',
       venue && ratee && revenue && await p.evaluate(() => window.__carte.isConnected) && !(await note()).anneau, JSON.stringify({ venue, ratee, revenue, note: await note(), etageres: await lire() }));
    const toutes = await lire();
    ok('…chacune montre ses dernières vidéos, la plus récente d\'abord ; ni celle que l\'on ne suit pas, ni celle sans archives, ni l\'abonnement fini n\'y sont',
       JSON.stringify(toutes.map(([n, v]) => [n, v])) === JSON.stringify(Object.entries(TITRES)) && !m.demandes.twitch.includes('tovarno'), JSON.stringify({ toutes, twitch: m.demandes.twitch }));

    /* L'OR EST CELUI DE LA BARRE, pas un autre : les mêmes règles de content.js,
       comparées à la carte de Korbek, abonné, dans la barre. */
    const or = () => p.evaluate(() => {
      const peint = (x) => { const c = getComputedStyle(x); return [c.backgroundImage, c.webkitTextFillColor, c.color, c.fontWeight].join(' '); };
      const anneau = (x) => x && getComputedStyle(x).animationName;
      const lueur = (x) => x && getComputedStyle(x).display;
      const carte = document.querySelector('.side-nav-card.tse-sub'), tete = document.querySelector('#tse-archives .ta-abonnee');
      // Le fond va du titre à la dernière carte, avec de l'air tout autour : il tient l'étagère entière (4.33.0.32), et non sa seule tête.
      const boite = (x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const fond = boite(tete.querySelector('.tse-lueur-deco')), dedans = [tete.querySelector('.ta-qui-avatar'), tete.querySelector('.ta-tout-lire'), tete.querySelector('.ta-piste')].map(boite);
      return { barre: [peint(carte.querySelector('p.tse-nom')), lueur(carte.querySelector('.tse-lueur-deco'))], tete: [peint(tete.querySelector('.ta-nom')), lueur(tete.querySelector('.tse-lueur-deco'))],
        tient: dedans.every((d) => d[0] >= fond[0] + 8 && d[1] >= fond[1] + 12 && d[2] <= fond[2] - 8 && d[3] <= fond[3] - 6), fond, dedans, etageres: document.querySelectorAll('#tse-archives .ta-favoris > .ta-abonnee').length,
        anneau: anneau(tete.querySelector('.tse-sub-deco__anneau > span')), dores: [...document.querySelectorAll('#tse-archives .ta-abonnee .ta-nom')].map((x) => x.textContent) };
    });
    const plein = await or();
    await p.evaluate(() => document.documentElement.setAttribute('data-tse-or', 'aucun'));
    const aucun = await or();
    await p.evaluate(() => document.documentElement.removeAttribute('data-tse-or'));
    ok('les chaînes abonnées, et elles seules, portent l\'or de la barre : même nom doré, même lueur sous toute l\'étagère, même anneau — et l\'option qui l\'éteint l\'éteint aussi ici',
       plein.tient && plein.etageres === 3 && JSON.stringify(plein.dores) === JSON.stringify(['Korbek', 'Orvik', 'Nyxolia']) && plein.tete[0] === plein.barre[0] && /gradient/.test(plein.tete[0]) && plein.tete[1] === 'block' && plein.barre[1] === 'block'
       && plein.anneau === 'tse-sub-turn' && !/gradient/.test(aucun.tete[0]) && aucun.tete[1] === 'none', JSON.stringify({ plein, aucun }));

    /* L'or isole son étagère : sans rien de plus, le menu d'une carte passerait
       sous la suivante. Korbek d'abord, puis Orvik : deux étagères dorées. */
    const points = p.locator('#tse-archives .ta-abonnee').first().locator('.ta-carte .ta-menu > button').first();
    await points.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await points.click({ timeout: 5_000 }).catch(() => {});
    const menu = await p.evaluate(() => {
      const l = document.querySelector('#tse-archives .ta-menu-liste'), r = l?.getBoundingClientRect(), suivante = document.querySelectorAll('#tse-archives .ta-abonnee')[1].getBoundingClientRect();
      if (!r) return null;
      return { dessus: r.bottom > suivante.top + 20, devant: [0.1, 0.5, 0.9].every((k) => l.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * k))) };
    });
    ok('…et le menu d\'une de leurs cartes passe devant l\'étagère suivante', !!menu?.dessus && menu.devant, JSON.stringify(menu));
    await p.keyboard.press('Escape');

    await p.locator('#tse-archives .ta-tri select').last().selectOption('abonnements');
    const triees = await pret(['Korbek', 'Orvik', 'Nyxolia', 'PetitOrage'], 8_000);
    ok('« Abonnements d\'abord » les fait passer devant', triees, JSON.stringify(await lire()));
    await p.locator('#tse-archives .ta-tri select').last().selectOption('visites');
    await pret(['PetitOrage', 'Korbek', 'Orvik', 'Nyxolia'], 8_000);

    const champ = p.locator('#tse-archives .ta-barre input').first();
    await champ.fill('live de');
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-favoris > .ta-rayon').length === 1, null, 5_000);
    const mot = await lire();
    await champ.fill('petitorage');
    await quand(p, () => document.querySelector('#tse-archives .ta-favoris .ta-nom')?.textContent === 'PetitOrage', null, 5_000);
    const nom = await lire();
    await champ.fill('marteau de granite');
    await p.locator('#tse-archives .ta-vide').getByText(T.chercherMot).click({ timeout: 5_000 }).catch(() => {});
    const dits = await quand(p, () => document.querySelectorAll('.ta-rep .ta-passage').length > 0, null, 25_000);
    ok('le champ garde la chaîne que l\'on nomme, ou les seules vidéos dont le titre porte le mot ; un mot prononcé se cherche dans toutes celles de l\'onglet',
       JSON.stringify(mot.map(([n, v]) => [n, v])) === JSON.stringify([['Nyxolia', TITRES.Nyxolia]]) && JSON.stringify(nom.map(([n, v]) => [n, v])) === JSON.stringify([['PetitOrage', TITRES.PetitOrage]]) && dits, JSON.stringify({ mot, nom, dits }));
    await champ.fill('');

    /* LA PAGE VIDE DIT POURQUOI, et les deux raisons ne sont pas la même. Posé
       avant que l'extension démarre : page ouverte, elle récrirait ses abonnements. */
    const vide = async (visites) => {
      await p.addInitScript((v) => { if (location.hostname === 'www.twitch.tv' && top === window) { localStorage.setItem('tse:visits', v); localStorage.setItem('tse:subs', '{}'); } }, JSON.stringify(visites));
      await p.goto('https://www.twitch.tv/directory?tse=archives');
      await p.locator('#tse-archives .ta-vide').waitFor({ timeout: 15_000 }).catch(() => {});
      return p.evaluate(() => [document.querySelector('#tse-archives .ta-vide h2')?.textContent, document.querySelectorAll('#tse-archives .ta-favoris > .ta-rayon').length]);
    };
    const sans = await vide({ selmie: il_y_a(0) }), rien = await vide({});
    await p.locator('#tse-archives .ta-vide').getByText(T.dernieresVideos).click({ timeout: 5_000 }).catch(() => {});
    const ailleurs = await quand(p, () => new URL(location.href).searchParams.get('onglet') === 'videos' && document.querySelectorAll('#tse-archives .ta-grille .ta-carte').length > 0, null, 15_000);
    ok('ni visite ni abonnement : la page dit comment la remplir, et mène aux dernières vidéos ; des favorites sans archives, c\'est un autre message',
       JSON.stringify(sans) === JSON.stringify([T.favorisSans, 0]) && JSON.stringify(rien) === JSON.stringify([T.favorisVide, 0]) && ailleurs, JSON.stringify({ sans, rien, ailleurs }));
    const fautes = await m.toutes();
    ok('…le tout sans une erreur', fautes.length === 0, fautes.join(' | '));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

/* ═════════ « MA LISTE » (4.33.0.33) ════════════════════════════════════════
   Reprendre, garder pour plus tard, « J'ai 45 min », « Surprends-moi ». Les
   positions viennent du vrai lecteur du décor, six fois plus vite : trente
   secondes écoutées en font cinq. */
scenario('247. « Ma liste » — reprendre où l\'on en était, garder pour plus tard dans son ordre, « J\'ai 45 min », « Surprends-moi »', async () => {
  const t = Date.now();
  const fiche = (id, titre, duree, login, nom, plus) => ({ id, titre, duree, le: t - 5 * 86_400_000, login, nom, avatar: '', chaine: `${nom} VOD`, ...plus });
  const DESSIN = fiche('petitorag02', 'Soirée dessin', 7800, 'petitorage', 'PetitOrage'), GRANITE = fiche('korbekVid04', 'Granite Siege, la nuit', 7450, 'korbek', 'Korbek'), JEUDI = fiche('nyxoliaVod2', 'Le live de jeudi', 10_920, 'nyxolia', 'Nyxolia');
  const m = await monter(true, { suivies: ['korbek', 'nyxolia', 'petitorage', 'lunafjord'], gardes: {
    'tse:visits': JSON.stringify({ korbek: [t], petitorage: [t - 86_400_000] }),
    'tse:archives:reprises': JSON.stringify(Object.fromEntries([
      fiche('korbekVid03', 'Hollow Drift #3', 200, 'korbek', 'Korbek', { t: 80, vu: t - 1000 }), fiche('nyxoliaVod1', 'Le live de mardi', 15_069, 'nyxolia', 'Nyxolia', { t: 13_269, vu: t - 2000 }),
      fiche('tovarnoVid1', 'Jamais suivie', 9000, 'tovarno', 'Tovarno', { t: 100, vu: t })].map((x) => [x.id, x]))),
    'tse:archives:liste': JSON.stringify([DESSIN, GRANITE, JEUDI]) } });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    const garde = (cle) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), cle);
    const aller = (q) => p.goto(`https://www.twitch.tv/directory?tse=archives${q}`);
    const reprendre = () => p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-reprendre .ta-carte')].map((c) => [c.querySelector('h4').textContent.trim(), c.querySelector('.ta-etiquette--bas')?.textContent, Math.round(parseFloat(c.querySelector('.ta-avance i')?.style.width)), c.querySelector('.ta-carte-titre').getAttribute('aria-label')]));
    await aller('');
    // Le nom, et pas l'étagère : pendant le chargement, elle est là sans lui.
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-favoris > .ta-rayon .ta-nom').length === 2);
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-reprendre .ta-carte').length === 2, null, 5_000);
    const tete = await reprendre(), premiere = await p.evaluate(() => { const r = document.querySelector('#tse-archives .ta-reprendre'), f = document.querySelector('#tse-archives .ta-favoris .ta-nom'); return !!(r.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); });
    ok('« À reprendre » est en tête des chaînes favorites : la dernière regardée d\'abord, ce qu\'il en reste, sa barre ; rien d\'une chaîne que l\'on ne suit pas',
       premiere && JSON.stringify(tete) === JSON.stringify([['Hollow Drift #3', 'reste 2:00', 40, 'Hollow Drift #3, regardée à 40 %'], ['Le live de mardi', 'reste 30:00', 88, 'Le live de mardi, regardée à 88 %']]), JSON.stringify({ premiere, tete }));

    await p.locator('#tse-archives .ta-reprendre .ta-carte-titre').first().click();
    await p.waitForSelector('#tse-archives .ta-infos h1');
    // Le cadre que l'on voit : un autre, caché, pose les questions à YouTube.
    const cadre = () => p.frames().find((f) => /\/embed\/[\w-]{11}\?/.test(f.url()) && f.url().includes('rel=0'));
    const a = () => cadre()?.evaluate(() => document.querySelector('video')?.currentTime ?? -1).catch(() => -1) ?? -1;
    const jusque = async (f, ms = 12_000) => { const fin = Date.now() + ms; let x = -1; while (Date.now() < fin && !f(x = await a())) await wait(p, 100); return x; };
    const debut = await jusque((x) => x > 0), dit = await p.locator('#tse-archives .ta-infos .ta-note').innerText();
    ok('un clic repart où l\'on en était, et la page le dit', debut >= 80 && debut < 110 && dit.includes(T.repriseA.replace('{t}', '1:20')) && new URL(cadre().url()).searchParams.get('start') === '80', JSON.stringify({ debut, dit }));
    await jusque((x) => x > 125);
    await p.evaluate(() => history.back());
    const apres = await quand(p, () => document.querySelectorAll('#tse-archives .ta-reprendre .ta-carte').length === 2, null, 8_000) && (await garde('tse:archives:reprises')).korbekVid03.t;
    ok('…on s\'en va : la position est gardée, et la carte dit ce qu\'il reste maintenant', apres >= 120 && apres < 190 && (await reprendre())[0][1] === `reste ${Math.floor((200 - apres) / 60)}:${String((200 - apres) % 60).padStart(2, '0')}`, JSON.stringify({ apres, cartes: await reprendre() }));

    await p.locator('#tse-archives .ta-reprendre .ta-carte-titre').first().click();
    await jusque((x) => x >= 120);
    await p.locator('#tse-archives .ta-infos .ta-note').getByText(T.depuisDebut).click({ timeout: 5_000 }).catch(() => {});
    const remise = await jusque((x) => x >= 0 && x < 60, 6_000);
    await wait(p, 300);
    ok('« Depuis le début » y retourne, sans recharger la vidéo, et le message s\'en va', remise >= 0 && remise < 60 && await p.locator('#tse-archives .ta-infos .ta-note').count() === 0, JSON.stringify({ remise }));
    await aller('&chaine=korbek&video=korbekVid03&t=10');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    ok('…et une adresse qui dit une seconde y va, sans parler de reprise', new URL((await p.locator('#tse-archives .ta-lecteur iframe').getAttribute('src'))).searchParams.get('start') === '10' && await p.locator('#tse-archives .ta-infos .ta-note').count() === 0);

    /* LE SIGNET, sur n'importe quelle carte. */
    await aller('&onglet=videos');
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length >= 9);
    const carte = (titre) => p.locator('#tse-archives .ta-carte', { hasText: titre }).first();
    await carte('Soirée questions').hover();
    await carte('Soirée questions').locator('.ta-plus-tard').click();
    const signets = await p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-carte')].map((c) => [c.querySelector('h4').textContent.trim(), c.querySelector('.ta-plus-tard').getAttribute('aria-pressed')]).filter((x) => x[1] === 'true').map((x) => x[0]).sort());
    ok('le signet d\'une carte la met de côté, et chaque vidéo gardée le montre, où qu\'elle soit',
       JSON.stringify(signets) === JSON.stringify(['Granite Siege, la nuit', 'Le live de jeudi', 'Soirée dessin', 'Soirée questions']) && (await garde('tse:archives:liste')).at(-1).id === 'petitorag01' && !p.url().includes('video='), JSON.stringify({ signets, liste: await garde('tse:archives:liste') }));

    /* LE TEMPS QUE L'ON A. */
    const titres = () => p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome) h4')].map((h) => h.textContent.trim()));
    const choisir = (n) => p.locator('#tse-archives .ta-barre select').first().selectOption(String(n));
    await choisir(45);
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length <= 4, null, 5_000);
    const courtes = await titres();
    await choisir(0);
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome)').length >= 9, null, 5_000);
    ok('« J\'ai 45 min » garde ce qui tient, et la vidéo commencée dont il reste une demi-heure ; « tout mon temps » rend tout',
       JSON.stringify(courtes) === JSON.stringify(['Hollow Drift #3', 'Le live de mardi', 'Hollow Drift #2', 'Hollow Drift #1']) && (await titres()).length >= 9, JSON.stringify(courtes));

    /* L'ORDRE, à la souris et au clavier. */
    await p.locator('#tse-archives .ta-onglets').getByText(T.maListe).click();
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-plus-tardes .ta-carte').length === 4, null, 5_000);
    const ordre = () => textes(p, '#tse-archives .ta-plus-tardes h4');
    const depart = await ordre();
    const lieu = async (i) => p.locator('#tse-archives .ta-plus-tardes li').nth(i).boundingBox();
    const [x0, x2] = [await lieu(0), await lieu(2)];
    await p.mouse.move(x0.x + 60, x0.y + 60);
    await p.mouse.down();
    await p.mouse.move(x0.x + 90, x0.y + 70, { steps: 3 });
    await p.mouse.move(x2.x + x2.width - 20, x2.y + 60, { steps: 6 });
    await p.mouse.up();
    await wait(p, 200);
    const glisse = await ordre();
    ok('« Ma liste » garde l\'ordre où l\'on met de côté ; une carte glissée va où on la pose, sans ouvrir la vidéo',
       JSON.stringify([depart, glisse]) === JSON.stringify([['Soirée dessin', 'Granite Siege, la nuit', 'Le live de jeudi', 'Soirée questions'], ['Granite Siege, la nuit', 'Le live de jeudi', 'Soirée dessin', 'Soirée questions']]) && p.url().includes('onglet=liste'), JSON.stringify({ depart, glisse, url: p.url() }));
    const menu = async (i, nom) => { await p.locator('#tse-archives .ta-plus-tardes .ta-menu > button').nth(i).focus(); await p.keyboard.press('Enter'); const noms = await textes(p, '#tse-archives .ta-menu-liste [role=menuitem]'); await p.getByRole('menuitem', { name: nom, exact: true }).press('Enter', { timeout: 3_000 }).catch(() => {}); await wait(p, 200); return noms.slice(0, 3); };
    const choix = [await menu(3, T.placerTete), await menu(0, T.placerApres)];
    const clavier = await p.evaluate(() => ({ foyer: document.activeElement.closest('li')?.dataset.id, dit: document.querySelector('#tse-archives .ta-dit').textContent }));
    await p.reload();
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-plus-tardes .ta-carte').length === 4);
    ok('…au clavier, le menu la mène en tête puis recule d\'une place, le dit, et garde la main ; l\'ordre survit au rechargement',
       JSON.stringify(await ordre()) === JSON.stringify(['Granite Siege, la nuit', 'Soirée questions', 'Le live de jeudi', 'Soirée dessin']) && !choix[0].includes(T.placerApres) && !choix[1].includes(T.placerTete)
       && clavier.foyer === 'petitorag01' && clavier.dit === T.placeListe.replace('{titre}', 'Soirée questions').replace('{i}', '2').replace('{n}', '4'), JSON.stringify({ ordre: await ordre(), choix, clavier }));

    await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('tse:archives:liste')); localStorage.setItem('tse:archives:liste', JSON.stringify([{ ...l[0], id: 'korbekVid01', titre: 'Hollow Drift #1', duree: undefined }, ...l])); });
    await aller('&chaine=korbek&video=korbekVid01&suite=liste&t=185');
    const suite = await p.locator('#tse-archives .ta-voisines h2').innerText({ timeout: 10_000 }).catch(() => '');
    const suivante = await quand(p, () => location.search.includes('video=korbekVid04') && location.search.includes('suite=liste'), null, 15_000);
    ok('une vidéo de la liste annonce la suite de la liste, et y passe toute seule à la fin', suite === T.suiteListe && suivante, JSON.stringify({ suite, url: p.url() }));

    await p.evaluate(() => localStorage.setItem('tse:archives:vues', JSON.stringify({ korbekVid04: 20_000, petitorag02: 20_000 })));
    await aller('&onglet=liste');
    await p.locator('#tse-archives .ta-plus-tardes').getByText(T.oterVues).click({ timeout: 8_000 }).catch(() => {});
    await wait(p, 200);
    ok('« Retirer les vidéos vues » n\'ôte qu\'elles', JSON.stringify(await ordre()) === JSON.stringify(['Hollow Drift #1', 'Soirée questions', 'Le live de jeudi']) && await p.locator('#tse-archives .ta-plus-tardes').getByText(T.oterVues).count() === 0, JSON.stringify(await ordre()));

    /* LA SURPRISE : tout est vu, sauf une. */
    const toutes = ['petitorag01', 'petitorag02', 'korbekVid01', 'korbekVid02', 'korbekVid03', 'korbekVid04', 'nyxoliaVod1', 'nyxoliaVod2', 'aurores0001'];
    const sauf = (...x) => p.evaluate((l) => localStorage.setItem('tse:archives:vues', JSON.stringify(Object.fromEntries(l.map((id) => [id, 20_000])))), toutes.filter((id) => !x.includes(id)));
    await sauf('aurores0001');
    await p.reload();
    await p.locator('#tse-archives .ta-surprise').click();
    const trouvee = await quand(p, () => location.search.includes('video=aurores0001'), null, 20_000);
    const h1 = trouvee && await p.locator('#tse-archives .ta-infos h1').innerText();
    await p.locator('#tse-archives .ta-infos-gestes').getByText(T.surpriseAutre).click({ timeout: 5_000 }).catch(() => {});
    await wait(p, 2_500);
    ok('« Surprends-moi » lance la seule que l\'on n\'a jamais vue, avec son titre ; « Une autre » ne la repropose pas', trouvee && h1 === 'Soirée aurores' && p.url().includes('aurores0001'), JSON.stringify({ trouvee, h1, url: p.url() }));
    await aller('&onglet=videos');
    await p.locator('#tse-archives .ta-barre select').first().selectOption('45');
    await p.locator('#tse-archives .ta-surprise').click();
    const rien = await p.locator('#tse-archives .ta-note', { hasText: T.surpriseRienEn.split('{duree}')[1].trim().slice(0, 30) }).innerText({ timeout: 15_000 }).catch(() => '');
    ok('…et quand rien de jamais vu ne tient dans le temps que l\'on a, elle le dit et ne lance rien', rien.replace(/\s/g, ' ') === T.surpriseRienEn.replace('{duree}', '45 min').replace(/\s/g, ' ') && !p.url().includes('video='), JSON.stringify({ rien, url: p.url() }));

    await p.evaluate(() => { localStorage.removeItem('tse:archives:reprises'); localStorage.removeItem('tse:archives:liste'); });
    await aller('&onglet=liste');
    ok('vide, l\'onglet dit comment le remplir', await p.locator('#tse-archives').getByText(T.listeVide, { exact: true }).waitFor({ timeout: 8_000 }).then(() => true, () => false) && await p.locator('#tse-archives').getByText(T.listeVideTexte).count() === 1);
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

/* ═════════ « JEUX » ET « DÉCOUVRIR » (4.33.0.33) ══════════════════════════
   YouTube ne dit ni le jeu d'une vidéo, ni sa date exacte dans une liste. Ce qui
   est jugé ici, c'est donc ce que la page en déduit, et surtout ce qu'elle ne dit
   pas : « Brume » n'est un jeu que pour la chaîne qui y a joué sur Twitch, et une
   vidéo « d'il y a un an » n'est montrée que son jour vérifié. */
scenario('248. « Jeux » et « Découvrir » — une rangée par jeu, ce jour-là les années passées, les duos', async () => {
  let refuse = false, lent = true;
  // Korbek répond après les autres : sa vidéo la plus récente vient se poser devant les leurs.
  const avant = (chemin, corps) => (refuse && corps.browseId?.endsWith(uc('aeltrisvod').slice(2)) ? 403 : lent && /^VL.*korbek/i.test(corps.browseId) ? new Promise((r) => { setTimeout(r, 1_200); }) : undefined);
  const m = await monter(true, { suivies: ['marbek', 'aeltris', 'korbek'], gardes: { 'tse:visits': JSON.stringify({ marbek: [Date.now()] }) }, avant });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    const aller = (q) => p.goto(`https://www.twitch.tv/directory?tse=archives${q}`);
    const calme = () => quand(p, () => document.querySelector('#tse-archives .ta-note--compte')?.innerText.trim() && !document.querySelector('#tse-archives .ta-note--compte .ta-anneau, #tse-archives [aria-busy=true]'), null, 20_000);
    const rangees = () => p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-rayon--jeu')].map((r) => [r.querySelector('.ta-nom').textContent, r.querySelector('.ta-etagere-tete p').textContent, r.querySelector('h4')?.textContent]));
    const suites = () => m.demandes.youtube.filter((d) => d.includes('encore ')).length;
    await aller('&onglet=jeux');
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-rayon--jeu').length === 3);
    const avantLui = (await rangees())[1]?.[2];
    await calme();
    await quand(p, () => [...document.querySelectorAll('#tse-archives .ta-rayon--jeu p')].filter((x) => x.textContent.startsWith('28 ')).length === 2, null, 8_000);
    lent = false;
    const r1 = await rangees();
    ok('une rangée par jeu, toutes chaînes confondues, le dernier joué en tête ; un mot ordinaire n\'est un jeu que pour qui y a joué sur Twitch, et ce qui n\'est pas un jeu n\'en est pas un',
       JSON.stringify(r1) === JSON.stringify([['Granite Siege', '28 vidéos · 3 chaînes', 'Granite Siege - la nuit 140'], ['Hollow Drift: Echoes', '28 vidéos · 3 chaînes', 'Hollow Drift #3'], ['Brume', '37 vidéos · 1 chaîne', 'Brume | partie 138']]), JSON.stringify(r1));
    const places = await p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-rayon--jeu .ta-piste')].map((x) => x.scrollLeft));
    ok('…et la vidéo qui arrive en tête d\'une étagère s\'y voit : l\'étagère reste à son début', avantLui === 'Le retour - Hollow Drift #139' && places.length === 3 && places.every((x) => x === 0), JSON.stringify({ avantLui, places }));
    ok('…d\'après la première page de chaque liste : les plus anciennes attendent qu\'on les demande, et les noms partent groupés', suites() === 0 && m.demandes.jeux.length <= 4 && m.demandes.jeux.flat().every((l) => l.length <= 15), JSON.stringify({ suites: suites(), envois: m.demandes.jeux.map((l) => l.length) }));
    await p.locator('#tse-archives .ta-note--compte').getByText(T.fondsLoin).click();
    await quand(p, () => document.querySelector('#tse-archives .ta-rayon--jeu p')?.textContent.startsWith('38 '));
    const r2 = await rangees();
    ok('« Remonter plus loin » lit le reste, et le bouton s\'en va quand il n\'y a plus rien', r2[0][1] === '38 vidéos · 3 chaînes' && suites() === 1 && await p.locator('#tse-archives .ta-note--compte').getByText(T.fondsLoin).count() === 0, JSON.stringify({ r2, suites: suites() }));

    const ordre = async (v) => { await p.locator('#tse-archives .ta-barre select').last().selectOption(v); await wait(p, 150); return (await rangees()).map((x) => x[0]); };
    const [parNom, parNombre] = [await ordre('nom'), await ordre('nombre')];
    await p.fill('#tse-archives .ta-barre input', 'echoes');
    await wait(p, 300);
    const cherche = await rangees();
    await p.fill('#tse-archives .ta-barre input', 'aeltris');
    await wait(p, 300);
    const deux = await rangees();
    await p.fill('#tse-archives .ta-barre input', '');
    ok('on les trie par nom ou par nombre ; le champ garde le jeu qui porte le mot, ou les seules vidéos qui le portent',
       JSON.stringify([parNom, parNombre, cherche.map((x) => x.slice(0, 2)), deux.map((x) => x.slice(0, 2))]) === JSON.stringify([['Brume', 'Granite Siege', 'Hollow Drift: Echoes'], ['Brume', 'Granite Siege', 'Hollow Drift: Echoes'], [['Hollow Drift: Echoes', '38 vidéos · 3 chaînes']], [['Granite Siege', '2 vidéos · 2 chaînes'], ['Hollow Drift: Echoes', '1 vidéo · 1 chaîne']]]), JSON.stringify({ parNom, parNombre, cherche, deux }));

    await p.locator('#tse-archives .ta-rayon--jeu h2 a', { hasText: 'Granite Siege' }).click();
    await quand(p, () => document.querySelector('#tse-archives .ta-jeu-tete p'));
    const page = await p.evaluate(() => ({ nom: document.querySelector('.ta-jeu-tete h2')?.textContent, compte: document.querySelector('.ta-jeu-tete p')?.textContent, cartes: document.querySelectorAll('#tse-archives .ta-grille .ta-carte').length, q: location.search }));
    await p.evaluate(() => document.querySelector('#tse-archives .ta-sonde')?.scrollIntoView());
    const tout = await quand(p, () => document.querySelectorAll('#tse-archives .ta-grille .ta-carte').length === 38);
    ok('le nom du jeu ouvre sa page, à son adresse, avec toutes ses vidéos', page.nom === 'Granite Siege' && page.compte === '38 vidéos · 3 chaînes' && page.cartes === 24 && page.q.includes('onglet=jeux&jeu=102') && tout, JSON.stringify({ page, tout }));
    await p.evaluate(() => document.querySelector('#tse-archives .ta-grille .ta-carte-titre')?.click());
    const lie = await p.locator('#tse-archives .ta-ou a', { hasText: 'Granite Siege' }).getAttribute('href', { timeout: 8_000 }).catch(() => '');
    ok('…et la page d\'une vidéo y ramène', lie.includes('onglet=jeux') && lie.includes('jeu=102'), lie);

    /* DÉCOUVRIR */
    const jour = (n) => { const d = new Date(Date.now() - n * 86_400_000); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); };
    // La page de la vidéo lit le reste de sa liste, pour dire sa place : on l'attend, pour compter ce que « Découvrir » redemande.
    for (let n = 0; suites() < 2 && n < 50; n++) await wait(p, 100);
    const lues = suites();
    await aller('&onglet=decouvrir');
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-annee:not([aria-busy=true]) .ta-carte').length >= 2);
    await calme();
    const annees = await p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-annee')].map((a) => [a.querySelector('h3').textContent, ...[...a.querySelectorAll('.ta-carte')].map((c) => `${c.querySelector('h4').textContent} ¦ ${c.querySelector('.ta-etiquette--bas').textContent}`)]));
    ok('« Ce jour-là » : la vidéo d\'il y a un an et celle d\'il y a deux ans, avec leur jour exact, et aucune autre', JSON.stringify(annees) === JSON.stringify([['Il y a 1 an', `La nuit des comètes ¦ ${jour(365.5)}`], ['Il y a 2 ans', `Le tout premier live ¦ ${jour(731.5)}`]]), JSON.stringify(annees));
    const jours = () => m.demandes.youtube.filter((d) => d.includes('updated_metadata')).length;
    const duos = () => p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-decouverte > .ta-grille .ta-carte')].map((c) => `${c.querySelector('h4').textContent} ¦ ${c.querySelector('.ta-texte p').textContent.trim()}`));
    const d1 = await duos(), n1 = jours();
    ok('« Duos » : les titres qui nomment une autre chaîne suivie, et qui joue avec qui ; un nom perdu dans une phrase ne compte pas',
       JSON.stringify(d1) === JSON.stringify(['Soirée Granite Siege avec @Marbek et @Korbek ¦ Aeltrisavec Korbek et Marbek', 'Granite Siege ft. Aeltris ¦ Marbekavec Aeltris']) || JSON.stringify(d1) === JSON.stringify(['Soirée Granite Siege avec @Marbek et @Korbek ¦ Aeltrisavec Marbek et Korbek', 'Granite Siege ft. Aeltris ¦ Marbekavec Aeltris']), JSON.stringify(d1));
    const compte = await p.evaluate(() => [...document.querySelectorAll('#tse-archives .ta-etagere-tete')].at(-1).querySelector('p').textContent);
    ok('…leur compte est dit, puis ce que c\'est', compte === `2 duos · ${T.duosTexte}`, compte);
    const puces = (await textes(p, '#tse-archives .ta-paires button')).map((x) => x.replace(/\s+/g, ' '));
    await p.fill('#tse-archives .ta-barre input', 'korbek');
    await wait(p, 300);
    const d2 = await duos(), puces2 = (await textes(p, '#tse-archives .ta-paires button')).map((x) => x.replace(/\s+/g, ' '));
    await p.fill('#tse-archives .ta-barre input', '');
    ok('…tous les duos ont leur bouton, même vus une seule fois, le plus fréquent d\'abord ; un nom tapé ne garde que les siens, et leurs vidéos',
       JSON.stringify(puces) === JSON.stringify([T.duosTous, 'Aeltris + Marbek 2', 'Aeltris + Korbek 1']) && JSON.stringify(puces2) === JSON.stringify([T.duosTous, 'Aeltris + Korbek 1']) && d2.length === 1, JSON.stringify({ puces, puces2, d2 }));
    await p.locator('#tse-archives .ta-paires button').nth(2).click();
    await wait(p, 200);
    const seul = [await duos(), await p.locator('#tse-archives .ta-paires button[aria-pressed=true]').innerText()];
    await p.locator('#tse-archives .ta-paires button').first().click();
    ok('…un bouton ne garde que les vidéos de ce duo', seul[0].length === 1 && seul[0][0].startsWith('Soirée Granite Siege avec') && seul[1].startsWith('Aeltris + Korbek'), JSON.stringify(seul));

    await p.locator('#tse-archives .ta-plus-loin').click();
    await calme();
    const plus = await p.locator('#tse-archives .ta-annee').count();
    await p.reload();
    await quand(p, () => document.querySelectorAll('#tse-archives .ta-annee .ta-carte').length === 2);
    await calme();
    ok('« Voir les années d\'avant » ne montre rien où il n\'y a rien ; à la visite suivante, tout est là sans rien redemander', plus === 2 && n1 > 0 && jours() === n1 && suites() === lues, JSON.stringify({ plus, n1, jours: jours(), lues, suites: suites() }));

    /* UN REFUS DE YOUTUBE se dit, et se reprend. */
    refuse = true;
    await p.evaluate(() => new Promise((r) => { const o = indexedDB.open('tse-archives'); o.onsuccess = () => { const t = o.result.transaction('reponses', 'readwrite'); t.objectStore('reponses').clear(); t.oncomplete = () => { o.result.close(); r(); }; }; }));
    await aller('&onglet=jeux');
    const dit = await p.locator('#tse-archives .ta-note', { hasText: 'Aeltris' }).innerText({ timeout: 15_000 }).catch(() => '');
    await quand(p, () => document.querySelector('#tse-archives .ta-rayon--jeu p')?.textContent.endsWith('2 chaînes'), null, 10_000);
    const sans = (await rangees())[0]?.[1];
    refuse = false;
    await p.locator('#tse-archives .ta-note', { hasText: 'Aeltris' }).getByText(T.retry).click({ timeout: 5_000 }).catch(() => {});
    const revenue = await quand(p, () => document.querySelector('#tse-archives .ta-rayon--jeu p')?.textContent.endsWith('3 chaînes'), null, 10_000);
    ok('une chaîne que YouTube refuse est nommée, les autres s\'affichent, et « Réessayer » la ramène', dit.includes('1 chaîne') && sans?.endsWith('2 chaînes') && revenue, JSON.stringify({ dit, sans, revenue }));
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes.slice(0, 3)));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

/* ═════════ GARDER UN MOMENT, SAUTER LES PAUSES (4.33.0.33) ════════════════
   Le lecteur avance pour de bon : ce sont ses positions qui sont jugées. Une
   pause sautée à tort coûterait ce qui s'y dit : les règles le sont dans
   tests/unit/archives/pauses.test.ts, et ici, qu'on peut toujours y revenir. */
scenario('249. Garder un moment d\'une vidéo, avec sa note et son lien ; sauter les pauses, et y revenir', async () => {
  const m = await monter(true, { suivies: ['korbek', 'petitorage'] });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    await m.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://www.twitch.tv' });
    const aller = (q) => p.goto(`https://www.twitch.tv/directory?tse=archives${q}`);
    const gardes = () => p.evaluate(() => JSON.parse(localStorage.getItem('tse:archives:moments') ?? '[]'));
    const cadre = () => p.frames().find((f) => /\/embed\/[\w-]{11}\?/.test(f.url()) && f.url().includes('rel=0'));
    const a = () => cadre()?.evaluate(() => document.querySelector('video')?.currentTime ?? -1).catch(() => -1) ?? -1;
    const jusque = async (f, ms = 12_000) => { const fin = Date.now() + ms; let x = -1; while (Date.now() < fin && !f(x = await a())) await wait(p, 60); return x; };
    /** La vidéo à cet instant et à cette vitesse : à six fois la vitesse, deux positions sont trop loin l'une de l'autre pour être de la lecture. */
    const placer = (t, vitesse = 2) => cadre().evaluate(([t, v]) => { const x = document.querySelector('video'); x.playbackRate = v; if (t !== null) x.currentTime = t; }, [t, vitesse]);
    const bouton = (nom) => p.locator('#tse-archives .ta-gestes').getByRole('button', { name: nom, exact: true });
    const etat = () => p.locator('#tse-archives .ta-gestes-etat').innerText({ timeout: 1_000 }).then((x) => x.replace(/\s+/g, ' ').trim(), () => '');
    const dire = (cle, o) => Object.entries(o).reduce((s, [k, v]) => s.replace(`{${k}}`, v), T[cle]).replace(/\{n\|([^|]*)\|([^}]*)\}/, (_, un, des) => (o.n > 1 ? des : un));

    /* LES PAUSES. Éteint d'origine. */
    await aller('&chaine=petitorage&video=petitorag02&t=14');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    await jusque((x) => x > 14);
    await placer(null);
    const sans = await jusque((x) => x > 30), presse = await bouton(T.pausesSauter).getAttribute('aria-pressed');
    ok('éteint d\'origine : la lecture traverse la pause comme le reste', sans > 30 && sans < 60 && presse === 'false' && await etat() === '', JSON.stringify({ sans, presse, etat: await etat() }));

    await bouton(T.pausesSauter).click();
    const sortie = await jusque((x) => x >= 97, 8_000);
    const dit = await quand(p, () => document.querySelector('#tse-archives .ta-gestes-etat button')) && await etat();
    const surVideo = await cadre().evaluate(() => document.querySelector('.tse-dit')?.textContent.replace(/\s+/g, ' '));
    ok('allumé au milieu d\'une pause : la lecture en sort, deux secondes avant la voix, et le dit sous la vidéo comme dessus',
       sortie >= 97.9 && sortie < 104 && dit === `${dire('pausePassee', { duree: '1 min 18 s' })} ${T.pauseRevenir}` && surVideo === dire('pausePassee', { duree: '1 min 18 s' }), JSON.stringify({ sortie, dit, surVideo }));
    await p.locator('#tse-archives .ta-gestes-etat').getByText(T.pauseRevenir).click({ timeout: 3_000 }).catch(() => {});
    const revenue = await jusque((x) => x > 0 && x < 60, 5_000), reste = await jusque((x) => x > 32, 15_000);
    ok('« Revenir » rend la pause entière, et elle ne se saute plus', revenue >= 20 && revenue < 26 && reste > 32 && reste < 60 && await etat() === dire('pausesCompte', { n: 1, duree: '1 min 18 s' }), JSON.stringify({ revenue, reste, etat: await etat() }));

    await aller('&chaine=petitorage&video=petitorag02&t=16');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    await jusque((x) => x > 0);
    await placer(16);
    const seule = await jusque((x) => x > 60);
    ok('le choix tient d\'une vidéo à l\'autre : en arrivant dans la pause, elle se saute toute seule', seule >= 97.9 && seule < 104 && await bouton(T.pausesSauter).getAttribute('aria-pressed') === 'true', JSON.stringify({ seule, etat: await etat() }));
    await placer(40);
    const choisie = await jusque((x) => x > 48, 10_000);
    ok('…mais aller soi-même au milieu d\'une pause, c\'est vouloir la voir', choisie > 48 && choisie < 70, JSON.stringify({ choisie }));
    await aller('&chaine=korbek&video=korbekVid04');
    await quand(p, (x) => document.querySelector('#tse-archives .ta-gestes-etat')?.textContent.trim() === x, T.pausesMuette);
    ok('une vidéo sans sous-titres le dit : rien n\'y est deviné', await etat() === T.pausesMuette, await etat());
    await bouton(T.pausesSauter).click();

    /* LES MOMENTS. */
    await aller('&chaine=petitorage&video=petitorag02');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    await jusque((x) => x > 0);
    await placer(130, 1);
    await jusque((x) => x > 131);
    const avant = await a();
    await bouton(T.momentGarder).click();
    const foyer = await p.evaluate(() => document.activeElement?.closest('.ta-moment') !== null);
    await p.keyboard.type('La falaise, enfin');
    await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:moments') ?? '[]')[0]?.dit);
    const [g] = await gardes();
    ok('« Garder ce moment » garde ce qui vient de se passer, ce qui s\'y dit, et attend une note sans un clic de plus',
       foyer && Math.abs(avant - 5 - g.t) <= 2 && g.note === 'La falaise, enfin' && g.dit === 'on dessine la falaise' && g.id === 'petitorag02' && g.login === 'petitorage', JSON.stringify({ avant, foyer, g }));
    await p.locator('#tse-archives .ta-moment').getByRole('button', { name: T.copierLien }).click();
    await wait(p, 150);
    const lien = await p.evaluate(() => navigator.clipboard.readText());
    ok('son lien ouvre la vidéo à cette seconde', lien === `https://www.youtube.com/watch?v=petitorag02&t=${g.t}s`, lien);
    await p.locator('#tse-archives .ta-moment').getByRole('button', { name: T.momentTot }).click();
    const plusTot = await jusque((x) => x < g.t, 4_000);
    const [h] = await gardes();
    ok('« −5 s » le fait commencer plus tôt, et le rejoue de là', h.t === g.t - 5 && h.note === g.note && plusTot >= h.t - 0.5 && plusTot < g.t && await p.locator('#tse-archives .ta-moments-ici li').count() === 1, JSON.stringify({ plusTot, h }));

    // En pause, deux coups de flèche rapprochés : le lecteur ne dit sa position que toutes les quatre dixièmes de seconde, et le second saut passait inaperçu.
    await cadre().evaluate(async () => { const v = document.querySelector('video'); v.pause(); await new Promise((r) => { setTimeout(r, 700); });
      for (const t of [150, 160]) { v.currentTime = t; await new Promise((r) => { v.addEventListener('seeked', r, { once: true }); }); } });
    await wait(p, 600);
    await bouton(T.momentGarder).click();
    await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:moments')).length === 2);
    const enPause = (await gardes()).map((x) => x.t).filter((t) => t !== h.t);
    ok('en pause, après deux sauts rapprochés, c\'est bien le dernier que l\'on garde', JSON.stringify(enPause) === '[155]', JSON.stringify(enPause));
    await p.locator('#tse-archives .ta-moment').getByRole('button', { name: T.momentOter }).click();
    await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:moments')).length === 1);

    await aller('&onglet=liste');
    await p.waitForSelector('#tse-archives .ta-moments .ta-carte');
    const carte = await p.evaluate(() => { const c = document.querySelector('#tse-archives .ta-moments .ta-carte'); return [c.querySelector('.ta-etiquette--haut')?.textContent, c.querySelector('h4').textContent, ...[...c.querySelectorAll('.ta-texte p')].map((x) => x.textContent.trim())]; });
    await p.locator('#tse-archives .ta-barre input').fill('enfin');
    const trouve = await p.locator('#tse-archives .ta-moments .ta-carte').count();
    await p.locator('#tse-archives .ta-barre input').fill('introuvable');
    const perdu = await p.locator('#tse-archives .ta-moments .ta-carte').count();
    await p.locator('#tse-archives .ta-barre input').fill('');
    ok('« Ma liste » le range avec sa note, son instant et sa vidéo ; la recherche le trouve par sa note',
       JSON.stringify(carte) === JSON.stringify([`2:0${h.t - 120}`, 'La falaise, enfin', 'PetitOrage', 'Soirée dessin']) && trouve === 1 && perdu === 0, JSON.stringify({ carte, trouve, perdu }));
    await p.locator('#tse-archives .ta-moments .ta-carte-titre').click();
    await p.waitForSelector('#tse-archives .ta-moment');
    const ouverte = await jusque((x) => x > 0);
    ok('sa carte ouvre la vidéo à cet instant, et le moment est là, prêt à être repris', ouverte >= h.t && ouverte < h.t + 15 && await p.locator('#tse-archives .ta-moment input').inputValue() === 'La falaise, enfin' && new URL(p.url()).searchParams.get('t') === String(h.t), JSON.stringify({ ouverte, url: p.url() }));
    await p.locator('#tse-archives .ta-moment').getByRole('button', { name: T.momentOter }).click();
    await wait(p, 150);
    ok('…et se retire', (await gardes()).length === 0 && await p.locator('#tse-archives .ta-moments-ici').count() === 0);
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes.slice(0, 3)));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

/* ═════════ « MON ANNÉE » (4.33.0.33) ═══════════════════════════════════════
   Le temps se compte dans la page Archives, le bilan se lit dans le panneau :
   deux mondes, et entre eux la seule mémoire de cet ordinateur. Ce qui est
   jugé ici, c'est qu'une archive vraiment regardée arrive jusqu'au bilan. */
scenario('250. « Mon année » — le temps passé devant les archives, du lecteur au bilan du panneau', async () => {
  const d = new Date(), mois = (k) => { const x = new Date(d.getFullYear(), d.getMonth() - k, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
  const m = await monter(true, { suivies: ['korbek', 'nyxolia'], gardes: {
    'tse:archives:regards': JSON.stringify({ korbekVid03: [[0, 1]] }),
    'tse:archives:annee': JSON.stringify({ noms: { nyxolia: 'Nyxolia' }, mois: {
      [mois(12)]: { t: { nyxolia: 999_999 }, finies: {} },
      [mois(3)]: { t: { nyxolia: 7_200 }, finies: { nyxolia: 2 }, longue: { titre: 'Le live de mardi', login: 'nyxolia', duree: 15_060 } } } }) } });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    const carnet = () => p.evaluate((k) => JSON.parse(localStorage.getItem('tse:archives:annee')).mois[k], mois(0));
    await p.goto('https://www.twitch.tv/directory?tse=archives&chaine=korbek&video=korbekVid03&t=150');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    const vue = await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:vues') ?? '{}').korbekVid03, null, 30_000);
    // La vidéo continue un peu après la coche : elle ne compte pas deux fois.
    await wait(p, 1200);
    await p.locator('#tse-archives .ta-ou a').first().click();
    await quand(p, () => !document.querySelector('#tse-archives .ta-lecteur'));
    const compte = await carnet();
    ok('une archive regardée jusqu\'au bout : le temps passé devant, pas celui de la vidéo, et une archive de plus',
       vue && compte?.t.korbek >= 3 && compte.t.korbek <= 30 && compte.finies.korbek === 1 && compte.longue.titre === 'Hollow Drift #3' && compte.longue.duree === 200, JSON.stringify(compte));

    const r = await m.ctx.newPage();
    r.on('pageerror', (e) => m.erreurs.push(e.message));
    await r.addInitScript(() => {
      const q = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (o) => { const moi = (await chrome.tabs.getCurrent()).id; return o.active ? (await q({})).filter((x) => x.id !== moi).slice(-1) : q(o); };
    });
    await r.goto(`chrome-extension://${m.id}/panneau.html`);
    const groupe = await r.evaluate(() => { const i = document.querySelector('.rail-item[data-id="annee"]'); return [i?.textContent.trim(), i?.previousElementSibling?.textContent.trim()]; });
    await r.locator('.rail-item[data-id="annee"]').click();
    await quand(r, () => document.querySelectorAll('.annee-mois').length === 12);
    const nu = (x) => x.replace(/\s+/g, ' ').trim();
    const lu = await r.evaluate(() => ({ tuiles: [...document.querySelectorAll('#resume .tuile-val')].map((x) => x.textContent), lignes: [...document.querySelectorAll('#tableau-corps tr')].map((l) => [...l.children].map((c) => c.textContent)),
      barres: [...document.querySelectorAll('.annee-barre')].map((b) => Math.round(b.getBoundingClientRect().height)), dits: [...document.querySelectorAll('.annee-mois')].map((x) => x.getAttribute('aria-label')), longue: document.querySelector('.annee-longue')?.textContent, tableau: !document.getElementById('tableau-cadre').hidden }));
    ok('« Mon année » ouvre « Vos données » : le total, les archives vues en entier, et les chaînes, la plus regardée d\'abord',
       JSON.stringify(groupe) === JSON.stringify([MSG.navAnnee.message, MSG.grpData.message]) && nu(lu.tuiles[0]) === '2 hr' && lu.tuiles[1] === '3' && lu.tuiles[2] === '2' && lu.tableau
       && lu.lignes.length === 2 && nu(lu.lignes[0].join('|')) === 'Nyxolia|2 hr|2' && lu.lignes[1][0] === 'Korbek' && lu.lignes[1][2] === '1', JSON.stringify({ groupe, lu }));
    ok('…douze mois, un creux se voit, le plus chargé fait toute la hauteur, et ce qui a plus d\'un an n\'y est pas',
       lu.barres.length === 12 && lu.barres[8] >= 80 && JSON.stringify(lu.barres.map((h, i) => (h > 0 ? i : 0)).filter(Boolean)) === '[8,11]' && nu(lu.dits[8] ?? '').endsWith('— 2 hr') && lu.dits[11]?.includes(String(d.getFullYear())), JSON.stringify({ barres: lu.barres, dits: lu.dits }));
    ok('…et la plus longue est nommée, avec sa chaîne', nu(lu.longue ?? '') === MSG.valAnneeLongue.message.replace('$1', 'Le live de mardi').replace('$2', 'Nyxolia').replace('$3', '4 hr, 11 min'), lu.longue);
    await r.locator('#vue-actions .bouton').click({ timeout: 3_000 }).catch(() => {});
    const question = await r.locator('#voile[open]').innerText({ timeout: 3_000 }).catch(() => '');
    const avant = await p.evaluate(() => localStorage.getItem('tse:archives:annee') !== null);
    await r.locator('#boite-ok').click({ timeout: 3_000 }).catch(() => {});
    const vide = await quand(r, () => !document.getElementById('message').hidden && document.querySelectorAll('.annee-mois').length === 0, null, 5_000);
    ok('« Effacer mon année » demande d\'abord, puis efface le bilan et lui seul', question.includes(MSG.resetAnneeTitle.message) && avant && vide
       && await p.evaluate(() => localStorage.getItem('tse:archives:annee') === null && localStorage.getItem('tse:archives:vues') !== null), JSON.stringify({ question, avant, vide }));
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes.slice(0, 3)));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

/* ═════════ « ALERTE MOT » (4.33.0.33) ══════════════════════════════════════
   Un mot donné dans les options, un badge quand une nouvelle archive le
   prononce. Le décor a neuf archives dans la barre : six ont moins d'une
   semaine, et deux d'entre elles ont des sous-titres. */
scenario('251. « Alerte mot » — le mot donné dans les options, le badge, l\'archive ouverte à l\'instant où il est dit', async () => {
  const m = await monter(true, { hate: [['le temps entre deux écoutes', 'ENTRE_ECOUTES = 5e3', 'ENTRE_ECOUTES = 300']] });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    // Le « Parcourir » de Twitch : notre bouton en est une copie, posée à sa droite.
    await m.ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (top === window && location.hostname === 'www.twitch.tv') document.body.insertAdjacentHTML('afterbegin', '<nav><div><div><a data-a-target="browse-link" href="/directory"><p>Parcourir</p></a></div><div>Plus</div></div></nav>'); }));
    const ecoutees = () => m.demandes.youtube.filter((d) => d.includes('get_panel')).length;
    const haut = () => p.evaluate(() => { const a = document.querySelector('#tse-archives-haut a, a#tse-archives-haut'); return [a?.getAttribute('aria-label'), a?.querySelector('.ta-badge')?.textContent ?? '', new URL(a?.href ?? 'about:blank').searchParams.get('onglet')]; });
    await p.goto('https://www.twitch.tv/directory');
    await quand(p, () => document.querySelectorAll('.ta-bl-carte').length === 9, null, 30_000);
    await wait(p, 1_500);
    const avant = { haut: await haut(), ecoutees: ecoutees() };
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=liste');
    await p.waitForSelector('#tse-archives .ta-vide');
    await wait(p, 300);
    ok('« Vos mots » n\'est nulle part tant qu\'aucun mot n\'est donné : « Ma liste » est vide, et le dit', await p.locator('#tse-archives .ta-mots').count() === 0);
    await p.goto('https://www.twitch.tv/directory');

    const r = await reglages(m);
    r.setDefaultTimeout(10_000);
    const champ = r.locator('[data-yt="mot"]');
    const dit = () => r.evaluate(() => { const l = document.querySelector('[data-yt="mot"]').closest('.reg-ligne'); return { dit: l.querySelector('.reg-liste-message').textContent, puces: [...l.querySelectorAll('.reg-liste-nom')].map((x) => x.textContent), etat: l.querySelector('.yt-journal')?.textContent ?? '', reste: l.querySelector('input').value, foyer: document.activeElement?.dataset.yt ?? '' }; });
    await champ.fill('ab');
    await r.locator('[data-yt="mot"] + button').click();
    await quand(r, (t) => document.querySelector('[data-yt="mot"]').closest('.reg-ligne').textContent.includes(t), MSG.ytMotCourt.message);
    const court = await dit();
    await champ.fill('Marteau');
    await champ.press('Enter');
    await quand(r, () => document.querySelector('.reg-liste-puce'));
    const pris = await dit();
    ok('dans les options : sans mot, rien n\'est écouté ; un mot trop court est refusé, et reste à corriger ; le bon se range',
       avant.ecoutees === 0 && JSON.stringify(avant.haut) === JSON.stringify([T.archives, '', null]) && court.dit === MSG.ytMotCourt.message && court.reste === 'ab' && !court.puces.length
       && JSON.stringify(pris.puces) === '["Marteau"]' && !pris.dit && !pris.reste && pris.foyer === 'mot', JSON.stringify({ avant, court, pris }));

    await p.bringToFront();
    const sonne = await quand(p, () => document.querySelector('#tse-archives-haut .ta-badge')?.textContent === '1', null, 20_000);
    const vus = { haut: await haut(), barre: await p.evaluate(() => [...document.querySelectorAll('.ta-bl-carte')].filter((c) => c.querySelector('.ta-bl-mot')).map((c) => c.title)) };
    await quand(p, () => Object.keys(JSON.parse(localStorage.getItem('tse:archives:ecoutes') ?? '{}')).length === 6);
    await wait(p, 1_500);
    ok('un badge sur « Archives » et sur l\'archive de la barre, qui dit le mot ; chaque archive de la semaine n\'est lue qu\'une fois',
       sonne && vus.haut[0] === 'Archives, 1 nouvelle archive dit l’un de vos mots' && vus.haut[2] === 'liste' && vus.barre.length === 1 && vus.barre[0].includes('Hollow Drift #2') && vus.barre[0].endsWith('On y prononce « Marteau »')
       && ecoutees() === 6, JSON.stringify({ sonne, vus, ecoutees: ecoutees() }));

    await p.locator('#tse-archives-haut').click();
    await p.waitForSelector('#tse-archives .ta-mots .ta-carte');
    const carte = await p.evaluate(() => { const s = document.querySelector('.ta-mots'), c = s.querySelector('.ta-carte'), u = new URL(c.querySelector('.ta-carte-titre').href).searchParams;
      return { premier: document.querySelector('#tse-archives .ta-decouverte') === s, mots: s.querySelector('.ta-etagere-tete p').textContent, n: s.querySelectorAll('.ta-carte').length, titre: c.querySelector('h4').textContent, marque: c.querySelector('mark')?.textContent, video: u.get('video'), t: Number(u.get('t')), nouveau: c.querySelector('.ta-etiquette--neuve')?.textContent, haut: c.querySelector('.ta-etiquette--haut').textContent, texte: c.querySelector('.ta-texte').innerText }; });
    const calme = await quand(p, () => !document.querySelector('.ta-badge') && !document.querySelector('.ta-bl-mot'));
    ok('le clic mène au passage, en tête de « Ma liste » : la phrase, le mot en couleur, l\'instant ; l\'avoir vu éteint le badge partout',
       carte.premier && carte.mots === '« Marteau »' && carte.n === 1 && carte.titre === 'le marteau de granite est cassé' && carte.marque === 'marteau' && carte.video === 'korbekVid02' && carte.t >= 73 && carte.t <= 76
       && carte.nouveau === T.nouveau && carte.haut === `1:${String(carte.t - 60).padStart(2, '0')}` && carte.texte.includes('Hollow Drift #2') && calme && (await haut())[2] === null, JSON.stringify({ carte, calme, haut: await haut() }));

    await p.locator('.ta-mots .ta-carte-titre').click();
    await p.waitForSelector('#tse-archives .ta-infos h1');
    const la = await p.evaluate(() => [location.search.includes('video=korbekVid02'), document.querySelector('#tse-archives iframe').src.match(/start=(\d+)/)?.[1]]);
    ok('l\'archive s\'ouvre à cet instant', la[0] && Number(la[1]) === carte.t, JSON.stringify({ la, t: carte.t }));

    // Un deuxième mot, dit dans une archive déjà lue : il se trouve sans rien redemander à YouTube.
    // La page quitte le lecteur : la vidéo suivante, en s'ouvrant, éteindrait le badge à la place du retrait.
    await p.goto('https://www.twitch.tv/directory');
    await champ.fill('soiree');
    await r.locator('[data-yt="mot"] + button').click();
    await quand(r, () => document.querySelectorAll('.reg-liste-puce').length === 2);
    await p.bringToFront();
    const second = await quand(p, () => document.querySelector('#tse-archives-haut .ta-badge')?.textContent === '1', null, 20_000);
    await r.reload();
    await r.locator('.rail-item[data-id="options"]').click();
    await r.waitForSelector('.reg-liste-puce');
    const compte = await dit();
    ok('un deuxième mot se cherche dans ce qui a déjà été lu, sans une demande de plus ; les options disent ce qui a été écouté, et ce qui attend',
       second && ecoutees() === 6 && compte.etat === MSG.ytMotEtat.message.replace('$1', '2').replace('$2', '4'), JSON.stringify({ second, ecoutees: ecoutees(), compte }));

    await r.locator('.reg-liste-puce', { hasText: 'soiree' }).locator('button').click();
    await quand(r, () => document.querySelectorAll('.reg-liste-puce').length === 1);
    const reste = await dit();
    const eteint = await quand(p, () => !document.querySelector('#tse-archives-haut .ta-badge'));
    if (!eteint) return ok('un mot retiré emporte son badge', false, JSON.stringify(reste));
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=liste');
    await p.waitForSelector('#tse-archives .ta-mots .ta-carte');
    const garde = [await textes(p, '.ta-mots h4'), await p.locator('.ta-mots .ta-etiquette--neuve').count()];
    await p.locator('.ta-mots .ta-menu > button').click();
    await p.getByRole('menuitem', { name: T.motOter }).click();
    const vide = await quand(p, (t) => document.querySelector('.ta-mots .ta-note')?.textContent.includes(t), T.motsRien);
    ok('un mot retiré emporte son badge, pas l\'alerte de l\'autre, déjà vue ; celle-ci se retire aussi, à la main',
       JSON.stringify(reste.puces) === '["Marteau"]' && reste.foyer === 'mot' && eteint && JSON.stringify(garde) === '[["le marteau de granite est cassé"],0]' && vide, JSON.stringify({ reste, eteint, garde, vide }));
    await p.locator('.ta-mots .ta-note button').click();
    ok('« Ouvrir les options » ouvre le panneau', await quand(p, () => document.getElementById('tse-incruste')?.open));
    await r.bringToFront();
    await r.locator('.reg-liste-puce button').first().click();
    ok('le dernier mot retiré, « Vos mots » s\'en va de « Ma liste »', await quand(p, () => !document.querySelector('#tse-archives .ta-mots'), null, 8_000));
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes.slice(0, 3)));
  } finally { await m.fin(); }
}, { moteur: 'chromium' });

scenario('252. Les lives manqués — l\'archive reconnue par sa date ou par son jeu, proposée, ouverte, retirée', async () => {
  const H = 3_600_000, T0 = Date.now(), jour = (t) => new Date(t).toLocaleDateString('fr', { day: '2-digit', month: '2-digit', year: 'numeric' });
  // Partis trois jours, revenus il y a une heure. À midi, pour que le jour écrit soit le même ici et dans la page.
  const midi = (jours) => new Date(new Date(T0).setHours(12, 0, 0, 0)).getTime() - jours * 24 * H;
  const live = (debut, titre, jeu) => ({ debut, duree: 4 * 3600, titre, jeu });
  Object.assign(LIVES, {
    // « Hollow Drift #3 » : joué dans un seul live des trois semaines d'avant ; « #2 » date d'avant l'absence.
    korbek: [live(midi(2), 'On descend', 'Hollow Drift'), live(midi(1), 'La nuit', 'Brume'), live(midi(40), 'Il y a longtemps', 'Hollow Drift')],
    petitorage: [live(midi(2), 'Vos questions', 'Discussions'), live(midi(1), 'Encore vos questions', 'Discussions')],
    nyxolia: [live(midi(5), 'Le jeudi', 'Brume')],
  });
  Object.assign(DESCRIPTIONS, { petitorag01: `Une soirée en entier &amp; sans coupure\nLive du ${jour(midi(2))}`, nyxoliaVod2: `Live du ${jour(midi(5))}` });
  const m = await monter(true, { gardes: {
    'tse:absence': JSON.stringify({ debut: T0 - 72 * H, fin: T0 - H, ferme: false }),
    'tse:visits': JSON.stringify({ korbek: [T0 - 80 * H], petitorage: [T0 - 90 * H], nyxolia: [T0 - 90 * H] }),
  } });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    const gardes = () => p.evaluate(() => JSON.parse(localStorage.getItem('tse:archives:manques') ?? '[]').map((x) => [x.id, x.vue ?? false]));
    await p.goto('https://www.twitch.tv/directory');
    await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:manques') ?? '[]').length === 2, null, 30_000);
    await wait(p, 6_500);
    const trouves = await gardes();
    ok('les archives de deux lives de l\'absence sont reconnues, l\'une par son jeu, l\'autre par la date sous la vidéo ; pas celle d\'un live d\'avant — Twitch interrogé une fois, pour les chaînes regardées',
       JSON.stringify([...trouves].sort()) === '[["korbekVid03",false],["petitorag01",false]]' && m.demandes.lives.length === 1 && JSON.stringify([...m.demandes.lives[0]].sort()) === '["korbek","nyxolia","petitorage"]',
       JSON.stringify({ trouves, demandes: m.demandes.lives }));

    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=decouvrir');
    await p.waitForSelector('#tse-archives .ta-manques .ta-carte');
    const section = await p.evaluate(() => { const s = document.querySelector('.ta-manques'); return { premiere: document.querySelector('#tse-archives .ta-decouverte') === s, titre: s.querySelector('h2').textContent, texte: s.querySelector('p').textContent,
      cartes: [...s.querySelectorAll('.ta-carte')].map((c) => { const u = new URL(c.querySelector('.ta-carte-titre').href).searchParams; return [c.querySelector('h4').textContent, u.get('chaine'), u.get('video')]; }), entier: s.textContent }; });
    const dit = T.liveDu.replace('{jour}', new Date(midi(2)).toLocaleDateString('fr', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er '));
    ok('« Découvrir » les propose en premier, avec le jour de leur live', section.premiere && section.titre === T.livesManques && section.texte === T.livesManquesTexte && section.entier.split(dit).length === 3
       && JSON.stringify([...section.cartes].sort()) === '[["Hollow Drift #3","korbek","korbekVid03"],["Soirée questions","petitorage","petitorag01"]]', JSON.stringify({ section, dit }));

    await p.locator('.ta-manques .ta-carte-titre', { hasText: 'Hollow Drift #3' }).click();
    await p.waitForSelector('#tse-archives .ta-infos h1');
    await quand(p, () => JSON.parse(localStorage.getItem('tse:archives:manques')).some((x) => x.vue));
    const ouverte = await gardes();
    await p.goto('https://www.twitch.tv/directory?tse=archives&onglet=decouvrir');
    await p.waitForSelector('#tse-archives .ta-manques .ta-carte');
    const reste = await textes(p, '.ta-manques h4');
    ok('ouverte, elle n\'est plus manquée : elle quitte la section', JSON.stringify([...ouverte].sort()) === '[["korbekVid03",true],["petitorag01",false]]' && JSON.stringify(reste) === '["Soirée questions"]', JSON.stringify({ ouverte, reste }));

    await p.locator('.ta-manques .ta-carte').hover();
    await p.locator('.ta-manques .ta-carte button[aria-haspopup]').click();
    await p.getByRole('menuitem', { name: T.manqueOter }).click();
    const partie = await quand(p, () => !document.querySelector('.ta-manques'));
    await p.reload();
    await wait(p, 7_000);
    ok('retirée à la main, la section s\'en va avec elle, et rien n\'est redemandé', partie && !await p.locator('.ta-manques').count() && JSON.stringify(await gardes()) === '[["korbekVid03",true]]' && m.demandes.lives.length === 1,
       JSON.stringify({ partie, gardes: await gardes(), lives: m.demandes.lives }));
    ok('et aucune erreur', !(await m.toutes()).length, JSON.stringify(await m.toutes()));
  } finally {
    for (const t of [LIVES, DESCRIPTIONS]) for (const k of Object.keys(t)) delete t[k];
    await m.fin();
  }
}, { moteur: 'chromium' });
scenario('253. « Le même moment chez… » — deux archives d\'une même soirée côte à côte, calées par ce qui s\'y dit', async () => {
  const dit = (cle, nom) => T[cle].replaceAll('{nom}', nom);
  // La même conversation dans les deux vidéos : Marbek a lancé la sienne trente secondes après Aeltris.
  const mots = Array.from({ length: 400 }, (_, i) => ['ba', 'co', 'du', 'fi', 'lo', 'mé', 'nu', 'pa', 'ri', 'so', 'ta', 'vé'].map((_, k, l) => l[(i * 7 + k * 5 + (i >> 3)) % 12]).slice(0, 3).join('') + 'abcdefghij'[i % 10] + 'klmnopqrst'[Math.floor(i / 10) % 10] + 'uvwxyz'[Math.floor(i / 100)]);
  const scene = (ecart) => Array.from({ length: 66 }, (_, i) => [i * 3 + ecart, mots.slice(i * 6, i * 6 + 6).join(' ')]).filter(([t]) => t >= 0);
  Object.assign(SOUS_TITRES, { aeltris0001: scene(0), marbek00003: scene(-30) });
  const m = await monter(true, { suivies: ['aeltris', 'marbek', 'korbek'] });
  try {
    const p = m.page;
    p.setDefaultTimeout(10_000);
    await p.goto('https://www.twitch.tv/directory?tse=archives&chaine=aeltris&video=aeltris0001');
    await p.waitForSelector('#tse-archives .ta-infos h1');
    const bouton = (nom) => p.getByRole('button', { name: dit('doubleVoir', nom) });
    await bouton('Korbek').waitFor();
    /** Les vidéos dont les sous-titres ont été demandés. */
    const ecoutees = () => [...new Set(m.demandes.youtube.filter((d) => d.includes('get_panel')).map((d) => atob(JSON.parse(d.slice(d.indexOf('{'))).params).match(/[\w-]{11}/)[0]))];
    ok('un bouton par chaîne que le titre nomme, et un seul lecteur tant que l\'on n\'a rien demandé',
       await bouton('Marbek').count() === 1 && await p.locator('.ta-lecteur iframe').count() === 1 && ecoutees().every((v) => v === 'aeltris0001'), JSON.stringify(ecoutees()));
    await bouton('Korbek').click();
    const absent = await quand(p, (x) => document.querySelector('.ta-infos').textContent.includes(x), dit('doubleAbsent', 'Korbek'));
    ok('aucune archive de Korbek ne montre ce moment : on le dit, et rien ne s\'ouvre', absent && await p.locator('.ta-lecteur iframe').count() === 1);

    const cadre = (id) => p.frames().find((f) => f.url().includes(`/embed/${id}`));
    const lu = async (id) => cadre(id).evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, pause: v.paused, muet: v.muted, allure: v.playbackRate }; });
    const agir = (id, f, x) => cadre(id).evaluate(f, x);
    await agir('aeltris0001', () => { const v = document.querySelector('video'); v.playbackRate = 1; v.currentTime = 60; v.muted = false; });
    await bouton('Marbek').click();
    await p.locator('.ta-second iframe').waitFor();
    /** Attend que la seconde soit où elle doit être : trente secondes derrière la première. */
    const calee = async (ms = 20_000) => { let x; for (const fin = Date.now() + ms; Date.now() < fin; await wait(p, 200)) { const [a, b] = await Promise.all([lu('aeltris0001'), lu('marbek00003')]).catch(() => []); if (!b) continue; x = { a, b, ecart: +(b.t - a.t + 30).toFixed(2) }; if (Math.abs(x.ecart) < 0.4 && a.pause === b.pause) return { ok: true, ...x }; } return { ok: false, ...x }; };
    const depart = await calee();
    ok('la bonne archive s\'ouvre à côté, au même moment de la conversation, en silence', depart.ok && depart.b.muet && !depart.a.muet, JSON.stringify(depart));
    const cote = await p.evaluate(() => { const [a, b] = [...document.querySelectorAll('.ta-lecteur iframe')].map((x) => x.getBoundingClientRect()); return { haut: Math.abs(a.top - b.top) < 1, largeur: Math.abs(a.width - b.width) < 1, suite: b.left >= a.right, forme: Math.abs(a.width / a.height - 16 / 9) < 0.02 && Math.abs(b.width / b.height - 16 / 9) < 0.02 }; });
    ok('…les deux de la même taille, côte à côte, en 16/9', Object.values(cote).every(Boolean), JSON.stringify(cote));
    await agir('aeltris0001', () => { document.querySelector('video').currentTime = 120; });
    const saut = await calee();
    ok('un saut dans la première, et la seconde la rejoint', saut.ok && saut.a.t >= 120, JSON.stringify(saut));
    await agir('aeltris0001', () => { document.querySelector('video').playbackRate = 2; });
    const vite = await quandCadre(p, () => lu('marbek00003').then((x) => x.allure > 1.6));
    await agir('aeltris0001', () => { document.querySelector('video').playbackRate = 1; });
    ok('…et la même vitesse', vite);
    await agir('marbek00003', () => document.querySelector('video').pause());
    const ensemble = await quandCadre(p, async () => (await lu('aeltris0001')).pause && (await lu('marbek00003')).pause);
    await agir('aeltris0001', () => document.querySelector('video').play());
    const repris = await quandCadre(p, async () => !(await lu('marbek00003')).pause);
    ok('une pause dans l\'une vaut pour les deux, et la reprise aussi', ensemble && repris);
    await agir('aeltris0001', () => document.querySelector('#movie_player').classList.add('ad-showing'));
    const attend = await quandCadre(p, async () => (await lu('marbek00003')).pause && !(await lu('aeltris0001')).pause);
    await agir('aeltris0001', () => document.querySelector('#movie_player').classList.remove('ad-showing'));
    const apres = await calee();
    ok('une publicité dans la première : la seconde l\'attend, puis repart avec elle', attend && apres.ok && !apres.b.pause, JSON.stringify(apres));

    const sons = p.getByRole('group', { name: T.doubleNom });
    await sons.getByRole('button', { name: 'Marbek', exact: true }).click();
    const la = await quandCadre(p, async () => (await lu('aeltris0001')).muet && !(await lu('marbek00003')).muet);
    await sons.getByRole('button', { name: 'Aeltris', exact: true }).click();
    const ici = await quandCadre(p, async () => !(await lu('aeltris0001')).muet && (await lu('marbek00003')).muet);
    ok('le son de l\'un, ou de l\'autre, jamais des deux', la && ici);
    await agir('aeltris0001', () => { document.querySelector('video').currentTime = 5; });
    const dehors = await quand(p, (x) => document.querySelector('.ta-second--dehors p')?.textContent === x && getComputedStyle(document.querySelector('.ta-second iframe')).visibility === 'hidden', dit('doubleDehors', 'Marbek'));
    const arretee = await quandCadre(p, async () => (await lu('marbek00003')).pause && !(await lu('aeltris0001')).pause);
    await agir('aeltris0001', () => { document.querySelector('video').currentTime = 90; });
    const revenue = await calee();
    ok('un passage que la seconde n\'a pas : on le dit à sa place, elle attend, puis revient', dehors && arretee && revenue.ok && await p.locator('.ta-second--dehors').count() === 0, JSON.stringify({ dehors, arretee, revenue }));

    await sons.getByRole('button', { name: 'Marbek', exact: true }).click();
    await quandCadre(p, async () => (await lu('aeltris0001')).muet);
    await p.getByRole('button', { name: T.doubleFermer }).click();
    const seule = await quandCadre(p, async () => !(await lu('aeltris0001')).muet && !(await lu('aeltris0001')).pause);
    ok('« Revenir à une vidéo » : la première garde la place, et retrouve son son', seule && await p.locator('.ta-lecteur iframe').count() === 1 && await p.locator('.ta-lecteur--deux').count() === 0);
    const avant = m.demandes.youtube.length;
    await bouton('Marbek').click();
    await p.locator('.ta-second iframe').waitFor();
    ok('une paire déjà trouvée se rouvre sans rien redemander que son lecteur', m.demandes.youtube.slice(avant).every((d) => d.startsWith('/embed/marbek00003')), JSON.stringify(m.demandes.youtube.slice(avant)));
    await p.locator('.ta-double a').click();
    const autre = await quand(p, () => location.search.includes('marbek00003') && document.querySelectorAll('.ta-lecteur iframe').length === 1 && !document.querySelector('.ta-lecteur--deux'));
    ok('« Ouvrir l\'archive de Marbek » la met à sa place, seule', autre, p.url());
    const fautes = await m.toutes();
    ok('…et aucune erreur, aucun avertissement', fautes.length === 0, JSON.stringify(fautes.slice(0, 3)));
  } finally { delete SOUS_TITRES.aeltris0001; delete SOUS_TITRES.marbek00003; await m.fin(); }
}, { moteur: 'chromium' });
