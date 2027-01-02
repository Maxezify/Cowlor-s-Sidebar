/* Les adresses des archives : /directory?tse=archives, et des paramètres lus par leur nom. Le premier onglet n'a pas besoin du sien. */
const ONGLETS = ['favoris', 'videos', 'playlists', 'jeux', 'decouvrir', 'liste'] as const;
export type OngletArchives = (typeof ONGLETS)[number];
export type Route =
  /** `jeu` : dans « Par jeu », un seul, par son identifiant chez Twitch. */
  | { vue: 'archives'; onglet: OngletArchives; jeu?: string }
  | { vue: 'chaine'; login: string; liste?: string }
  /** `t` : à cette seconde, et non là où l'on en était. `file` : la suite est celle de « À regarder plus tard ». */
  | { vue: 'lecture'; login?: string; liste?: string; video: string; t?: number; file?: boolean };

const RE = { login: /^[a-z0-9_]{1,25}$/, liste: /^[A-Z]{2}[\w-]{8,60}$/, video: /^[\w-]{11}$/ };

export function lireRoute(href: string): Route | undefined {
  const u = new URL(href);
  if (u.pathname.replace(/\/$/, '') !== '/directory' || u.searchParams.get('tse') !== 'archives') return undefined;
  const p = (k: string, re: RegExp) => { const v = u.searchParams.get(k); return v && re.test(v) ? v : undefined; };
  const login = p('chaine', RE.login), liste = p('liste', RE.liste), video = p('video', RE.video), t = p('t', /^\d{1,6}$/);
  if (video) return { vue: 'lecture', login, liste, video, t: t ? Number(t) : undefined, file: u.searchParams.get('suite') === 'liste' || undefined };
  if (login) return { vue: 'chaine', login, liste };
  const onglet = ONGLETS.find((o) => o === u.searchParams.get('onglet')) ?? 'favoris', jeu = onglet === 'jeux' ? p('jeu', /^\d{1,12}$/) : undefined;
  return { vue: 'archives', onglet, ...(jeu && { jeu }) };
}
export function adresse(r: Route): string {
  const q = new URLSearchParams({ tse: 'archives' });
  if (r.vue === 'archives' && r.onglet !== 'favoris') q.set('onglet', r.onglet);
  if (r.vue === 'archives' && r.jeu) q.set('jeu', r.jeu);
  if (r.vue !== 'archives') {
    if (r.login) q.set('chaine', r.login);
    if (r.liste) q.set('liste', r.liste);
  }
  if (r.vue === 'lecture') {
    q.set('video', r.video);
    if (r.t !== undefined) q.set('t', String(r.t));
    if (r.file) q.set('suite', 'liste');
  }
  return `/directory?${q}`;
}

class Chemin {
  route = $state.raw<Route | undefined>(lireRoute(location.href));
  private vu = location.href;
  /** Où en était chaque écran, pour y revenir au même endroit. */
  readonly hauteurs = new Map<string, number>();

  /** L'adresse a pu changer sans nous : Twitch navigue sans recharger la page. */
  relire = (): void => {
    if (location.href === this.vu) return;
    this.vu = location.href;
    this.route = lireRoute(location.href);
  };
  aller(r: Route, remplacer = false): void {
    const url = adresse(r);
    // Hors de nos pages, un chargement complet : le direct en cours se tait, et Twitch repart d'une page saine.
    if (!this.route) return void location.assign(url);
    history[remplacer ? 'replaceState' : 'pushState']({ tse: 'archives' }, '', url);
    this.vu = location.href;
    this.route = r;
  }
  /** Un clic ordinaire reste dans la page ; Ctrl, Maj ou le bouton du milieu gardent leur sens. */
  clic = (r: Route) => (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    this.aller(r);
  };
  suivre(): void {
    addEventListener('popstate', this.relire);
    (globalThis as { navigation?: EventTarget }).navigation?.addEventListener('currententrychange', () => queueMicrotask(this.relire));
    setInterval(this.relire, 400);
  }
}
export const chemin = new Chemin();
