import { barreVue, suivies } from './twitch';

/* La liste complète des chaînes suivies. L'extension la relève d'elle-même, mais après vingt secondes au moins et une fois toutes les douze heures ;
   la page Archives en a besoin maintenant : elle le demande, et dit où il en est. */
const TIMBRE = 'tse:suiviests', BAIL = 'tse:suiviesrun', ABONNEMENTS = 'tse:subsrun';
const lire = (cle: string): string => { try { return localStorage.getItem(cle) ?? ''; } catch { return ''; } };

/** Les archives ne se fondent que sur un relevé entier fait depuis leur première ouverture : la première fois, elles relisent la liste même si l'extension la croit entière. */
const VU = 'tse:archives:releve';
const depuis = (): number => {
  const d = Number(lire(VU));
  if (d) return d - 5000;
  try { localStorage.setItem(VU, String(Date.now())); } catch { return 0; }
  return Date.now();
};
/** « <lecteur>:<date>:<essais incomplets de suite> », écrit par l'extension à la fin de chaque relevé. */
const timbre = (): { le: number; entier: boolean } => { const [v, t, n] = lire(TIMBRE).split(':').map(Number); return { le: v === 1 && t ? t : 0, entier: v === 1 && !!t && n === 0 }; };
/** Un autre onglet, ou l'extension d'elle-même, relève déjà : sa liste servira. */
const tenu = (cle: string): boolean => { const t = Number(lire(cle).split(':')[1]); return t > 0 && Date.now() - t < 150_000; };
const OUVERTE = Date.now();
const depuisOuverture = (ms: number): boolean => Date.now() - OUVERTE > ms;
/** Un relevé arrêté trop tôt reprend de lui-même, de moins en moins vite, quatre fois. */
const REPRISES = [3_000, 20_000, 60_000, 300_000];
/** Sans chaîne nouvelle pendant ce temps, un relevé s'arrête : court au premier essai, puisqu'un autre suit ; long ensuite, pour une connexion lente. */
const CALME = [12_000, 30_000];
const seDeconnecte = (): boolean => !!document.querySelector('[data-a-target="login-button"]');
/** Une carte suivie dans la barre le prouve. En « Top Chaînes », la barre n'en montre aucune : le menu du compte, sans bouton de connexion, le dit aussi. */
const connecte = (): boolean => barreVue() || (depuisOuverture(6000) && !seDeconnecte() && !!document.querySelector('[data-a-target="user-menu-toggle"]'));

/** Une question au script de l'extension qui vit dans la page. */
type Reponse = { fait?: boolean; occupe?: boolean; chaines?: number; arret?: string };
const demander = (action: string, arg: object): Promise<Reponse | undefined> => new Promise((ok) => {
  const id = 4e9 + Math.floor(Math.random() * 1e9);
  const fin = (v?: Reponse) => { clearInterval(minuteur); removeEventListener('message', ecoute); ok(v); };
  // Onglet masqué, le relevé attend : ce temps-là ne compte pas.
  let patience = 150;
  const minuteur = setInterval(() => { if (!document.hidden && --patience < 0) fin(); }, 1000);
  const ecoute = (e: MessageEvent) => { if (e.source === window && e.data?.tse === 'tse-panneau-res' && e.data.id === id) fin(e.data.ok ? e.data.data : undefined); };
  addEventListener('message', ecoute);
  postMessage({ tse: 'tse-panneau-req', id, action, arg }, location.origin);
});

class Releve {
  /** `rien` : aucune chaîne suivie en vue, la session n'est peut-être pas ouverte. */
  etat = $state<'rien' | 'attente' | 'cours' | 'entiere' | 'partielle'>('rien');
  /** Twitch n'a pas fini de poser sa barre : il est trop tôt pour dire qu'aucune chaîne n'est suivie. */
  tot = $state(true);
  connues = $state(0);
  le = $state(0);
  /** Pourquoi le dernier relevé s'est arrêté trop tôt, tel que l'extension le dit. */
  arret = $state('');
  /** La lecture va reprendre toute seule. */
  bientot = $state(false);
  private essais = 0;
  private reprise = 0;

  private lireEtat(): void {
    const { le, entier } = timbre();
    this.le = le;
    this.connues = suivies().length;
    if (this.etat === 'cours') return;
    const oui = connecte();
    this.etat = entier && le >= depuis() ? 'entiere' : this.essais ? 'partielle' : oui || (this.connues && !depuisOuverture(12_000)) ? 'attente' : this.connues ? 'partielle' : 'rien';
    if (this.etat === 'entiere') this.essais = 0;
    this.bientot = this.etat === 'partielle' && oui && this.essais <= REPRISES.length;
  }
  /** Appelée chaque seconde. Sur la page Archives, le relevé part dès qu'un compte est connecté ; ailleurs, pour la barre, Twitch et les abonnements passent d'abord. */
  veiller(ailleurs = false): void {
    this.lireEtat();
    this.tot = !this.connues && !depuisOuverture(12_000) && !seDeconnecte();
    if (this.etat !== 'attente' && !(this.bientot && Date.now() >= this.reprise)) return;
    if (!connecte() || document.hidden || tenu(BAIL) || (ailleurs && (!depuisOuverture(12_000) || tenu(ABONNEMENTS)))) return;
    void this.lancer();
  }
  /** À la demande : le compte des essais repart de zéro. */
  async relever(): Promise<void> {
    if (this.etat === 'cours') return;
    this.essais = 0;
    await this.lancer();
  }
  private async lancer(): Promise<void> {
    this.etat = 'cours';
    this.bientot = false;
    const r = await demander('releverSuivies', { calme: CALME[Math.min(this.essais, CALME.length - 1)] });
    this.arret = r?.arret ?? '';
    // L'extension relevait déjà d'elle-même : ce n'est pas un essai manqué, sa liste servira.
    if (r?.occupe) this.reprise = Date.now() + 2000;
    else this.reprise = Date.now() + (REPRISES[this.essais++] ?? 0);
    // Twitch demande de se connecter : inutile d'insister.
    if (this.arret.startsWith('renvoyé')) this.essais = REPRISES.length + 1;
    this.etat = 'partielle';
    this.lireEtat();
  }
}
export const releve = new Releve();
