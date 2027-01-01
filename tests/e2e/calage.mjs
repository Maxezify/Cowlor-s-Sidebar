// Le calage des streams entre eux : la sonde, l'écoute du son, les corrections,
// et tout ce qui doit les empêcher.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, SUPPORT } from '../support/banc.mjs';
import { browser, MOTEUR } from '../support/navigateur.mjs';
import { freshTwitch } from '../support/pages.mjs';
import { S_LECTEUR_SONDE } from '../support/sonde.mjs';

/* ═════════ LA SONDE DU MÊME INSTANT (4.24.0.11) ═══════════════════════════
   Le premier rapport réel de la 4.24.0.10 a donné UNE latence par tuile, lue
   à des instants différents. Cette sonde répond aux questions de l'étude :
     — S2 : des relevés SIMULTANÉS, demandés par la salle à toutes les tuiles
       d'un coup, et leur série ;
     — l'API réelle du lecteur : ses fonctions, le mode faible latence ;
     — deux déplacements tapés à la console, un recul et une avance, sur
       une tuile, notés au journal avec la latence du moment (les essais de
       vitesse et de pause, S3 et S4, sont partis en 4.24.0.21 : le lecteur
       remettait la vitesse à 1, et la pause le rechargeait) ;
     — S9 : le décalage mesuré par le SON, quand le même son passe dans deux
       streams.
   LE LECTEUR FACTICE est une CLASSE, comme celui de Twitch (ses méthodes sur
   le prototype), et il imite ce que les rapports réels ont montré : sa
   latence lue figée en pause (4.24.0.13) ; la vitesse posée par l'instance
   acceptée sans effet, celle de l'élément remise à 1 aussitôt (4.24.0.14) ;
   getSyncTime, l'heure de l'image jouée, arrondie à la seconde ; une coupure
   d'arrivée qui vide le tampon et fait plonger l'estimation. SON SON est lié
   à l'horloge : la même suite de salves (tranches de 30 ms d'amplitude
   pseudo-aléatoire), « bravo » 350 ms après « alpha » — et il SUIT LA TÊTE
   DE LECTURE : un recul, une pause, un saut le déplacent d'autant. L'écoute
   le cherche dans deux lecteurs, MUET pour l'un, comme dans la salle. « bravo » a en
   plus un AudioContext qui démarre suspendu, et que resume() ne relance
   qu'au bout de 2,5 s : le blocage de la lecture automatique, tel que mesuré
   sous Chromium — et une horloge audio qui part en retard. */
scenario('178. La sonde du même instant — relevés simultanés, recul et avance à la console, écoute du son', async () => {
  const lecteur = S_LECTEUR_SONDE();
  // La largeur de Twitch pour la barre, comme au 177 : sans elle, la barre
  // du faux page.html prend la place de la seconde tuile.
  const page = await freshTwitch(lecteur, [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const series = () => page.evaluate(() => window.tse.salle.series());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'bravo'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 6
    && !!window.tse.salle.rapport().lecteurApi, 20_000);
  const r1 = await rapport();
  const s1 = await series();

  /* LES RELEVÉS SIMULTANÉS : un tour par seconde, les réponses d'un même
     tour à quelques millisecondes les unes des autres, et l'écart calculé sur
     elles — 2,5 − 2 = 0,5 s à chaque tour. Mutants — l'heure des réponses
     jamais comparée ; l'écart hors des tours. */
  const simult = String(r1.instant?.simultaneiteMs || '').split(' · ').map(Number);
  ok('les relevés sont simultanés : la salle les demande à toutes les tuiles, qui répondent dans le même instant',
     r1.instant?.tours >= 6 && simult.length === 2 && simult.every(Number.isFinite) && simult[1] < 300
     && s1.ecarts.length >= 6 && s1.ecarts.every((x) => Math.abs(x.e - 0.5) < 0.02) && r1.ecartLatence === 0.5,
     JSON.stringify({ instant: { ...r1.instant, evenements: undefined }, ecarts: s1.ecarts.slice(-3), ecartLatence: r1.ecartLatence }));
  /* LA SÉRIE DE CHAQUE TUILE, et CE QUE LE LECTEUR OFFRE : ses fonctions,
     lues sur le prototype d'une classe, et le mode faible latence. Mutants —
     les propriétés propres seulement ; le mode jamais lu. */
  ok('chaque tuile a sa série, son mode faible latence, et l\'API de l\'instance est lue jusque dans son prototype',
     r1.tuiles.alpha?.serie?.n >= 6 && r1.tuiles.alpha.serie.latence === '2 · 2 · 2'
     && r1.tuiles.bravo?.serie?.tampon === '1.8 · 1.8 · 1.8'
     && r1.tuiles.alpha.faibleLatence === true && r1.tuiles.bravo.faibleLatence === false
     && r1.tuiles.alpha.serie.tampons.split(' ').every((x) => x === '1.8') && r1.instant.ecart4s === '0.5 · 0.5 · 0.5'
     && Array.isArray(r1.lecteurApi) && ['getLiveLatency', 'setPlaybackRate', 'isLiveLowLatency', 'pause'].every((n) => r1.lecteurApi.includes(n))
     && !r1.lecteurApi.includes('constructor') && r1.lecteurApiTotal === r1.lecteurApi.length
     && /setPlaybackRate ✓/.test(r1.leviers) && /setRebufferToLive ✗/.test(r1.leviers)
     && /setLiveSpeedUpRate ✓ · setLiveMaxLatency ✓ · getBufferedRanges ✓$/.test(r1.leviers),
     JSON.stringify({ alpha: r1.tuiles.alpha, bravo: { serie: r1.tuiles.bravo?.serie, faible: r1.tuiles.bravo?.faibleLatence },
                      api: r1.lecteurApi, leviers: r1.leviers }));

  /* UN RECUL À LA CONSOLE : une seconde sur « alpha », par l'instance. Sa
     latence prend la seconde et le calage du lecteur factice (0,3 s pour
     « alpha ») ; noté au journal, fini, et rien n'est un saut. Mutants — le
     recul envoyé à l'envers ; l'essai jamais noté. */
  await page.evaluate(() => window.tse.salle.recul('alpha', 1));
  await wait(page, 3000);
  const r2 = await rapport();
  const evts2 = Object.values(r2.instant?.evenements || {});
  ok('un recul d\'une seconde à la console : la latence la prend, calage compris, le journal le note, et ce n\'est pas un saut',
     r2.tuiles.alpha?.essai === 'recul 1 · instance · fini' && Math.abs(r2.tuiles.alpha.latence - 3.3) < 0.1
     && evts2.some((x) => /alpha · recul 1 · instance · latence/.test(x)) && evts2.some((x) => /alpha · fin de recul/.test(x))
     && r2.tuiles.alpha.serie.sauts === 0,
     JSON.stringify({ essai: r2.tuiles.alpha?.essai, latence: r2.tuiles.alpha?.latence, sauts: r2.tuiles.alpha?.serie?.sauts, evts2: evts2.slice(-4) }));

  /* UNE AVANCE À LA CONSOLE : une seconde sur « alpha », dans ses 1,8 s de
     tampon. Sa latence perd la seconde moins le calage d'une avance (0,25 s
     pour « alpha »). Mutant — l'avance envoyée comme un recul. */
  await page.evaluate(() => window.tse.salle.avance('alpha', 1));
  await wait(page, 3000);
  const r3 = await rapport();
  ok('une avance d\'une seconde à la console : la latence la perd, calage compris, et ce n\'est pas un saut',
     r3.tuiles.alpha?.essai === 'avance 1 · instance · fini' && Math.abs(r3.tuiles.alpha.latence - 2.55) < 0.1
     && r3.tuiles.alpha.serie.sauts === 0,
     JSON.stringify({ essai: r3.tuiles.alpha?.essai, latence: r3.tuiles.alpha?.latence, sauts: r3.tuiles.alpha?.serie?.sauts }));

  /* UN VRAI SAUT : la latence de « bravo » tombe de 1,2 s d'un coup — le
     lecteur qui revient au direct, sa position avançant d'autant. Noté,
     compté, et reconnu pour ce qu'il est à la position : un saut en AVANT de
     la lecture (4.24.0.14). Mutants — le saut jamais vu ; sa nature
     ignorée. */
  // Hors des 2,5 s qui suivent la fin d'un essai : on n'y juge aucun saut
  // (4.24.0.14).
  await wait(page, 2500);
  await cadre('bravo')?.evaluate(() => window.__sauter(1.2)).catch(() => null);
  await wait(page, 2500);
  const r4 = await rapport();
  const evts4 = Object.values(r4.instant?.evenements || {});
  ok('un saut de latence — le lecteur qui revient au direct — est noté au journal, compté, et lu à la position : la lecture a sauté en avant',
     r4.tuiles.bravo?.serie?.sauts === 1 && evts4.some((x) => /bravo · saut de latence 2\.5 → 1\.3 · avance · /.test(x))
     && r4.tuiles.bravo.serie.sautsNature === 'estimation 0 · calage 0 · avance 1 · inconnue 0',
     JSON.stringify({ sauts: r4.tuiles.bravo?.serie?.sauts, nature: r4.tuiles.bravo?.serie?.sautsNature, evts4: evts4.slice(-4) }));

  // Les bornes : la console refuse ce que le pont refuserait.
  const refus = await page.evaluate(() => [window.tse.salle.recul('alpha', 6), window.tse.salle.avance('alpha', 0),
    window.tse.salle.recul('inconnue', 1), window.tse.salle.recul('alpha', 'x')].map((x) => !!x.erreur));
  ok('la console refuse un recul ou une avance hors de 0,2–5 s, une tuile inconnue',
     refus.every(Boolean), JSON.stringify(refus));

  /* S9 — L'ÉCOUTE : le même son, 350 ms plus tard sur « bravo » — plus ce
     que sa tête de lecture a pris depuis sur celle d'« alpha » : « alpha »
     +0,55 s (le recul et l'avance, calages compris), « bravo » −1,2 s (le
     saut) ; « alpha » 1,4 s en retard, désormais. Les deux lecteurs capturés —
     « bravo » MUET —, le contexte suspendu de « bravo » relancé, et la
     corrélation qui retrouve ce décalage (alpha en avance) au pas de 10 ms
     près — sur les variations ; celle des niveaux, que ce signal ne
     départageait pas, est partie à l'audit (4.24.0.24). Le pic se juge par z, son écart au bruit des autres
     décalages : r varie de 0,4 à 0,8 d'un passage à l'autre selon la charge
     de la machine. Mutants — le signe inversé ; l'heure des blocs sans
     ancre (l'horloge de « bravo » part 2,5 s en retard) ; le contexte
     jamais relancé ; tout compté comme silence. */
  await page.evaluate(() => window.tse.salle.ecoute());
  await attendre(page, () => (window.tse.salle.rapport().ecoute?.calculs || 0) >= 2, 30_000);
  const r5 = await rapport();
  const paire = r5.ecoute?.paires?.['alpha~bravo'] || '';
  const decal = Number((/décalage (-?\d+) ms/.exec(paire) || [])[1]);
  const rr = Number((/ r (-?[\d.]+)/.exec(paire) || [])[1]);
  const zz = Number((/ z (-?[\d.]+)/.exec(paire) || [])[1]);
  const silence = (ch) => Number((/silence (\d+) %/.exec(r5.tuiles[ch]?.ecoute || '') || [])[1]);
  // Ce que chaque tête de lecture a pris depuis le début, en ms.
  const pris = async (ch) => Math.round(1000 * await cadre(ch).evaluate(() => {
    const l = window.__lecteur; l.maj(); return l.L - l.L0; }));
  const prevu = -350 + (await pris('alpha')) - (await pris('bravo'));
  ok('S9 : l\'écoute retrouve par le son le décalage entre deux tuiles — celui de leurs têtes de lecture, à 30 ms près —, muette comprise',
     Math.abs(prevu - 1400) <= 60 && Math.abs(decal - prevu) <= 30 && rr > 0.3 && zz > 5 && !/niveaux/.test(paire)
     && /^running · \d+ Hz/.test(r5.tuiles.alpha?.ecoute || '') && /^running · \d+ Hz/.test(r5.tuiles.bravo?.ecoute || '')
     && r5.tuiles.alpha.muet === false && r5.tuiles.bravo.muet === true
     && silence('alpha') < 50 && silence('bravo') < 50,
     JSON.stringify({ prevu, ecoute: r5.ecoute, alpha: r5.tuiles.alpha?.ecoute, bravo: r5.tuiles.bravo?.ecoute,
                      muets: [r5.tuiles.alpha?.muet, r5.tuiles.bravo?.muet] }));

  /* L'HORLOGE QUI SAUTE (4.24.0.31). Une horloge audio perd des
     échantillons quand son fil manque son rendez-vous — mesuré sous
     Chromium, cf. README : des marches de 10 à 300 ms, plusieurs par
     minute, sur une machine prise par à-coups —, et le son, lui, reste à
     l'heure. L'ancre, le plus petit écart sur dix à vingt secondes, gardait
     l'ancien : la tuile datait son son trop tôt d'autant pendant tout ce
     temps. On lit l'âge du bloc le plus récent de chaque tuile à chaque
     réponse — l'heure de la réponse moins celle que l'écoute lui donne :
     quelques dizaines de ms. D'abord UNE TÂCHE LONGUE de 3 s dans la page :
     les blocs s'y entassent, puis arrivent d'un coup — ce n'est pas une
     marche, aucune n'est suivie. Puis « bravo » perd 2 s d'échantillons :
     son son est daté 2 s trop tôt, l'ancre suit à la fin de la première
     seconde pleine qui suit, et l'âge est revenu avant 3,5 s ; le rapport
     dit la marche suivie. Les marches vraies de la machine peuvent s'y
     ajouter : on ne compte que celles de plus d'une seconde. Mutants — la
     marche jamais suivie ; jugée sur le premier bloc de la seconde, et non
     sur le plus petit écart ; le rapport muet. */
  await page.evaluate(() => {
    window.__ages = { alpha: [], bravo: [] };
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (d?.tse !== 'tse:salle-releve' || !Array.isArray(d.env) || !d.env.length || !Number.isFinite(d.t)) return;
      for (const ch of ['alpha', 'bravo']) {
        const f = document.querySelector(`.tse-salle__tuile[data-tse-salle-chaine="${ch}"] iframe`);
        if (f && e.source === f.contentWindow) window.__ages[ch].push([Date.now(), d.t - d.env[d.env.length - 1][0]]);
      }
    });
  });
  const ages = () => page.evaluate(() => window.__ages);
  const grandes = (h) => (/: (.*) ms$/.exec(h || '') || [, ''])[1].split(' · ').map((x) => Number(x)).filter((x) => x >= 1000);
  await wait(page, 3000);
  const tLongue = await page.evaluate(() => Date.now());
  await cadre('bravo')?.evaluate(() => { const t = Date.now(); while (Date.now() - t < 3000); }).catch(() => null);
  await wait(page, 4000);
  const r7 = await rapport();
  const a7 = await ages();
  const avantLongue = a7.bravo.filter(([t]) => t < tLongue);
  const apresLongue = a7.bravo.filter(([t]) => t >= tLongue + 5000);
  const formeHorloge = /^(sans marche|\d+ marches? suivies? : \+\d+( · \+\d+){0,3} ms)$/;
  ok('une tâche longue de 3 s dans la page n\'est pas une marche : l\'âge des blocs reste de quelques dizaines de ms, et aucune marche d\'une seconde n\'est suivie',
     avantLongue.length >= 2 && avantLongue.every(([, a]) => a >= 0 && a < 500) && apresLongue.length >= 1 && apresLongue.every(([, a]) => a >= 0 && a < 500)
     && formeHorloge.test(r7.tuiles.bravo?.horloge || '') && formeHorloge.test(r7.tuiles.alpha?.horloge || '')
     && !grandes(r7.tuiles.bravo.horloge).length && !grandes(r7.tuiles.alpha.horloge).length,
     JSON.stringify({ avantLongue: avantLongue.slice(-4), apresLongue, horloge: [r7.tuiles.alpha?.horloge, r7.tuiles.bravo?.horloge] }));

  const nNoeuds = await cadre('bravo')?.evaluate(() => window.__perdreTrames(2000)).catch(() => null);
  const tMarche = await page.evaluate(() => Date.now());
  await wait(page, 6000);
  const r8 = await rapport();
  const a8 = await ages();
  // Pour le détail : les réponses de la seconde qui suit, datées 2 s trop tôt tant que l'ancre n'a pas suivi.
  const juste = a8.bravo.filter(([t]) => t > tMarche && t <= tMarche + 1500);
  const ensuite = a8.bravo.filter(([t]) => t >= tMarche + 3500);
  const alphaEnsuite = a8.alpha.filter(([t]) => t >= tMarche);
  const marcheVue = grandes(r8.tuiles.bravo?.horloge);
  ok('l\'horloge audio de « bravo » perd 2 s : l\'ancre suit la marche, et son son est de nouveau daté à l\'heure avant 3,5 s — le rapport la dit, « alpha » n\'a rien vu',
     nNoeuds === 1 && ensuite.length >= 1 && ensuite.every(([, a]) => a >= 0 && a < 500)
     && marcheVue.length === 1 && marcheVue[0] >= 1950 && marcheVue[0] <= 2100
     && alphaEnsuite.length >= 1 && alphaEnsuite.every(([, a]) => a >= 0 && a < 500) && !grandes(r8.tuiles.alpha?.horloge).length,
     JSON.stringify({ nNoeuds, juste, ensuite, alphaEnsuite: alphaEnsuite.slice(-3), horloge: [r8.tuiles.alpha?.horloge, r8.tuiles.bravo?.horloge] }));

  /* ÉTEINTE, elle s'arrête dans chaque lecteur, et ses derniers résultats
     restent au rapport. Mutant — l'écoute qui ne s'éteint pas. */
  await page.evaluate(() => window.tse.salle.ecoute(false));
  await wait(page, 2200);
  const r6 = await rapport();
  ok('éteinte, l\'écoute s\'arrête dans chaque lecteur, et son dernier résultat reste au rapport',
     r6.ecoute?.actif === false && r6.tuiles.alpha?.ecoute === 'inactive' && r6.tuiles.bravo?.ecoute === 'inactive'
     && /décalage -?\d+ ms/.test(r6.ecoute?.paires?.['alpha~bravo'] || ''),
     JSON.stringify({ ecoute: r6.ecoute, alpha: r6.tuiles.alpha?.ecoute, bravo: r6.tuiles.bravo?.ecoute }));
  await page.close();
});

/* ═════════ LA CONSOLE PARTOUT, ET LE PROTOCOLE EN UNE COMMANDE (4.24.0.12) ═
   RAPPORT RÉEL : « tse is not defined ». La console était dans une iframe de
   la salle — un clic droit → Inspecter sur une tuile, un chat, le panneau —,
   où `tse` n'existait pas ; et l'exemple « '<chaîne>' » avait été recopié
   tel quel. Ce scénario tient les trois relais (tuile, chat, panneau), la
   tuile désignée sans nom ou par son numéro, les mesures que le rapport réel
   a appris à regarder, et la commande du calage par le son (4.24.0.21) — le
   protocole en une commande est parti avec l'alignement par l'horloge. */
scenario('179. La console partout, et la commande du calage par le son', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    // Joué dans chaque cadre, la page d'erreur du panneau comprise : elle n'a pas de stockage (cf. 122).
    if (window.top === window) localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const consoles = [];
  page.on('console', async (m) => {
    if (!m.text().startsWith('[tse]')) return;
    const args = await Promise.all(m.args().map((a) => a.jsonValue().catch(() => null)));
    consoles.push({ texte: m.text(), valeur: args[1] ?? null });
  });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'bravo', 'charlie'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 9, 20_000);
  const r0 = await rapport();

  /* CE QUE LE RAPPORT RÉEL A APPRIS À REGARDER. Une latence de 0 avant la
     lecture n'est pas une mesure — le rapport y voyait des sauts « 0 → 0 ».
     « charlie » ne remet sa latence à jour que toutes les deux secondes et
     dérive de −3 ms/s, comme le vrai lecteur : la cadence et la pente le
     disent. La part d'amont, et deux horloges de l'API lues à leur pente —
     getSyncTime arrondie à la seconde, comme la vraie (4.24.0.14) : sa pente
     sur neuf relevés tremble d'un pas quand l'un tombe sur une seconde
     ronde, d'où ±250 ms/s. Mutants — le 0 compté comme mesure ; la cadence,
     la pente, l'amont ; l'horloge jamais lue. */
  const evts0 = Object.values(r0.instant?.evenements || {});
  const pc = r0.tuiles.charlie?.serie?.penteMsS;
  const vitesseDe = (s) => Number((/· (-?[\d.]+)\/s$/.exec(s || '') || [])[1]);
  ok('la latence nulle d\'avant la lecture n\'est pas une mesure ; cadence, pente, amont et horloges de l\'API au rapport',
     !evts0.some((x) => /saut de latence 0 /.test(x)) && Number(r0.tuiles.alpha?.serie?.latence?.split(' · ')[0]) === 2
     && r0.tuiles.charlie?.serie?.majS === 2 && pc <= -2 && pc >= -4
     && r0.tuiles.alpha.serie.amont === '0.2 · 0.2 · 0.2' && r0.tuiles.bravo?.serie?.amont === '0.7 · 0.7 · 0.7'
     && Math.abs(vitesseDe(r0.tuiles.alpha.serie.sync) - 1000) < 250 && Math.abs(vitesseDe(r0.tuiles.alpha.serie.position) - 1) < 0.02,
     JSON.stringify({ evts0, alpha: r0.tuiles.alpha?.serie, charlie: r0.tuiles.charlie?.serie }));

  /* LA CONSOLE D'UNE TUILE : `tse.salle` y relaie à la salle, qui exécute
     sur CETTE tuile quand la commande n'en nomme pas — même la tuile du son —
     et renvoie sa réponse, affichée dans la console de la tuile. Mutants —
     pas de relais ; la tuile appelante ignorée. */
  const depuisBravo = await cadre('bravo')?.evaluate(() => ({ type: typeof window.tse?.salle?.recul,
    auto: typeof window.tse?.salle?.auto, vitesse: typeof window.tse?.salle?.vitesse, retour: window.tse.salle.recul(0.5) }))
    .catch((e) => String(e));
  await wait(page, 1600);
  const r1 = await rapport();
  const depuisAlpha = await cadre('alpha')?.evaluate(() => window.tse.salle.avance(0.5)).catch((e) => String(e));
  await wait(page, 1600);
  const r2 = await rapport();
  ok('dans la console d\'une tuile, tse.salle relaie à la salle, sur cette tuile, et la réponse y revient',
     depuisBravo?.type === 'function' && depuisBravo.auto === 'function' && depuisBravo.vitesse === 'undefined'
     && /envoyé à la salle/.test(depuisBravo.retour)
     && /^recul 0\.5 · instance/.test(r1.tuiles.bravo?.essai || '') && /^avance 0\.5 · instance/.test(r2.tuiles.alpha?.essai || '')
     && /envoyé à la salle/.test(depuisAlpha || '')
     && consoles.some((x) => x.valeur?.envoye === 'recul' && x.valeur?.chaine === 'bravo' && x.valeur?.secondes === 0.5),
     JSON.stringify({ depuisBravo, depuisAlpha, bravo: r1.tuiles.bravo?.essai, alpha: r2.tuiles.alpha?.essai, consoles }));

  /* UNE TUILE QUI NE PARLE PLUS DEPUIS UN LECTEUR (4.25.0.9) : la fenêtre de
     « bravo », mais l'origine de la page — un script qui aurait renvoyé la
     tuile ailleurs. La salle ne lui répond pas ; à la même demande venue de
     l'origine d'un lecteur, si — preuve que le message forgé l'atteint bien.
     On écoute dans la tuile ce que la salle lui renvoie, sur une commande
     qui ne change rien : `rapport`. Mutant — l'origine des tuiles plus
     vérifiée. */
  await cadre('bravo')?.evaluate(() => {
    window.__reponses = [];
    addEventListener('message', (e) => { if (e.data?.tse === 'tse:salle-console-reponse') window.__reponses.push(e.data.n); });
  });
  for (const [origin, n] of [['https://www.twitch.tv', 990], ['https://player.twitch.tv', 991]]) {
    await page.evaluate(([o, num]) => {
      const f = [...document.querySelectorAll('iframe[name="tse-salle"]')].find((x) => x.src.includes('channel=bravo'));
      // Firefox refuse au constructeur une fenêtre d'une autre origine : la source se pose après.
      window.dispatchEvent(Object.defineProperty(new MessageEvent('message', { origin: o,
        data: { tse: 'tse:salle-console', n: num, commande: 'rapport', args: [] } }), 'source', { value: f.contentWindow }));
    }, [origin, n]);
  }
  await wait(page, 600);
  const reponses = await cadre('bravo')?.evaluate(() => window.__reponses).catch((e) => String(e));
  ok('…mais une tuile qui ne parle plus depuis un lecteur n\'est plus écoutée ; depuis un lecteur, la même demande l\'est',
     JSON.stringify(reponses) === '[991]', JSON.stringify(reponses));

  /* LA CONSOLE D'UN CHAT : de même origine que la page, `tse` y est le sien.
     Mutant — rien de posé dans les chats. */
  const chat = page.frames().find((f) => f.name() === 'tse-salle-chat' && !f.isDetached());
  const depuisChat = chat ? await chat.evaluate(() => ({ meme: window.tse === window.top.tse,
    ouverte: window.tse?.salle?.rapport()?.ouverte })).catch((e) => String(e)) : 'pas de chat';
  ok('dans la console d\'un chat de la salle, tse est celui de la page', depuisChat?.meme === true && depuisChat.ouverte === true,
     JSON.stringify(depuisChat));

  /* LE PANNEAU : sa console relaie par le chemin de ses autres demandes, et
     la page n'y sert que les commandes de la sonde. Mutants — l'action
     absente ; une commande hors liste servie. */
  const panneau = await page.evaluate(async () => {
    // L'adresse du panneau, que bridge.js donne dans la vraie vie.
    window.postMessage({ tse: 'tse-url-res', url: 'chrome-extension://tse/panneau.html' }, '*');
    await new Promise((r) => setTimeout(r, 60));
    if (!document.getElementById('tse-incruste')) {
      document.getElementById('tse-roue').click();
      await new Promise((r) => setTimeout(r, 80));
    }
    const f = document.querySelector('.tse-incruste-frame');
    if (!f) return 'pas de cadre';
    // Sa fenêtre, tenue par une doublure de même origine (cf. 122).
    const doublure = document.body.appendChild(document.createElement('iframe'));
    doublure.hidden = true;
    const w = doublure.contentWindow;
    Object.defineProperty(f, 'contentWindow', { get: () => w });
    /* Ce que la page poste au cadre, lu à sa place : la réponse ne part que
       vers l'origine du panneau (cf. 122), que ce décor n'a pas chargé. */
    const recues = [];
    w.postMessage = (data) => { if (data && data.tse === 'tse-incruste-res') recues.push(data); };
    const demander = (id, arg) => window.dispatchEvent(new MessageEvent('message',
      { data: { tse: 'tse-incruste-req', id, action: 'salle', arg }, source: w, origin: 'chrome-extension://tse' }));
    demander(41, { commande: 'recul', args: [0.4] });
    demander(42, { commande: 'fermer', args: [] });
    demander(43, { commande: 'aligner', args: [false] });
    await new Promise((r) => setTimeout(r, 300));
    return recues.map((x) => ({ id: x.id, ok: x.ok, data: x.data }));
  });
  const p41 = Array.isArray(panneau) ? panneau.find((x) => x.id === 41) : null;
  const p42 = Array.isArray(panneau) ? panneau.find((x) => x.id === 42) : null;
  const p43 = Array.isArray(panneau) ? panneau.find((x) => x.id === 43) : null;
  ok('le panneau relaie les commandes de la sonde, et seulement elles — l\'alignement par l\'horloge n\'en est plus',
     p41?.ok === true && p41.data?.envoye === 'recul' && p41.data?.chaine === 'bravo' && p41.data?.secondes === 0.4
     && p42?.ok === true && /commande inconnue/.test(p42.data?.erreur || '') && (await rapport()).ouverte === true
     && p43?.ok === true && /commande inconnue/.test(p43.data?.erreur || ''),
     JSON.stringify(panneau));

  /* SANS NOM, PAR NUMÉRO, ET L'EXEMPLE RECOPIÉ : la tuile muette par défaut,
     la tuile de la touche 3, et une erreur qui liste les tuiles. Mutants —
     le nom exigé ; l'erreur muette sur les tuiles. */
  const top = await page.evaluate(() => ({
    sansNom: window.tse.salle.recul(0.3),
    exemple: window.tse.salle.recul('<chaîne>', 0.5),
    numero: window.tse.salle.recul(3, 0.4),
    vide: window.tse.salle.recul(),
  }));
  ok('sans nom, la tuile muette ; par numéro, celle de la touche ; un nom inconnu fait lister les tuiles',
     top.sansNom?.chaine === 'bravo' && top.numero?.chaine === 'charlie'
     && /« <chaîne> »/.test(top.exemple?.erreur || '') && /1 alpha, 2 bravo, 3 charlie/.test(top.exemple?.erreur || '')
     && /hors de 0\.2–5/.test(top.vide?.erreur || ''),
     JSON.stringify(top));
  await wait(page, 2500);

  /* LE CALAGE À LA CONSOLE (4.24.0.21) : auto(0.1) le lance — l'écoute
     allumée par lui, la référence la tuile qui a le son, la faible latence
     de « alpha » retirée ; un second auto() est refusé ; auto(false)
     l'arrête et éteint l'écoute qu'il avait allumée ; une échelle hors de
     0,05–1 est refusée. La salle fermée, il s'arrête avec elle. Mutants —
     l'écoute laissée allumée ; la faible latence jamais retirée ; la salle
     fermée qui l'oublie. */
  const lance = await page.evaluate(() => window.tse.salle.auto(0.1));
  const double = await page.evaluate(() => window.tse.salle.auto(0.1));
  const horsEchelle = await page.evaluate(() => window.tse.salle.auto(3));
  await attendre(page, () => /faible latence retirée/.test(Object.values(window.tse.salle.rapport().calage?.journal || {}).join(' | '))
    && window.tse.salle.rapport().tuiles.alpha?.faibleLatence === false, 10_000);
  const r3 = await rapport();
  const arret = await page.evaluate(() => window.tse.salle.auto(false));
  const r4 = await rapport();
  const arret2 = await page.evaluate(() => window.tse.salle.auto(false));
  const j3 = Object.values(r3.calage?.journal || {});
  ok('auto() lance le calage — l\'écoute, la référence du son, la faible latence retirée — et auto(false) l\'arrête, l\'écoute avec',
     /^démarré/.test(lance?.auto || '') && lance.echelle === 0.1 && /tourne déjà/.test(double?.erreur || '')
     && /hors de 0\.05–1/.test(horsEchelle?.erreur || '')
     && /^actif/.test(r3.calage?.etat || '') && r3.calage?.reference === 'alpha' && r3.calage?.origine === 'console'
     && r3.ecoute?.actif === true && /^\+\d+ s · début · référence alpha/.test(j3[0] || '')
     && j3.some((x) => /alpha : faible latence retirée/.test(x)) && /^alpha retirée à \+\d+ s · le lecteur dit non$/.test(r3.calage?.faibleLatence || '')
     && r3.tuiles.alpha?.faibleLatence === false
     && /^arrêté/.test(arret?.auto || '') && r4.calage?.etat === 'arrêté' && r4.ecoute?.actif === false
     && arret2?.auto === 'aucun en cours / none running',
     JSON.stringify({ lance, double, horsEchelle, c3: r3.calage, ecoute3: r3.ecoute?.actif, c4: r4.calage?.etat, ecoute4: r4.ecoute?.actif, arret2 }));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  await wait(page, 1500);
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 1500);
  const r5 = await rapport();
  ok('la salle fermée, le calage s\'arrête avec elle',
     r5.ouverte === false && r5.calage?.etat === 'arrêté : salle fermée', JSON.stringify(r5.calage));
  await page.close();
});

