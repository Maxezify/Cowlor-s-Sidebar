import { YoutubeError, type FailureKind } from '@/lib/youtube/errors';
import { YOUTUBE, type Nouvelle, type Questions } from '../contrat';
import { noterDemande, PAUSE, reposJusqua, reposer } from './journal';

const muet = () => new YoutubeError('offline', 'YouTube ne répond pas');

type Attente = { ok: (v: never) => void; ko: (e: unknown) => void };

/** Le dialogue avec un cadre YouTube : un canal privé, ouvert quand le cadre se présente. */
export class Pont {
  private port?: MessagePort;
  private suivant = 1;
  private readonly attentes = new Map<number, Attente>();
  private readonly reveils: { ok: () => void; ko: (e: unknown) => void }[] = [];
  private controles = 0;
  private enControle = false;
  /** Ce cadre ne servira plus : YouTube n'a rendu que des pages de contrôle, ou rien du tout (réseau coupé, page du cadre perdue). */
  perdu = false;
  /** La dernière fois que le cadre a donné signe de vie. */
  private vu = 0;
  private readonly fin = new AbortController();

  constructor(
    readonly cadre: HTMLIFrameElement,
    private readonly surNouvelle: (n: Nouvelle) => void = () => {},
    private readonly surPret: () => void = () => {},
    /** Le lecteur caché se recharge ; celui que l'on regarde montre la page de YouTube telle quelle. */
    private readonly patient = false,
  ) {
    window.addEventListener('message', (e) => {
      // Seul NOTRE cadre, et seulement s'il montre YouTube.
      if (e.source !== cadre.contentWindow || e.origin !== YOUTUBE || e.data?.tse !== 'archives-cadre') return;
      if (e.data.muette) this.controler();
      else this.brancher();
    }, { signal: this.fin.signal });
    // Le script du cadre se présente de lui-même ; on ne l'appelle que s'il ne l'a pas fait. Une seconde présentation couperait les demandes en cours.
    cadre.addEventListener('load', () => { if (!this.port) cadre.contentWindow?.postMessage({ tse: 'archives-la' }, YOUTUBE); }, { signal: this.fin.signal });
  }

  get pret(): boolean {
    return !!this.port;
  }

  /** Deux nouveaux essais, de plus en plus espacés ; au troisième refus, on n'insiste pas. */
  private controler(): void {
    if (!this.patient) return this.surNouvelle({ event: 'refus' });
    // La même page se présente deux fois, avant et après son chargement complet : un seul refus.
    if (this.enControle) return;
    this.enControle = true;
    noterDemande('refus');
    if (++this.controles < 3) {
      setTimeout(() => { this.enControle = false; if (!this.fin.signal.aborted) this.cadre.src = `${YOUTUBE}/embed/`; }, 2000 * this.controles);
      return;
    }
    this.perdu = true;
    reposer();
    for (const r of this.reveils.splice(0)) r.ko(enRepos());
  }

  private brancher(): void {
    this.perdre();
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      this.vu = Date.now();
      if ('event' in data) return this.surNouvelle(data);
      const a = this.attentes.get(data.id);
      this.attentes.delete(data.id);
      if (!a) return;
      if ('error' in data) a.ko(new YoutubeError(data.kind as FailureKind, data.error));
      else a.ok(data.result as never);
    };
    this.cadre.contentWindow!.postMessage({ tse: 'archives-port' }, YOUTUBE, [port2]);
    this.port = port1;
    for (const r of this.reveils.splice(0)) r.ok();
    this.surPret();
  }

  /** Le cadre s'est rechargé : ses réponses en cours ne viendront plus. */
  private perdre(): void {
    this.port?.close();
    this.port = undefined;
    const perdu = new YoutubeError('offline', 'Le cadre YouTube a été rechargé');
    for (const a of [...this.attentes.values()]) a.ko(perdu);
    this.attentes.clear();
  }

  private attendre(signal?: AbortSignal): Promise<void> {
    if (this.port) return Promise.resolve();
    return new Promise((ok, ko) => {
      const minuteur = setTimeout(() => { this.perdu = true; ko(muet()); }, 20_000);
      this.reveils.push({ ok: () => (clearTimeout(minuteur), ok()), ko: (e) => (clearTimeout(minuteur), ko(e)) });
      signal?.addEventListener('abort', () => (clearTimeout(minuteur), ko(signal.reason)), { once: true });
    });
  }

  async demander<M extends keyof Questions>(method: M, params: Questions[M][0], signal?: AbortSignal): Promise<Questions[M][1]> {
    signal?.throwIfAborted();
    await this.attendre(signal);
    return new Promise((resolve, reject) => {
      const id = this.suivant++, debut = Date.now();
      // Une réponse lente n'est pas un cadre mort : il faut qu'il n'ait plus rien dit du tout.
      const minuteur = setTimeout(() => { this.perdu ||= this.vu < debut; annuler(muet()); }, 30_000);
      const annuler = (raison: unknown) => {
        this.attentes.delete(id);
        this.port?.postMessage({ id, cancel: true });
        finir();
        reject(raison);
      };
      const surArret = () => annuler(signal!.reason);
      const finir = () => {
        clearTimeout(minuteur);
        signal?.removeEventListener('abort', surArret);
      };
      signal?.addEventListener('abort', surArret, { once: true });
      this.attentes.set(id, { ok: (v) => (finir(), resolve(v)), ko: (e) => (finir(), reject(e)) });
      this.port!.postMessage({ id, method, params });
    });
  }

  fermer(): void {
    this.fin.abort();
    this.perdre();
    for (const r of this.reveils.splice(0)) r.ko(muet());
  }
}

/* ── Le lecteur d'un pixel : il ne montre rien, il pose les questions ── */

