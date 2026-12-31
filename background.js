

'use strict';

const CANAL = 'tse-panneau';

const EXPIRATION = 35_000;

const NE = Date.now();

const ports = new Map();

const enVol = new Map();
let suivant = 0;

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== CANAL) return;
  const tabId = port.sender?.tab?.id;
  if (typeof tabId !== 'number') return;

  const ancien = ports.get(tabId);
  if (ancien && ancien !== port) { try { ancien.disconnect(); } catch {   } }
  ports.set(tabId, port);

  port.onDisconnect.addListener(() => {

    void chrome.runtime.lastError;
    if (ports.get(tabId) === port) ports.delete(tabId);
  });

  port.onMessage.addListener((m) => {
    if (!m || typeof m.reqId !== 'number') return;
    const attente = enVol.get(m.reqId);
    if (!attente) return;
    enVol.delete(m.reqId);
    clearTimeout(attente.minuteur);

    const { reqId: _r, ...reponse } = m;
    attente.repondre({ ...reponse, ok: !!m.ok });
  });
});

const PROMESSE = typeof browser !== 'undefined' && !!browser.runtime;

const traiter = (msg) => {
  const { promise, resolve: repondre } = Promise.withResolvers();

  if (msg.type === CANAL + '-etat') {
    repondre({ ok: true, ponts: [...ports.keys()], enVol: enVol.size,
               workerMs: Date.now() - NE });
    return promise;
  }

  const port = ports.get(msg.tabId);
  if (!port) {

    repondre({ ok: false, erreur: 'absent',
               detail: `onglet ${msg.tabId} — ponts connus : `
                     + ([...ports.keys()].join(', ') || 'aucun') });
    return promise;
  }

  const reqId = ++suivant;
  const minuteur = setTimeout(() => {
    enVol.delete(reqId);

    repondre({ ok: false, erreur: 'expiration-pont',
               detail: `${EXPIRATION} ms sans réponse du pont` });
  }, EXPIRATION);
  enVol.set(reqId, { repondre, minuteur });

  try {

    const { type: _t, tabId: _o, ...demande } = msg;
    port.postMessage({ reqId, ...demande });
  } catch {

    enVol.delete(reqId);
    clearTimeout(minuteur);
    repondre({ ok: false, erreur: 'absent' });
  }
  return promise;
};

chrome.runtime.onMessage.addListener((msg, _expediteur, repondre) => {
  if (!msg || (msg.type !== CANAL && msg.type !== CANAL + '-etat')) return false;
  const promesse = traiter(msg);
  if (PROMESSE) return promesse;
  promesse.then(repondre);
  return true;
});

(() => {
  const API = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;

  const DONNEES = API.runtime.getManifest().browser_specific_settings?.gecko?.data_collection_permissions?.optional;
  const DEMANDE = { permissions: ['scripting'], origins: ['https://www.youtube.com/*'], ...(DONNEES && { data_collection: DONNEES }) };
  const SCRIPT = {
    id: 'archives', matches: ['https://www.youtube.com/embed/*'], js: ['archives-cadre.js'], css: ['archives-cadre.css'],
    allFrames: true, runAt: 'document_end', persistAcrossSessions: true,
  };

  const debrancher = async () => { try { await API.scripting?.unregisterContentScripts({ ids: [SCRIPT.id] }); } catch {   } };

  let enCours = null;
  const brancher = () => (enCours ??= (async () => {
    if (!(await API.permissions.contains(DEMANDE))) { await debrancher(); return false; }
    if (!API.scripting) return false;
    const [deja] = await API.scripting.getRegisteredContentScripts({ ids: [SCRIPT.id] });
    if (deja) await API.scripting.updateContentScripts([SCRIPT]);
    else await API.scripting.registerContentScripts([SCRIPT]);
    return true;
  })().finally(() => { enCours = null; }));

  const dire = async (oui) => {
    for (const t of await API.tabs.query({})) {
      if (t.id !== undefined) API.tabs.sendMessage(t.id, { type: 'tse-archives', action: 'acces', arg: { oui } }, { frameId: 0 }).catch(() => {});
    }
  };
  API.permissions.onAdded.addListener(async () => { if (await brancher().catch(() => false)) await dire(true); });
  API.permissions.onRemoved.addListener(async () => { if (!(await brancher().catch(() => false))) await dire(false); });
  API.runtime.onInstalled.addListener(() => void brancher().catch(() => {}));
  API.runtime.onStartup.addListener(() => void brancher().catch(() => {}));

  const repondre = async (m, exp) => {
    if (m.action === 'etat') return { acces: await brancher() };
    if (m.action === 'autoriser') {

      const reponse = await API.permissions.request(DEMANDE).catch(() => undefined);
      if (reponse === false) await dire(false);
      if (reponse !== undefined) return { acces: reponse };

      const de = exp.tab;
      await API.tabs.create({ url: API.runtime.getURL('autoriser.html'), ...(de ? { index: de.index + 1, openerTabId: de.id } : {}) });
      return { ok: true };
    }
    if (m.action === 'refuse') { await dire(false); return { ok: true }; }
    if (m.action === 'retirer') {

      await debrancher();
      await API.permissions.remove(DEMANDE);

      await dire(false);
      return { acces: await API.permissions.contains(DEMANDE) };
    }
    return undefined;
  };
  API.runtime.onMessage.addListener((m, exp, rendre) => {
    if (!m || m.type !== 'tse-archives-fond' || exp.id !== API.runtime.id) return undefined;
    const p = repondre(m, exp).catch((e) => ({ erreur: String((e && e.message) || e) }));
    if (PROMESSE) return p;
    p.then(rendre);
    return true;
  });
})();
