/* Le vrai Twitch, sans compte. L'extension vit de ce que Twitch écrit : quand il change ses pages ou ses
   réponses, c'est ici que cela se voit en premier.

   Sans compte, la barre n'a que « Chaînes live », et l'extension ne travaille que sur « Chaînes suivies ».
   On rebaptise donc la première, avant que l'extension ne la lise : les cartes, elles, sont les vraies. */
import { quand } from './ouvrir.mjs';

const rebaptiser = () => {
  if (location.hostname !== 'www.twitch.tv' || top !== window) return;
  new MutationObserver(() => {
    const s = document.querySelector('#side-nav .side-nav-section[aria-label="Chaînes live"]');
    if (!s) return;
    s.setAttribute('aria-label', 'Chaînes suivies');
    const h = s.querySelector('h3');
    h.textContent = 'Chaînes suivies';
    // La roue du panneau se pose dans l'en-tête que Twitch donne à ses membres.
    h.parentElement.classList.add('side-nav__title');
  }).observe(document, { childList: true, subtree: true });
};

export async function twitch(o, ok) {
  const page = await o.ctx.newPage();
  await page.addInitScript(rebaptiser);
  await page.goto('https://www.twitch.tv/directory', { waitUntil: 'domcontentloaded', timeout: 40_000 });
  const cartes = await quand(page, () => document.querySelectorAll('#side-nav a.side-nav-card__link').length);
  ok('Twitch rend sa barre, et ses cartes s’y reconnaissent', cartes > 3, `${cartes} cartes`);
  ok('l’extension démarre, et lève son voile', !!await quand(page, () => document.documentElement.getAttribute('data-tse-boot') === 'pret' && !!document.getElementById('tse-filter') && !document.body.classList.contains('tse-loading')));

  // L'heure de début, la langue et la catégorie viennent de l'API de Twitch, pas de la page.
  const barre = await quand(page, () => {
    const n = document.querySelectorAll('#side-nav a.side-nav-card__link').length;
    const durees = [...document.querySelectorAll('#side-nav .tse-uptime')].filter((e) => e.textContent.trim()).length;
    const choix = (id) => document.querySelectorAll(`#${id} select option`).length - 1;
    return durees >= n - 1 && choix('tse-lang-dd') > 0 && choix('tse-cat-dd') > 0 ? { durees, langues: choix('tse-lang-dd'), categories: choix('tse-cat-dd') } : null;
  });
  ok('chaque carte a sa durée, et les filtres leurs langues et leurs catégories', !!barre, barre ? `${barre.durees} durées, ${barre.langues} langue(s), ${barre.categories} catégories` : 'rien en 25 s');
  await o.photo(page, 'twitch-suivies');

  await page.locator('#tse-mode-row [data-tse-mode][aria-pressed="false"]').click({ timeout: 10_000 }).catch(() => {});
  const top = await quand(page, () => {
    const vues = [...document.querySelectorAll('#side-nav a.side-nav-card__link')].filter((a) => a.checkVisibility({ visibilityProperty: true }));
    return document.body.classList.contains('tse-global-ready') && vues.length > 8 ? vues.length : null;
  });
  ok('« Top Chaînes » se remplit', !!top, `${top ?? 0} cartes`);
  await o.photo(page, 'twitch-top');

  await page.locator('#tse-roue').click({ timeout: 10_000 }).catch(() => {});
  await quand(page, () => !!document.querySelector('#tse-incruste[open] iframe'), null, 10_000);
  const panneau = page.frames().find((f) => /^chrome-extension:.*\/panneau\.html/.test(f.url()));
  const sections = await panneau?.waitForFunction(() => document.querySelectorAll('.rail-item').length, null, { timeout: 10_000 }).then((h) => h.jsonValue(), () => 0) ?? 0;
  ok('la roue ouvre le panneau, par-dessus Twitch', sections > 5, `${sections} sections`);
  await o.photo(page, 'twitch-panneau');
  await page.close();
}