/* ═════════ CE QUE LE SECOND RAPPORT RÉEL A APPRIS À LA SONDE (4.24.0.13) ═
   Le second essai réel, protocole complet, a montré trois choses que la
   sonde lisait mal :
     — à la reprise d'une pause, le lecteur RECHARGE : sa position repart de
       zéro, et son tampon a été lu une fois à 174,42 s — plus que la latence,
       ce qui est impossible ;
     — en pause, il FIGE sa latence (trois faux sauts « 1.596 → 1.596 ») :
       le lecteur factice fige désormais la sienne, et le 178 le tient ;
     — l'écoute est passée de ~550 à ~1000 ms sans que la latence ne bouge :
       deux voix qui se croisent donnent deux pics, et l'historique n'en
       gardait qu'un.
   « duo1 » et « duo2 » sont deux co-streamers qui se parlent : chacun
   diffuse sa voix et celle de l'autre, 200 ms plus tard, et « duo2 »
   montre tout 350 ms plus tard. Deux pics, à −550 et −150 ; leur milieu est
   le vrai décalage.
   ET UN QUATRIÈME, trouvé ici : l'écoute démarre dans toutes les tuiles au
   même ordre, donc au même instant, et chaque capture commence par un bloc
   muet puis le son — un saut commun à toutes, que la corrélation prenait
   pour le son, à 0 ms (r 0,62, z 15). La capture ne compte plus qu'une
   seconde après son premier son. */
scenario('180. La sonde, après le second rapport réel — rechargement, tampon impossible, deux voix', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'bravo', 'charlie'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 6, 20_000);

  /* LE RECHARGEMENT : la position de « charlie » retombe à zéro, et son
     tampon est lu une fois à 174,42 s. Noté au journal, compté ; le tampon
     impossible écarté des chiffres ; la pente de la position prise depuis la
     remise à zéro. Mutants — le rechargement jamais vu ; le tampon impossible
     gardé ; la pente à travers la remise à zéro. */
  await cadre('charlie')?.evaluate(() => window.__recharger()).catch(() => null);
  await wait(page, 4500);
  const r1 = await rapport();
  const sc = r1.tuiles.charlie?.serie || {};
  const evts1 = Object.values(r1.instant?.evenements || {});
  const pente = Number((/· (-?[\d.]+)\/s$/.exec(sc.position || '') || [])[1]);
  ok('un rechargement se voit à la position, et le tampon impossible qu\'il fait lire est écarté',
     sc.rechargements === 1 && sc.aberrants === 1 && evts1.some((x) => /charlie · rechargement du lecteur \(position [\d.]+ → 0/.test(x))
     && Number(sc.tampon?.split(' · ')[2]) <= 1.8 && Number(sc.amont?.split(' · ')[0]) >= 0
     && Math.abs(pente - 1) < 0.05,
     JSON.stringify({ serie: sc, evts1: evts1.slice(-4) }));

  /* LES DÉPLACEMENTS, À LA CONSOLE D'UNE TUILE : relayés à la salle,
     exécutés sur la tuile d'où l'on tape. recul recule dans le tampon, par
     l'instance — et trois secondes de recul ne sont pas un rechargement,
     bien que la position recule de plus d'une seconde ; avance avance, mais
     jamais à moins d'une demi-seconde du bout du tampon (1,8 s ici : 2 s
     refusées, 1 s accordée). Bornés. Mutants — le recul sans ses bornes ;
     le recul pris pour un rechargement ; l'avance sans garde ; l'avance à
     l'envers. */
  const leviers = {
    recul: await cadre('bravo')?.evaluate(() => window.tse.salle.recul(3)).catch((e) => String(e)),
    ...(await page.evaluate(() => ({ loin: window.tse.salle.recul('bravo', 9) }))),
  };
  await wait(page, 2500);
  const rl = await rapport();
  const avTrop = await cadre('bravo')?.evaluate(() => window.tse.salle.avance(2)).catch((e) => String(e));
  await wait(page, 1500);
  const posAvant = await cadre('bravo')?.evaluate(() => window.__lecteur.getPosition());
  const avance = await cadre('bravo')?.evaluate(() => window.tse.salle.avance(1)).catch((e) => String(e));
  await wait(page, 1500);
  const posApres = await cadre('bravo')?.evaluate(() => window.__lecteur.getPosition());
  const ra = await rapport();
  const evtsA = Object.values(ra.instant?.evenements || {});
  ok('à la console d\'une tuile, recul recule et avance avance dans le tampon — bornés, gardés',
     /envoyé à la salle/.test(leviers.recul || '') && /hors de 0\.2–5/.test(leviers.loin?.erreur || '')
     && rl.tuiles.bravo?.essai === 'recul 3 · instance · fini' && rl.tuiles.bravo.serie?.rechargements === 0
     && /envoyé à la salle/.test(avTrop || '') && /envoyé à la salle/.test(avance || '')
     && evtsA.some((x) => /bravo · avance 2 · refusé : tampon 1\.8 s/.test(x))
     && ra.tuiles.bravo?.essai === 'avance 1 · instance · fini' && Math.abs(posApres - posAvant - 2.5) < 0.3,
     JSON.stringify({ leviers, bravo: rl.tuiles.bravo?.essai, rechargements: rl.tuiles.bravo?.serie?.rechargements, avTrop, avance,
                      bravoAvance: ra.tuiles.bravo?.essai, posAvant, posApres, evtsA: evtsA.slice(-6) }));

  /* UNE PAUSE À LA MAIN, hors de tout essai : la latence de « alpha » lue
     figée, puis plus grande de la durée de la pause à la reprise. Ni l'une ni
     l'autre n'est un saut : on ne juge que les secondes de lecture. Mutant —
     un saut jugé en pause. */
  await wait(page, 1200);
  const sautsAvant = (await rapport()).tuiles.alpha?.serie?.sauts;
  await cadre('alpha')?.evaluate(() => window.__lecteur.pause()).catch(() => null);
  await wait(page, 2500);
  await cadre('alpha')?.evaluate(() => window.__lecteur.play()).catch(() => null);
  await wait(page, 2500);
  const rp = await rapport();
  ok('une pause à la main, et sa reprise plus loin du direct, ne sont pas des sauts de latence',
     Number.isFinite(sautsAvant) && rp.tuiles.alpha?.serie?.sauts === sautsAvant && rp.tuiles.alpha.lecture === true
     && rp.tuiles.alpha.latence > 4.3,
     JSON.stringify({ sautsAvant, sauts: rp.tuiles.alpha?.serie?.sauts, lecture: rp.tuiles.alpha?.lecture, latence: rp.tuiles.alpha?.latence }));

  /* DEUX VOIX. L'écoute sur « duo1 » et « duo2 » : chaque calcul garde ses
     deux pics, le poids du second, son z et l'attendu ; les deux groupes
     stables donnent −550 et −150, et leur milieu, −350 — pas 0. Six calculs :
     sur trois, même ce son-là manque la seconde voix une fois sur cent
     (simulé) ; sur six, 3 999 fois sur 4 000, et avec huit valeurs au moins
     dans les deux groupes. Mutants — le second pic perdu ; le milieu faux ;
     les groupes coupés au mauvais endroit ; l'amorce de la capture comptée.
     DEPUIS LA 4.24.0.15, des FENÊTRES DISJOINTES seulement : deux calculs
     voisins partagent les trois quarts de leur son. Quatorze calculs (une
     paire), soit quatre fenêtres de vingt secondes qui ne se chevauchent
     pas ; les deux voix dans la plupart. Et « foxtrot », dont le son n'a rien
     de commun : « non ». AU BORD, deux cas : « golf », 5,5 s plus tard sans
     que la latence le dise — écarté, « non » ; « hotel », 5,5 s plus tard, et
     sa latence aussi — gardé, « oui », un pic stable à −5500. L'horloge de la
     tête de lecture n'y est plus depuis l'audit (4.24.0.24) : la latence
     suffit, et aucun calcul ne porte plus de « sync ».
     Mutants — les fenêtres qui se chevauchent comptées ; le verdict du son
     commun faux ; le bord jamais écarté, ou toujours. */
  await page.evaluate(() => window.tse.salle.ouvrir('duo1', 'duo2', 'foxtrot', 'golf', 'hotel'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 3, 20_000);
  await page.evaluate(() => window.tse.salle.ecoute());
  await attendre(page, () => (window.tse.salle.rapport().ecoute?.calculs || 0) >= 56, 150_000);
  const r2 = await rapport();
  const pics = r2.ecoute?.pics?.['duo1~duo2'] || '';
  const nb = (re) => Number((re.exec(pics) || [])[1]);
  const [pa, pb] = [nb(/stables : (-?\d+) ms/), nb(/ et (-?\d+) ms/)];
  const milieu = nb(/milieu (-?\d+) ms/), demi = nb(/demi-écart (-?\d+) ms/);
  // Les valeurs des deux groupes : quatre fenêtres disjointes, et le second
  // pic compté dans la plupart — premiers pics seuls, on n'en aurait que
  // quatre au plus.
  const valeurs = nb(/stables : -?\d+ ms \((\d+)\)/) + nb(/ et -?\d+ ms \((\d+)\)/);
  const fenetres = nb(/· (\d+) fenêtres? disjointes?/);
  const hist = r2.ecoute?.historique?.['duo1~duo2'] || '';
  const commun = r2.ecoute?.commun || {};
  ok('deux voix qui se croisent : deux pics stables, à −550 et −150 ms, dont le milieu est le vrai décalage — en fenêtres disjointes',
     /^deux pics stables/.test(pics) && Math.abs(pa + 550) <= 30 && Math.abs(pb + 150) <= 30
     && Math.abs(milieu + 350) <= 30 && Math.abs(demi - 200) <= 30 && valeurs >= 6 && fenetres >= 3 && fenetres <= 4
     && hist.split(' · ').length >= 14 && hist.split(' · ').every((h) => /^-?\d+ \(-?\d+ \d+ %\) z [\d.]+ att -?\d+$/.test(h)),
     JSON.stringify({ pics, hist, paire: r2.ecoute?.paires?.['duo1~duo2'] }));
  const picsH = r2.ecoute?.pics?.['duo1~hotel'] || '', picsG = r2.ecoute?.pics?.['duo1~golf'] || '';
  /* JAMAIS « OUI » pour « foxtrot », et non plus toujours « non » (4.33.0.30),
     comme au 196 : un seul pic de bruit se retrouve dans les trois ou quatre
     calculs qui partagent ce morceau de son, et trois sur quatorze font déjà
     « incertain » — vu une fois sur soixante et une sur GitHub, 3180 ms trois
     calculs de suite. Le « non » se prouve sur « golf », juste après : son
     pic, au bord, est toujours le même. */
  ok('le son commun : « oui » pour les deux voix, jamais pour un stream qui n\'en partage aucun',
     /^oui · \d+ calculs sur \d+ tiennent hors du bord$/.test(commun['duo1~duo2'] || '')
     && /^(non|incertain) · \d+ calculs sur \d+ tiennent hors du bord$/.test(commun['duo1~foxtrot'] || ''),
     JSON.stringify({ commun, histF: r2.ecoute?.historique?.['duo1~foxtrot'] }));
  ok('au bord des ±6 s, un pic est écarté si la latence ne l\'attend pas, gardé si elle l\'attend',
     /^non · \d+ calculs sur \d+ tiennent hors du bord$/.test(commun['duo1~golf'] || '')
     && /· \d+ au bord écartés?$/.test(picsG) && !/: -5\d{3} ms/.test(picsG)
     && /^oui · \d+ calculs sur \d+ tiennent hors du bord$/.test(commun['duo1~hotel'] || '')
     && /^un pic stable : -\d+ ms \(\d+\)/.test(picsH) && Math.abs(Number((/: (-?\d+) ms/.exec(picsH) || [])[1]) + 5500) <= 30,
     JSON.stringify({ golf: [commun['duo1~golf'], picsG], hotel: [commun['duo1~hotel'], picsH],
                      histG: r2.ecoute?.historique?.['duo1~golf'], histH: r2.ecoute?.historique?.['duo1~hotel'] }));

  await page.close();
});

/* ═════════ CE QUE LES TROISIÈME À CINQUIÈME RAPPORTS RÉELS ONT APPRIS ═════
   Le troisième essai réel (4.24.0.14) : une tuile recevait sa vidéo par
   à-coups — trois secondes sans rien, toutes les 76 à 80 s — et son
   estimation de latence plongeait alors ; un faux saut juste après un recul ;
   le journal dans le désordre.
   Le quatrième et le cinquième (4.24.0.15) : une chaîne qui ne remet sa
   latence à jour que toutes les QUATRE secondes ; un lecteur qui rattrape de
   lui-même, à 1,03 ; des « sauts » qui n'étaient que des latences déjà
   reconnues fausses ; l'horloge, la latence et le son commun qui suivent
   chaque déplacement. L'alignement par l'horloge qu'ils ont fondé, et le
   protocole 4 qui l'éprouvait, sont partis en 4.24.0.21. */
scenario('181. La sonde, après les rapports réels — coupures, cadence, rattrapages', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  await page.evaluate(() => window.tse.salle.ouvrir('alpha', 'echo', 'charlie', 'delta'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 8, 20_000);

  /* UNE COUPURE D'ARRIVÉE sur « echo » (latence 3,6 s, tampon 3,2 s), comme
     au rapport réel : trois secondes sans vidéo, le tampon qui fond d'une
     seconde par seconde puis se remplit d'un coup, et l'estimation qui plonge
     à 1,6 s deux secondes durant, la lecture continuant. Une coupure notée et
     comptée ; la latence tenue pour incohérente, pas le tampon ; et AUCUN
     saut (4.24.0.15) — au cinquième rapport réel, les quatre « sauts »
     d'une tuile étaient ces plongées, aller et retour ; l'amont sans elles.
     Mutants — la coupure jamais vue ; la faute toujours au tampon ; un saut
     jugé sur une latence incohérente ; l'amont avec elle. */
  await cadre('echo')?.evaluate(() => window.__coupure(3)).catch(() => null);
  await wait(page, 7000);
  const r1 = await rapport();
  const se = r1.tuiles.echo?.serie || {};
  const evts1 = Object.values(r1.instant?.evenements || {});
  const duree = Number((/au moins ([\d.]+) s/.exec(se.coupuresDetail || '') || [])[1]);
  ok('une coupure d\'arrivée est vue au tampon, la plongée de la latence qui la suit tenue pour incohérente — et pour aucun saut',
     se.coupures === 1 && duree >= 1.9 && duree <= 3.1
     && evts1.some((x) => /echo · coupure d'arrivée : au moins [\d.]+ s sans vidéo \(tampon [\d.]+ → [\d.]+\)/.test(x))
     && se.latencesIncoherentes >= 1 && se.latencesIncoherentes <= 2 && se.aberrants === 0
     && se.sauts === 0 && se.sautsNature === 'estimation 0 · calage 0 · avance 0 · inconnue 0'
     && !evts1.some((x) => /echo · saut de latence/.test(x))
     && Number(se.amont?.split(' · ')[0]) >= 0.3,
     JSON.stringify({ serie: { ...se, valeurs: undefined }, evts1: evts1.slice(-8) }));

  /* PAS DE SAUT JUSTE APRÈS UN ESSAI : « charlie » ne remet sa latence à jour
     que toutes les deux secondes — au premier relevé de chaque tranche. Un
     recul d'une seconde lancé sitôt ce relevé-là reçu, fini une demi-seconde
     plus tard : la mise à jour suivante tombe deux relevés après, hors de
     l'essai — la règle d'avant y voyait un saut, à coup sûr.
     À LA CADENCE DE LA TUILE (4.24.0.15). Une chaîne du quatrième rapport
     réel ne remettait sa latence à jour que toutes les QUATRE secondes, à un
     instant qui ne doit rien aux relevés : l'effet d'un recul peut n'y
     paraître que 3,5 s après la fin de l'essai — hors des 2,5 s d'avant. Le
     lecteur factice met la sienne à jour au relevé même ; « delta » le fait
     toutes les CINQ secondes, ce qui reproduit ce pire cas. Les latences :
     2,2 s, plus le recul, plus le calage (0,15 s), moins la dérive. Mutants
     — la fenêtre après l'essai oubliée ; la fenêtre fixe, sans la
     cadence. */
  const sautsAvant = (await rapport()).tuiles;
  const reculerApresMaj = (ch, pas) => page.evaluate(async ([ch, pas]) => {
    const tranche = Math.ceil(Date.now() / pas) * pas;
    await new Promise((res) => {
      const i = setInterval(() => {
        const s = window.tse.salle.series().tuiles[ch];
        if (s.length && s[s.length - 1].t >= tranche) { clearInterval(i); res(); }
      }, 10);
    });
    return window.tse.salle.recul(ch, 1);
  }, [ch, pas]);
  await reculerApresMaj('charlie', 2000);
  await reculerApresMaj('delta', 5000);
  await wait(page, 9000);
  const r2 = await rapport();
  const evts2 = Object.values(r2.instant?.evenements || {});
  ok('un recul n\'est pas un saut, même quand le lecteur ne met sa latence à jour que toutes les deux, ou cinq, secondes',
     ['charlie', 'delta'].every((ch) => Number.isFinite(sautsAvant[ch]?.serie?.sauts)
       && r2.tuiles[ch]?.serie?.sauts === sautsAvant[ch].serie.sauts && r2.tuiles[ch].essai === 'recul 1 · instance · fini'
       && Math.abs(r2.tuiles[ch].latence - 3.3) < 0.2)
     && r2.tuiles.delta.serie.majS === 5,
     JSON.stringify({ charlie: [sautsAvant.charlie?.serie?.sauts, r2.tuiles.charlie?.serie?.sauts, r2.tuiles.charlie?.essai, r2.tuiles.charlie?.latence],
                      delta: [sautsAvant.delta?.serie?.sauts, r2.tuiles.delta?.serie?.sauts, r2.tuiles.delta?.essai, r2.tuiles.delta?.latence,
                              r2.tuiles.delta?.serie?.majS], evts2: evts2.slice(-8) }));

  /* LES RATTRAPAGES DU LECTEUR (4.24.0.15) : « alpha », jamais déplacé, passe
     de lui-même à 1,03 six secondes — comme la tuile de référence du
     quatrième rapport réel, treize secondes durant ; « charlie », reculé
     plus haut, de même. Chacun compté, avec sa durée, sa vitesse, sa latence
     avant et après, ce que la vitesse devait lui faire perdre (−0,18 s), et
     pour le second : « après déplacement ». Ni l'un ni l'autre n'est un
     saut. Mutants — le rattrapage jamais vu, ou jamais fini ; l'attendu au
     mauvais signe ; la tuile déplacée jamais marquée. */
  await cadre('alpha')?.evaluate(() => window.__rattraper(1.03, 6)).catch(() => null);
  await cadre('charlie')?.evaluate(() => window.__rattraper(1.03, 6)).catch(() => null);
  await wait(page, 9000);
  const rr = await rapport();
  const [ra, rc] = [rr.tuiles.alpha?.serie || {}, rr.tuiles.charlie?.serie || {}];
  const evtsR = Object.values(rr.instant?.evenements || {});
  const attR = Number((/attendu (-?[\d.]+) s/.exec(ra.rattrapagesDetail || '') || [])[1]);
  const durR = Number((/^([\d.]+) s à/.exec(ra.rattrapagesDetail || '') || [])[1]);
  ok('un rattrapage du lecteur est compté — sa durée, sa vitesse, sa latence avant et après, l\'attendu — et dit s\'il suit un déplacement',
     ra.rattrapages === 1 && /^[\d.]+ s à 1\.03 · 2 → 1\.8\d* \(attendu -0\.\d+ s\)$/.test(ra.rattrapagesDetail || '')
     && Math.abs(durR - 6) <= 1.1 && Math.abs(attR + 0.18) <= 0.035 && ra.deplacee === false && ra.sauts === 0
     && rc.rattrapages === 1 && /^[\d.]+ s à 1\.03 · [\d.]+ → [\d.]+ \(attendu -0\.\d+ s\) · après déplacement$/.test(rc.rattrapagesDetail || '')
     && rc.deplacee === true
     && evtsR.some((x) => /alpha · rattrapage du lecteur : [\d.]+ s à 1\.03, latence 2 → 1\.8\d* \(attendu -0\.\d+ s\)/.test(x)),
     JSON.stringify({ alpha: [ra.rattrapages, ra.rattrapagesDetail, ra.deplacee, ra.sauts], charlie: [rc.rattrapages, rc.rattrapagesDetail, rc.deplacee],
                      evtsR: evtsR.slice(-6) }));

  /* LE JOURNAL, DANS L'ORDRE : des clés à trois chiffres — « 10 » était une
     clé numérique, rangée avant « 01 » —, et des latences au millième. Dix
     événements au moins, sans quoi deux chiffres suffiraient : l'écoute
     allumée et éteinte trois fois de plus. Mutant — les clés à deux
     chiffres. */
  await page.evaluate(() => { for (let i = 0; i < 3; i++) { window.tse.salle.ecoute(); window.tse.salle.ecoute(false); } });
  const ev = (await rapport()).instant?.evenements || {};
  const cles = Object.keys(ev);
  const temps = Object.values(ev).map((x) => Number((/^\+([\d.]+) s/.exec(x) || [])[1]));
  ok('le journal s\'imprime dans l\'ordre, ses latences au millième',
     cles.length >= 10 && cles.every((k, i) => k === String(i + 1).padStart(3, '0'))
     && temps.every((x, i) => i === 0 || x >= temps[i - 1]) && !Object.values(ev).some((x) => /latence -?\d+\.\d{4,}/.test(x)),
     JSON.stringify({ cles: cles.slice(0, 12), temps: temps.slice(0, 12) }));
  await page.evaluate(() => window.tse.salle.fermer());
  await wait(page, 1500);

  await page.close();
});

/* ═════════ LE CALAGE PAR LE SON (4.24.0.21) ═══════════════════════════════
   Au quatorzième rapport réel, l'horloge se trompait de 4,6 s sur le
   décalage que le son mesurait — et que l'œil voyait —, et le pilote
   d'avant alignait sur elle : quatre secondes d'écart, dix minutes durant.
   Désormais le son seul décide, la tuile en avance recule, et une salle
   calée ne bouge plus. Ici à l'échelle 0,1 : trois calculs nets exigés,
   une fenêtre de huit. L'écoute garde son pas — un calcul toutes les cinq
   secondes. */
scenario('182. Le calage par le son — l\'horloge se trompe de deux secondes, le son seul décide, et la salle calée ne bouge plus', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  // Les corrections, sans leur heure : « quebec en retard de … → xray recule de … ».
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const voixDe = (x) => [...String((/voix (.*) · \d+ calculs nets$/.exec(x || '') || [, ''])[1]).matchAll(/([+−-]?\d+) \(\d+\)/g)]
    .map((m) => Number(m[1].replace('−', '-')));

  /* OÙ SONT VRAIMENT LES DEUX PLUS HAUTES VOIX. Le son n'entend pas toujours
     la première — quatre minutes sans elle au banc complet, dix sur une
     machine de GitHub —, et caler sur celle du milieu est alors ce qu'il
     faut faire : le banc exigeait la première, et attendait pour rien. Le
     faux lecteur, lui, sait : elles passent 3,87 et 4,18 s après celles de
     « xray », plus ce que chacun a pris de latence depuis le début — un
     recul, une chute. En ms : positif, « quebec » en avance. */
  const latencePrise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  const vraies = async () => {
    const q = await latencePrise('quebec'), x = await latencePrise('xray');
    return q == null || x == null ? [] : [3870, 4180].map((voix) => Math.round(-(voix + q - x)));
  };
  // Celle qui tombe juste, à moins de 0,15 s : 0 la plus haute, 1 celle du milieu, −1 aucune.
  const juste = (voix) => voix.findIndex((ms) => Math.abs(ms) < 150);
  // Attendre, côté banc : le calage dit « calée », une de ces voix l'est vraiment, et rien ne bouge vingt secondes d'affilée.
  const caleeVraiment = async (ms, n = 0) => {
    let depuis = null, faits = -1;
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 2_000)) {
      const r = await rapport(), k = r.calage, g = gestes(r).length;
      const bien = g > n && k?.etat === 'actif · calée' && k?.tuiles?.quebec === 'calée' && juste(await vraies()) >= 0;
      if (!bien || g !== faits) { depuis = null; faits = g; }
      else if (Date.now() - (depuis ??= Date.now()) >= 20_000) return true;
    }
    return false;
  };

  /* LE QUATORZIÈME RAPPORT, REJOUÉ. « quebec » passe les trois voix d'un
     salon 4,47, 4,18 et 3,87 s après « xray » ; sa latence de 4,2 s fait
     dire 2 s à l'horloge. Le son seul décide : « quebec » en retard, et
     « xray », la référence, recule — de 3,75 s si la plus haute voix,
     −3870 ms, est déjà établie ; de 4,06 s si seule celle du milieu l'est,
     puis la vérification voit la plus haute au-dessus, si le son l'entend,
     et la paire y monte (la montée elle-même se juge au 185, sur des
     verdicts posés). Deux corrections au plus ; à la fin, la voix entendue
     à zéro, et jamais la plus basse.
     Mutants — l'horloge prise pour le son ; la plus basse des voix. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'quebec'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  const r0 = await rapport();
  /* L'EN-TÊTE SUIT LE CALAGE, PAS À PAS (4.25.0.11). Chaque phrase qu'il
     écrit est relevée À L'INSTANT où il l'écrit — l'observateur passe dans
     la même tâche que le pas qui l'a posée —, avec l'état que le calage
     tient alors pour « quebec ». Ce qu'il dit se juge donc contre ce que le
     moteur sait au même moment, et non contre un relevé fait deux secondes
     plus tard. La phrase entière est celle du rapport ; les deux lignes
     courtes, celles que l'en-tête montre à gauche du bouton du chat
     (4.25.0.12) — et aucune ne doit déborder. */
  await page.evaluate(() => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    const l1 = el.querySelector('.tse-salle__calage-l1'), l2 = el.querySelector('.tse-salle__calage-l2');
    const plage = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
    window.__calageVu = [];
    const lire = () => {
      const r = window.tse.salle.rapport();
      const texte = r.calageAffiche?.texte, ton = el.dataset.ton;
      const lignes = [l1.textContent, l2.hidden ? '' : l2.textContent];
      const d = window.__calageVu[window.__calageVu.length - 1];
      if (d && d.texte === texte && d.ton === ton && d.lignes.join('|') === lignes.join('|')) return;
      const deborde = [l1, l2].some((e) => !e.hidden && e.firstChild && plage(e) > e.getBoundingClientRect().width + 0.5);
      window.__calageVu.push({ t: Date.now(), texte, ton, lignes, deborde, etat: r.calage?.tuiles?.quebec ?? null });
    };
    new MutationObserver(lire).observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
    lire();
  });
  await page.evaluate(() => window.tse.salle.auto(0.1));
  /* DOUZE MINUTES AU PLUS (4.33.0.17). Loin de l'horloge, une voix seule passe
     pour un écho : la décision attend la seconde, et elle est venue une fois à
     +368 s. L'attente était de sept minutes et demie (4.24.0.24), pour la voie
     lente — décidée sur la voix du milieu, montée ensuite vers la plus haute,
     revérifiée : +128 s, +278 s, et la vérification courait encore à 300 s. La
     voie directe cale à +73 et +138 s ; l'attente s'arrête dès que c'est
     calé. */
  const calee = await caleeVraiment(720_000);
  const r1 = await rapport();
  const g1 = gestes(r1);
  const v1 = await vraies(), tenue = juste(v1);
  ok('l\'horloge dit 2 s, le son 3,87 : « xray » recule — le son seul a décidé —, en deux corrections au plus, et la voix qu\'il entend est à zéro',
     calee && Math.abs(r0.ecartLatence - 2) < 0.1 && g1.length >= 1 && g1.length <= 2
     && /^quebec en retard de (3\.[89]|4\.[12])\d s \([−-](3[89]|4[12])\d\d ms\) → xray recule de (3\.[78]|4\.[01])\d* s$/.test(g1[0])
     && g1.slice(1).every((x) => /^quebec en avance de 0\.[23]\d s .* → quebec recule de 0\.[12]\d* s$/.test(x))
     && tenue >= 0 && r1.calage?.etat === 'actif · calée',
     JSON.stringify({ ecart0: r0.ecartLatence, calage: r1.calage, vraies: v1 }));
  /* CE QUE L'EN-TÊTE A DIT, DANS L'ORDRE. Non démarré (la salle vient de la
     console, et rien ne l'a lancé) ; « à l'écoute x/3 » — trois calculs du
     son à l'échelle 0,1, pas plus ; puis le verdict, « en retard de 3,9 s, à
     confirmer », AVANT la première correction ; « corrigée » tant que la
     tuile est en vérification ; « tout est calé » quand, et seulement
     quand, le calage la dit calée. Ambre au travail, vert calé, jamais
     rouge : rien ne la bloque.
     Mutants — l'en-tête oublié après l'ouverture ; la vérification dite
     calée ; le verdict qui ne s'affiche pas. */
  const vu = await page.evaluate(() => window.__calageVu);
  const premierVerif = vu.findIndex((x) => x.etat === 'vérification');
  const confirmer = vu.findIndex((x) => /^Calage sur xray · quebec en retard de (3,[89]|4,[012])\d s, à confirmer$/.test(x.texte));
  const coherent = (x) => (
    (x.etat === 'calée') === (x.texte === 'Calage : tout est calé sur xray')
    && (x.etat !== 'vérification' || /^Calage sur xray · quebec corrigée(, | |$)/.test(x.texte))
    && (x.etat !== 'libre' || ((/^Calage sur xray · quebec /.test(x.texte) || x.texte === 'Calage : à l\'écoute')
                               && !/corrigée|calée|calé /.test(x.texte)))
    && (x.ton === 'cale') === (x.etat === 'calée') && ['travail', 'cale'].includes(x.ton)
    /* Les deux lignes disent la même chose que la phrase : calé, « Tout est
       calé / repère : xray » ; sinon « Calage sur xray / quebec : … », dont
       « vérification » tant que la tuile est vérifiée. */
    && !x.deborde
    && (x.etat !== 'calée' || (x.lignes[0] === 'Tout est calé' && x.lignes[1] === 'repère : xray'))
    && (x.etat === 'calée' || (x.lignes[0] === 'Calage sur xray' && /^quebec : /.test(x.lignes[1]))
        || (x.texte === 'Calage : à l\'écoute' && x.lignes.join('|') === 'Calage|à l\'écoute'))
    && (x.etat !== 'vérification' || /^quebec : vérification/.test(x.lignes[1])));
  const incoherents = vu.filter((x, i) => i > 0 && !coherent(x));
  ok('l\'en-tête a suivi le calage : non démarré, « à l\'écoute x/3 », le verdict à confirmer avant la correction, « corrigée », puis « tout est calé » — ambre, puis vert',
     vu[0]?.texte === 'Calage non démarré' && vu[0]?.ton === 'coupe' && vu[0]?.lignes.join('|') === 'Calage|non démarré'
     && vu.some((x) => /^quebec : retard (3,[89]|4,[012])\d s, à confirmer$/.test(x.lignes[1]))
     && vu.some((x) => /^Calage sur xray · quebec à l'écoute [0-2]\/3$/.test(x.texte))
     && confirmer > 0 && premierVerif > confirmer && incoherents.length === 0
     && vu[vu.length - 1].texte === 'Calage : tout est calé sur xray' && vu[vu.length - 1].ton === 'cale',
     JSON.stringify({ incoherents, vu: vu.map((x) => `${x.ton} ${x.etat} ${x.texte} [${x.lignes.join(' / ')}]`) }));
  /* CALÉ : le point vert, et l'infobulle qui dit tout — le repère, la tuile,
     ce que veut dire x/3, et le nombre de corrections, celui du rapport. */
  const tete1 = await page.evaluate(() => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    return { titre: el.title.split('\n'), point: getComputedStyle(el.querySelector('.tse-salle__calage-point')).backgroundColor,
             lignes: [el.querySelector('.tse-salle__calage-l1').textContent, el.querySelector('.tse-salle__calage-l2').textContent],
             affiche: window.tse.salle.rapport().calageAffiche };
  });
  ok('…le point est vert, et l\'infobulle nomme le repère, l\'état de la tuile, la règle des calculs et les corrections faites',
     tete1.point === 'rgb(0, 200, 111)' && tete1.titre[0] === 'Repère : xray, la tuile qui a le son — les autres se calent sur elle.'
     && tete1.titre[1] === 'quebec calée'
     && /^x\/3 : les calculs du son qui comptent, un essai toutes les 5 s ; il en faut 3 par tuile, puis deux verdicts d'accord\./.test(tete1.titre[2] || '')
     && tete1.titre[3] === `Corrections faites : ${r1.calage?.corrections}` && tete1.titre.length === 4
     && tete1.affiche?.ton === 'cale' && tete1.affiche?.texte === 'Calage : tout est calé sur xray'
     && tete1.lignes.join('|') === 'Tout est calé|repère : xray' && tete1.affiche?.lignes.join('|') === tete1.lignes.join('|'),
     JSON.stringify(tete1));


  /* CALÉE, ELLE NE BOUGE PLUS. L'horloge la dit désormais à 1,87 ou 2,18 s,
     selon la voix qui l'a calée — ce sur quoi le pilote d'avant aurait
     réaligné. Et la voix sur laquelle elle est
     calée se tait une minute, avec celle d'au-dessus s'il y en a une : la
     fenêtre n'a plus que ce qui est dessous — une voix de la grappe à moins
     de 0,4 s, sous zéro : elle tient.
     Mutant — la tenue oubliée : la salle viserait −300, puis remonterait.
     L'ÉCART DE L'HORLOGE EST CELUI DE LA VOIX (4.33.0.29) : 2 s de moins que
     le recul, à ce près que la voix a de zéro. Une borne fixe, 2,15 s, avait
     été posée sur la plus haute : calée sur celle du milieu — 2,21 s, juste à
     trente millisecondes —, la salle tombait à chaque fois.
     ET UNE MONTÉE EN COURS S'ACHÈVE : calée sur la voix du milieu, elle a pu
     entendre la plus haute dans les secondes d'avant le silence. Elle y monte
     alors — une fois, il n'y a rien au-dessus —, et le silence reprend de là. */
  const taire = (t, poids) => cadre('quebec')?.evaluate(([v, p]) => { window.__taireVoix(2, p); if (v === 1) window.__taireVoix(1, p); }, [t, poids]).catch(() => null);
  let voix = tenue, faits = g1.length, r2, v2b;
  for (;;) {
    await taire(voix, 0);
    await wait(page, 60_000);
    r2 = await rapport();
    v2b = await vraies();
    const g2 = gestes(r2);
    if (!(voix === 1 && g2.length === faits + 1 && /^quebec en avance de 0\.[234]\d s .* → quebec recule de 0\.[123]\d* s$/.test(g2[faits]) && juste(v2b) === 0)) break;
    await taire(1, 1);
    await caleeVraiment(720_000, faits);
    voix = 0; faits = g2.length;
  }
  const v2 = voixDe(r2.calage?.mesures?.quebec);
  ok('calée, elle ne bouge plus : l\'horloge la dit à près de 2 s, la voix qui la cale se tait — une voix de sa grappe reste à 0,3 s, elle tient',
     gestes(r2).length === faits && r2.calage?.tuiles?.quebec === 'calée'
     && voix >= 0 && Math.abs(r2.ecartLatence - ([1.87, 2.18][voix] + v2b[voix] / 1000)) < 0.1
     && juste(v2b) === voix && (v2.length === 0 || Math.max(...v2) <= -200),
     JSON.stringify({ ecart: r2.ecartLatence, v2, tenue, voix, vraies: v2b, calage: r2.calage }));

  /* UNE CHUTE ROUVRE LA MESURE. La voix revenue, « quebec » perd 1,5 s de
     lecture : la chute est vue, et la mesure repart de rien — « en
     attente » au calcul suivant : ce qu'elle avait entendu avant ne dit
     plus où est la lecture. Sur ce qui suit, et sur cela seul, « xray »
     recule d'autant, et c'est calé de nouveau. Mutants — la chute qui ne
     rouvre pas la mesure ; la fenêtre qui garde les calculs d'avant. */
  await taire(voix, 1);
  await wait(page, 10_000);
  await cadre('quebec')?.evaluate(() => window.__caler(1.5)).catch(() => null);
  const rouverte = await tant(() => {
    const r = window.tse.salle.rapport();
    return r.tuiles.quebec?.serie?.chutes === 1 && /^en attente : [0-2] calculs nets sur 3$/.test(r.calage?.mesures?.quebec || '');
  }, 40_000);
  // Où la chute a mis ces deux voix : la correction part de l'une ou de l'autre.
  const chute = await vraies();
  // Le même budget que la première fois.
  const deux = await caleeVraiment(720_000, faits);
  const r3 = await rapport();
  const g3 = gestes(r3).slice(faits);
  const v3 = await vraies();
  const [, retard3, recul3] = (/^quebec en retard de (\d\.\d+) s \([−-]\d+ ms\) → xray recule de (\d\.\d+) s$/.exec(g3[0] || '') || []).map(Number);
  ok('une chute de 1,5 s sur « quebec » rouvre la mesure — « en attente » —, « xray » recule d\'autant, et la paire est calée de nouveau',
     rouverte && deux && g3.length >= 1 && g3.length <= 2
     && chute.some((ms) => Math.abs(ms + 1000 * retard3) < 150) && recul3 > retard3 - 0.2 && recul3 < retard3
     && g3.slice(1).every((x) => /^quebec en avance de 0\.[23]\d s .* → quebec recule de 0\.[12]\d* s$/.test(x))
     && juste(v3) >= 0,
     JSON.stringify({ rouverte, calage: r3.calage, chutes: r3.tuiles.quebec?.serie?.chutesDetail, chute, vraies: v3 }));
  /* ET L'EN-TÊTE L'A DIT : il a quitté « tout est calé » — la mesure
     rouverte, la correction — et y est revenu, chaque phrase d'accord avec
     ce que le calage tenait à l'instant où elle s'écrivait. */
  const vu3 = (await page.evaluate(() => window.__calageVu)).slice(vu.length);
  ok('…et l\'en-tête l\'a dit : il a quitté « tout est calé » le temps de la mesure rouverte et de la correction, et y est revenu',
     vu3.some((x) => x.ton === 'travail') && vu3.every(coherent)
     && vu3[vu3.length - 1]?.texte === 'Calage : tout est calé sur xray',
     JSON.stringify(vu3.map((x) => `${x.ton} ${x.etat} ${x.texte}`)));
  await page.close();
});

