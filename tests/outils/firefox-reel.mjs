// L'extension Firefox, montée dans un vrai Firefox.
//
//   npm run addon && TSE_FIREFOX_REEL=/usr/bin/firefox npm run reel
//
// CE QUE LE RESTE DU BANC NE PEUT PAS DIRE. Sous Firefox, les scénarios
// chargent content.js comme un script de page : ni le manifeste, ni le monde
// des content scripts, ni l'arrière-plan en `background.scripts`, ni la page
// moz-extension:// du panneau n'y sont éprouvés — Playwright ne sait pas monter
// une extension dans Firefox. WebDriver BiDi le sait (`webExtension.install`),
// et c'est le Firefox du commerce, pas une version préparée pour les tests.
//
// Le paquet monté est dist/paquet, celui qui part. Sur l'arbre Chrome, son
// manifeste est ramené, sur une copie, à la forme que Firefox lit — comme le
// scénario 211, le pendant sous Chromium, le fait dans l'autre sens. Le réseau
// est servi ici : la page Twitch du banc (page.html sans ses scripts), un
// lecteur vide, et rien d'autre.
//
// LES ARCHIVES AUSSI (4.33.0.31). Les scénarios 242 et 243 les éprouvent dans
// Chromium ; ils passaient pour verts au milieu du banc Firefox, où c'est un
// Chromium qu'ils ouvraient. Ici, c'est Firefox : sans l'accès à YouTube, puis
// avec — la question du navigateur ne se presse pas d'ici, l'accès est donc écrit
// dans une copie du manifeste —, sur le même faux YouTube que le 242.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { brancherYoutube, DERNIERES } from '../support/youtube-factice.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const LIVRE = join(ICI, '..', '..', 'dist', 'paquet');
const BINAIRE = process.env.TSE_FIREFOX_REEL || '/usr/bin/firefox';
if (!existsSync(join(LIVRE, 'manifest.json')) || !existsSync(BINAIRE)) {
  console.error(existsSync(BINAIRE) ? 'dist/paquet est absent : npm run addon.' : `pas de Firefox à ${BINAIRE} : TSE_FIREFOX_REEL.`);
  process.exit(2);
}
const PAQUET = mkdtempSync(join(tmpdir(), 'tse-firefox-'));
cpSync(LIVRE, PAQUET, { recursive: true });
const manifeste = JSON.parse(readFileSync(join(PAQUET, 'manifest.json'), 'utf8'));
if (!manifeste.browser_specific_settings) {
  manifeste.background = { scripts: [manifeste.background.service_worker] };
  delete manifeste.minimum_chrome_version;
  manifeste.browser_specific_settings = { gecko: { id: 'essai@cowlors-sidebar.invalid', strict_min_version: '150.0' } };
  writeFileSync(join(PAQUET, 'manifest.json'), JSON.stringify(manifeste, null, 2));
}
let echecs = 0;
const ok = (quoi, bon, detail = '') => {
  console.log(`  ${bon ? '✓' : '✗'} ${quoi}${bon ? '' : ' ' + detail}`);
  if (bon) return;
  echecs++;
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Extension installée dans Firefox::${quoi} — ${String(detail).slice(0, 1500).replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
};
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const jusqua = async (fn, ms = 15_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin;) { const v = await fn().catch(() => null); if (v) return v; await attendre(200); }
  return null;
};

const decor = readFileSync(join(ICI, '..', 'support', 'page.html'), 'utf8')
  .replace(/<script src="\.\/adblock\.test\.js"><\/script>[\s\S]*?<\/body>/, '</body>');
const html = (body) => ({ status: 200, contentType: 'text/html; charset=utf-8', body });

