/* LE DOUBLE POINT DE VUE. Un titre nomme une autre chaîne suivie : ils ont joué ensemble, et l'archive de l'autre montre le même moment. On la trouve par sa date et par son jeu, on la prouve
   par ce qui s'y dit (calage.ts), et les deux passent côte à côte. Sans preuve, on le dit, et rien ne s'ouvre. */
import { kindOf, type FailureKind } from '@/lib/youtube/errors';
import { YOUTUBE, type Nouvelle } from '../contrat';
import { JOUR } from './calendrier';
import { ailleurs, caler, type Troncon } from './calage';
import { ficheDe, type Fiche } from './fiches';
import { fonds, jourExact, rayonJusqua, tirees, type Ancienne, type Rayon } from './fonds.svelte';
import { paroles } from './paroles';
import { pilote } from './pilote.svelte';
import { Pont } from './pont';
import { jourDe } from './textes';
import { annuaire, invites, morceaux, plat } from './titres';
import { streamers, suivies, type Streamer } from './twitch';

/** Une archive sort dans les jours qui suivent le live, rarement plus de deux semaines après l'autre. */
const FENETRE = 14 * JOUR;
/** Combien de ses vidéos on écoute avant de renoncer, et la plus courte qui vaille : celles d'un extrait monté ne se calent pas. */
const ESSAIS = 5, COURTE = 600;
/** Deux minutes communes : en deçà, il n'y a rien à regarder ensemble. */
const COMMUN = 120;

/** Trois au plus : au-delà, c'est un tournoi, et la rangée de boutons ne dit plus rien. */
const PARTENAIRES = 3;
/** Les chaînes suivies qui ont vécu ce moment : celles que le titre nomme, et celles dont un titre de ces jours-là, déjà lu, nomme celle-ci. */
export function partenaires(f: Pick<Fiche, 'login' | 'titre' | 'le' | 'duree'>): string[] {
  // Sans sa date ni sa durée, on ne saurait ni où chercher, ni quoi comparer.
  if (!f.le || !f.duree) return [];
  const { rayons } = fonds, toutes = annuaire(suivies().map((login) => ({ login, nom: rayons.find((r) => r.login === login)?.streamer.nom ?? login })));
  const proche = (v: Ancienne) => v.entre[1] - v.entre[0] < FENETRE && Math.abs(v.vers! - f.le!) < FENETRE;
  const enRetour = rayons.filter((r) => tirees(r).some(({ video: v }) => proche(v) && invites(v.titre, r.login, toutes).includes(f.login))).map((r) => r.login);
  return [...new Set([...invites(f.titre, f.login, toutes), ...enRetour])].slice(0, PARTENAIRES);
}

/** Ses vidéos qui peuvent montrer ce moment : d'abord celles qui nous nomment ou portent le même jeu, puis les plus proches en date. */
export function candidates(f: Pick<Fiche, 'login' | 'nom' | 'titre'> & { le: number }, r: Rayon): { video: Ancienne; liste?: string }[] {
  const moi = annuaire([f]), ici = new Set(morceaux(f.titre).map(plat));
  const note = (v: Ancienne) => (invites(v.titre, r.login, moi).length ? 2 : 0) + (morceaux(v.titre).some((m) => ici.has(plat(m))) ? 1 : 0);
  // « Il y a 2 mois » en couvre un entier : la sienne n'est sûre qu'à cela près.
  const loin = (v: Ancienne) => Math.max(0, Math.abs(v.vers! - f.le) - Math.min((v.entre[1] - v.entre[0]) / 2, FENETRE));
  return tirees(r).filter(({ video: v }) => (v.duree ?? 0) >= COURTE && loin(v) < FENETRE)
    .map((t) => ({ video: t.video, liste: t.liste, n: note(t.video), d: Math.abs(t.video.vers! - f.le) })).sort((a, b) => b.n - a.n || a.d - b.d).slice(0, ESSAIS).map(({ video, liste }) => ({ video, liste }));
}
/** Combien de secondes de la première se voient aussi dans la seconde. */
export const communes = (l: Troncon[], duree: number, autre: number): number => { let n = 0; for (let t = 0; t < duree; t += 10) if (ailleurs(l, t, autre) !== undefined) n += 10; return n; };

type Etat = 'rien' | 'cherche' | 'ouvert' | 'absent' | 'muette' | FailureKind;
class Double {
  etat = $state<Etat>('rien');
  /** Celui que l'on cherche, ou que l'on voit. */
  avec = $state.raw<Streamer | undefined>();
  /** Sa vidéo. */
  autre = $state.raw<Fiche | undefined>();
  /** À cet instant, sa vidéo ne montre pas la même chose. */
  dehors = $state(false);
  /** Lequel des deux on entend. */
  la = $state(false);
  /** YouTube ne laisse pas lire sa vidéo ici. */
  refus = $state(false);
  adresse = $state('');
  private troncons: Troncon[] = [];
  private arret = new AbortController();
  private pont?: Pont;
  /** La première vidéo est en lecture. */
  private marche = false;
  /** Une paire cherchée une fois ne l'est plus : ni celles que l'on a trouvées, ni les autres. */
  private sues = new Map<string, { autre: Fiche; troncons: Troncon[] } | 'absent' | 'muette'>();

