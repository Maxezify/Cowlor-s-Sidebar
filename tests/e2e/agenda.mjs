// L'agenda des chaînes suivies : le relevé, puis la semaine dans le panneau.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, erreurDePage, RACINE } from '../support/banc.mjs';
import { browser } from '../support/navigateur.mjs';
import { PIXEL, fresh, pageVariante, hebergerPanneau } from '../support/pages.mjs';

/* ═════════ L'AGENDA, CÔTÉ PAGE (4.25.0) ═════════════════════════════════════
   Ce que le module `agenda` de content.js promet, éprouvé contre le Twitch
   simulé de page.html — les trois opérations y sont servies d'après `__agenda`
   et `__fx`, et leurs refus s'y jouent un par un.

   LE JOURNAL EST CELUI DE LA PAGE, PAS CELUI DU PRODUIT. `fetch` est enveloppé
   après le chargement : chaque envoi de l'agenda y laisse ses opérations, leurs
   logins, sa forme de planning, son départ et son retour. C'est ce qui permet
   de compter les lots, de dire qu'un envoi n'est parti qu'après la réponse du
   précédent, et qu'une vue n'a rien demandé du tout. */
scenario('207. L\'agenda — à la demande, lot après lot, une requête à la fois, et rien qui reste', async () => {

  const outiller = () => {
    window.__agendaLog = [];
    const vraiFetch = window.fetch;
    window.fetch = async (url, opt) => {
      let corps = null;
      try { corps = JSON.parse(opt && opt.body); } catch { /* pas du JSON */ }
      const ag = Array.isArray(corps) && corps.some((o) => /^TseAgenda/.test((o && o.operationName) || ''));
      const e = ag ? { t0: Date.now(), t1: null, ops: corps.map((o) => ({
        nom: o.operationName, logins: (o.variables && o.variables.logins) || [], n: o.variables && o.variables.n,
        // Les jetons de lecture : les archives qu'ils visent, une par alias.
        ids: [...(o.query || '').matchAll(/videoPlaybackAccessToken\(id: "(\d+)"/g)].map((m) => m[1]),
        extras: ['broadcastIdentifier', 'resourceRestriction', 'self']
          .filter((x) => new RegExp('\\b' + x + '\\s*\\{').test(o.query || '')),
        forme: o.operationName !== 'TseAgendaProgramme' ? null
          : /segmentList\(first:/.test(o.query || '') ? 'segmentList(first)'
          : /segmentList\s*\{/.test(o.query || '') ? 'segmentList' : 'nextSegment' })) } : null;
      if (e) window.__agendaLog.push(e);
      try { return await vraiFetch(url, opt); } finally { if (e) e.t1 = Date.now(); }
    };
    // Ce que la page écrit dans son stockage, clé par clé.
    window.__ecrites = [];
    const vraiSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { window.__ecrites.push(String(k)); return vraiSet.call(this, k, v); };
    // Les semaines à minuit local, lundi en tête — celles du panneau en français.
    window.__w = (k = 0) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 * k);
      const f = new Date(d);
      f.setDate(f.getDate() + 7);
      return { debut: d.getTime(), fin: f.getTime() };
    };
    window.__quand = (k, j, h) => {
      const d = new Date(window.__w(k).debut);
      d.setDate(d.getDate() + j);
      d.setHours(h, 0, 0, 0);
      return d.getTime();
    };
    window.__semaine = (k, chaine = null) => window.tse.panneau('semaine', { ...window.__w(k), chaine });
  };

  /* LE DÉCOR. Des chaînes inventées, chacune pour une règle :
       zinc   — en direct, depuis la semaine en cours ; l'archive du direct
                s'ouvre vingt minutes après lui, et c'est son identifiant qui
                la reconnaît ; un créneau programmé qu'il a déjà commencé ;
       brume  — trois soirs la semaine dernière, dont le samedi qui finit à
                minuit vingt et une ; ses rediffusions réservées aux abonnés,
                sans restriction nommée — seul le jeton de lecture de la
                dernière le dit, comme sur le vrai Twitch ; la nuit du dimanche
                d'avant, finie le lundi ; un soir il y a trois semaines ; un
                autre il y a onze, plus vieux que tout ce que le panneau sait
                montrer ; un créneau programmé déjà passé ;
       cobalt — trente jours d'affilée : douze rediffusions ne remontent pas
                jusqu'à une semaine ancienne ; la dernière archive s'est
                arrêtée une heure avant le direct — seul l'identifiant dit
                qu'elle EST lui ; celle du jour 2 porte une restriction
                nommée, et elle seule ; le jeton de la dernière réserve la
                source et une qualité, pas toutes — elle reste ouverte ;
       dune   — un dernier direct sans archive, dont on ne sait que la fin, et
                que personne n'a vu commencer ;
       ether  — partie depuis longtemps, mais trois créneaux la semaine
                prochaine : un annulé, un ordinaire, un sans fin ;
       flux   — une chaîne que Twitch ne sert pas : il l'omet de chaque
                réponse, comme un compte suspendu, renommé ou fermé ;
       p01-24 — de quoi dépasser un lot de vingt-cinq ; p05 programmée lundi
                prochain, avant ether.
     Et, à la demande seulement : nuee, en direct, que la barre voit ; onde, en
     direct, que seul l'agenda voit (4.25.0.2).
     `dernier` est ce que Twitch sert sous `lastBroadcast` : la FIN du dernier
     direct, trois secondes après celle de son archive (cf. page.html). */
  const decor = (o) => {
    const H = 3_600_000, M = 60_000;
    const iso = (t) => new Date(t).toISOString();
    const q = window.__quand;
    const now = Date.now();
    const depuis = Math.max(now - 2 * H, Math.min(now - 1000, window.__w(0).debut + 60_000));
    const finDe = (debut, duree) => iso(debut + duree * 1000 + 3000);
    const A = {}, FX = {};
    FX.zinc = { id: 'z', sid: '700100', createdAt: iso(depuis), viewers: 5100, game: 'Minecraft', title: 'Zinc en direct', tags: [] };
    A.zinc = { nom: 'Zinc', titre: 'Zinc en direct', dernier: { id: '700098', fin: finDe(q(-1, 3, 19), 3 * 3600) },
      videos: [
        { id: '5003', titre: 'Zinc en direct', debut: iso(depuis + 20 * M), duree: 7180, vues: 12, jeu: 'Minecraft', diffusion: '700100' },
        { id: '5002', titre: 'Zinc — mardi', debut: iso(q(-1, 1, 19)), duree: 3 * 3600, vues: 51400, jeu: 'Minecraft', diffusion: '700097' },
        { id: '5001', titre: 'Zinc — jeudi', debut: iso(q(-1, 3, 19)), duree: 3 * 3600, vues: 1, jeu: 'Valorant', diffusion: '700098' } ],
      creneaux: [{ id: 'z-prog', debut: iso(depuis), fin: iso(depuis + 4 * H), titre: 'Zinc programmé', jeu: 'Minecraft' }] };
    FX.brume = null;
    A.brume = { nom: 'Brume', titre: 'Brume — samedi', dernier: { id: '710004', fin: finDe(q(-1, 5, 20), 4 * 3600 + 21 * 60) },
      videos: [
        { id: '6004', titre: 'Brume — samedi', debut: iso(q(-1, 5, 20)), duree: 4 * 3600 + 21 * 60, vues: 33400, jeu: 'Enshrouded',
          diffusion: '710004', verrouillee: true },
        { id: '6003', titre: 'Brume — jeudi', debut: iso(q(-1, 3, 20)), duree: 4 * 3600, vues: 27100, jeu: 'Enshrouded', diffusion: '710003' },
        { id: '6002', titre: 'Brume — mardi', debut: iso(q(-1, 1, 20)), duree: 4 * 3600, vues: 9000, jeu: 'Enshrouded', diffusion: '710002' },
        { id: '6005', titre: 'Brume — nuit de dimanche', debut: iso(q(-2, 6, 22)), duree: 4 * 3600, vues: 700, jeu: 'Enshrouded',
          diffusion: '710005' },
        { id: '6001', titre: 'Brume — ancienne', debut: iso(q(-3, 2, 20)), duree: 2 * 3600, vues: 800, jeu: 'Enshrouded', diffusion: '710001' },
        { id: '6000', titre: 'Brume — oubliée', debut: iso(q(-11, 2, 20)), duree: 2 * 3600, vues: 80, jeu: 'Enshrouded', diffusion: '710000' } ],
      creneaux: [{ id: 'b-passe', debut: iso(q(-1, 4, 12)), fin: iso(q(-1, 4, 14)), titre: 'Créneau passé' }] };
    FX.cobalt = null;
    A.cobalt = { nom: 'Cobalt', titre: 'Cobalt — jour 0', dernier: { id: '720000', fin: finDe(q(-1, 6, 18), 3 * 3600) },
      videos: Array.from({ length: 30 }, (_, i) => ({ id: String(7000 + i), titre: `Cobalt — jour ${i}`,
        debut: iso(q(-1, 6 - i, 18)), duree: 2 * 3600, vues: 100 + i, jeu: 'Elden Ring', diffusion: String(720000 + i),
        ...(i === 2 ? { abonnes: true } : {}), ...(i === 0 ? { debits: ['chunked', '720p60'] } : {}) })) };
    FX.dune = null;
    A.dune = { nom: 'Dune', titre: 'Dune sans archive', videos: [], dernier: { id: '730001', fin: iso(q(-1, 2, 23) + 30 * M) } };
    FX.ether = null;
    A.ether = { nom: 'Ether', titre: 'Ether — il y a longtemps', videos: [], dernier: { id: '740001', fin: iso(q(-3, -10, 20)) },
      creneaux: [
        { id: 'e-annule', debut: iso(q(1, 1, 20)), fin: iso(q(1, 1, 23)), titre: 'Annulé', jeu: 'Valorant', annule: true },
        { id: 'e-suite', debut: iso(q(1, 2, 20)), fin: iso(q(1, 2, 23)), titre: 'Suite de la série', jeu: 'Valorant' },
        { id: 'e-sansfin', debut: iso(q(1, 4, 18)), titre: 'Sans fin', jeu: 'Valorant' } ] };
    for (let i = 1; i <= 24; i++) {
      const l = 'p' + String(i).padStart(2, '0');
      FX[l] = null;
      A[l] = { dernier: { id: String(750000 + i), fin: iso(q(-3, -20, 12) - i * H) } };
    }
    A.p05.creneaux = [{ id: 'p05-prog', debut: iso(q(1, 0, 12)), fin: iso(q(1, 0, 14)), titre: 'Tôt la semaine prochaine' }];
    // En retard sur son créneau : commencé il y a une demi-heure, et pas en direct.
    if (o.retardataire) A.p06.creneaux = [{ id: 'p06-retard', debut: iso(now - 30 * M), fin: iso(now + 90 * M), titre: 'En retard' }];
    // En direct, et la barre le voit : la mémoire des directs en gardera l'origine.
    if (o.nuee) {
      FX.nuee = { id: 'n', sid: '760001', createdAt: iso(depuis), viewers: 300, game: 'Minecraft', title: 'Nuée en direct', tags: [] };
      A.nuee = { nom: 'Nuée', titre: 'Nuée en direct', videos: [], dernier: { id: '760000', fin: iso(q(-1, 2, 21)) } };
    }
    // Deux directs par jour depuis deux mois : cent vingt rediffusions (4.25.0.3).
    if (o.flot) {
      A.flot = { nom: 'Flot', titre: 'Flot', dernier: { id: '780000', fin: finDe(now - 4 * H, 3600) },
        videos: Array.from({ length: 120 }, (_, i) => ({ id: String(8000 + i), titre: `Flot ${i}`,
          debut: iso(now - 5 * H - i * 12 * H), duree: 3600, vues: 10, jeu: 'Minecraft', diffusion: String(780000 + i) })) };
    }
    // Des chaînes qui archivent, en nombre (4.25.0.4) : de quoi dépasser quinze jetons.
    for (let i = 1; i <= (o.archivees || 0); i++) {
      const l = 'p' + String(i).padStart(2, '0');
      A[l].videos = [{ id: String(9500 + i), titre: `${l} — archive`, debut: iso(q(-3, -20, 12) - i * H - 2 * H),
                       duree: 3600, vues: 1, diffusion: String(750000 + i) }];
    }
    /* Une archive d'hier, et onze d'il y a dix à onze semaines : la liste de
       douze est pleine, et ses onze plus vieilles s'en vont à la purge. */
    if (o.rare) {
      A.rare = { nom: 'Rare', titre: 'Rare', dernier: { id: '790000', fin: finDe(now - 26 * H, 3600) },
        videos: [{ id: '9900', titre: 'Rare — hier', debut: iso(now - 27 * H), duree: 3600, vues: 3, diffusion: '790000' },
          ...Array.from({ length: 11 }, (_, i) => ({ id: String(9901 + i), titre: `Rare — vieille ${i}`,
            debut: iso(now - (72 + i) * 24 * H), duree: 3600, vues: 3, diffusion: String(790001 + i) }))] };
    }
    /* Trois chaînes programmées lundi prochain (4.25.0.7) : l'une muette depuis
       cent vingt jours — le planning récurrent que Twitch garde d'une chaîne
       qui ne diffuse plus —, l'autre partie il y a quatre-vingts jours, la
       dernière qui n'a jamais diffusé. */
    if (o.muettes) {
      const prog = (l) => [{ id: l + '-prog', debut: iso(q(1, 0, 16)), fin: iso(q(1, 0, 18)), titre: 'Programmé', jeu: 'G' }];
      A.veteran = { nom: 'Veteran', titre: 'Veteran', videos: [], dernier: { id: '795001', fin: iso(now - 120 * 24 * H) },
                    creneaux: prog('veteran') };
      A.limite = { nom: 'Limite', titre: 'Limite', videos: [], dernier: { id: '795002', fin: iso(now - 80 * 24 * H) },
                   creneaux: prog('limite') };
      A.novice = { nom: 'Novice', titre: 'Novice', videos: [], creneaux: prog('novice') };
    }
    // En direct, et l'agenda seul le voit : la barre ne la connaît pas.
    if (o.onde) {
      A.onde = { nom: 'Onde', titre: 'Onde en direct', videos: [], dernier: { id: '770000', fin: iso(q(-1, 2, 21)) },
                 enDirect: { sid: '770001', createdAt: iso(depuis), viewers: 80, game: 'Minecraft', title: 'Onde en direct' } };
    }
    const garder = o.chaines || [...Object.keys(A), 'flux'];
    window.__fx = Object.fromEntries(Object.entries(FX).filter(([l]) => garder.includes(l)));
    window.__agenda = Object.fromEntries(Object.entries(A).filter(([l]) => garder.includes(l)));
    window.__agendaFormes = o.formes === undefined ? null : o.formes;
    window.__agendaRefus = o.refus || {};
    window.__agendaSchema = o.schema || {};
    window.__agendaExtras = o.extras || false;
    window.__agendaOmises = o.omises || {};
    window.__agendaJetons = o.jetons || [];
    window.__agendaPanne = o.panne || {};
    window.__agendaPerte = o.perte || 0;
    window.__retardOp = o.retard || {};
    for (const l of garder) {
      if (l === 'zinc') window.__addCard('zinc', 'Minecraft', '5,1 k');
      else if (l === 'nuee') window.__addCard('nuee', 'Minecraft', '300');
      else window.__addCard(l, '', '', false);
    }
  };

  const monter = async (o = {}, page = null) => {
    page = page || await fresh();
    await page.evaluate(outiller);
    await page.evaluate(decor, o);
    const n = (o.chaines || []).length || 30;
    await attendre(page, (k) => { try { return window.tse.panneau('roster').lignes.length >= k; } catch { return false; } },
                   15_000, n);
    await attendre(page, () => !document.body.classList.contains('tse-loading'), 15_000);
    return page;
  };
  /* Une vue relue jusqu'à ce que la page dise avoir fini — comme le panneau :
     collecte finie, et plus d'absence à reconfirmer (`attente`, 4.25.0.2).
     `auBout` à false : on s'arrête à la fin de la collecte, attente ou non. */
  const finir = async (page, fn, arg = null, auBout = true) => {
    let r = null;
    for (let i = 0; i < 150; i++) {
      r = await page.evaluate(fn, arg);
      if (!r.enCours && !(auBout && r.attente)) return r;
      await wait(page, 100);
    }
    return r;
  };
  const journal = (page) => page.evaluate(() => window.__agendaLog.map((e) => ({ ...e, ops: e.ops.map((x) => ({ ...x })) })));
  const action = (page, nom, arg = null) => page.evaluate(([a, x]) => new Promise((res) => {
    const id = 70_000 + Math.floor(Math.random() * 1e6);
    const minuteur = setTimeout(() => res({ expire: true }), 3000);
    window.addEventListener('message', function ecoute(e) {
      if (e.source !== window || !e.data || e.data.tse !== 'tse-panneau-res' || e.data.id !== id) return;
      clearTimeout(minuteur);
      window.removeEventListener('message', ecoute);
      res(e.data);
    });
    window.postMessage({ tse: 'tse-panneau-req', id, action: a, arg: x }, '*');
  }), [nom, arg]);
  const ops = (log, nom) => log.flatMap((e) => e.ops.filter((x) => x.nom === nom));
  const parType = (entrees) => entrees.reduce((m, e) => ({ ...m, [e.type]: (m[e.type] || 0) + 1 }), {});
  const parLogin = (entrees) => entrees.reduce((m, e) => ({ ...m, [e.login]: (m[e.login] || 0) + 1 }), {});

  const page = await monter({ retard: { TseAgendaChaines: 120 } });

  /* ── a) RIEN NE PART AVANT QU'ON REGARDE ─────────────────────────────────── */
  await wait(page, 600);
  const avant = await page.evaluate(() => window.__agendaLog.length);
  ok('a) rien ne part vers Twitch tant que le panneau n\'ouvre pas l\'agenda', avant === 0, String(avant));

  /* ── b) HORS LIGNE : LA PREMIÈRE PASSE, ET ELLE SEULE ────────────────────── */
  const premier = await page.evaluate(() => window.tse.panneau('horsLigne'));
  ok('b) la première demande lance la collecte, et le dit',
     premier.enCours === true && premier.progression.aLire === 30 && premier.progression.lues === 0,
     JSON.stringify({ enCours: premier.enCours, progression: premier.progression }));
  /* La collecte finie, une chaîne reste à reconfirmer : celle que Twitch a
     omise. La page la redemande D'ELLE-MÊME — on ne relit plus la vue d'ici
     là, comme un panneau fermé. */
  const hlMi = await finir(page, () => window.tse.panneau('horsLigne'), null, false);
  await wait(page, 1700);
  const log1 = await journal(page);
  const hl = await finir(page, () => window.tse.panneau('horsLigne'));
  const fiches1 = log1.filter((e) => e.ops[0].nom === 'TseAgendaChaines');
  const jetons1 = log1.filter((e) => e.ops[0].nom === 'TseAgendaAcces');
  const lotFlux = fiches1.slice(0, 2).find((e) => e.ops[0].logins.includes('flux'));
  const reconf = fiches1[2];
  ok('b) …deux envois : vingt-cinq chaînes puis cinq, chacun avec le planning des mêmes',
     log1.length === 4 && fiches1.length === 3
     && fiches1.every((e) => e.ops.map((x) => x.nom).join() === 'TseAgendaChaines,TseAgendaProgramme'
                             && e.ops[1].logins.join() === e.ops[0].logins.join())
     && fiches1[0].ops[0].logins.length === 25 && fiches1[1].ops[0].logins.length === 5
     && new Set(fiches1.slice(0, 2).flatMap((e) => e.ops[0].logins)).size === 30,
     JSON.stringify(log1.map((e) => e.ops.map((x) => `${x.nom}:${x.logins.length || x.ids.length}`))));
  /* LE CADENAS, MESURÉ (4.25.0.3) : le jeton de lecture de la dernière archive
     de chaque chaîne qui en a une, vingt-cinq par envoi — zinc, brume, cobalt. */
  ok('b) …puis le jeton de lecture de la dernière archive de chaque chaîne qui en a une, en un envoi',
     jetons1.length === 1 && jetons1[0].ops.length === 1
     && jetons1[0].ops[0].ids.slice().sort().join() === '5003,6004,7000',
     JSON.stringify(jetons1.map((e) => e.ops[0].ids)));
  ok('b) …puis la chaîne que Twitch a omise, redemandée seule, une reconfirmation plus tard, sans que la vue la relance',
     !!lotFlux && reconf?.ops[0].logins.join() === 'flux' && reconf.t0 - lotFlux.t1 >= 1150
     && hlMi.attente === true && hl.attente === false,
     JSON.stringify({ ecart: lotFlux && reconf ? reconf.t0 - lotFlux.t1 : null, attente: [hlMi.attente, hl.attente] }));
  ok('b) …la chaîne en direct passe la première, avant l\'ordre alphabétique',
     log1[0]?.ops[0].logins[0] === 'zinc', JSON.stringify(log1[0]?.ops[0].logins.slice(0, 4)));
  ok('b) …une requête à la fois : le second envoi part après la réponse du premier, pause comprise',
     log1.length === 4 && log1[0].t1 - log1[0].t0 >= 110 && log1[1].t0 - log1[0].t1 >= 25
     && log1.every((e, i) => i === 0 || e.t0 >= log1[i - 1].t1),
     JSON.stringify(log1.map((e) => [e.t0, e.t1])));
  ok('b) …et cette vue ne demande aucune rediffusion : la première passe lui suffit',
     ops(log1, 'TseAgendaDiffusions').length === 0, JSON.stringify(log1.map((e) => e.ops.map((x) => x.nom))));
  const ligne = (l) => hl.lignes.find((x) => x.login === l);
  ok('b) hors ligne : toutes les chaînes, sauf celle en direct ; omise une fois, celle que Twitch ne sert pas n\'y est pas encore',
     hlMi.lignes.length === 28 && !hlMi.lignes.some((x) => x.login === 'flux') && !ligne('zinc'),
     JSON.stringify(hlMi.lignes.map((x) => x.login)));
  /* LE CAS DU PREMIER ESSAI RÉEL (4.25.0.2) : une chaîne suivie que Twitch
     omet ne disparaît pas — elle reste, en bas, et dit depuis quand. */
  const fluxL = hl.lignes[hl.lignes.length - 1];
  ok('b) …omise deux fois, elle est indisponible : tout en bas, son nom, depuis quand, et rien d\'autre',
     hl.lignes.length === 29 && fluxL.login === 'flux' && fluxL.nom === 'flux' && fluxL.avatar === null
     && !!lotFlux && !!reconf && fluxL.indisponible >= lotFlux.t1 && fluxL.indisponible <= reconf.t0
     && Object.keys(fluxL).sort().join() === 'avatar,indisponible,login,nom',
     JSON.stringify(fluxL));
  ok('b) …les chaînes programmées d\'abord, la plus proche en tête, puis la plus récemment partie',
     hl.lignes.slice(0, 6).map((x) => x.login).join() === 'p05,ether,cobalt,brume,dune,p01'
     && hl.lignes.slice(2).every((x) => !x.prochain),
     JSON.stringify(hl.lignes.slice(0, 7).map((x) => [x.login, x.prochain && x.prochain.titre])));
  const b = ligne('brume'), d = ligne('dune'), e = ligne('ether'), p5 = ligne('p05');
  const [samediB, finSamediB, finDune] = await page.evaluate(() => [window.__quand(-1, 5, 20),
    window.__quand(-1, 5, 20) + (4 * 3600 + 21 * 60) * 1000, window.__quand(-1, 2, 23) + 30 * 60_000]);
  ok('b) …le départ est la fin du dernier direct : celle de sa rediffusion, qui EST ce direct, ou celle que Twitch donne',
     b && b.dernier.revoir === true && b.dernier.debut === samediB && b.dernier.t === finSamediB
     && d && d.dernier.revoir === false && d.dernier.debut === null && d.dernier.t === finDune,
     JSON.stringify({ brume: b && b.dernier, dune: d && d.dernier }));
  ok('b) …le prochain direct programmé, l\'annulé écarté',
     !!e && e.prochain && e.prochain.titre === 'Suite de la série' && !!b && b.prochain === null
     && !!p5 && p5.prochain && p5.prochain.titre === 'Tôt la semaine prochaine',
     JSON.stringify({ ether: e && e.prochain, brume: b && b.prochain, p05: p5 && p5.prochain }));
  ok('b) …une dernière rediffusion que son jeton dit fermée le dit, et qu\'on ne vous sait pas abonné',
     !!b && !!b.derniere && b.derniere.restreinte === true && b.abonne === false && !!d && d.abonne === undefined,
     JSON.stringify({ brume: b && [b.derniere && b.derniere.restreinte, b.abonne], dune: d && d.abonne }));
  ok('b) …résumé : vingt-huit hors ligne — l\'indisponible n\'en est pas —, une en direct, deux avec un prochain direct',
     JSON.stringify(hl.resume) === JSON.stringify({ horsLigne: 28, directs: 1, programmees: 2, muettes: 0 })
     && hl.notes.planning === 'ok' && hl.notes.limite === null && hl.notes.echouees === 0 && hl.notes.reseau === false,
     JSON.stringify({ resume: hl.resume, notes: hl.notes }));

  /* ── c) LA SEMAINE PASSÉE : LA SECONDE PASSE, POUR LES SEULES ACTIVES ────── */
  const s1a = await page.evaluate(() => window.__semaine(-1));
  const s1 = await finir(page, () => window.__semaine(-1));
  const log2 = (await journal(page)).slice(log1.length);
  ok('c) la semaine demandée lance la seconde passe',
     s1a.enCours === true, JSON.stringify({ enCours: s1a.enCours, progression: s1a.progression }));
  ok('c) …un envoi, les quatre chaînes actives cette semaine-là, douze rediffusions chacune',
     log2.length === 1 && log2[0].ops.length === 1 && log2[0].ops[0].nom === 'TseAgendaDiffusions'
     && log2[0].ops[0].logins.slice().sort().join() === 'brume,cobalt,dune,zinc' && log2[0].ops[0].n === 12,
     JSON.stringify(log2.map((x) => x.ops)));
  ok('c) …chaque rediffusion de la semaine',
     s1.entrees.length === 12 && parType(s1.entrees).rediffusion === 12 && Object.keys(parType(s1.entrees)).length === 1
     && parLogin(s1.entrees).zinc === 2 && parLogin(s1.entrees).brume === 3 && parLogin(s1.entrees).cobalt === 7,
     JSON.stringify({ types: parType(s1.entrees), chaines: parLogin(s1.entrees) }));
  ok('c) …dans l\'ordre des heures',
     s1.entrees.every((x, i, t) => i === 0 || t[i - 1].debut <= x.debut), '');
  const samedi = s1.entrees.find((x) => x.id === '6004');
  ok('c) …une rediffusion porte ce que le panneau affiche, ni plus ni moins',
     !!samedi && samedi.type === 'rediffusion' && samedi.login === 'brume' && samedi.titre === 'Brume — samedi'
     && samedi.debut === samediB && samedi.fin === finSamediB && samedi.duree === 4 * 3600 + 21 * 60
     && samedi.vues === 33400 && /^https:\/\//.test(samedi.vignette || '') && samedi.libelle === 'Enshrouded'
     && samedi.idDirect === '710004' && samedi.restreinte === true && samedi.abonne === false,
     JSON.stringify(samedi));
  /* LE CAS RÉEL (4.25.0.3) : des rediffusions réservées aux abonnés, sans
     restriction nommée — Twitch ne le dit à un visiteur sans compte que par
     le jeton de lecture. C'est un réglage de la chaîne : le jeton de sa
     dernière archive vaut pour toutes. Chez cobalt, ouverte, seule celle à
     la restriction nommée se dit fermée. */
  const brumeS1 = s1.entrees.filter((x) => x.login === 'brume');
  const cobaltS1 = s1.entrees.filter((x) => x.login === 'cobalt');
  ok('c) …fermée sans restriction nommée, la chaîne le dit par son jeton — toutes ses rediffusions ; ailleurs, la restriction nommée seule',
     brumeS1.length === 3 && brumeS1.every((x) => x.restreinte === true && x.abonne === false)
     && cobaltS1.every((x) => (x.id === '7002') === (x.restreinte === true))
     && cobaltS1.find((x) => x.id === '7002')?.abonne === false
     && cobaltS1.filter((x) => x.id !== '7002').every((x) => x.abonne === undefined),
     JSON.stringify({ brume: brumeS1.map((x) => [x.id, x.restreinte]), cobalt: cobaltS1.map((x) => [x.id, x.restreinte]) }));
  /* LE SECOND CAS DU PREMIER ESSAI (4.25.0.2) : un direct sans archive n'a de
     Twitch que sa fin. 4.25.0.1 le rangeait à elle — un direct parti jeudi
     soir se lisait vendredi. Personne ne l'a vu commencer : il n'a pas de
     jour, et « Hors ligne » reste seul à le dire (cf. b). */
  ok('c) …le direct sans archive que personne n\'a vu commencer n\'a pas de jour : ni à sa fin, ni ailleurs',
     !s1.entrees.some((x) => x.login === 'dune'), JSON.stringify(s1.entrees.filter((x) => x.login === 'dune')));
  ok('c) …et le menu garde chaque chaîne lue, l\'indisponible comprise, sous son login faute de nom',
     s1.chaines.length === 30 && JSON.stringify(s1.chaines.find((x) => x.login === 'flux')) === JSON.stringify({ login: 'flux', nom: 'flux' })
     && s1.chaines.find((x) => x.login === 'brume')?.nom === 'Brume',
     JSON.stringify({ n: s1.chaines.length, flux: s1.chaines.find((x) => x.login === 'flux') }));
  /* LE CAS DU PREMIER ESSAI RÉEL. Le samedi de brume finit à minuit vingt et
     une : 4.25.0 le reprenait le dimanche, « sans rediffusion », parce qu'elle
     lisait la fin du direct comme son début. Et la nuit du dimanche d'avant,
     finie le lundi, n'est plus reprise au lundi de cette semaine-ci. */
  const [dimanche, lundiSuivant] = await page.evaluate(() => [window.__quand(-1, 6, 0), window.__quand(0, 0, 0)]);
  ok('c) …une diffusion n\'est qu\'au jour où elle a commencé : rien de brume le dimanche, ni de la nuit d\'avant',
     !s1.entrees.some((x) => x.login === 'brume' && x.debut >= dimanche && x.debut < lundiSuivant)
     && !s1.entrees.some((x) => x.id === '6005') && s1.entrees.filter((x) => x.login === 'brume').length === 3,
     JSON.stringify(s1.entrees.filter((x) => x.login === 'brume').map((x) => [x.type, x.id, x.debut])));
  ok('c) …un créneau programmé déjà passé ne se montre pas',
     !s1.entrees.some((x) => x.type === 'prevu'), JSON.stringify(parType(s1.entrees)));
  ok('c) …résumé : douze diffusions, trois chaînes',
     JSON.stringify(s1.resume) === JSON.stringify({ directs: 0, diffusions: 12, prevues: 0, chaines: 3 }),
     JSON.stringify(s1.resume));

  /* ── d) UNE CHAÎNE SEULE, SANS RIEN REDEMANDER ───────────────────────────── */
  const nAvantFiltre = (await journal(page)).length;
  const sf = await page.evaluate(() => window.__semaine(-1, 'brume'));
  const sx = await page.evaluate(() => window.__semaine(-1, 'Pas un login !'));
  await wait(page, 200);
  ok('d) une chaîne seule : ses trois rediffusions, et rien de redemandé',
     sf.chaine === 'brume' && sf.entrees.length === 3 && sf.entrees.every((x) => x.login === 'brume')
     && sf.enCours === false && (await journal(page)).length === nAvantFiltre,
     JSON.stringify({ chaine: sf.chaine, n: sf.entrees.length, enCours: sf.enCours }));
  ok('d) …un login mal formé n\'est pas transmis : la semaine entière revient',
     sx.chaine === null && sx.entrees.length === 12, JSON.stringify({ chaine: sx.chaine, n: sx.entrees.length }));
  const invalide = await page.evaluate(() => {
    try { window.tse.panneau('semaine', { debut: 0, fin: 9 * 86_400_000 }); return 'acceptée'; }
    catch (x) { return x.message; }
  });
  ok('d) …et une « semaine » de neuf jours est refusée',
     invalide === 'semaine invalide', invalide);

  /* ── e) LA SEMAINE EN COURS, PUIS LA SUIVANTE ────────────────────────────── */
  const s0 = await finir(page, () => window.__semaine(0));
  const sp = await finir(page, () => window.__semaine(1));
  const direct = s0.entrees.find((x) => x.type === 'direct');
  ok('e) cette semaine : le direct en cours, une seule fois — son archive, ouverte vingt minutes après lui, l\'est par son identifiant',
     s0.entrees.length === 1 && !!direct && direct.login === 'zinc' && direct.id === '700100' && direct.fin === null
     && direct.spectateurs === 5100 && direct.titre === 'Zinc en direct',
     JSON.stringify(s0.entrees));
  const prevus = sp.entrees.filter((x) => x.type === 'prevu');
  ok('e) la semaine prochaine : les créneaux programmés, l\'annulé écarté, celui sans fin gardé tel quel',
     prevus.length === 3 && prevus.map((x) => x.titre).join() === 'Tôt la semaine prochaine,Suite de la série,Sans fin'
     && prevus[1].fin !== null && prevus[2].fin === null && prevus[1].libelle === 'Valorant',
     JSON.stringify(prevus));
  ok('e) …ni l\'une ni l\'autre n\'a rien demandé de plus',
     (await journal(page)).length === nAvantFiltre, String((await journal(page)).length));

  /* ── f) UNE SEMAINE ANCIENNE : LA LISTE TROP COURTE SE REDEMANDE PLUS LONGUE ─ */
  const s3 = await finir(page, () => window.__semaine(-3));
  const log3 = (await journal(page)).slice(nAvantFiltre);
  ok('f) il y a trois semaines : quarante rediffusions demandées, pour la seule chaîne dont douze ne suffisaient pas',
     log3.length === 1 && log3[0].ops[0].nom === 'TseAgendaDiffusions'
     && log3[0].ops[0].logins.join() === 'cobalt' && log3[0].ops[0].n === 40,
     JSON.stringify(log3.map((x) => x.ops)));
  ok('f) …et la semaine se remplit : sept soirs de cobalt, la vieille de brume',
     s3.entrees.length === 8 && parLogin(s3.entrees).cobalt === 7 && parLogin(s3.entrees).brume === 1,
     JSON.stringify(parLogin(s3.entrees)));
  const nAvantS2 = (await journal(page)).length;
  const s2 = await finir(page, () => window.__semaine(-2));
  const nuit = s2.entrees.find((x) => x.id === '6005');
  const dimancheAvant = await page.evaluate(() => window.__quand(-2, 6, 22));
  ok('f) …la nuit du dimanche reste à sa semaine, à son jour, sans rien redemander',
     !!nuit && nuit.debut === dimancheAvant && s2.entrees.length === 8 && parLogin(s2.entrees).cobalt === 7
     && (await journal(page)).length === nAvantS2,
     JSON.stringify({ n: s2.entrees.length, nuit, chaines: parLogin(s2.entrees) }));

  /* ── g) « ACTUALISER » RELIT TOUT ─────────────────────────────────────────── */
  const nAvantActu = (await journal(page)).length;
  const actu = await action(page, 'actualiserAgenda');
  const s3b = await finir(page, () => window.__semaine(-3));
  const log4 = (await journal(page)).slice(nAvantActu);
  const diff4 = ops(log4, 'TseAgendaDiffusions');
  ok('g) « Actualiser » relit la première passe entière, puis les rediffusions de la semaine regardée',
     actu.ok === true && ops(log4, 'TseAgendaChaines').length === 2
     && diff4.length === 2 && diff4[0].n === 12 && diff4[0].logins.slice().sort().join() === 'brume,dune,zinc'
     && diff4[1].n === 40 && diff4[1].logins.join() === 'cobalt' && s3b.entrees.length === 8,
     JSON.stringify({ actu, ops: log4.map((x) => x.ops.map((y) => `${y.nom}:${y.logins.length}:${y.n ?? ''}`)) }));

  /* ── h) LE RAPPORT COMPTE, ET NE NOMME PERSONNE ──────────────────────────── */
  const rap = await page.evaluate(() => window.tse.panneau.rapport());
  const ag = rap.agenda || {};
  const somme = (x) => x && x.servis + x.refus + x.schema + x.reseau;
  const total = (await journal(page)).length;
  ok('h) le rapport de l\'agenda : des comptes justes',
     ag.chaines === 29 && ag.indisponibles === 1 && ag.absences === 3 && ag.rediffusions === 38 && ag.creneaux === 6
     && ag.planning === 'segmentList(first)' && ag.archives === 'broadcastIdentifier resourceRestriction'
     && ag.acces.lots === 2 && ag.acces.servis === 2 && ag.acces.fermees === 1 && ag.acces.refuse === false
     && ag.refus === null && ag.enCours === false
     && ag.envois === total && ag.lots === '25 / 10 / 15' && ag.pauseMs === 30 && ag.abandons === 0
     && ag.ralenties === 0 && ag.remontees === 0 && ag.acces.limites === 0,
     JSON.stringify(ag));
  /* LA MÉMOIRE SE TAILLE (4.25.0.2). La rediffusion d'il y a onze semaines est
     plus vieille que tout ce que le panneau sait montrer : lue deux fois avec
     la liste de brume — en c), puis en g) —, oubliée deux fois. */
  ok('h) …la rediffusion plus vieille que la plus ancienne semaine montrable est oubliée, à chaque lecture de sa liste',
     JSON.stringify(ag.purgees) === JSON.stringify({ chaines: 0, rediffusions: 2 }), JSON.stringify(ag.purgees));
  ok('h) …chaque opération a une issue, et une seule ; aucune réponse partielle',
     [ag.passe1, ag.programme, ag.passe2, ag.acces].every((x) => x && x.lots === somme(x) && x.partiels === 0)
     && ag.passe1.lots === 5 && ag.passe1.servis === 5 && ag.passe2.lots === 4 && ag.passe2.servis === 4,
     JSON.stringify({ passe1: ag.passe1, programme: ag.programme, passe2: ag.passe2 }));
  const texteAg = JSON.stringify(ag), texteRap = JSON.stringify(rap);
  const fuites = [...['zinc', 'brume', 'cobalt', 'dune', 'ether', 'flux', 'p01'].filter((l) => texteAg.includes(l)),
                  ...['Brume — samedi', 'Cobalt — jour', 'Suite de la série', 'Dune sans archive', 'Brume — nuit de dimanche',
                      'Tôt la semaine prochaine'].filter((t) => texteRap.includes(t))];
  ok('h) …et pas un login, pas un titre', fuites.length === 0,
     JSON.stringify(fuites.map((f) => [f, texteRap.slice(Math.max(0, texteRap.indexOf(f) - 160), texteRap.indexOf(f) + 60)])));

  /* ── i) CE QUI EST ÉCRIT, ET OÙ (4.25.0.4) ─────────────────────────────────
     Rien dans localStorage ni dans sessionStorage, que Twitch partage avec
     nous ; la mémoire gardée va dans la base IndexedDB « tse-agenda », et le
     module n'en ouvre pas d'autre. */
  await wait(page, 400);
  const stock = await page.evaluate(() => new Promise((ok) => {
    const q = indexedDB.open('tse-agenda');
    q.onsuccess = () => {
      const db = q.result;
      const fin = (n) => { db.close(); ok({ ecrites: [...new Set(window.__ecrites)],
        cles: [...Object.keys(localStorage), ...Object.keys(sessionStorage)], tables: [...db.objectStoreNames], n }); };
      if (!db.objectStoreNames.contains('chaines')) { fin(0); return; }
      const r = db.transaction('chaines').objectStore('chaines').count();
      r.onsuccess = () => fin(r.result);
    };
  }));
  const source = readFileSync(join(RACINE, 'content.js'), 'utf8');
  const debutModule = source.indexOf('  const agenda = (() => {');
  const finModule = source.indexOf('\n  })();', debutModule);
  const module = debutModule >= 0 && finModule > debutModule ? source.slice(debutModule, finModule) : '';
  ok('i) l\'agenda ne touche ni à localStorage ni à sessionStorage : sa mémoire est dans la base « tse-agenda », une entrée par chaîne lue',
     !stock.ecrites.some((k) => /agenda/i.test(k)) && !stock.cles.some((k) => /agenda/i.test(k))
     && JSON.stringify(stock.tables) === '["chaines"]' && stock.n === 30
     && module.length > 10_000 && !/\b(?:localStorage|sessionStorage)\s*[.[]|chrome\.storage|document\.cookie/.test(module)
     && (module.match(/indexedDB/g) || []).length === 1 && module.includes('window.indexedDB.open(CFG.AGENDA_BASE, 1)'),
     JSON.stringify({ ecrites: stock.ecrites, tables: stock.tables, n: stock.n, module: module.length }));
  await page.close();

  /* ── j) LE PLANNING SOUS TROIS FORMES ─────────────────────────────────────
     Les arguments de `segmentList` n'ont jamais pu être éprouvés contre
     Twitch : la plus riche des formes est essayée d'abord, et chaque refus DU
     SCHÉMA fait avancer d'un cran. */
  const pj = await monter({ chaines: ['brume', 'ether'], formes: ['nextSegment'] });
  const hj = await finir(pj, () => window.tse.panneau('horsLigne'));
  const sj = await finir(pj, () => window.__semaine(1));
  const logj = await journal(pj);
  const rapj = await pj.evaluate(() => window.tse.panneau.rapport().agenda);
  const etherj = hj.lignes.find((x) => x.login === 'ether');
  ok('j) la forme la plus riche refusée, puis la suivante, et la dernière tient',
     ops(logj, 'TseAgendaProgramme').map((x) => x.forme).join() === 'segmentList(first),segmentList,nextSegment'
     && rapj.planning === 'nextSegment' && hj.notes.planning === 'ok',
     JSON.stringify({ formes: ops(logj, 'TseAgendaProgramme').map((x) => x.forme), planning: rapj.planning }));
  ok('j) …et le prochain direct se lit encore, seul — la liste est perdue avec sa forme',
     !!etherj && etherj.prochain && etherj.prochain.titre === 'Suite de la série'
     && sj.entrees.filter((x) => x.type === 'prevu').map((x) => x.titre).join() === 'Suite de la série',
     JSON.stringify({ prochain: etherj && etherj.prochain, prevus: sj.entrees.map((x) => x.titre) }));
  await pj.close();

  const pk = await monter({ chaines: ['brume', 'ether'], formes: [] });
  const hk = await finir(pk, () => window.tse.panneau('horsLigne'));
  await pk.evaluate(() => window.tse.panneau('horsLigne'));
  await wait(pk, 300);
  const logk = await journal(pk);
  const rapk = await pk.evaluate(() => window.tse.panneau.rapport().agenda);
  const etherk = hk.lignes.find((x) => x.login === 'ether');
  ok('j) …toutes refusées : trois essais, pas un de plus, et le planning se dit indisponible',
     ops(logk, 'TseAgendaProgramme').length === 3 && hk.notes.planning === 'indisponible'
     && rapk.planning === 'indisponible' && !!etherk && etherk.prochain === null
     && hk.lignes.length === 2,
     JSON.stringify({ programme: ops(logk, 'TseAgendaProgramme').length, notes: hk.notes, planning: rapk.planning }));
  await pk.close();

  /* ── k) UN REFUS DU SERVICE RALENTIT TOUT CE QUI SUIT ───────────────────── */
  const pr = await monter({ refus: { TseAgendaChaines: 1 } });
  const hr = await finir(pr, () => window.tse.panneau('horsLigne'));
  const logr = await journal(pr);
  const rapr = await pr.evaluate(() => window.tse.panneau.rapport().agenda);
  const tailles = ops(logr, 'TseAgendaChaines').map((x) => x.logins.length);
  ok('k) un refus du service : le lot retenté deux fois plus petit, et la pause doublée',
     tailles.join() === '25,12,12,6,1' && rapr.lots === '12 / 5 / 15' && rapr.pauseMs === 60 && rapr.passe1.refus === 1
     && rapr.ralenties === 1,
     JSON.stringify({ tailles, lots: rapr.lots, pauseMs: rapr.pauseMs, passe1: rapr.passe1 }));
  ok('k) …chaque envoi suivant attend la pause doublée',
     logr.length === 6 && logr.slice(1).every((x, i) => x.t0 - logr[i].t1 >= 55),
     JSON.stringify(logr.map((x) => [x.t0, x.t1])));
  ok('k) …et tout finit par être lu, sans chaîne laissée pour compte',
     hr.progression.lues === 30 && hr.progression.aLire === 30 && hr.notes.echouees === 0 && hr.lignes.length === 29,
     JSON.stringify({ progression: hr.progression, echouees: hr.notes.echouees }));
  await pr.close();

  /* ── l) LE SCHÉMA REFUSE LA FICHE : L'AGENDA S'ARRÊTE, ET LE DIT ──────────── */
  const pl = await monter({ chaines: ['brume', 'ether'], schema: { TseAgendaChaines: true } });
  const hlr = await finir(pl, () => window.tse.panneau('horsLigne'));
  await pl.evaluate(() => window.tse.panneau('horsLigne'));
  await wait(pl, 300);
  const logl = await journal(pl);
  const rapl = await pl.evaluate(() => window.tse.panneau.rapport());
  ok('l) le schéma refuse la fiche : un seul envoi, la vue le dit, et ne redemande rien',
     logl.length === 1 && hlr.notes.refus === 'chaines' && hlr.lignes.length === 0,
     JSON.stringify({ envois: logl.length, notes: hlr.notes }));
  ok('l) …le rapport dit lequel, et le journal d\'erreurs le garde',
     /^chaines — Cannot query field/.test(rapl.agenda.refus || '')
     && (rapl.erreurs || []).some((x) => x.source === 'agenda' && /TseAgendaChaines/.test(x.message)),
     JSON.stringify({ refus: rapl.agenda.refus, erreurs: (rapl.erreurs || []).filter((x) => x.source === 'agenda') }));
  await pl.close();

  /* ── m) LE SCHÉMA REFUSE LA LISTE : LA DERNIÈRE REDIFFUSION RESTE ─────────── */
  const pm = await monter({ chaines: ['brume', 'cobalt', 'dune'], schema: { TseAgendaDiffusions: true } });
  const sm = await finir(pm, () => window.__semaine(-1));
  await pm.evaluate(() => window.__semaine(-1));
  await wait(pm, 300);
  const logm = await journal(pm);
  ok('m) le schéma refuse la liste : chaque chaîne garde sa dernière rediffusion, et rien ne se redemande',
     sm.notes.refus === 'diffusions' && ops(logm, 'TseAgendaDiffusions').length === 1
     && sm.entrees.map((x) => `${x.type}:${x.id}`).sort().join() === 'rediffusion:6004,rediffusion:7000',
     JSON.stringify({ refus: sm.notes.refus, entrees: sm.entrees.map((x) => `${x.type}:${x.id}`) }));
  await pm.close();

  /* ── n) LE RÉSEAU PERDU : ON S'ARRÊTE, ET ON NE S'ACHARNE PAS ─────────────
     Trente chaînes, et non deux : le premier lot perdu deux fois n'est plus
     demandable, mais les cinq autres le sont encore. C'est LA PAUSE, et elle
     seule, qui retient alors la demande suivante — avec deux chaînes, la
     règle des deux échecs la masquait, et un mutant qui l'oubliait passait. */
  const pn = await monter({ perte: 2 });
  const hn = await finir(pn, () => window.tse.panneau('horsLigne'));
  const rapn = await pn.evaluate(() => window.tse.panneau.rapport().agenda);
  await pn.evaluate(() => window.tse.panneau('horsLigne'));
  await wait(pn, 300);
  const nApres = (await journal(pn)).length;
  ok('n) deux envois perdus de suite : la collecte s\'arrête, et la vue le dit',
     hn.notes.reseau === true && hn.enCours === false && hn.progression.lues === 0 && hn.notes.echouees === 25
     && rapn.abandons === 1 && rapn.passe1.reseau === 2,
     JSON.stringify({ notes: hn.notes, abandons: rapn.abandons, passe1: rapn.passe1 }));
  ok('n) …une nouvelle demande ne relance pas contre un réseau absent, même avec des chaînes encore à lire',
     nApres === 2, String(nApres));
  await action(pn, 'actualiserAgenda');
  const hn2 = await finir(pn, () => window.tse.panneau('horsLigne'));
  ok('n) …« Actualiser » relance, et la collecte aboutit',
     (await journal(pn)).length === 6 && hn2.notes.reseau === false && hn2.notes.echouees === 0
     && hn2.progression.lues === 30 && hn2.lignes.length === 29,
     JSON.stringify({ envois: (await journal(pn)).length, notes: hn2.notes, progression: hn2.progression }));
  await pn.close();

  /* ── o) REFUSÉE DEUX FOIS, UNE CHAÎNE ATTEND LA FRAÎCHEUR SUIVANTE ─────────
     Sur une variante du script dont la fraîcheur vaut 1,5 s : au banc, elle en
     vaut trente, pour que le reste de ce scénario compte ses envois juste. */
  const { page: po, ratees } = await pageVariante([[/AGENDA_TTL:\s*30_000/, 'AGENDA_TTL: 1_500']]);
  await monter({ chaines: ['brume', 'ether'], refus: { TseAgendaChaines: 2 } }, po);
  const ho = await finir(po, () => window.tse.panneau('horsLigne'));
  await po.evaluate(() => window.tse.panneau('horsLigne'));
  await wait(po, 200);
  const no1 = (await journal(po)).length;
  await wait(po, 1600);
  /* À la fin de la COLLECTE (4.25.0.4) : la rediffusion de brume, réservée
     aux abonnés, porte un cadenas, et la vue attend avec lui la fin du relevé
     des abonnements — six secondes sur une page de variante, où la page des
     abonnements ne rend rien jusqu'au délai (cf. θ), et la fraîcheur en vaut
     une et demie.
     Relue jusque-là, la page redemanderait les fiches à chaque fraîcheur
     passée, ce qu'elle doit faire ; ce n'est pas ce que ce test compte. */
  const ho2 = await finir(po, () => window.tse.panneau('horsLigne'), null, false);
  const logo = await journal(po);
  const no2 = logo.length;
  ok('o) refusées deux fois, les chaînes ne se redemandent qu\'à la fraîcheur suivante — puis d\'elles-mêmes',
     ratees.length === 0 && ho.notes.echouees === 2 && ho.lignes.length === 0 && no1 === 2
     && no2 === 4 && ho2.lignes.length === 2 && ho2.notes.echouees === 0,
     JSON.stringify({ ratees, echouees: ho.notes.echouees, no1, no2, lignes: ho2.lignes.length,
                      envois: logo.map((e) => [e.t0 - logo[0].t0, e.ops.map((x) => `${x.nom}:${x.logins.length || x.ids.length}`)]) }));
  await po.close();

  /* ── p) LA BORNE, ET QUI RESTE DEDANS ─────────────────────────────────────
     Quatre cent cinq chaînes suivies en mémoire, la plus ancienne abonnée,
     l'avant-dernière visitée : ce sont les cinq plus anciennes des AUTRES qui
     restent dehors. */
  const pp = await fresh();
  await pp.evaluate(() => {
    const now = Date.now();
    const roster = {};
    for (let i = 0; i < 405; i++) roster['r' + String(i).padStart(3, '0')] = now - i * 60_000;
    localStorage.setItem('tse:roster', JSON.stringify(roster));
    localStorage.setItem('tse:subs', JSON.stringify({ r404: [1, now] }));
    localStorage.setItem('tse:substs', '2:' + now);
    localStorage.setItem('tse:visits', JSON.stringify({ r403: [now - 3_600_000] }));
  });
  await pp.reload();
  await pp.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  await pp.evaluate(outiller);
  // Des chaînes que Twitch sert, toutes : aucune omise à reconfirmer.
  await pp.evaluate(() => {
    window.__agenda = Object.fromEntries(Array.from({ length: 405 }, (_, i) => ['r' + String(i).padStart(3, '0'), {}]));
  });
  await attendre(pp, () => { try { return window.tse.panneau('roster').lignes.length === 405; } catch { return false; } }, 10_000);
  const hp = await finir(pp, () => window.tse.panneau('horsLigne'));
  const logp = await journal(pp);
  const demandees = ops(logp, 'TseAgendaChaines').flatMap((x) => x.logins);
  const dehors = ['r398', 'r399', 'r400', 'r401', 'r402'];
  ok('p) au-delà de quatre cents, les quatre cents premières : l\'abonnée et la visitée devant les plus récentes',
     new Set(demandees).size === 400 && demandees.length === 400
     && demandees.slice(0, 3).join() === 'r404,r403,r000' && !dehors.some((l) => demandees.includes(l))
     && JSON.stringify(hp.notes.limite) === JSON.stringify({ retenues: 400, total: 405 }),
     JSON.stringify({ n: demandees.length, tete: demandees.slice(0, 4), limite: hp.notes.limite,
                      dehors: dehors.filter((l) => demandees.includes(l)) }));
  await pp.close();

  /* ── q) LES CHAMPS NEUFS REFUSÉS : L'AGENDA REPART SANS EUX ────────────────
     L'identifiant du direct, la restriction et l'accès des archives viennent
     des requêtes de l'onglet Vidéos de Twitch, pas d'un essai d'ici. Le schéma
     nomme un champ par refus : la fiche se redemande sans LUI, pour la
     session (4.25.0.2 — 4.25.0.1 les perdait tous au premier refus), et c'est
     l'heure qui reconnaît l'archive du dernier direct quand l'identifiant
     manque. */
  // Sans cobalt : son archive tronquée ne se reconnaît qu'à l'identifiant, que ce mode n'a plus.
  const pq = await monter({ chaines: ['brume', 'dune'], extras: true });
  const sq = await finir(pq, () => window.__semaine(-1));
  const hq = await finir(pq, () => window.tse.panneau('horsLigne'));
  const logq = await journal(pq);
  const rapq = await pq.evaluate(() => window.tse.panneau.rapport().agenda);
  const fichesQ = ops(logq, 'TseAgendaChaines');
  ok('q) le schéma refuse les deux champs neufs : la fiche se redemande sans eux, un par un, et le rapport le dit',
     fichesQ.map((x) => x.extras.join('+')).join() === 'broadcastIdentifier+resourceRestriction,resourceRestriction,'
     && fichesQ.every((x) => x.logins.join() === fichesQ[0].logins.join())
     && ops(logq, 'TseAgendaDiffusions').every((x) => x.extras.length === 0)
     && rapq.archives === 'simples' && rapq.refus === null && rapq.passe1.schema === 2 && rapq.passe1.servis === 1,
     JSON.stringify({ fiches: fichesQ.map((x) => x.extras), archives: rapq.archives, passe1: rapq.passe1 }));
  const brumeQ = hq.lignes.find((x) => x.login === 'brume');
  ok('q) …l\'heure reconnaît alors l\'archive du dernier direct : « Revoir » gardé ; le jeton, lui, ne dépend pas d\'eux',
     sq.entrees.length === 3 && sq.entrees.every((x) => x.type === 'rediffusion' && x.login === 'brume')
     && sq.entrees.every((x) => !x.idDirect && x.restreinte === true && x.abonne === false)
     && !!brumeQ && brumeQ.dernier.revoir === true && brumeQ.abonne === false,
     JSON.stringify({ n: sq.entrees.length, types: parType(sq.entrees), brume: brumeQ && brumeQ.dernier }));
  await pq.close();

  // La seule restriction nommée refusée : l'identifiant reste, et le jeton.
  const pq2 = await monter({ chaines: ['brume', 'cobalt'], extras: ['resourceRestriction'] });
  const sq2 = await finir(pq2, () => window.__semaine(-1));
  const hq2 = await finir(pq2, () => window.tse.panneau('horsLigne'));
  const logq2 = await journal(pq2);
  const rapq2 = await pq2.evaluate(() => window.tse.panneau.rapport().agenda);
  const samediQ2 = sq2.entrees.find((x) => x.id === '6004'), jour2Q2 = sq2.entrees.find((x) => x.id === '7002');
  const cobaltQ2 = hq2.lignes.find((x) => x.login === 'cobalt');
  ok('q) …un seul refusé, l\'autre reste : l\'archive tronquée se reconnaît à son identifiant ; seule la restriction nommée se perd',
     ops(logq2, 'TseAgendaChaines').map((x) => x.extras.join('+')).join()
       === 'broadcastIdentifier+resourceRestriction,broadcastIdentifier'
     && rapq2.archives === 'broadcastIdentifier' && rapq2.passe1.schema === 1
     && !!samediQ2 && samediQ2.restreinte === true && !!jour2Q2 && jour2Q2.restreinte === false
     && !!cobaltQ2 && cobaltQ2.dernier.revoir === true,
     JSON.stringify({ fiches: ops(logq2, 'TseAgendaChaines').map((x) => x.extras), archives: rapq2.archives,
                      samedi: samediQ2 && samediQ2.restreinte, jour2: jour2Q2 && jour2Q2.restreinte, cobalt: cobaltQ2 && cobaltQ2.dernier }));
  await pq2.close();

  /* ── r) UNE RÉPONSE PARTIELLE NE PERD RIEN, ET NE CONDAMNE PERSONNE ────────
     Des données avec une erreur à côté : la panne d'un morceau. La chaîne
     touchée — par le chemin de l'erreur, ou parce qu'elle manque — se
     redemande seule ; les autres sont lues, et aucune ne passe pour un
     compte que Twitch ne connaîtrait plus. */
  const pr2 = await monter({ chaines: ['brume', 'cobalt', 'dune', 'ether'],
    panne: { TseAgendaChaines: { logins: ['brume'], chemin: true, fois: 1 },
             TseAgendaProgramme: { logins: ['ether'], chemin: true, fois: 1 },
             TseAgendaDiffusions: { logins: ['cobalt'], chemin: false, fois: 1 } } });
  const hr2 = await finir(pr2, () => window.tse.panneau('horsLigne'));
  const sr2 = await finir(pr2, () => window.__semaine(-1));
  const logr2 = await journal(pr2);
  const rapr2 = await pr2.evaluate(() => window.tse.panneau.rapport().agenda);
  const lots = (nom) => ops(logr2, nom).map((x) => x.logins.slice().sort().join('+'));
  ok('r) une erreur sur un champ d\'une chaîne : elle seule se redemande — sa fiche, son planning ; une chaîne manquante aussi',
     JSON.stringify(lots('TseAgendaChaines')) === JSON.stringify(['brume+cobalt+dune+ether', 'brume'])
     && JSON.stringify(lots('TseAgendaProgramme')) === JSON.stringify(['brume+cobalt+dune+ether', 'brume', 'ether'])
     && JSON.stringify(lots('TseAgendaDiffusions')) === JSON.stringify(['brume+cobalt+dune', 'cobalt']),
     JSON.stringify({ chaines: lots('TseAgendaChaines'), programme: lots('TseAgendaProgramme'),
                      diffusions: lots('TseAgendaDiffusions') }));
  ok('r) …les réponses partielles sont des réponses servies, comptées à part ; personne n\'est « inconnu »',
     rapr2.passe1.lots === 2 && rapr2.passe1.servis === 2 && rapr2.passe1.partiels === 1
     && rapr2.passe2.lots === 2 && rapr2.passe2.servis === 2 && rapr2.passe2.partiels === 1
     && rapr2.programme.lots === 3 && rapr2.programme.servis === 3 && rapr2.programme.partiels === 1
     && rapr2.absences === 0 && rapr2.indisponibles === 0,
     JSON.stringify({ passe1: rapr2.passe1, passe2: rapr2.passe2, absences: rapr2.absences }));
  const brumeR = hr2.lignes.find((x) => x.login === 'brume');
  const etherR = hr2.lignes.find((x) => x.login === 'ether');
  ok('r) …et tout finit lu : la fin du dernier direct de brume, le planning d\'ether, les soirs de brume et de cobalt',
     hr2.lignes.length === 4 && hr2.notes.echouees === 0 && !!brumeR && brumeR.dernier.revoir === true
     && !!etherR && !!etherR.prochain && etherR.prochain.titre === 'Suite de la série'
     && sr2.entrees.length === 10 && parLogin(sr2.entrees).brume === 3 && parLogin(sr2.entrees).cobalt === 7
     && sr2.notes.echouees === 0,
     JSON.stringify({ lignes: hr2.lignes.length, brume: brumeR && brumeR.dernier, ether: etherR && etherR.prochain,
                      chaines: parLogin(sr2.entrees) }));
  await pr2.close();

  /* Une erreur sur un champ neuf d'une archive ne met pas la chaîne en doute
     (4.25.0.2) : l'accès du visiteur peut tomber seul, l'archive dit alors
     moins, et la fiche est lue — rien ne se redemande. */
  const pr3 = await monter({ chaines: ['brume', 'cobalt'],
    panne: { TseAgendaChaines: { logins: ['brume'], chemin: ['videos', 'edges', 0, 'node', 'resourceRestriction'], fois: 1 } } });
  const hr3 = await finir(pr3, () => window.tse.panneau('horsLigne'));
  const logr3 = await journal(pr3);
  const rapr3 = await pr3.evaluate(() => window.tse.panneau.rapport().agenda);
  const brumeR3 = hr3.lignes.find((x) => x.login === 'brume');
  ok('r) …une erreur sur la restriction d\'une archive : la fiche est lue, rien ne se redemande, et le jeton la dit fermée',
     ops(logr3, 'TseAgendaChaines').length === 1 && rapr3.passe1.partiels === 1 && hr3.notes.echouees === 0
     && !!brumeR3 && brumeR3.derniere.restreinte === true && brumeR3.dernier.revoir === true,
     JSON.stringify({ fiches: ops(logr3, 'TseAgendaChaines').length, passe1: rapr3.passe1, brume: brumeR3 && brumeR3.derniere }));
  await pr3.close();

  /* ── s) ABONNÉ : LA PAGE LE SAIT ─────────────────────────────────────────
     La mémoire des abonnements (cf. ABONNEMENTS REPÉRÉS) sait qu'on l'est à
     brume : sa rediffusion réservée le dit, dans la semaine comme hors ligne
     — et le panneau, depuis 4.25.0.2, n'y met alors rien (cf. 208). */
  const ps = await fresh();
  await ps.evaluate(() => {
    const now = Date.now();
    localStorage.setItem('tse:subs', JSON.stringify({ brume: [1, now] }));
    localStorage.setItem('tse:substs', '2:' + now);
  });
  await ps.reload();
  await ps.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  await monter({ chaines: ['brume', 'cobalt'] }, ps);
  const ss = await finir(ps, () => window.__semaine(-1));
  const hs = await finir(ps, () => window.tse.panneau('horsLigne'));
  const samediS = ss.entrees.find((x) => x.id === '6004');
  const brumeS = hs.lignes.find((x) => x.login === 'brume');
  ok('s) abonné à la chaîne : la rediffusion réservée le dit, avec l\'abonnement, dans la semaine et hors ligne ; les autres ne disent rien',
     !!samediS && samediS.restreinte === true && samediS.abonne === true && !!brumeS && brumeS.abonne === true
     && ss.entrees.filter((x) => x.login === 'cobalt' && x.id !== '7002').every((x) => x.restreinte === false && x.abonne === undefined)
     && ss.entrees.find((x) => x.id === '7002')?.abonne === false,
     JSON.stringify({ samedi: samediS && [samediS.restreinte, samediS.abonne], brume: brumeS && brumeS.abonne }));
  await ps.close();

  /* Un abonnement échu n'ouvre plus rien (4.25.0.3) : la mémoire des
     abonnements a noté brume, mais son échéance est passée. La barre le lit
     ainsi ; l'agenda lisait la note brute. */
  const ps2 = await fresh();
  await ps2.evaluate(() => {
    const now = Date.now();
    localStorage.setItem('tse:subs', JSON.stringify({ brume: [1, now, 3, 0, 'gifts', now - 86_400_000, 1] }));
    localStorage.setItem('tse:substs', '2:' + now);
  });
  await ps2.reload();
  await ps2.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
  await monter({ chaines: ['brume'] }, ps2);
  const hs2 = await finir(ps2, () => window.tse.panneau('horsLigne'));
  const brumeS2 = hs2.lignes.find((x) => x.login === 'brume');
  ok('s) …un abonnement échu n\'ouvre plus rien : le cadenas revient',
     !!brumeS2 && brumeS2.derniere.restreinte === true && brumeS2.abonne === false,
     JSON.stringify(brumeS2 && { restreinte: brumeS2.derniere.restreinte, abonne: brumeS2.abonne }));
  await ps2.close();

  /* ── t) EN RETARD SUR SON CRÉNEAU : ENCORE ATTENDUE, ET LA PLUS PROCHE ────
     Un créneau commencé il y a une demi-heure, chaîne hors ligne : il n'est
     pas fini, la semaine le montre encore — « Hors ligne » aussi, en tête. */
  const pt = await monter({ chaines: ['ether', 'p06'], retardataire: true });
  const ht = await finir(pt, () => window.tse.panneau('horsLigne'));
  const maintenantT = await pt.evaluate(() => Date.now());
  ok('t) un créneau commencé mais pas fini reste le prochain direct, et passe devant les créneaux à venir',
     ht.lignes.map((x) => x.login).join() === 'p06,ether' && ht.lignes[0].prochain.titre === 'En retard'
     && ht.lignes[0].prochain.debut < maintenantT && ht.resume.programmees === 2,
     JSON.stringify(ht.lignes.map((x) => [x.login, x.prochain && x.prochain.titre])));
  await pt.close();

  /* ── u) QUI A FINI AVANT LA SEMAINE N'Y A RIEN COMMENCÉ ───────────────────
     Une page neuve, la semaine en cours d'abord : brume et cobalt ont fini
     dimanche soir. 4.25.0 leur accordait un jour de marge — pour un direct du
     dimanche cherché le lundi —, et relisait leurs rediffusions pour rien :
     une diffusion n'est plus qu'au jour où elle a commencé. */
  const pu = await monter({ chaines: ['zinc', 'brume', 'cobalt', 'dune'] });
  const su = await finir(pu, () => window.__semaine(0));
  const logu = await journal(pu);
  ok('u) la semaine en cours, d\'abord : seule la chaîne en direct fait lire ses rediffusions',
     JSON.stringify(ops(logu, 'TseAgendaDiffusions').map((x) => x.logins)) === JSON.stringify([['zinc']])
     && su.entrees.length === 1 && su.entrees[0].type === 'direct',
     JSON.stringify({ diffusions: ops(logu, 'TseAgendaDiffusions').map((x) => x.logins), n: su.entrees.length }));
  await pu.close();

  /* ── v) UNE CHAÎNE OMISE N'EST PAS UNE CHAÎNE QUI N'EXISTE PLUS (4.25.0.2) ─
     Le cas du premier essai réel : une chaîne suivie sortie du menu, de la
     semaine et de « Hors ligne » parce que Twitch l'avait omise d'une
     réponse. Omise une fois, elle garde tout — sa fiche, son planning, sa
     liste — et se redemande une reconfirmation plus tard ; deux fois, elle
     reste, indisponible, en bas : ses directs passés gardés, son avenir tu.
     Servie de nouveau, elle revient d'elle-même. */
  const pv = await monter({ chaines: ['brume', 'ether'] });
  await finir(pv, () => window.__semaine(-1));
  await finir(pv, () => window.tse.panneau('horsLigne'));
  const lots0 = (await journal(pv)).length;
  await pv.evaluate(() => { window.__agendaOmises = { TseAgendaChaines: { ether: 1 }, TseAgendaProgramme: { ether: 1 } }; });
  await action(pv, 'actualiserAgenda');
  const hv1 = await finir(pv, () => window.tse.panneau('horsLigne'), null, false);
  const hv2 = await finir(pv, () => window.tse.panneau('horsLigne'));
  const logv = (await journal(pv)).slice(lots0);
  const fichesV = logv.filter((e) => e.ops[0].nom === 'TseAgendaChaines');
  const etherV1 = hv1.lignes.find((x) => x.login === 'ether');
  ok('v) omise une fois : la chaîne garde sa fiche et son planning, et la page dit qu\'elle attend',
     hv1.attente === true && hv1.lignes.length === 2 && !!etherV1 && !etherV1.indisponible
     && !!etherV1.prochain && etherV1.prochain.titre === 'Suite de la série' && etherV1.dernier !== null,
     JSON.stringify({ attente: hv1.attente, ether: etherV1 }));
  ok('v) …redemandée seule, une reconfirmation plus tard, et servie : personne d\'indisponible',
     JSON.stringify(ops(logv, 'TseAgendaChaines').map((x) => x.logins.slice().sort().join('+'))) === JSON.stringify(['brume+ether', 'ether'])
     && fichesV.length === 2 && fichesV[1].t0 - fichesV[0].t1 >= 1150
     && hv2.attente === false && hv2.lignes.length === 2 && hv2.lignes.every((x) => !x.indisponible),
     JSON.stringify({ fiches: ops(logv, 'TseAgendaChaines').map((x) => x.logins), ecart: fichesV[1] && fichesV[1].t0 - fichesV[0].t1 }));
  // Omise de la liste des rediffusions : la liste d'avant reste, et se redemande.
  const lots1 = (await journal(pv)).length;
  await pv.evaluate(() => { window.__agendaOmises = { TseAgendaDiffusions: { brume: 1 } }; });
  await action(pv, 'actualiserAgenda');
  const sv1 = await finir(pv, () => window.__semaine(-1));
  const logv1 = (await journal(pv)).slice(lots1);
  ok('v) …omise de la liste des rediffusions : la liste d\'avant n\'est pas effacée, et se redemande',
     JSON.stringify(ops(logv1, 'TseAgendaDiffusions').map((x) => x.logins.join())) === JSON.stringify(['brume', 'brume'])
     && sv1.entrees.filter((x) => x.login === 'brume').length === 3 && sv1.notes.echouees === 0,
     JSON.stringify({ listes: ops(logv1, 'TseAgendaDiffusions').map((x) => x.logins), n: sv1.entrees.length }));
  // Omises deux fois d'affilée : indisponibles.
  await pv.evaluate(() => {
    window.__agendaOmises = { TseAgendaChaines: { brume: 2, ether: 2 }, TseAgendaProgramme: { brume: 2, ether: 2 } };
  });
  await action(pv, 'actualiserAgenda');
  const hv3 = await finir(pv, () => window.tse.panneau('horsLigne'));
  const sv3 = await finir(pv, () => window.__semaine(-1));
  const sv3p = await finir(pv, () => window.__semaine(1));
  ok('v) omise deux fois d\'affilée : indisponible, en bas, sous son nom d\'avant — et pas hors ligne pour le résumé',
     hv3.lignes.map((x) => `${x.login}:${x.nom}:${!!x.indisponible}`).join() === 'brume:Brume:true,ether:Ether:true'
     && hv3.lignes.every((x) => /^https:/.test(x.avatar) && !('prochain' in x) && !('dernier' in x))
     && JSON.stringify(hv3.resume) === JSON.stringify({ horsLigne: 0, directs: 0, programmees: 0, muettes: 0 }),
     JSON.stringify({ lignes: hv3.lignes, resume: hv3.resume }));
  ok('v) …ses directs passés restent dans la semaine, ses créneaux à venir n\'y sont plus, et le menu la garde',
     sv3.entrees.filter((x) => x.login === 'brume').length === 3 && sv3p.entrees.length === 0
     && sv3.chaines.map((x) => x.nom).sort().join() === 'Brume,Ether',
     JSON.stringify({ passee: sv3.entrees.length, prochaine: sv3p.entrees.map((x) => x.titre), menu: sv3.chaines }));
  await action(pv, 'actualiserAgenda');
  const hv4 = await finir(pv, () => window.tse.panneau('horsLigne'));
  const sv4p = await finir(pv, () => window.__semaine(1));
  ok('v) …servie de nouveau, elle revient d\'elle-même : son prochain direct, ses créneaux',
     hv4.lignes.every((x) => !x.indisponible) && hv4.lignes.find((x) => x.login === 'ether')?.prochain?.titre === 'Suite de la série'
     && sv4p.entrees.map((x) => x.titre).join() === 'Suite de la série,Sans fin',
     JSON.stringify({ lignes: hv4.lignes.map((x) => [x.login, !!x.indisponible]), prevus: sv4p.entrees.map((x) => x.titre) }));
  await pv.close();

  /* ── w) LA MÉMOIRE NE GARDE QUE LES CHAÎNES QU'ON LIT (4.25.0.2) ──────────
     Les chaînes connues effacées — le roster vidé, la barre vide : la fiche et
     la liste de chaque chaîne s'en vont avec. Un onglet ouvert des jours
     n'accumule rien. */
  const pw = await monter({ chaines: ['brume', 'cobalt'] });
  await finir(pw, () => window.__semaine(-1));
  const rw0 = await pw.evaluate(() => window.tse.panneau.rapport().agenda);
  await pw.evaluate(() => { for (const c of document.querySelectorAll('.side-nav-card')) c.remove(); });
  const purge = await action(pw, 'purge', { quoi: 'roster' });
  const hw = await pw.evaluate(() => window.tse.panneau('horsLigne'));
  const rw1 = await pw.evaluate(() => window.tse.panneau.rapport().agenda);
  ok('w) le roster effacé : chaque fiche et chaque liste s\'en vont, et le rapport compte ce qui est parti',
     rw0.chaines === 2 && rw0.rediffusions > 0 && purge.ok === true && hw.notes.rosterVide === true
     && rw1.chaines === 0 && rw1.rediffusions === 0 && rw1.creneaux === 0 && rw1.purgees.chaines === 2,
     JSON.stringify({ avant: [rw0.chaines, rw0.rediffusions], apres: [rw1.chaines, rw1.rediffusions, rw1.purgees], purge }));
  await pw.close();

  /* ── x) UNE LISTE DE REDIFFUSIONS VAUT TANT QUE LE DERNIER DIRECT EST LE MÊME
     (4.25.0.2). Sur une variante : la fiche périme en 1,5 s, la liste en 15 s.
     Les fiches se relisent à leur fraîcheur ; une liste, seulement quand la
     chaîne a diffusé depuis — ou au bout de sa propre durée.

     LES ATTENTES SE CALCULENT, ELLES NE SE SUPPOSENT PLUS (4.25.0.10). Avec
     une liste à 5 s et trois pauses fixes (1,7 s, 1,7 s, 2,4 s), la deuxième
     vérification exigeait que tout tienne en 5 s depuis la première lecture :
     3,4 s de pauses plus trois collectes, 1,6 s de marge sur une machine
     rapide — et aucune sur une machine chargée, où la liste de cobalt
     périmait trop tôt et se relisait avec celle de brume. C'est ce qui a fait
     échouer une régénération de firefox-prod. Chaque attente part désormais
     de l'heure RÉELLE d'un retour, que le journal des envois donne :
       — les deux premières, jusqu'à ce que les fiches aient périmé, et pas
         plus : sous charge, les collectes durent assez pour qu'il ne reste
         presque rien à attendre ;
       — la dernière, jusqu'à ce que la liste de cobalt ait 15 s, plus une
         demi-seconde.
     La liste vaut 15 s : 10 s, essayées d'abord avec les pauses fixes, ne
     laissaient que 0,4 s de marge, trois cœurs sur quatre occupés. Le
     diagnostic dit les deux marges : celle de cobalt à la deuxième
     vérification, celle de brume, relue entre-temps, à la troisième. */
  const { page: px, ratees: rx } = await pageVariante([[/AGENDA_TTL:\s*30_000/, 'AGENDA_TTL: 1_500'],
                                                       [/AGENDA_TTL_LISTES:\s*6 \* 3_600_000/, 'AGENDA_TTL_LISTES: 15_000']]);
  const TTL_FICHES_X = 1_500;
  const TTL_LISTES_X = 15_000;
  // L'heure du dernier retour d'une opération (et d'une chaîne, s'il y a lieu), dans un journal.
  const revenue = (log, nom, login = null) => Math.max(...log
    .filter((e) => e.t1 && e.ops.some((x) => x.nom === nom && (!login || x.logins.includes(login))))
    .map((e) => e.t1));
  const attendreJusqua = async (t) => {
    const reste = t - await px.evaluate(() => Date.now());
    if (reste > 0) await wait(px, reste);
  };
  await monter({ chaines: ['brume', 'cobalt'] }, px);
  await finir(px, () => window.__semaine(-1));
  const logx0 = await journal(px);
  const nx0 = logx0.length;
  await attendreJusqua(revenue(logx0, 'TseAgendaChaines') + TTL_FICHES_X + 300);
  await finir(px, () => window.__semaine(-1));
  const logx1 = (await journal(px)).slice(nx0);
  /* Brume diffuse de nouveau : un dernier direct neuf, son archive — et elle a
     rouvert ses rediffusions : le jeton de la nouvelle ne réserve rien. */
  const kx = await px.evaluate(() => {
    const a = window.__agenda.brume;
    const debut = Date.now() - 5 * 3_600_000;
    a.videos.unshift({ id: '6009', titre: 'Brume — ce soir', debut: new Date(debut).toISOString(), duree: 4 * 3600,
                       vues: 5, jeu: 'Enshrouded', diffusion: '710009' });
    a.dernier = { id: '710009', fin: new Date(debut + 4 * 3_600_000 + 3000).toISOString() };
    return debut >= window.__w(0).debut ? 0 : -1;
  });
  const logx1b = await journal(px);
  const nx1 = logx1b.length;
  await attendreJusqua(revenue(logx1b, 'TseAgendaChaines') + TTL_FICHES_X + 300);
  await finir(px, () => window.__semaine(-1));
  const logx2 = (await journal(px)).slice(nx1);
  const sxk = await finir(px, (k) => window.__semaine(k), kx);
  const logxTout = await journal(px);
  const nx2 = logxTout.length;
  const cobaltLue = revenue(logx0, 'TseAgendaDiffusions', 'cobalt');
  const brumeLue = revenue(logx2, 'TseAgendaDiffusions', 'brume');
  const echeance = cobaltLue + TTL_LISTES_X + 500;
  await attendreJusqua(echeance);
  const marges = { cobaltAuxDeuxiemes: TTL_LISTES_X - (Math.min(...logx2.map((e) => e.t0)) - cobaltLue),
                   brumeAuxTroisiemes: TTL_LISTES_X - (echeance - brumeLue) };
  await finir(px, () => window.__semaine(-1));
  const logx3 = (await journal(px)).slice(nx2);
  const listes = (log) => JSON.stringify(ops(log, 'TseAgendaDiffusions').map((x) => x.logins.slice().sort().join('+')));
  ok('x) les fiches se relisent à leur fraîcheur ; les listes restent, le dernier direct n\'ayant pas changé',
     rx.length === 0 && ops(logx1, 'TseAgendaChaines').length === 1 && listes(logx1) === '[]',
     JSON.stringify({ rx, fiches: ops(logx1, 'TseAgendaChaines').length, listes: listes(logx1) }));
  ok('x) …la chaîne qui a diffusé depuis relit la sienne, elle seule, et sa nouvelle rediffusion paraît',
     listes(logx2) === JSON.stringify(['brume']) && sxk.entrees.some((x) => x.id === '6009'),
     JSON.stringify({ listes: listes(logx2), k: kx, ids: sxk.entrees.map((x) => x.id) }));
  const jetonsX2 = ops(logx2, 'TseAgendaAcces').flatMap((x) => x.ids);
  const neuveX = sxk.entrees.find((x) => x.id === '6009');
  ok('x) …le jeton de sa nouvelle archive se relit avec elle, et ses rediffusions ne sont plus dites réservées',
     jetonsX2.join() === '6009' && neuveX && neuveX.restreinte === false,
     JSON.stringify({ jetonsX2, neuveX }));
  ok('x) …et au bout de sa durée, une liste se relit même sans direct nouveau',
     listes(logx3) === JSON.stringify(['cobalt']), JSON.stringify({ listes: listes(logx3), marges }));
  await px.close();

  /* ── y) LE DIRECT SANS ARCHIVE QU'ON A VU COMMENCER (4.25.0.2) ────────────
     La barre voit nuee en direct ; l'agenda, lui, ne la lit pas pendant ce
     temps : seule la mémoire des directs en garde l'origine. Le direct finit
     sans archive. La semaine le place au jour où il a commencé, « Hors
     ligne » en sait le début. Le même direct se reconnaît à son identifiant —
     à défaut, à une fin qui suit de près la dernière fois qu'on l'a vu : une
     reprise trop courte pour être archivée. Un autre, fini bien après, ne
     reçoit pas son origine. */
  const py = await monter({ chaines: ['nuee'], nuee: true });
  await attendre(py, () => !!document.querySelector('.side-nav-card[data-tse-login="nuee"] .tse-uptime'), 10_000);
  const debutNuee = await py.evaluate(() => Date.parse(window.__fx.nuee.createdAt));
  const finNuee = await py.evaluate(() => {
    const fin = new Date(Date.now() - 1000).toISOString();
    window.__fx.nuee = null;
    window.__agenda.nuee.dernier = { id: '760001', fin };
    return Date.parse(fin);
  });
  // Que la barre l'ait relevé hors ligne : son cache a le dernier mot sur le direct.
  await wait(py, 1500);
  const sy1 = await finir(py, () => window.__semaine(0));
  const hy1 = await finir(py, () => window.tse.panneau('horsLigne'));
  const sansY1 = sy1.entrees.find((x) => x.type === 'sansRediffusion');
  ok('y) vu commencer par la barre seule, fini sans archive : il a son jour, de son début à sa fin',
     !!sansY1 && sansY1.login === 'nuee' && sansY1.debut === debutNuee && sansY1.fin === finNuee && sy1.entrees.length === 1,
     JSON.stringify({ entrees: sy1.entrees, attendu: [debutNuee, finNuee] }));
  ok('y) …et « Hors ligne » en sait le début',
     JSON.stringify(hy1.lignes[0]?.dernier) === JSON.stringify({ debut: debutNuee, t: finNuee, revoir: false }),
     JSON.stringify(hy1.lignes[0]?.dernier));
  const finReprise = await py.evaluate(() => {
    const fin = new Date(Date.now()).toISOString();
    window.__agenda.nuee.dernier = { id: '760002', fin };
    return Date.parse(fin);
  });
  await action(py, 'actualiserAgenda');
  const sy2 = await finir(py, () => window.__semaine(0));
  const sansY2 = sy2.entrees.find((x) => x.type === 'sansRediffusion');
  ok('y) …une reprise trop courte pour être archivée — un autre identifiant, une fin dans le quart d\'heure — garde l\'origine',
     !!sansY2 && sansY2.debut === debutNuee && sansY2.fin === finReprise && sy2.entrees.length === 1,
     JSON.stringify({ entrees: sy2.entrees, attendu: [debutNuee, finReprise] }));
  await py.evaluate(() => {
    window.__agenda.nuee.dernier = { id: '760003', fin: new Date(Date.now() + 20 * 60_000).toISOString() };
  });
  await action(py, 'actualiserAgenda');
  const sy3 = await finir(py, () => window.__semaine(0));
  ok('y) …un autre direct, que la barre n\'a pas vu, fini bien après : l\'origine d\'un autre ne lui est pas prêtée',
     sy3.entrees.length === 0, JSON.stringify(sy3.entrees));
  await py.close();

  /* Lue pendant le direct, la fiche le dit en cours ; la barre le voit finir
     ensuite : la fiche se relit sans attendre sa fraîcheur. */
  const py2 = await monter({ chaines: ['nuee'], nuee: true });
  await attendre(py2, () => !!document.querySelector('.side-nav-card[data-tse-login="nuee"] .tse-uptime'), 10_000);
  const sy20 = await finir(py2, () => window.__semaine(0));
  // La barre le revoit en direct APRÈS la lecture de la fiche.
  await wait(py2, 1300);
  const ny0 = (await journal(py2)).length;
  await py2.evaluate(() => {
    window.__fx.nuee = null;
    window.__agenda.nuee.dernier = { id: '760001', fin: new Date(Date.now() - 1000).toISOString() };
  });
  await attendre(py2, () => window.__semaine(0).entrees.some((e) => e.type === 'sansRediffusion'), 10_000);
  const logy = (await journal(py2)).slice(ny0);
  ok('y) …lue pendant le direct, la fiche se relit dès que la barre le voit fini, sans attendre sa fraîcheur',
     sy20.entrees.some((x) => x.type === 'direct' && x.login === 'nuee')
     && ops(logy, 'TseAgendaChaines').map((x) => x.logins.join()).join() === 'nuee',
     JSON.stringify({ avant: sy20.entrees.map((x) => x.type), fiches: ops(logy, 'TseAgendaChaines').map((x) => x.logins) }));
  await py2.close();

  /* ── z) …OU QUE LA FICHE A LU EN COURS ─────────────────────────────────────
     Onde est en direct pour l'agenda seul : la barre ne la connaît pas, la
     mémoire des directs n'en sait rien. La fiche lue pendant le direct en
     garde le début ; relue après, sans archive, il a son jour quand même. */
  const pz = await monter({ chaines: ['onde'], onde: true });
  const sz0 = await finir(pz, () => window.__semaine(0));
  const debutOnde = await pz.evaluate(() => Date.parse(window.__agenda.onde.enDirect.createdAt));
  const finOnde = await pz.evaluate(() => {
    const fin = new Date(Date.now() - 1000).toISOString();
    delete window.__agenda.onde.enDirect;
    window.__agenda.onde.dernier = { id: '770001', fin };
    return Date.parse(fin);
  });
  await action(pz, 'actualiserAgenda');
  const sz1 = await finir(pz, () => window.__semaine(0));
  const sansZ = sz1.entrees.find((x) => x.type === 'sansRediffusion');
  ok('z) en direct pour l\'agenda seul, puis fini sans archive : le début lu en cours lui donne son jour',
     sz0.entrees.length === 1 && sz0.entrees[0].type === 'direct' && sz0.entrees[0].debut === debutOnde
     && !!sansZ && sansZ.login === 'onde' && sansZ.debut === debutOnde && sansZ.fin === finOnde && sz1.entrees.length === 1,
     JSON.stringify({ avant: sz0.entrees, apres: sz1.entrees }));
  await pz.close();

  /* Indisponible, ce que sa fiche disait du présent ne vaut plus : la chaîne
     qu'elle disait en direct n'y est plus, ni dans la semaine ni au compte des
     directs de « Hors ligne », qui la dit indisponible. */
  const pz2 = await monter({ chaines: ['onde'], onde: true });
  const sz20 = await finir(pz2, () => window.__semaine(0));
  await pz2.evaluate(() => { window.__agendaOmises = { TseAgendaChaines: { onde: 2 }, TseAgendaProgramme: { onde: 2 } }; });
  await action(pz2, 'actualiserAgenda');
  const hz2 = await finir(pz2, () => window.tse.panneau('horsLigne'));
  const sz21 = await finir(pz2, () => window.__semaine(0));
  ok('z) …indisponible, sa fiche ne la dit plus en direct : rien dans la semaine, et « Hors ligne » la dit indisponible',
     sz20.entrees[0]?.type === 'direct' && sz21.entrees.length === 0 && hz2.resume.directs === 0
     && hz2.lignes.length === 1 && hz2.lignes[0].indisponible > 0,
     JSON.stringify({ avant: sz20.entrees.map((x) => x.type), apres: sz21.entrees, hors: hz2.lignes, resume: hz2.resume }));
  await pz2.close();

  /* ── α) LE JETON DE LECTURE, À L'ÉPREUVE (4.25.0.3) ──────────────────────
     Un jeton en panne se redemande seul ; le schéma qui refuse le jeton
     n'arrête que le cadenas — les fiches, le planning et les listes se
     lisent, et le rapport le dit. */
  const pa1 = await monter({ chaines: ['brume', 'cobalt'], jetons: ['6004'] });
  const ha1 = await finir(pa1, () => window.tse.panneau('horsLigne'));
  const loga1 = await journal(pa1);
  const brumeA1 = ha1.lignes.find((x) => x.login === 'brume');
  ok('α) un jeton en panne : lui seul se redemande, et la chaîne finit dite fermée',
     JSON.stringify(ops(loga1, 'TseAgendaAcces').map((x) => x.ids.slice().sort().join('+'))) === JSON.stringify(['6004+7000', '6004'])
     && !!brumeA1 && brumeA1.derniere.restreinte === true && ha1.notes.echouees === 0,
     JSON.stringify({ jetons: ops(loga1, 'TseAgendaAcces').map((x) => x.ids), brume: brumeA1 && brumeA1.derniere.restreinte }));
  await pa1.close();
  const pa2 = await monter({ chaines: ['brume', 'cobalt'], schema: { TseAgendaAcces: true } });
  const ha2 = await finir(pa2, () => window.tse.panneau('horsLigne'));
  const sa2 = await finir(pa2, () => window.__semaine(-1));
  await pa2.evaluate(() => window.tse.panneau('horsLigne'));
  await wait(pa2, 300);
  const loga2 = await journal(pa2);
  const rapa2 = await pa2.evaluate(() => window.tse.panneau.rapport());
  ok('α) …le schéma refuse le jeton : un essai, pas un de plus ; plus de cadenas, et tout le reste se lit',
     ops(loga2, 'TseAgendaAcces').length === 1 && rapa2.agenda.acces.refuse === true && rapa2.agenda.acces.schema === 1
     && ha2.lignes.length === 2 && ha2.lignes.every((x) => x.derniere && x.derniere.restreinte === (x.login === 'cobalt' ? false : false))
     && sa2.entrees.length === 10 && sa2.entrees.filter((x) => x.restreinte).map((x) => x.id).join() === '7002'
     && (rapa2.erreurs || []).some((x) => x.source === 'agenda' && /TseAgendaAcces/.test(x.message)),
     JSON.stringify({ jetons: ops(loga2, 'TseAgendaAcces').length, acces: rapa2.agenda.acces, n: sa2.entrees.length }));
  await pa2.close();

  /* ── β) UNE SEMAINE ANCIENNE D'UNE CHAÎNE PROLIFIQUE (4.25.0.3) ──────────
     Deux directs par jour : douze rediffusions couvrent six jours, quarante
     vingt. Il y a trois semaines, il en faut cent ; il y a huit, même cent
     n'y remontent pas — la vue le dit au lieu de se taire. */
  const pb = await monter({ chaines: ['flot'], flot: true });
  const sb3 = await finir(pb, () => window.__semaine(-3));
  const logb = await journal(pb);
  const sb8 = await finir(pb, () => window.__semaine(-8));
  const logb8 = (await journal(pb)).slice(logb.length);
  ok('β) il y a trois semaines : douze, puis quarante, puis cent rediffusions — et la semaine entière',
     JSON.stringify(ops(logb, 'TseAgendaDiffusions').map((x) => x.n)) === JSON.stringify([12, 40, 100])
     && sb3.entrees.length === 14 && sb3.notes.incompletes === 0,
     JSON.stringify({ n: ops(logb, 'TseAgendaDiffusions').map((x) => x.n), entrees: sb3.entrees.length, notes: sb3.notes }));
  ok('β) …il y a huit semaines, cent n\'y remontent pas : rien de plus ne se demande, et la vue le dit',
     ops(logb8, 'TseAgendaDiffusions').length === 0 && sb8.notes.incompletes === 1,
     JSON.stringify({ n: ops(logb8, 'TseAgendaDiffusions').map((x) => x.n), notes: sb8.notes }));
  await pb.close();

  /* ── γ) UNE LISTE TAILLÉE GARDE CE QU'ELLE COUVRAIT (4.25.0.3) ───────────
     Douze rediffusions, dont onze de plus de soixante-dix jours : la purge
     les retire. La liste remontait pourtant au-delà de la semaine regardée —
     elle ne se redemande pas plus longue pour autant. */
  /* LA SEMAINE PASSÉE AUSSI, avant de compter. L'archive « d'hier » finit
     vingt-cinq heures avant l'instant du banc : un lundi, c'est la semaine
     d'avant, la semaine en cours n'a rien à demander à « rare » (cf.
     `actifDepuis`), et la première demande partait pendant la vue d'il y a
     trois semaines — rouge le lundi et le mardi matin, vert le reste de la
     semaine. L'une des deux vues la demande, quel que soit le jour. */
  const pg = await monter({ chaines: ['rare'], rare: true });
  await finir(pg, () => window.__semaine(0));
  await finir(pg, () => window.__semaine(-1));
  const ng0 = (await journal(pg)).length;
  const sg = await finir(pg, () => window.__semaine(-3));
  const logg = (await journal(pg)).slice(ng0);
  const rapg = await pg.evaluate(() => window.tse.panneau.rapport().agenda);
  ok('γ) les onze plus vieilles purgées, la liste couvre encore la semaine : rien ne se redemande',
     rapg.purgees.rediffusions === 11 && ops(logg, 'TseAgendaDiffusions').length === 0
     && sg.entrees.length === 0 && sg.notes.incompletes === 0,
     JSON.stringify({ purgees: rapg.purgees, listes: ops(logg, 'TseAgendaDiffusions').map((x) => x.n), notes: sg.notes }));
  await pg.close();

  /* ── δ) LA MÉMOIRE GARDÉE (4.25.0.4) ──────────────────────────────────────
     « À chaque rechargement, l'agenda se recharge de zéro. » Ce qu'il a lu est
     désormais dans la base IndexedDB « tse-agenda », une entrée par chaîne,
     et relu à la première vue : rechargée, la page montre tout de suite ce
     qu'elle savait, et ne redemande que ce qui a passé sa fraîcheur. */
  const base = (p, fn, arg = null) => p.evaluate(([f, a]) => new Promise((ok) => {
    const q = indexedDB.open('tse-agenda');
    q.onsuccess = () => {
      const db = q.result;
      if (!db.objectStoreNames.contains('chaines')) { db.close(); ok(null); return; }
      const tx = db.transaction('chaines', 'readwrite');
      const st = tx.objectStore('chaines');
      Promise.resolve(new Function('st', 'arg', 'lire', f)(st, a, (r) => new Promise((res) => { r.onsuccess = () => res(r.result); })))
        .then((v) => { tx.oncomplete = () => { db.close(); ok(v); }; });
    };
    q.onerror = () => ok('erreur');
  }), [fn, arg]);
  const cles = (p) => base(p, 'return lire(st.getAllKeys());');
  const QUATRE = ['brume', 'cobalt', 'dune', 'ether'];
  const pd = await monter({ chaines: QUATRE });
  const hd1 = await finir(pd, () => window.tse.panneau('horsLigne'));
  const sd1 = await finir(pd, () => window.__semaine(-1));
  await wait(pd, 600);
  const memo1 = await pd.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const cles1 = await cles(pd);
  const recharger = async (p, o) => {
    await p.reload();
    await p.evaluate(() => { try { localStorage.setItem('tse:indice', 'vu'); } catch { /* stockage refusé */ } });
    await p.evaluate(outiller);
    await p.evaluate(decor, o);
  };
  await recharger(pd, { chaines: QUATRE });
  const premierD = await pd.evaluate(() => window.tse.panneau('horsLigne'));
  const hd2 = await finir(pd, () => window.tse.panneau('horsLigne'));
  const sd2 = await finir(pd, () => window.__semaine(-1));
  const logd2 = await journal(pd);
  const rapd2 = await pd.evaluate(() => window.tse.panneau.rapport().agenda);
  const resume = (v) => JSON.stringify(v.lignes ? v.lignes.map((l) => [l.login, l.derniere && l.derniere.id, l.abonne])
    : v.entrees.map((e) => [e.type, e.login, e.id || e.debut, e.restreinte]));
  ok('δ) écrite au fil de la collecte, une entrée par chaîne lue ; rechargée, la page la relit, et rien ne repart vers Twitch',
     memo1.ecritures >= 1 && memo1.echecs === 0 && JSON.stringify((cles1 || []).slice().sort()) === JSON.stringify(QUATRE)
     && logd2.length === 0 && rapd2.memoire.base === 'ouverte' && rapd2.memoire.restaurees === 4
     && resume(hd2) === resume(hd1) && resume(sd2) === resume(sd1),
     JSON.stringify({ memo1, cles1, envois: logd2.length, memoire: rapd2.memoire, h: resume(hd2) === resume(hd1), s: resume(sd2) === resume(sd1) }));
  ok('δ) …pendant qu\'elle la lit, la vue dit qu\'elle travaille — elle ne se dit pas vide',
     premierD.enCours === true && premierD.attente === true, JSON.stringify({ enCours: premierD.enCours, attente: premierD.attente }));

  /* Un autre onglet a écrit plus récent : l'écriture de celui-ci relit
     l'entrée et la garde. Et ce qu'il sait de plus récent, il l'écrit. */
  await base(pd, `return lire(st.get('brume')).then((r) => { if (!r) return; r.f = { ...r.f, ts: Date.now() + 600000,
    titre: 'Écrite par un autre onglet' }; st.put(r, 'brume'); });`);
  const avantActualiser = await pd.evaluate(() => Date.now());
  await action(pd, 'actualiserAgenda');
  await finir(pd, () => window.tse.panneau('horsLigne'));
  await wait(pd, 600);
  const tsCobalt = await base(pd, "return lire(st.get('cobalt')).then((r) => (r && r.f ? r.f.ts : null));");
  await recharger(pd, { chaines: QUATRE });
  const hd3 = await finir(pd, () => window.tse.panneau('horsLigne'));
  const brumeD3 = hd3.lignes.find((l) => l.login === 'brume');
  ok('δ) …plusieurs onglets : une entrée plus récente écrite ailleurs est gardée, et ce qui est plus récent ici remplace le reste',
     !!brumeD3 && brumeD3.titre === 'Écrite par un autre onglet' && tsCobalt >= avantActualiser,
     JSON.stringify({ titre: brumeD3 && brumeD3.titre, tsCobalt: tsCobalt - avantActualiser }));

  /* UNE BASE ABÎMÉE. Un enregistrement illisible — une fiche sans date, une
     clé qui n'est pas un login, une valeur qui n'est pas un objet — ne se
     relit pas, et sort de la base à l'écriture suivante ; la chaîne se
     redemande, et elle seule. */
  await base(pd, `st.put({ f: { ts: 'hier' }, d: 'rien', a: 7 }, 'dune');
    st.put({ f: { ts: 1, nom: 'X' } }, 'Pas un login'); st.put(42, 'zinc'); return 1;`);
  await recharger(pd, { chaines: QUATRE });
  await finir(pd, () => window.tse.panneau('horsLigne'));
  await wait(pd, 600);
  const logAbime = await journal(pd);
  const memoAbime = await pd.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const clesAbime = await cles(pd);
  ok('δ) …une base abîmée : l\'illisible ne se relit pas et sort de la base, la chaîne seule se redemande',
     memoAbime.restaurees === 3 && memoAbime.echecs === 0 && memoAbime.retirees >= 3
     && JSON.stringify(ops(logAbime, 'TseAgendaChaines').map((x) => x.logins)) === '[["dune"]]'
     && JSON.stringify((clesAbime || []).slice().sort()) === JSON.stringify(QUATRE),
     JSON.stringify({ memoAbime, chaines: ops(logAbime, 'TseAgendaChaines').map((x) => x.logins), clesAbime }));

  /* UNE FICHE PLAUSIBLE, D'UNE FORME QUE LE RÉSEAU N'ÉCRIT PAS (4.25.0.9). La
     base est celle de twitch.tv : n'importe quel script de la page l'écrit.
     L'identifiant de la dernière archive, relu tel quel, partait dans le
     TEXTE de la requête des jetons : il est fait de chiffres, ou la fiche ne
     se relit pas — elle se redemande, et seule elle. De même un jeton dont
     l'avis n'est pas un booléen : il se redemande. Ce qui, dans le même
     enregistrement, a la forme se relit. Mutant — la validation de surface
     d'avant (une date et un nom). */
  const FORGE = '1", params: {}) { value } x: user(login: "y';
  await base(pd, `return lire(st.get('cobalt')).then((r) => {
      r.f = { ...r.f, derniere: { ...r.f.derniere, id: arg } };
      st.put(r, 'cobalt');
      return lire(st.get('brume')).then((b) => { b.a = { ...b.a, fermee: 'oui' }; st.put(b, 'brume'); return 1; });
    });`, FORGE);
  const jetonBrume = await base(pd, "return lire(st.get('brume')).then((r) => (r && r.a ? r.a.video : null));");
  await recharger(pd, { chaines: QUATRE });
  // Le texte de chaque requête, entier : c'est lui qu'une injection toucherait.
  await pd.evaluate(() => {
    window.__textes = [];
    const avant = window.fetch;
    window.fetch = async (url, opt) => {
      try { for (const o of JSON.parse(opt.body)) window.__textes.push(o.query || ''); } catch { /* pas du JSON */ }
      return avant(url, opt);
    };
  });
  await finir(pd, () => window.tse.panneau('horsLigne'));
  await wait(pd, 600);
  const logForme = await journal(pd);
  const textes = await pd.evaluate(() => window.__textes);
  const memoForme = await pd.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const idCobalt = await base(pd, "return lire(st.get('cobalt')).then((r) => (r && r.f && r.f.derniere ? r.f.derniere.id : null));");
  // Hors des chaînes littérales, le texte d'une requête ne doit nommer que des jetons.
  const horsChaines = textes.map((q) => q.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
  ok('δ) …une fiche dont la dernière archive porte un identifiant forgé ne se relit pas : elle se redemande, et rien n\'en passe dans une requête',
     JSON.stringify(ops(logForme, 'TseAgendaChaines').map((x) => x.logins)) === '[["cobalt"]]'
     && textes.length > 0 && !textes.some((q) => q.includes('user(login: \\"y') || q.includes('user(login: "y'))
     && !horsChaines.some((q) => /\buser\(/.test(q)) && /^\d+$/.test(idCobalt || '') && memoForme.restaurees === 4,
     JSON.stringify({ chaines: ops(logForme, 'TseAgendaChaines').map((x) => x.logins), idCobalt, memoForme,
                      textes: textes.filter((q) => /TseAgendaAcces/.test(q)) }));
  ok('δ) …un jeton dont l\'avis n\'est pas un booléen non plus : il se redemande',
     !!jetonBrume && ops(logForme, 'TseAgendaAcces').some((x) => x.ids.includes(jetonBrume)),
     JSON.stringify({ jetonBrume, acces: ops(logForme, 'TseAgendaAcces').map((x) => x.ids) }));

  /* Une chaîne qu'on ne suit plus sort de la base ; « Effacer l'historique » la
     vide. SA CARTE QUITTE LA BARRE AVEC ELLE, comme chez Twitch : une chaîne que
     la barre montre est suivie, et le balayage la reprend dans le registre. Le
     décor la laissait affichée ; un balayage entre le retrait et la lecture de
     l'agenda la rendait donc aux chaînes suivies, et rien ne la purgeait : rouge
     dès que la machine était chargée. */
  await pd.evaluate(() => {
    for (const c of document.querySelectorAll('.side-nav-card')) if (c.querySelector('a[href="/ether"]')) c.remove();
    const o = JSON.parse(localStorage.getItem('tse:roster') || '{}');
    o.ether = -Date.now();
    localStorage.setItem('tse:roster', JSON.stringify(o));
    window.dispatchEvent(new StorageEvent('storage', { key: 'tse:roster', newValue: JSON.stringify(o) }));
  });
  await finir(pd, () => window.tse.panneau('horsLigne'));
  /* La base se purge en écrivant, après la lecture : attendue jusqu'à cinq
     secondes, et non six cents millisecondes — sous la charge du banc
     complet, l'écriture venait après (4.32.0.1). Une purge qui ne vient
     jamais laisse ether dans la base, et l'assertion le dit. */
  let cles4 = null;
  for (let i = 0; i < 25; i++) {
    await wait(pd, 200);
    cles4 = await cles(pd);
    if (Array.isArray(cles4) && !cles4.includes('ether')) break;
  }
  await pd.evaluate(() => window.tse.reset());
  await wait(pd, 400);
  const cles5 = await cles(pd);
  ok('δ) …une chaîne qu\'on ne suit plus sort de la base, et « Effacer l\'historique » la vide',
     JSON.stringify((cles4 || []).slice().sort()) === JSON.stringify(['brume', 'cobalt', 'dune'])
     && Array.isArray(cles5) && cles5.length === 0, JSON.stringify({ cles4, cles5 }));

  /* « EFFACER » PENDANT LA LECTURE DE LA BASE : ce qu'elle lisait ne revient
     pas en mémoire, quand bien même la lecture était partie avant. */
  const rosterQuatre = (p) => attendre(p, () => { try { return window.tse.panneau('roster').lignes.length >= 4; } catch { return false; } }, 15_000);
  await recharger(pd, { chaines: QUATRE });
  await rosterQuatre(pd);
  await finir(pd, () => window.tse.panneau('horsLigne'));
  await wait(pd, 600);
  const cles6 = await cles(pd);
  await recharger(pd, { chaines: QUATRE });
  await rosterQuatre(pd);
  // La barre vidée d'abord, que les chaînes ne reviennent pas par elle (cf. η).
  await pd.evaluate(() => {
    for (const c of document.querySelectorAll('.side-nav-card')) c.remove();
    window.tse.panneau('horsLigne');
    window.tse.reset();
  });
  await wait(pd, 400);
  const memo7 = await pd.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const cles7 = await cles(pd);
  ok('δ) …« Effacer » pendant la lecture de la base : rien de ce qu\'elle lisait ne revient',
     (cles6 || []).length === 4 && memo7.base === 'ouverte' && memo7.restaurees === 0
     && Array.isArray(cles7) && cles7.length === 0,
     JSON.stringify({ cles6, memo7, cles7 }));
  await pd.close();

  /* UNE BASE QUI NE S'OUVRE PAS : l'agenda vit sans elle, comme avant la
     4.25.0.4 — il collecte et montre —, le journal le dit une fois, et rien
     ne tente de s'y écrire. */
  const pHs = await monter({ chaines: ['brume', 'cobalt'] });
  await pHs.evaluate(() => {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: { open: () => {
      const q = {};
      setTimeout(() => { q.error = new DOMException('refusée', 'UnknownError'); if (q.onerror) q.onerror(); }, 0);
      return q;
    } } });
  });
  const hHs = await finir(pHs, () => window.tse.panneau('horsLigne'));
  await wait(pHs, 800);
  const rapHs = await pHs.evaluate(() => ({ memoire: window.tse.panneau.rapport().agenda.memoire,
    illisible: window.tse.panneau.rapport().erreurs.filter((e) => e.source === 'stockage').map((e) => [e.message, e.n]) }));
  ok('δ) …une base qui ne s\'ouvre pas : l\'agenda collecte et montre sans elle, le journal le dit une fois, rien ne s\'y écrit',
     hHs.lignes.length === 2 && hHs.enCours === false && rapHs.memoire.base === 'indisponible'
     && rapHs.memoire.ecritures === 0 && rapHs.memoire.echecs === 0 && rapHs.memoire.aEcrire === 2
     && JSON.stringify(rapHs.illisible) === JSON.stringify([['agenda : base illisible', 1]]),
     JSON.stringify({ lignes: hHs.lignes.length, enCours: hHs.enCours, ...rapHs }));
  await pHs.close();

  /* UNE ÉCRITURE REFUSÉE — un quota plein — ne se retente pas en boucle :
     une fois, puis au bout de la reprise (1,5 s au banc, une minute en
     production), et ce qui attendait s'écrit alors. */
  const pQuota = await monter({ chaines: ['brume', 'cobalt'] });
  await pQuota.evaluate(() => {
    const vraie = IDBDatabase.prototype.transaction;
    window.__transactionVraie = vraie;
    window.__refus = [];
    IDBDatabase.prototype.transaction = function (n, mode) {
      if (mode === 'readwrite') { window.__refus.push(Math.round(performance.now())); throw new DOMException('plein', 'QuotaExceededError'); }
      return vraie.call(this, n, mode);
    };
  });
  await finir(pQuota, () => window.tse.panneau('horsLigne'));
  await wait(pQuota, 900);
  const quota1 = await pQuota.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const refus = await pQuota.evaluate(() => { IDBDatabase.prototype.transaction = window.__transactionVraie; return window.__refus; });
  await attendre(pQuota, () => window.tse.panneau.rapport().agenda.memoire.ecritures > 0, 3_000);
  const quota2 = await pQuota.evaluate(() => window.tse.panneau.rapport().agenda.memoire);
  const clesQuota = await cles(pQuota);
  ok('δ) …une écriture refusée ne se retente qu\'au bout de la reprise, et ce qui attendait s\'écrit alors',
     quota1.echecs >= 1 && quota1.echecs === refus.length && refus.every((t, i) => !i || t - refus[i - 1] >= 1_400)
     && quota1.ecritures === 0 && quota1.aEcrire === 2
     && quota2.echecs === refus.length && quota2.ecritures === 1 && quota2.aEcrire === 0 && (clesQuota || []).length === 2,
     JSON.stringify({ quota1, quota2, refus, clesQuota }));
  await pQuota.close();

  /* Rechargée APRÈS la fraîcheur des fiches (variante à 1,5 s) : les fiches
     seules se relisent — listes et jetons valent six heures. Et un « en
     direct » relu d'une base périmée n'est pas cru : onde, en direct pour
     l'agenda seul, n'y est plus dite en direct avant d'avoir été relue. */
  const { page: pmem, ratees: rmem } = await pageVariante([[/AGENDA_TTL:\s*30_000/, 'AGENDA_TTL: 1_500']]);
  const OMEM = { chaines: ['brume', 'cobalt', 'onde'], onde: true };
  await monter(OMEM, pmem);
  const hmem1 = await finir(pmem, () => window.tse.panneau('horsLigne'));
  await wait(pmem, 600);
  await recharger(pmem, { ...OMEM, retard: { TseAgendaChaines: 900 } });
  await wait(pmem, 1_700);
  await pmem.evaluate(() => window.tse.panneau('horsLigne'));
  await attendre(pmem, () => window.tse.panneau.rapport().agenda.memoire.base === 'ouverte', 3_000);
  // Le rapport ne relance rien : si la collecte tourne, elle est partie d'elle-même.
  const partieSeule = await pmem.evaluate(() => window.tse.panneau.rapport().agenda.enCours);
  const hmem2 = await pmem.evaluate(() => window.tse.panneau('horsLigne'));
  const hmem3 = await finir(pmem, () => window.tse.panneau('horsLigne'));
  const logmem = await journal(pmem);
  ok('δ) …rechargée après la fraîcheur des fiches : elles seules se relisent, listes et jetons restent',
     rmem.length === 0 && ops(logmem, 'TseAgendaChaines').length === 1 && ops(logmem, 'TseAgendaChaines')[0].logins.length === 3
     && ops(logmem, 'TseAgendaAcces').length === 0 && ops(logmem, 'TseAgendaDiffusions').length === 0,
     JSON.stringify({ rmem, ops: logmem.map((e) => e.ops.map((x) => `${x.nom}:${x.logins.length || x.ids.length}`)) }));
  ok('δ) …un « en direct » périmé n\'est pas cru le temps de le relire : la fiche le redit ensuite',
     hmem1.resume.directs === 1 && hmem2.enCours === true && hmem2.resume.directs === 0 && hmem2.lignes.some((l) => l.login === 'onde')
     && hmem3.resume.directs === 1 && !hmem3.lignes.some((l) => l.login === 'onde'),
     JSON.stringify({ d1: hmem1.resume.directs, d2: hmem2.resume.directs, enCours: hmem2.enCours, d3: hmem3.resume.directs }));
  ok('δ) …la collecte demandée pendant la lecture part dès la lecture finie, sans attendre une autre vue',
     partieSeule === true, JSON.stringify({ partieSeule }));
  await pmem.close();

  /* ── ε) LES JETONS, QUINZE ALIAS AU PLUS (4.25.0.4) ───────────────────────
     MESURÉ au rapport de la 4.25.0.3 : vingt-cinq alias, et Twitch refuse la
     requête entière — « exceeds the root field aliases limit allowed (15) ».
     Vingt-trois chaînes qui archivent : quinze, puis huit, sans un refus. */
  const pe = await monter({ archivees: 20 });
  await finir(pe, () => window.tse.panneau('horsLigne'));
  const loge = await journal(pe);
  const rape = await pe.evaluate(() => window.tse.panneau.rapport().agenda);
  const jetonsE = ops(loge, 'TseAgendaAcces').map((x) => x.ids.length);
  ok('ε) vingt-trois jetons : quinze, puis huit — la borne de Twitch, et pas un refus',
     jetonsE.join() === '15,8' && rape.acces.limites === 0 && rape.acces.refus === 0 && rape.acces.servis === 2,
     JSON.stringify({ jetonsE, acces: rape.acces }));
  await pe.close();
  /* Une borne plus basse que la nôtre : le lot rapetisse jusqu'à elle, et
     repart, sans ralentir le reste ni compter une chaîne en échec. */
  const pe2 = await monter({ chaines: ['brume', 'cobalt', 'zinc', 'dune'] });
  await pe2.evaluate(() => { window.__agendaAliasMax = 2; });
  const he2 = await finir(pe2, () => window.tse.panneau('horsLigne'));
  const loge2 = await journal(pe2);
  const rape2 = await pe2.evaluate(() => window.tse.panneau.rapport().agenda);
  const jetonsE2 = ops(loge2, 'TseAgendaAcces').map((x) => x.ids.length);
  ok('ε) …une borne de deux : refusée une fois pour sa taille, la requête repart à deux, puis à un — sans rien ralentir',
     jetonsE2.join() === '3,2,1' && rape2.acces.limites === 1 && rape2.acces.refus === 0 && rape2.ralenties === 0
     && rape2.pauseMs === 30 && rape2.lots === '25 / 10 / 2' && he2.notes.echouees === 0 && rape2.acces.fermees === 1,
     JSON.stringify({ jetonsE2, acces: rape2.acces, ralenties: rape2.ralenties, lots: rape2.lots, pauseMs: rape2.pauseMs }));
  await pe2.close();
  /* UNE BORNE APPRISE TIENT. Trente et une chaînes, quatre à archives
     récentes ; deux logins par opération au plus, et la
     remontée tous les trois envois servis (variante) : elle ne regonfle pas
     les lots au-delà de ce que Twitch a dit accepter — chaque regonflement
     ferait refuser une requête de plus. La borne se lit une fois par envoi,
     sur le lot parti, quand bien même la fiche et le planning la passent
     ensemble. */
  const { page: pborne, ratees: rborne } = await pageVariante([[/AGENDA_REMONTEE:\s*10/, 'AGENDA_REMONTEE: 3']]);
  await monter({}, pborne);
  await pborne.evaluate(() => { window.__agendaLoginsMax = 2; });
  await finir(pborne, () => window.__semaine(-1));
  const logborne = await journal(pborne);
  const rapborne = await pborne.evaluate(() => window.tse.panneau.rapport().agenda);
  const taillesB = (nom) => ops(logborne, nom).map((x) => x.logins.length || x.ids.length).join();
  const bornesB = { chaines: taillesB('TseAgendaChaines'), programme: taillesB('TseAgendaProgramme'),
                    acces: taillesB('TseAgendaAcces'), diffusions: taillesB('TseAgendaDiffusions') };
  ok('ε) …une borne apprise tient : les lots n\'y remontent pas, et Twitch ne refuse qu\'une fois par passe',
     rborne.length === 0 && bornesB.chaines === ['25', ...Array(15).fill('2'), '1'].join() && bornesB.programme === bornesB.chaines
     && bornesB.acces === '2,1' && bornesB.diffusions === '4,2,2'
     && rapborne.passe1.limites === 1 && rapborne.programme.limites === 1 && rapborne.passe2.limites === 1
     && rapborne.remontees === 0 && rapborne.ralenties === 0 && rapborne.lots === '2 / 2 / 15',
     JSON.stringify({ rborne, bornesB, limites: [rapborne.passe1.limites, rapborne.programme.limites, rapborne.passe2.limites],
                      remontees: rapborne.remontees, ralenties: rapborne.ralenties, lots: rapborne.lots }));
  await pborne.close();
  /* UNE BORNE QUE TWITCH NE CHIFFRE PAS : le lot PARTI se divise par deux —
     pas le plafond de la passe, qui ne dit pas ce qui est parti. */
  const pmuet = await monter({ chaines: ['brume', 'cobalt', 'zinc', 'dune'] });
  await pmuet.evaluate(() => { window.__agendaLoginsMax = 2; window.__agendaLimiteMuette = true; });
  await finir(pmuet, () => window.__semaine(-1));
  const logmuet = await journal(pmuet);
  const rapmuet = await pmuet.evaluate(() => window.tse.panneau.rapport().agenda);
  const muet = { chaines: ops(logmuet, 'TseAgendaChaines').map((x) => x.logins.length).join(),
                 diffusions: ops(logmuet, 'TseAgendaDiffusions').map((x) => x.logins.length).join() };
  ok('ε) …une borne qu\'il ne chiffre pas : le lot parti se divise par deux, une fois',
     muet.chaines === '4,2,2' && muet.diffusions === '4,2,2' && rapmuet.passe1.limites === 1 && rapmuet.passe2.limites === 1
     && rapmuet.lots === '2 / 2 / 15',
     JSON.stringify({ muet, limites: [rapmuet.passe1.limites, rapmuet.passe2.limites], lots: rapmuet.lots }));
  await pmuet.close();

  /* ── ζ) LE RALENTISSEMENT REMONTE (4.25.0.4) ──────────────────────────────
     Un refus du service divise les lots et double la pause ; il le faisait
     pour toute la session. Sur une variante, trois envois servis d'affilée
     rendent un cran. La fiche et le planning partent dans le même envoi, et
     sont refusés ensemble : un seul cran perdu — chacun en faisait perdre un. */
  const { page: prem, ratees: rrem } = await pageVariante([[/AGENDA_REMONTEE:\s*10/, 'AGENDA_REMONTEE: 3']]);
  await monter({ refus: { TseAgendaChaines: 1, TseAgendaProgramme: 1 } }, prem);
  await finir(prem, () => window.tse.panneau('horsLigne'));
  const raprem = await prem.evaluate(() => window.tse.panneau.rapport().agenda);
  ok('ζ) un envoi refusé — fiche et planning —, un seul cran perdu ; puis trois envois servis : les lots doublent, la pause se divise par deux',
     rrem.length === 0 && raprem.ralenties === 1 && raprem.remontees === 1 && raprem.lots === '24 / 10 / 15' && raprem.pauseMs === 30,
     JSON.stringify({ rrem, ralenties: raprem.ralenties, remontees: raprem.remontees, lots: raprem.lots, pauseMs: raprem.pauseMs }));
  await prem.close();

  /* ── η) LA PAUSE PRÉCÈDE L'ENVOI SUIVANT (4.25.0.4) ───────────────────────
     Sur une variante à 700 ms : la collecte finit avec sa dernière réponse,
     sans une pause de plus ; et la première requête d'une collecte qui suit
     attend la pause comptée depuis la dernière de la précédente. */
  const { page: ppau, ratees: rpau } = await pageVariante([[/AGENDA_PAUSE_MS:\s*30,/, 'AGENDA_PAUSE_MS: 700,']]);
  await monter({ chaines: ['brume', 'cobalt'] }, ppau);
  // À la fin de la collecte, et pas de l'attente du relevé des abonnements (cf. o).
  await finir(ppau, () => window.tse.panneau('horsLigne'), null, false);
  const logp1 = await journal(ppau);
  const rappau = await ppau.evaluate(() => window.tse.panneau.rapport().agenda);
  await finir(ppau, () => window.__semaine(-1));
  const logp2 = (await journal(ppau)).slice(logp1.length);
  const derniere = logp1[logp1.length - 1];
  const traine = rappau.dureeMs - (derniere.t1 - logp1[0].t0);
  ok('η) la collecte finit avec sa dernière réponse, et la pause sépare encore deux envois',
     rpau.length === 0 && logp1.length === 2 && traine < 350 && logp1[1].t0 - logp1[0].t1 >= 650,
     JSON.stringify({ rpau, envois: logp1.length, traine, ecart: logp1[1] && logp1[1].t0 - logp1[0].t1 }));
  ok('η) …et la collecte suivante attend la pause comptée depuis la dernière réponse de la précédente',
     logp2.length >= 1 && logp2[0].t0 - derniere.t1 >= 650 && logp2[0].t0 - derniere.t1 < 1_300,
     JSON.stringify({ ecart: logp2[0] && logp2[0].t0 - derniere.t1,
                      envois: [...logp1, ...logp2].map((e) => [e.t0 - logp1[0].t0, e.t1 - logp1[0].t0,
                                                              e.ops.map((x) => `${x.nom}:${x.logins.length || x.ids.length}`)]) }));
  /* CE QUE LA PAUSE A RENDU CADUC NE PART PAS : l'état se relit après elle.
     Une collecte forcée, sa première réponse, puis « Effacer » pendant la
     pause — la barre vidée d'abord, que les chaînes ne reviennent pas par
     elle : plus une chaîne à lire, plus rien à envoyer. */
  const n3 = (await journal(ppau)).length;
  await action(ppau, 'actualiserAgenda');
  await attendre(ppau, (k) => window.__agendaLog.length > k, 3_000, n3);
  await ppau.evaluate(() => {
    for (const c of document.querySelectorAll('.side-nav-card')) c.remove();
    window.tse.reset();
  });
  await wait(ppau, 1_500);
  const logp3 = (await journal(ppau)).slice(n3);
  ok('η) …ce que la pause a rendu caduc ne part pas : l\'état se relit après elle',
     logp3.length === 1, JSON.stringify(logp3.map((e) => e.ops.map((x) => `${x.nom}:${x.logins.length || x.ids.length}`))));
  await ppau.close();

  /* ── θ) UN CADENAS ATTEND LE RELEVÉ DES ABONNEMENTS (4.25.0.4) ────────────
     Tant que le relevé des abonnements de CETTE page tourne, une vue qui
     montre un cadenas se dit en attente — le relevé peut l'ôter, et le
     panneau se relit jusque-là ; une vue sans cadenas, non. MESURÉ : sur une
     page de `fresh()`, le relevé finit en une demi-seconde, avant même la
     collecte ; sur une page de variante, la page des abonnements ne rend
     rien, et il tourne jusqu'à son délai — six secondes au banc. C'est là
     qu'on l'échantillonne, toutes les cent millisecondes. */
  const echantillons = async (chaines) => {
    const { page: p } = await pageVariante([]);
    await monter({ chaines }, p);
    await finir(p, () => window.tse.panneau('horsLigne'), null, false);
    await finir(p, () => window.__semaine(-1), null, false);
    const r = [];
    for (let i = 0; i < 120; i++) {
      r.push(await p.evaluate(() => ({ releve: window.tse.panneau.rapport().relevesAbonnements.enCours,
                                       h: window.tse.panneau('horsLigne').attente, s: window.__semaine(-1).attente })));
      if (r.length > 5 && r.some((x) => x.releve) && !r[r.length - 1].releve) break;
      await wait(p, 100);
    }
    await p.close();
    return r;
  };
  const avecCad = await echantillons(['brume', 'ether']);
  const sansCad = await echantillons(['dune', 'ether']);
  const resumeTheta = (r) => ({ pendant: r.filter((x) => x.releve).length,
                                attentes: r.filter((x) => x.releve && x.h && x.s).length,
                                apres: r.filter((x) => !x.releve && (x.h || x.s)).length });
  ok('θ) un cadenas montré : la vue attend le relevé des abonnements de la page, puis plus ; sans cadenas, elle n\'attend rien',
     resumeTheta(avecCad).pendant >= 3 && resumeTheta(avecCad).attentes === resumeTheta(avecCad).pendant
     && !avecCad[avecCad.length - 1].releve && !avecCad[avecCad.length - 1].h
     && resumeTheta(sansCad).pendant >= 3 && sansCad.every((x) => !x.h && !x.s),
     JSON.stringify({ avec: resumeTheta(avecCad), sans: resumeTheta(sansCad), n: [avecCad.length, sansCad.length] }));

  /* ── ι) PROGRAMMÉE, MAIS MUETTE DEPUIS TROIS MOIS (4.25.0.7) ─────────────
     Signalé sur capture : « Dernier direct il y a 41 mois — Prochain direct :
     lundi, 16:00 », en tête de « Hors ligne ». Twitch garde le planning
     récurrent d'une chaîne qui ne diffuse plus. Muette depuis plus de quatre-
     vingt-dix jours, elle quitte « Hors ligne », et son créneau la semaine ;
     partie il y a quatre-vingts jours, ou jamais partie — rien ne dit alors
     qu'elle s'est tue —, elle reste. */
  const pi = await monter({ chaines: ['veteran', 'limite', 'novice'], muettes: true });
  const hi = await finir(pi, () => window.tse.panneau('horsLigne'));
  const si = await finir(pi, () => window.__semaine(1));
  const rapi = await pi.evaluate(() => window.tse.panneau.rapport().agenda);
  ok('ι) programmée mais muette depuis cent vingt jours : hors de « Hors ligne », et comptée ; partie il y a quatre-vingts jours, ou jamais partie, elle reste',
     hi.lignes.map((x) => x.login).join() === 'limite,novice' && hi.lignes.every((x) => x.prochain && x.prochain.titre === 'Programmé')
     && hi.resume.muettes === 1 && hi.resume.programmees === 2 && rapi.muettes === 1,
     JSON.stringify({ lignes: hi.lignes.map((x) => x.login), resume: hi.resume, rapport: rapi.muettes }));
  ok('ι) …et son créneau ne paraît pas dans la semaine où il tombe ; ceux des deux autres, si',
     si.entrees.filter((x) => x.type === 'prevu').map((x) => x.login).sort().join() === 'limite,novice'
     && si.resume.prevues === 2,
     JSON.stringify(si.entrees.map((x) => `${x.type}:${x.login}`)));
  await pi.close();
});

/* ═════════ L'AGENDA, CÔTÉ PANNEAU (4.25.0) ═════════════════════════════════
   Le 207 éprouve ce que la page rassemble ; celui-ci, ce que le panneau en
   fait. La page est ici un bouchon qui répond d'après la semaine DEMANDÉE —
   c'est ce qui permet de lire les bornes que le panneau calcule, et de voir
   chaque entrée tomber dans son jour. Les noms de chaînes sont ceux, inventés,
   des maquettes du guide.

   4.25.0.1 : la vue posée sur aujourd'hui, le menu qui s'applique aussitôt,
   le cadenas des abonnés, et ce qui ne change pas qui ne se refait pas.
   4.25.0.2 : le cadenas seulement quand la rediffusion vous est fermée, le
   direct sans archive de son début à sa fin, la chaîne indisponible, et la
   relecture tant qu'une absence attend sa reconfirmation. */
scenario('208. L\'agenda dans le panneau — la semaine de la locale, des liens sûrs, une relecture qui ne bouscule rien', async () => {

  const fiche = (loc) => JSON.parse(readFileSync(join(RACINE, '_locales', loc, 'messages.json'), 'utf8'));
  const stub = ([msgs, loc]) => {
    const T = (k, sub) => {
      const m = msgs[k] ? msgs[k].message : '';
      if (sub === undefined || sub === null) return m;
      const args = Array.isArray(sub) ? sub : [sub];
      return String(m).replace(/\$(\d)/g, (t, i) => (args[i - 1] === undefined ? t : String(args[i - 1])));
    };
    window.__envois = [];
    /* Les leviers du bouchon. `progression` : un tableau consommé réponse par
       réponse pendant la lecture. `dense` : huit rediffusions de plus par jour,
       de quoi poser n'importe quel jour en haut de la vue. `arrivees` : autant
       de réponses qui apportent chacune une rediffusion de plus, au lundi
       matin — au-dessus de ce qu'on regarde. `version`, `vuesEnPlus`,
       `enPlus`, `retire` : une nouvelle version, une entrée qui change, une
       chaîne de plus dans le menu, une chaîne que la liste ne porte pas.
       `attente` : autant de réponses qui disent une absence à reconfirmer.
       `abonnes` : les chaînes que la page vous sait ouvertes depuis — un
       abonnement appris sans que la version de l'agenda bouge. */
    window.__mode = { enCours: 0, notes: {}, vide: false, progression: null, figee: null, attente: 0,
                      dense: false, arrivees: 0, ajouts: 0, version: 1, vuesEnPlus: 0, enPlus: false, retire: null,
                      abonnes: [] };
    const H = 3_600_000, J = 24 * H;
    window.__repondre = (m) => {
      const now = Date.now();
      const mode = window.__mode;
      const notes = { rosterVide: false, limite: null, planning: 'ok', refus: null, echouees: 0, reseau: false, ...mode.notes };
      const enCours = mode.enCours > 0;
      if (enCours) mode.enCours--;
      const attente = mode.attente > 0;
      if (attente) mode.attente--;
      if (mode.arrivees > 0) { mode.arrivees--; mode.ajouts++; mode.version++; }
      const enLecture = Array.isArray(mode.progression) && mode.progression.length > 1 ? mode.progression.shift()
        : Array.isArray(mode.progression) ? mode.progression[0] : mode.progression;
      const progression = mode.figee || (enCours && enLecture) || { lues: 4, aLire: 4, aCouvrir: 0 };
      if (m.section === 'horsLigne') {
        const p1 = new Date(now + 2 * J); p1.setHours(21, 0, 0, 0);
        const p2 = new Date(now + 3 * J); p2.setHours(20, 0, 0, 0);
        const cdn = (l) => 'https://static-cdn.jtvnw.net/jtv_user_pictures/' + l + '-70x70.png';
        // Le jeudi d'il y a deux semaines, 14:00 : un jour qui n'est jamais le premier de sa semaine.
        const jeudi = window.__jeudi();
        const lignes = [
          { login: 'korbek', nom: 'Korbek', avatar: cdn('korbek'), titre: 'Korbek joue',
            dernier: { debut: jeudi, t: jeudi + 3 * H, revoir: true },
            derniere: { id: '9100', titre: 'Korbek — la rediffusion', debut: jeudi, duree: 3 * 3600, vues: 10,
                        vignette: null, jeu: 'Minecraft', libelle: 'Minecraft', idDirect: '81', restreinte: true },
            abonne: mode.abonnes.includes('korbek'),
            prochain: { id: 'c9', debut: p1.getTime(), fin: p1.getTime() + 2 * H, titre: 'Retour',
                        annule: false, jeu: 'Minecraft', libelle: 'Minecraft' } },
          { login: 'nyxaria', nom: 'Nyxaria', avatar: cdn('nyxaria'), titre: 'Nyxaria, la grande soirée',
            dernier: { debut: now - 2 * J - 4 * H, t: now - 2 * J, revoir: true },
            derniere: { id: '9300', titre: 'Nyxaria — soirée', debut: now - 2 * J - 4 * H, duree: 4 * 3600, vues: 4,
                        vignette: null, jeu: 'Elden Ring', libelle: 'Elden Ring', idDirect: '82', restreinte: true },
            abonne: true,
            prochain: { id: 'c10', debut: p2.getTime(), fin: null, titre: 'La suite, enfin, après une semaine de pause',
                        annule: false, jeu: null, libelle: null } },
          { login: 'velmoria', nom: 'Velmoria', avatar: 'https://static-cdn.jtvnw.net/jtv_user_pictures/velmoria-70x70.png',
            titre: 'Velmoria, la suite', dernier: { debut: null, t: now - 3 * H, revoir: false },
            derniere: { id: '9200', titre: 'Une plus ancienne', debut: now - 5 * J, duree: 3600, vues: 4, vignette: null,
                        jeu: 'Minecraft', libelle: 'Minecraft', idDirect: '83', restreinte: false }, prochain: null },
          { login: 'aeltris', nom: 'Aeltris', avatar: 'http://insecure.example/aeltris.png', titre: '',
            dernier: null, derniere: null, prochain: null },
          // Indisponible sur Twitch (4.25.0.2) : son nom, depuis quand, et rien d'autre.
          { login: 'ombrelis', nom: 'Ombrelis', avatar: cdn('ombrelis'), indisponible: window.__indispo },
        ];
        return { vue: 'horsLigne', version: mode.version, maintenant: now, lignes: mode.vide ? [] : lignes,
                 enCours, attente, progression, notes,
                 resume: { horsLigne: mode.vide ? 0 : 4, directs: 2, programmees: mode.vide ? 0 : 2 } };
      }
      const { debut, fin, chaine } = m.arg || {};
      const jour = (j, h, mn = 0) => { const d = new Date(debut); d.setDate(d.getDate() + j); d.setHours(h, mn, 0, 0); return d.getTime(); };
      const cdn = (id) => 'https://static-cdn.jtvnw.net/cf_vods/' + id + '/thumb-160x90.jpg';
      let entrees = [
        // Lundi 20:00, sept heures vingt et une : elle finit mardi, et reste au lundi.
        { type: 'rediffusion', login: 'nyxaria', id: '9001', titre: 'Nyxaria — la grande soirée', debut: jour(0, 20),
          fin: jour(0, 20) + 26513_000, duree: 26513, vues: 51401 + mode.vuesEnPlus, vignette: cdn('9001'),
          jeu: 'Elden Ring', libelle: 'Elden Ring', idDirect: '91', restreinte: false },
        { type: 'rediffusion', login: 'korbek', id: '9003', titre: 'Vignette absente', debut: jour(1, 14),
          fin: jour(1, 19), duree: 5 * 3600, vues: 5, vignette: cdn('9003'), jeu: 'Minecraft', libelle: 'Minecraft',
          idDirect: '93', restreinte: true, abonne: mode.abonnes.includes('korbek') },
        { type: 'rediffusion', login: 'korbek', id: '9002', titre: '<img src=x onerror="window.__xss=1">Korbek <b>gras</b>',
          debut: jour(2, 18), fin: jour(2, 21), duree: 3 * 3600, vues: 1, vignette: 'http://insecure.example/9002.jpg',
          jeu: 'Minecraft', libelle: 'Minecraft', idDirect: null, restreinte: false },
        { type: 'rediffusion', login: 'aeltris', id: 'pas-un-nombre', titre: 'Identifiant douteux', debut: jour(2, 22),
          fin: jour(2, 23), duree: 3600, vues: 3, vignette: null, jeu: null, libelle: null, idDirect: null, restreinte: false },
        // Un direct sans archive, vu commencer mercredi soir : il finit jeudi, minuit vingt et une.
        { type: 'sansRediffusion', login: 'velmoria', debut: jour(2, 21), fin: jour(3, 0, 21),
          titre: 'Sans archive', jeu: null, libelle: null },
        { type: 'rediffusion', login: 'nyxaria', id: '9004', titre: 'Réservée, et vous l\'êtes', debut: jour(1, 21),
          fin: jour(1, 23), duree: 2 * 3600, vues: 22, vignette: cdn('9004'), jeu: 'Elden Ring', libelle: 'Elden Ring',
          idDirect: '94', restreinte: true, abonne: true },
        { type: 'prevu', login: 'nyxaria', id: 'c1', debut: jour(5, 21), fin: jour(5, 23), titre: 'Programmé',
          annule: false, jeu: 'Valorant', libelle: 'Valorant' },
      ];
      // Un direct a un début, et un seul : celui du bouchon est pris une fois.
      mode.directDepuis = mode.directDepuis || now - H;
      if (now >= debut && now < fin) {
        entrees.push({ type: 'direct', login: 'aeltris', id: '777', debut: Math.max(debut, mode.directDepuis), fin: null, spectateurs: 1234,
                       titre: 'Aeltris en direct', jeu: 'Valorant', libelle: 'Valorant' });
      }
      if (mode.dense) {
        for (let j = 0; j < 7; j++) {
          for (let k = 0; k < 8; k++) {
            entrees.push({ type: 'rediffusion', login: 'korbek', id: String(80000 + 10 * j + k), titre: `Remplissage ${j}.${k}`,
                           debut: jour(j, 1 + k), fin: jour(j, 1 + k) + 1_800_000, duree: 1800, vues: 7, vignette: null,
                           jeu: null, libelle: null, idDirect: null, restreinte: false });
          }
        }
      }
      for (let k = 0; k < mode.ajouts; k++) {
        entrees.push({ type: 'rediffusion', login: 'velmoria', id: String(81000 + k), titre: `Arrivée ${k}`,
                       debut: jour(0, 6, k), fin: jour(0, 6, k) + 600_000, duree: 600, vues: 1, vignette: null,
                       jeu: null, libelle: null, idDirect: null, restreinte: false });
      }
      if (chaine) entrees = entrees.filter((e) => e.login === chaine);
      if (mode.vide) entrees = [];
      entrees.sort((a, b) => a.debut - b.debut);
      const n = (...t) => entrees.filter((e) => t.includes(e.type)).length;
      return { vue: 'semaine', version: mode.version, maintenant: now, semaine: { debut, fin }, chaine: chaine || null, entrees,
               chaines: [{ login: 'nyxaria', nom: 'Nyxaria' }, { login: 'korbek', nom: 'Korbek' },
                         { login: 'aeltris', nom: 'Aeltris' }, { login: 'velmoria', nom: 'Velmoria' },
                         ...(mode.enPlus ? [{ login: 'zenith', nom: 'Zenith' }] : [])].filter((x) => x.login !== mode.retire),
               enCours, attente, progression, notes,
               resume: { directs: n('direct'), diffusions: n('rediffusion', 'sansRediffusion'), prevues: n('prevu'),
                         chaines: new Set(entrees.map((e) => e.login)).size } };
    };
    window.__rapportAgenda = { chaines: 4, indisponibles: 0, absences: 0, rediffusions: 6, creneaux: 1,
                               planning: 'segmentList(first)', archives: 'broadcastIdentifier resourceRestriction self',
                               refus: null, enCours: false,
                               passe1: { lots: 1, servis: 1, refus: 0, schema: 0, reseau: 0, partiels: 0 } };
    window.chrome = {
      i18n: { getMessage: T, getUILanguage: () => loc },
      tabs: { query: () => Promise.resolve([{ id: 1 }]) },
      runtime: {
        getManifest: () => ({ version: '9.9.9' }),
        sendMessage: (m) => {
          window.__envois.push(JSON.parse(JSON.stringify(m)));
          if (m.type === 'tse-panneau-etat') return Promise.resolve({ ok: true, ponts: [1] });
          if (m.rapport) return Promise.resolve({ ok: true, data: { genere: Date.now(), agenda: window.__rapportAgenda } });
          if (m.action) return Promise.resolve({ ok: true, data: { fait: true } });
          if (m.section === 'semaine' || m.section === 'horsLigne') {
            return Promise.resolve({ ok: true, data: window.__repondre(m) });
          }
          return Promise.resolve({ ok: true, data: { colonnes: ['login'], lignes: [], resume: {} } });
        },
      },
    };
    // Les bornes attendues, calculées autrement que le panneau : par jour civil.
    window.__lundiDe = (t, premier) => {
      const d = new Date(t);
      d.setHours(0, 0, 0, 0);
      while (d.getDay() !== premier) d.setDate(d.getDate() - 1);
      return d.getTime();
    };
    window.__jeudi = () => window.__lundiDe(Date.now(), 1) - 11 * J + 14 * H;
    // Depuis quand Ombrelis n'est plus servie : un instant fixe, que l'infobulle date.
    window.__indispo = Date.now() - 2 * H;
    // L'écart d'un élément au bas de la tête de l'agenda — 0 : posé juste dessous.
    window.__ecart = (el) => Math.round(el.getBoundingClientRect().top
      - document.querySelector('#agenda .ag-tete').getBoundingClientRect().bottom);
  };

  const ouvrir = async (loc, taille = { width: 760, height: 580 }) => {
    const p = await browser.newPage({ viewport: taille });
    p.on('pageerror', erreurDePage);
    /* Le CDN des vignettes, servi d'ici : un pixel, sauf pour la 9003, qui
       échoue — une image qui ne vient pas doit laisser son cadre vide. */
    await p.route('https://static-cdn.jtvnw.net/**', (route) => (/\/9003\//.test(route.request().url())
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ contentType: 'image/png', body: PIXEL })));
    /* Une image en http, servie elle aussi : si le panneau l'acceptait, elle
       s'afficherait — c'est ce qui rend son refus observable. */
    await p.route('http://insecure.example/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.addInitScript(stub, [fiche(loc), loc.replace('_', '-')]);
    await p.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
    await attendre(p, () => document.querySelectorAll('.rail-item').length > 0);
    return p;
  };
  const semaines = (p) => p.evaluate(() => window.__envois.filter((m) => m.section === 'semaine').map((m) => m.arg));
  const fr = fiche('fr');
  const Tfr = (k, sub = []) => fr[k].message.replace(/\$(\d)/g, (t, i) => sub[i - 1] ?? t);
  const page = await ouvrir('fr');

  /* ── a) LE GROUPE, À SA PLACE ─────────────────────────────────────────────── */
  const rail = await page.evaluate(() => ({
    groupes: [...document.querySelectorAll('#rail .rail-groupe')].map((g) => g.dataset.groupe),
    agenda: [...document.querySelectorAll('#rail .rail-item[data-groupe="grpAgenda"]')].map((b) => [b.dataset.id, b.textContent]),
  }));
  ok('a) le groupe « Agenda » est le troisième du rail, avec ses deux vues',
     rail.groupes[2] === 'grpAgenda' && rail.groupes.length === 6
     && JSON.stringify(rail.agenda) === JSON.stringify([['semaine', fr.navSemaine.message], ['horsLigne', fr.navHorsLigne.message]]),
     JSON.stringify(rail));

  /* ── b) LA SEMAINE DE LA LOCALE ───────────────────────────────────────────── */
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 5000);
  const b0 = await page.evaluate(() => {
    const arg = window.__envois.filter((m) => m.section === 'semaine').pop().arg;
    const lundi = window.__lundiDe(Date.now(), 1);
    const suivant = new Date(lundi); suivant.setDate(suivant.getDate() + 7);
    const titres = [...document.querySelectorAll('#agenda .ag-jour-titre')].map((h) => h.firstChild.textContent);
    return { arg, lundi, fin: suivant.getTime(), titres,
             nomLundi: new Intl.DateTimeFormat('fr', { weekday: 'long' }).format(lundi),
             auj: document.querySelectorAll('#agenda .ag-jour--auj').length,
             vue: !document.getElementById('agenda').hidden && document.getElementById('message').hidden };
  });
  ok('b) en français, la semaine part du lundi à minuit, et finit le lundi suivant',
     b0.arg.debut === b0.lundi && b0.arg.fin === b0.fin && b0.arg.chaine === null,
     JSON.stringify({ arg: b0.arg, attendu: [b0.lundi, b0.fin] }));
  ok('b) …sept jours dans cet ordre, aujourd\'hui marqué',
     b0.vue && b0.titres.length === 7 && b0.titres[0].startsWith(b0.nomLundi) && b0.auj === 1,
     JSON.stringify(b0));
  const pageEn = await ouvrir('en');
  await pageEn.click('.rail-item[data-id="semaine"]');
  await attendre(pageEn, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 5000);
  const bEn = await pageEn.evaluate(() => ({
    arg: window.__envois.filter((m) => m.section === 'semaine').pop().arg,
    dimanche: window.__lundiDe(Date.now(), 0),
    premier: document.querySelector('#agenda .ag-jour-titre').firstChild.textContent,
    nom: new Intl.DateTimeFormat('en', { weekday: 'long' }).format(window.__lundiDe(Date.now(), 0)),
  }));
  ok('b) …en anglais, elle part du dimanche, comme la locale le veut',
     bEn.arg.debut === bEn.dimanche && bEn.premier.startsWith(bEn.nom), JSON.stringify(bEn));
  await pageEn.close();

  /* ── c) CHAQUE ENTRÉE DANS SON JOUR, ET UN LIEN SEULEMENT S'IL EST SÛR ──────
     4.25.0.1 : une diffusion n'est qu'au jour où elle a commencé — la grande
     soirée de lundi finit mardi, et ne se montre que lundi. 4.25.0.2 : le
     direct sans archive aussi, de son début à sa fin — la page ne l'envoie
     plus que si l'on en connaît le début. */
  const c = await page.evaluate(() => {
    const jours = [...document.querySelectorAll('#agenda .ag-jour')];
    // On marque chaque entrée par son titre, pour la retrouver.
    for (const e of document.querySelectorAll('#agenda .ag-ent')) e.dataset.test = e.querySelector('.ag-titre').textContent;
    const ou = (id) => jours.map((j, i) => ([...j.querySelectorAll('.ag-ent')].some((e) => e.dataset.test === id) ? i : -1))
      .filter((i) => i >= 0);
    const ent = (t) => [...document.querySelectorAll('#agenda .ag-ent')].find((e) => e.dataset.test === t);
    const lien = (t) => { const e = ent(t); return e ? { tag: e.tagName, href: e.getAttribute('href'), target: e.target, rel: e.rel } : null; };
    return {
      jours: { soiree: ou('Nyxaria — la grande soirée'), sans: ou('Sans archive'), prevu: ou('Programmé'),
               douteux: ou('Identifiant douteux'), absente: ou('Vignette absente') },
      vides: jours.filter((j) => j.querySelector('.ag-vide')).length,
      soiree: lien('Nyxaria — la grande soirée'), direct: lien('Aeltris en direct'), prevu: lien('Programmé'),
      sans: lien('Sans archive'), douteux: lien('Identifiant douteux'),
      heureSoiree: ent('Nyxaria — la grande soirée')?.querySelector('.ag-heure').textContent || '',
      heureSans: ent('Sans archive')?.querySelector('.ag-heure').textContent || '',
    };
  });
  ok('c) chaque entrée dans son jour, et dans le seul jour où elle a commencé — la soirée qui passe minuit reste au lundi',
     JSON.stringify(c.jours) === JSON.stringify({ soiree: [0], sans: [2], prevu: [5], douteux: [2], absente: [1] })
     && nz(c.heureSoiree) === '20:00 – 03:21',
     JSON.stringify({ jours: c.jours, heureSoiree: c.heureSoiree }));
  ok('c) …le direct sans archive s\'écrit de son début à sa fin, au jour où il a commencé : « 21:00 – 00:21 »',
     nz(c.heureSans) === '21:00 – 00:21', JSON.stringify(c.heureSans));
  ok('c) …les jours sans rien disent « — »', c.vides >= 1, String(c.vides));
  ok('c) …une rediffusion mène à sa vidéo, un direct à la chaîne, un créneau au planning — dans un onglet, sans référent',
     c.soiree && c.soiree.tag === 'A' && c.soiree.href === 'https://www.twitch.tv/videos/9001'
     && c.direct && c.direct.href === 'https://www.twitch.tv/aeltris'
     && c.prevu && c.prevu.href === 'https://www.twitch.tv/nyxaria/schedule'
     && [c.soiree, c.direct, c.prevu].every((l) => l.target === '_blank' && l.rel === 'noopener noreferrer'),
     JSON.stringify({ soiree: c.soiree, direct: c.direct, prevu: c.prevu }));
  ok('c) …sans archive ou sans identifiant fait de chiffres, pas de lien',
     c.sans && c.sans.tag === 'DIV' && c.douteux && c.douteux.tag === 'DIV', JSON.stringify({ sans: c.sans, douteux: c.douteux }));

  /* ── d) CE QUI VIENT DE TWITCH RESTE DU TEXTE ─────────────────────────────── */
  await attendre(page, () => document.querySelectorAll('#agenda img.ag-img').length === 2, 4000);
  const d = await page.evaluate(() => {
    const vig = [...document.querySelectorAll('#agenda img.ag-img')];
    const titre = [...document.querySelectorAll('#agenda .ag-titre')].find((t) => t.textContent.includes('onerror'));
    return { xss: window.__xss === undefined ? null : window.__xss, gras: document.querySelectorAll('#agenda b').length,
             titre: titre ? titre.textContent : null,
             images: vig.map((i) => ({ src: i.getAttribute('src'), lazy: i.loading, ref: i.referrerPolicy })),
             absente: (() => {
               const x = [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.dataset.test === 'Vignette absente');
               return x ? { img: !!x.querySelector('img'), duree: x.querySelector('.ag-duree')?.textContent || null } : null;
             })() };
  });
  ok('d) un titre qui contient du HTML s\'affiche tel quel, sans rien exécuter',
     d.xss === null && d.gras === 0 && d.titre === '<img src=x onerror="window.__xss=1">Korbek <b>gras</b>',
     JSON.stringify(d));
  ok('d) …les vignettes en https seulement, chargées au défilement, sans référent',
     d.images.length === 2 && d.images.every((i) => /^https:\/\/static-cdn\.jtvnw\.net\/cf_vods\/900[14]\//.test(i.src)
                                                && i.lazy === 'lazy' && i.ref === 'no-referrer'),
     JSON.stringify(d.images));
  ok('d) …et celle qui ne vient pas laisse son cadre vide, la durée dedans',
     !!d.absente && d.absente.img === false && d.absente.duree === '5:00:00', JSON.stringify(d.absente));

  /* ── e) LES CHIFFRES, DANS LA LANGUE ──────────────────────────────────────── */
  const e = await page.evaluate(() => {
    const meta = (t) => [...document.querySelectorAll('#agenda .ag-ent')].find((x) => x.dataset.test === t)?.querySelector('.ag-meta')?.textContent || null;
    return { soiree: meta('Nyxaria — la grande soirée'), gras: meta('<img src=x onerror="window.__xss=1">Korbek <b>gras</b>'),
             douteux: meta('Identifiant douteux'), direct: meta('Aeltris en direct'),
             duree: [...document.querySelectorAll('#agenda .ag-ent')].find((x) => x.dataset.test === 'Nyxaria — la grande soirée')
               ?.querySelector('.ag-duree')?.textContent,
             tuiles: [...document.querySelectorAll('#resume .tuile')].map((t) => [t.querySelector('.tuile-val').textContent,
                                                                              t.querySelector('.tuile-cle').textContent,
                                                                              t.classList.contains('tuile--direct')]) };
  });
  ok('e) les vues au pluriel du français, abrégées au-delà de mille ; la durée comme sur Twitch',
     nz(e.soiree) === '51,4 k vues' && e.gras === '1 vue' && e.douteux === '3 vues' && nz(e.direct) === '1,2 k'
     && e.duree === '7:21:53',
     JSON.stringify(e));
  ok('e) …les cartouches résument la semaine, le direct en couleur',
     JSON.stringify(e.tuiles) === JSON.stringify([['1', fr.sumLive.message, true], ['6', fr.sumBroadcasts.message, false],
                                                  ['1', fr.sumPlanned.message, false], ['4', fr.sumChannels.message, false]]),
     JSON.stringify(e.tuiles));

  /* ── e bis) LE CADENAS DES ABONNÉS (4.25.0.1) ────────────────────────────────
     Une rediffusion qui vous est FERMÉE le dit avant le clic : réservée aux
     abonnés, et l'on ne vous sait pas abonné. Celle qu'on vous sait ouverte ne
     porte rien (4.25.0.2 — 4.25.0.1 y mettait un cadenas ouvert), les autres
     non plus. Le cadenas seul depuis la 4.25.0.4 : plus de mot à l'écran, mais
     un nom pour qui ne voit pas l'icône, et l'infobulle. */
  const cad = await page.evaluate(() => {
    const pastille = (t) => {
      const x = [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.dataset.test === t);
      const p = x && x.querySelector('.ag-abo');
      if (!p) return null;
      return { texte: p.textContent, titre: p.title, classe: p.className,
               role: p.getAttribute('role'), nom: p.getAttribute('aria-label'),
               largeur: Math.round(p.getBoundingClientRect().width),
               dessin: p.querySelector('svg path')?.getAttribute('d') || null,
               avantVues: !!p.nextElementSibling && p.nextElementSibling.classList.contains('ag-meta') };
    };
    return { absente: pastille('Vignette absente'), abonne: pastille('Réservée, et vous l\'êtes'),
             soiree: pastille('Nyxaria — la grande soirée'), prevu: pastille('Programmé') };
  });
  ok('e) …une rediffusion qui vous est fermée porte un cadenas fermé, sans mot, nommé pour les lecteurs d\'écran ; celle qu\'on vous sait ouverte, rien',
     !!cad.absente && cad.absente.texte === '' && cad.absente.role === 'img' && cad.absente.nom === fr.valSubOnly.message
     && cad.absente.largeur > 0 && cad.absente.largeur <= 14 && cad.absente.titre === fr.valSubOnlyLocked.message
     && cad.absente.classe === 'ag-abo' && cad.absente.dessin === 'M3.5 5.5V3.75a2.5 2.5 0 0 1 5 0V5.5'
     && cad.absente.avantVues
     && cad.abonne === null && cad.soiree === null && cad.prevu === null,
     JSON.stringify(cad));

  /* ── f) LA GÉOMÉTRIE ─────────────────────────────────────────────────────── */
  const f = await page.evaluate(() => {
    const ag = document.getElementById('agenda');
    const droite = ag.getBoundingClientRect().right;
    ag.scrollTop = ag.scrollHeight;
    const barre = document.querySelector('#agenda .ag-barre').getBoundingClientRect().top - ag.getBoundingClientRect().top;
    const debord = [...ag.querySelectorAll('.ag-ent')].filter((x) => x.getBoundingClientRect().right > droite + 1).length;
    const r = { page: document.documentElement.scrollWidth, haut: document.documentElement.scrollHeight,
                largeur: [ag.scrollWidth, ag.clientWidth], defile: ag.scrollTop > 0, barre: Math.round(barre), debord };
    ag.scrollTop = 0;
    return r;
  });
  ok('f) rien ne déborde de la popup ; l\'agenda défile pour son compte, sa barre restant en haut',
     f.page <= 760 && f.haut <= 580 && f.largeur[0] <= f.largeur[1] + 1 && f.defile && Math.abs(f.barre) <= 1 && f.debord === 0,
     JSON.stringify(f));

  /* ── g) LA RELECTURE, TANT QUE LA PAGE TRAVAILLE ──────────────────────────── */
  const n0 = (await semaines(page)).length;
  await page.evaluate(() => {
    window.__mode.enCours = 3;
    window.__mode.progression = [{ lues: 1, aLire: 4, aCouvrir: 0 }, { lues: 2, aLire: 4, aCouvrir: 0 }];
  });
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => !!document.querySelector('#agenda .ag-prog-rempli'), 3000);
  const g0 = await page.evaluate(() => {
    const ag = document.getElementById('agenda');
    // La main défile : la vue ne la reprend plus.
    ag.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    ag.scrollTop = 120;
    const note = document.querySelector('#agenda .ag-note--charge');
    note.__marque = 1;
    return { barre: document.querySelector('#agenda .ag-prog-rempli').style.width, note: note.textContent,
             dansTete: !!note.closest('.ag-tete'), haut: ag.scrollTop };
  });
  await wait(page, 1300);
  const g1 = await page.evaluate(() => ({ haut: document.getElementById('agenda').scrollTop,
    meme: document.querySelector('#agenda .ag-note--charge')?.__marque === 1,
    barre: document.querySelector('#agenda .ag-prog-rempli')?.style.width }));
  await wait(page, 3500);
  const nFin = (await semaines(page)).length;
  await wait(page, 1500);
  const nApres = (await semaines(page)).length;
  ok('g) pendant la lecture : la barre d\'avancement et son compte, dans la tête de la vue',
     g0.barre === '25%' && g0.dansTete && g0.note.startsWith(fr.stateAgendaLoading.message.split('…')[0]), JSON.stringify(g0));
  ok('g) …la même note d\'une relecture à l\'autre : sa barre avance au lieu de repartir de zéro',
     g1.meme === true && g1.barre === '50%', JSON.stringify(g1));
  ok('g) …la vue se relit chaque seconde, garde sa position, et s\'arrête quand la page a fini',
     g0.haut === 120 && Math.abs(g1.haut - 120) <= 1 && nFin - n0 === 4 && nApres === nFin,
     JSON.stringify({ g0: g0.haut, g1: g1.haut, relectures: nFin - n0, apres: nApres - nFin }));
  /* UNE ABSENCE À RECONFIRMER (4.25.0.2). La page a fini de lire, mais
     redemandera d'elle-même une chaîne que Twitch a omise : la vue continue
     de la relire jusque-là — sans barre, la lecture étant finie. */
  const nA0 = (await semaines(page)).length;
  await page.evaluate(() => { window.__mode.attente = 2; });
  await page.click('.rail-item[data-id="semaine"]');
  await wait(page, 600);
  const barreA = await page.evaluate(() => !!document.querySelector('#agenda .ag-prog'));
  await wait(page, 2900);
  const nA1 = (await semaines(page)).length;
  await wait(page, 1500);
  const nA2 = (await semaines(page)).length;
  ok('g) …une absence à reconfirmer : la vue se relit encore, sans barre, et s\'arrête quand la page ne l\'attend plus',
     nA1 - nA0 === 3 && nA2 === nA1 && barreA === false,
     JSON.stringify({ relectures: nA1 - nA0, apres: nA2 - nA1, barre: barreA }));

  /* ── g ter) UN ABONNEMENT APPRIS APRÈS LE DESSIN (4.25.0.4) ─────────────────
     Le relevé des abonnements finit après l'ouverture du panneau : la page
     vous sait maintenant ouverte la chaîne, sans que la version de l'agenda
     bouge. La relecture suivante ôte le cadenas — et seulement lui : les
     autres lignes restent les mêmes nœuds. 4.25.0.3 le gardait jusqu'à la
     réouverture. Même chose sur « Hors ligne », devant « Revoir » ; la ligne
     témoin y est celle d'Aeltris, la seule que le bouchon ne date pas de
     l'instant de la réponse. */
  const aboVu = (vue) => page.evaluate((v) => {
    const x = v === 'semaine'
      ? [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.querySelector('.ag-titre')?.textContent === 'Vignette absente')
      : [...document.querySelectorAll('#agenda .hl-ligne')].find((y) => y.querySelector('.hl-nom')?.textContent === 'Korbek');
    return x ? !!x.querySelector('.ag-abo') : null;
  }, vue);
  const aboCas = {};
  for (const vue of ['semaine', 'horsLigne']) {
    await page.evaluate(() => { window.__mode.abonnes = []; window.__mode.attente = 3; });
    await page.click(`.rail-item[data-id="${vue}"]`);
    await wait(page, 500);
    const avant = await aboVu(vue);
    const v0 = await page.evaluate(() => window.__mode.version);
    await page.evaluate((v) => {
      const autre = v === 'semaine'
        ? [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.querySelector('.ag-titre')?.textContent === 'Nyxaria — la grande soirée')
        : [...document.querySelectorAll('#agenda .hl-ligne')].find((y) => y.querySelector('.hl-nom')?.textContent === 'Aeltris');
      if (autre) autre.__marque = 1;
      window.__mode.abonnes = ['korbek'];
    }, vue);
    await attendre(page, (v) => {
      const x = v === 'semaine'
        ? [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.querySelector('.ag-titre')?.textContent === 'Vignette absente')
        : [...document.querySelectorAll('#agenda .hl-ligne')].find((y) => y.querySelector('.hl-nom')?.textContent === 'Korbek');
      return x && !x.querySelector('.ag-abo');
    }, 2500, vue);
    const apres = await aboVu(vue);
    const garde = await page.evaluate((v) => {
      const autre = v === 'semaine'
        ? [...document.querySelectorAll('#agenda .ag-ent')].find((y) => y.querySelector('.ag-titre')?.textContent === 'Nyxaria — la grande soirée')
        : [...document.querySelectorAll('#agenda .hl-ligne')].find((y) => y.querySelector('.hl-nom')?.textContent === 'Aeltris');
      return autre ? autre.__marque === 1 : null;
    }, vue);
    aboCas[vue] = { avant, apres, garde, memeVersion: v0 === (await page.evaluate(() => window.__mode.version)) };
    // La relecture s'éteint d'elle-même, puis le bouchon redevient ce qu'il était.
    await wait(page, 3500);
    await page.evaluate(() => { window.__mode.abonnes = []; window.__mode.attente = 0; });
  }
  ok('g ter) un abonnement appris après le dessin ôte le cadenas à la relecture suivante, sans changer de version ; le reste ne bouge pas',
     ['semaine', 'horsLigne'].every((v) => aboCas[v].avant === true && aboCas[v].apres === false
                                            && aboCas[v].garde === true && aboCas[v].memeVersion),
     JSON.stringify(aboCas));

  /* ── g bis) CE QUI ARRIVE AU-DESSUS NE POUSSE PAS CE QU'ON REGARDE ─────────
     Trois relectures apportent chacune une rediffusion au lundi matin, bien
     au-dessus de la ligne qu'on regarde : elle doit rester où elle est. */
  await page.evaluate(() => { window.__mode.enCours = 3; window.__mode.arrivees = 3; window.__mode.progression = null; });
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => document.querySelectorAll('#agenda .ag-ent').length >= 8, 3000);
  const vise = await page.evaluate(() => {
    const ag = document.getElementById('agenda');
    ag.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    const cible = [...ag.querySelectorAll('.ag-ent')].find((x) => x.querySelector('.ag-titre').textContent === 'Identifiant douteux');
    ag.scrollTop += cible.getBoundingClientRect().top - ag.querySelector('.ag-tete').getBoundingClientRect().bottom - 30;
    return { ecart: window.__ecart(cible), arrivees: ag.querySelectorAll('.ag-ent').length };
  });
  await attendre(page, () => [...document.querySelectorAll('#agenda .ag-titre')].filter((t) => /^Arrivée/.test(t.textContent)).length >= 3, 5000);
  await wait(page, 300);
  const apres = await page.evaluate(() => {
    const cible = [...document.querySelectorAll('#agenda .ag-ent')].find((x) => x.querySelector('.ag-titre').textContent === 'Identifiant douteux');
    return { ecart: window.__ecart(cible), arrivees: [...document.querySelectorAll('#agenda .ag-titre')].filter((t) => /^Arrivée/.test(t.textContent)).length };
  });
  ok('g) …trois rediffusions arrivées au-dessus, et la ligne qu\'on regarde n\'a pas bougé',
     Math.abs(vise.ecart - 30) <= 1 && apres.arrivees >= 3 && Math.abs(apres.ecart - vise.ecart) <= 1,
     JSON.stringify({ avant: vise, apres }));
  await page.evaluate(() => { window.__mode.arrivees = 0; window.__mode.ajouts = 0; window.__mode.version++; });

  /* ── h) LE MENU S'APPLIQUE AUSSITÔT, ET NE BOUGE PAS SOUS LA MAIN ───────────
     4.25.0 attendait qu'on quitte le menu pour repeindre — or il garde le
     focus après un choix : la chaîne choisie ne s'affichait qu'au clic
     suivant. Le menu vit maintenant dans la tête, que rien ne détruit. */
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => !!document.querySelector('#agenda .ag-chaine') && document.querySelectorAll('#agenda .ag-ent').length >= 7, 3000);
  const i0 = await page.evaluate(() => [...document.querySelectorAll('#agenda .ag-chaine option')].map((o) => [o.value, o.textContent]));
  await page.evaluate(() => {
    const s = document.querySelector('#agenda .ag-chaine');
    s.__marque = 1;
    s.focus();
    s.value = 'korbek';
    s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await attendre(page, () => { const n = [...document.querySelectorAll('#agenda .ag-ent .ag-nom')].map((x) => x.textContent);
                               return n.length > 0 && n.every((x) => x === 'Korbek'); }, 3000);
  const h0 = await page.evaluate(() => {
    const s = document.querySelector('#agenda .ag-chaine');
    return { focus: document.activeElement === s, meme: s.__marque === 1, valeur: s.value,
             arg: window.__envois.filter((m) => m.section === 'semaine').pop().arg,
             entrees: [...document.querySelectorAll('#agenda .ag-ent .ag-nom')].map((x) => x.textContent) };
  });
  ok('h) une chaîne choisie s\'affiche aussitôt, le menu encore en main — le même menu, qui part avec la demande',
     h0.focus && h0.meme && h0.valeur === 'korbek' && h0.arg.chaine === 'korbek' && h0.entrees.join() === 'Korbek,Korbek',
     JSON.stringify(h0));
  // Une chaîne de plus arrive pendant qu'on tient le menu : elle attend qu'on le quitte.
  await page.evaluate(() => {
    window.__mode.enPlus = true;
    window.__mode.version++;
    const s = document.querySelector('#agenda .ag-chaine');
    s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(page, 400);
  const h1 = await page.evaluate(() => [...document.querySelectorAll('#agenda .ag-chaine option')].map((o) => o.value));
  await page.evaluate(() => document.querySelector('#agenda .ag-chaine').blur());
  await wait(page, 100);
  const h2 = await page.evaluate(() => ({ options: [...document.querySelectorAll('#agenda .ag-chaine option')].map((o) => o.value),
                                          valeur: document.querySelector('#agenda .ag-chaine').value }));
  await page.evaluate(() => { window.__mode.enPlus = false; window.__mode.version++; });
  ok('h) …une chaîne arrivée pendant qu\'on tient le menu ne s\'y glisse pas sous la main : elle s\'y range quand on le quitte',
     !h1.includes('zenith') && h1.length === 5 && h2.options.includes('zenith') && h2.options.length === 6
     && h2.options[5] === 'zenith' && h2.valeur === 'korbek',
     JSON.stringify({ h1, h2 }));

  /* ── i) LE MENU DES CHAÎNES ───────────────────────────────────────────────── */
  ok('i) le menu : toutes les chaînes, puis chacune par son nom, dans l\'ordre de la langue',
     JSON.stringify(i0) === JSON.stringify([['', fr.valAllChannels.message], ['aeltris', 'Aeltris'], ['korbek', 'Korbek'],
                                            ['nyxaria', 'Nyxaria'], ['velmoria', 'Velmoria']]),
     JSON.stringify(i0));
  await page.evaluate(() => { window.__mode.vide = true; });
  await page.selectOption('#agenda .ag-chaine', 'nyxaria');
  await attendre(page, () => !!document.querySelector('#agenda .ag-note'), 3000);
  const vide1 = await page.evaluate(() => [...document.querySelectorAll('#agenda .ag-note')].map((n) => n.textContent));
  await page.selectOption('#agenda .ag-chaine', '');
  await wait(page, 400);
  const vide2 = await page.evaluate(() => ({ notes: [...document.querySelectorAll('#agenda .ag-note')].map((n) => n.textContent),
                                             arg: window.__envois.filter((m) => m.section === 'semaine').pop().arg }));
  await page.evaluate(() => { window.__mode.vide = false; window.__mode.retire = 'velmoria'; window.__mode.version++; });
  await page.selectOption('#agenda .ag-chaine', 'velmoria');
  await wait(page, 400);
  const absente = await page.evaluate(() => ({ valeur: document.querySelector('#agenda .ag-chaine').value,
    option: [...document.querySelectorAll('#agenda .ag-chaine option')].find((o) => o.value === 'velmoria')?.textContent || null }));
  await page.evaluate(() => { window.__mode.retire = null; window.__mode.version++; });
  ok('i) …une chaîne choisie que la liste ne porte pas encore y garde sa ligne : le menu dit ce que la vue montre',
     absente.valeur === 'velmoria' && absente.option === 'velmoria', JSON.stringify(absente));
  ok('i) …une semaine vide le dit, pour la chaîne choisie comme pour toutes',
     vide1.includes(fr.stateAgendaEmptyChannel.message) && vide2.notes.includes(fr.stateAgendaEmpty.message)
     && vide2.arg.chaine === null,
     JSON.stringify({ vide1, vide2 }));

  /* ── j) LA NAVIGATION, BORNÉE ─────────────────────────────────────────────── */
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 3000);
  const boutons = () => page.evaluate(() => [...document.querySelectorAll('#agenda .ag-barre .bouton')]
    .map((x) => ({ txt: x.textContent, inactif: x.disabled })));
  const j0 = await boutons();
  for (let k = 0; k < 9; k++) {
    await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[1].click());
    await wait(page, 150);
  }
  const jPasse = await boutons();
  const argsPasse = await semaines(page);
  const jAttendu = await page.evaluate(() => {
    const l = new Date(window.__lundiDe(Date.now(), 1));
    l.setDate(l.getDate() - 7);
    const huit = new Date(window.__lundiDe(Date.now(), 1));
    huit.setDate(huit.getDate() - 56);
    return { precedente: l.getTime(), huit: huit.getTime(),
             auj: document.querySelectorAll('#agenda .ag-jour--auj').length, haut: document.getElementById('agenda').scrollTop };
  });
  ok('j) « Aujourd\'hui » reste actif dans la semaine en cours ; « ‹ » recule d\'une semaine, à minuit le lundi',
     j0[0].txt === fr.btnToday.message && !j0[0].inactif && !j0[1].inactif
     && argsPasse.some((a) => a.debut === jAttendu.precedente),
     JSON.stringify({ j0, precedente: jAttendu.precedente }));
  ok('j) …huit semaines en arrière, pas une de plus, plus de jour marqué, et la semaine se lit d\'en haut',
     jPasse[1].inactif && !jPasse[0].inactif && Math.min(...argsPasse.map((a) => a.debut)) === jAttendu.huit
     && jAttendu.auj === 0 && jAttendu.haut === 0,
     JSON.stringify({ jPasse, min: Math.min(...argsPasse.map((a) => a.debut)), attendu: jAttendu }));
  await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[0].click());
  await wait(page, 200);
  for (let k = 0; k < 3; k++) {
    await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[2].click());
    await wait(page, 150);
  }
  const jFutur = await boutons();
  const argsFutur = (await semaines(page)).slice(argsPasse.length);
  const deux = await page.evaluate(() => { const l = new Date(window.__lundiDe(Date.now(), 1)); l.setDate(l.getDate() + 14); return l.getTime(); });
  ok('j) …« Aujourd\'hui » y revient, et deux semaines en avant au plus',
     argsFutur[0].debut === b0.lundi && jFutur[2].inactif && Math.max(...argsFutur.map((a) => a.debut)) === deux,
     JSON.stringify({ jFutur, max: Math.max(...argsFutur.map((a) => a.debut)), deux }));
  await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[0].click());
  await wait(page, 200);

  /* ── j bis) LA VUE S'OUVRE SUR AUJOURD'HUI (4.25.0.1) ────────────────────────
     Assez de lignes pour que n'importe quel jour puisse monter en haut : la
     semaine s'ouvre posée sur aujourd'hui, juste sous la tête, les jours
     passés au-dessus. Défilée à la main, elle ne se repose plus d'elle-même ;
     « Aujourd'hui » l'y ramène. */
  await page.evaluate(() => { window.__mode.dense = true; window.__mode.version++; });
  await page.click('.rail-item[data-id="horsLigne"]');
  await attendre(page, () => !!document.querySelector('#agenda .hl-ligne'), 3000);
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => document.querySelectorAll('#agenda .ag-ent').length > 50, 3000);
  await wait(page, 100);
  const pose = await page.evaluate(() => {
    const ag = document.getElementById('agenda');
    const auj = ag.querySelector('.ag-jour--auj');
    const avant = [...ag.querySelectorAll('.ag-jour')].indexOf(auj);
    return { ecart: window.__ecart(auj), avant, haut: ag.scrollTop };
  });
  ok('j) la semaine s\'ouvre posée sur aujourd\'hui, juste sous sa tête, les jours passés au-dessus',
     Math.abs(pose.ecart) <= 1 && (pose.avant === 0 ? pose.haut === 0 : pose.haut > 0),
     JSON.stringify(pose));
  // Un défilement que la vue ne s'est pas donné suffit — sans molette, comme une recherche dans la page.
  await page.evaluate(() => { document.getElementById('agenda').scrollTop = 0; window.__mode.version++; });
  await wait(page, 100);
  // « Actualiser » relit la vue sans la reposer : elle reste là où on l'a mise.
  await page.evaluate((t) => [...document.querySelectorAll('#vue-actions .bouton')].find((x) => x.textContent === t)?.click(),
                      fr.btnRefresh.message);
  await wait(page, 400);
  const enHaut = await page.evaluate(() => document.getElementById('agenda').scrollTop);
  await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[0].click());
  await wait(page, 300);
  const revenu = await page.evaluate(() => window.__ecart(document.querySelector('#agenda .ag-jour--auj')));
  ok('j) …défilée à la main, elle reste où on l\'a mise ; « Aujourd\'hui » l\'y ramène',
     enHaut === 0 && Math.abs(revenu) <= 1, JSON.stringify({ enHaut, revenu }));
  /* LA MAIN L'EMPORTE SUR UNE RELECTURE QUI ARRIVE AU MÊME MOMENT. Le
     défilement ne s'annonce qu'à l'image suivante ; une relecture peinte
     entre-temps aurait reposé la vue sur aujourd'hui, et pris ce retour pour
     le sien. La molette lâche la vue avant qu'elle défile. */
  const course = await page.evaluate(async () => {
    const ag = document.getElementById('agenda');
    window.__mode.version++;
    ag.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
    ag.scrollTop = 0;
    relireAgenda();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return ag.scrollTop;
  });
  ok('j) …la molette l\'emporte sur une relecture peinte avant que le défilement s\'annonce',
     course === 0, String(course));

  /* ── k) CE QUE LA VUE NE MONTRE PAS, DIT DANS SA TÊTE ──────────────────────── */
  await page.evaluate(() => {
    window.__mode.dense = false;
    window.__mode.notes = { limite: { retenues: 400, total: 512 }, planning: 'indisponible', refus: 'diffusions',
                            echouees: 3, reseau: true, releve: true, incompletes: 2 };
  });
  await page.click('.rail-item[data-id="semaine"]');
  await wait(page, 400);
  const kS = await page.evaluate(() => ({ notes: [...document.querySelectorAll('#agenda .ag-note')].map((n) => n.textContent),
                                          tete: [...document.querySelectorAll('#agenda .ag-note')].every((n) => !!n.closest('.ag-tete')) }));
  await page.click('.rail-item[data-id="horsLigne"]');
  await attendre(page, () => !!document.querySelector('#agenda .hl-ligne'), 3000);
  const kH = await page.evaluate(() => [...document.querySelectorAll('#agenda .ag-note')].map((n) => n.textContent));
  /* 4.25.0.3 : le relevé des chaînes suivies en cours, et la semaine plus
     ancienne que les cent dernières rediffusions de deux chaînes. */
  ok('k) la borne, le planning absent, la liste refusée, les chaînes non servies, le réseau, le relevé des suivies, la semaine trop ancienne : chaque note dans la tête',
     kS.notes.includes(Tfr('stateAgendaCapped', ['400', '512'])) && kS.notes.includes(Tfr('stateAgendaNoSchedule'))
     && kS.notes.includes(Tfr('stateAgendaNoReplays')) && kS.notes.includes(Tfr('stateAgendaPartial', ['3']))
     && kS.notes.includes(Tfr('stateAgendaNetwork')) && kS.notes.includes(Tfr('stateAgendaFollowSweep'))
     && kS.notes.includes(Tfr('stateAgendaIncomplete', ['2'])) && kS.notes.length === 7 && kS.tete,
     JSON.stringify(kS));
  ok('k) …et « Hors ligne », qui ne lit pas la liste des rediffusions, ne parle ni de son refus ni des semaines qu\'elle ne couvre pas',
     kH.length === 5 && !kH.includes(Tfr('stateAgendaNoReplays')) && !kH.includes(Tfr('stateAgendaIncomplete', ['2']))
     && kH.includes(Tfr('stateAgendaFollowSweep')), JSON.stringify(kH));
  /* UNE LECTURE FINIE, MÊME INCOMPLÈTE, NE LAISSE PAS DE BARRE. Deux chaînes
     que Twitch n'a pas servies ne seront jamais lues avant la fraîcheur
     suivante : sans la garde `enCours`, la barre restait figée à 298 sur 300,
     au-dessus de la note qui le dit. */
  await page.evaluate(() => { window.__mode.notes = { echouees: 2 }; window.__mode.figee = { lues: 298, aLire: 300, aCouvrir: 0 }; });
  await page.click('.rail-item[data-id="semaine"]');
  await wait(page, 400);
  const kFige = await page.evaluate(() => ({ barre: !!document.querySelector('#agenda .ag-prog'),
                                             notes: [...document.querySelectorAll('#agenda .ag-note')].map((n) => n.textContent) }));
  await page.evaluate(() => { window.__mode.figee = null; });
  ok('k) …une lecture finie, même incomplète, ne laisse pas de barre figée : la note dit ce qui manque',
     kFige.barre === false && kFige.notes.length === 1 && kFige.notes[0] === Tfr('stateAgendaPartial', ['2']),
     JSON.stringify(kFige));
  await page.evaluate(() => { window.__mode.notes = { rosterVide: true }; });
  await page.click('.rail-item[data-id="semaine"]');
  await wait(page, 400);
  const kVide = await page.evaluate(() => ({ message: document.getElementById('message').hidden ? null : document.getElementById('message-texte').textContent,
                                             agenda: document.getElementById('agenda').hidden }));
  await page.evaluate(() => { window.__mode.notes = { refus: 'chaines' }; });
  await page.click('.rail-item[data-id="horsLigne"]');
  await wait(page, 400);
  const kRefus = await page.evaluate(() => document.getElementById('message').hidden ? null : document.getElementById('message-texte').textContent);
  await page.evaluate(() => { window.__mode.notes = {}; });
  ok('k) …sans chaîne suivie connue, ou quand Twitch refuse la fiche, un message à la place de la vue',
     kVide.message === fr.stateAgendaNoRoster.message && kVide.agenda === true && kRefus === fr.stateAgendaRefused.message,
     JSON.stringify({ kVide, kRefus }));

  /* ── l) HORS LIGNE ───────────────────────────────────────────────────────── */
  await page.click('.rail-item[data-id="horsLigne"]');
  await attendre(page, () => document.querySelectorAll('#agenda .hl-ligne').length === 5, 3000);
  const l = await page.evaluate(() => [...document.querySelectorAll('#agenda .hl-ligne')].map((x) => ({
    nom: x.querySelector('.hl-nom').textContent, quand: x.querySelector('.hl-quand').textContent,
    quandTitre: x.querySelector('.hl-quand').title,
    titre: x.querySelector('.hl-titre')?.textContent || null, prochain: x.querySelector('.hl-prochain')?.textContent || null,
    prochainTitre: x.querySelector('.hl-prochain')?.title || null,
    revoir: x.querySelector('a.bouton') ? { href: x.querySelector('a.bouton').getAttribute('href'), target: x.querySelector('a.bouton').target,
                                           rel: x.querySelector('a.bouton').rel } : null,
    abo: x.querySelector('.ag-abo') ? { titre: x.querySelector('.ag-abo').title,
                                        avantRevoir: x.querySelector('.ag-abo').nextElementSibling === x.querySelector('a.bouton') } : null,
    suite: x.classList.contains('hl-ligne--suite'),
    indisponible: x.classList.contains('hl-ligne--indisponible'),
    avatar: x.querySelector('img.hl-avatar') ? x.querySelector('img.hl-avatar').getAttribute('src') : null,
    boutons: [...x.querySelectorAll('button')].map((y) => y.textContent),
  })));
  const rel = await page.evaluate(() => ({ trois: new Intl.RelativeTimeFormat('fr', { numeric: 'auto' }).format(-3, 'hour'),
                                           semaines: new Intl.RelativeTimeFormat('fr', { numeric: 'auto' }).format(-2, 'week'),
                                           deux: new Intl.RelativeTimeFormat('fr', { numeric: 'auto' }).format(-2, 'day') }));
  ok('l) une ligne par chaîne, dans l\'ordre reçu — les programmées d\'abord —, un filet avant les autres, un autre avant l\'indisponible',
     l.map((x) => x.nom).join() === 'Korbek,Nyxaria,Velmoria,Aeltris,Ombrelis'
     && l.map((x) => x.suite).join() === 'false,false,true,false,true'
     && l.map((x) => x.indisponible).join() === 'false,false,false,false,true',
     JSON.stringify(l.map((x) => [x.nom, x.suite, x.indisponible])));
  /* LA CHAÎNE INDISPONIBLE (4.25.0.2) : elle ne disparaît pas — son nom,
     « Indisponible sur Twitch », depuis quand dans l'infobulle, et rien sur
     quoi cliquer qui mènerait à une page fermée. */
  // Le premier du mois s'écrit « 1er » en français (cf. q) : ce jour-là, sans cela, l'attendu disait « 1 janvier ».
  const depuisFr = await page.evaluate(() => new Intl.DateTimeFormat('fr', { dateStyle: 'full', timeStyle: 'short' })
    .formatToParts(window.__indispo).map((p) => (p.type === 'day' && p.value === '1' ? '1er' : p.value)).join(''));
  const om = l[4] || {};
  ok('l) …l\'indisponible dit ce que Twitch en dit, et depuis quand ; rien d\'autre, pas un bouton',
     om.quand === fr.valUnavailable.message && nz(om.quandTitre) === nz(Tfr('valUnavailableTip', [depuisFr]))
     && om.titre === null && om.prochain === null && om.revoir === null && om.abo === null && om.boutons?.length === 0
     && /^https:/.test(om.avatar || '') && Array.isArray(om.boutons),
     JSON.stringify({ om, attendu: Tfr('valUnavailableTip', [depuisFr]) }));
  ok('l) …quand elle a diffusé, en temps relatif ; le détail en infobulle, la fin seule quand le début manque',
     l[0].quand === Tfr('valLastLive', [rel.semaines]) && l[1].quand === Tfr('valLastLive', [rel.deux])
     && l[2].quand === Tfr('valLastLive', [rel.trois]) && l[3].quand === fr.valLastLiveUnknown.message
     && / – \d\d:\d\d$/.test(nz(l[0].quandTitre)) && nz(l[2].quandTitre).startsWith('– '),
     JSON.stringify({ l: l.map((x) => [x.nom, x.quand, x.quandTitre]), rel }));
  ok('l) …« Revoir » seulement quand la dernière rediffusion EST le dernier direct, le cadenas devant s\'il le faut',
     l[2].revoir === null && l[3].revoir === null && l[0].revoir && l[1].revoir
     && l[0].revoir.href === 'https://www.twitch.tv/videos/9100' && l[0].revoir.target === '_blank'
     && l[0].revoir.rel === 'noopener noreferrer' && l[1].revoir.href === 'https://www.twitch.tv/videos/9300'
     && l[0].abo && l[0].abo.titre === fr.valSubOnlyLocked.message && l[0].abo.avantRevoir
     && l[1].abo === null && l[2].abo === null
     && l[0].titre === 'Korbek joue · Minecraft' && l[2].titre === 'Velmoria, la suite',
     JSON.stringify(l.map((x) => ({ nom: x.nom, revoir: x.revoir, abo: x.abo, titre: x.titre }))));
  ok('l) …le prochain direct programmé, en entier dans son infobulle, et l\'avatar en https seulement',
     !!l[0].prochain && l[0].prochain.startsWith(fr.valNext.message.split('$1')[0]) && l[0].prochain.includes('21:00')
     && l[0].prochain.endsWith('— Retour') && l[0].prochainTitre === l[0].prochain && l[2].prochain === null
     && /^https:/.test(l[0].avatar || '') && l[3].avatar === null
     && l.slice(0, 4).every((x) => x.boutons.includes(fr.btnSeeWeek.message)),
     JSON.stringify(l.map((x) => ({ prochain: x.prochain, avatar: x.avatar, boutons: x.boutons }))));
  /* « SA SEMAINE » : la semaine du dernier direct, pour cette chaîne seule, posée
     sur son jour — assez de lignes pour qu'il puisse monter en haut. */
  await page.evaluate(() => { window.__mode.dense = true; window.__mode.version++; });
  await page.evaluate(() => [...document.querySelectorAll('#agenda .hl-ligne')][0].querySelector('button').click());
  await attendre(page, () => document.querySelectorAll('#agenda .ag-ent').length > 50, 3000);
  await wait(page, 100);
  const l2 = await page.evaluate(() => {
    const arg = window.__envois.filter((m) => m.section === 'semaine').pop().arg;
    const quand = window.__jeudi();
    const jour = [...document.querySelectorAll('#agenda .ag-jour')]
      .find((s) => Number(s.dataset.jour) <= quand && quand < Number(s.dataset.fin));
    return { arg, attendu: window.__lundiDe(quand, 1), haut: document.getElementById('agenda').scrollTop,
             courant: document.querySelector('.rail-item[aria-current="true"]')?.dataset.id,
             menu: document.querySelector('#agenda .ag-chaine').value, ecart: jour ? window.__ecart(jour) : null };
  });
  await page.evaluate(() => { window.__mode.dense = false; window.__mode.version++; });
  ok('l) …« Sa semaine » ouvre la semaine de son dernier direct, pour elle seule, posée sur son jour',
     l2.courant === 'semaine' && l2.arg.chaine === 'korbek' && l2.arg.debut === l2.attendu && l2.menu === 'korbek'
     && l2.ecart !== null && Math.abs(l2.ecart) <= 1 && l2.haut > 0,
     JSON.stringify(l2));

  /* ── m) « ACTUALISER » RELIT EN PLACE, ET LE RAPPORT ───────────────────────
     4.25.0.1 : la vue n'est plus rechargée — ni « Chargement… », ni retour en
     haut : la page relance sa collecte, et la vue la relit telle qu'elle est. */
  const menuAvant = await page.evaluate(() => { const s = document.querySelector('#agenda .ag-chaine'); s.__marque = 2; return s.value; });
  const nAct = await page.evaluate(() => window.__envois.length);
  await page.evaluate(() => {
    window.__vuMessage = false;
    new MutationObserver(() => { if (!document.getElementById('message').hidden) window.__vuMessage = true; })
      .observe(document.getElementById('message'), { attributes: true });
  });
  await page.evaluate((t) => [...document.querySelectorAll('#vue-actions .bouton')].find((x) => x.textContent === t)?.click(),
                      fr.btnRefresh.message);
  await wait(page, 400);
  const act = await page.evaluate((n) => ({ envois: window.__envois.slice(n).map((m) => m.action || m.section),
                                            message: window.__vuMessage,
                                            meme: document.querySelector('#agenda .ag-chaine').__marque === 2,
                                            valeur: document.querySelector('#agenda .ag-chaine').value }), nAct);
  ok('m) « Actualiser » demande la relecture à la page, puis relit la vue en place : même menu, même chaîne, pas de « Chargement… »',
     act.envois[0] === 'actualiserAgenda' && act.envois.includes('semaine') && act.message === false && act.meme
     && act.valeur === menuAvant && menuAvant === 'korbek',
     JSON.stringify(act));
  await page.click('#btn-rapport');
  await attendre(page, () => /AGENDA/.test(document.getElementById('rapport-zone').value), 3000);
  const zone = await page.evaluate(() => document.getElementById('rapport-zone').value);
  ok('m) …et le rapport porte le bloc de l\'agenda, en comptes',
     /── AGENDA/.test(zone) && /planning\s+segmentList\(first\)/.test(zone)
     && /archives\s+broadcastIdentifier resourceRestriction self/.test(zone) && /indisponibles\s+0/.test(zone)
     && /passe1\.lots\s+1/.test(zone) && /passe1\.partiels\s+0/.test(zone),
     zone.split('\n').filter((x) => /AGENDA|planning|archives|passe1/.test(x)).join(' | '));
  await page.evaluate(() => document.getElementById('rapport-fermer').click());

  /* ── n) CE QUI NE CHANGE PAS NE SE REFAIT PAS (4.25.0.1) ────────────────────
     Une relecture sans nouveauté ne touche à rien ; une nouvelle version
     refait les jours, mais une entrée inchangée garde son nœud — sa vignette
     ne se recharge pas ; une entrée qui a changé est refaite, elle seule. */
  /* Loin de la minute suivante, et avant le premier dessin : la minute entre
     dans ce que la vue compare, et les deux lectures doivent tomber dans la
     même. */
  await attendre(page, () => Date.now() % 60_000 < 45_000, 20_000);
  await page.click('.rail-item[data-id="semaine"]');
  await attendre(page, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 3000);
  const rouvert = await page.evaluate(() => ({ arg: window.__envois.filter((m) => m.section === 'semaine').pop().arg,
                                                menu: document.querySelector('#agenda .ag-chaine').value }));
  ok('n) le rail rouvre la semaine en cours, toutes chaînes — « Sa semaine » ne la garde pas',
     rouvert.arg.debut === b0.lundi && rouvert.arg.chaine === null && rouvert.menu === '', JSON.stringify(rouvert));
  const marquer = () => page.evaluate(() => {
    document.querySelector('#agenda .ag-jour').__marque = 3;
    for (const x of document.querySelectorAll('#agenda .ag-ent')) x.__marque = x.querySelector('.ag-titre').textContent;
  });
  const lire = () => page.evaluate(() => ({
    jour: document.querySelector('#agenda .ag-jour').__marque === 3,
    gardees: [...document.querySelectorAll('#agenda .ag-ent')].filter((x) => x.__marque === x.querySelector('.ag-titre').textContent)
      .map((x) => x.__marque),
    total: document.querySelectorAll('#agenda .ag-ent').length,
  }));
  await marquer();
  await page.evaluate(() => document.querySelectorAll('#agenda .ag-barre .bouton')[0].click());
  await wait(page, 300);
  const p0 = await lire();
  await page.evaluate(() => { window.__mode.version++; document.querySelectorAll('#agenda .ag-barre .bouton')[0].click(); });
  await wait(page, 300);
  const p1 = await lire();
  await marquer();
  await page.evaluate(() => { window.__mode.version++; window.__mode.vuesEnPlus = 1; document.querySelectorAll('#agenda .ag-barre .bouton')[0].click(); });
  await wait(page, 300);
  const p2 = await lire();
  await page.evaluate(() => { window.__mode.vuesEnPlus = 0; window.__mode.version++; });
  ok('n) une relecture sans nouveauté ne refait rien',
     p0.jour === true && p0.gardees.length === p0.total && p0.total >= 7, JSON.stringify(p0));
  ok('n) …une nouvelle version refait les jours, et garde le nœud de chaque entrée inchangée',
     p1.jour === false && p1.gardees.length === p1.total, JSON.stringify(p1));
  ok('n) …une entrée qui a changé est refaite, elle seule',
     p2.total === p1.total && p2.gardees.length === p2.total - 1 && !p2.gardees.includes('Nyxaria — la grande soirée'),
     JSON.stringify(p2));
  await page.close();

  /* ── o) LES PLURIELS SLAVES ──────────────────────────────────────────────── */
  const pRu = await ouvrir('ru');
  await pRu.click('.rail-item[data-id="semaine"]');
  await attendre(pRu, () => document.querySelectorAll('#agenda .ag-ent').length >= 7, 5000);
  const ru = await pRu.evaluate(() => {
    const m = {};
    for (const x of document.querySelectorAll('#agenda .ag-ent')) {
      const v = x.querySelector('.ag-meta');
      if (v) m[x.querySelector('.ag-titre').textContent] = v.textContent;
    }
    return m;
  });
  await pRu.close();
  ok('o) en russe, les quatre formes : 1 просмотр, 3 просмотра, 5 просмотров, et l\'abrégé au génitif pluriel',
     ru['<img src=x onerror="window.__xss=1">Korbek <b>gras</b>'] === '1 просмотр' && ru['Identifiant douteux'] === '3 просмотра'
     && ru['Vignette absente'] === '5 просмотров' && nz(ru['Nyxaria — la grande soirée']) === '51,4 тыс. просмотров',
     JSON.stringify(ru));

  /* ── p) INCRUSTÉ DANS TWITCH : LA CHAÎNE DANS LA PAGE, LA REDIFFUSION DANS UN ONGLET
     Le lien d'un direct ou d'un créneau mène la page elle-même ; une
     rediffusion s'ouvre dans un onglet neuf (4.25.0.4) — dans la semaine comme
     par « Revoir » —, et la page qu'on regardait reste où elle était. Éprouvé
     par un vrai clic, pas seulement par les attributs. */
  const hote = `<!DOCTYPE html><meta charset="utf-8"><body>
<iframe id="f" src="/panneau.html" style="width:1100px;height:760px;border:0"></iframe>
<script>
addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.tse !== 'tse-incruste-req') return;
  const data = (d.section === 'semaine' || d.section === 'horsLigne') ? window.__repondre(d)
             : d.rapport ? { genere: Date.now() } : { colonnes: ['login'], lignes: [], resume: {} };
  e.source.postMessage({ tse: 'tse-incruste-res', id: d.id, ok: true, data }, '*');
});
</script></body>`;
  const pc = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  pc.on('pageerror', erreurDePage);
  await pc.addInitScript(stub, [fiche('fr'), 'fr']);
  /* Servi comme une page Twitch (cf. hebergerPanneau) — qui rend aussi une page
     vide aux adresses qu'un clic ouvrirait. */
  await hebergerPanneau(pc, hote);
  await attendre(pc, () => !!document.getElementById('f'), 6000);
  await wait(pc, 800);
  const cadre = () => pc.frames().find((x) => x.url().includes('panneau.html'));
  await cadre().evaluate(() => document.querySelector('.rail-item[data-id="semaine"]').click());
  await wait(pc, 800);
  const o = await cadre().evaluate(() => ({
    vue: document.documentElement.getAttribute('data-vue'),
    liens: [...document.querySelectorAll('#agenda a.ag-ent')]
      .map((a) => [(/ag-ent--(\w+)/.exec(a.className) || [])[1], a.target, a.rel]),
  }));
  const redif = o.liens.filter(([type]) => type === 'rediffusion');
  const autres = o.liens.filter(([type]) => type !== 'rediffusion');
  ok('p) incrusté dans Twitch : la rediffusion vise un onglet neuf, sans référent ; le direct et le créneau, la page elle-même',
     o.vue === 'incruste' && redif.length >= 1 && autres.length >= 1
     && redif.every(([, t, r]) => t === '_blank' && r === 'noopener noreferrer')
     && autres.every(([, t, r]) => t === '_top' && r === ''),
     JSON.stringify(o));
  const avant = pc.url();
  const [neuve] = await Promise.all([
    pc.context().waitForEvent('page', { timeout: 5000 }).catch(() => null),
    cadre().click('#agenda a.ag-ent--rediffusion'),
  ]);
  await wait(pc, 300);
  const ouverte = neuve ? neuve.url() : null;
  ok('p) …et un clic l\'ouvre vraiment dans un onglet neuf : la page et le panneau restent où ils étaient',
     !!ouverte && /^https:\/\/www\.twitch\.tv\/videos\/\d+$/.test(ouverte) && pc.url() === avant && !!cadre(),
     JSON.stringify({ ouverte, page: pc.url() === avant }));
  if (neuve) await neuve.close();
  // Un clic qui aurait mené la page a emporté le panneau : rien à relire, l'échec est dit plus haut.
  let revoir = [];
  if (cadre()) {
    await cadre().evaluate(() => document.querySelector('.rail-item[data-id="horsLigne"]').click());
    await wait(pc, 800);
    revoir = await cadre().evaluate(() => [...document.querySelectorAll('#agenda .hl-actions a')]
      .map((a) => [a.target, a.rel]));
  }
  ok('p) …« Revoir » aussi',
     revoir.length >= 1 && revoir.every(([t, r]) => t === '_blank' && r === 'noopener noreferrer'),
     JSON.stringify(revoir));
  await pc.close();

  /* ── q) LA LANGUE QUI EST SERVIE, ET LE PREMIER DU MOIS (4.25.0.8) ──────────
     Deux demandes. « Pour les langues non disponibles, la langue par défaut
     soit l'anglais » : un navigateur suédois reçoit de chrome.i18n la fiche
     anglaise, et le panneau doit DATER en anglais aussi — il datait en
     suédois, d'après getUILanguage(), sous un texte anglais. Le bouchon fait
     ce que fait Chrome : la fiche servie est l'anglaise, la langue demandée
     reste « sv ».
     Et « l'agenda écrit "dimanche 1 novembre" au lieu de "1er novembre" ». Le
     jeudi 29 octobre 2026, midi, met un premier du mois dans la semaine
     française (26 octobre – 1er novembre) et dans le prochain direct de
     Nyxaria, à trois jours : dimanche 1er novembre, 20 h. Seule l'horloge de
     la page est fixée. Les valeurs attendues sont écrites à la main, d'après
     la typographie, et non relevées dans la sortie du panneau. */
  const JEUDI = new Date(2026, 9, 29, 12, 0, 0);
  const ouvrirLe = async (ficheLoc, ui) => {
    const p = await browser.newPage({ viewport: { width: 760, height: 580 } });
    p.on('pageerror', erreurDePage);
    await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.route('http://insecure.example/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.clock.setFixedTime(JEUDI);
    await p.addInitScript(stub, [fiche(ficheLoc), ui]);
    await p.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
    await attendre(p, () => document.querySelectorAll('.rail-item').length > 0);
    return p;
  };
  const semaineDe = async (p, dense = false) => {
    await p.evaluate((d) => { window.__mode.dense = d; }, dense);
    await p.click('.rail-item[data-id="semaine"]');
    await attendre(p, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 5000);
    return p.evaluate(() => {
      const bulle = [...document.querySelectorAll('#agenda .ag-ent')]
        .find((e) => e.querySelector('.ag-titre')?.textContent === 'Remplissage 6.0');
      return { lang: document.documentElement.lang,
               titres: [...document.querySelectorAll('#agenda .ag-jour-titre')].map((h) => h.firstChild.textContent),
               plage: document.querySelector('#agenda .ag-plage')?.textContent ?? null,
               bulle: bulle ? bulle.title : null };
    });
  };
  const prochainDe = async (p) => {
    await p.click('.rail-item[data-id="horsLigne"]');
    await attendre(p, () => document.querySelectorAll('#agenda .hl-prochain').length > 0, 5000);
    return p.evaluate(() => [...document.querySelectorAll('#agenda .hl-prochain')].map((e) => e.textContent));
  };
  const nzq = (s) => String(s ?? '').replace(/[   ]/g, ' ');

  const qFr = await ouvrirLe('fr', 'fr');
  const sFr = await semaineDe(qFr, true);
  ok('q) en français, le premier du mois s\'écrit « 1er » : titre du jour, plage de la semaine, infobulle',
     sFr.titres[6] === 'dimanche 1er novembre' && nzq(sFr.plage) === '26 oct. – 1er nov. 2026'
     && /^Remplissage 6\.0\ndimanche 1er novembre 2026 à 01:00$/.test(nzq(sFr.bulle)),
     JSON.stringify(sFr));
  ok('q) …et les autres jours, eux, gardent leur nombre seul',
     sFr.titres[0] === 'lundi 26 octobre' && sFr.titres[5] === 'samedi 31 octobre', JSON.stringify(sFr.titres));
  const pFr = await prochainDe(qFr);
  ok('q) …et dans « Hors ligne », le prochain direct : « dim. 1er nov., 20:00 »',
     pFr.some((t) => nzq(t).includes('dim. 1er nov., 20:00')), JSON.stringify(pFr));
  await qFr.close();

  const qDe = await ouvrirLe('de', 'de');
  const sDe = await semaineDe(qDe);
  ok('q) l\'ordinal reste français : l\'allemand écrit « Sonntag, 1. November », sans rien d\'ajouté',
     sDe.titres[6] === 'Sonntag, 1. November', JSON.stringify(sDe.titres));
  await qDe.close();
  const qEn = await ouvrirLe('en', 'en-US');
  const pEn = await prochainDe(qEn);
  ok('q) …et l\'anglais « Sun, Nov 1, 08:00 PM »',
     pEn.some((t) => nzq(t).includes('Sun, Nov 1, 08:00 PM')) && !pEn.some((t) => /1er|1st/.test(t)), JSON.stringify(pEn));
  await qEn.close();

  const qSv = await ouvrirLe('en', 'sv');
  const sSv = await semaineDe(qSv);
  ok('q) un navigateur suédois : chrome.i18n sert l\'anglais, et le panneau DATE en anglais — semaine du dimanche, jours anglais',
     sSv.lang === 'en' && sSv.titres[0] === 'Sunday, October 25' && sSv.titres[6] === 'Saturday, October 31'
     && nzq(sSv.plage) === 'Oct 25 – 31, 2026',
     JSON.stringify(sSv));
  await qSv.close();
  const qGb = await ouvrirLe('en', 'en-GB');
  const sGb = await semaineDe(qGb);
  ok('q) …mais un navigateur britannique garde sa région : semaine du lundi, dates à la britannique',
     sGb.lang === 'en-GB' && sGb.titres[0] === 'Monday 26 October' && sGb.titres[6] === 'Sunday 1 November',
     JSON.stringify(sGb));
  await qGb.close();

  /* ── r) LES SEMAINES D'UN CHANGEMENT D'HEURE, PAR TEMPORAL (4.33.0.14) ───
     Les bornes d'une semaine, ses jours, la semaine suivante : des jours de
     calendrier, plus des millisecondes. Deux fuseaux, deux pièges. À Paris,
     la nuit du 28 au 29 mars 2026 perd une heure : la semaine du lundi 23
     dure 167 heures, et la suivante commence le lundi 30 à minuit — pas à
     1 h. À Santiago, le dimanche 6 septembre 2026 n'a pas de minuit : il
     commence à 1 h, et c'est encore un dimanche. Les instants attendus
     sont écrits à la main, en UTC, d'après les règles des deux fuseaux.
     Et une semaine qui commence le DIMANCHE (en-US), à New York, celle où
     l'heure d'hiver revient : le dimanche 1er novembre 2026 dure 25 heures,
     et des jours comptés en millisecondes feraient commencer « lundi » le
     dimanche à 23 h — deux dimanches dans la semaine. Les semaines de
     Paris et de Santiago commencent le lundi, et ne pouvaient pas le voir.
     Mutants — la fin de semaine comptée en millisecondes (début + 7 × 24 h) ;
     les jours de la semaine comptés de même. */
  const ouvrirFuseau = async (fuseau, instant, loc = 'fr', ui = 'fr') => {
    const ctx = await browser.newContext({ viewport: { width: 760, height: 580 }, timezoneId: fuseau });
    const p = await ctx.newPage();
    p.on('pageerror', erreurDePage);
    await p.route('https://static-cdn.jtvnw.net/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.route('http://insecure.example/**', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
    await p.clock.setFixedTime(new Date(instant));
    await p.addInitScript(stub, [fiche(loc), ui]);
    await p.goto(pathToFileURL(join(RACINE, 'panneau.html')).href);
    await attendre(p, () => document.querySelectorAll('.rail-item').length > 0);
    return { p, ctx };
  };
  const semaineIci = async (p, suivante = false) => {
    if (suivante) {
      const avant = await p.evaluate(() => window.__envois.length);
      await p.click(`#agenda button[aria-label="${Tfr('btnWeekNext')}"]`);
      await attendre(p, (n) => window.__envois.length > n, 5000, avant);
    } else {
      await p.click('.rail-item[data-id="semaine"]');
    }
    await attendre(p, () => document.querySelectorAll('#agenda .ag-jour').length === 7, 5000);
    await wait(p, 300);
    return p.evaluate(() => {
      const arg = window.__envois.filter((m) => m.section === 'semaine').pop().arg;
      return { debut: new Date(arg.debut).toISOString(), fin: new Date(arg.fin).toISOString(),
               titres: [...document.querySelectorAll('#agenda .ag-jour-titre')].map((h) => h.firstChild.textContent) };
    });
  };
  const paris = await ouvrirFuseau('Europe/Paris', '2026-03-25T12:00:00+01:00');
  const rP1 = await semaineIci(paris.p);
  const rP2 = await semaineIci(paris.p, true);
  await paris.ctx.close();
  ok('r) Paris : la semaine du changement d\'heure va du lundi 23 à minuit au lundi 30 à minuit — 167 heures',
     rP1.debut === '2026-03-22T23:00:00.000Z' && rP1.fin === '2026-03-29T22:00:00.000Z'
     && rP1.titres[0] === 'lundi 23 mars' && rP1.titres[6] === 'dimanche 29 mars', JSON.stringify(rP1));
  ok('r) …et la suivante commence le lundi 30 à minuit, à l\'heure d\'été',
     rP2.debut === '2026-03-29T22:00:00.000Z' && rP2.fin === '2026-04-05T22:00:00.000Z'
     && rP2.titres[0] === 'lundi 30 mars' && rP2.titres[6] === 'dimanche 5 avril', JSON.stringify(rP2));
  const santiago = await ouvrirFuseau('America/Santiago', '2026-09-04T12:00:00-04:00');
  const rS = await semaineIci(santiago.p);
  await santiago.ctx.close();
  ok('r) Santiago : le dimanche sans minuit est un dimanche — la semaine finit le lundi 7 à minuit, heure d\'été',
     rS.debut === '2026-08-31T04:00:00.000Z' && rS.fin === '2026-09-07T03:00:00.000Z'
     && rS.titres[5] === 'samedi 5 septembre' && rS.titres[6] === 'dimanche 6 septembre', JSON.stringify(rS));
  const newYork = await ouvrirFuseau('America/New_York', '2026-11-04T12:00:00-05:00', 'en', 'en');
  const rN = await semaineIci(newYork.p);
  await newYork.ctx.close();
  ok('r) New York, semaine du dimanche : le jour de 25 heures n\'en fait pas deux — dimanche 1er, puis lundi 2, jusqu\'au dimanche 8 à minuit',
     rN.debut === '2026-11-01T04:00:00.000Z' && rN.fin === '2026-11-08T05:00:00.000Z' && new Set(rN.titres).size === 7
     && /Sunday/.test(rN.titres[0]) && /November 1\b/.test(rN.titres[0])
     && /Monday/.test(rN.titres[1]) && /November 2\b/.test(rN.titres[1]) && /Saturday/.test(rN.titres[6]), JSON.stringify(rN));
});
