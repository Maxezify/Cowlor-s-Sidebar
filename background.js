/* ============================================================
 *  SERVICE WORKER — l'aiguilleur, et rien d'autre
 *  ------------------------------------------------------------
 *  Le panneau et la page ne peuvent pas se parler. Le panneau est
 *  une page d'extension : il a `chrome.*`, pas la page. content.js
 *  tourne en monde MAIN : il a la page, pas `chrome.*`. bridge.js
 *  joint les deux mondes DANS l'onglet ; ce fichier joint l'onglet
 *  et le panneau.
 *
 *  POURQUOI L'ONGLET APPELLE, ET NON L'INVERSE. Le chemin naturel
 *  serait que le panneau appelle `chrome.tabs.sendMessage`. Il
 *  exige une permission d'hôte sur l'onglet visé — exactement ce
 *  que la fiche du Store promet de ne pas demander, et ce que
 *  `npm run addon` vérifie (aucune clé `permissions`). On inverse
 *  donc le sens : c'est bridge.js qui ouvre le port, ce qu'un
 *  content script fait sans rien réclamer, et ce fichier garde le
 *  port pour s'en servir quand le panneau demande. Toute
 *  l'architecture tient à cette inversion.
 *
 *  CE FICHIER NE COMPREND RIEN À CE QU'IL TRANSPORTE. Il ne
 *  connaît ni les sections, ni leur contenu, ni leur forme : un
 *  nom, un argument, une réponse. La liste de ce qui est appelable
 *  est déclarée dans content.js, et nulle part ailleurs — trois
 *  fichiers qui décideraient chacun de ce qui est permis
 *  finiraient par ne plus être d'accord.
 *
 *  IL NE PERSISTE RIEN, et c'est voulu : un service worker meurt
 *  et renaît. Tout ce qu'il tient — les ports, les demandes en
 *  vol — n'a de sens que le temps d'un aller-retour. Rien ici ne
 *  doit survivre à son sommeil, donc rien n'y est écrit.
 * ============================================================ */
'use strict';

const CANAL = 'tse-panneau';
/* Au-delà, le panneau reçoit un échec plutôt qu'un silence. Plus large que
   l'expiration de bridge.js (30 s) : c'est LUI qui doit rendre le verdict, et
   deux garde-fous qui expirent ensemble ne diraient pas lequel a lâché. */
const EXPIRATION = 35_000;

/** Instant de démarrage de CETTE instance du worker. Chrome en tue une toutes
 *  les trente secondes d'inactivité et en refait une à la demande : savoir
 *  qu'elle a deux cents millisecondes explique à elle seule un port pas encore
 *  rebranché, et c'est une information qu'aucun rapport ne portait. */
const NE = Date.now();
/** Ports vivants, un par onglet. Un onglet dont la page est cachée n'y est
 *  pas : bridge.js se débranche pour laisser ce worker s'endormir. */
const ports = new Map();          // tabId → Port
/** Demandes du panneau en attente de réponse de l'onglet. */
const enVol = new Map();          // reqId → { repondre, minuteur }
let suivant = 0;

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== CANAL) return;
  const tabId = port.sender?.tab?.id;
  if (typeof tabId !== 'number') return;   // pas un onglet : rien à aiguiller

  /* Un onglet qui se rebranche remplace son port. L'ancien est explicitement
     fermé : le laisser ouvert tiendrait ce worker éveillé pour un canal dont
     plus personne ne se sert. */
  const ancien = ports.get(tabId);
  if (ancien && ancien !== port) { try { ancien.disconnect(); } catch { /* déjà fermé */ } }
  ports.set(tabId, port);

  port.onDisconnect.addListener(() => {
    /* LIRE lastError ICI AUSSI (4.24.0.26). Quand une page entre dans le cache
       avant/arrière, Chrome ferme le canal et prévient L'AUTRE BOUT — ce
       worker — avec « The page keeping the extension port is moved into
       back/forward cache, so the message channel is closed. » Personne ne
       consultant la cause, Chrome l'inscrivait en « Unchecked
       runtime.lastError » dans la liste d'erreurs de l'extension : un
       utilisateur l'y a lu deux fois. La 4.4.0 avait fait taire le pont, qui
       se débranche aussi à `pagehide` ; mais ce débranchement et la mise en
       cache ne sont pas ordonnés, et la fermeture arrive parfois la première.
       Un port qui tombe est le cas normal : on consulte, sans agir. */
    void chrome.runtime.lastError;
    if (ports.get(tabId) === port) ports.delete(tabId);
  });

  port.onMessage.addListener((m) => {
    if (!m || typeof m.reqId !== 'number') return;
    const attente = enVol.get(m.reqId);
    if (!attente) return;                  // déjà expirée, ou déjà répondue
    enVol.delete(m.reqId);
    clearTimeout(attente.minuteur);
    /* Même raison qu'à l'aller : on rend la réponse ENTIÈRE. La rédaction qui
       recopiait `ok`, `data`, `erreur` aurait jeté en silence les champs
       ajoutés depuis — `detail`, `partiel`, `observations` — c'est-à-dire
       exactement ce qui est là pour expliquer un échec. */
    const { reqId: _r, ...reponse } = m;
    attente.repondre({ ...reponse, ok: !!m.ok });
  });
});