const navigateur = await puppeteer.launch({ browser: 'firefox', executablePath: BINAIRE, headless: true });
try {
  const version = await navigateur.version();
  console.log(`\n${version} — ${manifeste.version}`);
  ok(`le Firefox d'essai atteint le plancher du manifeste (${manifeste.browser_specific_settings.gecko.strict_min_version})`,
     Number(/(\d+)\./.exec(version)?.[1]) >= Number.parseInt(manifeste.browser_specific_settings.gecko.strict_min_version, 10), version);
  const { id } = await navigateur.installExtension(PAQUET);
  ok('Firefox accepte le paquet et le monte', id === manifeste.browser_specific_settings.gecko.id, String(id));

  const page = await navigateur.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'moz-extension:' || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue();
    if (u.host === 'www.twitch.tv') return r.respond(html(decor));
    if (u.host === 'player.twitch.tv') return r.respond(html('<!doctype html><html><body style="background:#000"></body></html>'));
    return r.abort();
  });
  await page.goto('https://www.twitch.tv/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('tse:indice', 'vu'); localStorage.setItem('tse:roue', 'vu');
    const t = new Date(Date.now() - 3600e3).toISOString();
    window.__fx = { orvik: { id: 'o', createdAt: t, viewers: 900, game: 'Just Chatting', tags: ['Français'] },
                    tessaly: { id: 't', createdAt: t, viewers: 500, game: 'Minecraft', tags: ['English'] } };
    window.__addCard('orvik', 'Just Chatting', '900');
    window.__addCard('tessaly', 'Minecraft', '500');
  });

  // Le voile levé, aussi : tant qu'il est là, la barre se cache et ne prend pas les clics.
  const etat = () => page.evaluate(() => ({ voile: document.body.classList.contains('tse-loading'), boot: document.documentElement.getAttribute('data-tse-boot'),
    durees: [...document.querySelectorAll('.tse-uptime')].filter((e) => e.textContent).length, tse: typeof window.tse }));
  await jusqua(async () => { const e = await etat(); return e.boot === 'pret' && e.durees === 2 && !e.voile; });
  const e = await etat();
  ok('les content scripts démarrent dans le monde de la page, et chaque carte a sa durée',
     e.boot === 'pret' && e.durees === 2 && e.tse === 'object' && !e.voile, JSON.stringify(e));

  /* LES FILTRES, comme Firefox les montre (4.33.0.15) : son <select> n'a pas
     base-select, et la liste avec les drapeaux est la nôtre. */
  const filtres = await jusqua(() => page.evaluate(() => {
    const s = document.querySelector('#tse-lang-dd select'), l = document.querySelector('#tse-lang-dd .tse-dd-liste');
    if (!s || s.options.length < 3) return null;
    return { mode: document.getElementById('tse-filter').dataset.tseSelect, liste: !!l, options: [...s.options].map((o) => o.text) };
  }));
  await page.click('#tse-lang-dd select');
  const drapeaux = await jusqua(() => page.evaluate(() => {
    const l = document.querySelector('#tse-lang-dd .tse-dd-liste');
    // Ligne par ligne : le drapeau de l'anglais est fait de deux dessins.
    return l?.matches(':popover-open') ? [...l.querySelectorAll('.tse-dd-opt')].filter((o) => o.querySelector('.tse-flag svg')).length : null;
  }), 5_000);
  ok('le filtre par langue ouvre sa liste, un drapeau par ligne', filtres?.mode === 'natif' && drapeaux === 3, JSON.stringify({ filtres, drapeaux }));
  await page.keyboard.press('Escape');

  /* DANS LES IFRAMES : l'anti-pub et les ponts, jamais le module principal. */
  await page.evaluate(() => { const f = document.createElement('iframe'); f.src = 'https://player.twitch.tv/?channel=orvik&parent=www.twitch.tv'; document.body.appendChild(f); });
  const lecteur = await jusqua(async () => page.frames().find((f) => f.url().startsWith('https://player.twitch.tv/')));
  const dans = lecteur ? await jusqua(() => lecteur.evaluate(() => ({ antipub: typeof TSE_ADBLOCK_ENABLED, ponts: typeof TSE_PREVIEW_PARENTS, tse: typeof window.tse }))) : null;
  ok('dans un lecteur : l\'anti-pub et les ponts, jamais le module principal',
     dans?.antipub === 'boolean' && dans.ponts === 'object' && dans.tse === 'undefined', JSON.stringify(dans));

  /* LE PANNEAU, dans son vrai cadre moz-extension://. WebDriver BiDi ne dit
     rien d'un cadre d'extension — ni son adresse, ni son contenu — : on le
     juge du dehors, comme on s'en sert. On clique tout le long de son rail, et
     chaque section demande ses données à la page, de son origine à lui. */
  await page.evaluate(() => {
    window.__panneau = [];
    addEventListener('message', (ev) => { if (ev.data?.tse === 'tse-incruste-req') window.__panneau.push({ origine: ev.origin, section: ev.data.section || null }); });
    document.getElementById('tse-roue').click();
  });
  const cadre = await jusqua(() => page.evaluate(() => {
    const f = document.querySelector('#tse-incruste[open] .tse-incruste-frame'), r = f?.getBoundingClientRect();
    return r?.height > 0 ? { adresse: f.src, x: r.x, y: r.y, bas: r.bottom } : null;
  }));
  ok('la roue ouvre le panneau, dans un cadre moz-extension://',
     /^moz-extension:\/\/[0-9a-f-]{36}\/panneau\.html$/.test(cadre?.adresse || ''), JSON.stringify(cadre));
  const sections = ['options', 'semaine', 'scores', 'roster'];
  const demandes = cadre ? await jusqua(async () => {
    for (let y = cadre.y + 100; y < Math.min(cadre.y + 540, cadre.bas); y += 20) { await page.mouse.click(cadre.x + 90, y); await attendre(60); }
    const d = await page.evaluate(() => window.__panneau);
    return sections.every((n) => d.some((x) => x.section === n)) ? d : null;
  }, 20_000) : null;
  ok('…son rail se parcourt à la souris, et chaque section demande ses données à la page, de sa propre origine',
     !!demandes && demandes.every((d) => d.origine === cadre.adresse.replace('/panneau.html', '')),
     JSON.stringify(demandes ?? await page.evaluate(() => window.__panneau)));

  ok('aucune erreur de page', erreurs.length === 0, erreurs.slice(0, 5).join(' | '));
} finally { await navigateur.close(); }

