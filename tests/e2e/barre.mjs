// La barre latérale : ce que l'extension demande à Twitch, ce qu'elle en écrit
// sur les cartes, et ce qu'elle garde quand Twitch se tait — le voile du
// démarrage, les garde-fous, le roster, les chaînes suivies au-delà de cent.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import {
  URL_PAGE, fileText, PIXEL, fresh, freshTwitch, state, hoverCard, unhoverCard, hoverLogin, pageVariante,
} from '../support/pages.mjs';

// ═════════════ 1. Rendu initial ═════════════
scenario('1. Rendu initial — données API substituées au DOM', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 95 * 60_000).toISOString();
    window.__fx = {
      alpha: { id:'1', createdAt:h, viewers:67312, game:'VALORANT',      tags:['Français'] },
      beta:  { id:'2', createdAt:new Date(Date.now()-5*60_000).toISOString(), viewers:4089, game:'Just Chatting', tags:['English'] },
    };
    // Le DOM Twitch est VOLONTAIREMENT périmé : vieux compteur, vieille catégorie.
    window.__addCard('alpha', 'Ancienne catégorie', '12 k');
    window.__addCard('beta',  'Just Chatting', '3 k');
  });
  await wait(page, 1500);
  const s = await state(page);
  ok('compteur remplacé par la valeur API (fr)', nz(s[0].shown) === '67,3 k', JSON.stringify(s[0]));
  ok('compteur natif masqué (marqueur posé)',    s[0].nativeHidden === true);
  ok('compteur natif toujours dans le DOM',       s[0].nativeText === '12 k');
  const disp = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.side-nav-card .side-nav-card__live-status [aria-hidden="true"]:not(.tse-viewers)')).display);
  ok('compteur natif effectivement masqué par CSS', disp === 'none', disp);
  ok('uptime calculé depuis createdAt',           s[0].uptime === '1h35', s[0].uptime);
  ok('catégorie rafraîchie depuis l\'API',        s[0].cat === 'VALORANT', s[0].cat);
  const meta = await page.evaluate(() => {
    const m = document.querySelector('.side-nav-card [data-a-target="side-nav-card-metadata"]');
    return { name: m.querySelector('p[data-a-target="side-nav-title"]').textContent,
             cat:  m.querySelector('p[title]').textContent };
  });
  ok('catégorie réécrite dans le DOM Twitch', meta.cat === 'VALORANT', meta.cat);
  ok('le pseudo, lui, n\'est pas touché', meta.name === 'alpha', meta.name);
  ok('langues résolues via la même requête',      s[0].langs === '|Français|', s[0].langs);
  const opNames = await page.evaluate(() => [...new Set(window.__calls.map(c => c.op))]);
  ok('UseLive et TseLang ont disparu (fusionnées dans TseChannels)',
     !opNames.includes('UseLive') && !opNames.includes('TseLang') && opNames.includes('TseChannels'),
     JSON.stringify(opNames));
  // Invariant : UNE opération porte toutes les chaînes. On mesure la taille
  // des opérations, pas leur nombre total — celui-ci dépend du temps écoulé.
  const sizes = await page.evaluate(() => window.__calls.filter(c => c.op === 'TseChannels').map(c => c.n));
  ok('une seule opération couvre les 2 chaînes', Math.max(...sizes) === 2, JSON.stringify(sizes));
  ok('jamais une opération par chaîne', !sizes.every(n => n === 1), JSON.stringify(sizes));
  await page.close();
});

// ═════════════ 2. Rafraîchissement périodique ═════════════
scenario('2. Rafraîchissement — le compteur suit l\'API', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:1000, game:'VALORANT', tags:[] } };
    window.__addCard('alpha', 'VALORANT', '1 k');
  });
  await wait(page, 1200);
  const before = (await state(page))[0].shown;
  await page.evaluate(() => { window.__fx.alpha.viewers = 25400; });
  await wait(page, 1800);
  const after = (await state(page))[0].shown;
  ok('valeur initiale', nz(before) === '1 k', before);
  ok('valeur mise à jour sans rechargement', nz(after) === '25,4 k', after);
  await page.close();
});

// ═════════════ 3. Confirmation hors-ligne ═════════════
scenario('3. Hors-ligne — deux réponses réseau requises, pas deux scans', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = {
      alpha: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:1000, game:'A', tags:[] },
      beta:  { id:'2', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:2000, game:'B', tags:[] },
    };
    window.__addCard('alpha', 'A', '1 k');
    window.__addCard('beta',  'B', '2 k');
  });
  await wait(page, 1200);
  ok('les deux cartes visibles au départ', (await state(page)).every(c => !c.offline));

  // alpha coupe. Le DOM Twitch, lui, continue d'afficher "live".
  await page.evaluate(() => { window.__fx.alpha = null; });
  // Beaucoup de mutations DOM pendant un seul TTL : si les hits se comptaient
  // par scan et non par réponse, la carte serait masquée immédiatement.
  await page.evaluate(() => {
    let i = 0;
    const id = setInterval(() => { document.getElementById('cards').setAttribute('data-noise', i++); if (i > 25) clearInterval(id); }, 20);
  });
  await wait(page, 700);
  const mid = (await state(page)).find(c => c.login === 'alpha');
  ok('après 1 réponse null : encore visible', !mid.offline, JSON.stringify(mid));
  ok('compteur de confirmation à 1 malgré ~25 scans', mid.hits === '1', 'hits=' + mid.hits);

  await wait(page, 1200);
  const late = (await state(page)).find(c => c.login === 'alpha');
  ok('après 2 réponses null : masquée', late.offline && late.gqlOff, JSON.stringify(late));
  const vis = await page.evaluate(() => getComputedStyle(
    [...document.querySelectorAll('.side-nav-card')].find(c => c.dataset.tseLogin === 'alpha')).display);
  ok('masquage effectif par CSS', vis === 'none', vis);
  ok('l\'autre carte est intacte', !(await state(page)).find(c => c.login === 'beta').offline);
  await page.close();
});

// ═════════════ 4. Redémarrage (correction du bug G-1) ═════════════
scenario('4. Redémarrage — la carte masquée par l\'extension revient seule', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: null };
    window.__addCard('alpha', 'A', '1 k');   // DOM Twitch : toujours "live"
  });
  await wait(page, 2000);
  const hidden = (await state(page))[0];
  ok('carte masquée après confirmation', hidden.gqlOff === true, JSON.stringify(hidden));

  await page.evaluate(() => {
    window.__fx.alpha = { id:'1', createdAt:new Date(Date.now()-3*60_000).toISOString(), viewers:812, game:'Retour', tags:['Français'] };
  });
  await wait(page, 1800);
  const back = (await state(page))[0];
  ok('carte réaffichée sans intervention', !back.offline && !back.gqlOff, JSON.stringify(back));
  ok('compteur ré-affiché', nz(back.shown) === '812', back.shown);
  ok('uptime recalculé', back.uptime === '3m', back.uptime);
  const vis = await page.evaluate(() => getComputedStyle(document.querySelector('.side-nav-card')).display);
  ok('visible dans le rendu', vis !== 'none', vis);
  await page.close();
});

// ═════════════ 5. Pas de boucle de scan ═════════════
scenario('5. Stabilité — aucune boucle scan → écriture → scan', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = {};
    for (let i = 0; i < 12; i++) {
      const l = 'chan' + i;
      window.__fx[l] = { id:'i'+i, createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:1000+i, game:'G'+(i%3), tags:['Français'] };
      window.__addCard(l, 'G'+(i%3), '1 k');
    }
  });
  await wait(page, 1500);
  const n1 = await page.evaluate(() => window.__calls.length);
  await wait(page, 3000);   // 5 périodes de rafraîchissement (600 ms)
  const n2 = await page.evaluate(() => window.__calls.length);
  const perTick = (n2 - n1) / 5;
  ok('~1 requête par période de rafraîchissement', perTick >= 0.6 && perTick <= 2.2,
     `${n2 - n1} requêtes sur 5 périodes (${perTick.toFixed(2)}/période)`);
  console.log(`     → ${n2 - n1} requêtes sur 3 s pour 12 chaînes (une boucle donnerait ~12 à 4 Hz)`);
  await page.close();
});

// ═════════════ 6. Découpage des lots (G-2) ═════════════
scenario('6. Découpage — aucune opération ne dépasse GQL_MAX_LOGINS', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = {};
    for (let i = 0; i < 63; i++) {
      const l = 'ch' + i;
      window.__fx[l] = { id:'i'+i, createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:100+i, game:'G', tags:[] };
      window.__addCard(l, 'G', '100');
    }
  });
  await wait(page, 1600);
  // ON PROVOQUE UN BALAYAGE COMPLET, on ne l'attend pas.
  //
  // Observer un cycle de régime établi ne marche pas : les 63 entrées de cache
  // ont été écrites à l'arrivée de DEUX réponses, donc elles ne périment pas
  // au même instant. La file part alors à moitié pleine — 42 puis 21, 49 puis
  // 14, 32 puis 31 — et le découpage a beau être correct, la MESURE varie.
  // C'est ce qui rendait cette assertion intermittente : elle encodait un
  // accident de minutage, pas un invariant.
  //
  // tse.rescan() purge le cache d'un coup : les 63 chaînes sont remises en
  // file dans la même passe synchrone, et flushQueue découpe la file entière.
  // Le 50 + 13 devient alors ce qu'il prétend être — l'invariant d'un
  // balayage complet.
  await page.evaluate(() => { window.__calls.length = 0; window.tse.rescan(); });
  // Assez pour le debounce (40 ms) et la réponse du stub, trop peu pour qu'une
  // seconde péremption (LIVE_TTL = 600 ms) ne vienne s'ajouter au journal.
  await wait(page, 300);
  // Filtrer sur l'opération : la requête Guest Star ne porte pas de `logins`
  // et compterait pour une tranche de taille zéro.
  const calls = await page.evaluate(() => window.__calls.filter(c => c.op === 'TseChannels').map(c => c.n));
  const max = Math.max(...calls);
  ok('taille max d\'une tranche ≤ 50', max <= 50, 'max=' + max);
  // Invariant : un balayage complet des 63 chaînes tient en 2 opérations,
  // 50 + 13 — le minimum possible pour GQL_MAX_LOGINS = 50.
  const tailles = [...new Set(calls)].sort((a, b) => b - a);
  ok('un balayage complet tient en 2 opérations (50 + 13)',
     calls.length === 2 && tailles.length === 2 && tailles[0] === 50 && tailles[1] === 13,
     JSON.stringify(calls));
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].filter(c => c.dataset.tseViewers).length);
  ok('les 63 chaînes sont résolues malgré le découpage', covered === 63, covered + '/63');
  console.log(`     → tailles observées : ${[...new Set(calls)].sort((a,b)=>b-a).join(', ')}`);
  await page.close();
});

// ═════════════ 7. Panne réseau ═════════════
scenario('7. Panne réseau — état préservé, pas de martèlement', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:5000, game:'A', tags:[] } };
    window.__addCard('alpha', 'A', '5 k');
  });
  await wait(page, 1200);
  const before = (await state(page))[0];
  ok('état sain avant la panne', nz(before.shown) === '5 k', before.shown);

  await page.evaluate(() => { window.__failNext = 9999; window.__calls.length = 0; });
  // Bruit DOM continu : sans cooldown, chaque scan relancerait un lot.
  await page.evaluate(() => {
    let i = 0;
    const id = setInterval(() => { document.getElementById('cards').setAttribute('data-noise', i++); if (i > 120) clearInterval(id); }, 20);
  });
  await wait(page, 3000);
  const during = (await state(page))[0];
  const nCalls = await page.evaluate(() => window.__calls.length);
  ok('aucun faux « Terminé »', !during.offline && !during.gqlOff, JSON.stringify(during));
  ok('dernière valeur connue conservée', nz(during.shown) === '5 k', during.shown);
  ok('requêtes bornées par le cooldown', nCalls >= 1 && nCalls <= 6, nCalls + ' requêtes en 3 s (sans cooldown : ~120)');
  console.log(`     → ${nCalls} requêtes pendant 3 s de panne avec bruit DOM à 50 Hz`);

  await page.evaluate(() => { window.__failNext = 0; window.__fx.alpha.viewers = 9100; });
  await wait(page, 2500);
  const after = (await state(page))[0];
  ok('reprise automatique après la panne', nz(after.shown) === '9,1 k', after.shown);
  await page.close();
});

// ═════════════ 9. Locale allemande (nombre plein) ═════════════
scenario('9. Locale — l\'allemand garde le nombre plein, comme Twitch', async () => {
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
  await page.goto(URL_PAGE);
  // Bascule l'UI en allemand AVANT que l'extension ne détecte la langue.
  await page.evaluate(() => {
    document.documentElement.lang = 'de-de';
    document.querySelector('.side-nav-section').setAttribute('aria-label', 'Kanäle, denen du folgst');
    window.__fx = {
      alpha: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:29339, game:'G', tags:[] },
      beta:  { id:'2', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:4089,  game:'G', tags:[] },
    };
    window.__addCard('alpha', 'G', '29.339');
    window.__addCard('beta',  'G', '4.089');
  });
  await wait(page, 1500);
  const s = await state(page);
  ok('29339 → « 29.339 » (séparateur de milliers, pas d\'abréviation)', s[0].shown === '29.339', s[0].shown);
  ok('4089 → « 4.089 »', s[1].shown === '4.089', s[1].shown);
  await page.close();
});

// ═════════════ 10. Garde-fou catégorie ═════════════
scenario('10. Garde-fou — jamais écraser le pseudo par la catégorie', async () => {
  const page = await browser.newPage();
  page.on('pageerror', erreurDePage);
  await page.goto(URL_PAGE);
  await page.evaluate(() => {
    window.__fx = { alpha: { id:'1', createdAt:new Date(Date.now()-60*60_000).toISOString(), viewers:500, game:'VALORANT', tags:[] } };
    const c = window.__addCard('alpha', 'Just Chatting', '500');
    // Simule un remaniement du markup Twitch où le SEUL p[title] de la
    // metadata porte le nom de la chaîne et non la catégorie.
    c.querySelector('[data-a-target="side-nav-card-metadata"]').innerHTML =
      '<p title="alpha">alpha</p>';
  });
  await wait(page, 1500);
  const txt = await page.evaluate(() =>
    document.querySelector('[data-a-target="side-nav-card-metadata"] p').textContent);
  ok('le pseudo n\'est pas écrasé', txt === 'alpha', txt);
  const cat = await page.evaluate(() => document.querySelector('.side-nav-card').dataset.tseCategory);
  ok('les filtres reçoivent quand même la catégorie de l\'API', cat === 'VALORANT', cat);
  await page.close();
});

// ═════════════ 11. Roster appris sans authentification ═════════════
scenario('11. Roster — chaînes suivies apprises par observation', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      alpha: { id:'1', createdAt:h, viewers:1000, game:'G', tags:[] },
      beta:  { id:'2', createdAt:h, viewers:2000, game:'G', tags:[] },
    };
    window.__addCard('alpha', 'G', '1 k');
    window.__addCard('beta',  'G', '2 k');
    // Chaîne suivie HORS LIGNE : Twitch la rend avec l'avatar grisé et le
    // libellé « Déconnecté ». L'extension la masque — mais doit la retenir.
    const c = window.__addCard('gamma', 'G', 'Déconnecté', false);
    void c;
  });
  await wait(page, 1500);
  const r = await page.evaluate(() => window.tse.roster().map(e => e[0]).sort());
  ok('les chaînes en direct sont relevées', r.includes('alpha') && r.includes('beta'), JSON.stringify(r));
  ok('la chaîne HORS LIGNE est relevée aussi', r.includes('gamma'), JSON.stringify(r));
  const hidden = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.querySelector('a[href="/gamma"]'));
    return getComputedStyle(c).display;
  });
  ok('…tout en restant masquée à l\'écran', hidden === 'none', hidden);

  // Persistance : le tick d'entretien écrit le roster en localStorage.
  await wait(page, 1500);
  const stored = await page.evaluate(() => {
    try { return Object.keys(JSON.parse(localStorage.getItem('tse:roster') || '{}')).sort(); }
    catch { return null; }
  });
  ok('persisté en localStorage', Array.isArray(stored) && stored.length === 3, JSON.stringify(stored));

  // Rechargement : le roster survit à la page.
  await page.reload();
  await page.evaluate(() => { window.__fx = {}; });
  await wait(page, 900);
  const after = await page.evaluate(() => window.tse.roster().map(e => e[0]).sort());
  ok('rechargé au démarrage suivant', after.length === 3, JSON.stringify(after));
  await page.close();
});

// ═════════════ 12. Mesure du retard de Twitch ═════════════
scenario('12. Mesure — ce qui est compté, et ce qui ne l\'est pas', async () => {
  {
    const page = await fresh();
    await page.evaluate(() => {
      const vieux = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = {
        ancre:  { id:'0', createdAt:vieux, viewers:1000, game:'G', tags:[] },
        dormant: null,   // suivie mais HORS LIGNE : Twitch la rend en « Déconnecté »
      };
      window.__addCard('ancre',   'G', '1 k');
      window.__addCard('dormant', 'G', 'Déconnecté', false);
    });
    await wait(page, 1500);   // au-delà de la fenêtre d'installation
    const early = await page.evaluate(() => window.tse.lag());
    ok('un stream démarré avant qu\'on observe est ignoré', early.length === 0, JSON.stringify(early));

    // ── Cas qui était SILENCIEUSEMENT PERDU avant correction ──
    // La chaîne était déjà là, en « Déconnecté ». Elle passe en direct, puis
    // Twitch bascule enfin sa carte. L'ancienne mesure datait la chaîne du
    // chargement de la page et jetait l'échantillon comme « négatif ».
    await page.evaluate(() => {
      window.__fx.dormant = { id:'s-dormant-1', createdAt:new Date().toISOString(), viewers:500, game:'G', tags:[] };
    });
    /* On attend le FAIT — la carte fabriquée — et non une durée. Ces deux
       assertions ont lâché sous charge avec un `wait(900)` : la fabrication
       dépend d'un debounce de scan et d'un aller-retour de lot, donc de la
       machine. C'est le travers contre lequel l'en-tête de ce fichier met en
       garde, présent ici depuis l'origine. L'expiration n'échoue pas d'elle-même :
       elle laisse l'assertion suivante constater et nommer ce qui manque. */
    await attendre(page, () =>
      !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'), 5000);
    const ahead = await page.evaluate(() => ({
      notre: !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'),
      lag:   window.tse.lag().length
    }));
    ok('notre carte est posée avant celle de Twitch', ahead.notre === true);
    ok('rien n\'est encore compté : Twitch n\'affiche pas', ahead.lag === 0, String(ahead.lag));

    await page.evaluate(() => window.__goLive('dormant'));
    // Même raison : c'est l'ARRIVÉE de la mesure qu'on attend, pas 900 ms.
    await attendre(page, () => window.tse.lag().length > 0, 5000);
    const got = await page.evaluate(() => window.tse.lag());
    ok('une chaîne déjà présente hors ligne EST mesurée', got.length === 1, JSON.stringify(got));
    ok('mesure attribuée à la bonne chaîne', got[0]?.login === 'dormant', JSON.stringify(got[0]));
    ok('retard plausible', got[0]?.lag > 0 && got[0]?.lag < 10_000, String(got[0]?.lag));
    ok('l\'avance prise sur Twitch est chiffrée', Number.isFinite(got[0]?.gain) && got[0].gain > 0, String(got[0]?.gain));
    ok('l\'avance est inférieure au retard de Twitch', got[0]?.gain <= got[0]?.lag, `${got[0]?.gain} / ${got[0]?.lag}`);

    // Pas de double comptage sur les scans suivants.
    await wait(page, 1200);
    ok('un stream n\'est mesuré qu\'une fois',
       (await page.evaluate(() => window.tse.lag().length)) === 1);

    const cleared = await page.evaluate(() => { window.tse.reset(); return [window.tse.lag().length, window.tse.roster().length]; });
    ok('tse.reset() efface mesures et roster', cleared[0] === 0 && cleared[1] === 0, JSON.stringify(cleared));
    await page.close();
  }

  // ═════════════ 12 bis. Les relevés d'une méthode antérieure sont ignorés ═════════════
  console.log('\n12 bis. Stockage — un ancien format ne pollue pas la médiane');

  {
    const page = await fresh();
    await page.evaluate(() => {
      // Format v1 : un tableau nu, produit par la méthode biaisée.
      localStorage.setItem('tse:livelag', JSON.stringify([{ login:'vieux', lag: 240000, ts: Date.now() }]));
    });
    await page.reload();
    await page.evaluate(() => { window.__fx = {}; });
    await wait(page, 900);
    ok('les relevés v1 sont écartés au chargement',
       (await page.evaluate(() => window.tse.lag().length)) === 0);
    await page.close();
  }
});

// ═══════ 13. users(logins:) — ordre non garanti, logins omis ═══════
scenario('13. Réponse groupée — indexation par login, pas par position', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    // Twitch renvoie le tableau dans un ordre arbitraire (ici inversé) et
    // OMET les logins inconnus. S'aligner sur l'index attribuerait les
    // données d'une chaîne à une autre.
    window.__shuffle = true;
    const h = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      petit: { id:'1', createdAt:h, viewers:111,   game:'Cat-A', tags:['Français'] },
      moyen: { id:'2', createdAt:h, viewers:2222,  game:'Cat-B', tags:['English'] },
      gros:  { id:'3', createdAt:h, viewers:33333, game:'Cat-C', tags:['Deutsch'] },
    };
    window.__addCard('petit', 'x', '0');
    window.__addCard('moyen', 'x', '0');
    window.__addCard('gros',  'x', '0');
  });
  await wait(page, 1500);
  const byLogin = Object.fromEntries((await state(page)).map(c => [c.login, c]));
  ok('chaque chaîne reçoit SES données malgré l\'ordre inversé',
     byLogin.petit?.viewers === '111' && byLogin.moyen?.viewers === '2222' && byLogin.gros?.viewers === '33333',
     JSON.stringify(Object.entries(byLogin).map(([k, v]) => [k, v.viewers])));
  ok('catégories non permutées',
     byLogin.petit?.cat === 'Cat-A' && byLogin.gros?.cat === 'Cat-C',
     `${byLogin.petit?.cat} / ${byLogin.gros?.cat}`);
  ok('langues non permutées',
     byLogin.petit?.langs === '|Français|' && byLogin.gros?.langs === '|Deutsch|',
     `${byLogin.petit?.langs} / ${byLogin.gros?.langs}`);

  // Login omis de la réponse : surtout ne PAS conclure « hors ligne ».
  await page.evaluate(() => { window.__addCard('fantome', 'x', '0'); });  // absent de __fx
  await wait(page, 2500);
  const ghost = (await state(page)).find(c => c.login === 'fantome');
  ok('un login omis n\'est jamais traité comme hors ligne',
     ghost && !ghost.gqlOff, JSON.stringify(ghost));
  ok('les autres cartes restent intactes',
     (await state(page)).find(c => c.login === 'gros')?.viewers === '33333');
  await page.close();

  /* ── ET QUAND LA RÉPONSE CHANGE LA CASSE DU LOGIN ───────────────────────
     Twitch traite les logins sans égard à la casse, et rien n'oblige la
     réponse à rendre exactement la chaîne demandée. Le lot se réindexe
     pourtant SUR CE CHAMP : une comparaison sensible à la casse ferait passer
     chaque chaîne pour un login omis — le cas déjà éprouvé juste au-dessus —
     et les cartes resteraient nues. Ce n'est donc pas la même panne que
     l'ordre inversé : là, les données changeaient de propriétaire ; ici, elles
     n'arrivent à personne.

     LE DÉCOR SAVAIT LE FAIRE DEPUIS TOUJOURS, ET PERSONNE NE LE LUI AVAIT
     DEMANDÉ. `__upperCaseLogins` est entré dans le dépôt avec le harnais et
     aucun scénario ne l'a jamais mis à true : la normalisation existait, elle
     n'était pas éprouvée. Un audit l'a relevé — c'est le seul trou de
     couverture qu'il ait trouvé. */
  {
    const p2 = await fresh();
    await p2.evaluate(() => {
      window.__upperCaseLogins = true;
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = {
        petit: { id:'1', createdAt:h, viewers:111,   game:'Cat-A', tags:['Français'] },
        gros:  { id:'3', createdAt:h, viewers:33333, game:'Cat-C', tags:['Deutsch'] },
      };
      window.__addCard('petit', 'x', '0');
      window.__addCard('gros',  'x', '0');
    });
    await wait(p2, 1500);
    const cases = Object.fromEntries((await state(p2)).map(c => [c.login, c]));
    ok('une réponse qui change la casse du login est tout de même indexée',
       cases.petit?.viewers === '111' && cases.gros?.viewers === '33333',
       JSON.stringify(Object.entries(cases).map(([k, v]) => [k, v.viewers])));
    ok('…et c\'est le NŒUD entier qui suit, pas seulement le compteur',
       cases.petit?.cat === 'Cat-A' && cases.gros?.cat === 'Cat-C'
       && cases.petit?.langs === '|Français|' && cases.gros?.langs === '|Deutsch|',
       JSON.stringify(Object.entries(cases).map(([k, v]) => [k, v.cat, v.langs])));
    /* ET ELLES ENTRENT AU CACHE, ce que la carte seule ne dit pas. Un login
       que l'index ne retrouve pas rend UPTIME_UNKNOWN et n'écrit RIEN : le
       cache resterait vide, et avec lui tout ce qui s'y adosse ensuite — le
       survol, le tri, la frise. C'est donc la portée réelle de la panne, et
       non le seul aspect des cartes.

       Vérifié par MUTATION : en retirant le `toLowerCase()` de l'indexation,
       cette assertion tombe avec les deux précédentes, tandis que les cinq du
       dessus restent vertes. La couverture ajoutée est donc bien nouvelle. */
    const compteurs = await p2.evaluate(() => window.tse.panneau.rapport().compteurs);
    ok('…et les deux entrent au cache, sous le login que tout le reste emploie',
       compteurs.cache === 2, JSON.stringify(compteurs));
    await p2.close();
  }
});

// ═════════ 14. Carte posée avant Twitch ═════════
scenario('14. Palier 3 — une chaîne apparaît avant que Twitch la pose', async () => {
  const page = await fresh();
  const h = () => new Date(Date.now() - 60 * 60_000).toISOString();
  // 1er chargement : « tardif » est suivie mais HORS LIGNE. Twitch la rend,
  // l'extension la masque — et la mémorise au roster.
  await page.evaluate((iso) => {
    window.__fx = {
      alpha:  { id:'1', createdAt:iso, viewers:1000, game:'G', tags:[] },
      tardif: null,
    };
    window.__addCard('alpha',  'G', '1 k');
    window.__addCard('tardif', 'G', 'Déconnecté', false);
  }, h());
  await wait(page, 1500);
  ok('la chaîne hors ligne est au roster',
     (await page.evaluate(() => window.tse.roster().map(e => e[0]))).includes('tardif'));

  // Twitch retire sa carte hors ligne, puis la chaîne passe en direct —
  // sans que Twitch ne repose quoi que ce soit (son retard mesuré : 2-4 min).
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/tardif"]'))?.remove();
    window.__fx.tardif = { id:'9', name:'TardifTV', createdAt:new Date(Date.now()-120_000).toISOString(),
                           viewers:4200, game:'Rocket League', tags:['Français'] };
  });
  await wait(page, 2500);

  const made = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === 'tardif');
    if (!c) return null;
    return {
      synthetic: c.dataset.tseSynthetic === 'true',
      href:      c.querySelector('a[href]')?.getAttribute('href'),
      name:      c.querySelector('p[data-a-target="side-nav-title"]')?.textContent,
      cat:       c.querySelector('p[title]')?.textContent,
      avatar:    c.querySelector('img')?.getAttribute('src'),
      viewers:   c.querySelector('.tse-viewers')?.textContent,
      uptime:    c.querySelector('.tse-uptime')?.textContent,
      fresh:     c.classList.contains('tse-fresh'),
      visible:   getComputedStyle(c).display !== 'none',
      inSection: !!c.closest('[aria-label="Chaînes suivies"]'),
      leftovers: c.querySelectorAll('.tse-collab-badge, [data-tse-extra-row]').length
    };
  });
  ok('une carte a été fabriquée', made !== null, 'aucune carte');
  ok('marquée comme fabriquée', made?.synthetic === true);
  ok('lien vers la bonne chaîne', made?.href === '/tardif', made?.href);
  ok('pseudo affiché depuis l\'API', made?.name === 'TardifTV', made?.name);
  ok('catégorie depuis l\'API', made?.cat === 'Rocket League', made?.cat);
  ok('avatar depuis l\'API', made?.avatar === 'https://cdn/api-tardif.png', made?.avatar);
  ok('compteur de viewers rendu', nz(made?.viewers) === '4,2 k', made?.viewers);
  ok('durée de stream rendue', made?.uptime === '2m', made?.uptime);
  ok('mise en avant « stream frais »', made?.fresh === true);
  ok('visible et dans la section suivie', made?.visible && made?.inSection);
  ok('clone débarrassé des restes de la carte source', made?.leftovers === 0, String(made?.leftovers));
  const hygiene = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseSynthetic === 'true');
    const ids = [...c.querySelectorAll('[id]')].map(n => n.id);
    const labels = [...c.querySelectorAll('[aria-label]')].map(n => n.getAttribute('aria-label'));
    const dupIds = ids.filter(i => document.querySelectorAll('[id="' + i + '"]').length > 1);
    const srTexts = [...c.querySelectorAll('.sr-only')].map(n => n.textContent);
    return { dupIds, labels, srTexts, text: c.textContent };
  });
  ok('aucun id dupliqué dans le document', hygiene.dupIds.length === 0, JSON.stringify(hygiene.dupIds));
  ok('aucun libellé ARIA de la chaîne source', hygiene.labels.length === 0, JSON.stringify(hygiene.labels));
  /* CETTE ASSERTION EXIGEAIT L'ABSENCE DE TOUT TEXTE, et c'était la mauvaise
     formulation d'une bonne idée. Le danger n'est pas qu'une carte fabriquée
     parle aux lecteurs d'écran — c'est qu'elle leur dise le compteur de la
     chaîne SOURCE. Le supprimer écartait le danger en supprimant aussi
     l'information : un audit différentiel a montré qu'une carte du classement
     n'annonçait alors RIEN, là où une carte native annonce son compteur.

     La phrase de Twitch est déjà dans la bonne langue ; seul le nombre était
     faux. On l'exige donc JUSTE, ce qui est plus fort que de l'exiger absent :
     « 4,2 k » est le compteur de tardif, « 1 k » celui d'alpha, la source. */
  ok('le texte lecteur d\'écran porte le compteur de CETTE carte',
     hygiene.srTexts.length > 0
     && hygiene.srTexts.every(t => nz(t).includes(nz(made.viewers))),
     JSON.stringify(hygiene.srTexts));
  ok('…et jamais celui de la chaîne source',
     hygiene.srTexts.every(t => !/\b1\s*k\b/i.test(nz(t))),
     JSON.stringify(hygiene.srTexts));
  ok('le pseudo de la source n\'apparaît nulle part', !/alpha/i.test(hygiene.text), hygiene.text);
  ok('la carte source est intacte', await page.evaluate(() => {
    const a = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseLogin === 'alpha');
    return a.querySelector('p[data-a-target="side-nav-title"]').textContent === 'alpha'
        && a.dataset.tseSynthetic !== 'true';
  }));

  // 2) Twitch rattrape son retard et pose SA carte → la nôtre doit partir.
  await page.evaluate(() => { window.__addCard('tardif', 'Rocket League', '4 k'); });
  await wait(page, 1500);
  const dedup = await page.evaluate(() => {
    const l = [...document.querySelectorAll('.side-nav-card')].filter(x => x.dataset.tseLogin === 'tardif');
    return { n: l.length, synthetic: l.filter(x => x.dataset.tseSynthetic === 'true').length };
  });
  ok('une seule carte après rattrapage de Twitch', dedup.n === 1, JSON.stringify(dedup));
  ok('c\'est celle de Twitch qui reste', dedup.synthetic === 0, JSON.stringify(dedup));
  await page.close();
});