/* ═════════ LA FAIBLE LATENCE (4.24.0.21) ═══════════════════════════════════
   Au quatorzième rapport réel, la tuile en faible latence, reculée de 4,9 s,
   a repris ces secondes en 146 s : son lecteur vise sa latence basse et
   défait tout recul. Le calage la retire, une fois, à chaque tuile qui
   l'a. Si elle tient quand même, la tuile ne recule pas : c'est l'autre qui
   avance, si son tampon en garde deux secondes après ; sinon rien. */
scenario('183. La faible latence — retirée avant tout recul ; gardée, la tuile ne recule pas, et l\'autre n\'avance que si son tampon le permet', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const journal = (r) => Object.values(r.calage?.journal || {});
  // Les corrections, sans leur heure : « quebec en retard de … → xray recule de … ».
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  /* L'en-tête du calage (4.25.0.11) : sa phrase entière (le rapport), les
     deux lignes qu'il montre à gauche du bouton du chat (4.25.0.12) et si
     l'une déborde, son ton, la couleur de son point. */
  const lireTete = () => page.evaluate(() => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    if (!el) return null;
    const l1 = el.querySelector('.tse-salle__calage-l1'), l2 = el.querySelector('.tse-salle__calage-l2');
    const plage = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
    return { texte: window.tse.salle.rapport().calageAffiche?.texte, lignes: [l1.textContent, l2.hidden ? '' : l2.textContent],
             deborde: [l1, l2].some((e) => !e.hidden && e.firstChild && plage(e) > e.getBoundingClientRect().width + 0.5),
             ton: el.dataset.ton, point: getComputedStyle(el.querySelector('.tse-salle__calage-point')).backgroundColor };
  });

  /* « india », en faible latence, 0,6 s en avance : retirée, elle recule de
     0,24 à 0,46 s, selon la voix entendue, en une ou deux fois, et tient :
     pas un geste ni un rattrapage en vingt secondes. Mutant — la faible
     latence jamais retirée (elle ne reculerait pas). */
  /* LAQUELLE DES TROIS VOIX, LE SON SEUL LE SAIT. Elles partent 0,6, 0,48 et
     0,35 s en avance ; le calage aligne celle qu'il entend, et chacune est un
     bon alignement — c'est un salon. Au départ : ces avances, moins ce que
     la tuile a pris de latence depuis, plus ce qu'en a pris la référence
     (cf. le 182). Calée, l'une d'elles tombe juste. Le banc exigeait la plus
     haute : la voix à 0,35 s entendue la première, puis seule, le calage se
     disait calé à raison, et le banc attendait cinq minutes une correction
     qui n'avait pas à venir (vu sur GitHub, sous les deux moteurs). */
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const latencePrise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  const voixJuste = async (ref, nom) => {
    const t = await latencePrise(nom), r = await latencePrise(ref);
    return t != null && r != null && [600, 480, 350].some((voix) => Math.abs(voix - t + r) < 150);
  };
  // Calée, une voix juste, et qui tient vingt secondes d'affilée sans un geste de plus.
  const finie = async (ref, nom) => {
    let depuis = null, faits = -1;
    for (const t0 = Date.now(); Date.now() - t0 < 720_000; await wait(page, 2_000)) {
      const r = await rapport(), k = r.calage, n = gestes(r).length;
      const bien = k?.etat === 'actif · calée' && k?.tuiles?.[nom] === 'calée' && await voixJuste(ref, nom);
      if (!bien || n !== faits) { depuis = null; faits = n; }
      else if (Date.now() - (depuis ??= Date.now()) >= 20_000) return true;
    }
    return false;
  };
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'india'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const caleeA = await finie('xray', 'india');
  const rA = await rapport();
  const gA = gestes(rA);
  ok('« india », en faible latence et 0,6 s en avance : la faible latence retirée, elle recule — et tient, sans rattrapage',
     caleeA && journal(rA).some((x) => /india : faible latence retirée/.test(x))
     && /^india retirée à \+\d+ s · le lecteur dit non$/.test(rA.calage?.faibleLatence || '')
     && gA.length >= 1 && gA.length <= 2 && gA.every((x) => /^india en avance de 0\.[1-6]\d s \(\+[1-6]\d\d ms\) → india recule de 0\.[0-5]\d* s$/.test(x))
     && /^india recul 0\.[2-5]\d* s$/.test(rA.calage?.deplacements || '')
     && rA.tuiles.india?.serie?.rattrapages === 0 && rA.tuiles.india?.faibleLatence === false && rA.calage?.tuiles?.india === 'calée',
     JSON.stringify({ calage: rA.calage, rattrapages: rA.tuiles.india?.serie?.rattrapagesDetail }));

  /* « juliett » ignore l'ordre et garde sa faible latence : elle ne recule
     pas ; « xray » n'a que 1,8 s de tampon — avancer de 0,69 s n'en
     laisserait pas deux : rien ne bouge, et le journal dit pourquoi.
     Mutants — la tuile en faible latence reculée quand même ; l'avance
     sans la marge du tampon. */
  await page.evaluate(() => window.tse.salle.fermer());
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'juliett'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  // Le retard dit est celui d'une voix du salon de « juliett » — 0,35, 0,48 ou 0,6 s, selon celle qui s'établit la première.
  const ditB = await tant(() => /xray en retard de 0\.[3-6]\d s sur une tuile qui ne peut pas reculer, et 1\.8 s de tampon : rien à faire/
    .test(Object.values(window.tse.salle.rapport().calage?.journal || {}).join(' | ')), 600_000);
  await wait(page, 30_000);
  const rB = await rapport();
  ok('« juliett » garde sa faible latence : elle ne recule pas, et « xray », 1,8 s de tampon, n\'avance pas — rien ne bouge, le journal dit pourquoi',
     ditB && gestes(rB).length === 0 && /^juliett retirée à \+\d+ s · le lecteur dit oui$/.test(rB.calage?.faibleLatence || '')
     && rB.tuiles.juliett?.essai === 'faible-latence false · instance · fini' && rB.tuiles.xray?.essai === null,
     JSON.stringify({ calage: rB.calage, juliett: rB.tuiles.juliett?.essai, xray: rB.tuiles.xray?.essai }));
  /* L'EN-TÊTE LE DIT AUSSI, EN ROUGE (4.25.0.11). C'est le repère qui
     devait avancer, et son tampon ne le permet pas : le blocage est posé
     sur LUI, qui n'a pas de ligne dans l'en-tête. « juliett » ne reste donc
     pas « à confirmer », en ambre, quand la décision est prise et que rien
     ne bougera — trouvé en écrivant ce relevé.
     L'en-tête dit le DERNIER calcul : que deux voix sur trois s'y taisent,
     et il attend la seconde, le temps qu'elle revienne. Le banc le lisait à
     un instant fixe, et tombait parfois là (4.33.0.30) : il le guette.
     Mutant — le blocage du repère ignoré. */
  let teteB = await lireTete();
  for (const t0 = Date.now(); teteB?.ton !== 'bloque' && Date.now() - t0 < 300_000; teteB = await lireTete()) await wait(page, 500);
  ok('…et l\'en-tête le dit en rouge : « juliett en avance de 0,4 s : le repère n\'a pas assez de tampon pour la rejoindre »',
     /^Calage sur xray · juliett en avance de 0,[3-6]\d s : le repère n'a pas assez de tampon pour la rejoindre$/.test(teteB?.texte || '')
     && teteB.lignes[0] === 'Calage sur xray' && /^juliett : 0,[3-6]\d s, repère sans tampon$/.test(teteB.lignes[1]) && !teteB.deborde
     && teteB.ton === 'bloque' && teteB.point === 'rgb(235, 4, 0)',
     JSON.stringify(teteB));
  /* LE BLOCAGE NE VAUT QUE JUSQU'AU CHANGEMENT SUIVANT. Le repère rechargé,
     la mesure est rouverte : l'en-tête revient à l'écoute. Au premier
     verdict qui suit, la décision n'est pas encore reprise — il en faut un
     second d'accord — et le blocage d'avant le rechargement ne dit plus
     rien : « à confirmer », en ambre. La décision reprise, rouge de
     nouveau. C'est la seule fenêtre où l'heure du blocage compte : sans
     elle, le rouge reviendrait dès le premier verdict, sur la foi de
     l'ancien. Mutant — l'heure du blocage du repère ignorée. */
  await cadre('xray')?.evaluate(() => window.__recharger()).catch(() => null);
  const teteDit = (motif, ms) => tant((m) => new RegExp(m)
    .test(window.tse.salle.rapport().calageAffiche?.texte || ''), ms, motif.source);
  const rouvertB = await teteDit(/^Calage sur xray · juliett à l'écoute( [0-3]\/3)?$/, 15_000);
  const teteB2 = await lireTete();
  // Dix minutes au plus (cf. le 182) : une voix seule à 0,6 s passe d'abord pour un écho, le temps que la seconde s'entende.
  const confirmeB = await teteDit(/^Calage sur xray · juliett en avance de 0,[3-6]\d s, à confirmer$/, 600_000);
  const teteB3 = await lireTete();
  const rougeB = await teteDit(/: le repère n'a pas assez de tampon pour la rejoindre$/, 600_000);
  ok('…le repère rechargé : « à l\'écoute », puis « à confirmer » en ambre au premier verdict — le blocage d\'avant ne vaut plus —, et rouge de nouveau quand la décision est reprise',
     rouvertB && teteB2?.ton === 'travail' && confirmeB && teteB3?.ton === 'travail' && rougeB,
     JSON.stringify({ rouvertB, teteB2, confirmeB, teteB3, rougeB, fin: await lireTete() }));

  /* Face à « uniform », 3,5 s de tampon : c'est elle qui avance, de 0,43 à
     0,69 s, selon la voix entendue, en une ou deux fois ; deux secondes y
     restent, et la paire est calée. Mutant — un tampon plus long
     que la latence pris pour vrai (le faux le montre, le vrai l'a montré). */
  await page.evaluate(() => window.tse.salle.fermer());
  await page.evaluate(() => window.tse.salle.ouvrir('uniform', 'juliett'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const caleeC = await finie('uniform', 'juliett');
  const rC = await rapport();
  const gC = gestes(rC);
  ok('face à « uniform », 3,5 s de tampon, c\'est elle qui avance — jusqu\'à la voix entendue, deux secondes de tampon gardées —, et la paire est calée',
     caleeC && gC.length >= 1 && gC.length <= 2 && gC.every((x) => /^juliett en avance de 0\.[1-6]\d s \(\+[1-6]\d\d ms\) → uniform avance de 0\.[1-7]\d* s$/.test(x))
     && /^uniform avance 0\.[4-8]\d* s$/.test(rC.calage?.deplacements || '') && rC.tuiles.juliett?.essai === 'faible-latence false · instance · fini',
     JSON.stringify({ calage: rC.calage }));
  await page.close();
});

/* ═════════ CE QUI NE DÉPLACE RIEN, ET LA LIMITE (4.24.0.21) ═══════════════
   Un écho — une source seule, loin — ne déplace rien : au huitième rapport
   réel, le suivre aurait décalé de 2,46 s une paire que l'œil voyait
   juste. Un stream sans son commun non plus. Une source seule près de
   zéro, si : une voix commune, 0,3 s. Et une tuile ne se corrige pas plus
   de trois fois en dix minutes — ici en cinq, à l'échelle 0,5. */
scenario('184. Ce qui ne déplace rien — un écho, pas de son commun —, une source seule près de zéro, et trois corrections au plus', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  // Les corrections, sans leur heure : « quebec en retard de … → xray recule de … ».
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  /* L'en-tête du calage (4.25.0.11) : sa phrase entière (le rapport), les
     deux lignes qu'il montre à gauche du bouton du chat (4.25.0.12) et si
     l'une déborde, son ton, la couleur de son point. */
  const lireTete = () => page.evaluate(() => {
    const el = document.querySelector('#tse-salle .tse-salle__calage');
    if (!el) return null;
    const l1 = el.querySelector('.tse-salle__calage-l1'), l2 = el.querySelector('.tse-salle__calage-l2');
    const plage = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; };
    return { texte: window.tse.salle.rapport().calageAffiche?.texte, lignes: [l1.textContent, l2.hidden ? '' : l2.textContent],
             deborde: [l1, l2].some((e) => !e.hidden && e.firstChild && plage(e) > e.getBoundingClientRect().width + 0.5),
             ton: el.dataset.ton, point: getComputedStyle(el.querySelector('.tse-salle__calage-point')).backgroundColor };
  });

  /* « papa » passe la voix de « xray » 1,1 s plus tôt, seule : un écho,
     peut-être — rien. « foxtrot » n'a rien de commun — rien. « mike » la
     passe 0,3 s plus tard, seule : une source près de zéro — « xray »
     recule de 0,18 s, une fois. Mutants — la source seule suivie au-delà
     de 0,5 s ; une deuxième voix au sixième de la première prise pour un
     salon. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'papa', 'foxtrot', 'mike'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const calee = await tant(() => window.tse.salle.rapport().calage?.tuiles?.mike === 'calée', 150_000);
  await wait(page, 30_000);
  const rA = await rapport();
  const gA = gestes(rA);
  ok('un écho seul à 1,1 s et un stream sans son commun ne déplacent rien ; une source seule à 0,3 s, si — une fois',
     calee && gA.length === 1 && /mike en retard de 0\.[23]\d s \([−-][23]\d\d ms\) → xray recule de 0\.[12]\d* s$/.test(gA[0])
     && /^en attente : une source seule, à 1\d{3} ms — un écho, peut-être : rien ne bouge$/.test(rA.calage?.mesures?.papa || '')
     && /^en attente : (aucune voix nette|\d+ calculs nets sur \d+)$/.test(rA.calage?.mesures?.foxtrot || '')
     && rA.tuiles.papa?.essai === null && rA.tuiles.foxtrot?.essai === null && rA.tuiles.mike?.essai === null,
     JSON.stringify({ calage: rA.calage }));
  /* L'EN-TÊTE DIT CHAQUE TUILE (4.25.0.11) : l'écho attend une seconde
     voix, le stream sans son commun attend, la source proche est calée —
     en ambre : le calage attend, rien ne le bloque. */
  const teteA = await lireTete();
  ok('…et l\'en-tête dit chaque tuile : l\'écho attend une seconde voix, le stream sans son commun attend, la source proche est calée — en ambre',
     /^Calage sur xray · papa : une seule voix, peut-être un écho — en attente d'une seconde · foxtrot( : pas encore de voix commune nette| à l'écoute( [0-3]\/3)?) · mike calée$/.test(teteA?.texte || '')
     && teteA.ton === 'travail' && teteA.point === 'rgb(245, 166, 35)'
     // Quatre streams, un seul chat de 341 px que le titre partage : le compte des calées, entier — la tête selon la place.
     && ['Calage', 'Calage sur xray'].includes(teteA.lignes[0]) && teteA.lignes[1] === 'calées 1/3' && !teteA.deborde,
     JSON.stringify(teteA));

  /* TROIS CORRECTIONS AU PLUS. « yankee », un salon 1,42 s en avance,
     recule ; puis son son saute de 0,4 s plus tôt, sa lecture rechargée —
     il recule encore ; et ainsi de suite, un saut sitôt chaque correction.
     Trois corrections dans la fenêtre — cinq minutes, à l'échelle 0,5 —, et
     il est laissé là, et le journal le dit. Mutants — pas de limite ; un
     rechargement qui ne rouvre pas la mesure.
     CHACUN SON TOUR DE PAROLE (après la 4.33.0.29). Ses trois voix parlaient
     ensemble, à force égale, et le découpage du son choisissait laquelle le
     calage entendait : l'extension mesure le son par blocs de 21,3 ms, chaque
     tuile sur sa propre grille, et ce faux son change de niveau d'un coup,
     toutes les 30 ms. La voix dont le décalage tombe juste sur les deux
     grilles sort première calcul après calcul ; à plus de 0,5 s, seule, c'est
     un écho peut-être, et le calage attend — à raison. Vingt-quatre étapes
     relevées dans le navigateur, jusqu'à 165 s l'une ; rejouées hors de lui,
     au son des mêmes instants, sur les fonctions livrées : 89 s au plus quand
     les trois voix tombent juste, de 32 s à plus de 300 selon la grille
     sinon. Une étape de trop, et les trois corrections ne tenaient plus dans
     leurs cinq minutes. Ici, la voix du bas parle d'abord, seule : le calage
     attend, et le dit ; puis celle du haut, seule : le salon est établi, il
     recule. Et elle parle seule jusqu'au bout, à 0,4 s — une source près de
     zéro, que le calage suit sans attendre de seconde voix. */
  await page.evaluate(() => window.tse.salle.fermer());
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'yankee'));
  await page.evaluate(() => window.tse.salle.auto(0.5));
  // Les voix de « yankee » : 0,90 · 1,15 · 1,42 s en avance (cf. S_LECTEUR_SONDE) ; une seule parle.
  const parler = async (seule) => {
    for (let i = 0; i < 60; i++) {
      const fait = await cadre('yankee')?.evaluate((s) => {
        if (typeof window.__taireVoix !== 'function') return false;
        for (let v = 0; v < 3; v++) window.__taireVoix(v, v === s ? 1 : 0);
        return true;
      }, seule).catch(() => false);
      if (fait) return true;
      await wait(page, 250);
    }
    return false;
  };
  const lireJ = () => page.evaluate(() => Object.values(window.tse.salle.rapport().calage?.journal || {}));
  const laissee = (j) => j.some((x) => /^\+\d+ s · yankee : 3 corrections en 5 min — laissée là$/.test(x));
  const tours = [await parler(0)];
  // La voix du bas, seule à 0,9 s : un écho, peut-être — rien ne bouge.
  tours.push(await tant(() => /^en attente : une source seule, à [89]\d\d ms — un écho, peut-être : rien ne bouge$/
    .test(window.tse.salle.rapport().calage?.mesures?.yankee || ''), 120_000));
  tours.push(!(await lireJ()).some((x) => / → /.test(x)), await parler(2));
  const etapes = [];
  for (let i = 0; i < 5 && !laissee(await lireJ()); i++) {
    const n = (await lireJ()).filter((x) => / → /.test(x)).length;
    if (i > 0) await cadre('yankee')?.evaluate(() => { window.__decalerSon(-400); window.__recharger(); }).catch(() => null);
    // Une correction de plus — ou la limite.
    etapes.push(await tant((n) => {
      const j = Object.values(window.tse.salle.rapport().calage?.journal || {});
      return j.some((x) => /laissée là/.test(x)) || j.filter((x) => / → /.test(x)).length > n;
    }, 240_000, n));
  }
  const rB = await rapport();
  const gB = gestes(rB);
  // Le journal daté : les corrections des cinq minutes qui précèdent « laissée là ».
  const jB = journal(rB).map((x) => /^\+(\d+) s · (.*)$/.exec(x)).filter(Boolean).map((m) => ({ t: Number(m[1]), x: m[2] }));
  const iL = jB.findIndex((e) => /^yankee : 3 corrections en 5 min — laissée là$/.test(e.x));
  const dans = iL < 0 ? [] : jB.slice(0, iL).filter((e) => / → /.test(e.x) && jB[iL].t - e.t <= 300);
  ok('trois corrections au plus : un salon qui saute recule à chaque fois, et à la troisième en cinq minutes, il est laissé là — le journal le dit',
     tours.every(Boolean) && etapes.every(Boolean) && iL >= 0 && dans.length === 3 && jB.slice(iL + 1).every((e) => !/ → /.test(e.x))
     && rB.calage?.corrections === 3
     && /^yankee en avance de 1\.[34]\d s/.test(gB[0] || '') && gB.slice(1).every((x) => /^yankee en avance de 0\.[34]\d s/.test(x))
     && gB.every((x) => /→ yankee recule de [\d.]+ s$/.test(x))
     // Le dernier saut n'est suivi d'aucun recul : c'est son rechargement qui a rouvert la mesure.
     && /· rouverte \+\d+ s \(rechargement\) ·/.test(rB.calage?.chronologie?.yankee || ''),
     JSON.stringify({ tours, etapes, iL, dans, calage: rB.calage }));
  // Et l'en-tête le dit, en rouge : le calage ne la corrigera plus.
  const teteB = await lireTete();
  ok('…et l\'en-tête le dit en rouge : « yankee laissée là : 3 corrections en 5 min »',
     teteB?.texte === 'Calage sur xray · yankee laissée là : 3 corrections en 5 min' && teteB.ton === 'bloque'
     && teteB.lignes.join('|') === 'Calage sur xray|yankee : laissée là, 3 corrections' && !teteB.deborde,
     JSON.stringify(teteB));
  await page.close();
});

/* ═════════ LE CALAGE PAR LE SON, REJOUÉ (4.24.0.21) ═════════════════════════
   La règle du calage — mesurerSon, extraite du code tel qu'il est livré —
   sur six écoutes réelles : l'historique des calculs d'une paire, rien
   que des nombres, tel que le rapport l'écrit. Rejouées calcul après
   calcul, à l'exigence entière — celle du vrai —, comme le pilote les
   voit : depuis le dernier déplacement de la paire (là où la relation
   d'horloge saute de plus de 0,3 s), et une décision quand deux verdicts
   de suite s'accordent à 80 ms. Un calcul dure 5,3 s. */
