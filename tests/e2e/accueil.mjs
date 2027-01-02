// La page d'accueil : le héros, « À la une », le Top 15, les rendez-vous,
// l'absence, les rayons.
import { scenario, ok, wait, attendre, nz, erreurDePage } from '../support/banc.mjs';
import { browser, MOTEUR } from '../support/navigateur.mjs';
import { fileText, PIXEL, freshTwitch, hoverLogin, apercuDe } from '../support/pages.mjs';
import {
  RAYONS_ACCUEIL, SUIVIES_ACCUEIL, UNE_ACCUEIL, TOP_ACCUEIL, lecteurAccueil, ouvrirAccueil, plateauAccueil,
  decorEntier, rapportAccueil, opsAccueil,
} from '../support/accueil.mjs';

scenario('215. L\'accueil — inerte ailleurs, posé dans la colonne de Twitch, reposé, retiré', async () => {
  /* a) À « / » SANS LE DÉFILEUR DE L'ACCUEIL — le faux Twitch de tous les
     autres scénarios. Rien ne doit s'y poser ni partir : c'est la garantie
     que les scénarios qui tournent à « / » — la plupart — ne voient pas ce
     module. Mutant — à défaut du défileur, le <body> — : la section se pose
     en tête du faux Twitch, et le Top 15 part. */
  const nu = await ouvrirAccueil({ decor: false });
  await plateauAccueil(nu);
  await wait(nu, 2500);
  const vide = await nu.evaluate(() => ({ section: !!document.getElementById('tse-accueil'),
    ops: window.__calls.filter((c) => c.names.some((n) => /^TseAccueil|^TseTagTop$|^TseCategories$/.test(n))).length }));
  const rNu = await rapportAccueil(nu);
  ok('à « / » sans défileur d\'accueil : aucune section posée', !vide.section && rNu.pose === false, JSON.stringify(rNu.poses));
  ok('…et aucune requête de l\'accueil — ni archive, ni classement', vide.ops === 0, String(vide.ops));
  await nu.close();

  /* b) AILLEURS QU'À « / », le décor posé ne réveille rien : ni section, ni
     observateur. Mutant — `surAccueil` vrai partout — : la section se pose
     sur la page d'une catégorie. */
  const ailleurs = await ouvrirAccueil({ chemin: '/directory' });
  await plateauAccueil(ailleurs);
  await wait(ailleurs, 1500);
  const rAil = await rapportAccueil(ailleurs);
  ok('hors de « / » : ni section, ni observateur', rAil.pose === false && rAil.observe === false && rAil.actif === false,
     JSON.stringify({ pose: rAil.pose, observe: rAil.observe }));
  await ailleurs.close();

  // c) L'ACCUEIL : la section se pose dans la colonne centrale, juste avant le contenu de Twitch.
  const page = await ouvrirAccueil({ visites: { korbek: [1, 2] } });
  await plateauAccueil(page);
  await attendre(page, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 6000);
  const place = await page.evaluate(() => {
    const s = document.getElementById('tse-accueil');
    const c = document.querySelector('[data-a-target="front-page-main-content"]');
    const h = c.querySelector('h2');
    // Le premier bloc QUI SE VOIT : un bloc caché mesure 0 et ne prouve rien.
    const b = s && [...s.querySelectorAll('.tse-acc-titre, .tse-acc-heros')].find((x) => x.getClientRects().length);
    return { avant: !!s && s.nextElementSibling === c, colonne: !!s && s.parentElement.classList.contains('common-centered-column'),
             ecart: b ? Math.round(h.getBoundingClientRect().left - b.getBoundingClientRect().left) : null,
             bloc: b && b.className, pad: s && s.style.paddingInline };
  });
  const r = await rapportAccueil(page);
  ok('la section se pose juste avant le contenu principal de Twitch', place.avant, JSON.stringify(place));
  ok('…dans sa colonne centrale, d\'où elle prend la largeur', place.colonne);
  /* LE HÉROS, LUI, EST EN TÊTE DU DÉFILEUR (4.26.0.3), hors de la colonne :
     « je ne veux aucune marge pour le héros ». Mutant — le héros rendu à la
     section — : il retombe dans la colonne. */
  const tete = await page.evaluate(() => {
    const d = document.querySelector('main .root-scrollable__content'), b = document.getElementById('tse-accueil-heros');
    return { premier: d.firstElementChild === b, horsSection: !!b && !document.getElementById('tse-accueil').contains(b),
             horsColonne: !!b && !b.closest('.common-centered-column') };
  });
  ok('…et le héros en tête du défileur de la page, hors de la section et de la colonne',
     tete.premier && tete.horsSection && tete.horsColonne, JSON.stringify(tete));
  ok('…et le rapport dit l\'ancre et la voie du carrousel : contenu, par repère',
     r.ancre === 'contenu' && r.carrousel.voie === 'repere'
     && r.carrousel.signature === 'div[data-a-target="front-page-carousel"].front-page-carousel',
     JSON.stringify({ ancre: r.ancre, voie: r.carrousel.voie, sig: r.carrousel.signature }));
  /* L'ALIGNEMENT SE MESURE AU PIXEL : le premier titre de Twitch et notre
     premier bloc commencent au même endroit. Mutant — le sélecteur « SEL h2 »
     d'avant le correctif, qui rendait le conteneur lui-même — : écart 24. */
  ok('nos rayons s\'alignent au pixel sur le premier titre de Twitch', place.ecart === 0 && place.pad === '24px',
     JSON.stringify(place));
  /* NOS PROPRES MUTATIONS NE RÉVEILLENT PAS L'OBSERVATEUR — celles du héros
     non plus, qui vit hors de la section (4.26.0.3). Dix retouches dans le
     héros, dix dans la section : aucun réveil de plus, à deux près (la barre
     vit à côté) ; quatre retouches dans les rayons de Twitch : quatre réveils
     — le compteur compte. Mutant — les mutations du héros prises pour celles
     de Twitch — : un réveil par retouche. */
  const retoucher = (sel, n) => page.evaluate(async ([sel, n]) => {
    const avant = window.tse.accueil.rapport().reveils;
    const cible = document.querySelector(sel);
    for (let i = 0; i < n; i++) {
      const x = document.createElement('i');
      cible.append(x);
      await new Promise((r) => setTimeout(r, 220));
      x.remove();
      await new Promise((r) => setTimeout(r, 220));
    }
    return window.tse.accueil.rapport().reveils - avant;
  }, [sel, n]);
  const verifs = { heros: await retoucher('#tse-accueil-heros .tse-acc-heros', 5), section: await retoucher('#tse-accueil', 5),
                   twitch: await retoucher('[data-a-target="front-page-main-content"] .find-me', 2) };
  ok('nos retouches, dans le héros comme dans la section, ne réveillent pas l\'observateur ; celles de Twitch, si',
     verifs.heros <= 2 && verifs.section <= 2 && verifs.twitch >= 4, JSON.stringify(verifs));

  // d) React redessine l'accueil : la section revient d'elle-même.
  await page.evaluate(() => window.__accueilRemonter());
  await attendre(page, () => !!document.getElementById('tse-accueil')
    && document.getElementById('tse-accueil').nextElementSibling
       === document.querySelector('[data-a-target="front-page-main-content"]'), 4000);
  await attendre(page, () => document.querySelector('main .root-scrollable__content').firstElementChild
    === document.getElementById('tse-accueil-heros'), 4000);
  const r2 = await rapportAccueil(page);
  const tete2 = await page.evaluate(() => document.querySelectorAll('#tse-accueil-heros').length);
  ok('l\'accueil redessiné par React : la section est reposée à sa place, et le héros, seul, en tête du défileur',
     r2.pose && r2.reposes >= 1 && tete2 === 1, JSON.stringify({ pose: r2.pose, reposes: r2.reposes, heros: tete2 }));

  /* e) ON QUITTE L'ACCUEIL : la section part, le carrousel revient avec sa
     vidéo, l'observateur s'éteint. Mutant — `retirer` sans `demasquer` — :
     le carrousel reste masqué sous une adresse qui n'est plus l'accueil. */
  await attendre(page, () => !!document.querySelector('.tse-acc-masque'), 3000);
  await page.evaluate(() => history.pushState({}, '', '/korbek'));
  await attendre(page, () => !document.getElementById('tse-accueil'), 3000);
  const parti = await page.evaluate(() => ({ section: !!document.getElementById('tse-accueil'),
    heros: !!document.getElementById('tse-accueil-heros'),
    masque: !!document.querySelector('.tse-acc-masque'), lit: !window.__accueilVideo.paused }));
  const r3 = await rapportAccueil(page);
  ok('en quittant l\'accueil, la section et le héros sont retirés, et l\'observateur éteint',
     !parti.section && !parti.heros && r3.retraits >= 1 && r3.observe === false, JSON.stringify({ ...parti, observe: r3.observe }));
  ok('…et le carrousel est rendu, sa vidéo relancée', !parti.masque && parti.lit && r3.carrousel.reprises >= 1,
     JSON.stringify({ masque: parti.masque, lit: parti.lit, reprises: r3.carrousel.reprises }));
  await page.evaluate(() => history.pushState({}, '', '/'));
  await attendre(page, () => !!document.getElementById('tse-accueil'), 3000);
  ok('de retour sur « / », la section revient', (await rapportAccueil(page)).pose);

  // f) Le réglage maître : coupé, l'accueil est celui de Twitch ; rallumé, tout revient.
  await page.evaluate(() => window.tse.options.poser('accueil', false));
  await attendre(page, () => !document.getElementById('tse-accueil'), 3000);
  const coupe = await page.evaluate(() => ({ section: !!document.getElementById('tse-accueil'),
    heros: !!document.getElementById('tse-accueil-heros'), masque: !!document.querySelector('.tse-acc-masque') }));
  ok('« Enrichir l\'accueil » coupé : plus de section, plus de héros, plus de carrousel masqué',
     !coupe.section && !coupe.heros && !coupe.masque, JSON.stringify(coupe));
  await page.evaluate(() => window.tse.options.poser('accueil', true));
  await attendre(page, () => !!document.getElementById('tse-accueil') && !!document.querySelector('.tse-acc-masque'), 3000);
  ok('…rallumé : la section et le héros reviennent', (await rapportAccueil(page)).pose);
  await page.close();

  /* g) SANS LE REPÈRE DU CONTENU, l'ancre retombe sur le carrousel : la
     section le suit immédiatement. */
  const sansContenu = await ouvrirAccueil({ decor: { contenu: false }, options: { accueilTete: 'twitch' } });
  await plateauAccueil(sansContenu);
  await attendre(sansContenu, () => !!document.getElementById('tse-accueil'), 6000);
  const gp = await sansContenu.evaluate(() => document.getElementById('tse-accueil')?.previousElementSibling
    ?.getAttribute('data-a-target'));
  const rg = await rapportAccueil(sansContenu);
  ok('sans repère du contenu, la section suit le carrousel', gp === 'front-page-carousel' && rg.ancre === 'carrousel',
     JSON.stringify({ avant: gp, ancre: rg.ancre }));
  await sansContenu.close();

  /* NI REPÈRE DU CONTENU, NI CARROUSEL : la section descend les enveloppes à
     enfant unique et se pose en tête du conteneur des rayons ; le héros, en
     tête du défileur, n'y compte pas (4.26.0.3). La page bouge ensuite : la
     section reste où elle est. Mutant — le héros compté dans le conteneur — :
     à la vérification suivante, la section remonte en tête du défileur, hors
     de la colonne. */
  const nue = await ouvrirAccueil({ decor: { contenu: false, carrousel: 'aucun' }, visites: { korbek: [1, 2] } });
  await plateauAccueil(nue);
  await attendre(nue, () => !!document.getElementById('tse-accueil')
    && !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 6000);
  const lireNue = () => nue.evaluate(() => {
    const s = document.getElementById('tse-accueil'), r = window.tse.accueil.rapport();
    return { colonne: !!s.closest('.common-centered-column'), premier: s.parentElement.firstElementChild === s,
             heros: document.querySelector('main .root-scrollable__content').firstElementChild?.id,
             ancre: r.ancre, reveils: r.reveils };
  });
  const n1 = await lireNue();
  await nue.evaluate(() => document.querySelector('.find-me').append(document.createElement('i')));
  await attendre(nue, (v) => window.tse.accueil.rapport().reveils > v, 3000, n1.reveils);
  await wait(nue, 400);   // la vérification suit le réveil de 150 ms
  const n2 = await lireNue();
  ok('ni repère du contenu, ni carrousel : la section en tête du conteneur des rayons, dans la colonne, et elle y reste quand la page bouge ; le héros en tête du défileur',
     [n1, n2].every((n) => n.colonne && n.premier && n.heros === 'tse-accueil-heros' && n.ancre === 'conteneur')
     && n2.reveils > n1.reveils, JSON.stringify({ n1, n2 }));
  await nue.close();

  /* h) LA LANGUE DE TWITCH ARRIVE APRÈS LA SECTION : elle se réécrit entière.
     SIGNALÉ, CAPTURE À L'APPUI : un accueil français portait « Your followed
     channels, live » au-dessus d'un héros qui disait « Votre chaîne n°1 en
     direct ». La section était écrite avant que la langue ne soit établie
     (cf. refreshLanguage) ; ses titres ne suivaient pas, le héros si —
     reconstruit. Ici, Twitch passe à l'allemand sous nos yeux, puis revient ;
     le titre lu est celui du premier rayon, « À la une » depuis la 4.32.0.3.
     Mutant — la section qui ne se réécrit pas — : le titre reste français. */
  const langue = await ouvrirAccueil({ visites: { korbek: [1] } });
  await plateauAccueil(langue);
  await attendre(langue, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])')
    && !document.querySelector('#tse-accueil .tse-acc-rayon--une').hidden, 6000);
  const lireLangue = () => langue.evaluate(() => {
    const s = document.getElementById('tse-accueil');
    return { aria: s.getAttribute('aria-label'), suivis: s.querySelector('.tse-acc-rayon--une .tse-acc-titre span').textContent,
             surtitre: document.querySelector('#tse-accueil-heros .tse-acc-surtitre')?.textContent, direct: s.querySelector('.tse-acc-carte .tse-acc-direct')?.textContent,
             avant: s.nextElementSibling === document.querySelector('[data-a-target="front-page-main-content"]'),
             // Le héros, hors de la section, se réécrit avec elle : un seul, toujours en tête du défileur.
             heros: document.querySelectorAll('#tse-accueil-heros').length,
             herosTete: document.querySelector('main .root-scrollable__content').firstElementChild?.id === 'tse-accueil-heros',
             relangues: window.tse.accueil.rapport().relangues };
  });
  const fr = await lireLangue();
  await langue.evaluate(() => {
    document.documentElement.lang = 'de';
    document.querySelector('[aria-label="Chaînes suivies"]').setAttribute('aria-label', 'Kanäle, denen du folgst');
  });
  await attendre(langue, () => document.querySelector('#tse-accueil .tse-acc-rayon--une .tse-acc-titre span')?.textContent
    === 'Empfohlen', 8000);
  const de = await lireLangue();
  ok('Twitch change de langue : la section se réécrit entière dans la nouvelle, à sa place',
     fr.suivis === 'À la une' && de.suivis === 'Empfohlen'
     && de.surtitre === 'Dein Kanal Nr. 1, live' && de.aria === 'Ergänzungen von Cowlor\'s Sidebar auf der Startseite' && de.avant
     && de.heros === 1 && de.herosTete && de.relangues === fr.relangues + 1, JSON.stringify({ fr, de }));
  await langue.evaluate(() => {
    document.documentElement.lang = 'fr';
    document.querySelector('[aria-label="Kanäle, denen du folgst"]').setAttribute('aria-label', 'Chaînes suivies');
  });
  await attendre(langue, () => document.querySelector('#tse-accueil .tse-acc-rayon--une .tse-acc-titre span')?.textContent
    === 'À la une', 8000);
  ok('…et revient au français avec elle', (await lireLangue()).surtitre === 'Votre chaîne n°1 en direct');
  await langue.close();
});

scenario('216. Le héros et le carrousel — la chaîne que vous regardez le plus, une vidéo arrêtée, trois réglages', async () => {
  /* a) LE HÉROS EST LA PLUS REGARDÉE, PAS LA PLUS VUE. Korbek a trois visites
     récentes et 2 310 spectateurs ; Nyxaria une visite de deux jours et
     18 234. Mutant — l'ordre par audience — : Nyxaria en tête. */
  const page = await ouvrirAccueil({ visites: { korbek: [1, 3, 5], nyxaria: [48] } });
  await plateauAccueil(page);
  await attendre(page, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 6000);
  const vue = () => page.evaluate(() => {
    const h = document.querySelector('#tse-accueil-heros .tse-acc-heros');
    const car = document.querySelector('[data-a-target="front-page-carousel"]');
    return { heros: h && !h.hidden ? h.dataset.tseCle : null, nom: h?.querySelector('.tse-acc-heros-nom')?.textContent,
             surtitre: h?.querySelector('.tse-acc-surtitre')?.textContent,
             image: h?.querySelector('.tse-acc-heros-img')?.getAttribute('src') || '',
             carrousel: car ? getComputedStyle(car).display : 'absent', lit: !window.__accueilVideo.paused,
             pauses: window.__accueilPauses || 0, abo: !!h && !h.querySelector('.tse-acc-heros-abo')?.hidden };
  });
  const v1 = await vue();
  /* Aucun abonnement connu ici : pas de pastille d'ancienneté (cf. i).
     Mutant — la pastille posée sans ancienneté connue. */
  ok('en tête : la chaîne suivie que vous regardez le plus, pas la plus regardée de Twitch',
     v1.heros === 'korbek' && v1.nom === 'Korbek' && v1.surtitre === 'Votre chaîne n°1 en direct' && !v1.abo, JSON.stringify(v1));
  /* Le carrousel MASQUÉ ET ARRÊTÉ : la publicité « headliner » qu'il porte
     part avec lui. Mutant — masquer sans `pause()` — : la vidéo joue cachée. */
  ok('le carrousel de Twitch est masqué, et sa vidéo arrêtée', v1.carrousel === 'none' && !v1.lit && v1.pauses >= 1,
     JSON.stringify(v1));
  // b) Twitch relance sa vidéo : elle est arrêtée aussitôt. Mutant — l'écoute de `play` sans capture.
  await page.evaluate(() => window.__accueilVideo.play());
  const v2 = await vue();
  ok('une vidéo du carrousel masqué que Twitch relance est arrêtée aussitôt', !v2.lit && v2.pauses === v1.pauses + 1,
     JSON.stringify({ avant: v1.pauses, apres: v2.pauses, lit: v2.lit }));
  /* c) L'IMAGE SE RELIT : une adresse qui change de tranche (1,5 s au banc, la
     minute au vrai), et la nouvelle ne remplace l'ancienne qu'une fois
     chargée. C'est elle qui tient l'écran avant la vidéo, et sans elle. */
  const t0 = v1.image;
  await attendre(page, (a) => document.querySelector('#tse-accueil-heros .tse-acc-heros-img')?.getAttribute('src') !== a, 5000, t0);
  const v3 = await vue();
  ok('l\'image du héros se relit — 1280 × 720, une autre tranche', /live_user_korbek-1280x720\.jpg\?_=\d+$/.test(v3.image)
     && v3.image !== t0, JSON.stringify({ avant: t0, apres: v3.image }));
  /* LA VIDÉO, PAR LE FILET : ce lecteur-ci n'a pas de pont (la page « x » du
     faux Twitch), aucune première image ne s'annonce — il se dévoile donc un
     instant après son `load`, comme l'aperçu. Le cas du pont est en j). */
  await attendre(page, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video[data-tse-loaded="true"]'), 8000);
  const rc = (await rapportAccueil(page)).heros.video;
  ok('…et sa vidéo, sans pont dans le lecteur, se dévoile par le filet, après le chargement',
     rc.poses === 1 && rc.filets === 1 && rc.premieres === 0 && rc.devoilee, JSON.stringify(rc));
  // d) Korbek coupe : le suivant par les visites prend la tête.
  await page.evaluate(() => { window.__fx.korbek = null; });
  await attendre(page, () => document.querySelector('#tse-accueil-heros .tse-acc-heros')?.dataset.tseCle === 'nyxaria', 8000);
  ok('la chaîne en tête coupe : la suivante par les visites prend sa place', (await vue()).heros === 'nyxaria');
  /* e) PLUS AUCUNE CHAÎNE VISITÉE EN DIRECT (4.32.0.1) : la bannière prend la
     première de « Vos chaînes suivies en direct » — Velmoria, jamais
     visitée —, et le rapport dit qu'elle la tient du repli. Jusqu'à la
     4.32.0, le carrousel revenait ici, et la bannière manquait : signalé,
     rapport à l'appui (« heros.sansVisite true »). Mutant — l'ancienne
     règle, une visite exigée — : pas de héros, le carrousel revient. */
  await page.evaluate(() => { window.__fx.nyxaria = null; });
  await attendre(page, () => document.querySelector('#tse-accueil-heros .tse-acc-heros')?.dataset.tseCle === 'velmoria', 8000);
  const v4 = await vue();
  const r4 = await rapportAccueil(page);
  ok('aucune suivie visitée en direct : la bannière prend la première du rayon, et le carrousel reste masqué',
     v4.heros === 'velmoria' && v4.carrousel === 'none' && !v4.lit && r4.heros.sansVisite === true,
     JSON.stringify({ ...v4, r: r4.heros }));
  /* …et plus AUCUNE suivie en direct : alors seulement le carrousel revient,
     et sa vidéo avec lui. */
  await page.evaluate(() => { window.__fx.velmoria = null; });
  await attendre(page, () => getComputedStyle(document.querySelector('[data-a-target="front-page-carousel"]')).display !== 'none', 8000);
  const v4b = await vue();
  const r4b = await rapportAccueil(page);
  ok('…plus aucune suivie en direct : pas de héros, le carrousel revient et rejoue',
     v4b.heros === null && v4b.carrousel !== 'none' && v4b.lit && r4b.heros.sansVisite === false,
     JSON.stringify({ ...v4b, r: r4b.heros }));
  // f) « Rien » : ni héros ni carrousel ; « Comme Twitch » : le carrousel, toujours.
  await page.evaluate(() => window.tse.options.poser('accueilTete', 'rien'));
  await attendre(page, () => getComputedStyle(document.querySelector('[data-a-target="front-page-carousel"]')).display === 'none', 3000);
  const v5 = await vue();
  ok('« Rien » : le carrousel est retiré et sa vidéo arrêtée, sans héros', v5.carrousel === 'none' && !v5.lit && v5.heros === null,
     JSON.stringify(v5));
  await page.evaluate(() => { window.__fx.korbek = { id: '12', createdAt: new Date(Date.now() - 42 * 60_000).toISOString(),
    viewers: 2310, game: 'Just Chatting', tags: ['Français'], title: 'On discute de tout' };
    window.tse.options.poser('accueilTete', 'twitch'); });
  await wait(page, 1500);
  const v6 = await vue();
  ok('« Comme Twitch » : le carrousel reste, même avec une suivie visitée en direct', v6.carrousel !== 'none' && v6.lit && v6.heros === null,
     JSON.stringify(v6));
  await page.close();

  /* g) LE CARROUSEL SANS REPÈRE se reconnaît à sa forme : le bloc qui porte la
     vidéo, avec plus de six cartes de rayon hors de lui. Mutant — remonter de
     la vidéo à la première carte rencontrée — : on ne masque que le lecteur. */
  const forme = await ouvrirAccueil({ decor: { carrousel: 'forme' }, visites: { korbek: [1] } });
  await plateauAccueil(forme);
  await attendre(forme, () => !!document.querySelector('.tse-acc-masque'), 6000);
  const rf = await rapportAccueil(forme);
  const masque = await forme.evaluate(() => document.querySelector('.tse-acc-masque')?.className);
  ok('sans repère, le carrousel est reconnu à sa forme — et masqué en entier', rf.carrousel.voie === 'forme'
     && rf.carrousel.signature === 'div.bloc-sans-nom' && /bloc-sans-nom/.test(masque || ''), JSON.stringify({ ...rf.carrousel, masque }));
  await forme.close();
  /* h) SANS PREUVE, RIEN N'EST MASQUÉ : un seul rayon de trois cartes, et un
     bloc vidéo sans repère. Mutant — le seuil à trois cartes — : la vidéo
     s'arrête sur une page dont rien ne dit que c'est l'accueil complet. */
  const maigre = await ouvrirAccueil({ decor: { carrousel: 'forme', rayons: [['Seul', ['lima', 'mike', 'oscar']]] },
                                      visites: { korbek: [1] } });
  await plateauAccueil(maigre);
  await attendre(maigre, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 6000);
  const rm = await rapportAccueil(maigre);
  const vm = await maigre.evaluate(() => ({ masque: !!document.querySelector('.tse-acc-masque'), lit: !window.__accueilVideo.paused }));
  ok('sans preuve de forme : la voie dit « introuvable », rien n\'est masqué, la vidéo joue',
     rm.carrousel.voie === 'introuvable' && !vm.masque && vm.lit, JSON.stringify({ voie: rm.carrousel.voie, ...vm }));
  await maigre.close();

  /* i) LE PANNEAU, SUR TOUTE LA LARGEUR (4.26.0.2, bord à bord en 4.26.0.3). Signalé, captures à
     l'appui : à 1920 × 1080 le héros prenait toute la largeur, « mais en
     2560 × 1440 il y a des marges ». Il tenait son format, 18:5, et sa hauteur
     plafonnée à 440 px lui imposait donc une largeur — 1 584 px. Il prend
     désormais la largeur de la colonne, et sa hauteur suit cette largeur. Ce
     qu'il garde de la maquette : la vidéo à droite, à hauteur du panneau et à
     son format, la même scène floutée derrière — en miroir à gauche —, le
     texte à gauche, blanc. Mutants — l'ancien format rendu au cadre (des
     marges à 2560) ; l'image étirée sur toute la largeur.
     PUIS : « en 1440, il y a encore des marges ». Le panneau prenait la
     colonne de Twitch, centrée et bornée à grande largeur : il est
     désormais en tête du défileur, de la barre latérale au bord de la
     fenêtre, collé sous la barre du haut, sans coin arrondi. La colonne du
     faux accueil est donc bornée ici, comme la vraie (1 800 px, centrée) :
     à 2560, ce qui s'y pose a des marges, le héros non — et les rayons, eux,
     restent alignés dans la colonne. Mutant — le héros rendu à la section. */
  const pano = await ouvrirAccueil({ decor: { colonneMax: 1800 }, visites: { korbek: [1, 3] }, abos: { korbek: 14 } });
  /* KORBEK À LA PLACE QUE SES SPECTATEURS LUI DONNENT (4.33.0.13). Il était
     troisième du classement à 34 000, et 2 310 en direct : la lecture en
     direct, plus fraîche, l'en faisait tomber quelques secondes plus tard —
     onzième, hors du Top 10 —, et le banc lisait la place dans l'instant
     d'avant. Ici, treizième à 4 000 dans le classement, et toujours
     treizième à 2 310 : la place ne dépend plus de qui répond le premier. */
  await plateauAccueil(pano, { top: ['zephyr', 'aldric', 'mirelle', 'tavor', 'solenne', 'brune', 'ildor', 'quill', 'ombre', 'faelan',
                                     'gaspard', 'hestia', 'korbek', 'iliane', 'jorvik', 'kaelis'] });
  await attendre(pano, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden]) .tse-acc-heros-rang:not([hidden])'), 10_000);
  const mesurer = () => pano.evaluate(() => {
    const q = (sel) => document.querySelector('#tse-accueil-heros ' + sel);
    const d = document.querySelector('main .root-scrollable__content'), rd = d.getBoundingClientRect();
    const h = q('.tse-acc-heros-cadre').getBoundingClientRect(), m = q('.tse-acc-heros-media').getBoundingClientRect();
    const t = q('.tse-acc-heros-infos').getBoundingClientRect();
    const reflet = [...document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-reflet img')];
    return { plein: d.clientWidth, gauche: Math.round(h.left - rd.left - d.clientLeft),
             dessus: Math.round(h.top - rd.top - d.clientTop + d.scrollTop),
             rayon: getComputedStyle(q('.tse-acc-heros-cadre')).borderTopLeftRadius,
             l: Math.round(h.width), h: Math.round(h.height), vh: innerHeight,
             ml: Math.round(m.width), mh: Math.round(m.height), droite: Math.round(h.right - m.right), haut: Math.round(m.top - h.top),
             texte: Math.round(t.left - h.left), texteFin: Math.round(t.right - h.left),
             reflet: reflet.map((x) => (x.getAttribute('src') || '').replace(/\?.*$/, '')),
             miroir: reflet.map((x) => getComputedStyle(x).transform),
             flou: getComputedStyle(q('.tse-acc-heros-fond')).filter, nom: getComputedStyle(q('.tse-acc-heros-nom')).color,
             choix: !!q('.tse-acc-heros-choix, .tse-acc-seg'),
             colonne: Math.round(document.querySelector('.common-centered-column').getBoundingClientRect().width),
             section: (() => { const c = document.querySelector('.common-centered-column').getBoundingClientRect();
               const s = document.getElementById('tse-accueil').getBoundingClientRect();
               return Math.round(s.left - c.left) === 0 && Math.round(c.right - s.right) === 0; })() };
  });
  // La hauteur que la feuille promet : 18:5 de la largeur, entre 320 et 720 px, trois cinquièmes de la fenêtre au plus.
  const hauteurDue = (g) => Math.max(320, Math.min(g.l * 0.2778, g.vh * 0.6, 720));
  const geo = await mesurer();
  ok('le panneau prend toute la largeur de la page, bord à bord et collé en haut, et sa hauteur la suit (18:5, de 320 à 720 px)',
     geo.l === geo.plein && geo.gauche === 0 && geo.dessus === 0 && geo.rayon === '0px'
     && Math.abs(geo.h - hauteurDue(geo)) <= 1, JSON.stringify(geo));
  ok('…la vidéo à droite, à hauteur du panneau et à son format 16:9',
     geo.mh === geo.h && Math.abs(geo.ml - geo.mh * 16 / 9) <= 2 && geo.droite === 0 && geo.haut === 0 && geo.ml < geo.l,
     JSON.stringify(geo));
  ok('…le même direct, flouté, derrière tout le cadre et en miroir vers le texte ; le texte à gauche, en blanc, avant la vidéo',
     geo.reflet.length === 2 && geo.reflet.every((u) => u === 'https://static-cdn.jtvnw.net/previews-ttv/live_user_korbek-320x180.jpg')
     && geo.miroir[0] === 'matrix(-1, 0, 0, 1, 0, 0)' && geo.miroir[1] === 'none' && /blur\(/.test(geo.flou)
     && geo.texte >= 24 && geo.texte <= 56 && geo.texteFin <= geo.l - geo.ml * 0.76 && geo.nom === 'rgb(255, 255, 255)',
     JSON.stringify(geo));
  /* Le choix de la tête posé en haut à droite en 4.26.0.1 est retiré, à la
     demande : il se fait dans « Réglages » (cf. f). */
  ok('…et plus de choix de la tête dans le bandeau', !geo.choix);
  await pano.setViewportSize({ width: 2560, height: 1440 });
  await attendre(pano, (l) => document.querySelector('#tse-accueil-heros .tse-acc-heros-cadre').getBoundingClientRect().width > l + 600, 4000, geo.l);
  const geo2 = await mesurer();
  ok('à 2560 × 1440, aucune marge : toute la largeur encore, et plus haut — la colonne bornée, les rayons dedans',
     geo2.l === geo2.plein && geo2.gauche === 0 && geo2.colonne === 1800 && geo2.plein > geo2.colonne + 400 && geo2.section
     && geo2.dessus === 0 && geo2.l > 2000
     && Math.abs(geo2.h - hauteurDue(geo2)) <= 1 && geo2.h > geo.h && geo2.mh === geo2.h && geo2.droite === 0, JSON.stringify(geo2));
  await pano.setViewportSize({ width: 1600, height: 1000 });
  /* CE QUE DIT LA LIGNE DU DESSOUS : la catégorie, l'audience, depuis quand,
     et la place au Top 15 — que le classement exact de l'accueil donne, ici
     la treizième. Mutant — la place lue avant que le Top 15 ne soit peint —
     ne change rien qu'on voie : on éprouve la place, pas l'ordre. */
  const ligne = await pano.evaluate(() => ({
    meta: [...document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-meta > span')].map((x) => (x.hidden ? null : x.textContent)),
    l1: [...document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-l1 > span')].map((x) => x.textContent),
    abo: (() => { const a = document.querySelector('#tse-accueil-heros .tse-acc-heros-abo'); return a.hidden ? null : a.textContent; })(),
  }));
  ok('…la ligne du direct, la catégorie dans la langue de Twitch : « Discussions · 2,3 k spectateurs · en direct depuis 42m · N°13 du Top 15 »',
     ligne.meta[0] === 'Discussions' && nz(ligne.meta[1] || '') === '2,3 k spectateurs'
     && /^en direct depuis 4\dm$/.test(ligne.meta[2] || '') && ligne.meta[3] === 'N°13 du Top 15'
     && JSON.stringify(ligne.l1) === '["Live","Votre chaîne n°1 en direct"]', JSON.stringify(ligne));
  /* L'ANCIENNETÉ D'ABONNEMENT, connue, dans l'or de l'aperçu ; et elle suit
     le réglage du badge d'abonnement. Mutant — la règle CSS du badge
     éteint oubliée — : la pastille reste quand le badge est coupé. */
  const sansBadge = await pano.evaluate(async () => {
    window.tse.options.poser('badges', ['sub']);
    await new Promise((r) => setTimeout(r, 50));
    return getComputedStyle(document.querySelector('#tse-accueil-heros .tse-acc-heros-abo')).display;
  });
  await pano.evaluate(() => window.tse.options.poser('badges', []));
  ok('…l\'ancienneté d\'abonnement, « Abonné • 14 MOIS », qui suit le réglage du badge d\'abonnement',
     ligne.abo === 'Abonné • 14 MOIS' && sansBadge === 'none', JSON.stringify({ abo: ligne.abo, sansBadge }));
  await pano.close();

  /* j) LA VIDÉO DU HÉROS (4.26.0.2) : « d'abord une image, ensuite la vidéo,
     avec l'antipub » — le comportement de l'aperçu au survol, demandé tel
     quel. Le lecteur porte le nom de l'aperçu : l'anti-pub et le pont s'y
     éveillent ; il reste invisible jusqu'à la première image ; puis il
     relève ses couleurs, et le fond les reprend, en miroir — « comme si il y
     avait une continuité du live sur l'ensemble du héros ». Mutants — le nom
     jamais posé (ni anti-pub ni pont, le filet dévoile) ; la vidéo dévoilée
     dès sa pose ; l'ambiance jamais demandée ; le miroir oublié. */
  const film = await ouvrirAccueil({ visites: { korbek: [1, 3] }, options: { accueilTop: false, accueilDebut: false },
                                     lecteur: lecteurAccueil() });
  await film.evaluate(() => {
    window.__pontHeros = [];
    addEventListener('message', (e) => { if (typeof e.data?.tse === 'string' && e.origin === 'https://player.twitch.tv') window.__pontHeros.push(e.data.tse); });
  });
  await plateauAccueil(film);
  await attendre(film, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 8000);
  const pose = await film.evaluate(() => {
    const f = document.querySelector('#tse-accueil-heros .tse-acc-heros-video');
    const u = new URL(f.src);
    return { nom: f.name, dans: f.parentElement.className, avantLien: f.nextElementSibling?.className,
             p: Object.fromEntries(u.searchParams), hote: u.host, allow: f.getAttribute('allow'),
             cache: f.getAttribute('aria-hidden'), tab: f.tabIndex, charge: f.dataset.tseLoaded ?? null,
             opacite: getComputedStyle(f).opacity, clics: getComputedStyle(f).pointerEvents,
             image: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-img')?.getAttribute('src') };
  });
  ok('le héros pose le lecteur de l\'aperçu : son nom, muet, sans contrôles, en lecture automatique, en 720p60',
     pose.nom === 'tse-apercu' && pose.hote === 'player.twitch.tv' && pose.p.channel === 'korbek' && pose.p.parent === 'twitch.tv'
     && pose.p.muted === 'true' && pose.p.controls === 'false' && pose.p.autoplay === 'true' && pose.p.quality === '720p60'
     && pose.allow === 'autoplay; encrypted-media' && pose.dans === 'tse-acc-heros-media' && pose.avantLien === 'tse-acc-heros-lien',
     JSON.stringify(pose));
  ok('…d\'abord l\'image : la vidéo est posée invisible, sans prendre ni clic ni focus',
     pose.image && pose.charge === null && pose.opacite === '0' && pose.clics === 'none' && pose.cache === 'true' && pose.tab === -1,
     JSON.stringify(pose));
  await attendre(film, () => document.querySelector('#tse-accueil-heros .tse-acc-heros-video')?.dataset.tseLoaded === 'true', 8000);
  const cadreHeros = () => film.frames().find((x) => x.url().includes('channel=korbek'));
  const anti = await cadreHeros()?.evaluate(() => ({ nom: window.name, anti: typeof window.twitchAdSolutionsVersion,
    worker: /\[native code\]/.test(String(window.Worker)) })).catch(() => null);
  const rj = (await rapportAccueil(film)).heros;
  ok('…ensuite la vidéo, à sa première image annoncée par le pont, et l\'anti-pub actif dans son lecteur',
     rj.video.premieres === 1 && rj.video.filets === 0 && !!anti && anti.nom === 'tse-apercu' && anti.anti === 'number'
     && anti.worker === false, JSON.stringify({ video: rj.video, anti }));
  await attendre(film, () => window.tse.accueil.rapport().heros.ambiance.images >= 2, 8000);
  const amb = await film.evaluate(() => {
    const t = document.querySelector('#tse-accueil-heros .tse-acc-heros-ambiance--dessus');
    if (!t) return null;
    const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data;
    const teinte = (x, y) => { const i = (y * t.width + x) * 4; return d[i] > d[i + 2] + 60 ? 'rouge' : d[i + 2] > d[i] + 60 ? 'bleu' : 'autre'; };
    return { w: t.width, h: t.height, vues: document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-ambiance--vue').length,
             x0: teinte(0, 4), x15: teinte(15, 4), x16: teinte(16, 4), x31: teinte(31, 4),
             opaque: [...Array(t.width * t.height)].every((_, k) => d[k * 4 + 3] === 255) };
  });
  const ra = (await rapportAccueil(film)).heros.ambiance;
  /* LE MIROIR : la moitié droite de la toile tombe sous la vidéo, la moitié
     gauche s'étend vers le texte. Au bord de la vidéo (x = 15 | 16), la même
     colonne de pixels des deux côtés — le rouge de la gauche du direct. */
  ok('…l\'ambiance : le lecteur relève ses couleurs chaque seconde, et le fond les reprend en miroir, sans couture',
     ra.demandes === 1 && ra.images >= 2 && ra.rejets === 0 && !!amb && amb.w === 32 && amb.h === 9 && amb.vues >= 1 && amb.opaque
     && amb.x0 === 'bleu' && amb.x15 === 'rouge' && amb.x16 === 'rouge' && amb.x31 === 'bleu'
     && (await film.evaluate(() => window.__pontHeros.filter((m) => m === 'tse:ambiance-px').length)) >= 2,
     JSON.stringify({ ra, amb }));
  /* CE QUI ARRIVE EST VÉRIFIÉ AVANT D'ÊTRE LU. Du lecteur, une image aux
     dimensions hors bornes est écartée et comptée ; d'un AUTRE lecteur de
     Twitch posé dans la page — même origine, autre fenêtre —, une image bien
     formée, toute verte, n'est même pas lue. Mutants — les bornes ôtées ; la
     source non vérifiée. */
  const avantFaux = (await rapportAccueil(film)).heros.ambiance;
  await cadreHeros().evaluate(() => parent.postMessage({ tse: 'tse:ambiance-px', w: 99, h: 9, px: new Uint8ClampedArray(12) }, '*'));
  await film.evaluate(() => new Promise((r) => {
    const f = document.createElement('iframe');
    f.src = 'https://player.twitch.tv/?channel=intrus&parent=twitch.tv';
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:200px;height:120px';
    f.onload = r;
    document.body.appendChild(f);
  }));
  await film.frames().find((x) => x.url().includes('channel=intrus')).evaluate(() => {
    const px = new Uint8ClampedArray(16 * 9 * 4);
    for (let i = 0; i < px.length; i += 4) { px[i + 1] = 255; px[i + 3] = 255; }
    parent.postMessage({ tse: 'tse:ambiance-px', w: 16, h: 9, px }, '*');
  });
  await wait(film, 300);
  const faux = await film.evaluate(() => {
    const vert = [...document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-ambiance')].some((t) => {
      const d = t.getContext('2d').getImageData(0, 0, t.width || 1, t.height || 1).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 200 && d[i] < 60 && d[i + 2] < 60) return true;
      return false;
    });
    return { vert, ...window.tse.accueil.rapport().heros.ambiance };
  });
  ok('…une image hors bornes du lecteur est écartée ; celle d\'un autre lecteur n\'est pas lue',
     faux.rejets === avantFaux.rejets + 1 && !faux.vert, JSON.stringify({ avant: avantFaux, faux }));
  /* UNE LECTURE FALSIFIÉE SE TAIT (4.33.0.5). « La couleur de fond à gauche
     sur le héros bug — seulement sur Firefox » : sa protection contre le
     pistage par empreinte falsifie la lecture d'une toile, et le fond peignait
     des couleurs au hasard. Le lecteur relit d'abord un motif connu : faux,
     il le dit une fois et se tait ; rien n'est peint, l'image floutée du
     direct reste. Mutants — le motif jamais relu (des bandes au hasard) ; le
     pont qui continue après l'avoir dit. */
  const faussee = await ouvrirAccueil({ visites: { korbek: [1, 3] }, options: { accueilTop: false, accueilDebut: false },
                                        lecteur: lecteurAccueil({ faussee: true }) });
  await faussee.evaluate(() => {
    window.__pontHeros = [];
    addEventListener('message', (e) => { if (typeof e.data?.tse === 'string' && e.origin === 'https://player.twitch.tv') window.__pontHeros.push(e.data.tse); });
  });
  await plateauAccueil(faussee);
  await attendre(faussee, () => window.tse.accueil.rapport().heros.ambiance.faussees >= 1, 8000);
  await wait(faussee, 2500);
  const fa = await faussee.evaluate(() => ({ ...window.tse.accueil.rapport().heros.ambiance,
    px: window.__pontHeros.filter((m) => m === 'tse:ambiance-px').length,
    vues: document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-ambiance--vue').length,
    image: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-reflet img')?.getAttribute('src') }));
  ok('…une lecture de toile falsifiée (la protection de Firefox contre le pistage) : le lecteur le dit une fois et se tait, le fond garde l\'image du direct',
     fa.demandes === 1 && fa.faussees === 1 && fa.images === 0 && fa.rejets === 0 && fa.px === 1 && fa.vues === 0 && fa.image,
     JSON.stringify(fa));
  await faussee.close();
  /* j') LA QUALITÉ DU DIRECT (4.32.0.1, « augmente la qualité du stream
     présenté sur la bannière »). L'URL n'est qu'une préférence que
     l'adaptation de débit passe : le héros dit à son lecteur la hauteur que
     la vidéo remplit, en pixels d'écran, et le pont y pose la qualité par
     l'instance du lecteur — la plus proche, un cran au-dessus, jamais sous
     720p. À 1600 × 1000 : 720p60, hors de l'automatique. À 1280 × 800, la
     bannière fait 320 pixels de haut — 360p au plus proche, 480p d'un cran :
     c'est le plancher qui donne 720p60, à l'URL du lecteur reposé comme au
     pont. À 2560 × 1440, plus de 600 pixels : 1080p60, sans repose. Le
     rapport dit la hauteur et ce que le lecteur joue. Mutants — aucune
     qualité posée (l'automatique reste) ; le plancher oublié, au pont ou à
     l'URL ; la taille jamais relue ; la hauteur mal comptée. */
  const qualiteVue = () => film.evaluate(() => {
    const f = document.querySelector('#tse-accueil-heros .tse-acc-heros-video');
    const r = f.parentElement.getBoundingClientRect();
    return { h: Math.round(Math.min(r.height, r.width * 9 / 16) * devicePixelRatio), url: new URL(f.src).searchParams.get('quality'),
             ...window.tse.accueil.rapport().heros.video };
  });
  await attendre(film, () => window.tse.accueil.rapport().heros.video.qualite === '720p60', 10_000);
  const q1 = await qualiteVue();
  const poses1 = await cadreHeros().evaluate(() => window.__lecteur.poses);
  ok('j\') la bannière dit sa hauteur à son lecteur, qui joue 720p60, hors de l\'automatique',
     q1.h > 300 && q1.hauteur === q1.h && q1.qualite === '720p60' && q1.auto === false
     && poses1.length >= 1 && poses1.every((n) => n === '720p60'), JSON.stringify({ q1, poses1 }));
  // Plus petite, et le lecteur reposé — l'onglet caché puis revenu (cf. k) : son URL se fait à cette taille.
  await film.setViewportSize({ width: 1280, height: 800 });
  const basculer = (cache) => film.evaluate((c) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => c });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (c ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, cache);
  await basculer(true);
  await attendre(film, () => !document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 5000);
  await basculer(false);
  await attendre(film, () => document.querySelector('#tse-accueil-heros .tse-acc-heros-video')?.dataset.tseLoaded === 'true', 10_000);
  const cadre2 = () => film.frames().find((x) => x.url().includes('channel=korbek'));
  await attendre(film, () => window.tse.accueil.rapport().heros.video.hauteur < 416, 10_000);
  await wait(film, 2500);
  const q3 = await qualiteVue();
  const poses3 = await cadre2()?.evaluate(() => window.__lecteur.poses).catch(() => null);
  ok('…plus petite (320 pixels : 480p d\'un cran) : le plancher donne 720p60, à l\'URL du lecteur comme au pont',
     q3.h < 416 && q3.hauteur === q3.h && q3.url === '720p60' && q3.qualite === '720p60' && q3.auto === false
     && Array.isArray(poses3) && poses3.length >= 1 && poses3.every((n) => n === '720p60'), JSON.stringify({ q3, poses3 }));
  await film.setViewportSize({ width: 2560, height: 1440 });
  await attendre(film, () => window.tse.accueil.rapport().heros.video.qualite === '1080p60', 10_000);
  const q2 = await qualiteVue();
  ok('…plus grande, elle le redit, et le lecteur passe en 1080p60',
     q2.h > 600 && q2.hauteur === q2.h && q2.qualite === '1080p60' && q2.auto === false, JSON.stringify(q2));
  /* Au rapport aussi (4.32.0.2) : l'échelle que la chaîne sert au lecteur —
     un plafond s'y lirait d'un coup d'œil — et la hauteur réellement
     décodée, ici celle de la toile du faux lecteur, 18. */
  ok('…et le rapport dit l\'échelle servie et la hauteur décodée', q2.echelle === '160/360/480/720/1080' && q2.decodee === 18,
     JSON.stringify({ echelle: q2.echelle, decodee: q2.decodee }));
  await film.setViewportSize({ width: 1600, height: 1000 });
  /* k) IL NE JOUE QUE S'IL SE VOIT. Onglet caché : retiré, le fond revient à
     l'image ; revenu, il se repose. Héros sorti de la vue : de même. Réglage
     coupé : l'image seule. Mutants — l'onglet caché ignoré ; le guetteur
     jamais posé ; le réglage ignoré. */
  const cacherFilm = (c) => film.evaluate((cache) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => cache });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (cache ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, c);
  const etatFilm = () => film.evaluate(() => ({ video: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video'),
    vues: document.querySelectorAll('#tse-accueil-heros .tse-acc-heros-ambiance--vue').length,
    image: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-img')?.getAttribute('src'),
    ...window.tse.accueil.rapport().heros.video }));
  // Compté depuis ici : j') a déjà reposé le lecteur une fois.
  const k0 = await etatFilm();
  await cacherFilm(true);
  const k1 = await etatFilm();
  await cacherFilm(false);
  await attendre(film, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 4000);
  const k2 = await etatFilm();
  ok('onglet caché : le lecteur est retiré et le fond revient à l\'image ; revenu, il se repose',
     !k1.video && k1.vues === 0 && k1.image && k1.retraits === k0.retraits + 1 && k2.video && k2.poses === k0.poses + 1, JSON.stringify({ k0, k1, k2 }));
  // Le faux accueil défile avec le document : une cale sous les rayons, et l'on descend.
  await film.evaluate(() => {
    const cale = document.createElement('div');
    cale.id = 'cale-film';
    cale.style.height = '5000px';
    document.querySelector('main .root-scrollable__content').appendChild(cale);
    document.scrollingElement.scrollTop = 4000;
  });
  await attendre(film, () => !document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 4000);
  const k3 = await etatFilm();
  await film.evaluate(() => { document.scrollingElement.scrollTop = 0; });
  await attendre(film, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 4000);
  const k4 = await etatFilm();
  ok('héros sorti de la vue : le lecteur part ; revenu à l\'écran, il revient', !k3.video && k3.retraits === k0.retraits + 2
     && k4.video && k4.poses === k0.poses + 2, JSON.stringify({ k3, k4 }));
  await film.evaluate(() => window.tse.options.poser('accueilVideo', false));
  await attendre(film, () => !document.querySelector('#tse-accueil-heros .tse-acc-heros-video'), 3000);
  await wait(film, 800);
  const k5 = await etatFilm();
  ok('« Vidéo de votre chaîne n°1 » coupée : l\'image seule, et aucun lecteur ne revient', !k5.video && k5.image
     && k5.poses === k0.poses + 2 && k5.vues === 0, JSON.stringify(k5));
  await film.close();

  /* l) L'INTERSTITIELLE QUI NE SE LÈVE PAS : le pont la signale, le lecteur
     a le temps de l'aperçu pour partir, puis l'image reprend la main — et ne
     la rend pas à chaque peinture. Mutants — le dévoilement à l'aveugle
     malgré la modale ; le lecteur reposé aussitôt retiré. */
  const porte = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilTop: false, accueilDebut: false },
                                      lecteur: lecteurAccueil({ porte: true }) });
  await plateauAccueil(porte);
  await attendre(porte, () => window.tse.accueil.rapport().heros.video.modales === 1, 8000);
  const l1 = await porte.evaluate(() => document.querySelector('#tse-accueil-heros .tse-acc-heros-video')?.dataset.tseLoaded ?? null);
  await attendre(porte, () => window.tse.accueil.rapport().heros.video.retours === 1, 6000);
  await wait(porte, 1500);
  const l2 = await porte.evaluate(() => ({ video: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-video'),
    image: !!document.querySelector('#tse-accueil-heros .tse-acc-heros-img')?.getAttribute('src'),
    ...window.tse.accueil.rapport().heros.video }));
  ok('une interstitielle qui reste : jamais dévoilée, le lecteur part, l\'image reste, et il ne revient pas à la peinture suivante',
     l1 === null && !l2.video && l2.image && l2.poses === 1 && l2.retours === 1 && l2.filets === 0 && l2.premieres === 0,
     JSON.stringify({ l1, l2 }));
  await porte.close();

  /* m) SA PLACE, VÉRIFIÉE À L'ÉCRAN (4.26.0.4). Signalé, capture de la vraie
     page à l'appui : « y'a aucun héros » — le carrousel masqué, la chaîne
     retirée du rayon, et rien en tête. La 4.26.0.3 le posait en tête du
     défileur de Twitch sans savoir comment celui-ci range ses enfants : sa
     feuille ne se lit pas d'ici. Le faux accueil en prend donc chacune des
     façons de le cacher (cf. `mise` dans page.html), et le héros doit,
     chaque fois, se voir — en essayant les places dans l'ordre, et en disant
     au rapport laquelle a tenu et pourquoi les autres non.
     Mutants — la place jamais vérifiée (la 4.26.0.3) ; chacun des quatre
     défauts oublié ; « hors de la vue » pris pour un refus ; la dernière
     place quittée ; la place reposée sans être revue. */
  const lirePlace = (p) => p.evaluate(() => {
    const b = document.getElementById('tse-accueil-heros');
    const d = document.querySelector('main .root-scrollable__content'), rd = d.getBoundingClientRect();
    const c = b.querySelector('.tse-acc-heros-cadre'), rc = c ? c.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    const y = rc.top + Math.min(rc.height, innerHeight - rc.top) / 2;
    const centre = rc.width && y > 0 ? document.elementFromPoint(rc.left + rc.width / 2, y) : null;
    const s = document.getElementById('tse-accueil'), ss = getComputedStyle(s);
    const h = window.tse.accueil.rapport().heros;
    return { place: h.place, vue: h.vue, attentes: h.attentes, rejets: h.rejets.map((x) => x.place + ':' + x.raison),
             parentRejet: h.rejets[0] ? h.rejets[0].parent : null, attr: b.dataset.tsePlace || null,
             l: Math.round(rc.width), plein: d.clientWidth,
             gauche: Math.round(rc.left - rd.left - d.clientLeft), dessus: Math.round(rc.top - rd.top - d.clientTop),
             vu: !!centre && b.contains(centre), rayon: c ? getComputedStyle(c).borderTopLeftRadius : null,
             premierSection: s.firstElementChild === b,
             interieur: Math.round(s.getBoundingClientRect().width - parseFloat(ss.paddingLeft) - parseFloat(ss.paddingRight)),
             avantCarrousel: b.nextElementSibling === document.querySelector('[data-a-target="front-page-carousel"]'),
             masque: !!document.querySelector('.tse-acc-masque') };
  });
  const placeVue = (p) => attendre(p, () => {
    const h = window.tse.accueil.rapport().heros;
    return h.montre && h.vue && !!document.querySelector('#tse-accueil-heros:not([hidden]) .tse-acc-heros:not([hidden])');
  }, 10_000);
  const ouvrirMise = async (mise, decor = {}) => {
    const p = await ouvrirAccueil({ decor: { mise, ...decor }, visites: { korbek: [1, 3] },
                                    options: { accueilTop: false, accueilDebut: false, accueilVideo: false } });
    await plateauAccueil(p);
    await placeVue(p);
    return p;
  };

  // La page pas encore dessinée, puis le héros hors de la vue : ce ne sont pas des refus, on attend de le voir.
  const m0 = await ouvrirAccueil({ visites: { korbek: [1, 3] }, options: { accueilTop: false, accueilDebut: false, accueilVideo: false } });
  await attendre(m0, () => !!document.querySelector('main .root-scrollable__content'), 6000);
  await m0.evaluate(() => { document.querySelector('main').style.display = 'none'; });
  await plateauAccueil(m0);
  await attendre(m0, () => window.tse.accueil.rapport().heros.attentes >= 3, 8000);
  const m9 = await lirePlace(m0);
  await m0.evaluate(() => {
    const cale = document.createElement('div');
    cale.style.height = '4000px';
    document.querySelector('main').after(cale);
    document.querySelector('main').style.display = '';
    window.scrollTo(0, 3000);
  });
  await attendre(m0, (n) => window.tse.accueil.rapport().heros.attentes >= n + 3, 8000, m9.attentes);
  const ma = await lirePlace(m0);
  ok('la page pas encore dessinée, puis le héros hors de la vue : la place attend d\'être vue, sans refus',
     m9.place === 'defileur' && !m9.vue && m9.attentes >= 3 && m9.rejets.length === 0
     && ma.place === 'defileur' && !ma.vue && ma.attentes >= m9.attentes + 3 && ma.rejets.length === 0, JSON.stringify({ m9, ma }));
  await m0.evaluate(() => window.scrollTo(0, 0));
  await placeVue(m0);
  const mb = await lirePlace(m0);
  ok('…revenu à l\'écran, vu en tête du défileur : toute la largeur, collé en haut, sans coin arrondi, aucun refus',
     mb.place === 'defileur' && mb.attr === 'defileur' && mb.vue && mb.rejets.length === 0 && mb.vu
     && mb.l === mb.plein && mb.gauche === 0 && mb.dessus === 0 && mb.rayon === '0px', JSON.stringify(mb));
  // La page qui se redessine autrement : le héros reposé est revu, et quitte une place qui ne tient plus.
  await m0.evaluate(() => { window.__accueil.mise = 'grille'; window.__accueilRemonter(); });
  await attendre(m0, () => window.tse.accueil.rapport().heros.place === 'enveloppe' && window.tse.accueil.rapport().heros.vue, 6000);
  const mc = await lirePlace(m0);
  ok('…la page redessinée en grille, où il passerait sous la page : revu, refusé (« recouvert »), posé dans l\'enveloppe',
     mc.place === 'enveloppe' && JSON.stringify(mc.rejets) === '["defileur:recouvert"]' && mc.vu
     && mc.l === mc.plein && mc.gauche === 0 && mc.dessus === 0, JSON.stringify(mc));
  await m0.close();

  const cas = [
    ['colonne', 'le défileur rangé en colonne, qui centre ses enfants, et sa piste posée en absolu : en tête du défileur, toute la largeur, aucun refus',
     (g) => g.place === 'defileur' && g.rejets.length === 0 && g.l === g.plein && g.gauche === 0 && g.dessus === 0],
    ['rangee', 'le défileur rangé en ligne, qui le réduit à rien : refusé (« vide »), posé dans l\'enveloppe, toute la largeur',
     (g) => g.place === 'enveloppe' && JSON.stringify(g.rejets) === '["defileur:vide"]' && g.parentRejet === 'flex row'
       && g.l === g.plein && g.gauche === 0 && g.dessus === 0 && g.rayon === '0px'],
    ['dessus', 'l\'enveloppe posée par-dessus : refusé (« couvert »), posé dans l\'enveloppe, toute la largeur',
     (g) => g.place === 'enveloppe' && JSON.stringify(g.rejets) === '["defileur:couvert"]'
       && g.l === g.plein && g.gauche === 0 && g.dessus === 0],
    ['marge', 'ni le défileur ni l\'enveloppe ne donnent la largeur : deux refus (« etroit »), posé à la place du carrousel, masqué',
     (g) => g.place === 'carrousel' && JSON.stringify(g.rejets) === '["defileur:etroit","enveloppe:etroit"]'
       && g.avantCarrousel && g.masque && g.l === g.plein - 160 && g.dessus === 0],
    ['rangees', 'tout rangé en ligne, et pas de carrousel : deux refus, sa place sautée sans refus, posé en haut de notre section, comme en 4.26.0.2, coins arrondis',
     (g) => g.place === 'section' && JSON.stringify(g.rejets) === '["defileur:vide","enveloppe:vide"]'
       && g.premierSection && g.l === g.interieur && g.rayon === '10px', { carrousel: 'aucun' }],
  ];
  for (const [mise, quoi, juge, decor] of cas) {
    const p = await ouvrirMise(mise, decor);
    const g = await lirePlace(p);
    ok(quoi + ' — et il se voit', juge(g) && g.vue && g.vu && g.attr === g.place, JSON.stringify(g));
    await p.close();
  }
  // Rien ne se voit nulle part : la dernière place est gardée, et son défaut noté.
  const mv = await ouvrirMise('voile');
  const gv = await lirePlace(mv);
  ok('un voile de Twitch sur tout le haut : quatre refus (« couvert »), la dernière place gardée, sans boucle',
     gv.place === 'section' && gv.vue && gv.premierSection && !gv.vu
     && JSON.stringify(gv.rejets) === '["defileur:couvert","enveloppe:couvert","carrousel:couvert","section:couvert"]', JSON.stringify(gv));
  await wait(mv, 600);
  const gv2 = await lirePlace(mv);
  ok('…et rien ne bouge plus aux peintures suivantes', gv2.rejets.length === 4 && gv2.place === 'section', JSON.stringify(gv2));
  await mv.close();

  /* n) LE BAS DU HÉROS SE FOND DANS LA PAGE (4.26.0.6). Demandé : « la
     partie basse du héros en fondu progressif transparent avec le fond du
     site ». On lit l'écran lui-même — une bande de pixels au bord gauche du
     cadre, là où il n'y a pas de texte —, dans les deux thèmes : au pied du
     cadre, la couleur de la page ; au-dessus du quart du bas, l'image ; entre
     les deux, une montée sans retour, et douce à ses deux bouts (une rampe
     droite y change d'un dixième de son écart, la courbe en S de moins de
     trois centièmes). Le texte, lui, n'est pas dans ce qui s'efface : au
     milieu du cadre quand il a la place, comme avant ; plus haut quand il ne
     l'a pas ; et le bouton « Regarder » garde sa couleur exacte, même posé
     sur le haut du fondu. Mutants — le masque retiré ; une rampe droite ; le
     masque posé sur tout le cadre, texte compris ; un fondu de hauteur fixe ;
     la cale du bas oubliée ; la cale du haut oubliée ; les lignes qui
     rétrécissent. */
  const lireFondu = async (page) => {
    const g = await page.evaluate(() => {
      const c = document.querySelector('#tse-accueil-heros .tse-acc-heros-cadre');
      const r = c.getBoundingClientRect();
      const inf = c.querySelector('.tse-acc-heros-infos');
      const kids = [...inf.children];
      const titre = c.querySelector('.tse-acc-heros-titre'), bouton = c.querySelector('.tse-acc-bouton--principal');
      const rb = bouton.getBoundingClientRect();
      const fond = getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).map(Number);
      return { x: Math.round(r.left), y: Math.round(r.top), l: Math.round(r.width), h: Math.round(r.height),
               dansVue: r.top >= 0 && r.bottom <= innerHeight,
               F: parseFloat(getComputedStyle(inf, '::after').minHeight) / 0.8, page: fond,
               haut: kids[0].getBoundingClientRect().top - r.top, bas: kids[kids.length - 1].getBoundingClientRect().bottom - r.top,
               horsScene: inf.parentElement === c && !inf.closest('.tse-acc-heros-scene'),
               titreH: titre.getBoundingClientRect().height, titreLigne: parseFloat(getComputedStyle(titre).lineHeight),
               bouton: { x: Math.round(rb.left + 6), y: Math.round(rb.bottom - 3) } };
    });
    const lire = async (clip) => {
      const png = await page.screenshot({ clip });
      return page.evaluate(async ([b64, n]) => {
        const im = new Image();
        im.src = 'data:image/png;base64,' + b64;
        await im.decode();
        const cv = document.createElement('canvas');
        cv.width = im.width; cv.height = im.height;
        const ctx = cv.getContext('2d');
        ctx.drawImage(im, 0, 0);
        const d = ctx.getImageData(0, 0, im.width, im.height).data, k = im.height / n;
        return Array.from({ length: n }, (_, y) => {
          const i = (Math.floor((y + 0.5) * k) * im.width + Math.floor(im.width / 2)) * 4;
          return [d[i], d[i + 1], d[i + 2]];
        });
      }, [png.toString('base64'), clip.height]);
    };
    g.col = await lire({ x: g.x + 4, y: g.y, width: 4, height: g.h });
    g.btn = (await lire({ x: g.bouton.x, y: g.bouton.y, width: 2, height: 1 }))[0];
    return g;
  };
  const lum = ([r, v, b]) => 0.2126 * r + 0.7152 * v + 0.0722 * b;
  const proche = (a, b, t) => a.every((x, i) => Math.abs(x - b[i]) <= t);
  const fonduJuge = (g) => {
    const L = g.col.map(lum), h = g.h, F = g.F;
    const at = (y) => L[Math.min(h - 1, Math.max(0, Math.round(y)))];
    const debut = Math.round(h - F), ecart = at(h - 1) - at(debut);
    let monte = true;
    for (let y = debut; y < h - 1; y++) if (L[y + 1] < L[y] - 1.5) monte = false;
    return { F: Math.round(F * 10) / 10, quart: Math.abs(F - h / 4) <= 1, dansVue: g.dansVue, pied: g.col[h - 1], page: g.page,
             piedEstPage: proche(g.col[h - 1], g.page, 4), image: Math.round(at(debut - 2)), ecart: Math.round(ecart), monte,
             entree: Math.round(Math.abs(at(h - 0.9 * F) - at(debut)) / Math.abs(ecart || 1) * 1000) / 1000,
             sortie: Math.round(Math.abs(at(h - 1) - at(h - 0.1 * F)) / Math.abs(ecart || 1) * 1000) / 1000,
             centre: Math.round((g.haut + g.bas) / 2), milieu: h / 2, haut: Math.round(g.haut), bas: Math.round(g.bas),
             limite: Math.round(h - 0.8 * F), horsScene: g.horsScene, btn: g.btn,
             titreLignes: Math.round(g.titreH / g.titreLigne * 100) / 100 };
  };
  const fo = await ouvrirAccueil({ visites: { korbek: [1, 3] } });
  await plateauAccueil(fo);
  await attendre(fo, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden]) .tse-acc-heros-nom'), 10_000);
  await wait(fo, 400);
  const fs = fonduJuge(await lireFondu(fo));
  await fo.evaluate(() => { document.documentElement.dataset.aTheme = 'light'; });
  await wait(fo, 300);
  const fc = fonduJuge(await lireFondu(fo));
  ok('le bas du héros se fond dans la page : au pied du cadre, la couleur de la page, dans le thème sombre comme dans le clair ; le fondu prend le quart du cadre',
     fs.dansVue && fc.dansVue && fs.piedEstPage && fc.piedEstPage && fs.quart && fc.quart && fc.image < 90, JSON.stringify({ sombre: fs, clair: fc }));
  ok('…une montée sans retour, douce à ses deux bouts (la courbe en S, pas une rampe)',
     fc.monte && fc.ecart > 150 && fc.entree < 0.06 && fc.sortie < 0.06, JSON.stringify(fc));
  ok('…et le texte hors de ce qui s\'efface, au milieu du cadre comme avant, au-dessus du fondu',
     fs.horsScene && Math.abs(fs.centre - fs.milieu) <= 1 && fs.bas <= fs.limite, JSON.stringify(fs));
  await fo.close();
  /* La place qui manque : 1024 px de large, 320 de haut, un titre sur deux
     lignes, une ligne du direct sur deux. La fenêtre est haute : à cette
     largeur, la barre du faux Twitch passe au-dessus de la page, et le
     héros doit être tout entier à l'écran pour qu'on le lise. */
  const fe = await ouvrirAccueil({ visites: { korbek: [1, 3] } });
  await fe.setViewportSize({ width: 1024, height: 1100 });
  await plateauAccueil(fe, { suivies: { ...SUIVIES_ACCUEIL, korbek: { ...SUIVIES_ACCUEIL.korbek,
    jeu: 'Simulateur de gestion de ferme et de village médiéval en coopération',
    titre: 'Grande soirée discussion avec la communauté, on parle de tout et de rien jusqu\'au bout de la nuit et même un peu plus' } } });
  await attendre(fe, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden]) .tse-acc-heros-nom'), 10_000);
  await fe.evaluate(() => { document.documentElement.dataset.aTheme = 'light'; });
  await wait(fe, 400);
  const fp = fonduJuge(await lireFondu(fe));
  ok('la place qui manque (1024 px, un titre et une ligne du direct sur deux lignes) : le texte remonte, jusqu\'à seize pixels du haut, sans perdre de ligne',
     fp.dansVue && fp.piedEstPage && fp.haut >= 15 && fp.bas <= fp.limite + 12 && fp.bas < fp.milieu + (fp.bas - fp.haut) / 2 - 8
     && Math.abs(fp.titreLignes - 2) < 0.05, JSON.stringify(fp));
  ok('…et « Regarder », posé sur le haut du fondu, garde sa couleur exacte',
     fp.bas > fp.limite && proche(fp.btn, [0x91, 0x47, 0xff], 3), JSON.stringify(fp));
  await fe.close();
});

scenario('217. « À la une » et le Top 15 — les directs du carrousel, la langue de Twitch, un classement partagé, l\'évolution', async () => {
  /* a) « À LA UNE » (4.32.0.3) — « retire "Vos chaînes suivies en direct",
     elle est de trop avec la barre sur le côté ; à la place, ajoute les
     streamers du carrousel ». Le faux carrousel pose ses cinq directs dans
     l'ordre de la vraie page — left-2, left-1, center, right-1, right-2 — :
     solvane, orvik, tessaly, korbek, marbek. Le rayon prend l'ordre du
     carrousel : le centre, ce qui vient à sa droite, puis, en bout de
     boucle, ce qui est à sa gauche. Korbek, la bannière, n'y est pas deux
     fois — ET SA PLACE N'EST PAS UN TROU (4.33.0.13, « il faut à tout prix un
     live s'il en manque un et que ce n'est pas symétrique ») : un autre
     direct la prend, le Top étant coupé ici, la première suivie en direct
     après lui — nyxaria. Mutants — l'ordre de la page ; la bannière gardée
     dans le rayon ; la place laissée vide. */
  const page = await ouvrirAccueil({ visites: { korbek: [1, 2, 3] },
                                    decor: { carrouselChaines: ['solvane', 'orvik', 'tessaly', 'korbek', 'marbek'] },
                                    options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(page);
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 6000);
  /* L'ORDRE SE LIT DEPUIS LA CARTE DE TÊTE, vers la droite, en bouclant
     (4.33.0.1) : le ruban tourne pour garder sa carte du centre entourée,
     et sa ligne commence où le tour l'a laissée. */
  const rayon = () => page.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--une');
    const cles = [...z.querySelectorAll('.tse-acc-carte')].map((c) => c.dataset.tseCle);
    const t = cles.indexOf(window.tse.accueil.rapport().une.tete);
    return { ordre: t < 0 ? cles : [...cles.slice(t), ...cles.slice(0, t)], cache: z.hidden,
             premier: z.parentElement.firstElementChild === z,
             titre: z.querySelector('.tse-acc-titre span').textContent,
             heros: document.querySelector('#tse-accueil-heros .tse-acc-heros')?.dataset.tseCle,
             suivis: document.querySelectorAll('#tse-accueil .tse-acc-rayon--suivis').length,
             carte: (() => { const c = z.querySelector('.tse-acc-carte[data-tse-cle="tessaly"]');
               return c && { href: c.querySelector('.tse-acc-vignette').getAttribute('href'), nom: c.querySelector('.tse-acc-nom').textContent,
                 titre: c.querySelector('.tse-acc-titre-carte').textContent, jeu: c.querySelector('.tse-acc-jeu').textContent,
                 spect: c.querySelector('.tse-acc-spect').textContent, duree: c.querySelector('.tse-acc-duree').textContent,
                 direct: c.querySelector('.tse-acc-direct').textContent }; })(),
             rapport: window.tse.accueil.rapport().une };
  });
  const r1 = await rayon();
  ok('« À la une » : les directs du carrousel, dans son ordre — le centre, sa droite, puis sa gauche —, sans la chaîne de la bannière, dont la place est comblée',
     JSON.stringify(r1.ordre) === '["tessaly","nyxaria","marbek","solvane","orvik"]' && r1.heros === 'korbek' && !r1.cache
     && r1.titre === 'À la une' && r1.rapport.voie === 'places' && r1.rapport.lues === 5 && r1.rapport.montrees === 5
     && r1.rapport.trous === 1 && r1.rapport.comblees === 1
     && JSON.stringify(r1.rapport.raisons) === '{"banniere":1,"horsLigne":0,"sansReponse":0,"pair":0}', JSON.stringify(r1));
  ok('…en tête de nos rayons, à la place de « Vos chaînes suivies en direct », qui n\'est plus',
     r1.premier && r1.suivis === 0, JSON.stringify({ premier: r1.premier, suivis: r1.suivis }));
  ok('…chaque carte dit le nom, le titre, la catégorie, l\'audience et la durée, comme la barre',
     r1.carte && r1.carte.href === '/tessaly' && r1.carte.nom === 'Tessaly' && r1.carte.titre === 'À la une tessaly'
     && r1.carte.jeu === 'Discussions' && nz(r1.carte.spect) === '7,6 k' && r1.carte.duree === '47m' && r1.carte.direct === 'Live',
     JSON.stringify(r1.carte));
  /* CE QUE LA VIGNETTE DIT À UN LECTEUR D'ÉCRAN (4.33.0.17) : la chaîne, puis
     ce qu'on y lit. Le nom est celui que le navigateur compose — l'arbre
     d'accessibilité, pas nos attributs. Mutants — la chaîne seule, comme
     avant ; le contenu sans la chaîne. */
  const arbre = await page.locator('.tse-acc-rayon--une .tse-acc-carte[data-tse-cle="tessaly"] .tse-acc-vignette').ariaSnapshot();
  ok('…et la vignette se nomme par la chaîne et ce qu\'elle affiche : le direct, sa durée, son audience',
     /^- link "Tessaly .*Live.*47m.*7,6 k/.test(nz(arbre)), arbre);
  /* b) CE QU'IL COÛTE : rien qu'une place dans le lot commun. Top 15 et
     « Depuis le début » coupés, l'accueil ne demande rien d'autre ; les
     chaînes du carrousel, que la barre ne suit pas, sont entrées dans
     TseChannels. Mutant — une opération à part pour le rayon. */
  await wait(page, 1500);
  const cout = await page.evaluate(() => ({
    autres: window.__calls.filter((c) => c.names.some((n) => /^TseAccueil|^TseTagTop$|^TseCategories$|^TseUne/.test(n))).length,
    lot: ['tessaly', 'marbek', 'solvane', 'orvik'].every((l) => window.__calls.some((c) => c.op === 'TseChannels'
      && JSON.stringify(c.ops).includes('"' + l + '"'))),
    demandes: window.tse.accueil.rapport().une.demandes }));
  ok('…sans requête de plus : ses chaînes passent par le lot de TseChannels, et rien d\'autre ne part',
     cout.autres === 0 && cout.lot && cout.demandes >= 4, JSON.stringify(cout));
  // La carte survolée reste la même carte quand le rayon se repeint (aperçu ouvert).
  const meme = await page.evaluate(async () => {
    const c = document.querySelector('#tse-accueil .tse-acc-carte[data-tse-cle="marbek"]');
    window.__fx.marbek.viewers = 1500;
    await new Promise((r) => setTimeout(r, 1500));
    const d = document.querySelector('#tse-accueil .tse-acc-carte[data-tse-cle="marbek"]');
    return { meme: c === d, spect: d.querySelector('.tse-acc-spect').textContent };
  });
  ok('le rayon se met à jour sans recréer ses cartes', meme.meme && nz(meme.spect) === '1,5 k', JSON.stringify(meme));
  /* UN DIRECT DU CARROUSEL QUI S'ARRÊTE quitte le rayon ; les autres restent,
     dans leur ordre — et sa place se comble à son tour, de la suivie en
     direct suivante, velmoria ; nyxaria garde la sienne. Mutants — le cache
     lu sans regarder s'il y a un direct ; le direct qui comble changé à
     chaque peinture. */
  await page.evaluate(() => { window.__fx.solvane = null; });
  await attendre(page, () => !document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="solvane"]'), 4000);
  await wait(page, 600);
  const r2 = await rayon();
  ok('…un direct qui s\'arrête quitte le rayon, les autres gardent leur ordre, et sa place se comble à son tour',
     JSON.stringify(r2.ordre) === '["tessaly","nyxaria","marbek","velmoria","orvik"]'
     && JSON.stringify(r2.rapport.raisons) === '{"banniere":1,"horsLigne":1,"sansReponse":0,"pair":0}', JSON.stringify(r2));
  /* c) LE CARROUSEL MONTRÉ, LE RAYON CACHÉ : « Comme Twitch », ce serait deux
     fois les mêmes directs, l'un sous l'autre. « Rien » masque le carrousel :
     le rayon revient — korbek avec lui, puisqu'il n'y a plus de bannière.
     Mutant — le rayon montré quel que soit le carrousel. */
  await page.evaluate(() => window.tse.options.poser('accueilTete', 'twitch'));
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-rayon--une')?.hidden
    && !document.querySelector('[data-a-target="front-page-carousel"]').closest('.tse-acc-masque')
    && getComputedStyle(document.querySelector('[data-a-target="front-page-carousel"]')).display !== 'none', 4000);
  const c1 = await rayon();
  ok('« Comme Twitch » : le carrousel est là, le rayon se cache — pas deux fois les mêmes directs', c1.cache && c1.rapport.lues === 0,
     JSON.stringify(c1.rapport));
  await page.evaluate(() => window.tse.options.poser('accueilTete', 'rien'));
  await attendre(page, () => !!document.querySelector('#tse-accueil .tse-acc-rayon--une .tse-acc-carte[data-tse-cle="korbek"]'), 4000);
  ok('« Rien » : le carrousel masqué, le rayon revient, la chaîne de la bannière à sa place dans l\'ordre du carrousel, et le direct qui comblait reste à la place de celui qui s\'est arrêté',
     JSON.stringify((await rayon()).ordre) === '["tessaly","korbek","marbek","nyxaria","orvik"]'
     && await page.evaluate(() => document.getElementById('tse-accueil-heros')?.hidden === true));
  // Rayon coupé : il disparaît, le reste demeure.
  await page.evaluate(() => window.tse.options.poser('accueilUne', false));
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-rayon--une')?.hidden, 3000);
  ok('« À la une » coupé : le rayon disparaît', await page.evaluate(() =>
    document.querySelector('#tse-accueil .tse-acc-rayon--une').hidden));
  await page.close();

  /* d) SANS LES CLASSES DE PLACE, L'ORDRE DE LA PAGE, et le rapport le dit.
     Mutant — rien de lu quand les places manquent. */
  const sans = await ouvrirAccueil({ visites: { korbek: [1] }, decor: { carrouselPlaces: false },
                                     options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(sans);
  await attendre(sans, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5, 6000);
  const d1 = await sans.evaluate(() => {
    const cles = [...document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte')].map((c) => c.dataset.tseCle);
    const t = cles.indexOf(window.tse.accueil.rapport().une.tete);
    return { ordre: t < 0 ? cles : [...cles.slice(t), ...cles.slice(0, t)], voie: window.tse.accueil.rapport().une.voie };
  });
  ok('sans les classes de place : l\'ordre de la page, et le rapport dit « ordre »',
     JSON.stringify(d1.ordre) === JSON.stringify(UNE_ACCUEIL) && d1.voie === 'ordre', JSON.stringify(d1));
  await sans.close();

  /* e) LE CARROUSEL ARRIVE APRÈS NOUS, comme sur la vraie page : le rayon se
     peint dès que ses chaînes sont lues, à la mutation même, sans attendre
     le réveil. On compte ces relectures plutôt que de mesurer un délai.
     LE RÉVEIL GARDE ICI SON VRAI RYTHME, cinq secondes (4.33.0.29) : au
     dixième de seconde du banc, il passait avant la réaction à la mutation —
     cent cinquante millisecondes, elles, jamais accélérées — dès que le
     carrousel arrivait plus de deux secondes après l'accueil, et peignait le
     rayon à sa place. Le banc tombait donc sur une machine lente.
     Mutant — la relecture sur mutation retirée : aucune. */
  const tard = await ouvrirAccueil({ visites: { korbek: [1] }, decor: { carrouselApres: 1500 }, reveil: 5_000,
                                     options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(tard);
  await attendre(tard, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5, 8000);
  const e1 = await rapportAccueil(tard);
  ok('le carrousel posé après nous : ses chaînes relues à son arrivée, et le rayon peint', e1.une.relectures >= 1 && e1.une.montrees === 5,
     JSON.stringify(e1.une));
  await tard.close();
  /* e') EN L'ATTENDANT, SA PLACE : une rangée de cartes vides, à la hauteur
     des vraies — le Top 15 ne descend pas quand le rayon arrive. Mais pas
     indéfiniment : sans carrousel, au bout du délai (quatre secondes au
     banc, huit en vrai), elle s'en va. Mutants — la place jamais gardée ; la
     place gardée sans fin. */
  const att = await ouvrirAccueil({ visites: { korbek: [1] }, decor: { carrouselApres: 2500 }, options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(att);
  await attendre(att, () => window.tse.accueil.rapport().une?.reserve === true
    && document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte-attente').length === 5, 6000);
  const hauteur = () => att.evaluate(() => Math.round(document.querySelector('#tse-accueil .tse-acc-rayon--une').getBoundingClientRect().height));
  const avantUne = { h: await hauteur(), bouton: await att.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--une .tse-acc-plus').hidden) };
  await attendre(att, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5, 8000);
  const apresUne = await hauteur();
  ok('en attendant le carrousel : une rangée de places vides, sans « Afficher tout », à la hauteur exacte du rayon qui la remplace',
     avantUne.h > 100 && avantUne.h === apresUne && avantUne.bouton === true, JSON.stringify({ avantUne, apresUne }));
  await att.close();
  const sansCar = await ouvrirAccueil({ visites: { korbek: [1] }, decor: { carrousel: 'aucun' }, options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(sansCar);
  await attendre(sansCar, () => window.tse.accueil.rapport().une?.reserve === true, 6000);
  await attendre(sansCar, () => document.querySelector('#tse-accueil .tse-acc-rayon--une')?.hidden === true, 8000);
  const fin = await sansCar.evaluate(() => ({ cache: document.querySelector('#tse-accueil .tse-acc-rayon--une').hidden, r: window.tse.accueil.rapport().une }));
  ok('…et sans carrousel, la place s\'en va au bout du délai', fin.cache && fin.r.reserve === false, JSON.stringify(fin));
  await sansCar.close();

  /* f) LE TOP 15 DANS LA LANGUE DE TWITCH : <html lang="fr">, donc le tag
     « Français », la voie du tag, quinze places sur dix-sept, en grands
     chiffres. */
  const top = await ouvrirAccueil({ options: { accueilDebut: false, accueilUne: false, accueilTete: 'twitch' } });
  await plateauAccueil(top, { suivies: {} });
  await attendre(top, () => document.querySelectorAll('#tse-accueil .tse-acc-place').length === 15, 10_000);
  const lireTop = () => top.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    return { titre: z.querySelector('.tse-acc-titre span').textContent, langue: z.querySelector('.tse-acc-langue').textContent,
             drapeau: !!z.querySelector('.tse-acc-langue .tse-flag[aria-hidden="true"] svg'),
             places: [...z.querySelectorAll('.tse-acc-place')].map((p) => p.dataset.tseCle),
             rangs: [...z.querySelectorAll('.tse-acc-rang')].map((x) => x.textContent),
             evol: [...z.querySelectorAll('.tse-acc-place')].map((p) => { const e = p.querySelector('.tse-acc-evol');
               return e.hidden ? null : { t: e.textContent, c: e.className.replace('tse-acc-evol tse-acc-evol--', ''), titre: e.title }; }),
             note: z.querySelector('.tse-acc-note').hidden ? null : z.querySelector('.tse-acc-note').textContent,
             aria: z.querySelector('.tse-acc-place')?.getAttribute('aria-label') };
  });
  const t1 = await lireTop();
  const rt = await rapportAccueil(top);
  ok('le Top 15 suit la langue de Twitch : « Français », drapeau compris', t1.titre === 'Top 15' && t1.langue === 'Français'
     && t1.drapeau && rt.top.langue === 'Français' && rt.top.classement.worldLang === 'Français', JSON.stringify({ t1, lang: rt.top }));
  ok('…quinze places sur dix-sept, dans l\'ordre du classement, numérotées en grand',
     JSON.stringify(t1.places) === JSON.stringify(TOP_ACCUEIL.slice(0, 15))
     && t1.rangs.join(',') === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15' && t1.aria === 'Place 1 : Zephyr', JSON.stringify(t1));
  ok('…servi par son propre classement, par la voie du tag', rt.top.source === 'accueil' && rt.top.classement.tags.servis >= 1,
     JSON.stringify({ source: rt.top.source, tags: rt.top.classement.tags }));
  // Avant deux minutes (1,5 s au banc) : aucune flèche, rien à comparer.
  ok('…et pas encore de flèche : la référence est trop jeune', t1.evol.every((e) => e === null), JSON.stringify(t1.evol));

  /* g) L'ÉVOLUTION : Tavor passe de la 4e à la 2e place, Morwen (17e) entre
     dans le Top 15, Zephyr ne bouge pas. Mutants — une flèche sur un rang
     inconnu (Morwen comptée seizième : « ▲ 11 »), le sens inversé. */
  await wait(top, 1800);
  await top.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    const ordre = ['zephyr', 'tavor', 'aldric', 'mirelle', 'morwen', 'solenne', 'brune', 'ildor', 'quill', 'ombre', 'faelan', 'gaspard',
                   'hestia', 'iliane', 'jorvik', 'kaelis', 'lysandre'];
    window.__tagTop['Français'] = ordre.map((l, i) => ({ login: l, nom: l.charAt(0).toUpperCase() + l.slice(1),
                                                       viewers: Math.max(40000 - i * 3000, 2600 - i * 100), createdAt: h(30 + i * 7),
                                                       game: 'VALORANT', tags: ['Français'] }));
  });
  await attendre(top, () => document.querySelector('#tse-accueil .tse-acc-place:nth-child(2)')?.dataset.tseCle === 'tavor'
    && !document.querySelector('#tse-accueil .tse-acc-place .tse-acc-evol').hidden, 12_000);
  const t2 = await lireTop();
  const ev = (l) => t2.evol[t2.places.indexOf(l)];
  ok('l\'évolution sur la période : Tavor ▲ 2, Zephyr à sa place', ev('tavor')?.t === '▲ 2' && ev('tavor')?.c === 'hausse'
     && /^2 places gagnées en \d+ min$/.test(ev('tavor')?.titre || '') && ev('zephyr')?.t === '=' && ev('zephyr')?.c === 'stable',
     JSON.stringify({ tavor: ev('tavor'), zephyr: ev('zephyr') }));
  ok('…Aldric ▼ 1, et Morwen, absente du Top 15, « Nouveau » plutôt qu\'un rang inventé',
     ev('aldric')?.t === '▼ 1' && ev('aldric')?.c === 'baisse' && ev('morwen')?.t === 'Nouveau' && ev('morwen')?.c === 'nouveau'
     && /^Hors du Top 15 il y a \d+ min$/.test(ev('morwen')?.titre || ''), JSON.stringify({ aldric: ev('aldric'), morwen: ev('morwen') }));
  ok('…les cartes ont suivi leur chaîne, et rien n\'a été recréé pour rien', t2.places.length === 15 && t2.places[4] === 'morwen');
  /* « JUSTE À DROITE DU PSEUDO » (4.26.0.2) : l'évolution, et « Nouveau »
     avec elle, était posée sous le chiffre, dans la marge de la carte —
     « mal placée ». Elle partage maintenant la ligne du nom. Mutant —
     l'évolution rendue au pied du chiffre. */
  const placeEvol = await top.evaluate(() => Object.fromEntries(['tavor', 'morwen'].map((l) => {
    const p = document.querySelector(`#tse-accueil .tse-acc-place[data-tse-cle="${l}"]`);
    const e = p.querySelector('.tse-acc-evol'), n = p.querySelector('.tse-acc-nom');
    const re = e.getBoundingClientRect(), rn = n.getBoundingClientRect(), rc = p.querySelector('.tse-acc-carte').getBoundingClientRect();
    return [l, { ligne: e.parentElement.className, avant: e.previousElementSibling === n,
      vu: re.width > 0, ecart: Math.round(re.left - rn.right), dy: Math.round((re.top + re.bottom - rn.top - rn.bottom) / 2),
      dedans: re.right <= rc.right + 0.5 }];
  })));
  ok('…l\'évolution et « Nouveau » se lisent juste à droite du nom, sur sa ligne',
     ['tavor', 'morwen'].every((l) => placeEvol[l].ligne === 'tse-acc-nom-ligne' && placeEvol[l].avant)
     && placeEvol.tavor.vu && placeEvol.tavor.ecart >= 4 && placeEvol.tavor.ecart <= 12 && Math.abs(placeEvol.tavor.dy) <= 2
     && placeEvol.tavor.dedans, JSON.stringify(placeEvol));

  /* h) « TOUTES LES LANGUES » : le globe, et le moteur sans langue. */
  await top.evaluate(() => window.tse.options.poser('accueilTopLangue', 'toutes'));
  await attendre(top, () => document.querySelector('#tse-accueil .tse-acc-langue')?.textContent === 'Toutes les langues', 3000);
  const rt2 = await rapportAccueil(top);
  ok('« Toutes les langues » : l\'en-tête le dit, et le classement ne filtre plus', rt2.top.langue === 'toutes'
     && rt2.top.classement.language === null, JSON.stringify(rt2.top.langue));

  /* i) LA BARRE SERT DÉJÀ LA MÊME QUESTION : Top Chaînes ouvert, sans
     catégorie, toutes langues. L'accueil lit son classement, et le sien se
     tait — aucune marche de plus. Mutant — `partage` jamais vrai — : deux
     moteurs pour une question. */
  await top.evaluate(() => window.tse.global.on());
  await attendre(top, () => window.tse.accueil.rapport().top.source === 'barre', 4000);
  const marchesAvant = (await rapportAccueil(top)).top.classement.walks;
  await wait(top, 4000);
  const rt3 = await rapportAccueil(top);
  ok('la barre sert déjà le même classement : l\'accueil le lit, et le sien ne marche plus',
     rt3.top.source === 'barre' && rt3.top.classement.walks === marchesAvant,
     JSON.stringify({ source: rt3.top.source, avant: marchesAvant, apres: rt3.top.classement.walks }));
  await top.evaluate(() => window.tse.options.poser('accueilTop', false));
  await attendre(top, () => document.querySelector('#tse-accueil .tse-acc-rayon--top')?.hidden, 3000);
  ok('Top 15 coupé : le rayon disparaît', await top.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top').hidden
    || !document.getElementById('tse-accueil') || document.getElementById('tse-accueil').hidden));
  await top.close();

  /* j) UN CLASSEMENT PARTIEL NE SERT JAMAIS DE RÉFÉRENCE. Cent catégories
     toutes au-dessus du seuil : la fenêtre est trop courte, le classement est
     servi mais ne se dit pas complet (cf. 26 e bis). L'accueil le montre et
     le dit, sans en garder d'instantané : sinon, le classement redevenu
     exact, il le comparerait à un ordre faux et afficherait des flèches
     inventées. Mutant — l'instantané pris sans la garde `complet` — : des
     flèches dès le premier classement exact. */
  const partiel = await ouvrirAccueil({ options: { accueilTopLangue: 'toutes', accueilDebut: false, accueilUne: false,
                                                   accueilTete: 'twitch' } });
  await plateauAccueil(partiel, { suivies: {} });
  await partiel.evaluate(() => {
    window.__cats = [...Array(100)].map((_, i) => ({ name: 'w' + i, viewers: 6000,
      streams: [5000, 4900, 4800, 4700].map((v, k) => ({ login: `w${i}_${k}`, viewers: v })) }));
  });
  await attendre(partiel, () => document.querySelectorAll('#tse-accueil .tse-acc-place').length === 15
    && !document.querySelector('#tse-accueil .tse-acc-note').hidden, 15_000);
  await wait(partiel, 2500);   // plus que l'âge minimal d'une référence (1,5 s au banc)
  const lirePartiel = () => partiel.evaluate(() => ({
    note: document.querySelector('#tse-accueil .tse-acc-note').hidden ? null : document.querySelector('#tse-accueil .tse-acc-note').textContent,
    fleches: document.querySelectorAll('#tse-accueil .tse-acc-evol:not([hidden])').length,
    instantanes: window.tse.accueil.rapport().top.instantanes }));
  const p1 = await lirePartiel();
  ok('un classement partiel : servi, dit partiel, et aucun instantané n\'en est gardé',
     /^Classement partiel/.test(p1.note || '') && p1.fleches === 0 && p1.instantanes === 0, JSON.stringify(p1));
  await partiel.evaluate((t) => {
    window.__cats = [{ name: 'Just Chatting', viewers: 900000,
                       streams: t.map((l, i) => ({ login: l, viewers: Math.max(40000 - i * 3000, 2600 - i * 100) })) }];
  }, TOP_ACCUEIL);
  await attendre(partiel, () => document.querySelector('#tse-accueil .tse-acc-note').hidden, 15_000);
  const p2 = await lirePartiel();
  ok('…redevenu exact, il prend son premier instantané, et ne montre encore aucune flèche',
     p2.note === null && p2.fleches === 0 && p2.instantanes >= 1, JSON.stringify(p2));
  await partiel.close();

  /* k) LES RAYONS, À LA MANIÈRE DE TWITCH (4.26.0.2). Signalé : « le 7 est
     croppé » — la ligne défilait de côté, et la carte du bord tombait à
     moitié dehors — ; et demandé : « le même système natif de Twitch, des
     <hr> en haut et en bas ; celui du bas possède "Afficher tout", qui fait
     apparaître une deuxième liste en dessous ». Une rangée de places
     entières, autant que la largeur en tient ; le reste sous un bouton, au
     milieu du filet. Mutants — la ligne qui défile (une place coupée au
     bord) ; « Afficher tout » qui ne déplie rien ; le libellé qui ne
     change pas. */
  const rang = await ouvrirAccueil({ options: { accueilDebut: false, accueilUne: false, accueilTete: 'twitch' } });
  await plateauAccueil(rang, { suivies: {} });
  await attendre(rang, () => document.querySelectorAll('#tse-accueil .tse-acc-place').length === 15
    && !document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').hidden, 10_000);
  const lireRang = () => rang.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    const liste = z.querySelector('.tse-acc-liste');
    const lr = liste.getBoundingClientRect();
    const cols = getComputedStyle(liste).gridTemplateColumns.split(/\s+/).filter((t) => /px$/.test(t)).length;
    const places = [...liste.children];
    const vues = places.filter((p) => !p.hidden);
    const b = z.querySelector('.tse-acc-plus');
    const pied = z.querySelector('.tse-acc-pied');
    return { cols, lw: lr.width, vues: vues.map((p) => p.dataset.tseCle), cachees: places.filter((p) => p.hidden).length,
             coupees: vues.filter((p) => { const r = p.getBoundingClientRect(); return r.left < lr.left - 0.5 || r.right > lr.right + 0.5; }).length,
             deborde: liste.scrollWidth > liste.clientWidth + 1,
             lignes: [...new Set(vues.map((p) => Math.round(p.getBoundingClientRect().top)))].length,
             bouton: b.hidden ? null : { texte: b.textContent, ouvert: b.getAttribute('aria-expanded') },
             pied: [...pied.children].map((x) => x.localName + (x.hidden ? '[hidden]' : '')),
             premier: z.firstElementChild?.localName,
             filets: [...document.querySelectorAll('#tse-accueil hr')].filter((x) => x.getClientRects().length).length,
             violet: getComputedStyle(b).color,
             chiffres: vues.map((p) => { const c = p.querySelector('.tse-acc-rang').getBoundingClientRect();
               const v = p.querySelector('.tse-acc-vignette').getBoundingClientRect();
               return Math.abs(c.height - v.height) <= 1 && Math.abs(c.bottom - v.bottom) <= 1; }).every(Boolean),
             double: [9, 14].every((i) => places[i]?.querySelector('.tse-acc-rang').classList.contains('tse-acc-rang--double')),
             // Ce que le chiffre dessine au-delà du bord gauche de sa place (px) : rien, ou il mord sur la voisine.
             mord: Math.max(0, ...vues.map((p) => { const rg = document.createRange();
               rg.selectNodeContents(p.querySelector('.tse-acc-rang'));
               return Math.round((p.getBoundingClientRect().left - rg.getBoundingClientRect().left) * 10) / 10; })) };
  });
  /* CINQ PLACES PAR RANGÉE AU PLUS (4.26.0.3) : « la taille de liste de
     base doit être de 5 » — à 2560, la grille en alignait six ; ET MOINS
     QUAND LA LARGEUR NE LES TIENT PAS (4.33.0.13, « le top 10 n'est pas
     responsive ») : la grille des autres rayons, une place de 290 pixels au
     moins (cf. plus bas). À 1600, cinq. Mutants — six ou sept à 2560 ;
     cinq à toutes les largeurs (cf. plus bas). */
  const h1 = await lireRang();
  ok('le Top 15 tient dans la largeur : une rangée de cinq places entières, aucune coupée au bord',
     h1.cols === 5 && h1.vues.length === 5 && h1.cachees === 10 && h1.coupees === 0
     && !h1.deborde && h1.lignes === 1 && JSON.stringify(h1.vues) === JSON.stringify(TOP_ACCUEIL.slice(0, 5)), JSON.stringify(h1));
  /* LE PIED DE TWITCH, ET LUI SEUL : pas de filet au-dessus du premier rayon
     (4.26.0.3, « retire-le » — sous le héros, il le coupait de la liste) ;
     « Afficher tout » dans le violet des liens de Twitch, comme le sien.
     Mutants — le filet du haut remis ; le bouton dans la couleur du texte. */
  ok('…pas de filet au-dessus ; dessous, filet, « Afficher tout » en violet, filet — le pied des rayons de Twitch',
     h1.premier === 'h2' && h1.filets === 2 && JSON.stringify(h1.pied) === '["hr","button","hr"]'
     && h1.bouton && h1.bouton.texte === 'Afficher tout' && h1.bouton.ouvert === 'false'
     && h1.violet === 'rgb(191, 148, 255)', JSON.stringify(h1));
  /* LE VIOLET DE TWITCH QUAND LA PAGE LE DONNE : sa variable des liens,
     posée sur la racine comme le fait son thème, l'emporte sur le nôtre.
     Mutant — la variable de Twitch ignorée. */
  const violetTwitch = await rang.evaluate(() => {
    document.documentElement.style.setProperty('--color-text-link', '#a970ff');
    const c = getComputedStyle(document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus')).color;
    document.documentElement.style.removeProperty('--color-text-link');
    return c;
  });
  ok('…et le violet des liens de Twitch quand la page le donne', violetTwitch === 'rgb(169, 112, 255)', violetTwitch);
  ok('…et chaque chiffre a la hauteur de sa vignette, « 10 » à « 15 » resserrés', h1.chiffres && h1.double, JSON.stringify(h1));
  await rang.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
  const h2 = await lireRang();
  ok('« Afficher tout » : les quinze places, en rangées sous la première, et « Afficher moins »',
     h2.vues.length === 15 && h2.cachees === 0 && h2.coupees === 0 && h2.lignes === Math.ceil(15 / h2.cols)
     && h2.bouton?.texte === 'Afficher moins' && h2.bouton?.ouvert === 'true', JSON.stringify(h2));
  await wait(rang, 600);   // plusieurs peintures : le rayon reste déplié
  ok('…et le rayon reste déplié d\'une peinture à l\'autre', (await lireRang()).vues.length === 15);
  await rang.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
  const h3 = await lireRang();
  ok('« Afficher moins » : de nouveau une rangée', h3.vues.length === h3.cols && h3.bouton?.texte === 'Afficher tout',
     JSON.stringify(h3));
  /* LA LARGEUR CHANGE, LA RANGÉE AUSSI (4.33.0.13) : à 2560 px, cinq places ;
     à 1100, ce qu'en tient la liste — des places de 290 pixels au moins,
     quatorze d'écart, comme les autres rayons —, entières, le chiffre
     toujours à la hauteur de sa vignette. La rangée de cinq à toutes les
     largeurs, c'était des places de 179 pixels à 1 024, et des noms coupés. */
  const largeurTop = () => rang.evaluate(() => Math.round(document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-liste').getBoundingClientRect().width));
  const l1 = await largeurTop();
  await rang.setViewportSize({ width: 1100, height: 900 });
  await attendre(rang, (l) => Math.round(document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-liste').getBoundingClientRect().width) < l - 200, 4000, l1);
  await wait(rang, 300);
  // Repliée, puis dépliée — le « 10 » n'est à l'écran que déplié —, puis repliée de nouveau.
  const deuxEtats = async () => {
    const replie = await lireRang();
    await rang.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
    const deplie = await lireRang();
    await rang.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
    return { replie, deplie };
  };
  const h4 = await deuxEtats();
  await rang.setViewportSize({ width: 2560, height: 1440 });
  await attendre(rang, (l) => Math.round(document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-liste').getBoundingClientRect().width) > l + 600, 4000, l1);
  await wait(rang, 300);
  const h5 = await deuxEtats();
  /* « 10 » À « 15 » RESSERRÉS, À TOUTES LES TAILLES : deux chiffres à la
     hauteur de la vignette dépasseraient la place par la gauche et
     mordraient sur la voisine. Mutant — deux chiffres à la taille d'un seul. */
  const voulues = (lw) => Math.min(5, Math.max(1, Math.floor((lw + 14) / (290 + 14))));
  ok('à 1100 px, les places que la largeur tient, à 2560 cinq ; entières, le chiffre à la hauteur de sa vignette, sans mordre sur la voisine',
     h4.replie.cols === voulues(h4.replie.lw) && h4.replie.cols < 5 && h5.replie.cols === 5
     && [h4.replie, h5.replie].every((h) => h.vues.length === h.cols && h.coupees === 0 && !h.deborde && h.chiffres)
     && [h2, h4.deplie, h5.deplie].every((h) => h.vues.length === 15 && h.lignes === Math.ceil(15 / h.cols) && h.coupees === 0
       && h.chiffres && h.mord === 0),
     JSON.stringify({ h2: [h2.mord], h4: [h4.replie.lw, h4.replie.cols, h4.replie.vues.length, h4.replie.coupees, h4.replie.chiffres, h4.deplie.lignes, h4.deplie.mord],
                      h5: [h5.replie.lw, h5.replie.cols, h5.replie.vues.length, h5.replie.coupees, h5.replie.chiffres, h5.deplie.lignes, h5.deplie.mord] }));
  await rang.close();

  /* l) « À LA UNE » EN RUBAN (4.32.0.4, cf. 229) : ses cinq directs sur une
     ligne qui défile, sans « Afficher tout » — rien ne se replie. Entre deux
     rayons, le seul pied du premier : aucun filet au-dessus d'un rayon
     (4.26.0.3). Et un rayon sans bouton n'a pour pied qu'un filet. Mutant —
     le rayon replié comme une grille. */
  const ray = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(ray);
  await ray.setViewportSize({ width: 1200, height: 900 });
  await attendre(ray, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelectorAll('#tse-accueil .tse-acc-place').length === 15, 10_000);
  await wait(ray, 400);
  const u1 = await ray.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--une'), t = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    const liste = z.querySelector('.tse-acc-liste');
    const cartes = [...liste.children];
    const b = z.querySelector('.tse-acc-plus');
    return { ruban: liste.classList.contains('tse-acc-ruban'), affichage: getComputedStyle(liste).display,
             vues: cartes.filter((c) => !c.hidden).length, lignes: new Set(cartes.map((c) => c.offsetTop)).size,
             bouton: b.hidden ? null : b.textContent,
             premiers: [z.firstElementChild?.localName, t.firstElementChild?.localName],
             filets: [...document.querySelectorAll('#tse-accueil hr')].filter((x) => x.getClientRects().length).length };
  });
  ok('l) cinq directs à la une, en ruban : une seule ligne, les cinq, pas d\'« Afficher tout » ; entre les deux rayons, le seul pied du premier',
     u1.ruban && u1.affichage === 'flex' && u1.vues === 5 && u1.lignes === 1 && u1.bouton === null
     && JSON.stringify(u1.premiers) === '["h2","h2"]' && u1.filets === 4, JSON.stringify(u1));
  await ray.close();
  const peu = await ouvrirAccueil({ visites: { korbek: [1] }, decor: { carrouselChaines: ['solvane', 'orvik', 'tessaly'] },
                                    options: { accueilDebut: false, accueilTop: false } });
  await plateauAccueil(peu);
  await attendre(peu, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 3, 8000);
  await wait(peu, 400);
  const pp = await peu.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--une');
    return { pied: [...z.querySelector('.tse-acc-pied').children].map((x) => x.localName + (x.hidden ? '[hidden]' : '')),
             vues: [...z.querySelectorAll('.tse-acc-carte')].filter((c) => !c.closest('[hidden]')).length };
  });
  ok('trois directs, une rangée qui les tient : pas de bouton, le pied n\'est qu\'un filet',
     JSON.stringify(pp.pied) === '["hr","button[hidden]","hr"]' && pp.vues === 3, JSON.stringify(pp));
  await peu.close();
});

scenario('218. « Depuis le début » — l\'archive du direct en cours, seulement quand on peut la voir, une demande par direct', async () => {
  /* Velmoria et Nyxaria, suivies, sont aussi à la une : c'est sur leurs
     cartes de ce rayon que se lisent les boutons (4.32.0.3 — elles étaient
     dans celui des suivies). */
  const page = await ouvrirAccueil({ visites: { korbek: [1, 2], velmoria: [5] }, decor: { carrouselChaines: ['velmoria', 'nyxaria'] },
                                     options: { accueilTop: false } });
  await plateauAccueil(page, { archives: { korbek: { id: '901' }, velmoria: { id: '902', verrouillee: true } } });
  await attendre(page, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros .tse-acc-debut:not([hidden]):not([data-tse-reserve])')
    && window.tse.accueil.rapport().debut.fermees === 1, 8000);
  const boutons = () => page.evaluate(() => Object.fromEntries(['korbek', 'velmoria', 'nyxaria'].map((l) => {
    const z = document.querySelector(`#tse-accueil-heros [data-tse-cle="${l}"], #tse-accueil [data-tse-cle="${l}"]`);
    const a = z && z.querySelector('.tse-acc-debut');
    if (!z) return [l, 'pas de carte'];
    return [l, a && !a.hidden && !('tseReserve' in a.dataset) ? { href: a.getAttribute('href'), titre: a.title, texte: a.textContent } : null];
  })));
  const b1 = await boutons();
  ok('le héros : un bouton vers l\'archive du direct, à sa première seconde', b1.korbek && b1.korbek.href === '/videos/901?t=1s'
     && b1.korbek.texte === 'Depuis le début' && b1.korbek.titre === 'Revoir le direct de Korbek depuis sa première seconde',
     JSON.stringify(b1.korbek));
  /* SEULEMENT CE QU'ON PEUT VOIR (4.26.0.2). Une archive réservée aux abonnés
     portait un cadenas : « bouton inutile, car pas abonné ». Sans abonnement
     connu, plus de bouton du tout — ni cadenas, ni son infobulle. Mutant —
     le bouton rendu pour une archive réservée. */
  ok('une archive réservée aux abonnés, sans abonnement connu : pas de bouton, pas de cadenas',
     b1.velmoria === null && !(await page.evaluate(() => !!document.querySelector('#tse-accueil .tse-acc-debut--abonnes'))),
     JSON.stringify(b1.velmoria));
  ok('sans archive : pas de bouton', b1.nyxaria === null, JSON.stringify(b1.nyxaria));
  /* SA PLACE, GARDÉE (4.26.0.5). Le bouton paraissait une seconde après la
     carte, et la rangée grandissait d'une ligne : tout ce qui suit
     descendait. Une carte sans bouton en garde la place — invisible, sans
     adresse ni infobulle, donc ni cliquable ni atteignable au clavier —, et
     toutes les cartes du rayon ont la même hauteur. Mutants — la place non
     gardée ; la place gardée visible. */
  const garde = await page.evaluate(() => {
    const carte = (l) => document.querySelector(`#tse-accueil [data-tse-cle="${l}"]`);
    const a = carte('nyxaria').querySelector('.tse-acc-debut');
    return { reserve: 'tseReserve' in a.dataset, vis: getComputedStyle(a).visibility, href: a.getAttribute('href'),
             titre: a.getAttribute('title'), haut: Math.round(a.getBoundingClientRect().height) };
  });
  ok('…mais sa place, gardée : invisible, sans adresse ni infobulle, à la hauteur d\'un bouton',
     garde.reserve && garde.vis === 'hidden' && garde.href === null && garde.titre === null && garde.haut === 24,
     JSON.stringify(garde));
  /* UNE DEMANDE PAR DIRECT, et les jetons dans la foulée : trois chaînes, un
     envoi de chaque, quelle que soit la cadence des peintures. Mutant — la
     garde de dix minutes ôtée pour une archive absente — : Nyxaria est
     redemandée à chaque peinture. */
  await wait(page, 1200);
  const d1 = await page.evaluate(() => window.__accueilDemandes || []);
  const acces1 = await opsAccueil(page, '^TseAccueilAcces$');
  ok('une seule demande pour les trois directs, et un seul lot de jetons', d1.length === 1
     && JSON.stringify([...d1[0]].sort()) === '["korbek","nyxaria","velmoria"]' && acces1 === 1, JSON.stringify({ d1, acces1 }));
  /* DE FOND (4.33.0.10) : « Depuis le début » est un complément que rien
     n'attend à l'écran — ses demandes et ses jetons partent en priorité
     basse (Modern Web Guidance, « deprioritize-background-fetches ») ; le
     Top 15 de la même page, non. Mutant — `{ fond: true }` ôté. */
  const prios218 = await page.evaluate(() => {
    const de = (re) => window.__calls.filter((c) => c.names.some((n) => re.test(n))).map((c) => c.prio);
    return { debut: de(/^TseAccueilDebut$/), acces: de(/^TseAccueilAcces$/), cartes: de(/^TseChannels$/) };
  });
  ok('…« Depuis le début » part en priorité basse, demandes et jetons ; les durées des cartes, que l\'écran attend, non',
     prios218.debut.length >= 1 && prios218.acces.length >= 1 && [...prios218.debut, ...prios218.acces].every((x) => x === 'low')
     && prios218.cartes.length >= 1 && prios218.cartes.every((x) => x === null), JSON.stringify(prios218));
  /* L'ARCHIVE QUI N'EXISTAIT PAS SE REDEMANDE, ELLE SEULE, au bout de dix
     minutes (deux secondes au banc) — et si elle a paru, le bouton aussi. */
  await page.evaluate(() => { window.__accueilArchives.nyxaria = { id: '903' }; });
  await attendre(page, () => !!document.querySelector('#tse-accueil [data-tse-cle="nyxaria"] .tse-acc-debut:not([hidden]):not([data-tse-reserve])'), 6000);
  const d2 = await page.evaluate(() => window.__accueilDemandes || []);
  const b2 = await boutons();
  ok('l\'archive absente se redemande seule, et le bouton paraît quand elle existe', d2.length === 2
     && JSON.stringify(d2[1]) === '["nyxaria"]' && b2.nyxaria?.href === '/videos/903?t=1s', JSON.stringify({ d2, b: b2.nyxaria }));
  const hauteurs = await page.evaluate(() => Object.fromEntries(['nyxaria', 'velmoria'].map((l) =>
    [l, Math.round(document.querySelector(`#tse-accueil [data-tse-cle="${l}"]`).getBoundingClientRect().height)])));
  ok('…et la carte qui l\'a reçu n\'a pas grandi : aussi haute que sa voisine, qui garde la place du sien',
     hauteurs.nyxaria === hauteurs.velmoria && hauteurs.nyxaria > 0, JSON.stringify(hauteurs));
  /* LA MÉMOIRE SE VIDE DE CE QUI N'EST PLUS À L'ÉCRAN (4.26.0.5). Une réponse
     par direct affiché, gardée pour ne pas la redemander — mais rien n'en
     sortait, et le Top 15 change toute la journée. Velmoria s'arrête : sa
     réponse s'oublie une demi-heure plus tard (trois secondes au banc).
     Mutant — rien n'est oublié. */
  const connus0 = (await rapportAccueil(page)).debut.connus;
  await page.evaluate(() => { window.__fx.velmoria = null; });
  await attendre(page, () => !document.querySelector('#tse-accueil [data-tse-cle="velmoria"]'), 6000);
  await attendre(page, (n) => window.tse.accueil.rapport().debut.connus < n, 8000, connus0);
  const connus1 = (await rapportAccueil(page)).debut.connus;
  ok('…et la réponse d\'une chaîne qui n\'est plus à l\'écran s\'oublie, celles des autres restent',
     connus0 === 3 && connus1 === 2, JSON.stringify({ connus0, connus1 }));
  // Réglage coupé : les boutons disparaissent, et plus rien ne part.
  await page.evaluate(() => window.tse.options.poser('accueilDebut', false));
  await attendre(page, () => !document.querySelector('#tse-accueil .tse-acc-debut:not([hidden]):not([data-tse-reserve])'), 3000);
  const n3 = (await page.evaluate(() => window.__accueilDemandes || [])).length;
  await page.evaluate(() => { window.__fx.korbek.createdAt = new Date().toISOString(); });   // un autre direct
  await wait(page, 2500);
  ok('« Depuis le début » coupé : plus de bouton, plus de demande, même pour un direct neuf',
     !(await page.evaluate(() => !!document.querySelector('#tse-accueil .tse-acc-debut:not([hidden]):not([data-tse-reserve])')))
     && (await page.evaluate(() => (window.__accueilDemandes || []).length)) === n3);
  await page.close();

  /* Abonné connu : l'archive réservée s'ouvre, le bouton paraît. Un jeton
     illisible ne dit pas que l'archive est ouverte : sans abonnement connu,
     pas de bouton. Mutants — l'abonnement ignoré ; le jeton illisible pris
     pour une archive ouverte. */
  const abo = await ouvrirAccueil({ visites: { velmoria: [1], korbek: [3] }, abos: ['velmoria'], decor: { carrouselChaines: ['korbek'] },
                                    options: { accueilTop: false } });
  await plateauAccueil(abo, { archives: { velmoria: { id: '902', verrouillee: true }, korbek: { id: '905', illisible: true } } });
  await attendre(abo, () => !!document.querySelector('#tse-accueil-heros [data-tse-cle="velmoria"] .tse-acc-debut:not([hidden]):not([data-tse-reserve])')
    && window.tse.accueil.rapport().debut.illisibles === 1, 8000);
  const ba = await abo.evaluate(() => {
    const a = document.querySelector('#tse-accueil-heros [data-tse-cle="velmoria"] .tse-acc-debut');
    const k = document.querySelector('#tse-accueil [data-tse-cle="korbek"] .tse-acc-debut');
    return { titre: a.title, href: a.getAttribute('href'), korbek: !!k && !k.hidden && !('tseReserve' in k.dataset), d: window.tse.accueil.rapport().debut };
  });
  ok('abonné connu à une chaîne qui réserve ses archives : le bouton paraît',
     ba.titre === 'Revoir le direct de Velmoria depuis sa première seconde' && ba.href === '/videos/902?t=1s', JSON.stringify(ba));
  ok('…un jeton illisible, sans abonnement connu : pas de bouton', !ba.korbek && ba.d.illisibles === 1 && ba.d.archives === 2,
     JSON.stringify(ba));
  await abo.close();

  /* PAR LOTS DE QUINZE : vingt et un directs à l'écran — la bannière, les
     cinq à la une, les quinze du Top 15 —, et le faux Twitch refuse tout
     envoi de plus de quinze alias, comme le vrai. Mutant — le lot à
     vingt-cinq — : tout est refusé, aucun bouton. */
  const seize = ['korbek', ...UNE_ACCUEIL, ...TOP_ACCUEIL];
  const lots = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(lots, { archives: Object.fromEntries(seize.map((l, i) => [l, { id: String(500 + i) }])) });
  // Les seize à l'écran d'abord, « Depuis le début » ensuite : ils sont demandés à la même peinture.
  await attendre(lots, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15, 10_000);
  await lots.evaluate(() => window.tse.options.poser('accueilDebut', true));
  const BOUTONS_VUS = '#tse-accueil .tse-acc-debut:not([hidden]):not([data-tse-reserve]), #tse-accueil-heros .tse-acc-debut:not([hidden]):not([data-tse-reserve])';
  await attendre(lots, (sel) => document.querySelectorAll(sel).length === 21, 10_000, BOUTONS_VUS);
  const dl = await lots.evaluate(() => window.__accueilDemandes || []);
  ok('vingt et un directs : deux envois de quinze au plus, chacun demandé une fois', dl.length === 2 && dl.every((d) => d.length <= 15)
     && new Set(dl.flat()).size === 21 && dl.flat().length === 21, JSON.stringify(dl.map((d) => d.length)));
  await lots.close();

  /* TROIS REFUS DE FORME, ET LA VOIE SE TAIT POUR LA SESSION — une pause
     après chacun des deux premiers. Mutant — se taire au premier refus — :
     un hoquet du service coupe la fonction jusqu'au rechargement. */
  const refus = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilTop: false } });
  await refus.evaluate(() => { window.__accueilSchema = 2; });
  await plateauAccueil(refus, { archives: { korbek: { id: '901' } } });
  await attendre(refus, () => !!document.querySelector('#tse-accueil-heros .tse-acc-heros .tse-acc-debut:not([hidden]):not([data-tse-reserve])'), 8000);
  const rr = await rapportAccueil(refus);
  ok('deux refus de forme, puis le service répond : le bouton paraît', rr.debut.refus === 2 && !rr.debut.refuse,
     JSON.stringify(rr.debut));
  await refus.evaluate(() => { window.__accueilSchema = true; window.__fx.korbek.createdAt = new Date().toISOString(); });
  await attendre(refus, () => window.tse.accueil.rapport().debut.refuse, 8000);
  const avant = await opsAccueil(refus, '^TseAccueilDebut$');
  await wait(refus, 2500);
  const rr2 = await rapportAccueil(refus);
  ok('trois refus d\'affilée : la voie se tait pour la session', rr2.debut.refuse && rr2.debut.refus === 5
     && await opsAccueil(refus, '^TseAccueilDebut$') === avant, JSON.stringify(rr2.debut));
  await refus.close();
});

scenario('219. L\'aperçu au survol sur l\'accueil — nos cartes et celles de Twitch, et nulle part ailleurs', async () => {
  const page = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilTop: false, accueilDebut: false } });
  await plateauAccueil(page);
  await attendre(page, () => !!document.querySelector('#tse-accueil .tse-acc-carte[data-tse-cle="tessaly"]'), 6000);
  const ouvert = () => apercuDe(page);
  const survoler = (sel) => page.evaluate((s) => document.querySelector(s).dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })), sel);
  const quitter = (sel) => page.evaluate((s) => document.querySelector(s).dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })), sel);
  // a) Une carte de l'extension.
  await survoler('#tse-accueil .tse-acc-carte[data-tse-cle="tessaly"] .tse-acc-vignette');
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  ok('survoler une carte du rayon ouvre l\'aperçu de sa chaîne', await ouvert() === 'tessaly');
  await quitter('#tse-accueil .tse-acc-carte[data-tse-cle="tessaly"] .tse-acc-vignette');
  await attendre(page, () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  ok('…et le quitter le referme', await ouvert() === null);
  /* b) UNE CARTE DE TWITCH, reconnue à sa miniature de direct. Mutant — la
     carte cherchée par `.side-nav-card` seule — : rien ne s'ouvre. */
  await survoler('a[data-a-target="preview-card-image-link"][href="/brenvik"]');
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  ok('survoler une carte d\'un rayon de Twitch ouvre l\'aperçu de sa chaîne', await ouvert() === 'brenvik'
     && await page.evaluate(() => document.querySelector('a[href="/brenvik"][data-a-target="preview-card-image-link"]').dataset.tseSurvol === 'brenvik'));
  await quitter('a[data-a-target="preview-card-image-link"][href="/brenvik"]');
  await attendre(page, () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  // c) Ni le lien du nom (pas de miniature), ni le héros (il est son propre aperçu).
  await survoler('a[data-a-target="preview-card-channel-link"][href="/brenvik"]');
  await survoler('#tse-accueil-heros .tse-acc-heros-lien');
  await wait(page, 700);
  ok('ni le lien du nom d\'une carte de Twitch, ni l\'image du héros n\'ouvrent d\'aperçu', await ouvert() === null);
  // d) Réglage de l'accueil coupé : plus d'aperçu sur l'accueil, celui de la barre demeure.
  await page.evaluate(() => window.tse.options.poser('accueilApercu', false));
  await survoler('a[data-a-target="preview-card-image-link"][href="/xray"]');
  await wait(page, 700);
  ok('« Aperçu au survol sur l\'accueil » coupé : rien sur les cartes de l\'accueil', await ouvert() === null);
  await hoverLogin(page, 'nyxaria');
  await attendre(page, () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  ok('…mais la barre garde le sien', await ouvert() === 'nyxaria');
  await page.evaluate(() => document.querySelector('.side-nav-card[data-tse-login="nyxaria"]')
    .dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })));
  await attendre(page, () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  // e) « Afficher l'aperçu » coupé : l'accueil suit, même son propre réglage rallumé.
  await page.evaluate(() => { window.tse.options.poser('accueilApercu', true); window.tse.options.poser('apercu', false); });
  await survoler('#tse-accueil .tse-acc-carte[data-tse-cle="tessaly"] .tse-acc-vignette');
  await wait(page, 700);
  ok('« Afficher l\'aperçu » coupé : l\'accueil n\'en ouvre pas non plus', await ouvert() === null);
  await page.close();
  /* f) HORS DE L'ACCUEIL, la même carte de Twitch n'ouvre rien : la règle vit
     à l'adresse « / ». Mutant — `carteSurvolee` sans la garde d'adresse — :
     tout le site gagne un aperçu que personne n'a réglé. */
  const ailleurs = await ouvrirAccueil({ chemin: '/directory' });
  await plateauAccueil(ailleurs);
  await ailleurs.evaluate(() => {
    const m = document.createElement('main');
    const a = document.createElement('a');
    a.href = '/aeltris';
    a.setAttribute('data-a-target', 'preview-card-image-link');
    const img = document.createElement('img');
    img.src = 'https://static-cdn.jtvnw.net/previews-ttv/live_user_aeltris-640x360.jpg';
    a.appendChild(img); m.appendChild(a); document.getElementById('root').appendChild(m);
    a.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
  });
  await wait(ailleurs, 700);
  ok('hors de l\'accueil, la même carte de Twitch n\'ouvre pas d\'aperçu',
     !(await ailleurs.evaluate(() => !!document.querySelector('.tse-preview[data-tse-visible="true"]'))));
  await ailleurs.close();
});

/* ── L'ACCUEIL D'EMBLÉE (4.26.0.5) ───────────────────────────────────────────
   « Il y a un décalage avec la homepage native de Twitch pendant quelques
   secondes, puis la nouvelle homepage. » Ce qui se voit se mesure à l'image :
   une sonde, posée avant tout script de la page, relève à chaque image ce qui
   est À L'ÉCRAN — visible, et pas sous un `visibility: hidden` — : le
   carrousel de Twitch, ses rayons, notre héros, notre section, le voile. Et
   les décalages de mise en page, que le navigateur compte lui-même
   (`layout-shift`). Tout ce qui change la page dans une tâche est fait avant
   l'image suivante : la sonde voit ce que l'œil voit. */
// Chromium compte les décalages ; Firefox ne les dit pas, et le banc ne les invente pas.
const sansDecalage = (x) => (MOTEUR === 'firefox' ? x.decalage === null : x.decalage !== null && x.decalage < 0.005);
const SONDE_IMAGES = `
  /* La mise en page de Twitch, là où elle compte ici : la barre latérale à
     côté de la page, et non au-dessus. Sans quoi chaque carte qu'elle gagne
     ou perd déplace tout l'accueil — un décalage qui n'existe pas chez Twitch. */
  // documentElement n'existe pas toujours à ce stade (cf. freshTwitch) : on attend qu'il soit là.
  const st = document.createElement('style');
  st.textContent = '#side-nav{position:fixed!important;left:0;top:0;width:240px!important;height:100vh;overflow:auto} main{margin-left:240px}';
  const poserStyle = () => { const r = document.head || document.documentElement; if (r) r.appendChild(st); else setTimeout(poserStyle, 0); };
  poserStyle();
  window.__images = [];
  window.__decalages = [];
  try {
    // Un type inconnu du navigateur (Firefox) s'observe sans erreur, et sans rien rendre : non mesuré n'est pas « aucun ».
    if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) throw new Error('layout-shift');
    new PerformanceObserver((liste) => {
      for (const e of liste.getEntries()) {
        window.__decalages.push({ t: Math.round(e.startTime), v: e.value,
          sources: (e.sources || []).map((s) => (s.node && s.node.nodeType === 1)
            ? s.node.localName + (s.node.id ? '#' + s.node.id : '') + (s.node.className && typeof s.node.className === 'string' ? '.' + s.node.className.split(' ')[0] : '')
            : '?') });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) { window.__decalages = null; }
  const vu = (el) => !!el && el.isConnected && el.getClientRects().length > 0
    && getComputedStyle(el).visibility === 'visible';
  const relever = window.__relever = () => {
    const top = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    return {
      t: Math.round(performance.now()),
      accueil: !!document.querySelector('main .root-scrollable__content .page-accueil'),
      car: vu(document.querySelector('[data-a-target="front-page-carousel"]')),
      rangs: vu(document.querySelector('[data-a-target="front-page-main-content"] h2')),
      heros: vu(document.querySelector('#tse-accueil-heros .tse-acc-heros-cadre')),
      // Un titre de rayon à nous qui se voit — le premier n'est pas toujours celui-là (4.32.0.3).
      sect: [...document.querySelectorAll('#tse-accueil .tse-acc-titre')].some(vu),
      voile: document.documentElement.hasAttribute('data-tse-accueil-voile'),
      attente: !!document.querySelector('#tse-accueil .tse-acc-place--attente'),
      places: document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length,
      topH: top && !top.hidden ? Math.round(top.getBoundingClientRect().height) : null,
      // Nos titres de rayon sur ceux de Twitch, au pixel, quand les deux se voient.
      ecart: (() => {
        const n = [...document.querySelectorAll('#tse-accueil .tse-acc-titre')].find(vu), t = document.querySelector('[data-a-target="front-page-main-content"] h2');
        return vu(n) && vu(t) ? Math.round(n.getBoundingClientRect().left - t.getBoundingClientRect().left) : null;
      })(),
    };
  };
  const regarder = () => {
    window.__images.push(relever());
    if (window.__images.length < 4000) requestAnimationFrame(regarder);
  };
  requestAnimationFrame(regarder);`;
async function ouvrirDemblee({ decor = {}, visites = { korbek: [1, 3] }, suivies = SUIVIES_ACCUEIL, top = TOP_ACCUEIL,
                               retard = {}, options = {}, chemin = '/', cache = false, horsLigne = [] } = {}) {
  const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
  const fx = Object.fromEntries(Object.entries(suivies).map(([l, x]) =>
    [l, { id: x.id, createdAt: h(x.depuis), viewers: x.v, game: x.jeu, tags: ['Français'], title: x.titre }]));
  for (const [i, l] of ['aeltris', 'brenvik', 'xray', 'quebec'].entries()) {
    fx[l] = { id: String(60 + i), createdAt: h(50 + i * 9), viewers: 3000 - i * 400, game: 'VALORANT', tags: ['Français'], title: 'Direct ' + l };
  }
  // Les directs du carrousel, « À la une » (4.32.0.3), en direct comme sur le vrai.
  for (const [i, l] of UNE_ACCUEIL.entries()) {
    fx[l] = { id: String(70 + i), createdAt: h(25 + i * 11), viewers: 9000 - i * 700, game: 'Just Chatting', tags: ['Français'], title: 'À la une ' + l };
  }
  for (const l of horsLigne) fx[l] = null;
  const cfg = {
    decor: decor === false ? null : { rayons: RAYONS_ACCUEIL, ...decor }, visites,
    options: { accueilVideo: false, accueilDebut: false, ...options },
    roster: Object.fromEntries(Object.keys(suivies).map((l) => [l, Date.now() - 3600e3])),
    depart: {
      __fx: fx, __retardOp: retard,
      __tagTop: { 'Français': top.map((l, i) => ({ login: l, nom: l.charAt(0).toUpperCase() + l.slice(1),
        viewers: Math.max(40000 - i * 3000, 2600 - i * 100), createdAt: h(30 + i * 7), game: i % 2 ? 'Just Chatting' : 'VALORANT', tags: ['Français'] })) },
      __cats: [{ name: 'Just Chatting', viewers: 400000 }, { name: 'VALORANT', viewers: 250000 }],
    },
  };
  // Le stockage, dans la page seulement (4.33.0.5, cf. ouvrirAccueil).
  const init = `(() => { const c = ${JSON.stringify(cfg)}; const n = Date.now();
    if (window === window.top) try {
      localStorage.setItem('tse:roue', 'vu'); localStorage.setItem('tse:indice', 'vu');
      localStorage.setItem('tse:options', JSON.stringify(c.options));
      if (c.visites) localStorage.setItem('tse:visits', JSON.stringify(Object.fromEntries(
        Object.entries(c.visites).map(([l, h]) => [l, h.map((x) => n - x * 3600e3)]))));
      localStorage.setItem('tse:roster', JSON.stringify(c.roster));
    } catch { /* stockage refusé */ }
    window.__accueil = c.decor; window.__depart = c.depart;
    // Un onglet ouvert en arrière-plan : caché dès le départ, montré par __montrer().
    if (${cache ? 'true' : 'false'}) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !window.__visibleA });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.__visibleA ? 'visible' : 'hidden') });
      window.__montrer = () => { window.__visibleA = performance.now(); document.dispatchEvent(new Event('visibilitychange'));
        window.__aussitot = window.__relever(); };
    }
    ${SONDE_IMAGES}
  })();`;
  return freshTwitch('<!doctype html><html><body>x</body></html>', [], chemin, init);
}
/* Ce que disent les images, depuis que l'accueil de Twitch est dans la page :
   combien montrent son carrousel, combien ses rayons sans les nôtres
   au-dessus, combien le voile — et le décalage cumulé de la mise en page. */
const lireImages = (page) => page.evaluate(() => {
  const im = window.__images.filter((x) => x.accueil);
  const debut = im.length ? im[0].t : null;
  const leve = im.findIndex((x) => !x.voile);
  return {
    images: im.length, debut,
    carrousel: im.filter((x) => x.car).length,
    rangsSeuls: im.filter((x) => x.rangs && !(x.sect && x.heros)).length,
    voilees: im.filter((x) => x.voile).length,
    premiere: leve >= 0 ? { t: im[leve].t, heros: im[leve].heros, sect: im[leve].sect, car: im[leve].car } : null,
    attente: im.filter((x) => x.attente).length,
    hauteursTop: [...new Set(im.filter((x) => x.sect && x.topH !== null).map((x) => x.topH))],
    places: Math.max(0, ...im.map((x) => x.places)),
    decalage: window.__decalages === null ? null
      : Math.round(window.__decalages.filter((d) => debut !== null && d.t >= debut).reduce((s, d) => s + d.v, 0) * 10000) / 10000,
    sources: window.__decalages ? [...new Set(window.__decalages.filter((d) => debut !== null && d.t >= debut).flatMap((d) => d.sources))] : null,
    rapport: (() => { const r = window.tse.accueil.rapport(); return { chrono: r.chrono, voile: r.voile, amorce: r.amorce, heros: { montre: r.heros.montre, precharges: r.heros.precharges, place: r.heros.place, vue: r.heros.vue }, synchrones: r.synchrones }; })(),
  };
});

scenario('220. L\'accueil d\'emblée — jamais celui de Twitch le temps des données, et rien qui bouge en arrivant', async () => {
  /* a) LES DONNÉES AVANT TWITCH, ET SON CARROUSEL APRÈS NOUS : la panne
     signalée. L'amorce demande les chaînes suivies au démarrage de la page ;
     Twitch pose son accueil à 700 ms, et son carrousel une seconde et demie
     plus tard, quand ses données à lui sont là. La 4.26.0.4 le laissait à
     l'écran jusqu'à la peinture suivante. Le voile, posé au démarrage, est
     levé avant que rien ne paraisse ; le héros est peint dans la même image
     que l'accueil de Twitch ; ses images sont parties avant lui. Mutants —
     le carrousel masqué à la seule peinture ; la pose regroupée à 150 ms ;
     l'amorce retirée ; le préchargement oublié. */
  const a = await ouvrirDemblee({ decor: { delai: 700, carrouselApres: 1500 }, retard: { TseChannels: 120 } });
  await attendre(a, () => window.__images.filter((x) => x.accueil).length > 150
    && !!document.querySelector('[data-a-target="front-page-carousel"]'), 12_000);
  await wait(a, 600);
  const ia = await lireImages(a);
  const precharge = await a.evaluate(() => {
    const debut = window.__images.find((x) => x.accueil)?.t ?? Infinity;
    const r = performance.getEntriesByType('resource').find((e) => /live_user_korbek-1280x720/.test(e.name));
    return r ? Math.round(r.startTime) < debut : null;
  });
  ok('les données avant Twitch : pas une image du carrousel de Twitch, ni de ses rayons sans les nôtres — le carrousel arrivé après nous compris',
     ia.images > 100 && ia.carrousel === 0 && ia.rangsSeuls === 0, JSON.stringify(ia));
  ok('…le voile levé avant que l\'accueil de Twitch ne paraisse, sur la réponse de l\'amorce, et le héros peint dans sa première image',
     ia.voilees === 0 && ia.rapport.voile.levees.donnees === 1 && ia.rapport.voile.poses === 1
     && ia.rapport.amorce.demandees >= 3 && ia.rapport.amorce.faites === 1
     && ia.premiere && ia.premiere.heros && ia.premiere.sect, JSON.stringify(ia));
  ok('…ses images demandées avant lui, et la page ne bouge pas en arrivant',
     precharge === true && ia.rapport.heros.precharges === 1 && sansDecalage(ia),
     JSON.stringify({ precharge, decalage: ia.decalage, sources: ia.sources }));
  /* L'AMORCE NE DOUBLE PAS LA BARRE : la barre sonde les mêmes chaînes à son
     premier balayage, pendant que la réponse de l'amorce est en route — elle
     ne les redemande pas. Mutant — pollRoster qui ignore ce qui est en vol. */
  const demandes = await a.evaluate(() => {
    const t = {};
    for (const c of window.__calls) if (c.op === 'TseChannels') for (const l of c.ops) (t[l] ||= []).push(c.t);
    // L'écart entre les deux premières demandes : la fraîcheur du cache (0,6 s au banc), jamais moins.
    return Object.fromEntries(Object.entries(t).map(([l, x]) => [l, x.length > 1 ? x[1] - x[0] : null]));
  });
  ok('…et chaque chaîne suivie n\'est pas redemandée tant que sa réponse est en route',
     ['korbek', 'velmoria', 'nyxaria'].every((l) => demandes[l] === null || demandes[l] >= 500), JSON.stringify(demandes));
  await a.close();

  /* b) TWITCH AVANT LES DONNÉES : son accueil à 600 ms, la réponse plus d'une
     seconde après le démarrage. Le voile le couvre, puis se lève sur la réponse — dans la
     même tâche que la peinture : la première image dévoilée montre le héros
     et la section, jamais l'accueil de Twitch. Mutants — le voile jamais posé ;
     levé avant la peinture ; la peinture attendue au réveil. */
  const b = await ouvrirDemblee({ decor: { delai: 600 }, retard: { TseChannels: 1200 } });
  await attendre(b, () => window.tse.accueil.rapport().heros.montre && !document.documentElement.hasAttribute('data-tse-accueil-voile'), 10_000);
  await wait(b, 800);
  const ib = await lireImages(b);
  ok('Twitch avant les données : voilé le temps de la réponse, puis notre accueil entier, dans la même image',
     ib.voilees > 10 && ib.carrousel === 0 && ib.rangsSeuls === 0 && ib.rapport.voile.levees.donnees === 1
     && ib.premiere && ib.premiere.heros && ib.premiere.sect && !ib.premiere.car, JSON.stringify(ib));
  ok(MOTEUR === 'firefox' ? '…le décalage de la mise en page : non mesuré, Firefox ne le dit pas' : '…sans décalage de la mise en page', sansDecalage(ib), JSON.stringify({ d: ib.decalage, s: ib.sources }));
  /* SA PLACE N'A PAS ÉTÉ JUGÉE SOUS LE VOILE, où rien ne se voit : elle l'est
     au lever, dans la même tâche, et c'est la première. Et c'est la réponse
     qui l'a levé, pas le réveil d'après. Mutants — la place jugée sous le
     voile (elle tombe à la dernière) ; la place pas revue au lever ; la
     réponse ignorée (le réveil lève). */
  const cb = ib.rapport.chrono;
  ok('…sa place vue au lever du voile, et c\'est la première ; levé par la réponse, pas par le réveil',
     ib.rapport.heros.place === 'defileur' && ib.rapport.heros.vue && cb.vue !== null && cb.voile !== null
     && cb.vue >= cb.voile && ib.premiere && cb.vue <= ib.premiere.t && !ib.rapport.voile.levees.reveil,
     JSON.stringify({ r: ib.rapport, premiere: ib.premiere }));
  await b.close();

  /* c) LES DONNÉES QUI NE VIENNENT PAS : la réponse à quatre secondes. Le voile
     ne tient qu'une seconde et demie une fois l'accueil de Twitch là — au-delà,
     mieux vaut l'accueil de Twitch qu'une page vide —, puis le héros le
     remplace à la réponse, sans attendre le réveil. Mutants — le voile sans
     borne ; levé à la pose. */
  const c = await ouvrirDemblee({ decor: { delai: 600 }, retard: { TseChannels: 4000 } });
  await attendre(c, () => window.tse.accueil.rapport().heros.montre, 12_000);
  await wait(c, 400);
  const ic = await lireImages(c);
  /* LA LEVÉE TOMBE ENTRE DEUX IMAGES : la dernière voilée, et la suivante. Une
     machine lente en saute, et le voile se lisait trop court du morceau
     perdu — 1 271 ms pour 1 490. Chaque borne se tient donc du bon côté, et le
     départ est l'arrivée de l'accueil de Twitch, pas sa première image. */
  const levee = ic.voilees ? await c.evaluate(() => {
    const im = window.__images.filter((x) => x.accueil), fin = im.findLastIndex((x) => x.voile);
    const debut = window.tse.accueil.rapport().chrono.defileur;
    return { auMoins: im[fin].t - debut, auPlus: im[fin + 1].t - debut, debutJuste: debut <= im[0].t + 50 };
  }) : null;
  ok('les données qui tardent : voilé une seconde et demie, puis l\'accueil de Twitch, puis le nôtre à la réponse',
     ic.rapport.voile.levees.attente === 1 && !!levee && levee.debutJuste && levee.auPlus >= 1300 && levee.auMoins <= 2100 && ic.carrousel > 0 && ic.rapport.heros.montre,
     JSON.stringify({ levee, voile: ic.rapport.voile, carrousel: ic.carrousel, chrono: ic.rapport.chrono }));
  const apres = await c.evaluate(() => ({ remplace: window.__images.slice(-20).every((x) => !x.car && x.heros),
                                          parDonnees: window.tse.accueil.rapport().peinturesDonnees }));
  ok('…et le héros a remplacé le carrousel, peint par la réponse elle-même et non au réveil suivant',
     apres.remplace && apres.parDonnees >= 1, JSON.stringify(apres));
  await c.close();

  /* d) LE TOP 15 EN ATTENTE DE SON CLASSEMENT : ses cinq premières places,
     vides, à leur taille exacte. Les places arrivent sans que le rayon change
     de hauteur — le bouton « Afficher tout » compris, que quinze places pour
     cinq colonnes font paraître —, et les rayons de Twitch, dessous, ne
     bougent pas. Avec « Depuis le début », qui garde sa place. Mutants — pas
     de places en attente ; le pied sans sa hauteur. */
  const d = await ouvrirDemblee({ decor: { delai: 300 }, retard: { TseChannels: 60, TseTagTop: 700 },
                                  options: { accueilTop: true, accueilDebut: true } });
  await attendre(d, () => window.__images.some((x) => x.places >= 5), 12_000);
  await wait(d, 1500);
  const id = await lireImages(d);
  ok('le Top 15 en attente : cinq places vides, puis les vraies, et le rayon garde sa hauteur au pixel',
     id.attente > 5 && id.places >= 5 && id.hauteursTop.length === 1 && sansDecalage(id),
     JSON.stringify({ attente: id.attente, places: id.places, h: id.hauteursTop, d: id.decalage, s: id.sources }));
  await d.close();

  /* f) OUVERT EN ARRIÈRE-PLAN : un onglet caché ne peint pas. L'accueil y est
     posé, pas peint ; en y venant, on voyait celui de Twitch jusqu'au réveil
     suivant. Il se peint à l'instant où l'onglet se montre, avant la première
     image : l'état se lit donc aussi dans l'instant même (4.33.0.30) — sur une
     machine chargée, un autre réveil avait le temps de peindre avant l'image,
     et cachait le défaut. Mutant — rien de fait au retour. */
  const g = await ouvrirDemblee({ decor: { delai: 600 }, retard: { TseChannels: 120 }, cache: true });
  await attendre(g, () => !!document.getElementById('tse-accueil') && window.tse.accueil.rapport().amorce.faites === 1, 8000);
  await wait(g, 500);
  await g.evaluate(() => window.__montrer());
  /* On compte les images, pas les millisecondes (4.33.0.30) : six cents n'en
     font que huit sur un Firefox chargé, et le test en veut plus de dix. */
  await attendre(g, () => window.__images.filter((x) => x.accueil && x.t > window.__visibleA).length > 20, 10_000);
  const ig = await g.evaluate(() => {
    const im = window.__images.filter((x) => x.accueil && x.t > window.__visibleA);
    return { images: im.length, carrousel: im.filter((x) => x.car).length,
             rangsSeuls: im.filter((x) => x.rangs && !(x.sect && x.heros)).length,
             premiere: im[0] ? { heros: im[0].heros, sect: im[0].sect } : null,
             aussitot: { heros: window.__aussitot.heros, sect: window.__aussitot.sect } };
  });
  ok('ouvert en arrière-plan : à l\'instant où l\'onglet se montre, notre accueil, dès la première image',
     ig.images > 10 && ig.carrousel === 0 && ig.rangsSeuls === 0 && ig.premiere && ig.premiere.heros && ig.premiere.sect
     && ig.aussitot.heros && ig.aussitot.sect,
     JSON.stringify(ig));
  await g.close();

  /* g) BIEN APRÈS L'ARRIVÉE, REACT REDESSINE : le carrousel seul, puis tout
     l'accueil. Le carrousel neuf est masqué dès sa première image — la règle
     que porte <html> —, l'ancien lâché ; la section emportée est reposée dans
     la même image. Mutants — le carrousel masqué par la seule classe ; les
     anciens carrousels gardés ; la section reposée à cent cinquante
     millisecondes. */
  const r = await ouvrirDemblee({ decor: { delai: 600 }, retard: { TseChannels: 60 } });
  await attendre(r, () => window.tse.accueil.rapport().heros.montre, 8000);
  await wait(r, 2600);   // au-delà des deux secondes où la page est suivie de près (banc)
  const t0r = await r.evaluate(() => { const t = performance.now(); window.__accueilRecarrousel(); return t; });
  await wait(r, 700);
  /* Avant que l'accueil ne se refasse : la peinture qui suivrait, carrousel
     neuf hors de ses masques, viderait tout et cacherait l'oubli. */
  const [t1r, masquesRecarrousel] = await r.evaluate(() => {
    const n = window.tse.accueil.rapport().carrousel.masques;
    const t = performance.now(); window.__accueilRemonter(); return [t, n];
  });
  await wait(r, 700);
  /* Le héros seul emporté : il revient dans la même image. Quatre fois, à
     des instants que le réveil du banc (100 ms) ne rattrape pas tous : un
     réveil tombé par chance entre l'emport et l'image suivante le
     reposerait aussi, et l'oubli passerait une fois sur six. */
  const t2r = await r.evaluate(() => performance.now());
  for (let i = 0; i < 4; i++) {
    await r.evaluate(() => document.getElementById('tse-accueil-heros').remove());
    await wait(r, 230);
  }
  await wait(r, 300);
  const ir = await r.evaluate(([a, b, c]) => {
    const im = window.__images.filter((x) => x.t > a);
    const apresRemontee = im.filter((x) => x.t > b);
    return { images: im.length, carrousel: im.filter((x) => x.car).length,
             rangsSeuls: apresRemontee.filter((x) => x.rangs && !(x.sect && x.heros)).length,
             sansHeros: im.filter((x) => x.t > c && !x.heros).length,
             masques: window.tse.accueil.rapport().carrousel.masques };
  }, [t0r, t1r, t2r]);
  ir.masquesRecarrousel = masquesRecarrousel;
  ok('bien après l\'arrivée, React redessine : le carrousel neuf masqué dès sa première image, l\'ancien lâché, la section et le héros reposés dans la même image',
     ir.images > 20 && ir.carrousel === 0 && ir.rangsSeuls === 0 && ir.sansHeros === 0
     && ir.masquesRecarrousel === 1 && ir.masques === 1, JSON.stringify(ir));
  await r.close();

  /* i) LES RAYONS DE TWITCH APRÈS SA COLONNE : nos titres se calent sur les
     siens dans l'image même où ils paraissent, et non à la peinture suivante.
     Mutant — l'alignement laissé à la seule peinture. */
  const al = await ouvrirDemblee({ decor: { delai: 600, rayonsApres: 900 }, retard: { TseChannels: 60 } });
  await attendre(al, () => window.__images.some((x) => x.rangs), 8000);
  await wait(al, 500);
  const ial = await al.evaluate(() => {
    const im = window.__images.filter((x) => x.rangs);
    return { images: im.length, ecarts: [...new Set(im.map((x) => x.ecart))] };
  });
  ok('les rayons de Twitch après sa colonne : nos titres sur les siens, au pixel, dès qu\'ils paraissent',
     ial.images > 10 && ial.ecarts.length === 1 && ial.ecarts[0] === 0, JSON.stringify(ial));
  await al.close();

  /* h) SANS L'ACCUEIL DE TWITCH, ET SANS RÉPONSE : le voile, posé au
     démarrage sur un défileur qui n'existe pas, ne reste pas sur <html> — il
     part à son plafond (six secondes ; trois au banc). Mutant — le voile
     sans plafond. */
  const v = await ouvrirDemblee({ decor: false, retard: { TseChannels: 9000 } });
  await attendre(v, () => !document.documentElement.hasAttribute('data-tse-accueil-voile'), 6000);
  const rv = await v.evaluate(() => ({ attr: document.documentElement.hasAttribute('data-tse-accueil-voile'),
                                       voile: window.tse.accueil.rapport().voile }));
  ok('sans accueil de Twitch ni réponse : le voile part à son plafond',
     !rv.attr && rv.voile.levees.plafond === 1 && rv.voile.dureeMs >= 2900, JSON.stringify(rv));
  await v.close();

  /* j) UNE CHAÎNE QUI PASSE EN DIRECT, L'ACCUEIL DÉJÀ À L'ÉCRAN : la barre
     l'apprend à son relevé suivant, et l'accueil la peint au lot même qui la
     lui apprend, pas au réveil d'après (cinq secondes sur la vraie page).
     Korbek, la seule visitée : jusque-là, la bannière tenait la première du
     rayon (4.32.0.1) ; elle lui revient. Mutant — la réponse ignorée. */
  const j = await ouvrirDemblee({ decor: { delai: 600 }, retard: { TseChannels: 40 }, horsLigne: ['korbek'] });
  await attendre(j, () => !!document.getElementById('tse-accueil') && window.tse.accueil.rapport().amorce.faites === 1, 8000);
  await wait(j, 800);
  const tete = () => j.evaluate(() => ({ cle: document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])')?.dataset.tseCle ?? null,
                                         sansVisite: window.tse.accueil.rapport().heros.sansVisite, n: window.tse.accueil.rapport().peinturesDonnees }));
  const j0 = await tete();
  await j.evaluate(() => { window.__fx.korbek = { id: '12', createdAt: new Date(Date.now() - 42 * 60_000).toISOString(), viewers: 2310,
                                                  game: 'Just Chatting', tags: ['Français'], title: 'On discute de tout' }; });
  await attendre(j, () => document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])')?.dataset.tseCle === 'korbek', 8000);
  const j1 = await tete();
  ok('une chaîne qui passe en direct, l\'accueil déjà là : le héros peint au lot même qui l\'apprend',
     j0.cle !== null && j0.cle !== 'korbek' && j0.sansVisite && j1.cle === 'korbek' && !j1.sansVisite && j1.n > j0.n,
     JSON.stringify({ j0, j1 }));
  await j.close();

  /* e) RIEN À ATTENDRE : pas de bannière — « Comme Twitch ». Rien ne se
     demande, aucun voile ne se pose, et l'accueil de Twitch se montre tel
     quel. (Jusqu'à la 4.32.0, « aucune chaîne visitée » suffisait : la
     bannière n'en prenait pas d'autre. Elle prend maintenant la plus
     regardée des suivies en direct, et attend donc les chaînes suivies.
     Depuis la 4.32.0.3, plus de rayon des suivies pour attendre quoi que ce
     soit ; « À la une » lit le carrousel, qui n'existe pas avant Twitch.)
     Et l'accueil coupé : il ne se pose même pas. */
  const e = await ouvrirDemblee({ visites: null, options: { accueilTete: 'twitch' } });
  await attendre(e, () => window.__images.filter((x) => x.accueil).length > 30, 8000);
  const ie = await lireImages(e);
  ok('rien à attendre : ni voile ni amorce, et l\'accueil de Twitch montré tel quel',
     ie.voilees === 0 && ie.rapport.voile.poses === 0 && ie.rapport.amorce.demandees === 0 && ie.carrousel > 0,
     JSON.stringify(ie.rapport));
  await e.close();
  /* e') SANS VISITE, LA BANNIÈRE (4.32.0.1) : elle prendra la plus regardée
     des suivies en direct, et l'amorce les demande donc — le voile ne se
     lève qu'une fois la bannière peinte, pas sur le carrousel de Twitch
     qu'elle remplacerait sous vos yeux. Mutant — l'amorce qui ne demande que
     les chaînes visitées.
     L'ACCUEIL DE TWITCH D'ABORD, LES DONNÉES ENSUITE (4.32.0.4) : sans
     retard, la réponse et le décor (200 ms) se croisaient à quelques
     millisecondes près ; quand la réponse gagnait, le voile se levait sur un
     défileur qui n'existait pas encore — le cas a), juste lui aussi —, et
     l'assertion tombait. Quatre cents millisecondes : le défileur est là
     bien avant, la borne du voile (1,5 s) bien après. */
  const e2 = await ouvrirDemblee({ visites: null, retard: { TseChannels: 400 } });
  await attendre(e2, () => window.tse.accueil.rapport().chrono.voile !== null && window.tse.accueil.rapport().heros.montre, 8000);
  const re2 = await e2.evaluate(() => { const r = window.tse.accueil.rapport();
    return { amorce: r.amorce, chrono: r.chrono, levees: r.voile.levees, heros: r.heros.montre, sansVisite: r.heros.sansVisite,
             cle: document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])')?.dataset.tseCle ?? null }; });
  ok('e\') sans visite : l\'amorce demande les suivies, et la bannière — la première d\'entre elles — est peinte quand le voile se lève',
     re2.amorce.demandees > 0 && re2.levees.donnees === 1 && re2.heros && re2.sansVisite && re2.cle === 'nyxaria'
     && re2.chrono.defileur !== null && re2.chrono.defileur < re2.chrono.voile
     && re2.chrono.heros !== null && re2.chrono.heros <= re2.chrono.voile, JSON.stringify(re2));
  await e2.close();
  const f = await ouvrirDemblee({ options: { accueil: false } });
  await attendre(f, () => window.__images.filter((x) => x.accueil).length > 30, 8000);
  const vf = await f.evaluate(() => ({ jamais: window.__images.every((x) => !x.voile), r: window.tse.accueil.rapport().voile }));
  ok('…l\'accueil coupé : pas de voile, jamais', vf.jamais && vf.r.poses === 0, JSON.stringify(vf));
  await f.close();
});

/* ═════════ 221. VOS RENDEZ-VOUS (4.27.0) ═════════
   « Vos rendez-vous sport » de Canal+, « Me le rappeler » de Netflix : les
   créneaux que vos chaînes suivies ont programmés aujourd'hui et demain, avec
   le temps qui reste ; « Me prévenir », une alerte dans les onglets Twitch
   ouverts quand la chaîne passe en direct ; et, à part, l'heure où les
   derniers directs d'une chaîne sans planning ont commencé — dite au passé
   (choix de l'auteur), seulement quand elle se répète. L'agenda part de
   l'accueil, sans que le panneau s'ouvre. Deux onglets d'un même navigateur
   partagent leur stockage : c'est par lui que l'alerte passe de l'un à
   l'autre. */
scenario('221. Vos rendez-vous — aujourd\'hui et demain, l\'heure des derniers directs, et l\'alerte dans les onglets ouverts', async () => {
  /* MIDI, OÙ QUE TOURNE LE BANC (4.32.0.4). L'ordre de « Sans planning »
     dépend de l'heure qu'il est : vers 22 h, toutes les habitudes du décor
     (18:00, 20:00, 21:00, 00:00) sont passées, et l'ordre juste coïncide
     avec celui des heures du jour — le mutant « minuit oublié » survivait
     les soirs. Le fuseau de l'onglet met l'heure locale vers midi : 00:00
     passée, les trois autres à venir. Le décor et les oracles lisent tous
     l'heure de la page, rien d'autre ne bouge.
     ENTRE 12 H ET 13 H UTC (4.33.0.29), une heure de plus : le décalage nul
     demandait « Etc/UTC », que Firefox refuse, et le scénario mourait avant
     son premier contrôle. La 4.33.0.28, publiée à 12 h 19, n'est pas sortie. */
  const decalage = 12 - new Date().getUTCHours() || 1;
  const fuseauMidi = decalage > 0 ? `Etc/GMT-${decalage}` : `Etc/GMT+${-decalage}`;
  const ctxRdv = await browser.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: fuseauMidi });
  await ctxRdv.addInitScript((rayons) => {
    const n = Date.now(), h = 3600e3;
    try {
      localStorage.setItem('tse:roue', 'vu');
      localStorage.setItem('tse:indice', 'vu');
      if (!localStorage.getItem('tse:visits')) {
        localStorage.setItem('tse:visits', JSON.stringify({ korbek: [n - h, n - 3 * h], ombre: [n - 2 * h, n - 26 * h, n - 50 * h],
          lune: [n - 7 * h, n - 30 * h], givre: [n - 5 * h], houle: [n - 9 * h], pluie: [n - 11 * h] }));
      }
    } catch { /* stockage refusé */ }
    window.__accueil = { rayons };
  }, RAYONS_ACCUEIL);
  const ongletRdv = async () => {
    const p = await ctxRdv.newPage();
    p.on('pageerror', erreurDePage);
    await p.route('https://www.twitch.tv/**', (route) => {
      const nom = route.request().url().split('/').pop().split('?')[0];
      if (nom.endsWith('.js')) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(nom) });
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
    });
    await p.route('https://player.twitch.tv/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>x</body></html>' }));
    await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.goto('https://www.twitch.tv/');
    return p;
  };
  /* LE DÉCOR, relatif à maintenant et aux minuits du navigateur. Des chaînes
     inventées, chacune pour une règle :
       aurore  — hors ligne, programmée dans 2 h 14 ;
       bastion — demain à 18:30 ;
       cendre  — son créneau a commencé il y a dix minutes, pas encore là ;
       nyxaria — en direct (le créneau en cours EST ce direct, il ne se
                 montre pas) et programmée demain à 21:00 ;
       jade    — un créneau annulé ; kelp — après-demain ; vieux — muette
                 depuis cent vingt jours : rien des trois ;
       ombre   — sans planning, regardée : ses six derniers directs entre
                 19:52 et 20:12 ;
       givre   — quatre des six vers 21:00, deux l'après-midi ;
       lune    — cinq autour de minuit, de 23:45 à 00:10 ;
       houle   — regardée, mais des débuts épars : rien ;
       pluie   — quatre directs à 18:00, chacun coupé et repris à 19:05 :
                 huit archives, quatre directs — l'habitude est 18:00 ;
       iris    — régulière, mais jamais regardée : rien. */
  const decorRdv = (p) => p.evaluate(() => {
    const H = 3_600_000, M = 60_000, now = Date.now();
    const iso = (t) => new Date(t).toISOString();
    const j0 = new Date(); j0.setHours(0, 0, 0, 0);
    const jour = (j, h, m = 0) => new Date(j0.getFullYear(), j0.getMonth(), j0.getDate() + j, h, m).getTime();
    const archives = (debuts, duree = 3 * H) => debuts.map((t, i) => ({ id: String(91000 + Math.round(t / 60000) % 100000 + i),
      titre: 'Archive', debut: iso(t), duree: duree / 1000, vues: 10, jeu: 'Just Chatting' }));
    const dernier = (videos) => ({ id: '1', fin: iso(Math.max(...videos.map((v) => Date.parse(v.debut) + v.duree * 1000)) + 3000) });
    const A = {};
    const avec = (l, o) => { A[l] = { nom: l.charAt(0).toUpperCase() + l.slice(1), titre: '', videos: [], ...o }; };
    avec('aurore', { dernier: { id: '2', fin: iso(now - 50 * H) },
      creneaux: [{ id: 'a1', debut: iso(now + 134 * M - 5000), fin: iso(now + 5 * H), titre: 'Soirée quiz', jeu: 'Just Chatting' }] });
    avec('bastion', { dernier: { id: '3', fin: iso(now - 30 * H) },
      creneaux: [{ id: 'b1', debut: iso(jour(1, 18, 30)), fin: iso(jour(1, 21, 0)), titre: 'Course du dimanche', jeu: 'Trackmania' }] });
    avec('cendre', { dernier: { id: '4', fin: iso(now - 20 * H) },
      creneaux: [{ id: 'c1', debut: iso(Math.max(now - 10 * M, j0.getTime() + 30_000)), fin: iso(now + 2 * H), titre: 'En retard' }] });
    // Une heure de retard, pas deux : à deux, le créneau s'effacerait pour une autre raison (cf. le 237).
    avec('nyxaria', { creneaux: [{ id: 'n0', debut: iso(now - H), fin: iso(now + H), titre: 'Le direct en cours' },
                                 { id: 'n2', debut: iso(jour(1, 21, 0)), fin: iso(jour(1, 23, 0)), titre: 'La suite', jeu: 'Elden Ring' }] });
    avec('jade', { dernier: { id: '5', fin: iso(now - 20 * H) },
      creneaux: [{ id: 'j1', debut: iso(now + 3 * H), fin: iso(now + 4 * H), titre: 'Annulé', annule: true }] });
    avec('kelp', { dernier: { id: '6', fin: iso(now - 20 * H) },
      creneaux: [{ id: 'k1', debut: iso(jour(2, 10, 0)), fin: iso(jour(2, 12, 0)), titre: 'Après-demain' }] });
    avec('vieux', { dernier: { id: '7', fin: iso(now - 120 * 24 * H) },
      creneaux: [{ id: 'v1', debut: iso(now + 4 * H), fin: iso(now + 5 * H), titre: 'Le planning d\'une chaîne partie' }] });
    A.ombre = { nom: 'Ombre', titre: '', videos: archives([-8, 5, 0, 12, -3, 7].map((d, i) => jour(-1 - i, 20, 0) + d * M)) };
    A.givre = { nom: 'Givre', titre: '', videos: archives([jour(-1, 21, 0), jour(-2, 14, 0), jour(-3, 21, 10), jour(-4, 15, 30),
                                                           jour(-5, 20, 55), jour(-6, 21, 15)]) };
    A.lune = { nom: 'Lune', titre: '', videos: archives([jour(-1, 23, 50), jour(-1, 0, 5), jour(-3, 23, 55), jour(-3, 0, 10),
                                                         jour(-5, 23, 45)], 2 * H) };
    A.houle = { nom: 'Houle', titre: '', videos: archives([10, 13, 16, 19, 22, 7].map((h, i) => jour(-1 - i, h, 0))) };
    // Une heure d'archive, cinq minutes de coupure, la reprise : un seul direct.
    A.pluie = { nom: 'Pluie', titre: '', videos: [1, 2, 3, 4].flatMap((i) => [
      ...archives([jour(-i, 18, 0)], H), ...archives([jour(-i, 19, 5)], 2 * H)]) };
    A.iris = { nom: 'Iris', titre: '', videos: archives([1, 2, 3, 4, 5, 6].map((i) => jour(-i, 18, 0))) };
    for (const l of ['ombre', 'givre', 'lune', 'houle', 'pluie', 'iris']) A[l].dernier = dernier(A[l].videos);
    window.__agenda = A;
    for (const l of Object.keys(A)) if (l !== 'nyxaria') window.__addCard(l, '', '', false);
    return { tomorrow: jour(1, 0, 0) };
  });
  const lireRdv = (p) => p.evaluate(() => {
    const cartes = (sel) => [...document.querySelectorAll(sel + ' .tse-acc-rdv:not(.tse-acc-rdv--attente)')].map((c) => ({
      cle: c.dataset.tseCle, nom: c.querySelector('.tse-acc-nom')?.textContent,
      quand: c.querySelector('.tse-acc-rdv-quand')?.textContent, reste: c.querySelector('.tse-acc-rdv-reste')?.textContent,
      titre: c.querySelector('.tse-acc-titre-carte')?.textContent, jeu: c.querySelector('.tse-acc-jeu')?.textContent,
      habitude: c.querySelector('.tse-acc-rdv-habitude')?.textContent,
      rappel: c.querySelector('.tse-acc-rappel') ? { presse: c.querySelector('.tse-acc-rappel').getAttribute('aria-pressed'),
                                                    texte: c.querySelector('.tse-acc-rappel').textContent } : null }));
    const r = document.querySelector('.tse-acc-rayon--rdv'), h = document.querySelector('.tse-acc-rayon--habitudes');
    return { rdv: r && !r.hidden ? cartes('.tse-acc-rayon--rdv') : null, hab: h && !h.hidden ? cartes('.tse-acc-rayon--habitudes') : null,
             titres: [r, h].map((x) => x && x.querySelector('.tse-acc-titre')?.textContent),
             ordre: [...document.querySelectorAll('#tse-accueil > .tse-acc-rayon')].map((x) => x.dataset.tseRayon),
             rapport: window.tse.accueil.rapport().rdv };
  });
  const pa = await ongletRdv();
  const { tomorrow } = await decorEntier(pa, async () => { await plateauAccueil(pa); return decorRdv(pa); });
  /* L'AGENDA FINI, et pas seulement quatre cartes : les rediffusions viennent
     par lots de dix, et une chaîne du second lot — iris, jamais regardée —
     arriverait après une lecture faite au premier. */
  await attendre(pa, () => {
    const h = document.querySelector('.tse-acc-rayon--habitudes');
    return window.tse.accueil.rapport().rdv.enCours === false
      && !!h && !h.hidden && h.querySelectorAll('.tse-acc-rdv:not(.tse-acc-rdv--attente)').length === 4
      && document.querySelectorAll('.tse-acc-rayon--rdv .tse-acc-rdv:not(.tse-acc-rdv--attente)').length === 4;
  }, 20_000);
  const ra = await lireRdv(pa);
  /* Les heures attendues, écrites comme la page les écrit : à la locale de
     l'interface, et « Aujourd'hui » / « Demain » d'après les minuits. */
  const attendu = await pa.evaluate((demain) => {
    const fmt = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const A = window.__agenda;
    const t = (l, id) => Date.parse(A[l].creneaux.find((c) => c.id === id).debut);
    const jourDe = (x) => (x < demain ? 'Aujourd\'hui' : 'Demain');
    return ['cendre|c1', 'aurore|a1', 'bastion|b1', 'nyxaria|n2'].map((k) => {
      const [l, id] = k.split('|');
      return { cle: k, quand: `${jourDe(t(l, id))} · ${fmt(t(l, id))}`, debut: t(l, id) };
    });
  }, tomorrow);
  const resteAurore = Math.ceil((attendu[1].debut - Date.now()) / 60_000);
  ok('a) les créneaux d\'aujourd\'hui et de demain, dans l\'ordre des heures : ni le direct en cours, ni l\'annulé, ni l\'après-demain, ni la chaîne muette',
     JSON.stringify((ra.rdv || []).map((c) => c.cle)) === JSON.stringify(attendu.map((x) => x.cle))
     && ra.rdv.every((c, i) => c.quand === attendu[i].quand) && ra.titres[0] === 'Vos rendez-vous'
     && JSON.stringify(ra.ordre.slice(-3)) === '["rdv","habitudes","absence"]',
     JSON.stringify({ vu: ra.rdv, attendu }));
  ok('…le temps qui reste, à la minute supérieure ; « pas encore en direct » pour un créneau commencé ; le titre et la catégorie du créneau',
     ra.rdv[0].reste === 'pas encore en direct' && [resteAurore, resteAurore + 1].some((m) => ra.rdv[1].reste === `dans ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`)
     && ra.rdv[1].titre === 'Soirée quiz' && ra.rdv[1].jeu === 'Discussions' && ra.rdv[2].jeu === 'Trackmania'
     && ra.rdv.every((c) => c.rappel && c.rappel.presse === 'false' && c.rappel.texte === 'Me prévenir'),
     JSON.stringify(ra.rdv));
  /* L'ORDRE DES CHAÎNES SANS PLANNING (4.32.0.4) : celui de leur heure à
     venir — « du plus proche dans le futur ». Calculé ici sur les instants,
     pas sur des minutes du jour : la prochaine fois de « vers 20:00 » est
     aujourd'hui à 20:00 si la minute n'est pas passée, demain sinon. Midi à
     l'onglet (cf. son contexte) : 00:00 vient en dernier. Mutants — l'ordre
     des visites gardé ; minuit oublié (00:00 rangé avant tout). */
  const ordreHab = await pa.evaluate(() => {
    const vers = { ombre: [20, 0], givre: [21, 0], lune: [0, 0], pluie: [18, 0] };
    const now = Date.now();
    const prochaine = ([h, m]) => {
      const d = new Date(now); d.setHours(h, m, 0, 0);
      if (d.getTime() + 60_000 <= now) d.setDate(d.getDate() + 1);
      return d.getTime();
    };
    return Object.keys(vers).sort((a, b) => prochaine(vers[a]) - prochaine(vers[b]));
  });
  ok('b) sans planning, à part : l\'heure où leurs derniers directs ont commencé, dite au passé — minuit compris, un direct coupé compté une fois —, et rien pour des débuts épars ni pour une chaîne jamais regardée ; dans l\'ordre de leur heure à venir',
     JSON.stringify((ra.hab || []).map((c) => c.cle)) === JSON.stringify(ordreHab) && ordreHab.at(-1) === 'lune'
     && ra.hab.find((c) => c.cle === 'ombre').habitude === 'Ses 6 derniers directs ont commencé vers 20:00'
     && ra.hab.find((c) => c.cle === 'givre').habitude === '4 de ses 6 derniers directs ont commencé vers 21:00'
     && ra.hab.find((c) => c.cle === 'lune').habitude === 'Ses 5 derniers directs ont commencé vers 00:00'
     && ra.hab.find((c) => c.cle === 'pluie').habitude === 'Ses 4 derniers directs ont commencé vers 18:00'
     && ra.titres[1] === 'Sans planningL\'heure à laquelle leurs derniers directs ont commencé',
     JSON.stringify({ hab: ra.hab, ordreHab, titre: ra.titres[1] }));
  const opsAgenda = await pa.evaluate(() => window.__calls.filter((c) => (c.names || [c.op]).some((n) => /^TseAgenda/.test(n || ''))).length);
  ok('…et l\'agenda est parti de l\'accueil, sans que le panneau ne l\'ouvre', opsAgenda > 0 && ra.rapport.lectures > 0, JSON.stringify({ opsAgenda, r: ra.rapport }));

  /* c) « ME PRÉVENIR ». Posé dans un onglet, il se voit dans l'autre. Deux
     chaînes passent en direct : cendre, dont le créneau a commencé — c'est
     son rendez-vous ; aurore, deux heures avant le sien — ce n'est pas lui,
     rien ne se pose (un direct compte à partir d'une demi-heure avant le
     créneau). L'alerte de cendre paraît dans les DEUX onglets ; la fermer
     dans l'un la ferme dans l'autre. Mutants — l'alerte qui ne passe pas
     d'un onglet à l'autre ; la fermeture locale ; un direct sans rapport
     pris pour le rendez-vous. */
  await pa.click('.tse-acc-rayon--rdv [data-tse-cle="cendre|c1"] .tse-acc-rappel');
  await pa.click('.tse-acc-rayon--rdv [data-tse-cle="aurore|a1"] .tse-acc-rappel');
  const pb = await ongletRdv();
  await decorEntier(pb, async () => { await plateauAccueil(pb); await decorRdv(pb); });
  await attendre(pb, () => document.querySelectorAll('.tse-acc-rayon--rdv .tse-acc-rappel[aria-pressed="true"]').length === 2, 20_000);
  const stocke = await pa.evaluate(() => JSON.parse(localStorage.getItem('tse:rappels') || '{}'));
  const btnA = await pa.evaluate(() => document.querySelector('[data-tse-cle="aurore|a1"] .tse-acc-rappel').textContent);
  const vusB = await pb.evaluate(() => [...document.querySelectorAll('.tse-acc-rayon--rdv .tse-acc-rappel[aria-pressed="true"]')]
    .map((b) => b.closest('.tse-acc-rdv').dataset.tseCle));
  ok('c) « Me prévenir » : posé dans un onglet, vu dans l\'autre — le login, le créneau, le nom ; rien d\'autre',
     btnA === 'Rappel activé' && JSON.stringify(Object.keys(stocke)) === '["cendre|c1","aurore|a1"]'
     && JSON.stringify(vusB.sort()) === '["aurore|a1","cendre|c1"]'
     && JSON.stringify(Object.keys(stocke['aurore|a1']).sort()) === JSON.stringify(['alerte', 'avatar', 'debut', 'ferme', 'fin', 'id', 'login', 'nom'])
     && stocke['aurore|a1'].nom === 'Aurore', JSON.stringify({ stocke, vusB }));
  await pb.goto('https://www.twitch.tv/korbek');   // l'autre onglet est ailleurs que sur l'accueil
  await pb.evaluate(() => { window.__fx = {}; window.__addCard('aurore', '', '', false); window.__addCard('cendre', '', '', false); });
  const enDirect = (p) => p.evaluate(() => {
    const t = new Date(Date.now() - 60_000).toISOString();
    window.__fx.aurore = { id: '99', createdAt: t, viewers: 120, game: 'Just Chatting', tags: ['Français'], title: 'Soirée quiz' };
    window.__fx.cendre = { id: '98', createdAt: t, viewers: 40, game: 'Just Chatting', tags: ['Français'], title: 'En retard' };
  });
  // En direct pour le premier onglet seulement : le second ne l'apprend que par le stockage partagé.
  await enDirect(pa);
  await attendre(pa, () => !!document.querySelector('#tse-rappels .tse-rappel'), 10_000);
  await attendre(pb, () => !!document.querySelector('#tse-rappels .tse-rappel'), 10_000);
  const alerte = (p) => p.evaluate(() => {
    const n = document.querySelector('#tse-rappels .tse-rappel');
    return n ? { texte: n.querySelector('.tse-rappel-textes').textContent, voir: n.querySelector('.tse-rappel-voir').getAttribute('href'),
                 fort: n.querySelector('strong')?.textContent, box: (() => { const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(innerHeight - r.bottom)]; })() } : null;
  });
  await wait(pa, 600);   // le temps qu'une alerte de trop paraisse, s'il y en avait une
  const aa = await alerte(pa), ab = await alerte(pb);
  const nAlertes = await pa.evaluate(() => document.querySelectorAll('#tse-rappels .tse-rappel').length);
  const auroreEnDirect = await pa.evaluate(() => !!window.tse.accueil && JSON.parse(localStorage.getItem('tse:rappels'))['aurore|a1'].alerte === null);
  const heureC = await pa.evaluate((t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), attendu[0].debut);
  ok('…la chaîne passe en direct à son rendez-vous : l\'alerte dans les deux onglets — l\'accueil et une page de chaîne —, en bas à gauche',
     aa && ab && aa.texte === `Cendre est en directVotre rendez-vous de ${heureC}` && ab.texte === aa.texte
     && aa.fort === 'Cendre' && aa.voir === '/cendre' && aa.box[0] === 16 && aa.box[1] === 16,
     JSON.stringify({ aa, ab }));
  ok('…et pas pour une chaîne en direct deux heures avant son créneau : ce n\'est pas le rendez-vous',
     nAlertes === 1 && auroreEnDirect, JSON.stringify({ nAlertes, auroreEnDirect }));
  /* PAR L'ÉVÉNEMENT `storage`, et pas au réveil suivant : au banc, le réveil
     revient toutes les 100 ms et ferait passer l'alerte sans lui ; en
     production, il attend cinq secondes. On compte donc la relecture. */
  /* ET PAR LA CROIX, pas par la fermeture d'elle-même : au banc, une alerte
     se ferme seule au bout de trois secondes. Elle doit être partie bien
     avant — la croix écrit la fermeture, l'autre onglet la lit. */
  const synchros0 = await pa.evaluate(() => window.tse.accueil.rapport().rappels.synchros);
  await pb.click('#tse-rappels .tse-rappel-fermer');
  await attendre(pa, () => !document.querySelector('#tse-rappels .tse-rappel'), 5_000);
  const fermes = await pa.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('tse:rappels'))['cendre|c1'];
    return { dom: document.querySelectorAll('#tse-rappels .tse-rappel').length, r, age: Date.now() - r.alerte,
             synchros: window.tse.accueil.rapport().rappels.synchros };
  });
  await wait(pa, 400);
  const plusRien = await pa.evaluate(() => document.querySelectorAll('#tse-rappels .tse-rappel').length);
  ok('…fermée dans l\'un, fermée dans l\'autre, par l\'événement du stockage — et elle ne revient pas, la chaîne toujours en direct',
     fermes.dom === 0 && fermes.r.ferme === true && fermes.age < 2_500 && fermes.synchros > synchros0 && plusRien === 0,
     JSON.stringify({ fermes, synchros0, plusRien }));
  await pb.close();

  /* d) CE QUE LE STOCKAGE NE DOIT PAS FAIRE ENTRER. Une page de twitch.tv
     peut y écrire : un login hors de sa forme, un avatar qui n'est pas en
     https, une clé qui ne correspond pas à son rappel ne passent pas. Et un
     rappel dont l'heure est passée depuis plus d'une heure s'oublie. */
  const filtre = await pa.evaluate(async () => {
    const now = Date.now();
    localStorage.setItem('tse:rappels', JSON.stringify({
      'x"><b|1': { login: 'x"><b', id: '1', debut: now - 1000, fin: null, nom: 'X', avatar: null, alerte: now, ferme: false },
      'zeta|2': { login: 'zeta', id: '2', debut: now - 1000, fin: null, nom: 'Zeta', avatar: 'javascript:alert(1)', alerte: now, ferme: false },
      'autre|9': { login: 'zeta', id: '3', debut: now - 1000, fin: null, nom: 'Z', avatar: null, alerte: now, ferme: false },
      'passe|4': { login: 'passe', id: '4', debut: now - 5 * 3600e3, fin: now - 3 * 3600e3, nom: 'Passé', avatar: null, alerte: null, ferme: false },
    }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:rappels' }));
    await new Promise((r) => setTimeout(r, 400));
    const n = [...document.querySelectorAll('#tse-rappels .tse-rappel')];
    return { cles: n.map((x) => x.dataset.tseCle), avatars: n.map((x) => x.querySelector('img').getAttribute('src')),
             reste: Object.keys(JSON.parse(localStorage.getItem('tse:rappels') || '{}')) };
  });
  ok('d) une mémoire forgée : ni login hors forme, ni avatar hors https, ni clé qui ment ; un rappel passé s\'oublie',
     JSON.stringify(filtre.cles) === '["zeta|2"]' && filtre.avatars[0] === null && !filtre.reste.includes('passe|4'),
     JSON.stringify(filtre));
  await wait(pa, 3_300);
  const seule = await pa.evaluate(() => ({ dom: document.querySelectorAll('#tse-rappels .tse-rappel').length,
                                           r: JSON.parse(localStorage.getItem('tse:rappels') || '{}')['zeta|2'] }));
  ok('…et une alerte se ferme d\'elle-même, au bout de son temps (un quart d\'heure ; trois secondes au banc)',
     seule.dom === 0 && seule.r && seule.r.ferme === true, JSON.stringify(seule));
  /* CE QU'UN RAPPEL COÛTE : une chaîne que la barre ne suit pas n'est
     demandée qu'à partir d'une demi-heure avant son créneau — gel, dans dix
     minutes, l'est ; brume, dans trois heures, pas encore. */
  const cout = await pa.evaluate(async () => {
    const now = Date.now(), t0 = now;
    localStorage.setItem('tse:rappels', JSON.stringify({
      'brume|b9': { login: 'brume', id: 'b9', debut: now + 3 * 3600e3, fin: null, nom: 'Brume', avatar: null, alerte: null, ferme: false },
      'gel|g9': { login: 'gel', id: 'g9', debut: now + 10 * 60e3, fin: null, nom: 'Gel', avatar: null, alerte: null, ferme: false },
    }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:rappels' }));
    await new Promise((r) => setTimeout(r, 1_200));
    const demandes = window.__calls.filter((c) => c.t >= t0).flatMap((c) => c.ops || []);
    return { gel: demandes.filter((l) => l === 'gel').length, brume: demandes.filter((l) => l === 'brume').length };
  });
  ok('…et une chaîne que la barre ne suit pas n\'est demandée qu\'une demi-heure avant son créneau',
     cout.gel > 0 && cout.brume === 0, JSON.stringify(cout));

  /* e) RIEN NE BOUGE EN REVENANT. La mémoire de l'agenda se relit après la
     première peinture : autant de places vides que la dernière fois tiennent
     les deux rayons à leur hauteur, et les vraies cartes les remplacent au
     pixel. Mutant — sans les places d'attente. */
  await pa.evaluate(() => localStorage.removeItem('tse:rappels'));
  await pa.addInitScript(() => {
    /* Le décor se pose APRÈS le rechargement : les réponses de l'agenda
       attendent qu'il soit là. Sans cela, une collecte lancée avant lui lisait
       un Twitch sans archive — ce que le vrai ne fait pas — et le rayon des
       habitudes s'éteignait le temps de la suivante. (`__depart` : la page
       remet `__retardOp` à zéro en se chargeant, cf. page.html.) */
    window.__depart = { ...(window.__depart || {}),
      __retardOp: { TseAgendaChaines: 1_200, TseAgendaDiffusions: 1_200, TseAgendaProgramme: 1_200, TseAgendaAcces: 1_200 } };
    window.__rdvImages = [];
    /* La base de l'agenda ne répond qu'après trois images de l'accueil, ou
       trois secondes (4.33.0.29) : assez rapide, elle rendait les vraies
       cartes dès la première, et les places vides, que l'on vient voir ici,
       n'avaient pas lieu d'être — Firefox tombait ainsi une fois sur six. */
    const ouvrir = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (nom, ...a) {
      const q = ouvrir.call(this, nom, ...a);
      if (nom === 'tse-agenda') Object.defineProperty(q, 'onsuccess', { set(f) {
        q.addEventListener('success', (e) => {
          const t0 = Date.now(), attendre = setInterval(() => {
            if (window.__rdvImages.length < 3 && Date.now() - t0 < 3_000) return;
            clearInterval(attendre); f.call(q, e);
          }, 10);
        });
      } });
      return q;
    };
    let vraies = 0;
    const regarder = () => {
      const r = document.querySelector('.tse-acc-rayon--rdv'), h = document.querySelector('.tse-acc-rayon--habitudes');
      const s = document.getElementById('tse-accueil');
      if (s && !s.hidden) {
        const x = { r: r && !r.hidden ? Math.round(r.getBoundingClientRect().height) : 0,
          h: h && !h.hidden ? Math.round(h.getBoundingClientRect().height) : 0,
          attente: !!document.querySelector('.tse-acc-rdv--attente') };
        window.__rdvImages.push(x);
        if (!x.attente && x.r > 0) vraies++;
      }
      /* Jusqu'à ce que les vraies cartes aient tenu quarante images, et non un
         nombre d'images fixé : sous la charge du banc complet, l'agenda peut
         mettre plus de dix secondes à répondre. */
      if (vraies < 40 && window.__rdvImages.length < 6000) requestAnimationFrame(regarder);
    };
    requestAnimationFrame(regarder);
  });
  await pa.reload();
  await decorEntier(pa, async () => { await plateauAccueil(pa); await decorRdv(pa); });
  await attendre(pa, () => (window.__rdvImages || []).filter((x) => !x.attente && x.r > 0).length > 20, 40_000);
  const img = await pa.evaluate(() => window.__rdvImages);
  const premiere = img[0], vraies = img.filter((x) => !x.attente && x.r > 0);
  ok('e) en revenant : les deux rayons à leur hauteur dès la première image — places vides le temps de relire la mémoire —, et pas un pixel quand les vraies cartes arrivent',
     !!premiere && premiere.r > 0 && premiere.h > 0 && img.some((x) => x.attente) && vraies.length > 0
     && img.every((x) => x.r === vraies[0].r && x.h === vraies[0].h),
     JSON.stringify({ premiere, vraie: vraies[0], hauteurs: [...new Set(img.map((x) => x.r + '/' + x.h))],
       suite: img.reduce((o, x, i) => { const k = x.r + '/' + x.h + (x.attente ? ' attente' : ''); if (!o.length || o[o.length - 1].k !== k) o.push({ k, i }); return o; }, []) }));
  await pa.close();

  // f) Le réglage coupé : ni rayon, ni agenda demandé.
  const pf = await ouvrirAccueil({ options: { accueilRdv: false }, visites: { korbek: [1, 3], ombre: [2] } });
  await decorEntier(pf, async () => { await plateauAccueil(pf); await decorRdv(pf); });
  await attendre(pf, () => !!document.getElementById('tse-accueil') && window.tse.accueil.rapport().heros.montre, 10_000);
  await wait(pf, 1_500);
  const vf2 = await pf.evaluate(() => ({ rdv: document.querySelector('.tse-acc-rayon--rdv')?.hidden, hab: document.querySelector('.tse-acc-rayon--habitudes')?.hidden,
    agenda: window.__calls.filter((c) => (c.names || [c.op]).some((n) => /^TseAgenda/.test(n || ''))).length }));
  ok('f) « Vos rendez-vous » coupé : ni rayon, ni agenda demandé depuis l\'accueil', vf2.rdv === true && vf2.hab === true && vf2.agenda === 0,
     JSON.stringify(vf2));
  await pf.close();
  await ctxRdv.close();
});

scenario('222. Une étiquette par carte — un fait, un seul, dans l\'ordre ; sur nos cartes et sur celles de Twitch ; ce qu\'elle coûte', async () => {
  /* LE DÉCOR. Des chaînes suivies inventées, chacune pour une règle — et
     deux qui en portent deux, pour l'ordre :
       nyx     — la plus regardée : le héros, sans étiquette ;
       aurore  — partie il y a trois minutes, ET son dernier direct d'avant a
                 fini il y a quarante et un jours : « De retour » passe devant
                 « Vient de commencer » ;
       brisa   — partie il y a quatre minutes, en subathon au jour 9 : le
                 subathon passe devant ;
       cendre  — partie il y a cinq minutes : « Vient de commencer » ;
       dune    — passe de VALORANT à Elden Ring sous nos yeux ;
       eole    — 100 puis 140 : +40 % ; fjord — 100 puis 120, +20 % : rien ;
       gale    — 30 puis 60 : sous les cinquante, rien ;
       houle   — un co-stream à trois ;
       ilot    — rien à dire : pas d'étiquette ;
       lys     — Twitch dit que son dernier direct est CELUI EN COURS : rien
                 ne dit quand il était là avant — pas de « De retour » ;
       mica    — son direct d'avant a fini il y a trois jours : pas assez.
     Nos cartes (4.32.0.3) : les huit premières à la une — le carrousel les
     porte —, ilot, lys et mica au Top 15, septième, huitième et neuvième :
     leur audience, que TseChannels verse au classement, les y tient.
     Les rayons de Twitch : aeltris est troisième du Top 15, xray et quebec
     viennent de commencer — sur quebec, une autre extension a déjà posé son
     badge en bas à droite —, brenvik n'a rien, et zulu, tout en bas, n'est
     jamais à l'écran. */
  const SUIV = {
    nyx:    { id: '7000', depuis: 60,  v: 5000, jeu: 'Just Chatting', titre: 'Le héros' },
    aurore: { id: '7001', depuis: 3,   v: 900,  jeu: 'Just Chatting', titre: 'Le retour' },
    brisa:  { id: '7002', depuis: 4,   v: 1200, jeu: 'Just Chatting', titre: 'Subathon jour 9 !' },
    cendre: { id: '7003', depuis: 5,   v: 400,  jeu: 'VALORANT',      titre: 'Début' },
    dune:   { id: '7004', depuis: 90,  v: 700,  jeu: 'VALORANT',      titre: 'Changement' },
    eole:   { id: '7005', depuis: 120, v: 100,  jeu: 'Minecraft',     titre: 'Ça monte' },
    fjord:  { id: '7006', depuis: 120, v: 100,  jeu: 'Minecraft',     titre: 'Ça monte un peu' },
    gale:   { id: '7007', depuis: 120, v: 30,   jeu: 'Minecraft',     titre: 'Petit' },
    houle:  { id: '7008', depuis: 200, v: 2000, jeu: 'Just Chatting', titre: 'Ensemble' },
    ilot:   { id: '7009', depuis: 200, v: 22000, jeu: 'Just Chatting', titre: 'Rien' },
    lys:    { id: '7012', depuis: 180, v: 19000, jeu: 'Just Chatting', titre: 'Toujours là' },
    mica:   { id: '7013', depuis: 150, v: 16000, jeu: 'Just Chatting', titre: 'Retour rapide' },
  };
  const TOP = ['zephyr', 'aldric', 'aeltris', 'tavor', 'solenne', 'brune', 'ilot', 'lys', 'mica', 'gaspard', 'hestia', 'mirelle'];
  const UNE = ['aurore', 'brisa', 'cendre', 'dune', 'eole', 'fjord', 'gale', 'houle'];
  const RAYONS = [['Chaînes live qui pourraient vous plaire', ['aeltris', 'brenvik', 'xray', 'quebec']], ['Loin', ['zulu']]];
  /* Les rayons de Twitch se montent deux cents millisecondes après le
     chargement (cf. page.html) : le décor les attend, au lieu de parier qu'ils
     sont déjà là — sur une machine au repos, ils ne l'étaient pas. */
  const decorEtiq = async (p) => {
    await attendre(p, () => [...document.querySelectorAll('h2')].some((h) => h.textContent === 'Loin'), 6_000);
    return decorEtiqPose(p);
  };
  const decorEtiqPose = (p) => p.evaluate(() => {
    const H = 3_600_000, M = 60_000, now = Date.now();
    const iso = (t) => new Date(t).toISOString();
    // aurore : un direct dont Twitch dit que le précédent a fini il y a 41 jours.
    window.__fx.aurore.sid = '9901';
    window.__fx.lys.sid = '9902';
    window.__fx.mica.sid = '9904';
    const avant = (l, j) => iso(Date.parse(window.__fx[l].createdAt) - j * 24 * H - H);
    window.__agenda = {
      aurore: { nom: 'Aurore', titre: '', videos: [], dernier: { id: '9800', fin: avant('aurore', 41) } },
      lys: { nom: 'Lys', titre: '', videos: [], dernier: { id: '9902', fin: avant('lys', 40) } },
      mica: { nom: 'Mica', titre: '', videos: [], dernier: { id: '9805', fin: avant('mica', 3) } },
    };
    window.__gs = { '7008': { hostId: '7008', hostLogin: 'houle', guests: [
      { id: '7008', login: 'houle', viewers: 2000, combined: 2600 },
      { id: '7010', login: 'iode', viewers: 400, combined: 2600 },
      { id: '7011', login: 'jais', viewers: 200, combined: 2600 }] } };
    /* aeltris, troisième du Top 15 : sa carte de Twitch dit la même audience
       que le classement — le lot commun la lui verse (cf. flushQueue). */
    window.__fx.aeltris = { ...window.__fx.aeltris, viewers: 34000 };
    window.__fx.xray = { ...window.__fx.xray, createdAt: iso(now - 2 * M) };
    window.__fx.quebec = { ...window.__fx.quebec, createdAt: iso(now - M) };
    window.__fx.zulu = { id: '69', createdAt: iso(now - 2 * M), viewers: 500, game: 'VALORANT', tags: ['Français'], title: 'Tout en bas' };
    // zulu, loin sous la ligne de flottaison.
    const loin = [...document.querySelectorAll('h2')].find((h) => h.textContent === 'Loin');
    const cale = document.createElement('div');
    cale.style.height = '4000px';
    loin.parentNode.parentNode.insertBefore(cale, loin.parentNode);
    // Le badge d'une autre extension, dans le coin du bas de quebec.
    const q = document.querySelector('a[data-a-target="preview-card-image-link"][href="/quebec"]');
    q.style.position = 'relative';
    const autre = document.createElement('div');
    autre.className = 'autre-extension';
    autre.textContent = '0:01:12';
    autre.style.cssText = 'position:absolute;right:4px;bottom:4px;font:12px/16px sans-serif;color:#fff;background:#000';
    q.appendChild(autre);
  });
  const lireEtiq = (p) => p.evaluate(() => {
    const nos = Object.fromEntries([...document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte, #tse-accueil .tse-acc-rayon--top .tse-acc-place .tse-acc-carte')]
      .map((c) => [c.dataset.tseCle, c.querySelector('.tse-acc-vignette').getAttribute('data-tse-etiquette')]));
    const top = Object.fromEntries([...document.querySelectorAll('#tse-accueil .tse-acc-place')]
      .map((c) => [c.dataset.tseCle, c.querySelector('.tse-acc-vignette')?.getAttribute('data-tse-etiquette') ?? null]));
    const twitch = Object.fromEntries([...document.querySelectorAll('main a[data-a-target="preview-card-image-link"]')]
      .filter((a) => !a.closest('#tse-accueil, #tse-accueil-heros'))
      .map((a) => {
        const st = getComputedStyle(a, '::after');
        return [a.getAttribute('href').slice(1), { texte: a.getAttribute('data-tse-etiquette'), coin: a.getAttribute('data-tse-etiq-coin'),
          contenu: st.content, haut: st.top, bas: st.bottom, montre: st.display !== 'none' }];
      }));
    return { nos, top, twitch, rapport: window.tse.accueil.rapport().etiquettes };
  });
  const demandes = (p, l) => p.evaluate((x) => window.__calls.filter((c) => (c.ops || []).includes(x)).length, l);

  const pe = await ouvrirAccueil({ decor: { rayons: RAYONS, carrouselChaines: UNE }, visites: { nyx: [1, 2, 3, 4, 5, 6], aurore: [7], houle: [8] } });
  /* L'agenda répond d'après le décor posé APRÈS le plateau : une lecture
     partie entre les deux ne sait rien du direct d'avant d'aurore, et la
     suivante attend la fin de la mémoire (trente secondes au banc). Ses
     réponses attendent donc que le décor soit entier (cf. decorEntier).
     Le co-stream de houle, de même : demandé trop tôt, il n'existait pas. */
  await decorEntier(pe, async () => { await plateauAccueil(pe, { suivies: SUIV, top: TOP }); await decorEtiq(pe); });
  /* Nos rayons poussent ceux de Twitch sous la ligne de flottaison : on
     descend jusqu'au premier, comme on le ferait. zulu reste loin dessous. */
  await attendre(pe, () => !!document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="cendre"]'), 10_000);
  await pe.evaluate(() => document.querySelector('a[data-a-target="preview-card-image-link"][href="/xray"]').scrollIntoView({ block: 'center' }));
  /* Le retour d'aurore attend que l'agenda ait lu son direct d'avant :
     jusque-là, « Vient de commencer » est le premier fait vrai. Sous la
     charge du banc complet, ce relevé peut venir après les autres. */
  await attendre(pe, () => {
    const v = (l) => document.querySelector(`#tse-accueil .tse-acc-rayon--une [data-tse-cle="${l}"] .tse-acc-vignette`)?.getAttribute('data-tse-etiquette');
    const t = (l) => document.querySelector(`main a[data-a-target="preview-card-image-link"][href="/${l}"]`)?.getAttribute('data-tse-etiquette');
    return /De retour/.test(v('aurore') || '') && /Subathon/.test(v('brisa') || '') && !!v('houle') && !!t('xray') && !!t('aeltris') && !!t('quebec');
  }, 20_000);
  const e1 = await lireEtiq(pe);
  ok('a) une étiquette par carte, dans l\'ordre : le retour avant le début, le subathon avant le début ; un début ; un co-stream ; et rien pour une chaîne sans fait',
     e1.nos.aurore === 'De retour après 41 jours' && e1.nos.brisa === 'Subathon • JOUR 9' && e1.nos.cendre === 'Vient de commencer'
     && e1.nos.houle === 'Co-stream à 3' && e1.nos.ilot === null && !('nyx' in e1.nos)
     && e1.nos.lys === null && e1.nos.mica === null,
     JSON.stringify(e1.nos));
  /* a') LA COULEUR DIT LA SORTE DE FAIT (4.32.0.1, « pas colorées comme sur la
     maquette ») : le texte, le bord et le point de la couleur de la maquette,
     sur un fond sombre — sur nos cartes comme sur celles de Twitch. Mutants —
     une seule couleur pour toutes ; le bord ou le point oubliés. */
  const couleurs = await pe.evaluate(() => {
    const st = (el) => {
      const c = getComputedStyle(el, '::after');
      return { c: c.color, bord: c.borderTopColor, rond: c.borderTopLeftRadius, point: /radial-gradient/.test(c.backgroundImage),
               anim: c.animationName, duree: c.animationDuration };
    };
    const nous = (l) => st(document.querySelector(`#tse-accueil .tse-acc-rayon--une [data-tse-cle="${l}"] .tse-acc-vignette`));
    const eux = (l) => st(document.querySelector(`main a[data-a-target="preview-card-image-link"][href="/${l}"]`));
    return { aurore: nous('aurore'), brisa: nous('brisa'), cendre: nous('cendre'), houle: nous('houle'), xray: eux('xray'), aeltris: eux('aeltris') };
  });
  /* La pulsation (4.33.0.8, continue, cf. 233) est leur seule animation : aucune autre
     sorte que le subathon ne change de couleur. */
  const teinte = (x, rgb) => x.c === rgb && x.bord === rgb && x.rond === '999px' && x.point && x.anim === 'tse-acc-etiq-pulsation';
  ok('a\') chaque sorte de fait a sa couleur, celle de la maquette — le retour en vert, le début en rouge, le co-stream en bleu, la place en or',
     teinte(couleurs.aurore, 'rgb(107, 219, 157)') && teinte(couleurs.cendre, 'rgb(255, 107, 98)')
     && teinte(couleurs.houle, 'rgb(143, 199, 255)') && teinte(couleurs.xray, 'rgb(255, 107, 98)')
     && teinte(couleurs.aeltris, 'rgb(255, 214, 138)'),
     JSON.stringify(couleurs));
  /* a'') LE SUBATHON CLIGNOTE COMME AILLEURS (4.32.0.4) : les huit teintes de
     la pastille de la barre, au tour d'une seconde et demie ; le bord et le
     point suivent le texte. Deux relevés à un quart de tour d'écart ne
     donnent pas la même couleur, et chacune est sur le chemin des huit
     teintes. Mutants — l'étiquette fixe ; le bord qui ne suit pas.
     « Sur le chemin » : la position se lit sur la composante qui change le
     plus, et chaque composante doit s'y retrouver à l'arrondi près. Lue sur
     chacune, elle ne vaut rien quand l'une ne bouge que de deux unités
     (#8fffb4 → #8ffdff) : rgb(143, 255, 188) y était refusé au banc
     complet. */
  const TEINTES = [[255, 143, 143], [255, 227, 143], [199, 255, 143], [143, 255, 180], [143, 253, 255], [143, 171, 255], [199, 143, 255], [255, 143, 227]];
  const surLeChemin = (rgb) => {
    const v = (rgb.match(/\d+/g) || []).map(Number);
    return v.length === 3 && TEINTES.some((a, i) => {
      const b = TEINTES[(i + 1) % 8];
      const k = [0, 1, 2].reduce((m, j) => (Math.abs(b[j] - a[j]) > Math.abs(b[m] - a[m]) ? j : m), 0);
      const t = (v[k] - a[k]) / (b[k] - a[k]);
      return t >= -0.01 && t <= 1.01 && [0, 1, 2].every((j) => Math.abs(a[j] + t * (b[j] - a[j]) - v[j]) <= 1.5);
    });
  };
  const brisa2 = await pe.evaluate(async () => {
    const el = document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="brisa"] .tse-acc-vignette');
    const lu = () => { const c = getComputedStyle(el, '::after'); return { c: c.color, bord: c.borderTopColor }; };
    const a = lu();
    await new Promise((r) => setTimeout(r, 375));
    return [a, lu()];
  });
  ok('a\'\') le subathon clignote comme ailleurs : les huit teintes de la pastille, un tour d\'une seconde et demie, le bord et le point avec le texte — et il bat avec les autres',
     couleurs.brisa.anim === 'tse-acc-etiq-subathon, tse-acc-etiq-pulsation' && couleurs.brisa.duree === '1.5s, 2s' && couleurs.brisa.point
     && brisa2[0].c !== brisa2[1].c && brisa2.every((x) => x.bord === x.c && surLeChemin(x.c)),
     JSON.stringify({ brisa: couleurs.brisa, brisa2 }));

  // b) Le basculement, vu entre deux relevés du même direct.
  await pe.evaluate(() => { window.__fx.dune = { ...window.__fx.dune, game: 'Elden Ring' }; });
  await attendre(pe, () => !!document.querySelector('#tse-accueil [data-tse-cle="dune"] .tse-acc-vignette[data-tse-etiquette]'), 10_000);
  const e2 = await lireEtiq(pe);
  /* « VA SUR », PAS « VIENT DE PASSER SUR » (4.32.0.4) : la pastille tient
     dans une demi-vignette, et l'ancienne ne laissait au jeu que sa
     première lettre — « dis plutôt "Va sur VALORANT" ». Le badge de
     l'aperçu, lui, garde sa phrase. Mutant — l'ancien texte. */
  ok('b) « Va sur Elden Ring », vu entre deux relevés du même direct',
     e2.nos.dune === 'Va sur Elden Ring', JSON.stringify(e2.nos.dune));

  /* c) LA HAUSSE : deux relevés du même direct, quatre secondes d'écart au
     banc (dix minutes en vrai). Le décor tient depuis plus que cela : les
     relevés d'avant la hausse sont là. */
  await wait(pe, 5_000);
  await pe.evaluate(() => {
    window.__fx.eole = { ...window.__fx.eole, viewers: 140 };
    window.__fx.fjord = { ...window.__fx.fjord, viewers: 120 };
    window.__fx.gale = { ...window.__fx.gale, viewers: 60 };
  });
  await attendre(pe, () => !!document.querySelector('#tse-accueil [data-tse-cle="eole"] .tse-acc-vignette[data-tse-etiquette]'), 10_000);
  const e3 = await lireEtiq(pe);
  ok('c) « ↗ +40 % » sur deux relevés du même direct ; rien pour +20 %, ni sous cinquante spectateurs',
     /^↗ \+40 % en \d+ min$/.test(e3.nos.eole || '') && e3.nos.fjord === null && e3.nos.gale === null,
     JSON.stringify({ eole: e3.nos.eole, fjord: e3.nos.fjord, gale: e3.nos.gale }));

  /* d) LES CARTES DE TWITCH. Une chaîne qu'on ne suit pas est demandée, et
     seulement si sa carte est à l'écran. La place au Top 15 s'écrit sur la
     carte de Twitch, pas sur celle du Top 15 lui-même. */
  const e4 = await lireEtiq(pe);
  ok('d) sur les cartes de Twitch : « Vient de commencer » pour une chaîne qu\'on ne suit pas, « N°3 en français », rien pour une carte sans fait',
     e4.twitch.xray.texte === 'Vient de commencer' && e4.twitch.aeltris.texte === 'N°3 en français' && e4.twitch.brenvik.texte === null
     && e4.top.aeltris === null,
     JSON.stringify({ twitch: e4.twitch, top: e4.top.aeltris }));
  /* Quand une autre extension tient le coin du bas, l'étiquette monte — sous
     la durée que « Ranger l'accueil de Twitch » écrit en haut à droite
     (4.32.0.4, cf. 230) : 8 + 18 + 6 pixels. Mutant — l'étiquette posée sur
     la durée. */
  ok('…en bas à droite de la vignette — et en haut, sous notre durée, quand une autre extension tient déjà le coin du bas',
     e4.twitch.xray.contenu === '"Vient de commencer"' && e4.twitch.xray.bas === '8px' && e4.twitch.xray.montre
     && e4.twitch.quebec.coin === 'haut' && e4.twitch.quebec.haut === '32px' && e4.twitch.quebec.montre,
     JSON.stringify({ xray: e4.twitch.xray, quebec: e4.twitch.quebec }));
  const cout = { xray: await demandes(pe, 'xray'), aeltris: await demandes(pe, 'aeltris'), zulu: await demandes(pe, 'zulu') };
  ok('…et ce qu\'elles coûtent : les chaînes des cartes à l\'écran entrent dans le lot de TseChannels ; zulu, jamais à l\'écran, n\'est pas demandée',
     cout.xray > 0 && cout.aeltris > 0 && cout.zulu === 0 && e4.twitch.zulu.texte === null && e4.rapport.demandes > 0
     && e4.rapport.coins.haut >= 1,
     JSON.stringify({ cout, rapport: e4.rapport }));

  /* UNE CHAÎNE QUE TWITCH OMET ne laisse rien dans le cache : zephyr, du Top
     10, n'est pas dans le décor de TseChannels. Elle n'est redemandée qu'une
     fois par période de relevé (0,6 s au banc), pas à chaque peinture. */
  const z0 = await demandes(pe, 'zephyr');
  await wait(pe, 3_000);
  const z1 = await demandes(pe, 'zephyr');
  ok('…et une chaîne que Twitch omet n\'est redemandée qu\'une fois par période de relevé, pas à chaque peinture',
     z1 - z0 >= 1 && z1 - z0 <= 7, JSON.stringify({ z0, z1 }));
  /* UNE REPRISE N'EST PAS UN RETOUR : un autre direct, et la fiche lue
     pendant le précédent ne dit plus rien de celui-ci. */
  await pe.evaluate(() => { window.__fx.aurore = { ...window.__fx.aurore, sid: '9903', createdAt: new Date(Date.now() - 30_000).toISOString() }; });
  const sel = '#tse-accueil [data-tse-cle="aurore"] .tse-acc-vignette';
  await attendre(pe, (q) => document.querySelector(q)?.getAttribute('data-tse-etiquette') !== 'De retour après 41 jours', 5_000, sel);
  const repris = await pe.evaluate((q) => document.querySelector(q)?.getAttribute('data-tse-etiquette') ?? null, sel);
  const surPlace = await pe.evaluate((q) => !!document.querySelector(q), sel);
  ok('…et un autre direct n\'est pas « de retour » : la fiche lue pendant le précédent ne dit rien de lui',
     surPlace && repris !== 'De retour après 41 jours', JSON.stringify({ surPlace, repris }));

  // e) En quittant l'accueil, plus une étiquette nulle part.
  await pe.evaluate(() => history.pushState({}, '', '/korbek'));
  await attendre(pe, () => !document.querySelector('[data-tse-etiquette]'), 5_000);
  const restes = await pe.evaluate(() => document.querySelectorAll('[data-tse-etiquette], [data-tse-etiq]').length);
  ok('e) en quittant l\'accueil, plus une étiquette, ni sur nos cartes ni sur celles de Twitch', restes === 0, String(restes));
  await pe.close();

  /* f) LE RÉGLAGE COUPÉ : aucune étiquette. Les cartes de Twitch coûtent
     encore tant que « Ranger l'accueil de Twitch » écrit leur durée et leur
     compteur (4.32.0.4, cf. 230) ; les deux coupés, rien. Mutants — une
     étiquette posée réglage coupé ; une demande sans l'un ni l'autre. */
  const ouvrirF = async (options) => {
    const p = await ouvrirAccueil({ decor: { rayons: RAYONS, carrouselChaines: UNE }, options, visites: { nyx: [1, 2, 3] } });
    await decorEntier(p, async () => { await plateauAccueil(p, { suivies: SUIV, top: TOP }); await decorEtiq(p); });
    await attendre(p, () => !!document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="cendre"]'), 10_000);
    await p.evaluate(() => document.querySelector('a[data-a-target="preview-card-image-link"][href="/xray"]').scrollIntoView({ block: 'center' }));
    await wait(p, 2_000);
    return p;
  };
  const pf = await ouvrirF({ accueilEtiquettes: false });
  await attendre(pf, () => !!document.querySelector('a[data-a-target="preview-card-image-link"][href="/xray"][data-tse-duree]'), 8_000);
  const vf = await pf.evaluate(() => document.querySelectorAll('[data-tse-etiquette]').length);
  const coutF = await demandes(pf, 'xray');
  await pf.close();
  const pg = await ouvrirF({ accueilEtiquettes: false, accueilRanger: false });
  const vg = await pg.evaluate(() => document.querySelectorAll('[data-tse-etiquette], [data-tse-duree], [data-tse-spect]').length);
  const coutG = await demandes(pg, 'xray');
  await pg.close();
  ok('f) « Une étiquette par carte » coupé : aucune étiquette ; la carte de Twitch est encore lue pour sa durée, et plus du tout sans « Ranger l\'accueil de Twitch »',
     vf === 0 && coutF > 0 && vg === 0 && coutG === 0, JSON.stringify({ vf, coutF, vg, coutG }));
});

scenario('224. Pendant votre absence — un jour sans Twitch, et ce qu\'ont fait les chaînes que vous regardez ; fermé partout d\'un geste', async () => {
  /* LE DÉCOR. Une absence, c'est un jour sans un onglet de Twitch à l'écran :
     la présence posée trente heures avant le chargement, l'absence va de là
     à maintenant. Des chaînes suivies inventées, chacune pour une règle :
       falaise — la plus regardée (six visites) : deux archives séparées d'une
                 coupure de cinq minutes — un seul direct —, puis un second
                 direct ; et une archive d'AVANT l'absence, qui n'y entre pas.
                 Ses clips : deux pendant, un d'avant, plus vu ;
       grotte  — Twitch dit qu'elle a fini un direct il y a dix heures, sans
                 archive : « a diffusé », ni compte ni durée ;
       bruyere — une archive fermée aux abonnés : pas de « Revoir » ;
       ressac  — un direct, et dix clips pendant : la page est pleine (huit
                 au banc), mais rangée par vues — son premier est le plus vu ;
       sillon  — un direct ;
       dune    — un direct aussi, mais la sixième : au-delà des cinq ;
       lagon   — la plus visitée de toutes, muette pendant l'absence ;
       iris    — a diffusé, jamais regardée. */
  const VISITES = { falaise: 6, grotte: 5, bruyere: 4, ressac: 3, sillon: 2, dune: 1, lagon: 8 };
  /* `archives` : ce que le module des archives a gardé des lives manqués
     (4.33.0.33), [chaîne, début du live il y a tant d'heures, de plus]. */
  const contexte = async ({ presenceH = 30, absence = null, options = null, largeur = 1600, archives = null, acces = 'oui' } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: largeur, height: 1000 } });
    await ctx.addInitScript(([rayons, presenceH, absence, options, visites, archives, acces]) => {
      const n = Date.now(), h = 3600e3;
      // Le stockage, dans chaque onglet mais pas dans ses cadres (4.33.0.5, cf. ouvrirAccueil).
      if (window === window.top) try {
        localStorage.setItem('tse:roue', 'vu');
        localStorage.setItem('tse:indice', 'vu');
        if (!localStorage.getItem('tse:visits')) {
          localStorage.setItem('tse:visits', JSON.stringify(Object.fromEntries(Object.entries(visites).map(([l, k]) =>
            [l, Array.from({ length: k }, (_, i) => n - ((presenceH ?? 0) + 1 + i) * h)]))));
        }
        if (presenceH !== null && !localStorage.getItem('tse:presence')) localStorage.setItem('tse:presence', String(n - presenceH * h));
        if (absence && !localStorage.getItem('tse:absence')) {
          localStorage.setItem('tse:absence', JSON.stringify({ debut: n - absence[0] * h, fin: n - absence[1] * h, ferme: false }));
        }
        if (options) localStorage.setItem('tse:options', JSON.stringify(options));
        if (archives && !localStorage.getItem('tse:archives:manques')) {
          localStorage.setItem('tse:archives:acces', acces);
          localStorage.setItem('tse:archives:manques', JSON.stringify(archives.map(([login, ilYaH, o]) => ({ login, id: `${login}-video`.padEnd(11, '0').slice(0, 11), titre: `Le live de ${login}`, debut: n - ilYaH * h, jour: n - ilYaH * h, ...o }))));
        }
      } catch { /* stockage refusé */ }
      window.__accueil = { rayons };
    }, [RAYONS_ACCUEIL, presenceH, absence, options, VISITES, archives, acces]);
    const onglet = async () => {
      const p = await ctx.newPage();
      p.on('pageerror', erreurDePage);
      await p.route('https://www.twitch.tv/**', (route) => {
        const nom = route.request().url().split('/').pop().split('?')[0];
        if (nom.endsWith('.js')) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(nom) });
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
      });
      await p.route('https://player.twitch.tv/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>x</body></html>' }));
      await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
      await p.goto('https://www.twitch.tv/');
      return p;
    };
    return { ctx, onglet };
  };
  const decor = (p, cas = 'a') => p.evaluate((cas) => {
    const H = 3_600_000, now = Date.now();
    const iso = (t) => new Date(t).toISOString();
    let k = 0;
    const arch = (ilYaH, dureeH, o = {}) => ({ id: String(97000 + (++k)), titre: 'Archive ' + k, debut: iso(now - ilYaH * H),
                                             duree: Math.round(dureeH * 3600), vues: 10, jeu: 'Just Chatting', ...o });
    const A = {};
    const avec = (l, videos, finH = null) => {
      A[l] = { nom: l.charAt(0).toUpperCase() + l.slice(1), titre: '', videos,
               dernier: { id: '1', fin: iso(finH !== null ? now - finH * H
                 : Math.max(...videos.map((v) => Date.parse(v.debut) + v.duree * 1000)) + 3000) } };
    };
    if (cas === 'a') {
      // Une heure d'archive, cinq minutes de coupure, la reprise : un direct, 3h05.
      avec('falaise', [arch(40, 2), arch(20, 1), arch(20 - 65 / 60, 2), arch(8, 2)]);
      avec('grotte', [], 10);
      avec('bruyere', [arch(12, 3, { verrouillee: true })]);
      avec('ressac', [arch(15, 2)]);
      avec('sillon', [arch(25, 1.5)]);
      avec('dune', [arch(5, 1)]);
      avec('lagon', [arch(50, 2)], 47);
      avec('iris', [arch(6, 2)]);
      window.__absClips = { falaise: [{ titre: 'Le saut final', vues: 5200, ilYaH: 7 }, { titre: 'Le fou rire', vues: 1800, ilYaH: 19 },
                                      { titre: 'Avant tout', vues: 90000, ilYaH: 50 }],
                            ressac: Array.from({ length: 10 }, (_, i) => ({ titre: 'Vague ' + i, vues: 900 - 10 * i, ilYaH: 2 + i })) };
    } else if (cas === 'h1') {
      // La veille de l'absence : falaise a fini un direct, et n'a encore aucune archive.
      avec('falaise', [], 10);
    } else {
      /* Dix jours d'absence : un direct il y a neuf jours, hors de la semaine ;
         un autre il y a deux, et dix clips — une page pleine, que Twitch rend
         ici dans l'ordre des dates : rien n'y prouve le plus vu. Et iris, qui
         a diffusé sans avoir jamais été regardée. */
      avec('falaise', [arch(9 * 24, 2)]);
      avec('grotte', [arch(48, 2)]);
      avec('iris', [arch(30, 1)]);
      window.__absClipsDesordre = true;
      // La grande vignette refusée (4.33.0.3) : la petite, et les clips quand même.
      window.__absVignetteRefus = true;
      window.__absClips = { grotte: Array.from({ length: 10 }, (_, i) => ({ titre: 'Écho ' + i, vues: 100 + 50 * i, ilYaH: 20 + i })) };
    }
    window.__agenda = A;
    for (const l of Object.keys(A)) window.__addCard(l, '', '', false);
    return Object.fromEntries(Object.entries(A).map(([l, a]) => [l, a.videos.map((v) => v.id)]));
  }, cas);
  const lire = (p) => p.evaluate(() => {
    const s = document.querySelector('.tse-acc-absence');
    return {
      montre: !!s && !s.hidden && !!s.closest('#tse-accueil:not([hidden])'),
      titre: s?.querySelector('.tse-acc-absence-titre')?.textContent,
      sous: s?.querySelector('.tse-acc-absence-sous')?.textContent,
      /* Une carte par chaîne depuis la 4.33.0.3 : `quoi` redit ce que la ligne
         d'avant disait — « 2 directs · 5h05 », ou « A diffusé, sans
         rediffusion » —, lu sur ses pastilles et son titre. */
      lignes: s ? [...s.querySelectorAll('.tse-acc-absence-carte')].map((c) => {
        const vu = (sel) => { const x = c.querySelector(sel); return x && !x.hidden ? x.textContent : null; };
        const v = c.querySelector('.tse-acc-vignette');
        const a = c.querySelector('.tse-acc-absence-revoir');
        const nb = vu('.tse-acc-direct'), duree = vu('.tse-acc-duree'), titre = vu('.tse-acc-titre-carte');
        return { login: c.dataset.tseCle, nom: c.querySelector('.tse-acc-nom')?.textContent,
                 quoi: nb ? `${nb} · ${duree}` : titre, nb, duree, titre, quand: vu('.tse-acc-spect'),
                 // Son nom accessible (4.33.0.17) : celui de la chaîne, puis ce qu'elle affiche, par renvoi.
                 etiquette: v.hasAttribute('aria-label') ? 'aria-label'
                   : (v.getAttribute('aria-labelledby') || '').split(' ').map((id) => document.querySelectorAll(`[id="${id}"]`))
                     .map((l) => (l.length !== 1 ? `${l.length} exemplaires` : l[0] === v ? 'elle-même' : l[0].textContent)).join(' + '),
                 lien: v.getAttribute('href'), survol: v.hasAttribute('data-tse-survol'),
                 image: v.querySelector('img:not([hidden])')?.getAttribute('src') || null,
                 flou: v.classList.contains('tse-acc-vignette--avatar'),
                 avatar: c.querySelector('.tse-acc-avatar:not([hidden])')?.getAttribute('src') || null,
                 clip: vu('.tse-acc-absence-clip'), revoir: a && !a.hidden ? a.getAttribute('href') : null,
                 archive: ((x) => (x && !x.hidden && x.getClientRects().length ? [x.textContent, x.getAttribute('href'), x.title] : null))(c.querySelector('.tse-acc-absence-archive')) };
      }) : [],
      ordre: [...document.querySelectorAll('#tse-accueil > .tse-acc-rayon')].map((x) => x.dataset.tseRayon),
      rapport: window.tse.accueil.rapport().absence,
      clips: window.__calls.filter((c) => (c.names || []).includes('TseAbsenceClips')).length,
      stocke: JSON.parse(localStorage.getItem('tse:absence') || 'null'),
    };
  });
  // L'agenda fini, les cinq lignes, et les clips de la première lus.
  const pret = (p, n = 5) => attendre(p, (n) => {
    const r = window.tse.accueil.rapport();
    const s = document.querySelector('.tse-acc-absence');
    return r.rdv.enCours === false && r.absence.enCours === false && !!s && !s.hidden && s.querySelectorAll('.tse-acc-absence-carte').length === n
      && r.absence.clips.demandes > 0 && r.absence.clips.servis + r.absence.clips.refus >= r.absence.clips.demandes;
  }, 25_000, n);
  const rien = async (p) => {
    await attendre(p, () => { const r = window.tse.accueil.rapport(); return r.heros.montre && r.rdv.enCours === false; }, 20_000);
    await wait(p, 1_500);
    return lire(p);
  };
  const ligne = (v, l) => v.lignes.find((x) => x.login === l) || {};

  // a) Trente heures sans Twitch.
  const A = await contexte();
  const pa = await A.onglet();
  const ids = await decorEntier(pa, async () => { await plateauAccueil(pa); return decor(pa); });
  await pret(pa);
  // Chaque grande vignette remplace la petite une fois chargée, à son heure.
  await attendre(pa, () => ['falaise', 'bruyere', 'ressac', 'sillon'].every((l) =>
    /-640x360\.jpg$/.test(document.querySelector(`.tse-acc-absence-carte[data-tse-cle="${l}"] .tse-acc-img`)?.src || '')), 8_000);
  const a = await lire(pa);
  ok('a) un jour sans Twitch : le bandeau, en dernier dans l\'accueil — « Pendant votre absence », il y a un jour',
     a.montre && a.titre === 'Pendant votre absence' && a.sous === 'Depuis votre dernière visite, il y a 1 jour' && a.ordre.at(-1) === 'absence',
     JSON.stringify({ titre: a.titre, sous: a.sous, ordre: a.ordre }));
  ok('…les cinq chaînes les plus regardées qui ont diffusé, dans l\'ordre de vos visites : ni la sixième, ni la muette, ni celle jamais regardée',
     JSON.stringify(a.lignes.map((x) => x.login)) === '["falaise","grotte","bruyere","ressac","sillon"]', JSON.stringify(a.lignes.map((x) => x.login)));
  ok('…deux archives séparées d\'une coupure font un direct, celle d\'avant l\'absence n\'y entre pas : « 2 directs · 5h05 »',
     ligne(a, 'falaise').quoi === '2 directs · 5h05' && ligne(a, 'ressac').quoi === '1 direct · 2h00' && ligne(a, 'sillon').quoi === '1 direct · 1h30',
     JSON.stringify(a.lignes.map((x) => x.quoi)));
  ok('…une chaîne finie sans archive « a diffusé » — sans compte ni durée, qu\'on ne connaît pas —, et rien à revoir',
     ligne(a, 'grotte').quoi === 'A diffusé, sans rediffusion' && ligne(a, 'grotte').revoir === null && ligne(a, 'grotte').clip === null,
     JSON.stringify(ligne(a, 'grotte')));
  ok('…le plus vu de ses clips PENDANT l\'absence : pas celui d\'avant, plus vu',
     nz(ligne(a, 'falaise').clip || '') === 'Clip le plus vu : « Le saut final » (5,2 k vues)', JSON.stringify(ligne(a, 'falaise')));
  ok('…une page de clips pleine, rangée par vues : son premier est le plus vu',
     nz(ligne(a, 'ressac').clip || '') === 'Clip le plus vu : « Vague 0 » (900 vues)', JSON.stringify(ligne(a, 'ressac')));
  ok('…« Revoir le dernier » ouvre la dernière archive de l\'absence ; fermée aux abonnés, pas de lien',
     ligne(a, 'falaise').revoir === `/videos/${ids.falaise[3]}` && ligne(a, 'bruyere').revoir === null,
     JSON.stringify({ falaise: ligne(a, 'falaise').revoir, bruyere: ligne(a, 'bruyere').revoir, ids: ids.falaise }));
  /* a') LA CARTE (4.33.0.3) — « propose une UX/UI qui correspond bien au
     reste de la page » : un rayon comme les autres, son titre à leur style,
     des cartes comme les nôtres. Celle de falaise : la vignette de sa
     dernière archive EN GRAND — demandée dans le même envoi que ses clips —,
     « 2 directs » à la place de « Live », dans le gris des pastilles, la
     durée, « il y a 6 h » ; le titre du direct ; la vignette ouvre la
     rediffusion, sans aperçu au survol. Grotte, sans archive : l'avatar
     flouté, ni nombre ni durée, la chaîne pour lien. Bruyère, fermée aux
     abonnés : sa chaîne pour lien. Repliée à une rangée, comme les autres.
     Mutants — la petite vignette ; pas de grande ; le rouge du direct ; la
     fin tue ; la rediffusion fermée pour lien ; pas de repli. */
  const carte = await pa.evaluate(() => {
    const s = document.querySelector('.tse-acc-absence');
    const h = s.querySelector('.tse-acc-titre'), hTop = document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-titre');
    const st = (e) => { const c = getComputedStyle(e); return [c.fontSize, c.fontWeight, c.marginTop, c.marginBottom].join(' '); };
    const v = s.querySelector('.tse-acc-absence-carte .tse-acc-vignette');
    const r = v.getBoundingClientRect();
    const liste = s.querySelector('.tse-acc-liste');
    const cols = getComputedStyle(liste).gridTemplateColumns.trim().split(/\s+/).filter((t) => /^[\d.]+px$/.test(t)).length;
    const cartes = [...liste.children];
    const plus = s.querySelector('.tse-acc-plus');
    return { titre: st(h) === st(hTop), ratio: Math.round(r.width / r.height * 100) / 100,
             pastille: getComputedStyle(v.querySelector('.tse-acc-direct')).backgroundColor,
             cols, cachees: cartes.filter((c) => c.hidden).length, plus: !plus.hidden,
             envois: window.__calls.filter((c) => (c.names || []).includes('TseAbsenceClips') && c.names.includes('TseAbsenceVignette')).length,
             vignettes: window.tse.accueil.rapport().absence.vignettes };
  });
  const fa1 = ligne(a, 'falaise'), gr = ligne(a, 'grotte'), br = ligne(a, 'bruyere');
  const derniere = ids.falaise[3];
  ok('a\') une carte par chaîne, au style des nôtres : la grande vignette de la dernière archive, « 2 directs », la durée, « il y a 6 h », le titre ; la rediffusion pour lien, sans aperçu',
     fa1.image === `https://static-cdn.jtvnw.net/cf_vods/${derniere}/thumb-640x360.jpg` && !fa1.flou && fa1.nb === '2 directs' && fa1.duree === '5h05'
     && nz(fa1.quand) === 'il y a 6 h' && fa1.titre === 'Archive 4' && fa1.lien === `/videos/${derniere}` && !fa1.survol
     && fa1.etiquette === 'Falaise + elle-même' && carte.pastille === 'rgba(0, 0, 0, 0.62)' && carte.titre && carte.ratio === 1.78
     && carte.envois === 4 && carte.vignettes === 4,
     JSON.stringify({ falaise: fa1, carte }));
  ok('…sans archive, l\'avatar flouté, ni nombre ni durée, la fin dite et la chaîne pour lien ; fermée aux abonnés, la chaîne pour lien',
     gr.flou && !!gr.image && gr.image === gr.avatar && gr.nb === null && gr.duree === null && nz(gr.quand) === 'il y a 10 h'
     && gr.titre === 'A diffusé, sans rediffusion' && gr.lien === '/grotte' && br.lien === '/bruyere' && br.revoir === null
     && /thumb-640x360\.jpg$/.test(br.image || ''),
     JSON.stringify({ grotte: gr, bruyere: br }));
  /* REPLIÉE À UNE RANGÉE, comme les autres rayons. À 1600 pixels, les cinq
     cartes tiennent sur une rangée : rien à replier — l'assertion ne prouvait
     rien là. Un onglet de 1000 pixels, ouvert à cette largeur : les cartes y
     arrivent après la mise en page, et c'est la peinture de l'absence qui
     doit les replier. Mutant — pas de repli à la peinture. */
  const Etroit = await contexte({ largeur: 1000 });
  const pe = await Etroit.onglet();
  await decorEntier(pe, async () => { await plateauAccueil(pe); await decor(pe); });
  await pret(pe);
  const replie = await pe.evaluate(() => {
    const s = document.querySelector('.tse-acc-absence');
    const liste = s.querySelector('.tse-acc-liste');
    const cols = getComputedStyle(liste).gridTemplateColumns.trim().split(/\s+/).filter((t) => /^[\d.]+px$/.test(t)).length;
    return { cols, cachees: [...liste.children].filter((c) => c.hidden).length, plus: !s.querySelector('.tse-acc-plus').hidden };
  });
  await Etroit.ctx.close();
  ok('…repliée à une rangée, comme les autres rayons : à 1000 pixels, les cartes de trop cachées et « Afficher tout »',
     replie.cols > 0 && replie.cols < 5 && replie.cachees === 5 - replie.cols && replie.plus && carte.cols === 5 && carte.cachees === 0,
     JSON.stringify({ large: { cols: carte.cols, cachees: carte.cachees }, etroit: replie }));
  // Ce qu'il coûte : une demande de clips par chaîne montrée, une fois par absence.
  await pa.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await wait(pa, 2_000);
  const a2 = await lire(pa);
  ok('…une demande de clips par chaîne montrée, et une seule : repeint, le bandeau ne redemande rien',
     a.clips === 5 && a2.clips === 5 && a2.rapport.lectures > a.rapport.lectures, JSON.stringify({ avant: a.clips, apres: a2.clips, lectures: [a.rapport.lectures, a2.rapport.lectures] }));

  /* b) UN SECOND ONGLET, ouvert après : la présence vient d'être posée par
     le premier, il n'y a pas d'absence neuve — c'est la même, gardée, qu'il
     montre. Fermée dans l'un, elle l'est dans l'autre, par l'événement du
     stockage, et ne revient pas au rechargement. */
  const pb = await A.onglet();
  await decorEntier(pb, async () => { await plateauAccueil(pb); await decor(pb); });
  await pret(pb);
  const b = await lire(pb);
  ok('b) un second onglet : le même bandeau — l\'absence gardée, pas recomptée',
     b.montre && JSON.stringify(b.lignes.map((x) => x.login)) === JSON.stringify(a.lignes.map((x) => x.login))
     && b.stocke && a.stocke && b.stocke.debut === a.stocke.debut && b.stocke.fin === a.stocke.fin,
     JSON.stringify({ a: a.stocke, b: b.stocke }));
  /* b') L'ARCHIVE DU LIVE RATÉ (4.33.0.33). Les archives l'ont reconnue : elle
     arrive dans les deux onglets sans rechargement — ici par l'événement
     d'archives.js, là par celui du stockage. La plus récente par chaîne, d'un
     live de cette absence, pas encore ouverte ; une ligne abîmée ne donne
     pas de lien. */
  const poser = (p, l, acces = 'oui') => p.evaluate(([l, acces]) => {
    const n = Date.now();
    localStorage.setItem('tse:archives:acces', acces);
    localStorage.setItem('tse:archives:manques', JSON.stringify(l.map(([login, ilYaH, id, o]) => ({ login, id, titre: `Le live ${id}`, debut: n - ilYaH * 3600e3, jour: n - ilYaH * 3600e3, ...o }))));
    window.dispatchEvent(new Event('tse-archives-manques'));
  }, [l, acces]);
  const avecArchive = (v) => Object.fromEntries(v.lignes.filter((x) => x.archive).map((x) => [x.login, x.archive]));
  const jourFr = (ilYaH) => new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long' }).format(Date.now() - ilYaH * 3600e3).replace(/^1 /, '1er ');
  // L'écoute de la page arrive après la sienne : ce qu'elle voit est ce que l'événement a peint, pas un réveil venu ensuite.
  await pb.evaluate(() => window.addEventListener('storage', (e) => {
    if (e.key === 'tse:archives:manques') window.__arrivees ??= document.querySelectorAll('.tse-acc-absence-archive:not([hidden])').length;
  }));
  await poser(pa, [
    ['falaise', 20, 'falaiseAA01'], ['falaise', 8, 'falaiseAA02', { liste: 'PLfalaise0000001' }],
    ['grotte', 12, 'grotteAAA01', { liste: 'javascript:x' }],
    ['bruyere', 12, 'bruyereAA01', { vue: true }], ['ressac', 40, 'ressacAAA01'], ['sillon', 25, '../../pirate'], ['iris', 6, 'irisAAAAA01'],
  ]);
  await attendre(pb, () => window.__arrivees !== undefined, 4_000);
  const arrivees = await pb.evaluate(() => window.__arrivees);
  const ia = await lire(pa), ib = await lire(pb);
  ok('b\') l\'archive d\'un live raté arrive : son jour, son titre, sa page — la plus récente de la chaîne, dans les deux onglets, sans rechargement',
     JSON.stringify(avecArchive(ia)) === JSON.stringify({
       falaise: [`Archive du ${jourFr(8)}`, '/directory?tse=archives&chaine=falaise&liste=PLfalaise0000001&video=falaiseAA02', 'Le live falaiseAA02'],
       grotte: [`Archive du ${jourFr(12)}`, '/directory?tse=archives&chaine=grotte&video=grotteAAA01', 'Le live grotteAAA01'] })
     && JSON.stringify(avecArchive(ib)) === JSON.stringify(avecArchive(ia)) && arrivees === 2 && ia.lignes.length === 5,
     JSON.stringify({ ici: avecArchive(ia), la: avecArchive(ib), arrivees }));
  ok('…sans rediffusion sur Twitch, la vignette y mène aussi, sous son titre ; avec une, elle garde la sienne, et « Revoir le dernier » reste',
     ligne(ia, 'grotte').lien === ligne(ia, 'grotte').archive?.[1] && ligne(ia, 'falaise').lien === `/videos/${ids.falaise[3]}` && ligne(ia, 'falaise').revoir === `/videos/${ids.falaise[3]}`
     && ligne(ia, 'grotte').titre === 'Le live grotteAAA01' && ligne(ia, 'falaise').titre === 'Archive 4' && ia.rapport.archives === 2, JSON.stringify({ grotte: ligne(ia, 'grotte'), falaise: ligne(ia, 'falaise'), archives: ia.rapport.archives }));
  await poser(pa, [['falaise', 8, 'falaiseAA02', { vue: true }], ['grotte', 12, 'grotteAAA01']]);
  const ouverte = avecArchive(await lire(pa));
  await poser(pa, [['grotte', 12, 'grotteAAA01']], 'non');
  const eteintes = await lire(pa);
  ok('…ouverte, elle s\'en va ; les archives éteintes, aucune, et le bandeau reste',
     JSON.stringify(Object.keys(ouverte)) === '["grotte"]' && !Object.keys(avecArchive(eteintes)).length && eteintes.montre && eteintes.lignes.length === 5 && ligne(eteintes, 'grotte').lien === '/grotte',
     JSON.stringify({ ouverte, eteintes: avecArchive(eteintes) }));
  await pa.click('.tse-acc-absence-fermer');
  const fa = await lire(pa);
  await attendre(pb, () => document.querySelector('.tse-acc-absence')?.hidden === true, 4_000);
  const fb = await lire(pb);
  ok('…fermé dans l\'un : parti sur-le-champ, et dans l\'autre par l\'événement du stockage',
     !fa.montre && fa.rapport.fermetures === 1 && !fb.montre && fb.rapport.synchros > 0 && fb.stocke?.ferme === true,
     JSON.stringify({ a: fa.rapport, b: fb.rapport, stocke: fb.stocke }));
  await pb.reload();
  await decorEntier(pb, async () => { await plateauAccueil(pb); await decor(pb); });
  const fb2 = await rien(pb);
  ok('…et il ne revient pas au rechargement', !fb2.montre && fb2.rapport.gardee === true, JSON.stringify(fb2.rapport));
  await A.ctx.close();

  // c) Dix jours d'absence : les sept derniers, la portée de l'agenda, et le bandeau le dit.
  const C = await contexte({ presenceH: 240 });
  const pc = await C.onglet();
  await decorEntier(pc, async () => { await plateauAccueil(pc); await decor(pc, 'c'); });
  await pret(pc, 1);
  const c = await lire(pc);
  ok('c) dix jours d\'absence : les sept derniers jours seulement, et le bandeau le dit — ni le direct d\'il y a neuf jours, ni la chaîne jamais regardée',
     c.montre && c.sous === 'Depuis votre dernière visite, il y a 10 jours — les sept derniers'
     && JSON.stringify(c.lignes.map((x) => x.login)) === '["grotte"]' && ligne(c, 'grotte').quoi === '1 direct · 2h00',
     JSON.stringify({ sous: c.sous, lignes: c.lignes }));
  /* Bornée à sept jours, la fenêtre lue glisse avec l'heure : les clips se
     demandent pour l'absence, pas pour la fenêtre — repeint, rien ne repart. */
  await pc.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await wait(pc, 1_500);
  const c2 = await lire(pc);
  ok('…et une page de clips pleine qui n\'est pas rangée par vues ne nomme aucun « plus vu » ; ses clips ne sont demandés qu\'une fois, repeint ou non',
     ligne(c, 'grotte').clip === null && c2.rapport.clips.servis === 1 && c2.rapport.lectures > c.rapport.lectures,
     JSON.stringify({ grotte: ligne(c, 'grotte'), clips: c2.rapport.clips, lectures: [c.rapport.lectures, c2.rapport.lectures] }));
  /* La grande vignette refusée par le schéma (4.33.0.3) : la carte garde la
     petite, que l'agenda a lue, et les clips sont servis quand même. Mutant —
     le refus qui emporte les clips. */
  ok('…la grande vignette refusée : la petite, celle de l\'agenda, et les clips servis quand même',
     /\/thumb-160x90\.jpg$/.test(ligne(c2, 'grotte').image || '') && c2.rapport.vignettes === 0 && c2.rapport.clips.servis === 1 && c2.rapport.clips.refus === 0,
     JSON.stringify({ grotte: ligne(c2, 'grotte'), vignettes: c2.rapport.vignettes, clips: c2.rapport.clips }));
  await C.ctx.close();

  /* h) LA MÉMOIRE D'AVANT L'ABSENCE NE DIT RIEN D'ELLE. Une première visite :
     l'agenda lit falaise — un direct fini, aucune archive — et le garde en
     mémoire. Puis trente heures passent (la présence reculée d'autant), et
     falaise a diffusé deux fois. Au retour, la mémoire est relue avant le
     réseau, qui tarde ici : lue telle quelle, elle faisait dire « sans
     rediffusion » à une chaîne qui en a. Chaque image est regardée. */
  const Hh = await contexte({ presenceH: null });
  const ph1 = await Hh.onglet();
  await decorEntier(ph1, async () => { await plateauAccueil(ph1); await decor(ph1, 'h1'); });
  await attendre(ph1, () => window.tse.accueil.rapport().rdv.enCours === false, 20_000);
  await wait(ph1, 2_000);
  await ph1.evaluate(() => localStorage.setItem('tse:presence', String(Date.now() - 30 * 3600e3)));
  await ph1.close();
  /* Après une vraie absence, la mémoire a plus d'un jour : l'agenda la relit
     au réseau. Au banc, elle n'a que quelques secondes — on attend la durée
     de vie de ses lectures (trente secondes au banc, cf. build.mjs). */
  await new Promise((r) => setTimeout(r, 31_000));
  await Hh.ctx.addInitScript(() => {
    window.__depart = { ...(window.__depart || {}), __retardOp: { TseAgendaDiffusions: 2_500 } };
    window.__absImages = [];
    const regarder = () => {
      const li = document.querySelector('.tse-acc-absence:not([hidden]) .tse-acc-absence-carte[data-tse-cle="falaise"]');
      if (li) window.__absImages.push(['nom', 'direct', 'duree', 'titre-carte'].map((c) => li.querySelector(`.tse-acc-${c}`).textContent).join(' | '));
      if (window.__absImages.length < 4000) requestAnimationFrame(regarder);
    };
    requestAnimationFrame(regarder);
  });
  const ph2 = await Hh.onglet();
  await decorEntier(ph2, async () => { await plateauAccueil(ph2); await decor(ph2); });
  await pret(ph2);
  const hv = await ph2.evaluate(() => [...new Set(window.__absImages)]);
  ok('h) au retour, la mémoire d\'avant l\'absence ne fait pas dire « sans rediffusion » : la chaîne attend ses archives relues',
     JSON.stringify(hv) === '["Falaise | 2 directs | 5h05 | Archive 4"]', JSON.stringify(hv));
  await Hh.ctx.close();

  // d) Moins d'un jour, e) le réglage décoché, f) une installation neuve, g) une absence de plus de douze heures.
  const sans = async (titreOk, cfg, attendu) => {
    const X = await contexte(cfg);
    const p = await X.onglet();
    await decorEntier(p, async () => { await plateauAccueil(p); await decor(p); });
    const v = await rien(p);
    // Rien à montrer, et rien de raté en chemin : une absence que l'agenda refuserait laisserait une erreur au rapport.
    const notees = await p.evaluate(() => window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'accueil').map((e) => e.message));
    ok(titreOk, !v.montre && v.clips === 0 && v.rapport.gardee === attendu.gardee && !notees.length, JSON.stringify({ montre: v.montre, clips: v.clips, rapport: v.rapport, notees }));
    await X.ctx.close();
  };
  await sans('d) vingt heures seulement : pas d\'absence, ni bandeau, ni clips demandés', { presenceH: 20 }, { gardee: false });
  await sans('e) « Pendant votre absence » décoché : ni bandeau, ni clips demandés', { options: { accueilAbsence: false } }, { gardee: true });
  await sans('f) une installation neuve, sans présence connue : pas d\'absence — on ne sait pas depuis quand', { presenceH: null }, { gardee: false });
  await sans('g) une absence finie il y a treize heures : sa garde de douze heures est passée', { presenceH: 1, absence: [40, 13] }, { gardee: false });

  /* i) UNE ARCHIVE PEUT METTRE DES JOURS À ARRIVER (4.33.0.33). Passé douze
     heures, le bandeau ne revient que pour elle, avec sa seule chaîne. Ouverte,
     il s'en va ; fermé, il ne revient pas ; au bout d'une semaine non plus. */
  const I = await contexte({ presenceH: 1, absence: [40, 13], archives: [['grotte', 20], ['bruyere', 30], ['falaise', 8]] });
  const pi = await I.onglet();
  await decorEntier(pi, async () => { await plateauAccueil(pi); await decor(pi); });
  await attendre(pi, () => window.tse.accueil.rapport().absence.montre, 20_000);
  const i1 = await lire(pi);
  ok('i) passé douze heures, le bandeau revient pour les seules archives qui viennent d\'arriver, même quand Twitch a oublié le live ; celle d\'un live d\'après le retour n\'en est pas',
     i1.montre && JSON.stringify(i1.lignes.map((x) => [x.login, x.archive?.[1]])) === '[["grotte","/directory?tse=archives&chaine=grotte&video=grotte-vide"],["bruyere","/directory?tse=archives&chaine=bruyere&video=bruyere-vid"]]'
     && i1.lignes[0].titre === 'Le live de grotte' && i1.lignes[0].quand === null && i1.lignes[0].nb === null
     && i1.sous === 'L\'archive d\'un live manqué vient d\'arriver', JSON.stringify({ sous: i1.sous, lignes: i1.lignes }));
  // Sans archive à montrer, rien n'est relu : la semaine de garde ne coûte rien. Compté d'un seul tenant, sans réveil possible entre les deux.
  const relu = await pi.evaluate(() => {
    const l = JSON.parse(localStorage.getItem('tse:archives:manques')), lectures = () => window.tse.accueil.rapport().absence.lectures;
    localStorage.setItem('tse:archives:manques', JSON.stringify(l.map((x) => ({ ...x, vue: true }))));
    const avant = lectures();
    window.dispatchEvent(new Event('tse-archives-manques'));
    return lectures() - avant;
  });
  const i2 = await lire(pi);
  await pi.evaluate(() => { const l = JSON.parse(localStorage.getItem('tse:archives:manques')); localStorage.setItem('tse:archives:manques', JSON.stringify(l.map((x) => ({ ...x, vue: undefined })))); window.dispatchEvent(new Event('tse-archives-manques')); });
  const i3 = await lire(pi);
  if (i3.montre) await pi.click('.tse-acc-absence-fermer');
  const i4 = await lire(pi);
  await pi.evaluate(() => window.dispatchEvent(new Event('tse-archives-manques')));
  const i5 = await lire(pi);
  ok('…ouverte, le bandeau s\'en va ; fermé d\'un geste, il ne revient pas',
     !i2.montre && relu === 0 && i3.montre && !i4.montre && !i5.montre && i5.stocke?.ferme === true && !('passee' in i5.stocke), JSON.stringify({ i2: i2.montre, relu, i3: i3.montre, i4: i4.montre, i5: i5.montre, stocke: i5.stocke }));
  await I.ctx.close();
  await sans('j) une absence finie depuis plus d\'une semaine : même une archive ne ramène pas le bandeau', { presenceH: 1, absence: [200, 169], archives: [['grotte', 180]] }, { gardee: false });
  await sans('k) les archives éteintes : rien ne le ramène non plus', { presenceH: 1, absence: [40, 13], archives: [['grotte', 20]], acces: 'non' }, { gardee: false });
});

scenario('225. Des rayons qui disent pourquoi — la chaîne que vous regardez souvent, sa catégorie habituelle, votre langue, hors de vos suivis', async () => {
  /* LE DÉCOR. Les visites sont les vôtres, posées dans le stockage ; les
     archives viennent de l'agenda. Des chaînes inventées, une par règle :
       korbek   — vingt visites, toutes dans les trente jours : la liste est
                  pleine, « au moins 20 » ; quatre directs en Just Chatting,
                  un en VALORANT : sa catégorie, Just Chatting ;
       pivert   — neuf visites, mais vous ne la suivez pas : l'agenda ne lit
                  pas ses archives, rien n'y désigne une habitude ;
       ourse    — huit visites, un seul direct : pas une habitude ;
       nyxaria  — sept visites, mais deux directs en Elden Ring et deux en
                  Dark Souls : une égalité ne désigne personne ;
       loutre   — six visites, deux directs en Just Chatting : la catégorie
                  du premier rayon, pas deux fois ;
       velmoria — cinq visites dans les trente jours, une sixième d'il y a
                  quarante jours, qui ne compte pas ; deux directs en
                  Minecraft, et un en Terraria coupé en deux archives — un
                  direct, pas deux : le second rayon ;
       renard   — quatre visites, deux directs en VALORANT : un troisième
                  rayon, qui n'est pas demandé ;
       lune     — cinq directs en Just Chatting, deux visites seulement.
     Dans Just Chatting : falun et gravier, en français, que vous ne suivez
     pas ; houx, plus regardé, mais en anglais ; korbek et nyxaria, suivies.
     Dans Minecraft : mousse et ortie, en français. Twitch rend les directs
     dans l'ordre inverse des spectateurs (cf. page.html) : l'ordre se
     constate, il ne se suppose pas. */
  const H = 3_600_000, J = 24 * H;
  const heures = (n, pas, depuis = 1) => Array.from({ length: n }, (_, i) => depuis + i * pas);
  const visites = {
    korbek: heures(20, 24), pivert: heures(9, 20), ourse: heures(8, 20), nyxaria: heures(7, 30),
    loutre: heures(6, 30), velmoria: [...heures(5, 40), 40 * 24], renard: heures(4, 40), lune: heures(2, 50),
  };
  const decor = (p) => p.evaluate(([H, J]) => {
    const now = Date.now(), iso = (t) => new Date(t).toISOString();
    let k = 0;
    const arch = (jours, jeu, decaleMin = 0) => ({ id: String(98000 + (++k)), titre: 'Archive ' + k,
                                                   debut: iso(now - jours * J - 3 * H + decaleMin * 60_000), duree: 3600, vues: 10, jeu });
    const A = {};
    const avec = (l, videos) => {
      A[l] = { nom: l.charAt(0).toUpperCase() + l.slice(1), titre: '', videos,
               dernier: { id: '1', fin: iso(Math.max(...videos.map((v) => Date.parse(v.debut) + v.duree * 1000)) + 3000) } };
    };
    avec('korbek', [arch(2, 'Just Chatting'), arch(5, 'Just Chatting'), arch(9, 'VALORANT'), arch(14, 'Just Chatting'), arch(20, 'Just Chatting')]);
    avec('nyxaria', [arch(1, 'Elden Ring'), arch(4, 'Dark Souls'), arch(8, 'Elden Ring'), arch(12, 'Dark Souls')]);
    // Terraria : une heure d'archive, cinq minutes de coupure, la reprise — un seul direct.
    avec('velmoria', [arch(3, 'Minecraft'), arch(6, 'Terraria'), arch(6, 'Terraria', 65), arch(10, 'Minecraft')]);
    avec('ourse', [arch(4, 'Fortnite')]);
    avec('loutre', [arch(2, 'Just Chatting'), arch(7, 'Just Chatting')]);
    avec('renard', [arch(5, 'VALORANT'), arch(11, 'VALORANT')]);
    avec('lune', [1, 3, 5, 7, 9].map((j) => arch(j, 'Just Chatting')));
    window.__agenda = A;
    for (const l of ['lune', 'ourse', 'loutre', 'renard']) window.__addCard(l, '', '', false);
    const fr = ['Français'];
    window.__cats = [
      { name: 'Just Chatting', viewers: 400000, streams: [
        { login: 'falun', viewers: 9000, tags: fr, titre: 'On refait le monde' },
        { login: 'houx', viewers: 12000, tags: ['English'], titre: 'Morning chat' },
        { login: 'gravier', viewers: 4000, tags: fr, titre: 'Café et questions' },
        { login: 'korbek', viewers: 2310, tags: fr },
        { login: 'nyxaria', viewers: 500, tags: fr } ] },
      { name: 'Minecraft', viewers: 90000, streams: [
        { login: 'ortie', viewers: 2000, tags: fr, titre: 'Survie' },
        { login: 'mousse', viewers: 3000, tags: fr, titre: 'Ferme à golems' } ] },
      { name: 'VALORANT', viewers: 250000, streams: [] },
    ];
  }, [H, J]);
  const lire = (p) => p.evaluate(() => [...document.querySelectorAll('#tse-accueil > .tse-acc-rayon--pourquoi')].map((r) => ({
    cle: r.dataset.tseRayon, montre: !r.hidden, graine: r.dataset.tseGraine || null,
    titre: r.querySelector('.tse-acc-titre > span:first-child')?.textContent,
    sous: r.querySelector('.tse-acc-sous-titre')?.textContent,
    cartes: [...r.querySelectorAll('.tse-acc-carte')].map((c) => c.dataset.tseCle),
    titres: [...r.querySelectorAll('.tse-acc-titre-carte')].map((t) => t.textContent),
  })));
  // Les nôtres seulement : Top Chaînes interroge aussi les catégories, sans les titres (cf. page.html).
  const appels = (p) => p.evaluate(() => window.__calls.filter((c) => c.pourquoi > 0));
  const page = await ouvrirAccueil({ visites });
  await decorEntier(page, async () => { await plateauAccueil(page); await decor(page); });
  await attendre(page, () => {
    const r = window.tse.accueil.rapport();
    return r.rdv.enCours === false && r.pourquoi.rayons.length === 2
      && document.querySelectorAll('.tse-acc-rayon--pourquoi:not([hidden]) .tse-acc-carte').length === 4;
  }, 25_000);
  const v = await lire(page);
  const ordre = await page.evaluate(() => [...document.querySelectorAll('#tse-accueil > .tse-acc-rayon')].map((x) => x.dataset.tseRayon));
  ok('a) « Parce que vous regardez souvent Korbek » — et ce qui le prouve : « au moins 20 visites en 30 jours · Discussions, en français »',
     v[0]?.montre && v[0].titre === 'Parce que vous regardez souvent Korbek'
     && v[0].sous === 'au moins 20 visites en 30 jours · Discussions, en français', JSON.stringify(v[0]));
  ok('…ce qui est en direct dans sa catégorie, dans la langue de Twitch, par spectateurs : ni elle, ni une chaîne suivie, ni celle qui parle anglais',
     JSON.stringify(v[0]?.cartes) === '["falun","gravier"]' && JSON.stringify(v[0]?.titres) === '["On refait le monde","Café et questions"]',
     JSON.stringify(v[0]));
  ok('b) le second rayon : ni une chaîne non suivie (pivert), ni un direct unique (ourse), ni une égalité (nyxaria), ni la même catégorie (loutre) — Velmoria, « 5 visites », celle d\'il y a quarante jours hors du compte, et son Terraria coupé compté une fois',
     v[1]?.montre && v[1].graine === 'velmoria' && v[1].sous === '5 visites en 30 jours · Minecraft, en français'
     && JSON.stringify(v[1].cartes) === '["mousse","ortie"]', JSON.stringify(v[1]));
  ok('…et pas plus de deux rayons : renard, troisième, n\'est pas demandé',
     v.length === 2 && v.filter((x) => x.montre).length === 2, JSON.stringify(v.map((x) => x.graine)));
  ok('…juste après le Top 15, avant « Vos rendez-vous »',
     JSON.stringify(ordre.slice(ordre.indexOf('top'), ordre.indexOf('top') + 4)) === '["top","pourquoi-0","pourquoi-1","rdv"]', JSON.stringify(ordre));
  const c1 = await appels(page);
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await wait(page, 2_000);
  const c2 = await appels(page);
  const rap = await page.evaluate(() => window.tse.accueil.rapport().pourquoi);
  ok('c) une demande par rayon — un TseCategoryTop, dans la langue de Twitch —, et rien de plus en repeignant',
     c1.length === 2 && c2.length === 2 && c1.every((c) => (c.langs || []).includes('FR')) && rap.demandes === 2 && rap.servis === 2,
     JSON.stringify({ avant: c1.map((c) => [c.cats, c.langs]), apres: c2.length, rap }));
  await page.close();

  /* e) LA RÉPONSE DOIT NOMMER LA CATÉGORIE DEMANDÉE (la règle de Top
     Chaînes, 4.24.0.40). Les archives de korbek disent « just chatting » ;
     un serveur qui résout les noms sans la casse rend « Just Chatting » —
     un autre nom, qui ne dit rien de celui demandé : pas de rayon. Et lune,
     deux visites : pas une chaîne que vous regardez souvent. */
  const pe = await ouvrirAccueil({ visites: { korbek: visites.korbek, lune: visites.lune } });
  await decorEntier(pe, async () => {
    await plateauAccueil(pe);
    await decor(pe);
    await pe.evaluate(() => {
      window.__nomsSansCasse = true;
      for (const v of window.__agenda.korbek.videos) if (v.jeu === 'Just Chatting') v.jeu = 'just chatting';
    });
  });
  await attendre(pe, () => { const r = window.tse.accueil.rapport(); return r.rdv.enCours === false && r.pourquoi.refus > 0; }, 20_000);
  await wait(pe, 1_500);
  const e = { rayons: (await lire(pe)).filter((x) => x.montre).map((x) => x.graine),
              rap: await pe.evaluate(() => window.tse.accueil.rapport().pourquoi) };
  ok('e) une réponse qui nomme une autre catégorie ne fait pas de rayon ; ni deux visites',
     e.rayons.length === 0 && e.rap.refus === 1, JSON.stringify(e));
  await pe.close();

  // d) Le réglage décoché : ni rayon, ni demande.
  const pd = await ouvrirAccueil({ visites, options: { accueilPourquoi: false } });
  await decorEntier(pd, async () => { await plateauAccueil(pd); await decor(pd); });
  await attendre(pd, () => { const r = window.tse.accueil.rapport(); return r.heros.montre && r.rdv.enCours === false; }, 20_000);
  await wait(pd, 1_500);
  const d = { pret: await pd.evaluate(() => window.tse.accueil.rapport().heros.montre), rayons: (await lire(pd)).filter((x) => x.montre).length, appels: (await appels(pd)).length };
  ok('d) « Parce que vous regardez souvent… » décoché : ni rayon, ni demande', d.pret && d.rayons === 0 && d.appels === 0, JSON.stringify(d));
  await pd.close();
});

scenario('226. Ranger l\'accueil de Twitch — masquer un rayon de catégorie d\'un clic, huit cartes par rangée, les vignettes « ? » remplies ; rien de retiré', async () => {
  /* LE DÉCOR. Deux rayons de Twitch, à sa manière (cf. page.html) :
       « Chaînes recommandées dans Discussions » — une catégorie : neuf
       cartes ; givre, suivie, n'a pas encore d'image et l'agenda connaît sa
       dernière rediffusion ; gravier, pas suivie, n'en a pas non plus : son
       avatar ; les autres ont la leur ;
       « Chaînes live qui pourraient vous plaire » — pas de catégorie : rien
       à masquer, rien sous quoi le retenir. */
  const ETAGERES = [
    { id: 'e-cat', avant: 'Chaînes recommandées dans ', slug: 'just-chatting', nom: 'Discussions',
      cartes: ['falun', 'givre', 'gravier', 'houx', 'ilot', 'jonc', 'kaki', 'lilas', 'mauve'].map((login) => ({ login, sans: login === 'givre' || login === 'gravier' })) },
    { id: 'e-reco', nom: 'Chaînes live qui pourraient vous plaire', cartes: [{ login: 'mousse' }, { login: 'ortie' }] },
    // Des catégories : des jaquettes, qui gardent la mise en page de Twitch (4.32.0.2).
    { id: 'e-jaq', nom: 'Catégories que nous recommandons', jaquettes: true, cartes: [{ login: 'minecraft' }, { login: 'valorant' }] },
  ];
  const decor = (p) => p.evaluate(() => {
    const now = Date.now(), iso = (t) => new Date(t).toISOString();
    window.__agenda = { givre: { nom: 'Givre', titre: '', videos: [
      { id: '99101', titre: 'La veille', debut: iso(now - 30 * 3600e3), duree: 7200, vues: 10, jeu: 'Just Chatting' },
      { id: '99100', titre: 'Avant', debut: iso(now - 80 * 3600e3), duree: 7200, vues: 10, jeu: 'Just Chatting' }],
      dernier: { id: '1', fin: iso(now - 28 * 3600e3) } } };
    window.__addCard('givre', '', '', false);
  });
  const lire = (p) => p.evaluate(() => {
    const h = document.getElementById('e-cat'), h2 = document.getElementById('e-reco');
    const corps = document.querySelector('[aria-labelledby="e-cat"]');
    const tour = corps.querySelector('.tw-tower');
    const lien = (l) => [...document.querySelectorAll('main a[data-a-target="preview-card-image-link"]')]
      .find((a) => a.getAttribute('href') === '/' + l);
    const vig = (l) => { const a = lien(l); return { sorte: a.getAttribute('data-tse-vignette'), url: a.style.getPropertyValue('--tse-vignette'),
                                                     opacite: getComputedStyle(a.querySelector('img')).opacity }; };
    return {
      ranger: document.documentElement.hasAttribute('data-tse-ranger'),
      masquable: h.getAttribute('data-tse-masquable'), apres: getComputedStyle(h, '::after').content,
      autre: h2.getAttribute('data-tse-masquable'), autreApres: getComputedStyle(h2, '::after').content,
      contenu: getComputedStyle(corps).display, titreVu: h.getClientRects().length > 0,
      grille: getComputedStyle(tour).display, colonnes: getComputedStyle(tour).gridTemplateColumns.split(/\s+/).filter((x) => /px$/.test(x)).length,
      // La grille de nos rayons, à comparer (4.32.0.2) : ses colonnes, la largeur de l'une, ses écarts.
      piste: parseFloat(getComputedStyle(tour).gridTemplateColumns), ecarts: getComputedStyle(tour).gap,
      /* La grille d'un rayon à nous : « À la une » est un ruban depuis la
         4.32.0.4, et les autres rayons ne sont pas tous là — une liste
         témoin, posée dans notre section le temps de la lire. */
      nous: (() => {
        const sec = document.querySelector('#tse-accueil');
        if (!sec) return null;
        const l = document.createElement('div');
        l.className = 'tse-acc-liste';
        for (let i = 0; i < 8; i++) l.append(document.createElement('div'));
        sec.append(l);
        const st = getComputedStyle(l);
        const r = { colonnes: st.gridTemplateColumns.split(/\s+/).filter((x) => /px$/.test(x)).length,
                    piste: parseFloat(st.gridTemplateColumns), ecarts: st.gap };
        l.remove();
        return r;
      })(),
      jaquettes: getComputedStyle(document.querySelector('[aria-labelledby="e-jaq"] .tw-tower')).display,
      // Les nœuds de TWITCH : nos rayons et la bannière, qui vivent dans <main>, ne comptent pas.
      cartes: corps.querySelectorAll('article').length,
      noeuds: [...document.querySelector('main').querySelectorAll('*')].filter((n) => !n.closest('#tse-accueil, #tse-accueil-heros')).length,
      givre: vig('givre'), gravier: vig('gravier'), falun: vig('falun'),
      retenus: JSON.parse(localStorage.getItem('tse:rayonsMasques') || '[]'),
      rapport: window.tse.accueil.rapport().ranger,
    };
  });
  /* LE TITRE POSÉ, D'ABORD (4.33.0.17). Les durées arrivent d'une requête, et
     le premier rayon de ce décor — des liens de 160 × 90 en `inline-block`, le
     nom sur la même ligne — y grandit de 36 pixels ; le rayon visé descend de
     18, et le clic tombait à côté deux fois sur six. Les cartes du vrai Twitch,
     elles, n'en bougent pas d'un pixel : leur lien entoure déjà un bloc. */
  const cliquerApres = async (p) => {
    await attendre(p, () => [...document.querySelectorAll('main .find-me > article > a[data-a-target="preview-card-image-link"]')]
      .filter((l) => l.hasAttribute('data-tse-duree')).length === 4, 15_000);   // les quatre en direct
    const r = await p.evaluate(() => { const b = document.getElementById('e-cat').getBoundingClientRect(); return { x: b.right, y: b.top + b.height / 2 }; });
    await p.mouse.click(r.x + 24, r.y);
  };
  const page = await ouvrirAccueil({ decor: { etageres: ETAGERES } });
  await decorEntier(page, async () => { await plateauAccueil(page); await decor(page); });
  await attendre(page, () => {
    const r = window.tse.accueil.rapport();
    return r.rdv.enCours === false && r.ranger.masquables === 1 && r.ranger.vignettes.rediffusion === 1;
  }, 20_000);
  await page.evaluate(() => document.getElementById('e-cat').scrollIntoView({ block: 'center' }));
  const a = await lire(page);
  ok('a) le rayon d\'une catégorie porte « Masquer », juste à droite de son titre ; celui qui n\'en a pas, rien',
     a.ranger && a.masquable === 'just-chatting' && a.apres === '"Masquer"' && a.autre === null && a.autreApres === 'none',
     JSON.stringify({ masquable: a.masquable, apres: a.apres, autre: a.autre, autreApres: a.autreApres }));
  // Un clic sur le titre lui-même reste à Twitch : rien ne se masque.
  await page.evaluate(() => {
    const s = document.querySelector('#e-cat > span');
    const b = s.getBoundingClientRect();
    s.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: b.left + 4, clientY: b.top + b.height / 2 }));
  });
  await wait(page, 300);
  const a2 = await lire(page);
  ok('…un clic sur le titre lui-même reste à Twitch', a2.contenu !== 'none' && a2.retenus.length === 0, JSON.stringify({ contenu: a2.contenu, retenus: a2.retenus }));

  await cliquerApres(page);
  await wait(page, 300);
  const b = await lire(page);
  ok('b) un clic sur « Masquer » : le contenu s\'en va, le titre reste avec « Réafficher », la catégorie est retenue',
     b.contenu === 'none' && b.titreVu && b.apres === '"Réafficher"' && JSON.stringify(b.retenus) === '["just-chatting"]' && b.rapport.clics === 1,
     JSON.stringify({ contenu: b.contenu, apres: b.apres, retenus: b.retenus, clics: b.rapport.clics }));
  ok('…et rien n\'est retiré de la page de Twitch : les neuf cartes, et chaque nœud, sont toujours là',
     b.cartes === 9 && b.noeuds === a.noeuds, JSON.stringify({ cartes: b.cartes, noeuds: [a.noeuds, b.noeuds] }));

  await page.reload();
  await decorEntier(page, async () => { await plateauAccueil(page); await decor(page); });
  await attendre(page, () => window.tse.accueil.rapport().ranger.masques === 1, 15_000);
  const c = await lire(page);
  ok('c) en revenant : la catégorie est toujours masquée', c.contenu === 'none' && c.apres === '"Réafficher"', JSON.stringify({ contenu: c.contenu, apres: c.apres }));
  await page.evaluate(() => document.getElementById('e-cat').scrollIntoView({ block: 'center' }));
  await cliquerApres(page);
  await wait(page, 300);
  const d = await lire(page);
  ok('d) « Réafficher » : le contenu revient, et plus rien n\'est retenu',
     d.contenu !== 'none' && d.apres === '"Masquer"' && d.retenus.length === 0, JSON.stringify({ contenu: d.contenu, retenus: d.retenus }));

  await attendre(page, () => window.tse.accueil.rapport().ranger.vignettes.rediffusion === 1, 15_000);
  const f = await lire(page);
  /* e) LES RAYONS DE TWITCH À LA TAILLE DES NÔTRES (4.32.0.2, « les listes
     natives sont plus petites ») : la grille de nos rayons — autant de
     colonnes, des cartes de même largeur, les mêmes écarts —, et pas sur
     les jaquettes des catégories. Mutants — huit colonnes (la 4.32.0) ;
     d'autres écarts ; les jaquettes prises dans la grille. */
  const memeGrille = (x) => !!x.nous && x.grille === 'grid' && x.colonnes === x.nous.colonnes && x.colonnes >= 3
    && Math.abs(x.piste - x.nous.piste) <= 1 && x.ecarts === x.nous.ecarts;
  ok('e) à 1600 pixels de large : la grille de nos rayons — autant de cartes par rangée, de la même taille, aux mêmes écarts',
     memeGrille(f), JSON.stringify({ grille: f.grille, colonnes: f.colonnes, piste: f.piste, ecarts: f.ecarts, nous: f.nous }));
  ok('…et les jaquettes des catégories gardent la mise en page de Twitch', f.jaquettes === 'flex', f.jaquettes);
  ok('f) une vignette « ? » : derrière elle, la dernière rediffusion de la chaîne que l\'agenda connaît — elle-même rendue transparente',
     f.givre.sorte === 'rediffusion' && /cf_vods\/99101\//.test(f.givre.url) && f.givre.opacite === '0', JSON.stringify(f.givre));
  ok('…sans rediffusion connue, l\'avatar que la carte porte ; une carte qui a son image, rien',
     f.gravier.sorte === 'avatar' && /jtv_user_pictures\/gravier-/.test(f.gravier.url) && f.falun.sorte === null && f.falun.opacite === '1',
     JSON.stringify({ gravier: f.gravier, falun: f.falun }));
  await page.setViewportSize({ width: 1400, height: 1000 });
  await wait(page, 300);
  const g = await lire(page);
  ok('…et à 1400 pixels, toujours la grille de nos rayons', memeGrille(g),
     JSON.stringify({ grille: g.grille, colonnes: g.colonnes, piste: g.piste, ecarts: g.ecarts, nous: g.nous }));
  await page.close();

  // g) Le réglage décoché : rien de posé, même une catégorie retenue.
  const ph = await ouvrirAccueil({ decor: { etageres: ETAGERES }, options: { accueilRanger: false } });
  await ph.evaluate(() => localStorage.setItem('tse:rayonsMasques', '["just-chatting"]'));
  await plateauAccueil(ph);
  await decor(ph);
  await attendre(ph, () => { const r = window.tse.accueil.rapport(); return r.heros.montre && r.rdv.enCours === false; }, 20_000);
  await wait(ph, 1_000);
  const h = await lire(ph);
  ok('g) « Ranger l\'accueil de Twitch » décoché : ni « Masquer », ni rayon masqué, ni grille, ni vignette',
     !h.ranger && h.masquable === null && h.contenu !== 'none' && h.grille === 'flex' && h.givre.sorte === null,
     JSON.stringify({ ranger: h.ranger, masquable: h.masquable, contenu: h.contenu, grille: h.grille, givre: h.givre }));
  await ph.close();
});

scenario('227. Les chaînes écartées du Top 15 — une liste de pseudos dans les Réglages, toutes langues, la quinzième place prouvée, d\'un onglet à l\'autre', async () => {
  /* « POUR LE "ÉCARTER", RETIRE-LE ; METS-LE DANS LES OPTIONS, ON MET LE
     PSEUDO DU STREAMER. SI PLUSIEURS, IL EST AJOUTÉ À LA LISTE. ET LES PSEUDOS
     DE CETTE LISTE SONT ÉCARTÉS DU TOP 10. » (4.32.0.4) — du Top 15 depuis la 4.33.0.13 — le bouton de la
     4.32.0.3 s'en va, la liste est un réglage, `accueilTopEcartees`. Tavor et
     Brune, quatrième et sixième, en font office. */
  const PLACES = (sans) => TOP_ACCUEIL.filter((l) => !sans.includes(l)).slice(0, 15);
  /* SANS RÉGLAGES POSÉS PAR L'AMORCE : elle les réécrit dans chaque document
     de l'origine — un cadre de twitch.tv chargé plus tard aussi —, et c'est
     un « storage » pour la page : la liste migrée y était effacée par le
     banc lui-même. Les deux réglages du décor se posent donc à la main. */
  const page = await ouvrirAccueil({ visites: { korbek: [1] } });
  /* a) CE QUE LA 4.32.0.3 AVAIT ÉCARTÉ LE RESTE : sa liste par langue passe au
     réglage, une fois, toutes langues réunies — un login mal formé ignoré —,
     et sa clé s'en va. Mutant — la migration oubliée. */
  await page.evaluate(() => localStorage.setItem('tse:ecartees', JSON.stringify({ Français: ['tavor', 'Zéphyr!'], Deutsch: ['Brune'] })));
  await page.reload();
  await page.evaluate(() => { window.tse.options.poser('accueilDebut', false); window.tse.options.poser('accueilUne', false); });
  await plateauAccueil(page);
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15, 10_000);
  const lire = () => page.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--top');
    const r = window.tse.accueil.rapport().top;
    return { places: [...z.querySelectorAll('.tse-acc-place')].map((p) => p.dataset.tseCle),
             liste: window.tse.options().accueilTopEcartees, ancienne: localStorage.getItem('tse:ecartees'),
             boutons: z.querySelectorAll('button:not(.tse-acc-plus)').length, ligne: !!z.querySelector('.tse-acc-ecartees'),
             note: z.querySelector('.tse-acc-note').hidden ? null : z.querySelector('.tse-acc-note').textContent,
             evol: [...z.querySelectorAll('.tse-acc-evol')].filter((e) => !e.hidden).map((e) => e.className.split('--')[1]),
             rapport: { ecartees: r.ecartees, retirees: r.retirees, source: r.source, prouve: r.classement.prouve } };
  });
  const a1 = await lire();
  ok('a) la liste de la 4.32.0.3 passe au réglage, une fois, toutes langues réunies ; un login mal formé ignoré ; l\'ancienne clé s\'en va',
     JSON.stringify(a1.liste) === '["tavor","brune"]' && a1.ancienne === null, JSON.stringify(a1));
  /* b) ÉCARTÉES DU TOP 15, AVANT LES PLACES : quinze places, la seizième et
     la dix-septième montent ; plus de bouton sur les places, plus de ligne
     sous le Top 15. Le rapport compte, sans nommer. Mutants — le filtre posé
     après les places (treize places) ; le bouton gardé. */
  ok('b) écartées du Top 15 : toujours quinze places, les suivantes montent ; ni bouton sur les places, ni ligne dessous ; le rapport compte sans nommer',
     JSON.stringify(a1.places) === JSON.stringify(PLACES(['tavor', 'brune'])) && a1.boutons === 0 && !a1.ligne
     && a1.rapport.ecartees === 2 && a1.rapport.retirees === 2 && !JSON.stringify(a1.rapport).includes('tavor'),
     JSON.stringify(a1));
  /* c) LA QUINZIÈME PLACE EST PROUVÉE comme les autres : le classement en
     demande deux de plus, et sa preuve les couvre — le Top 15 ne se dit pas
     partiel. En toutes langues aussi : la liste n'a pas de langue. Mutants —
     le classement qui n'en demande que quinze (« partiel ») ; la liste
     tenue pour la seule langue de Twitch. */
  ok('c) la quinzième place prouvée : la preuve couvre dix-sept chaînes au moins, et le Top 15 ne se dit pas partiel',
     a1.rapport.prouve >= 17 && a1.note === null && a1.rapport.source === 'accueil', JSON.stringify(a1.rapport));
  await page.evaluate((t) => {
    window.__cats = [{ name: 'Just Chatting', viewers: 900000, streams: t.map((l, i) => ({ login: l, viewers: Math.max(40000 - i * 3000, 2600 - i * 100) })) }];
    window.tse.options.poser('accueilTopLangue', 'toutes');
  }, TOP_ACCUEIL);
  await attendre(page, () => window.tse.accueil.rapport().top.langue === 'toutes'
    && document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15
    && window.tse.accueil.rapport().top.classement.prouve >= 17
    && document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-note').hidden, 12_000);
  const c1 = await lire();
  ok('…en toutes langues aussi : la liste n\'a pas de langue, et la preuve suit',
     JSON.stringify(c1.places) === JSON.stringify(PLACES(['tavor', 'brune'])) && c1.note === null, JSON.stringify(c1));
  /* d) UNE CHAÎNE DE PLUS, ET LA PREUVE SE REFAIT AUSSITÔT — sans attendre
     la marche suivante (deux minutes et demie en vrai) : la dix-huitième
     chaîne n'était pas prouvée. Mutant — la marche attendue (la preuve reste
     à dix-sept jusqu'à la marche suivante). D'abord, l'évolution a de quoi se
     dire (1,5 s au banc) : tout est stable.
     « Sans attendre » se MESURE : le banc mène la marche complète toutes les
     3 s (GLOBAL_FULL_WALK_MS, tests/outils/build.mjs), assez vite pour qu'une
     attente de quelques secondes ne distingue rien. La liste est donc posée
     juste après une marche (`walkAge`), et la preuve doit couvrir dix-huit
     chaînes AVANT que la suivante soit due : âge de la marche au moment de
     poser + délai < 3 s. Le mutant ne peut relancer qu'à 3 s révolues. */
  await wait(page, 2500);
  const d0 = await lire();
  await attendre(page, () => {
    const c = window.tse.accueil.rapport().top.classement;
    return c.walkAge !== null && c.walkAge < 400 && c.prouve >= 17;
  }, 8_000);
  const dT = await page.evaluate(async () => {
    const age0 = window.tse.accueil.rapport().top.classement.walkAge;
    const t0 = performance.now();
    window.tse.options.poser('accueilTopEcartees', ['tavor', 'brune', 'aldric']);
    while (window.tse.accueil.rapport().top.classement.prouve < 18 && performance.now() - t0 < 8000) {
      await new Promise((r) => setTimeout(r, 20));
    }
    return { age0, delai: Math.round(performance.now() - t0) };
  });
  await attendre(page, () => window.tse.accueil.rapport().top.classement.prouve >= 18
    && !document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="aldric"]')
    && document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-note').hidden, 8_000);
  const d1 = await lire();
  ok('d) une chaîne de plus : elle quitte le Top 15 aussitôt, et la preuve se refait sans attendre la marche suivante',
     JSON.stringify(d1.places) === JSON.stringify(PLACES(['tavor', 'brune', 'aldric'])) && d1.rapport.prouve >= 18 && d1.note === null
     && dT.age0 + dT.delai < 3000,
     JSON.stringify({ ...d1, temps: dT }));
  /* …ET PERSONNE N'A « GAGNÉ UNE PLACE » : celles d'en dessous sont montées
     parce qu'une chaîne est sortie, pas parce qu'elles ont pris des
     spectateurs. Les instantanés de l'évolution portent la liste : changée,
     elle repart d'une référence neuve. Mutant — la liste hors de la clé
     (« ▲ 1 » sous Aldric pendant trente minutes). */
  await wait(page, 3000);
  const d2 = await lire();
  ok('…et personne n\'a « gagné une place » : l\'évolution repart d\'une référence prise avec la même liste',
     d0.evol.length > 0 && d0.evol.every((x) => x === 'stable') && d2.evol.length > 0 && d2.evol.every((x) => x === 'stable'),
     JSON.stringify({ avant: d0.evol, apres: d2.evol }));
  await page.evaluate(() => window.tse.options.poser('accueilTopLangue', 'interface'));
  await attendre(page, () => window.tse.accueil.rapport().top.langue !== 'toutes'
    && document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15, 8_000);
  /* e) TOP CHAÎNES, DANS LA BARRE, N'EN SAIT RIEN : la liste vaut pour le Top
     15 de l'accueil. Et l'accueil qui lit le classement de la barre — même
     langue, trente places — en écarte toujours les siennes. Mutants — la
     barre filtrée elle aussi ; l'accueil qui lit la barre sans sa liste. */
  await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length > 0, 10_000);
  await attendre(page, () => [...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].some((o) => o.dataset.value === 'Français'), 10_000);
  await page.evaluate(() => ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })([...document.querySelectorAll('#tse-lang-dd .tse-dd-opt')].find((x) => x.dataset.value === 'Français')));
  await attendre(page, () => window.tse.accueil.rapport().top.source === 'barre'
    && [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].some((x) => x.dataset.tseLogin === 'tavor'), 10_000);
  await wait(page, 600);
  const barre = await page.evaluate(() => [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')].map((x) => x.dataset.tseLogin));
  const e1 = await lire();
  ok('e) Top Chaînes, dans la barre, garde tout ; l\'accueil qui lit son classement en écarte toujours les siennes',
     ['tavor', 'brune', 'aldric'].every((l) => barre.includes(l)) && e1.rapport.source === 'barre'
     && JSON.stringify(e1.places) === JSON.stringify(PLACES(['tavor', 'brune', 'aldric'])), JSON.stringify({ barre, e1 }));
  /* f) UN AUTRE ONGLET : la liste changée ailleurs, celui-ci suit ; et vidée
     ailleurs — le réglage revenu à son défaut quitte le stockage —, celui-ci
     suit encore. C'était un défaut de tous les réglages, vu à l'audit : un
     réglage remis à son défaut dans un onglet restait changé dans l'autre.
     Mutant — la relecture sans les défauts. */
  await page.evaluate(() => {
    localStorage.setItem('tse:options', JSON.stringify({ accueilDebut: false, accueilUne: false, accueilTopEcartees: ['zephyr'] }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:options' }));
  });
  await attendre(page, () => !document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="zephyr"]')
    && !!document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="tavor"]'), 4000);
  const f1 = await lire();
  await page.evaluate(() => {
    localStorage.setItem('tse:options', JSON.stringify({ accueilDebut: false, accueilUne: false }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:options' }));
  });
  await attendre(page, () => !!document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="zephyr"]'), 4000);
  const f2 = await lire();
  /* …ET LE STOCKAGE VIDÉ D'UN COUP (`clear`, une clé nulle) : les réglages
     reviennent tous à leur défaut. Mutant — la clé nulle ignorée. */
  await page.evaluate(() => {
    localStorage.setItem('tse:options', JSON.stringify({ accueilDebut: false, accueilUne: false, accueilTopEcartees: ['zephyr'] }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:options' }));
  });
  await attendre(page, () => !document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="zephyr"]'), 4000);
  await page.evaluate(() => {
    localStorage.removeItem('tse:options');
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  });
  await attendre(page, () => !!document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="zephyr"]'), 4000);
  const f3 = await lire();
  ok('f) changée dans un autre onglet, celui-ci suit ; vidée dans l\'autre — revenue à son défaut —, il suit encore ; et le stockage vidé d\'un coup aussi',
     JSON.stringify(f1.liste) === '["zephyr"]' && JSON.stringify(f2.liste) === '[]' && f2.places[0] === 'zephyr'
     && JSON.stringify(f3.liste) === '[]' && f3.places[0] === 'zephyr',
     JSON.stringify({ f1: f1.liste, f2: f2.liste, f3: f3.liste, places: f3.places }));
  await page.evaluate(() => { window.tse.options.poser('accueilDebut', false); window.tse.options.poser('accueilUne', false); });
  /* g) CE QUI ENTRE EST REVU (`propre`) : la casse repliée, les espaces ôtés,
     un doublon compté une fois, ce qui n'a pas la forme d'un login ignoré ;
     quinze au plus — quinze places de plus que la réponse du tag n'en porte
     pas (vingt avant la 4.33.0.13, pour un Top 10).
     Mutants — la casse gardée ; le doublon gardé ; la borne ignorée. */
  const g1 = await page.evaluate(() => {
    window.tse.options.poser('accueilTopEcartees', ['  Zephyr ', 'zephyr', 'Zéphyr', 'mal formé', 42, 'x'.repeat(26), 'aldric']);
    const a = window.tse.options().accueilTopEcartees;
    window.tse.options.poser('accueilTopEcartees', Array.from({ length: 25 }, (_, i) => 'plein' + i));
    const b = window.tse.options().accueilTopEcartees;
    window.tse.options.poser('accueilTopEcartees', []);
    return { a, b: b.length, dernier: b[b.length - 1] };
  });
  ok('g) ce qui entre est revu : casse repliée, espaces ôtés, doublon compté une fois, forme d\'un login exigée ; quinze au plus, les premiers',
     JSON.stringify(g1.a) === '["zephyr","aldric"]' && g1.b === 15 && g1.dernier === 'plein14', JSON.stringify(g1));
  await page.close();
});

scenario('228. Le relief au survol — celui des cartes de Twitch : l\'image monte en haut à droite, la couleur de la chaîne à gauche et dessous', async () => {
  /* RELEVÉ SUR LA VRAIE PAGE (diag/body-twitch.html) : la vignette d'une carte
     de Twitch vit dans un `tw-hover-accent-effect`, avec quatre pièces —
     ScCornerTop, ScCornerBottom, ScEdgeLeft, ScEdgeBottom — et sa couleur
     change d'une chaîne à l'autre. Ici, une pièce dessine les quatre. Tessaly
     a sa couleur, 00C8AF ; les autres n'en ont pas : le violet de Twitch. */
  const page = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(page);
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="tessaly"] .tse-acc-relief')?.dataset.tseCouleur === 'chaine', 8000);
  const etat = (l) => page.evaluate((x) => {
    const r = document.querySelector(`#tse-accueil .tse-acc-rayon--une [data-tse-cle="${x}"] .tse-acc-relief`);
    const v = r.querySelector('.tse-acc-vignette'), a = r.querySelector('.tse-acc-accent');
    const rr = r.getBoundingClientRect(), ra = a.getBoundingClientRect();
    return { couleur: r.dataset.tseCouleur, fond: getComputedStyle(a).backgroundColor, transform: getComputedStyle(v).transform,
             zoom: getComputedStyle(v.querySelector('.tse-acc-img')).transform, rayon: getComputedStyle(v).borderTopLeftRadius,
             clip: getComputedStyle(a).clipPath, deborde: { haut: Math.round(rr.top - ra.top), droite: Math.round(ra.right - rr.right) },
             boite: { x: Math.round(rr.left), y: Math.round(rr.top), l: Math.round(rr.width), h: Math.round(rr.height) } };
  }, l);
  /* LE RELIEF POSÉ, et non « 400 ms plus tard » (4.33.0.31) : sous une machine
     chargée, Firefox en était encore à 1,3 pixel sur six. On attend que la
     vignette soit partie, et que plus rien ne bouge. */
  const pose = (l) => attendre(page, (x) => {
    const r = document.querySelector(`#tse-accueil .tse-acc-rayon--une [data-tse-cle="${x}"] .tse-acc-relief`);
    return getComputedStyle(r.querySelector('.tse-acc-vignette')).transform !== 'none' && r.getAnimations({ subtree: true }).length === 0;
  }, 5_000, l);
  /* a) AU REPOS : rien. La vignette à sa place, le relief replié sans
     surface et dans la carte — sans quoi la dernière colonne dépasse de la
     grille —, les angles droits de Twitch. Mutants — le relief déplié au
     repos ; débordant au repos ; l'arrondi gardé. */
  const r0 = await etat('tessaly');
  ok('a) au repos : la vignette à sa place, le relief replié et tenu dans la carte, les angles droits de Twitch',
     r0.transform === 'none' && r0.deborde.haut === 0 && r0.deborde.droite === 0 && r0.rayon === '0px'
     && /^polygon\(0px 0px, 0px 0px, 0px 100%, 100% 100%, 100% 100%, 0px 100%\)$/.test(r0.clip), JSON.stringify(r0));
  /* b) AU SURVOL : la vignette monte de six pixels vers la droite, le relief
     se déplie de six pixels en haut et à droite, dans la couleur de la
     chaîne ; l'image ne zoome plus. Mutants — le sens du décalage ; la
     couleur de la chaîne ignorée ; le zoom gardé. */
  await page.hover('#tse-accueil .tse-acc-rayon--une [data-tse-cle="tessaly"] .tse-acc-vignette');
  await pose('tessaly');
  const r1 = await etat('tessaly');
  ok('b) au survol : l\'image monte de six pixels vers la droite, le relief se déplie, dans la couleur de la chaîne, sans zoom',
     r1.transform === 'matrix(1, 0, 0, 1, 6, -6)' && r1.deborde.haut === 6 && r1.deborde.droite === 6 && r1.zoom === 'none'
     && r1.fond === 'rgb(0, 200, 175)' && r1.couleur === 'chaine'
     && /^polygon\(0px 6px, 6px 0px, 6px calc\(100% - 6px\), 100% calc\(100% - 6px\), calc\(100% - 6px\) 100%, 0px 100%\)$/.test(r1.clip),
     JSON.stringify(r1));
  /* c) CE QUI SE VOIT, AU PIXEL : le flanc gauche, sous la vignette montée,
     est de la couleur de la chaîne ; au-dessus de la carte au repos, la
     vignette elle-même. Mutant — le relief sous la vignette, caché par elle. */
  const pixel = async (x, y) => {
    const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
    return page.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }, png.toString('base64'));
  };
  const flanc = await pixel(r1.boite.x + 2, r1.boite.y + Math.round(r1.boite.h / 2));
  const dessous = await pixel(r1.boite.x + Math.round(r1.boite.l / 2), r1.boite.y + r1.boite.h - 2);
  ok('c) au pixel : le flanc gauche et le dessous, de la couleur de la chaîne',
     [flanc, dessous].every((p) => Math.abs(p[0] - 0) <= 2 && Math.abs(p[1] - 200) <= 2 && Math.abs(p[2] - 175) <= 2),
     JSON.stringify({ flanc, dessous }));
  /* d) SANS COULEUR CONNUE, LE VIOLET DE TWITCH ; et au clavier comme à la
     souris. Mutant — sans couleur, rien. */
  await page.mouse.move(5, 5);
  await page.focus('#tse-accueil .tse-acc-rayon--une [data-tse-cle="marbek"] .tse-acc-vignette');
  await pose('marbek');
  const d1 = await etat('marbek');
  ok('d) sans couleur de chaîne, le violet de Twitch ; et le relief au clavier aussi',
     d1.couleur === 'defaut' && d1.fond === 'rgb(145, 71, 255)' && d1.transform === 'matrix(1, 0, 0, 1, 6, -6)', JSON.stringify(d1));
  /* e) LA COULEUR VIENT DE TSECHANNELS — primaryColorHex, que la requête
     demande désormais —, et le rapport dit combien de nos cartes la portent.
     Mutants — le champ oublié dans la requête ; une couleur mal formée prise
     telle quelle. */
  const e1 = await page.evaluate(() => ({ rapport: window.tse.accueil.rapport().relief }));
  ok('e) la couleur demandée à TseChannels, et le rapport compte les cartes à la couleur de leur chaîne, et celles au violet de Twitch',
     e1.rapport && e1.rapport.chaine >= 1 && e1.rapport.defaut >= 4, JSON.stringify(e1.rapport));
  await page.evaluate(() => { window.__fx.tessaly = { ...window.__fx.tessaly, couleur: 'url(x)' }; });
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="tessaly"] .tse-acc-relief')?.dataset.tseCouleur === 'defaut', 6000);
  ok('…une couleur mal formée n\'est pas prise : le violet de Twitch', (await etat('tessaly')).fond === 'rgb(145, 71, 255)');
  await page.close();
});

/* ═════════ LE BANC SE COMPTE, ET LES README DOIVENT LE DIRE JUSTE ═════════
   Les deux README annoncent la taille de ce banc. Ils ne peuvent pas la
   connaître : ils la recopient. Résultat, avant cette ligne, un même fichier
   se contredisait à deux pages d'intervalle — « 561 assertions, 66 scénarios »
   d'un côté, « 64 scénarios, 544 assertions » de l'autre, alors qu'il y en
   avait 579 et 67. Personne ne l'avait vu : rien ne reliait la phrase au banc.

   C'est ici que le lien se fait, parce que c'est ici que le nombre existe.
   Contrairement aux tailles de paquet, il n'y a AUCUNE tolérance : un banc a
   un nombre d'assertions exact, et ajouter une assertion sans toucher aux deux
   README est une omission, pas une dérive. Le message d'échec donne le chiffre
   à écrire, ce qui rend la corvée d'une dizaine de secondes.

   L'assertion se compte ELLE-MÊME : au moment où elle s'évalue elle n'est pas
   encore dans le total, d'où le +1. Sans lui, le banc annoncerait éternellement
   une assertion de moins qu'il n'en a. */
scenario('229. « À la une » en ruban — la carte du centre droite, ses voisines qui pivotent des deux côtés, un ruban qui boucle, un clic qui centre', async () => {
  /* « QUE "À LA UNE" SOIT EN RUBAN 3D » (4.32.0.4) — la piste B de la
     maquette. Les cinq directs du carrousel sur une ligne qui défile,
     aimantée au centre ; le mouvement suit le défilement (animation-timeline),
     et ce qui pivote, ce sont la vignette et la légende de chaque carte — la
     carte elle-même reste droite, pour que l'aimant la centre au pixel.
     CIRCULAIRE (4.33.0.1) : « le ruban semble décalé, quand j'arrive sur la
     page » — sa dernière carte au centre, rien à droite, relevé sur une
     capture. Le ruban boucle désormais, comme le carrousel dont il vient :
     la carte du centre a toujours ses voisines des deux côtés. */
  const page = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false } });
  await plateauAccueil(page);
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="tessaly"] .tse-acc-relief')?.dataset.tseCouleur === 'chaine', 8000);
  await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--une').scrollIntoView({ block: 'start' }));
  await wait(page, 400);
  const lire = () => page.evaluate(() => {
    const l = document.querySelector('#tse-accueil .tse-acc-ruban');
    const mat = (el) => { const m = new DOMMatrix(getComputedStyle(el).transform); return { m11: m.m11, m13: m.m13, m41: m.m41 }; };
    const cartes = [...l.children].map((c) => {
      const [relief, infos] = c.children;
      const reflet = getComputedStyle(relief, '::after');
      return { cle: c.dataset.tseCle, ecart: Math.round(c.offsetLeft + c.offsetWidth / 2 - (l.scrollLeft + l.clientWidth / 2)),
               z: Number(getComputedStyle(c).zIndex) || 0, filtre: getComputedStyle(c).filter, vig: mat(relief), leg: mat(infos),
               legOp: Number(getComputedStyle(infos).opacity), legFond: getComputedStyle(infos).backgroundColor,
               reflet: { contenu: reflet.content, image: reflet.backgroundImage, op: reflet.opacity } };
    });
    const centre = cartes.reduce((m, c) => (Math.abs(c.ecart) < Math.abs(m.ecart) ? c : m));
    const vc = l.querySelector(`[data-tse-cle="${centre.cle}"] .tse-acc-vignette`).getBoundingClientRect();
    const fl = document.querySelector('#tse-accueil .tse-acc-ruban-fleche--suiv').getBoundingClientRect();
    const une = window.tse.accueil.rapport().une;
    return { sl: Math.round(l.scrollLeft), cartes, centre: centre.cle, ordre: cartes.map((c) => c.cle).join(','),
             ecarts: cartes.map((c) => c.ecart), tete: une.tete, tours: une.tours, aimant: getComputedStyle(l).scrollSnapType,
             prec: document.querySelector('#tse-accueil .tse-acc-ruban-fleche--prec').disabled,
             suiv: document.querySelector('#tse-accueil .tse-acc-ruban-fleche--suiv').disabled,
             alignement: Math.round(fl.top + fl.height / 2 - (vc.top + vc.height / 2)),
             centrages: une.centrages, chemin: location.pathname };
  });
  const droite = (m) => Math.abs(m.m11 - 1) < 1e-3 && Math.abs(m.m13) < 1e-3 && Math.abs(m.m41) < 0.5;
  /* ENTOURÉE : la carte du centre est au milieu de la ligne — deux voisines
     à gauche, deux à droite —, au pixel, et les autres à pas égaux. */
  const entouree = (r, cle) => {
    const m = r.cartes.findIndex((c) => c.cle === cle);
    const pas = r.cartes[m + 1] ? r.cartes[m + 1].ecart : 0;
    return m === 2 && r.centre === cle && pas > 200 && r.cartes.every((c, i) => Math.abs(c.ecart - (i - m) * pas) <= 1);
  };
  const r0 = await lire();
  const [g2, g1, c0, d1, d2] = r0.cartes;
  /* a) À L'ARRIVÉE : la première carte du carrousel — sa place « center »
     — au centre, entourée de ses voisines dans l'ordre même du carrousel :
     left-2, left-1, center, right-1, right-2. Droite et pleine, sa légende
     lisible ; ses voisines pivotées vers elle, de part et d'autre,
     assombries, sans légende ; l'ordre des plans décroît avec la distance,
     des deux côtés. Mutants — le ruban qui ne tourne pas (la première carte
     au bout gauche, rien à sa gauche) ; la tête qui n'est pas posée ; le
     ruban droit, sans lignes de temps ; les légendes partout ; les plans
     dans l'ordre du DOM. */
  ok('a) à l\'arrivée : la première carte du carrousel au centre, entourée, dans l\'ordre de ses places (left-2, left-1, center, right-1, right-2)',
     r0.ordre === 'solvane,orvik,tessaly,marbek,ilyan' && entouree(r0, 'tessaly') && r0.tete === 'tessaly',
     JSON.stringify({ ordre: r0.ordre, ecarts: r0.ecarts, tete: r0.tete }));
  ok('…droite, sa légende lisible ; ses voisines pivotées vers elle des deux côtés, assombries, sans légende ; les plans selon la distance',
     droite(c0.vig) && droite(c0.leg) && c0.legOp > 0.99 && /^(none|brightness\((1|0\.99\d*)\))$/.test(c0.filtre)
     && g1.vig.m13 * d1.vig.m13 < 0 && Math.abs(g1.vig.m13) > 0.1 && Math.abs(d1.vig.m13) > 0.1
     && /brightness\(0\.\d+\)/.test(g1.filtre) && /brightness\(0\.\d+\)/.test(d1.filtre) && g1.legOp < 0.05 && d1.legOp < 0.05
     && c0.z > g1.z && c0.z > d1.z && g1.z > g2.z && d1.z > d2.z,
     JSON.stringify({ c0, g1: { vig: g1.vig, filtre: g1.filtre, legOp: g1.legOp, z: g1.z }, d1: { vig: d1.vig, z: d1.z }, z2: [g2.z, d2.z] }));
  ok('…les deux flèches allumées — le ruban boucle —, à mi-hauteur de la vignette',
     !r0.prec && !r0.suiv && Math.abs(r0.alignement) <= 2, JSON.stringify({ prec: r0.prec, suiv: r0.suiv, alignement: r0.alignement }));
  /* a') LE CARROUSEL DE TWITCH QUI TOURNE — la cause du décalage : ses
     places changent, l'ordre lu aussi, et l'aimant du navigateur suivait la
     carte qu'il tenait jusqu'au bout de la ligne (reproduit : la dernière au
     centre, 1200 pixels de défilement). Le cycle, lui, est le même : rien ne
     bouge. Mutants — la tête reprise à chaque peinture (le ruban suit le
     carrousel) ; la tête ni posée ni tournée (l'aimant décide). */
  for (const ordre of [['orvik', 'tessaly', 'marbek', 'ilyan', 'solvane'], ['tessaly', 'marbek', 'ilyan', 'solvane', 'orvik']]) {
    await page.evaluate((o) => { window.__accueil.carrouselChaines = o; window.__accueilRecarrousel(); }, ordre);
    await wait(page, 2000);
  }
  const rTourne = await lire();
  ok('a\') le carrousel de Twitch qui tourne, deux fois : la même carte au centre, entourée, rien n\'a bougé',
     rTourne.ordre === r0.ordre && entouree(rTourne, 'tessaly') && rTourne.sl === r0.sl && rTourne.tours === 0,
     JSON.stringify({ ordre: rTourne.ordre, ecarts: rTourne.ecarts, sl: [r0.sl, rTourne.sl], tours: rTourne.tours }));
  /* b) « SUIVANT » : LE TOUR, PUIS LE DÉFILEMENT. Au clic, rien ne bouge à
     l'écran — la carte du bout gauche passe au bout droit, au-delà de ce
     qu'on voit, et y entre en fondu ; puis la suivante vient au centre, au
     pixel — l'aimant mesure la carte, qui ne pivote pas —, entourée.
     Mutants — le tour sans compensation (tout saute d'une carte) ; pas de
     tour (rien à droite de la nouvelle) ; pas de fondu ; la carte entière
     qui pivote (l'aimant s'arrêtait à 274 pixels au lieu de 300). */
  const auClic = await page.evaluate(() => {
    const l = document.querySelector('#tse-accueil .tse-acc-ruban');
    const p = () => Object.fromEntries([...l.children].map((c) => [c.dataset.tseCle, Math.round((c.getBoundingClientRect().left - l.getBoundingClientRect().left) * 10) / 10]));
    const avant = p();
    document.querySelector('#tse-accueil .tse-acc-ruban-fleche--suiv').click();
    const apres = p();
    const passee = l.lastElementChild;
    return { avant, apres, passee: passee.dataset.tseCle, fondu: passee.classList.contains('tse-acc-carte--arrivee')
             && passee.getAnimations().some((a) => a.animationName === 'tse-acc-ruban-arrivee'), ordre: [...l.children].map((c) => c.dataset.tseCle).join(',') };
  });
  const immobiles = Object.keys(auClic.avant).filter((k) => k !== auClic.passee).every((k) => Math.abs(auClic.avant[k] - auClic.apres[k]) < 0.6);
  ok('b) « Suivant » : au clic, rien ne bouge à l\'écran ; la carte du bout gauche passe au bout droit, en fondu',
     immobiles && auClic.passee === 'solvane' && auClic.apres.solvane > auClic.avant.ilyan && auClic.fondu
     && auClic.ordre === 'orvik,tessaly,marbek,ilyan,solvane', JSON.stringify(auClic));
  await wait(page, 1200);
  const r1 = await lire();
  /* …ET L'AIMANT REVENU : il se tait le temps du chemin (cf. d'')), et
     revient à son terme. Mutant — l'aimant jamais rendu (la peinture
     suivante recentre la tête : seul l'aimant lui-même le dit). */
  ok('…puis la suivante au centre, au pixel, droite, entourée ; l\'aimant revenu',
     entouree(r1, 'marbek') && droite(r1.cartes[2].vig) && r1.tete === 'marbek' && r1.ordre === 'orvik,tessaly,marbek,ilyan,solvane'
     && r1.aimant === 'x mandatory', JSON.stringify({ ordre: r1.ordre, ecarts: r1.ecarts, vig: r1.cartes[2].vig, tete: r1.tete, aimant: r1.aimant }));
  /* c) UN CLIC SUR UNE CARTE DE CÔTÉ l'amène au centre, entourée, sans
     ouvrir sa chaîne ; sur celle du centre, le lien suit son cours ; avec
     Ctrl, une carte de côté s'ouvre comme un lien. Mutants — le clic de côté
     qui ouvre la chaîne ; le clic du centre retenu. */
  await page.evaluate(() => {
    window.__clics = [];
    window.addEventListener('click', (e) => { window.__clics.push({ prevenu: e.defaultPrevented, ctrl: e.ctrlKey }); e.preventDefault(); });
  });
  const cle3 = r1.cartes[4].cle;
  await page.click(`#tse-accueil .tse-acc-ruban [data-tse-cle="${cle3}"] .tse-acc-vignette`, { force: true });
  await wait(page, 1500);
  const r2 = await lire();
  const clics2 = await page.evaluate(() => window.__clics.slice());
  ok('c) un clic sur une carte de côté, à deux places : au centre, entourée, sans ouvrir sa chaîne ; le rapport le compte',
     entouree(r2, cle3) && r2.chemin === '/' && clics2.length === 0 && r2.centrages === 1,
     JSON.stringify({ centre: r2.centre, ordre: r2.ordre, ecarts: r2.ecarts, chemin: r2.chemin, clics2, centrages: r2.centrages }));
  await page.click(`#tse-accueil .tse-acc-ruban [data-tse-cle="${cle3}"] .tse-acc-nom`);
  const cle2 = r2.cartes[1].cle;
  await page.click(`#tse-accueil .tse-acc-ruban [data-tse-cle="${cle2}"] .tse-acc-vignette`, { force: true, modifiers: ['Control'] });
  await wait(page, 600);
  const r3 = await lire();
  const clics3 = await page.evaluate(() => window.__clics.slice());
  ok('…sur celle du centre, le lien suit son cours ; avec Ctrl, une carte de côté s\'ouvre comme un lien, sans rien centrer',
     clics3.length === 2 && clics3[0].prevenu === false && !clics3[0].ctrl && clics3[1].prevenu === false && clics3[1].ctrl
     && r3.centre === cle3 && r3.centrages === 1, JSON.stringify({ clics3, centre: r3.centre }));
  /* d) LE RUBAN BOUCLE : cinq fois « Suivant », on revient à la même carte,
     entourée à chaque pas ; « Précédent » repart dans l'autre sens. Mutant
     — les flèches éteintes au bout. */
  const pas = [];
  for (let i = 0; i < 5; i++) {
    await page.click('#tse-accueil .tse-acc-ruban-fleche--suiv');
    await wait(page, 1000);
    const r = await lire();
    pas.push({ centre: r.centre, entouree: entouree(r, r.centre), suiv: r.suiv });
  }
  await page.click('#tse-accueil .tse-acc-ruban-fleche--prec');
  await wait(page, 1200);
  const r4 = await lire();
  const cycle = 'tessaly,marbek,ilyan,solvane,orvik';
  const suivante = (k) => cycle.split(',')[(cycle.split(',').indexOf(k) + 1) % 5];
  ok('d) le ruban boucle : cinq fois « Suivant » ramènent la même carte, entourée à chaque pas ; « Précédent » repart dans l\'autre sens',
     pas[4].centre === cle3 && pas.every((x, i) => x.entouree && !x.suiv && x.centre === suivante(i ? pas[i - 1].centre : cle3))
     && suivante(r4.centre) === cle3 && entouree(r4, r4.centre) && !r4.prec,
     JSON.stringify({ pas, retour: r4.centre }));
  /* d') À LA MAIN : un défilement d'un peu moins de deux cartes, qui
     s'arrête entre deux — l'aimant le mène à la plus proche, revenu après les
     chemins menés par nous ; à sa fin, la carte du centre devient la tête,
     et le ruban tourne pour l'entourer. Mutants — la fin d'un défilement
     ignorée ; l'aimant jamais rendu. */
  const departMain = r4.centre;
  // On part d'un ruban posé, et on attend l'arrivée : la fin du défilement, puis le temps du tour.
  await attendre(page, () => !document.querySelector('#tse-accueil .tse-acc-ruban').classList.contains('tse-acc-ruban--mene'), 5_000);
  await page.evaluate(() => new Promise((fini) => {
    const l = document.querySelector('#tse-accueil .tse-acc-ruban');
    l.addEventListener('scrollend', fini, { once: true });
    setTimeout(fini, 6_000);
    l.scrollBy({ left: 520, behavior: 'smooth' });
  }));
  await wait(page, 600);
  const r5 = await lire();
  ok('d\') un défilement à la main qui s\'arrête entre deux cartes : l\'aimant le mène à la plus proche, qui devient la tête, entourée',
     r5.centre === suivante(suivante(departMain)) && entouree(r5, r5.centre) && r5.tete === r5.centre,
     JSON.stringify({ depart: departMain, centre: r5.centre, ordre: r5.ordre, ecarts: r5.ecarts, tete: r5.tete }));
  /* UNE PEINTURE AU DÉPART DU GESTE (4.33.0.17). La position change avant que
     `scroll` ne le dise ; une peinture tombée entre les deux ramenait le ruban
     à sa tête, et le geste était perdu — trouvé au banc, sous charge, une fois
     sur quatre. Ici les deux se suivent dans la même tâche : le départ, puis
     une peinture (le retour sur l'onglet en fait une, sur-le-champ). Mutant —
     le départ non reconnu. */
  const auDepart = await page.evaluate(() => new Promise((fini) => {
    const l = document.querySelector('#tse-accueil .tse-acc-ruban'), avant = l.scrollLeft;
    const peintures = window.tse.accueil.rapport().peintures;
    l.addEventListener('scrollend', () => fini(x), { once: true });
    l.scrollBy({ left: 300, behavior: 'instant' });
    const parti = l.scrollLeft;
    document.dispatchEvent(new Event('visibilitychange'));
    const x = { parti: Math.round(parti - avant), garde: Math.round(l.scrollLeft - avant), peintures: window.tse.accueil.rapport().peintures - peintures };
    setTimeout(() => fini({ ...x, sansFin: true }), 5_000);
  }));
  await wait(page, 600);
  const r5b = await lire();
  ok('…et une peinture tombée au départ d\'un défilement ne l\'annule pas : le ruban garde sa place, et la carte suivante devient la tête',
     auDepart.peintures === 1 && auDepart.parti > 200 && auDepart.garde === auDepart.parti && !auDepart.sansFin
     && r5b.centre === suivante(r5.centre) && entouree(r5b, r5b.centre) && r5b.tete === r5b.centre,
     JSON.stringify({ auDepart, depart: r5.centre, centre: r5b.centre, tete: r5b.tete, ecarts: r5b.ecarts }));
  /* d'') DEUX CLICS RAPPROCHÉS : le second tombe en plein défilement, quand
     l'aimant du navigateur ne tient plus aucune carte — c'est alors notre
     compensation, et elle seule, qui garde l'image : sans elle, tout
     sautait d'une carte, 300 pixels (mesuré). Et l'aimant du ruban se tait
     le temps du chemin : il recollait la position compensée à la carte la
     plus proche, jusqu'à 137 pixels relevés sous charge. Aucun saut, et le
     ruban s'arrête deux cartes plus loin, entouré. Mutants — le tour sans
     compensation (ruban arrêté, l'aimant compense à sa place : seul ce cas
     le voit) ; l'aimant gardé pendant le chemin. */
  /* À trois écarts — le second clic tôt, au milieu, tard dans le chemin —,
     le plus grand saut est retenu, et chaque fois le ruban doit finir deux
     cartes plus loin. */
  const sauts = [];
  let departDouble = r5b.centre, rDouble = null, finsJustes = true;
  for (const ecart of [60, 160, 260]) {
    sauts.push(await page.evaluate(async (ms) => {
      const l = document.querySelector('#tse-accueil .tse-acc-ruban');
      const p = () => Object.fromEntries([...l.children].map((c) => [c.dataset.tseCle, c.getBoundingClientRect().left]));
      const b = document.querySelector('#tse-accueil .tse-acc-ruban-fleche--suiv');
      b.click();
      await new Promise((ok) => setTimeout(ok, ms));
      const avant = p();
      b.click();
      const apres = p();
      const passee = l.lastElementChild.dataset.tseCle;
      return Math.max(...Object.keys(avant).filter((k) => k !== passee).map((k) => Math.abs(apres[k] - avant[k])));
    }, ecart));
    await wait(page, 1600);
    rDouble = await lire();
    if (rDouble.centre !== suivante(suivante(departDouble)) || !entouree(rDouble, rDouble.centre)) finsJustes = false;
    departDouble = rDouble.centre;
  }
  const double = Math.max(...sauts);
  ok('d\'\') deux clics rapprochés : au second, en plein défilement, rien ne saute ; le ruban s\'arrête deux cartes plus loin, entouré',
     double < 2 && finsJustes, JSON.stringify({ sauts: sauts.map((x) => Math.round(x * 10) / 10), finsJustes, centre: rDouble.centre, ecarts: rDouble.ecarts }));
  // Pour e) : une voisine porte le reflet de Tessaly, la seule chaîne qui a sa couleur.
  if (rDouble.centre === 'tessaly') { await page.click('#tse-accueil .tse-acc-ruban-fleche--suiv'); await wait(page, 1200); }
  const rFin = await lire();
  /* e) LE REFLET AU SOL, dans la couleur de la chaîne — Tessaly, 00C8AF —,
     une nappe à 34 % sous les voisines, éteinte sous la carte du centre ;
     la légende sans fond (4.32.0.5 : celui de la page, que disait la
     variable de Twitch, faisait une boîte grise sur un fond plus sombre,
     relevé sur une capture). Mutants — pas de reflet ; le reflet allumé
     sous le centre ; la légende sur le fond de la variable. */
  const tess = rFin.cartes.find((c) => c.cle === 'tessaly');
  const centreFin = rFin.cartes.find((c) => c.cle === rFin.centre);
  ok('e) un reflet au sol sous les voisines, dans la couleur de la chaîne, à 34 % ; éteint sous la carte du centre, dont la légende n\'a pas de fond',
     tess.cle !== centreFin.cle && tess.reflet.contenu === '""' && /rgb\(0, 200, 175\)/.test(tess.reflet.image)
     && Math.abs(Number(tess.reflet.op) - 0.34) < 0.005
     && centreFin.reflet.contenu === '""' && Number(centreFin.reflet.op) < 0.02 && centreFin.legFond === 'rgba(0, 0, 0, 0)',
     JSON.stringify({ reflet: tess.reflet, centre: centreFin.reflet, fond: centreFin.legFond }));
  /* f) LES BORDS SE FONDENT, LES CARTES ONT LEUR OMBRE (4.32.0.5). Sur un
     écran étroit, les cartes du bout étaient tranchées net, une flèche sur
     la coupe : un masque les fond dans la page, sans supposer sa couleur.
     Une ombre sous chaque vignette sépare les cartes qui se chevauchent.
     Mutants — pas de masque ; pas d'ombre. */
  const bords = await page.evaluate(() => {
    const l = document.querySelector('#tse-accueil .tse-acc-ruban');
    const cs = getComputedStyle(l);
    const masque = cs.maskImage || cs.webkitMaskImage || '';
    return { masque, ombre: getComputedStyle(l.querySelector('.tse-acc-relief')).boxShadow };
  });
  ok('f) les bords du ruban se fondent dans la page (un masque, transparent aux deux bouts) ; chaque vignette porte son ombre',
     /^linear-gradient\(90deg, (transparent|rgba\(0, 0, 0, 0\)), /.test(bords.masque) && /(transparent|rgba\(0, 0, 0, 0\))\)$/.test(bords.masque)
     && /rgba\(0, 0, 0, 0\.55\) 0px 12px 30px/.test(bords.ombre), JSON.stringify(bords));
  await page.close();
});

scenario('230. Les cartes de Twitch aux marques des nôtres — « Live », le nombre de spectateurs seul, la durée en haut à droite ; le badge de 7TV', async () => {
  /* « UNE COHÉRENCE DANS LES VISUELS : ON VOIT QU'IL A ÉCRIT SPECTATEURS, ET LA
     DURÉE EST DIFFÉRENTE DE CELLE DE L'EXTENSION. METS TOUT AU MÊME CSS. »
     (4.32.0.4) — sous « Ranger l'accueil de Twitch ». Relevé sur la page
     enregistrée : « LIVE » et le compteur vivent chacun dans un coin posé en
     absolu ; la durée « 38:55 » n'est PAS de Twitch — un
     `seventv-stream-card-uptime-badge`, posé par l'extension 7TV. Le décor :
     xray et quebec en direct, que TseChannels décrit ; quebec porte le badge
     de 7TV et vient de commencer ; zinnia, que TseChannels ne connaît pas.
     Ombelle, pivoine et rhizome (4.33.0.2), en direct, portent dans leur
     compteur l'icône d'un co-stream, chacune sous une forme (cf. page.html,
     `icone`) ; zinnia aussi, sous la première. */
  const ETAGERE = [{ id: 'e-nat', nom: 'Chaînes live qui pourraient vous plaire', natifs: true,
                     cartes: [{ login: 'xray', vues: 67 }, { login: 'quebec', vues: 1200, septv: '38:55' }, { login: 'zinnia', vues: 12, icone: 'bloc' },
                              { login: 'ombelle', vues: 12400, icone: 'bloc' }, { login: 'pivoine', vues: 9600, icone: 'enveloppe' },
                              { login: 'rhizome', vues: 7000, icone: 'ratio' }] },
                   /* Le lien EN LIGNE autour d'un bloc, comme sur le vrai Twitch
                      (4.33.0.5, cf. page.html, `enLigne`). */
                   { id: 'e-lig', nom: 'Jeux récents', natifs: true, enLigne: true,
                     cartes: [{ login: 'xray', vues: 67 }, { login: 'quebec', vues: 1200 }] }];
  const ouvrir = async (options) => {
    const p = await ouvrirAccueil({ decor: { etageres: ETAGERE }, visites: { korbek: [1] }, options: { accueilDebut: false, ...options } });
    await plateauAccueil(p);
    // Les rayons de Twitch se montent après le chargement (cf. page.html) : on les attend.
    await attendre(p, () => !!document.getElementById('e-nat'), 6000);
    await p.evaluate(() => {
      window.__fx.quebec = { ...window.__fx.quebec, createdAt: new Date(Date.now() - 60_000).toISOString() };
      for (const [i, l] of ['ombelle', 'pivoine', 'rhizome'].entries()) {
        window.__fx[l] = { id: String(90 + i), createdAt: new Date(Date.now() - (80 + i) * 60_000).toISOString(),
                           viewers: [12400, 9600, 7000][i], game: 'VALORANT', tags: ['Français'], title: 'Direct ' + l };
      }
      document.getElementById('e-nat').scrollIntoView({ block: 'center' });
    });
    return p;
  };
  const noeudsTwitch = (p) => p.evaluate(() => document.querySelector('[aria-labelledby="e-nat"]').querySelectorAll('*').length);
  const lire = (p) => p.evaluate(() => {
    const lien = (l) => document.querySelector(`[aria-labelledby="e-nat"] a[href="/${l}"]`);
    const boite = (el, ref) => { const a = el.getBoundingClientRect(), b = ref.getBoundingClientRect();
      return { g: Math.round(a.left - b.left), h: Math.round(a.top - b.top), d: Math.round(b.right - a.right), b: Math.round(b.bottom - a.bottom) }; };
    const style = (el, pseudo) => { const c = getComputedStyle(el, pseudo || null);
      return { fond: c.backgroundColor, couleur: c.color, taille: c.fontSize, graisse: c.fontWeight, ligne: c.lineHeight,
               marge: c.paddingLeft + ' ' + c.paddingRight, rond: c.borderTopLeftRadius, casse: c.textTransform }; };
    const nous = (sel) => style(document.querySelector(`#tse-accueil .tse-acc-rayon--une .tse-acc-carte ${sel}`));
    const carte = (l) => {
      const a = lien(l), live = a.querySelector('.tw-channel-status-text-indicator'), st = a.querySelector('.tw-media-card-stat');
      const avant = getComputedStyle(a, '::before'), apres = getComputedStyle(a, '::after');
      const sept = a.querySelector('.seventv-stream-card-uptime-badge');
      return { duree: a.getAttribute('data-tse-duree'), spect: st.getAttribute('data-tse-spect'),
               live: { ...style(live), mot: getComputedStyle(live.firstElementChild).fontSize, ...boite(live, a) },
               stat: { ...style(st), texte: getComputedStyle(st).fontSize, avant: getComputedStyle(st, '::before').content, ...boite(st, a) },
               avant: { contenu: avant.content, montre: avant.display !== 'none', haut: avant.top, droite: avant.right, ...style(a, '::before') },
               sept: sept ? getComputedStyle(sept).display : null,
               etiq: { texte: a.getAttribute('data-tse-etiquette'), coin: a.getAttribute('data-tse-etiq-coin'), haut: apres.top, bas: apres.bottom } };
    };
    return { xray: carte('xray'), quebec: carte('quebec'), zinnia: carte('zinnia'),
             nous: { direct: nous('.tse-acc-direct'), duree: nous('.tse-acc-duree'), spect: nous('.tse-acc-spect') },
             rapport: window.tse.accueil.rapport().etiquettes.twitch };
  });
  const p = await ouvrir({});
  const n0 = await noeudsTwitch(p);
  await attendre(p, () => !!document.querySelector('[aria-labelledby="e-nat"] a[href="/xray"][data-tse-duree]')
    && !!document.querySelector('[aria-labelledby="e-nat"] a[href="/quebec"][data-tse-etiquette]'), 10_000);
  await wait(p, 600);
  const r = await lire(p);
  const meme = (a, b, cles) => cles.every((k) => a[k] === b[k]);
  /* a) « LIVE » AU STYLE DU NÔTRE : son fond, sa taille, sa graisse, sa
     ligne, ses marges, son arrondi, sa casse — et à huit pixels du coin, comme
     le nôtre. Le mot reste celui de Twitch. Mutant — le « Live » de Twitch
     laissé tel quel. */
  ok('a) « Live » au style du nôtre, à huit pixels du coin, le mot de Twitch gardé',
     meme(r.xray.live, r.nous.direct, ['fond', 'couleur', 'taille', 'graisse', 'ligne', 'marge', 'rond', 'casse'])
     && r.xray.live.mot === '12px' && r.xray.live.g === 8 && r.xray.live.h === 8, JSON.stringify({ live: r.xray.live, nous: r.nous.direct }));
  /* b) LE NOMBRE, SANS LE MOT : celui de TseChannels, écrit comme sur nos
     cartes — 2 200 → « 2,2 k » —, au style du nôtre, à huit pixels du coin
     du bas. Mutant — « spectateurs » gardé. */
  ok('b) le nombre de spectateurs seul, écrit comme sur nos cartes, au style du nôtre, en bas à gauche',
     /^2,2\s?k$/.test(r.xray.spect || '') && r.xray.stat.avant === `"${r.xray.spect}"` && r.xray.stat.texte === '0px'
     && meme(r.xray.stat, r.nous.spect, ['fond', 'couleur', 'graisse', 'ligne', 'marge', 'rond']) && r.xray.stat.g === 8 && r.xray.stat.b === 8,
     JSON.stringify({ stat: r.xray.stat, spect: r.xray.spect, nous: r.nous.spect }));
  /* c) LA DURÉE, EN HAUT À DROITE, comme sur nos cartes : `formatUptime`,
     au style du nôtre. Mutant — pas de durée. */
  ok('c) la durée du direct en haut à droite, écrite et dessinée comme sur nos cartes',
     /^1h0[89]$/.test(r.xray.duree || '') && r.xray.avant.contenu === `"${r.xray.duree}"` && r.xray.avant.montre
     && r.xray.avant.haut === '8px' && r.xray.avant.droite === '8px'
     && meme(r.xray.avant, r.nous.duree, ['fond', 'couleur', 'taille', 'graisse', 'ligne', 'marge', 'rond']),
     JSON.stringify({ avant: r.xray.avant, nous: r.nous.duree }));
  /* d) LE BADGE DE 7TV S'EFFACE devant notre durée — deux durées du même
     direct, ce serait une de trop —, et l'étiquette retrouve le coin du bas.
     Mutants — le badge de 7TV gardé ; le coin jamais recalculé. */
  ok('d) le badge de durée de 7TV s\'efface devant la nôtre, et l\'étiquette reprend le coin du bas',
     r.quebec.sept === 'none' && r.quebec.etiq.texte === 'Vient de commencer' && r.quebec.etiq.coin === null && r.quebec.etiq.bas === '8px',
     JSON.stringify(r.quebec));
  /* e) SANS RÉPONSE DE TSECHANNELS, rien d'inventé : le compteur de Twitch,
     à notre style, et pas de durée. Mutant — une durée inventée. */
  ok('e) une chaîne que TseChannels ne décrit pas : son compteur de Twitch à notre style, et pas de durée',
     r.zinnia.duree === null && r.zinnia.spect === null && r.zinnia.stat.texte === '12px' && r.zinnia.avant.contenu === 'none',
     JSON.stringify(r.zinnia));
  /* g) AUCUN NŒUD N'ENTRE dans les cartes de Twitch : des attributs, et des
     pseudo-éléments. Le rapport compte les cartes habillées. */
  const n1 = await noeudsTwitch(p);
  ok('g) aucun nœud ajouté aux cartes de Twitch ; le rapport compte les cartes habillées',
     n1 === n0 && r.rapport.habillees >= 3 && r.rapport.durees >= 2, JSON.stringify({ n0, n1, rapport: r.rapport }));
  /* i) LE NOMBRE ET L'ICÔNE D'UN CO-STREAM SUR UNE LIGNE (4.33.0.2) : « on
     voit 12,4 k et un symbole juste en dessous, il faudrait qu'il soit à la
     même ligne ». Sous chacune des trois formes : un compteur d'une ligne
     de dix-huit, l'icône dedans et centrée ; quatre pixels entre notre
     nombre et elle, et rien après elle que la marge du compteur — les
     écarts et les marges de Twitch défaits. Zinnia, que TseChannels ne
     décrit pas, garde le texte de Twitch : sur une ligne aussi. Mutants —
     le compteur en bloc ; les écarts de Twitch gardés ; ses marges
     gardées ; pas d'écart à nous. */
  await attendre(p, () => ['ombelle', 'pivoine', 'rhizome'].every((l) =>
    document.querySelector(`[aria-labelledby="e-nat"] a[href="/${l}"] .tw-media-card-stat[data-tse-spect]`)), 10_000);
  const ic = await p.evaluate(() => {
    const out = {};
    const pinceau = document.createElement('canvas').getContext('2d');
    for (const l of ['ombelle', 'pivoine', 'rhizome', 'zinnia']) {
      const st = document.querySelector(`[aria-labelledby="e-nat"] a[href="/${l}"] .tw-media-card-stat`);
      const rs = st.getBoundingClientRect();
      const ri = st.querySelector('svg[data-icone]').getBoundingClientRect();
      const cs = getComputedStyle(st);
      const av = getComputedStyle(st, '::before');
      const texte = st.getAttribute('data-tse-spect');
      // La largeur du nombre que ::before écrit, à sa police.
      pinceau.font = `${av.fontWeight} ${av.fontSize} ${av.fontFamily}`;
      const debut = rs.left + parseFloat(cs.paddingLeft);
      const r1 = (x) => Math.round(x * 10) / 10;
      out[l] = { spect: texte, h: r1(rs.height), haut: r1(ri.top - rs.top), bas: r1(rs.bottom - ri.bottom), icone: r1(ri.width),
                 centre: r1((ri.top + ri.bottom) / 2 - (rs.top + rs.bottom) / 2),
                 ecart: texte ? r1(ri.left - debut - pinceau.measureText(texte).width) : null,
                 fin: r1(rs.right - parseFloat(cs.paddingRight) - ri.right) };
    }
    return out;
  });
  const uneLigne = (x) => Math.abs(x.h - 18) < 0.6 && x.haut >= -0.5 && x.bas >= -0.5 && Math.abs(x.centre) <= 1 && x.icone >= 13;
  ok('i) l\'icône d\'un co-stream sur la ligne du nombre, centrée, à quatre pixels de lui, sous les trois formes ; le texte de Twitch aussi',
     ['ombelle', 'pivoine', 'rhizome'].every((l) => ic[l].spect && uneLigne(ic[l]) && Math.abs(ic[l].ecart - 4) <= 0.75 && Math.abs(ic[l].fin) <= 0.75)
     && /^12,4\s?k$/.test(ic.ombelle.spect) && ic.zinnia.spect === null && uneLigne(ic.zinnia), JSON.stringify(ic));
  /* j) UN LIEN EN LIGNE N'EST PAS UN CADRE (4.33.0.5). « Les pastilles sur
     ce type de liste ont un problème — seulement sur Firefox » : la durée
     sortait à gauche de sa carte, l'étiquette n'avait plus que son point. Le
     lien de Twitch, en ligne autour de la vignette, devient le cadre de nos
     pseudo-éléments ; Firefox en prend les fragments en ligne, une boîte
     sans largeur. Chromium, lui, place bien : ce que le banc peut tenir ici,
     c'est la cause — le lien habillé passe en bloc, à la boîte de sa
     vignette, la durée et l'étiquette à huit pixels de ses coins. Mutant —
     le lien laissé en ligne. */
  await attendre(p, () => !!document.querySelector('[aria-labelledby="e-lig"] a[href="/xray"][data-tse-duree]')
    && !!document.querySelector('[aria-labelledby="e-lig"] a[href="/quebec"][data-tse-etiquette]'), 10_000);
  const lig = await p.evaluate(() => Object.fromEntries(['xray', 'quebec'].map((l) => {
    const a = document.querySelector(`[aria-labelledby="e-lig"] a[href="/${l}"]`);
    const ra = a.getBoundingClientRect(), rv = a.firstElementChild.getBoundingClientRect();
    const av = getComputedStyle(a, '::before'), ap = getComputedStyle(a, '::after');
    return [l, { display: getComputedStyle(a).display, position: getComputedStyle(a).position,
                 l: Math.round(ra.width - rv.width), h: Math.round(ra.height - rv.height), x: Math.round(ra.left - rv.left), y: Math.round(ra.top - rv.top),
                 duree: a.getAttribute('data-tse-duree'), avant: [av.top, av.right],
                 etiq: a.getAttribute('data-tse-etiquette'), apres: [ap.bottom, ap.right], coin: a.getAttribute('data-tse-etiq-coin') }];
  })));
  ok('j) le lien de Twitch, en ligne autour de sa vignette, passe en bloc à la boîte de la vignette : la durée et l\'étiquette à huit pixels de ses coins',
     ['xray', 'quebec'].every((l) => lig[l].display === 'block' && lig[l].position === 'relative'
       && lig[l].l === 0 && lig[l].h === 0 && lig[l].x === 0 && lig[l].y === 0)
     && /^1h0[89]$/.test(lig.xray.duree || '') && lig.xray.avant.join() === '8px,8px'
     && lig.quebec.etiq === 'Vient de commencer' && lig.quebec.coin === null && lig.quebec.apres.join() === '8px,8px',
     JSON.stringify(lig));
  await p.close();
  /* f) « DURÉE DU DIRECT » COUPÉ, comme sur nos cartes : notre durée ne se
     montre pas, celle de 7TV reste, et l'étiquette monte en haut à droite —
     à huit pixels, rien au-dessus d'elle. (Une page à part : le réglage posé
     par l'amorce du banc, que ses cadres réécrivent.) */
  const pf = await ouvrir({ duree: false });
  await attendre(pf, () => !!document.querySelector('[aria-labelledby="e-nat"] a[href="/quebec"][data-tse-etiquette]'), 10_000);
  await wait(pf, 600);
  const f = await lire(pf);
  ok('f) « Durée du direct » coupé : notre durée ne se montre pas, celle de 7TV reste, l\'étiquette monte en haut à droite',
     (!f.xray.avant.montre || f.xray.avant.contenu === 'none') && f.quebec.sept !== 'none' && f.quebec.etiq.coin === 'haut'
     && f.quebec.etiq.haut === '8px', JSON.stringify(f.quebec));
  await pf.close();
  /* h) « RANGER L'ACCUEIL DE TWITCH » COUPÉ : la carte de Twitch telle quelle.
     Mutant — l'habillage sans le réglage. */
  const q = await ouvrir({ accueilRanger: false });
  await attendre(q, () => !!document.querySelector('[aria-labelledby="e-nat"] a[href="/quebec"][data-tse-etiquette]'), 10_000);
  await wait(q, 600);
  const h = await lire(q);
  ok('h) « Ranger l\'accueil de Twitch » coupé : ni durée, ni nombre seul, « Live » et 7TV tels que Twitch et 7TV les posent',
     h.xray.duree === null && h.xray.spect === null && h.xray.live.marge === '8px 8px' && h.xray.live.mot === '13px' && h.xray.stat.texte === '13px'
     && h.quebec.sept !== 'none' && h.quebec.etiq.coin === 'haut', JSON.stringify({ xray: h.xray, quebec: h.quebec }));
  /* …et le lien EN LIGNE qui ne porte que l'étiquette — pas de durée sans le
     réglage — passe en bloc lui aussi (4.33.0.5, cf. j). Mutant — le bloc
     posé pour la durée seulement. */
  await attendre(q, () => !!document.querySelector('[aria-labelledby="e-lig"] a[href="/quebec"][data-tse-etiquette]'), 10_000);
  const hl = await q.evaluate(() => {
    const a = document.querySelector('[aria-labelledby="e-lig"] a[href="/quebec"]');
    const ra = a.getBoundingClientRect(), rv = a.firstElementChild.getBoundingClientRect();
    return { display: getComputedStyle(a).display, duree: a.getAttribute('data-tse-duree'), etiq: a.getAttribute('data-tse-etiquette'),
             l: Math.round(ra.width - rv.width), apres: [getComputedStyle(a, '::after').bottom, getComputedStyle(a, '::after').right] };
  });
  ok('…le lien en ligne qui ne porte que l\'étiquette passe en bloc aussi, l\'étiquette à huit pixels du coin',
     hl.display === 'block' && hl.duree === null && hl.etiq === 'Vient de commencer' && hl.l === 0 && hl.apres.join() === '8px,8px',
     JSON.stringify(hl));
  /* …PUIS ALLUMÉ : la durée paraît, 7TV s'efface, et l'étiquette — posée
     en haut faute de place en bas — redescend : son coin se recalcule quand
     notre durée paraît. Mutant — le coin calculé une fois pour toutes. */
  await q.evaluate(() => window.tse.options.poser('accueilRanger', true));
  await attendre(q, () => document.querySelector('[aria-labelledby="e-nat"] a[href="/quebec"]').hasAttribute('data-tse-duree'), 6000);
  await wait(q, 600);
  const h2 = await lire(q);
  ok('…puis allumé : la durée paraît, 7TV s\'efface, et l\'étiquette redescend en bas à droite',
     h2.quebec.sept === 'none' && h2.quebec.etiq.coin === null && h2.quebec.etiq.bas === '8px', JSON.stringify(h2.quebec));
  await q.close();
});

/* ═════════ 232. LE CO-STREAM D'UNE PLACE DU TOP 15 (4.33.0.2) ═════════
   « Dans le Top 10, on peut voir des costreams, faudrait prendre le même
   système que le natif, à savoir "le nom d'un streamer" suivi d'un + et le
   nombre dans le costream. En passant la souris sur la flèche à côté, on a
   une fenêtre qui apparaît avec les détails. » Le décor : un co-stream à
   quatre en tête du classement — Vortex, l'hôte, 41 600 spectateurs à lui ;
   Sillage, 6 200 ; Tourbe, 765 ; et Ressac, dans la session sans diffuser
   sur sa chaîne. Leur combiné, 48 565, les met en tête. Guest Star les nomme
   dans l'ordre Vortex, Tourbe, Sillage, Ressac — pas celui de l'audience ;
   TseChannels donne à chacun la sienne. Le classement, qui les range tous au
   même combiné, rend Tourbe d'abord (4.33.0.3) : la carte doit pourtant être
   celle de Vortex, le plus regardé. Les noms sont inventés. */
scenario('232. Le co-stream d\'une place du Top 15 — « Nom + 3 ⌄ », et au survol la fenêtre des membres, chacun avec ses spectateurs', async () => {
  const TOP_CS = ['tourbe', 'vortex', 'sillage', ...TOP_ACCUEIL.slice(0, 9)];
  const page = await ouvrirAccueil({ options: { accueilDebut: false } });
  await plateauAccueil(page, { top: TOP_CS });
  await page.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    const fx = (id, v) => ({ id, createdAt: h(95), viewers: v, game: 'Just Chatting', tags: ['Français'], title: 'Ensemble' });
    Object.assign(window.__fx, { vortex: fx('8100', 41600), sillage: fx('8101', 6200), tourbe: fx('8102', 765), ressac: null });
    const session = { hostId: '8100', hostLogin: 'vortex', guests: [
      { id: '8100', login: 'vortex', viewers: 41600, combined: 48565 },
      { id: '8102', login: 'tourbe', viewers: 765, combined: 48565 },
      { id: '8101', login: 'sillage', viewers: 6200, combined: 48565 },
      { id: '8103', login: 'ressac', sansStream: true }] };
    window.__gs = { 8100: session, 8101: session, 8102: session };
  });
  const BOUTON = '#tse-accueil .tse-acc-place[data-tse-cle="vortex"] .tse-acc-cs';
  // Les quatre membres connus, et l'audience propre des trois qui diffusent arrivée.
  await attendre(page, (sel) => {
    const b = document.querySelector(sel);
    return b && b.textContent === '+ 3' && ['vortex', 'sillage', 'tourbe', 'ressac']
      .every((l) => window.__calls.some((c) => c.names.includes('TseChannels') && JSON.stringify(c).includes(`"${l}"`)));
  }, 20_000, BOUTON);
  await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), BOUTON);
  await wait(page, 1500);
  const lire = () => page.evaluate((sel) => {
    const b = document.querySelector(sel);
    if (!b) return null;
    const fen = b.nextElementSibling;
    const place = b.closest('.tse-acc-place');
    const nom = place.querySelector('.tse-acc-nom');
    const rb = b.getBoundingClientRect(), rn = nom.getBoundingClientRect(), rf = fen ? fen.getBoundingClientRect() : null;
    const lignes = fen ? [...fen.children].map((x) => x.matches('a') ? {
      href: x.getAttribute('href'), cible: x.target, rel: x.rel, nom: x.querySelector('.tse-acc-cs-nom')?.textContent,
      avatar: x.querySelector('.tse-acc-cs-avatar img:not([hidden])')?.getAttribute('src') || null,
      vues: x.querySelector('.tse-acc-cs-vues:not([hidden])')?.textContent ?? null,
      point: x.querySelector('.tse-acc-cs-vues:not([hidden])') ? getComputedStyle(x.querySelector('.tse-acc-cs-vues'), '::before').backgroundColor : null,
    } : { titre: x.textContent }) : [];
    const dernier = fen && fen.lastElementChild ? fen.lastElementChild.getBoundingClientRect() : null;
    const dessus = dernier ? document.elementFromPoint(dernier.left + dernier.width / 2, dernier.top + dernier.height / 2) : null;
    return {
      texte: b.textContent, etiquette: b.getAttribute('aria-label'), deplie: b.getAttribute('aria-expanded'),
      controle: b.getAttribute('aria-controls') === fen?.id, popover: fen?.getAttribute('popover'),
      ouverte: !!fen && fen.matches(':popover-open'),
      apresNom: Math.round(rb.left - rn.right), memeLigne: Math.abs((rb.top + rb.bottom) / 2 - (rn.top + rn.bottom) / 2) <= 2,
      avant: [...b.parentElement.children].map((x) => x.className.split(' ')[0]),
      sous: rf && rf.width ? { ecart: Math.round(rf.top - rb.bottom), gauche: Math.round(rf.left - rb.left) } : null,
      dessus: !!dessus && !!fen && fen.contains(dessus),
      lignes, avec: !!place.querySelector('.tse-acc-avec'),
      // Ce que l'œil voit : un nombre masqué ne s'affiche pas, dans la couche supérieure comme ailleurs.
      affiches: fen ? [...fen.querySelectorAll('.tse-acc-cs-vues')].filter((v) => getComputedStyle(v).display !== 'none').length : null, places: [...document.querySelectorAll('#tse-accueil .tse-acc-place')].map((p) => p.dataset.tseCle),
      focus: document.activeElement === b ? 'bouton' : fen && fen.contains(document.activeElement) ? 'fenetre' : 'ailleurs',
      cs: window.tse.accueil.rapport().top.cs,
      local: getComputedStyle(document.documentElement).getPropertyValue('--tse-frais').trim(),
    };
  }, BOUTON);
  const r0 = await lire();
  /* a) « NOM + 3 ⌄ » : une place pour le co-stream entier — ni Sillage ni
     Tourbe n'en ont une à eux —, le bouton juste après le nom, sur sa ligne,
     avant l'évolution ; la phrase des lecteurs d'écran pour nom ; la ligne
     « avec … » d'avant partie. Fermée. Une place sans co-stream n'a pas de
     bouton. Mutants — l'ancienne ligne gardée ; le bouton après l'évolution ;
     le compte sans l'invité qui ne diffuse pas. */
  const sansCs = await page.evaluate(() => !document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="zephyr"] .tse-acc-cs'));
  ok('a) une place pour le co-stream, « Vortex + 3 ⌄ » sur la ligne du nom, la phrase « Vortex est en live avec … » pour nom ; plus de ligne « avec »',
     r0 && r0.texte === '+ 3' && r0.etiquette === 'Vortex est en live avec Tourbe, Sillage et Ressac' && r0.deplie === 'false'
     && r0.controle && r0.popover === 'manual' && !r0.ouverte && r0.apresNom === 4 && r0.memeLigne
     && r0.avant.join(' ') === 'tse-acc-nom tse-acc-cs tse-acc-cs-fen tse-acc-evol' && !r0.avec
     && r0.places[0] === 'vortex' && !r0.places.includes('sillage') && !r0.places.includes('tourbe') && sansCs,
     JSON.stringify({ r0, sansCs }));
  /* b) LE SURVOL OUVRE LA FENÊTRE, sous le bouton, aligné sur lui : la
     chaîne de la carte, « En live avec : », puis les autres par audience —
     chacune avec son avatar — celui de la carte pour la sienne, celui de
     TseChannels pour les autres —, son nom, le point rouge du direct et SES
     spectateurs ; Ressac, qui ne diffuse pas, sans point ni nombre ; Sillage
     avant Tourbe, que la session nomme avant lui. Chaque
     ligne ouvre la chaîne dans un nouvel onglet. Au-dessus de tout : la
     dernière ligne est ce que la page montre à cet endroit. Mutants — le
     combiné à la place de l'audience propre ; un nombre pour qui ne
     diffuse pas ; l'ordre de la session ; une fenêtre rognée par sa place. */
  await page.hover(BOUTON);
  await attendre(page, (sel) => document.querySelector(sel)?.nextElementSibling?.matches(':popover-open'), 3000, BOUTON);
  const r1 = await lire();
  const attendues = [['vortex', 'Vortex', '41,6 k'], [null, 'En live avec :'], ['sillage', 'Sillage', '6,2 k'], ['tourbe', 'Tourbe', '765'], ['ressac', 'Ressac', null]];
  const lignesJustes = r1.lignes.length === attendues.length && attendues.every((a, i) => {
    const l = r1.lignes[i];
    if (a[0] === null) return l.titre === a[1];
    return l.href === '/' + a[0] && l.cible === '_blank' && l.rel === 'noopener noreferrer' && l.nom === a[1]
      && l.avatar === (i ? `https://cdn/api-${a[0]}.png` : `https://cdn/${a[0]}.png`) && (l.vues === null ? null : nz(l.vues)) === (a[2] === null ? null : a[2].replace(/\s/g, ' '))
      && (a[2] === null || l.point !== null && l.point !== 'rgba(0, 0, 0, 0)');
  });
  ok('b) au survol, la fenêtre sous le bouton : Vortex et ses 41,6 k, « En live avec : », Sillage 6,2 k, Tourbe 765, Ressac sans nombre ; des liens vers un nouvel onglet ; par-dessus tout',
     r1.ouverte && r1.deplie === 'true' && r1.sous && r1.sous.ecart === 6 && r1.sous.gauche === 0 && lignesJustes && r1.dessus && r1.affiches === 3
     && r1.cs.places === 1 && r1.cs.membres === 3 && r1.cs.ouvertures === 1 && r1.cs.ouverte && !r1.cs.epinglee,
     JSON.stringify({ ouverte: r1.ouverte, sous: r1.sous, dessus: r1.dessus, affiches: r1.affiches, lignes: r1.lignes, cs: r1.cs }));
  /* c) LE POINTEUR PASSE DU BOUTON À LA FENÊTRE sans la fermer — l'écart
     qui les sépare se franchit —, puis s'en va : elle se ferme. Mutants —
     pas de délai de grâce ; la fenêtre qui ne retient pas le pointeur ;
     jamais fermée. */
  const fenBoite = await page.evaluate((sel) => { const r = document.querySelector(sel).nextElementSibling.getBoundingClientRect(); return { x: r.left + 20, y: r.top + 12 }; }, BOUTON);
  await page.mouse.move(fenBoite.x, fenBoite.y, { steps: 4 });
  await wait(page, 500);
  const r2 = await lire();
  await page.mouse.move(5, 5, { steps: 4 });
  await attendre(page, (sel) => !document.querySelector(sel).nextElementSibling.matches(':popover-open'), 3000, BOUTON);
  const r3 = await lire();
  ok('c) du bouton à la fenêtre, elle reste ouverte ; le pointeur parti, elle se ferme',
     r2.ouverte && !r3.ouverte && r3.deplie === 'false', JSON.stringify({ r2: r2.ouverte, r3: { ouverte: r3.ouverte, deplie: r3.deplie } }));
  /* d) UN CLIC L'ÉPINGLE : le pointeur parti, elle reste ; un clic ailleurs
     la ferme. Un second clic sur le bouton la ferme aussi. Mutants — le
     clic qui ferme ce que le survol vient d'ouvrir ; pas de fermeture au
     clic dehors. */
  await page.hover(BOUTON);
  await attendre(page, (sel) => document.querySelector(sel).nextElementSibling.matches(':popover-open'), 3000, BOUTON);
  await page.click(BOUTON);
  await page.mouse.move(5, 5, { steps: 4 });
  await wait(page, 700);
  const r4 = await lire();
  await page.mouse.click(5, 5);
  await wait(page, 200);
  const r5 = await lire();
  await page.click(BOUTON);
  await wait(page, 200);
  const r6a = await lire();
  await page.click(BOUTON);
  await wait(page, 200);
  const r6b = await lire();
  ok('d) un clic l\'épingle — le pointeur parti, elle reste — ; un clic ailleurs la ferme ; sur le bouton, un clic ouvre, le suivant ferme',
     r4.ouverte && r4.cs.epinglee && !r5.ouverte && r6a.ouverte && !r6b.ouverte,
     JSON.stringify({ r4: [r4.ouverte, r4.cs.epinglee], r5: r5.ouverte, r6: [r6a.ouverte, r6b.ouverte] }));
  /* e) AU CLAVIER : le bouton atteint par Tab ouvre sa fenêtre ; Tab entre
     dans la fenêtre, sur sa première ligne — elle suit son bouton dans le
     DOM —, et l'y garde pendant que les nombres se relisent ; Échap la
     ferme, rend le focus au bouton, et ne la rouvre pas. Mutants — pas
     d'ouverture au clavier ; la fenêtre réécrite d'un bloc à chaque
     relevé ; Échap sans effet ; le focus rendu qui rouvre. */
  await page.mouse.move(5, 5);
  await page.evaluate((sel) => document.querySelector(sel).closest('.tse-acc-place').querySelector('.tse-acc-nom').focus(), BOUTON);
  await page.keyboard.press('Tab');
  await wait(page, 200);
  const r7 = await lire();
  await page.keyboard.press('Tab');
  // Plusieurs relevés de TseChannels passent (600 ms au banc) : la ligne qui a le focus le garde.
  await wait(page, 1500);
  const r8 = await lire();
  const premier = await page.evaluate(() => document.activeElement?.getAttribute('href'));
  await page.keyboard.press('Escape');
  await wait(page, 300);
  const r9 = await lire();
  ok('e) au clavier : Tab sur le bouton l\'ouvre, Tab entre dans la fenêtre sur Vortex et y reste, Échap la ferme et rend le focus au bouton sans la rouvrir',
     r7.focus === 'bouton' && r7.ouverte && r8.focus === 'fenetre' && premier === '/vortex' && !r9.ouverte && r9.focus === 'bouton',
     JSON.stringify({ r7: [r7.focus, r7.ouverte], r8: [r8.focus, premier], r9: [r9.focus, r9.ouverte] }));
  /* g) LA CARTE EST CELLE DU PLUS REGARDÉ, et ne bat pas (4.33.0.3) :
     Sillage monte à 43 000, à moins de 5 % de Vortex (41 600) — la carte
     reste à Vortex ; à 46 000, elle passe à Sillage, la fenêtre du bouton
     le nomme en tête ; redescendu, la carte revient à Vortex. Mutants — la
     carte dans l'ordre du classement (cf. a) ; une bascule au moindre
     dépassement ; la carte gardée pour toujours. */
  const premiere = () => page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-place')?.dataset.tseCle);
  const audienceDe = (v) => page.evaluate((x) => { window.__fx.sillage = { ...window.__fx.sillage, viewers: x }; }, v);
  await page.mouse.move(5, 5);
  await audienceDe(43000);
  await wait(page, 2500);
  const g1 = await premiere();
  await audienceDe(46000);
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-place')?.dataset.tseCle === 'sillage', 6000);
  const g2 = await premiere();
  const g2b = await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-place[data-tse-cle="sillage"] .tse-acc-cs')?.getAttribute('aria-label'));
  await audienceDe(6200);
  await attendre(page, () => document.querySelector('#tse-accueil .tse-acc-place')?.dataset.tseCle === 'vortex', 6000);
  const g3 = await premiere();
  ok('g) la carte du co-stream est celle du plus regardé : gardée à 3 % près, passée à Sillage au-delà de 5 %, rendue à Vortex',
     g1 === 'vortex' && g2 === 'sillage' && g2b === 'Sillage est en live avec Vortex, Tourbe et Ressac' && g3 === 'vortex',
     JSON.stringify({ g1, g2, g2b, g3 }));
  await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), BOUTON);
  await wait(page, 300);
  /* f) LE TOP 15 COUPÉ ferme la fenêtre ouverte, et ne laisse rien dans la
     couche supérieure. Épinglée d'un clic : ouverte au survol, elle se
     fermerait de toute façon, le bouton parti de sous le pointeur — et le
     mutant vivait. Mutant — la fenêtre orpheline. */
  await page.click(BOUTON);
  await attendre(page, (sel) => document.querySelector(sel).nextElementSibling.matches(':popover-open'), 3000, BOUTON);
  const epinglee = (await page.evaluate(() => window.tse.accueil.rapport().top.cs)).epinglee;
  await page.evaluate(() => window.tse.options.poser('accueilTop', false));
  await wait(page, 600);
  const coupe = await page.evaluate(() => ({ ouvertes: document.querySelectorAll(':popover-open').length, cs: window.tse.accueil.rapport().top.cs }));
  ok('f) le Top 15 coupé : la fenêtre épinglée se ferme, rien ne reste par-dessus la page',
     epinglee && coupe.ouvertes === 0 && !coupe.cs.ouverte, JSON.stringify({ epinglee, ...coupe }));
  await page.close();
});

scenario('233. Les places d\'ailleurs (4.33.0.6) et la pulsation (4.33.0.9) — « N°9 mondial », « N°5 en anglais », prouvées ; trois langues au plus ; la barre partagée ; des étiquettes qui battent l\'une après l\'autre', async () => {
  /* LE DÉCOR. L'interface est française, le Top 15 de l'accueil aussi : celui
     du plateau, par la voie du tag. Tout Twitch, lui, se lit en descendant
     les catégories — une seule compte, « Just Chatting », dont le sommet
     mêle les langues :
       orsay 120 000 (anglais) ; kestrel 95 000 et kite 15 000 (anglais),
       en co-stream — 110 000 à eux deux, une seule place, comme au Top 15 ;
       nadir 80 000 (espagnol), tamsin 70 000 (anglais), ulric 60 000
       (allemand), vesna 55 000 (espagnol), zephyr, aldric et aeltris — les
       trois premiers du Top 15 français : 40 000, 37 000, 34 000 —, wren
       33 000 (anglais) : dix places, onze chaînes ; et, pour le Top 15
       (4.33.0.13), cinq chaînes sans tag de langue juste au-dessous —
       ysolde, zelia, cyra, dario, egon, de 32 900 à 32 500 ; sans langue,
       elles ne comptent pour aucune et ne changent rien aux autres
       classements — : quinze places, seize chaînes. Puis tavor, quatrième en français à 31 000, et brune,
       sixième, qui parle aussi anglais : hors du monde.
     Les rayons de Twitch, à l'écran : aeltris, tavor, yarrow (anglais,
     20 000 : sixième en anglais, loin du monde), kestrel, brune ; nadir,
     vesna, ulric et quinto (italien, en subathon). Quatre langues
     étrangères : trois cartes en anglais, deux en espagnol, une en
     allemand, une en italien — à égalité, le nom départage, et l'italien
     reste sans classement. Chaque langue a le sien chez Twitch : rien, dans
     le décor, n'empêcherait d'en demander un de trop. */
  const TOP = ['zephyr', 'aldric', 'aeltris', 'tavor', 'solenne', 'brune', 'gaspard', 'hestia', 'mirelle', 'oriane',
               'iliane', 'jorvik', 'lysandre', 'morwen', 'nolwenn', 'faelan', 'ombre'];
  const RAYONS = [['Chaînes live qui pourraient vous plaire', ['aeltris', 'tavor', 'yarrow', 'kestrel', 'brune']],
                  ['D\'ailleurs', ['nadir', 'vesna', 'ulric', 'quinto']]];
  const MONDE = [['orsay', 120000, ['English']], ['kestrel', 95000, ['English']], ['nadir', 80000, ['Español']],
                 ['tamsin', 70000, ['English']], ['ulric', 60000, ['Deutsch']], ['vesna', 55000, ['Español']],
                 ['zephyr', 40000, ['Français']], ['aldric', 37000, ['Français']], ['aeltris', 34000, ['Français']],
                 ['wren', 33000, ['English']], ['ysolde', 32900, []], ['zelia', 32800, []],
                 ['cyra', 32700, []], ['dario', 32600, []], ['egon', 32500, []],
                 ['tavor', 31000, ['Français']], ['brune', 25000, ['Français', 'English']],
                 ['yarrow', 20000, ['English']], ['kite', 15000, ['English']], ['quinto', 9000, ['Italiano']]];
  /* `cats` : la marche du monde. Par défaut, la catégorie du sommet, et une
     seconde sous le seuil — la descente s'arrête en sachant qu'elle est
     complète. « fenetre » : cent catégories, TOUTES au-dessus du seuil (cf.
     81, e bis) — rien ne prouve qu'une cent unième n'abrite pas un membre du
     top : résolu, mais pas complet. */
  const decorAilleurs = (p, cats = 'sommet') => p.evaluate(([monde, cats]) => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    const streams = monde.map(([login, viewers, tags]) => ({ login, viewers, tags, createdAt: h(90) }));
    window.__cats = cats === 'fenetre'
      ? [...Array(100)].map((_, i) => ({ name: 'w' + i, viewers: 200000,
          streams: i === 0 ? streams : [5000, 4900].map((v, k) => ({ login: `w${i}x${k}`, viewers: v, tags: ['English'] })) }))
      : [{ name: 'Just Chatting', viewers: 900000, streams },
         { name: 'VALORANT', viewers: 20000, streams: [{ login: 'brenvik', viewers: 2600, tags: ['Français'] }] }];
    for (const tag of ['English', 'Español', 'Deutsch', 'Italiano']) {
      window.__tagTop[tag] = monde.filter((x) => x[2].includes(tag)).map(([login, viewers, tags]) => ({
        login, nom: login.charAt(0).toUpperCase() + login.slice(1), viewers, createdAt: h(90), game: 'Just Chatting', tags }));
    }
    // En direct depuis une heure et demie, rien d'autre à dire que leur place — sauf quinto, en subathon.
    for (const [i, [login, viewers, tags]] of monde.entries()) {
      window.__fx[login] = { id: String(8300 + i), createdAt: h(90), viewers, game: 'Just Chatting', tags,
                             title: login === 'quinto' ? 'Subathon jour 3 !' : 'Direct ' + login };
    }
    const id = (l) => window.__fx[l].id;
    const session = { hostId: id('kestrel'), hostLogin: 'kestrel', guests: [
      { id: id('kestrel'), login: 'kestrel', viewers: 95000, combined: 110000 },
      { id: id('kite'), login: 'kite', viewers: 15000, combined: 110000 }] };
    window.__gs = { [id('kestrel')]: session, [id('kite')]: session };
  }, [MONDE, cats]);
  const ouvrir = async ({ options = null, cats } = {}) => {
    const p = await ouvrirAccueil({ decor: { rayons: RAYONS }, options });
    await plateauAccueil(p, { top: TOP });
    await decorAilleurs(p, cats);
    await attendre(p, () => [...document.querySelectorAll('h2')].some((h) => h.textContent === 'D\'ailleurs'), 6_000);
    await attendre(p, () => !!document.querySelector('#tse-accueil .tse-acc-place'), 10_000);
    await p.evaluate(() => [...document.querySelectorAll('h2')].find((h) => h.textContent === 'Chaînes live qui pourraient vous plaire')
      .scrollIntoView({ block: 'start' }));
    return p;
  };
  const lire = (p) => p.evaluate(() => {
    const twitch = Object.fromEntries([...document.querySelectorAll('main a[data-a-target="preview-card-image-link"]')]
      .filter((a) => !a.closest('#tse-accueil, #tse-accueil-heros'))
      .map((a) => [a.getAttribute('href').slice(1), { texte: a.getAttribute('data-tse-etiquette'), sorte: a.getAttribute('data-tse-etiq'),
                                                      couleur: getComputedStyle(a, '::after').color }]));
    const top = Object.fromEntries([...document.querySelectorAll('#tse-accueil .tse-acc-place')]
      .map((c) => [c.dataset.tseCle, c.querySelector('.tse-acc-vignette')?.getAttribute('data-tse-etiquette') ?? null]));
    const tags = window.__calls.flatMap((c) => c.tagLangs || []);
    return { twitch, top, ailleurs: window.tse.accueil.rapport().etiquettes.ailleurs,
             demandes: Object.fromEntries(['Français', 'English', 'Español', 'Deutsch', 'Italiano'].map((t) => [t, tags.filter((x) => x === t).length])) };
  });
  const tx = (e, l) => e.twitch[l]?.texte ?? null;
  /* L'ÉTAT ENTIER, PAS SES PREMIERS SIGNES. Les classements arrivent chacun à
     son heure — le Top 15 français, le monde, l'anglais, la session du
     co-stream — et une attente posée sur quelques étiquettes laissait
     l'assertion lire un état à moitié fait : une fois, sous la charge d'une
     campagne de mutants, a) est tombée sur un code juste. On relit donc
     jusqu'à ce que TOUT ce qu'une assertion vérifie soit là, ou vingt
     secondes : un défaut la fait toujours tomber, il ne fait qu'attendre. */
  const jusqua = async (p, cond, ms = 20_000) => {
    let e = await lire(p);
    for (const t0 = Date.now(); !cond(e) && Date.now() - t0 < ms; e = await lire(p)) await wait(p, 200);
    return e;
  };

  const condA = (e) => tx(e, 'aeltris') === 'N°9 mondial' && e.twitch.aeltris?.sorte === 'monde'
    && tx(e, 'tavor') === 'N°4 en français' && e.twitch.tavor?.sorte === 'rang' && tx(e, 'brune') === 'N°6 en français'
    && tx(e, 'yarrow') === 'N°6 en anglais' && e.twitch.yarrow?.sorte === 'langue'
    && tx(e, 'kestrel') === 'N°2 mondial' && tx(e, 'nadir') === 'N°3 mondial' && tx(e, 'vesna') === 'N°6 mondial'
    && e.ailleurs.sources['*']?.chaines === 16 && e.ailleurs.sources.English?.chaines === 7
    && e.top.zephyr === 'N°7 mondial' && e.top.tavor === null;
  const condC = (e) => JSON.stringify(e.ailleurs.portees) === '["*","English","Español","Deutsch"]'
    && e.demandes.Italiano === 0 && e.demandes.English > 0 && e.demandes.Deutsch > 0
    && Object.keys(e.ailleurs.marches || {}).sort().join() === '*,Deutsch,English,Español'
    && ['*', 'English', 'Español', 'Deutsch'].every((k) => e.ailleurs.sources[k]?.source === 'accueil' && e.ailleurs.sources[k]?.prouve);
  const pa = await ouvrir();
  const e1 = await jusqua(pa, (e) => condA(e) && condC(e) && /^Subathon/.test(tx(e, 'quinto') || ''));
  /* a) LE MONDE, PUIS LA VÔTRE, PUIS UNE AUTRE. aeltris, troisième en
     français, est neuvième de tout Twitch : le monde passe devant. tavor,
     hors du monde, garde sa place française ; brune aussi, qui parle
     anglais — la vôtre avant une autre. yarrow, hors du monde et anglaise,
     dit sa place en anglais — le nom de la langue, celui que le navigateur
     donne en français. kestrel, deuxième du monde ET en anglais, en
     co-stream : le monde passe devant le co-stream. Le co-stream est UNE
     place : nadir est troisième, pas quatrième. Une chaîne du Top 15
     lui-même dit sa place mondiale, qu'il n'écrit pas. Mutants — la place
     française avant le monde ; l'autre langue avant la vôtre ; le monde
     jamais demandé ; une place par chaîne, co-stream compris. */
  ok('a) « N°9 mondial » avant « N°3 en français », « N°4 en français » hors du monde, « N°6 en anglais » pour une chaîne anglaise ; un co-stream, une place ; le monde aussi sur le Top 15',
     condA(e1),
     JSON.stringify({ twitch: e1.twitch, top: e1.top, sources: e1.ailleurs.sources }));
  /* b) LEURS COULEURS : l'or des places pour une autre langue, un or plus
     chaud pour le monde. */
  ok('…le monde d\'un or plus chaud, une autre langue de l\'or des places',
     e1.twitch.aeltris?.couleur === 'rgb(255, 179, 92)' && e1.twitch.yarrow?.couleur === 'rgb(255, 214, 138)'
     && e1.twitch.tavor?.couleur === 'rgb(255, 214, 138)',
     JSON.stringify({ aeltris: e1.twitch.aeltris?.couleur, yarrow: e1.twitch.yarrow?.couleur, tavor: e1.twitch.tavor?.couleur }));
  /* c) TROIS LANGUES AU PLUS, LES PLUS NOMBREUSES. L'anglais, trois cartes ;
     l'espagnol, deux ; l'allemand et l'italien, une — le nom départage.
     L'italien n'est pas demandé, et quinto ne dit que son subathon. Le
     français, celui du Top 15, n'a pas de classement de plus. Mutants — le
     plafond levé ; les moins nombreuses d'abord ; la langue du Top 15
     comptée. */
  ok('c) trois langues au plus — les plus nombreuses à l\'écran, le nom à égalité — et le monde : l\'italien jamais demandé, le français pas deux fois',
     condC(e1),
     JSON.stringify(e1));
  /* c bis) DE FOND (4.33.0.10) : les places d'ailleurs complètent une
     étiquette, rien ne les attend à l'écran. Leurs classements — l'anglais,
     l'espagnol, l'allemand par le tag ; le monde par les catégories —
     partent en priorité basse ; celui du Top 15, le français, non. Mutant —
     le classement d'ailleurs créé sans `fond`. */
  const prio233 = await pa.evaluate(() => {
    const tag = (l) => window.__calls.filter((c) => (c.tagLangs || []).includes(l)).map((c) => c.prio);
    const descentes = window.__calls.filter((c) => !c.pourquoi && c.names.includes('TseCategoryTop'));
    return { fr: [...tag('Français'), ...descentes.filter((c) => c.langs.includes('fr')).map((c) => c.prio)],
             en: tag('English'), es: tag('Español'), de: tag('Deutsch'),
             monde: descentes.filter((c) => !c.langs.length).map((c) => c.prio),
             // Pour le rapport : chaque appel de catégories, sa langue et sa priorité.
             liste: window.__calls.filter((c) => c.names.some((n) => /^TseCategor/.test(n))).map((c) => [c.names.join('+'), c.langs.join(','), c.prio]) };
  });
  ok('c bis) les classements d\'ailleurs partent en priorité basse — trois langues et le monde ; celui du Top 15, non',
     prio233.fr.length >= 1 && prio233.fr.every((x) => x === null)
     && ['en', 'es', 'de', 'monde'].every((k) => prio233[k].length >= 1 && prio233[k].every((x) => x === 'low')), JSON.stringify(prio233));

  /* d) LA PULSATION (4.33.0.8 ; un rebond à la 4.33.0.6, une pulsation
     toutes les cinq secondes à la 4.33.0.7 — « c'est une pulsation infinie
     et plus discrète que j'aimerais : il faut que ce soit tout le temps en
     mouvement »). Chaque étiquette, sur nos cartes comme sur celles de
     Twitch, bat sans repos : elle grossit jusqu'à 1,06 fois sa taille et
     rapetisse jusqu'à la sienne, sur une période de deux secondes. Depuis
     son centre (4.33.0.9, « une pulsation centrée, et pas qui s'élargit sur
     le côté gauche ») : elle grossit autant de chaque côté, et au plus fort
     ses marges la tiennent dans sa vignette. Chacune a sa phase parmi cinq — un retard négatif
     d'un cinquième de période par phase, pour qu'aucune n'attende immobile —
     et les étiquettes d'une même peinture ne battent pas ensemble. Le
     subathon garde son clignotement, et bat avec. Lu sur les animations du
     document : celles des pseudo-éléments y sont. Mutants — une seule phase
     pour toutes ; le retard positif ; la pulsation absente des cartes de
     Twitch ; une pulsation immobile ; la pulsation des cinq secondes ;
     l'ancien rebond ; l'origine au bord droit ; l'ancienne amplitude. */
  const pulsation = await pa.evaluate(() => {
    const anims = document.getAnimations().filter((a) => a.animationName === 'tse-acc-etiq-pulsation');
    // Une place que le Top 15 ne montre pas (au-delà de ce que la largeur tient) ne se peint pas : on lit celles qui se voient (cf. e).
    return [...document.querySelectorAll('[data-tse-etiquette]')].filter((el) => el.checkVisibility()).map((el) => {
      const st = getComputedStyle(el, '::after');
      const a = anims.find((x) => x.effect.target === el && x.effect.pseudoElement === '::after');
      const images = a ? a.effect.getKeyframes().map((k) => k.transform || '') : [];
      const echelles = images.map((t) => Number((/^scale\(([\d.]+)\)$/.exec(t) || [0, NaN])[1]));
      const [ox, oy] = st.transformOrigin.split(' ').map(parseFloat);
      return { login: el.closest('[data-tse-cle]')?.dataset.tseCle || el.getAttribute('href'), twitch: !el.closest('#tse-accueil'),
               temps: el.getAttribute('data-tse-etiq-temps'), nom: st.animationName, duree: st.animationDuration, fois: st.animationIterationCount,
               retard: st.animationDelay, court: a ? a.playState : null, delai: a ? a.effect.getTiming().delay : null,
               images, plus: echelles.length && echelles.every(Number.isFinite) ? Math.max(...echelles) : null,
               moins: echelles.length && echelles.every(Number.isFinite) ? Math.min(...echelles) : null,
               origine: { centre: Math.abs(ox - parseFloat(st.width) / 2) <= 0.5, milieu: Math.abs(oy - parseFloat(st.height) / 2) <= 0.5, brut: st.transformOrigin, l: st.width, h: st.height },
               // Ses marges dans la vignette : à droite, et en bas (ou en haut, quand elle y monte).
               marges: { h: parseFloat(st.right), v: st.bottom === 'auto' ? parseFloat(st.top) : parseFloat(st.bottom) } };
    });
  });
  const bien = (r) => {
    const subathon = r.nom.startsWith('tse-acc-etiq-subathon, ');
    const t = Number(r.temps);
    // La phase : un retard négatif d'un cinquième de période (400 ms) par temps — « -1.2s » au troisième.
    const phase = `${-t * 400 / 1000}s`;
    return /^[0-4]$/.test(r.temps) && r.court === 'running' && r.delai === -t * 400 && r.plus === 1.06 && r.moins === 1
      && r.images.length === 3 && r.origine.centre && r.origine.milieu
      // Au plus fort, elle déborde de (1,06 − 1) / 2 de sa taille de chaque côté : moins que sa marge.
      && r.marges.h >= parseFloat(r.origine.l) * 0.03 && r.marges.v >= parseFloat(r.origine.h) * 0.03
      && (subathon ? r.nom === 'tse-acc-etiq-subathon, tse-acc-etiq-pulsation' && r.duree === '1.5s, 2s' && r.retard === `0s, ${phase}`
                   : r.nom === 'tse-acc-etiq-pulsation' && r.duree === '2s' && r.fois === 'infinite' && r.retard === phase);
  };
  const temps = new Set(pulsation.map((r) => r.temps));
  ok('d) chaque étiquette bat sans repos — elle grossit jusqu\'à 1,06 fois sa taille et rapetisse jusqu\'à la sienne, depuis son centre et dans sa vignette, une période de deux secondes, sans fin —, sur nos cartes comme sur celles de Twitch, le subathon avec son clignotement',
     pulsation.length >= 8 && pulsation.every(bien) && pulsation.some((r) => r.twitch) && pulsation.some((r) => !r.twitch)
     && pulsation.some((r) => r.nom.startsWith('tse-acc-etiq-subathon')),
     JSON.stringify(pulsation));
  ok('…chacune à sa phase parmi cinq, un retard négatif qui la suit : les étiquettes ne battent pas ensemble, et aucune n\'attend',
     temps.size >= 4, JSON.stringify([...temps]));
  /* Le mouvement lui-même, lu sur l'image, image après image, une période
     et un peu plus : la pastille d'aeltris grossit jusqu'à 1,06 et revient à
     sa taille, ne reste jamais deux cents millisecondes sur la même taille —
     elle ne s'arrête qu'à l'instant où elle change de sens —, et ne se
     déplace jamais. */
  const mouvement = await pa.evaluate(async () => {
    const el = document.querySelector('main a[data-a-target="preview-card-image-link"][href="/aeltris"]');
    let plus = 0, moins = Infinity, deplace = false, palier = 0, avant = null, depuis = performance.now();
    const t0 = performance.now();
    while (performance.now() - t0 < 2_400) {
      const m = getComputedStyle(el, '::after').transform;
      const v = m === 'none' ? [1, 0, 0, 1, 0, 0] : (m.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
      const t = performance.now();
      if (Math.abs(v[4]) > 0.01 || Math.abs(v[5]) > 0.01 || Math.abs(v[0] - v[3]) > 0.001) deplace = true;
      plus = Math.max(plus, v[0]);
      moins = Math.min(moins, v[0]);
      if (v[0] !== avant) { avant = v[0]; depuis = t; }
      palier = Math.max(palier, t - depuis);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { plus, moins, palier: Math.round(palier), deplace };
  });
  ok('…et elle bat tout le temps : la pastille grossit jusqu\'à 1,06, revient à sa taille, ne s\'arrête jamais deux cents millisecondes — sans se déplacer',
     mouvement.plus >= 1.05 && mouvement.plus <= 1.0601 && mouvement.moins <= 1.005 && mouvement.palier < 200 && !mouvement.deplace,
     JSON.stringify(mouvement));
  /* e) « LES ÉTIQUETTES PULSENT », COUPÉ : plus une étiquette ne bat, et le
     subathon clignote encore. Les étiquettes, elles, restent.
     UNE PLACE REPLIÉE GARDE SON ANIMATION TANT QU'ON NE LA REGARDE PAS. Depuis
     la 4.33.0.14, une place repliée porte hidden="until-found" — c'est-à-dire
     content-visibility: hidden, et non plus display: none, qui annulait ses
     animations. Chromium ne recalcule plus son style : l'animation qu'elle
     portait reste dans document.getAnimations() après la coupure, et n'en sort
     qu'au premier calcul de son style — une lecture, ou le dépli. Une place
     repliée avant d'avoir été stylée n'en a, elle, jamais eu. Rejoué dans une
     page nue, sous Chromium 153 : deux cartes qui battent, l'une repliée,
     l'option coupée — une animation reste, sur la repliée ; son style lu,
     « none », et plus aucune. Ici, brune, sixième du Top et repliée à
     1 600 px, a sa pastille peinte avant le repli ou après selon la course :
     l'ancienne lecture tombait une fois sur deux, sur un produit juste. On
     compte donc ce qui se peint ; puis, chaque étiquette lue, ce qui reste
     dans tout le document — repliées comprises, et qui doit être rien. */
  await pa.evaluate(() => window.tse.options.poser('accueilPulsation', false));
  await attendre(pa, () => (document.documentElement.getAttribute('data-tse-off') || '').split(' ').includes('accueilPulsation'), 3_000);
  const coupe = await pa.evaluate(() => {
    const pulsations = () => document.getAnimations().filter((a) => a.animationName === 'tse-acc-etiq-pulsation');
    const peintes = pulsations().filter((a) => !a.effect.target.closest('[hidden="until-found"]')).length;
    const noms = [...new Set([...document.querySelectorAll('[data-tse-etiquette]')].map((el) => getComputedStyle(el, '::after').animationName))].sort();
    return {
      pulsations: peintes, restantes: pulsations().length, noms,
      repliees: document.querySelectorAll('[hidden="until-found"] [data-tse-etiquette]').length,
      poses: document.querySelectorAll('[data-tse-etiquette]').length,
      quinto: getComputedStyle(document.querySelector('main a[data-a-target="preview-card-image-link"][href="/quinto"]'), '::after').animationName,
    };
  });
  ok('e) « Les étiquettes pulsent » coupé : plus une pulsation, les étiquettes restent, le subathon clignote encore',
     coupe.pulsations === 0 && coupe.restantes === 0 && coupe.noms.join() === 'none,tse-acc-etiq-subathon' && coupe.poses >= 8
     && coupe.quinto === 'tse-acc-etiq-subathon',
     JSON.stringify(coupe));

  /* f) LA BARRE SERT DÉJÀ LE MONDE : Top Chaînes ouvert, sans catégorie,
     toutes langues. Les places mondiales se lisent sur son classement, et
     celui de l'accueil ne marche plus. Mutant — le partage jamais vrai. */
  await pa.evaluate(() => window.tse.global.on());
  await attendre(pa, () => window.tse.accueil.rapport().etiquettes.ailleurs.sources['*']?.source === 'barre', 6_000);
  const { marches: { '*': m0 }, operations: { '*': o0 } } = (await lire(pa)).ailleurs;
  await wait(pa, 4_000);
  const e2 = await lire(pa);
  ok('f) la barre sert déjà le monde : la place se lit sur son classement, et celui de l\'accueil ne demande plus rien',
     e2.ailleurs.sources['*']?.source === 'barre' && e2.ailleurs.sources['*']?.prouve
     && e2.ailleurs.marches['*'] === m0 && e2.ailleurs.operations['*'] === o0
     && tx(e2, 'aeltris') === 'N°9 mondial' && e2.ailleurs.sources.English?.source === 'accueil'
     && e2.ailleurs.operations.English > 0,
     JSON.stringify({ m0, o0, ailleurs: e2.ailleurs, aeltris: tx(e2, 'aeltris') }));

  /* g) « TOUTES LES LANGUES » : le Top 15 EST le monde — sa place se dit
     « du Top 15 », et le monde n'a plus de classement à lui. Le français
     devient une autre langue : la plus nombreuse à l'écran, il prend la
     première, et l'allemand sort des trois. tavor, hors du monde, dit sa
     place en français ; brune, sa meilleure, en anglais. Mutant — le monde
     gardé. */
  await pa.evaluate(() => window.tse.options.poser('accueilTopLangue', 'toutes'));
  const condG = (e) => tx(e, 'aeltris') === 'N°9 du Top 15' && e.twitch.aeltris?.sorte === 'rang'
    && tx(e, 'tavor') === 'N°4 en français' && e.twitch.tavor?.sorte === 'langue' && tx(e, 'brune') === 'N°5 en anglais'
    && JSON.stringify(e.ailleurs.portees) === '["Français","English","Español"]' && !('*' in e.ailleurs.sources);
  const e3 = await jusqua(pa, condG);
  ok('g) « Toutes les langues » : « N°9 du Top 15 », plus de classement du monde à part ; le français devient une autre langue — « N°4 en français »',
     condG(e3),
     JSON.stringify({ twitch: e3.twitch, ailleurs: e3.ailleurs }));
  /* h) LE TOP 15 COUPÉ : aucune place, d'ici ni d'ailleurs, et plus un
     classement ne part. */
  await pa.evaluate(() => { window.tse.global.off(); window.tse.options.poser('accueilTop', false); });
  await attendre(pa, () => ![...document.querySelectorAll('[data-tse-etiq]')].some((n) => n.getClientRects().length && /^(rang|langue|monde)$/.test(n.getAttribute('data-tse-etiq'))), 5_000);
  const t0 = await pa.evaluate(() => window.__calls.filter((c) => c.names.some((n) => /^TseTagTop$|^TseCategories$|^TseCategoryTop$/.test(n))).length);
  await wait(pa, 3_000);
  const e4 = await lire(pa);
  const t1 = await pa.evaluate(() => window.__calls.filter((c) => c.names.some((n) => /^TseTagTop$|^TseCategories$|^TseCategoryTop$/.test(n))).length);
  ok('h) le Top 15 coupé : plus une place, ni d\'ici ni d\'ailleurs, et plus un classement demandé',
     e4.ailleurs.portees.length === 0 && Object.values(e4.twitch).every((x) => !/^(rang|langue|monde)$/.test(x.sorte || ''))
     && /^Subathon/.test(tx(e4, 'quinto') || '') && t1 === t0,
     JSON.stringify({ t0, t1, ailleurs: e4.ailleurs, twitch: e4.twitch }));
  await pa.close();

  /* i) UNE PLACE NE S'ÉCRIT QUE PROUVÉE. Le monde résolu mais pas complet —
     cent catégories au-dessus du seuil : kestrel y est deuxième, et ne le
     dit pas ; sa place en anglais, prouvée, se dit. Mutant — la complétude
     oubliée : « N°2 mondial ». */
  const pi = await ouvrir({ cats: 'fenetre' });
  await attendre(pi, () => {
    const a = window.tse.accueil.rapport().etiquettes.ailleurs;
    const t = (l) => document.querySelector(`main a[data-a-target="preview-card-image-link"][href="/${l}"]`)?.getAttribute('data-tse-etiquette');
    // Le Top 15 français et la place anglaise arrivent chacun à son heure : on attend les deux.
    // Le monde RÉSOLU : sans quoi « aucune place » ne dirait rien de la preuve.
    return a.sources['*']?.resolu && a.sources.English?.prouve && !!t('kestrel') && t('aeltris') === 'N°3 en français';
  }, 25_000);
  const e5 = await lire(pi);
  await pi.close();
  ok('i) le monde résolu mais pas complet ne dit aucune place — kestrel dit la sienne en anglais, prouvée',
     e5.ailleurs.sources['*']?.resolu === true && e5.ailleurs.sources['*']?.prouve === false
     && tx(e5, 'kestrel') === 'N°2 en anglais' && tx(e5, 'aeltris') === 'N°3 en français',
     JSON.stringify({ ailleurs: e5.ailleurs, twitch: e5.twitch }));

  /* j) UNE LANGUE QUE TWITCH NE FILTRE PAS LUI-MÊME. ulric parle italien
     ici, comme quinto : l'italien est la troisième langue. Twitch refuse son
     tag, et ne connaît pas son code de diffusion : le classement retombe sur
     les tags lus — un classement approché, que le rapport ne dit pas
     complet. Aucune place ne s'en écrit : quinto, qui n'a de place que
     dans celui-là, reste nue. Mutant — la complétude du rapport oubliée :
     « N°2 en italien », d'un classement approché. */
  const pj = await ouvrir();
  await pj.evaluate(() => {
    window.__fx.ulric = { ...window.__fx.ulric, tags: ['Italiano'] };
    window.__fx.quinto = { ...window.__fx.quinto, title: 'Direct quinto' };
    window.__cats[0].streams.find((x) => x.login === 'ulric').tags = ['Italiano'];
    window.__tagTop.Italiano = 'erreur';
  });
  await attendre(pj, () => {
    const a = window.tse.accueil.rapport().etiquettes.ailleurs;
    return a.marches.Italiano >= 2 && a.sources.Italiano?.resolu && a.sources.English?.prouve && a.sources['*']?.prouve;
  }, 20_000);
  await wait(pj, 1_000);
  const e6 = await lire(pj);
  await pj.close();
  ok('j) une langue que Twitch ne filtre pas lui-même — un classement approché — ne dit aucune place',
     JSON.stringify(e6.ailleurs.portees) === '["*","English","Español","Italiano"]' && e6.ailleurs.marches.Italiano >= 2
     && e6.ailleurs.sources.Italiano?.resolu === true && e6.ailleurs.sources.Italiano?.prouve === false
     && tx(e6, 'quinto') === null && tx(e6, 'yarrow') === 'N°6 en anglais',
     JSON.stringify({ ailleurs: e6.ailleurs, quinto: e6.twitch.quinto, yarrow: e6.twitch.yarrow }));
});

scenario('237. Vos rendez-vous — deux heures après son heure, sans la chaîne, le créneau quitte l\'accueil (4.33.0.12)', async () => {
  /* DEMANDÉ : « dans l'accueil, la section planning, si le streamer n'a
     toujours pas commencé son live après 2h sur son planning, retire-le ».
     Un créneau commencé sans la chaîne disait « pas encore en direct »
     jusqu'à sa FIN — une soirée entière pour un créneau de six heures.
     Trois créneaux commencés, une chaîne hors ligne chacun : dix minutes de
     retard (il reste), deux heures et cinq (il est parti), et un troisième
     à vingt-cinq secondes des deux heures, qui doit partir de lui-même, sans
     rechargement. L'agenda du panneau, lui, garde la semaine telle qu'elle
     était prévue. MIDI À L'ONGLET (cf. 221) : deux heures plus tôt, c'est
     encore aujourd'hui. */
  const decalage = 12 - new Date().getUTCHours() || 1;
  const fuseauMidi = decalage > 0 ? `Etc/GMT-${decalage}` : `Etc/GMT+${-decalage}`;
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: fuseauMidi });
  await ctx.addInitScript((rayons) => {
    try { localStorage.setItem('tse:roue', 'vu'); localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ }
    window.__accueil = { rayons };
  }, RAYONS_ACCUEIL);
  const p = await ctx.newPage();
  p.on('pageerror', erreurDePage);
  await p.route('https://www.twitch.tv/**', (route) => {
    const nom = route.request().url().split('/').pop().split('?')[0];
    if (nom.endsWith('.js')) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(nom) });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
  });
  await p.route('https://player.twitch.tv/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>x</body></html>' }));
  await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await p.goto('https://www.twitch.tv/');
  const { cobalt, j0 } = await decorEntier(p, async () => { await plateauAccueil(p); return p.evaluate(() => {
    const H = 3_600_000, M = 60_000, now = Date.now();
    const iso = (t) => new Date(t).toISOString();
    const A = {};
    const avec = (l, debut, titre) => {
      A[l] = { nom: l.charAt(0).toUpperCase() + l.slice(1), titre: '', videos: [], dernier: { id: 'd-' + l, fin: iso(now - 20 * H) },
               creneaux: [{ id: l + '1', debut: iso(debut), fin: iso(now + 3 * H), titre }] };
    };
    avec('cendre', now - 10 * M, 'Dix minutes de retard');
    avec('cobalt', now - 2 * H + 25_000, 'Bientôt deux heures');
    avec('braise', now - 2 * H - 5 * M, 'Deux heures passées');
    avec('aurore', now + 2 * H, 'Plus tard');
    window.__agenda = A;
    for (const l of Object.keys(A)) window.__addCard(l, '', '', false);
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return { cobalt: Date.parse(A.cobalt.creneaux[0].debut), j0: d.getTime() };
  }); });
  const lire = () => p.evaluate(() => {
    const r = document.querySelector('.tse-acc-rayon--rdv');
    return {
      montre: !!r && !r.hidden, maintenant: Date.now(),
      cartes: r ? [...r.querySelectorAll('.tse-acc-rdv:not(.tse-acc-rdv--attente)')].map((c) => ({
        cle: c.dataset.tseCle, reste: c.querySelector('.tse-acc-rdv-reste')?.textContent })) : [],
      rapport: window.tse.accueil.rapport().rdv,
    };
  });
  await attendre(p, () => window.tse.accueil.rapport().rdv.enCours === false
    && document.querySelectorAll('.tse-acc-rayon--rdv .tse-acc-rdv:not(.tse-acc-rdv--attente)').length >= 3, 20_000);
  const a = await lire();
  ok('a) dix minutes de retard et une heure cinquante-neuf : le créneau reste, « pas encore en direct » ; deux heures et cinq : il n\'y est pas',
     JSON.stringify(a.cartes.map((c) => c.cle)) === '["cobalt|cobalt1","cendre|cendre1","aurore|aurore1"]'
     && a.cartes.slice(0, 2).every((c) => c.reste === 'pas encore en direct') && a.maintenant < cobalt + 2 * 3_600_000,
     JSON.stringify(a));
  // Le cap des deux heures franchi, la page ouverte : le réveil de l'accueil repeint le rayon.
  await attendre(p, () => !document.querySelector('.tse-acc-rayon--rdv [data-tse-cle="cobalt|cobalt1"]'), 45_000);
  const b = await lire();
  ok('b) …et celui qui franchit les deux heures sous les yeux part de lui-même, sans rechargement — pas avant',
     JSON.stringify(b.cartes.map((c) => c.cle)) === '["cendre|cendre1","aurore|aurore1"]'
     && b.maintenant >= cobalt + 2 * 3_600_000,
     JSON.stringify({ b, cap: cobalt + 2 * 3_600_000 }));
  const semaine = await p.evaluate((d) => window.tse.panneau('semaine', { debut: d, fin: d + 86_400_000 }).entrees
    .filter((e) => e.type === 'prevu').map((e) => e.login).sort(), j0);
  ok('c) l\'agenda du panneau, lui, garde la journée telle qu\'elle était prévue : les quatre créneaux y sont',
     JSON.stringify(semaine) === '["aurore","braise","cendre","cobalt"]', JSON.stringify(semaine));
  await ctx.close();
});

scenario('238. L\'accueil à toutes les largeurs — le Top 15 rangé comme un rayon de Twitch, rien qui déborde (4.33.0.13)', async () => {
  /* SIGNALÉ, CAPTURE À L'APPUI : « le top 10 n'est pas responsive […] prends
     exemple sur une liste Twitch native ». Cinq places par rangée à toutes les
     largeurs : à 1 024 pixels, des places de 179 — « Depuis le début » sorti
     de sa carte —, à 375, de 49, et la page entière défilait de côté. Le Top
     15 prend la grille des rayons — celle que prennent aussi les rayons de
     Twitch (cf. RANGER) : une place de 290 pixels au moins, quatorze
     d'écart, cinq au plus. Sept largeurs, du grand écran au téléphone ; le
     Top déplié, « Depuis le début » sur chaque place.
     Mutants — cinq colonnes à toutes les largeurs (la grille d'avant) ; la
     grille sans plafond (six à 1 920) ; l'écart d'avant (seize pixels) ; le
     bouton laissé à sa largeur de contenu. */
  const page = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilUne: false } });
  await plateauAccueil(page, { archives: Object.fromEntries(TOP_ACCUEIL.map((l, i) => [l, { id: String(700 + i) }])) });
  await attendre(page, () => document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15
    && document.querySelectorAll('#tse-accueil .tse-acc-rayon--top .tse-acc-debut:not([hidden]):not([data-tse-reserve])').length === 15, 12_000);
  await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
  const COL_MIN = 290, ECART = 14;
  const voulues = (lw) => Math.min(5, Math.max(1, Math.floor((lw + ECART) / (COL_MIN + ECART))));
  const mesurer = () => page.evaluate(() => {
    const racine = document.getElementById('tse-accueil');
    const liste = racine.querySelector('.tse-acc-rayon--top .tse-acc-liste');
    const lr = liste.getBoundingClientRect();
    const boites = '.tse-acc-place, .tse-acc-carte, .tse-acc-rdv, .tse-acc-rayon';
    const debords = [];
    for (const el of racine.querySelectorAll('*')) {
      if (!el.getClientRects().length || el.closest('.tse-acc-ruban') || el.closest('[popover]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const boite = el.parentElement?.closest(boites);
      const B = (boite || racine).getBoundingClientRect();
      if (r.right > B.right + 0.5 || r.left < B.left - 0.5) debords.push((el.className || el.localName) + ' ' + Math.round(r.left) + '–' + Math.round(r.right));
    }
    const places = [...liste.children];
    const vues = places.filter((p) => !p.hidden);
    const debut = vues.map((p) => p.querySelector('.tse-acc-debut')).filter((d) => d && !d.hidden);
    return {
      lw: lr.width, cols: getComputedStyle(liste).gridTemplateColumns.split(/\s+/).filter((t) => /px$/.test(t)).length,
      ecart: getComputedStyle(liste).columnGap, vues: vues.length,
      lignes: new Set(vues.map((p) => Math.round(p.getBoundingClientRect().top))).size,
      placeMin: Math.min(...vues.map((p) => p.getBoundingClientRect().width)),
      nomsCoupes: vues.filter((p) => { const n = p.querySelector('.tse-acc-nom'); return n.scrollWidth > n.clientWidth + 1; }).length,
      debutDehors: debut.filter((d) => { const c = d.closest('.tse-acc-carte').getBoundingClientRect(), r = d.getBoundingClientRect();
        return r.right > c.right + 0.5; }).length,
      debutRegle: debut.length > 0 && debut.every((d) => getComputedStyle(d).maxWidth === '100%'
        && getComputedStyle(d.lastElementChild).textOverflow === 'ellipsis'),
      debords: debords.slice(0, 4), nDebords: debords.length,
      pageDeborde: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  const releves = {};
  for (const w of [1920, 1600, 1366, 1024, 768, 600, 375]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await wait(page, 500);
    releves[w] = await mesurer();
  }
  const R = Object.entries(releves);
  ok('a) autant de colonnes que la liste tient de places de 290 pixels, cinq au plus : 5 sur grand écran, 1 sur téléphone, et chaque largeur entre les deux',
     R.every(([, r]) => r.cols === voulues(r.lw)) && releves[1920].cols === 5 && releves[375].cols === 1
     && new Set(R.map(([, r]) => r.cols)).size >= 4,
     JSON.stringify(R.map(([w, r]) => [w, Math.round(r.lw), r.cols, voulues(r.lw)])));
  ok('…les écarts des autres rayons — quatorze pixels — et jamais une place plus étroite que 290, sauf sur une liste qui ne les a pas',
     R.every(([, r]) => r.ecart === ECART + 'px' && (r.placeMin >= COL_MIN - 0.5 || (r.cols === 1 && Math.abs(r.placeMin - r.lw) <= 0.5))),
     JSON.stringify(R.map(([w, r]) => [w, r.ecart, Math.round(r.placeMin)])));
  ok('b) dépliées, les quinze places en rangées pleines de la largeur — trois de cinq, cinq de trois —, aucun nom coupé',
     R.every(([, r]) => r.vues === 15 && r.lignes === Math.ceil(15 / r.cols) && r.nomsCoupes === 0),
     JSON.stringify(R.map(([w, r]) => [w, r.vues, r.lignes, r.nomsCoupes])));
  ok('c) rien ne sort de sa carte ni de son rayon, et la page ne défile jamais de côté — à aucune des sept largeurs',
     R.every(([, r]) => r.nDebords === 0 && !r.pageDeborde),
     JSON.stringify(R.filter(([, r]) => r.nDebords || r.pageDeborde).map(([w, r]) => [w, r.debords, r.pageDeborde])));
  ok('d) « Depuis le début » ne dépasse jamais sa carte : au plus sa largeur, et son libellé s\'abrège plutôt que de sortir',
     R.every(([, r]) => r.debutDehors === 0 && r.debutRegle), JSON.stringify(R.map(([w, r]) => [w, r.debutDehors, r.debutRegle])));
  // Replié : la première rangée seule, comme un rayon de Twitch — 1 à 5 sur grand écran, 1 à 3 sur un portable.
  await page.evaluate(() => document.querySelector('#tse-accueil .tse-acc-rayon--top .tse-acc-plus').click());
  const replie = {};
  for (const w of [1920, 1024, 375]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await wait(page, 500);
    replie[w] = await mesurer();
  }
  ok('e) replié, la première rangée seule, à chaque largeur — et le pliage suit la largeur qui change',
     Object.values(replie).every((r) => r.vues === r.cols && r.lignes === 1) && replie[1920].vues === 5 && replie[375].vues === 1,
     JSON.stringify(Object.entries(replie).map(([w, r]) => [w, r.cols, r.vues, r.lignes])));
  await page.close();
});

scenario('239. « À la une » — jamais de trou, toujours symétrique : la place qui manque se comble d\'un autre direct (4.33.0.13)', async () => {
  /* SIGNALÉ, CAPTURE À L'APPUI : « de temps en temps, "À la une" manque un
     live dans le carrousel […] il faut à tout prix un live s'il en manque un
     et que ce n'est pas symétrique ». Une carte au centre, une à sa gauche,
     deux à sa droite : une chaîne du carrousel ne pouvait pas se montrer —
     celle de la bannière, une chaîne hors ligne, une réponse qui ne vient
     pas —, ou le carrousel n'en portait que quatre.
     Une place par chaîne du carrousel, un nombre impair : le trou se comble
     d'un autre direct, à sa place ; d'abord le classement du Top, en direct
     d'après TseChannels, puis les suivies en direct. Le direct qui comble
     garde sa place ; il la rend quand la chaîne revient. Rien d'inventé :
     sans direct à mettre, le trou reste, et le rapport le dit.
     Mutants — le trou laissé ; le direct qui comble posé au bout plutôt qu'à
     la place du trou ; une chaîne du classement prise sans être en direct ;
     le carrousel pair laissé pair ; le direct qui comble changé à chaque
     peinture ; les directs qui comblent redistribués dans l'ordre des trous ;
     les suivies avant le Top. */
  const lire = (p) => p.evaluate(() => {
    const z = document.querySelector('#tse-accueil .tse-acc-rayon--une');
    const cartes = [...z.querySelectorAll('.tse-acc-carte')];
    const cles = cartes.map((c) => c.dataset.tseCle);
    const r = window.tse.accueil.rapport().une;
    const t = cles.indexOf(r.tete);
    const tete = cartes[t];
    const mx = (c) => { const b = c.getBoundingClientRect(); return b.left + b.width / 2; };
    return { ordre: t < 0 ? cles : [...cles.slice(t), ...cles.slice(0, t)], n: cles.length,
             gauche: tete ? cartes.filter((c) => mx(c) < mx(tete) - 1).length : null,
             droite: tete ? cartes.filter((c) => mx(c) > mx(tete) + 1).length : null,
             trous: r.trous, comblees: r.comblees, raisons: r.raisons };
  });
  /* a) LA BANNIÈRE DANS LE CARROUSEL, LE TOP EN MARCHE : korbek, la bannière,
     est la gauche du centre, et la seule suivie — seul le Top peut combler.
     L'extension lit la boucle depuis le centre, la droite, puis la gauche
     (cf. chainesCarrousel) : tessaly, orvik, marbek, solvane, korbek — la
     place de korbek est la dernière de la boucle.
     Son premier, zephyr, est hors ligne d'après TseChannels : il ne comble
     pas ; aldric, le suivant, en direct, si, à la place de korbek. Cinq
     cartes, deux de chaque côté. Au faux Twitch, TseChannels omet une chaîne
     du classement que `__fx` ne connaît pas : on pose celles qu'il faut. */
  const pa = await ouvrirAccueil({ visites: { korbek: [1, 2, 3] }, options: { accueilDebut: false },
                                   decor: { carrouselChaines: ['solvane', 'korbek', 'tessaly', 'orvik', 'marbek'] } });
  await plateauAccueil(pa, { suivies: { korbek: SUIVIES_ACCUEIL.korbek } });
  await pa.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx.zephyr = null;
    window.__fx.aldric = { id: '7101', createdAt: h(37), viewers: 37000, game: 'Just Chatting', tags: ['Français'], title: 'Direct aldric' };
  });
  await attendre(pa, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5
    && document.querySelectorAll('#tse-accueil .tse-acc-place:not(.tse-acc-place--attente)').length === 15, 12_000);
  await wait(pa, 600);
  const a1 = await lire(pa);
  ok('a) la place de la bannière comblée, à sa place, par le premier du Top EN DIRECT — aldric, zephyr étant hors ligne — : cinq cartes, deux de chaque côté du centre',
     JSON.stringify(a1.ordre) === '["tessaly","orvik","marbek","solvane","aldric"]' && a1.gauche === 2 && a1.droite === 2
     && a1.trous === 1 && a1.comblees === 1 && a1.raisons.banniere === 1, JSON.stringify(a1));
  /* b) IL GARDE SA PLACE : zephyr revient en direct — aldric n'est plus le
     premier du Top en direct —, le rayon ne bouge pas. */
  await pa.evaluate(() => { window.__fx.zephyr = { ...window.__fx.aldric, id: '7999', title: 'Direct zephyr' }; });
  await wait(pa, 2500);
  const b1 = await lire(pa);
  ok('b) le direct qui comble garde sa place quand le classement change : pas une carte de remplacée à chaque peinture',
     JSON.stringify(b1.ordre) === JSON.stringify(a1.ordre) && b1.comblees === 1, JSON.stringify(b1));
  /* c) UN TROU PLUS TÔT DANS LA BOUCLE, AU MILIEU : une suivie passe en
     direct, puis orvik, la droite du centre — deuxième de la boucle, bien
     avant korbek —, s'arrête. Sa place se comble, à l'endroit même, du
     premier du Top en direct qui n'est pas à l'écran — zephyr, et non
     nyxaria, la suivie : le Top d'abord —, et aldric GARDE la place de
     korbek : le trou nouveau ne le déplace pas. Elle revient : elle reprend
     sa place, zephyr s'en va, aldric reste. */
  await pa.evaluate(() => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx.nyxaria = { id: '11', createdAt: h(185), viewers: 18234, game: 'Elden Ring', tags: ['Français'], title: 'Boss final sans mourir' };
    window.__addCard('nyxaria', 'Elden Ring', '18234');
  });
  await attendre(pa, () => !!document.querySelector('.side-nav-card[data-tse-login="nyxaria"][data-tse-started-at]'), 8000);
  await wait(pa, 600);
  await pa.evaluate(() => { window.__orvik = window.__fx.orvik; window.__fx.orvik = null; });
  await attendre(pa, () => !document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="orvik"]'), 6000);
  await wait(pa, 600);
  const c1 = await lire(pa);
  await pa.evaluate(() => { window.__fx.orvik = window.__orvik; });
  await attendre(pa, () => !!document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="orvik"]'), 8000);
  await wait(pa, 600);
  const c2 = await lire(pa);
  ok('c) un trou plus tôt dans la boucle : comblé du Top avant les suivies, et le direct qui comblait garde SA place ; revenue, la chaîne reprend la sienne',
     JSON.stringify(c1.ordre) === '["tessaly","zephyr","marbek","solvane","aldric"]' && c1.gauche === 2 && c1.droite === 2
     && c1.trous === 2 && c1.comblees === 2 && c1.raisons.horsLigne === 1 && c1.raisons.banniere === 1
     && JSON.stringify(c2.ordre) === JSON.stringify(a1.ordre) && c2.comblees === 1, JSON.stringify({ c1, c2 }));
  /* c bis) SANS TOP EN DIRECT À METTRE, LES SUIVIES : zephyr et aldric
     s'arrêtent — la place de korbek se comble de nyxaria. */
  await pa.evaluate(() => { window.__fx.zephyr = null; window.__fx.aldric = null; });
  await attendre(pa, () => !document.querySelector('#tse-accueil .tse-acc-rayon--une [data-tse-cle="aldric"]'), 6000);
  await wait(pa, 600);
  const c3 = await lire(pa);
  ok('c bis) aucun direct du Top à mettre : la place se comble d\'une suivie en direct',
     JSON.stringify(c3.ordre) === '["tessaly","orvik","marbek","solvane","nyxaria"]' && c3.comblees === 1, JSON.stringify(c3));
  await pa.close();
  /* d) UN CARROUSEL DE QUATRE : une place de plus, au bout de la boucle —
     à la gauche du centre —, et le compte est impair. La bannière, korbek,
     n'est pas au carrousel, et c'est la suivie la plus regardée : elle n'est
     pas reprise pour autant — elle est déjà juste au-dessus. */
  const pd = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false },
                                   decor: { carrouselChaines: ['solvane', 'orvik', 'tessaly', 'marbek'] } });
  await plateauAccueil(pd);
  await attendre(pd, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 5, 12_000);
  await wait(pd, 600);
  const d1 = await lire(pd);
  ok('d) un carrousel de quatre : une cinquième place — la bannière n\'y est pas reprise —, et deux cartes de chaque côté du centre',
     d1.n === 5 && d1.gauche === 2 && d1.droite === 2 && d1.raisons.pair === 1 && d1.comblees === 1
     && JSON.stringify(d1.ordre.slice(0, 2)) === '["tessaly","marbek"]' && !d1.ordre.includes('korbek'), JSON.stringify(d1));
  await pd.close();
  /* e) RIEN D'INVENTÉ : le Top coupé, et pour suivie en direct la seule
     bannière. Le trou reste, et le rapport le dit. */
  const pe = await ouvrirAccueil({ visites: { korbek: [1] }, options: { accueilDebut: false, accueilTop: false },
                                   decor: { carrouselChaines: ['solvane', 'orvik', 'tessaly', 'korbek', 'marbek'] } });
  await plateauAccueil(pe, { suivies: { korbek: SUIVIES_ACCUEIL.korbek } });
  await attendre(pe, () => document.querySelectorAll('#tse-accueil .tse-acc-rayon--une .tse-acc-carte').length === 4
    && !!document.querySelector('#tse-accueil-heros .tse-acc-heros:not([hidden])'), 12_000);
  await wait(pe, 1500);
  const e1 = await lire(pe);
  ok('e) sans direct à mettre — le Top coupé, la bannière seule suivie en direct —, le trou reste : rien d\'inventé, et le rapport le compte',
     e1.n === 4 && e1.trous === 1 && e1.comblees === 0 && e1.raisons.banniere === 1, JSON.stringify(e1));
  await pe.close();
});
