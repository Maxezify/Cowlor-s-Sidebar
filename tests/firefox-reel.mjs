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
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ICI = dirname(fileURLToPath(import.meta.url));
const LIVRE = join(ICI, '..', 'dist', 'paquet');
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
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Vrai Firefox::${quoi} — ${String(detail).slice(0, 1500).replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
};
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const jusqua = async (fn, ms = 15_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin;) { const v = await fn().catch(() => null); if (v) return v; await attendre(200); }
  return null;
};

const decor = readFileSync(join(ICI, 'page.html'), 'utf8')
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

  /* LE PANNEAU, dans son vrai cadre moz-extension:// : il demande une section à
     la page, de son origine, et la page la lui sert. */
  await page.evaluate(() => {
    window.__panneau = [];
    addEventListener('message', (ev) => { if (ev.data?.tse === 'tse-incruste-req') window.__panneau.push({ origine: ev.origin, section: ev.data.section || null }); });
    document.getElementById('tse-roue').click();
  });
  const cadre = await jusqua(async () => page.frames().find((f) => f.url().startsWith('moz-extension://')));
  const rail = cadre ? await jusqua(() => cadre.evaluate(() => {
    const n = document.querySelectorAll('.rail-item').length, g = document.querySelectorAll('.guide-chapitre').length;
    return n && g ? { sections: n, chapitres: g, langue: document.documentElement.lang } : null;
  })) : null;
  ok('la roue ouvre le panneau dans un cadre moz-extension:// : ses sections, et le guide en vingt et un chapitres',
     rail?.sections > 10 && rail.chapitres === 21, JSON.stringify({ cadre: cadre?.url() || null, rail }));
  if (cadre) await cadre.evaluate(() => document.querySelector('.rail-item[data-id="scores"]').click()).catch(() => {});
  const demandes = await jusqua(() => page.evaluate(() => (window.__panneau.some((d) => d.section === 'scores') ? window.__panneau : null)), 8_000);
  ok('…et demande ses données à la page, de sa propre origine',
     !!demandes?.length && demandes.every((d) => /^moz-extension:\/\/[0-9a-f-]{36}$/.test(d.origine)), JSON.stringify(demandes));

  ok('aucune erreur de page', erreurs.length === 0, erreurs.slice(0, 5).join(' | '));
} finally { await navigateur.close(); rmSync(PAQUET, { recursive: true, force: true }); }
console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'vrai Firefox OK'}\n`);
process.exit(echecs ? 1 : 0);
