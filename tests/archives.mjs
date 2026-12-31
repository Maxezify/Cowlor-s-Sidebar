/* ============================================================
 *  LES ARCHIVES : LES FICHIERS COMPILÉS SONT CEUX DES SOURCES
 *  ------------------------------------------------------------
 *  archives.js et archives-cadre.js sont les deux seuls fichiers
 *  du produit qui ne s'écrivent pas à la main : `npm run archives`
 *  les compile depuis archives/. Ils sont versionnés quand même,
 *  pour que le dépôt s'installe sans rien construire. Le risque
 *  est donc qu'ils décrivent d'AUTRES sources que celles d'à côté
 *  — une correction oubliée, ou un fichier retouché à la main.
 *
 *  Trois contrôles :
 *   1. on recompile ailleurs, et chaque octet doit être le même ;
 *   2. les types tiennent (svelte-check, .ts et .svelte) ;
 *   3. les douze langues ont les mêmes textes, les mêmes
 *      variables, et chaque texte demandé existe et sert.
 * ============================================================ */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const lancer = promisify(execFile);
let echecs = 0;
const ok = (nom, cond, detail = '') => {
  if (cond) { console.log('  ✓', nom); return; }
  echecs++; console.log('  ✗', nom, detail ? '—  ' + detail : '');
};

const COMPILES = ['archives.js', 'archives-cadre.js'];
const sortie = mkdtempSync(join(tmpdir(), 'tse-archives-'));
const essai = (cmd, args) => lancer(cmd, args, { cwd: RACINE, maxBuffer: 32 * 1024 * 1024 })
  .then(({ stdout }) => ({ code: 0, dit: stdout }), (e) => ({ code: e.code ?? 1, dit: `${e.stdout ?? ''}${e.stderr ?? e.message}` }));
const [bati, types] = await Promise.all([
  essai(process.execPath, ['archives/batir.mjs', sortie]),
  essai(process.execPath, ['node_modules/svelte-check/bin/svelte-check', '--tsconfig', 'archives/tsconfig.json', '--output', 'human', '--fail-on-warnings']),
]);

console.log('\nLes archives — sources et fichiers compilés');
ok('les sources se compilent', bati.code === 0, bati.dit.slice(-1200));
for (const f of COMPILES) {
  let pareil = false;
  try { pareil = readFileSync(join(sortie, f)).equals(readFileSync(join(RACINE, f))); } catch { /* absent : différent */ }
  ok(`${f} est, à l'octet près, ce que donnent les sources`, pareil, 'lancez « npm run archives »');
}
rmSync(sortie, { recursive: true, force: true });
ok('les types tiennent, sans erreur ni avertissement', types.code === 0, types.dit.slice(-1500));

/* ── LES DOUZE LANGUES ─────────────────────────────────────────────────────
   Un texte oublié donnerait un bouton vide, dans la seule langue oubliée. */
const LANGUES = join(RACINE, 'archives', 'src', 'langues');
const tables = new Map(readdirSync(LANGUES).filter((f) => f.endsWith('.json'))
  .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(LANGUES, f), 'utf8'))]));
const locales = readdirSync(join(RACINE, '_locales')).sort();
ok(`les textes existent dans les ${locales.length} langues du panneau`,
   JSON.stringify([...tables.keys()].sort()) === JSON.stringify(locales), [...tables.keys()].join(', '));
const ref = tables.get('en');
const variables = (s) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join(' ');
const ecarts = [];
for (const [l, t] of tables) {
  for (const k of new Set([...Object.keys(ref), ...Object.keys(t)])) {
    if (!(k in t)) ecarts.push(`${l} : ${k} manque`);
    else if (!(k in ref)) ecarts.push(`${l} : ${k} en trop`);
    else if (!String(t[k]).trim()) ecarts.push(`${l} : ${k} vide`);
    else if (variables(t[k]) !== variables(ref[k])) ecarts.push(`${l} : ${k} — « ${variables(t[k])} » au lieu de « ${variables(ref[k])} »`);
  }
}
ok(`${Object.keys(ref).length} textes, tous présents, avec les mêmes variables`, Object.keys(ref).length > 200 && ecarts.length === 0, ecarts.slice(0, 12).join(' | '));

const lireTout = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? lireTout(join(d, e.name))
  : /\.(?:ts|svelte)$/.test(e.name) ? [readFileSync(join(d, e.name), 'utf8')] : []);
const code = [...lireTout(join(RACINE, 'archives', 'src')), ...lireTout(join(RACINE, 'archives', 'repere'))].join('\n');
const muets = Object.keys(ref).filter((k) => !new RegExp(`['"\`]${k}['"\`]`).test(code));
ok('et chacun sert : aucun texte traduit pour rien', muets.length === 0, muets.join(', '));

/* ── EST-CE LA SIENNE ? ────────────────────────────────────────────────────
   La règle qui empêche de montrer chez quelqu'un les rediffusions d'un autre.
   Le module ne dépend de rien : Node le lit tel quel. */
const { ressemble, partagee } = await import('../archives/src/page/sienne.ts');
const qui = (login, nom = login) => ({ login, nom });
const OUI = [['korbek', 'Korbek VOD'], ['korbek_tv', 'Les lives de Korbek'], ['lunafjord', 'Fjord Replay'], ['mistervolt_', 'Mister Volt'], ['selmie', undefined, '@selmie-vods'], ['nyxolia', 'NYXOLIA — Rediffs'], ['pog', 'Pog Replay'], ['korbeklive', 'KORBEK']];
const NON = [['selmie', 'Le Duo du Soir VOD'], ['selmie', 'Ostrovik VOD', '@ostrovikvod'], ['korbeklive', 'Tovarno Live'], ['selmiestream', 'Ostrovik Stream Archives'], ['ab', 'Cabane VOD'], ['nyxolia', undefined, undefined]];
const fausses = [...OUI.filter(([l, ...n]) => !ressemble(qui(l), ...n)), ...NON.filter(([l, ...n]) => ressemble(qui(l), ...n))];
ok('une chaîne à son nom se reconnaît, celle d\'un autre non, et « live » ou « VOD » en commun ne suffit pas', fausses.length === 0, JSON.stringify(fausses));
ok('un nom en idéogrammes se reconnaît aussi, à deux signes', ressemble(qui('hoshi_ch', '星野'), '星野アーカイブ') && !ressemble(qui('hoshi_ch', '星野'), '月島アーカイブ'));
ok('une chaîne qui renvoie à deux pages Twitch est partagée, une seule fois la sienne ne l\'est pas',
   partagee(qui('selmie'), ['selmie', 'ostrovik']) && !partagee(qui('selmie'), ['selmie']));

console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'archives OK'}\n`);
process.exit(echecs ? 1 : 0);
