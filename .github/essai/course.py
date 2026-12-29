# Provisoire : Échap pendant l'entrée en plein écran, délai par délai.
f='tests/run.mjs'; s=open(f,encoding='utf-8').read()
a="  const q = await ouvrirZap();\n  await attendre(q, () => !!document.querySelector('.tse-zap-bouton'), 6000);\n"
assert s.count(a)==1
s=s.replace(a,"""  for (const delai of [0, 5, 10, 20, 40, 60, 80, 100, 150, 250, 400, 800, 0, 20, 60, 100]) {
    const u = await ouvrirZap();
    await attendre(u, () => !!document.querySelector('.tse-zap-bouton'), 6000);
    await u.evaluate(() => {
      const t0 = performance.now(); window.__l = [];
      const n = (x) => window.__l.push(`${Math.round(performance.now() - t0)} ${x} fs=${document.fullscreenElement?.id || document.fullscreenElement?.className || null}`);
      for (const t of ['fullscreenchange', 'fullscreenerror']) document.addEventListener(t, () => n(t), true);
      addEventListener('keydown', (e) => n('touche ' + e.key), true);
      const v = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function (...x) { n('demande'); const p = v.apply(this, x); p.then(() => n('tenue'), (e) => n('refus ' + e.message)); return p; };
    });
    await cliquerZap(u);
    if (delai) await wait(u, delai);
    await u.evaluate(() => window.__l.push('ECHAP envoyé'));
    await u.keyboard.press('Escape');
    await wait(u, 1200);
    const x = await u.evaluate(() => { const r = window.tse.zapping.rapport(); return { l: window.__l, ouvert: r.ouvert, fermetures: r.fermetures, pe: r.pleinsEcrans, refus: r.pleinEcranRefus }; });
    ok(`COURSE ${delai}`, false, JSON.stringify(x));
    await u.close();
  }
"""+a)
open(f,'w',encoding='utf-8').write(s)
