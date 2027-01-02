import { kindOf } from '@/lib/youtube/errors';
import { completer, derniereHeure, estToutes, dernieres, fluxDe, jusquAuBout, lirePlaylist, ouvrirSource, ranger, rangees, sortir, toutesLesVideos, type CarteListe, type CarteVideo, type ChaineYT, type Playlist, type Rangee, type Video } from './donnees';
import type { PlaylistLue } from '../contrat';
import { DE_MEMOIRE, garder, relire } from './memoire';
import { dejaTrouvees, meme, sourcesDe, sourceSue, type Source } from './sources';
import { enLive, fiches, streamers, suit, suivies, type Streamer } from './twitch';

export type Panne = 'blocked' | 'offline' | 'missing' | 'format' | 'retry';

/** L'option Archives et l'accès à youtube.com. « demander » : allumée d'origine, mais l'accord n'a pas encore été demandé. « non » : éteinte. */
export type Etat = 'oui' | 'demander' | 'non';
class Acces {
  etat = $state<'attente' | Etat>('attente');
  /** L'extension a été mise à jour sous cette page : il faut la recharger. */
  coupee = $state(false);
  /** Monte d'un cran quand un lien est ajouté ou retiré dans les options. */
  version = $state(0);
}
export const acces = new Acces();

/** Ce qui se sait de chaque streamer pendant la visite. */
async function fiche(login: string): Promise<{ streamer?: Streamer; sources: Source[] }> {
  const streamer = (await streamers([login])).get(login);
  return { streamer, sources: streamer ? await sourcesDe(streamer) : [] };
}

/** Une chaîne, vue comme une file de playlists à peu près triée par YouTube. */
interface File {
  streamer: Streamer;
  source: Source;
  /** Rien de ce qui reste dans cette file ne devrait être plus récent que ceci. */
  borne: number;
  /** Les dernières vidéos de la chaîne, à la seconde près : tant qu'une manque, on la cherche. */
  flux: { id: string; publishedAt: number }[];
  /** L'heure de sa dernière vidéo ; absente tant que l'on n'en sait rien. */
  tete?: number;
  chaineYT?: ChaineYT;
  reste?: PlaylistLue[];
  /** Une playlist au moins mérite d'être montrée. */
  garnie?: boolean;
  /** Les dates des dernières playlists lues, et combien n'ont rien appris de neuf. */
  dates: number[];
  sec: number;
}

/**
 * Le classement de YouTube n'est pas exact : une playlist complétée avant-hier peut y suivre une autre d'il y a huit jours.
 * On continue donc tant qu'une vidéo récente du flux n'a pas été retrouvée dans une playlist, et toujours deux playlists plus loin.
 */
function borner(f: File, p: Playlist | undefined): number {
  if (!f.reste!.length) return -Infinity;
  if (!p) return f.borne;
  const dedans = new Set(p.videos.map((v) => v.id));
  const avant = f.flux.length;
  f.flux = f.flux.filter((e) => !dedans.has(e.id));
  f.sec = f.flux.length < avant ? 0 : f.sec + 1;
  f.dates.push(p.tri);
  if (f.dates.length < 3) return f.borne;
  // Six playlists sans la retrouver : cette vidéo n'est rangée nulle part.
  const cherchee = f.sec < 6 ? (f.flux[0]?.publishedAt ?? -Infinity) : -Infinity;
  return Math.min(f.borne, Math.max(cherchee, ...f.dates.slice(-2)));
}

/** Au-delà, ce serait des milliers de demandes à YouTube : la page dit combien elle en a pris. */
export const PLAFOND = 600;
/** Tant de streamers examinés à la fois ; les demandes, elles, ont leur propre mesure (pont.ts). */
const DE_FRONT = 16;
/** Tant de chaînes lues à la fois, par onglet. */
const LECTURES = 8;
/**
 * La prochaine chaîne à lire. Celles dont on connaît la fraîcheur, la plus récente d'abord, remplissent la page ; les autres disent si une plus récente se cache encore.
 * Deux places aux premières, le reste aux secondes : ni l'une ni l'autre n'attend son tour.
 */
