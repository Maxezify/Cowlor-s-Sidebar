# Provisoire : combien de temps « lima » attend sa seconde voix (188).
f='tests/run.mjs'; s=open(f,encoding='utf-8').read()
a="  await taire('mike', 1);\n  const calA = await calees(200_000);\n"
assert s.count(a)==1
b="  await taire('lima', 1);\n"
assert s.count(b)==1
s=s.replace(b,b+"  const tL = Date.now(); const suite = []; let actif = true;\n  const suivi = (async () => { while (actif) { const r = await rapport(); const m = r.calage?.mesures?.lima; const d = `${Math.round((Date.now() - tL) / 1000)}s ${m}`; if (m && suite.at(-1)?.replace(/^\\d+s /, '') !== m) suite.push(d); await wait(page, 1000); } })();\n")
s=s.replace(a,"  actif = false; await suivi;\n  ok('MESURE', false, JSON.stringify({ s: Math.round((Date.now() - tL) / 1000), deux, suite }));\n"+a)
open(f,'w',encoding='utf-8').write(s)
