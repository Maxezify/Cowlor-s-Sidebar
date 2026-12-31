// Le feu vert d'une release : les quatre branches, et « Tests » sur les deux « -homepage ».
//
//   GITHUB_TOKEN=… GITHUB_REPOSITORY=proprio/depot GITHUB_SHA=… node tests/outils/feu-vert.mjs
//
// Le commit poussé sur claude/chrome-homepage porte une version. Déjà étiquetée,
// il n'y a rien à publier, et rien n'est rendu. Sinon on attend, dans l'ordre :
//   1. que claude/firefox-homepage et les deux branches « -prod » la portent aussi ;
//   2. que « Tests » soit vert sur les deux « -homepage », à ces commits-là.
// Vert : l'étiquette et les quatre commits, pour la suite (GITHUB_OUTPUT). Rouge,
// ou un envoi plus récent : on s'arrête, et on dit pourquoi.
import { appendFileSync } from 'node:fs';

const { GITHUB_TOKEN: jeton, GITHUB_REPOSITORY: depot, GITHUB_SHA: commit, GITHUB_OUTPUT: rendu } = process.env;
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const PAS_MS = Number(process.env.PAS_MS || 30_000), BRANCHES_MS = 20 * 60_000;
const BRANCHES = ['chrome', 'firefox', 'chrome-prod', 'firefox-prod'];      // « chrome » : claude/chrome-homepage
const branche = (b) => `claude/${/-prod$/.test(b) ? b : `${b}-homepage`}`;

const lire = async (chemin, brut = false) => {
  for (let essai = 1; ; essai++) {
    const r = await fetch(`${API}/repos/${depot}/${chemin}`, { headers: { authorization: `Bearer ${jeton}`, 'user-agent': 'feu-vert',
      accept: brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } }).catch((e) => ({ status: e.message }));
    if (r.status === 404) return null;
    if (r.ok) return r.json();
    // Vingt secondes entre deux essais : une coupure de GitHub ne vaut pas un rouge.
    if (essai === 5) throw new Error(`${chemin} : ${r.status}`);
    await new Promise((f) => { setTimeout(f, Math.min(PAS_MS, 20_000)); });
  }
};
const arreter = (pourquoi) => {
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Pas de release::${pourquoi}`);
  console.error(`✗ ${pourquoi}`); process.exit(1);
};
const versionDe = async (sha) => (await lire(`contents/manifest.json?ref=${sha}`, true))?.version;
const tete = async (b) => (await lire(`commits/${encodeURIComponent(branche(b))}`))?.sha;
const attendre = () => new Promise((f) => { setTimeout(f, PAS_MS); });

const version = await versionDe(commit), etiquette = `v${version}`;
if (!/^v\d+(\.\d+){1,3}$/.test(etiquette)) arreter(`le manifeste dit « ${version} »`);
if (await lire(`git/ref/tags/${etiquette}`)) { console.log(`${etiquette} est déjà étiquetée : rien à publier.`); process.exit(0); }
console.log(`${etiquette} — nouvelle version`);

const debut = Date.now();
let dit = '', commits;
for (;;) {
  /* Un envoi plus récent a son propre passage : celui-ci lui laisse la place. */
  commits = Object.fromEntries(await Promise.all(BRANCHES.map(async (b) => [b, await tete(b)])));
  if (commits.chrome !== commit) arreter(`${branche('chrome')} a avancé (${commits.chrome?.slice(0, 7)}) : ce passage s'efface devant le sien.`);
  const versions = await Promise.all(BRANCHES.map(async (b) => [b, await versionDe(commits[b])]));
  const retard = versions.filter(([, v]) => v !== version);
  const verdicts = retard.length ? [] : await Promise.all(['chrome', 'firefox'].map(async (b) => {
    const { workflow_runs: passages } = await lire(`actions/workflows/tests.yml/runs?head_sha=${commits[b]}&branch=${encodeURIComponent(branche(b))}&per_page=20`);
    const p = passages.sort((x, y) => y.run_number - x.run_number)[0];
    return { b, etat: !p ? 'pas commencé' : p.status === 'completed' ? p.conclusion : 'en cours', url: p?.html_url };
  }));
  const phrase = retard.length ? `en attente de ${retard.map(([b, v]) => `${branche(b)} (${v ?? 'absente'})`).join(', ')}`
    : verdicts.map((v) => `Tests, ${branche(v.b)} : ${v.etat}`).join(' ; ');
  if (phrase !== dit) { console.log(`+${Math.round((Date.now() - debut) / 60_000)} min — ${phrase}`); dit = phrase; }
  const rouge = verdicts.find((v) => !['pas commencé', 'en cours', 'success'].includes(v.etat));
  if (rouge) arreter(`« Tests » n'est pas vert sur ${branche(rouge.b)} (${rouge.etat}) : ${rouge.url} — rejouez-y les travaux tombés, puis celui-ci.`);
  if (verdicts.length && verdicts.every((v) => v.etat === 'success')) break;
  if (retard.length && Date.now() - debut > BRANCHES_MS) arreter(`les quatre branches ne portent pas toutes ${version} : ${phrase}`);
  await attendre();
}
console.log(`✓ ${etiquette} — ${BRANCHES.map((b) => `${branche(b)} ${commits[b].slice(0, 7)}`).join(', ')}`);
if (rendu) appendFileSync(rendu, `etiquette=${etiquette}\n${BRANCHES.map((b) => `${b}=${commits[b]}\n`).join('')}`);