function choisir(connues: File[], neuves: File[], enVol: Map<File, boolean>): File | undefined {
  const libre = (f: File) => !enVol.has(f);
  const deConnues = [...enVol.values()].filter((neuve) => !neuve).length;
  const connue = connues.find(libre), neuve = neuves.find(libre);
  return deConnues < 2 ? (connue ?? neuve) : (neuve ?? connue);
}
const memes = <T>(a: T[], b: T[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Examine une liste de streamers, plusieurs à la fois, sans noyer la file des demandes : les cartes déjà prêtes peuvent s'y glisser. */
async function parcourir<T>(liste: T[], faire: (x: T) => Promise<void>, continuer: () => boolean = () => true): Promise<void> {
  const reste = liste[Symbol.iterator]();
  await Promise.all(Array.from({ length: DE_FRONT }, async () => {
    for (let n = reste.next(); !n.done && continuer(); n = reste.next()) await faire(n.value);
  }));
}

/* CE QUE LA PAGE MONTRAIT À LA DERNIÈRE VISITE (4.33.0.34). Elle y revient aussitôt, le relit derrière, et le neuf s'y glisse : on n'attend plus YouTube pour revoir ce que l'on savait déjà. */
interface Ecran<T> { cartes: T[]; /** Aucune tant que toutes n'ont pas été cherchées : le compte ne vaudrait rien. */ suivies: number; trouvees: number }
type CarteRangee = Omit<CarteListe, 'playlist'> & { playlist: Rangee };
const ECRAN_VIDEOS = 'ecran:videos', ECRAN_LISTES = 'ecran:playlists';
/** En dessous, l'écran n'est pas plein : ce qui est lu se montre, sans attendre de savoir s'il y a plus récent. */
const ECRAN = 12;
/** Deux pages de vingt-quatre. */
const GARDEES = 48;
/** Une carte ne revient que si l'on suit toujours la chaîne, et si c'est toujours d'elle que l'on montrerait les archives. */
async function encoreVraies<T extends { streamer: Streamer; source: Source }>(cartes: T[]): Promise<T[]> {
  const logins = [...new Set(cartes.map((c) => c.streamer.login))].filter(suit);
  const sues = new Map(await Promise.all(logins.map(async (l) => [l, await sourceSue(l)] as const)));
  return cartes.filter((c) => sues.get(c.streamer.login) && meme(c.source, sues.get(c.streamer.login)));
}

/**
 * La page principale, qui se remplit à mesure (4.33.0.31). Tant que toutes les chaînes ne sont pas lues, elle montre les plus récentes de ce qu'elle sait, et les suivantes prennent leur place parmi elles.
 * Elle attendait auparavant qu'aucune autre chaîne ne puisse en donner une plus récente : au retour, sur 185 chaînes suivies, rien avant la dernière.
 * Une fois le classement établi, une carte montrée ne s'en va plus, même si la liste des chaînes suivies s'allonge.
 */
class Accueil {
  /** Ce que l'onglet sait, la plus récente d'abord. La page n'en pose que les `voulu` premières : le reste attend que l'on défile, ou que l'on filtre. */
  cartes = $state.raw<CarteListe[]>([]);
  videos = $state.raw<CarteVideo[]>([]);
  voulu = $state(0);
  vouluVideos = $state(0);
  /** Chaînes suivies prises en compte, dont le lien YouTube a été cherché, et trouvé. */
  suivies = $state(0);
  cherchees = $state(0);
  trouvees = $state(0);
  /** Le compte de la dernière visite, tant que celui-ci n'est pas fait. */
  connues = $state.raw<Pick<Ecran<never>, 'suivies' | 'trouvees'> | undefined>();
  /** On cherche encore les chaînes YouTube des chaînes suivies. */
  cherche = $state(false);
  occupe = $state(false);
  /** Les deux onglets se remplissent chacun de leur côté : l'un ne fait pas attendre l'autre. */
  occupeVideos = $state(false);
  fini = $state(false);
  finiVideos = $state(false);
  panne = $state<Panne | undefined>();
  /** Chaînes qui n'ont pas répondu : on le dit, plutôt que de laisser croire qu'elles n'ont rien. */
  muettes = $state.raw<{ login: string; nom: string }[]>([]);
  private vus = new Set<string>();
  private ids = new Set<string>();
  private files: File[] = [];
  private toutes: CarteListe[] = [];
  private toutesVideos: CarteVideo[] = [];
  /** Les cartes posées avant que le classement soit établi, celles dont le rang est établi, et parmi elles celles que la page a montrées. */
  private posees = new Set<string>();
  private etablies = new Set<string>();
  private montrees = new Set<string>();
  private attendVideos = new Set<File>();
  /** Les cartes de la dernière visite qui n'ont pas été relues. */
  private anciennes = new Set<string>();
  private memoire?: Promise<void>;
  private gardeLe = new Map<string, number>();
  /** Monte d'un cran quand tout est à refaire : ce qui était en route ne compte plus, et la page affichée redemande. */
  tour = $state(0);

  oublier(): void {
    this.tour++;
    this.vus.clear();
    this.ids.clear();
    this.posees.clear();
    this.etablies.clear();
    this.montrees.clear();
    this.files = [];
    this.toutes = [];
    this.toutesVideos = [];
    this.attendVideos.clear();
    this.anciennes.clear();
    this.memoire = undefined;
    this.gardeLe.clear();
    this.cartes = [];
    this.videos = [];
    this.connues = undefined;
    this.voulu = this.vouluVideos = this.suivies = this.cherchees = this.trouvees = 0;
    this.cherche = this.fini = this.finiVideos = this.occupe = this.occupeVideos = false;
    this.panne = undefined;
    this.muettes = [];
    // Ce qui était en route voit que tout est à refaire, et s'arrête.
    this.reveiller();
    this.pas = this.pasVideos = undefined;
  }

  /** Ce que la page montrait à la dernière visite. La barre, relue toutes les demi-heures, en sait souvent un peu plus. */
  private souvenir(): Promise<void> {
    const { tour } = this;
    return (this.memoire ??= (async () => {
      const [v, l, b] = await Promise.all([relire<Ecran<CarteVideo>>(ECRAN_VIDEOS, true), relire<Ecran<CarteRangee>>(ECRAN_LISTES, true), barreGardee()]);
      const [videos, listes] = await Promise.all([encoreVraies([...(b?.v.cartes ?? []), ...(v?.v.cartes ?? [])]), encoreVraies(l?.v.cartes ?? [])]);
      if (tour !== this.tour) return;
      this.toutesVideos = [...new Map(videos.map(({ streamer, source, video }) => [video.id, { streamer, source, video }])).values()];
      this.toutes = listes.map((c) => ({ ...c, playlist: sortir(c.playlist) }));
      for (const cle of [...this.toutesVideos.map((c) => c.video.id), ...this.toutes.map((c) => c.playlist.id)]) { this.anciennes.add(cle); this.posees.add(cle); }
      this.connues = [v?.v, l?.v].find((x) => x?.suivies);
    })());
  }
  /** Les cartes d'une chaîne gardées de la dernière visite et que rien n'a confirmées : elles s'en vont. */
  private lacher(login: string, video: (c: CarteVideo) => boolean, liste: (c: CarteListe) => boolean): void {
    this.toutesVideos = this.toutesVideos.filter((c) => c.streamer.login !== login || !this.anciennes.has(c.video.id) || !video(c));
    this.toutes = this.toutes.filter((c) => c.streamer.login !== login || !this.anciennes.has(c.playlist.id) || !liste(c));
  }
  /** Une fois le classement établi. À la toute première visite, sans attendre la fin : on s'en va souvent avant. */
  private aGarder(cle: string, n: number, etabli: boolean): boolean {
    const t = performance.now();
    if (etabli ? !n : n < ECRAN || !!this.connues || t - (this.gardeLe.get(cle) ?? -Infinity) < 3000) return false;
    this.gardeLe.set(cle, t);
    return true;
  }
  private enregistrer<T>(cle: string, cartes: T[]): void {
    void garder(cle, { cartes: cartes.slice(0, GARDEES), suivies: this.cherche ? 0 : this.suivies, trouvees: this.trouvees } satisfies Ecran<T>);
  }

  /** Font avancer chaque onglet d'un cran : posés le temps d'une lecture, appelés à chaque réponse. */
  private pas?: () => void;
  private pasVideos?: () => void;
  private reveiller(): void {
    this.pas?.();
    this.pasVideos?.();
  }
  /**
   * Ce que l'onglet montre de ce qu'il a lu, trié, et combien la page en pose. `limite` : rien de ce qui reste à lire, parmi les chaînes connues, ne devrait être plus récent.
   * Avant que le classement soit établi, jamais plus de cartes que demandé, et jamais moins que l'instant d'avant (`avant`), ni qu'un écran si on a de quoi le remplir : chacune qui arrive peut pousser la dernière dehors, mais aucune autre. Ensuite, celles qui se glissent parmi elles n'en chassent plus.
   */
  private visibles<T>(lues: T[], cle: (c: T) => string, heure: (c: T) => number, limite: number, voulu: number, etabli: boolean, avant: number): [T[], number] {
    const out = lues.filter((c, i) => this.etablies.has(cle(c)) || (etabli ? heure(c) >= limite : i < voulu && (i < Math.max(avant, ECRAN) || heure(c) >= limite || this.posees.has(cle(c)))));
    const n = Math.max(voulu, out.findLastIndex((c) => this.montrees.has(cle(c))) + 1);
    if (etabli) {
      this.posees.clear();
      for (const c of out) this.etablies.add(cle(c));
      for (const c of out.slice(0, n)) this.montrees.add(cle(c));
    } else for (const c of out) this.posees.add(cle(c));
    return [out, n];
  }
  private rater(login: string, e: unknown, nom = login): void {
    const k = kindOf(e);
    if (k === 'missing') return;
    this.panne = k;
    if (!this.muettes.some((x) => x.login === login)) this.muettes = [...this.muettes, { login, nom }];
  }

  private async examiner(login: string, fiche: Promise<Streamer | undefined>, tour: number): Promise<void> {
    let streamer: Streamer | undefined;
    try {
      streamer = await fiche;
      const source = streamer && (await sourcesDe(streamer))[0];
      if (tour !== this.tour) return;
      // Plus d'archives, ou celles d'une chaîne déjà là.
      if (!source || this.ids.has(source.id)) return this.lacher(login, () => true, () => true);
      this.ids.add(source.id);
      const f: File = { streamer: streamer!, source, borne: Infinity, flux: [], dates: [], sec: 0 };
      // D'une chaîne principale, seules quelques playlists comptent : ses autres vidéos ne disent rien d'elles, on les lit d'office.
      if (source.genre === 'chaine' && !source.partielle) {
        // Un flux muet laisse la borne au plus haut : la chaîne est lue quand même, et c'est là que la panne se dira.
        const flux = await fluxDe(source.id).catch(() => undefined);
        if (flux) { f.flux = flux; f.borne = f.tete = flux[0]?.publishedAt ?? 0; }
        if (tour !== this.tour) return;
        // Une vidéo que le flux ne donne plus, alors qu'il remonte jusque-là, a été retirée.
        if (flux?.length) { const la = new Set(flux.map((e) => e.id)), fin = flux.at(-1)!.publishedAt; this.lacher(login, (c) => !la.has(c.video.id) && c.video.le! >= fin, () => false); }
      }
      if (tour !== this.tour) return;
      this.trouvees++;
      this.files.push(f);
      this.attendVideos.add(f);
    } catch (e) {
      if (tour === this.tour) this.rater(login, e, streamer?.nom);
    }
  }

  /** Cherche les chaînes YouTube des chaînes suivies que l'on n'a pas encore examinées. Sans effet si une recherche tourne, ou si rien n'est nouveau. */
  private async chercher(): Promise<void> {
    if (this.cherche) return;
    const { tour } = this;
    const actif = () => tour === this.tour;
    const nouvelles = () => suivies().filter((l) => !this.vus.has(l)).slice(0, PLAFOND - this.vus.size);
    let neufs = nouvelles();
    if (!neufs.length) return;
    this.cherche = true;
    this.fini = this.finiVideos = false;
    await this.souvenir();
    if (!actif()) return;
    // Celles que la page montrait sont celles qui publient : ce qu'elles ont de neuf se voit d'abord.
    const montrees = new Set([...this.toutesVideos, ...this.toutes].map((c) => c.streamer.login));
    // La liste peut s'allonger pendant qu'on cherche : le relevé de l'extension arrive d'un bloc.
    for (; neufs.length; neufs = nouvelles()) {
      for (const l of neufs) this.vus.add(l);
      this.suivies = this.vus.size;
      const [gens, connues] = await Promise.all([fiches(neufs), Promise.all(neufs.map(dejaTrouvees))]);
      if (!actif()) return;
      // Puis celles que l'on connaît déjà : la page se remplit tout de suite.
      const rang = new Map(neufs.map((l, i) => [l, montrees.has(l) ? 0 : connues[i] ? 1 : 2]));
      await parcourir(neufs.toSorted((a, b) => rang.get(a)! - rang.get(b)!), async (l) => {
        await this.examiner(l, gens.get(l) ?? Promise.resolve(undefined), tour);
        if (!actif()) return;
        this.cherchees++;
        this.reveiller();
      }, actif);
      if (!actif()) return;
    }
    await this.rappeler(actif, tour);
    if (!actif()) return;
    this.cherche = false;
    this.reveiller();
  }
  /** Une chaîne muette a droit à un second essai, au calme. Si YouTube demande de ralentir, on n'insiste pas. */
  private async rappeler(actif: () => boolean, tour: number): Promise<void> {
    const muettes = this.muettes.map((x) => x.login);
    if (!muettes.length || this.panne === 'blocked') return;
    await new Promise((r) => setTimeout(r, 3000));
    if (!actif()) return;
    this.muettes = [];
    this.panne = undefined;
    // Celle dont seules les playlists ont manqué était déjà dans le classement : elle y rentre à neuf.
    for (const f of this.files.filter((x) => muettes.includes(x.streamer.login))) { this.ids.delete(f.source.id); this.attendVideos.delete(f); this.trouvees--; }
    this.files = this.files.filter((x) => !muettes.includes(x.streamer.login));
    const gens = await fiches(muettes);
    await parcourir(muettes, (l) => this.examiner(l, gens.get(l)!, tour), actif);
  }
  /** La liste des chaînes suivies s'est allongée depuis : on reprend où l'on en était. */
  suivre(videos: boolean): void {
    if (this.cherche || this.vus.size >= PLAFOND || !suivies().some((l) => !this.vus.has(l))) return;
    void (videos ? this.voirVideos(this.vouluVideos) : this.voir(this.voulu));
  }

  /** Ouvre la prochaine playlist d'une file, et abaisse sa borne. Les trois premières ensemble : il les faut toutes pour conclure. */
  private async avancer(f: File, tour: number): Promise<void> {
    const { login } = f.streamer;
    const poser = (p: Playlist | undefined) => {
      if (!p || tour !== this.tour) return;
      this.lacher(login, () => false, (c) => c.playlist.id === p.id);
      if (!this.toutes.some((c) => c.playlist.id === p.id)) { this.anciennes.delete(p.id); this.toutes.push({ streamer: f.streamer, source: f.source, chaineYT: f.chaineYT!, playlist: p }); }
    };
    try {
      if (!f.reste) {
        f.chaineYT = await ouvrirSource(f.source);
        f.reste = [...f.chaineYT.playlists];
        const la = new Set(f.reste.map((p) => p.id));
        if (tour === this.tour) this.lacher(login, () => false, (c) => !la.has(c.playlist.id) && !estToutes(c.playlist.id));
      }
      for (const p of await Promise.all(f.reste.splice(0, Math.max(1, 3 - f.dates.length)).map((l) => lirePlaylist(l, f.chaineYT!)))) {
        if (p) f.garnie = true;
        poser(p);
        f.borne = borner(f, p);
      }
      if (f.reste.length) return;
      f.borne = -Infinity;
      // Une chaîne de rediffusions sans playlist, ou qui n'y range que des Shorts : toutes ses vidéos en font une.
      if (!f.garnie && f.source.genre === 'chaine' && !f.source.partielle) poser(await toutesLesVideos(f.source.id));
      // Tout est lu : ce qui reste de la dernière visite n'existe plus.
      if (tour === this.tour) this.lacher(login, () => false, () => true);
    } catch (e) {
      f.borne = -Infinity;
      if (tour === this.tour) this.rater(f.streamer.login, e, f.streamer.nom);
    }
  }

  /** Sans attendre la plus lente : dès qu'une réponse arrive, une autre chaîne prend la place libre, et la page montre ce qu'elle sait. */
  async voir(combien: number): Promise<void> {
    this.voulu = Math.max(this.voulu, combien);
    void this.chercher();
    if (this.occupe) return void this.pas?.();
    this.occupe = true;
    const { tour } = this;
    await this.souvenir();
    if (tour !== this.tour) return;
    await new Promise<void>((fin) => {
      const enVol = new Map<File, boolean>();
      const pas = (this.pas = () => {
        if (tour !== this.tour) return fin();
        const ouvertes = this.files.filter((f) => f.borne > -Infinity);
        const neuves = ouvertes.filter((f) => f.borne === Infinity);
        const connues = ouvertes.filter((f) => f.borne < Infinity).sort((a, b) => b.borne - a.borne);
        const limite = connues[0]?.borne ?? -Infinity;
        this.toutes.sort((a, b) => b.playlist.tri - a.playlist.tri);
        // Seules servent celles qui peuvent encore donner une carte plus récente que la dernière demandée.
        const utiles = connues.filter((f) => f.borne > (this.toutes[this.voulu - 1]?.playlist.tri ?? -Infinity));
        const etabli = !this.cherche && !neuves.length && !utiles.length;
        const [cartes, n] = this.visibles(this.toutes, (c) => c.playlist.id, (c) => c.playlist.tri, limite, this.voulu, etabli, this.cartes.length);
        this.voulu = n;
        if (!memes(cartes, this.cartes)) this.cartes = cartes;
        if (this.aGarder(ECRAN_LISTES, cartes.length, etabli)) this.enregistrer<CarteRangee>(ECRAN_LISTES, cartes.map((c) => ({ ...c, playlist: ranger(c.playlist) })));
        for (let f; enVol.size < LECTURES && (f = choisir(utiles, neuves, enVol));) {
          const file = f;
          enVol.set(file, file.borne === Infinity);
          void this.avancer(file, tour).then(() => { enVol.delete(file); pas(); });
        }
        // Tant qu'on cherche des chaînes, on reste là : la suivante peut tout relancer.
        if (enVol.size || this.cherche) return;
        this.fini = !ouvertes.length && cartes.length <= n;
        this.pas = undefined;
        this.occupe = false;
        fin();
      });
      pas();
    });
  }

  /** Les dernières vidéos d'une chaîne. Muette, elle est nommée, et ne retient plus les autres. */
  private async lireVideos(f: File, tour: number): Promise<void> {
    let complet = true;
    const manque = (e: unknown) => { complet = false; if (tour === this.tour) this.rater(f.streamer.login, e, f.streamer.nom); };
    const vs = await dernieres(f.source, 15, manque).catch((e) => { manque(e); return []; });
    if (tour !== this.tour) return;
    this.attendVideos.delete(f);
    // Relues, celles de la dernière visite laissent leur place ; muette, la chaîne garde ce que l'on en savait.
    if (complet) this.lacher(f.streamer.login, () => true, () => false);
    for (const video of vs) if (!this.toutesVideos.some((c) => c.video.id === video.id)) { this.anciennes.delete(video.id); this.toutesVideos.push({ streamer: f.streamer, source: f.source, video }); }
  }
  async voirVideos(combien: number): Promise<void> {
    this.vouluVideos = Math.max(this.vouluVideos, combien);
    void this.chercher();
    if (this.occupeVideos) return void this.pasVideos?.();
    this.occupeVideos = true;
    const { tour } = this;
    await this.souvenir();
    if (tour !== this.tour) return;
    await new Promise<void>((fin) => {
      const enVol = new Map<File, boolean>();
      const pas = (this.pasVideos = () => {
        if (tour !== this.tour) return fin();
        const attente = [...this.attendVideos];
        const neuves = attente.filter((f) => f.tete === undefined);
        const connues = attente.filter((f) => f.tete !== undefined).sort((a, b) => b.tete! - a.tete!);
        const limite = connues[0]?.tete ?? -Infinity;
        this.toutesVideos.sort((a, b) => b.video.le! - a.video.le!);
        const utiles = connues.filter((f) => f.tete! > (this.toutesVideos[this.vouluVideos - 1]?.video.le ?? -Infinity));
        const etabli = !this.cherche && !neuves.length && !utiles.length;
        const [videos, n] = this.visibles(this.toutesVideos, (c) => c.video.id, (c) => c.video.le!, limite, this.vouluVideos, etabli, this.videos.length);
        this.vouluVideos = n;
        if (!memes(videos, this.videos)) this.videos = videos;
        if (this.aGarder(ECRAN_VIDEOS, videos.length, etabli)) this.enregistrer(ECRAN_VIDEOS, videos);
        for (let f; enVol.size < LECTURES && (f = choisir(utiles, neuves, enVol));) {
          const file = f;
          enVol.set(file, file.tete === undefined);
          void this.lireVideos(file, tour).then(() => { enVol.delete(file); pas(); });
        }
        if (enVol.size || this.cherche) return;
        this.finiVideos = !attente.length && videos.length <= n;
        this.pasVideos = undefined;
        this.occupeVideos = false;
        fin();
      });
      pas();
    });
  }
}
export const accueil = new Accueil();

/** La page d'un streamer, et la vidéo que l'on regarde. */
export class Chaine {
  streamer = $state.raw<Streamer | undefined>();
  enLive = $state(false);
  sources = $state.raw<Source[]>([]);
  yt = $state.raw<ChaineYT | undefined>();
  playlists = $state.raw<Playlist[]>([]);
  etat = $state<'charge' | 'pret' | 'inconnu' | 'sansSource' | 'panne'>('charge');
  panne = $state<Panne | undefined>();
  occupe = $state(false);
  reste = $state(0);
  /** Rien à ranger en étagères : toutes les vidéos de la chaîne, d'un seul tenant. */
  toutes = $state.raw<Playlist | undefined>();
  /** Playlists que YouTube n'a pas rendues. La page le dit, et propose de les redemander. */
  ratees = $state.raw<PlaylistLue[]>([]);
  /** Tout un lot a échoué : on attend que l'utilisateur redemande. */
  arret = $state(false);
  /** Playlists que YouTube annonce, avant même de les avoir lues. */
  annoncees = $state.raw<PlaylistLue[]>([]);
  /** Monte d'un cran quand la page a été relue : ce qu'elle montrait vient d'être remplacé. */
  relue = $state(0);
  private file: PlaylistLue[] = [];
  private tour = 0;
  /** L'âge des réponses qui suffisent : toutes, tant que la page montre ce que l'on savait. */
  private age: number | undefined;

  constructor(readonly login: string) {}

  get source(): Source | undefined {
    return this.sources[0];
  }

  /** D'abord ce que l'on savait de la chaîne, aussitôt ; puis la même page, relue sur YouTube, prend sa place. Sans étagère à montrer, devant une vidéo, rien ne presse. */
  async ouvrir(combien = 4): Promise<void> {
    void enLive(this.login).then((oui) => (this.enLive = oui), () => {});
    this.age = combien ? DE_MEMOIRE : undefined;
    const debut = this.lire(combien), { tour } = this;
    if (!combien) return void (await debut);
    const sue = await debut;
    if (tour !== this.tour) return;
    if (!sue) { this.age = undefined; return void (await this.lire(combien)); }
    const neuve = new Chaine(this.login);
    await neuve.lire(Math.max(combien, this.playlists.length));
    // Si l'on est descendu entre-temps, elle descend aussi loin.
    while (tour === this.tour && neuve.reste && !neuve.arret && neuve.playlists.length < this.playlists.length) await neuve.suite(this.playlists.length - neuve.playlists.length);
    // YouTube ou Twitch muets : ce que l'on savait reste là.
    if (tour !== this.tour || neuve.etat === 'panne') return;
    this.tour++;
    this.age = undefined;
    Object.assign(this, { streamer: neuve.streamer, sources: neuve.sources, yt: neuve.yt, annoncees: neuve.annoncees, playlists: neuve.playlists, toutes: neuve.toutes, ratees: neuve.ratees, panne: neuve.panne, arret: neuve.arret, reste: neuve.reste, file: neuve.file, occupe: neuve.occupe, etat: neuve.etat });
    this.relue++;
  }
  /** Rend faux si l'on n'a rien pu montrer de mémoire. */
  private async lire(combien: number): Promise<boolean> {
    const tour = ++this.tour;
    this.etat = 'charge';
    this.playlists = this.ratees = [];
    this.toutes = undefined;
    this.arret = false;
    this.panne = undefined;
    this.occupe = false;
    try {
      const { streamer, sources } = await fiche(this.login);
      if (tour !== this.tour) return true;
      this.streamer = streamer;
      this.sources = sources;
      if (!streamer || !sources.length) { this.etat = streamer ? 'sansSource' : 'inconnu'; return true; }
      const yt = await ouvrirSource(sources[0]!, this.age);
      if (tour !== this.tour) return true;
      this.yt = yt;
      this.annoncees = yt.playlists;
      this.file = [...yt.playlists];
      this.reste = this.file.length;
      this.etat = 'pret';
      await this.suite(combien);
      return this.age !== DE_MEMOIRE || this.playlists.length > 0 || !!this.toutes;
    } catch (e) {
      if (tour !== this.tour) return true;
      if (this.age === DE_MEMOIRE) return false;
      this.panne = kindOf(e);
      this.etat = 'panne';
    }
    return true;
  }

  /** Quelques étagères de plus. Chacune paraît dès qu'elle est lue, dans l'ordre de YouTube, sans attendre la plus longue. */
  async suite(combien = 4): Promise<void> {
    if (this.occupe || this.toutes) return;
    this.occupe = true;
    const { tour } = this;
    const yt = this.yt!;
    let vues = 0;
    while (this.file.length && vues < combien) {
      const lot = this.file.splice(0, combien - vues);
      const avant = this.playlists;
      const lues: (Playlist | null | undefined)[] = lot.map(() => undefined);
      const ratees: PlaylistLue[] = [];
      await Promise.all(lot.map(async (p, i) => {
        try {
          const l = await lirePlaylist(p, yt, this.age);
          lues[i] = l ? await jusquAuBout(l, yt, this.age).catch(() => l) : null;
          // Vide, ou faite de Shorts : le filtre ne la propose plus.
          if (!l && tour === this.tour) this.annoncees = this.annoncees.filter((x) => x.id !== p.id);
        } catch (e) {
          lues[i] = null;
          // De mémoire, une playlist jamais lue n'est pas une panne : elle vient avec la page relue.
          if (this.age !== DE_MEMOIRE && kindOf(e) !== 'missing') { ratees.push(p); if (tour === this.tour) this.panne = kindOf(e); }
        }
        if (tour !== this.tour) return;
        const trou = lues.indexOf(undefined);
        this.playlists = [...avant, ...lues.slice(0, trou < 0 ? undefined : trou).filter((x) => !!x)];
      }));
      if (tour !== this.tour) return;
      vues += this.playlists.length - avant.length;
      this.ratees = [...this.ratees, ...ratees];
      this.reste = this.file.length;
      // YouTube ne rend plus rien : insister ne ferait qu'allonger la liste des échecs.
      if (ratees.length && ratees.length === lot.length) { this.arret = true; break; }
    }
    if (!this.file.length && !this.playlists.length && !this.ratees.length && yt.id && !yt.partielle) {
      const p = await toutesLesVideos(yt.id, this.age).catch((e) => { if (this.age !== DE_MEMOIRE) this.panne = kindOf(e); });
      if (tour !== this.tour) return;
      this.toutes = p ?? undefined;
    }
    this.occupe = false;
  }

  /** Toutes ses vidéos. D'une chaîne principale, jamais : elles ne sont pas toutes des rediffusions. */
  private async toutesDe(entiere: boolean): Promise<Playlist | undefined> {
    const yt = this.yt!;
    if (!yt.id || yt.partielle) return undefined;
    const p = this.toutes ?? (await toutesLesVideos(yt.id));
    return p && (entiere ? completer(p, yt) : jusquAuBout(p, yt)).catch(() => p);
  }
  /** Redemander ce que YouTube n'a pas rendu. */
  async reprendre(): Promise<void> {
    this.file = [...this.ratees, ...this.file];
    this.ratees = [];
    this.arret = false;
    this.panne = undefined;
    this.reste = this.file.length;
    await this.suite();
  }

  /** La playlist où une vidéo est rangée, parmi celles de la page. */
  private async rangee(video: string): Promise<PlaylistLue | undefined> {
    const yt = this.yt!;
    const le = yt.id ? (await fluxDe(yt.id).catch(() => [])).find((e) => e.id === video)?.publishedAt : undefined;
    // Récente, sa date suffit : les playlists qui n'ont pas bougé depuis ne se lisent pas en entier.
    if (le) return (await rangees(this.source!, [{ id: video, titre: '', le }], this.annoncees)).get(video);
    const lues = await Promise.all(this.annoncees.slice(0, 8).map((p) => lirePlaylist(p, yt).catch(() => undefined)));
    const dedans = (p: Playlist | undefined) => !!p?.videos.some((v) => v.id === video);
    const vue = lues.find(dedans);
    if (vue) return vue;
    for (const p of lues) if (p?.suite && dedans(await completer(p, yt).catch(() => undefined))) return p;
    return undefined;
  }
  /** Une playlist précise, même si la page ne l'a pas encore atteinte. Entière quand on y cherche la place d'une vidéo ; sinon la page la déroule. */
  async trouver(liste: string | undefined, video?: string): Promise<Playlist | undefined> {
    const yt = this.yt!;
    const lire = async (p: PlaylistLue) => {
      const l = this.playlists.find((x) => x.id === p.id) ?? (await lirePlaylist(p, yt, this.age).catch((e) => { if (this.age !== DE_MEMOIRE) throw e; return lirePlaylist(p, yt); }));
      return l && (video ? completer(l, yt) : jusquAuBout(l, yt, this.age)).catch(() => l);
    };
    if (liste && estToutes(liste)) return this.toutesDe(!!video);
    if (liste) return lire(this.annoncees.find((p) => p.id === liste) ?? { id: liste, titre: '' });
    const ou = await this.rangee(video!).catch(() => undefined);
    return ou ? lire(ou) : this.toutesDe(true);
  }
}

/** Les cartes de la barre, de quelles chaînes suivies elles viennent, et combien n'ont pas répondu. */
export interface Barre { cartes: CarteVideo[]; chaines: string[]; manquees: number }
/** Une longue liste se montre en plusieurs fois : après tant de chaînes nouvelles, puis tant, puis toutes. */
const PALIERS = [0, 30, 80, 150, 300];
/** Une longue liste met près d'une minute : `montrer` reçoit l'état du moment à chaque palier, celles que l'on connaissait déjà comprises. `avant` : ce que la barre montrait. `depuis` : toutes celles mises en ligne après, même au-delà de `combien` ; « Alerte mot » n'en manque aucune. */
export async function pourLaBarre(combien: number, avant: CarteVideo[], montrer: (c: CarteVideo[]) => void, depuis = Infinity): Promise<Barre> {
  const chaines = suivies().slice(0, PLAFOND);
  const perdues = new Set<string>();
  const gens = await streamers(chaines, perdues);
  let manquees = perdues.size;
  const tetes: { streamer: Streamer; source: Source; t: number }[] = [];
  // Une vidéo rangée l'est pour de bon : on ne redemande que les autres.
  const ou = new Map(avant.flatMap((c) => (c.playlist ? [[c.video.id, c.playlist] as const] : [])));
  const ranger = async (cartes: CarteVideo[]): Promise<CarteVideo[]> => {
    const parSource = new Map<Source, Video[]>();
    for (const { source, video } of cartes) if (!ou.has(video.id)) parSource.set(source, [...(parSource.get(source) ?? []), video]);
    await parcourir([...parSource], async ([s, videos]) => { for (const [id, p] of await rangees(s, videos).catch(() => [])) ou.set(id, p); });
    return cartes.map((c) => ({ ...c, playlist: ou.get(c.video.id) }));
  };
  const tirer = async (depuis = Infinity): Promise<CarteVideo[]> => {
    const out: CarteVideo[] = [];
    // On s'arrête quand plus rien ne peut passer devant.
    for (const t of tetes.toSorted((a, b) => b.t - a.t)) {
      if (out.length >= combien && out.sort((a, b) => b.video.le! - a.video.le!)[combien - 1]!.video.le! >= t.t && t.t < depuis) break;
      for (const video of await dernieres(t.source, 5, () => manquees++).catch(() => (manquees++, []))) if (!out.some((c) => c.video.id === video.id)) out.push({ streamer: t.streamer, source: t.source, video });
    }
    out.sort((a, b) => b.video.le! - a.video.le!);
    return [...(await ranger(out.slice(0, combien))), ...out.slice(combien).filter((c) => c.video.le! > depuis)];
  };
  const connues = new Set((await Promise.all([...gens.values()].map(async (x) => ((await dejaTrouvees(x.login)) ? x : undefined)))).filter((x) => x !== undefined));
  let faites = 0;
  await parcourir([...connues, ...[...gens.values()].filter((x) => !connues.has(x))], async (streamer) => {
    try {
      const source = (await sourcesDe(streamer))[0];
      const t = source ? await derniereHeure(source) : 0;
      if (t) tetes.push({ streamer, source: source!, t });
    } catch { manquees++; }
    if (gens.size > 60 && PALIERS.includes(++faites - connues.size)) void tirer().then((c) => { if (faites < gens.size && c.length) montrer(c); });
  });
  return { cartes: await tirer(depuis), chaines, manquees };
}
/** Le « 5 » : depuis qu'une carte dit sa playlist. Le « 4 » : depuis qu'une chaîne se vérifie. */
export const CLE_BARRE = 'barre5';
export const barreGardee = async (): Promise<{ v: Barre; le: number } | undefined> => relire<Barre>(CLE_BARRE, true);
