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

/** Sans l'ouvrir, donc sans la créer : qui n'a jamais accepté les archives n'a pas à en trouver la trace vide. */
export const existe = async (nom: 'tse-archives' | 'tse-repere'): Promise<boolean> => { try { return (await indexedDB.databases()).some((d) => d.name === nom); } catch { return true; } };

const vive = new Map<string, Garde>();
/** Combien de fois on a demandé d'oublier, et ce qui s'efface encore du disque : d'ici là, il dirait ce qui ne vaut plus. */
let oublis = 0, efface: Promise<unknown> = Promise.resolve();
interface Lu<T> { v: T; le: number }

/** `partout` : ce qu'un autre onglet a gardé depuis compte aussi. Sans cela, ce que cette page a déjà en tête suffit. */
export async function relire<T>(cle: string, partout = false): Promise<Lu<T> | undefined> {
  const m = vive.get(cle), avant = oublis;
  if (m && !partout) return m as Lu<T>;
  try {
    await efface;
    const g = (await (await base()).get('reponses', cle)) as Garde | undefined;
    // Oubliée pendant qu'on la relisait : elle ne revient pas.
    if (avant !== oublis) return await relire<T>(cle, partout);
    if (!g || Date.now() - g.le > VIE || (m && m.le >= g.le)) return m as Lu<T> | undefined;
    vive.set(cle, g);
    return g as Lu<T>;
  } catch {
    return m as Lu<T> | undefined;
  }
}
export async function garder(cle: string, v: unknown): Promise<void> {
  const g = { cle, le: Date.now(), v };
  vive.set(cle, g);
  try { await (await base()).put('reponses', g); } catch { /* navigation privée : la page marche quand même */ }
}
/** Une réponse, ou toutes. */
export async function oublier(cle?: string): Promise<void> {
  oublis++;
  if (cle) vive.delete(cle); else vive.clear();
  const ici = (async () => {
    if (!(await existe('tse-archives'))) return;
    try { const b = await base(); await (cle ? b.delete('reponses', cle) : b.clear('reponses')); } catch { /* rien à effacer */ }
  })();
  efface = Promise.all([efface, ici]);
  await ici;
}
export const combien = async (): Promise<number> => { try { return !(await existe('tse-archives')) ? 0 : await (await base()).count('reponses'); } catch { return 0; } };
/** Une fois par page : ce qui a plus de trente jours s'en va. */
export async function menage(): Promise<void> {
  try {
    if (!(await existe('tse-archives'))) return;
    const tx = (await base()).transaction('reponses', 'readwrite');
    let c = await tx.store.index('le').openCursor(IDBKeyRange.upperBound(Date.now() - VIE));
    while (c) { await c.delete(); c = await c.continue(); }
    await tx.done;
  } catch { /* base absente */ }
}

/** À la place d'une durée : ce que garde cet ordinateur, quel que soit son âge, et rien d'autre. Une page montre ainsi ce que l'on savait, avant de le relire (4.33.0.34). */
export const DE_MEMOIRE = -1;
const enCours = new Map<string, Promise<unknown>>();
/**
 * Une réponse gardée `duree` millisecondes. Trop vieille, elle est redemandée ;
 * si la demande échoue, l'ancienne sert encore, et `surAncienne` le fait savoir.
 */
export async function lireAvec<T>(cle: string, duree: number, demander: () => Promise<T>, surAncienne?: (le: number) => void): Promise<T> {
  let g = await relire<T>(cle);
  if (duree === DE_MEMOIRE) { if (g) return g.v; throw new Error('Rien de gardé'); }
  if (g && Date.now() - g.le < duree) return g.v;
  // Trop vieille ici ; un autre onglet l'a peut-être redemandée entre-temps.
  if (g) g = await relire<T>(cle, true);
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
