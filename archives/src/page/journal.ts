/* Le carnet de l'essai n° 5 : combien de demandes par jour, combien de refus. Il reste sur cet ordinateur. */
const CLE = 'tse:archives:journal';
const REPOS = 'tse:archives:repos';
type Jour = { ok: number; echec: number; refus: number };

const lire = (cle: string): string | null => {
  try { return localStorage.getItem(cle); } catch { return null; }
};
const ecrire = (cle: string, v: string): void => {
  try { localStorage.setItem(cle, v); } catch { /* stockage plein ou refusé */ }
};
const aujourdhui = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const lireJournal = (): Record<string, Jour> => {
  try { return JSON.parse(lire(CLE) ?? '{}') ?? {}; } catch { return {}; }
};
let enAttente: Jour = { ok: 0, echec: 0, refus: 0 };
let minuteur = 0;
const verser = (): void => {
  minuteur = 0;
  const j = lireJournal();
  const jour = aujourdhui();
  const a = j[jour] ?? { ok: 0, echec: 0, refus: 0 };
  j[jour] = { ok: a.ok + enAttente.ok, echec: a.echec + enAttente.echec, refus: a.refus + enAttente.refus };
  enAttente = { ok: 0, echec: 0, refus: 0 };
  ecrire(CLE, JSON.stringify(Object.fromEntries(Object.entries(j).sort().slice(-14))));
};
export const oublierJournal = (): void => { enAttente = { ok: 0, echec: 0, refus: 0 }; try { localStorage.removeItem(CLE); } catch { /* stockage refusé */ } };
export const noterDemande = (quoi: keyof Jour): void => {
  enAttente[quoi]++;
  minuteur ||= window.setTimeout(verser, 1000);
};

/** Dix minutes sans rien demander après un refus. */
export const PAUSE = 600_000;
export const reposer = (): void => ecrire(REPOS, String(Date.now() + PAUSE));
export const reposJusqua = (): number => Number(lire(REPOS)) || 0;