// ═════════ 15. Retraits et gardes ═════════
scenario('15. Palier 3 — retraits, garde du voile, carte périmée', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      alpha:  { id:'1', createdAt:iso, viewers:1000, game:'G', tags:[] },
      tardif: { id:'9', createdAt:new Date(Date.now()-120_000).toISOString(), viewers:4200, game:'G', tags:[] },
    };
    window.__addCard('alpha',  'G', '1 k');
    window.__addCard('tardif', 'G', 'Déconnecté', false);
  });
  await wait(page, 1200);
  // Twitch retire sa carte : la nôtre prend le relais.
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/tardif"]'))?.remove();
  });
  await wait(page, 1800);
  ok('carte fabriquée présente', await page.evaluate(() =>
      !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]')));

  // La chaîne coupe → la carte fabriquée doit disparaître, pas rester masquée.
  await page.evaluate(() => { window.__fx.tardif = null; });
  await wait(page, 2500);
  ok('carte retirée quand la chaîne coupe', await page.evaluate(() =>
      !document.querySelector('.side-nav-card[data-tse-synthetic="true"]')));

  // Twitch garde une carte « Déconnecté » périmée alors que la chaîne reprend :
  // elle est masquée par le CSS, donc elle ne couvre rien — on doit reprendre
  // la main, sinon la chaîne n'apparaîtrait nulle part.
  await page.evaluate(() => {
    window.__addCard('tardif', 'G', 'Déconnecté', false);
    window.__fx.tardif = { id:'9', createdAt:new Date(Date.now()-60_000).toISOString(), viewers:777, game:'G', tags:[] };
  });
  await wait(page, 2500);
  const rescue = await page.evaluate(() => {
    const l = [...document.querySelectorAll('.side-nav-card')].filter(x => x.dataset.tseLogin === 'tardif');
    return {
      synthetic: l.filter(x => x.dataset.tseSynthetic === 'true').length,
      visibles:  l.filter(x => getComputedStyle(x).display !== 'none').length
    };
  });
  ok('une carte « Déconnecté » périmée ne bloque pas la fabrication', rescue.synthetic === 1, JSON.stringify(rescue));
  ok('exactement une carte visible pour cette chaîne', rescue.visibles === 1, JSON.stringify(rescue));
  await page.close();
});

// ═════════ 16. Non-régression des compteurs internes ═════════
scenario('16. Palier 3 — les cartes fabriquées ne faussent rien', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { alpha: { id:'1', createdAt:iso, viewers:1000, game:'G', tags:[] } };
    window.__addCard('alpha', 'G', '1 k');
    for (let i = 0; i < 4; i++) {
      const l = 'ghost' + i;
      window.__fx[l] = { id:'g'+i, createdAt:iso, viewers:500 + i, game:'G', tags:[] };
      window.__addCard(l, 'G', 'Déconnecté', false);
    }
    // Compte les clics sur « Afficher plus » : une carte fabriquée ne doit
    // pas simuler une croissance de la sidebar et en déclencher.
    window.__moreClicks = 0;
    document.querySelector('[data-a-target="side-nav-show-more-button"]')
      .addEventListener('click', () => window.__moreClicks++);
  });
  await wait(page, 1500);
  /* LE DÉPLIAGE AU RAPPORT (4.25.0.5, revu en 4.25.0.6) : quatre cartes hors
     ligne sont rendues d'emblée, donc toutes les directes le sont — pas un
     clic, et le rapport le dit, avec les quatre hors-ligne. */
  const depliage = await page.evaluate(() => ({ ...window.tse.panneau.rapport().page.depliage, vus: window.__moreClicks }));
  ok('le rapport dit le dépliage : pas un clic quand les hors-ligne sont déjà rendues, et les quatre cartes hors ligne',
     depliage.clics === 0 && depliage.vus === 0 && depliage.arret === 'directs tous rendus' && depliage.horsLigne === 4,
     JSON.stringify(depliage));
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .filter(c => /\/ghost/.test(c.querySelector('a[href]')?.getAttribute('href') || ''))
      .forEach(c => c.remove());
  });
  await wait(page, 2500);
  const n = await page.evaluate(() => document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]').length);
  ok('4 cartes fabriquées', n === 4, String(n));
  const before = await page.evaluate(() => window.__moreClicks);
  await wait(page, 2000);
  const after = await page.evaluate(() => window.__moreClicks);
  ok('aucun clic « Afficher plus » parasite', after === before, `${before} → ${after}`);
  ok('le voile de chargement s\'est bien levé', await page.evaluate(() =>
      !document.body.classList.contains('tse-loading')));
  const diag = await page.evaluate(() => window.tse.diagnose().filter(p => p.status === 'broken').length);
  ok('le diagnostic ne signale aucune casse', diag === 0, String(diag));
  await page.close();
});

// ═════════ 19. Cadence réelle de sondage ═════════
scenario('19. Cadence — la période réelle doit coller au TTL', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = { ancre: { id:'0', createdAt:iso, viewers:1000, game:'G', tags:[] } };
    window.__addCard('ancre', 'G', '1 k');
    // Horodate chaque requête TseChannels pour mesurer l'intervalle réel.
    window.__stamps = [];
    const real = window.fetch;
    window.fetch = async (u, o) => {
      const body = JSON.parse(o.body);
      if (body[0]?.operationName === 'TseChannels') window.__stamps.push(Date.now());
      return real(u, o);
    };
  });
  await wait(page, 4000);
  const st = await page.evaluate(() => window.__stamps);
  const deltas = st.slice(1).map((t, i) => t - st[i]).filter(d => d > 20);
  const avg = deltas.reduce((a, c) => a + c, 0) / (deltas.length || 1);
  const TTL = 600;   // valeur du harnais (cf. build.mjs)
  ok('plusieurs cycles observés', deltas.length >= 3, `${deltas.length} intervalles`);
  // Un réveil aligné sur le TTL donnerait 2,00× ; on exige nettement mieux.
  // C'est ce qui garantit que « toutes les 30 s » est vrai, pas « toutes les 60 s ».
  ok('période ≤ 1,4 × LIVE_TTL', avg <= TTL * 1.4, `${Math.round(avg)} ms pour un TTL de ${TTL} ms (${(avg/TTL).toFixed(2)}×)`);
  console.log(`     → période mesurée : ${Math.round(avg)} ms (${(avg/TTL).toFixed(2)} × LIVE_TTL)`);
  await page.close();
});

// ═════════ 20. Extinction de masse — la sidebar ne doit pas se vider ═════════
scenario('20. Garde-fou — une API qui ment ne vide pas la sidebar', async () => {
  const page = await fresh();
  const warns = [];
  page.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); });
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {};
    for (let i = 0; i < 20; i++) {
      const l = 'ch' + i;
      window.__fx[l] = { id:'i'+i, createdAt:iso, viewers:1000+i, game:'G', tags:[] };
      window.__addCard(l, 'G', String(1000+i));
    }
  });
  await wait(page, 1500);
  const visibles = () => page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].filter(c => getComputedStyle(c).display !== 'none').length);
  ok('20 chaînes visibles au départ', await visibles() === 20, String(await visibles()));

  // L'API se dégrade : elle annonce TOUT LE MONDE hors ligne, sans erreur.
  await page.evaluate(() => { for (const k of Object.keys(window.__fx)) window.__fx[k] = null; });
  await wait(page, 2500);
  const pendant = await visibles();
  ok('la sidebar reste peuplée pendant l\'anomalie', pendant === 20, `${pendant} visibles`);
  ok('un avertissement est émis en console', warns.some(w => /suspecte|suspicious/i.test(w)),
     JSON.stringify(warns.slice(0, 1)));

  // L'anomalie persiste : au-delà de la tolérance, on finit par y croire.
  await wait(page, 6000);
  const apres = await visibles();
  ok('une extinction RÉELLE finit par être acceptée', apres === 0, `${apres} visibles`);
  await page.close();
});

// ═════════ 21. Pas de faux positif du garde-fou ═════════
scenario('21. Garde-fou — une extinction isolée passe normalement', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {};
    for (let i = 0; i < 20; i++) {
      const l = 'ch' + i;
      window.__fx[l] = { id:'i'+i, createdAt:iso, viewers:1000+i, game:'G', tags:[] };
      window.__addCard(l, 'G', String(1000+i));
    }
  });
  await wait(page, 1500);
  // Une seule chaîne coupe : comportement normal attendu, pas de blocage.
  await page.evaluate(() => { window.__fx.ch7 = null; });
  await wait(page, 3000);
  const st = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.side-nav-card')];
    return { visibles: all.filter(c => getComputedStyle(c).display !== 'none').length,
             ch7: all.find(c => c.dataset.tseLogin === 'ch7')?.dataset.tseGqlOffline === 'true' };
  });
  ok('la chaîne qui coupe est bien masquée', st.ch7 === true);
  ok('les 19 autres restent visibles', st.visibles === 19, String(st.visibles));
  await page.close();
});

// ═════════ 22. Garde-fou dès le premier cycle (cache encore vide) ═════════
scenario('22. Garde-fou — protège aussi au démarrage, cache vide', async () => {
  const page = await fresh();
  const warns = [];
  page.on('console', m => { if (m.type() === 'warning') warns.push(m.text()); });
  // L'API ment DÈS LA PREMIÈRE réponse : le cache n'a rien pour servir de
  // référence, seul ce que Twitch affiche fait foi.
  await page.evaluate(() => {
    window.__fx = {};
    for (let i = 0; i < 20; i++) {
      window.__fx['ch' + i] = null;                    // API : tout le monde hors ligne
      window.__addCard('ch' + i, 'G', String(1000 + i)); // Twitch : tout le monde en direct
    }
  });
  await wait(page, 2500);
  const visibles = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card')].filter(c => getComputedStyle(c).display !== 'none').length);
  ok('la sidebar n\'est pas vidée dès le premier cycle', visibles === 20, `${visibles} visibles`);
  ok('l\'anomalie est signalée', warns.some(w => /suspecte|suspicious/i.test(w)), JSON.stringify(warns.slice(0, 1)));
  await page.close();
});

// ═════════ 23. Modèle de clonage neutre ═════════
scenario('23. Clonage — une carte décorée sert de modèle, nettoyée', async () => {
  /* ── CE SCÉNARIO DISAIT L'INVERSE, ET C'ÉTAIT UN DÉFAUT ──────────────────
     Il exigeait qu'AUCUNE carte ne soit fabriquée tant que le seul modèle
     disponible portait une décoration. L'intention était juste — ne pas
     transposer un badge « +3 » sur une chaîne qui ne collabore avec personne —
     mais la conclusion était trop stricte, et un utilisateur l'a payée : une
     seule chaîne suivie en direct, portant une pastille de collaboration, et
     « Top Chaînes » entièrement vide sur un classement de deux mille chaînes.

     ON NE REFUSE PLUS LA CARTE, ON LA NETTOIE. Ce que le scénario protège
     vraiment — aucune décoration héritée — n'a pas bougé d'une ligne : ce sont
     les deux assertions qui suivent, et elles sont plus fortes qu'avant
     puisqu'elles portent désormais sur une carte réellement fabriquée depuis
     un modèle décoré. Seule la PREMIÈRE est retournée. */
  const page = await fresh();
  await page.evaluate(() => {
    const iso = new Date(Date.now() - 60 * 60_000).toISOString();
    window.__fx = {
      decore: { id:'1', createdAt:iso, viewers:1000, game:'G', tags:[] },
      dormant: null,
    };
    // SEULE carte live disponible, et elle porte un badge de collaboration.
    const d = window.__addCard('decore', 'G', '1 k');
    const sp = document.createElement('span');
    sp.textContent = '+3';
    d.querySelector('[data-a-target="side-nav-card-metadata"]').appendChild(sp);
    /* ET SON PSEUDO N'A PAS LE CROCHET DE TWITCH. C'est le second signalement,
       sur la même chaîne : la disposition « En live avec » ne porte pas
       data-a-target="side-nav-title". Le repli de modèle ne servait alors à
       rien — le clonage renonçait juste après, et « Top Chaînes » restait vide
       avec « modele: repli » écrit dans le rapport. */
    d.querySelector('p[data-a-target="side-nav-title"]').removeAttribute('data-a-target');
    window.__addCard('dormant', 'G', 'Déconnecté', false);
  });
  await wait(page, 1500);
  await page.evaluate(() => {
    [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/dormant"]'))?.remove();
    window.__fx.dormant = { id:'9', createdAt:new Date(Date.now()-60_000).toISOString(), viewers:500, game:'G', tags:[] };
  });
  await wait(page, 2500);
  const n1 = await page.evaluate(() =>
    [...document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]')]
      .map(c => ({ login: c.dataset.tseLogin,
                   collab: !!c.querySelector('.tse-collab-badge'),
                   plus: /\+\s*3/.test(c.textContent || '') })));
  ok('une carte décorée sert de modèle de second choix, et la fabrication a lieu',
     n1.length === 1 && n1[0].login === 'dormant', JSON.stringify(n1));
  ok('…et le clone n\'hérite ni du badge ni du « +3 » de son modèle',
     n1.length === 1 && n1[0].collab === false && n1[0].plus === false,
     JSON.stringify(n1));

  // Une carte neutre apparaît : elle reprend la main comme modèle préféré.
  await page.evaluate(() => {
    window.__fx.neutre = { id:'2', createdAt:new Date(Date.now()-3600_000).toISOString(), viewers:900, game:'G', tags:[] };
    window.__addCard('neutre', 'G', '900');
  });
  await wait(page, 2500);
  const built = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.side-nav-card')].find(x => x.dataset.tseSynthetic === 'true');
    return c ? { login: c.dataset.tseLogin,
                 collab: !!c.querySelector('.tse-collab-badge'),
                 plus: /\+\s*3/.test(c.textContent || '') } : null;
  });
  ok('la fabrication reprend dès qu\'un modèle neutre existe', built?.login === 'dormant', JSON.stringify(built));
  ok('aucun badge de collaboration hérité', built?.collab === false, JSON.stringify(built));
  ok('aucun « +3 » hérité', built?.plus === false, JSON.stringify(built));
  await page.close();
});

// ═════════════ 25. Aucune requête ne dépend d'un hash ═════════════
scenario('25. Aucun hash — le module sidebar n\'a plus de persisted query', async () => {
  const page = await fresh();
  await page.evaluate(() => {
    const h = new Date(Date.now() - 30 * 60_000).toISOString();
    window.__fx = {
      mastu:  { id:'63936838',  createdAt:h, viewers:10616, game:'Just Chatting', tags:[] },
      hctuan: { id:'175560856', createdAt:h, viewers:1166,  game:'Just Chatting', tags:[] },
    };
    const guests = [
      { id:'63936838',  login:'mastu',  viewers:10616, combined:11736 },
      { id:'175560856', login:'hctuan', viewers:1166,  combined:11821 },
    ];
    window.__gs = {
      '63936838':  { hostId:'63936838', hostLogin:'mastu', guests },
      '175560856': { hostId:'63936838', hostLogin:'mastu', guests },
    };
    window.__addCard('mastu',  'Just Chatting', '11 k');
    window.__addCard('hctuan', 'Just Chatting', '11 k');
  });
  await wait(page, 3000);
  // L'invariant central : plus AUCUNE opération de la sidebar ne s'identifie
  // par un hash. Rien que Twitch puisse périmer unilatéralement. (Le module
  // anti-pub est hors de portée ici : il ne tourne qu'en iframe.)
  const calls = await page.evaluate(() => window.__calls.map(c => ({ op: c.op, form: c.form })));
  ok('au moins une requête a été émise', calls.length > 0);
  ok('aucune requête ne porte de hash', calls.every(c => c.form === 'inline'), JSON.stringify(calls));
  const gs = calls.filter(c => c.op === 'TseGuestStar' || c.op === 'GuestStarBatchCollaborationQuery');
  ok('Guest Star est interrogé', gs.length > 0, JSON.stringify(calls));
  ok('sous le nom inline, jamais persisté',
     gs.every(c => c.op === 'TseGuestStar'), JSON.stringify(gs));
  // Et le service rendu est intact.
  const s = await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')].map(c => ({
    login: c.dataset.tseLogin, key: c.dataset.tseCostreamKey,
    shown: c.querySelector('.tse-viewers')?.textContent ?? null
  })));
  const by = Object.fromEntries(s.map(c => [c.login, c]));
  ok('les deux cartes sont regroupées', !!by.mastu.key && by.mastu.key === by.hctuan.key, JSON.stringify(s));
  ok('le regroupement passe bien par Guest Star', /^gs:/.test(by.mastu.key || ''), by.mastu.key);
  ok('le compteur combiné est servi', nz(by.hctuan.shown) === '11,8 k', by.hctuan.shown);

  /* UNE CARTE MASQUÉE NE FAIT PAS GROUPE (4.25.0.10). Un groupe est ce qu'on
     relie à l'écran ; une carte que le filtre cache n'en est pas. hctuan
     change de catégorie, et le filtre ne garde que celle de mastu : mastu
     reste seul de sa session à l'écran — sans clé de groupe —, et la carte
     masquée ne garde aucune marque. La détection lit désormais la
     visibilité une fois par passe : c'est cette lecture qu'on éprouve.
     Mutant — toutes les cartes tenues pour montrées. */
  await page.evaluate(() => { window.__fx.hctuan.game = 'Fortnite'; });
  await attendre(page, () => document.querySelector('.side-nav-card[data-tse-login="hctuan"]')?.dataset.tseCategory === 'Fortnite', 10_000);
  await page.evaluate(() => {
    const cat = document.querySelector('.side-nav-card[data-tse-login="mastu"]').dataset.tseCategory;
    ((o) => { if (o) { o.selected = true; o.parentElement.dispatchEvent(new Event('change', { bubbles: true })); } })([...document.querySelectorAll('#tse-cat-dd .tse-dd-opt')].find((x) => x.dataset.value === cat));
  });
  await attendre(page, () => document.querySelector('.side-nav-card[data-tse-login="hctuan"]')?.style.display === 'none', 5000);
  await wait(page, 600);
  const masque = await page.evaluate(() => Object.fromEntries(['mastu', 'hctuan'].map((l) => {
    const c = document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
    return [l, { masquee: c.style.display === 'none', cle: c.dataset.tseCostreamKey ?? null,
                 marque: c.classList.contains('tse-costream') }];
  })));
  ok('…et sous un filtre qui cache hctuan, mastu ne fait plus groupe avec une carte invisible, qui ne garde aucune marque',
     masque.hctuan.masquee && !masque.mastu.masquee && masque.mastu.cle === null
     && masque.hctuan.cle === null && !masque.hctuan.marque,
     JSON.stringify(masque));
  await page.close();
});

// ═════════════ 37. Voile — un seul cycle au chargement ═════════════
scenario('37. Voile — la sidebar ne doit s\'initialiser qu\'une fois', async () => {
  // ── a) sidebar déjà présente : un seul cycle, nommé ────────────────────
  {
    const page = await fresh();
    await wait(page, 2000);
    const j = await page.evaluate(() => window.tse.cycles());
    const démarrages = j.filter(e => e.evt === 'cycle');
    ok('un seul cycle de voile au chargement', démarrages.length === 1,
       JSON.stringify(j));
    ok('et il s\'appelle « démarrage »', démarrages[0]?.detail === 'démarrage',
       JSON.stringify(démarrages));
    await page.close();
  }

  // ── b) sidebar montée APRÈS le démarrage, en mode réduit ───────────────
  {
    // Le cas qui casse : au démarrage de l'extension, #side-nav n'existe pas
    // encore, donc l'état « réduit » se lit comme « étendu » par défaut. Quand
    // la sidebar arrive RÉDUITE, la comparaison voit une bascule qui n'a
    // jamais eu lieu et déclenche voile + purge du cache + re-scan complet —
    // l'utilisateur voit la sidebar s'initialiser deux fois.
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.addInitScript(() => { window.__lateMount = true; window.__lateCollapsed = true; });
    await page.goto(URL_PAGE);
    await wait(page, 2000);
    const j = await page.evaluate(() => window.tse.cycles());
    const bascules = j.filter(e => e.detail === 'bascule réduit/étendu');
    ok('la sidebar est bien arrivée après le démarrage, et réduite',
       await page.evaluate(() => !!document.querySelector('.side-nav--collapsed #side-nav')));
    ok('aucune fausse bascule réduit/étendu n\'est déclenchée',
       bascules.length === 0, JSON.stringify(j));
    await page.close();
  }

  // ── c) une VRAIE bascule, elle, déclenche bien un cycle ────────────────
  {
    // La garde ne doit pas rendre la détection aveugle : après la ligne de
    // base, un changement réel doit toujours provoquer la ré-initialisation.
    const page = await fresh();
    await wait(page, 1800);
    const avant = await page.evaluate(() =>
      window.tse.cycles().filter(e => e.evt === 'cycle').length);
    await page.evaluate(() => {
      document.getElementById('root').classList.add('side-nav--collapsed');
      // L'observateur ne surveille PAS les attributs : poser une classe ne
      // déclenche rien par soi-même. Twitch, lui, RECONSTRUIT ses cartes en
      // basculant — c'est cette mutation-là qui porte la détection, et le
      // test doit la reproduire au lieu de compter sur un remous voisin.
      const d = document.createElement('div');
      document.getElementById('cards').appendChild(d);
      d.remove();
    });
    await wait(page, 600);
    const j = await page.evaluate(() => window.tse.cycles());
    ok('une bascule réelle relance bien un cycle',
       j.filter(e => e.evt === 'cycle').length === avant + 1, JSON.stringify(j));
    ok('et elle est nommée pour ce qu\'elle est',
       j.some(e => e.detail === 'bascule réduit/étendu'), JSON.stringify(j));
    await page.close();
  }

  // ── d) une remesure par image, pas par mutation (4.25.0.10) ────────────
  {
    /* Sous le voile, Twitch modifie la page des centaines de fois, souvent
       plusieurs dans la même image. Chaque lot de mutations faisait relire la
       boîte de la barre — une mise en page forcée chaque fois. Trente lots
       dans la même tâche, séparés par des microtâches comme le sont ceux de
       React : AUCUNE lecture pendant la tâche, UNE avant l'image suivante,
       et le voile y est à la place de la barre, même déplacée. Les lectures
       comptées sont celles du voile seul (sa pile nomme `reposition`) : un
       balayage qui mesurerait la barre au même moment ne compte pas. */
    const page = await fresh();
    await wait(page, 1800);
    await page.evaluate(() => {
      document.getElementById('root').classList.add('side-nav--collapsed');
      const d = document.createElement('div');
      document.getElementById('cards').appendChild(d);
      d.remove();
    });
    await attendre(page, () => document.body.classList.contains('tse-loading')
      && !!document.querySelector('.tse-loading-overlay:not([data-tse-fading])'), 3000);
    const r = await page.evaluate(async () => {
      const nav = document.getElementById('side-nav');
      let lectures = 0;
      nav.getBoundingClientRect = function () {
        if (/reposition/.test(new Error().stack || '')) lectures++;
        return Element.prototype.getBoundingClientRect.call(this);
      };
      const image = () => new Promise((ok) => requestAnimationFrame(ok));
      for (let i = 0; i < 30; i++) {
        document.body.appendChild(document.createElement('i'));
        await null;
      }
      const pendant = lectures;
      await image();
      const avantImage = lectures;
      nav.style.transform = 'translate(3px, 7px)';
      document.body.appendChild(document.createElement('i'));
      await image(); await image();
      const voile = document.querySelector('.tse-loading-overlay:not([data-tse-fading])')?.getBoundingClientRect();
      const barre = Element.prototype.getBoundingClientRect.call(nav);
      delete nav.getBoundingClientRect;
      nav.style.transform = '';
      const arrondi = (b) => b && [b.top, b.left, b.width, b.height].map((x) => Math.round(x * 10) / 10);
      return { voileActif: document.body.classList.contains('tse-loading'), pendant, avantImage,
               voile: arrondi(voile), barre: arrondi(barre) };
    });
    ok('d) sous le voile, trente lots de mutations dans une même tâche ne relisent pas la barre : une fois, avant l\'image suivante',
       r.voileActif && r.pendant === 0 && r.avantImage === 1, JSON.stringify(r));
    ok('…et à l\'image, le voile recouvre la barre, même déplacée',
       !!r.voile && JSON.stringify(r.voile) === JSON.stringify(r.barre), JSON.stringify(r));
    await page.close();
  }
});

// ═════════ 62. Le rendu ne construit plus de balisage ═════════
scenario('62. Rendu — une donnée de Twitch est du TEXTE, jamais du balisage', async () => {
  /* Ce scénario existe pour une raison précise. Jusqu'ici le rendu assemblait
     des chaînes HTML et comptait sur `escapeHtml` à chaque point d'insertion.
     C'était correct — on l'a relu site par site — mais la correction tenait à
     ce qu'aucun appel n'oublie l'échappement, et aucune relecture ne garantit
     ça pour l'avenir. Le rendu construit maintenant des NŒUDS : les valeurs
     venues de Twitch passent par textContent ou setAttribute, qui ne peuvent
     rien interpréter. `escapeHtml` a disparu du fichier faute d'appelant.

     Le banc ne couvrait ni le contenu de ces badges ni cette propriété : la
     refonte aurait pu perdre le <strong> des noms, ou pire, sans rien casser
     de visible. Trois choses sont donc vérifiées ici — la phrase traduite, le
     <strong> autour du nom, et qu'un nom hostile reste du texte. */
  const PIEGE = '<img src=x onerror="window.__injecte=1">Marmotte';

  const page = await freshTwitch('<!doctype html><html><body>lecteur</body></html>');
  await page.evaluate(() => { window.__injecte = 0; });

  // Carte « squad » : le badge « En live avec … » se déclenche sur un
  // mini-avatar dont l'alt porte le nom de l'invité (cf. getSquadInfo).
  await page.evaluate((piege) => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {
      corbeau: { id: 'c1', createdAt: h, viewers: 1000, game: 'G', tags: [] },
      // La CATÉGORIE vient de l'API et alimente la liste déroulante des
      // filtres : c'est l'autre chemin par lequel du texte de Twitch atteint
      // le DOM, et il passe par le code refondu des options.
      belette: { id: 'b1', createdAt: h, viewers: 900, game: piege, tags: [] },
    };
    window.__addCard('corbeau', 'G', '1 k');
    window.__addCard('belette', 'G', '900');
    const carte = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a')?.getAttribute('href') === '/corbeau');
    const mini = document.createElement('div');
    mini.className = 'primary-with-small-avatar__mini-avatar';
    const img = document.createElement('img');
    img.setAttribute('alt', piege);       // le nom de l'invité, piégé
    mini.appendChild(img);
    carte.querySelector('a').appendChild(mini);
  }, PIEGE);
  await wait(page, 2500);

  await hoverCard(page, 0);
  await attendre(page, () => !!document.querySelector('.tse-preview__badge--squad'), 5000);
  const squad = await page.evaluate(() => {
    const b = document.querySelector('.tse-preview__badge--squad');
    if (!b) return null;
    const fort = b.querySelector('strong');
    return {
      texte: b.textContent.trim(),
      nomEnGras: fort ? fort.textContent : null,
      // Le piège a-t-il produit un ÉLÉMENT ? C'est la question qui compte.
      imgInjectee: !!b.querySelector('img'),
      injecte: window.__injecte,
    };
  });

  /* La phrase traduite doit être intacte : le <strong> est sorti des tables de
     locale, mais pas un mot du libellé. Le harnais tourne en français. */
  ok('la phrase traduite a survécu à la sortie du HTML des locales',
     !!squad && squad.texte.startsWith('En live avec '), JSON.stringify(squad?.texte));

  ok('le nom de l\'invité est bien en gras, via la fente',
     !!squad && squad.nomEnGras === PIEGE, JSON.stringify(squad?.nomEnGras));

  /* LE point du scénario. Sous l'ancien rendu, oublier un escapeHtml ici
     insérait une <img> et exécutait son onerror. Avec textContent, le même
     nom est affiché caractère pour caractère et rien ne s'exécute. */
  ok('un nom hostile reste du texte : aucune balise, aucun code exécuté',
     !!squad && squad.imgInjectee === false && squad.injecte === 0,
     JSON.stringify({ img: squad?.imgInjectee, injecte: squad?.injecte }));
  await unhoverCard(page, 0);

  // L'autre chemin : la catégorie que Twitch renvoie, affichée dans la liste
  // déroulante des filtres (code des options, refondu lui aussi).
  const option = await page.evaluate((piege) => {
    const opts = [...document.querySelectorAll('.tse-dd--cat .tse-dd-opt')];
    const cible = opts.find(o => o.dataset.value === piege);
    if (!cible) return { trouvee: false, valeurs: opts.map(o => o.dataset.value) };
    return {
      trouvee: true,
      texte: cible.querySelector('.tse-dd-name')?.textContent ?? null,
      imgInjectee: !!cible.querySelector('img'),
      injecte: window.__injecte,
    };
  }, PIEGE);
  ok('une catégorie hostile s\'affiche en toutes lettres, sans rien exécuter',
     option.trouvee && option.texte === PIEGE
     && option.imgInjectee === false && option.injecte === 0,
     JSON.stringify(option));
  await page.close();
});

