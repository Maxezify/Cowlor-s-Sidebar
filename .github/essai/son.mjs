import { firefox, chromium } from 'playwright';
import { createServer } from 'node:http';
const srv = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><video id=v autoplay muted playsinline></video><button id=b>x</button>'); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${srv.address().port}/`;
const sonde = () => {
  const delai = (p, ms, nom) => Promise.race([p.then((v) => v ?? 'ok', (e) => `${nom} : ${e.name} ${e.message}`), new Promise((r) => { setTimeout(() => r(`${nom} : rien en ${ms} ms`), ms); })]);
  const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
  return (async () => {
    const o = { ua: navigator.userAgent.split(' ').pop(), capture: typeof HTMLMediaElement.prototype.captureStream, activation: navigator.userActivation?.hasBeenActive };
    const g = new AudioContext(); o.etat0 = g.state; o.resume = await delai(g.resume(), 2000, 'resume'); o.etat1 = g.state;
    const t0 = g.currentTime, h0 = performance.now(); await attendre(1500); o.avance = +((g.currentTime - t0) / ((performance.now() - h0) / 1000)).toFixed(3);
    const osc = g.createOscillator(), dest = g.createMediaStreamDestination(); osc.connect(dest); osc.start();
    const mesurer = async (flux) => {
      const c = new AudioContext(); const r = await delai(c.resume(), 2000, 'resume2');
      const s = c.createMediaStreamSource(flux), a = c.createAnalyser(); s.connect(a); await attendre(800);
      const t = new Float32Array(a.fftSize); a.getFloatTimeDomainData(t);
      const direct = Math.sqrt(t.reduce((x, y) => x + y * y, 0) / t.length);
      let module = 'absent';
      try {
        const src = `registerProcessor('p', class extends AudioWorkletProcessor { process(i) { const x = i[0][0]; this.n = (this.n || 0) + 1; if (x && this.n % 50 === 0) this.port.postMessage(Math.max(...x)); return true; } });`;
        const m = await delai(c.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))), 3000, 'addModule');
        module = m;
        if (m === 'ok') { const n = new AudioWorkletNode(c, 'p'); let recu = 0, max = 0; n.port.onmessage = (e) => { recu++; max = Math.max(max, e.data); }; s.connect(n); await attendre(800); module = `ok, ${recu} messages, max ${max.toFixed(2)}`; }
      } catch (e) { module = `${e.name} ${e.message}`; }
      return { r, etat: c.state, rms: +direct.toFixed(3), module };
    };
    o.fluxDirect = await mesurer(dest.stream);
    const cv = document.createElement('canvas'); cv.getContext('2d').fillRect(0, 0, 9, 9);
    const v = document.getElementById('v');
    v.srcObject = new MediaStream([cv.captureStream(10).getVideoTracks()[0], dest.stream.getAudioTracks()[0]]);
    o.play = await delai(v.play(), 3000, 'play'); await attendre(300); o.pret = v.readyState;
    try { const f = v.captureStream(); o.pistes = f.getTracks().map((t) => `${t.kind}/${t.readyState}/${t.muted}`); await attendre(500); o.pistes2 = f.getTracks().map((t) => `${t.kind}/${t.readyState}/${t.muted}`); if (f.getAudioTracks().length) o.capture2 = await mesurer(f); } catch (e) { o.capture2 = `${e.name} ${e.message}`; }
    return o;
  })();
};
const cas = [['chromium', chromium, {}], ['firefox tel quel', firefox, {}],
  ['firefox autoplay permis', firefox, { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } }]];
for (const [nom, l, o] of cas) {
  const b = await l.launch(o);
  for (const geste of [false, true]) {
    const p = await b.newPage(); await p.goto(url);
    if (geste) await p.click('#b');
    const r = await Promise.race([p.evaluate(sonde).catch((e) => String(e)), new Promise((ok) => { setTimeout(() => ok('page muette en 25 s'), 25_000); })]);
    console.log(`\n== ${nom}${geste ? ', après un clic' : ''} — ${process.env.SON || 'sans serveur de son'}\n${JSON.stringify(r, null, 1)}`);
    await p.close();
  }
  await b.close();
}
srv.close(); process.exit(0);
