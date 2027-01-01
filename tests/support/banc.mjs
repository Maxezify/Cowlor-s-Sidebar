// Le cœur du banc : les scénarios qu'on déclare, les assertions qu'on compte.
//
// Un fichier de tests/e2e/ déclare ses scénarios par `scenario('N. …', async () => …)` ;
// tests/run.mjs les joue. RIEN NE S'EXÉCUTE À L'IMPORT : ni navigateur, ni page.
// On peut donc lire la liste des scénarios sans en jouer un seul, et n'en jouer
// qu'un — il ne reçoit rien des autres, et ne leur laisse rien.
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Tout est résolu depuis CE fichier : le banc se lance de n'importe où.
export const SUPPORT = dirname(fileURLToPath(import.meta.url));
export const TESTS = join(SUPPORT, '..');
export const OUTILS = join(TESTS, 'outils');
export const RACINE = join(TESTS, '..');

export const compte = { pass: 0, fail: 0, scenarios: 0 };
// Les échecs sont RETENUS, pas seulement imprimés au fil de l'eau, et
// récapitulés à la fin. Un échec intermittent noyé au milieu de cinq cents
// lignes est un échec qu'on ne saura pas nommer le lendemain — c'est arrivé,
// et la cause a mis une session à être retrouvée. Le récapitulatif porte
// aussi le scénario en cours : « ✗ et son halo respire » ne dit rien sans lui.
export const echecs = [];
let courant = '(hors scénario)';
export const enCours = () => courant;
/* LE TABLEAU DE SUIVI (4.32.0.5, outils/suivi/). Avec TSE_SUIVI, chaque
   scénario et chaque assertion s'ajoutent, une ligne JSON chacun, au fichier
   qu'il désigne — le tableau les lit pendant que le banc tourne. Sans lui,
   rien ne change. Une écriture qui échoue ne fait jamais échouer le banc :
   le suivi n'est qu'un affichage. */
const SUIVI = process.env.TSE_SUIVI || null;
export const noter = (o) => {
  if (!SUIVI) return;
  try { appendFileSync(SUIVI, JSON.stringify({ t: Date.now(), ...o }) + '\n'); } catch { /* affichage seulement */ }
};
export const ok  = (n, c, extra='') => {
  if (c) { compte.pass++; noter({ type: 'assertion', ok: true, nom: n }); console.log('  ✓', n); return; }
  compte.fail++;
  echecs.push({ scenario: courant, assertion: n, detail: String(extra) });
  noter({ type: 'assertion', ok: false, nom: n, detail: String(extra).slice(0, 4000) });
  console.log('  ✗', n, extra);
};
/* Une exception levée DANS la page est un échec, même si aucune assertion ne
   la regarde. Elle se compte à part : le bilan la porte, pas le journal. */
export const erreurDePage = (e) => { compte.fail++; console.log('  ✗ ERREUR PAGE:', e.message); };
export const wait = (p, ms) => p.waitForTimeout(ms);
// Attend une CONDITION dans la page, au lieu d'une durée. Un relevé
// d'abonnements traverse trois onglets, chacun étant une page complète à
// charger : sa durée dépend de la machine, et un délai fixe finit toujours par
// être trop court un jour. Une expiration n'échoue pas ici — elle laisse
// l'assertion qui suit constater et dire ce qui manque.
export const attendre = (p, fn, ms = 10_000, arg = null) =>
  p.waitForFunction(fn, arg, { timeout: ms }).catch(() => {});
// Intl insère une espace fine insécable (U+202F) ou insécable (U+00A0) :
// on normalise avant comparaison, l'espace exacte n'est pas l'objet du test.
export const nz = (s) => (s ?? '').replace(/[\u00a0\u202f\u2009]/g, ' ');

/* ── Les scénarios ───────────────────────────────────────────────────────── */
const declares = new Map();                     // numéro -> { titre, corps }
/* Le numéro est l'identité d'un scénario : il se rejoue par lui, les README et
   les commentaires le citent. Il ne change pas, et ne se réutilise pas.

   COMMUN, OU PROPRE À UN NAVIGATEUR (4.33.0.31). Un scénario se joue sous les
   deux moteurs, sauf s'il dit le sien : `scenario(titre, corps, { moteur: 'chromium' })`.
   Ceux qui montent l'extension elle-même, ou lisent une trace que seul Chromium
   sait prendre, ouvraient un Chromium au milieu du banc Firefox : ils y étaient
   verts, et ne disaient rien de Firefox. */
export const scenario = (titre, corps, { moteur = null } = {}) => {
  const num = /^(\d+(?:bis)?)\. /.exec(titre)?.[1];
  if (!num || declares.has(num)) throw new Error(`titre sans numéro, ou répété : « ${titre.slice(0, 60)} »`);
  if (![null, 'chromium', 'firefox'].includes(moteur)) throw new Error(`moteur inconnu : « ${moteur} », scénario ${num}`);
  declares.set(num, { titre, corps, moteur });
};
/* Celui-là compte les autres : il ne se joue qu'après eux tous. */
export const TAILLE = '68';
/* Les scénarios de tests/e2e/, fichier par fichier : numéro -> { titre, corps, moteur }.
   Avec un moteur, ceux qui se jouent sous lui : les communs et les siens. */
export async function scenarios(moteur = null) {
  for (const f of readdirSync(join(TESTS, 'e2e')).filter((x) => x.endsWith('.mjs')).sort()) {
    await import(pathToFileURL(join(TESTS, 'e2e', f)).href);
  }
  return moteur ? new Map([...declares].filter(([, s]) => !s.moteur || s.moteur === moteur)) : declares;
}
export async function jouer(num) {
  const { titre, corps } = declares.get(num);
  courant = titre; compte.scenarios++;
  noter({ type: 'scenario', titre });
  console.log('\n' + titre);
  await corps();
}
/* Les README annoncent la taille du banc sous chaque navigateur — « 243 scénarios,
   2523 assertions sous Chrome ; 239 scénarios, … sous Firefox » — ; ce qui ne colle
   pas, dit en clair. */
export const taillesFausses = (scens, assertions, moteur) => ['README.md', 'README.en.md'].map((doc) => {
  const nom = moteur === 'firefox' ? 'Firefox' : 'Chrome';
  const m = new RegExp(`(\\d+)\\s+(?:scénarios|scenarios),\\s+(\\d+)\\s+assertions\\s+(?:sous|under)\\s+${nom}`).exec(readFileSync(join(RACINE, doc), 'utf8'));
  return { doc, nom, s: Number(m?.[1]), a: Number(m?.[2]) };
}).filter((d) => d.s !== scens || d.a !== assertions)
  .map((d) => `${d.doc} dit ${d.s} scénarios / ${d.a} assertions sous ${d.nom}, le banc en a ${scens} / ${assertions}`);