/* ── DEUX DIALECTES POUR RÉPONDRE, ET ILS NE SONT PAS INTERCHANGEABLES ──────
   Une réponse ASYNCHRONE à `runtime.onMessage` se signale de deux façons qui
   s'excluent : Chrome veut qu'on garde `sendResponse` et qu'on retourne `true` ;
   Firefox veut qu'on retourne une PROMESSE. Retourner une promesse sur Chrome
   ne signale rien — le canal se ferme et l'appelant reçoit `undefined` ; et
   `return true` n'a été honoré sur Firefox qu'à partir d'une version que je
   n'ai PAS PU VÉRIFIER ici, faute de Firefox sur cette machine.

   Ce fichier ne faisait que le premier. Plutôt que de parier sur la seconde
   moitié de la phrase, on parle les deux dialectes : le travail est écrit une
   fois, sous forme de promesse, et seul le geste final change. `browser`
   n'existe que sur Firefox, ce qui suffit à choisir. */
const PROMESSE = typeof browser !== 'undefined' && !!browser.runtime;

/* Le résolveur attend dans enVol, jusqu'à la réponse du pont ou l'expiration :
   Promise.withResolvers (4.33.0.10, Modern Web Guidance, « js »). */
const traiter = (msg) => {
  const { promise, resolve: repondre } = Promise.withResolvers();
  /* ── CE QUE LE WORKER SAIT DE LUI-MÊME ────────────────────────────────────
     Demandé par le rapport de diagnostic, et par lui seul. Il ne traverse
     aucun pont : c'est exprès, puisqu'on s'en sert justement quand le pont
     ne répond pas. Sans cela, un rapport d'échec ne disait pas si le worker
     venait de naître (auquel cas il faut attendre) ou s'il tournait depuis
     longtemps sans jamais avoir vu un seul pont (auquel cas il faut recharger
     la page) — deux réparations opposées, aucun moyen de choisir. */
  if (msg.type === CANAL + '-etat') {
    repondre({ ok: true, ponts: [...ports.keys()], enVol: enVol.size,
               workerMs: Date.now() - NE });
    return promise;
  }

  const port = ports.get(msg.tabId);
  if (!port) {
    /* CE QU'ON SAIT, ET QU'ON DIT. « Absent » couvre plusieurs situations très
       différentes, et sans ce détail elles étaient indiscernables depuis le
       panneau :

         — AUCUN pont connu : bridge.js n'a jamais réussi à se brancher, ou ce
           worker vient de redémarrer et n'a pas encore été recontacté ;
         — des ponts, mais pas celui-là : l'onglet actif n'est pas une page
           Twitch, ou sa page a été ouverte avant l'installation de
           l'extension — les content scripts n'entrent pas dans un onglet déjà
           ouvert.

       Le premier cas se répare en attendant une seconde, le second en
       rechargeant la page. Les confondre envoyait chercher au mauvais endroit,
       et c'est exactement ce qui est arrivé. */
    repondre({ ok: false, erreur: 'absent',
               detail: `onglet ${msg.tabId} — ponts connus : `
                     + ([...ports.keys()].join(', ') || 'aucun') });
    return promise;
  }

  const reqId = ++suivant;
  const minuteur = setTimeout(() => {
    enVol.delete(reqId);
    /* NOMMÉ. bridge.js a son propre garde-fou, qui rendait lui aussi le mot
       « expiration » : les deux étaient indiscernables dans un rapport, donc
       on ne savait pas si le silence venait de la page ou du port. Atteindre
       CELUI-CI veut dire que le pont n'a même pas rendu le sien — le port est
       mort entre-temps, ou l'onglet a disparu. */
    repondre({ ok: false, erreur: 'expiration-pont',
               detail: `${EXPIRATION} ms sans réponse du pont` });
  }, EXPIRATION);
  enVol.set(reqId, { repondre, minuteur });

  try {
    /* ON RELAIE LA DEMANDE ENTIÈRE, moins ce qui n'appartient qu'à ce saut.
       La première rédaction recopiait les champs un par un — `section`,
       `action`, `arg` — et c'était un bogue en attente : le panneau a plus
       tard gagné un quatrième champ, `rapport`, que cette ligne ne connaissait
       pas et jetait donc en silence. Le rapport de diagnostic ne pouvait PAS
       fonctionner, jamais : la demande partait, n'arrivait nulle part, et le
       panneau attendait l'expiration de 35 s pour n'afficher que son propre
       bloc TRANSPORT. Un utilisateur l'a signalé ; aucun test ne l'avait vu,
       parce que le banc branchait le panneau sur un `chrome` simulé et
       sautait précisément ces deux sauts.

       Trois fichiers énuméraient chacun la même liste de champs. Il suffisait
       qu'un seul en oublie un. Aucun des trois n'a besoin de cette liste :
       le contenu de la demande ne regarde que le panneau et content.js. */
    const { type: _t, tabId: _o, ...demande } = msg;
    port.postMessage({ reqId, ...demande });
  } catch {
    // Port mort entre la lecture et l'envoi : on rend la main tout de suite.
    enVol.delete(reqId);
    clearTimeout(minuteur);
    repondre({ ok: false, erreur: 'absent' });
  }
  return promise;
};