scenario('88. Les bornes de mémoire — celle qui manquait, celle qui ne couvrait qu\'un cas', async () => {
  /* DEUX OMISSIONS DE LA MÊME FAMILLE, trouvées par un audit et non par une
     panne. C'est exactement pourquoi ce scénario existe : rien ne les avait
     signalées, et rien n'empêchait la seconde de revenir.

     LE MÉMO DE CHAPITRES N'AVAIT AUCUN PLAFOND. Une entrée par diffusion
     survolée — jusqu'à trente segments chacune quand la source est les clips
     — et jamais rien qui l'efface : le TTL décide de REDEMANDER, pas
     d'oublier, et `preludeDe` lit ce registre sans le consulter, à dessein,
     le passé d'un direct ne se dément pas. Tous ses pairs sont bornés
     (LIVE_CACHE_MAX, META_CACHE_MAX, GS_CACHE_MAX, CATEGORY_TRAIL_MAX,
     CAT_LANGUE_MAX, CATEGORY_SWITCH_MAX). Il était le seul à ne pas l'être —
     et le seul dont l'occupation n'était pas au rapport. Les deux vont
     ensemble : une borne qu'on ne peut pas observer ne se vérifie pas.

     LA RÉINSERTION DES FRISES NE COUVRAIT QU'UN CAS SUR DEUX. Écrite pour la
     frise qu'on POURSUIT, elle laissait celle d'une chaîne qui REDÉMARRE une
     diffusion passer par un `set` sec sur une clé déjà présente — que `Map`
     ne déplace pas. Une chaîne suivie de longue date qui relance un direct
     gardait donc la position la plus ANCIENNE et serait sortie la première,
     à l'instant même où on venait de l'observer. */
  const page = await freshTwitch();
  const DEBUT = Date.now() - 240 * 60_000;          // live commencé il y a 4 h
  await page.evaluate((d) => {
    const iso = new Date(d).toISOString();
    window.__fx = {
      archive:  { id: 'st-arch', createdAt: iso, viewers: 3000, game: 'Hades II',     tags: [] },
      immobile: { id: 'st-imm',  createdAt: iso, viewers: 2000, game: 'Just Chatting', tags: [] },
      muette:   { id: 'st-mue',  createdAt: iso, viewers: 1000, game: 'Hades II',     tags: [] },
    };
    window.__addCard('archive',  'Hades II',      '3 k');
    window.__addCard('immobile', 'Just Chatting', '2 k');
    window.__addCard('muette',   'Hades II',      '1 k');
    /* TROIS ISSUES DIFFÉRENTES, et le mémo doit garder les trois. Mémoriser
       un ÉCHEC est tout son intérêt : sans cela, chaque survol relancerait la
       même requête pour la même réponse vide. */
    window.__vod = {
      archive: { createdAt: iso, chapitres: [{ pos: 0, jeu: 'Just Chatting' },
                                             { pos: 60 * 60_000, jeu: 'Hades II' }] },
      immobile: 'vide',        // archive bien là, mais aucun changement de jeu
      muette:   'sansvod',     // n'archive pas — et sans clip, la porte se ferme
    };
    window.__vodRecent = {}; window.__clips = {};
  }, DEBUT);
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length === 3);

  const chap = () => page.evaluate(() => window.tse.panneau.rapport().reseau.chapitres);
  const survoler = async (login) => {
    await hoverLogin(page, login);
    await attendre(page,
      () => !!document.querySelector('.tse-preview[data-tse-visible="true"]'), 6000);
    await page.evaluate((l) => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === l);
      c.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
    }, login);
    await attendre(page,
      () => !document.querySelector('.tse-preview[data-tse-visible="true"]'), 3000);
  };

  for (const l of ['archive', 'immobile', 'muette']) await survoler(l);
  await attendre(page, () => window.tse.panneau.rapport().reseau.chapitres.demandes >= 3, 12_000);
  const b1 = await chap();
  ok('trois diffusions survolées, trois entrées au mémo — les issues muettes comprises',
     b1.demandes === 3 && b1.resident === 3, JSON.stringify(b1));
  /* LA BORNE ET SON TÉMOIN. `resident` contre `max`, sur le modèle de
     `frise: { resident, max }` — c'était la seule structure du produit dont
     l'occupation n'apparaissait nulle part. */
  ok('…et le rapport DIT ce que le mémo occupe, et pour quelle borne',
     Number.isInteger(b1.resident) && Number.isInteger(b1.max)
     && b1.max > 0 && b1.resident <= b1.max, JSON.stringify(b1));

  /* LE MÉMO SERT, ET IL SERT LES DEUX FORMES. « archive » repasse par
     `preludeDe`, qui trouve des segments ; « muette » n'en a aucun et repasse
     par le TTL de `fetchChapitres`. Deux chemins distincts, une seule
     exigence : aucune requête de plus, aucune entrée de plus. */
  await survoler('archive');
  await survoler('muette');
  await wait(page, 800);
  const b2 = await chap();
  ok('re-survolées, elles ne coûtent plus rien : ni requête, ni entrée',
     b2.demandes === 3 && b2.resident === 3, JSON.stringify(b2));
  await page.close();

  /* ── CE QU'UN BANC RAISONNABLE NE PEUT PAS ÉPROUVER, ET QU'IL DIT ────────
     Faire tomber l'une ou l'autre de ces bornes demanderait trois cents
     diffusions survolées et cinq cent une chaînes en cache. Le scénario 82 a
     déjà tranché cette question pour le registre des frises, et sa conclusion
     vaut ici : on ne publie pas vert un scénario qui coûte une minute pour un
     renseignement qu'une lecture donne. Ce qui garde la porte est donc écrit
     à l'endroit où la faute se commet — dans la forme du code d'écriture,
     seule chose qu'une régression future toucherait forcément. */
  {
    const src = readFileSync(join(RACINE, 'content.js'), 'utf8');

    const max = /CHAPITRES_MAX:\s*(\d+)/.exec(src);
    ok('le mémo de chapitres a une borne, déclarée avec ses pairs',
       !!max && Number(max[1]) > 0, max ? max[0] : '(CHAPITRES_MAX absent de CFG)');

    /* `retenir` est le SEUL point d'écriture du mémo : la borne y tient donc
       à tout instant, et non seulement au réveil d'un minuteur. */
    const ret = /const retenir = [\s\S]*?\n    \};/.exec(src);
    const corps = ret ? ret[0] : '';
    ok('…tenue à l\'écriture, contre CFG.CHAPITRES_MAX',
       /while\s*\(chapitres\.size > CFG\.CHAPITRES_MAX\)/.test(corps)
       && /chapitres\.delete\(chapitres\.keys\(\)\.next\(\)\.value\)/.test(corps),
       corps ? '(borne absente de retenir)' : '(retenir introuvable)');
    /* Sans la réinsertion, la purge sortirait l'entrée apprise en PREMIER
       plutôt que la moins récemment apprise — la faute même que le registre
       des frises a payée. */
    ok('…et l\'entrée est réinsérée avant d\'être écrite, sinon la purge vise à l\'envers',
       corps.indexOf('chapitres.delete(streamId)') >= 0
       && corps.indexOf('chapitres.delete(streamId)') < corps.indexOf('chapitres.set(streamId'),
       corps ? '(réinsertion absente)' : '(retenir introuvable)');

    /* LA RÉINSERTION DES FRISES DOIT PRÉCÉDER L'AIGUILLAGE. Placée dans une
       seule branche, elle ne couvre que la frise qu'on poursuit ; placée
       avant, elle couvre aussi celle qui redémarre. Un `set` resté dans une
       branche ramènerait exactement le défaut corrigé. */
    /* LA TRANCHE COMMENCE À `let f`, ET CE N'EST PAS UN DÉTAIL. Plus haut dans
       la même fonction, le chemin hors-ligne porte son propre
       `frises.delete(login)` — celui qui retire la frise d'un stream fini.
       Chercher la première occurrence dans toute la fonction tombait donc sur
       CELUI-LÀ, et l'assertion restait verte même en remettant la réinsertion
       dans la branche. Elle passait sans rien prouver ; la mutation l'a dit. */
    const sc = /const suivreCategorie = [\s\S]*?const friseACombler/.exec(src);
    const entier = sc ? sc[0] : '';
    const bloc = entier.slice(entier.indexOf('let f = frises.get(login);'));
    const iDel = bloc.indexOf('frises.delete(login)');
    const iBranche = bloc.indexOf('if (!f || (f.streamId !== id && !memeDirect))');
    ok('le registre des frises réinsère AVANT l\'aiguillage, donc dans les deux cas',
       iDel >= 0 && iBranche >= 0 && iDel < iBranche,
       `delete@${iDel} branche@${iBranche}`);
    ok('…et il n\'écrit qu\'une fois, hors de toute branche',
       (bloc.match(/frises\.set\(login, f\)/g) || []).length === 1,
       `${(bloc.match(/frises\.set\(login, f\)/g) || []).length} écriture(s)`);
  }
});

scenario('92. La section suivie — une section vide fait taire toute l\'extension', async () => {
  /* ── LE DÉFAUT VIENT D'UN RAPPORT, ET IL ÉTAIT MUET ──────────────────────
     « De temps en temps l'ensemble de mes chaînes suivies a disparu. » Le
     rapport joint ne portait aucune erreur, aucun échec réseau, aucune pause :
     `appels 1676`, `echecs 0`, `erreurs (0)`. Il portait en revanche trois
     chiffres qui, ensemble, ne peuvent pas être vrais :

       cartes 9 · decorees 9 · roster 128 · cache 136 · fabriquees 0

     Cent vingt-huit chaînes connues, cent trente-six en cache, neuf cartes à
     l'écran — et AUCUNE carte fabriquée. Le module des cartes en avance existe
     précisément pour ce cas. Et les sondes disaient la contradiction en
     toutes lettres : « cardClass ok — 9 carte(s) » à côté de « cardLink na —
     aucune carte à sonder ». Neuf cartes existaient, et il n'y en avait
     aucune à sonder.

     LA CAUSE. Les sondes ne prélèvent que DANS la section suivie ; le module
     des cartes en avance y cherche son modèle de clonage. `followedSection()`
     rendait une section RÉELLE mais VIDE : tous ses appelants concluaient que
     la barre était vide, et se taisaient ensemble — sans erreur, sans
     compteur, sans rien qui dise pourquoi. Rendre `null` aurait au moins été
     honnête ; rendre une section vide fait croire à une sidebar déserte.

     DEUX CAUSES MÈNENT À CE MÊME SYMPTÔME, et ce scénario les monte toutes
     les deux, parce qu'aucune n'est écartable depuis un rapport : un autre
     nœud portant le même `aria-label` qui usurpe la section, et un remaniement
     de Twitch où l'en-tête et la liste cessent de partager une section. */

  /* ── (a) L'USURPATEUR ────────────────────────────────────────────────────
     Un nœud qui porte le libellé de la section, dans une section À LUI, posée
     AVANT la vraie. `querySelectorAll` rend les nœuds dans l'ordre du
     document : l'ancienne rédaction prenait donc le premier, c'est-à-dire le
     mauvais, et n'y trouvait aucune carte. */
  {
    const page = await fresh();
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = {
        alpha: { id:'1', createdAt:h, viewers:1000, game:'VALORANT', tags:[] },
        beta:  { id:'2', createdAt:h, viewers:2000, game:'VALORANT', tags:[] },
      };
      window.__addCard('alpha', 'VALORANT', '1 k');
      window.__addCard('beta',  'VALORANT', '2 k');
      /* L'imposteur : même libellé, sa propre section, aucune carte, et placé
         en tête de la barre. */
      const faux = document.createElement('div');
      faux.className = 'side-nav-section';
      const dedans = document.createElement('div');
      dedans.setAttribute('aria-label', 'Chaînes suivies');
      faux.appendChild(dedans);
      const nav = document.querySelector('#side-nav');
      nav.insertBefore(faux, nav.firstChild);
    });
    await wait(page, 1800);

    const vu = await page.evaluate(() => {
      const sec = window.tse.panneau.rapport();
      const sondes = Object.fromEntries(sec.sondes.map(s => [s.id, s.status]));
      return { voie: sec.sectionSuivie.voie, parCartes: sec.sectionSuivie.parCartes,
               cartes: sec.page.cartes, decorees: sec.page.decorees,
               cardClass: sondes.cardClass, cardLink: sondes.cardLink,
               liveStatus: sondes.liveStatus };
    });
    /* LA SECTION EST CELLE QUI PORTE LES CARTES, et le rapport le DIT : c'est
       « cartes » qu'on veut lire, pas « libelle ». Un rapport qui ne nomme pas
       la voie prise laisse à déduire ce qu'il pouvait écrire. */
    ok('un nœud qui usurpe le libellé ne fait plus passer la barre pour vide',
       vu.voie === 'cartes' && vu.parCartes >= 1,
       JSON.stringify(vu));
    /* LA CONTRADICTION DU RAPPORT REÇU, retournée en assertion : des cartes
       existent ET il y en a à sonder. C'est elle qui doit devenir impossible. */
    ok('…et les sondes cessent de dire « aucune carte à sonder » avec 2 cartes',
       vu.cardClass === 'ok' && vu.cardLink === 'ok' && vu.liveStatus === 'ok'
       && vu.cartes === 2 && vu.decorees === 2,
       JSON.stringify(vu));
    await page.close();
  }

  /* ── (b) LE REMANIEMENT ──────────────────────────────────────────────────
     L'en-tête reste dans sa section ; les cartes passent dans une section
     SŒUR. Plus aucun candidat désigné par le libellé ne porte de carte, et
     c'est le marqueur de Twitch — `data-test-selector="followed-channel"`,
     que les recommandations ne portent pas — qui tranche. */
  {
    const page = await fresh();
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = {
        alpha: { id:'1', createdAt:h, viewers:1000, game:'VALORANT', tags:[] },
        beta:  { id:'2', createdAt:h, viewers:2000, game:'VALORANT', tags:[] },
      };
      window.__addCard('alpha', 'VALORANT', '1 k');
      window.__addCard('beta',  'VALORANT', '2 k');
      /* On déplace le conteneur des cartes hors de la section qui porte le
         libellé, dans une section sœur sans libellé — exactement la forme
         qu'aurait un remaniement de Twitch. */
      const ancienne = document.querySelector('.side-nav-section[aria-label="Chaînes suivies"]');
      const soeur = document.createElement('div');
      soeur.className = 'side-nav-section';
      soeur.appendChild(document.getElementById('cards'));
      ancienne.after(soeur);
    });
    await wait(page, 1800);
    const vu = await page.evaluate(() => {
      const r = window.tse.panneau.rapport();
      const sondes = Object.fromEntries(r.sondes.map(s => [s.id, s.status]));
      return { voie: r.sectionSuivie.voie, decorees: r.page.decorees,
               cardLink: sondes.cardLink, liveStatus: sondes.liveStatus };
    });
    ok('un remaniement qui sépare l\'en-tête des cartes est rattrapé par le marqueur',
       vu.voie === 'marqueur' && vu.cardLink === 'ok' && vu.liveStatus === 'ok'
       && vu.decorees === 2,
       JSON.stringify(vu));
    await page.close();
  }

  /* ── (c) CE QUE LE SILENCE COÛTAIT VRAIMENT ──────────────────────────────
     Le symptôme que l'utilisateur décrit n'est pas « les sondes sont na » :
     c'est « mes chaînes ont disparu ». Elles disparaissent parce que le module
     des CARTES EN AVANCE cherche son modèle de clonage DANS la section suivie.
     Section vide, pas de modèle, `return` — et la chaîne que Twitch n'a pas
     encore posée n'apparaît nulle part. C'est `fabriquees 0` du rapport, avec
     un roster de 128.

     On monte donc le cas complet : une chaîne apprise, que Twitch retire de sa
     barre puis qui repasse en direct, sous un libellé usurpé. Sans la
     correction, elle reste invisible. */
  {
    const page = await fresh();
    await page.evaluate(() => {
      const h = new Date(Date.now() - 60 * 60_000).toISOString();
      window.__fx = {
        alpha:  { id:'1', createdAt:h, viewers:1000, game:'VALORANT', tags:[] },
        tardif: null,                       // suivie, hors ligne : elle entre au roster
      };
      window.__addCard('alpha',  'VALORANT', '1 k');
      window.__addCard('tardif', 'Discussions', '0', false);
      const faux = document.createElement('div');
      faux.className = 'side-nav-section';
      const dedans = document.createElement('div');
      dedans.setAttribute('aria-label', 'Chaînes suivies');
      faux.appendChild(dedans);
      const nav = document.querySelector('#side-nav');
      nav.insertBefore(faux, nav.firstChild);
    });
    await wait(page, 1500);
    ok('la chaîne hors ligne entre bien au roster malgré l\'usurpateur',
       (await page.evaluate(() => window.tse.roster().map(e => e[0]))).includes('tardif'));

    // Twitch retire sa carte, puis la chaîne repasse en direct sans qu'il
    // repose quoi que ce soit : c'est à nous de la fabriquer.
    await page.evaluate(() => {
      [...document.querySelectorAll('.side-nav-card')]
        .find(c => c.querySelector('a[href="/tardif"]'))?.remove();
      window.__fx.tardif = { id:'9', name:'TardifTV',
                             createdAt:new Date(Date.now() - 120_000).toISOString(),
                             viewers:4200, game:'Rocket League', tags:['Français'] };
    });
    await wait(page, 2500);
    const faite = await page.evaluate(() => {
      const c = [...document.querySelectorAll('.side-nav-card')]
        .find(x => x.dataset.tseLogin === 'tardif');
      return { existe: !!c, fabriquee: c?.dataset.tseSynthetic === 'true',
               nom: c?.querySelector('p[data-a-target="side-nav-title"]')?.textContent ?? null,
               visible: c ? getComputedStyle(c).display !== 'none' : false,
               compte: window.tse.panneau.rapport().page.fabriquees };
    });
    /* L'ASSERTION QUI PORTE LE SYMPTÔME. Sans la correction, `faite.existe`
       est faux et `compte` vaut zéro — c'est mot pour mot le rapport reçu. */
    ok('la chaîne que Twitch n\'affiche plus est fabriquée, malgré l\'usurpateur',
       faite.existe && faite.fabriquee && faite.visible
       && faite.nom === 'TardifTV' && faite.compte >= 1,
       JSON.stringify(faite));
    await page.close();
  }

  /* ── (d) LE CAS NORMAL NE CHANGE PAS ─────────────────────────────────────
     Une section suivie qui ne porte aucune carte est parfaitement ordinaire :
     personne n'est en ligne, ou l'utilisateur ne suit personne. On rendait une
     section, on continue d'en rendre une — changer cela ferait sortir quinze
     appelants sur `if (!section) return` pour un cas qui n'a rien d'anormal. */
  {
    const page = await fresh();
    await wait(page, 1200);
    const vu = await page.evaluate(() => {
      const r = window.tse.panneau.rapport();
      return { voie: r.sectionSuivie.voie, vides: r.sectionSuivie.vides,
               cartes: r.page.cartes };
    });
    ok('une barre réellement vide rend toujours sa section, et le rapport le nomme',
       vu.cartes === 0 && vu.voie === 'libelle-vide' && vu.vides >= 1,
       JSON.stringify(vu));
    await page.close();
  }
});

/* ═════════ LE MODÈLE QUI NE SE DÉCOUVRE MAUVAIS QU'AU CLONAGE ═══════════
   Un candidat peut passer toutes les gardes et ne se révéler inexploitable
   qu'une fois CLONÉ : `scrubClone` retire les décorations de Twitch, et si
   l'une d'elles enveloppe le pseudo, le clone perd sa ligne de nom. La passe
   abandonnait alors tout — « fabriquees 0 » sur un classement parfaitement
   connu — et le mauvais modèle s'était DÉJÀ installé dans la mémoire de la
   session, où il remplaçait celui qui marchait.

   DEUX CORRECTIONS, ET ELLES SE TIENNENT : le modèle ne se mémorise qu'après
   avoir produit une carte, et un clone raté rejoue la mémoire au lieu de
   condamner la passe. L'une sans l'autre ne sert à rien — la mémoire rejouée
   serait le mauvais modèle. */
scenario('108. Un clone raté ne condamne plus la passe', async () => {
  const page = await fresh();
  const h = new Date(Date.now() - 3600_000).toISOString();
  const lot = (pref) => {
    const cats = [];
    for (let i = 0; i < 3; i++) {
      const streams = [];
      for (let k = 0; k < 30; k++) {
        streams.push({ login: `${pref}${i}_${k}`, viewers: 5000 - k, tags: ['English'] });
      }
      cats.push({ name: 'c' + i, viewers: 400_000 - i, streams });
    }
    return cats;
  };
  await page.evaluate(({ iso, cats }) => {
    window.__fx = {
      propre: { id: 's1', createdAt: iso, viewers: 800, game: 'Just Chatting', tags: [] },
      piege:  { id: 's2', createdAt: iso, viewers: 900, game: 'Just Chatting', tags: [] },
    };
    /* LE PIÈGE EST LA PLUS REGARDÉE : c'est le tri qui décide de l'ordre des
       candidats, et il range par spectateurs. Sans cela, la carte propre
       passerait devant et le piège ne serait jamais choisi. */
    window.__addCard('piege', 'Discussions', '900');
    window.__addCard('propre', 'Discussions', '800');
    /* SON GROUPE NOM + CATÉGORIE VIT DANS UNE DÉCORATION QUE LE NETTOYAGE
       RETIRE. La carte VIVANTE, elle, a bien son pseudo : elle passe donc
       toutes les gardes, et ne se révèle mauvaise qu'une fois clonée — le
       nettoyage emporte l'étui, et avec lui les deux lignes. C'est le seul
       décor qui éprouve vraiment le rattrapage : envelopper la seule ligne du
       pseudo ne suffit pas, le repli prendrait celle de la catégorie. */
    const p = [...document.querySelectorAll('.side-nav-card')]
      .find(c => c.querySelector('a[href="/piege"]'));
    const groupe = p.querySelector('.side-nav-card__metadata');
    const etui = document.createElement('div');
    etui.className = 'iconContainer--secondary';
    groupe.replaceWith(etui);
    etui.appendChild(groupe);
    window.__cats = cats;
  }, { iso: h, cats: lot('g') });
  await attendre(page,
    () => document.querySelectorAll('[data-tse-viewers]').length === 2, 9000);
  await page.evaluate(() =>
    document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
  await attendre(page, () => window.tse.global.top(30).length > 0, 9000);
  await attendre(page,
    () => document.querySelectorAll('[data-tse-synthetic="true"]').length > 0, 9000);
  await wait(page, 900);
  const un = await page.evaluate(() => {
    const p = window.tse.panneau.rapport().page;
    return { modele: p.modele, sortie: p.sortie, essais: p.modeleEssais,
             fabriquees: document.querySelectorAll('[data-tse-synthetic="true"]').length };
  });
  ok('le classement s\'affiche malgré le modèle qui se défait au clonage',
     un.fabriquees >= 10 && un.sortie === 'ok', JSON.stringify(un));
  /* ET LE RAPPORT DIT QU'IL A FALLU S'Y REPRENDRE. Sans ce compteur, une passe
     qui essaie trois modèles avant d'en trouver un bon se lit exactement comme
     une passe qui réussit du premier coup — or ce n'est pas la même santé. */
  ok('…et le rapport dit qu\'un modèle s\'est défait avant celui qui a servi',
     un.essais === 1 && un.modele === 'neutre', JSON.stringify(un));

  /* LA CARTE PROPRE DISPARAÎT. Il ne reste que le piège — et la mémoire, qui
     ne doit PAS l'avoir enregistré. */
  await page.evaluate((cats) => {
    delete window.__fx.propre;
    [...document.querySelectorAll('.side-nav-card')]
      .filter(c => c.querySelector('a[href="/propre"]')).forEach(c => c.remove());
    window.__cats = cats;
    window.tse.rescan();
  }, lot('h'));
  await attendre(page,
    () => window.tse.global.top(30).some(r => r.login.startsWith('h')), 9000);
  await wait(page, 1500);
  const deux = await page.evaluate(() => {
    const p = window.tse.panneau.rapport().page;
    const faites = [...document.querySelectorAll('[data-tse-synthetic="true"]')];
    return { modele: p.modele, sortie: p.sortie, refus: p.modeleRefus,
             neufs: faites.filter(c => (c.dataset.tseLogin || '').startsWith('h')).length };
  });
  ok('…et la mémoire n\'a pas enregistré le modèle qui ne produit rien',
     deux.modele === 'memoire' && deux.sortie === 'ok', JSON.stringify(deux));
  ok('…si bien que le classement continue de suivre le palmarès',
     deux.neufs >= 10, JSON.stringify(deux));
  await page.close();
});

/* ═════════ LE CACHE AVANT/ARRIÈRE ════════════════════════════════════════
   LACUNE TROUVÉE PAR AUDIT, et le dépôt avait déjà payé la même ailleurs :
   bridge.js écoute « pagehide » et « pageshow » depuis qu'un rapport
   d'utilisateur a montré un port mort pour le reste de la vie de la page. Dans
   content.js, rien ne les écoutait.

   CE QUE ÇA DONNAIT : on quitte Twitch, on revient par le bouton Précédent. Le
   navigateur restaure la page telle qu'elle était, DOM gelé compris. Nos
   minuteurs étaient à l'arrêt, le cycle de re-fetch en pause, et Twitch n'a
   rien pu muter puisqu'il n'y avait plus d'yeux. La barre revenait avec les
   compteurs d'il y a une heure et des chaînes terminées présentées en direct.

   ET « visibilitychange » NE LE RATTRAPE PAS À COUP SÛR : une page restaurée
   depuis ce cache peut revenir sans que la visibilité ait changé de valeur.

   PLAYWRIGHT NE SAIT PAS DÉCLENCHER UNE VRAIE RESTAURATION, et c'est dit :
   l'événement est rejoué à la main. Ce qu'on éprouve est donc la RÉACTION à
   cet événement, pas le fait que le navigateur l'émette — ce dernier point est
   une propriété de la plateforme, pas du produit. */
scenario('126. Le cache avant/arrière — une page restaurée est une page périmée', async () => {

  const page = await fresh();
  await page.evaluate(() => {
    window.__fx = { alpha: { id: 'a', createdAt: new Date(Date.now() - 3600e3).toISOString(),
                             viewers: 900, game: 'G', tags: [] } };
    window.__addCard('alpha', 'G', '900');
  });
  await wait(page, 2500);

  const motifs = () => page.evaluate(() =>
    window.tse.panneau.rapport().journaux.cycles.map((x) => x.detail || x.evt));

  const avant = await motifs();
  const restaure = await page.evaluate(async () => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await new Promise((r) => setTimeout(r, 400));
    return window.tse.panneau.rapport().journaux.cycles.map((x) => x.detail || x.evt);
  });
  ok('une page restaurée depuis le cache pose le voile et repeuple',
     restaure.length > avant.length
     && restaure.some((m) => /cache avant/.test(m || '')),
     JSON.stringify(restaure));

  /* LE VOILE SE LÈVE. Un voile posé et jamais levé est pire que pas de voile :
     la barre reste masquée sur une page que l'utilisateur regarde. */
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 8000);
  ok('…et le voile se lève de lui-même une fois la barre stable',
     await page.evaluate(() => !document.body.classList.contains('tse-loading')));

  /* `persisted` DISTINGUE LES DEUX « pageshow ». Au chargement ordinaire il
     vaut false, et le démarrage a déjà tout fait : refaire tomber le voile
     là-dessus serait un clignotement à chaque ouverture de page.
     ÉPROUVÉ VOILE LEVÉ (4.25.0.10), et non plus 400 ms après la restauration :
     le cycle qu'elle ouvre écrit encore au journal jusqu'à sa levée — entre
     300 ms et 1,2 s au banc —, et sa levée tombait parfois dans la fenêtre
     comptée ici (11 entrées, puis 12, sur le code livré). Hors cycle, rien
     n'écrit à ce journal qu'un cycle qui s'ouvre : une entrée de plus, ou le
     voile revenu, est donc le « pageshow » ordinaire qui a déclenché. */
  const ordinaire = await page.evaluate(async () => {
    const n = window.tse.panneau.rapport().journaux.cycles.length;
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    await new Promise((r) => setTimeout(r, 400));
    return { n, apres: window.tse.panneau.rapport().journaux.cycles.length,
             voile: document.body.classList.contains('tse-loading') };
  });
  ok('…et un « pageshow » ordinaire ne déclenche rien',
     ordinaire.n === ordinaire.apres && !ordinaire.voile, JSON.stringify(ordinaire));
  await page.close();
});

/* ═════════ TOUT DOIT ÊTRE PRÊT QUAND LE VOILE DISPARAÎT ══════════════════
   RAPPORT DE TERRAIN : « je t'assure qu'au tout début il m'annonçait une
   vingtaine d'heures sur ce compte ; maintenant il met bien les coupures. Je
   veux que cette data concernant les coupures soit prise en compte DURANT le
   voile, tout doit être prêt lorsque le voile disparaît. »

   CE QUE LE JOURNAL DATAIT : « cycle 484 ms · levée 10720 ms ». Dix secondes
   de voile, pendant lesquelles douze sondes par trente secondes en laissaient
   partir quatre. Les autres cartes apprenaient leur origine APRÈS la levée,
   d'où un compteur qui passe de vingt heures à soixante-huit sous les yeux.

   CE QUE CE SCÉNARIO MESURE, ET RIEN D'AUTRE : ce que les cartes affichaient
   À L'INSTANT où le voile est tombé. Pas avant, pas après. L'observateur vit
   dans la page et ne se déclenche qu'après avoir VU le voile posé — sans cette
   condition il capturerait la première mutation venue, voile absent, et serait
   vert pour rien. */
/* LE VERROU, SES FENÊTRES ET LE VOILE, QUATRE FOIS PLUS LENTS QU'AU BANC. Le
   verrou y dure 300 ms pour cinq fenêtres de 50 : cent millisecondes de marge,
   que les minuteurs d'une machine chargée dépassent. Le 144, le 145 et le 146
   tombaient alors, le verrou rendu à son heure avec seize à trente-deux
   origines sur quarante. Les cinq durées grandissent ENSEMBLE : le rapport de
   six entre le verrou et la fenêtre, celui de la production, ne change pas ; et
   sans celles de la croisière, un voile plus long la laisserait apprendre seule
   ce que le 144 attend de la bourse du voile, et rattraper le refus du 145. */
