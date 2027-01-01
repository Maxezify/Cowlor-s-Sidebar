// Le faux accueil de Twitch : ses chaînes, son lecteur, et l'ouverture de la page.
import { freshTwitch } from './pages.mjs';

/* ═════════ LA PAGE D'ACCUEIL (4.26.0) ═══════════════════════════════════════
   Le faux accueil de page.html suit un échantillon du DOM réel (cf. son
   en-tête) : défileur, carrousel, colonne centrale, contenu principal, rayons
   de cartes. Les visites, les abonnements et les réglages sont écrits AVANT
   que l'extension ne démarre — par un script d'amorce —, les chaînes en
   direct juste après : ce qu'elle trouve en arrivant est ce qu'un utilisateur
   trouve en ouvrant Twitch.

   Les chaînes sont inventées. Les suivies portent `__fx` (la barre les
   interroge) ; le Top 15 vient de `__tagTop` (la voie du tag de Top
   Chaînes) ; les archives du direct en cours, de `__accueilArchives`. */
export const RAYONS_ACCUEIL = [['Chaînes live qui pourraient vous plaire', ['aeltris', 'brenvik', 'xray', 'quebec']],
                        ['Juste à côté', ['lima', 'mike', 'oscar']]];
export const SUIVIES_ACCUEIL = {
  nyxaria:  { id: '11', depuis: 185, v: 18234, jeu: 'Elden Ring',    titre: 'Boss final sans mourir' },
  korbek:   { id: '12', depuis: 42,  v: 2310,  jeu: 'Just Chatting', titre: 'On discute de tout' },
  velmoria: { id: '13', depuis: 320, v: 960,   jeu: 'Minecraft',     titre: 'Survie hardcore' },
};
/* « À la une » (4.32.0.3) : les cinq directs du carrousel du faux accueil,
   dans l'ordre de la page (left-2, left-1, center, right-1, right-2). Aucun
   n'est suivi ; ils sont en direct, comme sur le vrai carrousel. */
export const UNE_ACCUEIL = ['solvane', 'orvik', 'tessaly', 'marbek', 'ilyan'];
/* Le Top : dix-huit chaînes inventées, aucune suivie — leurs compteurs ne
   bougent donc que par le décor. Quinze places (4.33.0.13), et trois de plus
   pour celles qu'un scénario écarte (cf. 227). Leurs audiences (cf.
   plateauAccueil) : 40 000, puis 3 000 de moins à chaque rang jusqu'à la
   treizième, 4 000 ; puis 1 300, et 100 de moins à chaque rang, jusqu'à 900.
   Les douze premières sont celles du Top 10 d'avant, aux mêmes audiences. */
export const TOP_ACCUEIL = ['zephyr', 'aldric', 'mirelle', 'tavor', 'solenne', 'brune',
                     'ildor', 'quill', 'ombre', 'faelan', 'gaspard', 'hestia',
                     'iliane', 'jorvik', 'kaelis', 'lysandre', 'morwen', 'nolwenn'];
/* LE LECTEUR DU HÉROS (4.26.0.2), servi à la vraie origine player.twitch.tv
   comme celui de l'aperçu (cf. 30) : l'anti-pub et le pont chargés dans
   l'ordre du manifeste, et une vraie vidéo — un canvas capturé — rouge à
   gauche, bleue à droite, dessinée après un temps : la première image n'est
   annoncée qu'alors. `porte` : l'interstitielle de classification, qui ne se
   lève pas, et pas de vidéo. L'INSTANCE DU LECTEUR DE TWITCH (4.32.0.1), là
   où le pont la cherche (cf. 175) : l'échelle de qualités d'une chaîne, en
   automatique tant que personne ne pose de qualité. */
export const lecteurAccueil = ({ porte = false, faussee = false } = {}) => `<!doctype html><html><body>
    <div id="root"></div>
    <script>
      window.__clics = 0;
      (() => {
        const echelle = [160, 360, 480, 720, 1080].map((h) => ({ name: h + (h >= 720 ? 'p60' : 'p30'), height: h,
          width: Math.round(h * 16 / 9), framerate: h >= 720 ? 60 : 30 }));
        let courante = echelle[1], auto = true;
        window.__lecteur = { poses: [], getQualities: () => echelle, getQuality: () => courante,
          setQuality: (q) => { courante = q; auto = false; window.__lecteur.poses.push(q.name); },
          isAutoQualityMode: () => auto, setAutoQualityMode: (b) => { auto = !!b; } };
        document.getElementById('root').__reactContainer$faux = { stateNode: null, sibling: null,
          child: { stateNode: { setPlayerActive() {}, props: { mediaPlayerInstance: window.__lecteur } }, child: null, sibling: null } };
      })();
    </script>
    ${porte ? `<div data-a-target="content-classification-gate-overlay">
      <button data-a-target="content-classification-gate-overlay-start-watching-button"
              onclick="window.__clics++" style="width:200px;height:40px">Commencer</button></div>` : ''}
    ${faussee ? `<script>
      /* La lecture d'une toile falsifiée (4.33.0.5), comme la rend la
         protection de Firefox contre le pistage par empreinte : des valeurs
         sans rapport avec ce qui est peint, alpha compris. */
      const lire = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...a) {
        const im = lire.apply(this, a);
        for (let i = 0; i < im.data.length; i++) im.data[i] = (i * 97 + 31) % 256;
        return im;
      };
    </script>` : ''}
    <script src="/adblock.test.js"></script>
    <script src="/cadres.test.js"></script>
    <script>
      ${porte ? '' : `
      const c = document.createElement('canvas');
      c.width = 32; c.height = 18;
      const ctx = c.getContext('2d');
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true;
      v.srcObject = c.captureStream(25);
      document.body.appendChild(v);
      v.play().catch(() => {});
      setTimeout(() => setInterval(() => {
        ctx.fillStyle = '#d23c3c'; ctx.fillRect(0, 0, 16, 18);
        ctx.fillStyle = '#3c5ad2'; ctx.fillRect(16, 0, 16, 18);
      }, 40), 400);`}
    </script>
  </body></html>`;
