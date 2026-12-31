import { YoutubeError, type FailureKind } from '@/lib/youtube/errors';
import { YOUTUBE, type Nouvelle, type Questions } from '../contrat';
import { noterDemande, reposJusqua, reposer } from './journal';

type Attente = { ok: (v: never) => void; ko: (e: unknown) => void };

/** Le dialogue avec un cadre YouTube : un canal privé, ouvert quand le cadre se présente. */
export class Pont {
  private port?: MessagePort;
  private suivant = 1;
  private readonly attentes = new Map<number, Attente>();
  private readonly reveils: { ok: () => void; ko: (e: unknown) => void }[] = [];
  private controles = 0;
  private enControle = false;
  /** YouTube n'a rendu que des pages de contrôle : ce cadre ne servira plus. */
  refusee = false;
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
    this.refusee = true;
    reposer();
    for (const r of this.reveils.splice(0)) r.ko(enRepos());
  }

  private brancher(): void {
    this.perdre();
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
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
      const minuteur = setTimeout(() => ko(new YoutubeError('offline', 'YouTube ne répond pas')), 20_000);
      this.reveils.push({ ok: () => (clearTimeout(minuteur), ok()), ko: (e) => (clearTimeout(minuteur), ko(e)) });
      signal?.addEventListener('abort', () => (clearTimeout(minuteur), ko(signal.reason)), { once: true });
    });
  }

  async demander<M extends keyof Questions>(method: M, params: Questions[M][0], signal?: AbortSignal): Promise<Questions[M][1]> {
    signal?.throwIfAborted();
    await this.attendre(signal);
    return new Promise((resolve, reject) => {
      const id = this.suivant++;
      const minuteur = setTimeout(() => annuler(new YoutubeError('offline', 'YouTube ne répond pas')), 30_000);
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
  }
}

/* ── Le lecteur d'un pixel : il ne montre rien, il pose les questions ── */

let cache: Pont | undefined;
const lecteurCache = (): Pont => {
  if (cache?.cadre.isConnected && !cache.refusee) return cache;
  cache?.cadre.remove();
  cache?.fermer();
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

/** Cinq demandes à la fois : la page se remplit vite, sans rafale. */
const PLACES = 5;
let occupees = 0;
const file: (() => void)[] = [];
const prendre = (): Promise<void> => (occupees < PLACES ? (occupees++, Promise.resolve()) : new Promise((r) => file.push(r)));
const rendre = (): void => {
  const s = file.shift();
  if (s) s();
  else occupees--;
};

/** Trois refus de suite, et la page se tait dix minutes. */
let refus = 0;
const enRepos = (): YoutubeError | undefined => (reposJusqua() > Date.now() ? new YoutubeError('blocked', 'YouTube demande de ralentir') : undefined);

/** Une question à YouTube. */
export async function youtube<M extends keyof Questions>(method: M, params: Questions[M][0], signal?: AbortSignal): Promise<Questions[M][1]> {
  const sousTitres = method === 'transcript';
  const repos = !sousTitres && enRepos();
  if (repos) throw repos;
  // Les sous-titres ont déjà leur propre rythme, celui de Repère.
  if (!sousTitres) await prendre();
  try {
    signal?.throwIfAborted();
    for (let essai = 0; ; essai++) {
      const encore = !sousTitres && enRepos();
      if (encore) throw encore;
      try {
        const r = await lecteurCache().demander(method, params, signal);
        noterDemande('ok');
        refus = 0;
        return r;
      } catch (e) {
        if (signal?.aborted) throw e;
        const genre = e instanceof YoutubeError ? e.kind : 'offline';
        // Le silence vient d'être décidé : cette demande n'est pas partie, elle ne compte pas.
        const tue = genre === 'blocked' ? enRepos() : undefined;
        if (tue) throw tue;
        noterDemande(genre === 'blocked' ? 'refus' : 'echec');
        if (genre === 'blocked' && !sousTitres && ++refus >= 3) {
          refus = 0;
          reposer();
        }
        if (sousTitres || essai >= (genre === 'retry' ? 2 : genre === 'offline' ? 1 : 0)) throw e;
        await new Promise((r) => setTimeout(r, 400 * 2 ** essai));
      }
    }
  } finally {
    if (!sousTitres) rendre();
  }
}