scenario('185. La règle du calage, rejouée sur six écoutes réelles', async () => {
  /* Les historiques des quatorzième, huitième, neuvième et douzième rapports
     réels, de celui à trois streams et de celui de la 4.24.0.34 : le pic, le
     second et son poids, z, l'attendu, la relation d'horloge. */
  const ECOUTES_REELLES = {
    quatorzieme: [
      '-3760 (800 80 %) z 4.5 att 1353 sync 1291', '-3760 (-2580 85 %) z 4.3 att 1480 sync 1512',
      '-3760 (2930 87 %) z 3.1 att 1635 sync 1633', '-2870 (-3630 87 %) z 3.4 att 1664 sync 1712',
      '4240 (-2870 92 %) z 3.5 att 1856 sync 1912', '-2860 (5660 95 %) z 3.6 att 2011 sync 2012',
      '-4550 (-5430 76 %) z 3.9 att 2270 sync 2174', '-4560 (1330 97 %) z 3.2 att 2404 sync 2396',
      '-2110 (4280 84 %) z 3.5 att 2484 sync 2494', '-2340 (-3030 100 %) z 3.2 att 2631 sync 2585',
      '-4410 (-5670 81 %) z 4.1 att 2803 sync 2775', '-4410 (3290 75 %) z 3.8 att 3012 sync 2942',
      '-4110 (70 93 %) z 3.1 att 3184 sync 3151', '-2310 (-5350 97 %) z 2.6 att 3219 sync 3274',
      '4310 (3100 99 %) z 3.3 att 3414 sync 3404', '-50 (1350 96 %) z 3.4 att 3635 sync 3524',
      '-50 (-5780 91 %) z 3.6 att 3736 sync 3673', '-1120 (-2750 87 %) z 3.1 att 3877 sync 3851',
      '5220 (-960 85 %) z 3.6 att 4059 sync 4051', '-3460 (5220 97 %) z 3.2 att 4172 sync 4215',
      '-200 (-4480 74 %) z 4.1 att 4342 sync 4301', '-210 (5910 47 %) z 6.5 att 4366 sync 4365',
      '-210 (-4640 40 %) z 7.1 att 4382 sync 4389', '-220 (-3490 42 %) z 6.6 att 4373 sync 4388',
      '-230 (960 42 %) z 6.7 att 4430 sync 4434', '-240 (-3010 34 %) z 8.8 att 4419 sync 4436',
      '-240 (4100 27 %) z 10.5 att 4416 sync 4437', '3450 (3070 99 %) z 3.8 att 4207 sync 755',
      '-3840 (-4490 31 %) z 8.8 att 878 sync 765', '-3840 (-4480 52 %) z 7.6 att 645 sync 753',
      '-3840 (-3020 46 %) z 5.7 att 801 sync 833', '-4500 (-3810 80 %) z 4.1 att 784 sync 862',
      '-3870 (-3330 82 %) z 3.5 att 769 sync 784', '-3880 (1360 89 %) z 3.5 att 752 sync 784',
      '-4550 (-3880 63 %) z 4.5 att 717 sync 736', '1370 (4810 93 %) z 3.2 att 697 sync 740',
      '-4480 (1370 86 %) z 4.0 att 684 sync 724', '-4490 (3240 54 %) z 5.5 att 656 sync 716',
      '-4500 (5520 31 %) z 7.7 att 738 sync 743', '-4490 (-5260 28 %) z 9.0 att 724 sync 715',
      '-4490 (4230 32 %) z 7.8 att 714 sync 698', '-4490 (-3950 24 %) z 9.9 att 714 sync 746',
      '-4480 (4440 26 %) z 8.3 att 686 sync 756', '-4480 (3830 26 %) z 8.9 att 681 sync 794',
      '-4480 (-3870 79 %) z 5.8 att 671 sync 774', '-3870 (-4180 41 %) z 8.0 att 666 sync 713',
      '-3860 (5140 25 %) z 10.4 att 767 sync 685', '-3860 (-4180 24 %) z 10.4 att 767 sync 675',
      '-3860 (4320 22 %) z 10.9 att 767 sync 686', '-3870 (-4470 45 %) z 8.1 att 773 sync 756',
      '-4480 (-3870 56 %) z 7.8 att 754 sync 810', '-4470 (700 31 %) z 9.6 att 764 sync 805',
      '-4480 (-3850 72 %) z 7.8 att 726 sync 763', '-3850 (-4470 76 %) z 7.4 att 722 sync 764',
      '-3850 (-5030 26 %) z 9.4 att 753 sync 744', '-3840 (-4460 63 %) z 5.2 att 691 sync 754',
      '-3840 (-2140 40 %) z 7.1 att 724 sync 758', '-3850 (-4480 87 %) z 4.7 att 695 sync 716',
      '-3870 (4310 48 %) z 6.6 att 671 sync 666', '-3870 (4310 44 %) z 6.9 att 671 sync 625',
      '-3870 (4150 39 %) z 6.8 att 638 sync 617', '-3870 (-1840 70 %) z 5.5 att 638 sync 628',
      '-3840 (-4190 71 %) z 5.6 att 650 sync 678', '-3840 (-4180 63 %) z 5.8 att 666 sync 719',
      '-4470 (-4180 85 %) z 5.4 att 694 sync 737', '-4470 (-3850 56 %) z 6.0 att 724 sync 766',
      '-4480 (5750 51 %) z 6.1 att 742 sync 715', '-4470 (5740 45 %) z 6.3 att 738 sync 709',
      '-4460 (-4190 78 %) z 5.3 att 733 sync 754', '-4460 (-3850 73 %) z 5.5 att 728 sync 763',
      '-3860 (-5220 71 %) z 5.1 att 738 sync 784', '-3870 (-4190 66 %) z 5.4 att 759 sync 817',
      '-3870 (-4190 89 %) z 4.6 att 767 sync 786', '-4190 (-3870 95 %) z 5.1 att 773 sync 784',
      '4060 (-3890 93 %) z 3.6 att 755 sync 752', '5020 (3390 81 %) z 3.7 att 712 sync 671',
      '-3910 (-5900 60 %) z 6.7 att 649 sync 662', '-3910 (-5890 44 %) z 7.9 att 660 sync 662',
      '-3910 (-3740 51 %) z 7.5 att 733 sync 662', '-3900 (-1370 78 %) z 3.9 att 692 sync 631',
      '5650 (4670 96 %) z 3.8 att 653 sync 660', '-4180 (330 27 %) z 9.7 att 612 sync 633',
      '-4180 (5670 27 %) z 10.5 att 586 sync 642', '-4180 (3550 31 %) z 9.6 att 586 sync 632',
      '-4180 (1550 29 %) z 9.2 att 557 sync 605', '-4170 (-4250 62 %) z 6.6 att 654 sync 614',
      '-4250 (-3900 79 %) z 4.5 att 651 sync 603', '-3910 (-4140 69 %) z 5.3 att 647 sync 661',
      '-3920 (4530 52 %) z 6.6 att 643 sync 704', '-3920 (-4510 51 %) z 6.4 att 619 sync 704',
      '-3930 (-4530 55 %) z 5.6 att 585 sync 704', '-3930 (-4530 49 %) z 6.1 att 704 sync 684',
      '-4460 (-3920 88 %) z 4.9 att 672 sync 645', '-4460 (-3920 85 %) z 4.7 att 644 sync 653',
      '-4450 (-740 34 %) z 7.3 att 629 sync 626', '-4450 (4920 58 %) z 5.6 att 603 sync 617',
      '-4450 (-4160 64 %) z 6.0 att 586 sync 617', '-4240 (4580 99 %) z 3.0 att 583 sync 625',
      '-4180 (-3950 68 %) z 4.8 att 655 sync 615', '-4200 (5080 39 %) z 8.0 att 655 sync 593',
      '-4200 (-5540 46 %) z 6.5 att 644 sync 616', '-3930 (5080 72 %) z 4.0 att 642 sync 614',
      '-3930 (-4440 93 %) z 3.4 att 633 sync 662', '-4480 (-2580 68 %) z 4.4 att 619 sync 665',
      '-4470 (-3890 71 %) z 3.8 att 627 sync 673', '-3900 (-4430 91 %) z 4.7 att 629 sync 654',
      '-4430 (-3910 47 %) z 6.4 att 661 sync 679', '-4430 (-4150 97 %) z 5.5 att 685 sync 704',
      '-4150 (-4430 62 %) z 5.7 att 722 sync 737', '-4150 (-4460 42 %) z 6.5 att 685 sync 715',
      '-4460 (-4150 84 %) z 4.7 att 657 sync 686', '-4460 (-4160 69 %) z 5.5 att 625 sync 637',
      '-4460 (-4170 92 %) z 5.8 att 617 sync 634', '-4180 (-4470 75 %) z 5.2 att 625 sync 604',
      '-4190 (-3950 59 %) z 5.4 att 670 sync 646', '-3950 (4350 62 %) z 5.3 att 666 sync 667',
      '-3950 (4340 58 %) z 5.1 att 674 sync 719', '-3930 (4340 82 %) z 4.2 att 670 sync 742',
      '-3720 (5730 87 %) z 2.8 att 658 sync 674', '-3810 (-3710 76 %) z 3.4 att 671 sync 650',
      '-4410 (5050 52 %) z 5.4 att 671 sync 651', '-3400 (-4410 98 %) z 3.6 att 686 sync 690',
      '-3400 (-4200 98 %) z 2.8 att 675 sync 714', '-3960 (-4490 96 %) z 2.7 att 669 sync 742',
      '-4150 (-3970 81 %) z 4.8 att 679 sync 734', '-4150 (-3970 85 %) z 4.9 att 681 sync 653',
      '-4150 (5100 58 %) z 5.4 att 694 sync 652', '-4150 (5090 71 %) z 5.0 att 710 sync 653',
      '-1080 (3200 95 %) z 3.2 att 698 sync 626', '-4130 (-3840 100 %) z 3.0 att 648 sync 643',
      '-3870 (-4130 59 %) z 6.5 att 644 sync 605', '-3870 (-5300 42 %) z 6.7 att 630 sync 632',
      '-3870 (-4170 47 %) z 6.5 att 628 sync 642', '-4170 (-870 86 %) z 4.2 att 628 sync 615',
      '-4170 (4030 72 %) z 4.1 att 678 sync 677', '-2190 (5410 98 %) z 3.2 att 1721 sync 2616',
      '-2100 (-2500 67 %) z 4.8 att 2673 sync 2658', '-2100 (-3230 89 %) z 4.3 att 2711 sync 2716',
      '-2100 (-1690 71 %) z 5.7 att 2711 sync 2626', '-2090 (-1690 57 %) z 6.9 att 2713 sync 2616',
      '-2080 (-5580 64 %) z 4.6 att 2693 sync 2604', '-2430 (-1880 78 %) z 4.1 att 2655 sync 2592',
      '-2400 (-1690 76 %) z 4.3 att 2655 sync 2650', '-3830 (1690 78 %) z 4.0 att 1115 sync 911',
      '-4180 (1680 63 %) z 5.8 att 974 sync 895', '-4170 (-3850 50 %) z 6.8 att 950 sync 893',
      '-4180 (-5020 42 %) z 7.4 att 952 sync 896', '-4180 (-3540 93 %) z 4.7 att 944 sync 929',
      '-4510 (5450 99 %) z 2.8 att 901 sync 908', '-3850 (-4510 92 %) z 3.5 att 874 sync 901',
    ].join(' · '),
    huitieme: [
      '-5580 (5560 80 %) z 3.6 att 950 sync 1057', '-5870 (4960 91 %) z 2.9 att 959 sync 1031',
      '3610 (4620 99 %) z 3.4 att 508 sync 123', '3800 (4610 95 %) z 3.4 att 23 sync 58',
      '5070 (-2190 87 %) z 3.0 att -17 sync 56', '2400 (2850 82 %) z 3.8 att -93 sync -66',
      '2400 (2850 82 %) z 3.8 att -142 sync -76', '3260 (2400 92 %) z 3.4 att -142 sync -79',
      '5590 (5890 95 %) z 4.4 att -141 sync -82', '5890 (5280 77 %) z 4.0 att -172 sync -124',
      '5850 (5570 93 %) z 3.6 att -145 sync -94', '-5500 (-4230 98 %) z 3.1 att -182 sync -113',
      '-4230 (4010 100 %) z 3.6 att -182 sync -134', '970 (3210 83 %) z 3.8 att -190 sync -125',
      '970 (3210 95 %) z 3.2 att -179 sync -124', '1310 (4890 79 %) z 4.0 att -194 sync -109',
      '1310 (-5110 100 %) z 3.0 att -194 sync -105', '-4920 (2470 82 %) z 3.5 att -122 sync -95',
      '-5180 (-5770 97 %) z 3.3 att -151 sync -105', '-4800 (30 82 %) z 3.1 att -134 sync -86',
      '5780 (3940 95 %) z 3.2 att -134 sync -66', '5170 (5770 81 %) z 3.5 att -181 sync -97',
      '5440 (5170 94 %) z 3.5 att -194 sync -117', '-2430 (750 97 %) z 2.8 att -159 sync -115',
      '-2920 (1760 92 %) z 3.4 att -124 sync -78', '4200 (-1980 99 %) z 2.6 att -123 sync -75',
      '5890 (5550 69 %) z 4.0 att -94 sync -66', '5890 (5550 66 %) z 4.5 att -123 sync -65',
      '4440 (2710 77 %) z 4.1 att -139 sync -45', '3470 (-980 98 %) z 3.4 att -142 sync -87',
      '-4470 (-5450 88 %) z 4.2 att -143 sync -86', '-3330 (-4310 90 %) z 3.3 att -162 sync -97',
      '1040 (-3210 98 %) z 4.2 att -136 sync -116', '1040 (5770 80 %) z 5.2 att -115 sync -84',
      '1040 (-5150 57 %) z 5.1 att -115 sync -69', '1040 (-2210 58 %) z 5.1 att -115 sync -87',
      '1010 (-1540 70 %) z 4.0 att -117 sync -79', '1010 (-4540 71 %) z 5.2 att -125 sync -68',
      '-4270 (990 96 %) z 3.7 att -127 sync -58', '1040 (3070 87 %) z 4.2 att -104 sync -78',
      '1050 (5000 70 %) z 4.3 att -104 sync -68', '-4310 (5010 98 %) z 3.1 att -153 sync -68',
      '-4310 (-2160 98 %) z 3.1 att -179 sync -88', '5620 (4100 89 %) z 3.1 att -171 sync -99',
      '-3280 (-4200 61 %) z 4.4 att -92 sync -70', '-3280 (1040 73 %) z 4.4 att -117 sync -47',
      '1050 (-4580 76 %) z 4.1 att -107 sync -26', '1050 (-3290 52 %) z 6.2 att -122 sync -35',
      '1050 (-2900 56 %) z 5.5 att -136 sync -78', '1050 (-1260 66 %) z 4.7 att -158 sync -108',
      '4520 (3330 84 %) z 4.3 att -167 sync -99', '4520 (3330 73 %) z 5.3 att -201 sync -148',
      '4520 (3320 63 %) z 5.3 att -184 sync -119', '-2950 (-1560 97 %) z 3.4 att -180 sync -137',
      '1490 (-1560 99 %) z 3.2 att -193 sync -167', '4330 (2840 99 %) z 3.4 att -131 sync -145',
      '-4850 (-5650 74 %) z 4.2 att -130 sync -133', '-4850 (5630 98 %) z 3.4 att -73 sync -73',
      '-4640 (-4850 96 %) z 3.7 att -73 sync -54', '4540 (5200 90 %) z 3.5 att -63 sync -66',
      '3640 (4330 96 %) z 3.3 att -85 sync -26', '5550 (4330 99 %) z 3.5 att -109 sync -71',
      '1210 (3530 89 %) z 4.1 att -144 sync -97', '390 (-690 92 %) z 3.1 att -174 sync -87',
      '-3940 (-5350 93 %) z 3.2 att -145 sync -108', '-5350 (380 92 %) z 3.4 att -108 sync -86',
      '4690 (-690 84 %) z 3.6 att -123 sync -108', '4240 (-4170 94 %) z 3.0 att -69 sync -86',
      '-3870 (-2330 96 %) z 3.8 att -152 sync -114', '-2330 (-3870 93 %) z 3.7 att -162 sync -115',
      '-2320 (-3870 86 %) z 3.9 att -162 sync -118', '4890 (5680 87 %) z 4.1 att -168 sync -114',
      '5280 (5870 94 %) z 4.0 att -169 sync -126', '-5530 (-4450 87 %) z 3.2 att -182 sync -95',
      '1610 (3340 95 %) z 2.7 att -158 sync -105', '-5990 (-4440 91 %) z 3.2 att -170 sync -106',
      '2310 (-4630 85 %) z 3.3 att -162 sync -94', '-3640 (-4630 93 %) z 3.9 att -160 sync -105',
      '4490 (4640 95 %) z 4.2 att -141 sync -65', '4490 (4640 83 %) z 4.2 att -141 sync -80',
      '4490 (5640 100 %) z 3.8 att -131 sync -60', '-5970 (-5830 91 %) z 3.1 att -144 sync -118',
      '-5210 (-950 95 %) z 3.1 att -151 sync -110', '-560 (-3880 96 %) z 3.1 att -107 sync -78',
      '-3160 (-1770 96 %) z 3.2 att -106 sync -79', '1060 (4620 39 %) z 6.9 att -106 sync -57',
      '1060 (-4810 74 %) z 4.8 att -109 sync -41', '1060 (-4810 84 %) z 4.1 att -134 sync -59',
      '-4490 (-4810 91 %) z 3.6 att -135 sync -57', '2330 (5820 81 %) z 4.4 att -117 sync -50',
      '10 (-2910 100 %) z 2.9 att -105 sync -55', '5820 (-4980 94 %) z 3.2 att -103 sync -42',
      '-2900 (3780 96 %) z 2.8 att -105 sync -52', '2340 (4700 64 %) z 4.8 att -118 sync -26',
      '2340 (4330 56 %) z 4.8 att -121 sync -43', '2310 (-1680 37 %) z 8.3 att -133 sync -47',
      '2310 (-1680 43 %) z 8.3 att -135 sync -75', '2310 (4280 36 %) z 10.2 att -112 sync -75',
      '2310 (4780 62 %) z 5.3 att -115 sync -55', '2380 (4770 71 %) z 5.0 att -123 sync -88',
      '2370 (4600 44 %) z 6.8 att -120 sync -79', '2370 (4600 49 %) z 6.2 att -139 sync -79',
      '2370 (1120 53 %) z 5.4 att -136 sync -109', '2380 (-5350 68 %) z 4.5 att -122 sync -87',
      '2380 (-5350 87 %) z 4.4 att -126 sync -98', '2360 (-5340 74 %) z 5.6 att -122 sync -68',
      '2370 (-2960 30 %) z 8.3 att -146 sync -88', '2370 (0 26 %) z 8.6 att -159 sync -127',
      '2370 (4740 31 %) z 7.6 att -150 sync -79', '2350 (270 54 %) z 6.3 att -207 sync -135',
      '2350 (5210 74 %) z 5.8 att -217 sync -115', '2350 (5210 71 %) z 6.1 att -165 sync -79',
      '2350 (3520 69 %) z 4.6 att -195 sync -92', '2370 (-1930 47 %) z 7.9 att -155 sync -90',
      '2370 (-1930 42 %) z 8.2 att -155 sync -89', '2370 (4390 29 %) z 10.2 att -155 sync -87',
      '2370 (3910 34 %) z 8.7 att -147 sync -108', '2370 (-5590 56 %) z 6.6 att -113 sync -107',
      '2370 (230 79 %) z 4.2 att -113 sync -87', '230 (-4320 80 %) z 3.9 att -129 sync -88',
      '230 (630 76 %) z 4.1 att -129 sync -86', '-3990 (-3740 83 %) z 4.0 att -159 sync -95',
      '-3410 (-3990 100 %) z 3.6 att -159 sync -115', '2380 (2890 88 %) z 3.7 att -167 sync -122',
      '2380 (5550 74 %) z 4.7 att -176 sync -111', '2370 (4570 39 %) z 6.7 att -156 sync -114',
      '2380 (2880 37 %) z 8.6 att -163 sync -89', '2380 (-4330 33 %) z 9.0 att -150 sync -56',
      '2380 (5250 47 %) z 7.1 att -150 sync -79', '-5860 (2390 99 %) z 4.2 att -143 sync -116',
      '5250 (-5850 92 %) z 3.6 att -141 sync -101', '-5850 (-4240 91 %) z 3.4 att -125 sync -83',
      '2400 (3580 81 %) z 4.1 att -125 sync -97', '-1480 (-2140 96 %) z 3.1 att -164 sync -98',
      '2400 (4110 87 %) z 4.1 att -95 sync -119', '5300 (2400 92 %) z 3.8 att -131 sync -118',
      '4110 (5300 85 %) z 3.7 att -85 sync -48', '3540 (-4770 93 %) z 3.1 att -105 sync -55',
      '-3630 (-4140 92 %) z 3.4 att -106 sync -117', '2380 (-5700 42 %) z 7.3 att -100 sync -120',
      '2380 (4770 53 %) z 7.7 att -106 sync -134', '2380 (4770 45 %) z 7.6 att -94 sync -92',
      '2380 (-4060 36 %) z 7.4 att -64 sync -89', '2380 (-1550 60 %) z 5.6 att -121 sync -80',
      '2380 (-4330 77 %) z 4.7 att -113 sync -83', '2380 (-5700 95 %) z 3.6 att -157 sync -104',
      '70 (5470 99 %) z 3.2 att -162 sync -114', '4850 (80 95 %) z 2.8 att -155 sync -124',
      '-3160 (3910 96 %) z 2.6 att -137 sync -107', '-3160 (-3470 97 %) z 2.8 att -21 sync -85',
    ].join(' · '),
    neuvieme: [
      '-300 (930 54 %) z 6.1 att -202 sync -148', '-300 (930 61 %) z 7.2 att -202 sync -58',
      '-300 (940 59 %) z 7.8 att -202 sync -145', '40 (-2970 36 %) z 7.3 att -175 sync -37',
      '40 (-2970 33 %) z 8.5 att -9 sync -3', '40 (3060 32 %) z 8.1 att 0 sync -5',
      '40 (1150 33 %) z 8.2 att 11 sync 26', '40 (1140 48 %) z 5.9 att 6 sync 22',
      '30 (-480 86 %) z 5.2 att 25 sync -17', '-480 (30 65 %) z 6.1 att 28 sync -25',
      '-480 (1100 64 %) z 6.2 att 32 sync -36', '-480 (1110 97 %) z 6.2 att 28 sync -30',
      '1110 (-480 57 %) z 6.9 att 22 sync 8', '1110 (-4940 34 %) z 7.8 att 14 sync 57',
      '1120 (740 47 %) z 7.6 att -6 sync 33', '1140 (5950 53 %) z 5.8 att -26 sync -4',
      '1130 (3070 41 %) z 8.2 att -50 sync -21', '1130 (10 77 %) z 6.1 att -86 sync -27',
      '10 (1130 90 %) z 6.5 att -99 sync -49', '10 (1120 44 %) z 8.0 att -6 sync -27',
      '10 (1100 32 %) z 9.0 att 2 sync 9', '10 (1100 51 %) z 7.2 att 18 sync 19',
      '10 (1100 66 %) z 5.7 att -5 sync 33', '5300 (10 80 %) z 4.3 att -6 sync -6',
      '5300 (1120 100 %) z 4.7 att -35 sync -49', '5300 (1120 96 %) z 4.8 att -48 sync -47',
      '1120 (3430 49 %) z 6.0 att -35 sync -82', '1130 (5570 93 %) z 3.5 att -7 sync -109',
      '-5260 (-4320 91 %) z 3.1 att 2 sync -82', '1110 (1310 53 %) z 5.5 att -6 sync -87',
      '1110 (2520 51 %) z 5.5 att -6 sync -45', '1110 (2510 47 %) z 5.7 att -6 sync 3',
      '1110 (1490 38 %) z 6.9 att -11 sync -22', '980 (1110 87 %) z 5.6 att 9 sync 22',
      '1100 (2260 71 %) z 5.6 att 9 sync 8', '1100 (2260 76 %) z 5.8 att 13 sync 0',
      '770 (2760 91 %) z 3.6 att 24 sync -15', '780 (1110 67 %) z 4.9 att 10 sync -86',
      '1110 (780 52 %) z 7.0 att -129 sync -94', '1110 (-5650 41 %) z 6.8 att -137 sync -65',
      '1120 (980 38 %) z 8.1 att -38 sync 14', '1110 (1300 30 %) z 7.7 att -86 sync 29',
      '1130 (2060 37 %) z 7.8 att -45 sync 25', '1120 (370 27 %) z 9.6 att -45 sync -18',
      '1110 (-5890 35 %) z 8.0 att -33 sync -42', '1110 (1000 82 %) z 5.8 att -11 sync 19',
      '1000 (1110 92 %) z 5.1 att -5 sync -5', '1000 (-950 34 %) z 7.8 att 9 sync -12',
      '1010 (-100 68 %) z 5.6 att -9 sync -17', '-5070 (4590 89 %) z 3.4 att -73 sync -81',
      '-5070 (3770 96 %) z 3.2 att -137 sync -85', '-1700 (1200 81 %) z 4.5 att -94 sync -90',
      '1200 (-3600 78 %) z 4.2 att -7 sync -70', '1190 (-4200 47 %) z 6.0 att -6 sync -17',
      '1190 (5290 53 %) z 5.7 att -5 sync -8', '1190 (-5060 44 %) z 6.9 att 1 sync -7',
      '1190 (1080 84 %) z 3.9 att 8 sync -8', '3760 (1080 99 %) z 2.9 att -7 sync -38',
      '-10 (1080 46 %) z 5.6 att -613 sync -160', '-10 (1080 52 %) z 5.8 att -1147 sync -1056',
      '-10 (5290 36 %) z 7.4 att -1193 sync -1141', '-10 (-300 42 %) z 7.9 att -1191 sync -1119',
      '2170 (2240 91 %) z 3.9 att -1172 sync -1185', '-10 (-4270 80 %) z 3.6 att -1172 sync -1216',
      '-10 (-4760 53 %) z 5.2 att -1186 sync -1188', '0 (-350 48 %) z 5.9 att -1187 sync -1214',
      '0 (-3950 51 %) z 5.7 att -1201 sync -1197', '20 (-1860 70 %) z 4.9 att -1187 sync -1188',
      '1180 (800 47 %) z 6.1 att -1070 sync -28', '1180 (-1650 53 %) z 5.5 att -110 sync -34',
      '1180 (-1650 46 %) z 5.8 att -70 sync -19', '1190 (-5360 52 %) z 5.7 att -10 sync 1',
      '1190 (4470 48 %) z 7.0 att 7 sync 26', '1190 (4470 44 %) z 6.9 att -8 sync 49',
      '1190 (-2240 40 %) z 7.6 att -27 sync 20', '1180 (4730 60 %) z 5.3 att -27 sync 4',
      '-710 (1170 99 %) z 3.8 att -20 sync -70', '1170 (1340 49 %) z 7.1 att -21 sync -89',
      '1180 (1360 62 %) z 4.7 att -8 sync -56', '1180 (1360 47 %) z 6.2 att -10 sync -49',
      '1180 (1660 44 %) z 6.6 att -9 sync -16', '1180 (-5670 46 %) z 6.8 att -6 sync -16',
      '1180 (2490 52 %) z 6.4 att -8 sync -23', '1180 (5650 66 %) z 4.1 att -7 sync -17',
      '1180 (-5020 57 %) z 5.2 att -7 sync -8', '1180 (3260 88 %) z 3.5 att 0 sync -8',
      '1180 (3260 69 %) z 4.7 att -11 sync -8', '1180 (3260 62 %) z 5.2 att -70 sync -89',
      '4240 (1180 100 %) z 3.6 att -90 sync -66', '1180 (-5910 98 %) z 3.5 att -99 sync -92',
      '710 (1170 92 %) z 4.5 att -115 sync -86', '-5890 (1180 83 %) z 4.9 att -143 sync -62',
      '1180 (-5890 94 %) z 3.5 att -139 sync -80', '20 (1180 73 %) z 5.5 att -139 sync -75',
      '20 (-380 87 %) z 5.5 att -135 sync -89', '-380 (30 86 %) z 5.5 att -135 sync -89',
      '-370 (20 36 %) z 8.3 att -144 sync -96', '-370 (3270 26 %) z 9.5 att -137 sync -79',
      '-370 (5340 36 %) z 7.7 att -128 sync -52', '-370 (-240 38 %) z 7.7 att 43 sync -18',
      '1180 (4800 59 %) z 5.4 att 58 sync 2', '1180 (4800 70 %) z 5.7 att 46 sync 2',
      '1180 (4970 75 %) z 5.8 att 34 sync 18', '1180 (160 65 %) z 5.1 att -26 sync -20',
      '340 (-4870 99 %) z 3.1 att -37 sync -32', '1130 (800 56 %) z 4.5 att -88 sync -61',
      '1140 (5950 54 %) z 5.0 att -88 sync -130', '-4900 (1140 85 %) z 4.2 att -119 sync -95',
      '-520 (1520 36 %) z 9.0 att -89 sync -65', '-520 (-4510 39 %) z 8.7 att -58 sync 0',
      '-520 (-4510 40 %) z 8.7 att -11 sync 27', '-520 (-4510 29 %) z 10.0 att -11 sync 9',
      '-520 (1170 40 %) z 9.2 att -10 sync 18', '-520 (1160 79 %) z 6.9 att -8 sync 19',
      '-520 (1160 90 %) z 5.9 att -8 sync 13', '1170 (-510 86 %) z 4.4 att -8 sync -40',
      '1170 (-600 50 %) z 6.0 att -8 sync -46', '1160 (-2010 44 %) z 6.4 att -10 sync -33',
      '1150 (2630 44 %) z 6.6 att -10 sync -18', '1150 (-430 63 %) z 5.9 att -11 sync 47',
      '-430 (2240 59 %) z 5.2 att -12 sync 66', '-430 (2240 74 %) z 4.8 att -62 sync 68',
      '2640 (4780 94 %) z 3.1 att -65 sync 50', '5240 (730 93 %) z 3.1 att -74 sync 59',
      '1590 (4830 97 %) z 2.8 att -81 sync 63', '1070 (720 83 %) z 3.2 att -81 sync 60',
      '1080 (640 87 %) z 3.3 att -92 sync 22', '-4730 (-3520 98 %) z 2.8 att -99 sync -55',
      '-4730 (3830 90 %) z 3.7 att -68 sync -41', '80 (5710 88 %) z 2.9 att -12 sync -3',
      '5340 (3020 100 %) z 2.6 att -12 sync -6', '1850 (5600 96 %) z 3.3 att -12 sync 2',
      '-3440 (-3690 77 %) z 3.6 att -13 sync -155', '-2280 (-4990 89 %) z 3.4 att -3598 sync -3676',
      '-3080 (-2280 88 %) z 3.2 att -3650 sync -3681', '1700 (3670 98 %) z 3.1 att -3571 sync -3637',
      '1530 (1700 83 %) z 3.4 att -3385 sync -3434',
    ].join(' · '),
    douzieme: [
      '-140 (2370 62 %) z 4.7 att -706 sync -798', '-130 (2370 46 %) z 6.0 att -706 sync -735',
      '-130 (140 52 %) z 6.5 att -705 sync -784', '1180 (1400 93 %) z 4.3 att -187 sync -102',
      '670 (1180 81 %) z 4.6 att 4 sync 24', '660 (1180 61 %) z 6.6 att 96 sync 24',
      '670 (-3650 47 %) z 6.8 att 96 sync 36', '670 (1590 76 %) z 4.0 att 96 sync 66',
      '1230 (990 83 %) z 4.4 att 99 sync 37', '1230 (990 81 %) z 5.4 att 64 sync 15',
      '1230 (990 61 %) z 5.5 att 64 sync 32', '680 (1240 71 %) z 4.3 att 63 sync 49',
      '1170 (660 76 %) z 5.5 att 60 sync 17', '1170 (900 92 %) z 6.1 att 76 sync 32',
      '880 (1160 80 %) z 7.3 att 84 sync -15', '880 (1170 66 %) z 6.8 att 86 sync 33',
      '880 (610 44 %) z 7.0 att 83 sync 19', '620 (870 84 %) z 5.1 att 75 sync -6',
      '620 (5140 41 %) z 7.4 att 68 sync 13', '620 (5970 53 %) z 6.7 att 75 sync -51',
      '660 (-5320 49 %) z 6.7 att 87 sync -38', '660 (-5330 44 %) z 7.0 att 109 sync -24',
      '660 (4790 43 %) z 6.7 att 99 sync -37', '650 (-5290 34 %) z 9.1 att 116 sync -11',
      '650 (-5290 41 %) z 8.6 att 98 sync 5', '650 (-2760 46 %) z 8.8 att 54 sync -25',
      '650 (1180 79 %) z 7.3 att 57 sync 7', '1180 (890 88 %) z 5.1 att 119 sync 75',
      '1180 (890 83 %) z 5.9 att 154 sync 88', '1190 (900 65 %) z 5.6 att 111 sync 75',
      '890 (1210 99 %) z 3.9 att 167 sync 88', '650 (-5160 51 %) z 5.7 att 38 sync 75',
      '900 (1140 82 %) z 4.6 att 25 sync 72', '900 (620 30 %) z 8.6 att 72 sync 72',
      '900 (640 59 %) z 8.3 att 106 sync 59', '900 (640 91 %) z 7.0 att 108 sync 59',
      '900 (640 94 %) z 6.5 att 108 sync 33', '640 (-2310 33 %) z 9.6 att 123 sync 55',
      '650 (-3170 29 %) z 9.0 att 98 sync 73', '650 (-3170 35 %) z 8.7 att 61 sync 68',
      '650 (-3170 29 %) z 9.4 att 74 sync 59', '650 (1140 40 %) z 9.3 att 52 sync 64',
      '650 (1140 74 %) z 7.2 att 95 sync 66', '650 (1140 99 %) z 6.0 att 127 sync 58',
      '1150 (650 62 %) z 7.0 att 117 sync 66', '890 (640 50 %) z 8.1 att 101 sync -8',
      '890 (640 78 %) z 6.1 att 87 sync -9', '890 (630 93 %) z 4.5 att 54 sync -16',
      '640 (1160 75 %) z 5.3 att 54 sync -36', '640 (1160 69 %) z 5.7 att 71 sync -17',
      '1160 (640 96 %) z 4.9 att 86 sync -8', '270 (10 62 %) z 7.1 att -412 sync -607',
      '270 (10 81 %) z 6.9 att -581 sync -657', '270 (10 71 %) z 7.9 att -500 sync -579',
      '270 (10 58 %) z 8.1 att -520 sync -620', '270 (10 68 %) z 5.4 att -520 sync -627',
      '270 (560 78 %) z 4.7 att -556 sync -577', '20 (560 73 %) z 5.4 att -625 sync -627',
      '20 (560 73 %) z 6.4 att -625 sync -645', '20 (570 44 %) z 7.8 att -609 sync -616',
      '30 (570 36 %) z 8.1 att -580 sync -604', '280 (30 81 %) z 8.1 att -580 sync -567',
      '30 (280 90 %) z 7.3 att -512 sync -539', '30 (280 93 %) z 6.6 att -518 sync -540',
      '20 (280 74 %) z 8.4 att -518 sync -566', '20 (-1430 30 %) z 9.0 att -496 sync -582',
      '20 (540 42 %) z 6.9 att -581 sync -634', '10 (250 44 %) z 6.8 att -646 sync -663',
      '250 (540 81 %) z 4.6 att -589 sync -659', '250 (10 58 %) z 6.0 att -648 sync -629',
      '250 (10 56 %) z 5.9 att -515 sync -640', '260 (10 84 %) z 4.9 att -535 sync -616',
      '540 (250 64 %) z 5.6 att -558 sync -646', '530 (270 36 %) z 8.4 att -543 sync -625',
      '530 (20 44 %) z 8.9 att -542 sync -624', '530 (30 76 %) z 6.0 att -519 sync -613',
      '30 (510 67 %) z 6.9 att -481 sync -584', '40 (510 78 %) z 6.2 att -466 sync -593',
      '510 (40 69 %) z 6.6 att -607 sync -606', '510 (5990 47 %) z 6.6 att -607 sync -617',
      '510 (10 97 %) z 4.5 att -602 sync -634', '0 (4310 42 %) z 6.5 att -602 sync -654',
      '0 (3910 33 %) z 8.3 att -604 sync -697', '0 (4620 33 %) z 8.8 att -602 sync -664',
      '0 (2830 49 %) z 6.9 att -602 sync -636', '-30 (4910 43 %) z 6.9 att -568 sync -635',
      '-40 (530 59 %) z 5.5 att -498 sync -581', '-40 (5740 67 %) z 4.9 att -529 sync -602',
      '230 (-40 72 %) z 5.6 att -519 sync -623', '230 (-10 34 %) z 8.4 att -587 sync -642',
      '230 (-20 27 %) z 9.1 att -667 sync -642', '230 (5710 25 %) z 9.5 att -664 sync -641',
      '230 (510 38 %) z 7.9 att -658 sync -645', '240 (-30 48 %) z 6.9 att -657 sync -661',
      '240 (-10 69 %) z 7.8 att -655 sync -692', '-10 (5800 61 %) z 6.0 att -655 sync -726',
      '-20 (240 42 %) z 7.1 att -655 sync -738', '-10 (-4810 48 %) z 6.5 att -644 sync -688',
      '-20 (540 96 %) z 3.8 att -595 sync -609', '540 (250 96 %) z 3.4 att -587 sync -584',
      '510 (250 99 %) z 4.9 att -590 sync -599', '500 (240 40 %) z 8.2 att -590 sync -598',
      '500 (3420 26 %) z 10.4 att -592 sync -591', '500 (240 43 %) z 9.4 att -598 sync -604',
      '500 (240 46 %) z 9.2 att -592 sync -557', '250 (510 98 %) z 5.7 att -598 sync -581',
      '240 (-3280 74 %) z 4.9 att -596 sync -578', '0 (520 46 %) z 6.5 att -588 sync -570',
      '0 (-3370 43 %) z 7.2 att -594 sync -575', '0 (-3370 48 %) z 7.2 att -600 sync -590',
      '0 (260 63 %) z 5.8 att -602 sync -584', '0 (260 97 %) z 4.5 att -627 sync -622',
      '-10 (250 69 %) z 4.8 att -635 sync -615', '-10 (540 87 %) z 3.8 att -643 sync -660',
      '0 (530 64 %) z 5.8 att -661 sync -634', '540 (250 96 %) z 3.7 att -677 sync -601',
      '530 (250 100 %) z 3.7 att -681 sync -609', '250 (-3730 60 %) z 5.0 att -659 sync -616',
      '230 (-3730 69 %) z 5.0 att -651 sync -623', '230 (-3720 48 %) z 6.3 att -612 sync -621',
      '230 (0 76 %) z 4.8 att -604 sync -607', '10 (240 94 %) z 4.2 att -601 sync -578',
      '230 (10 75 %) z 5.1 att -582 sync -558', '240 (10 93 %) z 5.2 att -557 sync -543',
      '230 (520 38 %) z 8.5 att -557 sync -609', '230 (0 82 %) z 6.5 att -624 sync -617',
      '230 (10 84 %) z 6.7 att -611 sync -611',
    ].join(' · '),
    /* Le rapport à trois streams sur la 4.24.0.22 (4.24.0.23) : la paire de
       la tuile laissée en avance quand la référence a reculé pour la
       troisième. */
    troisStreams: [
      '-690 (-4280 50 %) z 6.2 att 206 sync 59', '-690 (-3340 45 %) z 7.3 att 200 sync 42',
      '-680 (1970 36 %) z 8.0 att 200 sync 10', '-670 (-4390 33 %) z 9.2 att 200 sync 20',
      '-670 (-4390 51 %) z 7.1 att 125 sync 20', '-670 (-4390 62 %) z 6.8 att 125 sync 20',
      '-560 (1680 46 %) z 6.3 att 47 sync 69', '-560 (-630 33 %) z 8.7 att 43 sync 59',
      '-560 (-630 44 %) z 9.0 att 47 sync 79', '-560 (-710 71 %) z 7.2 att 138 sync 99',
      '-560 (-710 70 %) z 6.7 att 228 sync 168', '-670 (-560 82 %) z 4.6 att 229 sync 137',
      '40 (-70 82 %) z 4.8 att 247 sync 554', '40 (-70 97 %) z 5.7 att 617 sync 609',
      '50 (-80 85 %) z 6.3 att 704 sync 630', '-80 (50 91 %) z 6.4 att 760 sync 670',
      '50 (-80 84 %) z 6.1 att 768 sync 688', '50 (-200 99 %) z 4.3 att 776 sync 718',
      '-200 (-1760 91 %) z 3.9 att 773 sync 708', '-190 (-50 92 %) z 4.0 att 771 sync 720',
      '-50 (290 54 %) z 6.1 att 771 sync 699', '300 (-50 98 %) z 4.0 att 768 sync 689',
      '1420 (-3530 72 %) z 8.5 att 910 sync 2120', '1420 (-1970 52 %) z 8.5 att 2194 sync 2110',
      '1410 (-1970 72 %) z 6.0 att 2218 sync 2100', '1410 (-1970 68 %) z 6.3 att 2218 sync 2120',
      '1400 (2100 49 %) z 6.9 att 2214 sync 2070', '1400 (670 73 %) z 5.8 att 2188 sync 2139',
      '1510 (930 78 %) z 4.6 att 2161 sync 2109', '1460 (1690 73 %) z 6.0 att 2129 sync 2099',
      '1460 (1690 89 %) z 5.6 att 2135 sync 2139', '1690 (1460 52 %) z 7.7 att 2158 sync 2098',
      '1690 (2310 79 %) z 6.1 att 2223 sync 2139', '1380 (1690 93 %) z 5.5 att 2230 sync 2178',
      '1380 (1690 86 %) z 5.3 att 2228 sync 2159', '1370 (1690 89 %) z 4.9 att 2226 sync 2109',
      '1460 (-1840 38 %) z 9.1 att 2221 sync 2059', '1460 (3300 28 %) z 10.6 att 2206 sync 2020',
      '1460 (5690 54 %) z 5.9 att 2206 sync 2060', '1460 (1390 80 %) z 4.8 att 2206 sync 2109',
      '1460 (-3960 61 %) z 5.1 att 2214 sync 2198', '1460 (270 54 %) z 5.3 att 2222 sync 2188',
      '270 (1700 99 %) z 3.6 att 2225 sync 2168', '1460 (-2970 82 %) z 3.8 att 2226 sync 2189',
      '-4270 (1250 95 %) z 4.0 att 2220 sync 2149', '1460 (1250 83 %) z 4.5 att 2242 sync 2228',
      '1460 (1260 86 %) z 5.6 att 2254 sync 2208', '1270 (1140 48 %) z 6.3 att 2264 sync 2198',
      '1460 (2910 36 %) z 9.4 att 2227 sync 2188', '1460 (-270 27 %) z 10.3 att 2123 sync 2138',
      '1460 (1330 26 %) z 11.8 att 2145 sync 2099', '1460 (3270 21 %) z 11.9 att 2138 sync 2116',
      '1460 (1270 60 %) z 7.8 att 2160 sync 2119', '1460 (1270 78 %) z 5.4 att 2173 sync 2198',
      '-1260 (1790 95 %) z 3.2 att 2160 sync 2189', '1460 (-5410 89 %) z 3.6 att 2190 sync 2158',
      '1460 (1780 98 %) z 4.3 att 2208 sync 2149', '1460 (1780 66 %) z 5.5 att 2211 sync 2169',
      '1460 (-3960 33 %) z 10.2 att 2209 sync 2180', '1460 (1260 38 %) z 8.9 att 2210 sync 2169',
      '1270 (1460 72 %) z 8.8 att 2219 sync 2200', '1270 (1460 96 %) z 7.1 att 2219 sync 2191',
      '1270 (1460 59 %) z 6.7 att 2271 sync 2208', '1270 (1460 95 %) z 4.3 att 2278 sync 2259',
      '1420 (-5560 52 %) z 6.2 att 2293 sync 2298', '1410 (-60 35 %) z 8.1 att 2293 sync 2239',
      '1410 (4130 31 %) z 8.4 att 2285 sync 2219', '1400 (-3280 34 %) z 7.7 att 2281 sync 2198',
      '1700 (-3270 88 %) z 4.3 att 2151 sync 2168', '1700 (4620 80 %) z 4.1 att 2168 sync 2167',
      '1700 (1460 70 %) z 4.7 att 2101 sync 2168', '1690 (4730 37 %) z 6.6 att 2101 sync 2129',
      '1420 (1690 99 %) z 4.1 att 2118 sync 2178', '1420 (1690 61 %) z 4.7 att 2121 sync 2179',
      '1420 (3060 54 %) z 5.2 att 2133 sync 2198', '1460 (-3920 57 %) z 5.6 att 2195 sync 2199',
      '1420 (3660 67 %) z 4.7 att 2189 sync 2179', '1420 (5860 67 %) z 4.7 att 2204 sync 2198',
      '1460 (4920 90 %) z 3.5 att 2209 sync 2218', '1460 (1700 82 %) z 4.5 att 2218 sync 2259',
      '3620 (1460 92 %) z 3.5 att 2246 sync 2229', '-2890 (5150 98 %) z 2.9 att 2268 sync 2219',
      '1400 (3870 92 %) z 4.3 att 2284 sync 2219', '1400 (5390 32 %) z 8.8 att 2296 sync 2208',
      '1410 (1700 50 %) z 8.8 att 2300 sync 2258', '1410 (1690 48 %) z 8.5 att 2297 sync 2219',
      '1410 (630 26 %) z 9.3 att 2301 sync 2248', '1410 (2020 43 %) z 6.4 att 2166 sync 2190',
      '1410 (-5080 56 %) z 5.8 att 2044 sync 2169', '1420 (-5080 66 %) z 5.1 att 2212 sync 2200',
      '1410 (1690 71 %) z 5.7 att 2256 sync 2180', '1400 (1700 85 %) z 4.6 att 2274 sync 2200',
      '1700 (1400 67 %) z 5.7 att 2286 sync 2200', '1700 (1400 99 %) z 4.5 att 2286 sync 2250',
      '1270 (-970 72 %) z 4.8 att 2287 sync 2250', '1460 (1540 90 %) z 3.6 att 2292 sync 2221',
      '1400 (4980 57 %) z 5.1 att 2294 sync 2248', '1400 (-4060 51 %) z 6.2 att 2298 sync 2219',
      '1400 (1190 30 %) z 9.7 att 2283 sync 2220', '1400 (3640 33 %) z 10.6 att 2231 sync 2255',
      '1400 (3640 33 %) z 10.2 att 2219 sync 2269', '1400 (-3620 24 %) z 10.4 att 2203 sync 2269',
      '1400 (1690 34 %) z 8.8 att 2203 sync 2260', '1400 (1270 48 %) z 8.4 att 2209 sync 2250',
      '1400 (1270 79 %) z 8.4 att 2214 sync 2230', '1270 (1400 84 %) z 7.4 att 2214 sync 2190',
      '1400 (1270 66 %) z 8.0 att 2134 sync 2200', '1690 (1270 66 %) z 6.5 att 2119 sync 2170',
      '1690 (-5240 55 %) z 5.8 att 2134 sync 2120', '1690 (1380 52 %) z 6.6 att 2135 sync 2149',
      '1380 (1690 80 %) z 6.0 att 2135 sync 2140', '1380 (1690 85 %) z 4.5 att 2136 sync 2129',
      '1690 (5690 70 %) z 5.0 att 2136 sync 2170', '1240 (1680 66 %) z 5.7 att 2126 sync 2179',
      '-240 (-1870 45 %) z 7.1 att 2053 sync 594', '-240 (-4170 46 %) z 7.5 att 690 sync 620',
    ].join(' · '),
    /* Le rapport de la 4.24.0.34 (4.24.0.35), une pub au début : les cent
       cinquante derniers calculs d'une session de cent quatre-vingt-quatorze
       — le premier gardé, vers +250 s. Sans relation d'horloge : ses
       déplacements sont ceux du journal (cf. plus bas). */
    salonDesequilibre: [
      '1520 (980 45 %) z 6.8 att 529', '1530 (980 42 %) z 7.0 att 474',
      '1530 (990 48 %) z 6.9 att 473', '1510 (4600 31 %) z 8.4 att 427',
      '1510 (960 46 %) z 7.6 att 526', '1000 (1510 72 %) z 6.5 att 540',
      '1510 (1000 79 %) z 6.0 att 540', '1000 (-5780 64 %) z 5.3 att 537',
      '1510 (1000 98 %) z 4.4 att 531', '1510 (5350 50 %) z 8.6 att 483',
      '1510 (-4800 48 %) z 6.2 att 477', '1510 (980 45 %) z 6.4 att 486',
      '1520 (980 72 %) z 4.4 att 482', '1510 (5940 46 %) z 6.5 att 495',
      '1510 (-2900 36 %) z 7.0 att 500', '1510 (-5570 51 %) z 6.6 att 497',
      '1510 (4800 40 %) z 7.3 att 543', '1520 (980 60 %) z 5.4 att 543',
      '1530 (230 32 %) z 8.3 att 486', '1530 (-1200 27 %) z 9.3 att 434',
      '1530 (1680 28 %) z 9.1 att 421', '1530 (1680 33 %) z 9.0 att 425',
      '1520 (5440 46 %) z 7.1 att 490', '1510 (4800 43 %) z 7.7 att 540',
      '1510 (5460 44 %) z 7.9 att 536', '1510 (-2090 31 %) z 9.5 att 491',
      '1510 (990 34 %) z 8.2 att 436', '1510 (1000 58 %) z 7.1 att 428',
      '1000 (-2350 49 %) z 5.7 att 431', '1000 (3710 47 %) z 7.1 att 525',
      '990 (-1970 56 %) z 5.4 att 546', '980 (1520 79 %) z 5.0 att 553',
      '1520 (980 50 %) z 6.8 att 546', '-550 (-30 100 %) z 4.1 att 293',
      '-550 (-20 87 %) z 4.9 att -1025', '-20 (-550 99 %) z 4.7 att -1063',
      '-550 (-10 96 %) z 4.4 att -1080', '-20 (-5120 48 %) z 5.7 att -1070',
      '-20 (3860 48 %) z 6.5 att -1070', '-20 (2710 64 %) z 6.5 att -1073',
      '-20 (2710 69 %) z 4.6 att -1071', '-20 (170 46 %) z 6.5 att -1064',
      '-30 (-1410 41 %) z 7.3 att -1077', '-30 (-1410 43 %) z 8.0 att -1070',
      '-30 (-1410 33 %) z 8.6 att -1077', '-30 (-4250 33 %) z 8.7 att -1092',
      '-30 (4990 33 %) z 7.9 att -1107', '-30 (-3010 33 %) z 8.2 att -1110',
      '-30 (-3010 24 %) z 9.0 att -1109', '-30 (3800 32 %) z 8.2 att -984',
      '-30 (-190 29 %) z 8.6 att -980', '-30 (5760 30 %) z 9.5 att -993',
      '-20 (-4500 49 %) z 6.9 att -998', '-30 (-580 41 %) z 7.8 att -1022',
      '-20 (-4480 39 %) z 8.0 att -1029', '-10 (5070 58 %) z 6.2 att -1078',
      '-10 (-1960 54 %) z 7.2 att -1080', '-10 (-540 53 %) z 6.7 att -1009',
      '-20 (-540 68 %) z 6.2 att -996', '-20 (-540 68 %) z 6.1 att -996',
      '-20 (-540 48 %) z 7.6 att -1004', '-20 (-540 38 %) z 8.4 att -1058',
      '-20 (-570 28 %) z 9.2 att -1089', '-20 (-5190 29 %) z 9.5 att -1088',
      '-20 (-580 50 %) z 7.2 att -1083', '-10 (-560 66 %) z 6.4 att -1062',
      '-560 (-10 99 %) z 6.6 att -1058', '-10 (-560 88 %) z 6.2 att -1050',
      '-560 (-10 77 %) z 6.4 att -1049', '-560 (-20 100 %) z 5.3 att -1049',
      '-20 (-560 77 %) z 5.8 att -1045', '-560 (-20 83 %) z 6.3 att -1042',
      '-20 (-5930 35 %) z 9.0 att -1035', '-20 (-570 50 %) z 7.4 att -1026',
      '-20 (-570 46 %) z 6.9 att -1024', '-20 (-550 48 %) z 7.5 att -1030',
      '-20 (-560 96 %) z 5.0 att -1030', '-20 (-560 65 %) z 6.6 att -1031',
      '-20 (-2840 58 %) z 6.4 att -1035', '-20 (-2840 49 %) z 7.4 att -1034',
      '-10 (-2840 39 %) z 8.1 att -1037', '-10 (-4230 34 %) z 9.2 att -1039',
      '0 (-4230 51 %) z 7.0 att -1037', '-40 (-580 50 %) z 6.7 att -1034',
      '-40 (-570 61 %) z 6.1 att -1031', '-30 (-570 70 %) z 6.2 att -1038',
      '-30 (-560 63 %) z 6.4 att -1043', '-20 (-560 53 %) z 7.5 att -1038',
      '-20 (-4150 29 %) z 9.3 att -1038', '-20 (-6000 32 %) z 8.2 att -1035',
      '-30 (-560 35 %) z 8.6 att -1032', '-30 (-550 75 %) z 6.8 att -1037',
      '-550 (-20 79 %) z 5.9 att -1032', '-30 (-560 77 %) z 6.2 att -1032',
      '-550 (-10 77 %) z 6.4 att -1030', '-560 (-30 92 %) z 5.4 att -1025',
      '-560 (-30 77 %) z 6.7 att -1029', '-560 (-10 53 %) z 8.1 att -1025',
      '-560 (-20 58 %) z 8.2 att -1030', '-560 (5930 30 %) z 10.3 att -1035',
      '-560 (-5010 41 %) z 8.9 att -1029', '-560 (4500 52 %) z 7.9 att -1045',
      '-560 (-10 60 %) z 7.2 att -1035', '-580 (0 81 %) z 5.3 att -1029',
      '2550 (-3920 80 %) z 4.2 att 285', '3780 (-870 54 %) z 6.3 att 1584',
      '4310 (3780 65 %) z 6.2 att 3282', '3780 (4310 78 %) z 6.7 att 3286',
      '3780 (4310 96 %) z 6.4 att 3286', '4310 (3780 78 %) z 7.5 att 3278',
      '4310 (3760 28 %) z 10.5 att 3274', '4310 (-4990 22 %) z 10.9 att 3274',
      '60 (3750 92 %) z 3.9 att 3222', '60 (3750 46 %) z 6.4 att -799',
      '50 (3750 41 %) z 7.0 att -824', '60 (-1410 38 %) z 7.3 att -1062',
      '40 (-1410 30 %) z 9.8 att -1063', '50 (-5720 66 %) z 7.0 att -1063',
      '60 (-5720 45 %) z 9.2 att -1063', '50 (-5720 35 %) z 8.6 att -1056',
      '50 (190 38 %) z 7.6 att -944', '40 (190 42 %) z 7.7 att -937',
      '40 (-470 42 %) z 8.6 att -1057', '-510 (5650 27 %) z 9.3 att -1056',
      '-510 (4180 39 %) z 8.3 att -1056', '-480 (40 47 %) z 6.9 att -1057',
      '-490 (40 49 %) z 6.9 att -1051', '-470 (40 77 %) z 6.6 att -1035',
      '-490 (40 61 %) z 7.6 att -1021', '-490 (-5010 37 %) z 8.4 att -1020',
      '-490 (-5010 33 %) z 8.9 att -1024', '-490 (-5530 33 %) z 8.7 att -1025',
      '-490 (-5530 51 %) z 5.5 att -1043', '20 (-500 52 %) z 6.8 att -1039',
      '20 (-4930 46 %) z 6.4 att -1031', '20 (4310 34 %) z 8.5 att -1032',
      '20 (-4890 30 %) z 9.0 att -1027', '20 (-1500 47 %) z 7.4 att -1026',
      '20 (-500 77 %) z 6.3 att -1022', '-500 (40 86 %) z 6.1 att -1026',
      '40 (-510 87 %) z 6.1 att -1031', '-510 (40 90 %) z 6.7 att -1036',
      '40 (-510 52 %) z 8.0 att -1036', '40 (-510 67 %) z 6.6 att -1036',
      '40 (-500 71 %) z 5.6 att -1026', '40 (-170 51 %) z 7.3 att -1026',
      '20 (-170 68 %) z 6.2 att -1009', '40 (-1500 71 %) z 5.5 att -1006',
      '50 (830 73 %) z 4.9 att -1014', '-480 (-1500 96 %) z 3.9 att -1018',
    ].join(' · '),
  };
  const src = readFileSync(join(SUPPORT, 'content.test.js'), 'utf8');
  // Une déclaration du calage : une ligne, ou un bloc jusqu'à son accolade fermante.
  const decl = (nom) => {
    const i = src.indexOf(`\n    const ${nom} = `);
    if (i < 0) return `throw new Error('introuvable : ${nom}');`;
    const l0 = src.slice(i + 1).split('\n')[0].trimEnd();
    const fin = l0.endsWith('({') ? src.indexOf('\n    });', i) + 8 : l0.endsWith('{') ? src.indexOf('\n    };', i) + 7 : src.indexOf(';\n', i) + 1;
    return src.slice(i + 1, fin);
  };
  const code = ['mediane', 'FORT', 'BORD_MS', 'grouper', 'CALAGE', 'pointsDe', 'enchainer', 'premiersDe', 'estSalon', 'mesurerSon', 'accorde',
                'tient', 'signeMs', 'secondes', 'texteMesure'].map(decl).join('\n');
  const CFG = { SALLE_ECOUTE_MAX_MS: Number((/SALLE_ECOUTE_MAX_MS:\s*([\d_]+)/.exec(src) || [, 'NaN'])[1].replace(/_/g, '')) };
  let regle = null;
  try { regle = new Function('CFG', `${code}\nreturn { mesurerSon, accorde, tient, texteMesure };`)(CFG); } catch (e) { regle = { erreur: String(e) }; }
  // Un calcul, tel que le rapport l'écrit : « 1180 (1400 93 %) z 4.3 att -187 sync -102 ».
  const RX = /^(-?\d+)(?: \((-?\d+) (\d+) %\))? z ([\d.]+)(?: att (-?\d+))?(?: sync (-?\d+))?$/;
  const lire = (txt) => txt.split(' · ').map((e, i) => {
    const [, ms, ms2, pct, z, , sync] = RX.exec(e.trim());
    return { ms: +ms, ms2: ms2 === undefined ? null : +ms2, r: 1, r2: pct === undefined ? 0 : +pct / 100, z: +z,
             sync: sync === undefined ? NaN : +sync, debut: i * 5_300 };
  });
  /* Ce que le calage dit à chaque calcul : son verdict, et s'il décide —
     l'accord de deux verdicts, tel que le code le juge. Le segment : depuis
     le dernier déplacement du pilote d'avant — là où la relation d'horloge
     saute, ou, sans elle, aux calculs que le journal dit (`coupes`). */
  const rejouer = (txt, coupes = null) => {
    if (!regle.mesurerSon) return [];
    const h = lire(txt);
    const ruptures = coupes || h.map((x, i) => (i && Math.abs(x.sync - h[i - 1].sync) > 300 ? i : 0)).filter(Boolean);
    let avant = null;
    return h.map((_, k) => {
      const seg = Math.max(0, ...ruptures.filter((r) => r <= k));
      const v = regle.mesurerSon(h.slice(0, k + 1), seg * 5_300, 1);
      const decide = regle.accorde(avant, v);
      avant = v;
      return { k: k + 1, seg, v, decide };
    });
  };
  const dire = (x) => (x.v.refus ? `${x.k} ${x.v.refus}` : `${x.k} ${x.decide ? 'DÉCIDE' : 'vise'} ${x.v.ms}${x.v.seule ? ' (seule)' : ''} · ${x.v.voix.map((g) => `${g.ms} (${g.n1})`).join(' · ')}`);
  // Les états successifs, sans répéter le même : « 42 vise -3840 … | 43 DÉCIDE -3840 … ».
  const suite = (l) => l.filter((x, i) => !i || dire(x).replace(/-?\d+/g, '#') !== dire(l[i - 1]).replace(/-?\d+/g, '#')).map(dire).join(' | ');
  const decisions = (l) => l.filter((x) => x.decide);

  /* LE QUATORZIÈME : le son a entendu « B » 3,8 s en retard sur « A », qui
     a le son — une voix à −4,5 s, une à −3,85 —, quand l'horloge disait
     0,7 s. Après l'avance de A par le pilote d'avant (calcul 28), la règle
     décide −38xx ms au quarante et unième calcul — reculer A —, et ne dit
     jamais autre chose : la plus haute des deux voix ; avant, rien. Au
     quarante-troisième jusqu'à la 4.24.0.25 : six calculs nets exigés, et
     non plus huit (cf. CALAGE).
     Mutants — la plus basse des voix ; les voix liées à 450 ms (les deux
     voix, à 650 l'une de l'autre, seraient deux sources seules loin : rien). */
  const d14 = rejouer(ECOUTES_REELLES.quatorzieme);
  const s14 = decisions(d14.filter((x) => x.seg === 27));
  ok('le quatorzième rapport rejoué : B en retard de 3,8 s sur A, décidé au quarante et unième calcul — la plus haute des deux voix, et rien d\'autre',
     d14.length === 150 && s14.length > 0 && s14[0].k === 41 && s14.every((x) => x.v.ms >= -3_950 && x.v.ms <= -3_800 && !x.v.seule)
     && s14[0].v.voix.length === 2 && s14[0].v.voix[0].ms < -4_300 && decisions(d14.filter((x) => x.seg < 27)).length === 0,
     regle.erreur || suite(d14));

  /* LE HUITIÈME : une source seule, à 1,04 s puis 2,37 s — l'écho d'un live
     dont le lecteur a sauté, sur une paire que l'œil voyait juste : jamais
     une décision. Mutant — la source seule suivie au-delà de 0,5 s. */
  const d8 = rejouer(ECOUTES_REELLES.huitieme);
  ok('le huitième rapport rejoué : « une source seule, à 10xx ms — un écho, peut-être » — jamais une décision',
     d8.length === 150 && decisions(d8).length === 0
     && d8.some((x) => /^une source seule, à 10\d\d ms — un écho, peut-être : rien ne bouge$/.test(x.v.refus || '')),
     regle.erreur || suite(d8));

  /* LE NEUVIÈME : un salon à 40 ms — −300 et 40 —, et une source à 1,1 s,
     plus lourde, sa deuxième voix au sixième de la première : un écho.
     Décidé : 40, au septième calcul (au neuvième jusqu'à la 4.24.0.25),
     puis 20 — jamais l'écho. Mutant — une deuxième voix au sixième prise
     pour un salon (l'écho suivi). */
  const d9 = rejouer(ECOUTES_REELLES.neuvieme);
  const s9 = decisions(d9);
  ok('le neuvième rapport rejoué : le salon à 40 ms décidé, l\'écho à 1,1 s jamais — « une source seule, à 11xx ms »',
     d9.length === 137 && s9.length > 0 && s9[0].v.ms === 40 && s9[0].k === 7 && s9.every((x) => Math.abs(x.v.ms) <= 100)
     && d9.some((x) => /^une source seule, à 11\d\d ms — un écho, peut-être : rien ne bouge$/.test(x.v.refus || '')),
     regle.erreur || suite(d9));

  /* LE DOUZIÈME : un salon 660 · 880 · 1170 — la voix de l'ancre chez la
     tuile, le jeu, la voix de la tuile chez l'ancre (4.24.0.20). Décidé :
     1175, la plus haute, au quinzième calcul — deux voix du salon établies,
     660 et 1175, le jeu au suivant ; au dix-septième, sur les trois,
     jusqu'à la 4.24.0.25 —, avant que le pilote d'avant ne cale sur 634, la
     voix de l'ancre. Mutants — la plus basse ;
     le seuil d'équilibre qui tient un salon pour une source seule. */
  const d12 = rejouer(ECOUTES_REELLES.douzieme);
  const s12 = decisions(d12.filter((x) => x.seg === 3));
  ok('le douzième rapport rejoué : 1175, la plus haute voix du salon, décidé au quinzième calcul — jamais la voix de l\'ancre',
     d12.length === 127 && s12.length > 0 && s12[0].k === 15 && s12[0].v.voix.length === 2 && s12[1]?.v.voix.length === 3
     && s12.every((x) => x.v.ms >= 1_100 && x.v.ms <= 1_200 && x.v.voix.some((g) => g.ms >= 600 && g.ms <= 700)),
     regle.erreur || suite(d12));

  /* LE RAPPORT À TROIS STREAMS (4.24.0.23) : la tuile calée à −560 ms,
     puis laissée là quand la référence a reculé de 1,23 s pour la
     troisième (calcul 23). Ce que la règle en a fait jusqu'à la 4.24.0.34 :
     « une source seule, à 1,4 s — un écho, peut-être », quatre-vingts
     calculs durant ; au cent-quatorzième seulement, une seconde voix assez
     lourde, 1690 décidé. C'était le calage qui avait créé ce décalage-là, en
     reculant la référence sans elle — d'où, en 4.24.0.23, la tuile calée qui
     suit la référence (188). Mais la seconde voix était là dès le
     trente-troisième calcul : à 1690, 0,28 s au-dessus de la plus lourde —
     un salon déséquilibré (4.24.0.35), décidé au trente-quatrième, sur la
     même voix. Restent « une source seule » les cinq calculs d'avant elle,
     et les huit où elle n'a plus qu'un premier pic. */
  const d3 = rejouer(ECOUTES_REELLES.troisStreams);
  const apres3 = d3.filter((x) => x.seg === 22);
  const s3 = decisions(apres3);
  ok('le rapport à trois streams rejoué : laissée 1,4 s en avance par la référence, la tuile — 1410 ms, une seconde voix à 1690 — est un salon déséquilibré, décidé au trente-quatrième calcul et non plus au cent-quatorzième',
     d3.length === 116 && decisions(d3.filter((x) => x.seg === 0)).every((x) => x.v.ms >= -700 && x.v.ms <= -500)
     && s3.length === 72 && s3[0].k === 34 && s3[0].v.ms === 1_690 && s3[0].v.desequilibre === true
     && s3.every((x) => x.v.ms >= 1_690 && x.v.ms <= 1_695)
     && apres3.filter((x) => /^une source seule, à 14\d\d ms/.test(x.v.refus || '')).length === 13,
     regle.erreur || suite(d3));

  /* LE RAPPORT DE LA 4.24.0.34 (4.24.0.35), une pub au début. Deux voix,
     1510 et 1000 ms — vingt-quatre premiers pics pour l'une, deux à six
     pour l'autre, sous le quart : « une source seule, un écho » de la
     première minute après la pub à +405 s ; décidé au soixante-seizième
     calcul de la session (+410 s), quand la seconde a atteint le quart
     pile, 6 sur 24. Rejoué ici depuis le quarante-cinquième, le premier gardé :
     ses calculs 12 à 31 sont les vingt que le pilote refusait, ses 32 et 33
     ceux qui ont décidé. Désormais, chacun des vingt décide 1510 — la même
     voix —, en salon déséquilibré ; deux calculs à une seule voix restent
     « une source seule » ; et ses trois autres segments — après le recul
     de +416 s, l'avance de +796 s, le recul de +836 s (calculs 34, 105,
     113) — décident ce que le pilote a décidé : −20 à −30 ms, 4310 ms au
     cent-douzième (+835 s), 40 à 50 ms.
     Mutants — l'ancienne règle ; la seconde voix distincte à 100 ms ou à
     300 ; la plus lourde visée au lieu de la plus haute ; le salon
     déséquilibré près de zéro aussi ; le verdict qui ne le dit pas. */
  const dS = rejouer(ECOUTES_REELLES.salonDesequilibre, [33, 104, 112]);
  const sS = (seg) => decisions(dS.filter((x) => x.seg === seg));
  const s34 = dS.filter((x) => x.seg === 0);
  ok('le rapport de la 4.24.0.34 rejoué : 1510 et 1000 ms, la seconde voix sous le quart — un salon déséquilibré, décidé à chacun des vingt calculs que le pilote refusait comme un écho',
     dS.length === 150 && s34.length === 33
     && s34.slice(11, 31).every((x) => x.decide && x.v.ms === 1_510 && x.v.desequilibre === true)
     && s34.slice(5, 7).every((x) => /^une source seule, à 151\d ms — un écho, peut-être : rien ne bouge$/.test(x.v.refus || ''))
     && s34.slice(31).every((x) => x.decide && x.v.ms === 1_510 && x.v.desequilibre === false)
     && sS(0).every((x) => x.v.ms === 1_510) && sS(0).filter((x) => x.v.desequilibre).length === 20
     && sS(33).length === 60 && sS(33).every((x) => x.v.ms >= -30 && x.v.ms <= -20 && !x.v.desequilibre)
     && sS(104).length === 1 && sS(104)[0].k === 112 && sS(104)[0].v.ms === 4_310 && !sS(104)[0].v.desequilibre
     && sS(112).length === 31 && sS(112).every((x) => x.v.ms >= 40 && x.v.ms <= 50 && !x.v.desequilibre),
     regle.erreur || suite(dS));

  /* LE SALON DÉSÉQUILIBRÉ, AUX BORDS (4.24.0.35). Trente calculs posés, z 6 :
     une voix lourde à 1400 ms (vingt-sept premiers pics), une seconde à
     trois. À 1650, 0,25 s au-dessus : décidé, la plus haute — et le verdict
     le dit ; à 1600, 0,2 s pile : décidé ; à 1590 : « une source seule ». À
     1000, en dessous : décidé, 1400 — la plus haute, ici la plus lourde. Une
     seconde voix d'un seul premier pic n'en est pas une. Près de zéro, rien
     ne change : 300 et 550, une source seule — la plus lourde, 300. */
  const pose = (...voix) => voix.flatMap(([ms, n]) => Array.from({ length: n }, () => ms))
    .map((ms, i) => ({ ms, ms2: null, r: 1, r2: 0, z: 6, debut: i * 5_300 }));
  const bords = regle.mesurerSon ? [
    [[1_400, 27], [1_650, 3]], [[1_400, 27], [1_600, 3]], [[1_400, 27], [1_590, 3]],
    [[1_400, 27], [1_000, 3]], [[1_400, 28], [1_650, 1]], [[300, 27], [550, 3]],
  ].map((v) => regle.mesurerSon(pose(...v), 0, 1)) : [];
  const [b1650, b1600, b1590, b1000, bSeul, bZero] = bords;
  ok('le salon déséquilibré aux bords : une seconde voix à 0,2 s au moins de la plus lourde, loin de zéro — la plus haute visée ; à 0,19 s, d\'un seul pic, ou près de zéro, rien de changé',
     bords.length === 6
     && b1650.ms === 1_650 && b1650.desequilibre === true
     && regle.texteMesure(b1650) === 'en avance de 1.65 s (+1650 ms, un salon déséquilibré) · voix +1400 (27) · +1650 (3) · 30 calculs nets'
     && b1600.ms === 1_600 && b1600.desequilibre === true
     && b1590.refus === 'une source seule, à 1400 ms — un écho, peut-être : rien ne bouge'
     && b1000.ms === 1_400 && b1000.desequilibre === true
     && bSeul.refus === 'une source seule, à 1400 ms — un écho, peut-être : rien ne bouge'
     && bZero.ms === 300 && bZero.seule === true && bZero.desequilibre === false
     && regle.texteMesure(bZero) === 'en avance de 0.30 s (+300 ms) · voix +300 (27) · +550 (3) · 30 calculs nets',
     regle.erreur || JSON.stringify(bords.map((v) => (v.refus ? v.refus : { ms: v.ms, d: v.desequilibre, t: regle.texteMesure(v) }))));

  /* LA TENUE, SUR DES VERDICTS POSÉS. Au banc en direct, qu'une fenêtre
     n'entende pas la plus haute voix juste après une correction dépend du
     tirage : la règle d'avant, qui ne tenait qu'une tuile calée, a fait
     redescendre « india » au premier tour du 183, et y est passée au tour
     des mutants. Ici, à chaque fois : corrigée, une tuile qui
     n'entend plus que la voix d'en dessous, à −280 ms, ne redescend pas —
     vérifiée comme calée ; elle monte vers une voix plus haute, +340 ; libre,
     un retard de 0,3 s se corrige ; la grappe entière descendue sous
     −0,4 s, elle redescend. Mutants — pas de tenue ; la tenue d'avant (la
     seule tuile calée, dans les deux sens). */
  const voixA = (...l) => l.map((ms) => ({ ms, n1: 3 }));
  const cas = regle.tient ? [
    ['vérification', { ms: -280, voix: voixA(-280) }, true],
    ['calée', { ms: -300, voix: voixA(-600, -300) }, true],
    ['vérification', { ms: 340, voix: voixA(-290, 0, 340) }, false],
    ['calée', { ms: 340, voix: voixA(-290, 0, 340) }, false],
    [undefined, { ms: -300, voix: voixA(-300) }, false],
    ['calée', { ms: -1520, voix: voixA(-2120, -1830, -1520) }, false],
  ].map(([etat, v, attendu]) => ({ etat, ms: v.ms, tient: regle.tient(etat, v), attendu })) : [];
  ok('la tenue, jugée par le code : corrigée, une tuile ne redescend pas vers la voix d\'en dessous ; elle monte vers une plus haute ; libre, elle se corrige ; la grappe descendue, elle redescend',
     cas.length === 6 && cas.every((x) => x.tient === x.attendu),
     regle.erreur || JSON.stringify(cas));
});

