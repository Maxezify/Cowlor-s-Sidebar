// Le zapping : les suivis en direct, en plein écran.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { scenario, ok, wait, attendre, nz, RACINE } from '../support/banc.mjs';
import { MOTEUR } from '../support/navigateur.mjs';
import { freshTwitch } from '../support/pages.mjs';

/* ═════════ 231. LE ZAPPING (4.33.0) ═════════
   « Concernant le niveau 3, seul le zapping m'intéresse. Pour y accéder, un
   bouton juste à droite de la loupe de la zone de recherche. » La barre du
   haut est celle relevée par l'utilisateur sur le vrai Twitch (cf.
   page.html, __navHaut) ; le lecteur, un faux de player.twitch.tv qui porte
   une vidéo, les deux boutons de Twitch que le pont presse, et le pont
   lui-même. Sept chaînes suivies en direct, comme sur la maquette (« 2 / 7 ») ;
   Velmoria est en subathon, jour 9. */
const LECTEUR_ZAP = `<!doctype html><html><body style="margin:0;background:#000">
  <button data-a-target="player-mute-unmute-button" style="position:absolute;left:0;top:0;width:8px;height:8px;opacity:0"></button>
  <button data-a-target="player-play-pause-button" style="position:absolute;left:10px;top:0;width:8px;height:8px;opacity:0"></button>
  <script>
    const ch = new URLSearchParams(location.search).get('channel') || '?';
    const c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const x = c.getContext('2d');
    let h = 0; for (const k of ch) h = (h * 31 + k.charCodeAt(0)) % 360;
    const v = document.createElement('video');
    v.autoplay = true; v.muted = true; v.playsInline = true;
    v.style.cssText = 'width:100%;height:100%;display:block';
    v.srcObject = c.captureStream(25);
    document.body.appendChild(v);
    v.play().catch(() => {});
    setInterval(() => { x.fillStyle = 'hsl(' + h + ',55%,' + (28 + Math.random() * 4) + '%)'; x.fillRect(0, 0, 64, 36); }, 40);
    document.querySelector('[data-a-target="player-mute-unmute-button"]').addEventListener('click', () => { v.muted = !v.muted; });
    document.querySelector('[data-a-target="player-play-pause-button"]').addEventListener('click', () => { if (v.paused) v.play(); else v.pause(); });
    // Les ordres du zapping, notés (4.33.0.1 : la hauteur visée, relue quand la fenêtre change).
    window.__ordres = [];
    addEventListener('message', (e) => { if (e.data && e.data.tse === 'tse:salle-ordre') window.__ordres.push(e.data); });
  </script>
  <script src="/cadres.test.js"></script>
</body></html>`;
const SUIVIES_ZAP = {
  nyxaria:  { id: '11', depuis: 185, v: 8400, jeu: 'Elden Ring', titre: 'Boss final sans mourir' },
  brenvik:  { id: '21', depuis: 64,  v: 5600, jeu: 'Counter-Strike', titre: 'Ranked toute la nuit' },
  velmoria: { id: '13', depuis: 98,  v: 3000, jeu: 'Just Chatting', titre: 'SUBATHON JOUR 9 — on ne dort pas tant que la barre n\'est pas pleine' },
  quorvin:  { id: '24', depuis: 20,  v: 2100, jeu: 'Just Chatting', titre: 'Café et discussions' },
  tazmerin: { id: '23', depuis: 140, v: 1200, jeu: 'Hollow Knight: Silksong', titre: 'Premier run' },
  lirael:   { id: '25', depuis: 55,  v: 900,  jeu: 'Minecraft', titre: 'Le village au bord de l\'eau' },
  sevrane:  { id: '22', depuis: 30,  v: 640,  jeu: 'Minecraft', titre: 'Construction du château' },
};
// Douze suivies (4.33.0.1) : une colonne qui défile, même en plein écran.
const SUIVIES_ZAP_DOUZE = {
  ...SUIVIES_ZAP,
  orlane:   { id: '26', depuis: 44,  v: 520, jeu: 'Just Chatting', titre: 'Lecture du soir' },
  kestrin:  { id: '27', depuis: 71,  v: 480, jeu: 'Minecraft', titre: 'La ferme automatique' },
  vaudric:  { id: '28', depuis: 12,  v: 430, jeu: 'Counter-Strike', titre: 'Entraînement' },
  melsande: { id: '29', depuis: 150, v: 390, jeu: 'Elden Ring', titre: 'Sans bouclier' },
  tibrac:   { id: '30', depuis: 33,  v: 350, jeu: 'Hollow Knight: Silksong', titre: 'Les boss, un par un' },
};
/* LE CLIC SUR LE BOUTON DU ZAPPING, à la souris. page.click() revérifie, une
   fois le bouton relâché, que rien ne recouvre la cible ; or ce clic ouvre un
   écran par-dessus. Sous Firefox, il y voyait un obstacle et recommençait
   jusqu'à l'échec, l'écran ouvert. On vérifie donc AVANT que le bouton est
   bien sous la souris, puis on clique, une fois. */
async function cliquerZap(p) {
  await p.waitForSelector('.tse-zap-bouton', { state: 'visible', timeout: 6000 });
  const [x, y, dessus] = await p.evaluate(() => {
    const b = document.querySelector('.tse-zap-bouton'), r = b.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return [x, y, b.contains(document.elementFromPoint(x, y))];
  });
  if (!dessus) throw new Error('le bouton du zapping est recouvert');
  await p.mouse.click(x, y);
}
async function ouvrirZap({ nav = true, chemin = '/directory', suivies = SUIVIES_ZAP } = {}) {
  const init = `(() => { try { localStorage.setItem('tse:roue', 'vu'); localStorage.setItem('tse:indice', 'vu'); } catch { /* refusé */ }
    window.__navHaut = ${JSON.stringify(nav)}; })();`;
  const page = await freshTwitch(LECTEUR_ZAP, [], chemin, init);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.evaluate((s) => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx = Object.fromEntries(Object.entries(s).map(([l, x]) =>
      [l, { id: x.id, createdAt: h(x.depuis), viewers: x.v, game: x.jeu, tags: ['Français'], title: x.titre }]));
    for (const [l, x] of Object.entries(s)) window.__addCard(l, x.jeu, String(x.v));
  }, suivies);
  return page;
}
// L'état de la vidéo d'un lecteur du zapping, lu dans son cadre.
const videoZap = async (page, login) => {
  const fr = page.frames().find((f) => f.name() === 'tse-zapping' && new URL(f.url()).searchParams.get('channel') === login);
  return fr ? fr.evaluate(() => { const v = document.querySelector('video'); return v ? { muet: v.muted, lecture: !v.paused } : null; }).catch(() => null) : null;
};
const attendreVideo = async (page, login, fn, ms = 6000) => {
  const t0 = Date.now();
  let v = null;
  while (Date.now() - t0 < ms) {
    v = await videoZap(page, login);
    if (v && fn(v)) return v;
    await wait(page, 150);
  }
  return v;
};
/* L'écran absent — fermé par un mutant, par exemple — rend un relevé vide
   plutôt que null : l'assertion tombe, le banc ne plante pas. */
