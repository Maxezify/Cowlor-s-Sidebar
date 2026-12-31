// Réunit ce qui part dans une release GitHub, et refuse ce qui ne se tient pas.
//
//   node tests/outils/release.mjs v4.33.0.17 CHROME FIREFOX PROD SORTIE
//
//   CHROME, FIREFOX   les deux arbres, déjà empaquetés (npm run package)
//   PROD              un dossier dont « chrome » et « firefox » sont les
//                     branches -prod, clonées
//   SORTIE            reçoit les deux .zip, SHA256SUMS et NOTES.md
//
// CE QUI PART EST PRIS SUR LES BRANCHES -prod (4.33.0.29), par `git archive` :
// leur commit, et rien d'autre. Les deux arbres ne servent qu'à les contrôler.
//
// CE QUI EST REFUSÉ : une étiquette, un manifeste ou un package.json d'une
// autre version ; deux arbres qui diffèrent ailleurs que là où ils le doivent ;
// un paquet différent de la branche -prod, qui est ce que les magasins
// reçoivent ; une version sans notes dans CHANGELOG.md, dans les deux langues.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const [etiquette, ...dossiers] = process.argv.slice(2);
if (!/^v\d+(\.\d+){1,3}$/.test(etiquette || '') || dossiers.length !== 4) {
  console.error('usage : node tests/outils/release.mjs vX.Y.Z.W CHROME FIREFOX PROD SORTIE');
  process.exit(2);
}
const version = etiquette.slice(1);
const [chrome, firefox, prod, sortie] = dossiers.map((d) => resolve(d));
const arbres = { chrome, firefox };
const fautes = [];
const ok = (quoi, bon, detail = '') => { console.log(`${bon ? '✓' : '✗'} ${quoi}${bon || !detail ? '' : ` — ${detail}`}`); if (!bon) fautes.push(quoi); };
const lire = (...c) => readFileSync(join(...c), 'utf8');
const fichiers = (racine) => readdirSync(racine, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => relative(racine, join(e.parentPath, e.name)).split(sep).join('/')).filter((f) => !f.startsWith('.git/')).sort();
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

/* Le paquet est celui de la branche -prod. */
for (const t of ['chrome', 'firefox']) {
  const p = join(arbres[t], 'dist', 'paquet'), q = join(prod, t);
  const e = ecarts(p, q, fichiers(p), fichiers(q));
  ok(`${t} — le paquet est, à l'octet, celui de claude/${t}-prod`, e.length === 0, e.slice(0, 10).join(', '));
}

/* Les notes : la section de cette version, dans les deux langues. */
const section = lire(chrome, 'CHANGELOG.md').split(/^## /m).slice(1).find((s) => s.split('\n')[0].trim().split(' ')[0] === version);
ok(`CHANGELOG.md a une section ${version}, en français et en anglais`, !!section && /^### Français$/m.test(section) && /^### English$/m.test(section));

if (fautes.length) { console.error(`\n${fautes.length} refus — rien n'est réuni.`); process.exit(1); }

mkdirSync(sortie, { recursive: true });
const sommes = [];
const pris = [];
for (const t of Object.keys(arbres)) {
  const nom = `cowlors-sidebar-${t}-${version}.zip`, q = join(prod, t);
  execFileSync('git', ['archive', '--format=zip', '-9', '-o', join(sortie, nom), 'HEAD'], { cwd: q });
  pris.push(`\`claude/${t}-prod\` (${execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: q, encoding: 'utf8' }).trim()})`);
  sommes.push(`${createHash('sha256').update(readFileSync(join(sortie, nom))).digest('hex')}  ${nom}`);
  console.log(`  ${nom} — ${Math.round(statSync(join(sortie, nom)).size / 1024)} Ko`);
}
writeFileSync(join(sortie, 'SHA256SUMS'), sommes.join('\n') + '\n');
const installer = existsSync(join(chrome, '.github', 'INSTALLER.md')) ? lire(chrome, '.github', 'INSTALLER.md').replaceAll('{version}', version) : '';
writeFileSync(join(sortie, 'NOTES.md'), `${section.split('\n').slice(1).join('\n').trim()}\n\n${installer.trim()}\n\nFichiers pris sur / Files taken from ${pris.join(', ')}.\n`);
console.log(`→ ${relative(process.cwd(), sortie) || '.'}`);