/* ═════════ L'ÉCOUTE QUI SUIT LA PISTE COURANTE (4.24.0.22) ═══════════════════
   LE SECOND RAPPORT RÉEL DE LA 4.24.0.21 : deux streams, 702 s d'écoute et
   pas un calcul ; la tuile muette à « silence 100 % », reliée une fois, la
   référence à 0 %. Sa capture écoutait une piste que le lecteur ne
   nourrissait plus. Ce scénario tient le témoin de Chromium — ce que
   l'imitation de « kilo » suppose —, la capture qui suit la piste courante,
   l'AudioWorklet, et son repli quand la page refuse le module. */
scenario('186. L\'écoute d\'une tuile — la capture suit la piste courante ; l\'AudioWorklet, et son repli', async () => {
  /* LE TÉMOIN, mesuré ici même sur un élément nourri par un fichier — comme
     un lecteur MSE, et contrairement à un srcObject : un changement de
     source AJOUTE une piste à la capture ; l'ancienne reste « live »,
     muette ; la dernière porte le son. Et une seconde capture du même
     élément rend la première muette — d'où une seule capture par élément.
     Si Chromium change, ce test le dit, et l'imitation est à revoir. */
  const t = await browser.newPage();
  await t.setContent('<video id="v" muted playsinline></video>');
  const temoin = await t.evaluate(async () => {
    const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
    // Vingt secondes d'un sinus de f Hz, en WAV.
    const wav = (f) => {
      const sr = 22050, n = sr * 20, b = new ArrayBuffer(44 + n * 2), d = new DataView(b);
      const s = (o, x) => { for (let i = 0; i < x.length; i++) d.setUint8(o + i, x.charCodeAt(i)); };
      s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
      d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
      s(36, 'data'); d.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * i / sr) * 12000, true);
      return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    };
    const ac = new AudioContext();
    await ac.resume().catch(() => {});
    // Le niveau d'une piste, en log10 de la puissance : −8 est le silence.
    const niveau = async (p) => {
      const an = ac.createAnalyser(); an.fftSize = 2048;
      const src = ac.createMediaStreamSource(new MediaStream([p])); src.connect(an);
      await dormir(600);
      const x = new Float32Array(2048); an.getFloatTimeDomainData(x);
      let s = 0; for (const y of x) s += y * y;
      src.disconnect();
      return Math.round(Math.log10(s / x.length + 1e-8) * 100) / 100;
    };
    /* UNE PISTE QUI DOIT SONNER SE REMESURE, une qui doit se taire non. Au
       banc complet chargé (4.25.0.12), la toute première mesure a lu le
       silence : la lecture avait démarré, le son pas encore. Attendre plus
       longtemps une fois pour toutes aurait déplacé le seuil ; on remesure
       jusqu'à cinq fois ce qui doit porter le son — un silence qui dure, lui,
       reste un silence, et la piste qui doit se taire n'est mesurée qu'une
       fois. */
    const sonore = async (p) => { let n = -8; for (let i = 0; i < 5 && n <= -4; i++) n = await niveau(p); return n; };
    const v = document.getElementById('v');
    v.src = wav(440); await v.play(); await dormir(600);
    const flux = v.captureStream();
    const avant = { pistes: flux.getAudioTracks().length, niveau: await sonore(flux.getAudioTracks()[0]) };
    v.src = wav(660); await v.play(); await dormir(1200);
    const l = flux.getAudioTracks();
    const apres = { pistes: l.length, etats: l.map((p) => p.readyState), ancienne: await niveau(l[0]), derniere: await sonore(l[l.length - 1]) };
    const f2 = v.captureStream();
    const seconde = { nouvelle: await sonore(f2.getAudioTracks()[0]), premiere: await niveau(l[l.length - 1]) };
    return { avant, apres, seconde };
  }).catch((e) => ({ erreur: String(e) }));
  await t.close();
  /* FIREFOX N'A PAS CE PIÈGE : la même piste suit le changement de source, et
     deux captures sonnent ensemble. Lire la dernière piste y vaut aussi. */
  ok(MOTEUR === 'firefox' ? 'Firefox, mesuré : un changement de source garde la piste de la capture, et son son ; une seconde capture ne tait pas la première'
    : 'Chromium, mesuré : un changement de source ajoute une piste à la capture — l\'ancienne « live » et muette, la dernière porte le son —, et une seconde capture rend la première muette',
     temoin.avant?.pistes === 1 && temoin.avant.niveau > -4
     && temoin.apres?.pistes === (MOTEUR === 'firefox' ? 1 : 2) && temoin.apres.etats.every((x) => x === 'live')
     && (MOTEUR === 'firefox' || temoin.apres.ancienne < -7) && temoin.apres.derniere > -4
     && temoin.seconde?.nouvelle > -4 && (MOTEUR === 'firefox' ? temoin.seconde.premiere > -4 : temoin.seconde.premiere < -7),
     JSON.stringify(temoin));

  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  // Les calculs d'une paire, tels que le rapport les écrit : le pic, et z.
  const calculs = (r, cle) => String(r.ecoute?.historique?.[cle] || '').split(' · ').filter(Boolean)
    .map((x) => ({ ms: Number((/^(-?\d+)/.exec(x) || [])[1]), z: Number((/ z (-?[\d.]+)/.exec(x) || [])[1]) }));
  // Nets et à zéro : deux des trois derniers au moins — la machine chargée en manque un parfois.
  const nets = (l) => l.length >= 3 && l.slice(-3).filter((h) => h.z >= 5 && Math.abs(h.ms) <= 60).length >= 2;
  const silence = (r, ch) => Number((/silence (\d+) %/.exec(r.tuiles?.[ch]?.ecoute || '') || [])[1]);

  /* L'AUDIOWORKLET, ET SON REPLI. « xray », « kilo » et « november »
     passent les mêmes trois sons, au même instant. L'écoute allumée,
     « xray » et « kilo » mesurent par le worklet ; la page de « november »
     refuse le module : l'ancien nœud prend le relais, et le rapport dit
     pourquoi. Les deux paires calculent, nettes, à zéro. Mutants — le
     worklet jamais tenté ; le refus sans repli (plus une mesure). */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'kilo', 'november'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await page.evaluate(() => window.tse.salle.ecoute());
  await attendre(page, () => {
    const h = window.tse.salle.rapport().ecoute?.historique || {};
    return ['xray~kilo', 'xray~november'].every((k) => String(h[k] || '').split(' · ').filter(Boolean).length >= 3);
  }, 90_000);
  const r1 = await rapport();
  ok('l\'AudioWorklet mesure ; la page refuse son module, l\'ancien nœud prend le relais — le rapport dit lequel, et pourquoi —, et les deux paires calculent, nettes, à zéro',
     /^running · \d+ Hz · silence \d+ % · reliée 1 · worklet · pistes 1 · blocs \d+\/10 s$/.test(r1.tuiles?.xray?.ecoute || '')
     && /^running · \d+ Hz · silence \d+ % · reliée 1 · worklet · pistes 1 · blocs \d+\/10 s$/.test(r1.tuiles?.kilo?.ecoute || '')
     && /^running · \d+ Hz · silence \d+ % · reliée 1 · script \(module refusé : AbortError\) · pistes 1 · blocs \d+\/10 s$/.test(r1.tuiles?.november?.ecoute || '')
     && ['xray', 'kilo', 'november'].every((ch) => silence(r1, ch) < 50)
     && nets(calculs(r1, 'xray~kilo')) && nets(calculs(r1, 'xray~november')),
     JSON.stringify({ xray: r1.tuiles?.xray?.ecoute, kilo: r1.tuiles?.kilo?.ecoute, november: r1.tuiles?.november?.ecoute,
                      historique: r1.ecoute?.historique }));

  /* LA TUILE QUI CHANGE DE SOURCE — le second rapport réel. « kilo »
     recharge son flux sans recharger sa page : sa capture gagne une piste,
     l'ancienne se tait. L'écoute s'y relie — « reliée 2 · pistes 2 » —,
     n'est pas muette, et la paire calcule encore, nette, à zéro, sur ce qui
     suit. Mutant — la capture laissée sur sa première piste : silence
     100 %, plus un calcul, comme au rapport. */
  const n0 = calculs(r1, 'xray~kilo').length;
  const change = await cadre('kilo')?.evaluate(() => { window.__changerSource(); return true; }).catch((e) => String(e));
  await wait(page, 30_000);
  const r2 = await rapport();
  const apres = calculs(r2, 'xray~kilo').slice(n0);
  ok('« kilo » change de source : sa capture gagne une piste, l\'écoute s\'y relie — reliée 2, pistes 2 —, n\'est pas muette, et la paire calcule encore, nette, à zéro',
     change === true && /^running · \d+ Hz · silence \d+ % · reliée 2 · worklet · pistes 2 · blocs \d+\/10 s$/.test(r2.tuiles?.kilo?.ecoute || '')
     && silence(r2, 'kilo') < 50 && apres.length >= 4 && nets(apres)
     && /· reliée 1 · worklet · pistes 1 · blocs \d+\/10 s$/.test(r2.tuiles?.xray?.ecoute || ''),
     JSON.stringify({ change, kilo: r2.tuiles?.kilo?.ecoute, xray: r2.tuiles?.xray?.ecoute, apres }));
  await page.close();
});