const lireZap = (page) => page.evaluate(() => {
  const z = document.getElementById('tse-zap');
  if (!z) return { absent: true, liste: [], marques: {}, aide: [], cadres: [], rapport: window.tse.zapping.rapport() };
  const q = (s) => z.querySelector(s);
  return {
    rang: q('.tse-zap__rang').textContent, titre: q('.tse-zap__titre').textContent,
    liste: [...z.querySelectorAll('.tse-zap__chaine')].map((b) => b.dataset.tseLogin),
    courante: z.querySelector('.tse-zap__chaine--courante')?.dataset.tseLogin ?? null,
    marques: Object.fromEntries([...z.querySelectorAll('.tse-zap__chaine')].map((b) => [b.dataset.tseLogin,
      [...b.querySelectorAll('.tse-zap__marque')].map((m) => m.textContent)]).filter(([, m]) => m.length)),
    nom: q('.tse-zap__nom').textContent, jour: q('.tse-zap__ligne-nom .tse-subathon-jour').hidden ? null : q('.tse-zap__ligne-nom .tse-subathon-libelle')?.textContent ?? null,
    titreDirect: q('.tse-zap__titre-direct').textContent, direct: q('.tse-zap__direct').textContent, meta: q('.tse-zap__meta-texte').textContent,
    son: q('.tse-zap__son-texte').textContent, sonPresse: q('.tse-zap__son').getAttribute('aria-pressed'),
    aide: [...z.querySelectorAll('.tse-zap__aide .tse-zap__touche')].filter((b) => !b.hidden).map((b) => b.textContent.trim()),
    avis: q('.tse-zap__avis').hidden ? null : q('.tse-zap__avis').textContent,
    vide: q('.tse-zap__vide').hidden ? null : q('.tse-zap__vide').textContent,
    cadres: [...z.querySelectorAll('iframe')].map((f) => ({ login: f.dataset.tseLogin, nom: f.name, cls: f.className, op: Number(getComputedStyle(f).opacity) })),
    rapport: window.tse.zapping.rapport(),
  };
});

