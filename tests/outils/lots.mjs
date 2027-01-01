// Le banc en parallèle : un processus par scénario, une file d'attente.
//
//   node tests/outils/lots.mjs                      tout le banc, un ouvrier par cœur
//   node tests/outils/lots.mjs --seuls 96,224       quelques scénarios
//   node tests/outils/lots.mjs --lot 3/4            les scénarios communs, troisième lot sur quatre (GitHub Actions)
//   node tests/outils/lots.mjs --propres            ceux qui sont propres à ce navigateur
//   node tests/outils/lots.mjs bilan DOSSIER        additionne les lots, et juge le tout
//
//   Le navigateur est celui de TSE_MOTEUR (chromium par défaut) : il choisit les
//   scénarios, leurs durées, et la taille que les README annoncent.
//
//   --ouvriers N    combien de scénarios à la fois
//   --sortie FICHIER.json    où écrire les résultats
//   --budget MIN    au-delà, un échec n'est plus rejoué : il reste rouge (défaut : 60)
//   --durees        récrit les durées de ce navigateur dans suivi/durees.json, d'après ce passage
//   --axe           relève l'accessibilité de chaque écran (cf. axe.mjs)
//
// POURQUOI. `npm test` joue les scénarios l'un après l'autre : plus d'une heure
// et demie, dont l'essentiel à ATTENDRE — onze secondes de calcul sur cent cinq
// mesurées. Chaque scénario se suffit (cf. support/banc.mjs) : il se joue seul,
// par `node tests/run.mjs N`, dans son processus et son navigateur, et rien ne
// passe de l'un à l'autre. `npm test` reste la référence ; ceci joue les mêmes
// assertions.
//
// UN ÉCHEC EST REJOUÉ SEUL, EN DEUX MANCHES GAGNANTES (4.33.0.29). Tombé deux
// fois, il est CONFIRMÉ, et le passage est rouge ; vert deux fois, il est dit
// INSTABLE : nommé, signalé, compté — jamais tu. Un défaut tombe à chaque fois,
// et ne passe pas ; une attente trop courte, une fois sur dix, ne bloque plus
// une release. Un seul rejeu tombé suffisait jusque-là : la 4.33.0.28 n'est pas
// sortie. Ce n'est pas une excuse pour un scénario qui tombe souvent : sa cause
// se cherche (cf. 177, 182, 217, 221).
//
// SAUF UNE ERREUR LEVÉE DANS LA PAGE : confirmée sur-le-champ. Une attente trop
// courte dépend de la machine ; une exception, du code. Celle du classement de
// Top Chaînes (4.33.0.17) ne revenait pas au rejeu, et n'était qu'« instable ».
//
// UN BANC QUI ATTEND LE DIT. Un scénario tombé montre pourquoi sur-le-champ, et
// les résultats s'écrivent à mesure : la première exécution sous Firefox a passé
// une demi-heure à rejouer en silence des scénarios de vingt minutes, et arrêtée,
// n'a rien laissé.
//
// LE COMPTE EST TENU. Un scénario qui disparaîtrait, un processus mort avant son
// bilan ne passent pas pour verts : chacun des scénarios du banc doit rendre un
// verdict, et le total des assertions doit être celui que les README annoncent
// — c'est le scénario 68, qui ne peut se juger qu'une fois tous les autres joués.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { OUTILS, RACINE, TAILLE, TESTS, scenarios, taillesFausses } from '../support/banc.mjs';
import { MOTEUR } from '../support/navigateur.mjs';

const DUREES = join(OUTILS, 'suivi', 'durees.json');
const DELAI_MS = 25 * 60_000;                         // un scénario qui ne rend rien en vingt-cinq minutes est mort

const args = process.argv.slice(2);
const opt = (nom, defaut = null) => { const i = args.indexOf(nom); return i >= 0 ? args.splice(i, 2)[1] : defaut; };
const drapeau = (nom) => { const i = args.indexOf(nom); if (i < 0) return false; args.splice(i, 1); return true; };

const banc = await scenarios(MOTEUR);
const titre = (n) => banc.get(n).titre;
const tous = [...banc.keys()].filter((n) => n !== TAILLE);
const toutesDurees = existsSync(DUREES) ? JSON.parse(readFileSync(DUREES, 'utf8')) : {};
const durees = toutesDurees[MOTEUR] ?? {};
const connues = Object.values(durees).sort((a, b) => a - b);
const mediane = connues[Math.floor(connues.length / 2)] ?? 10;
const duree = (n) => durees[n] ?? mediane;

