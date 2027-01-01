/* Les archives de vraies chaînes, sur le vrai YouTube. Les noms viennent de la ligne de commande, jamais du dépôt.
   Rien ici ne juge si la chaîne trouvée est la bonne : c'est écrit, à vous de le dire. */
import { quand } from './ouvrir.mjs';

const ICI = 'https://www.twitch.tv/directory?tse=archives';
/** La page a fini : des vidéos, ou la phrase qui dit pourquoi il n'y en a pas. */
const lue = () => {
  const cartes = document.querySelectorAll('.ta-grille .ta-carte h4, .ta-piste .ta-carte h4').length;
  const vide = document.querySelector('.ta-vide');
  return cartes || vide ? { cartes, vide: vide?.innerText.replace(/\s+/g, ' ') ?? '' } : null;
};

export async function archives(o, ok, noms) {
  const page = await o.ctx.newPage();
  /** La première chaîne qui a des archives. */
  let avec;
  for (const nom of noms) {
    await page.goto(`${ICI}&chaine=${nom}`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await quand(page, lue, null, 40_000);
    // Twitch ne dit sa langue qu'après coup, et la page des archives la suit.
    await page.waitForTimeout(1_200);
    const vu = await page.evaluate(lue);
    const dit = vu?.cartes ? await page.evaluate(() => ({
      chaine: document.querySelector('.ta-entete-gestes a')?.innerText.trim(),
      rayons: [...document.querySelectorAll('.ta-etagere-tete h2')].map((h) => h.innerText),
      derniere: [...(document.querySelector('.ta-carte .ta-texte')?.children ?? [])].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' · '),
    })) : null;
    ok(`${nom} : ses archives se lisent, ou la page dit pourquoi il n’y en a pas`, !!vu, vu ? '' : 'rien en 40 s');
    if (dit) avec ??= nom;
    if (dit) console.log(`      chaîne : ${dit.chaine}\n      listes : ${dit.rayons.join(' | ')}\n      première carte : ${dit.derniere}`);
    else if (vu) console.log(`      ${vu.vide}`);
    await o.photo(page, `archives-${nom}`);
  }

  await page.goto(`${ICI}&onglet=videos`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  const accueil = await quand(page, lue, null, 40_000);
  ok('la page Archives montre les dernières vidéos', !!accueil, accueil ? `${accueil.cartes} cartes ${accueil.vide}` : 'rien en 40 s');
  await o.photo(page, 'archives');
  if (accueil?.cartes) {
    // YouTube refuse parfois de jouer à un navigateur piloté : on demande la vidéo, pas qu'elle avance.
    await page.locator('.ta-grille .ta-carte .ta-image').first().evaluate((a) => a.click());
    const cadre = await quand(page, () => document.querySelector('.ta-lecteur iframe')?.src);
    ok('une vidéo s’ouvre dans le lecteur de YouTube', /^https:\/\/www\.youtube\.com\/embed\/[\w-]{11}/.test(cadre ?? ''), String(cadre));
    const repere = await quand(page, () => !!document.querySelector('.ta-rep input[type=search]'));
    ok('…avec la colonne de Repère à côté', !!repere);
    if (repere) {
      await page.fill('.ta-rep input[type=search]', 'jeu | game');
      const passages = await quand(page, () => document.querySelectorAll('.ta-passage').length);
      console.log(`      « jeu | game », dans les sous-titres : ${passages ?? 'aucun passage (cette vidéo n’en a peut-être pas)'}`);
    }
    await o.photo(page, 'lecture');
  }
  await page.close();

  if (!avec) return;
  // La règle qui protège tout le reste : une chaîne que l'on ne suit pas ne coûte rien à YouTube.
  const onglet = 'a[href*="tse=archives&chaine="]';
  const autre = await o.ctx.newPage();
  // En direct, Twitch retire toute sa rangée d'onglets de la page de la chaîne ; celle des vidéos la garde toujours.
  await autre.goto(`https://www.twitch.tv/${avec}/videos`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  ok(`${avec}, sur sa page Twitch : l’onglet « Archives » est là`, !!await quand(autre, (s) => document.querySelectorAll(s).length, onglet));
  await autre.addInitScript(() => { if (location.hostname === 'www.twitch.tv' && top === window) localStorage.setItem('tse:roster', '{}'); });
  const avant = o.youtube.length;
  await autre.reload({ waitUntil: 'domcontentloaded' });
  await quand(autre, () => document.documentElement.getAttribute('data-tse-boot') === 'pret');
  await autre.waitForTimeout(6_000);
  ok('…et quand on ne suit plus la chaîne : ni onglet, ni demande à YouTube', o.youtube.length === avant && await autre.locator(onglet).count() === 0, `${o.youtube.length - avant} demande(s)`);
  await autre.close();
}