/* ═════════ LES ARCHIVES ═════════════════════════════════════════════════ */
const T = JSON.parse(readFileSync(join(ICI, '..', '..', 'archives', 'src', 'langues', 'fr.json'), 'utf8'));
/** Les réponses du faux YouTube, écrites pour Playwright, rendues à une page de puppeteer. */
const servir = async (page) => {
  const routes = [];
  const motif = (m) => (m instanceof RegExp ? m : new RegExp(`^${m.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('**', '.*')}$`));
  const ctx = { route: (m, faire) => { routes.unshift([motif(m), faire]); } };
  ctx.route('https://www.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: decor.replace('</body>', '<main></main></body>') }));
  ctx.route('https://static-cdn.jtvnw.net/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' }));
  const demandes = await brancherYoutube(ctx);
  const LIBRE = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
  await page.setRequestInterception(true);
  page.on('request', async (r) => {
    try {
      const u = r.url();
      if (!/^https?:/.test(u)) return await r.continue();
      if (r.method() === 'OPTIONS') return await r.respond({ status: 204, headers: LIBRE });
      const trouvee = routes.find(([m]) => m.test(u));
      if (!trouvee) return await r.abort();
      const corps = r.hasPostData() ? await r.fetchPostData() : null;
      await trouvee[1]({
        request: () => ({ url: () => u, headers: () => r.headers(), postData: () => corps, postDataJSON: () => JSON.parse(corps) }),
        fulfill: ({ status = 200, contentType, headers = {}, body }) => r.respond({ status, contentType, headers: { ...LIBRE, ...headers }, body }),
        abort: () => r.abort(),
      });
    } catch (e) { erreurs.push(`${r.method()} ${r.url().slice(0, 120)} : ${e.message}`); }
  });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && /^moz-extension:/.test(m.location()?.url ?? '')) erreurs.push(`${m.type()} ${m.text()}`); });
  return { demandes, erreurs };
};
const archives = async (accord) => {
  const copie = mkdtempSync(join(tmpdir(), 'tse-firefox-'));
  cpSync(PAQUET, copie, { recursive: true });
  if (accord) {
    const m = JSON.parse(readFileSync(join(copie, 'manifest.json'), 'utf8'));
    m.permissions = m.optional_permissions; m.host_permissions = m.optional_host_permissions;
    delete m.optional_permissions; delete m.optional_host_permissions;
    // Les données que l'accès déclare se demandent avec lui : accordées aussi.
    const donnees = m.browser_specific_settings.gecko.data_collection_permissions;
    if (donnees) { donnees.required = donnees.optional; delete donnees.optional; }
    writeFileSync(join(copie, 'manifest.json'), JSON.stringify(m, null, 2));
  }
  const nav = await puppeteer.launch({ browser: 'firefox', executablePath: BINAIRE, headless: true });
  await nav.installExtension(copie);
  const page = await nav.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const servie = await servir(page);
  await page.evaluateOnNewDocument(() => {
    if (location.hostname !== 'www.twitch.tv' || top !== window) return;
    if (!localStorage.getItem('banc')) {
      const t = Date.now();
      for (const [k, v] of Object.entries({ banc: '1', 'tse:indice': 'vu', 'tse:roue': 'vu',
        'tse:roster': JSON.stringify({ korbek: t, nyxolia: t - 1, petitorage: t - 2, selmie: t - 3, lunafjord: t - 4 }) })) localStorage.setItem(k, v);
    }
    addEventListener('DOMContentLoaded', () => {
      window.__fx = { korbek: { id: 'k', createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] } };
      window.__addCard('korbek', 'G', '900');
    });
  });
  const quand = (fn, arg, ms = 30_000) => jusqua(() => page.evaluate(fn, arg), ms);
  return { page, quand, ...servie, fin: async () => { await nav.close(); rmSync(copie, { recursive: true, force: true }); } };
};
const aller = (page, adresse) => page.goto(`https://www.twitch.tv/${adresse}`, { waitUntil: 'domcontentloaded' });

