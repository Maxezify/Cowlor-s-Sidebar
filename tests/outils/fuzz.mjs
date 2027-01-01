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
// UN ESSAI QUI N'ABÎME RIEN NE COMPTE PAS (4.33.0.31). Six des seize scénarios de
// la sélection passaient pour verts sans avoir reçu une seule réponse abîmée : le
// 211 monte l'extension dans un navigateur à lui, le 96 et le 120 ne parlent pas
// à Twitch, le 224 ouvrait ses onglets hors de portée, le 160 et le 207
// habillaient le réseau d'une façon qui le faisait tomber. Chaque essai dit
// désormais quelles réponses il a abîmées, et un essai qui n'en a aucune est rouge.
//
// ET CHAQUE QUESTION A LE SIEN (4.33.0.31). Au hasard, une question posée en bout
// de course — les clips d'un direct sans archive — n'arrive presque jamais : ce
// qui la précède est déjà abîmé. Après la sélection, un essai VISÉ par question
// que content.js pose à Twitch : sa réponse est abîmée chaque fois, toutes les
// autres arrivent entières. Une question neuve sans essai est rouge.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUTILS, RACINE, TESTS, scenarios } from '../support/banc.mjs';
import { MOTEUR } from '../support/navigateur.mjs';

const DUREES = join(OUTILS, 'suivi', 'durees.json');

/* Joué dans la page, avant tout le reste : `fetch` rend la réponse du banc,
   dont le JSON a perdu un à quatre morceaux. */
const DEFORMER = ([graine, visee]) => {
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
  const questions = (corps) => { try { return [].concat(JSON.parse(corps)).map((o) => o?.operationName || ''); } catch { return []; } };
  /** Les questions dont la réponse a changé : Twitch répond dans l'ordre où on les a posées. */
  const touchees = (noms, avant, apres) => (Array.isArray(avant) && avant.length === noms.length
    ? noms.filter((n, i) => n && JSON.stringify(avant[i]) !== JSON.stringify(apres?.[i])) : noms.filter(Boolean));
  /* UN SEUL ÉTAGE ABÎME : LE PLUS HAUT. Un scénario qui habille le réseau du banc
     lit `window.fetch`, puis le remplace par une fonction qui l'appelle. Il doit
     recevoir ce qu'il a lu, et non ce qu'il vient de poser : il s'appelait alors
     lui-même sans fin, et l'extension ne voyait que des pannes (160, 207). */
  let vrai, servi;
  const poser = (f) => {
    vrai = f;
    servi = async function (...a) {
      const r = await f.apply(this, a);
      // Un fichier du paquet n'est pas une réponse de Twitch : il arrive entier.
      if (f !== vrai || !r || typeof r.json !== 'function' || !/gql\.twitch\.tv/.test(String(a[0]?.url || a[0]))) return r;
      const noms = questions(a[1]?.body);
      if (visee ? !noms.includes(visee) : alea() < 0.35) return r;
      const json = r.json.bind(r);
      return new Proxy(r, { get: (c, k) => (k === 'json' ? async () => {
        const avant = await json();
        const apres = visee && Array.isArray(avant) ? avant.map((x, i) => (noms[i] === visee ? deformer(structuredClone(x)) : x))
          : deformer(structuredClone(avant));
        window.__tseAbimee?.(touchees(noms, avant, apres));
        return apres;
      } : typeof c[k] === 'function' ? c[k].bind(c) : c[k]) });
    };
  };
  poser(window.fetch);
  // Le banc pose son propre fetch plus tard : il passe derrière celui-ci.
  Object.defineProperty(window, 'fetch', { configurable: true, get: () => servi, set: poser });
};

/* Branché par run.mjs quand TSE_FUZZ est posé : une graine, et la question visée s'il y en a une (« 3:TseClips »). */
export async function poserFuzz(browser, noter, scenario, reglage) {
  const [graine, visee = ''] = reglage.split(':');
  const C = Object.getPrototypeOf(browser), nouveau = C.newContext;
  const vues = new Set();
  let k = 0;
  // Par le contexte : browser.newPage en ouvre un, et un scénario à plusieurs onglets l'ouvre lui-même (224).
  C.newContext = async function (...a) {
    const ctx = await nouveau.apply(this, a), page = ctx.newPage.bind(ctx);
    ctx.newPage = async () => {
      const p = await page();
      await p.exposeFunction('__tseAbimee', (questions) => {
        const neuves = questions.filter((q) => !vues.has(q));
        for (const q of neuves) vues.add(q);
        if (neuves.length) noter({ type: 'fuzz-abimee', questions: neuves });
      });
      await p.addInitScript(DEFORMER, [Number(graine) * 1000 + (++k), visee]);
      p.on('pageerror', (e) => noter({ type: 'fuzz', scenario: scenario(), message: e.message,
                                       pile: String(e.stack || '').split('\n').slice(1, 5).map((l) => l.trim()).join(' < ') }));
      return p;
    };
    return ctx;
  };
}

