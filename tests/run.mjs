// Le banc : joue les scénarios de tests/e2e/, l'un après l'autre.
//
//   node tests/run.mjs                  tous, puis le 68, qui les compte
//   node tests/run.mjs 96 224           ceux-là seulement
//   node tests/run.mjs --liste          leurs titres, sans rien jouer
//
// Sous le moteur choisi (TSE_MOTEUR), et les scénarios de l'autre n'y sont pas :
// demandés, ils sont refusés (cf. support/banc.mjs).
//
// `npm test` construit d'abord ce que les pages chargent (outils/build.mjs), puis
// lance ceci. `npm run lots` joue les mêmes en parallèle, chacun dans son
// processus (outils/lots.mjs).
import { TAILLE, compte, echecs, enCours, erreurDePage, jouer, noter, scenarios } from './support/banc.mjs';
import { MOTEUR, ouvrirNavigateur, surveiller } from './support/navigateur.mjs';

const connus = await scenarios(MOTEUR);
const demandes = process.argv.slice(2).flatMap((x) => x.split(',')).filter(Boolean);
if (demandes.includes('--liste')) {
  for (const { titre } of connus.values()) console.log(titre);
  process.exit(0);
}
const inconnus = demandes.filter((n) => !connus.has(n) || n === TAILLE);
if (inconnus.length) {
  console.error(`scénarios inconnus, propres à l'autre navigateur, ou qui ne se jouent pas seuls (${TAILLE}) : ${inconnus.join(', ')}`);
  process.exit(2);
}
const voulus = [...connus.keys()].filter((n) => n !== TAILLE && (!demandes.length || demandes.includes(n)));
if (!demandes.length) voulus.push(TAILLE);

const browser = await ouvrirNavigateur();
console.log(`moteur : ${MOTEUR} ${browser.version()}`);
noter({ type: 'moteur', moteur: MOTEUR, version: browser.version() });
// Le 186 coupe exprès l'AudioWorklet : l'ancien nœud, déprécié, y est attendu.
if (MOTEUR === 'chromium') surveiller((quoi) => { if (!/ScriptProcessorNode/.test(quoi) || !/^186\./.test(enCours())) erreurDePage({ message: quoi }); });
// Avec TSE_AXE, chaque page est relevée par axe-core avant d'être fermée (cf. outils/axe.mjs).
if (process.env.TSE_AXE) await (await import('./outils/axe.mjs')).poserAxe(browser, noter, enCours);
// Avec TSE_FUZZ, les réponses de Twitch arrivent abîmées, et seules les exceptions comptent (cf. outils/fuzz.mjs).
if (process.env.TSE_FUZZ) await (await import('./outils/fuzz.mjs')).poserFuzz(browser, noter, enCours, process.env.TSE_FUZZ);

for (const n of voulus) await jouer(n);

await browser.close();
console.log(`\n${'═'.repeat(50)}`);
if (echecs.length) {
  console.log(`${echecs.length} ÉCHEC(S) :`);
  for (const e of echecs) {
    console.log(`  • ${e.scenario}`);
    console.log(`      ${e.assertion}${e.detail ? '  —  ' + e.detail : ''}`);
  }
  console.log('═'.repeat(50));
}
console.log(`${compte.pass} réussis, ${compte.fail} échoués — moteur ${MOTEUR}\n`);
noter({ type: 'bilan', reussis: compte.pass, echoues: compte.fail, scenarios: compte.scenarios });
process.exit(compte.fail ? 1 : 0);