const annonce = (genre, titre, texte) => {
  if (process.env.GITHUB_ACTIONS) console.log(`::${genre} title=${titre.replace(/[,:\r\n]/g, ' ')}::${texte.replace(/%/g, '%25').replace(/\r?\n/g, '%0A').slice(0, 3000)}`);
};
const resumer = (md) => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n'); };

/* Les journaux des scénarios : un dossier à soi, deux bancs lancés ensemble ne se mélangent pas. */
const JOURNAUX = mkdtempSync(join(tmpdir(), 'tse-lots-'));
process.on('exit', () => rmSync(JOURNAUX, { recursive: true, force: true }));

/* Un scénario, seul, dans son processus. Rend { ms, reussies, echecs, mort }. */
const jouer = (num) => new Promise((fini) => {
  const journal = join(JOURNAUX, `${num}.jsonl`);
  rmSync(journal, { force: true });
  const t0 = Date.now();
  let sortie = '';
  const p = spawn(process.execPath, [join(TESTS, 'run.mjs'), num], { cwd: RACINE, env: { ...process.env, TSE_SUIVI: journal } });
  const garder = (d) => { sortie = (sortie + d).slice(-20_000); };
  p.stdout.on('data', garder); p.stderr.on('data', garder);
  const minuteur = setTimeout(() => { sortie += '\n(délai dépassé)'; p.kill('SIGKILL'); }, DELAI_MS);
  p.on('close', (code) => {
    clearTimeout(minuteur);
    const lignes = existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    const ass = lignes.filter((l) => l.type === 'assertion');
    const bilan = lignes.find((l) => l.type === 'bilan');
    const moteur = lignes.find((l) => l.type === 'moteur');
    const axe = lignes.filter((l) => /^axe/.test(l.type));
    const echecs = ass.filter((l) => !l.ok).map((l) => ({ assertion: l.nom, detail: l.detail }));
    // Une erreur de page se compte sans passer par ok() : le bilan la porte, le journal non.
    const erreurPage = !!bilan && bilan.echoues > echecs.length;
    if (erreurPage) echecs.push({ assertion: `${bilan.echoues - echecs.length} erreur(s) de page`, detail: sortie.split('\n').filter((l) => l.includes('ERREUR PAGE')).slice(0, 5).join('\n') });
    const mort = bilan ? null : `code ${code}\n${sortie.trim().split('\n').slice(-15).join('\n')}`;
    fini({ ms: Date.now() - t0, assertions: ass.length, reussies: ass.length - ass.filter((l) => !l.ok).length, echecs, erreurPage, mort, moteur: moteur && `${moteur.moteur} ${moteur.version}`, ...(axe.length && { axe }) });
  });
});
const tombe = (r) => !!r.mort || r.echecs.length > 0;

/* Les lots : le plus long d'abord, dans le lot le moins chargé. */
const partager = (nums, n) => {
  const lots = Array.from({ length: n }, () => ({ s: 0, nums: [] }));
  for (const x of [...nums].sort((a, b) => duree(b) - duree(a))) {
    const l = lots.reduce((m, y) => (y.s < m.s ? y : m));
    l.nums.push(x); l.s += duree(x);
  }
  return lots.map((l) => l.nums);
};

/* LE RELEVÉ D'ACCESSIBILITÉ, regroupé : une règle, un élément, combien de fois. */
const jugerAxe = (res) => {
  const lignes = Object.values(res).flatMap((r) => r.axe || []);
  const groupes = new Map();
  for (const l of lignes.filter((x) => x.type === 'axe')) {
    const cle = `${l.regle}|${l.quoi}`;
    const g = groupes.get(cle) || { ...l, fois: 0, ou: new Set() };
    g.fois++; g.ou.add(/^\w+/.exec(l.scenario)?.[0]); groupes.set(cle, g);
  }
  const pages = lignes.filter((x) => x.type === 'axe-page').length, muettes = lignes.filter((x) => x.type === 'axe-muet');
  console.log(`\naxe-core — ${pages} écrans relevés, ${muettes.length} muets, ${groupes.size} défaut(s)`);
  resumer(`### ${groupes.size ? '❌' : '✅'} Accessibilité — ${pages} écrans relevés par axe-core, ${groupes.size} défaut(s)\n`);
  for (const g of [...groupes.values()].sort((a, b) => b.fois - a.fois)) {
    const texte = `[${g.gravite}] ${g.regle} — ${g.quoi} (${g.fois} fois, scénarios ${[...g.ou].slice(0, 8).join(' ')})\n    ${g.aide}\n    ${g.html}`;
    console.log(`✗ ${texte}`); annonce('error', `Accessibilité ${g.regle}`, texte); resumer(`- **${g.regle}** (${g.gravite}) \`${g.quoi}\` — ${g.aide} ; scénarios ${[...g.ou].slice(0, 8).join(' ')}`);
  }
  const raisons = Map.groupBy(muettes, (m) => m.raison);
  for (const [r, m] of raisons) console.log(`  muets : ${m.length} — ${r}`);
  return groupes.size === 0;
};

