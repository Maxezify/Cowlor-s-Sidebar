/* Un vrai Chromium, le vrai réseau, et l'extension telle qu'elle part (dist/paquet).
   Personne n'y est connecté. L'accès à YouTube y est donné d'avance : la question
   du navigateur ne se presse pas d'ici. */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { RACINE } from '../support/banc.mjs';

export const PAQUET = join(RACINE, 'dist', 'paquet');

/** `suivies` : les chaînes que l'extension croit suivies, la première vue en dernier. */
export async function ouvrir({ suivies = [], voir = false, captures } = {}) {
  if (!existsSync(join(PAQUET, 'manifest.json'))) throw new Error('dist/paquet est absent : npm run addon.');
  const dossier = mkdtempSync(join(tmpdir(), 'tse-live-')), ext = join(dossier, 'extension');
  cpSync(PAQUET, ext, { recursive: true });
  const m = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
  // Le paquet Firefox, ramené à la forme que Chromium lit : le code est le même.
  if (m.background?.scripts) m.background = { service_worker: m.background.scripts[0] };
  delete m.browser_specific_settings;
  m.permissions = m.optional_permissions;
  m.host_permissions = m.optional_host_permissions;
  delete m.optional_permissions;
  delete m.optional_host_permissions;
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(m, null, 2));

  const ctx = await chromium.launchPersistentContext(join(dossier, 'profil'), {
    ...(process.env.TSE_CHROMIUM ? { executablePath: process.env.TSE_CHROMIUM } : { channel: 'chromium' }),
    headless: !voir, viewport: { width: 1440, height: 900 }, locale: 'fr-FR', env: { ...process.env, LANGUAGE: 'fr' },
    args: ['--lang=fr', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  await ctx.addInitScript((noms) => {
    if (location.hostname !== 'www.twitch.tv' || top !== window || localStorage.getItem('tse:indice')) return;
    localStorage.setItem('tse:indice', 'vu');
    localStorage.setItem('tse:roue', 'vu');
    localStorage.setItem('tse:roster', JSON.stringify(Object.fromEntries(noms.map((l, i) => [l, Date.now() - i * 1000]))));
  }, suivies);

  /** Les erreurs de NOS fichiers : Twitch en a bien assez des siennes. */
  const erreurs = [];
  const aNous = (t) => /chrome-extension:|\/(?:content|adblock|bridge|cadres|archives(?:-cadre)?)\.js/.test(t);
  /** Ce qui est parti vers YouTube. */
  const youtube = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => { if (aNous(e.stack ?? '')) erreurs.push(e.stack.slice(0, 400)); }));
  ctx.on('request', (r) => { if (/^https:\/\/(?:www\.)?youtube\.com\//.test(r.url())) youtube.push(r.url()); });
  if (captures) mkdirSync(captures, { recursive: true });
  return {
    ctx, erreurs, youtube,
    /** Une image de la page, si on en a demandé : elle peut montrer de vrais noms, et ne va jamais dans le dépôt. */
    photo: (page, nom) => (captures ? page.screenshot({ path: join(captures, `${nom}.png`) }) : undefined),
    fermer: async () => { await ctx.close(); rmSync(dossier, { recursive: true, force: true }); },
  };
}

/** Attendre que `f` rende quelque chose dans la page. Rien au bout du temps : `null`, à celui qui appelle de le dire. */
export const quand = (page, f, arg, ms = 25_000) => page.waitForFunction(f, arg, { timeout: ms }).then((h) => h.jsonValue(), () => null);
