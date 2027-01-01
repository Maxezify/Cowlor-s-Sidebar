// Réunit ce qui part dans une release GitHub, et refuse ce qui ne se tient pas.
//
//   node tests/outils/release.mjs v4.33.0.17 CHROME FIREFOX SORTIE
//
//   CHROME, FIREFOX   les deux arbres, déjà empaquetés (npm run package)
//   SORTIE            reçoit les deux paquets, dépliés, et NOTES.md
//
// Le travail suivant (« Publier », release.yml) pose chaque paquet, tel quel, sur
// sa branche « -prod », et prend les .zip sur elle. L'empreinte de chaque arbre —
// celle que git lui donne — est rendue ici (GITHUB_OUTPUT) : il refuse de pousser
// autre chose que ce qui vient d'être contrôlé.
//
// CE QUI EST REFUSÉ : une étiquette, un manifeste ou un package.json d'une
// autre version ; deux arbres qui diffèrent ailleurs que là où ils le doivent ;
// une version sans notes dans CHANGELOG.md, dans les deux langues.
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const [etiquette, ...dossiers] = process.argv.slice(2);
if (!/^v\d+(\.\d+){1,3}$/.test(etiquette || '') || dossiers.length !== 3) {
  console.error('usage : node tests/outils/release.mjs vX.Y.Z.W CHROME FIREFOX SORTIE');
  process.exit(2);
}
const version = etiquette.slice(1);
const [chrome, firefox, sortie] = dossiers.map((d) => resolve(d));
const arbres = { chrome, firefox };
const fautes = [];
const ok = (quoi, bon, detail = '') => { console.log(`${bon ? '✓' : '✗'} ${quoi}${bon || !detail ? '' : ` — ${detail}`}`); if (!bon) fautes.push(quoi); };
const lire = (...c) => readFileSync(join(...c), 'utf8');
const ecarts = (a, b, fa, fb) => [...new Set([...fa, ...fb])].filter((f) => !fa.includes(f) || !fb.includes(f)
  || !readFileSync(join(a, f)).equals(readFileSync(join(b, f))));

/* Une seule version, partout. */
for (const [t, d] of Object.entries(arbres)) for (const f of ['manifest.json', 'package.json', 'dist/paquet/manifest.json']) {
  const v = JSON.parse(lire(d, f)).version;
  ok(`${t} — ${f} dit ${version}`, v === version, `il dit ${v}`);
}

/* Les deux arbres : le même code, hors du manifeste, des README et des fiches. */
const suivis = (d) => execFileSync('git', ['ls-files', '-z'], { cwd: d, encoding: 'utf8' }).split('\0').filter(Boolean).sort();
const propres = /^(manifest\.json|README(\.en)?\.md|store\/description-[\w-]+\.txt)$/;
const hors = ecarts(chrome, firefox, suivis(chrome), suivis(firefox)).filter((f) => !propres.test(f));
ok('les deux arbres ne diffèrent que par le manifeste, les README et les fiches', hors.length === 0, hors.slice(0, 10).join(', '));

/* Les notes : la section de cette version, dans les deux langues. */
const section = lire(chrome, 'CHANGELOG.md').split(/^## /m).slice(1).find((s) => s.split('\n')[0].trim().split(' ')[0] === version);
ok(`CHANGELOG.md a une section ${version}, en français et en anglais`, !!section && /^### Français$/m.test(section) && /^### English$/m.test(section));

if (fautes.length) { console.error(`\n${fautes.length} refus — rien n'est réuni.`); process.exit(1); }

/* L'arbre git du paquet, dans un index à part : le même nombre, ou pas le même contenu. */
const arbreDe = (paquet) => {
  const t = mkdtempSync(join(tmpdir(), 'tse-arbre-'));
  const git = (...a) => execFileSync('git', a, { cwd: paquet, encoding: 'utf8', env: { ...process.env, GIT_DIR: join(t, '.git'), GIT_WORK_TREE: paquet } }).trim();
  git('init', '-q'); git('-c', 'core.autocrlf=false', 'add', '-A', '-f', '.');
  const arbre = git('write-tree');
  rmSync(t, { recursive: true, force: true });
  return arbre;
};
for (const [t, d] of Object.entries(arbres)) {
  const paquet = join(d, 'dist', 'paquet'), arbre = arbreDe(paquet);
  cpSync(paquet, join(sortie, t), { recursive: true });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `arbre-${t}=${arbre}\n`);
  console.log(`  ${t} — arbre ${arbre}`);
}
mkdirSync(sortie, { recursive: true });
const installer = existsSync(join(chrome, '.github', 'INSTALLER.md')) ? lire(chrome, '.github', 'INSTALLER.md').replaceAll('{version}', version) : '';
writeFileSync(join(sortie, 'NOTES.md'), `${section.split('\n').slice(1).join('\n').trim()}\n\n${installer.trim()}\n`);
console.log(`→ ${relative(process.cwd(), sortie) || '.'}`);