  async chercher(f: Fiche, login: string): Promise<void> {
    this.fermer();
    this.arret = new AbortController();
    const { signal } = this.arret, cle = `${f.id} ${login}`;
    this.etat = 'cherche';
    // Un lecteur qui se recharge reprend son récit, et son silence.
    const pret = () => { pilote.regler('raconter', undefined); if (this.la) pilote.regler('son', { muet: true }); };
    pilote.second = { etat: (e) => { this.marche = e.marche; this.regler(e); }, pret };
    pret();
    try {
      const avec = (await streamers([login])).get(login);
      signal.throwIfAborted();
      if (!avec) { this.etat = 'absent'; return; }
      this.avec = avec;
      const su = this.sues.get(cle) ?? await this.trouver(f, avec, signal);
      signal.throwIfAborted();
      this.sues.set(cle, su);
      if (typeof su === 'string') { this.etat = su; return; }
      this.troncons = su.troncons;
      const t = ailleurs(su.troncons, pilote.temps, su.autre.duree);
      const u = new URL(`${YOUTUBE}/embed/${su.autre.id}`);
      for (const [k, v] of Object.entries({ autoplay: Number(this.marche), mute: 1, start: Math.floor(t ?? 0), rel: 0, playsinline: 1 })) u.searchParams.set(k, String(v));
      this.adresse = u.href;
      this.dehors = t === undefined;
      this.autre = su.autre;
      this.etat = 'ouvert';
    } catch (e) {
      if (!signal.aborted) this.etat = kindOf(e);
    }
  }
  private async trouver(f: Fiche, avec: Streamer, signal: AbortSignal): Promise<{ autre: Fiche; troncons: Troncon[] } | 'absent' | 'muette'> {
    const ici = await paroles(f.id, signal);
    if (!ici.texts.length) return 'muette';
    const le = await jourExact(f.id, jourDe) ?? f.le!;
    signal.throwIfAborted();
    const r = await rayonJusqua(avec, le, signal);
    for (const { video, liste } of r ? candidates({ ...f, le }, r) : []) {
      signal.throwIfAborted();
      // Une vidéo retirée n'arrête pas la recherche ; un YouTube muet, si.
      const la = await paroles(video.id, signal).catch((e) => { if (kindOf(e) === 'missing') return undefined; throw e; });
      const troncons = la ? caler(ici, la) : [];
      if (communes(troncons, f.duree!, video.duree!) >= COMMUN) return { autre: ficheDe(avec, r!.chaine, video, liste), troncons };
    }
    return 'absent';
  }
  fermer(): void {
    this.arret.abort();
    if (this.la) pilote.regler('son', { muet: false });
    pilote.second = undefined;
    this.etat = 'rien';
    this.marche = false;
    this.avec = this.autre = undefined;
    this.troncons = [];
    this.dehors = this.la = this.refus = false;
    this.adresse = '';
  }

  /** Le second cadre. Ce que le premier raconte, il s'y règle. */
  tenir(cadre: HTMLIFrameElement): () => void {
    const pont = new Pont(cadre, (n) => this.recevoir(n), () => {
      if (this.la) void pont.demander('son', { muet: false }).catch(() => {});
    });
    this.pont = pont;
    return () => {
      pont.fermer();
      if (this.pont === pont) this.pont = undefined;
    };
  }
  private recevoir(n: Nouvelle): void {
    if (n.event === 'geste') pilote.regler('marcher', { marche: n.marche });
    else if (n.event === 'refus') this.refus = true;
    else if (n.event === 'time') this.refus = false;
  }
  private regler({ time, marche, vitesse = 1 }: Extract<Nouvelle, { event: 'etat' }>): void {
    if (!this.pont?.pret || !this.autre) return;
    // Une publicité passe dans la première : la seconde l'attend, là où elle est.
    const la = time === undefined ? undefined : ailleurs(this.troncons, time, this.autre.duree);
    if (time !== undefined) this.dehors = la === undefined;
    void this.pont.demander('suivre', { time: la, marche: marche && la !== undefined, vitesse }).catch(() => {});
  }
  /** Un seul son à la fois. */
  ecouter(la: boolean): void {
    this.la = la;
    pilote.regler('son', { muet: la });
    if (this.pont?.pret) void this.pont.demander('son', { muet: !la }).catch(() => {});
  }
}
export const double = new Double();