const verrouLent = async () => {
  const { page, ratees } = await pageVariante([
    [/RECONNECT_PROBE_VEIL_WINDOW:\s*50\b/, 'RECONNECT_PROBE_VEIL_WINDOW: 200'],
    [/RECONNECT_PROBE_HOLD_MAX:\s*300\b/, 'RECONNECT_PROBE_HOLD_MAX: 1_200'],
    [/RECONNECT_PROBE_WINDOW:\s*2_000\b/, 'RECONNECT_PROBE_WINDOW: 8_000'],
    [/RECONNECT_PROBE_RETRY:\s*1_200\b/, 'RECONNECT_PROBE_RETRY: 4_800'],
    [/LOADING_TIMEOUT_MS:\s*1_200\b/, 'LOADING_TIMEOUT_MS: 4_800'],
  ]);
  if (ratees.length) throw new Error('durées introuvables : ' + ratees.join(' '));
  return page;
};
scenario('144. Le voile — les origines sont apprises avant qu\'il ne tombe', async () => {

  const page = await verrouLent();
  await page.evaluate(() => {
    const neuf  = new Date(Date.now() - 60_000).toISOString();
    const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
    /* Le même raccord qu'au scénario 102 : un trou de 1,2 s entre l'archive
       d'avant et le départ du tronçon courant. */
    const arch = () => [
      { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
      { createdAt: vieux,
        lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
        chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
    window.__fx = {}; window.__vodRecent = {};
    window.__cats = [{ name: 'Rust', viewers: 90_000, streams: [] }];
    /* QUARANTE CHAÎNES POUR TRENTE PLACES : il en faut plus que le budget
       ordinaire d'une fenêtre, sans quoi la cadence de croisière suffirait et
       le décor ne jouerait pas le cas. */
    for (let i = 0; i < 40; i++) {
      const l = 'rev' + i;
      window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                         viewers: 900 - i, game: 'Rust', tags: [] };
      window.__vodRecent[l] = arch();
      window.__cats[0].streams.push({ login: l, viewers: 900 - i });
    }
    window.__fx.modele = { id: 'i-modele', sid: 's-modele', createdAt: neuf,
                           viewers: 500, game: 'Rust', tags: [] };
    window.__addCard('modele', 'Rust', '500');
  });
  await attendre(page, () => document.querySelectorAll('[data-tse-viewers]').length >= 1, 12_000);
  await page.evaluate(() => {
    window.__aLaLevee = null;
    window.__voileVu = false;
    const mo = new MutationObserver(() => {
      if (document.body.classList.contains('tse-loading')) { window.__voileVu = true; return; }
      if (window.__voileVu && window.__aLaLevee === null) {
        window.__leveeInfo = window.tse.panneau.rapport().reseau.chapitres.reprise;
        window.__aLaLevee = [...document.querySelectorAll('.side-nav-card')]
          .filter((c) => /^rev\d+$/.test(c.dataset.tseLogin || ''))
          .map((c) => c.querySelector('.tse-uptime')?.textContent || '');
      }
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.querySelector('#tse-mode-row [data-tse-mode="global"]')?.click();
  });
  await attendre(page, () => window.__voileVu === true, 8000);
  await attendre(page, () => window.__aLaLevee !== null, 15_000);
  const vu = await page.evaluate(() => ({
    aLaLevee: window.__aLaLevee, voileVu: window.__voileVu,
    levee: window.__leveeInfo }));
  /* LA PRÉMISSE : sans voile observé, tout ce qui suit mesurerait une page
     ordinaire et serait vert sans rien dire. */
  ok('le voile a bien été posé, puis levé',
     vu.voileVu === true && Array.isArray(vu.aLaLevee) && vu.aLaLevee.length >= 20,
     JSON.stringify({ voileVu: vu.voileVu, n: (vu.aLaLevee || []).length }));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la bourse du voile ramenée à
     celle de la croisière — onze cartes sur trente portent « 5h00 » et
     dix-neuf « 1m », avec « enFile 19 » au moment même de la levée. */
  ok('…et aucune carte ne porte encore la durée de son tronçon à cet instant',
     (vu.aLaLevee || []).every((d) => /^5h/.test(d)),
     JSON.stringify({ levee: vu.levee, vues: (vu.aLaLevee || []).slice(0, 8) }));
  /* ET LE COMPTE LE DIT AUSSI : les origines ont été adoptées SOUS le voile,
     ce qui est la seule chose qui distingue « prêt à la levée » de « corrigé
     juste après ». Sans ce témoin, une levée tardive suffirait à passer. */
  ok('…parce qu\'elles ont été apprises sous le voile, et non corrigées après',
     vu.levee && vu.levee.sousVoile >= 20 && vu.levee.enFile === 0,
     JSON.stringify(vu.levee));
  await page.close();
});

/* ═════════ SOUS LE VOILE DU DÉMARRAGE (4.24.0.40) ═════════════════════════
   Le 145 et le 146 posent leurs cartes pendant le voile qui s'ouvre avec la
   page — 1,2 s au banc — et ce qu'ils mesurent n'a de sens que sous lui. Au
   banc complet de la 4.24.0.40, sous la charge, le 146 b) les a posées après
   sa levée : « sousVoile 0 » sur quarante adoptions, quarante sondes étalées
   sur six secondes, une pointe de douze — la croisière. Rejoué en posant les
   cartes après la levée : la même signature, à 5 ms près ; seules, huit
   passes par version les posaient de 200 à 460 ms après l'ouverture, sur la
   4.24.0.39 comme sur la 4.24.0.40. Le décor pose donc ses cartes dans la
   tâche même qui vérifie que le voile est là, et assez tôt — 700 ms au plus
   après l'ouverture — pour que les sondes, qui en prennent moins de 420
   seules, aient encore 500 ms devant elles. Sinon il rouvre la page ; à la troisième, il
   pose quand même, et la prémisse du scénario dira ce qui manque. */
async function sousLeVoileDuDemarrage(poser, ouvrir = fresh) {
  for (let essai = 1; ; essai++) {
    const page = await ouvrir();
    if (await page.evaluate(poser, essai >= 3)) return page;
    await page.close();
  }
}

/* ═════════ UN REFUS DE TWITCH NE DOIT PAS COÛTER UNE MINUTE ══════════════
   RAPPORT DE TERRAIN, EN DEUX PHRASES : « le changement arrive au bout d'une
   minute ou 2 », et le rapport qui l'accompagne porte « reseau 11 » sur
   trente-sept sondes — près d'un tiers refusé par Twitch — avec « sousVoile 1 »
   sur deux adoptions.

   LA MINUTE EST DANS UNE CONSTANTE : RECONNECT_PROBE_RETRY. Elle a sa raison
   d'être en croisière — réessayer tout de suite ajoute sa requête à celles qui
   viennent d'être refusées, et nourrit la cause. Sous le voile, ce
   raisonnement tombe : personne ne navigue, la dépense est bornée par le voile
   lui-même, et une origine apprise une minute plus tard est exactement ce que
   l'utilisateur voit se corriger sous ses yeux.

   ET UN REFUS N'ÉTAIT NULLE PART. La sonde n'était plus en vol, et la chaîne
   n'était pas en file : le verrou de voile ne la comptait donc pas. En la
   remettant en file, on répare les deux choses d'un coup — le vidage la
   reprend, et le voile sait qu'il l'attend.

   LE DÉCOR REFUSE LES TROIS PREMIÈRES SONDES, ce qui est le « reseau 11 » du
   terrain en miniature : une réponse 200 porteuse d'erreurs GraphQL, la forme
   exacte que Twitch rend. */
scenario('145. Un refus de Twitch ne coûte pas une minute sous le voile', async () => {

  const page = await sousLeVoileDuDemarrage((force) => {
    if (!force && !(document.body.classList.contains('tse-loading') && performance.now() <= 700)) return false;
    const neuf  = new Date(Date.now() - 60_000).toISOString();
    const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
    window.__fx = {}; window.__vodRecent = {};
    for (let i = 0; i < 8; i++) {
      const l = 'rev' + i;
      window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                         viewers: 900 - i, game: 'Rust', tags: [] };
      window.__vodRecent[l] = [
        { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
        { createdAt: vieux,
          lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
          chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
      window.__addCard(l, 'Rust', String(900 - i));
    }
    window.__refusSondes = 3;
    const vrai = window.fetch;
    window.fetch = async (url, opt) => {
      const body = JSON.parse(opt.body);
      if (body.some((o) => o.operationName === 'TseVodRecent') && window.__refusSondes > 0) {
        window.__refusSondes--;
        return { ok: true, json: async () => [{ errors: [{ message: 'service error' }] }] };
      }
      return vrai(url, opt);
    };
    return true;
  }, verrouLent);
  await attendre(page, () => {
    const cs = [...document.querySelectorAll('.side-nav-card')]
      .filter((c) => /^rev\d+$/.test(c.dataset.tseLogin || ''));
    return cs.length >= 8
      && cs.every((c) => /^5h/.test(c.querySelector('.tse-uptime')?.textContent || ''));
  }, 20_000);
  const vu = await page.evaluate(() => {
    const b = window.tse.panneau.rapport().reseau.chapitres.reprise;
    return { reseau: b.reseau, adoptees: b.adoptees, sousVoile: b.sousVoile };
  });
  /* LA PRÉMISSE : le décor a bien joué des refus. Sans eux, tout ce qui suit
     mesurerait un chemin nominal et serait vert pour rien. */
  ok('le décor a bien essuyé des refus de Twitch',
     vu.reseau >= 3 && vu.adoptees >= 8, JSON.stringify(vu));
  /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la minute de report appliquée
     aussi sous le voile — « sousVoile 5 » sur huit adoptions : les trois
     chaînes refusées apprennent leur origine APRÈS la levée, ce qui est
     exactement « le changement arrive au bout d'une minute ou 2 ». */
  ok('…et toutes les origines sont apprises sous le voile malgré eux',
     vu.sousVoile === vu.adoptees, JSON.stringify(vu));
  await page.close();
});

/* ═════════ LE VOILE, SA BORNE ET SA CADENCE ══════════════════════════════
   RAPPORT DE TERRAIN, TROIS LIGNES DU JOURNAL DU VOILE :
       64876 ms  cycle  entrée dans Top Chaînes
       79904 ms  levée  DÉLAI MAXIMAL          ← quinze secondes tout rond
      121567 ms  cycle  changement de langue
      136593 ms  levée  DÉLAI MAXIMAL          ← quinze secondes tout rond
   Deux cycles sur trois levés par le plafond dur, et les quarante-quatre
   refus de Twitch du même rapport tombent exactement dans ces deux fenêtres.

   UNE SEULE CAUSE POUR LES DEUX. `majVerrouVoile` rendait la main à
   l'échéance ET remettait son échéance à zéro ; l'appel suivant, voyant du
   travail encore en cours, s'en accordait une NEUVE. La borne annoncée « et
   pas une seconde de plus » était une fenêtre glissante, reconduite tant
   qu'une sonde restait à faire. Et ces quinze secondes coûtent DEUX FOIS,
   parce que tout ce qui se règle sur `enCycle()` reste en régime de voile
   pendant ce temps — dont le report d'un refus, à 400 ms.

   POURQUOI LE BANC NE L'A PAS VU : sa borne valait cinq secondes pour un
   voile qui meurt à 1,2 s. Le plafond dur tombait toujours le premier, donc
   la borne n'était la contrainte de RIEN et ne pouvait pas manquer. Elle vaut
   maintenant 300 ms ici — un quart du plafond — et c'est ce rapport-là qui
   rend l'écart lisible.

   ON MESURE LA DURÉE DU VERROU, et non le motif de la levée : le motif
   dépend du plafond dur, donc d'une seconde constante, là que la durée se
   compare directement au nombre que le code annonce. Mutant — la borne
   reposée — verrou tenu 1029 ms pour 300 annoncées. */
scenario('146. Le voile — la borne du verrou, et la cadence des sondes', async () => {

  /* ── a) LA BORNE SE CONSOMME UNE FOIS, MÊME SI LE TRAVAIL NE FINIT PAS ──
     Twitch refuse TOUT : il reste donc en permanence des chaînes à sonder, ce
     qui est exactement la condition qui reconduisait la borne. */
  {
    const page = await sousLeVoileDuDemarrage((force) => {
      if (!force && !(document.body.classList.contains('tse-loading') && performance.now() <= 700)) return false;
      const neuf  = new Date(Date.now() - 60_000).toISOString();
      const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
      window.__fx = {}; window.__vodRecent = {};
      for (let i = 0; i < 30; i++) {
        const l = 'rev' + i;
        window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                           viewers: 900 - i, game: 'Rust', tags: [] };
        window.__vodRecent[l] = [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
        window.__addCard(l, 'Rust', String(900 - i));
      }
      window.__refus = 0;
      const vrai = window.fetch;
      window.fetch = async (url, opt) => {
        const body = JSON.parse(opt.body);
        if (body.some((o) => o.operationName === 'TseVodRecent')) {
          window.__refus++;
          return { ok: true, json: async () => [{ errors: [{ message: 'service error' }] }] };
        }
        return vrai(url, opt);
      };
      /* LE VERROU SE CONSTATE, IL NE SE DÉDUIT PAS de l'instant où le voile se
         lève : celui-ci dépend aussi de la stabilité de la sidebar et du
         plafond dur, donc mesurerait trois choses à la fois. On échantillonne
         `verrous()`, qui dit ce qui est POSÉ, et on garde l'étendue du verrou
         « origines » à l'intérieur d'un cycle. */
      window.__spans = [];
      let debut = null, dernier = null, enCycle = false;
      setInterval(() => {
        const voile = document.body.classList.contains('tse-loading');
        if (voile) enCycle = true;
        if ((window.tse?.verrous?.() || []).includes('origines')) {
          if (debut === null) debut = performance.now();
          dernier = performance.now();
        }
        if (!voile && enCycle) {
          if (debut !== null) window.__spans.push(Math.round(dernier - debut));
          debut = null; dernier = null; enCycle = false;
        }
      }, 10);
      return true;
    }, verrouLent);
    await attendre(page, () => (window.__spans || []).length >= 1, 12_000);
    const vu = await page.evaluate(() => {
      const r = window.tse.panneau.rapport().reseau;
      return { spans: window.__spans, refus: window.__refus,
               rapporte: r.refus, echecs: r.echecs,
               enFile: r.chapitres.reprise.enFile };
    });
    /* LA PRÉMISSE, EN DEUX MOITIÉS. Sans refus, le travail finirait et la
       borne n'aurait rien à borner ; sans verrou posé, l'étendue mesurée
       serait zéro et l'assertion qui suit passerait sans rien voir. */
    ok('le décor tient le travail ouvert, et le verrou a bien été posé',
       vu.refus >= 3 && (vu.spans || []).length >= 1 && vu.spans[0] > 0,
       JSON.stringify(vu));
    /* L'ASSERTION QUI PORTE LE RAPPORT. La borne vaut 1,2 s ici ; on
       laisse le double, ce qui couvre le réveil de secours (+50 ms) et le pas
       d'échantillonnage sans approcher le mutant, qui tient jusqu'au plafond du
       voile, à 4,8 s. */
    ok('…et il n\'a pas tenu plus que la borne qu\'il s\'annonce',
       vu.spans[0] <= 2_400, JSON.stringify(vu));
    /* ET LE RAPPORT LE DIT. Le dernier rapport de terrain portait « echecs 0 »
       au-dessus de quarante-quatre refus consignés deux sections plus bas :
       qui le lisait concluait que le transport allait bien. Un refus se compte
       désormais, à part de l'échec de transport — les deux n'appellent pas la
       même conclusion, et c'est pour ça qu'ils font deux nombres. */
    ok('…et le rapport nomme ces refus au lieu d\'annoncer un réseau parfait',
       vu.rapporte >= 3 && vu.echecs === 0, JSON.stringify(vu));
    await page.close();
  }

  /* ── b) LA BOURSE SE DÉPENSE À UNE CADENCE, PAS EN UNE MILLISECONDE ─────
     Quarante chaînes pour une bourse de quarante : la couverture attendue est
     TOTALE, et c'est ce qui rend l'assertion de cadence honnête — elle ne
     peut pas être obtenue en sondant moins. */
  {
    const page = await sousLeVoileDuDemarrage((force) => {
      if (!force && !(document.body.classList.contains('tse-loading') && performance.now() <= 700)) return false;
      const neuf  = new Date(Date.now() - 60_000).toISOString();
      const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
      window.__fx = {}; window.__vodRecent = {};
      for (let i = 0; i < 40; i++) {
        const l = 'rev' + i;
        window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                           viewers: 900 - i, game: 'Rust', tags: [] };
        window.__vodRecent[l] = [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
        window.__addCard(l, 'Rust', String(900 - i));
      }
      window.__sondes = [];
      const vrai = window.fetch;
      window.fetch = async (url, opt) => {
        if (JSON.parse(opt.body).some((o) => o.operationName === 'TseVodRecent')) {
          window.__sondes.push(performance.now());
        }
        return vrai(url, opt);
      };
      return true;
    }, verrouLent);
    await attendre(page, () =>
      window.tse.panneau.rapport().reseau.chapitres.reprise.adoptees >= 40, 8000);
    const vu = await page.evaluate(() => {
      const s = window.__sondes;
      /* LA POINTE SE MESURE SUR LA FENÊTRE QUE LA CADENCE BORNE — 200 ms ici —
         et pas sur une seconde ronde : une fenêtre choisie au hasard ne
         dirait rien du nombre que le code tient. */
      let pointe = 0;
      for (let i = 0; i < s.length; i++) {
        let n = 0;
        for (let j = i; j < s.length && s[j] - s[i] < 200; j++) n++;
        if (n > pointe) pointe = n;
      }
      const b = window.tse.panneau.rapport().reseau.chapitres.reprise;
      return { n: s.length, pointe,
               etendueMs: s.length ? Math.round(s[s.length - 1] - s[0]) : 0,
               sousVoile: b.sousVoile, adoptees: b.adoptees };
    });
    /* LA PRÉMISSE : la couverture est entière et sous le voile. Une cadence
       basse obtenue en sondant moins ne vaudrait rien. */
    ok('les quarante origines sont apprises, et sous le voile',
       vu.adoptees >= 40 && vu.sousVoile >= 40, JSON.stringify(vu));
    /* L'ASSERTION QUI PORTE LE RAPPORT. Mutant — la bourse rendue d'un bloc,
       comme avant — « pointe 40, etendueMs 1 » : quarante requêtes simultanées
       sur un point d'entrée anonyme, la forme même qu'un limiteur punit, et
       les 40,7 % de refus que le terrain a mesurés. */
    ok('…sans que plus de huit sondes ne partent dans la même fenêtre',
       vu.pointe <= 8 && vu.etendueMs >= 600, JSON.stringify(vu));
    await page.close();
  }
});

/* ═════════ CE QUE LE BANC NE SAIT PAS TENIR, ET QUI SE DIT ══════════════
   LA 4.15.9 FAIT ATTENDRE AU VOILE les chaînes dont il ne sait RIEN encore —
   pas seulement les sondes déjà parties. La correction est MESURÉE : sur un
   décor où la réponse de chaîne traîne 1,2 s, le voile se levait à 250 ms, il
   se lève à 1245 ms.

   ELLE N'A PAS SON ASSERTION, ET C'EST ÉCRIT PLUTÔT QUE TU. Trois formes ont
   été essayées, aucune ne tient :

     — lire les durées à la levée : l'observateur de mutation se déclenche
       entre la réponse et l'écriture sur la carte, donc il lit un DOM en
       retard de quelques millisecondes sur lui-même ;
     — exiger un témoin du voile posé : il faut l'amorcer sur l'état courant,
       le voile du démarrage étant antérieur au script du scénario ;
     — comparer la date de levée à un seuil : le seuil dépend de l'instant où
       le premier lot part, qui n'est pas maîtrisé.

   CE QUI RESTE COUVERT : le scénario 144 tient l'autre moitié — sous le voile,
   les origines SONT apprises et les durées lues à la levée. Ce qui n'est pas
   couvert est l'attente des chaînes encore inconnues, vérifiée à la main.
   Écrire ce trou ici vaut mieux qu'une assertion qui passerait au vert sans
   rien mesurer : c'est ce qu'ont fait les trois tentatives ci-dessus. */

/* ═════════ AU REPOS, UN BALAYAGE N'EN RELANCE PAS UN AUTRE ═══════════════
   TROUVÉ PAR L'AUDIT, EN MESURANT PLUTÔT QU'EN LISANT. Sur une page immobile,
   avec les constantes de production, la barre était balayée 3,9 fois par
   seconde — sans fin — pour un réveil prévu toutes les cinq secondes. La
   trace de la pile a nommé l'appelant du premier coup : `majVerrouVoile`,
   appelée par le balayage, programmait un balayage à chaque passage, qu'elle
   ait eu un verrou à lever ou non.

   LE RÉVEIL EST RAMENÉ À SA VALEUR DE PRODUCTION, et c'est tout l'intérêt : à
   cent millisecondes, celui du banc cache la boucle sous sa propre cadence. La
   durée de vie des réponses de chaîne aussi, sans quoi le rafraîchissement
   légitime de chaque carte relancerait des balayages que personne ne doit
   compter ici. */
scenario('156. Au repos, un balayage n\'en relance pas un autre', async () => {
  /* TROIS CONSTANTES RAMENÉES À LA PRODUCTION, et la troisième a été apprise
     en échouant : sous l'origine de Twitch, le relevé des abonnements tourne,
     et le banc le relance toutes les quatre secondes. Ses résultats balaient
     légitimement — sept passes en quatre secondes, tracées une à une, aucune
     venue d'un balayage. En production, c'est une fois toutes les six heures. */
  const { page, ratees } = await pageVariante([
    [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   5_000'],
    [/LIVE_TTL:\s*600\b/, 'LIVE_TTL:       30_000'],
    [/SUBS_PAGE_TTL:\s*4_000\b/, 'SUBS_PAGE_TTL: 6 * 60 * 60_000'],
  ]);
  ok('la variante porte le réveil, la fraîcheur et le relevé de production',
     ratees.length === 0, JSON.stringify(ratees));
  await page.evaluate(() => {
    const h = new Date(Date.now() - 3600_000).toISOString();
    window.__fx = {};
    for (let i = 0; i < 12; i++) {
      window.__fx['r' + i] = { id: String(600_000 + i), createdAt: h,
                               viewers: 5000 - i * 100, game: 'G', tags: [] };
      window.__addCard('r' + i, 'G', String(5000 - i * 100));
    }
  });
  /* Le voile levé, les réponses arrivées, et le PREMIER relevé des abonnements
     terminé : ses trois onglets rendent vers quatre secondes et demie dans le
     harnais, chacun avec son balayage, légitimement. */
  await attendre(page, () => !document.body.classList.contains('tse-loading')
    && document.querySelectorAll('[data-tse-started-at]').length === 12
    && window.tse.panneau.rapport().relevesAbonnements?.horodatage > 0, 15_000);
  /* PUIS UNE ACCALMIE : une seconde et demie sans aucun balayage, dix secondes
     au plus pour l'obtenir. Le démarrage a droit à son activité ; une boucle,
     elle, n'en laisse jamais — l'attente expire alors, et la mesure qui suit
     la prend sur le fait. */
  await page.evaluate(async () => {
    const lire = () => window.tse.panneau.rapport().page.balayages.total;
    const t0 = Date.now();
    let dernier = lire(), depuis = Date.now();
    while (Date.now() - t0 < 10_000 && Date.now() - depuis < 1_500) {
      await new Promise((r) => setTimeout(r, 100));
      const n = lire();
      if (n !== dernier) { dernier = n; depuis = Date.now(); }
    }
  });
  const avant = await page.evaluate(() => window.tse.panneau.rapport().page.balayages);
  await wait(page, 4000);
  const apres = await page.evaluate(() => window.tse.panneau.rapport().page.balayages);
  const n = apres.total - avant.total;
  /* LA PRÉMISSE : le compteur existe, et il a compté le démarrage. */
  ok('le rapport compte les balayages', Number.isFinite(avant.total) && avant.total > 0
     && Number.isFinite(apres.derniereMinute), JSON.stringify({ avant, apres }));
  /* L'ASSERTION. Quatre secondes au repos, un réveil toutes les cinq : zéro ou
     un balayage, et une unité de marge. Mutant — le `scheduleScan()`
     inconditionnel d'avant — : une soixantaine, un toutes les cinquante
     millisecondes du délai de regroupement du banc. */
  ok('…et au repos, il n\'en passe pas plus que le réveil n\'en commande',
     n <= 2, `${n} balayage(s) en 4 s`);
  await page.close();
});

/* ═════════ UN VERDICT DE TWITCH SURVIT AU RECHARGEMENT ═══════════════════
   LE RAPPORT DE TERRAIN : 191 sondes, 7 origines trouvées, 64 refus. Les 184
   autres n'ont rien trouvé — le cas normal d'un direct sans coupure — et
   chacune était redemandée à chaque rechargement, sur le point d'entrée même
   que Twitch rationne.

   POUR UN IDENTIFIANT DE STREAM, LA RÉPONSE NE CHANGE JAMAIS : ce qui précède
   un direct est fixé quand il démarre. On garde donc chaque verdict, « rien »
   compris, quarante-huit heures. Ce qui se mesure : aucune requête pour ce qui
   est déjà tranché, les reprises rendues sans requête, et rien de ce que la
   mémoire ne doit pas croire — un verdict périmé, ou rangé sous une autre
   chaîne. */
scenario('159. Sondes — un verdict de Twitch survit au rechargement', async () => {
  /* Quatre directs coupés (rev*) et quatre sans archive (sol*). Chaque
     requête de sonde est notée par chaîne. */
  const poser = (page) => page.evaluate(() => {
    const neuf  = new Date(Date.now() - 60_000).toISOString();
    const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
    window.__fx = {}; window.__vodRecent = {};
    window.__sondesParties = [];
    const vrai = window.fetch;
    window.fetch = async (url, opt) => {
      for (const o of JSON.parse(opt.body)) {
        if (o.operationName === 'TseVodRecent') window.__sondesParties.push(o.variables.login);
      }
      return vrai(url, opt);
    };
    for (let i = 0; i < 4; i++) {
      for (const l of ['rev' + i, 'sol' + i]) {
        window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                           viewers: 900 - i, game: 'Rust', tags: [] };
        window.__vodRecent[l] = l.startsWith('sol') ? [] : [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
        window.__addCard(l, 'Rust', String(900 - i));
      }
    }
  });
  // Les quatre directs coupés comptent-ils depuis leur origine ?
  const origines = (page) => page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
    .filter((c) => /^rev\d$/.test(c.dataset.tseLogin || ''))
    .map((c) => `${c.dataset.tseLogin}:${/^5h/.test(c.querySelector('.tse-uptime')?.textContent || '') ? 'origine' : 'tronçon'}`)
    .sort());
  const TOUTES = ['rev0:origine', 'rev1:origine', 'rev2:origine', 'rev3:origine'];

  const page = await fresh();
  await poser(page);
  await attendre(page, () => (window.tse.panneau.rapport().reseau.chapitres.reprise.servies || 0) >= 8
    && [...document.querySelectorAll('.side-nav-card')].filter((c) => /^rev\d$/.test(c.dataset.tseLogin || ''))
      .every((c) => /^5h/.test(c.querySelector('.tse-uptime')?.textContent || '')), 15_000);
  const disque = await page.evaluate(() => JSON.parse(localStorage.getItem('tse:sondes') || '{}'));
  const avec = Object.values(disque).filter((v) => Array.isArray(v[2])).length;
  const sans = Object.values(disque).filter((v) => v[2] === 0).length;
  // LA PRÉMISSE : huit sondes servies, huit verdicts, dont quatre reprises.
  ok('chaque verdict est gardé : quatre reprises, quatre « rien »',
     avec === 4 && sans === 4 && JSON.stringify(await origines(page)) === JSON.stringify(TOUTES),
     JSON.stringify({ avec, sans, origines: await origines(page) }));

  /* ── DEUX VERDICTS QUE LA MÉMOIRE NE DOIT PAS CROIRE ─────────────────────
     Celui de rev0 a quarante-neuf heures ; celui de rev1 est rangé sous une
     autre chaîne. Tous deux disent « rien » : les croire laisserait ces deux
     directs compter leur tronçon. */
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('tse:sondes'));
    d['s-rev0'] = [Date.now() - 49 * 3600_000, 'rev0', 0, []];
    d['s-rev1'] = [Date.now(), 'autre', 0, []];
    localStorage.setItem('tse:sondes', JSON.stringify(d));
  });
  await page.reload();
  await poser(page);
  await attendre(page, () => [...document.querySelectorAll('.side-nav-card')]
    .filter((c) => /^rev\d$/.test(c.dataset.tseLogin || ''))
    .every((c) => /^5h/.test(c.querySelector('.tse-uptime')?.textContent || '')), 15_000);
  await wait(page, 800);
  const apres = await page.evaluate(() => {
    const r = window.tse.panneau.rapport().reseau.chapitres.reprise;
    return { parties: [...window.__sondesParties].sort(), memorisees: r.memorisees,
             memoireAdoptees: r.memoireAdoptees, adoptees: r.adoptees };
  });
  /* L'ASSERTION QUI PORTE LE GAIN. Mutants — rien relu du disque ; les
     « rien » non gardés — : huit requêtes, ou quatre de plus pour les sol*. */
  ok('au rechargement, seules les deux sondes douteuses repartent',
     apres.parties.join() === 'rev0,rev1' && apres.memorisees === 6,
     JSON.stringify(apres));
  /* Mutants — la reprise mémorisée non rejouée ; le verdict périmé ou rangé
     sous une autre chaîne cru — : un direct coupé compte son tronçon. */
  ok('…et chaque direct coupé compte depuis son origine, deux par la mémoire',
     JSON.stringify(await origines(page)) === JSON.stringify(TOUTES)
     && apres.memoireAdoptees === 2 && apres.adoptees === 2,
     JSON.stringify({ origines: await origines(page), ...apres }));
  /* ET tse.reset() L'EMPORTE, comme le reste de ce qui est gardé. */
  await page.evaluate(() => window.tse.reset());
  ok('tse.reset() efface les verdicts gardés',
     (await page.evaluate(() => localStorage.getItem('tse:sondes'))) === null);
  await page.close();
});

/* ═════════ LA CADENCE DES SONDES SUIT CE QUE TWITCH RÉPOND ════════════════
   LE RAPPORT DE TERRAIN : 64 refus sur 191 sondes, à cadence pleine. La 4.15.6
   avait déjà mesuré la pente — 23 % de refus à 0,25 sonde/s, 33 % à 0,48 — et
   s'obstiner nourrit le refus. La cadence se règle donc sur les réponses, par
   échantillon de dix : plus de 25 % de refus la divise par deux, 10 % au plus
   la remonte, entre les deux on garde — jamais au-delà de douze par fenêtre.

   DEUX RÉGIMES, DEPUIS LA 4.21.0 : le voile et la croisière comptent chacun
   leurs sondes et leurs refus, et chacun règle SA cadence sur SES réponses.

   CINQ TEMPS, ET CHACUN SON MUTANT : tout refusé, la croisière ralentit et
   tient sa cadence ; un nouveau voile tient la sienne ; Twitch répond, la
   croisière remonte ; un refus sur trois la ralentit ; un sur cinq — le fond
   que les rapports ont mesuré — ne la fait ni monter ni descendre. */
scenario('160. Sondes — la cadence suit les refus de Twitch, par régime, et remonte', async () => {
  /* UN VOILE ASSEZ LONG, DES FENÊTRES ASSEZ LARGES (4.33.0.30). Aux durées du
     banc, le voile se lève à 1,2 s : sur une machine lente, c'était avant les
     dix réponses qui font baisser sa cadence, et il n'y avait plus rien à
     mesurer. Et ses fenêtres de cinquante millisecondes se confondaient : deux
     salves de deux, séparées comme l'extension le doit, passaient pour une de
     quatre. Six secondes et deux cents millisecondes, ici. */
  const { page, ratees } = await pageVariante([
    [/LOADING_TIMEOUT_MS:\s*1_200/, 'LOADING_TIMEOUT_MS: 6_000'],
    [/RECONNECT_PROBE_VEIL_WINDOW:\s*50\b/, 'RECONNECT_PROBE_VEIL_WINDOW: 200'],
    [/RECONNECT_PROBE_HOLD_MAX:\s*300\b/, 'RECONNECT_PROBE_HOLD_MAX: 3_000']]);
  await page.evaluate(() => {
    const neuf  = new Date(Date.now() - 60_000).toISOString();
    const vieux = new Date(Date.now() - 5 * 3600_000).toISOString();
    window.__fx = {}; window.__vodRecent = {};
    window.__refusTout = true;
    window.__motif = 0;       // 0 : pas de motif ; k : une sonde de croisière sur k refusée
    window.__nCroisiere = 0;
    window.__envois = [];     // { t, voile } de chaque sonde partie
    const vrai = window.fetch;
    window.fetch = async (url, opt) => {
      if (JSON.parse(opt.body).some((o) => o.operationName === 'TseVodRecent')) {
        const voile = document.body.classList.contains('tse-loading');
        window.__envois.push({ t: performance.now(), voile });
        if (window.__refusTout) {
          return { ok: true, json: async () => [{ errors: [{ message: 'service error' }] }] };
        }
        /* LE MOTIF, SANS ALÉA ET DANS L'ORDRE. Chaque réponse part après le
           même délai, refus ou non : elles reviennent dans l'ordre où elles
           sont parties, et dix réponses consécutives portent exactement le
           nombre de refus que le motif dit. Une réponse servie sans archive
           est un « rien » ordinaire. */
        if (window.__motif && !voile) {
          window.__nCroisiere += 1;
          const refus = window.__nCroisiere % window.__motif === 0;
          await new Promise((ok) => setTimeout(ok, 20));
          return { ok: true, json: async () => (refus
            ? [{ errors: [{ message: 'service error' }] }]
            : [{ data: { user: { videos: { edges: [] } } } }]) };
        }
      }
      return vrai(url, opt);
    };
    // Des directs jeunes et coupés : des sondes à faire, et de quoi les refuser.
    window.__poserDirects = (prefixe, n, carte) => {
      for (let i = 0; i < n; i++) {
        const l = prefixe + i;
        window.__fx[l] = { id: 'i-' + l, sid: 's-' + l, createdAt: neuf,
                           viewers: 900 - i, game: 'Rust', tags: [] };
        window.__vodRecent[l] = [
          { createdAt: neuf, lengthSeconds: 60, chapitres: [] },
          { createdAt: vieux,
            lengthSeconds: Math.round((Date.parse(neuf) - 1_200 - Date.parse(vieux)) / 1000),
            chapitres: [{ pos: 0, jeu: 'Just Chatting' }] }];
        if (carte) window.__addCard(l, 'Rust', String(900 - i));
      }
    };
    window.__poserDirects('rev', 30, true);
  });
  const reprise = () => page.evaluate(() => window.tse.panneau.rapport().reseau.chapitres.reprise);
  /* La plus grande rafale dans une fenêtre de `largeur` ms. Les fenêtres
     mesurées plus bas sont plus courtes que celles de l'extension : elle compte
     une sonde quand elle la décide, en millisecondes entières, et nous quand sa
     requête part. Deux salves à deux cents millisecondes peuvent donc paraître
     un peu plus proches — jamais d'un quart de fenêtre. */
  const pointe = (ts, largeur) => {
    let max = 0;
    for (let i = 0; i < ts.length; i++) {
      let n = 0;
      for (let j = i; j < ts.length && ts[j] - ts[i] < largeur; j++) n++;
      max = Math.max(max, n);
    }
    return max;
  };

  // ── a) Twitch refuse tout : la croisière ralentit, et tient sa cadence ──
  await attendre(page, () => window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.ralenties >= 1
    && !document.body.classList.contains('tse-loading'), 20_000);
  const ra0 = await reprise();
  const t0 = await page.evaluate(() => performance.now());
  await wait(page, 4_500);   // deux fenêtres de croisière au banc
  const croisiere = (await page.evaluate((t) => window.__envois.filter((e) => e.t >= t && !e.voile)
    .map((e) => e.t), t0));
  const ra = await reprise();
  /* LA PRÉMISSE, EN DEUX MOITIÉS : les deux régimes ont essuyé des refus, et
     des sondes sont parties pendant la mesure — sans quoi une croisière muette
     passerait pour une croisière lente. Mutant — une seule comptabilité pour
     les deux régimes — : le voile n'a jamais rien reçu. */
  ok('les deux régimes comptent leurs refus, et la croisière a ralenti',
     !ratees.length && ra.voile.refus >= 1 && ra.croisiere.refus >= 1 && ra.croisiere.ralenties >= 1
     && ra0.croisiere.cadence < 12 && croisiere.length >= 2,
     JSON.stringify({ ratees, voile: ra.voile, croisiere: ra.croisiere, parties: croisiere.length }));
  /* Mutant — la croisière qui ignore sa cadence — : douze par fenêtre, comme
     avant, au plus fort des refus. La cadence ne peut que baisser pendant la
     mesure : celle du début borne tout ce qui suit. */
  ok('…et la croisière ne dépasse pas sa cadence réduite',
     pointe(croisiere, 1_950) <= ra0.croisiere.cadence,
     JSON.stringify({ pointe: pointe(croisiere, 1_950), cadence: ra0.croisiere.cadence }));

  // ── b) un NOUVEAU voile tient SA cadence, réduite par ses propres refus ──
  /* Un retour d'onglet après une absence ouvre un cycle de voile, et trente
     directs neufs attendent leur sonde. La bourse du voile se remplit, sa
     cadence non. Mutant — le voile qui ignore sa cadence — : huit d'un coup. */
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.__poserDirects('neuf', 30, true);
  });
  await wait(page, 1_800);   // plus que REVISIT_RELOAD_MS au banc
  const voileAvant = (await reprise()).voile.cadence;
  await page.evaluate(() => {
    window.__envois = [];
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await attendre(page, () => window.__envois.some((e) => e.voile), 8_000);
  await attendre(page, () => !document.body.classList.contains('tse-loading'), 12_000);
  const sousVoile = await page.evaluate(() => window.__envois.filter((e) => e.voile).map((e) => e.t));
  ok('un nouveau voile sonde à la cadence que ses refus lui ont laissée',
     voileAvant < 8 && sousVoile.length >= 2 && pointe(sousVoile, 150) <= voileAvant,
     JSON.stringify({ cadence: voileAvant, parties: sousVoile.length, pointe: pointe(sousVoile, 150) }));

  // ── c) Twitch répond de nouveau : la croisière remonte ───────────────────
  /* Mutant — la remontée retirée — : la cadence reste au plancher pour la
     vie de la page, et un refus passager coûte des heures. */
  const plancher = (await reprise()).croisiere.cadence;
  await page.evaluate(() => { window.__refusTout = false; });
  await attendre(page, () => window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.remontees >= 1, 25_000);
  const rc = await reprise();
  ok('quand Twitch répond de nouveau, la croisière remonte',
     rc.croisiere.remontees >= 1 && rc.croisiere.cadence > plancher,
     JSON.stringify({ plancher, croisiere: rc.croisiere }));

  /* Pour les derniers temps : quarante directs neufs à sonder en croisière,
     et le motif de refus qu'on leur applique (0 : aucun refus). `amorce` : ne
     prendre l'état de départ qu'après dix réponses sous le nouveau motif —
     l'échantillon qui chevauche l'ancien est alors jugé —, puis en compter
     vingt de plus, deux échantillons entiers. */
  const croisiereSondes = () => page.evaluate(() =>
    window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.sondes);
  const motif = async (k, prefixe, amorce) => {
    const depart = await croisiereSondes();
    let avant = (await reprise()).croisiere;
    await page.evaluate(([n, pre]) => {
      window.__motif = n;
      window.__nCroisiere = 0;
      window.__poserDirects(pre, 40, true);
    }, [k, prefixe]);
    if (amorce) {
      await attendre(page, (n) => window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.sondes >= n + 10,
                     60_000, depart);
      await wait(page, 100);
      avant = (await reprise()).croisiere;
    }
    await attendre(page, (n) => window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.sondes >= n + 20,
                   60_000, avant.sondes);
    await wait(page, 300);
    return { avant, apres: (await reprise()).croisiere };
  };

  // ── d) un refus sur trois : la croisière ralentit ────────────────────────
  /* Trois ou quatre refus sur dix, au-dessus de 25 %. Un échantillon qui
     chevauche le temps d'avant ne peut qu'en porter MOINS : l'état de départ
     se prend donc tout de suite. Mutant — un seuil trop lâche, qui ne
     ralentirait qu'au-delà de 40 % — : rien ne bouge. */
  const tiers = await motif(3, 'tiers', false);
  ok('un refus sur trois divise la cadence',
     tiers.avant.cadence > 2 && tiers.apres.sondes >= tiers.avant.sondes + 20
     && tiers.apres.ralenties > tiers.avant.ralenties,
     JSON.stringify(tiers));

  // ── e) un refus sur cinq, le fond mesuré : la croisière tient ─────────────
  /* D'abord remonter : au plancher, une cadence qu'on diviserait ne bougerait
     pas, et le seuil de la 4.20.0 passerait inaperçu. Twitch répond tout,
     jusqu'à six sondes par fenêtre au moins. */
  await page.evaluate(() => { window.__motif = 0; window.__poserDirects('clair', 40, true); });
  await attendre(page, () => window.tse.panneau.rapport().reseau.chapitres.reprise.croisiere.cadence >= 6, 60_000);
  /* Puis deux refus sur dix, exactement : au-dessus des 10 % de la 4.20.0,
     sous les 25 % d'aujourd'hui. Mutants — le seuil de la 4.20.0 — : la
     cadence est divisée pour un fond qu'elle ne peut pas faire baisser ; — la
     remontée sans marge — : elle remonte malgré deux refus sur dix. */
  const cinquieme = await motif(5, 'cinq', true);
  ok('un refus sur cinq, le fond que les rapports mesurent, ne la fait ni monter ni descendre',
     cinquieme.apres.sondes >= cinquieme.avant.sondes + 20
     && cinquieme.avant.cadence >= 6 && cinquieme.avant.cadence < 12
     && cinquieme.apres.ralenties === cinquieme.avant.ralenties
     && cinquieme.apres.remontees === cinquieme.avant.remontees,
     JSON.stringify(cinquieme));
  await page.close();
});

/* ═════════ LE LECTEUR PRINCIPAL N'EST JAMAIS À NOUS ═════════════════════
   SIGNALÉ SUR CAPTURE (4.24.0.2) : sur une page de chaîne, un lecteur noir,
   commandes visibles. L'environnement du banc ne joint pas Twitch : la cause
   n'a pas pu être lue sur la page. Ce qui a été lu, c'est le code, et deux
   masquages y sortaient de la barre :
     — la règle des Hype Trains, écrite pour TOUTE la page : un élément de la
       page de chaîne dont la classe contient « hype-train » disparaissait ;
     — la rangée des stories, cherchée depuis le PARENT de la barre avec un
       repère large (« stories » dans une classe) : un élément du contenu de
       la page pouvait être pris pour elle, et masqué.
   Le décor pose une page de chaîne à droite de la barre, avec ces deux
   pièges : un lecteur enveloppé d'une classe « hype-train », un anneau de
   stories, et un enrobage « stories » sans boîte autour d'une vidéo. La
   vraie rangée des stories est retirée d'abord : c'est quand elle manque que
   la recherche descend jusqu'au contenu. */
scenario('173. Le lecteur principal — ni caché par nos masquages, ni pris pour la rangée des stories', async () => {
  const page = await fresh();
  await page.evaluate(() => localStorage.setItem('tse:roue', 'vu'));
  await page.reload();
  await attendre(page, () => !!document.querySelector('[data-tse-stories="row"]')
    && !document.body.classList.contains('tse-loading'), 15_000);
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#side-nav { width: 240px; } .storiesLeftNavSection--csO9S { width: 240px; }';
    document.head.appendChild(st);
    // La vraie rangée s'en va : la recherche doit alors passer sur la page.
    const rangee = document.querySelector('[data-tse-stories="row"]');
    window.__rangee = rangee.cloneNode(true);
    window.__rangee.removeAttribute('data-tse-stories');
    window.__rangee.removeAttribute('data-tse-stories-masquee');
    rangee.remove();
    const contenu = document.createElement('main');
    contenu.id = 'chaine';
    contenu.style.cssText = 'position:absolute; left:260px; top:0; width:640px';
    contenu.innerHTML = `
      <div class="channel-header-stories-ring" style="width:40px;height:40px"></div>
      <div class="storiesPlayerWrapper" style="display:contents">
        <video id="piege" muted style="width:0;height:0"></video>
      </div>
      <div class="video-player__container" style="position:relative;width:640px;height:360px">
        <div class="hype-train-player-frame"><video id="principal" muted style="width:640px;height:360px"></video></div>
        <div class="video-player__controls">commandes</div>
      </div>
      <a class="saveYourStreakSideNavRow--piege" href="/videos/1">Protégez votre série</a>
      <button data-test-selector="ShowMore" id="plus-page">Afficher plus</button>`;
    // AVANT la barre dans le document : c'est l'ordre qui fait passer la
    // recherche sur la page d'abord.
    document.getElementById('root').prepend(contenu);
    const train = document.createElement('div');
    train.className = 'side-nav-hype-train-banner';
    train.textContent = 'Hype Train niveau 3';
    document.getElementById('side-nav').prepend(train);
  });
  const balayer = () => page.evaluate(async () => {
    const total = () => window.tse.panneau.rapport().page.balayages.total;
    const avant = total();
    const t = document.createElement('div');
    document.getElementById('cards').appendChild(t);
    t.remove();
    const fin = Date.now() + 10_000;
    while (total() === avant && Date.now() < fin) await new Promise((r) => setTimeout(r, 50));
  });
  await balayer();
  const lire = () => page.evaluate(() => {
    const p = document.getElementById('principal');
    return {
      principal: p ? `${p.getBoundingClientRect().width}x${p.getBoundingClientRect().height}` : null,
      cadre: getComputedStyle(document.querySelector('.hype-train-player-frame')).display,
      trainBarre: getComputedStyle(document.querySelector('.side-nav-hype-train-banner')).display,
      marquees: [...document.querySelectorAll('[data-tse-stories]')].map((e) => e.className.split(' ').pop()),
      serie: document.querySelector('.saveYourStreakSideNavRow--piege').hasAttribute('data-tse-ligne-serie'),
      lecteur: window.tse.panneau.rapport().lecteur,
    };
  });
  const sansRangee = await lire();
  /* Mutants — la règle des Hype Trains rendue à toute la page : le cadre du
     lecteur disparaît, et la vidéo avec. */
  ok('un lecteur enveloppé d\'une classe « hype-train » reste affiché ; le Hype Train de la barre, lui, est masqué',
     sansRangee.principal === '640x360' && sansRangee.cadre === 'block' && sansRangee.trainBarre === 'none',
     JSON.stringify(sansRangee));
  /* Mutants — la garde de colonne retirée (l'anneau est pris pour la rangée),
     ou sa condition sur la vidéo (l'enrobage sans boîte est pris). */
  ok('sans rangée à côté de la barre, rien de la page de chaîne n\'est pris pour elle : ni l\'anneau, ni l\'enrobage d\'une vidéo',
     sansRangee.marquees.length === 0, JSON.stringify(sansRangee.marquees));
  /* Mutant — la même garde retirée des lignes de la série : un lien de la
     page qui en porterait le repère serait masqué. */
  ok('…ni un lien de la page qui porterait le repère de la série',
     sansRangee.serie === false, String(sansRangee.serie));
  ok('…et le rapport dit le lecteur : sa taille, rien qui le cache, aucune de nos marques',
     sansRangee.lecteur.videos === 2 && sansRangee.lecteur.taillePx === '640x360'
     && sansRangee.lecteur.masquePar === null && sansRangee.lecteur.regle === null
     && sansRangee.lecteur.marques === null,
     JSON.stringify(sansRangee.lecteur));

  // La vraie rangée revient, APRÈS les pièges dans le document.
  await page.evaluate(() => { document.getElementById('side-nav').before(window.__rangee); });
  await balayer();
  const avecRangee = await lire();
  /* Mutant — la recherche arrêtée au premier candidat : l'anneau, écarté,
     aurait suffi à ne plus jamais trouver la rangée. */
  ok('la rangée revenue est trouvée, après les candidats écartés de la page',
     avecRangee.marquees.join() === 'storiesLeftNavSection--csO9S', JSON.stringify(avecRangee.marquees));

  /* ── CE QUE LE RAPPORT DIT QUAND LE LECTEUR EST CACHÉ ────────────────────
     Deux causes, et le bloc doit les séparer. D'abord un masquage de la page
     elle-même : l'élément est nommé, aucune de nos règles. Puis le défaut
     qu'on vient de fermer, reproduit à la main — le cadre du lecteur marqué
     comme rangée des stories, puis masqué : la règle et nos marques. */
  await page.evaluate(() => {
    document.querySelector('.storiesPlayerWrapper').remove();
    const f = document.querySelector('.hype-train-player-frame');
    f.style.display = 'none';
  });
  const parLaPage = (await lire()).lecteur;
  /* `visibility` s'hérite : la vidéo elle-même se lit « hidden ». Le bloc
     doit remonter jusqu'à l'élément qui la pose. */
  await page.evaluate(() => {
    document.querySelector('.hype-train-player-frame').style.display = '';
    document.querySelector('.video-player__container').style.visibility = 'hidden';
  });
  const parHeritage = (await lire()).lecteur;
  await page.evaluate(() => {
    document.querySelector('.video-player__container').style.visibility = '';
    const f = document.querySelector('.hype-train-player-frame');
    f.style.display = '';
    // La vraie rangée perd sa marque — si elle en a une : sous un défaut de
    // recherche, elle n'a jamais été trouvée, et c'est l'assertion d'avant
    // qui doit le dire, pas une exception ici.
    document.querySelector('[data-tse-stories="row"]')?.removeAttribute('data-tse-stories');
    f.setAttribute('data-tse-stories', 'row');
    f.setAttribute('data-tse-stories-masquee', '');
  });
  const parNous = (await lire()).lecteur;
  /* Mutants — `masquePar` jamais rempli, `regle` jamais cherchée, les
     marques jamais relevées. */
  ok('lecteur caché par la page : l\'élément est nommé, et aucune règle de l\'extension',
     parLaPage.masquePar === 'div.hype-train-player-frame display:none' && parLaPage.regle === null
     && parLaPage.marques === null,
     JSON.stringify(parLaPage));
  ok('…et par un visibility posé plus haut : l\'élément qui le pose, pas la vidéo qui en hérite',
     parHeritage.masquePar === 'div.video-player__container visibility:hidden' && parHeritage.regle === null,
     JSON.stringify(parHeritage));
  ok('lecteur caché par une de nos règles : la règle et nos marques sont nommées',
     parNous.masquePar === 'div.hype-train-player-frame display:none'
     && /data-tse-stories-masquee/.test(parNous.regle || '')
     && parNous.marques === 'data-tse-stories data-tse-stories-masquee',
     JSON.stringify(parNous));

  /* ── CE QUI EST PAR-DESSUS (4.24.0.5) ────────────────────────────────────
     LE LECTEUR NOIR EST REVENU, commandes visibles, sans que rien ne le cache
     au sens de `masquePar`. Une vidéo peut aussi être noire parce qu'un
     élément OPAQUE est peint sur elle. Le bloc nomme le premier, sous le
     centre de la vidéo, et dit s'il est à nous ; les calques transparents du
     lecteur n'en sont pas. Il dit aussi où est la vidéo, et combien d'images
     elle a décodées. */
  await page.evaluate(() => {
    const f = document.querySelector('.hype-train-player-frame');
    f.removeAttribute('data-tse-stories');
    f.removeAttribute('data-tse-stories-masquee');
    const calque = document.createElement('div');
    calque.className = 'player-overlay-click-handler';
    calque.style.cssText = 'position:absolute;inset:0';
    document.querySelector('.video-player__container').appendChild(calque);
  });
  const transparent = (await lire()).lecteur;
  await page.evaluate(() => {
    const voile = document.createElement('div');
    voile.className = 'video-ref-voile';
    voile.style.cssText = 'position:absolute;inset:0;background:#000';
    document.querySelector('.video-player__container').appendChild(voile);
  });
  const voilePage = (await lire()).lecteur;
  await page.evaluate(() => {
    document.querySelector('.video-ref-voile').remove();
    const voile = document.createElement('div');
    voile.id = 'tse-essai-voile';
    voile.style.cssText = 'position:fixed;inset:0;background:rgba(14,14,16,.97);z-index:5';
    document.body.appendChild(voile);
  });
  const voileNous = (await lire()).lecteur;
  await page.evaluate(() => document.getElementById('tse-essai-voile').remove());
  /* Mutants — la position ou les images jamais dites ; un calque transparent
     pris pour un voile. */
  ok('rien d\'opaque sur la vidéo : un calque transparent n\'est pas un voile ; sa place et ses images sont dites',
     transparent.dessus === null && transparent.dessusNous === null && transparent.masquePar === null
     && /^260,-?\d+$/.test(transparent.position || '') && typeof transparent.images === 'number',
     JSON.stringify(transparent));
  /* Mutants — le voile jamais cherché ; le nôtre jamais reconnu, ou tout
     voile pris pour le nôtre. */
  ok('un voile opaque sur la vidéo est nommé, et le bloc dit s\'il est à nous',
     voilePage.dessus === 'div.video-ref-voile fond rgb(0, 0, 0)' && voilePage.dessusNous === false
     && voileNous.dessus === 'div#tse-essai-voile fond rgba(14, 14, 16, 0.97)' && voileNous.dessusNous === true,
     JSON.stringify({ voilePage, voileNous }));

  /* « AFFICHER PLUS » HORS DE LA BARRE (4.24.0.5). La règle du mode Top
     s'écrivait avec le préfixe devant une LISTE de sélecteurs : il n'en tenait
     que la première partie, et tout « ShowMore » de la page était caché, en
     permanence. Trouvé en cherchant ce qui pouvait noircir le lecteur — ce
     n'était pas lui. Mutant — la règle rendue à son ancienne écriture.
     DEPUIS LA 4.25.0.6, celui de la barre l'est aussi dans la liste suivie,
     que l'extension déplie elle-même (cf. le scénario 210) ; celui de la
     page, jamais. */
  const plus = await page.evaluate(() => {
    const lirePlus = () => {
      const b = document.querySelector('#side-nav [data-a-target="side-nav-show-more-button"]');
      return { page: getComputedStyle(document.getElementById('plus-page')).display,
               barre: b ? getComputedStyle(b).display : 'absent' };
    };
    const hors = lirePlus();
    document.body.classList.add('tse-global-ready');
    const top = lirePlus();
    document.body.classList.remove('tse-global-ready');
    return { hors, top };
  });
  ok('« Afficher plus » : celui de la page n\'est jamais caché ; celui de la barre l\'est en mode Top',
     plus.hors.page !== 'none' && plus.top.page !== 'none' && plus.top.barre === 'none',
     JSON.stringify(plus));
  await page.close();
});

/* ═════════ 200. Une chaîne, une carte ═════════
   SIGNALÉ PAR UNE CAPTURE : la même chaîne deux fois, côte à côte, sept
   minutes au moins, après une coupure de cette chaîne.

   LE TRI DÉPLAÇAIT DES CARTES, et c'était le défaut. Il les rangeait dans le
   parent de la première : si chaque carte a son enveloppe — un bloc que React
   rend pour une entrée de liste, et qu'il retire avec elle —, la carte en
   sortait, et l'enveloppe restait vide. Une coupure retire l'entrée : React
   retirait l'enveloppe vide, et la carte, qu'il ne voyait plus, restait,
   masquée hors ligne, rendue par le cache au retour, à côté de la neuve.

   CE QUI SE MESURE :
     a) chaque carte dans son enveloppe : le tri range les enveloppes et
        aucune carte n'en sort ; une coupure — l'entrée retirée, puis une
        neuve — ne laisse pas d'orpheline ; retirer une entrée ne retire
        qu'elle ; une carte fabriquée entre au rang des entrées ; au rapport,
        la forme de la liste ;
     b) deux cartes de Twitch pour une chaîne : une seule se voit, l'autre est
        masquée, pas retirée ; elle ne compte ni dans le filtre ni dans une
        barre de co-stream ; le masque tombe quand la gardée part ; la carte
        survolée reste, et elle reste gardée quand l'aperçu se ferme ;
     c) une carte que React recycle pour la chaîne d'une carte fabriquée la
        retire dans le balayage même — pas le filet ;
     d) en mode réduit, le <a> interne qui porte aussi la classe ne sort pas
        de sa carte au tri — le tri d'avant l'en sortait —, rien n'y est
        masqué, et il n'est pas compté pour une carte ;
     e) en Top Chaînes, les cartes du classement entrent au rang des entrées.
   Mutants — le tri d'avant, sur toutes les cartes et sur les seules
   canoniques ; la carte fabriquée posée dans l'enveloppe du modèle, et
   celles du classement ; aucun masque ; le masque qui ne tombe pas ; le
   doublon compté par le filtre ; le doublon dans une barre ; la survolée
   non préférée ; la gardée non préférée ; le pseudo lu sur la marque ; le
   pseudo lu sur un titre ; le <a> interne compté pour une carte. */
scenario('200. Une chaîne, une carte — le tri range des entrées, une coupure ne laisse pas d\'orpheline, un doublon se masque', async () => {
  const h = new Date(Date.now() - 60 * 60_000).toISOString();
  const rapport = (page) => page.evaluate(() => window.tse.panneau.rapport().page);
  const vues = (page) => page.evaluate(() => [...document.querySelectorAll('#cards .side-nav-card')]
    .filter((c) => !c.parentElement.closest('.side-nav-card') && getComputedStyle(c).display !== 'none')
    .map((c) => c.dataset.tseLogin || '?').join(','));

  // ── a) chaque carte dans son enveloppe ────────────────────────────────────
  {
    const page = await fresh();
    await page.evaluate((h) => {
      window.__enveloppes = true;
      window.__fx = {
        gamma: { id: '3', createdAt: h, viewers: 100, game: 'G', tags: [] },
        alpha: { id: '1', createdAt: h, viewers: 300, game: 'G', tags: [] },
        beta:  { id: '2', createdAt: h, viewers: 200, game: 'G', tags: [] },
        delta: { id: '4', createdAt: h, viewers: 50, game: 'G', tags: [] },
      };
      // Pas dans l'ordre des spectateurs : le tri a quelque chose à faire.
      for (const [l, v] of [['gamma', '100'], ['alpha', '300'], ['beta', '200'], ['delta', '50']]) window.__addCard(l, 'G', v);
    }, h);
    await attendre(page, () => [...document.querySelectorAll('#cards .side-nav-card')]
      .map((c) => c.dataset.tseLogin).join(',') === 'alpha,beta,gamma,delta', 8000);
    // Chaque enveloppe encore enfant de la liste, et ne contenant que SA carte.
    const chezElles = () => page.evaluate(() => {
      const L = document.getElementById('cards');
      return Object.entries(window.__entrees).every(([l, envs]) => envs.every((e) =>
        e.parentElement === L && e.querySelectorAll('.side-nav-card').length === 1
        && e.querySelector('a[href]').getAttribute('href') === '/' + l));
    });
    const f1 = { vues: await vues(page), chezElles: await chezElles(), liste: (await rapport(page)).liste };
    /* Mutant — le tri qui range les cartes dans le parent de la première :
       l'ordre est le même, mais toutes sont dans l'enveloppe de « gamma ». */
    ok('le tri range les enveloppes : l\'ordre des spectateurs, et chaque carte restée dans la sienne',
       f1.vues === 'alpha,beta,gamma,delta' && f1.chezElles, JSON.stringify(f1));
    ok('au rapport, la forme de la liste : quatre cartes, quatre enveloppes à deux niveaux, un seul parent',
       JSON.stringify(f1.liste) === '{"cartes":4,"enveloppees":4,"niveaux":2,"parents":1}', JSON.stringify(f1.liste));

    /* LA COUPURE, comme Twitch la rend : l'entrée d'« alpha » s'en va pendant
       qu'elle est hors ligne, puis une entrée NEUVE arrive à son retour. */
    await page.evaluate(() => { window.__fx.alpha = null; window.__retirerEntree('alpha'); });
    await wait(page, 1500);
    const pendant = await page.evaluate(() => [...document.querySelectorAll('.side-nav-card')]
      .filter((c) => c.querySelector('a[href="/alpha"]')).length);
    await page.evaluate((t) => {
      window.__fx.alpha = { id: '1b', createdAt: t, viewers: 310, game: 'G', tags: [] };
      window.__addCard('alpha', 'G', '310');
    }, new Date(Date.now() - 60_000).toISOString());
    await attendre(page, () => [...document.querySelectorAll('#cards .side-nav-card')]
      .map((c) => c.dataset.tseLogin).join(',') === 'alpha,beta,gamma,delta', 8000);
    await wait(page, 1500);   // des balayages : un doublon aurait le temps de paraître
    const apres = await page.evaluate(() => {
      const a = [...document.querySelectorAll('.side-nav-card')].filter((c) => c.querySelector('a[href="/alpha"]'));
      return { dom: a.length, visibles: a.filter((c) => getComputedStyle(c).display !== 'none').length };
    });
    const d1 = (await rapport(page)).doublons;
    /* Mutant — le même : la carte d'« alpha » survit à son enveloppe, masquée
       pendant la coupure, rendue au retour à côté de la neuve ; le filet la
       masque, et le rapport le dit. */
    ok('une coupure ne laisse pas d\'orpheline : l\'entrée retirée emporte sa carte, la neuve est la seule — sans le filet',
       pendant === 0 && apres.dom === 1 && apres.visibles === 1 && d1.natifs === 0 && d1.masques === 0 && await chezElles(),
       JSON.stringify({ pendant, apres, d1 }));

    /* Retirer une entrée ne retire qu'elle — « gamma » était la première. La
       chaîne s'arrête : en direct, sa carte serait fabriquée à sa place. */
    await page.evaluate(() => { window.__fx.gamma = null; window.__retirerEntree('gamma'); });
    await wait(page, 800);
    const sans = await vues(page);
    ok('retirer une entrée ne retire que sa chaîne', sans === 'alpha,beta,delta', sans);

    /* UNE CARTE FABRIQUÉE ENTRE AU RANG DES ENTRÉES : « tardif » reprend
       alors que Twitch la dit encore hors ligne. Mutant — la carte posée dans
       l'enveloppe du modèle : elle partirait avec elle. */
    await page.evaluate((h) => {
      window.__fx.tardif = { id: '9', createdAt: h, viewers: 250, game: 'G', tags: [] };
      window.__addCard('tardif', 'G', 'Déconnecté', false);
    }, h);
    await attendre(page, () => !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'), 8000);
    await wait(page, 800);
    const fab = await page.evaluate(() => {
      const c = document.querySelector('.side-nav-card[data-tse-synthetic="true"]');
      return { parent: c?.parentElement?.id || c?.parentElement?.className || null };
    });
    const fv = await vues(page);
    ok('une carte fabriquée entre au rang des entrées de Twitch, et s\'y range',
       fab.parent === 'cards' && fv === 'alpha,tardif,beta,delta', JSON.stringify({ fab, fv }));
    await page.close();
  }

  // ── b) deux cartes de Twitch pour une chaîne ──────────────────────────────
  {
    const page = await fresh();
    await page.evaluate((h) => {
      window.__fx = {
        alpha: { id: '1', createdAt: h, viewers: 300, game: 'G', tags: [] },
        beta:  { id: '2', createdAt: h, viewers: 200, game: 'G', tags: [] },
        gamma: { id: '3', createdAt: h, viewers: 100, game: 'H', tags: [] },
      };
      const Q = [{ id: '1', login: 'alpha', viewers: 300, combined: 500 }, { id: '2', login: 'beta', viewers: 200, combined: 500 }];
      window.__gs = { 1: { hostId: '1', hostLogin: 'alpha', guests: Q }, 2: { hostId: '1', hostLogin: 'alpha', guests: Q } };
      window.__addCard('alpha', 'G', '300').setAttribute('data-premiere', '');
      window.__addCard('beta', 'G', '200');
      window.__addCard('gamma', 'H', '100');
      window.__addCard('alpha', 'G', '300');   // la même entrée, rendue deux fois
    }, h);
    await attendre(page, () => document.querySelectorAll('.side-nav-card[data-tse-doublon="true"]').length === 1
      && document.querySelectorAll('.side-nav-card.tse-costream').length >= 2
      && !!document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="G"] .tse-dd-n'), 8000);
    await wait(page, 600);
    const b1 = await page.evaluate(() => {
      const a = [...document.querySelectorAll('.side-nav-card')].filter((c) => c.dataset.tseLogin === 'alpha');
      const masquee = a.find((c) => c.dataset.tseDoublon === 'true');
      return {
        dom: a.length,
        gardee: a.find((c) => getComputedStyle(c).display !== 'none')?.hasAttribute('data-premiere'),
        g: document.querySelector('#tse-cat-dd .tse-dd-opt[data-value="G"] .tse-dd-n')?.textContent,
        barre: masquee ? [...masquee.classList].filter((k) => k.startsWith('tse-costream')).join(' ') : null,
      };
    });
    const v1 = await vues(page);
    const d1 = (await rapport(page)).doublons;
    /* Mutant — aucun masque : « alpha » deux fois. */
    ok('deux cartes de Twitch pour une chaîne : une seule se voit, la première ; l\'autre est masquée, pas retirée',
       v1 === 'alpha,beta,gamma' && b1.dom === 2 && b1.gardee === true
       && JSON.stringify(d1) === '{"natifs":1,"fabriques":0,"masques":1}', JSON.stringify({ v1, b1, d1 }));
    /* Mutants — le doublon compté par le filtre (« 3 » chaînes en G) ; le
       doublon dans une barre de co-stream. */
    ok('le doublon masqué ne compte pas : deux chaînes dans la catégorie, et aucune barre de co-stream sur lui',
       nz(b1.g).trim() === '2 |' && b1.barre === '', JSON.stringify(b1));

    // La gardée s'en va : le masque tombe.
    await page.evaluate(() => document.querySelector('.side-nav-card[data-premiere]').remove());
    await attendre(page, () => !document.querySelector('.side-nav-card[data-tse-doublon="true"]'), 5000);
    const v2 = await vues(page);
    ok('la carte gardée partie, l\'autre se montre', v2 === 'alpha,beta,gamma'
       && (await rapport(page)).doublons.masques === 0, v2);

    /* LA CARTE SURVOLÉE RESTE : une troisième carte arrive EN TÊTE pendant
       qu'on lit l'aperçu. Puis l'aperçu se ferme : elle reste gardée. Mutants
       — la survolée non préférée (masquée sous le pointeur) ; la gardée non
       préférée (masquée à la fermeture, la nouvelle étant la première). */
    await page.evaluate(() => {
      document.querySelector('.side-nav-card:not([data-premiere])[data-tse-login="alpha"]')?.setAttribute('data-lue', '');
    });
    await hoverLogin(page, 'alpha');
    await attendre(page, () => !!document.querySelector('.tse-preview__iframe'), 4000);
    await page.evaluate(() => {
      const d = window.__addCard('alpha', 'G', '300');
      d.setAttribute('data-neuve', '');
      document.getElementById('cards').prepend(d);
    });
    await attendre(page, () => document.querySelector('.side-nav-card[data-neuve]')?.dataset.tseDoublon === 'true', 4000);
    const lue = () => page.evaluate(() => ({
      lue: getComputedStyle(document.querySelector('.side-nav-card[data-lue]')).display !== 'none',
      neuve: document.querySelector('.side-nav-card[data-neuve]').dataset.tseDoublon === 'true',
    }));
    const pendantLecture = await lue();
    await page.evaluate(() => document.querySelector('.side-nav-card[data-lue]')
      .dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })));
    await attendre(page, () => !document.querySelector('.tse-preview__iframe'), 6000);
    await wait(page, 1200);
    const apresLecture = await lue();
    ok('la carte qu\'on lit reste sous le pointeur, et reste la gardée quand l\'aperçu se ferme',
       pendantLecture.lue && pendantLecture.neuve && apresLecture.lue && apresLecture.neuve,
       JSON.stringify({ pendantLecture, apresLecture }));
    await page.close();
  }

  // ── c) la carte recyclée par React ────────────────────────────────────────
  {
    const page = await fresh();
    await page.evaluate((h) => {
      window.__fx = {
        alpha:  { id: '1', createdAt: h, viewers: 300, game: 'G', tags: [] },
        beta:   { id: '2', createdAt: h, viewers: 200, game: 'G', tags: [] },
        tardif: { id: '9', createdAt: h, viewers: 250, game: 'G', tags: [] },
      };
      window.__addCard('alpha', 'G', '300');
      window.__addCard('beta', 'G', '200');
      window.__addCard('tardif', 'G', 'Déconnecté', false);
    }, h);
    await attendre(page, () => !!document.querySelector('.side-nav-card[data-tse-synthetic="true"]'), 8000);
    await wait(page, 600);
    /* React rend la carte d'« alpha » pour « tardif » : même nœud, autre lien,
       et le compteur réécrit — l'enfant qui change, et que l'observateur voit.
       La carte « Déconnecté » de « tardif » s'en va. */
    const avant = await page.evaluate(() => document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]').length);
    await page.evaluate(() => {
      window.__fx.alpha = null;
      // LA carte de Twitch : la nôtre porte le même lien, et le tri la range devant.
      [...document.querySelectorAll('.side-nav-card')]
        .find((x) => x.querySelector('a[href="/tardif"]') && x.dataset.tseSynthetic !== 'true').remove();
      const c = [...document.querySelectorAll('.side-nav-card')].find((x) => x.dataset.tseLogin === 'alpha' && x.dataset.tseSynthetic !== 'true');
      const a = c.querySelector('a');
      a.setAttribute('href', '/tardif');
      a.id = 'nav-tardif';
      c.querySelector('.side-nav-card__live-status > div > div').innerHTML =
        '<span class="tw-channel-status-indicator"></span><span aria-hidden="true">250</span><p class="sr-only">250 spectateurs</p>';
    });
    await attendre(page, () => !document.querySelector('.side-nav-card[data-tse-synthetic="true"]'), 8000);
    const c1 = { avant, fab: await page.evaluate(() => document.querySelectorAll('.side-nav-card[data-tse-synthetic="true"]').length),
                 d: (await rapport(page)).doublons };
    /* Mutant — le pseudo lu sur la marque : la carte fabriquée survit au
       balayage, et c'est le filet qui la retire. */
    ok('une carte recyclée pour la chaîne d\'une carte fabriquée la retire dans le balayage même — pas le filet',
       c1.avant === 1 && c1.fab === 0 && c1.d.fabriques === 0 && c1.d.natifs === 0, JSON.stringify(c1));
    await page.close();
  }

  // ── d) le mode réduit ─────────────────────────────────────────────────────
  {
    const page = await fresh();
    await page.evaluate((h) => {
      document.getElementById('root').classList.add('side-nav--collapsed');
      window.__fx = {
        alpha: { id: '1', createdAt: h, viewers: 100, game: 'G', tags: [] },
        beta:  { id: '2', createdAt: h, viewers: 300, game: 'G', tags: [] },
        gamma: { id: '3', createdAt: h, viewers: 200, game: 'G', tags: [] },
      };
      // En réduit, Twitch pose aussi la classe sur le <a> interne.
      for (const [l, v] of [['alpha', '100'], ['beta', '300'], ['gamma', '200']]) {
        window.__addCard(l, 'G', v).querySelector('a').classList.add('side-nav-card');
      }
    }, h);
    await attendre(page, () => [...document.querySelectorAll('#cards > .side-nav-card')]
      .map((c) => c.dataset.tseLogin).join(',') === 'beta,gamma,alpha', 8000);
    await wait(page, 600);
    const r = await page.evaluate(() => {
      const L = document.getElementById('cards');
      return {
        ordre: [...L.children].map((c) => c.dataset.tseLogin || c.tagName).join(','),
        dedans: [...L.children].every((c) => c.querySelector(':scope > a.side-nav-card')),
        masques: document.querySelectorAll('.side-nav-card[data-tse-doublon="true"]').length,
      };
    });
    const liste = (await rapport(page)).liste;
    /* Mutants — le tri d'avant, qui rangeait aussi le <a> interne : il sortait
       de sa carte ; le pseudo lu sur un titre : la catégorie commune masquait
       deux cartes ; le <a> interne compté pour une carte. */
    ok('en mode réduit, le tri range les cartes et le <a> interne reste dans la sienne ; rien n\'est masqué ; trois cartes au rapport',
       r.ordre === 'beta,gamma,alpha' && r.dedans && r.masques === 0
       && JSON.stringify(liste) === '{"cartes":3,"enveloppees":0,"niveaux":0,"parents":1}', JSON.stringify({ r, liste }));
    await page.close();
  }

  // ── e) Top Chaînes, chaque carte suivie dans son enveloppe ────────────────
  {
    const page = await fresh();
    await page.evaluate((h) => {
      window.__enveloppes = true;
      window.__fx = {
        suivi1: { id: 's1', createdAt: h, viewers: 400, game: 'G', tags: [] },
        suivi2: { id: 's2', createdAt: h, viewers: 300, game: 'G', tags: [] },
      };
      window.__addCard('suivi1', 'G', '400');
      window.__addCard('suivi2', 'G', '300');
      window.__cats = [{ name: 'c0', viewers: 50_000, streams:
        [2000, 6000, 4000, 1000, 5000, 3000].map((v, i) => ({ login: 'top' + i, viewers: v })) }];
    }, h);
    await wait(page, 1500);
    await page.evaluate(() => document.querySelector('#tse-mode-row [data-tse-mode="global"]').click());
    await attendre(page, () => document.querySelectorAll('.side-nav-card[data-tse-global="true"]').length === 6, 10_000);
    await wait(page, 1200);
    const g = await page.evaluate(() => {
      const L = document.getElementById('cards');
      const gl = [...document.querySelectorAll('.side-nav-card[data-tse-global="true"]')];
      return {
        ordre: gl.filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin).join(','),
        auRang: gl.every((c) => c.parentElement === L),
        chezElles: Object.entries(window.__entrees).every(([l, envs]) => envs.every((e) =>
          e.parentElement === L && e.querySelectorAll('.side-nav-card').length === 1
          && e.querySelector('a[href]').getAttribute('href') === '/' + l)),
      };
    });
    /* Mutant — les cartes du classement posées dans l'enveloppe du modèle :
       elles y sont toutes, et partiraient avec elle. */
    ok('Top Chaînes : les cartes du classement entrent au rang des entrées, rangées par spectateurs ; les cartes suivies restent dans leur enveloppe',
       g.ordre === 'top1,top4,top2,top5,top0,top3' && g.auRang && g.chezElles, JSON.stringify(g));
    await page.close();
  }
});

