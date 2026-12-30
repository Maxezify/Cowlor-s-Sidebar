import regexp from 'eslint-plugin-regexp';
import globals from 'globals';

/* CE QUE CES RÈGLES ONT TROUVÉ (4.33.0.17), et c'est pourquoi elles restent :
   deux expressions dont le temps croissait au carré du texte — les titres de
   direct, écrits par n'importe qui —, un échappement sans effet, et au banc
   sept variables que plus rien ne lisait. Les autres familles essayées
   (TypeScript en lecture seule, no-unsanitized, stylelint, html-validate)
   n'ont rendu que du style ou de fausses alertes : elles n'y sont pas. */
const JUSTES = {
  'regexp/no-empty-alternative': 'error',
  'regexp/no-dupe-disjunctions': 'error',
  'regexp/no-contradiction-with-assertion': 'error',
  'no-useless-escape': 'error',
  'no-irregular-whitespace': 'off',        // les espaces fines sont dans les textes, et voulues
};
/* Le temps d'une expression n'a d'enjeu que dans le produit : il lit ce que
   d'autres écrivent. L'outillage ne lit que nos fichiers. */
const LINEAIRES = {
  'regexp/no-super-linear-backtracking': 'error',
  'regexp/no-super-linear-move': 'error',
};

export default [{
  files: ['**/*.js'],
  ignores: ['tests/**'],
  languageOptions: {
    ecmaVersion: 2023,
    sourceType: 'script',
    globals: { window:'readonly', document:'readonly', console:'readonly', fetch:'readonly',
      setTimeout:'readonly', clearTimeout:'readonly', setInterval:'readonly', localStorage:'readonly',
      MutationObserver:'readonly', NodeFilter:'readonly', AbortController:'readonly', Intl:'readonly',
      navigator:'readonly', location:'readonly', history:'readonly', URL:'readonly', Response:'readonly',
      requestAnimationFrame:'readonly', cancelAnimationFrame:'readonly', Worker:'readonly', Blob:'readonly', TextDecoder:'readonly',
      CSS:'readonly', chrome:'readonly', getComputedStyle:'readonly', XMLHttpRequest:'readonly',
      atob:'readonly', btoa:'readonly', performance:'readonly', Element:'readonly', Node:'readonly',
      // Deux globals standards du navigateur qui manquaient à cette liste, et
      // que no-undef signalait donc à tort : URLSearchParams (buildIframeUrl,
      // content.js) et Request (adblock.js). Disponibles dans un content
      // script comme partout ailleurs.
      URLSearchParams:'readonly', Request:'readonly',
      // setInterval était déjà déclaré plus haut ; seul clearInterval
      // manquait, pour le nettoyage de subsPage.
      clearInterval:'readonly',
      // DOMParser : la seule porte vers un analyseur HTML qui reste dans le
      // rendu, et elle ne reçoit que du balisage écrit dans content.js
      // (cf. noeudStatique). Tout ce qui vient de Twitch passe par
      // textContent ou setAttribute.
      DOMParser:'readonly',
      // Temporal : les jours civils (4.33.0.14). Chrome 144, Firefox 139 —
      // sous les planchers du manifeste.
      Temporal:'readonly',
      // PerformanceObserver : la sonde de la salle (4.24.0.3) y compte les
      // tâches longues de la page, là où le navigateur les expose.
      PerformanceObserver:'readonly',
      // ResizeObserver : le nœud de la salle (4.24.0.7) suit par lui la
      // taille de la section, que l'observateur de la barre ne voit pas.
      ResizeObserver:'readonly',
      // sessionStorage : la salle traverse par lui le chargement de sa page
      // (4.24.0.8) — le stockage de l'onglet, que les autres ne voient pas.
      sessionStorage:'readonly',
      // MediaStream et AudioWorkletNode : l'écoute de la salle (4.24.0.22) se
      // branche sur UNE piste de la capture, et mesure son enveloppe dans un
      // worklet plutôt que dans le ScriptProcessorNode déprécié.
      MediaStream:'readonly', AudioWorkletNode:'readonly',
      // IntersectionObserver et ImageData : le héros de l'accueil (4.26.0.2)
      // ne joue sa vidéo que s'il est à l'écran, et pose les couleurs que son
      // lecteur relève sur une toile.
      IntersectionObserver:'readonly', ImageData:'readonly',
      // `browser` : le namespace de Firefox, celui qui rend des promesses.
      // Chrome ne le définit pas — d'où les gardes `typeof browser` dans
      // panneau.js et background.js, et d'où sa présence ici.
      browser:'readonly',
      // AbortSignal : le délai des requêtes GQL est un signal (4.33.0.10,
      // AbortSignal.timeout), et non plus un AbortController qu'un minuteur
      // abandonne.
      AbortSignal:'readonly' }
  },
  linterOptions: { reportUnusedDisableDirectives: true },
  plugins: { regexp },
  rules: {
    ...JUSTES, ...LINEAIRES,
    // Les paramètres aussi, après le dernier lu (4.33.0.4) : `args:'none'`
    // laissait passer un paramètre que personne ne lisait. Une exclusion par
    // déstructuration — `({ score, ...h }) => h` — n'en est pas un.
    'no-unused-vars': ['warn', { args:'after-used', ignoreRestSiblings:true, varsIgnorePattern:'^_' }],
    'no-undef': 'error',
    'no-unreachable': 'error',
    'no-dupe-keys': 'error',
    'no-dupe-args': 'error',
    'no-duplicate-case': 'error',
    'no-self-compare': 'warn',
    'no-constant-condition': 'warn',
    'no-empty': ['warn', { allowEmptyCatch: true }],
    'no-fallthrough': 'error',
    'no-cond-assign': 'error',
    'no-sparse-arrays': 'warn',
    'no-func-assign': 'error',
    'no-import-assign': 'error',
    'no-obj-calls': 'error',
    'use-isnan': 'error',
    'valid-typeof': 'error',
    'no-async-promise-executor': 'error',
    'require-atomic-updates': 'warn'
  }
}, {
  // Chargé après panneau.js, dans la même page : il en emprunte ces noms-là.
  files: ['archives-panneau.js'],
  languageOptions: { globals: { API:'readonly', T:'readonly', EN_CADRE:'readonly', idOnglet:'readonly', loginTape:'readonly',
    elt:'readonly', div:'readonly', interrupteur:'readonly' } },
}, {
  // Assemblé ou extrait par le banc : content.js s'y relit deux fois.
  ignores: ['tests/content.test.js', 'tests/_*.mjs', 'dist/**'],
}, {
  /* Le banc et l'outillage, jamais relus par une machine avant la 4.33.0.17.
     Le banc écrit du code qui s'exécute DANS la page : les globales du
     navigateur y sont donc à leur place, à côté de celles de Node. */
  files: ['**/*.mjs', 'tests/*.js'],
  languageOptions: {
    ecmaVersion: 'latest', sourceType: 'module',
    // relireAgenda, fmt, attentesCadre : le panneau, évalué dans sa propre page.
    globals: { ...globals.node, ...globals.browser, chrome: 'readonly', Temporal: 'readonly', ImageDecoder: 'readonly',
               TSE_ADBLOCK_ENABLED: 'readonly', relireAgenda: 'readonly', fmt: 'readonly', attentesCadre: 'readonly',
               React: 'readonly', ReactDOM: 'readonly' },
  },
  linterOptions: { reportUnusedDisableDirectives: true },
  plugins: { regexp },
  rules: {
    ...JUSTES,
    'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error', 'no-duplicate-case': 'error',
    'no-self-compare': 'error', 'no-fallthrough': 'error', 'use-isnan': 'error', 'valid-typeof': 'error',
    'no-async-promise-executor': 'error', 'no-const-assign': 'error', 'no-redeclare': 'error',
    'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
  },
}];
