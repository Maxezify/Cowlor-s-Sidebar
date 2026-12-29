// Extrait des scénarios du banc par numéro, pour les rejouer seuls.
//   node tests/suivi/extrait.mjs 96 120 227 …   (depuis la racine d'un arbre)
// Écrit tests/_extrait.mjs : le prélude de tests/run.mjs (tout ce qui précède
// le scénario 1), puis, dans l'ordre du fichier, chaque déclaration de haut
// niveau sans `await` (les aides partagées), les scénarios demandés, et
// l'épilogue (fermeture du navigateur, bilan). Les autres ne sont pas copiés.
//
// UN SCÉNARIO S'ÉCRIT DE DEUX FAÇONS, et les deux s'extraient (4.33.0.17) :
// en bloc — `{ titre('N. …'); … }` — ou à plat — `titre('N. …');` suivi de
// son ou de ses blocs. Seuls les premiers l'étaient : cent cinq scénarios sur
// deux cent trente-neuf ne se rejouaient qu'en réécrivant le banc à la main.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* Le titre d'un `titre('N. …')`, ou null. */
const titreDe = (n) => {
  if (n?.type !== 'ExpressionStatement' || n.expression.type !== 'CallExpression') return null;
  const c = n.expression;
  if (c.callee.type !== 'Identifier' || c.callee.name !== 'titre') return null;
  const a = c.arguments[0];
  const t = a && (a.type === 'Literal' ? a.value : a.type === 'TemplateLiteral' ? a.quasis[0].value.cooked : null);
  return typeof t === 'string' ? t : null;
};
const numeroDe = (t) => /^(\d+(?:bis)?)\. /.exec(t || '')?.[1] ?? null;
const contientAwait = (n) => {
  let vu = false;
  const visiter = (x) => {
    if (vu || !x || typeof x.type !== 'string') return;
    if (/Function/.test(x.type)) return;            // un await dans une fonction ne s'exécute pas à la déclaration
    if (x.type === 'AwaitExpression') { vu = true; return; }
    for (const k of Object.keys(x)) {
      const v = x[k];
      if (Array.isArray(v)) v.forEach(visiter); else if (v && typeof v === 'object') visiter(v);
    }
  };
  visiter(n);
  return vu;
};
const estDeclaration = (n) => ['FunctionDeclaration', 'VariableDeclaration', 'ClassDeclaration'].includes(n.type);

/* Le banc découpé : { src, prelude, corps, epilogue, scenarios }. `corps` garde
   l'ordre du fichier — chaque nœud y porte le numéro de son scénario, ou null
   pour une aide partagée. Un nœud qui ne serait ni l'un ni l'autre lève : il
   disparaîtrait des extraits sans que rien ne le dise. */
export function lireBanc(arbre) {
  const { Parser } = createRequire(join(arbre, 'package.json'))('acorn');
  const src = readFileSync(join(arbre, 'tests', 'run.mjs'), 'utf8');
  const noeuds = Parser.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body;
  const titreNoeud = (n) => titreDe(n) ?? (n.type === 'BlockStatement' ? titreDe(n.body[0]) : null);
  const premier = noeuds.findIndex((n) => numeroDe(titreNoeud(n)) === '1');
  let dernier = -1;
  noeuds.forEach((n, i) => { if (titreNoeud(n) !== null) dernier = i; });
  if (noeuds[dernier].type !== 'BlockStatement') while (noeuds[dernier + 1]?.type === 'BlockStatement') dernier++;
  const scenarios = new Map();                        // numéro -> titre
  const corps = [];
  let courant = null;                                 // le scénario à plat dont on lit les blocs
  for (const n of noeuds.slice(premier, dernier + 1)) {
    const t = titreNoeud(n);
    if (t !== null) {
      const num = numeroDe(t);
      if (num === null || scenarios.has(num)) throw new Error(`titre sans numéro, ou répété : « ${t.slice(0, 60)} »`);
      scenarios.set(num, t);
      courant = n.type === 'BlockStatement' ? null : num;
      corps.push({ num, n });
    } else if (estDeclaration(n) && !contientAwait(n)) corps.push({ num: null, n });
    else if (courant && (n.type === 'BlockStatement' || n.type === 'ExpressionStatement')) corps.push({ num: courant, n });   // « 12 bis »
    else throw new Error(`ligne ${src.slice(0, n.start).split('\n').length} : ni scénario, ni aide partagée`);
  }
  return { src, scenarios, prelude: noeuds.slice(0, premier), corps, epilogue: noeuds.slice(dernier + 1) };
}

/* `arbre` : la racine d'un arbre du dépôt ; `numeros` : les scénarios voulus ;
   `sortie` : le nom du fichier écrit dans tests/. Rend la liste des numéros
   trouvés, dans l'ordre du fichier ; lève une erreur qui les nomme si l'un
   manque. */
export function extraire(arbre, numeros, sortie = '_extrait.mjs') {
  const b = lireBanc(arbre);
  const voulus = new Set(numeros.map(String));
  const manquants = [...voulus].filter((v) => !b.scenarios.has(v));
  if (manquants.length) throw new Error(`scénarios introuvables : ${manquants.join(', ')}`);
  const garde = [...b.prelude, ...b.corps.filter((x) => x.num === null || voulus.has(x.num)).map((x) => x.n), ...b.epilogue];
  writeFileSync(join(arbre, 'tests', sortie), garde.map((n) => b.src.slice(n.start, n.end)).join('\n') + '\n');
  return [...b.scenarios.keys()].filter((n) => voulus.has(n));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const t = extraire(process.cwd(), process.argv.slice(2));
    console.log('extrait', t.join(' '), '→ tests/_extrait.mjs');
  } catch (e) { console.error(e.message); process.exit(1); }
}