/* ═════════ 201. La section que React possède ═════════
   SIGNALÉ, CAPTURE À L'APPUI, SUR LA 4.24.0.37 : « de temps en temps, la
   section "Chaînes suivies" disparaît complètement, et revient après un
   balayage — des fois non ».

   LE BANC NE POUVAIT PAS LE VOIR : ses cartes n'ont pas de propriétaire. Ce
   scénario rend la section avec React 18 lui-même (`?react`, cf.
   tests/support/react-suivies.js) — une enveloppe par entrée, deux composants pour
   le direct et le hors-ligne, une limite d'erreur autour de la section. Le
   tri d'avant y fait ce que la capture montre : il sort les cartes de leur
   enveloppe ; à la coupure, React démonte la carte « en direct » pour poser
   la carte « hors ligne », ne la trouve plus sous son parent — « The node to
   be removed is not a child of this node » —, et la limite démonte toute la
   section.

   CE QUI SE MESURE, avec React aux commandes :
     a) le tri range les enveloppes, chaque carte reste dans la sienne ;
     b) la coupure — un autre gabarit — ne lève rien, la section reste ;
     c) le retour, puis Twitch qui réordonne ses entrées : rien ne lève, le
        tri de l'extension tient ;
     d) la pastille de subathon, qui déplace le texte du pseudo dans son
        enveloppe, puis React qui réécrit ce pseudo : rien ne lève, le
        pseudo neuf se lit ;
     e) une entrée retirée puis rendue : une seule carte, aucune erreur, et
        le rapport ne compte aucune disparition ;
     f) les mêmes coupure et retour sans enveloppe ;
     g) le compteur : React qui ne rend plus la section — une disparition,
        absente ; rendue — un retour, et la durée sans elle.
   Mutants — le tri d'avant ; le compteur muet ; le retour jamais compté. */
