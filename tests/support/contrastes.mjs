// La lisibilité : chaque texte peint, mesuré contre ce qui est vraiment derrière lui.


/* ── CHAQUE TEXTE AU SEUIL AA, MESURÉ SUR CE QUI EST PEINT (4.33.0.14) ──
   Une fonction de PAGE, passée telle quelle à page.evaluate : elle parcourt
   tous les éléments de `selecteur` qui portent du texte à eux, et rend ceux
   qui passent sous le seuil — 4,5:1, ou 3:1 pour un grand texte (24 px, ou
   18,66 px en gras).

   LE FOND SE REMONTE, COUCHE PAR COUCHE, jusqu'à la première opaque : un
   badge translucide ne se juge pas contre sa propre déclaration. UN DÉGRADÉ
   EST UNE COUCHE À PLUSIEURS COULEURS : chacun de ses arrêts est un fond
   possible, et le texte doit tenir sur le pire. La sonde d'avant prenait le
   fond SOUS le dégradé — l'onglet actif, blanc sur violet, s'y mesurait
   blanc sur blanc.

   UN TEXTE EN CONTOUR (remplissage transparent) se mesure par son trait.
   Ce qu'on ne mesure pas, et pourquoi — la liste est rendue, pour qu'une
   exclusion ne cache jamais rien en silence :
     - un contrôle désactivé : WCAG 1.4.3 l'exempte ;
     - un texte d'un pixel, découpé : il est lu, pas vu ;
     - un emoji en couleur : sa teinte vient de la police, pas de `color` ;
     - `exclus` : des sélecteurs nommés par l'appelant, chacun avec sa
       raison (un texte posé sur une vidéo, par exemple). */
export const mesurerContrastes = ({ selecteur, exclus = [] }) => {
  const rgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const sur = (h, b) => [0, 1, 2].map((i) => h[i] * h[3] + b[i] * (1 - h[3])).concat(1);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // Les fonds possibles sous `el` : une liste de couleurs opaques.
  const fonds = (el) => {
    const couches = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const img = cs.backgroundImage;
      if (img && img !== 'none') {
        if (/url\(/.test(img)) return null;   // une image : rien à calculer
        const arrets = (img.match(/rgba?\([^)]*\)/g) || []).map(rgb).filter(Boolean);
        if (arrets.length) couches.push(arrets);
      }
      const c = rgb(cs.backgroundColor);
      if (c && c[3] > 0) { couches.push([c]); if (c[3] >= 1) break; }
    }
    const racine = rgb(getComputedStyle(document.documentElement).backgroundColor);
    let base = [racine && racine[3] >= 1 ? racine : [255, 255, 255, 1]];
    for (let i = couches.length - 1; i >= 0; i--) {
      const suivants = [];
      for (const b of base) for (const c of couches[i]) suivants.push(sur(c, b));
      base = suivants.slice(0, 64);
    }
    return base;
  };
  const echecs = [], ecartes = {};
  let mesures = 0;
  const ecarter = (r) => { ecartes[r] = (ecartes[r] || 0) + 1; };
  for (const el of document.querySelectorAll(selecteur)) {
    if (!el.getClientRects().length || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const texte = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!texte) continue;
    const ex = exclus.find(([s]) => el.closest(s));
    if (ex) { ecarter(ex[1]); continue; }
    if (el.closest(':disabled')) { ecarter('désactivé'); continue; }
    const r0 = el.getBoundingClientRect();
    if (r0.width <= 1 && r0.height <= 1) { ecarter('lu, pas vu'); continue; }
    if (/^\p{Extended_Pictographic}️?$/u.test(texte)) { ecarter('emoji en couleur'); continue; }
    const cs = getComputedStyle(el);
    const remplissage = rgb(cs.webkitTextFillColor);
    const contour = remplissage && remplissage[3] === 0 && parseFloat(cs.webkitTextStrokeWidth) > 0;
    const f = rgb(contour ? cs.webkitTextStrokeColor : (remplissage && remplissage[3] > 0 ? cs.webkitTextFillColor : cs.color));
    if (!f || f[3] === 0) { ecarter('sans encre'); continue; }
    const bs = fonds(el);
    if (!bs) { ecarter('sur une image'); continue; }
    const px = parseFloat(cs.fontSize), gras = Number(cs.fontWeight) >= 700;
    const seuil = contour || px >= 24 || (gras && px >= 18.66) ? 3 : 4.5;
    const pire = Math.min(...bs.map((b) => ratio(sur(f, b), b)));
    mesures++;
    if (pire < seuil) {
      echecs.push({ classe: (typeof el.className === 'string' ? el.className : el.localName).slice(0, 50),
                    texte: texte.slice(0, 30), r: Math.round(pire * 100) / 100, seuil });
    }
  }
  return { mesures, echecs, ecartes };
};
