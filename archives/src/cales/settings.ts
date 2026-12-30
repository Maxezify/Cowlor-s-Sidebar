/* Les réglages de Repère, gardés avec ceux de l'extension : dans la mémoire de twitch.tv. */
import { DEFAULTS, type Settings } from '../../repere/lib/settings';
export * from '../../repere/lib/settings';

const CLE = 'tse:repere';
const GARDES = ['captions', 'whole', 'fuzzy', 'translate', 'near', 'lead'] as const;
const lire = (): Partial<Settings> => {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) ?? '{}') ?? {};
    return Object.fromEntries(GARDES.filter((k) => typeof d[k] === typeof DEFAULTS[k]).map((k) => [k, d[k]]));
  } catch {
    return {};
  }
};
export const loadSettings = async (): Promise<Settings> => ({ ...DEFAULTS, ...lire() });
export const saveSettings = async (patch: Partial<Settings>): Promise<void> => {
  const garde = Object.fromEntries(Object.entries(patch).filter(([k]) => (GARDES as readonly string[]).includes(k)));
  if (!Object.keys(garde).length) return;
  try { localStorage.setItem(CLE, JSON.stringify({ ...lire(), ...garde })); } catch { /* stockage refusé */ }
};
export function onSettings(listener: (patch: Partial<Settings>) => void): () => void {
  const f = (e: StorageEvent) => { if (e.key === CLE) listener({ ...DEFAULTS, ...lire() }); };
  addEventListener('storage', f);
  return () => removeEventListener('storage', f);
}
