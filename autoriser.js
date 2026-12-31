'use strict';
const API = (typeof browser !== 'undefined' && browser.runtime) ? browser : chrome;
const T = (cle, sub) => API.i18n.getMessage(cle, sub) || cle;
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = T(el.dataset.i18n);
document.documentElement.lang = API.i18n.getMessage('panelLocale') || 'en';
document.title = `${T('ytTitre')} – ${T('extName')}`;
/** La même demande que celle de background.js, au mot près. */
const DONNEES = API.runtime.getManifest().browser_specific_settings?.gecko?.data_collection_permissions?.optional;
const DEMANDE = { permissions: ['scripting'], origins: ['https://www.youtube.com/*'], ...(DONNEES && { data_collection: DONNEES }) };
// Firefox nomme cela « données collectées » dans sa question : la page dit lesquelles, et à qui elles vont.
document.getElementById('donnees').hidden = !DONNEES;
const bouton = document.getElementById('oui');
const dit = document.getElementById('dit');
/** L'accès obtenu, cet onglet n'a plus rien à dire : on revient à Twitch. */
const fini = async () => {
  bouton.hidden = true;
  dit.textContent = T('ytPageFait');
  const moi = await API.tabs.getCurrent();
  if (!moi) return;
  if (moi.openerTabId !== undefined) await API.tabs.update(moi.openerTabId, { active: true }).catch(() => {});
  if (moi.id !== undefined) await API.tabs.remove(moi.id);
};
bouton.addEventListener('click', async () => {
  try {
    if (await API.permissions.request(DEMANDE)) await fini();
    else {
      dit.textContent = T('ytPageRefus');
      void API.runtime.sendMessage({ type: 'tse-archives-fond', action: 'refuse' });
    }
  } catch (e) {
    dit.textContent = T('ytPageErreur', [String((e && e.message) || e)]);
  }
});
API.permissions.contains(DEMANDE).then((oui) => { if (oui) void fini(); });