/* ── En ligne de commande ────────────────────────────────────────────────── */
// Les scénarios où l'extension lit le plus de réponses : suivies, Top, co-streams, agenda, accueil, absence.
const SELECTION = '1,13,27,35,62,87,160,194,203,207,217,218,224,227,232,233,239';
// Un scénario qui pose chaque question, le plus court qu'on ait trouvé.
const VISES = {
  TseChannels: '1', TseVodRecent: '27', TsePreview: '62', TseVodChapters: '62', TseClips: '87', TseGuestStar: '13', TseVisages: '194',
  TseCategories: '35', TseCategoryTop: '35', TseTagCount: '35', TseCatLangCount: '203', TseTagTop: '232', TseLangCheck: '233',
  TseAccueilDebut: '227', TseAccueilAcces: '218', TseAbsenceClips: '224', TseAbsenceVignette: '224',
  TseAgendaChaines: '227', TseAgendaProgramme: '227', TseAgendaDiffusions: '227', TseAgendaAcces: '207',
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 ? args.splice(i, 2)[1] : defaut; };
  const choisis = opt('--seuls', null);
  const graines = opt('--graines', '1,2').split(',').map(Number), seuls = (choisis || SELECTION).split(',');
  const ouvriers = Number(opt('--ouvriers', String(availableParallelism()))), max = Number(opt('--max', '60')) * 1000;
  const connus = await scenarios(MOTEUR);
  const journaux = mkdtempSync(join(tmpdir(), 'tse-abime-'));
  const inconnus = seuls.filter((n) => !connus.has(n));
  if (args.length || inconnus.length || graines.some((g) => !Number.isInteger(g))) { console.error(`arguments : ${[...args, ...inconnus].join(' ')}`); process.exit(2); }
  // Les essais visés vont avec la sélection ; des scénarios choisis à la main se jouent sans eux.
  const visees = choisis ? [] : [...new Set([...readFileSync(join(RACINE, 'content.js'), 'utf8').matchAll(/operationName: *'(\w+)'/g)].map((m) => m[1]))];
  const sansEssai = visees.filter((q) => !connus.has(VISES[q])), disparues = choisis ? [] : Object.keys(VISES).filter((q) => !visees.includes(q));
  const durees = JSON.parse(readFileSync(DUREES, 'utf8'))[MOTEUR] || {};
  // Les plus longs d'abord : aucun ne reste seul à la fin.
  const file = [...graines.flatMap((g) => seuls.map((n) => [n, String(g)])), ...visees.filter((q) => connus.has(VISES[q])).map((q) => [VISES[q], `1:${q}`])]
    .sort((a, b) => (durees[b[0]] || 0) - (durees[a[0]] || 0));
  const total = file.length, defauts = new Map();
  const duBanc = (l) => !!l.pile && l.pile.split(' < ').every((ligne) => /\(eval at (evaluate|predicate)\b|\(debugger eval code/.test(ligne));
  let abimees = 0, banc = 0;
  const muets = [];
  await Promise.all(Array.from({ length: ouvriers }, async () => {
    for (let essai; (essai = file.shift());) {
      const [n, g] = essai, journal = join(journaux, `${n}-${g.replace(':', '-')}.jsonl`), visee = g.split(':')[1];
      await new Promise((fini) => {
        const p = spawn(process.execPath, [join(TESTS, 'run.mjs'), n], { cwd: RACINE, stdio: 'ignore', env: { ...process.env, TSE_FUZZ: g, TSE_SUIVI: journal } });
        const minuteur = setTimeout(() => p.kill('SIGKILL'), max);
        p.on('close', () => { clearTimeout(minuteur); fini(); });
      });
      const lignes = existsSync(journal) ? readFileSync(journal, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
      const posees = lignes.filter((l) => l.type === 'fuzz-abimee').flatMap((l) => l.questions);
      if (visee ? posees.includes(visee) : posees.length) abimees++; else muets.push(`${n} (graine ${g})`);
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
  if (sansEssai.length) console.log(`✗ posées à Twitch par content.js, sans essai visé (cf. VISES) : ${sansEssai.join(', ')}`);
  if (disparues.length) console.log(`✗ plus posées par content.js, à retirer de VISES : ${disparues.join(', ')}`);
  console.log(`${MOTEUR} — ${abimees}/${total} essais sur des réponses abîmées, ${defauts.size} exception(s) distincte(s)${visees.length ? `, ${visees.length} questions visées` : ''}${banc ? ` ; ${banc} du banc lui-même, à part` : ''}`);
  process.exit(defauts.size || abimees < total || sansEssai.length || disparues.length ? 1 : 0);
}
