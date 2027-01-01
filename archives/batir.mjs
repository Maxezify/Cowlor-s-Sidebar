/* ═══════════════════════════════════════════════════════════════════
   LES ARCHIVES, COMPILÉES — `npm run archives`

   Le reste de l'extension est écrit tel qu'il est livré. Les pages
   Archives et la colonne Repère, elles, sont écrites en TypeScript et en
   Svelte (archives/src, archives/repere), et deux fichiers en sortent, à
   la racine du dépôt :
     archives.js        la page de Twitch (les écrans, la barre, Repère) ;
     archives-cadre.js  les cadres youtube.com, qui lisent YouTube.
   Tout le reste — archives.css, archives-cadre.css, archives-panneau.*,
   autoriser.* — est écrit à la main, à côté.

   Les deux fichiers compilés sont versionnés : l'extension s'installe
   depuis le dépôt sans rien construire. tests/outils/archives.mjs les recompile
   et refuse le moindre octet d'écart avec les sources.
   `node archives/batir.mjs <dossier>` écrit ailleurs qu'à la racine.
   ═══════════════════════════════════════════════════════════════════ */
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const SORTIE = process.argv[2] ? resolve(process.argv[2]) : join(ICI, '..');

/* Les bibliothèques d'autrui qui entrent dans un lot (Svelte, idb…) y entrent avec leur licence : MIT et ISC l'exigent de toute copie.
   La liste est celle des modules réellement compilés, pas une liste écrite d'avance. */
const licences = {};
const notices = {
  name: 'licences',
  generateBundle(_, lot) {
    for (const [nom, f] of Object.entries(lot)) {
      if (f.type !== 'chunk') continue;
      const paquets = new Set(Object.entries(f.modules).filter(([, m]) => m.renderedLength > 0)
        .map(([id]) => /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id.replaceAll('\\', '/'))).filter(Boolean).map((m) => m[0]));
      licences[nom] = [...paquets].map((d) => {
        const { name, version } = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
        const f = readdirSync(d).find((x) => /^licen[cs]e(\.\w+)?$/i.test(x));
        if (!f) throw new Error(`${name} : pas de fichier de licence`);
        return `/*! ${name} ${version} — Licence\n${readFileSync(join(d, f), 'utf8').trim().replaceAll('*/', '* /')}\n*/\n`;
      }).sort().join('');
    }
  },
};

const lot = (entree, nom) => build({
  root: ICI, configFile: false, logLevel: 'warn', publicDir: false,
  // « @ » : Repère, une extension à part entière, dont n'est gardé ici que ce que la colonne montre.
  resolve: { alias: { '@': join(ICI, 'repere') }, conditions: ['browser'] },
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [notices, svelte({ configFile: false, compilerOptions: { fragments: 'tree', css: 'external', runes: true } })],
  build: {
    write: false, target: 'chrome140', minify: false, modulePreload: false, reportCompressedSize: false,
    rollupOptions: { input: join(ICI, entree), output: { format: 'iife', entryFileNames: nom } },
  },
});

const ENTETE = '/* Fichier compilé par `npm run archives` depuis archives/ : ne pas le modifier à la main. */\n';
mkdirSync(SORTIE, { recursive: true });
for (const [entree, nom] of [['src/page/main.ts', 'archives.js'], ['src/cadre/cadre.ts', 'archives-cadre.js']]) {
  const { code } = [await lot(entree, nom)].flat()[0].output.find((f) => f.fileName === nom);
  /* Chrome refuse un script qui contient un caractère réservé, même dans une chaîne : on l'écrit en code. */
  const js = code.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufdd0-\ufdef\ufffe\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  writeFileSync(join(SORTIE, nom), ENTETE + licences[nom] + js);
}

if (!readFileSync(join(SORTIE, 'archives.js'), 'utf8').includes('followReel')) throw new Error('archives.js : la lecture d’une traite n’y est pas');
if (/(?:chrome|browser)\.storage/.test(readFileSync(join(SORTIE, 'archives.js'), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''))) throw new Error('chrome.storage dans archives.js : les réglages de Repère ne sont pas les nôtres');