scenario('231. Le zapping — un bouton à droite de la loupe, vos suivis en direct en plein écran, les deux voisines déjà chargées, l\'interface qui s\'efface', async () => {
  /* a) LE BOUTON, juste à droite de la loupe : au bout de la rangée de la
     recherche, hors du formulaire ; centres alignés, ses huit pixels de
     marge. Mutant — posé avant la loupe. */
  const p = await ouvrirZap();
  await attendre(p, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  const posBouton = () => p.evaluate(() => {
    const b = document.querySelector('.tse-zap-bouton');
    const loupe = [...document.querySelectorAll('[data-a-target="top-nav-container"] button')]
      .find((x) => x.offsetParent !== null && !x.classList.contains('tse-zap-bouton') && /Rechercher/.test(x.getAttribute('aria-label') || ''));
    if (!b || !loupe) return { b: !!b, loupe: !!loupe };
    const rb = b.getBoundingClientRect(), rl = loupe.getBoundingClientRect();
    return { n: document.querySelectorAll('.tse-zap-bouton').length, dy: Math.round((rb.top + rb.bottom) / 2 - (rl.top + rl.bottom) / 2),
             dx: Math.round(rb.left - rl.right), loupe: loupe.getAttribute('aria-label'), formulaire: !!b.closest('form'),
             apresLoupe: b.closest('.tse-zap-porteur').previousElementSibling?.contains(loupe) ?? false,
             label: b.getAttribute('aria-label'), title: b.title, voie: window.tse.zapping.rapport().voie };
  });
  const b1 = await posBouton();
  // Le redimensionnement d'ouverture repose le bouton 250 ms plus tard : passé, b) ne voit que ses propres chemins.
  await wait(p, 600);
  ok('a) le bouton, une fois, juste à droite de la loupe de la recherche : centres alignés, huit pixels entre eux, au bout de la rangée, hors du formulaire',
     b1.n === 1 && b1.dy === 0 && b1.dx === 8 && b1.loupe === 'Bouton Rechercher' && !b1.formulaire && b1.voie === 'rangee'
     && b1.label === 'Zapping : vos suivis en direct' && b1.title === b1.label, JSON.stringify(b1));
  /* b) REACT REFAIT LA RANGÉE : le bouton revient, dans la même tâche — un
     observateur sur la barre ; LA BARRE ENTIÈRE REMPLACÉE : au coup d'œil
     suivant (deux secondes). Mutants — sans observateur ; sans coup d'œil. */
  const r1 = await p.evaluate(async () => {
    window.__navRangee();
    await new Promise((r) => requestAnimationFrame(() => r()));
    return { la: !!document.querySelector('[data-a-target="top-nav-container"] .tse-zap-bouton'), reposes: window.tse.zapping.rapport().reposes };
  });
  await p.evaluate(() => window.__navRemplacer());
  await attendre(p, () => !!document.querySelector('[data-a-target="top-nav-container"] .tse-zap-bouton'), 3500);
  const b2 = await posBouton();
  ok('b) la rangée refaite : le bouton revient avant l\'image suivante ; la barre entière remplacée : au coup d\'œil suivant, à la même place',
     r1.la && r1.reposes === 1 && b2.n === 1 && b2.dy === 0 && b2.dx === 8 && b2.voie === 'rangee'
     && (await p.evaluate(() => window.tse.zapping.rapport().reposes)) === 2, JSON.stringify({ r1, b2 }));

  /* c) L'ÉCRAN : plein, devant tout — la barre du haut comprise —, un
     dialogue modal qui prend le focus. Les chaînes : les suivies en direct
     dans l'ordre de la barre, quel que soit son tri — ici l'alphabet, qui
     n'est pas celui des spectateurs. Un capot devant les lecteurs : un clic
     n'y donne pas le focus au lecteur. La vidéo de la page, en pause.
     Mutants — l'ordre des spectateurs ; pas de capot ; la vidéo laissée. */
  await attendre(p, () => !!document.querySelector('.tse-sort-toggle[data-tse-sort-mode="alpha"]'), 6000);
  await p.click('.tse-sort-toggle[data-tse-sort-mode="alpha"]');
  await attendre(p, () => [...document.querySelectorAll('.side-nav-card')].map((c) => c.dataset.tseLogin).join() === 'brenvik,lirael,nyxaria,quorvin,sevrane,tazmerin,velmoria', 6000);
  await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 16; c.height = 9;
    const v = document.createElement('video'); v.id = 'video-page'; v.muted = true; v.srcObject = c.captureStream(10);
    document.body.appendChild(v); v.play().catch(() => { /* interrompue par la pause du zapping : c'est voulu */ });
    window.__touchesPage = 0;
    window.addEventListener('keydown', () => { window.__touchesPage++; });
    /* La retenue des relevés du pont (cf. i), posée AVANT l'ouverture : au
       même nœud, les écouteurs passent dans l'ordre où on les a posés. */
    window.__retenir = false;
    window.addEventListener('message', (e) => { if (window.__retenir && e.data?.tse === 'tse:salle-etat') e.stopImmediatePropagation(); }, true);
  });
  await attendre(p, () => !document.getElementById('video-page').paused, 3000);
  await cliquerZap(p);
  await attendre(p, () => window.tse.zapping.rapport().courant !== null, 4000);
  // Le plein écran se pose après le clic, le temps que le navigateur l'accorde.
  await attendre(p, () => document.fullscreenElement !== null, 3000);
  const o = await p.evaluate(() => {
    const z = document.getElementById('tse-zap');
    const r = z.getBoundingClientRect();
    const pts = [[5, 5], [innerWidth / 2, 25], [innerWidth - 5, innerHeight - 5], [innerWidth / 2, innerHeight / 2]];
    /* L'empilement : les lecteurs ignorent la souris, et le point ne les
       voit pas ; rendus à elle le temps d'une mesure, ils doivent rester
       sous le compteur. */
    const st = document.createElement('style');
    st.textContent = '#tse-zap iframe { pointer-events: auto !important; }';
    document.head.appendChild(st);
    const rc = z.querySelector('.tse-zap__compteur').getBoundingClientRect();
    const dessus = document.elementFromPoint(rc.left + 6, rc.top + 6);
    st.remove();
    return { couvre: pts.every(([x, y]) => z.contains(document.elementFromPoint(x, y))), plein: r.width === innerWidth && r.height === innerHeight,
             compteurDessus: !!dessus && !!dessus.closest('.tse-zap__compteur'),
             capot: document.elementFromPoint(innerWidth / 2, innerHeight / 2).className, role: z.parentElement.localName, modal: z.parentElement.matches(':modal'),
             focus: z.contains(document.activeElement), barre: [...document.querySelectorAll('.side-nav-card')].map((c) => c.dataset.tseLogin),
             videoPage: document.getElementById('video-page').paused, pleinEcran: document.fullscreenElement === z };
  });
  const z1 = await lireZap(p);
  /* c') EN PLEIN ÉCRAN (4.33.0.1) : « peux-tu mettre le zapping en plein
     écran ? » — l'écran lui-même, au clic sur le bouton, qui en donne le
     droit. Mutant — pas de plein écran. */
  ok('c\') ouvert par le bouton : l\'écran lui-même en plein écran',
     o.pleinEcran && z1.rapport.pleinEcran && z1.rapport.ouvertPar === 'bouton' && z1.rapport.pleinsEcrans === 1,
     JSON.stringify({ pleinEcran: o.pleinEcran, rapport: { pe: z1.rapport.pleinEcran, par: z1.rapport.ouvertPar, n: z1.rapport.pleinsEcrans } }));
  ok('c) l\'écran plein, devant la barre du haut, modal, le focus dedans ; les sept chaînes dans l\'ordre de la barre (ici alphabétique) ; un capot devant les lecteurs ; la vidéo de la page en pause',
     o.couvre && o.plein && o.capot === 'tse-zap__capot' && o.compteurDessus && o.role === 'dialog' && o.modal === true && o.focus && o.videoPage
     && JSON.stringify(z1.liste) === JSON.stringify(o.barre) && z1.liste.length === 7 && z1.rang === '1 / 7' && z1.titre === 'Zapping · vos suivis en direct'
     && z1.courante === 'brenvik', JSON.stringify({ o, liste: z1.liste, rang: z1.rang }));
  /* d) LE COURANT : un lecteur intégré, au nom qui éveille le pont, muet à
     l'adresse — la lecture automatique l'exige — puis rendu au son par le
     pont. LES DEUX VOISINES (4.33.0.1 : « précharge la chaîne avant et la
     chaîne après ») : la suivante — le sens où l'on va — d'abord, la
     précédente ensuite — ici la dernière, la liste boucle —, muettes,
     invisibles, marquées « préchargée ». Un lecteur qui n'est pas le
     courant et que Twitch rendrait au son se retait. Mutants — le son jamais
     rendu ; la suivante seule ; le sens ignoré ; le préchargé laissé au son ;
     le préchargé visible. */
  const vBrenvik = await attendreVideo(p, 'brenvik', (v) => v.muet === false && v.lecture);
  await attendre(p, () => (window.tse.zapping.rapport().prechargees || []).length === 2, 4000);
  const vLirael = await attendreVideo(p, 'lirael', (v) => v.lecture);
  const vVelmoria = await attendreVideo(p, 'velmoria', (v) => v.lecture);
  const z2 = await lireZap(p);
  const cadreB = z2.cadres.find((c) => c.login === 'brenvik'), cadreL = z2.cadres.find((c) => c.login === 'lirael'),
        cadreV = z2.cadres.find((c) => c.login === 'velmoria');
  const srcB = await p.evaluate(() => document.querySelector('#tse-zap iframe[data-tse-login="brenvik"]').src);
  ok('d) le courant : un lecteur nommé « tse-zapping », muet à l\'adresse, puis au son par le pont ; la suivante, puis la précédente, préchargées, muettes, invisibles, marquées',
     vBrenvik && vBrenvik.muet === false && vBrenvik.lecture && cadreB.nom === 'tse-zapping' && cadreB.op === 1
     && /[?&]channel=brenvik&parent=www\.twitch\.tv&muted=true&autoplay=true$/.test(srcB)
     && JSON.stringify(z2.rapport.prechargees) === '["lirael","velmoria"]' && z2.cadres.length === 3
     && vLirael && vLirael.muet === true && vVelmoria && vVelmoria.muet === true && cadreL && cadreL.op === 0 && cadreV && cadreV.op === 0
     && JSON.stringify(z2.marques) === '{"lirael":["préchargée"],"velmoria":["préchargée"]}',
     JSON.stringify({ vBrenvik, vLirael, vVelmoria, cadres: z2.cadres, prechargees: z2.rapport.prechargees, marques: z2.marques, srcB }));
  await p.frames().find((f) => f.name() === 'tse-zapping' && /channel=lirael/.test(f.url())).evaluate(() => { document.querySelector('video').muted = false; });
  const vRetu = await attendreVideo(p, 'lirael', (v) => v.muet === true, 4000);
  ok('…le préchargé que Twitch rendrait au son se retait', vRetu && vRetu.muet === true, JSON.stringify(vRetu));
  /* e) ↓ : la préchargée devient le courant, le même cadre — rien ne se
     recharge —, au son. L'ANCIEN COURANT EST GARDÉ (4.33.0.1) : il est la
     précédente du nouveau ; une fois le fondu passé, il reste, muet,
     invisible, préchargé — le même cadre, encore. Celle qui n'est plus
     voisine part ; la nouvelle suivante se précharge. Les touches ne
     passent pas à Twitch. Mutants — le préchargé jeté et rechargé ;
     l'ancien jeté ; l'ancienne voisine laissée. */
  await p.evaluate(() => {
    document.querySelector('#tse-zap iframe[data-tse-login="lirael"]').dataset.marque = 'pre';
    document.querySelector('#tse-zap iframe[data-tse-login="brenvik"]').dataset.marque = 'ancien';
  });
  await p.keyboard.press('ArrowDown');
  await attendre(p, () => window.tse.zapping.rapport().courant === 'lirael', 2000);
  const vLirael2 = await attendreVideo(p, 'lirael', (v) => v.muet === false);
  await attendre(p, () => JSON.stringify([...(window.tse.zapping.rapport().prechargees || [])].sort()) === '["brenvik","nyxaria"]', 4000);
  const vBrenvik2 = await attendreVideo(p, 'brenvik', (v) => v.muet === true);
  const z3 = await lireZap(p);
  const marques = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tse-zap iframe')].map((f) => [f.dataset.tseLogin, f.dataset.marque ?? null])));
  const touches = await p.evaluate(() => window.__touchesPage);
  ok('e) ↓ : la préchargée devient le courant — le même cadre —, au son ; l\'ancien courant reste, muet et invisible, préchargé — le même cadre — ; la nouvelle suivante se précharge ; « 2 / 7 » ; rien ne passe à Twitch',
     z3.rang === '2 / 7' && z3.courante === 'lirael' && z3.nom === 'Lirael' && marques.lirael === 'pre' && vLirael2 && vLirael2.muet === false
     && marques.brenvik === 'ancien' && vBrenvik2 && vBrenvik2.muet === true && z3.cadres.find((c) => c.login === 'brenvik')?.op === 0
     && !z3.cadres.some((c) => c.login === 'velmoria') && z3.cadres.length === 3
     && z3.rapport.prechargesServies === 1 && z3.rapport.recycles === 1 && touches === 0,
     JSON.stringify({ rang: z3.rang, courante: z3.courante, marques, vLirael2, vBrenvik2, cadres: z3.cadres, rapport: z3.rapport, touches }));
  /* f) ↑, À REBOURS : l'ancien courant revient — le même cadre, sans rien
     recharger, servi comme un préchargé. Le préchargement suit le sens :
     celle d'avant se charge. Mutants — le préchargement toujours vers
     l'avant ; l'ancien jeté. */
  await p.keyboard.press('ArrowUp');
  await attendre(p, () => window.tse.zapping.rapport().courant === 'brenvik', 2000);
  await attendre(p, () => JSON.stringify([...(window.tse.zapping.rapport().prechargees || [])].sort()) === '["lirael","velmoria"]', 4000);
  const z4 = await lireZap(p);
  const marquesF = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tse-zap iframe')].map((f) => [f.dataset.tseLogin, f.dataset.marque ?? null])));
  ok('f) ↑ : l\'ancien courant revient, le même cadre, sans rien recharger ; celle d\'avant se précharge, la suivante reste',
     z4.courante === 'brenvik' && z4.rang === '1 / 7' && marquesF.brenvik === 'ancien' && marquesF.lirael === 'pre'
     && z4.rapport.prechargesServies === 2 && z4.rapport.recycles === 2 && z4.cadres.length === 3,
     JSON.stringify({ courante: z4.courante, marquesF, rapport: z4.rapport }));
  /* g) AU BOUT, ON REVIENT : ↑ depuis la première mène à la dernière —
     préchargée, elle aussi. UNE CHAÎNE QU'ON N'ATTENDAIT PAS — un clic dans
     la colonne, loin des voisines — se charge SOUS l'image d'avant, qui
     reste jusqu'à ce qu'elle joue : à aucune image l'écran n'est sans
     lecteur visible. Mutants — l'ancien retiré sur-le-champ ; retiré dès le
     changement. */
  await p.keyboard.press('ArrowUp');
  await attendre(p, () => window.tse.zapping.rapport().courant === 'velmoria', 2000);
  const z5 = await lireZap(p);
  await p.evaluate(() => {
    window.__noir = 0; window.__images = 0;
    const t0 = performance.now();
    const regarder = () => {
      const op = Math.max(0, ...[...document.querySelectorAll('#tse-zap iframe')].map((f) => Number(getComputedStyle(f).opacity)));
      window.__images++;
      if (op < 0.95) window.__noir++;
      if (performance.now() - t0 < 2500) requestAnimationFrame(regarder);
    };
    requestAnimationFrame(regarder);
  });
  await p.click('#tse-zap .tse-zap__chaine[data-tse-login="nyxaria"]');
  await wait(p, 2600);
  const noir = await p.evaluate(() => ({ noir: window.__noir, images: window.__images }));
  const z6 = await lireZap(p);
  /* …ET LE PRÉCHARGEMENT SUIT LE SENS : on est remonté, celle d'avant —
     Lirael — se charge d'abord, celle d'après — Quorvin — ensuite. Mutant —
     toujours la suivante d'abord. */
  ok('g) ↑ depuis la première : la dernière (« 7 / 7 »), préchargée ; un clic loin dans la colonne : sa chaîne, chargée sous l\'image qui reste — aucune image sans lecteur visible ; en remontant, celle d\'avant se précharge d\'abord',
     z5.rang === '7 / 7' && z5.courante === 'velmoria' && z5.rapport.prechargesServies === 3 && z6.rang === '3 / 7' && z6.courante === 'nyxaria'
     && noir.images > 20 && noir.noir === 0 && JSON.stringify(z6.rapport.prechargees) === '["lirael","quorvin"]',
     JSON.stringify({ z5: z5.rang, servies: z5.rapport.prechargesServies, z6: z6.rang, noir, prechargees: z6.rapport.prechargees }));
  /* h) LA CHAÎNE, EN BAS : son nom et la pastille de son subathon — celle
     de la barre —, son titre, « Live », sa catégorie, ses spectateurs, sa
     durée, « subathon, jour 9 » ; « Son de … ». Mutant — sans pastille. */
  await p.click('#tse-zap .tse-zap__chaine[data-tse-login="velmoria"]');
  await attendre(p, () => window.tse.zapping.rapport().courant === 'velmoria', 2000);
  await wait(p, 300);
  const z7 = await lireZap(p);
  ok('h) en bas : le nom, la pastille « J9 », le titre, « Live », « Discussions · 3 k spectateurs · en direct depuis 1h38 · subathon, jour 9 », « Son de Velmoria »',
     z7.nom === 'Velmoria' && z7.jour === 'J9' && z7.titreDirect === SUIVIES_ZAP.velmoria.titre && z7.direct === 'Live'
     && /^Discussions · 3 k spectateurs · en direct depuis 1h(38|39|40) · subathon, jour 9$/.test(nz(z7.meta)) && z7.son === 'Son de Velmoria',
     JSON.stringify({ nom: z7.nom, jour: z7.jour, titre: z7.titreDirect, direct: z7.direct, meta: z7.meta, son: z7.son }));
  /* i) LE SON SE COUPE ET REVIENT, par « Son de … ». Mutant — le bouton qui
     ne fait que changer son texte. */
  const vAvant = await attendreVideo(p, 'velmoria', (v) => v.muet === false);
  /* Les relevés du pont, retenus le temps de la mesure : c'est l'ordre du
     bouton qui coupe, pas la tenue du son au relevé suivant. */
  await p.evaluate(() => { window.__retenir = true; });
  await p.click('#tse-zap .tse-zap__son');
  const vMuet = await attendreVideo(p, 'velmoria', (v) => v.muet === true, 3000);
  const z8 = await lireZap(p);
  await p.click('#tse-zap .tse-zap__son');
  const vSon = await attendreVideo(p, 'velmoria', (v) => v.muet === false, 3000);
  await p.evaluate(() => { window.__retenir = false; });
  ok('i) « Son de Velmoria » coupe le son — « Son coupé », pressé — puis le rend',
     vAvant && vAvant.muet === false && vMuet && vMuet.muet === true && z8.son === 'Son coupé' && z8.sonPresse === 'true' && vSon && vSon.muet === false,
     JSON.stringify({ vAvant, vMuet, son: z8.son, presse: z8.sonPresse, vSon }));
  /* j) LA SALLE : S ajoute la chaîne — « dans la salle » —, et son libellé
     devient « retirer de la salle » ; O ne paraît qu'à deux, et seul, ne
     l'ouvre pas ; la salle tient six streams, la septième est refusée, et
     on le dit. Mutants — O à une chaîne ; la borne ignorée. */
  await p.keyboard.press('s');
  const z9 = await lireZap(p);
  await p.keyboard.press('o');
  const z9b = await lireZap(p);
  ok('j) S : « dans la salle », « retirer de la salle » ; O absent, et sans effet, à une seule chaîne',
     JSON.stringify(z9.marques.velmoria) === '["dans la salle"]' && z9.aide.includes('Sretirer de la salle') && !z9.aide.some((t) => /^O/.test(t))
     && z9b.avis === 'Il faut au moins deux chaînes pour ouvrir la salle.' && z9b.rapport.ouvert,
     JSON.stringify({ marques: z9.marques, aide: z9.aide, avis: z9b.avis }));
  for (let i = 0; i < 6; i++) { await p.keyboard.press('ArrowDown'); await p.keyboard.press('s'); }
  const z10 = await lireZap(p);
  ok('…six au plus : la septième refusée, et dit ; O paraît, avec le compte',
     z10.rapport.selection.length === 6 && !z10.rapport.selection.includes(z10.rapport.courant) && z10.avis === 'La salle tient 6 streams au plus.'
     && z10.aide.includes('Oouvrir la salle (6)'), JSON.stringify({ sel: z10.rapport.selection, avis: z10.avis, aide: z10.aide }));
  /* k) O OUVRE LA SALLE avec la sélection — sur « Parcourir », la page de la
     salle, sur place —, et le zapping se ferme. Rouvert, le zapping ferme la
     salle — deux écrans de lecteurs se disputeraient le son — et reprend
     ses streams dans la sélection. Mutants — la salle laissée ouverte ; la
     sélection oubliée. */
  const selection = z10.rapport.selection;
  await p.keyboard.press('o');
  await attendre(p, () => !document.getElementById('tse-zap') && !!window.tse.salle.rapport().ouverte, 4000);
  const salleOuverte = await p.evaluate(() => ({ zap: !!document.getElementById('tse-zap'), n: window.tse.salle.rapport().membres,
    chaines: [...new Set([...document.querySelectorAll('#tse-salle [data-tse-salle-chaine]')].map((x) => x.dataset.tseSalleChaine))].sort(),
    pleinEcran: document.fullscreenElement !== null }));
  /* « Si on ouvre la salle, on passe en fenêtré normal » (4.33.0.1). Mutant
     — la fenêtre pas rendue. */
  ok('k) O : la salle s\'ouvre avec les six, sur place, en fenêtré normal ; le zapping se ferme',
     !salleOuverte.zap && salleOuverte.n === 6 && JSON.stringify(salleOuverte.chaines) === JSON.stringify([...selection].sort())
     && !salleOuverte.pleinEcran, JSON.stringify({ salleOuverte, selection }));
  await p.click('.tse-zap-bouton', { force: true });
  await attendre(p, () => window.tse.zapping.rapport().ouvert, 3000);
  const z11 = await lireZap(p);
  const salleApres = await p.evaluate(() => window.tse.salle.rapport().ouverte);
  ok('…rouvert, le zapping ferme la salle et reprend ses streams dans la sélection',
     !salleApres && JSON.stringify(z11.rapport.selection) === JSON.stringify(selection) && z11.rapport.sallesFermees === 1,
     JSON.stringify({ salleApres, sel: z11.rapport.selection, fermees: z11.rapport.sallesFermees }));
  /* l) TAB TOURNE DANS L'ÉCRAN ; ÉCHAP le ferme : plus de lecteur, la vidéo
     de la page reprend, le focus revient au bouton. Mutants — Tab qui sort ;
     la vidéo laissée en pause. */
  /* De bouton en bouton : au bout, Tab revient au premier, sans jamais
     tomber hors de l'écran ni sur son fond. */
  const poses = [];
  for (let i = 0; i < 24; i++) {
    await p.keyboard.press('Tab');
    poses.push(await p.evaluate(() => { const a = document.activeElement; const z = document.getElementById('tse-zap');
      return z && z.contains(a) && a.localName === 'button' ? [...z.querySelectorAll('button')].indexOf(a) : -1; }));
  }
  const tours = poses.filter((x, i) => i > 0 && x < poses[i - 1]).length;
  ok('l) Tab tourne dans l\'écran, de bouton en bouton, et revient au premier', poses.every((x) => x >= 0) && tours >= 1, JSON.stringify(poses));
  /* …ET LA MOLETTE ne fait pas défiler la page dessous. Mutant — la molette laissée. */
  const avantMolette = await p.evaluate(() => { document.documentElement.style.minHeight = '3000px'; window.scrollTo(0, 0); return window.scrollY; });
  await p.mouse.move(400, 450);
  await p.mouse.wheel(0, 900);
  await wait(p, 400);
  const apresMolette = await p.evaluate(() => window.scrollY);
  ok('…et la molette ne fait pas défiler la page sous l\'écran', avantMolette === 0 && apresMolette === 0, JSON.stringify({ avantMolette, apresMolette }));
  await p.close();

  const q = await ouvrirZap();
  await attendre(q, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  await q.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 16; c.height = 9;
    const v = document.createElement('video'); v.id = 'video-page'; v.muted = true; v.srcObject = c.captureStream(10);
    document.body.appendChild(v); v.play().catch(() => { /* interrompue par la pause du zapping : c'est voulu */ });
  });
  await attendre(q, () => !document.getElementById('video-page').paused, 3000);
  await cliquerZap(q);
  await attendre(q, () => window.tse.zapping.rapport().courant !== null, 4000);
  const pause = await q.evaluate(() => document.getElementById('video-page').paused);
  await q.keyboard.press('Escape');
  await wait(q, 300);
  const ferme = await q.evaluate(() => ({ zap: !!document.getElementById('tse-zap'), cadres: document.querySelectorAll('iframe[name="tse-zapping"]').length,
                                         video: !document.getElementById('video-page').paused, focus: document.activeElement?.className ?? null,
                                         fermetures: window.tse.zapping.rapport().fermetures, pleinEcran: document.fullscreenElement !== null }));
  ok('…Échap le ferme : plus de lecteur, la vidéo de la page reprend, le focus revient au bouton, en fenêtré normal',
     pause && !ferme.zap && ferme.cadres === 0 && ferme.video && ferme.focus === 'tse-zap-bouton'
     // Firefox garde Échap pour lui en plein écran : il en sort, et le zapping se ferme avec (cf. t).
     && ferme.fermetures[MOTEUR === 'firefox' ? 'plein-ecran' : 'echap'] === 1
     && !ferme.pleinEcran, JSON.stringify({ pause, ferme }));
  /* m) LA COURANTE QUI S'ARRÊTE reste à sa place, « hors ligne » : on ne
     vous déplace pas. Mutant — elle sort de la liste. */
  await cliquerZap(q);
  await attendre(q, () => window.tse.zapping.rapport().courant === 'nyxaria', 4000);
  await q.evaluate(() => { window.__fx.nyxaria = null; });
  await attendre(q, () => document.querySelector('#tse-zap .tse-zap__direct')?.textContent === 'Hors ligne', 8000);
  const z12 = await lireZap(q);
  ok('m) la courante qui s\'arrête reste à sa place, « Hors ligne », la liste entière',
     z12.direct === 'Hors ligne' && z12.courante === 'nyxaria' && z12.liste.length === 7 && z12.rang === '1 / 7' && z12.meta === '',
     JSON.stringify({ direct: z12.direct, courante: z12.courante, n: z12.liste.length, rang: z12.rang, meta: z12.meta }));
  /* n) ENTRÉE OUVRE LA CHAÎNE — et, depuis sa page, le zapping repart d'elle. */
  await q.keyboard.press('ArrowDown');
  await attendre(q, () => window.tse.zapping.rapport().courant === 'brenvik', 3000);
  await Promise.all([q.waitForURL('**/brenvik', { timeout: 6000 }).catch(() => {}), q.keyboard.press('Enter')]);
  const url = new URL(q.url()).pathname;
  await q.close();
  const r = await ouvrirZap({ chemin: '/velmoria' });
  await attendre(r, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  await attendre(r, () => document.querySelectorAll('.side-nav-card[data-tse-login]').length === 7, 6000);
  await wait(r, 1500);
  await cliquerZap(r);
  await attendre(r, () => window.tse.zapping.rapport().courant !== null, 4000);
  const z13 = await lireZap(r);
  ok('n) Entrée ouvre la chaîne courante ; depuis la page d\'une chaîne, le zapping repart d\'elle',
     url === '/brenvik' && z13.courante === 'velmoria' && z13.rang === '3 / 7', JSON.stringify({ url, courante: z13.courante, rang: z13.rang }));
  /* o) LE RÉGLAGE COUPÉ : l'écran ouvert se ferme, le bouton part, et rien
     ne s'ouvre ; rallumé, il revient. */
  await r.evaluate(() => window.tse.options.poser('zapping', false));
  await wait(r, 200);
  const coupe = await r.evaluate(() => ({ zap: !!document.getElementById('tse-zap'), bouton: !!document.querySelector('.tse-zap-bouton'),
                                         ouvrir: window.tse.zapping.ouvrir(), voie: window.tse.zapping.rapport().voie }));
  await r.evaluate(() => window.tse.options.poser('zapping', true));
  await wait(r, 200);
  const rallume = await r.evaluate(() => !!document.querySelector('[data-a-target="top-nav-container"] .tse-zap-bouton'));
  ok('o) « Zapping » coupé : l\'écran se ferme, le bouton part, rien ne s\'ouvre ; rallumé, le bouton revient',
     !coupe.zap && !coupe.bouton && /coupé/.test(coupe.ouvrir.erreur || '') && coupe.voie === 'coupe' && rallume, JSON.stringify({ coupe, rallume }));
  await r.close();
  /* p) DEUX AUTRES BARRES : une rangée qui ne serait pas en ligne — le
     bouton se pose alors dans la ligne du champ, juste après la loupe ; la
     recherche repliée d'une fenêtre étroite — à droite de sa loupe. Mutant
     — sans mesure, posé au bout de la rangée quoi qu'il arrive. */
  const sBloc = await ouvrirZap({ nav: 'bloc' });
  await attendre(sBloc, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  const bBloc = await sBloc.evaluate(() => {
    const b = document.querySelector('.tse-zap-bouton'), l = document.querySelector('.tw-combo-input__button-icon');
    const rb = b.getBoundingClientRect(), rl = l.getBoundingClientRect();
    return { dy: Math.round((rb.top + rb.bottom) / 2 - (rl.top + rl.bottom) / 2), dx: Math.round(rb.left - rl.right),
             apres: b.closest('.tse-zap-porteur').previousElementSibling?.classList.contains('iuktUJ') ?? false, voie: window.tse.zapping.rapport().voie };
  });
  await sBloc.close();
  const sRep = await ouvrirZap({ nav: 'repliee' });
  await attendre(sRep, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  const bRep = await sRep.evaluate(() => {
    const b = document.querySelector('.tse-zap-bouton'), l = document.querySelector('.jCxYDG button');
    const rb = b.getBoundingClientRect(), rl = l.getBoundingClientRect();
    return { dy: Math.round((rb.top + rb.bottom) / 2 - (rl.top + rl.bottom) / 2), dx: Math.round(rb.left - rl.right), voie: window.tse.zapping.rapport().voie };
  });
  await sRep.close();
  ok('p) une rangée qui n\'est pas en ligne : dans la ligne du champ, juste après la loupe ; la recherche repliée : à droite de sa loupe',
     bBloc.apres && bBloc.dy === 0 && bBloc.dx === 8 && bBloc.voie === 'champ' && bRep.dy === 0 && bRep.dx === 8 && bRep.voie === 'rangee',
     JSON.stringify({ bBloc, bRep }));
  /* q) AUCUNE CHAÎNE SUIVIE EN DIRECT : l'écran le dit, sans lecteur ni
     touche qui ne servirait à rien. */
  const v = await ouvrirZap({ suivies: {} });
  await attendre(v, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  await wait(v, 800);
  await cliquerZap(v);
  await attendre(v, () => !!document.getElementById('tse-zap'), 3000);
  const z14 = await lireZap(v);
  ok('q) aucune chaîne en direct : « Aucune de vos chaînes suivies n\'est en direct. », « 0 / 0 », ni lecteur, ni Entrée, ni S',
     z14.vide === 'Aucune de vos chaînes suivies n\'est en direct.' && z14.rang === '0 / 0' && z14.cadres.length === 0
     && JSON.stringify(z14.aide) === JSON.stringify(['↑', '↓', 'Échapquitter']) && z14.rapport.vides === 1,
     JSON.stringify({ vide: z14.vide, rang: z14.rang, aide: z14.aide }));
  await v.close();
  /* t) LE PLEIN ÉCRAN, SES AUTRES SORTIES (4.33.0.1). Ouvert sans geste —
     par l'API —, le navigateur le refuse : l'écran reste dans la fenêtre,
     et tout marche. Sorti du plein écran sans nous — Échap au navigateur,
     qui ne laisse pas la touche à la page, ou son bandeau —, le zapping se
     ferme : une seule touche pour quitter, pas deux. Mutants — le refus qui
     casse l'ouverture ; la sortie du plein écran ignorée. */
  const w = await ouvrirZap({ suivies: SUIVIES_ZAP_DOUZE });
  await attendre(w, () => !!document.querySelector('.tse-zap-bouton'), 6000);
  await attendre(w, () => document.querySelectorAll('.side-nav-card[data-tse-login]').length === 12, 8000);
  await wait(w, 1200);
  /* SANS GESTE : chaque appel du banc dans la page vaut un geste pour
     Chromium, et un geste dure cinq secondes. On attend, dans la page,
     qu'il soit passé — puis on ouvre. */
  const parApi = await w.evaluate(async () => {
    while (navigator.userActivation.isActive) await new Promise((ok) => setTimeout(ok, 100));
    const r = window.tse.zapping.ouvrir();
    await new Promise((ok) => setTimeout(ok, 600));
    const x = window.tse.zapping.rapport();
    return { r, pleinEcran: document.fullscreenElement !== null, courant: x.courant, refus: x.pleinEcranRefus, par: x.ouvertPar };
  });
  /* LA HAUTEUR VISÉE SUIT LA FENÊTRE (l'audit : elle n'était dite qu'une
     fois, au premier relevé) — en fenêtré, où la fenêtre peut changer.
     Mutant — la taille ignorée. */
  await attendre(w, () => (window.tse.zapping.rapport().prechargees || []).length === 2, 4000);
  await wait(w, 1500);
  await w.setViewportSize({ width: 1500, height: 820 });
  await wait(w, 900);
  const hauteurs = await Promise.all(w.frames().filter((f) => f.name() === 'tse-zapping')
    .map((f) => f.evaluate(() => (window.__ordres || []).filter((o) => o.ordre === 'qualite').map((o) => o.hauteur).at(-1) ?? null).catch(() => null)));
  const vise = await w.evaluate(() => Math.round(window.innerHeight * (window.devicePixelRatio || 1)));
  ok('…et en fenêtré, chaque lecteur reçoit la hauteur que vise la fenêtre, quand elle change',
     hauteurs.length === 3 && hauteurs.every((h) => h === vise), JSON.stringify({ hauteurs, vise }));
  /* LES TOUCHES QUI FONT DÉFILER (l'audit) — en fenêtré, là où elles le
     peuvent : Espace, Page suivante, Fin faisaient descendre la page de
     Twitch sous l'écran, de 787, 1 574 puis 2 100 pixels (mesuré) ; en plein
     écran, rien ne défile de toute façon. Et une touche relâchée ne passe
     pas à Twitch. Mutants — les touches de défilement laissées ; le
     relâchement laissé. */
  const defile = await w.evaluate(() => {
    document.documentElement.style.minHeight = '3000px'; window.scrollTo(0, 0);
    window.__relachees = 0;
    window.addEventListener('keyup', () => { window.__relachees++; });
    document.getElementById('tse-zap').focus();
    return window.scrollY;
  });
  for (const k of [' ', 'PageDown', 'End', 'ArrowRight']) await w.keyboard.press(k);
  await wait(w, 400);
  const apresTouches = await w.evaluate(() => ({ y: window.scrollY, relachees: window.__relachees, ouvert: window.tse.zapping.rapport().ouvert,
                                                 pleinEcran: document.fullscreenElement !== null }));
  ok('…en fenêtré, ni l\'espace, ni Page suivante, ni Fin, ni → ne font défiler la page dessous ; aucune touche relâchée ne passe à Twitch',
     defile === 0 && apresTouches.y === 0 && apresTouches.relachees === 0 && apresTouches.ouvert && !apresTouches.pleinEcran,
     JSON.stringify({ defile, apresTouches }));
  await w.evaluate(() => { document.documentElement.style.minHeight = ''; });
  await w.evaluate(() => window.tse.zapping.fermer());
  await cliquerZap(w);
  await attendre(w, () => document.fullscreenElement !== null && window.tse.zapping.rapport().courant !== null, 4000);
  await w.evaluate(() => document.exitFullscreen());
  await attendre(w, () => !window.tse.zapping.rapport().ouvert, 3000);
  const sortie = await w.evaluate(() => ({ ouvert: window.tse.zapping.rapport().ouvert, fermetures: window.tse.zapping.rapport().fermetures,
                                           cadres: document.querySelectorAll('iframe[name="tse-zapping"]').length }));
  ok('t) ouvert sans geste : dans la fenêtre, et tout marche ; sorti du plein écran par le navigateur : le zapping se ferme',
     parApi.r.ouvert && !parApi.pleinEcran && parApi.courant && parApi.refus === 1 && parApi.par === 'console'
     && !sortie.ouvert && sortie.fermetures['plein-ecran'] === 1 && sortie.cadres === 0, JSON.stringify({ parApi, sortie }));
  /* u) L'INTERFACE AU REPOS (4.33.0.1) : « au bout de quelques secondes
     sans bouger la souris, fais disparaître l'UI ; elle réapparaît quand la
     souris rebouge ». Trois secondes après le dernier mouvement : tout ce
     qui se pose sur le direct s'efface — compteur, touches, colonne,
     chaîne, son, capot —, et le pointeur avec. Un « mousemove » sans
     déplacement — le navigateur en émet quand ce qui est sous le pointeur
     change — ne la ramène pas ; un vrai mouvement, si ; une touche aussi.
     Le pointeur posé sur la colonne la garde. Mutants — jamais au repos ; le
     faux mouvement qui réveille ; la touche qui ne réveille pas ; le survol
     ignoré ; le pointeur laissé. */
  await w.evaluate(() => window.addEventListener('mousemove', (e) => { if (e.isTrusted) window.__dernier = [e.screenX, e.screenY]; }, true));
  await cliquerZap(w);
  await attendre(w, () => window.tse.zapping.rapport().courant !== null, 4000);
  await w.mouse.move(700, 420);
  await w.mouse.move(705, 424);
  const reposAvant = await w.evaluate(() => window.tse.zapping.rapport().repos);
  const lireRepos = () => w.evaluate(() => {
    const z = document.getElementById('tse-zap');
    const op = (s) => Number(getComputedStyle(z.querySelector(s)).opacity);
    return { repos: z.classList.contains('tse-zap--repos'), curseur: getComputedStyle(z).cursor,
             ops: ['.tse-zap__compteur', '.tse-zap__aide', '.tse-zap__liste', '.tse-zap__infos', '.tse-zap__son', '.tse-zap__capot'].map(op) };
  });
  await wait(w, 1500);
  const u0 = await lireRepos();
  await wait(w, 2500);
  const u1 = await lireRepos();
  // Le navigateur rejoue un « mousemove » au même point quand ce qui est sous le pointeur change : on en rejoue un, aux dernières coordonnées.
  await w.evaluate(() => document.querySelector('#tse-zap .tse-zap__capot').dispatchEvent(
    new MouseEvent('mousemove', { bubbles: true, screenX: window.__dernier[0], screenY: window.__dernier[1] })));
  await wait(w, 300);
  const surPlace = await lireRepos();
  await w.mouse.move(760, 460);
  await wait(w, 400);
  const u2 = await lireRepos();
  await wait(w, 3600);
  const u3 = await lireRepos();
  await w.keyboard.press('ArrowDown');
  await wait(w, 400);
  const u4 = await lireRepos();
  const liste = await w.evaluate(() => { const r = document.querySelector('#tse-zap .tse-zap__liste').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 60 }; });
  await w.mouse.move(liste.x, liste.y);
  await wait(w, 4000);
  const u5 = await lireRepos();
  const rRepos = await w.evaluate(() => { const x = window.tse.zapping.rapport(); return { repos: x.repos, auRepos: x.auRepos }; });
  ok('u) trois secondes sans bouger la souris : l\'interface s\'efface, le pointeur avec ; un mouvement sur place ne la ramène pas, un vrai mouvement et une touche si ; posée sur la colonne, elle reste',
     !u0.repos && u0.ops.every((x) => x === 1) && u1.repos && u1.ops.every((x) => x === 0) && u1.curseur === 'none'
     && surPlace.repos && !u2.repos && u2.ops.every((x) => x > 0.95) && u3.repos && !u4.repos && !u5.repos
     && rRepos.repos - reposAvant === 2 && rRepos.auRepos === false, JSON.stringify({ u0, u1, surPlace, u2, u3, u4, u5, rRepos, reposAvant }));
  /* v) LA COLONNE REFAITE GARDE LE FOCUS, ET LA COURANTE EN VUE (4.33.0.1,
     l'audit : une chaîne qui s'arrête refait la colonne ; le focus tombait,
     et la colonne ne suivait plus la courante). Douze chaînes : la colonne
     défile. La courante, la première ; le focus, sur la deuxième ; la
     colonne menée tout en bas ; puis la dernière s'arrête — après la
     courante, dont le rang ne change donc pas. Mutants — le focus perdu ; la
     courante laissée hors de vue. */
  const ordreV = await w.evaluate(() => [...document.querySelectorAll('#tse-zap .tse-zap__chaine')].map((b) => b.dataset.tseLogin));
  const [premiere, deuxieme] = ordreV, partante = ordreV.at(-1);
  await w.click(`#tse-zap .tse-zap__chaine[data-tse-login="${premiere}"]`);
  await attendre(w, (l) => window.tse.zapping.rapport().courant === l, 3000, premiere);
  await w.focus(`#tse-zap .tse-zap__chaine[data-tse-login="${deuxieme}"]`);
  const defilait = await w.evaluate(() => { const L = document.querySelector('#tse-zap .tse-zap__liste'); L.scrollTop = L.scrollHeight; return L.scrollTop > 200; });
  await w.evaluate((l) => { window.__fx[l] = null; }, partante);
  await attendre(w, () => document.querySelectorAll('#tse-zap .tse-zap__chaine').length === 11, 8000);
  const apres = await w.evaluate((l) => {
    const L = document.querySelector('#tse-zap .tse-zap__liste'), b = L.querySelector(`.tse-zap__chaine[data-tse-login="${l}"]`);
    const rl = L.getBoundingClientRect(), rb = b.getBoundingClientRect();
    return { focus: document.activeElement?.dataset?.tseLogin ?? document.activeElement?.className ?? null, enVue: rb.top >= rl.top - 1 && rb.bottom <= rl.bottom + 1,
             rang: window.tse.zapping.rapport().rang };
  }, premiere);
  ok('v) une chaîne s\'arrête, la colonne est refaite : le focus reste sur la carte qui l\'avait, et la courante revient en vue',
     defilait && apres.focus === deuxieme && apres.enVue && apres.rang === 1, JSON.stringify({ defilait, premiere, deuxieme, partante, apres }));
  /* w) L'ONGLET CACHÉ : les préchargés se mettent en pause — deux vidéos de
     moins à décoder pour rien —, le courant garde le son qu'on écoute ;
     revenu, ils reprennent. Mutant — les préchargés laissés en lecture. */
  const cacher = (h) => w.evaluate((x) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => x });
    document.dispatchEvent(new Event('visibilitychange'));
  }, h);
  await attendre(w, () => (window.tse.zapping.rapport().prechargees || []).length === 2, 5000);
  const pre = await w.evaluate(() => window.tse.zapping.rapport().prechargees);
  const cour = await w.evaluate(() => window.tse.zapping.rapport().courant);
  await Promise.all(pre.map((l) => attendreVideo(w, l, (v) => v.lecture, 4000)));
  await cacher(true);
  const cachePre = await Promise.all(pre.map((l) => attendreVideo(w, l, (v) => !v.lecture, 3000)));
  const cacheCour = await videoZap(w, cour);
  await cacher(false);
  const revenuPre = await Promise.all(pre.map((l) => attendreVideo(w, l, (v) => v.lecture, 3000)));
  ok('w) l\'onglet caché : les préchargés en pause, le courant joue ; revenu, ils reprennent',
     pre.length === 2 && cachePre.every((v) => v && !v.lecture) && cacheCour && cacheCour.lecture && revenuPre.every((v) => v && v.lecture),
     JSON.stringify({ pre, cachePre, cacheCour, revenuPre }));
  await w.close();
  /* r) LES SOURCES : le nom des lecteurs, le même dans content.js et dans
     cadres.js, et cadres.js l'accepte pour son pont ; les vingt-deux textes
     du zapping dans les dix langues de la page. */
  const srcC = readFileSync(join(RACINE, 'content.js'), 'utf8'), srcF = readFileSync(join(RACINE, 'cadres.js'), 'utf8');
  const nomC = /const TSE_ZAP_FRAME_NAME = '([^']+)';/.exec(srcC)?.[1], nomF = /const TSE_ZAP_FRAME_NAME = '([^']+)';/.exec(srcF)?.[1];
  const cles = [...new Set(srcC.match(/\buiZap[A-Za-z]+(?=:)/g))];
  const parLangue = cles.map((k) => [k, (srcC.match(new RegExp(`^ {6}${k}: `, 'gm')) || []).length]).filter(([, n]) => n !== 10);
  ok('r) le nom des lecteurs, le même des deux côtés, et accepté par le pont ; les vingt-deux textes dans les dix langues',
     nomC === 'tse-zapping' && nomF === nomC && /window\.name !== TSE_SALLE_FRAME_NAME && window\.name !== TSE_ZAP_FRAME_NAME/.test(srcF)
     && cles.length === 22 && parLangue.length === 0, JSON.stringify({ nomC, nomF, n: cles.length, parLangue }));
  /* s) LE MODE D'EMPLOI a son chapitre, juste après celui de la salle, et
     y cite ce que l'écran affiche, tel que la page l'écrit dans la langue de
     chaque fiche — « préchargée », « Son de … » —, comme le chapitre de
     l'accueil cite ses rayons. Depuis la 4.33.0.16, le guide est livré dans
     guide/<locale>.json : ses chapitres s'y lisent dans leur ordre, hors des
     maquettes, celui de la salle désigné par ce qu'il cite (« Tout est
     calé »), celui du zapping par « préchargée ». Mutant — un libellé
     reformulé d'un seul côté. */
  const blocZ = srcC.match(/const STRINGS = Object\.freeze\(\{[\s\S]*?\n {2}\}\);/)[0];
  const STRZ = new Function(`${blocZ}; return STRINGS;`)();
  const proseZ = (n) => (typeof n === 'string' ? n
    : ((n[1] && n[1].class) || '').split(/\s+/).includes('d-cadre') ? '' : n.slice(2).map(proseZ).join(''));
  const citesZap = [], rangsZap = [];
  for (const loc of readdirSync(join(RACINE, '_locales'))) {
    const s = STRZ[loc.split('_')[0]];
    const g = JSON.parse(readFileSync(join(RACINE, 'guide', `${loc}.json`), 'utf8'));
    const chaps = g.contenu.filter((n) => Array.isArray(n) && n[0] === 'section'
      && ((n[1] && n[1].class) || '').split(/\s+/).includes('guide-chapitre')).map(proseZ);
    const salle = chaps.findIndex((x) => x.includes(s.uiCalToutCourt));
    const zap = chaps.findIndex((x) => x.includes(s.uiZapPrechargee));
    rangsZap.push(`${loc} ${salle + 1}→${zap + 1}`);
    if (salle < 0 || zap !== salle + 1) citesZap.push(`${loc} : salle au ${salle + 1}, zapping au ${zap + 1}`);
    for (const c of [s.uiZapPrechargee, s.uiSalleChatSon('…')]) if (!c || zap < 0 || !chaps[zap].includes(c)) citesZap.push(`${loc} « ${c} »`);
  }
  ok('s) le mode d\'emploi a son chapitre, après celui de la salle, et cite « préchargée » et « Son de … » tels que la page les écrit, dans les douze langues',
     rangsZap.length === 12 && citesZap.length === 0,
     JSON.stringify({ rangs: rangsZap, citesZap }));
});
