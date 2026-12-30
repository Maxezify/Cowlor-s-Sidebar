import { openDB, type IDBPDatabase } from 'idb';

/* Ce que les archives gardent : dans la mémoire de twitch.tv, sur cet ordinateur. */
interface Garde { cle: string; le: number; v: unknown }
const VIE = 30 * 86_400_000;
let ouverture: Promise<IDBPDatabase> | undefined;
const base = (): Promise<IDBPDatabase> =>
  (ouverture ??= openDB('tse-archives', 1, {
    upgrade(d) {
      d.createObjectStore('reponses', { keyPath: 'cle' }).createIndex('le', 'le');
    },
    terminated() { ouverture = undefined; },
  }));

const vive = new Map<string, Garde>();
export interface Lu<T> { v: T; le: number }

export async function relire<T>(cle: string): Promise<Lu<T> | undefined> {
  const m = vive.get(cle);
  if (m) return m as Lu<T>;
  try {
    const g = (await (await base()).get('reponses', cle)) as Garde | undefined;
    if (!g || Date.now() - g.le > VIE) return undefined;
    vive.set(cle, g);
    return g as Lu<T>;
  } catch {
    return undefined;
  }
}
export async function garder(cle: string, v: unknown): Promise<void> {
  const g = { cle, le: Date.now(), v };
  vive.set(cle, g);
  try { await (await base()).put('reponses', g); } catch { /* navigation privée : la page marche quand même */ }
}
export async function oublier(debut: string): Promise<void> {
  for (const k of vive.keys()) if (k.startsWith(debut)) vive.delete(k);
  try { await (await base()).delete('reponses', IDBKeyRange.bound(debut, `${debut}\uffff`)); } catch { /* rien à effacer */ }
}
export const combien = async (): Promise<number> => { try { return await (await base()).count('reponses'); } catch { return 0; } };
/** Une fois par page : ce qui a plus de trente jours s'en va. */
export async function menage(): Promise<void> {
  try {
    const tx = (await base()).transaction('reponses', 'readwrite');
    let c = await tx.store.index('le').openCursor(IDBKeyRange.upperBound(Date.now() - VIE));
    while (c) { await c.delete(); c = await c.continue(); }
    await tx.done;
  } catch { /* base absente */ }
}

const enCours = new Map<string, Promise<unknown>>();
/**
 * Une réponse gardée `duree` millisecondes. Trop vieille, elle est redemandée ;
 * si la demande échoue, l'ancienne sert encore, et `surAncienne` le fait savoir.
 */
export async function lireAvec<T>(cle: string, duree: number, demander: () => Promise<T>, surAncienne?: (le: number) => void): Promise<T> {
  const g = await relire<T>(cle);
  if (g && Date.now() - g.le < duree) return g.v;
  let p = enCours.get(cle) as Promise<T> | undefined;
  if (!p) {
    p = demander().then(async (v) => (await garder(cle, v), v)).finally(() => enCours.delete(cle));
    enCours.set(cle, p);
  }
  try {
    return await p;
  } catch (e) {
    if (!g) throw e;
    surAncienne?.(g.le);
    return g.v;
  }
}
