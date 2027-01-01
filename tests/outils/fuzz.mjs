// Le banc rejoué sur des réponses de Twitch abîmées au hasard.
//
//   node tests/outils/fuzz.mjs                              la sélection, graines 1 et 2
//   node tests/outils/fuzz.mjs --graines 7,8 --seuls 1,13   d'autres graines, d'autres scénarios
//
//   --ouvriers N    combien d'essais à la fois
//   --max N         secondes par essai ; au-delà, il est interrompu (60)
//
// CE QU'IL CHERCHE. L'API de Twitch n'est pas documentée : rien ne garantit
// qu'un champ garde son type. Les assertions n'ont pas de sens ici — les
// données sont fausses exprès. Une seule question est posée : le code a-t-il
// LEVÉ ? Une exception non rattrapée au milieu d'un lot, c'est tout ce qui
// suivait dans ce lot qui ne se fait pas.
//
// CE QU'IL A TROUVÉ (4.33.0.17) : cinq lectures sans garde, trois dans la
// relecture des chaînes suivies, deux dans celle des co-streams. Un seul champ
// d'un autre type, et le reste du lot n'était ni lu ni répondu.
//
// UNE EXCEPTION DU BANC N'EST PAS UNE EXCEPTION DU CODE. Sur des données fausses,
// l'écran qu'un scénario attend ne vient pas toujours, et c'est alors son propre
// « document.querySelector(…).nextElementSibling » qui lève. Une pile faite des
// seules lignes que Playwright a évaluées ne contient rien de l'extension : elle
// se compte à part, et ne fait pas échouer.
//
// LA GRAINE FAIT L'ESSAI. Les mêmes graines rendent les mêmes déformations,
// dans l'ordre des réponses : un défaut trouvé se retrouve. Une réponse sur
// trois reste intacte — sans quoi l'extension ne dépasserait jamais l'amorce.
//
// UN ESSAI QUI N'ABÎME RIEN NE COMPTE PAS (4.33.0.31). Le 211 était de la
// sélection : il monte l'extension dans un navigateur à lui, où rien n'est
// déformé, et passait pour un essai vert. Chaque essai doit désormais avoir
// rendu au moins une réponse abîmée.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RACINE, TESTS, scenarios } from '../support/banc.mjs';
import { MOTEUR } from '../support/navigateur.mjs';

/* Joué dans la page, avant tout le reste : `fetch` rend la réponse du banc,
   dont le JSON a perdu un à quatre morceaux. */
const DEFORMER = (graine) => {
  let s = graine;
  const alea = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const VALEURS = [null, undefined, 0, -1, 1e15, '', 'x', [], {}, [null], true, 'NaN', '1970-13-45T99:99:99Z', [[]],
                   { edges: null }, { edges: [null] }, { node: null }];
  const deformer = (o) => {
    const lieux = [];
    const voir = (x, d) => { if (!x || typeof x !== 'object' || d > 14) return; for (const k of Object.keys(x)) { lieux.push([x, k]); voir(x[k], d + 1); } };
    voir(o, 0);
    for (let i = 0, n = lieux.length ? 1 + Math.floor(alea() * 4) : 0; i < n; i++) {
      const [x, k] = lieux[Math.floor(alea() * lieux.length)], v = VALEURS[Math.floor(alea() * VALEURS.length)];
      if (v === undefined) delete x[k]; else x[k] = structuredClone(v);
    }
    // Une case ôtée d'une liste y laisse un trou, qu'aucun JSON ne peut porter : relue comme une réponse, elle devient null.
    return JSON.parse(JSON.stringify(o));
  };
  let vrai = window.fetch;
  const abime = async function (...a) {
    const r = await vrai.apply(this, a);
    // Un fichier du paquet n'est pas une réponse de Twitch : il arrive entier.
    if (!r || typeof r.json !== 'function' || !/gql\.twitch\.tv/.test(String(a[0]?.url || a[0])) || alea() < 0.35) return r;
    const json = r.json.bind(r);
    return new Proxy(r, { get: (c, k) => (k === 'json' ? async () => { const d = deformer(structuredClone(await json())); window.__tseAbimee?.(); return d; }
                                                      : typeof c[k] === 'function' ? c[k].bind(c) : c[k]) });
  };
  // Le banc pose son propre fetch plus tard : il passe derrière celui-ci.
  Object.defineProperty(window, 'fetch', { configurable: true, get: () => abime, set: (f) => { vrai = f; } });
};