/* ═════════ TROIS STREAMS : CE QUI EST CALÉ SUIT LA RÉFÉRENCE (4.24.0.23) ═════
   Le premier rapport réel à trois streams sur la 4.24.0.22 : la référence
   recule de 0,44 s pour une tuile, qui est calée ; puis de 1,23 s pour la
   troisième — et la première, sans verdict à ce calcul-là, reste où elle
   était : 1,4 s d'avance, que la règle de l'écho tient pour une source
   seule, sept minutes. Ici la même suite, à l'échelle 0,1 : « mike » (une
   voix, 0,3 s en retard) décidée la première ; elle se tait ; « lima » (un
   salon loin derrière) décidée ensuite. */
scenario('188. Trois streams — la référence recule pour l\'une, celle qui était calée la suit', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const taire = (ch, poids) => cadre(ch)?.evaluate((p) => { for (let i = 0; i < 3; i++) window.__taireVoix(i, p); }, poids).catch(() => null);
  /* OÙ SONT VRAIMENT LES VOIX, lu dans les faux lecteurs : celle de « mike »
     passe 300 ms après « xray », les deux plus hautes de « lima » 2,9 et
     3,05 s après — le calage s'aligne sur celle qu'il entend (cf. le 182) —,
     plus ce que chacun a pris de latence depuis. En ms, positif : en avance. */
  const prise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  const vraie = async (ch, D) => {
    const t = await prise(ch), r = await prise('xray');
    return t == null || r == null ? null : Math.round(-(D + t - r));
  };
  const calees = async (ms) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 2_000)) {
      const k = (await rapport()).calage;
      if (k?.etat === 'actif · calée' && k?.tuiles?.mike === 'calée' && k?.tuiles?.lima === 'calée'
        && Math.abs(await vraie('mike', 300) ?? 1e9) < 150
        && (Math.abs(await vraie('lima', 2900) ?? 1e9) < 150 || Math.abs(await vraie('lima', 3050) ?? 1e9) < 150)) return true;
    }
    return false;
  };

  /* « mike » d'abord, « lima » muette : la référence recule pour « mike ».
     Puis « mike » se tait — plus un verdict d'elle —, et « lima » parle :
     décidée, la référence recule de 2,4 s environ, et « mike », vérifiée
     sans verdict, recule avec elle, du même pas, dans le même geste. Deux
     corrections : une par relation qui a changé — pas celles de la
     référence, ni de ce qui la suit. Le son revenu, tout est calé, sans une
     correction de plus.
     Mutants — la tuile calée laissée là : elle finirait 2,6 s en avance,
     une source seule, et la règle de l'écho ne la rattraperait plus ; une
     tuile libre emmenée aussi ; les corrections comptées à la tuile qui
     bouge, la référence comprise ; le recul de la référence, lu un instant
     en retard, pris pour un rechargement. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'mike', 'lima'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  /* Et la référence lit sa position comme un vrai lecteur, un instant en
     retard sur son recul : la sonde le prenait pour un rechargement (182,
     au premier tour) — et un rechargement de la référence délie tout. */
  await cadre('xray')?.evaluate(() => window.__seekLent(1500)).catch(() => null);
  await taire('lima', 0);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const un = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => / → xray recule de /.test(x)), 150_000);
  await taire('mike', 0);
  await taire('lima', 1);
  /* Le salon de « lima » est loin : tant qu'une seule de ses voix s'entend, la
     règle de l'écho attend la seconde, et c'est ce qu'elle doit faire. Mesuré
     vingt et une fois sur GitHub : 45 s d'ordinaire, 111 une fois, 246 une
     autre — deux cents ne suffisaient pas. L'attente s'arrête dès que c'est
     décidé. */
  const deux = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /lima en retard de .* → /.test(x)), 720_000);
  const rA = await rapport();
  await taire('mike', 1);
  const calA = await calees(720_000);
  const rB = await rapport();
  const gA = gestes(rA), gB = gestes(rB);
  const m = /^lima en retard de 2\.[3-7]\d s \([−-]2[3-7]\d\d ms\) → xray recule de (2\.\d+) s · mike recule de (2\.\d+) s \(suit la référence\)$/.exec(gA[1] || '');
  ok('trois streams : « mike » calée la première ; « lima » décidée ensuite, la référence recule — et « mike », sans verdict, recule avec elle, du même pas',
     un && deux && gA.length === 2 && /^mike en retard de 0\.[23]\d s \([−-][23]\d\d ms\) → xray recule de 0\.[12]\d* s$/.test(gA[0])
     && !!m && m[1] === m[2] && rA.calage?.corrections === 2,
     JSON.stringify({ un, deux, gestes: gA, etats: rA.calage?.tuiles, corrections: rA.calage?.corrections, mesures: rA.calage?.mesures }));
  /* « lima » peut encore monter d'une voix — décidée sur celle du milieu,
     la plus haute établie ensuite (cf. le 182) : elle seule, alors. */
  const montee = (x) => /lima en avance de 0\.[1-3]\d s \(\+[1-3]\d\d ms\) → lima recule de 0\.[0-2]\d* s$/.test(x) && !/mike (recule|avance)/.test(x);
  ok('…et tout est calé — les voix vraiment à zéro —, « mike » sans une correction à elle, sans « source seule » au journal, le recul de la référence jamais pris pour un rechargement',
     calA && gB.length <= 3
     && gB.slice(2).every(montee)
     && !journal(rB).some((x) => /source seule/.test(x)) && rB.tuiles?.xray?.serie?.rechargements === 0,
     JSON.stringify({ calA, gestes: gB, mesures: rB.calage?.mesures, rechargementsReference: rB.tuiles?.xray?.serie?.rechargements,
                      vraies: [await vraie('mike', 300), await vraie('lima', 2900), await vraie('lima', 3050)] }));

  /* UN RECHARGEMENT DÉLIE. Le lecteur de « mike » recharge : ce que le son
     savait de sa relation à la référence ne vaut plus — elle redevient
     libre, et ne suivrait plus la référence sur la foi d'une relation que
     sa lecture vient peut-être de changer. Remesurée — rien n'a bougé, ici
     —, elle est calée de nouveau, sans un geste. Mutant — le rechargement
     qui laisse la tuile « calée ». */
  await cadre('mike')?.evaluate(() => window.__recharger()).catch(() => null);
  const libre = await tant(() => {
    const r = window.tse.salle.rapport();
    return r.tuiles?.mike?.serie?.rechargements >= 1 && r.calage?.tuiles?.mike === 'libre';
  }, 40_000);
  const calC = await calees(720_000);
  const rC = await rapport(), gC = gestes(rC);
  // « lima » peut monter d'une voix ici aussi (cf. plus haut) : une seule fois en tout, et jamais « mike ».
  ok('un rechargement délie : « mike » redevient libre, se remesure, et se recale — sans un geste',
     libre && calC && gC.length <= 3 && gC.slice(gB.length).every(montee),
     JSON.stringify({ libre, calC, gestes: gC, etats: rC.calage?.tuiles, rechargements: rC.tuiles?.mike?.serie?.rechargements }));
  await page.close();
});

/* ═════════ LE CALAGE AU PLUS TÔT (4.24.0.25) ═══════════════════════════════
   La demande : que le calage se fasse le plus tôt possible. Aux deux rapports
   réels faits sous la 4.24.0.22, la faible latence retirée à +5 s, les
   lecteurs ont remonté leur estimation de quatre à six secondes quelques
   secondes plus tard — des sauts, qui rouvrent la mesure — et le premier
   calcul compté n'est venu qu'à +35 s : l'enveloppe gardait ses vingt
   secondes d'avant, et un calcul ne compte que s'il commence après le
   changement. Désormais la mesure rouverte repart d'une enveloppe vide —
   six secondes, et on calcule. Ici, à l'échelle 0,1 du calage : « xray », la
   référence ; « kappa », une voix 0,4 s derrière, en faible latence, dont
   l'estimation saute cinq secondes après le retrait. */
scenario('190. Le calage au plus tôt — la mesure rouverte repart de zéro, le son qui n\'arrive plus ne compte pas', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
  // Où est vraiment une voix D ms derrière « xray », en ms — positif : en avance.
  const prise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  const vraie = async (ch, D) => {
    const t = await prise(ch), r = await prise('xray');
    return t == null || r == null ? null : Math.round(-(D + t - r));
  };

  /* LE SAUT D'ESTIMATION QUI SUIT LA FAIBLE LATENCE. Retirée au premier pas,
     « kappa » saute de 4,4 s cinq secondes plus tard : la mesure rouverte,
     son enveloppe vidée. Le premier calcul compté vient au premier tour qui
     a six secondes de son d'après — huit à treize secondes après le saut ;
     l'enveloppe gardée, il attendait que sa fenêtre de vingt secondes se
     vide de l'avant : vingt-deux à vingt-sept. Seuil : dix-sept. Puis la
     décision, et la salle calée ; le rapport dit l'heure de chaque étape.
     Mutant — la mesure rouverte sans vider l'enveloppe. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'kappa'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const saut = await tant(() => (window.tse.salle.rapport().tuiles?.kappa?.serie?.sauts || 0) >= 1, 60_000);
  const tSaut = Date.now();
  // Lu avant la décision, qui rouvrira la mesure à son tour.
  const lu = await page.waitForFunction(() => {
    const m = /rouverte \+(\d+) s \(saut \(estimation\)\) · calcul \+(\d+) s/.exec(window.tse.salle.rapport().calage?.chronologie?.kappa || '');
    return m ? [Number(m[1]), Number(m[2])] : false;
  }, null, { timeout: 60_000, polling: 250 }).then((h) => h.jsonValue()).catch(() => null);
  const decide = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {}).some((x) => / → /.test(x)), 120_000);
  const delai = Math.round((Date.now() - tSaut) / 100) / 10;
  const rA = await rapport();
  let calee = false;
  for (const t0 = Date.now(); !calee && Date.now() - t0 < 200_000; await wait(page, 2_000)) {
    const k = (await rapport()).calage;
    calee = k?.etat === 'actif · calée' && k?.tuiles?.kappa === 'calée' && Math.abs(await vraie('kappa', 400) ?? 1e9) < 150;
  }
  const rB = await rapport();
  const ch = rB.calage?.chronologie || {};
  ok('la faible latence retirée, l\'estimation saute : la mesure repart d\'une enveloppe vide — le premier calcul compté dans les dix-sept secondes —, et la décision suit',
     saut && !!lu && lu[1] - lu[0] <= 17 && decide && delai <= 45
     && /^kappa en retard de 0\.[34]\d s \([−-][34]\d\d ms\) → xray recule de 0\.[1-3]\d* s$/.test(gestes(rA)[0] || '')
     && /^saut de latence [\d.]+ → [\d.]+ · estimation/.test(Object.values(rA.instant?.evenements || {}).map((x) => x.replace(/^\+[\d.]+ s · kappa · /, '')).find((x) => /^saut de latence/.test(x)) || ''),
     JSON.stringify({ saut, lu, decide, delai, gestes: gestes(rA), chronologie: rA.calage?.chronologie }));
  ok('…puis la salle est calée, et le rapport dit l\'heure de chaque étape : le premier son, la mesure rouverte et pourquoi, le premier calcul compté, le verdict, la correction, la tuile calée',
     calee && /^son \+\d+ s · rouverte \+\d+ s \(xray : recul\) · calcul \+\d+ s · verdict \+\d+ s · correction \+\d+ s · calée \+\d+ s$/.test(ch.kappa || '')
     && /^son \+\d+ s · référence$/.test(ch.xray || '')
     && /^\+\d+ s$/.test(rB.calage?.salleCalee || '') && /^kappa retirée à \+\d+ s · le lecteur dit non$/.test(rB.calage?.faibleLatence || '')
     && rB.ecoute?.sansSonNouveau === null,
     JSON.stringify({ calee, chronologie: ch, salleCalee: rB.calage?.salleCalee, sansSonNouveau: rB.ecoute?.sansSonNouveau, mesures: rB.calage?.mesures }));
  await page.evaluate(() => window.tse.salle.fermer()).catch(() => {});

  /* LA FAIBLE LATENCE RETIRÉE, SEULE. Au rapport réel à trois streams, rien
     n'avait sauté : la faible latence retirée à +5,1 s rouvrait la mesure
     sur une enveloppe déjà pleine, et le premier calcul compté venait à
     +30 s. Ici l'écoute allumée d'abord, quinze secondes ; puis le calage :
     « india » perd sa faible latence, et son premier calcul compté vient
     dans les dix-sept secondes. Mutant — la faible latence retirée sans
     vider l'enveloppe. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'india'));
  await page.evaluate(() => window.tse.salle.ecoute(true));
  await wait(page, 15_000);
  const avantC = (await rapport()).ecoute?.calculs || 0;
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const luC = await page.waitForFunction(() => {
    const m = /rouverte ([+−]\d+) s \(faible latence retirée\) · calcul \+(\d+) s/.exec(window.tse.salle.rapport().calage?.chronologie?.india || '');
    return m ? [Number(m[1].replace('−', '-')), Number(m[2])] : false;
  }, null, { timeout: 60_000, polling: 250 }).then((h) => h.jsonValue()).catch(() => null);
  const rC0 = await rapport();
  ok('la faible latence retirée sur une écoute déjà pleine : la mesure repart d\'une enveloppe vide, le premier calcul compté dans les dix-sept secondes',
     avantC >= 1 && !!luC && luC[1] - luC[0] <= 17,
     JSON.stringify({ avantC, luC, chronologie: rC0.calage?.chronologie, calculs: rC0.ecoute?.calculs }));
  await page.evaluate(() => window.tse.salle.fermer()).catch(() => {});

  /* LE SON QUI N'ARRIVE PLUS. Les relevés de « mike » passent, sans son :
     sa capture tarie, son enveloppe ne bouge plus — ni la fenêtre commune.
     Coupé à son premier verdict, qui n'est pas encore une décision : tant
     qu'il n'arrive rien, rien n'est compté ni décidé — « papa », un écho
     que la règle ne décide jamais, fait calculer chaque tour. Le son
     revenu, la décision vient.
     « papa » et pas « foxtrot », sans son commun : au contrôle de la
     branche Firefox, « foxtrot » a tiré une fois un faux verdict près de
     zéro, et reculé avec « mike » ; mesurée quatre minutes, la paire ne
     donne qu'un calcul net sur quarante-sept, au hasard — un tirage rare,
     mais un scénario ne doit pas dépendre d'une paire qui peut décider.
     « papa » : quarante-sept nets sur quarante-sept, tous à 1 090 ms, une
     source seule loin de zéro, jamais décidée.
     Mutants — la même fenêtre comptée à chaque tour ; le verdict d'une
     paire sans calcul neuf qui s'accorde avec lui-même. */
  await page.evaluate(() => {
    window.__sansSon = new Set();
    window.addEventListener('message', (e) => {
      if (!e.data || e.data.tse !== 'tse:salle-releve' || !window.__sansSon.size) return;
      const f = [...document.querySelectorAll('iframe')].find((x) => x.contentWindow === e.source);
      if (f && window.__sansSon.has(new URL(f.src).searchParams.get('channel'))) e.data.env = [];
    }, true);
  });
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'mike', 'papa'));
  await page.evaluate(() => window.tse.salle.auto(0.1));
  const coupe = await tant(() => {
    const r = window.tse.salle.rapport();
    const m = r.calage?.mesures?.mike;
    if (!m || /^en attente/.test(m)) return false;
    window.__sansSon.add('mike');
    window.__coupe = { n: (r.ecoute?.historique?.['xray~mike'] || '').split(' · ').length, calculs: r.ecoute?.calculs || 0, mesure: m };
    return true;
  }, 150_000);
  await wait(page, 35_000);
  const rC = await rapport();
  const gel = await page.evaluate(() => window.__coupe).catch(() => null);
  const n = (rC.ecoute?.historique?.['xray~mike'] || '').split(' · ').length;
  const sans = Number(/xray~mike (\d+)/.exec(rC.ecoute?.sansSonNouveau || '')?.[1] || 0);
  ok('le son de « mike » n\'arrive plus : sa fenêtre n\'est plus comptée, son verdict ne s\'accorde pas avec lui-même — rien ne bouge',
     coupe && !!gel && gestes(rC).length === 0 && rC.calage?.tuiles?.mike === 'libre' && rC.calage?.mesures?.mike === gel.mesure
     && n <= gel.n + 1 && sans >= 5 && (rC.ecoute?.calculs || 0) - gel.calculs >= 5,
     JSON.stringify({ coupe, gel, n, sansSonNouveau: rC.ecoute?.sansSonNouveau, calculs: rC.ecoute?.calculs, gestes: gestes(rC), etats: rC.calage?.tuiles }));
  await page.evaluate(() => window.__sansSon.delete('mike'));
  const reprend = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /mike en retard de 0\.[23]\d s \([−-][23]\d\d ms\) → xray recule de /.test(x)), 120_000);
  const rD = await rapport();
  ok('…son son revenu, la décision vient',
     reprend && gestes(rD).length === 1,
     JSON.stringify({ reprend, gestes: gestes(rD), mesures: rD.calage?.mesures }));
  await page.close();
});

/* ═════════ SANS CAPTURE, PAS DE CALAGE (4.24.0.26) ═════════════════════════
   Au portage sur Firefox : le calage n'entend que ce que `captureStream()`
   rend, et Firefox ne l'a que depuis la 149. Avant, l'écoute ne rendrait
   rien, et le calage retirait quand même la faible latence de chaque tuile.
   Ici le navigateur d'avant, dans la page comme dans les tuiles : la
   méthode retirée de HTMLMediaElement. */
