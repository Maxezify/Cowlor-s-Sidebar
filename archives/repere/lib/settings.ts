/** Les réglages de Repère, gardés avec ceux de l'extension : dans la mémoire de twitch.tv. */
export interface Settings {
  whole: boolean;
  fuzzy: boolean;
  translate: boolean;
  /** Secondes entre deux mots ; 0 pour toute la vidéo. */
  near: number;
}

const DEFAULTS: Settings = { whole: false, fuzzy: false, translate: false, near: 30 };
const CLE = 'tse:repere';

export function loadSettings(): Settings {
  let gardes: Record<string, unknown> = {};
  try { gardes = JSON.parse(localStorage.getItem(CLE) ?? '{}') ?? {}; } catch { /* stockage refusé, ou abîmé */ }
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, typeof gardes[k] === typeof v ? gardes[k] : v])) as unknown as Settings;
}
export function saveSettings(settings: Settings): void {
  try { localStorage.setItem(CLE, JSON.stringify(settings)); } catch { /* stockage refusé */ }
}
/** Un autre onglet les a changés. */
export function onSettings(listener: (settings: Settings) => void): void {
  addEventListener('storage', (e) => { if (e.key === CLE) listener(loadSettings()); });
}