/* Branché par run.mjs quand TSE_FUZZ est posé. */
export async function poserFuzz(browser, noter, scenario, graine) {
  const C = Object.getPrototypeOf(browser), nouvelle = C.newPage;
  let k = 0, abimee = false;
  C.newPage = async function (...a) {
    const p = await nouvelle.apply(this, a);
    await p.exposeFunction('__tseAbimee', () => { if (!abimee) { abimee = true; noter({ type: 'fuzz-abimee' }); } });
    await p.addInitScript(DEFORMER, graine * 1000 + (++k));
    p.on('pageerror', (e) => noter({ type: 'fuzz', scenario: scenario(), message: e.message,
                                     pile: String(e.stack || '').split('\n').slice(1, 5).map((l) => l.trim()).join(' < ') }));
    return p;
  };
}

/* ── En ligne de commande ────────────────────────────────────────────────── */
// Les scénarios où l'extension lit le plus de réponses : suivies, Top, co-streams, agenda, accueil, absence.
const SELECTION = '1,13,27,35,62,96,120,160,207,217,224,227,232,233,239';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 ? args.splice(i, 2)[1] : defaut; };
  const graines = opt('--graines', '1,2').split(',').map(Number), seuls = opt('--seuls', SELECTION).split(',');
  const ouvriers = Number(opt('--ouvriers', String(availableParallelism()))), max = Number(opt('--max', '60')) * 1000;
  const connus = await scenarios(MOTEUR);
  const journaux = mkdtempSync(join(tmpdir(), 'tse-abime-'));
  const inconnus = seuls.filter((n) => !connus.has(n));
  if (args.length || inconnus.length || graines.some((g) => !Number.isInteger(g))) { console.error(`arguments : ${[...args, ...inconnus].join(' ')}`); process.exit(2); }
  const file = graines.flatMap((g) => seuls.map((n) => [n, g]));
  const total = file.length, defauts = new Map();
  const duBanc = (l) => !!l.pile && l.pile.split(' < ').every((ligne) => /\(eval at (evaluate|predicate)\b|\(debugger eval code/.test(ligne));
  let abimees = 0, banc = 0;
  const muets = [];
  await Promise.all(Array.from({ length: ouvriers }, async () => {
    for (let essai; (essai = file.shift());) {
      const [n, g] = essai, journal = join(journaux, `${n}-${g}.jsonl`);
      await new Promise((fini) => {
        const p = spawn(process.execPath, [join(TESTS, 'run.mjs'), n], { cwd: RACINE, stdio: 'ignore', env: { ...process.env, TSE_FUZZ: String(g), TSE_SUIVI: journal } });
        const minuteur = setTimeout(() => p.kill('SIGKILL'), max);
        p.on('close', () => { clearTimeout(minuteur); fini(); });
      });
      const lignes = existsSync(journal) ? readFileSync(journal, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
      if (lignes.some((l) => l.type === 'fuzz-abimee')) abimees++; else muets.push(`${n} (graine ${g})`);
      for (const l of lignes.filter((x) => x.type === 'fuzz')) {
        if (duBanc(l)) { banc++; continue; }
        const cle = `${l.message}\n    ${l.pile.replaceAll(/file:\S*\//g, '')}`;
        const d = defauts.get(cle) || { n: 0, ou: new Set() };
        d.n++; d.ou.add(`${n} (graine ${g})`); defauts.set(cle, d);
      }
    }
  }));
  rmSync(journaux, { recursive: true, force: true });
  for (const [quoi, d] of [...defauts].sort((a, b) => b[1].n - a[1].n)) {
    console.log(`✗ ${quoi}\n    ${d.n} fois — scénarios ${[...d.ou].slice(0, 6).join(', ')}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Réponse abîmée::${quoi.replaceAll('%', '%25').replaceAll('\n', '%0A')}`);
  }
  // Un essai qui n'a reçu aucune réponse abîmée n'a rien éprouvé : il ne passe pas pour vert.
  if (muets.length) console.log(`✗ sans une seule réponse abîmée : ${muets.join(', ')}`);
  console.log(`${MOTEUR} — ${abimees}/${total} essais sur des réponses abîmées, ${defauts.size} exception(s) distincte(s)${banc ? ` ; ${banc} du banc lui-même, à part` : ''}`);
  process.exit(defauts.size || abimees < total ? 1 : 0);
}