scenario('201. La section que React possède — ni erreur, ni section démontée, à la coupure comme au retour', async () => {
  const h = new Date(Date.now() - 60 * 60_000).toISOString();
  const ouvrir = async () => {
    const page = await browser.newPage();
    page.on('pageerror', erreurDePage);
    await page.goto(URL_PAGE + '?react');
    await page.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
    return page;
  };
  const FX = (v) => ({ id: 'id' + v[0], createdAt: v[2] || h, viewers: v[1], game: 'G', tags: [], title: v[3] || 'Titre' });
  // L'ordre de TWITCH, qui n'est pas celui des spectateurs : le tri agit.
  const entrees = (vivants, ordre = ['gamma', 'alpha', 'beta', 'delta'], noms = {}) => ordre
    .filter((l) => l in vivants)
    .map((l) => ({ login: l, nom: noms[l] || l, cat: 'G', v: String(vivants[l]), live: vivants[l] > 0 }));
  const poser = (page, fx, liste, env = true) => page.evaluate(({ fx, liste, env }) => {
    window.__fx = fx;
    window.__rx.set(liste, { enveloppes: env });
  }, { fx, liste, env });
  const etat = (page) => page.evaluate(() => {
    const L = document.getElementById('rx-liste');
    const cartes = L ? [...L.querySelectorAll('.side-nav-card')] : [];
    return {
      section: window.__rx.present(),
      erreurs: window.__rxErreurs.slice(),
      vues: cartes.filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin || '?').join(','),
      // Chaque enveloppe ne contient que SA carte.
      chezElles: !L || [...L.querySelectorAll('.tw-transition')].every((w) => w.querySelectorAll('.side-nav-card').length === 1),
    };
  });
  const vuesSont = (page, attendu, ms = 8000) => attendre(page, (a) =>
    [...(document.getElementById('rx-liste')?.querySelectorAll('.side-nav-card') || [])]
      .filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.dataset.tseLogin).join(',') === a, ms, attendu);
  const fxDe = (o) => Object.fromEntries(Object.entries(o).map(([l, v]) => [l, v ? FX(v) : null]));

  // ── a) à e) : une enveloppe par entrée ──────────────────────────────────
  {
    const page = await ouvrir();
    const base = { gamma: ['3', 100], alpha: ['1', 300], beta: ['2', 200], delta: ['4', 50] };
    await poser(page, fxDe(base), entrees({ gamma: 100, alpha: 300, beta: 200, delta: 50 }));
    await vuesSont(page, 'alpha,beta,gamma,delta');
    const a = await etat(page);
    ok('a) avec React : le tri range les enveloppes, chaque carte reste dans la sienne',
       a.vues === 'alpha,beta,gamma,delta' && a.chezElles && a.erreurs.length === 0, JSON.stringify(a));

    /* LA COUPURE : Twitch rend la carte d'« alpha » hors ligne — un autre
       composant. Mutant — le tri d'avant : React ne trouve plus la carte
       qu'il démonte, et la section disparaît. */
    await poser(page, fxDe({ ...base, alpha: null }), entrees({ gamma: 100, alpha: 0, beta: 200, delta: 50 }));
    await vuesSont(page, 'beta,gamma,delta');
    await wait(page, 800);
    const b = await etat(page);
    ok('b) la coupure, rendue par un autre gabarit : React ne lève rien, la section reste, la carte hors ligne est masquée',
       b.section && b.erreurs.length === 0 && b.vues === 'beta,gamma,delta' && b.chezElles, JSON.stringify(b));

    // LE RETOUR, puis Twitch qui réordonne ses entrées (React déplace les enveloppes).
    const retour = { ...base, alpha: ['1', 310, new Date(Date.now() - 60_000).toISOString()] };
    await poser(page, fxDe(retour), entrees({ gamma: 100, alpha: 310, beta: 200, delta: 50 }));
    await vuesSont(page, 'alpha,beta,gamma,delta');
    await poser(page, fxDe(retour), entrees({ gamma: 100, alpha: 310, beta: 200, delta: 50 }, ['delta', 'gamma', 'beta', 'alpha']));
    await wait(page, 1200);
    const c = await etat(page);
    ok('c) le retour, puis Twitch qui réordonne : rien ne lève, le tri de l\'extension tient',
       c.section && c.erreurs.length === 0 && c.vues === 'alpha,beta,gamma,delta' && c.chezElles, JSON.stringify(c));

    /* LE SUBATHON : la pastille déplace le texte du pseudo dans son enveloppe
       (cf. appliquerSubathon) ; puis React réécrit ce pseudo. */
    const sub = { ...retour, beta: ['2', 200, h, 'SUBATHON JOUR 4'] };
    await poser(page, fxDe(sub), entrees({ gamma: 100, alpha: 310, beta: 200, delta: 50 }, ['delta', 'gamma', 'beta', 'alpha']));
    await attendre(page, () => !!document.querySelector('#rx-liste .side-nav-card[data-tse-login="beta"] .tse-subathon-jour'), 8000);
    const pastille = await page.evaluate(() => !!document.querySelector('#rx-liste .side-nav-card[data-tse-login="beta"] .tse-subathon-jour'));
    await poser(page, fxDe(sub), entrees({ gamma: 100, alpha: 310, beta: 200, delta: 50 }, ['delta', 'gamma', 'beta', 'alpha'], { beta: 'BETA' }));
    await wait(page, 1200);
    const d = { ...(await etat(page)), pastille,
                pseudo: await page.evaluate(() => document.querySelector('#rx-liste .side-nav-card[data-tse-login="beta"] [data-a-target="side-nav-title"]')?.textContent || '') };
    ok('d) la pastille de subathon posée, puis le pseudo réécrit par React : rien ne lève, le pseudo neuf se lit',
       d.pastille && d.section && d.erreurs.length === 0 && /^BETA/.test(d.pseudo), JSON.stringify(d));

    // UNE ENTRÉE RETIRÉE puis rendue.
    await poser(page, fxDe({ ...sub, gamma: null }), entrees({ alpha: 310, beta: 200, delta: 50 }, ['delta', 'beta', 'alpha']));
    await vuesSont(page, 'alpha,beta,delta');
    await poser(page, fxDe({ ...sub, gamma: ['3', 120, new Date(Date.now() - 30_000).toISOString()] }),
                entrees({ gamma: 120, alpha: 310, beta: 200, delta: 50 }, ['delta', 'gamma', 'beta', 'alpha']));
    await vuesSont(page, 'alpha,beta,gamma,delta');
    await wait(page, 800);
    const e = { ...(await etat(page)), section: (await page.evaluate(() => window.tse.panneau.rapport().sectionSuivie)) };
    ok('e) une entrée retirée puis rendue : une carte, aucune erreur ; le rapport ne compte aucune disparition',
       e.erreurs.length === 0 && e.vues === 'alpha,beta,gamma,delta' && e.chezElles
       && e.section.disparitions === 0 && e.section.absente === false, JSON.stringify(e));
    await page.close();
  }

  // ── f) sans enveloppe ───────────────────────────────────────────────────
  {
    const page = await ouvrir();
    const base = { gamma: ['3', 100], alpha: ['1', 300], beta: ['2', 200], delta: ['4', 50] };
    await poser(page, fxDe(base), entrees({ gamma: 100, alpha: 300, beta: 200, delta: 50 }), false);
    await vuesSont(page, 'alpha,beta,gamma,delta');
    await poser(page, fxDe({ ...base, alpha: null }), entrees({ gamma: 100, alpha: 0, beta: 200, delta: 50 }), false);
    await vuesSont(page, 'beta,gamma,delta');
    await poser(page, fxDe({ ...base, alpha: ['1', 310, new Date(Date.now() - 60_000).toISOString()] }),
                entrees({ gamma: 100, alpha: 310, beta: 200, delta: 50 }), false);
    await vuesSont(page, 'alpha,beta,gamma,delta');
    await wait(page, 800);
    const f = await etat(page);
    ok('f) sans enveloppe, les cartes sœurs : la coupure et le retour ne lèvent rien',
       f.section && f.erreurs.length === 0 && f.vues === 'alpha,beta,gamma,delta', JSON.stringify(f));

    /* g) LE COMPTEUR : React ne rend plus la section, puis la rend. Mutants —
       le compteur muet ; le retour jamais compté. */
    await page.evaluate(() => window.__rx.vider());
    await attendre(page, () => window.tse.panneau.rapport().sectionSuivie.absente === true, 5000);
    const g1 = await page.evaluate(() => window.tse.panneau.rapport().sectionSuivie);
    await wait(page, 300);
    await poser(page, fxDe(base), entrees({ gamma: 100, alpha: 300, beta: 200, delta: 50 }), false);
    await attendre(page, () => window.tse.panneau.rapport().sectionSuivie.retours === 1, 5000);
    const g2 = await page.evaluate(() => window.tse.panneau.rapport().sectionSuivie);
    ok('g) au rapport, la section qui disparaît : une disparition, absente ; rendue : un retour, et le temps sans elle',
       g1.disparitions === 1 && g1.absente === true && g1.retours === 0
       && g2.disparitions === 1 && g2.retours === 1 && g2.absente === false && g2.absenteMs >= 300,
       JSON.stringify({ g1, g2 }));
    await page.close();
  }
});

/* ═════════ LE RELEVÉ DES CHAÎNES SUIVIES (4.25.0.3) ════════════════════════
   SIGNALÉ AINSI : une chaîne suivie absente de l'agenda, de « Hors ligne » et
   du menu des chaînes, alors qu'elle avait des rediffusions. MESURÉ : la barre
   de Twitch s'arrête à cent chaînes suivies ; la page « Chaînes suivies » les
   donne toutes, par pages `ChannelFollows`, à mesure qu'on la fait défiler —
   et seulement quand le bas de sa liste paraît à l'écran. Le décor la
   reproduit (cf. page.html) avec quarante chaînes inventées, dont quatre dans
   la barre. Ce scénario éprouve le relevé : ce qu'il lit, ce qu'il retire, ce
   qu'il laisse aux autres onglets, quand il part, et ce qu'il dit quand il
   échoue. Chaque onglet est ouvert dans un contexte choisi : deux onglets
   d'un même contexte partagent leur stockage, comme deux onglets Twitch. */
