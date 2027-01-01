/* Deux gestes sur la page de Twitch, hors des écrans. */
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, ...enfants: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = classe;
  e.append(...enfants);
  return e;
};

/** Le titre de l'onglet, tenu tant que l'écran est là : Twitch remet le sien. */
export function tenirTitre(voulu: string): () => void {
  const poser = () => { if (document.title !== voulu) document.title = voulu; };
  poser();
  const o = new MutationObserver(poser);
  o.observe(document.head, { childList: true, subtree: true, characterData: true });
  return () => o.disconnect();
}