scenario('191. Sans capture du son, pas de calage — la faible latence gardée, le rapport dit pourquoi', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    delete HTMLMediaElement.prototype.captureStream;
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));

  /* « india », en faible latence, face à « xray » : auto() refuse, dit
     pourquoi ; rien n'écoute, rien ne bouge, la faible latence reste — et
     la salle, elle, est là. Mutant — le calage qui démarre sans capture. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'india'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 3, 20_000);
  const reponse = await page.evaluate(() => window.tse.salle.auto(0.1)).catch((e) => ({ exception: String(e) }));
  await wait(page, 8_000);
  const r = await rapport();
  const sansCapture = await page.evaluate(() => typeof HTMLMediaElement.prototype.captureStream).catch(() => null);
  ok('sans captureStream, le calage ne démarre pas : la faible latence gardée, rien d\'écouté, et le rapport dit pourquoi',
     sansCapture === 'undefined' && /captureStream/.test(reponse?.erreur || '')
     && r.calage?.etat === 'indisponible : ce navigateur ne capture pas le son d\'un lecteur (captureStream)'
     && Object.values(r.calage?.journal || {}).some((x) => /— rien ne bouge, la faible latence est gardée$/.test(x))
     && r.calage?.faibleLatence === null && r.tuiles?.india?.faibleLatence === true && r.tuiles?.india?.essai === null
     && r.ecoute?.actif === false && Object.keys(r.tuiles || {}).length === 2,
     JSON.stringify({ sansCapture, reponse, calage: r.calage, india: [r.tuiles?.india?.faibleLatence, r.tuiles?.india?.essai], ecoute: r.ecoute?.actif }));
  await page.close();
});

/* ═════════ LA PUB, À TOUT MOMENT (4.24.0.27) ══════════════════════════════
   À la demande : « que le système de calage soit bien optimisé à ce qu'il
   puisse y avoir des publicités qui arrivent à n'importe quel moment ». Les
   pubs vues sur le vrai Twitch (4.24.0.5) : une pub d'entrée de 14 s sur
   deux lecteurs à la fois, 378 s en deux coupures sur un troisième. Celles du
   rapport réel de la 4.24.0.26 : trois, dont une sur la référence, qui en
   est sortie 3 s plus loin du direct. Le faux lecteur fait la sienne : les
   trois repères posés, le son du direct coupé et celui de la pub à sa place
   (cf. __pub). Ici, à l'échelle 0,1 du calage : « xray », la référence ;
   « omega », ses trois sons au même instant ; « mike », une voix 0,3 s
   derrière. */
scenario('192. La pub, à tout moment — ni écoutée, ni jugée, ni déplacée ; la référence en pub, tout attend ; après, la place reprise', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const pub = (ch, ms, o = {}) => cadre(ch)?.evaluate(([m, x]) => window.__pub(m, x), [ms, o]).catch(() => null);
  const seeks = (ch) => cadre(ch)?.evaluate(() => [window.__lecteur.seeks || 0, window.__lecteur.seeksEnPub || 0]).catch(() => null);
  // Où sont vraiment les sons, lu dans les faux lecteurs (cf. le 188). En ms, positif : en avance.
  const prise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  const vraie = async (ch, D) => {
    const t = await prise(ch), r = await prise('xray');
    return t == null || r == null ? null : Math.round(-(D + t - r));
  };
  // « mike » passe sa voix 300 ms après la référence — 780 une fois décalée, plus bas, et « omega » 180.
  const calees = async (ms, dMike = 300, dOmega = 0) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 2_000)) {
      const k = (await rapport()).calage;
      if (k?.etat === 'actif · calée' && k?.tuiles?.omega === 'calée' && k?.tuiles?.mike === 'calée'
        && Math.abs(await vraie('omega', dOmega) ?? 1e9) < 150 && Math.abs(await vraie('mike', dMike) ?? 1e9) < 150) return true;
    }
    return false;
  };

  /* LA MÊME PUB SUR LA RÉFÉRENCE ET SUR « omega », 300 ms plus tard sur
     elle, quarante secondes, dès l'ouverture — le cas des pubs d'entrée
     réelles. Laissée à l'écoute, elle ferait une voix commune à 300 ms, que
     rien ne distingue d'une vraie : « omega » déplacée de 0,3 s pour une pub.
     Mais la référence est en pub : rien n'est calculé, rien n'est jugé, le
     calage attend et le dit, paire par paire. Mutants — l'enveloppe d'une
     pub écoutée ; la référence en pub qui n'attend pas. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'omega', 'mike'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await pub('xray', 40_000, { D: 0 });
  await pub('omega', 40_000, { D: 300 });
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const vuesA = await tant(() => {
    const r = window.tse.salle.rapport();
    return r.tuiles?.xray?.pub === true && r.tuiles?.omega?.pub === true && r.calage?.etat === 'actif · la référence est en pub';
  }, 15_000);
  const calculsA = (await rapport()).ecoute?.calculs;
  await wait(page, 25_000);
  const rA = await rapport();
  ok('la référence et une tuile en pub, la même, à 300 ms : rien n\'est écouté ni jugé — le calage attend, et le dit',
     vuesA && rA.tuiles?.xray?.pub === true && rA.tuiles?.omega?.pub === true && rA.ecoute?.calculs === calculsA
     && gestes(rA).length === 0 && rA.calage?.etat === 'actif · la référence est en pub'
     && rA.calage?.mesures?.omega === 'en attente : la référence est en pub' && rA.calage?.mesures?.mike === 'en attente : la référence est en pub'
     && journal(rA).some((x) => /xray : en pub — ni écoutée, ni jugée, ni déplacée ; référence : tout attend$/.test(x))
     && journal(rA).some((x) => /omega : en pub — ni écoutée, ni jugée, ni déplacée$/.test(x))
     && rA.tuiles.xray.pubS >= 20 && rA.tuiles.xray.pubCachee === false,
     JSON.stringify({ vuesA, calculs: [calculsA, rA.ecoute?.calculs], gestes: gestes(rA), etat: rA.calage?.etat, mesures: rA.calage?.mesures,
                      journal: journal(rA), xray: [rA.tuiles?.xray?.pub, rA.tuiles?.xray?.pubS, rA.tuiles?.xray?.pubCachee] }));

  /* Les pubs finies, leur mesure rouverte : tout se cale, sur le vrai son —
     « omega » à zéro, « mike » à 0,3 s. Au rapport : chaque pub, et sa fin. */
  const calA = await calees(240_000);
  const rA2 = await rapport();
  ok('…les pubs finies, leur mesure repart : tout se cale sur le vrai son, et le rapport dit chaque pub',
     calA && rA2.tuiles?.xray?.pubsVues === 1 && rA2.tuiles?.omega?.pubsVues === 1 && rA2.tuiles?.mike?.pubsVues === 0
     && /^\+\d+→\+\d+ s/.test(rA2.tuiles?.omega?.pubsDetail || '') && rA2.tuiles.omega.pubS >= 38 && rA2.tuiles.omega.pubS <= 42
     && journal(rA2).some((x) => /xray : fin de pub — sa mesure repart, et celle de toutes$/.test(x))
     && /^son \+\d+ s · pubs 1 · \d+ s · référence$/.test(rA2.calage?.chronologie?.xray || '')
     && /pubs 1 · \d+ s · rouverte/.test(rA2.calage?.chronologie?.omega || ''),
     JSON.stringify({ calA, pubs: ['xray', 'omega', 'mike'].map((n) => [n, rA2.tuiles?.[n]?.pubsVues, rA2.tuiles?.[n]?.pubS, rA2.tuiles?.[n]?.pubsDetail]),
                      chrono: rA2.calage?.chronologie, gestes: gestes(rA2), vraies: [await vraie('omega', 0), await vraie('mike', 300)] }));

  /* UNE PUB AU MILIEU, SUR UNE TUILE CALÉE — et elle en sort 8 s plus loin
     du direct, comme la référence du rapport réel en est sortie 3 s plus
     loin. Pendant la pub, « mike » prend 0,48 s de retard : la référence
     recule pour elle — et « omega », en pub, ne la suit pas : rien ne
     s'envoie à une pub. Après, « omega » a retombé de 8 s derrière sa
     place, son tampon aussi : elle la reprend en avançant, et le son finit.
     ENTRE DEUX LIMITES (4.33.0.30). Calée, une tuile tient tant que sa voix
     est à moins de 0,4 s ; et une voix seule au-delà de 0,5 s est tenue pour
     un écho : rien ne bouge. « mike » se corrige donc entre les deux, et ce
     que la référence recule pour elle, « omega » l'a d'avance en sortant de
     sa pub. À 0,45 s de retard posé, l'une était entendue à 0,42 et l'autre
     à 0,47 : sur une machine lente, « omega » passait la limite, et le calage
     attendait à raison. « mike » est posée au milieu ; « omega », retardée
     elle-même de 0,18 s pendant sa pub, en sort vers 0,3 s.
     Mutants — la tuile en pub entraînée par la référence ; la place jamais
     reprise. */
  const avantB = await seeks('omega');
  const nB = gestes(await rapport()).length;
  await pub('omega', 80_000, { D: 0, apres: 8 });
  await tant(() => window.tse.salle.rapport().tuiles?.omega?.pub === true, 10_000);
  await cadre('mike')?.evaluate(() => window.__decalerSon(480)).catch(() => null);
  await cadre('omega')?.evaluate(() => window.__decalerSon(180)).catch(() => null);
  const suit = await tant((n) => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .filter((x) => / → /.test(x)).slice(n).some((x) => /mike en retard de .* → xray recule de /.test(x)), 75_000, nB);
  const rB1 = await rapport();
  const pendant = await seeks('omega');
  const geste = gestes(rB1).slice(nB).find((x) => /mike en retard de .* → xray recule de /.test(x)) || '';
  ok('une tuile calée en pub n\'est pas entraînée : la référence recule pour une autre, et rien ne s\'envoie à la pub',
     suit && rB1.tuiles?.omega?.pub === true && !/omega/.test(geste) && rB1.calage?.tuiles?.omega === 'libre'
     && !!avantB && !!pendant && pendant[0] === avantB[0] && pendant[1] === 0,
     JSON.stringify({ suit, geste, pub: rB1.tuiles?.omega?.pub, etat: rB1.calage?.tuiles?.omega, seeks: [avantB, pendant] }));
  const reprise = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /omega : retombée derrière sa place de [78]\.\d+ s — .* → elle reprend sa place : avance de [78]\.\d+ s$/.test(x)), 90_000);
  const calB = await calees(240_000, 780, 180);
  const rB2 = await rapport();
  const detail = /avant (\d+\.?\d*) s \(tampon [\d.]+\) · après (\d+\.?\d*) s/.exec((rB2.tuiles?.omega?.pubsDetail || '').split(' ; ')[1] || '');
  ok('…et elle sort de sa pub 8 s plus loin du direct, son tampon avec elle : elle reprend sa place en avançant, et tout se recale',
     reprise && calB && !!detail && Math.abs(Number(detail[2]) - Number(detail[1]) - 8) < 0.6
     && rB2.tuiles.omega.retombees >= 1 && /omega 1/.test(rB2.calage?.reprises || '') && rB2.tuiles.omega.pubsVues === 2,
     JSON.stringify({ reprise, calB, detail: rB2.tuiles?.omega?.pubsDetail, retombees: rB2.tuiles?.omega?.retombees, reprises: rB2.calage?.reprises,
                      journal: journal(rB2).slice(-12), mesures: rB2.calage?.mesures, etats: rB2.calage?.tuiles, coups: rB2.calage?.corrections,
                      vraies: [await vraie('omega', 180), await vraie('mike', 780)] }));

  /* UNE PUB CACHÉE — par un bloqueur, qui laisse la pub jouer : ses repères
     sont là, pas visibles. C'est une pub. Et rien ne s'y déplace : la
     console refuse, et le pont refuse un ordre qui arriverait quand même.
     Mutants — la pub lue à sa visibilité ; le pont qui déplace une pub. */
  await pub('mike', 15_000, { cachee: true });
  const vueC = await tant(() => window.tse.salle.rapport().tuiles?.mike?.pub === true, 10_000);
  const rC = await rapport();
  const refusConsole = await page.evaluate(() => window.tse.salle.recul('mike', 1)).catch((e) => ({ exception: String(e) }));
  const avantC = await seeks('mike');
  await page.evaluate(() => {
    const f = [...document.querySelectorAll('#tse-salle iframe[name="tse-salle"]')].find((x) => x.title === 'mike');
    f?.contentWindow.postMessage({ tse: 'tse:salle-ordre', ordre: 'essai-recul', duree: 1 }, 'https://player.twitch.tv');
  });
  await wait(page, 2_500);
  const rC2 = await rapport();
  const apresC = await seeks('mike');
  ok('une pub cachée par un bloqueur reste une pub ; rien ne s\'y déplace — la console refuse, le pont aussi',
     vueC && rC.tuiles?.mike?.pubCachee === true && /mike est en pub : rien ne se déplace/.test(refusConsole?.erreur || '')
     && rC2.tuiles?.mike?.essai === 'recul 1 · refusé : pub · fini' && !!avantC && !!apresC && apresC[0] === avantC[0],
     JSON.stringify({ vueC, mike: [rC.tuiles?.mike?.pub, rC.tuiles?.mike?.pubCachee], refusConsole, essai: rC2.tuiles?.mike?.essai, seeks: [avantC, apresC] }));

  /* LA FAIBLE LATENCE D'UNE TUILE EN PUB attend la fin de la pub : rien ne
     s'envoie à une pub. « india », en faible latence, en pub d'entrée vingt
     secondes. Mutant — la faible latence retirée pendant la pub. */
  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'india'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 3, 20_000);
  await pub('india', 20_000);
  await tant(() => window.tse.salle.rapport().tuiles?.india?.pub === true, 10_000);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const pendantD = await (async () => { await wait(page, 8_000); return rapport(); })();
  const retiree = await tant(() => /india retirée à \+\d+ s/.test(window.tse.salle.rapport().calage?.faibleLatence || ''), 40_000);
  const rD = await rapport();
  const jD = journal(rD);
  const iFin = jD.findIndex((x) => /india : fin de pub/.test(x)), iLL = jD.findIndex((x) => /india : faible latence retirée/.test(x));
  ok('la faible latence d\'une tuile en pub n\'est retirée qu\'à la fin de la pub',
     pendantD.tuiles?.india?.pub === true && pendantD.tuiles?.india?.faibleLatence === true && pendantD.tuiles?.india?.essai === null
     && pendantD.calage?.faibleLatence === null && retiree && iFin >= 0 && iLL > iFin,
     JSON.stringify({ pendant: [pendantD.tuiles?.india?.pub, pendantD.tuiles?.india?.faibleLatence, pendantD.tuiles?.india?.essai, pendantD.calage?.faibleLatence],
                      retiree, journal: jD }));
  await page.close();
});

/* ═════════ LA TUILE QUI RETOMBE, ET LE GRAND ÉCART (4.24.0.27) ═══════════
   Le rapport réel de la 4.24.0.26 : une tuile passée de 7,6 à 30,7 s de
   latence d'un coup, son tampon à 30 s — sa lecture 23 s plus loin du
   direct, tout ce qui manquait téléchargé devant elle ; une autre de 11,1 à
   19,7, son tampon de 9,9 à 15,9. L'écoute ne cherche qu'à ±6 s : rien ne
   les corrigeait. Ici, à l'échelle 0,1 : une tuile qui retombe de 20 s ;
   l'estimation seule qui saute de 6 s, le tampon immobile — on ne bouge
   pas ; et, à l'ouverture, « psi », 7 s derrière, latence et tampon
   d'accord — le grand écart. */
scenario('193. La tuile qui retombe derrière le direct reprend sa place ; l\'estimation seule ne bouge rien ; le grand écart, au-delà de l\'écoute', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const journal = (r) => Object.values(r.calage?.journal || {});
  const gestes = (r) => journal(r).filter((x) => / → /.test(x)).map((x) => x.replace(/^\+\d+ s · /, ''));
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const prise = (ch) => cadre(ch)?.evaluate(() => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; }).catch(() => null);
  // Le décalage vrai de « b » face à « a », dont le son passe D ms plus tard : positif, en avance.
  const vraie = async (a, b, D) => {
    const t = await prise(b), r = await prise(a);
    return t == null || r == null ? null : Math.round(-(D + t - r));
  };
  const calee = async (ref, n, D, ms) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 2_000)) {
      const k = (await rapport()).calage;
      if (k?.etat === 'actif · calée' && k?.tuiles?.[n] === 'calée' && Math.abs(await vraie(ref, n, D) ?? 1e9) < 150) return true;
    }
    return false;
  };

  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'omega'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const cal0 = await calee('xray', 'omega', 0, 200_000);
  await tant(() => !!window.tse.salle.rapport().tuiles?.omega?.place, 30_000);

  /* L'ESTIMATION SEULE : la latence lue de « omega » prend 6 s, ni sa
     lecture ni son tampon ne bougent — ce qu'ont fait deux lecteurs réels
     après la faible latence retirée. Rien ne bouge ; tenu vingt secondes,
     c'est sa nouvelle place. Mutant — le tampon jamais consulté : elle
     « reprendrait » 6 s qu'elle n'a pas perdues. */
  const g0 = gestes(await rapport()).length;
  await cadre('omega')?.evaluate(() => window.__estimer(6)).catch(() => null);
  const rebase = await tant(() => window.tse.salle.rapport().tuiles?.omega?.placeRebases >= 1, 60_000);
  const rE = await rapport();
  ok('l\'estimation seule qui saute, le tampon immobile : rien ne bouge, et c\'est sa nouvelle place',
     cal0 && rebase && rE.tuiles?.omega?.retombees === 0 && gestes(rE).slice(g0).every((x) => !/omega (avance|recule)|elle reprend/.test(x))
     && Math.abs(await vraie('xray', 'omega', 0) ?? 1e9) < 150,
     JSON.stringify({ cal0, rebase, place: rE.tuiles?.omega?.place, retombees: rE.tuiles?.omega?.retombees, gestes: gestes(rE).slice(g0),
                      vraie: await vraie('xray', 'omega', 0) }));

  /* LA TUILE QUI RETOMBE de 20 s, sans pub : sa lecture, son son et son
     tampon. L'écoute n'y peut rien ; sa place, si : elle avance de ce
     qu'elle a pris, et le son finit. Une coupure qui laisse plus d'une
     seconde de tampon, en passant : comptée, plus notée au journal.
     Mutants — la place jamais reprise ; la reprise qui avance de la latence
     seule ; la coupure sans conséquence notée. */
  /* À UNE PHASE CONNUE DES RELEVÉS (4.24.0.31). Une coupure se voit à deux
     relevés de suite dont le tampon fond au rythme de la lecture (70 % au
     moins). Les relevés tombent chaque seconde ; une coupure de 2,2 s n'en
     offre deux que si le premier relevé qui la suit tombe à 0,7 s au moins
     de son début, ou à moins de 0,2 s — une fois sur deux. Ce scénario la
     posait, par sa propre cadence, à 0,69–0,72 s : vue ou manquée selon
     quelques ms de charge (rejoué trois fois : 0,694, 0,722, 0,697). Elle
     part désormais 150 ms après un relevé de « omega » : le suivant tombe à
     0,85 s, au milieu de ce qui la voit. */
  const coupuresAvant = (await rapport()).tuiles?.omega?.serie?.coupures ?? null;
  const phase = await page.evaluate(() => {
    const s = window.tse.salle.series()?.tuiles?.omega || [];
    return s.length ? (((s[s.length - 1].t + 150 - Date.now()) % 1000) + 1000) % 1000 : 0;
  });
  await wait(page, phase);
  await cadre('omega')?.evaluate(() => window.__coupure(2.2)).catch(() => null);
  await wait(page, 6_000);
  const rK = await rapport();
  await cadre('omega')?.evaluate(() => window.__retomber(20)).catch(() => null);
  const repriseR = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /omega : retombée derrière sa place de (19\.[5-9]|20\.[0-4])\d* s — latence [\d.]+ → [\d.]+ s, tampon [\d.]+ → [\d.]+ s → elle reprend sa place : avance de 20\.\d+ s$/.test(x)), 60_000);
  const calR = await calee('xray', 'omega', 0, 200_000);
  const rR = await rapport();
  ok('une tuile qui retombe de 20 s derrière le direct, son tampon avec elle : elle reprend sa place, et le son la recale',
     repriseR && calR && rR.tuiles?.omega?.retombees === 1
     && rK.tuiles?.omega?.serie?.coupures === coupuresAvant + 1
     && !Object.values(rK.instant?.evenements || {}).some((x) => /omega · coupure d'arrivée/.test(x)),
     JSON.stringify({ repriseR, calR, retombees: rR.tuiles?.omega?.retombees, coupures: [coupuresAvant, rK.tuiles?.omega?.serie?.coupures],
                      journal: journal(rR).slice(-6), vraie: await vraie('xray', 'omega', 0) }));

  /* LE GRAND ÉCART, À L'OUVERTURE : « psi » 7 s derrière la référence —
     au-delà des ±6 s que l'écoute cherche —, sa latence et son tampon
     d'accord. Sans verdict du son, celle qui est derrière avance de
     l'écart ; le son finit. Puis la même salle, « psi » en référence :
     c'est elle qui est derrière TOUTES les autres — elle avance. La
     référence est « uniform », les trois sons de « xray » et 3,5 s de
     tampon : arrivée à sa hauteur, « psi » en garde autant — sous deux
     secondes, rien ne s'avance. Mutants — le grand écart jamais fait ; la
     référence derrière, et la tuile qu'on recule de 7 s au lieu de
     l'avancer, elle. */
  await page.evaluate(() => window.tse.salle.ouvrir('uniform', 'psi'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const ecartG = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /psi derrière la référence de 7\.\d\d s, au-delà de ce que le son entend — latences et tampons d'accord \([−-]7\d{3} · [−-][67]\d{3} ms\) → psi avance de 7\.\d+ s$/.test(x)), 90_000);
  const calG = await calee('uniform', 'psi', 7000, 200_000);
  const rG = await rapport();
  ok('le grand écart : 7 s, au-delà de l\'écoute, latence et tampon d\'accord — celle qui est derrière avance, et le son la recale',
     ecartG && calG && rG.calage?.corrections >= 1,
     JSON.stringify({ ecartG, calG, journal: journal(rG), vraie: await vraie('uniform', 'psi', 7000) }));
  await page.evaluate(() => window.tse.salle.ouvrir('psi', 'uniform'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const ecartR = await tant(() => Object.values(window.tse.salle.rapport().calage?.journal || {})
    .some((x) => /uniform devant la référence de 7\.\d\d s, au-delà de ce que le son entend — .* → psi avance de 7\.\d+ s$/.test(x)), 90_000);
  const calRf = await calee('psi', 'uniform', -7000, 200_000);
  const rRf = await rapport();
  ok('…et la référence derrière toutes les autres : c\'est elle qui avance',
     ecartR && calRf && !gestes(rRf).some((x) => /uniform recule de [67]\./.test(x)),
     JSON.stringify({ ecartR, calRf, journal: journal(rRf), vraie: await vraie('psi', 'uniform', -7000) }));
  await page.close();
});

/* ═════════ L'ÉVÉNEMENT COMMUN, ÉCARTÉ (4.24.0.32) ═══════════════════════════
   UN MÊME SILENCE, AU MÊME INSTANT, DANS TOUTES LES TUILES. Aux bancs de la
   4.24.0.31, sur une machine dont le processeur est pris par à-coups : au
   180, quatre calculs de suite à −20 ms, z 9 à 10, dans une paire qui ne
   partage rien ; au 182, une voix à 0 ms quand la seule voix à 0 ms s'était
   tue. Rejoué hors navigateur sur des enveloppes du banc : un seul bloc au
   plancher dans les deux tuiles suffit, z 16. Le décor pose désormais ces
   silences lui-même, à l'heure de l'horloge, dans chaque tuile : 60, 90,
   150 et 60 ms, toutes les quatre secondes ; plus un, dans « duo1 » seule.
     — « foxtrot » et « duo1 » ne partagent rien : pas un calcul à 0 ms ;
     — « rho » a le son de « foxtrot » au même instant : chaque calcul la dit
       à 0 ms — le silence partagé écarté, le reste suffit ;
     — « sigma » l'a 600 ms plus tard : chaque calcul à −600 ms.
       À 50 ms près, l'un et l'autre : sur une machine prise par à-coups, le
       son du décor glisse de 20 à 30 ms d'une tuile à l'autre, masque ou
       non ; 50 ms, c'est moins que les 80 ms où deux verdicts s'accordent
       (GROUPE_MS), bien moins que les 150 ms sous lesquelles rien ne bouge ;
     — et le rapport compte, par paire, les silences communs écartés : les
       mêmes partout — celui de « duo1 » seule n'en est pas un. Depuis la
       4.24.0.40 : ceux que les deux tuiles ont entendus au même instant —
       les posés, et ceux que la machine du banc fait elle-même (cf. plus bas).
   LEUR PARTIE COMMUNE SEULEMENT (4.24.0.33). « duo1 » se tait aussi 2,5 s
   d'affilée autour du troisième silence commun — ce que fait une voix
   coupée par un filtre, au premier rapport réel de la 4.24.0.32 —, et le
   rapport dit le son écarté : pour « foxtrot~duo1 », pas plus que pour les
   autres paires. Écarter l'union des deux silences en aurait retiré les
   2,5 s, du son de « foxtrot » compris. Et le compte n'a plus de plafond :
   cent dix silences de plus, tous comptés.
   Mutants — rien d'écarté ; tout silence écarté, commun ou non ; le
   rapport muet ; l'union au lieu de l'intersection ; le compte plafonné à
   la mémoire ; et, à l'oracle (4.24.0.40), chaque calcul qui recompte, la
   tolérance à 150 ms. */
scenario('196. L\'événement commun — un même silence dans toutes les tuiles, écarté de la corrélation', async () => {
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport());
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const PAIRES = ['foxtrot~duo1', 'foxtrot~rho', 'foxtrot~sigma'];
  // L'historique d'une paire, calcul par calcul : [décalage, z].
  const calculs = (r, cle) => String(r.ecoute?.historique?.[cle] || '').split(' · ').filter(Boolean)
    .map((h) => [Number((/^(-?\d+) /.exec(h) || [])[1]), Number((/ z ([\d.]+) /.exec(h) || [])[1])]);
  /* L'ORACLE DU COMPTE : CE QUE LES TUILES ONT ENTENDU (4.24.0.40). Au banc
     complet de la 4.24.0.40, « foxtrot~duo1 » et « foxtrot~rho » ont compté
     cinq silences communs, « foxtrot~sigma » quatre ; douze passes de cette
     première moitié, seule, dont six sous charge, avaient toutes dit quatre.
     Le 196 suivant, relevé à côté de la salle, l'a dit : « foxtrot » et
     « rho » s'étaient tues ensemble — un bloc de 23 ms, à 3 ms près, quatorze
     secondes et demie après le premier silence posé. Le décor ne l'a pas
     posé : c'est la machine du banc, l'événement commun même que l'écoute
     écarte (cf. silencesCommuns). Elle l'avait compté, à raison ; l'assertion,
     qui voulait le même compte partout, avait tort.
     Le banc écoute donc les mêmes messages que la salle, à côté d'elle, et en
     tire par la règle écrite — un silence sous −7 dans les deux enveloppes,
     à 50 ms près, compté par le début de leur partie commune — les silences
     communs de chaque paire. Le compte du rapport doit être celui-là : ni
     plus — un silence d'une seule tuile —, ni moins. Ce qui commence dans
     les dix dernières secondes peut ne pas être compté encore : un calcul
     toutes les cinq. Et les silences posés doivent y être, dans chaque paire,
     ceux de « duo1 » seule entendus par elle : sinon, c'est le décor qui a
     manqué, et le détail le dit. */
  await page.evaluate(() => {
    const vus = window.__entendus = {};
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.tse !== 'tse:salle-releve' || !Array.isArray(d.env)) return;
      const f = [...document.querySelectorAll('iframe')].find((x) => x.contentWindow === e.source);
      const ch = f && (/[?&]channel=([^&]+)/.exec(f.src) || [])[1];
      if (ch) (vus[ch] = vus[ch] || []).push(...d.env.filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1])));
    });
  });
  const SILENCE = -7, COMMUN_MS = 50;
  // Les silences d'une enveloppe triée : de l'échantillon d'avant au premier d'après.
  const silencesDe = (E) => {
    const L = [];
    for (let i = 0; i < E.length; i++) {
      if (!(E[i][1] < SILENCE)) continue;
      let j = i;
      while (j + 1 < E.length && E[j + 1][1] < SILENCE) j++;
      L.push([E[Math.max(0, i - 1)][0], E[Math.min(E.length - 1, j + 1)][0]]);
      i = j;
    }
    return L;
  };
  const ecoutes = async () => {
    const E = Object.fromEntries(Object.entries(await page.evaluate(() => window.__entendus))
      .map(([ch, L]) => [ch, [...L].sort((x, y) => x[0] - y[0])]));
    const S = Object.fromEntries(Object.entries(E).map(([ch, L]) => [ch, silencesDe(L)]));
    // Les débuts des silences communs d'une paire, depuis que ses deux tuiles s'entendent, jusqu'à `borne`.
    const communs = (cle, borne = Infinity) => {
      const [r, a] = cle.split('~');
      if (!E[r]?.length || !E[a]?.length) return [];
      const debut = Math.max(E[r][0][0], E[a][0][0]), vus = new Set();
      for (const x of S[r]) {
        for (const y of S[a]) {
          if (y[1] < x[0] - COMMUN_MS || y[0] > x[1] + COMMUN_MS) continue;
          const m0 = Math.max(x[0], y[0]) - COMMUN_MS;
          if (Math.min(x[1], y[1]) + COMMUN_MS >= debut && m0 <= borne) vus.add(Math.round(m0));
        }
      }
      return [...vus];
    };
    // Les silences de chaque tuile entre `de` et `a`, dits depuis `o` : début+durée — ou leur nombre, au-delà de douze.
    const dire = (de, a, o) => Object.entries(S).map(([ch, L]) => {
      const M = L.filter(([d]) => d >= de && d <= a);
      return `${ch} ${M.length > 12 ? `${M.length} silences` : M.map(([d, f]) => `${Math.round(d - o)}+${Math.round(f - d)}`).join(' ')}`;
    }).join(' · ');
    return { S, communs, dire };
  };
  await page.evaluate(() => window.tse.salle.ouvrir('foxtrot', 'duo1', 'rho', 'sigma'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 3, 20_000);
  await page.evaluate(() => window.tse.salle.ecoute());
  await attendre(page, () => (window.tse.salle.rapport().ecoute?.calculs || 0) >= 6, 60_000);
  const t0 = await page.evaluate(() => Date.now() + 1_500);
  /* DE 160 MS, ET NON PLUS DE 60 À 150 (4.33.0.30). Sur un Firefox chargé de
     GitHub, un silence de 60 ms s'est perdu dans une seule tuile. Le décor
     pose la coupure et la reprise à deux tours de son minuteur, et l'horloge
     du son glisse entre les deux : deux silences de 90 ms y ont duré 116 et
     70 ms. Il faut 43 ms pour tenir à coup sûr un bloc de l'enveloppe, et un
     silence de 60 n'a pas cette marge. Même remède qu'aux cent dix, plus
     bas. */
  const communs = [0, 4_000, 8_000, 12_000].map((d) => [t0 + d, t0 + d + 160]);
  const seul = [[t0 + 6_000, t0 + 6_160], [t0 + 7_000, t0 + 9_500]];
  for (const ch of ['foxtrot', 'duo1', 'rho', 'sigma']) {
    await cadre(ch)?.evaluate((L) => window.__silences(L), ch === 'duo1' ? [...communs, ...seul] : communs).catch(() => null);
  }
  // Les calculs faits entre le premier silence et trente secondes après : tous en voient un au moins.
  await page.waitForFunction((t) => Date.now() > t, t0 + 2_000);
  const rA = await rapport();
  await page.waitForFunction((t) => Date.now() > t, t0 + 30_000, { timeout: 60_000 });
  const tB = await page.evaluate(() => Date.now());
  const rB = await rapport();
  const oB = await ecoutes();
  const pendant = Object.fromEntries(PAIRES.map((cle) => [cle, calculs(rB, cle).slice(calculs(rA, cle).length)]));
  const nets = (cle, f) => pendant[cle].length >= 4 && pendant[cle].every(([ms, z]) => f(ms) && z >= 5);
  /* JAMAIS « OUI », ET NON PLUS TOUJOURS « NON » (4.24.0.37). Au banc
     complet de la 4.24.0.37, la paire qui ne partage rien a dit
     « incertain · 2 calculs sur 8 » : un pic de bruit à −4140 ms, z 5,2
     puis 5,1, retrouvé par deux calculs dont les fenêtres se recouvrent.
     Six passes du 196 seul, aussitôt : les pics de cette paire tombent
     n'importe où — 5890, −5570, −3650, −4280 ms… —, à z 3 à 5,8. Le verdict
     n'est qu'une statistique du rapport (cf. partCommune) : la part des
     calculs à z ≥ 5 hors du bord, « incertain » dès deux sur huit. Deux vrais
     streams sans rien en commun en tenaient six sur quarante-sept au
     quatrième rapport réel (4.24.0.15). Exiger « non » pariait sur le bruit ;
     ce que l'événement commun ferait — un pic à 0 ms — est la première
     moitié de l'assertion, et le verdict ne doit jamais dire « oui ». */
  ok('un même silence dans toutes les tuiles : la paire qui ne partage rien n\'a pas un calcul à 0 ms, et son son commun n\'est jamais « oui »',
     pendant['foxtrot~duo1'].length >= 4 && !pendant['foxtrot~duo1'].some(([ms, z]) => Math.abs(ms) <= 50 && z >= 5)
     && /^(non|incertain) · /.test(rB.ecoute?.commun?.['foxtrot~duo1'] || ''),
     JSON.stringify({ pendant: pendant['foxtrot~duo1'], commun: rB.ecoute?.commun?.['foxtrot~duo1'], silences: rB.ecoute?.silencesCommuns }));
  ok('…la paire qui partage son son au même instant reste dite à 0 ms, celle qui l\'a 600 ms plus tard à −600 ms, à chaque calcul',
     nets('foxtrot~rho', (ms) => Math.abs(ms) <= 50) && nets('foxtrot~sigma', (ms) => Math.abs(ms + 600) <= 50),
     JSON.stringify({ rho: pendant['foxtrot~rho'], sigma: pendant['foxtrot~sigma'] }));
  const compte = (cle) => Number((new RegExp(`${cle} (\\d+)`).exec(rB.ecoute?.silencesCommuns || '') || [])[1]);
  const comptes = PAIRES.map(compte);
  // Ce que la salle doit avoir compté : au moins ce qui commence dix secondes avant le rapport, au plus tout ce qui a été entendu.
  const attendus = PAIRES.map((cle) => [oB.communs(cle, tB - 10_000).length, oB.communs(cle).length]);
  const poses = PAIRES.map((cle) => communs.filter(([p0]) => oB.communs(cle).some((m) => m >= p0 - 150 && m <= p0 + 100)).length);
  const seuls = [(oB.S.duo1 || []).some(([d]) => Math.abs(d - seul[0][0]) <= 150),
                 (oB.S.duo1 || []).some(([d, f]) => Math.abs(d - seul[1][0]) <= 150 && f - d >= 2_000)];
  ok('…et le rapport compte les silences communs écartés : ceux que les deux tuiles de la paire ont entendus au même instant, ni plus ni moins — les quatre posés dans chaque paire, pas ceux de « duo1 » seule',
     PAIRES.every((cle, i) => poses[i] === 4 && attendus[i][0] <= comptes[i] && comptes[i] <= attendus[i][1]) && seuls.every(Boolean),
     JSON.stringify({ silencesCommuns: rB.ecoute?.silencesCommuns, comptes, attendus, poses, seuls,
                      entendus: oB.dire(t0 - 20_000, tB, t0) }));
  const ecarte = (cle) => Number((new RegExp(`${cle} \\d+ · ([\\d.]+) s`).exec(rB.ecoute?.silencesCommuns || '') || [])[1]);
  const ecartes = PAIRES.map(ecarte);
  ok('…et seulement leur partie commune : le long silence de « duo1 » seule n\'emporte pas le son de « foxtrot » — autant de son écarté dans chaque paire, et moins de 1,6 s',
     ecartes.every((x) => x > 0 && x < 1.6) && Math.max(...ecartes) - Math.min(...ecartes) <= 0.4,
     JSON.stringify({ silencesCommuns: rB.ecoute?.silencesCommuns, ecartes }));
  /* PLUS DE CENT (4.24.0.33) : cent dix silences communs, toutes les 300 ms,
     dans toutes les tuiles. Le compte les dit tous : il ne s'arrête plus aux
     cent que la mémoire garde pour les dédoublonner.
     DE 120 MS, ET NON PLUS DE 60 (4.24.0.36). Chaque tuile du décor pose ses
     silences à l'heure de SA propre correspondance entre l'horloge et son son,
     refaite à chaque tour de son minuteur ; sous la charge d'un banc complet,
     elle glisse de quelques dizaines de millisecondes d'une tuile à l'autre,
     et un silence de 60 ms n'avait plus, entre deux tuiles, les 50 ms qui font
     un silence commun. Un sur cent dix manquait — trois une fois —, dans les
     trois paires de « foxtrot » à la fois : sur la 4.24.0.35 comme après, une
     passe sur neuf environ. Ce qui se mesure ici est le compte au-delà de
     cent, pas la longueur d'un silence.
     LE COMPTE DE L'ORACLE (4.24.0.40), comme plus haut : à 120 ms, un
     silence sur cent dix manquait encore à une paire — au banc de
     publication de la 4.24.0.39, puis une fois sur trois au 196 seul. Deux
     horloges de tuile qui glissent de plus de 70 ms ne laissent plus les
     50 ms d'un silence commun, et l'écoute a raison de ne pas le compter ;
     la machine en ajoute aussi. Le compte doit être celui que les tuiles
     ont entendu en commun, et plus de cent : ce que le plafond d'avant ne
     pouvait pas rendre. */
  const t1 = await page.evaluate(() => Date.now() + 1_500);
  const rafale = Array.from({ length: 110 }, (_, i) => [t1 + i * 300, t1 + i * 300 + 120]);
  for (const ch of ['foxtrot', 'duo1', 'rho', 'sigma']) {
    await cadre(ch)?.evaluate((L) => window.__silences(L), rafale).catch(() => null);
  }
  await page.waitForFunction((t) => Date.now() > t, t1 + 110 * 300 + 8_000, { timeout: 90_000 });
  const tC = await page.evaluate(() => Date.now());
  const rC = await rapport();
  const oC = await ecoutes();
  const comptesC = PAIRES.map((cle) => Number((new RegExp(`${cle} (\\d+)`).exec(rC.ecoute?.silencesCommuns || '') || [])[1]));
  const attendusC = PAIRES.map((cle) => [oC.communs(cle, tC - 10_000).length, oC.communs(cle).length]);
  ok('…et plus de cent : cent dix silences communs de plus, et le compte dit tous ceux que les tuiles ont entendus — il ne plafonne plus à cent',
     PAIRES.every((cle, i) => comptesC[i] > 100 && attendusC[i][0] <= comptesC[i] && comptesC[i] <= attendusC[i][1]),
     JSON.stringify({ silencesCommuns: rC.ecoute?.silencesCommuns, comptes: comptesC, attendus: attendusC,
                      entendus: oC.dire(t1 - 500, tC, t1) }));
  await page.close();
});