scenario('209. Le relevé des chaînes suivies — au-delà des cent de la barre, sans compte, et d\'un onglet à l\'autre', async () => {

  const LISTE = ['aube', 'braise', 'cendre', 'dalle',
    ...Array.from({ length: 36 }, (_, i) => 'loin' + String(i + 1).padStart(2, '0'))];
  const BARRE = ['aube', 'braise', 'cendre', 'dalle', 'hors_liste'];
  /* Le banc l'éteint partout (cf. build.mjs) : ce scénario le rallume, sans
     départ de lui-même. La variante part seule, 400 ms après la première carte
     suivie au lieu d'une heure. */
  const ETEINT = fileText('content.test.js');
  const ORDINAIRE = ETEINT.replace(/SUIVIES_ENABLED:\s*false/, 'SUIVIES_ENABLED: true');
  const VARIANTE = ORDINAIRE.replace(/SUIVIES_DELAI:\s*3_600_000/, 'SUIVIES_DELAI: 400');
  ok('les copies du script trouvent leurs constantes', ORDINAIRE !== ETEINT && VARIANTE !== ORDINAIRE,
     'SUIVIES_ENABLED, SUIVIES_DELAI');

  const onglet = async (ctx, src = ORDINAIRE) => {
    const p = await ctx.newPage();
    p.on('pageerror', erreurDePage);
    await p.route('https://www.twitch.tv/**', (route) => {
      const nom = route.request().url().split('/').pop().split('?')[0];
      if (nom === 'content.test.js') return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: src });
      if (nom.endsWith('.js')) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fileText(nom) });
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fileText('page.html') });
    });
    await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.goto('https://www.twitch.tv/');
    return p;
  };
  /* Le stockage d'avant : l'indice vu, le relevé des abonnements frais — il
     ne charge pas sa page pendant qu'on compte celles des suivies —, et ce
     que `amorce` y ajoute. Posé, puis relu par un rechargement. */
  const preparer = async (p, amorce = {}) => {
    await p.evaluate((a) => {
      localStorage.clear();
      localStorage.setItem('tse:indice', 'vu');
      localStorage.setItem('tse:substs', '2:' + Date.now());
      for (const [k, v] of Object.entries(a)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, amorce);
    await p.reload();
  };
  const roster = (p) => p.evaluate(() => window.tse.panneau('roster').lignes.map((x) => x.login));
  const barre = async (p, logins) => {
    await p.evaluate((ls) => { for (const l of ls) window.__addCard(l, '', '', false); }, logins);
    await attendre(p, (ls) => {
      try { const r = window.tse.panneau('roster').lignes.map((x) => x.login); return ls.every((l) => r.includes(l)); }
      catch { return false; }
    }, 8_000, logins);
  };
  const stocke = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('tse:roster') || '{}'));
  const releve = (p) => p.evaluate(() => window.tse.panneau.rapport().relevesSuivies);
  const forcer = (p, cfg) => p.evaluate((c) => { window.__suivies = c; return window.tse.roster.refresh(); }, cfg);
  const compteurs = (p) => p.evaluate(() => ({ chargements: window.__suiviesChargements || 0, lots: window.__suiviesLots || 0 }));

  /* ── a) LA LISTE ENTIÈRE, PAGE APRÈS PAGE ──────────────────────────────────
     Une chaîne suivie il y a longtemps, que la barre ne montre plus et que la
     liste de Twitch ne porte pas : on ne la suit plus. Une autre que la barre
     montre, mais que la liste ne porte pas : la barre ne montre que des
     chaînes suivies, elle reste. Un second onglet, ouvert AVANT le relevé : sa
     mémoire n'a que ce que sa barre lui a montré. */
  const ctx = await browser.newContext();
  const p1 = await onglet(ctx);
  await preparer(p1, { 'tse:roster': { quittee: Date.now() - 86_400_000 } });
  const p2 = await onglet(ctx);
  await barre(p1, BARRE);
  await barre(p2, ['aube']);
  const t0 = Date.now();
  const lus = await forcer(p1, { logins: LISTE, page: 15, leurre: true });
  ok('a) les quarante chaînes de la liste sont lues, page après page — et pas le login d\'une autre opération du même lot',
     Array.isArray(lus) && lus.length === 40 && LISTE.every((l) => lus.includes(l)) && !lus.includes('leurre_du_lot'),
     JSON.stringify(lus));
  const r1 = await roster(p1);
  const s1 = await stocke(p1);
  ok('a) …elles entrent au roster, et la chaîne de la barre absente de la liste reste',
     LISTE.every((l) => r1.includes(l)) && r1.includes('hors_liste') && r1.length === 41, JSON.stringify(r1));
  ok('a) …celle qu\'on ne suit plus en sort, et le stockage garde la date de son retrait',
     !r1.includes('quittee') && s1.quittee < 0 && -s1.quittee >= t0, JSON.stringify({ quittee: s1.quittee }));
  const b1 = await releve(p1);
  const c1 = await compteurs(p1);
  const cadres1 = await p1.evaluate(() => document.querySelectorAll('iframe').length);
  ok('a) …le rapport le compte : une page chargée, trois lots, la fin de liste dite par Twitch, et le cadre retiré',
     b1.dernier && b1.dernier.chaines === 40 && b1.dernier.complet === true && b1.dernier.arret === 'fin de liste'
     && b1.dernier.pages === 3 && b1.dernier.illisibles === 0 && b1.dernier.ajoutees === 36 && b1.dernier.retirees === 1
     && b1.enCours === false && b1.horodatage >= t0 && b1.incompletsDeSuite === 0
     && c1.chargements === 1 && c1.lots === 3 && cadres1 === 0,
     JSON.stringify({ b1, c1, cadres1 }));
  const rapportTexte = await p1.evaluate(() => JSON.stringify(window.tse.panneau.rapport()));
  ok('a) …des comptes, et pas un login', !/loin\d\d|braise|cendre|quittee|hors_liste/.test(rapportTexte),
     (rapportTexte.match(/.{40}(loin\d\d|braise|cendre|quittee|hors_liste).{40}/) || [''])[0]);

  /* ── b) L'AUTRE ONGLET : IL REÇOIT, ET IL N'EFFACE RIEN ────────────────────── */
  await attendre(p2, () => window.tse.panneau('roster').lignes.length >= 40, 5_000);
  const r2 = await roster(p2);
  ok('b) l\'onglet ouvert avant le relevé le reçoit aussitôt, sans la chaîne quittée',
     LISTE.every((l) => r2.includes(l)) && !r2.includes('quittee'), JSON.stringify(r2));
  await p2.evaluate(() => window.__addCard('neuve', '', '', false));
  await attendre(p2, () => window.tse.panneau('roster').lignes.some((x) => x.login === 'neuve'), 5_000);
  await p2.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const s2 = await stocke(p2);
  await attendre(p1, () => window.tse.panneau('roster').lignes.some((x) => x.login === 'neuve'), 5_000);
  const r1b = await roster(p1);
  ok('b) …son écriture fusionne : le relevé reste, sa chaîne neuve s\'ajoute, la chaîne quittée ne revient pas',
     LISTE.every((l) => s2[l] > 0) && s2.neuve > 0 && s2.quittee < 0 && r1b.includes('neuve') && !r1b.includes('quittee'),
     JSON.stringify({ s2, r1b }));

  /* Une écriture d'un autre onglet dont l'événement n'est pas arrivé — un
     onglet gelé en arrière-plan, deux écritures croisées : la suivante de
     cette page la relit avant d'écrire, et ne l'écrase pas. */
  await p1.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('tse:roster') || '{}');
    o.muette = Date.now();
    localStorage.setItem('tse:roster', JSON.stringify(o));
    window.__addCard('carte_p1', '', '', false);
  });
  await attendre(p1, () => window.tse.panneau('roster').lignes.some((x) => x.login === 'carte_p1'), 5_000);
  await p1.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const s1b = await stocke(p1);
  const r1c = await roster(p1);
  ok('b) …et une écriture arrivée sans son événement n\'est pas écrasée : elle est relue avant d\'écrire',
     s1b.muette > 0 && s1b.carte_p1 > 0 && LISTE.every((l) => s1b[l] > 0) && r1c.includes('muette'),
     JSON.stringify({ muette: s1b.muette, carte: s1b.carte_p1, r: r1c.includes('muette') }));

  /* ── c) L'AGENDA LES LIT, ET RELIT TANT QUE LE RELEVÉ TOURNE ──────────────── */
  const hl = await p1.evaluate(() => window.tse.panneau('horsLigne'));
  ok('c) l\'agenda lit toutes les chaînes du roster, celles du relevé comprises',
     hl.progression.aLire === (await roster(p1)).length && hl.notes.releve === false, JSON.stringify({ p: hl.progression, n: hl.notes }));
  const lent = p1.evaluate((liste) => { window.__suivies = { logins: liste, page: 15, delai: 1200 }; return window.tse.roster.refresh(); }, LISTE);
  await attendre(p1, () => !!document.querySelector('iframe[name="tse-suivies"]'), 3_000);
  const pendant = await p1.evaluate(() => {
    const f = document.querySelector('iframe[name="tse-suivies"]');
    const r = f.getBoundingClientRect();
    const v = window.tse.panneau('horsLigne');
    return { releve: v.notes.releve, attente: v.attente, enCours: window.tse.panneau.rapport().relevesSuivies.enCours,
             cache: f.getAttribute('aria-hidden') === 'true' && f.tabIndex === -1 && getComputedStyle(f).opacity === '0'
               && getComputedStyle(f).pointerEvents === 'none',
             // Jusqu'en bas : c'est le bas de la liste qui doit paraître.
             aLEcran: r.left >= 0 && r.top >= 0 && r.left < innerWidth && r.bottom <= innerHeight + 1 };
  });
  await lent;
  const apres = await p1.evaluate(() => window.tse.panneau('horsLigne').notes.releve);
  ok('c) …pendant le relevé, la vue le dit et demande à être relue ; après, plus rien',
     pendant.releve === true && pendant.attente === true && pendant.enCours === true && apres === false,
     JSON.stringify({ pendant, apres }));
  ok('c) …le cadre est invisible, inerte, hors de l\'ordre du clavier — mais à l\'écran, où la page charge sa suite',
     pendant.cache && pendant.aLEcran, JSON.stringify(pendant));

  /* ── d) « EFFACER L'HISTORIQUE », PARTOUT ──────────────────────────────────── */
  await p1.evaluate(() => window.tse.reset());
  await attendre(p2, () => !window.tse.panneau('roster').lignes.some((x) => /^loin/.test(x.login)), 3_000);
  const d1 = await p1.evaluate(() => ({ stamp: localStorage.getItem('tse:suiviests'),
                                         loin: window.tse.panneau('roster').lignes.filter((x) => /^loin/.test(x.login)).length }));
  const d2 = await roster(p2);
  ok('d) effacé dans un onglet, le roster l\'est dans l\'autre, et le prochain relevé n\'attendra pas sa période',
     d1.stamp === null && d1.loin === 0 && !d2.some((l) => /^loin/.test(l)), JSON.stringify({ d1, d2 }));
  await p2.close();

  /* ── e) UNE PAGE EN PANNE, REDEMANDÉE ──────────────────────────────────────── */
  await forcer(p1, { logins: LISTE, page: 15, pannes: [2] });
  const e1 = await releve(p1);
  ok('e) un lot en erreur se compte illisible, la page le redemande, et le relevé va au bout',
     e1.dernier.complet === true && e1.dernier.chaines === 40 && e1.dernier.illisibles === 1 && e1.incompletsDeSuite === 0,
     JSON.stringify(e1));

  /* ── f) CE QUI NE VA PAS AU BOUT NE RETIRE RIEN, ET REVIENT PLUS TÔT ─────── */
  await p1.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('tse:roster') || '{}');
    o.vieille = Date.now() - 86_400_000;
    localStorage.setItem('tse:roster', JSON.stringify(o));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:roster', newValue: JSON.stringify(o) }));
  });
  const H = 3_600_000;
  await forcer(p1, { logins: LISTE, page: 15, sansFin: true });
  const f1 = await releve(p1);
  const rf = await roster(p1);
  ok('f) Twitch ne dit jamais « pas de suite » : le relevé s\'arrête quand plus rien ne vient, et ne retire rien',
     f1.dernier.complet === false && f1.dernier.arret === 'plus rien de neuf' && f1.dernier.chaines === 40
     && f1.dernier.retirees === 0 && rf.includes('vieille'), JSON.stringify({ f1, vieille: rf.includes('vieille') }));
  ok('f) …et il revient dans une demi-heure, pas dans douze heures',
     f1.incompletsDeSuite === 1 && f1.prochainDansMs > 0.45 * H && f1.prochainDansMs <= 0.5 * H, JSON.stringify(f1));

  /* ── g) RIEN DE LISIBLE : ON LE DIT, ET L'ATTENTE DOUBLE ───────────────────── */
  const rAvant = (await roster(p1)).length;
  const g0 = await forcer(p1, { logins: LISTE, page: 15, operation: 'ChaineSuiviesRenommee' });
  const g1 = await releve(p1);
  const gErr = await p1.evaluate(() => window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'suivies').map((e) => e.message));
  ok('g) une opération renommée : aucune réponse lue, le rapport et le journal le disent, le roster ne bouge pas',
     g0 === null && g1.dernier.arret === 'aucune réponse ChannelFollows' && gErr.some((m) => /aucune réponse ChannelFollows/.test(m))
     && (await roster(p1)).length === rAvant, JSON.stringify({ g0, g1, gErr }));
  ok('g) …deux relevés incomplets de suite : une heure',
     g1.incompletsDeSuite === 2 && g1.prochainDansMs > 0.95 * H && g1.prochainDansMs <= H, JSON.stringify(g1));
  const h0 = await forcer(p1, { logins: LISTE, page: 15, renvoi: '/login' });
  const h1 = await releve(p1);
  const hErr = await p1.evaluate(() => window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'suivies').map((e) => e.message));
  ok('g) …renvoyée vers la connexion : le chemin est dit, et l\'attente double encore',
     h0 === null && h1.dernier.arret === 'renvoyé vers /login' && hErr.some((m) => /renvoyé vers \/login/.test(m))
     && h1.incompletsDeSuite === 3 && h1.prochainDansMs > 1.95 * H, JSON.stringify({ h1, hErr }));
  await ctx.close();

  /* ── h) LE DÉPART : APRÈS LE RELEVÉ DES ABONNEMENTS, PUIS PLUS AVANT SA PÉRIODE ─
     Un autre onglet relève les abonnements (son bail est frais) : celui des
     suivies attend son tour, et part dès que le bail est rendu. */
  const ctx2 = await browser.newContext();
  const v1 = await onglet(ctx2, VARIANTE);
  await preparer(v1, { 'tse:subsrun': 'autre:' + Date.now() });
  await v1.evaluate((liste) => { window.__suivies = { logins: liste, page: 15 }; }, LISTE);
  await barre(v1, ['aube']);
  await wait(v1, 1_300);
  const hAttente = { ...(await compteurs(v1)), differes: (await releve(v1)).differes };
  const note = (p) => p.evaluate(() => window.tse.panneau('horsLigne').notes.releve);
  const hNote = await note(v1);
  await v1.evaluate(() => localStorage.removeItem('tse:subsrun'));
  await attendre(v1, () => (window.tse.panneau.rapport().relevesSuivies.dernier || {}).complet === true, 8_000);
  const hFait = { ...(await compteurs(v1)), r: (await roster(v1)).length, stamp: await v1.evaluate(() => localStorage.getItem('tse:suiviests')) };
  ok('h) le relevé des abonnements en cours ailleurs : celui des suivies attend son tour, puis part de lui-même',
     hAttente.chargements === 0 && hAttente.differes >= 1 && hFait.chargements === 1 && hFait.r === 40
     && /^1:\d+:0$/.test(hFait.stamp || ''), JSON.stringify({ hAttente, hFait }));
  const hNoteApres = await note(v1);
  ok('h) …pendant qu\'il attend, l\'agenda le dit déjà, et ne le dit plus une fois le relevé fait',
     hNote === true && hNoteApres === false, JSON.stringify({ hNote, hNoteApres }));
  await v1.reload();
  await v1.evaluate((liste) => { window.__suivies = { logins: liste, page: 15 }; }, LISTE);
  await barre(v1, ['aube']);
  await wait(v1, 1_500);
  const hRecharge = await compteurs(v1);
  ok('h) …et la page suivante ne relève pas avant sa période', hRecharge.chargements === 0, JSON.stringify(hRecharge));
  await ctx2.close();

  /* ── i) DEUX ONGLETS ENSEMBLE : UN SEUL RELÈVE ──────────────────────────────── */
  const ctx3 = await browser.newContext();
  const w1 = await onglet(ctx3, VARIANTE);
  await preparer(w1);
  const w2 = await onglet(ctx3, VARIANTE);
  for (const w of [w1, w2]) await w.evaluate((liste) => { window.__suivies = { logins: liste, page: 15 }; }, LISTE);
  await Promise.all([barre(w1, ['aube']), barre(w2, ['aube'])]);
  await attendre(w1, () => !!localStorage.getItem('tse:suiviests'), 8_000);
  await wait(w1, 2_500);
  const iC = [await compteurs(w1), await compteurs(w2)];
  const iR = [(await roster(w1)).length, (await roster(w2)).length];
  ok('i) deux onglets ouverts ensemble : une seule page chargée, et chacun a la liste',
     iC[0].chargements + iC[1].chargements === 1 && iR[0] === 40 && iR[1] === 40, JSON.stringify({ iC, iR }));
  await ctx3.close();

  /* La relecture du bail, éprouvée sans course : un autre onglet écrit le sien
     pendant que celui-ci attend de le relire. Il se retire, sans charger la
     page — et le retire pas non plus, ce bail n'étant pas le sien. */
  const ctx5 = await browser.newContext();
  const x1 = await onglet(ctx5, VARIANTE);
  await preparer(x1);
  await x1.evaluate((liste) => {
    window.__suivies = { logins: liste, page: 15 };
    const t = setInterval(() => {
      const b = localStorage.getItem('tse:suiviesrun');
      if (b && !b.startsWith('autre:')) { localStorage.setItem('tse:suiviesrun', 'autre:' + Date.now()); clearInterval(t); }
    }, 2);
  }, LISTE);
  await barre(x1, ['aube']);
  await wait(x1, 1_500);
  const iBail = { ...(await compteurs(x1)), dernier: (await releve(x1)).dernier,
                  bail: await x1.evaluate(() => localStorage.getItem('tse:suiviesrun') || '') };
  ok('i) …un bail écrit par un autre onglet pendant la relecture : celui-ci se retire, et laisse ce bail en place',
     iBail.chargements === 0 && !!iBail.dernier && iBail.dernier.arret === 'bail pris par une autre page'
     && iBail.bail.startsWith('autre:'), JSON.stringify(iBail));
  await ctx5.close();

  /* ── j) ET LE RELEVÉ DES ABONNEMENTS ATTEND CELUI DES SUIVIES ─────────────── */
  const ctx4 = await browser.newContext();
  const a1 = await onglet(ctx4);
  await a1.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('tse:indice', 'vu');
    localStorage.setItem('tse:suiviesrun', 'autre:' + Date.now());
  });
  await a1.reload();
  await barre(a1, ['aube']);
  await wait(a1, 1_500);
  const jAttente = await a1.evaluate(() => ({ cadres: [...document.querySelectorAll('iframe')].filter((f) => (f.src || '').includes('/subscriptions')).length,
                                               differes: window.tse.panneau.rapport().relevesAbonnements.differes }));
  await a1.evaluate(() => localStorage.removeItem('tse:suiviesrun'));
  await attendre(a1, () => !!window.tse.panneau.rapport().relevesAbonnements.horodatage, 20_000);
  const jFait = await a1.evaluate(() => !!window.tse.panneau.rapport().relevesAbonnements.horodatage);
  ok('j) le relevé des chaînes suivies en cours ailleurs : celui des abonnements attend, puis se fait',
     jAttente.cadres === 0 && jAttente.differes >= 1 && jFait, JSON.stringify({ jAttente, jFait }));
  await ctx4.close();

  /* ── k) L'ONGLET MASQUÉ PENDANT LA LECTURE (4.33.0.18) ───────────────────────
     SIGNALÉ AINSI : « c'est bloqué à 22 », pour un compte qui suit 185 chaînes.
     Un navigateur ne fait plus rien paraître dans un onglet masqué : la page de
     Twitch n'y demande plus la suite, et le relevé concluait après deux pages.
     Le décor fait de même, et masque l'onglet juste après un lot choisi. */
  const seul = async (cfg, ctxk, src = VARIANTE) => {
    const p = await onglet(ctxk, src);
    await preparer(p);
    await p.evaluate((c) => {
      window.__masquer = (cache) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => cache });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (cache ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      window.__suivies = c;
    }, { logins: LISTE, page: 15, ...cfg });
    await barre(p, ['aube']);
    return p;
  };
  const revenir = (p) => p.evaluate(() => { window.__suivies.masquer = 0; window.__masquer(false); });
  const etat = async (p) => ({ ...(await compteurs(p)), ...(await releve(p)), roster: (await roster(p)).filter((l) => LISTE.includes(l)).length,
                               timbre: await p.evaluate(() => localStorage.getItem('tse:suiviests')),
                               bail: await p.evaluate(() => localStorage.getItem('tse:suiviesrun')),
                               cadre: await p.evaluate(() => !!document.querySelector('iframe[name="tse-suivies"]')) });
  const complet = (p, ms = 8_000) => attendre(p, () => (window.tse.panneau.rapport().relevesSuivies.dernier || {}).complet === true, ms);
  const ctx6 = await browser.newContext();
  const k1 = await seul({ masquer: 2, lent: { 3: 600 } }, ctx6);
  await attendre(k1, () => document.hidden, 6_000);
  await wait(k1, 2_600);   // bien au-delà des 1 500 ms sans chaîne nouvelle qui suffisaient à conclure
  const kPendant = await etat(k1);
  ok('k) onglet masqué après deux pages : le relevé n\'en conclut rien — il attend, n\'écrit aucun échec, et rend son bail aux autres onglets',
     kPendant.enCours === true && kPendant.lots === 2 && kPendant.cadre && kPendant.timbre === null && kPendant.bail === null,
     JSON.stringify(kPendant));
  await revenir(k1);
  await complet(k1);
  const kApres = await etat(k1);
  ok('k) …au retour il continue où il en était : la liste entière, sans recharger la page',
     kApres.dernier.complet === true && kApres.dernier.chaines === 40 && kApres.chargements === 1 && kApres.lots === 3
     && kApres.dernier.absenceMs >= 2_000 && kApres.dernier.interrompu === false && /^1:\d+:0$/.test(kApres.timbre || ''),
     JSON.stringify(kApres));
  await ctx6.close();

  /* La première page se fait attendre, et l'onglet se masque avant elle. Ni les
     3 s qu'on lui laisse, ni les 4 s du relevé entier — ici — ne courent
     pendant l'absence. */
  const PRESSEE = VARIANTE.replace(/SUIVIES_TIMEOUT:\s*12_000/, 'SUIVIES_TIMEOUT: 4_000');
  const ctx12 = await browser.newContext();
  const k2 = await seul({ lent: { 1: 4_200 } }, ctx12, PRESSEE);
  await attendre(k2, () => window.__suiviesChargements === 1, 6_000);
  await k2.evaluate(() => window.__masquer(true));
  await wait(k2, 3_300);
  await revenir(k2);
  await complet(k2);
  const kTot = await etat(k2);
  ok('k) …masqué avant même la première page : l\'absence ne compte ni dans son attente, ni dans la durée du relevé',
     PRESSEE !== VARIANTE && kTot.dernier.complet === true && kTot.dernier.absenceMs >= 3_000 && kTot.dernier.dureeMs > 4_000 && kTot.chargements === 1,
     JSON.stringify(kTot));
  await ctx12.close();

  /* ── l) PARTI TROP LONGTEMPS : LE CADRE EST RENDU, ET RIEN N'EST COMPTÉ ─────── */
  const ctx7 = await browser.newContext();
  const l1 = await seul({ masquer: 1 }, ctx7);
  await attendre(l1, () => document.hidden, 6_000);
  await attendre(l1, () => !document.querySelector('iframe[name="tse-suivies"]'), 8_000);
  await wait(l1, 900);     // au-delà du délai de départ : masqué, il ne repart pas
  const lPendant = await etat(l1);
  ok('l) masqué au-delà de sa patience : le cadre est retiré, les chaînes lues restent, et ce n\'est pas un échec',
     !lPendant.cadre && lPendant.dernier.arret === 'onglet masqué trop longtemps' && lPendant.dernier.interrompu === true
     && lPendant.roster === 15 && lPendant.timbre === null && lPendant.chargements === 1, JSON.stringify(lPendant));
  await revenir(l1);
  await complet(l1);
  const lApres = await etat(l1);
  ok('l) …au retour, il recommence de lui-même et va au bout',
     lApres.dernier.complet === true && lApres.roster === 40 && lApres.chargements === 2 && /^1:\d+:0$/.test(lApres.timbre || ''),
     JSON.stringify(lApres));
  await ctx7.close();

  /* ── m) UN AUTRE ONGLET LIT TOUT PENDANT L'ABSENCE ───────────────────────────── */
  const ctx8 = await browser.newContext();
  const m1 = await seul({ masquer: 1 }, ctx8);
  await attendre(m1, () => document.hidden, 6_000);
  await wait(m1, 700);
  const m2 = await onglet(ctx8);
  await forcer(m2, { logins: LISTE, page: 15 });
  const mTimbre = await m2.evaluate(() => localStorage.getItem('tse:suiviests'));
  await revenir(m1);
  await attendre(m1, () => !window.tse.panneau.rapport().relevesSuivies.enCours, 5_000);
  await wait(m1, 1_300);
  const mApres = await etat(m1);
  const mNote = await note(m1);
  ok('m) un autre onglet a tout lu entre-temps : celui-ci s\'arrête là, garde l\'horodatage de l\'autre, et n\'attend plus rien',
     mApres.dernier.arret === 'liste lue par une autre page' && mApres.timbre === mTimbre && /^1:\d+:0$/.test(mTimbre || '')
     && mApres.chargements === 1 && !mApres.cadre && mApres.roster === 40 && mNote === false, JSON.stringify({ mApres, mTimbre, mNote }));
  await ctx8.close();

  /* ── m bis) AU RETOUR, UN AUTRE ONGLET LIT LES ABONNEMENTS (4.33.0.19) ─────────
     Le bail rendu pendant l'absence laisse partir le relevé des abonnements,
     qui n'attend que lui. Au retour, le nôtre repartait aussitôt : deux
     applications Twitch cachées à la fois — ce que les cas h) et j) refusent au
     départ. Il attend la fin de l'autre, sans reprendre son bail, et sans rien
     compter comme un échec. */
  const ctx13 = await browser.newContext();
  const q1 = await seul({ masquer: 2 }, ctx13);
  await attendre(q1, () => document.hidden, 6_000);
  await wait(q1, 700);
  const abonnements = (p, oui) => p.evaluate((x) => (x ? localStorage.setItem('tse:subsrun', 'autre:' + Date.now()) : localStorage.removeItem('tse:subsrun')), oui);
  await abonnements(q1, true);
  await revenir(q1);
  await wait(q1, 1_700);
  const qPendant = await etat(q1);
  await abonnements(q1, false);
  await complet(q1);
  const qApres = await etat(q1);
  ok('m bis) au retour, les abonnements se lisent dans un autre onglet : le relevé attend son tour, sans rien demander ni reprendre son bail…',
     qPendant.enCours === true && qPendant.cadre && qPendant.lots === 2 && qPendant.bail === null && qPendant.timbre === null, JSON.stringify(qPendant));
  ok('m bis) …puis continue où il en était, jusqu\'au bout',
     qApres.dernier.complet === true && qApres.roster === 40 && qApres.chargements === 1 && qApres.lots === 3
     && qApres.dernier.absenceMs >= 2_300 && /^1:\d+:0$/.test(qApres.timbre || ''), JSON.stringify(qApres));
  await ctx13.close();

  /* Et s'ils n'en finissent pas : passé sa patience — quatre secondes ici —, il
     rend son cadre. Ce n'est pas un échec : il recommence après eux. */
  const ctx14 = await browser.newContext();
  const q2 = await seul({ masquer: 1 }, ctx14);
  await attendre(q2, () => document.hidden, 6_000);
  await wait(q2, 700);
  await abonnements(q2, true);
  await revenir(q2);
  await attendre(q2, () => !document.querySelector('iframe[name="tse-suivies"]'), 8_000);
  const qLong = await etat(q2);
  await abonnements(q2, false);
  await complet(q2);
  const qFin = await etat(q2);
  ok('m bis) …et s\'ils n\'en finissent pas, il rend son cadre, ne compte rien, et recommence après eux',
     !qLong.cadre && qLong.dernier.arret === 'relevé des abonnements en cours' && qLong.dernier.interrompu === true
     && qLong.timbre === null && qLong.roster === 15 && qLong.chargements === 1
     && qFin.dernier.complet === true && qFin.roster === 40 && qFin.chargements === 2, JSON.stringify({ qLong, qFin }));
  await ctx14.close();

  /* ── n) UNE SEULE RÉPONSE MANQUÉE, ET LA PAGE NE DEMANDE PLUS RIEN ─────────────
     Le relevé s'arrêtait à la première page, pour une demi-heure au moins. */
  const ctx9 = await browser.newContext();
  const n1 = await seul({ fige: { 1: 2 } }, ctx9);
  await attendre(n1, () => (window.tse.panneau.rapport().relevesSuivies.dernier || {}).arret === 'plus rien de neuf', 8_000);
  const nPendant = await etat(n1);
  const nNote = await note(n1);
  await complet(n1);
  const nApres = await etat(n1);
  ok('n) une réponse manquée arrête la page : le relevé se reprend dans la même page, et lit tout',
     nPendant.roster === 15 && nPendant.incompletsDeSuite === 1 && nNote === true
     && nApres.dernier.complet === true && nApres.roster === 40 && nApres.chargements === 2 && nApres.incompletsDeSuite === 0,
     JSON.stringify({ nPendant, nNote, nApres }));
  await ctx9.close();

  /* ── o) CE QUI NE TIENT PAS AU HASARD NE SE MARTÈLE PAS ──────────────────────── */
  const ctx10 = await browser.newContext();
  const o1 = await seul({ fige: { 1: 2, 2: 2, 3: 2 } }, ctx10);
  await attendre(o1, () => window.__suiviesChargements >= 2 && !window.tse.panneau.rapport().relevesSuivies.enCours, 14_000);
  await wait(o1, 1_300);
  const oMeme = await etat(o1);
  const oNote = await note(o1);
  ok('o) arrêté deux fois au même endroit : pas de troisième essai, et une demi-heure d\'attente — la reprise ne la double pas',
     oMeme.chargements === 2 && oMeme.roster === 15 && oMeme.incompletsDeSuite === 1
     && oMeme.prochainDansMs > 0.45 * H && oMeme.prochainDansMs <= 0.5 * H && oNote === false, JSON.stringify({ oMeme, oNote }));
  await ctx10.close();
  const ctx11 = await browser.newContext();
  const LONGUE = [...LISTE, ...Array.from({ length: 35 }, (_, i) => `suite_${String(i + 1).padStart(2, '0')}`)];
  const o2 = await seul({ logins: LONGUE, fige: { 1: 2, 2: 3, 3: 4 } }, ctx11);
  await attendre(o2, () => window.__suiviesChargements >= 3 && !window.tse.panneau.rapport().relevesSuivies.enCours, 18_000);
  await wait(o2, 1_300);
  const oLoin = await etat(o2);
  ok('o) …et même en avançant un peu à chaque fois, deux reprises au plus dans une page',
     oLoin.chargements === 3 && oLoin.dernier.chaines === 45 && oLoin.incompletsDeSuite === 1, JSON.stringify(oLoin));
  await ctx11.close();
});

/* ═════════ LE DÉPLIAGE DE LA LISTE SUIVIE (4.25.0.6) ══════════════════════
   DEMANDÉ AINSI : « toutes les cartes en live dépliées, mais pas les chaînes
   hors ligne visibles ; optimise au mieux le temps que ça prend ». Jusqu'à la
   4.25.0.5, un clic sur « Afficher plus » par balayage, jusqu'au bout de la
   liste — et le bouton du décor était inerte : rien ne l'éprouvait. Le décor
   rend désormais la liste comme Twitch (cf. `__listeSuivie`) : les directes
   d'abord, douze au chargement, douze par clic, d'un seul rendu, ou après un
   délai comme s'il fallait aller chercher la suite.
   MESURÉ sur ce modèle, aux constantes de la production (cent chaînes, vingt-
   quatre en direct) : huit clics, cent cartes et le voile à 4 s avant ; deux
   clics, trente-six cartes et le voile à 2,2 s après. Ce scénario-ci tient le
   comportement ; les durées, accélérées au banc, n'y sont pas jugées. */
scenario('210. Le dépliage de la liste suivie — en rafale, jusqu\'aux directes, sans une hors-ligne à l\'écran', async () => {

  // Installe le modèle, et relève à chaque clic l'instant et le nombre de balayages faits.
  const monterListe = async (page, o) => {
    await page.evaluate((opts) => {
      window.__clicsVus = [];
      const n = window.__listeSuivie(opts);
      document.querySelector('#side-nav [data-a-target="side-nav-show-more-button"]')?.addEventListener('click', () => {
        window.__clicsVus.push({ t: performance.now(), balayages: window.tse.panneau.rapport().page.balayages.total });
      });
      return n;
    }, o);
  };
  const etat = (page) => page.evaluate(() => {
    const cartes = [...document.querySelectorAll('#cards .side-nav-card')];
    const horsLigne = cartes.filter((c) => c.querySelector('.side-nav-card__avatar--offline'));
    const rap = window.tse.panneau.rapport();
    return { clics: window.__plusClics, rendues: cartes.length, montrees: window.__listeMontree(),
             directsVisibles: cartes.filter((c) => !c.querySelector('.side-nav-card__avatar--offline')
                                                   && getComputedStyle(c).display !== 'none').length,
             horsLigneVisibles: horsLigne.filter((c) => getComputedStyle(c).display !== 'none').length,
             bouton: (() => { const b = document.querySelector('#side-nav [data-a-target="side-nav-show-more-button"]');
                              return b ? getComputedStyle(b).display : 'absent'; })(),
             depliage: rap.page.depliage, journal: (rap.journaux?.cycles || []).map((e) => `${e.evt} ${e.detail}`),
             voile: document.body.classList.contains('tse-loading'), clicsVus: window.__clicsVus };
  });

  /* ── a) VINGT-QUATRE DIRECTES SUR CENT, RENDU IMMÉDIAT ─────────────────────
     Deux clics, en rafale — aucun balayage entre eux —, et l'arrêt au pas qui
     porte la première hors-ligne : trente-six cartes, et non cent. */
  const pa = await fresh();
  await monterListe(pa, { directs: 24, horsLigne: 76, initial: 12, pas: 12 });
  await attendre(pa, () => !document.body.classList.contains('tse-loading'), 6_000);
  await wait(pa, 300);
  const a = await etat(pa);
  ok('a) vingt-quatre directes sur cent : deux clics, en rafale — sans un balayage entre eux —, trente-six cartes rendues',
     a.clics === 2 && a.rendues === 36 && a.clicsVus.length === 2 && a.clicsVus[1].balayages === a.clicsVus[0].balayages,
     JSON.stringify({ clics: a.clics, rendues: a.rendues, clicsVus: a.clicsVus }));
  ok('a) …toutes les directes à l\'écran, aucune hors-ligne, et « Afficher plus » caché',
     a.directsVisibles === 24 && a.horsLigneVisibles === 0 && a.bouton === 'none', JSON.stringify(a));
  /* Un pas rendu dans le clic même est compté au retour du clic, sans
     attendre : l'observateur posé après le clic ne verrait jamais sa
     mutation, et chaque clic attendait la suivante — celle du balayage (des
     clics espacés de 20 à 290 ms aux constantes de la production, mesuré). */
  ok('a) …chaque clic libéré par le pas déjà rendu à son retour — rien d\'attendu',
     a.depliage.rendus?.auClic === 2 && a.depliage.rendus?.observes === 0 && a.depliage.rendus?.delai === 0,
     JSON.stringify(a.depliage));
  ok('a) …le rapport dit la rafale et son arrêt, l\'ordre de Twitch tenu, et le journal du voile l\'étape',
     a.depliage.clics === 2 && a.depliage.rafales === 1 && a.depliage.arret === 'directs tous rendus'
     && a.depliage.directsApresHorsLigne === 0 && a.depliage.horsLigne === 12
     && a.journal.some((x) => x === 'dépliage 12 → 36 cartes · 2 clic(s) · directs tous rendus')
     && a.journal.some((x) => /^peuplée \d+ carte\(s\)$/.test(x)) && a.journal.includes('verrou origines posé'),
     JSON.stringify({ depliage: a.depliage, journal: a.journal }));

  /* ── b) UNE CHAÎNE QUI PASSE EN DIRECT ─────────────────────────────────────
     Les douze hors-ligne rendues passent en direct : plus aucune hors-ligne
     n'est rendue, le bouton est là — la liste se redéplie d'un pas, et
     s'arrête de nouveau à la première hors-ligne. */
  await pa.evaluate(() => {
    for (const c of document.querySelectorAll('#cards .side-nav-card')) {
      const l = c.querySelector('a[href]').getAttribute('href').slice(1);
      if (c.querySelector('.side-nav-card__avatar--offline')) {
        window.__fx[l] = { id: 'tard-' + l, createdAt: new Date(Date.now() - 60_000).toISOString(), viewers: 50, game: 'G', tags: [] };
        window.__goLive(l);
      }
    }
  });
  await attendre(pa, () => window.__plusClics >= 3, 3_000);
  await wait(pa, 300);
  const b = await etat(pa);
  ok('b) les hors-ligne rendues passent en direct : un pas de plus, et l\'arrêt à la hors-ligne suivante',
     b.clics === 3 && b.rendues === 48 && b.horsLigneVisibles === 0 && b.directsVisibles === 36 && b.depliage.rafales === 2,
     JSON.stringify({ clics: b.clics, rendues: b.rendues, directs: b.directsVisibles, depliage: b.depliage }));
  await pa.close();

  /* ── c) TROIS DIRECTES : PAS UN CLIC ─────────────────────────────────────── */
  const pc = await fresh();
  await monterListe(pc, { directs: 3, horsLigne: 97, initial: 12, pas: 12 });
  await attendre(pc, () => !document.body.classList.contains('tse-loading'), 6_000);
  await wait(pc, 300);
  const c = await etat(pc);
  ok('c) trois directes : la première hors-ligne est déjà rendue — pas un clic, douze cartes, les trois directes seules à l\'écran',
     c.clics === 0 && c.rendues === 12 && c.directsVisibles === 3 && c.horsLigneVisibles === 0 && c.depliage.arret === 'directs tous rendus',
     JSON.stringify({ clics: c.clics, rendues: c.rendues, directs: c.directsVisibles, depliage: c.depliage }));
  await pc.close();

  /* ── d) UN RENDU QUI TARDE ─────────────────────────────────────────────────
     Chaque pas arrive 300 ms après son clic, comme s'il fallait le chercher :
     la rafale l'attend, clic par clic — le rapport dit deux rendus observés et
     au moins deux fois 300 ms d'attente —, et aucune hors-ligne ne paraît — pas
     même le temps d'un balayage. MESURÉ avant la 4.25.0.6 sur ce cas, voile
     accéléré : cinquante-deux cartes hors ligne affichées après la levée. */
  const pd = await fresh();
  await pd.evaluate(() => {
    window.__eclairs = 0;
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) {
        if (n.nodeType === 1 && n.matches?.('.side-nav-card') && n.querySelector('.side-nav-card__avatar--offline')
            && getComputedStyle(n).display !== 'none') window.__eclairs += 1;
      }
    }).observe(document.getElementById('cards'), { childList: true });
  });
  await monterListe(pd, { directs: 24, horsLigne: 76, initial: 12, pas: 12, delai: 300 });
  await attendre(pd, () => window.__listeMontree() >= 36, 6_000);
  await wait(pd, 600);
  const d = await etat(pd);
  const eclairs = await pd.evaluate(() => window.__eclairs);
  ok('d) un rendu qui tarde : la rafale attend chaque pas, s\'arrête à trente-six cartes, et aucune hors-ligne ne paraît jamais',
     d.clics === 2 && d.rendues === 36 && eclairs === 0 && d.horsLigneVisibles === 0 && d.directsVisibles === 24 && d.depliage.rafales === 1
     /* Au moins deux fois 300 ms, moins le temps du clic lui-même : la mesure
        part APRÈS `click()`, quand le minuteur du faux Twitch, lui, est armé
        PENDANT. Sous la charge du banc complet, ce clic a pris plus de cinq
        millisecondes (589 mesurées) : la marge est de vingt-cinq par pas. */
     && d.depliage.rendus?.observes === 2 && d.depliage.attenteMs >= 550,
     JSON.stringify({ clics: d.clics, rendues: d.rendues, eclairs, depliage: d.depliage }));
  await pd.close();

  /* ── e) UN CLIC SANS EFFET ─────────────────────────────────────────────────
     Le bouton du décor, sans le modèle, ne fait rien : un clic, dit sans
     effet ; pas d'autre tant que la liste ne change pas ; un autre quand elle
     change. */
  const pe = await fresh();
  await pe.evaluate(() => {
    window.__clicsInertes = 0;
    document.querySelector('#side-nav [data-a-target="side-nav-show-more-button"]')
      .addEventListener('click', () => { window.__clicsInertes += 1; });
    const iso = new Date(Date.now() - 3_600_000).toISOString();
    window.__fx = { inerte1: { id: 'i1', createdAt: iso, viewers: 900, game: 'G', tags: [] } };
    window.__addCard('inerte1', 'G', '900');
  });
  await attendre(pe, () => window.__clicsInertes >= 1, 4_000);
  await wait(pe, 2_500);
  const e1 = await pe.evaluate(() => ({ clics: window.__clicsInertes, depliage: window.tse.panneau.rapport().page.depliage }));
  await pe.evaluate(() => {
    window.__fx.inerte2 = { id: 'i2', createdAt: new Date(Date.now() - 3_600_000).toISOString(), viewers: 800, game: 'G', tags: [] };
    window.__addCard('inerte2', 'G', '800');
  });
  await attendre(pe, () => window.__clicsInertes >= 2, 4_000);
  const e2 = await pe.evaluate(() => window.__clicsInertes);
  ok('e) un clic sans effet : dit au rapport, pas retenté tant que la liste ne change pas, retenté quand elle change',
     e1.clics === 1 && e1.depliage.sansEffet === 1 && e1.depliage.arret === 'clic sans effet' && e1.depliage.rendus?.delai === 1 && e2 === 2,
     JSON.stringify({ e1, e2 }));
  await pe.close();

  /* ── f) SI TWITCH RANGEAIT AUTREMENT ───────────────────────────────────────
     Une directe rangée après douze hors-ligne : le dépliage s'arrête avant
     elle. Le filet existe — elle est suivie, on la sait en direct : une carte
     en avance l'affiche, sans qu'aucune hors-ligne ne paraisse. */
  const pf = await fresh();
  const ordre = [...Array.from({ length: 12 }, (_, i) => ({ login: 'tete' + String(i).padStart(2, '0'), live: true })),
                 ...Array.from({ length: 12 }, (_, i) => ({ login: 'creux' + String(i).padStart(2, '0'), live: false })),
                 { login: 'tardive', live: true },
                 ...Array.from({ length: 20 }, (_, i) => ({ login: 'fond' + String(i).padStart(2, '0'), live: false }))];
  await pf.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('tse:roster') || '{}');
    o.tardive = Date.now();
    localStorage.setItem('tse:roster', JSON.stringify(o));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:roster', newValue: JSON.stringify(o) }));
  });
  await monterListe(pf, { ordre, initial: 12, pas: 12 });
  await attendre(pf, () => !!document.querySelector('.side-nav-card[data-tse-synthetic="true"] a[href="/tardive"]'), 8_000);
  const f = await pf.evaluate(() => ({
    clics: window.__plusClics, montrees: window.__listeMontree(),
    tardive: (() => { const x = document.querySelector('.side-nav-card[data-tse-synthetic="true"] a[href="/tardive"]');
                      return x ? getComputedStyle(x.closest('.side-nav-card')).display : null; })(),
    horsLigneVisibles: [...document.querySelectorAll('#cards .side-nav-card')]
      .filter((c) => c.querySelector('.side-nav-card__avatar--offline') && getComputedStyle(c).display !== 'none').length }));
  ok('f) une directe rangée après les hors-ligne : le dépliage s\'arrête avant elle, et une carte en avance l\'affiche',
     f.clics === 1 && f.montrees === 24 && f.tardive !== null && f.tardive !== 'none' && f.horsLigneVisibles === 0,
     JSON.stringify(f));
  await pf.close();

  /* ── g) L'ORDRE DE TWITCH, VÉRIFIÉ AU PASSAGE ──────────────────────────────
     Une directe glissée entre deux hors-ligne d'un même pas : rendue, donc à
     l'écran — et le rapport le compte, c'est le signe qu'il faudrait revoir
     l'arrêt au premier hors-ligne. */
  const pg = await fresh();
  const ordreG = [...Array.from({ length: 12 }, (_, i) => ({ login: 'avant' + String(i).padStart(2, '0'), live: true })),
                  ...Array.from({ length: 6 }, (_, i) => ({ login: 'trou' + i, live: false })),
                  { login: 'glissee', live: true },
                  ...Array.from({ length: 30 }, (_, i) => ({ login: 'apres' + String(i).padStart(2, '0'), live: false }))];
  await monterListe(pg, { ordre: ordreG, initial: 12, pas: 12 });
  await attendre(pg, () => window.__plusClics >= 1 && window.__listeMontree() >= 24, 4_000);
  await wait(pg, 400);
  const g = await etat(pg);
  ok('g) une directe glissée entre deux hors-ligne d\'un même pas : à l\'écran, et comptée au rapport',
     g.clics === 1 && g.rendues === 24 && g.directsVisibles === 13 && g.depliage.directsApresHorsLigne === 1,
     JSON.stringify({ clics: g.clics, rendues: g.rendues, directs: g.directsVisibles, depliage: g.depliage }));
  await pg.close();
});

