// Le navigateur du banc : lequel, et comment il se lance.
import { chromium, firefox } from 'playwright';

/* ── LE MOTEUR EST UN CHOIX, ET IL SE DIT ─────────────────────────────────────
   Ce banc n'a jamais tourné que sur Chromium, alors que le produit est publié
   pour DEUX navigateurs et que la branche Firefox n'est vérifiée que par le
   linter d'AMO et par un manifeste. Tout ce qui distingue Gecko de Blink —
   l'ordre des événements de souris, la mise en page, les API absentes — n'était
   donc éprouvé nulle part.

   `TSE_MOTEUR=firefox npm test` fait tourner les mêmes scénarios sous Gecko.
   Rien n'est adapté ni contourné : si un scénario échoue là-bas, c'est un
   renseignement, pas une gêne — soit le produit s'y comporte autrement, soit
   le harnais tenait pour acquis quelque chose de propre à Blink. Les deux
   méritent d'être sus.

   PREMIÈRE PASSE SOUS FIREFOX : 4.33.0.17, sur les machines de GitHub. 210
   scénarios sur 239 y passaient d'emblée. Les vingt-neuf autres tenaient au
   banc ou à sa machine : pas de carte son, une autre police par défaut, un
   protocole que seul Chromium parle ; et deux défauts du produit sont apparus
   en chemin (241 d et e). Là où le navigateur suit
   vraiment une autre voie — les filtres, 240 a) —, l'assertion juge la voie du
   moteur. Ce qui n'a de sens que sous Chromium — l'extension montée par lui,
   la trace de son compositeur — est déclaré tel, et ne se joue que là
   (cf. scenario(), banc.mjs) : le banc Firefox n'ouvre que Firefox. */
export const MOTEUR = (process.env.TSE_MOTEUR || 'chromium').toLowerCase();
if (!['chromium', 'firefox'].includes(MOTEUR)) {
  console.error(`TSE_MOTEUR inconnu : « ${MOTEUR} » (attendu : chromium ou firefox)`);
  process.exit(2);
}
const LANCEUR = MOTEUR === 'firefox' ? firefox : chromium;
// TSE_CHROMIUM / TSE_FIREFOX forcent un binaire précis, pour les
// environnements où le navigateur est fourni autrement.
const BINAIRE = MOTEUR === 'firefox' ? process.env.TSE_FIREFOX : process.env.TSE_CHROMIUM;
/* HORS DU RÉSEAU (4.33.0.17). Tout ce que le banc sert est servi ici, par
   page.route ; ce qui n'est pas prévu passait par le vrai réseau — le CDN et
   www.twitch.tv, demandés pour de bon sur une machine qui les atteint, et des
   résultats qui changeaient avec elle. Un mandataire sur un port fermé : la
   demande imprévue échoue, tout de suite, partout pareil. La machine
   elle-même reste joignable : le scénario 141 y sert sa page. */
export const SANS_RESEAU = { proxy: { server: 'http://127.0.0.1:9', bypass: '127.0.0.1' } };
/* LA MÊME POLICE PAR DÉFAUT SOUS LES DEUX MOTEURS (4.33.0.17). Les pages du
   banc n'en nomment pas : Chromium prend alors Liberation Serif, Firefox celle
   que son système lui désigne, d'un tiers plus large sur les machines de
   GitHub. Les largeurs mesurées ici compareraient deux polices, pas deux
   moteurs. */
const POLICE = MOTEUR === 'firefox' ? { firefoxUserPrefs: Object.fromEntries(
  ['x-western', 'x-cyrillic', 'x-unicode', 'el', 'th', 'ja', 'ko', 'zh-CN', 'zh-TW', 'zh-HK']
    .map((ecriture) => [`font.name.serif.${ecriture}`, 'Liberation Serif'])) } : {};
/* OUVERT PAR tests/run.mjs, ET PAR LUI SEUL. Lire la liste des scénarios n'ouvre
   donc aucun navigateur ; `browser` prend sa valeur à ce moment-là, dans tous les
   fichiers qui l'importent. */
export let browser = null;
/* CE QUE LE NAVIGATEUR REPROCHE AU CODE DE L'EXTENSION (4.33.0.31). Un
   avertissement ne lève rien : aucun scénario ne le voyait, et Chrome le range
   pourtant parmi les « Erreurs » de l'extension, où l'utilisateur les lit. Ceux
   que Chromium adresse lui-même — sans argument, à la différence d'un
   console.warn — à l'un de nos fichiers sont rendus à `dire`. */
export const surveiller = (dire) => {
  const C = Object.getPrototypeOf(browser), nouveau = C.newContext;
  C.newContext = async function (...a) {
    const ctx = await nouveau.apply(this, a);
    ctx.on('console', (m) => {
      const ou = m.location();
      if (['warning', 'error'].includes(m.type()) && !m.args().length && /\/(content|cadres|adblock)\.test\.js$/.test(ou.url)) {
        dire(`${m.text()} (${ou.url.split('/').pop()}:${ou.lineNumber + 1})`);
      }
    });
    return ctx;
  };
};
export async function ouvrirNavigateur() {
  browser = await LANCEUR.launch({ ...SANS_RESEAU, ...POLICE, ...(BINAIRE ? { executablePath: BINAIRE } : {}) })
    .catch((e) => {
      console.error(`\nImpossible de lancer ${MOTEUR} : ${e.message.split('\n')[0]}`);
      console.error(`Installez-le avec :  npx playwright install ${MOTEUR}`);
      console.error(`ou désignez un binaire par ${MOTEUR === 'firefox' ? 'TSE_FIREFOX' : 'TSE_CHROMIUM'}.\n`);
      process.exit(2);
    });
  return browser;
}
