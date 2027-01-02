/* Le groupe « Archives YouTube » des options. Il vit à côté du panneau : il se repose en tête chaque fois que la vue des réglages est peinte. */
'use strict';
(() => {
  /** Les phrases que la page rend au panneau, dans la langue du panneau et non dans celle de Twitch. */
  const LANGUE = API.i18n.getMessage('panelLocale') || 'en';
  /** La même demande que celle de background.js, au mot près. */
  const DONNEES = API.runtime.getManifest().browser_specific_settings?.gecko?.data_collection_permissions?.optional;
  const DEMANDE = { permissions: ['scripting'], origins: ['https://www.youtube.com/*'], ...(DONNEES && { data_collection: DONNEES }) };
  const etat = { acces: undefined, refus: false, login: '', url: '', verdict: null, erreur: '', occupe: false, liens: null, journal: {}, repos: 0, suivies: null, mot: '', mots: null, motNon: '', garde: null, effacer: false, efface: false, tout: false, focus: '' };
  const fond = (action) => API.runtime.sendMessage({ type: 'tse-archives-fond', action }).catch(() => undefined);
  /** Le panneau dans la page demande à l'onglet qui le contient ; celui de la barre d'outils, à l'onglet affiché. */
  const page = async (action, arg) => {
    try {
      const ici = EN_CADRE ? await API.tabs.getCurrent().catch(() => undefined) : undefined;
      const id = ici && ici.id !== undefined ? ici.id : await idOnglet();
      return (await API.tabs.sendMessage(id, { type: 'tse-archives', action, arg: { ...arg, langue: LANGUE } }, { frameId: 0 })) || { ok: false };
    } catch { return { ok: false }; }
  };
  let groupe = null;

  const ligne = (nom, desc, id) => {
    const l = div('reg-ligne');
    const t = div('reg-texte');
    const n = elt('span', 'reg-nom', nom), d = elt('span', 'reg-desc', desc);
    n.id = `yt-nom-${id}`; d.id = `yt-desc-${id}`;
    t.append(n, d);
    l.append(t);
    return { l, liens: { nom: n.id, desc: d.id } };
  };
  const bouton = (texte, clic, classe = 'reg-liste-ajouter') => {
    const b = elt('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', clic);
    return b;
  };

  /** L'accord du navigateur, et le choix gardé par la page. Allumée d'origine : elle ne s'éteint que sur un refus. */
  const relire = async () => {
    const [f, p] = await Promise.all([fond('etat'), page('etat')]);
    const acces = !!(f && f.acces), refus = !p.ok || p.refus;
    const garde = acces ? etat.garde : p.garde || null;
    if (acces === etat.acces && refus === etat.refus && JSON.stringify(garde) === JSON.stringify(etat.garde)) return acces;
    Object.assign(etat, { acces, refus, garde });
    peindre();
    return acces;
  };
  const basculer = async (oui) => {
    if (!oui) { await fond('retirer'); await page('refuser'); Object.assign(etat, { acces: false, refus: true, liens: null }); return peindre(); }
    try {
      // Le navigateur ne montre sa question que sur un clic : elle part d'ici, tout de suite.
      etat.acces = await API.permissions.request(DEMANDE);
      if (etat.acces) await charger();
      else { etat.refus = true; await page('refuser'); }
    } catch {
      // Firefox refuse la question depuis un cadre : elle se pose alors dans son propre onglet.
      await fond('autoriser');
    }
    peindre();
  };

  const verifier = async () => {
    const login = loginTape(etat.login);
    etat.verdict = null;
    etat.erreur = '';
    if (!login) { etat.erreur = T('ytSansNom'); return peindre(); }
    if (!etat.url.trim()) { etat.erreur = T('ytSansAdresse'); return peindre(); }
    etat.occupe = true;
    peindre();
    const r = await page('verifier', { login, url: etat.url });
    Object.assign(etat, { occupe: false }, r.ok ? { verdict: { ...r, login } } : { erreur: r.erreur || T('ytMuette') });
    peindre();
  };
  const ajouter = async () => {
    const v = etat.verdict;
    // L'onglet a pu être fermé ou rechargé entre les deux : rien n'est ajouté, et ce qui était tapé reste.
    if (!(await page('ajouter', { login: v.login, source: v.source })).ok) { Object.assign(etat, { verdict: null, erreur: T('ytMuette') }); return peindre(); }
    Object.assign(etat, { verdict: null, login: '', url: '' });
    await charger();
  };
  const charger = async () => {
    const [r, m] = await Promise.all([page('liens', {}), page('mots', {})]);
    if (m.ok) etat.mots = m;
    if (r.ok) { etat.liens = r.liens; etat.journal = r.journal || {}; etat.repos = r.repos || 0; etat.suivies = r.suivies || null; etat.garde = r.garde || null; }
    peindre();
  };

  /* « Alerte mot » (4.33.0.33) : les mots vivent dans la page, avec les archives qu'on y a écoutées. */
  const ajouterMot = async () => {
    const r = await page('ajouterMot', { mot: etat.mot });
    Object.assign(etat, r.mots ? { mots: r, mot: r.ok ? '' : etat.mot, motNon: r.non ? T({ court: 'ytMotCourt', deja: 'ytMotDeja', plein: 'ytMotPlein' }[r.non]) : '' } : { motNon: T('ytMuette') });
    peindre();
  };
  const alerteMot = () => {
    const a = ligne(T('ytMotNom'), T('ytMotDesc'), 'mot');
    a.l.classList.add('reg-ligne--large');
    const hote = div('reg-liste'), saisie = div('reg-liste-saisie');
    const c = champ('mot', T('ytMotChamp'), T('ytMotNom'), ajouterMot), b = bouton(T('ytAjouter'), () => void ajouterMot());
    c.setAttribute('aria-describedby', a.liens.desc);
    c.maxLength = 40;
    saisie.append(c, b);
    const dit = elt('p', 'reg-liste-message', etat.motNon);
    dit.setAttribute('role', 'status');
    hote.append(saisie, dit);
    if (etat.mots?.mots.length) {
      const puces = elt('ul', 'reg-liste-puces');
      for (const mot of etat.mots.mots) {
        const p = elt('li', 'reg-liste-puce'), x = bouton('×', async () => { const r = await page('retirerMot', { mot }); if (r.ok) Object.assign(etat, { mots: r, motNon: '' }); peindre(); groupe.querySelector('[data-yt="mot"]')?.focus(); }, 'reg-liste-retirer');
        x.setAttribute('aria-label', T('ytMotRetirer', [mot]));
        p.append(elt('span', 'reg-liste-nom', mot), x);
        puces.append(p);
      }
      hote.append(puces, elt('p', 'yt-journal', T('ytMotEtat', [String(etat.mots.ecoutees), String(etat.mots.attente)])));
    }
    a.l.append(hote);
    return a.l;
  };

  const champ = (cle, texte, nom, valider = verifier) => {
    const c = document.createElement('input');
    Object.assign(c, { type: 'text', className: 'reg-liste-champ', value: etat[cle], placeholder: texte, spellcheck: false, autocomplete: 'off', autocapitalize: 'none', enterKeyHint: 'enter', disabled: etat.occupe });
    c.setAttribute('aria-label', nom);
    c.dataset.yt = cle;
    c.addEventListener('input', () => { etat[cle] = c.value; });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); void valider(); } });
    return c;
  };

  const contenu = () => {
    const out = [elt('h3', 'reg-titre', T('ytTitre'))];
    const a = ligne(T('ytNom'), T('ytDesc'), 'acces');
    const ctrl = div('reg-ctrl');
    const i = interrupteur(etat.acces === true || (etat.acces === false && !etat.refus), basculer, a.liens);
    i.disabled = etat.acces === undefined;
    ctrl.append(i);
    a.l.append(ctrl);
    out.push(a.l);
    if (etat.acces === false && !etat.refus) {
      const reste = div('yt-ok');
      reste.append(elt('span', '', T('ytReste')), bouton(T('ytAutoriser'), () => void basculer(true)));
      out.push(reste);
    }
    // Éteintes, il reste à pouvoir effacer ce qu'elles ont gardé.
    if (!etat.acces) return [...out, ...effacement()];

    out.push(alerteMot());
    const b = ligne(T('ytLienNom'), T('ytLienDesc'), 'lien');
    b.l.classList.add('reg-ligne--large');
    const f = div('yt-champs');
    const v = bouton(etat.occupe ? T('ytVerification') : T('ytAjouter'), () => void verifier());
    v.disabled = etat.occupe;
    f.append(champ('login', T('ytChampStreamer'), T('ytChampStreamerNom')), champ('url', 'youtube.com/@…', T('ytChampAdresse')), v);
    b.l.append(f);
    const dit = div('yt-ok');
    dit.setAttribute('role', 'status');
    if (etat.verdict) {
      dit.append(elt('span', '', T('ytEstCeBien', [etat.verdict.nom, etat.verdict.titre || etat.verdict.source.id, etat.verdict.detail])),
        bouton(T('ytOuiAjouter'), () => void ajouter()), bouton(T('ytNon'), () => { etat.verdict = null; peindre(); }));
    } else if (etat.erreur) { dit.classList.add('yt-ok--erreur'); dit.textContent = etat.erreur; }
    b.l.append(dit);
    out.push(b.l);

    if (etat.liens) {
      const l = elt('ul', 'yt-liste');
      const siens = etat.liens.filter((x) => x.origine === 'vous' || x.origine === 'confirmee').length;
      const montres = etat.tout ? etat.liens : etat.liens.slice(0, Math.max(siens, 8));
      for (const x of montres) {
        const li = elt('li', 'yt-l');
        const t = div('yt-t');
        t.append(elt('b', '', x.nom), elt('small', '', [x.titre || (x.genre === 'playlist' ? T('ytPlaylist') : T('ytChaine')), x.detail].filter(Boolean).join(' · ')));
        const vous = x.origine === 'vous' || x.origine === 'confirmee';
        const r = bouton(T('ytRetirer'), async () => { await page('retirer', { login: x.login, id: x.id }); await charger(); }, 'bouton bouton--fantome');
        r.setAttribute('aria-label', T('ytRetirerDe', [x.nom]));
        li.append(t, elt('span', 'yt-o' + (vous ? ' yt-o--vous' : ''), vous ? T('ytParVous') : x.origine === 'citee' || x.origine === 'recherche' ? T('ytParYoutube') : T('ytParTwitch')), r);
        l.append(li);
      }
      out.push(l);
      if (montres.length < etat.liens.length) out.push(bouton(T('ytToutVoir', [String(etat.liens.length)]), () => { etat.tout = true; peindre(); }));
    }
    if (etat.suivies) {
      const s = etat.suivies;
      const quand = s.le ? new Intl.DateTimeFormat(LANGUE, { dateStyle: 'short', timeStyle: 'short' }).format(s.le) : '';
      const p = elt('p', 'yt-journal', s.etat === 'cours' ? T('ytLecture', [String(s.connues)])
        : [T('ytConnues', [String(s.connues)]), s.etat === 'entiere' ? T('ytListeEntiere', [quand]) : T('ytListeIncomplete'), s.etat !== 'entiere' && s.bientot ? T('ytReprend') : ''].filter(Boolean).join(' ') + ' ');
      if (s.etat !== 'cours') {
        const r = bouton(T('ytRelire'), async () => { etat.suivies = { ...s, etat: 'cours' }; peindre(); await page('relever', {}); await charger(); }, 'bouton bouton--fantome');
        r.setAttribute('aria-label', T('ytRelireListe'));
        p.append(r);
      }
      out.push(p);
    }
    const jour = Object.entries(etat.journal).sort().slice(-7).reverse();
    if (jour.length) {
      const total = jour.reduce((s, [, j]) => ({ n: s.n + j.ok + j.echec + j.refus, r: s.r + j.refus }), { n: 0, r: 0 });
      const [d, a] = jour[0], auj = d === new Date().toLocaleDateString('sv') ? a.ok + a.echec + a.refus : 0;
      const p = elt('p', 'yt-journal', T('ytDemandes', [String(auj), String(total.n), String(total.r)]) + (etat.repos > Date.now() ? ` ${T('ytPause')}` : ''));
      p.title = jour.map(([d, j]) => T('ytJour', [d, String(j.ok), String(j.echec), String(j.refus)])).join('\n');
      out.push(p);
    }
    return [...out, ...effacement()];
  };
  const effacement = () => {
    const out = [], g = etat.garde;
    if (g && (g.reponses || g.sousTitres)) {
      const p = elt('p', 'yt-journal', `${g.sousTitres ? T('ytGardeSt', [String(g.sousTitres)]) : T('ytGarde')} `);
      const b = bouton(T('ytEffacer'), () => { etat.effacer = true; peindre(); }, 'bouton bouton--fantome');
      b.setAttribute('aria-label', T('ytEffacerNom'));
      p.append(b);
      out.push(p);
      if (etat.effacer) {
        const q = div('yt-ok');
        const oui = bouton(T('ytOuiEffacer'), async () => { etat.effacer = false; etat.efface = (await page('effacer', {})).ok; await (etat.acces ? charger() : relire()); });
        q.append(elt('span', '', T('ytEffacerAvis')), oui, bouton(T('ytNon'), () => { etat.effacer = false; peindre(); }));
        out.push(q);
      }
    }
    // Éteintes, plus rien ne se relit : la ligne du dessus a disparu, mais pas la réponse au clic.
    if (etat.efface && !etat.effacer) { const q = elt('p', 'yt-ok', T('ytEffaceFait')); q.setAttribute('role', 'status'); out.push(q); }
    return out;
  };

  const peindre = () => {
    if (!groupe) return;
    const a = document.activeElement;
    const cle = groupe.contains(a) ? a.dataset.yt || (a.type === 'checkbox' ? 'bascule' : '') : '';
    const place = cle && cle !== 'bascule' ? a.selectionStart : 0;
    groupe.replaceChildren(...contenu());
    if (cle === 'bascule') groupe.querySelector('input[type=checkbox]')?.focus();
    else if (cle) { const c = groupe.querySelector(`[data-yt="${cle}"]`); c?.focus(); c?.setSelectionRange(place, place); }
  };

  const hote = document.getElementById('reglages');
  const tenir = () => {
    if (hote.hidden || !hote.firstElementChild || hote.firstElementChild === groupe) return;
    if (!groupe) {
      groupe = elt('section', 'reg-groupe');
      groupe.dataset.grp = 'archives';
    }
    Object.assign(etat, { effacer: false, efface: false });
    peindre();
    hote.prepend(groupe);
    void relire().then((oui) => { if (oui) void charger(); });
  };
  new MutationObserver(tenir).observe(hote, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  // L'accès a pu être donné dans un autre onglet pendant que le panneau est ouvert.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && groupe) { const avant = etat.acces; void relire().then((oui) => { if (oui && !avant) void charger(); }); } });
})();