/* LE JUGEMENT. `attendus` : ceux qui devaient rendre un verdict. */
const juger = (res, attendus, { complet }) => {
  const vus = Object.keys(res);
  const manquants = attendus.filter((n) => !vus.includes(n));
  // Tout ce qui n'est ni vert ni instable est rouge : un lot arrêté avant ses rejeux laisse « à rejouer » derrière lui.
  const instables = vus.filter((n) => res[n].statut === 'instable'), confirmes = vus.filter((n) => !['vert', 'instable'].includes(res[n].statut));
  const assertions = vus.reduce((s, n) => s + res[n].assertions, 0);
  // Le banc entier se compte comme les README : avec le 68, qui compte les autres et ne se joue donc pas dans un lot.
  const compte = `${vus.length + (complet ? 1 : 0)} scénarios, ${assertions + (complet ? 1 : 0)} assertions`;
  const fautes = [];
  for (const n of confirmes) {
    const r = res[n];
    const d = r.mort ? `le processus est mort sans bilan — ${r.mort}` : r.echecs.map((e) => `✗ ${e.assertion} ${String(e.detail).slice(0, 600)}`).join('\n');
    fautes.push(`${titre(n)}\n${d}`); annonce('error', `Scénario ${n}`, d);
  }
  if (manquants.length) { fautes.push(`sans verdict : ${manquants.join(', ')}`); annonce('error', 'Scénarios sans verdict', manquants.join(', ')); }
  if (complet && !manquants.length && !vus.some((n) => res[n].mort)) {
    // Ce que le scénario 68 dit de `npm test` : lui, et sa propre assertion, en plus.
    for (const x of taillesFausses(attendus.length + 1, assertions + 1, MOTEUR)) { fautes.push(`68. ${x}`); annonce('error', 'Scénario 68', x); }
  }
  for (const n of instables) annonce('warning', `Scénario ${n} instable`, `tombé, puis vert deux fois rejoué seul${res[n].rejeux > 2 ? ', sur trois' : ''}.\n${res[n].echecs.map((e) => e.assertion).join('\n') || res[n].mort}`);
  const moteurs = [...new Set(vus.map((n) => res[n].moteur).filter(Boolean))].join(', ');
  // Des résultats de l'autre navigateur ne disent rien de celui-ci.
  const etrangers = vus.filter((n) => res[n].moteur && !res[n].moteur.startsWith(`${MOTEUR} `));
  if (etrangers.length) { fautes.push(`joués ailleurs que sous ${MOTEUR} : ${etrangers.join(', ')}`); annonce('error', 'Mauvais navigateur', etrangers.join(', ')); }
  console.log(`\n${'═'.repeat(50)}`);
  for (const f of fautes) console.log(`✗ ${f}\n`);
  if (instables.length) console.log(`⚠ instables — tombés, puis verts deux fois rejoués seuls : ${instables.map((n) => n + (res[n].rejeux > 2 ? ' (sur trois)' : '')).join(', ')}`);
  console.log(`${compte} — ${confirmes.length} confirmé(s), ${instables.length} instable(s), ${manquants.length} sans verdict — ${moteurs}`);
  resumer(`### ${fautes.length ? '❌' : '✅'} ${moteurs || 'banc'} — ${compte}\n`);
  if (fautes.length) resumer(fautes.map((f) => { const [t, ...d] = f.split('\n'); return `- **${t}**\n${d.map((x) => `  \`${x.replace(/`/g, "'").slice(0, 400)}\``).join('  \n')}`; }).join('\n') + '\n');
  if (instables.length) resumer(`⚠️ Instables (tombés, puis verts deux fois rejoués seuls) : ${instables.map((n) => `**${n}** ${titre(n).replace(/^\S+ /, '').slice(0, 80)}`).join(' · ')}\n`);
  return fautes.length === 0;
};

if (args[0] === 'bilan') {
  const dossier = resolve(args[1] || '.');
  const res = {};
  for (const f of readdirSync(dossier, { recursive: true }).filter((x) => /\.json$/.test(x))) Object.assign(res, JSON.parse(readFileSync(join(dossier, f), 'utf8')).scenarios);
  const vert = juger(res, tous, { complet: true });
  process.exit((Object.values(res).some((r) => r.axe) ? jugerAxe(res) : true) && vert ? 0 : 1);
}

const axe = drapeau('--axe');
if (axe) process.env.TSE_AXE = '1';
const lot = opt('--lot'), propres = drapeau('--propres'), seuls = opt('--seuls'), sortie = opt('--sortie'), ecrireDurees = drapeau('--durees');
const ouvriers = Number(opt('--ouvriers', String(availableParallelism()))), budget = Number(opt('--budget', '60')) * 60_000;
if (args.length) { console.error(`argument inconnu : ${args.join(' ')}`); process.exit(2); }
let voulus = tous;
if (seuls) {
  voulus = seuls.split(',').map((x) => x.trim()).filter(Boolean);
  const inconnus = voulus.filter((n) => !tous.includes(n));
  if (inconnus.length) { console.error(`scénarios inconnus : ${inconnus.join(', ')}`); process.exit(2); }
} else if (lot) {
  const [i, n] = lot.split('/').map(Number);
  if (!(i >= 1 && i <= n)) { console.error(`--lot I/N : « ${lot} »`); process.exit(2); }
  voulus = partager(tous.filter((x) => !banc.get(x).moteur), n)[i - 1];
} else if (propres) voulus = tous.filter((x) => banc.get(x).moteur);
const file = [...voulus].sort((a, b) => duree(b) - duree(a));
console.log(`${file.length} scénarios sous ${MOTEUR}, ${ouvriers} à la fois${lot ? ` — communs, lot ${lot}` : propres ? ' — propres à ce navigateur' : ''}`);
const res = {};
const t0 = Date.now();
const ecrire = () => { if (sortie) { mkdirSync(dirname(resolve(sortie)), { recursive: true }); writeFileSync(resolve(sortie), JSON.stringify({ lot, scenarios: res }, null, 1)); } };
const pourquoi = (r) => { for (const l of r.mort ? [r.mort] : r.echecs.map((e) => `${e.assertion} ${String(e.detail).slice(0, 700)}`)) console.log(`      ✗ ${l.replace(/\n/g, '\n        ')}`); };
let faits = 0;
await Promise.all(Array.from({ length: ouvriers }, async () => {
  for (let n; (n = file.shift()) !== undefined;) {
    const r = await jouer(n);
    res[n] = { titre: titre(n), ...r, statut: tombe(r) ? 'à rejouer' : 'vert' };
    console.log(`${tombe(r) ? '✗' : '✓'} ${String(++faits).padStart(3)}/${voulus.length} ${titre(n).slice(0, 84)} (${r.reussies}${r.echecs.length ? `, ${r.echecs.length} ✗` : ''}, ${Math.round(r.ms / 1000)} s)`);
    if (tombe(r)) pourquoi(r);
    ecrire();
  }
}));
/* Les rejeux, un à la fois : c'est la machine tranquille qui juge. */
for (const n of voulus.filter((x) => res[x].statut === 'à rejouer')) {
  if (res[n].erreurPage) {
    res[n].statut = 'confirmé';
    console.log(`✗ ${n} une erreur levée dans la page : confirmé, qu'elle revienne ou non`);
    continue;
  }
  let verts = 0, rouges = 0;
  if (Date.now() - t0 < budget) console.log(`… ${n} rejoué seul, deux ou trois fois — environ ${Math.max(1, Math.ceil(res[n].ms / 60_000))} min chacune`);
  while (verts < 2 && rouges < 2 && Date.now() - t0 < budget) { if (tombe(await jouer(n))) rouges++; else verts++; }
  res[n].statut = verts === 2 ? 'instable' : 'confirmé'; res[n].rejeux = verts + rouges;
  console.log(`${verts === 2 ? '⚠' : '✗'} ${n} rejoué seul : ${verts} vert(s), ${rouges} rouge(s) — ${verts === 2 ? 'instable' : rouges === 2 ? 'confirmé' : 'le temps est épuisé, tenu pour confirmé'}`);
  ecrire();
}
console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
ecrire();
if (ecrireDurees) {
  toutesDurees[MOTEUR] = Object.fromEntries(tous.map((n) => [n, res[n] ? Math.max(1, Math.round(res[n].ms / 1000)) : duree(n)]));
  writeFileSync(DUREES, `{\n${Object.entries(toutesDurees).map(([m, d]) => `"${m}": ${JSON.stringify(d)}`).join(',\n')}\n}\n`);
}
const vert = juger(res, voulus, { complet: voulus.length === tous.length });
process.exit((axe ? jugerAxe(res) : true) && vert ? 0 : 1);
