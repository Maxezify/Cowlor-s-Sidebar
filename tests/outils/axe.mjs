// L'accessibilité, relevée par axe-core sur chaque écran que le banc affiche.
//
//   node tests/outils/lots.mjs --axe                 tout le banc, puis le relevé
//   node tests/outils/lots.mjs --axe --seuls 70,96   quelques scénarios
//
// POURQUOI SUR LE BANC. Un audit d'accessibilité se fait d'ordinaire sur une
// page ouverte à la main : il voit un état sur cent. Le banc, lui, passe par
// la salle, le zapping, l'aperçu, le panneau dans ses quinze vues, l'accueil
// et ses rayons. Avec TSE_AXE, chaque page est relevée juste avant d'être
// fermée : ce que l'extension y a posé, et rien d'autre.
//
// CE QUI EST À NOUS. Les cartes de Twitch portent nos classes sans être nos
// éléments : un défaut n'est retenu que si l'élément fautif, ou l'ancêtre le
// plus proche qui ait une classe ou un identifiant, est le nôtre (« tse- »).
// Dans le panneau, tout est à nous.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/* Ce qu'on ne relève pas, et pourquoi. */
const REGLES = {
  // Mesuré par le banc lui-même (70, 240), sur ce qui est PEINT : dégradés arrêt par arrêt, couches translucides.
  'color-contrast': { enabled: false },
  // La page de Twitch, réduite au banc à ce qu'on y touche, n'a ni repères ni titre : ce n'est pas à nous.
  region: { enabled: false },
  // Tient pour invisible un libellé que le défilement a sorti de la vue : seize réglages accusés à tort, chacun
  // nommé par aria-labelledby. La règle « label », elle, reste : c'est elle qui a trouvé la zone du rapport sans nom.
  'label-title-only': { enabled: false },
};

const relever = async (page) => {
  if (page.isClosed() || !/^(https?|file|chrome-extension):/.test(page.url())) return [];
  await page.evaluate(SOURCE);
  return page.evaluate(async (regles) => {
    const panneau = /panneau\.html/.test(location.pathname);
    const nomme = (e) => /(^|\s)tse-/.test(typeof e.className === 'string' ? e.className : e.className?.baseVal || '') || /^tse-/.test(e.id || '');
    const aNous = (el) => {
      if (panneau) return true;
      for (let e = el; e; e = e.parentElement) {
        if (nomme(e)) return !e.matches('.side-nav-card, [data-a-target], html, body');
        if (e.id || e.getAttribute('class')) return false;
      }
      return false;
    };
    const r = await window.axe.run(document, { resultTypes: ['violations'], rules: regles, elementRef: true, iframes: false });
    /* Deux règles relues. Le bouton d'un <select> personnalisable n'est pas exposé : le <select>, qui l'est, porte le
       nom — vérifié dans l'arbre d'accessibilité de Chromium. Et « le nom contient le texte visible » compare un texte
       recollé sans espaces (« Ouvrir les stories4 ») : on demande que CHAQUE texte visible soit dans le nom. */
    const plat = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
    // La règle ne vise que les noms posés par attribut : on les relit là.
    const nomPose = (el) => (el.hasAttribute('aria-labelledby')
      ? el.getAttribute('aria-labelledby').split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ')
      : el.getAttribute('aria-label') || '');
    const nomIncomplet = (el) => {
      const nom = plat(nomPose(el));
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        const texte = plat(n.data);
        if (texte && n.parentElement.checkVisibility() && !n.parentElement.closest('[aria-hidden="true"]') && !nom.includes(texte)) return true;
      }
      return false;
    };
    const vrai = (id, el) => (id === 'button-name' ? !el.matches('select > button')
      : id === 'label-content-name-mismatch' ? nomIncomplet(el) : true);
    const retenus = r.violations.map((v) => ({ ...v, nodes: v.nodes.filter((n) => n.element && aNous(n.element) && vrai(v.id, n.element)) }));
    return retenus.flatMap((v) => v.nodes.map((n) => ({
      regle: v.id, gravite: n.impact || v.impact, aide: v.help, html: n.html.slice(0, 200),
      // La classe dit QUOI, quel que soit l'exemplaire : c'est la clé du regroupement.
      texte: n.element.textContent.slice(0, 80),
      quoi: `${n.element.localName}${n.element.id ? '#' + n.element.id : ''}${typeof n.element.className === 'string' && n.element.className ? '.' + n.element.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`,
    })));
  }, REGLES);
};

/* Chaque fermeture — d'une page, d'un contexte — passe d'abord par le relevé.
   Une page dont l'horloge est figée ne rendrait jamais la main : dix secondes,
   puis on ferme sans elle, et on le dit. */
export async function poserAxe(browser, noter, scenario) {
  const page = await browser.newPage();
  const P = Object.getPrototypeOf(page), C = Object.getPrototypeOf(page.context());
  await page.close();
  const passer = async (p) => {
    try {
      const v = await Promise.race([relever(p), new Promise((_, non) => { setTimeout(() => non(new Error('délai')), 10_000).unref(); })]);
      for (const x of v) noter({ type: 'axe', scenario: scenario(), ...x });
      noter({ type: 'axe-page', scenario: scenario() });
    } catch (e) { noter({ type: 'axe-muet', scenario: scenario(), raison: String(e.message).split('\n')[0].slice(0, 120) }); }
  };
  const fermerPage = P.close, fermerContexte = C.close;
  P.close = async function (...a) { await passer(this); return fermerPage.apply(this, a); };
  C.close = async function (...a) { for (const p of this.pages()) await passer(p); return fermerContexte.apply(this, a); };
}
