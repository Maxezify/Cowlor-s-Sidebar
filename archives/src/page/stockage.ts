/* Ce que les archives retiennent de ce que vous regardez et gardez : dans la mémoire de twitch.tv, sur cet ordinateur, et sans limite de temps. */
const lire = (cle: string): unknown => { try { return JSON.parse(localStorage.getItem(cle) ?? 'null'); } catch { return null; } };
export const lireTable = <T extends object>(cle: string): T => { const d = lire(cle); return (d && typeof d === 'object' && !Array.isArray(d) ? d : {}) as T; };
export const lireListe = (cle: string): unknown[] => { const d = lire(cle); return Array.isArray(d) ? d : []; };
/** Faux si le stockage est plein, ou refusé. */
export const ecrire = (cle: string, v: unknown): boolean => { try { localStorage.setItem(cle, JSON.stringify(v)); return true; } catch { return false; } };
/** `f` est appelé quand un autre onglet a changé l'une de ces clés, ou tout effacé. */
export const surAutreOnglet = (cles: string[], f: () => void): void => { window.addEventListener('storage', (e) => { if (e.key === null || cles.includes(e.key)) f(); }); };