const sans = await archives(false);
try {
  await aller(sans.page, '');
  const dit = await sans.quand(() => document.querySelector('#tse-bulle-archives')?.innerText);
  await attendre(1_500);
  ok('les archives, sans l\'accès : la bulle le propose, et rien n\'est parti vers YouTube ni pour elles',
     !!dit?.includes(T.bulleTexte) && dit.includes(T.autoriser) && sans.demandes.youtube.length + sans.demandes.twitch.length === 0
     && await sans.page.evaluate(() => !document.querySelector('#tse-archives-barre')), JSON.stringify({ dit, d: sans.demandes, e: sans.erreurs }));
  ok('…sans une erreur', sans.erreurs.length === 0, sans.erreurs.slice(0, 5).join(' | '));
} finally { await sans.fin(); }

const avec = await archives(true);
try {
  const { page, quand } = avec;
  await aller(page, '');
  const cartes = () => page.evaluate(() => [...document.querySelectorAll('.ta-bl-carte')].map((x) => x.title.split('\n')[0].split(' · ')[1]));
  await quand((n) => document.querySelectorAll('.ta-bl-carte').length === n, DERNIERES.length);
  const barre = await cartes();
  ok('l\'accès donné : la barre montre les dernières archives des chaînes suivies, la plus récente d\'abord',
     JSON.stringify(barre) === JSON.stringify(DERNIERES), JSON.stringify({ barre, d: avec.demandes, e: avec.erreurs.slice(0, 5) }));

  await aller(page, 'directory?tse=archives&onglet=videos');
  const grille = (n) => quand((n) => { const c = [...document.querySelectorAll('#tse-archives .ta-grille .ta-carte:not(.ta-fantome) h4')].map((x) => x.textContent); return c.length === n && c; }, n);
  const videos = await grille(DERNIERES.length);
  await aller(page, 'directory?tse=archives&onglet=playlists');
  const listes = await grille(5);
  ok('…la page « Archives » : les dernières vidéos, puis les playlists',
     videos?.[0] === DERNIERES[0] && JSON.stringify([...(listes || [])].sort()) === JSON.stringify(['Granite Siege', 'Hollow Drift — l’intégrale', T.toutesVideos, T.toutesVideos, 'VOD Twitch'].sort()),
     JSON.stringify({ videos, listes }));

  await aller(page, 'directory?tse=archives&chaine=korbek&liste=PLkorbek00000001&video=korbekVid02');
  const lecteurYt = await jusqua(async () => page.frames().find((f) => /\/embed\/korbekVid02/.test(f.url())));
  const joue = lecteurYt && await jusqua(() => lecteurYt.evaluate(() => { const v = document.querySelector('video'); return v?.currentTime > 1 && { plein: document.fullscreenEnabled }; }));
  ok('…une archive se lit, et le lecteur a le droit au plein écran', joue?.plein === true, JSON.stringify({ lecteur: lecteurYt?.url(), joue }));

  await quand(() => !!document.querySelector('.ta-rep input[type=search]'));
  await page.evaluate((mot) => [...document.querySelectorAll('.ta-rep-onglets *')].find((x) => x.textContent.trim() === mot && !x.children.length)?.click(), T.scopePlaylist);
  await page.click('.ta-rep input[type=search]');
  await page.keyboard.type('marteau de granite');
  const passages = await quand(() => { const t = [...document.querySelectorAll('.ta-rep .ta-passage time')].map((x) => x.textContent); return t.length === 2 && t.sort(); });
  ok('…et Repère trouve ce qui s\'y dit, dans toute la playlist', JSON.stringify(passages) === JSON.stringify(['1:15', '2:21']), JSON.stringify(passages));
  ok('…le tout sans une erreur', avec.erreurs.length === 0, avec.erreurs.slice(0, 8).join(' | '));
} finally { await avec.fin(); rmSync(PAQUET, { recursive: true, force: true }); }
console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'l\'extension installée dans Firefox : OK'}\n`);
process.exit(echecs ? 1 : 0);