scenario('236. La barre qui glisse — chaque carte part d\'où elle était, l\'arrivée se pose après, rien sous le voile (4.33.0.12)', async () => {
  /* LE SIGNALEMENT : « lorsque la sidebar s'actualise, il n'y a pas
     d'animation […] une animation progressive et discrète ». Le balayage
     rangeait la barre d'un coup. Trois volets :
       — le banc ordinaire, durées à zéro (cf. build.mjs) : ce que le plan
         décide, compté au rapport — ce qui part, ce qui arrive, ce qui ne
         s'anime pas et pourquoi ;
       — les durées de production, les relevés à 100 ms : les trajets eux-
         mêmes, à chaque image, à travers des balayages qui tombent en plein
         vol ; la section qui glisse sans que ses cartes refassent son
         trajet ; l'arrivée qui attend que la place s'ouvre ;
       — le réveil de production : le curseur ▶ de la salle suit sa barre,
         et un placement rejoué en plein trajet vise la place d'arrivée. */
  const DUREES = Object.fromEntries(['BARRE_GLISSE_MS', 'BARRE_ENTREE_MS', 'BARRE_ENTREE_DELAI_MS']
    .map((k) => [k, Number(new RegExp(`${k}:\\s*(\\d+)`).exec(readFileSync(join(RACINE, 'content.js'), 'utf8'))[1])]));
  const decor = (page, avecVoisins = true) => page.evaluate((voisins) => {
    const h = new Date(Date.now() - 1800_000).toISOString();
    const f = (id, v, game) => ({ id, createdAt: h, viewers: v, game, tags: [] });
    window.__fx = { haut: f('id-g1', 3000, 'Just Chatting'), milieu: f('id-g2', 2000, 'Valheim'),
                    bas: f('id-g3', 1000, 'Just Chatting'), voisin: f('id-g4', 800, 'Just Chatting') };
    window.__addCard('haut', 'Just Chatting', '3 000');
    window.__addCard('milieu', 'Valheim', '2 000');
    window.__addCard('bas', 'Just Chatting', '1 000');
    if (voisins) window.__addReco('voisin', 'Just Chatting', '800');
  }, avecVoisins);
  const pret = (page, logins) => attendre(page, (ls) => !document.body.classList.contains('tse-loading')
    && ls.every((l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"] .tse-uptime`)), 15_000, logins);
  const mvt = (page) => page.evaluate(() => window.tse.panneau.rapport().page.mouvement);
  const ordre = (page) => page.evaluate(() => [...document.querySelectorAll('#cards .side-nav-card')]
    .filter((c) => c.getClientRects().length).map((c) => c.dataset.tseLogin));
  const pasDe = (page) => page.evaluate(() => {
    const c = [...document.querySelectorAll('#cards .side-nav-card')].filter((x) => x.getClientRects().length);
    return c[1].getBoundingClientRect().top - c[0].getBoundingClientRect().top;
  });
  const choisir = (page, dd, val) => page.evaluate(([id, v]) => {
    const opt = [...document.querySelectorAll(`${id} .tse-dd-opt`)].find((o) => (o.dataset.value || '') === v);
    if (!opt) throw new Error('option absente : ' + JSON.stringify(v));
    opt.selected = true; opt.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
  }, [dd, val]);
  const attendreOption = (page, dd, val) => attendre(page, ([id, v]) =>
    [...document.querySelectorAll(`${id} .tse-dd-opt`)].some((o) => (o.dataset.value || '') === v), 9000, [dd, val]);

  /* ── I. LE PLAN, AU BANC ORDINAIRE ─────────────────────────────────────── */
  {
    const page = await fresh();
    await decor(page);
    await pret(page, ['haut', 'milieu', 'bas', 'voisin']);
    await wait(page, 400);
    const m0 = await mvt(page);
    ok('a) sous le voile, rien ne part — et une liste posée ne bouge pas : aucun trajet, aucune arrivée',
       (m0.retenus.voile || 0) >= 1 && m0.releves >= 1 && m0.glisses === 0 && m0.entrees === 0,
       JSON.stringify(m0));

    // Le tri choisi d'un clic : l'ordre alphabétique, puis le retour aux spectateurs.
    const trier = (mode) => page.evaluate((m) => document.querySelector(`#tse-sort-row button[data-tse-sort-mode="${m}"]`).click(), mode);
    await trier('alpha');
    await attendre(page, () => [...document.querySelectorAll('#cards .side-nav-card')][0]?.dataset.tseLogin === 'bas', 5000);
    await wait(page, 300);
    const t1 = await mvt(page);
    await trier('viewers');
    await attendre(page, () => [...document.querySelectorAll('#cards .side-nav-card')][0]?.dataset.tseLogin === 'haut', 5000);
    await wait(page, 300);
    const t2 = await mvt(page);
    ok('…le tri choisi d\'un clic glisse aussi : trois trajets vers l\'ordre alphabétique, trois pour en revenir',
       t1.glisses - m0.glisses === 3 && t2.glisses - t1.glisses === 3 && t2.entrees === m0.entrees,
       JSON.stringify({ m0, t1, t2 }));

    const pas = await pasDe(page);
    await page.evaluate(() => { window.__fx.bas.viewers = 5000; });
    await attendre(page, () => [...document.querySelectorAll('#cards .side-nav-card')][0]?.dataset.tseLogin === 'bas', 9000);
    await wait(page, 300);
    const m1 = await mvt(page);
    ok('b) « bas » passe en tête : trois trajets — elle monte de deux places, les deux autres descendent d\'une —, aucune arrivée',
       JSON.stringify(await ordre(page)) === '["bas","haut","milieu"]'
       && m1.glisses - t2.glisses === 3 && m1.entrees === t2.entrees
       && Math.abs(m1.dernier.plusLong - 2 * pas) <= 1,
       JSON.stringify({ t2, m1, pas }));

    // « milieu » coupe, puis revient : une carte qui part, puis une qui arrive.
    const garde = await page.evaluate(() => { const f = window.__fx.milieu; window.__fx.milieu = null; return f; });
    await attendre(page, () => !document.querySelector('.side-nav-card[data-tse-login="milieu"]').getClientRects().length, 9000);
    await wait(page, 300);
    const m2 = await mvt(page);
    await page.evaluate((f) => { window.__fx.milieu = f; }, garde);
    await attendre(page, () => document.querySelector('.side-nav-card[data-tse-login="milieu"]').getClientRects().length > 0, 9000);
    await wait(page, 300);
    const m3 = await mvt(page);
    ok('c) une chaîne qui revient ARRIVE — une arrivée, une seule ; celle qui coupe n\'en est pas une, et la section d\'en dessous remonte puis redescend',
       m2.entrees === m1.entrees && m2.glisses - m1.glisses === 1
       && m3.entrees - m2.entrees === 1 && m3.dernier.entrees === 1 && m3.glisses - m2.glisses === 1,
       JSON.stringify({ m1, m2, m3 }));

    /* Un filtre efface la section des recommandées ENTIÈRE ; retiré, elle
       reparaît et fond d'un bloc — sa carte ne fond pas une seconde fois. Deux
       arrivées : « milieu », hors de la catégorie, et la section. */
    await attendreOption(page, '#tse-cat-dd', 'Just Chatting');
    await choisir(page, '#tse-cat-dd', 'Just Chatting');
    await attendre(page, () => !document.getElementById('reco').getClientRects().length, 5000);
    await wait(page, 300);
    const s1 = await mvt(page);
    await choisir(page, '#tse-cat-dd', '');
    await attendre(page, () => document.getElementById('reco').getClientRects().length > 0, 5000);
    await wait(page, 300);
    const s2 = await mvt(page);
    ok('…une section qui reparaît fond d\'un bloc : deux arrivées, « milieu » et la section — pas sa carte en plus',
       s2.entrees - s1.entrees === 2 && s2.dernier.entrees === 2, JSON.stringify({ s1, s2 }));

    /* DEUX CHAÎNES QUI COUPENT DANS LA MÊME RÉPONSE : un seul relevé pour les
       deux. La section d'en dessous remonte de DEUX places d'un trajet — un
       second relevé, pris après la première coupure, n'en verrait qu'une, et
       la première place se refermerait d'un bond. Puis les deux reviennent. */
    const gardes = await page.evaluate(() => {
      const g = { haut: window.__fx.haut, milieu: window.__fx.milieu };
      window.__fx.haut = null; window.__fx.milieu = null;
      return g;
    });
    await attendre(page, () => ['haut', 'milieu'].every((l) =>
      !document.querySelector(`.side-nav-card[data-tse-login="${l}"]`).getClientRects().length), 9000);
    await wait(page, 300);
    const d1 = await mvt(page);
    await page.evaluate((g) => Object.assign(window.__fx, g), gardes);
    await attendre(page, () => ['haut', 'milieu'].every((l) =>
      document.querySelector(`.side-nav-card[data-tse-login="${l}"]`).getClientRects().length > 0), 9000);
    await wait(page, 300);
    const d2 = await mvt(page);
    ok('…deux chaînes qui coupent dans la même réponse : un seul relevé — la section remonte de deux places d\'un trajet ; revenues, deux arrivées',
       d1.glisses - s2.glisses === 1 && Math.abs(d1.dernier.plusLong - 2 * pas) <= 1
       && d2.entrees - d1.entrees === 2 && d2.dernier.entrees === 2,
       JSON.stringify({ s2, d1, d2, pas }));

    // Cinq chaînes de plus, de la catégorie de « milieu » : un filtre en efface six sur neuf.
    await page.evaluate(() => {
      const h = new Date(Date.now() - 1800_000).toISOString();
      for (let i = 1; i <= 5; i++) {
        window.__fx['val' + i] = { id: 'id-v' + i, createdAt: h, viewers: 100 - i, game: 'Valheim', tags: [] };
        window.__addCard('val' + i, 'Valheim', String(100 - i));
      }
    });
    await pret(page, ['val1', 'val2', 'val3', 'val4', 'val5']);
    await wait(page, 300);
    await choisir(page, '#tse-cat-dd', 'Just Chatting');
    await attendre(page, () => !document.querySelector('.side-nav-card[data-tse-login="val1"]').getClientRects().length, 5000);
    await wait(page, 300);
    const m4 = await mvt(page);
    await choisir(page, '#tse-cat-dd', '');
    await attendre(page, () => document.querySelector('.side-nav-card[data-tse-login="val1"]').getClientRects().length > 0, 5000);
    await wait(page, 300);
    const m5 = await mvt(page);
    ok('d) six cartes qui reviennent d\'un coup sur neuf, au filtre retiré : un repeuplement, pas une actualisation — rien ne part',
       m5.entrees === m4.entrees && (m5.retenus.repeuplement || 0) - (m4.retenus.repeuplement || 0) >= 1,
       JSON.stringify({ m4, m5 }));

    const g0 = await mvt(page);
    await page.evaluate(() => { document.getElementById('side-nav').style.width = '320px'; });
    await attendre(page, (n) => (window.tse.panneau.rapport().page.mouvement.retenus.largeur || 0) > n, 5000,
      g0.retenus.largeur || 0);
    const g1 = await mvt(page);
    ok('e) la barre qui change de largeur : tout bouge, rien n\'a de sens à suivre — rien ne part',
       (g1.retenus.largeur || 0) > (g0.retenus.largeur || 0) && g1.glisses === g0.glisses && g1.entrees === g0.entrees,
       JSON.stringify({ g0, g1 }));

    // Le retour de Top Chaînes : la liste suivie revient entière — une autre liste.
    await page.evaluate(() => {
      window.__cats = [{ name: 'g1', viewers: 90_000, streams: [
        { login: 'alpha', viewers: 50_000 }, { login: 'bravo', viewers: 30_000 }] }];
    });
    const mode = (m) => page.evaluate((x) => document.querySelector(`#tse-mode-row [data-tse-mode="${x}"]`).click(), m);
    await mode('global');
    await attendre(page, () => document.body.classList.contains('tse-global-ready')
      && !document.body.classList.contains('tse-loading'), 9000);
    await wait(page, 400);
    const b0 = await mvt(page);
    await mode('followed');
    await attendre(page, () => !document.body.classList.contains('tse-global-ready')
      && document.querySelector('.side-nav-card[data-tse-login="haut"]').getClientRects().length > 0, 9000);
    await wait(page, 400);
    const b1 = await mvt(page);
    ok('…ni le balayage qui suit une bascule de mode : la liste suivie revient d\'un coup, sans arrivées',
       (b1.retenus.mode || 0) > (b0.retenus.mode || 0) && b1.entrees === b0.entrees,
       JSON.stringify({ b0, b1 }));
    await page.close();
  }

  /* ── II. LES TRAJETS, AUX DURÉES DE PRODUCTION ─────────────────────────── */
  {
    const { page, ratees } = await pageVariante([
      [/BARRE_GLISSE_MS:\s*0\b/, `BARRE_GLISSE_MS: ${DUREES.BARRE_GLISSE_MS}`],
      [/BARRE_ENTREE_MS:\s*0\b/, `BARRE_ENTREE_MS: ${DUREES.BARRE_ENTREE_MS}`],
    ]);
    await decor(page);
    await pret(page, ['haut', 'milieu', 'bas', 'voisin']);
    await wait(page, 400);
    const pas = await pasDe(page);
    /* LE RELEVÉ À CHAQUE IMAGE : la position À L'ÉCRAN de chaque carte, de la
       section « Chaînes live », et l'opacité de « milieu » ; et les
       animations en cours sur chacune, avec leurs images-clés. Les relevés à
       100 ms font tomber trois balayages dans chaque trajet. */
    const filmer = (ms) => page.evaluate((duree) => new Promise((fin) => {
      const el = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
      const reco = document.getElementById('reco').closest('.side-nav-section');
      const images = [];
      const t0 = performance.now();
      const anims = (x) => x.getAnimations().filter((a) => a instanceof CSSAnimation === false
        && a instanceof CSSTransition === false).map((a) => ({
          props: [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)
            .filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p))))].sort(),
          debut: a.effect.getKeyframes()[0], duree: a.effect.getTiming().duration,
          delai: a.effect.getTiming().delay, courbe: a.effect.getTiming().easing,
          remplissage: a.effect.getTiming().fill, ou: Math.round(Number(a.currentTime) * 10) / 10 }));
      const pas = () => {
        const t = performance.now() - t0;
        // `tl` : l'horloge des animations, celle de l'image ; `ou`, plus haut : où en est chacune.
        const im = { t: Math.round(t), tl: Math.round(document.timeline.currentTime * 10) / 10 };
        for (const l of ['haut', 'milieu', 'bas', 'voisin']) {
          const c = el(l);
          const r = c && c.getClientRects().length ? c.getBoundingClientRect() : null;
          im[l] = r ? Math.round(r.top * 10) / 10 : null;
          im[l + 'A'] = c ? anims(c) : [];
        }
        im.recoY = Math.round(reco.getBoundingClientRect().top * 10) / 10;
        im.recoA = anims(reco);
        const m = el('milieu');
        im.opMilieu = m ? Number(getComputedStyle(m).opacity) : null;
        images.push(im);
        if (t < duree) requestAnimationFrame(pas); else fin(images);
      };
      requestAnimationFrame(pas);
    }), ms);

    // f) « bas » passe en tête.
    const film1 = filmer(4000);
    await page.evaluate(() => { window.__fx.bas.viewers = 5000; });
    const f1 = await film1;
    const vol = f1.filter((im) => im.basA.length);
    const premiere = vol[0];
    const basY = f1.map((im) => im.bas);
    const monte = basY.every((y, i) => i === 0 || y <= basY[i - 1] + 0.5);
    /* LE TRAJET SE JUGE SUR SON HORLOGE, PAS SUR CELLE DE LA MACHINE. Une image
       sautée fait un grand pas à l'écran, et chaque reprise attend l'image
       d'après pour repartir : sous la charge, un bond de 54 px et 448 ms de
       trajet, l'extension intacte. Ce qui ne dépend pas de la charge : d'une
       image à l'autre, l'avancement ne recule pas — une relance repartirait de
       zéro —, et n'avance pas de plus que le temps passé — un bond, si ;
       l'envol fini, il vaut la durée entière, à une image près. */
    const D = DUREES.BARRE_GLISSE_MS;
    const i0 = f1.findIndex((im) => im.basA.length);
    const iFin = f1.findIndex((im, i) => i > i0 && !im.basA.length);
    const avance = f1.slice(i0, iFin).map((im) => ({ tl: im.tl, ou: im.basA[0].ou, y: im.bas }));
    avance.push({ tl: f1[iFin]?.tl, ou: D, y: f1[iFin]?.bas });
    const pasDeTrajet = avance.slice(1).map((x, i) => ({ de: Math.round((x.ou - avance[i].ou) * 10) / 10, en: Math.round((x.tl - avance[i].tl) * 10) / 10 }));
    ok('la variante porte les durées de production', ratees.length === 0, JSON.stringify(ratees));
    ok(`f) « bas » monte de deux places EN GLISSANT : un trajet « translate » seul, de +${2 * pas} px à 0, ${DUREES.BARRE_GLISSE_MS} ms, courbe cubic-bezier(0.2, 0, 0, 1)`,
       !!premiere && premiere.basA.length === 1 && JSON.stringify(premiere.basA[0].props) === '["translate"]'
       && /^0px\s+/.test(premiere.basA[0].debut.translate)
       && Math.abs(parseFloat(premiere.basA[0].debut.translate.split(/\s+/)[1]) - 2 * pas) <= 1
       && premiere.basA[0].duree === DUREES.BARRE_GLISSE_MS
       && premiere.basA[0].courbe === 'cubic-bezier(0.2, 0, 0, 1)',
       JSON.stringify(premiere || f1.slice(0, 3)));
    ok('…à l\'écran, d\'une traite : jamais en arrière, aucun bond d\'une image à l\'autre de plus d\'un tiers du trajet',
       i0 > 0 && iFin > i0 && monte && avance.length >= 3 && avance[0].ou <= D / 3 && avance[0].y > f1[iFin].bas + pas / 2
       && pasDeTrajet.every((x) => x.de <= x.en + 20), JSON.stringify({ avance, basY }));
    ok(`…et en ${DUREES.BARRE_GLISSE_MS} ms, pas davantage : les balayages tombés en plein vol l'ont REPRIS à l'instant où il en était, sans le relancer`,
       iFin > i0 && pasDeTrajet.every((x) => x.de >= -1) && f1.slice(iFin).every((im) => !im.basA.length && Math.abs(im.bas - f1[iFin].bas) < 0.5),
       JSON.stringify({ avance, rapport: await mvt(page) }));
    const haut1 = f1.find((im) => im.hautA.length)?.hautA[0];
    ok('…« haut » et « milieu » descendent d\'une place, chacune son trajet, de −pas à 0',
       !!haut1 && Math.abs(parseFloat(haut1.debut.translate.split(/\s+/)[1]) + pas) <= 1
       && f1.some((im) => im.milieuA.length && Math.abs(parseFloat(im.milieuA[0].debut.translate.split(/\s+/)[1]) + pas) <= 1),
       JSON.stringify(haut1));

    // g) « milieu » coupe : la section d'en dessous remonte, sa carte avec elle.
    const garde = await page.evaluate(() => { const f = window.__fx.milieu; window.__fx.milieu = null; return f; });
    const film2 = filmer(4000);
    const f2 = (await film2).filter((im, i, t) => i >= t.findIndex((x) => x.milieu === null) - 1);
    const recoVol = f2.find((im) => im.recoA.length);
    const voisinSeul = f2.filter((im) => im.voisinA.length);
    const ecartVoisin = f2.map((im) => Math.round((im.voisin - im.recoY) * 10) / 10);
    ok('g) « milieu » coupe : la section d\'en dessous remonte d\'une place en glissant — un trajet sur la section, de +pas à 0',
       !!recoVol && JSON.stringify(recoVol.recoA[0].props) === '["translate"]'
       && Math.abs(parseFloat(recoVol.recoA[0].debut.translate.split(/\s+/)[1]) - pas) <= 1,
       JSON.stringify(recoVol || f2.slice(0, 2)));
    ok('…et sa carte NE REFAIT PAS le trajet : aucun sur « voisin », qui reste à sa place DANS la section à chaque image',
       voisinSeul.length === 0 && ecartVoisin.every((e) => Math.abs(e - ecartVoisin[0]) <= 0.5),
       JSON.stringify({ voisinSeul: voisinSeul.slice(0, 2), ecartVoisin }));

    // h) « milieu » revient : elle ARRIVE, après que la place s'est ouverte.
    await wait(page, 400);
    const film3 = filmer(4000);
    await page.evaluate((f) => { window.__fx.milieu = f; }, garde);
    const f3 = (await film3).filter((im, i, t) => i >= t.findIndex((x) => x.milieu !== null) - 1);
    const vue = f3.findIndex((im) => im.milieu !== null);
    const arrivee = f3.find((im) => im.milieuA.length)?.milieuA[0];
    const ouvre = f3.find((im) => im.recoA.length)?.recoA[0];
    ok(`h) « milieu » arrive en fondu : l'opacité seule, de 0, ${DUREES.BARRE_ENTREE_MS} ms après ${DUREES.BARRE_ENTREE_DELAI_MS} ms d'attente, tenue à 0 pendant l'attente`,
       !!arrivee && JSON.stringify(arrivee.props) === '["opacity"]' && Number(arrivee.debut.opacity) === 0
       && arrivee.duree === DUREES.BARRE_ENTREE_MS && arrivee.delai === DUREES.BARRE_ENTREE_DELAI_MS
       && arrivee.remplissage === 'backwards',
       JSON.stringify(arrivee || f3.slice(vue, vue + 2)));
    const pendantAttente = f3.filter((im, i) => i >= vue && im.t - f3[vue].t < DUREES.BARRE_ENTREE_DELAI_MS - 30);
    ok('…invisible tant que la place s\'ouvre — la section d\'en dessous glisse vers le bas pendant ce temps —, puis pleinement visible',
       vue >= 0 && pendantAttente.length >= 1 && pendantAttente.every((im) => im.opMilieu === 0)
       && !!ouvre && Math.abs(parseFloat(ouvre.debut.translate.split(/\s+/)[1]) + pas) <= 1
       && f3[f3.length - 1].opMilieu === 1,
       JSON.stringify({ pendantAttente: pendantAttente.map((im) => [im.t, im.opMilieu]), ouvre, derniere: f3[f3.length - 1].opMilieu }));
    await wait(page, 300);
    const fin = await mvt(page);
    ok('…et tout est posé : plus rien en vol, et le rapport a compté des reprises en plein vol',
       fin.enVol === 0 && fin.repris >= 1, JSON.stringify(fin));
    await page.close();
  }

  /* ── III. LE CURSEUR SUIT SA BARRE, AU RÉVEIL DE PRODUCTION ──────────────── */
  {
    const { page, ratees } = await pageVariante([
      [/BARRE_GLISSE_MS:\s*0\b/, `BARRE_GLISSE_MS: ${DUREES.BARRE_GLISSE_MS}`],
      [/BARRE_ENTREE_MS:\s*0\b/, `BARRE_ENTREE_MS: ${DUREES.BARRE_ENTREE_MS}`],
      [/REFRESH_TICK:\s*100\b/, 'REFRESH_TICK:   2_000'],
    ]);
    await page.addStyleTag({ content: '#side-nav { width: 240px; overflow-x: hidden; }' });
    await page.evaluate(() => {
      const h = new Date(Date.now() - 1800_000).toISOString();
      const c = (id, v) => ({ id, createdAt: h, viewers: v, game: 'Valheim', tags: [] });
      window.__fx = { solo: c('7801', 20000), duo1: c('7811', 5000), duo2: c('7812', 4900) };
      const duo = [['7811', 'duo1', 5000], ['7812', 'duo2', 4900]]
        .map(([id, login, viewers]) => ({ id, login, viewers, combined: 9900 }));
      window.__gs = {};
      for (const g of duo) window.__gs[g.id] = { hostId: '7811', hostLogin: 'duo1', guests: duo };
      window.__addCard('solo', 'Valheim', '20 000');
      window.__addCard('duo1', 'Valheim', '9,9 k');
      window.__addCard('duo2', 'Valheim', '9,9 k');
    });
    await attendre(page, () => !document.body.classList.contains('tse-loading')
      && document.querySelectorAll('#tse-noeuds .tse-noeud').length === 1
      && [...document.querySelectorAll('#cards .side-nav-card')][0]?.dataset.tseLogin === 'solo', 15_000);
    await wait(page, 500);
    /* À chaque image : le milieu de la barre du duo, tel qu'il est À L'ÉCRAN,
       et celui de la gélule. Et, 170 ms après le changement d'ordre — en
       plein trajet, sans balayage —, un placement rejoué : le changement de
       thème le rejoue (cf. noeudsSalle, l'observateur de data-tse-theme). */
    const releve = await page.evaluate(() => new Promise((fin) => {
      const carte = (l) => document.querySelector(`.side-nav-card[data-tse-login="${l}"]`);
      const images = [];
      let t0 = null, rejoue = false;
      const pas = () => {
        const n = document.querySelector('#tse-noeuds .tse-noeud');
        const a = carte('duo1').getBoundingClientRect(), b = carte('duo2').getBoundingClientRect();
        const r = n.getBoundingClientRect();
        const premier = [...document.querySelectorAll('#cards .side-nav-card')][0]?.dataset.tseLogin;
        if (t0 === null && premier === 'duo1') t0 = performance.now();
        const t = t0 === null ? null : performance.now() - t0;
        if (t !== null && !rejoue && t >= 170) {
          rejoue = true;
          const h = document.documentElement;
          h.setAttribute('data-tse-theme', h.getAttribute('data-tse-theme') === 'light' ? 'dark' : 'light');
        }
        images.push({ t: t === null ? null : Math.round(t), barre: Math.round(((a.top + b.bottom) / 2) * 10) / 10,
                      noeud: Math.round(((r.top + r.bottom) / 2) * 10) / 10,
                      vole: carte('duo1').getAnimations().some((x) => !(x instanceof CSSAnimation) && !(x instanceof CSSTransition)) });
        if (t !== null && t > 900) fin(images); else requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
      window.__fx.solo.viewers = 1000;
    }));
    const apres = releve.filter((im) => im.t !== null);
    const enVol = apres.filter((im) => im.vole);
    const ecarts = enVol.map((im) => Math.abs(im.noeud - im.barre));
    ok('la variante porte les durées et un réveil lent', ratees.length === 0, JSON.stringify(ratees));
    ok('i) le duo monte d\'une place EN GLISSANT, et sa gélule avec lui : à chaque image du trajet, au milieu de sa barre à 1,5 px près',
       enVol.length >= 5 && ecarts.every((e) => e <= 1.5),
       JSON.stringify({ enVol: enVol.slice(0, 8), debut: apres.slice(0, 4), rapport: await mvt(page) }));
    const posee = apres[apres.length - 1];
    ok('…un placement rejoué EN PLEIN TRAJET vise la place d\'arrivée : le trajet fini, la gélule est au milieu de la barre posée',
       Math.abs(posee.noeud - posee.barre) <= 1.5 && !posee.vole, JSON.stringify(posee));
    await page.close();
  }
});