let cache: Pont | undefined;
const lecteurCache = (): Pont => {
  if (cache?.cadre.isConnected && !cache.perdu) return cache;
  fermerLecteurCache();
  const cadre = document.createElement('iframe');
  cadre.id = 'tse-archives-lecteur';
  cadre.tabIndex = -1;
  cadre.setAttribute('aria-hidden', 'true');
  cadre.title = '';
  cadre.referrerPolicy = 'strict-origin-when-cross-origin';
  // On ne lit que le texte de sa page : sans les scripts de YouTube, ni lecteur ni régie publicitaire ne se chargent pour rien.
  cadre.setAttribute('sandbox', 'allow-same-origin');
  // Et sans les témoins que YouTube a posés dans ce navigateur (Chrome ; Firefox les tient déjà à part, site par site).
  cadre.setAttribute('credentialless', '');
  cadre.src = `${YOUTUBE}/embed/`;
  cache = new Pont(cadre, undefined, undefined, true);
  (document.body ?? document.documentElement).append(cadre);
  return cache;
};
export const fermerLecteurCache = (): void => {
  cache?.cadre.remove();
  cache?.fermer();
  cache = undefined;
};

/**
 * Dix demandes à la fois tant que YouTube suit : il met un tiers de seconde à répondre, quoi qu'on lui demande, et c'est leur nombre qui fait attendre (4.33.0.34, cinq avant).
 * Au premier refus, deux ; puis une de plus toutes les vingt réponses.
 */
const PLACES = 10, PRUDENCE = 2, CONFIANCE = 20;
let places = PLACES, bonnes = 0;
let occupees = 0;
/** Ce qui donne des cartes passe devant ce qui cherche encore où est la chaîne : sinon, des dizaines de recherches retiennent les vidéos de la première trouvée. */
const MONTRE = new Set<keyof Questions>(['flux', 'liste', 'list', 'playlists']);
const file: (() => void)[] = [], presse: (() => void)[] = [];
const servir = (): void => { for (let f; occupees < places && (f = presse.shift() ?? file.shift()); f()) occupees++; };
const prendre = (method: keyof Questions): Promise<void> => new Promise((r) => { (MONTRE.has(method) ? presse : file).push(r); servir(); });
const rendre = (): void => { occupees--; servir(); };
/** YouTube a répondu, ou demandé de ralentir. */
const mesurer = (oui: boolean): void => {
  if (!oui) { places = PRUDENCE; bonnes = 0; }
  else if (places < PLACES && ++bonnes >= CONFIANCE) { places++; bonnes = 0; }
};
/** Attend que la page n'ait presque plus rien à demander : ce qui se prépare d'avance, ou se revérifie, ne passe jamais devant ce que l'on regarde. */
export async function calme(): Promise<void> {
  do await new Promise((r) => setTimeout(r, 250)); while (document.hidden || file.length || presse.length || occupees > 1);
}

/** Sans question depuis deux minutes, le lecteur caché s'en va : il tient à lui seul un processus du navigateur. La question suivante le rouvre. */
const SIESTE = 120_000;
let enVol = 0;
let sieste: ReturnType<typeof setTimeout> | undefined;

/** Trois refus de suite, et la page se tait dix minutes. Ceux des demandes parties ensemble n'en font qu'un. */
let refus = 0, refuseLe = -Infinity;
/** La recherche est ce que YouTube refuse le plus vite : au premier refus elle se tait dix minutes, elle seule. */
let sansRecherche = 0;
const enRepos = (method?: keyof Questions): YoutubeError | undefined =>
  (Math.max(reposJusqua(), method === 'cherche' ? sansRecherche : 0) > Date.now() ? new YoutubeError('blocked', 'YouTube demande de ralentir') : undefined);

/** Une question à YouTube. */
export async function youtube<M extends keyof Questions>(method: M, params: Questions[M][0], signal?: AbortSignal): Promise<Questions[M][1]> {
  const sousTitres = method === 'transcript';
  const repos = !sousTitres && enRepos(method);
  if (repos) throw repos;
  // Les sous-titres ont déjà leur propre rythme, celui de Repère.
  if (!sousTitres) await prendre(method);
  enVol++;
  clearTimeout(sieste);
  try {
    signal?.throwIfAborted();
    for (let essai = 0; ; essai++) {
      const encore = !sousTitres && enRepos(method);
      if (encore) throw encore;
      const partie = performance.now();
      try {
        const r = await lecteurCache().demander(method, params, signal);
        noterDemande('ok');
        refus = 0;
        if (!sousTitres) mesurer(true);
        return r;
      } catch (e) {
        if (signal?.aborted) throw e;
        const genre = e instanceof YoutubeError ? e.kind : 'offline';
        // Le silence vient d'être décidé : cette demande n'est pas partie, elle ne compte pas.
        const tue = genre === 'blocked' ? enRepos(method) : undefined;
        if (tue) throw tue;
        noterDemande(genre === 'blocked' ? 'refus' : 'echec');
        if (genre === 'blocked' && method === 'cherche') sansRecherche = Date.now() + PAUSE;
        else if (genre === 'blocked' && !sousTitres) {
          mesurer(false);
          if (partie > refuseLe) { refuseLe = performance.now(); refus++; }
          if (refus >= 3) {
            refus = 0;
            reposer();
          }
        }
        if (sousTitres || essai >= (genre === 'retry' ? 2 : genre === 'offline' ? 1 : 0)) throw e;
        await new Promise((r) => setTimeout(r, 400 * 2 ** essai));
      }
    }
  } finally {
    if (!--enVol) sieste = setTimeout(fermerLecteurCache, SIESTE);
    if (!sousTitres) rendre();
  }
}