export async function ouvrirAccueil({ decor = {}, options = null, visites = null, abos = null, chemin = '/', reveil = 0,
                               lecteur = '<!doctype html><html><body>x</body></html>' } = {}) {
  const cfg = { decor: decor === false ? null : { rayons: RAYONS_ACCUEIL, ...decor }, options, visites, abos, reveil };
  /* L'AMORCE NE REMPLIT LE STOCKAGE QUE DANS LA PAGE (4.33.0.5).
     addInitScript tourne dans chaque cadre, et un cadre about:blank a
     l'origine de la page : le lecteur du héros, ôté, y est renvoyé. L'amorce
     y réécrivait les réglages de départ — au 218, « Depuis le début », coupé
     par le test, se rallumait, une fois sur trois au banc complet. */
  const init = `(() => { const c = ${JSON.stringify(cfg)}; const n = Date.now();
    if (window === window.top) try {
      localStorage.setItem('tse:roue', 'vu'); localStorage.setItem('tse:indice', 'vu');
      if (c.options) localStorage.setItem('tse:options', JSON.stringify(c.options));
      if (c.visites) localStorage.setItem('tse:visits', JSON.stringify(Object.fromEntries(
        Object.entries(c.visites).map(([l, h]) => [l, h.map((x) => n - x * 3600e3)]))));
      if (c.abos) localStorage.setItem('tse:subs', JSON.stringify(Object.fromEntries((Array.isArray(c.abos)
        ? c.abos.map((l) => [l, 0]) : Object.entries(c.abos)).map(([l, m]) => [l, m ? [1, n, m] : [1, n]]))));
    } catch { /* stockage refusé */ }
    // « reveil » : le battement de l'extension — un dixième de seconde au banc — à ce rythme-là, en ms.
    if (c.reveil) { const poser = window.setInterval; window.setInterval = (f, ms, ...a) => poser(f, ms === 100 ? c.reveil : ms, ...a); }
    window.__accueil = c.decor; })();`;
  const page = await freshTwitch(lecteur, [], chemin, init);
  await page.setViewportSize({ width: 1600, height: 1000 });
  return page;
}
export const plateauAccueil = (page, { suivies = SUIVIES_ACCUEIL, top = TOP_ACCUEIL, archives = {}, une = UNE_ACCUEIL } = {}) =>
  page.evaluate(([s, t, a, u]) => {
    const h = (m) => new Date(Date.now() - m * 60_000).toISOString();
    window.__fx = Object.fromEntries(Object.entries(s).map(([l, x]) =>
      [l, { id: x.id, createdAt: h(x.depuis), viewers: x.v, game: x.jeu, tags: ['Français'], title: x.titre }]));
    for (const [l, x] of Object.entries(s)) window.__addCard(l, x.jeu, String(x.v));
    window.__cats = [{ name: 'Just Chatting', viewers: 400000 }, { name: 'VALORANT', viewers: 250000 }];
    window.__tagTop = { 'Français': t.map((l, i) => ({ login: l, nom: l.charAt(0).toUpperCase() + l.slice(1),
                                                       viewers: Math.max(40000 - i * 3000, 2600 - i * 100), createdAt: h(30 + i * 7),
                                                       game: i % 2 ? 'Just Chatting' : 'VALORANT', tags: ['Français'] })) };
    // Les chaînes des rayons de Twitch sont en direct, comme sur le vrai accueil : l'aperçu a de quoi s'ouvrir.
    for (const [i, l] of ['aeltris', 'brenvik', 'xray', 'quebec'].entries()) {
      window.__fx[l] = { id: String(60 + i), createdAt: h(50 + i * 9), viewers: 3000 - i * 400, game: 'VALORANT', tags: ['Français'], title: 'Direct ' + l };
    }
    // Les directs du carrousel, en direct eux aussi (cf. UNE_ACCUEIL) ; le centre a sa couleur, pas les autres.
    for (const [i, l] of u.entries()) {
      window.__fx[l] = { id: String(70 + i), createdAt: h(25 + i * 11), viewers: 9000 - i * 700, game: 'Just Chatting',
                         tags: ['Français'], title: 'À la une ' + l, couleur: i === 2 ? '00C8AF' : null };
    }
    window.__accueilArchives = a;
  }, [suivies, top, archives, une]);
/* UN DÉCOR EN DEUX TEMPS, LU EN UN SEUL (4.33.0.30). plateauAccueil pose les
   cartes ; les plannings, les archives ou le co-stream d'un scénario viennent
   ensuite, puisqu'ils se règlent sur lui. Sur une machine lente, l'extension
   demandait l'agenda entre les deux : elle apprenait que nyxaria n'avait pas
   de planning, le retenait, et sa carte ne venait jamais. Les réponses
   attendent donc la fin du décor — sans pari sur le temps qu'il prend. */
export const decorEntier = async (page, poser) => {
  await page.evaluate(() => { window.__retenues = /^TseAgenda|^TseGuestStar$/; });
  const r = await poser();
  await page.evaluate(() => { window.__retenues = null; });
  return r;
};
export const rapportAccueil = (page) => page.evaluate(() => window.tse.accueil.rapport());
export const opsAccueil = (page, motif) => page.evaluate((m) => window.__calls.filter((c) => c.names.some((n) => new RegExp(m).test(n))).length, motif);
