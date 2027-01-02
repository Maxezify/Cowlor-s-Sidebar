/* Ce que les modules des archives attendent d'une page, et rien de plus : un stockage, une adresse, des événements.
   À importer avant eux : certains lisent la page dès leur chargement. */
import 'fake-indexeddb/auto';
import { setMaxListeners } from 'node:events';
import { vi } from 'vitest';

const tenu = new Map<string, string>();
/** Le stockage de la page. Un `Map` suffit : les modules n'emploient que ces méthodes. */
export const stockage = {
  getItem: (k: string): string | null => tenu.get(k) ?? null,
  setItem: (k: string, v: string): void => void tenu.set(k, String(v)),
  removeItem: (k: string): void => void tenu.delete(k),
  clear: (): void => tenu.clear(),
};
/** Une valeur du stockage, telle que les modules l'écrivent. */
export const lireStockage = (k: string): unknown => JSON.parse(tenu.get(k) ?? 'null');

vi.stubGlobal('localStorage', stockage);
vi.stubGlobal('location', { href: 'https://www.twitch.tv/directory', assign: () => {} });
vi.stubGlobal('window', globalThis);
/** Ce qui se fait sous un verrou, derrière la page : `Promise.all(verrous)` attend que ce soit fini. Un seul onglet : il est toujours libre. */
export const verrous: Promise<unknown>[] = [];
vi.stubGlobal('navigator', { ...globalThis.navigator, language: globalThis.navigator?.language ?? 'fr', locks: { request: (_nom: string, _options: unknown, faire: (verrou: object) => Promise<unknown>) => { const p = faire({}); verrous.push(p); return p; } } });
const ecoutes = new EventTarget();
// Une page rouverte à chaque test : les écoutes des précédentes restent, sans gêner.
setMaxListeners(0, ecoutes);
vi.stubGlobal('addEventListener', ecoutes.addEventListener.bind(ecoutes));
/** Le même stockage, changé dans un autre onglet. */
export const autreOnglet = (key: string, valeur: unknown): void => {
  const oldValue = stockage.getItem(key), newValue = JSON.stringify(valeur);
  stockage.setItem(key, newValue);
  ecoutes.dispatchEvent(Object.assign(new Event('storage'), { key, oldValue, newValue }));
};
