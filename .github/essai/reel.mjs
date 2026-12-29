// Provisoire : ce que BiDi voit du panneau dans le vrai Firefox.
import puppeteer from 'puppeteer-core';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)), PAQUET = mkdtempSync(join(tmpdir(), 'x-'));
cpSync(process.argv[2], PAQUET, { recursive: true });
const m = JSON.parse(readFileSync(join(PAQUET, 'manifest.json'), 'utf8'));
if (!m.browser_specific_settings) { m.background = { scripts: [m.background.service_worker] }; delete m.minimum_chrome_version;
  m.browser_specific_settings = { gecko: { id: 'essai@cowlors-sidebar.invalid', strict_min_version: '150.0' } }; writeFileSync(join(PAQUET, 'manifest.json'), JSON.stringify(m)); }
const decor = readFileSync(join(ICI, '..', '..', 'tests', 'page.html'), 'utf8').replace(/<script src="\.\/adblock\.test\.js"><\/script>[\s\S]*?<\/body>/, '</body>');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [nom, args, intercepte] of [['défaut', [], true], ['accès système', ['--remote-allow-system-access'], true]]) {
  console.log(`\n### ${nom}`);
  const b = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.TSE_FIREFOX_REEL || '/usr/bin/firefox', headless: true, args });
  try {
    await b.installExtension(PAQUET);
    const p = await b.newPage(); await p.setViewport({ width: 1400, height: 900 });
    p.on('console', (c) => console.log('console', c.text().slice(0, 300)));
    p.on('pageerror', (e) => console.log('erreur', e.message));
    p.on('frameattached', (f) => console.log('cadre attaché', f.url())); p.on('framenavigated', (f) => console.log('cadre navigué', f.url()));
    await p.setRequestInterception(true);
    p.on('request', (r) => { const u = new URL(r.url()); if (u.protocol === 'moz-extension:') console.log('demande', r.url());
      if (['moz-extension:', 'data:', 'blob:'].includes(u.protocol)) return r.continue();
      if (u.host === 'www.twitch.tv') return r.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: decor }); return r.abort(); });
    await p.goto('https://www.twitch.tv/', { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => { localStorage.setItem('tse:indice', 'vu'); localStorage.setItem('tse:roue', 'vu'); window.__m = [];
      addEventListener('message', (e) => window.__m.push([e.origin, JSON.stringify(e.data).slice(0, 160)]));
      window.__fx = { orvik: { id: 'o', createdAt: new Date(Date.now() - 3600e3).toISOString(), viewers: 900, game: 'G', tags: [] } }; window.__addCard('orvik', 'G', '900'); });
    await pause(5000);
    await p.evaluate(() => document.getElementById('tse-roue').click());
    await pause(4000);
    console.log('page', JSON.stringify(await p.evaluate(() => ({ incruste: document.getElementById('tse-incruste')?.outerHTML.slice(0, 600) ?? null, iframes: [...document.querySelectorAll('iframe')].map((f) => [f.src, f.getBoundingClientRect().toJSON()]), m: window.__m }))));
    console.log('cadres', JSON.stringify(p.frames().map((f) => f.url())));
    const r = await p.evaluate(() => { const f = document.querySelector('.tse-incruste-frame'); return f ? f.getBoundingClientRect().toJSON() : null; });
    if (r) {
      const avant = await p.evaluate(() => window.__m.length);
      for (const dy of [120, 160, 200, 240]) { await p.mouse.click(r.x + 60, r.y + dy); await pause(500); }
      console.log('après des clics dans le cadre', JSON.stringify(await p.evaluate((n) => window.__m.slice(n), avant)));
      writeFileSync(`capture-${args.length}.png`, await p.screenshot());
    }
  } catch (e) { console.log('échec', e.message); } finally { await b.close(); }
}
