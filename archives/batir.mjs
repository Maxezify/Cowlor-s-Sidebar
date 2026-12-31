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
const REPERE = join(ICI, 'repere');

/* Les pièces de Repère restent telles quelles ; seules ses attaches au navigateur changent. */
const attaches = {
  name: 'attaches', enforce: 'pre',
  async resolveId(id, de = '') {
    if (/index\.worker\?worker/.test(id)) return join(ICI, 'src/cales/index.worker.ts');
    if (!/settings$/.test(id) || de.endsWith('cales/settings.ts')) return undefined;
    const vrai = await this.resolve(id, de, { skipSelf: true });
    return vrai?.id === join(REPERE, 'lib/settings.ts') ? join(ICI, 'src/cales/settings.ts') : vrai;
  },
  transform(code, id) {
    // La page de Twitch partage son fil avec la recherche : des parts plus petites la laissent respirer.
    if (id.endsWith('lib/search/session.ts')) {
      if (!code.includes('SLICE = 40')) throw new Error('session.ts : SLICE introuvable');
      return code.replace('SLICE = 40', 'SLICE = 12');
    }
    // Le lecteur intégré de YouTube a deux générations en service : la barre et ses chapitres y portent d'autres noms.
    if (id.endsWith('entrypoints/youtube.content/player.ts')) {
      for (const [a, b] of [["'#movie_player .ytp-progress-bar'", "'#movie_player .ytp-progress-bar, .ytPlayerProgressBarProgressBar'"], ["'.ytp-chapter-hover-container'", "'.ytp-chapter-hover-container, .ytChapteredProgressBarChapteredPlayerBarChapter'"]]) {
        if (!code.includes(a)) throw new Error(`player.ts : ${a} introuvable`);
        code = code.replace(a, b);
      }
      return code;
    }
    // Deux moments qui se recouvrent s'écoutent d'une traite : Repère rejouait la fin de l'un avec le début de l'autre.
    if (id.endsWith('entrypoints/sidepanel/panel.svelte.ts')) {
      for (const [a, b] of SUITE) {
        if (code.split(a).length !== 2) throw new Error(`panel.svelte.ts : ${a} introuvable`);
        code = code.replace(a, () => b);
      }
      return code;
    }
    if (id.includes('/repere/') && /['"]repere['"]/.test(code) && /indexedDB|openDB/.test(code)) return code.replace(/(['"])repere\1/g, "'tse-repere'");
    return undefined;
  },
};
const SUITE = [
  ["const REEL_BEFORE = 5;\nconst REEL_AFTER = 8;\n", "import { AVANT as REEL_BEFORE, entendu, ordonner, traite } from '@/../src/cales/suite';\n"],
  ["    (event) => this.advanceReel(event),\n", "    (event) => this.advanceReel(event),\n    (time) => this.followReel(time),\n"],
  ["reel = $state.raw<{ hits: Hit[]; index: number; who?: string[] } | undefined>();", "reel = $state.raw<{ hits: Hit[]; index: number; who?: string[]; from?: number; last?: number; end?: number } | undefined>();"],
  ["    this.reel = { hits: this.hits, index: Math.max(0, this.selected) };\n", "    const index = Math.max(0, this.selected);\n    this.reel = { hits: ordonner(this.hits, index), index };\n"],
  ["  private playReel(): void {\n", "  private playReel(skip = false): void {\n"],
  ["    const start = Math.max(0, hit.time - REEL_BEFORE);\n", "    // « Suivant », au milieu d'une traite : son avance est déjà entendue, on va droit au mot.\n    const lead = Math.max(0, hit.time - REEL_BEFORE);\n    const start = skip && this.tab.time > lead ? hit.time : lead;\n    const { dernier: last, fin: end } = traite(reel.hits, reel.index);\n    this.reel = { ...reel, from: reel.index, last, end };\n"],
  ["{ start, end: hit.until + REEL_AFTER, at: hit.time }", "{ start, end, at: hit.time }"],
  ["    this.reel = { ...reel, index };\n    this.playReel();\n  }\n", `    this.reel = { ...reel, index };
    this.playReel(by > 0 && index <= (reel.last ?? -1));
  }

  /** Dans une traite, le numéro et la liste suivent ce que l'on entend. */
  private followReel(time: number): void {
    const { reel, tab: { page } } = this;
    if (reel?.last === undefined || page.kind !== 'watch' || page.video.id !== reel.hits[reel.index]!.videoId || time > reel.end! + 1) return;
    const index = entendu(reel.hits, reel.from!, reel.last, time);
    if (index === reel.index) return;
    this.reel = { ...reel, index };
    this.selected = this.hits.indexOf(reel.hits[index]!);
  }
`],
  ["    if (event === 'segment-end') this.moveReel(1);\n    else this.reel = undefined;\n", `    const { reel } = this;
    if (event !== 'segment-end' || !reel) return void (this.reel = undefined);
    this.reel = { ...reel, index: reel.last ?? reel.index };
    this.moveReel(1);
`],
];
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
  // Repère ne parle que français et anglais : ses textes sont dans nos douze langues, avec les nôtres.
  resolve: { alias: [{ find: /^@\/lib\/i18n$/, replacement: join(ICI, 'src/langues/i18n.svelte.ts') }, { find: '@', replacement: REPERE }], conditions: ['browser'] },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.FIREFOX': 'false' },
  plugins: [attaches, notices, svelte({ configFile: false, compilerOptions: { fragments: 'tree', css: 'external', runes: true } })],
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