chrome.runtime.onMessage.addListener((msg, _expediteur, repondre) => {
  if (!msg || (msg.type !== CANAL && msg.type !== CANAL + '-etat')) return false;
  const promesse = traiter(msg);
  if (PROMESSE) return promesse;           // Firefox
  promesse.then(repondre);                 // Chrome
  return true;                             // réponse asynchrone
});

/* ── LES ARCHIVES YOUTUBE ────────────────────────────────────────────────────
   Tout ce qui précède se passe de permission. Ceci est la seule partie qui en
   demande une, et elle est FACULTATIVE : lire youtube.com, et poser un script
   dans ses cadres. L'option est allumée d'origine, mais rien n'est branché
   tant que le navigateur n'a pas posé sa question et reçu un oui ; le même
   endroit la retire. Un seul fichier : Chrome n'en accepte qu'un ici, et les
   Trusted Types de l'extension lui interdisent importScripts. */
(() => {
  const API = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;
  /* Firefox demande aussi son accord pour les données qui sortent : le nom des chaînes suivies, que l'on cherche sur
     YouTube. Le manifeste dit lesquelles, et Chrome, où il n'en dit rien, n'accepterait pas la question. Firefox laisse
     reprendre cet accord-là seul : sans lui, rien n'est lu, exactement comme sans l'autre. */
  const DONNEES = API.runtime.getManifest().browser_specific_settings?.gecko?.data_collection_permissions?.optional;
  const DEMANDE = { permissions: ['scripting'], origins: ['https://www.youtube.com/*'], ...(DONNEES && { data_collection: DONNEES }) };
  const SCRIPT = {
    id: 'archives', matches: ['https://www.youtube.com/embed/*'], js: ['archives-cadre.js'], css: ['archives-cadre.css'],
    allFrames: true, runAt: 'document_end', persistAcrossSessions: true,
  };

  /** Sans accord, ou avec la moitié d'un accord, aucun script ne reste posé dans les cadres YouTube.
      Le droit retiré, Chrome laisse API.scripting en place, et c'est l'appel lui-même qui lève : d'où ce try, et non un .catch. */
  const debrancher = async () => { try { await API.scripting?.unregisterContentScripts({ ids: [SCRIPT.id] }); } catch { /* rien de posé, ou plus le droit d'y toucher : le navigateur l'a retiré avec l'accord */ } };
  /** Branche le script des cadres YouTube si l'accord est là ; dit si l'accord est là. */
  let enCours = null;
  const brancher = () => (enCours ??= (async () => {
    if (!(await API.permissions.contains(DEMANDE))) { await debrancher(); return false; }
    if (!API.scripting) return false;
    const [deja] = await API.scripting.getRegisteredContentScripts({ ids: [SCRIPT.id] });
    if (deja) await API.scripting.updateContentScripts([SCRIPT]);
    else await API.scripting.registerContentScripts([SCRIPT]);
    return true;
  })().finally(() => { enCours = null; }));

  /** Prévient chaque onglet ; ceux qui n'ont pas notre script ne répondent pas, et c'est normal. */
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
      // Chrome transmet jusqu'ici le clic donné dans la page : sa question se pose par-dessus Twitch. Rien avant cet appel, le clic se perdrait.
      const reponse = await API.permissions.request(DEMANDE).catch(() => undefined);
      if (reponse === false) await dire(false);
      if (reponse !== undefined) return { acces: reponse };
      // Firefox ne le transmet pas : la question a son propre onglet.
      const de = exp.tab;
      await API.tabs.create({ url: API.runtime.getURL('autoriser.html'), ...(de ? { index: de.index + 1, openerTabId: de.id } : {}) });
      return { ok: true };
    }
    if (m.action === 'refuse') { await dire(false); return { ok: true }; }
    if (m.action === 'retirer') {
      // Le script d'abord : une fois l'accord retiré, l'API n'est plus là pour le faire.
      await debrancher();
      await API.permissions.remove(DEMANDE);
      // Éteinte avant d'avoir reçu l'accord, il n'y a rien à retirer : le navigateur ne préviendrait personne.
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