/* ═════════ LA PLACE REPRISE ENSEMBLE (4.24.0.35) ═══════════════════════════
   LE RAPPORT RÉEL DE LA 4.24.0.34 : les deux tuiles retombées au même
   instant — la référence de 4,59 s, l'autre de 2,40 —, la référence à court
   de tampon de 0,33 s. Elle est restée ; l'autre a repris sa place : de
   1,9 s devant la référence, la voilà à 4,3 s, quarante secondes durant.
   Désormais les tuiles vont ensemble au même retard sur leur place.
   D'abord la règle, jugée par le code — reprendrePlaces extraite du code
   tel qu'il est livré, sur des états posés : ses ordres, son journal, ses
   places. Puis, à l'échelle 0,1, « xray » en référence et « omega »,
   calées :
     — ensemble : « xray » retombe de 4,6 s, son tampon de 3,8 seulement ;
       « omega » de 2,4. « xray » reprend ce que son tampon permet — deux
       secondes gardées —, « omega » la rejoint : à 1,09 s de leurs places,
       elles restent calées sans que le son ait rien à faire ;
     — l'une après l'autre : « omega » retombe trois secondes après
       « xray » ; la reprise l'attend, et se fait pour les deux ;
     — « omega » n'a pas retombé : « xray » retombe seule, à court de
       tampon, et « omega » recule jusqu'à elle.
   Mutants — chacune pour soi (la reprise d'avant) ; pas de reprise
   partielle ; celles qui n'ont pas retombé laissées là ; aucune attente ;
   une attente sans fin ; l'attente sans le tampon ; le retard commun
   jamais ramené à zéro ; sans point commun, quand même un geste ; la
   tuile en pub comptée ; la raison de l'autre sens ; le geste de qui suit,
   pas compté. */
scenario('198. La place reprise ensemble — le même retard pour toutes : la plus empêchée reprend ce qu\'elle peut, les autres la rejoignent', async () => {
  const src = readFileSync(join(SUPPORT, 'content.test.js'), 'utf8');
  // Une déclaration : une ligne, ou un bloc jusqu'à son accolade fermante (cf. 185).
  const decl = (nom) => {
    const i = src.indexOf(`\n    const ${nom} = `);
    if (i < 0) return `throw new Error('introuvable : ${nom}');`;
    const l0 = src.slice(i + 1).split('\n')[0].trimEnd();
    const fin = l0.endsWith('({') ? src.indexOf('\n    });', i) + 8 : l0.endsWith('{') ? src.indexOf('\n    };', i) + 7 : src.indexOf(';\n', i) + 1;
    return src.slice(i + 1, fin);
  };
  const code = ['r3', 'CALAGE', 'PLACE', 'daccord', 'secondes', 'arriereDe', 'tamponDe', 'peutReculer', 'marges', 'enChute',
                'reprendrePlaces'].map(decl).join('\n');
  // Ce que la règle fait au-dehors : un ordre aux tuiles, une place oubliée, une mesure rouverte, une ligne au journal.
  const ordres = [], signaux = [];
  let regle = null;
  try {
    regle = new Function('envoyer', 'oublierPlace', 'signaler', 'journaliser', `${code}\nreturn { reprendrePlaces };`)(
      (t, ordre, plus) => ordres.push(`${t.chaine} ${ordre} ${plus.duree}`),
      (t) => { t.place = null; t.retombee = null; },
      (c, n, quoi) => signaux.push(`${n} ${quoi}`),
      (c, k, texte) => k.journal.push(texte));
  } catch (e) { regle = { erreur: String(e) }; }
  const T0 = Date.now();
  /* Une tuile posée : sa place, son tampon devant (b) et ce qu'elle garde
     derrière (a) aux cinq derniers relevés, sa retombée s'il y en a une, et
     un dernier relevé à part si l'on veut qu'elle retombe encore. */
  const tuile = (chaine, { place = { l: 5, b: 3 }, b = 3, a = 12, retombee = null, dernier = null, faible = false, pub = false } = {}) => ({
    chaine, place, enPub: pub, faibleLatence: faible, retientPas: null,
    retombee: retombee && { t: T0, ...retombee },
    serie: [...Array.from({ length: 5 }, () => ({ l: place.l, b, ar: a, arL: a, lIncoherente: false })), ...(dernier ? [dernier] : [])],
  });
  const tombee = (dl, avant, apres) => ({ dl, avant, apres });
  const jouer = (tuiles, maintenant = T0, reprises = {}) => {
    ordres.length = 0; signaux.length = 0;
    // Les champs de `k` que la règle lit ou écrit — `bloque` depuis la 4.25.0.11 (cf. demarrerCalage).
    const k = { echelle: 1, reprises, deplacements: {}, dits: {}, bloque: {}, journal: [] };
    if (regle.reprendrePlaces) regle.reprendrePlaces({ tuiles }, k, maintenant);
    return { k, ordres: [...ordres], journal: k.journal, signaux: [...signaux], tuiles };
  };
  const dire = (u) => JSON.stringify({ erreur: regle.erreur, ordres: u.ordres, journal: u.journal, signaux: u.signaux,
                                       places: u.tuiles.map((t) => [t.chaine, t.place, !!t.retombee]) });

  /* LE RAPPORT RÉEL, REJOUÉ : la référence ne reprend que 4,26 de ses
     4,59 s, deux secondes de tampon gardées ; l'autre avance de 2,158 s et
     non de 2,488. Ensemble, à 0,33 s de leurs places. La plus empêchée se
     dit d'abord ; chacune a sa mesure rouverte, et sa reprise comptée. */
  const u1 = jouer([
    tuile('alpha', { place: { l: 6.209, b: 3.972 }, b: 6.343, a: 30, retombee: tombee(4.586, { l: 6.209, b: 3.972 }, { l: 10.795, b: 7.778 }) }),
    tuile('bravo', { place: { l: 7.363, b: 5.789 }, b: 7.823, a: 30, retombee: tombee(2.401, { l: 7.363, b: 5.789 }, { l: 9.764, b: 7.823 }) }),
  ]);
  ok('le rapport réel rejoué : la référence reprend ce que son tampon permet, l\'autre la rejoint — 0,33 s derrière leurs places, ensemble',
     u1.ordres.join(' | ') === 'alpha essai-avance 4.343 | bravo essai-avance 2.158' && u1.journal.length === 2
     && u1.journal[0] === 'alpha : retombée derrière sa place de 4.59 s — latence 6.209 → 10.795 s, tampon 3.972 → 7.778 s'
       + ' → elle n\'en reprend que 4.26 s (6.343 s de tampon) : avance de 4.343 s — 0.33 s derrière sa place, où les autres la rejoignent'
     && u1.journal[1] === 'bravo : retombée derrière sa place de 2.40 s — latence 7.363 → 9.764 s, tampon 5.789 → 7.823 s'
       + ' → elle reprend sa place à 0.33 s près, avec alpha : avance de 2.158 s'
     && u1.signaux.join(' | ') === 'alpha place reprise | bravo place reprise'
     && u1.k.reprises.alpha.length === 1 && u1.k.reprises.bravo.length === 1 && u1.tuiles.every((t) => !t.retombee && !t.place),
     dire(u1));

  /* CHACUNE LE PEUT : chacune reprend toute sa place, comme avant la
     4.24.0.35, mot pour mot — derrière, en avançant ; devant, en reculant ;
     celle qui n'a pas retombé ne bouge pas. */
  const u2 = jouer([
    tuile('alpha', { place: { l: 3, b: 2 }, b: 8, retombee: tombee(3, { l: 3, b: 2 }, { l: 6, b: 5 }) }),
    tuile('bravo', { place: { l: 6, b: 3 }, b: 1.5, retombee: tombee(-2, { l: 6, b: 3 }, { l: 4, b: 1.5 }) }),
    tuile('charlie'),
  ]);
  ok('chacune peut reprendre toute sa place : elle le fait, comme avant — et qui n\'a pas retombé ne bouge pas',
     u2.ordres.join(' | ') === 'alpha essai-avance 3.087 | bravo essai-recul 1.88'
     && u2.journal.join(' | ') === 'alpha : retombée derrière sa place de 3.00 s — latence 3 → 6 s, tampon 2 → 5 s → elle reprend sa place : avance de 3.087 s'
       + ' | bravo : retombée devant sa place de 2.00 s — latence 6 → 4 s, tampon 3 → 1.5 s → elle reprend sa place : recule de 1.88 s'
     && u2.tuiles[2].place?.l === 5,
     dire(u2));

  /* SANS POINT COMMUN : la référence ne peut reprendre que 3,51 de ses
     4,6 s, et l'autre, en faible latence, ne peut pas reculer jusqu'à elle.
     Rien ne bouge ; la retombée est sa place désormais. */
  const u3 = jouer([
    tuile('alpha', { place: { l: 2.2, b: 1.8 }, b: 5.6, retombee: tombee(4.6, { l: 2.2, b: 1.8 }, { l: 6.8, b: 5.6 }) }),
    tuile('bravo', { faible: true }),
  ]);
  ok('sans point commun — l\'une ne peut avancer assez, l\'autre ne peut reculer — rien ne bouge, et la retombée est sa place',
     u3.ordres.length === 0 && u3.signaux.length === 0
     && u3.journal.join(' | ') === 'alpha : retombée derrière sa place de 4.60 s — latence 2.2 → 6.8 s, tampon 1.8 → 5.6 s'
       + ' : rien à faire (pas de point commun — alpha : 5.6 s de tampon ; bravo : toujours en faible latence) — c\'est sa place désormais'
     && u3.tuiles[0].place?.l === 6.8 && u3.tuiles[0].place?.b === 5.6 && !u3.tuiles[0].retombee && u3.tuiles[1].place?.l === 5,
     dire(u3));

  /* DEVANT : la tuile retombée DEVANT sa place de 3 s ne garde derrière elle
     que 3,5 s — un recul de 1,5 s, deux secondes gardées. L'autre avance
     jusqu'à elle, dans son tampon : à 1,38 s devant leurs places. La plus
     empêchée se dit d'abord, même seconde dans la salle ; sa raison est
     celle du sens où elle va. */
  const u4 = jouer([
    tuile('bravo', { b: 6 }),
    tuile('alpha', { place: { l: 5, b: 3 }, a: 3.5, retombee: tombee(-3, { l: 5, b: 3 }, { l: 2, b: 1 }) }),
  ]);
  ok('retombée devant sa place, sans assez derrière elle : elle recule de ce qu\'elle peut, l\'autre avance jusqu\'à elle',
     u4.ordres.join(' | ') === 'alpha essai-recul 1.5 | bravo essai-avance 1.467'
     && u4.journal.join(' | ') === 'alpha : retombée devant sa place de 3.00 s — latence 5 → 2 s, tampon 3 → 1 s'
       + ' → elle n\'en reprend que 1.62 s (3.5 s gardées derrière) : recule de 1.5 s — 1.38 s devant sa place, où les autres la rejoignent'
       + ' | bravo rejoint alpha, 1.38 s devant sa place comme elle : avance de 1.467 s',
     dire(u4));

  /* TROIS REPRISES DÉJÀ, EN DIX MINUTES : elle ne bouge plus — c'est sa
     place —, et l'autre recule jusqu'à elle ; suivre, c'est une reprise, et
     elle compte. */
  const u5 = jouer([
    tuile('alpha', { b: 10, retombee: tombee(2, { l: 5, b: 3 }, { l: 7, b: 5 }) }),
    tuile('bravo'),
  ], T0, { alpha: [T0 - 1_000, T0 - 2_000, T0 - 3_000] });
  ok('trois reprises déjà : elle reste, c\'est sa place, et l\'autre la rejoint — une reprise, comptée',
     u5.ordres.join(' | ') === 'bravo essai-recul 1.88'
     && u5.journal.join(' | ') === 'alpha : retombée derrière sa place de 2.00 s — latence 5 → 7 s, tampon 3 → 5 s'
       + ' : rien à faire (3 reprises en 10 min) — c\'est sa place désormais, les autres l\'y rejoignent'
       + ' | bravo rejoint alpha, 2.00 s derrière sa place comme elle : recule de 1.88 s'
     && u5.tuiles[0].place?.l === 7 && u5.k.reprises.bravo.length === 1 && u5.k.reprises.alpha.length === 3,
     dire(u5));

  /* UNE AUTRE QUI RETOMBE ENCORE : son dernier relevé 2,5 s plus loin de sa
     place, son tampon avec lui. Trois secondes après la retombée de la
     première, rien ne part — elle est attendue ; dix secondes après, la
     reprise se fait sans elle. Son tampon resté où il était : ce n'est que
     l'estimation, elle n'est pas attendue. */
  const enCours = (b) => [
    tuile('alpha', { place: { l: 2.2, b: 1.8 }, b: 5.6, retombee: tombee(4.6, { l: 2.2, b: 1.8 }, { l: 6.8, b: 5.6 }) }),
    tuile('bravo', { place: { l: 4.5, b: 3.5 }, b: 3.5, dernier: { l: 7, b, ar: 12, arL: 12, lIncoherente: false } }),
  ];
  const u6a = jouer(enCours(6), T0 + 3_000);
  const u6b = jouer(enCours(6), T0 + 10_000);
  const u6c = jouer(enCours(3.5), T0 + 3_000);
  ok('une autre qui retombe encore est attendue — dix secondes au plus ; son tampon resté en place, elle ne l\'est pas',
     u6a.ordres.length === 0 && u6a.journal.length === 0 && !!u6a.tuiles[0].retombee
     && u6b.ordres.join(' | ') === 'alpha essai-avance 3.6 | bravo essai-recul 0.967'
     && u6c.ordres.join(' | ') === 'alpha essai-avance 3.6 | bravo essai-recul 0.967',
     JSON.stringify({ a: dire(u6a), b: dire(u6b), c: dire(u6c) }));

  /* LA PUB : rien ne s'envoie à une tuile en pub. L'autre en pub, la tuile
     retombée reprend seule ce qu'elle peut — personne à rejoindre, le
     journal ne le dit pas ; elle-même en pub, elle attend sa fin. */
  const u7a = jouer([
    tuile('alpha', { place: { l: 2.2, b: 1.8 }, b: 5.6, retombee: tombee(4.6, { l: 2.2, b: 1.8 }, { l: 6.8, b: 5.6 }) }),
    tuile('bravo', { pub: true }),
  ]);
  const u7b = jouer([
    tuile('alpha', { pub: true, b: 9, retombee: tombee(3, { l: 5, b: 3 }, { l: 8, b: 6 }) }),
    tuile('bravo'),
  ]);
  ok('la pub : l\'autre en pub, la tuile reprend seule ce qu\'elle peut ; elle-même en pub, rien ne part',
     u7a.ordres.join(' | ') === 'alpha essai-avance 3.6'
     && u7a.journal.join(' | ') === 'alpha : retombée derrière sa place de 4.60 s — latence 2.2 → 6.8 s, tampon 1.8 → 5.6 s'
       + ' → elle n\'en reprend que 3.51 s (5.6 s de tampon) : avance de 3.6 s — 1.09 s derrière sa place'
     && u7b.ordres.length === 0 && u7b.journal.length === 0 && !!u7b.tuiles[0].retombee,
     JSON.stringify({ a: dire(u7a), b: dire(u7b) }));

  /* ── EN DIRECT ─────────────────────────────────────────────────────────── */
  const page = await freshTwitch(S_LECTEUR_SONDE(), [], '/directory', () => {
    localStorage.setItem('tse:roue', 'vu');
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '#side-nav { width: 240px; }';
      document.head.appendChild(st);
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  const rapport = () => page.evaluate(() => window.tse.salle.rapport()).catch(() => ({}));
  const cadre = (ch) => page.frames().find((f) => f.url().includes('channel=' + ch) && !f.isDetached());
  const lecteur = (ch, f, arg) => cadre(ch)?.evaluate(f, arg).catch(() => null);
  const journal = (r) => Object.values(r.calage?.journal || {});
  const tant = (fn, ms, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false);
  const prise = (ch) => lecteur(ch, () => { const l = window.__lecteur; l.maj(); return (l.L - l.L0) * 1000; });
  // Le décalage vrai de « omega » face à « xray », qui passent les mêmes sons au même instant : positif, en avance.
  const vraie = async () => {
    const t = await prise('omega'), r = await prise('xray');
    return t == null || r == null ? null : Math.round(-(t - r));
  };
  const calee = async (ms) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(page, 2_000)) {
      const k = (await rapport()).calage;
      if (k?.etat === 'actif · calée' && k?.tuiles?.omega === 'calée' && Math.abs(await vraie() ?? 1e9) < 150) return true;
    }
    return false;
  };
  // Les deux places apprises — après chaque geste, quatre secondes et dix relevés tranquilles.
  const places = () => tant(() => { const t = window.tse.salle.rapport().tuiles || {}; return !!t.xray?.place && !!t.omega?.place; }, 60_000);
  // 150 ms après un relevé de « xray » : ce qui part ensuite tombe entre deux relevés (cf. 193).
  const apresReleve = async () => {
    const phase = await page.evaluate(() => {
      const s = window.tse.salle.series()?.tuiles?.xray || [];
      return s.length ? (((s[s.length - 1].t + 150 - Date.now()) % 1000) + 1000) % 1000 : 0;
    });
    await wait(page, phase);
  };
  // Les lignes du journal à partir de la n-ième, sans leur heure ; et l'heure de celles d'une reprise.
  const lignes = (r, n) => journal(r).slice(n).map((x) => x.replace(/^\+\d+ s · /, ''));
  const heures = (r, n) => journal(r).slice(n).filter((x) => / : retombée |rejoint/.test(x)).map((x) => (/^\+(\d+) s/.exec(x) || [])[1]);
  const nombre = (x) => (x === undefined ? NaN : Number(x));
  const RX_ANCRE = (n, dl, sens) => new RegExp(`^${n} : retombée derrière sa place de ${dl} s — latence [\\d.]+ → [\\d.]+ s, tampon [\\d.]+ → [\\d.]+ s`
    + ` → elle n'en reprend que (\\d+\\.\\d\\d) s \\((\\d+(?:\\.\\d+)?) s de tampon\\) : avance de (\\d+(?:\\.\\d+)?) s — (\\d+\\.\\d\\d) s derrière sa place${sens}$`);
  const RX_AVEC = (dl) => new RegExp(`^omega : retombée derrière sa place de ${dl} s — latence [\\d.]+ → [\\d.]+ s, tampon [\\d.]+ → [\\d.]+ s`
    + ' → elle reprend sa place à (\\d+\\.\\d\\d) s près, avec xray : avance de (\\d+(?:\\.\\d+)?) s$');

  await page.evaluate(() => window.tse.salle.ouvrir('xray', 'omega'));
  await attendre(page, () => (window.tse.salle.rapport().instant?.tours || 0) >= 4, 20_000);
  await page.evaluate(() => window.tse.salle.auto(0.1)).catch(() => {});
  const cal0 = await calee(200_000);
  const pl0 = await places();

  /* ENSEMBLE. Le tampon de « xray » ne prend que 3,8 de ses 4,6 s : son
     ordre, ce tampon moins deux secondes ; ce qu'elle reprend, l'ordre moins
     ce qu'une avance perd (0,087 s) ; le retard commun, le reste. « omega »
     avance de son retard moins celui-là. Deux secondes après, avant que le
     son n'ait rien réentendu, la paire est où elle était. */
  const n1 = journal(await rapport()).length;
  const v1 = await vraie();
  const b1 = await lecteur('xray', () => window.__lecteur.B);
  await apresReleve();
  await lecteur('xray', (b) => window.__retomber(4.6, b + 3.8), b1);
  await lecteur('omega', () => window.__retomber(2.4));
  const fait1 = await tant((n) => Object.values(window.tse.salle.rapport().calage?.journal || {}).slice(n)
    .some((x) => / : retombée derrière sa place de 2\.\d\d s .* avec xray/.test(x)), 40_000, n1);
  await wait(page, 2_000);
  const v1b = await vraie();
  const r1 = await rapport();
  const l1 = lignes(r1, n1).filter((x) => / : retombée /.test(x));
  const a1 = RX_ANCRE('xray', '4\\.[56]\\d', ', où les autres la rejoignent').exec(l1[0] || '') || [];
  const o1 = RX_AVEC('2\\.[34]\\d').exec(l1[1] || '') || [];
  const [, pris1, tampon1, ordre1, retard1] = a1.map(nombre);
  ok('ensemble : « xray », à court de tampon, reprend ce qu\'il lui permet, « omega » la rejoint — la paire reste calée, sans le son',
     cal0 && pl0 && fait1 && l1.length === 2 && a1.length === 5 && o1.length === 3
     && Math.abs(tampon1 - (b1 + 3.8)) < 0.01 && Math.abs(ordre1 - (tampon1 - 2)) < 0.002 && Math.abs(pris1 - (ordre1 - 0.087)) < 0.006
     && Math.abs(retard1 - (4.6 - pris1)) < 0.03 && nombre(o1[1]) === retard1 && Math.abs(nombre(o1[2]) - (2.4 - retard1 + 0.087)) < 0.03
     && heures(r1, n1).length === 2 && new Set(heures(r1, n1)).size === 1
     && Math.abs(v1b - v1) < 150,
     JSON.stringify({ cal0, pl0, fait1, b1, v1, v1b, lignes: lignes(r1, n1), heures: heures(r1, n1) }));

  /* L'UNE APRÈS L'AUTRE : « omega » retombe trois secondes après « xray ».
     Sa retombée vue, « xray » attend qu'« omega » le soit aussi : les deux
     lignes à la même seconde, « omega » reprend sa place avec elle, et la
     paire est où elle était. Mutant — aucune attente : « omega » suivrait
     « xray » sans avoir pris sa chute en compte, 2,5 s derrière elle. */
  const pl2 = await places();
  const n2 = journal(await rapport()).length;
  const v2 = await vraie();
  const b2 = await lecteur('xray', () => window.__lecteur.B);
  await apresReleve();
  const t2 = Date.now();
  await lecteur('xray', (b) => window.__retomber(4, b + 3.2), b2);
  await wait(page, 3_000);
  await lecteur('omega', () => window.__retomber(2.5));
  const fait2 = await tant((n) => Object.values(window.tse.salle.rapport().calage?.journal || {}).slice(n)
    .some((x) => / : retombée derrière sa place de 2\.\d\d s .* avec xray/.test(x)), 40_000, n2);
  await wait(page, 2_000);
  const v2b = await vraie();
  const r2 = await rapport();
  const l2 = lignes(r2, n2).filter((x) => / : retombée /.test(x));
  const a2 = RX_ANCRE('xray', '(?:3\\.9\\d|4\\.0\\d)', ', où les autres la rejoignent').exec(l2[0] || '') || [];
  const o2 = RX_AVEC('2\\.[45]\\d').exec(l2[1] || '') || [];
  ok('l\'une après l\'autre : « xray » retombée attend qu\'« omega » le soit aussi, et leurs places se reprennent ensemble',
     pl2 && fait2 && l2.length === 2 && a2.length === 5 && o2.length === 3 && nombre(o2[1]) === nombre(a2[4])
     && heures(r2, n2).length === 2 && new Set(heures(r2, n2)).size === 1 && !lignes(r2, n2).some((x) => /^omega rejoint/.test(x))
     && Math.abs(v2b - v2) < 150,
     JSON.stringify({ pl2, fait2, b2, v2, v2b, attendu: Date.now() - t2, lignes: lignes(r2, n2), heures: heures(r2, n2) }));

  /* QUI N'A PAS RETOMBÉ SUIT : « xray » retombe seule de 3 s, son tampon de
     2 s seulement ; « omega » recule jusqu'à elle — son ordre, le retard
     commun moins ce qu'un recul cale en plus (0,12 s). Puis le son la dit
     calée, sans rien corriger. */
  const pl3 = await places();
  const n3 = journal(await rapport()).length;
  const v3 = await vraie();
  const b3 = await lecteur('xray', () => window.__lecteur.B);
  await apresReleve();
  await lecteur('xray', (b) => window.__retomber(3, b + 2), b3);
  const fait3 = await tant((n) => Object.values(window.tse.salle.rapport().calage?.journal || {}).slice(n)
    .some((x) => /^\+\d+ s · omega rejoint xray/.test(x)), 40_000, n3);
  await wait(page, 2_000);
  const v3b = await vraie();
  const r3 = await rapport();
  const l3 = lignes(r3, n3).filter((x) => / : retombée |rejoint/.test(x));
  const a3 = RX_ANCRE('xray', '(?:2\\.9\\d|3\\.0\\d)', ', où les autres la rejoignent').exec(l3[0] || '') || [];
  const o3 = /^omega rejoint xray, (\d+\.\d\d) s derrière sa place comme elle : recule de (\d+(?:\.\d+)?) s$/.exec(l3[1] || '') || [];
  const corr3 = (await rapport()).calage?.corrections;
  const cal3 = await calee(120_000);
  const r3b = await rapport();
  ok('qui n\'a pas retombé suit : « xray » retombée seule, à court de tampon, « omega » recule jusqu\'à elle — et le son la dit calée, sans rien corriger',
     pl3 && fait3 && l3.length === 2 && a3.length === 5 && o3.length === 3 && nombre(o3[1]) === nombre(a3[4])
     && Math.abs(nombre(o3[2]) - Math.max(0.05, nombre(o3[1]) - 0.12)) < 0.006
     && Math.abs(v3b - v3) < 150 && cal3 && r3b.calage?.corrections === corr3 && /omega \d/.test(r3b.calage?.reprises || ''),
     JSON.stringify({ pl3, fait3, b3, v3, v3b, cal3, corrections: [corr3, r3b.calage?.corrections], reprises: r3b.calage?.reprises,
                      lignes: lignes(r3b, n3) }));
  await page.close();
});
