/* Sauter les pauses : quand plus personne ne parle, la lecture reprend juste avant la voix suivante. Tout vient des sous-titres de YouTube. */
import type { Transcript } from '@/lib/types';
import { t as texte } from '../langues/i18n.svelte';
import { paroles } from './paroles';
import { pilote } from './pilote.svelte';
import { tempsDit } from './textes';
import { SAUT } from './vues.svelte';

/** D'où à où sauter, en secondes. */
export interface Pause { de: number; a: number }
/** La musique n'est la voix de personne ; un rire, un cri ou un mot masqué, si. */
const MUSIQUE = /\[\s*(?:m[uú]si[ckq]|muzyka|музыка|音楽|音乐|音樂)[^\]]*\]|♪/giu;
/**
 * YouTube dit quand une ligne commence, jamais quand elle finit, et une ligne peut cacher un silence en son milieu. Sur douze heures de vraies vidéos
 * relues mot à mot, le plus long durait dix-sept secondes : on en laisse donc passer dix-huit, et davantage après une longue ligne.
 */
const ATTENTE = 18, PAR_MOT = 0.5;
/** On revient deux secondes avant la voix ; et pour moins de quinze secondes gagnées, on ne saute pas. */
const AVANT = 2, GAIN = 15;
/** Une ligne sur dix n'est que de la musique : c'est elle que l'on écoute, et les silences en font partie. */
const MUSICALE = 0.1;

const voix = (ligne: string): string[] => ligne.replace(MUSIQUE, ' ').match(/[^\s.,!?>–—-]+/gu) ?? [];
export function pausesDe({ starts, texts }: Pick<Transcript, 'starts' | 'texts'>): Pause[] | 'musique' {
  const dites = starts.map((de, i) => ({ de, mots: voix(texts[i]!).length })).filter((l) => l.mots);
  if (starts.length && starts.length - dites.length >= starts.length * MUSICALE) return 'musique';
  const out: Pause[] = [];
  dites.forEach((l, i) => {
    const avant = dites[i - 1], a = l.de - AVANT, de = avant ? avant.de + Math.max(ATTENTE, avant.mots * PAR_MOT + AVANT) : 0;
    if (a - de >= GAIN) out.push({ de, a });
  });
  return out;
}

const CLE = 'tse:archives:pauses';
/** Le message reste le temps de se raviser ; et revenir en arrière d'aussi peu, à la main, c'est vouloir la voir. */
const RESTE = 20;
class Pauses {
  /** Le choix vaut pour toutes les vidéos, jusqu'à ce qu'on le retire. */
  oui = $state((() => { try { return localStorage.getItem(CLE) === 'oui'; } catch { return false; } })());
  etat = $state<'rien' | 'lit' | 'pret' | 'musique' | 'muette' | 'panne'>('rien');
  liste = $state.raw<Pause[]>([]);
  /** Celle que l'on vient de passer. */
  passee = $state.raw<Pause | undefined>();
  private video = '';
  private arret = new AbortController();
  private avant = -1;
  /** Celles où l'on est revenu : on veut les voir. */
  private voulues = new Set<number>();
  /** L'option vient d'être allumée, ou la vidéo de s'ouvrir : si l'on est déjà dans une pause, on en sort. */
  private presse = false;

  basculer(): void {
    this.oui = this.presse = !this.oui;
    try { localStorage.setItem(CLE, this.oui ? 'oui' : 'non'); } catch { /* le choix tient jusqu'à la fin de la page */ }
    this.passee = undefined;
    if (this.oui && this.video) this.lire();
  }
  /** La vidéo que l'on ouvre. `ici` : à un instant que l'on a choisi, et où l'on reste. */
  ouvrir(video: string, ici: boolean): void {
    this.fermer();
    this.video = video;
    this.presse = !ici;
    if (this.oui) this.lire();
  }
  fermer(): void {
    this.arret.abort();
    this.video = '';
    this.liste = [];
    this.etat = 'rien';
    this.passee = undefined;
    this.voulues.clear();
    this.avant = -1;
    this.presse = false;
  }
  lire(): void {
    if (this.etat === 'lit' || this.etat === 'pret') return;
    this.arret = new AbortController();
    const { signal } = this.arret;
    this.etat = 'lit';
    paroles(this.video, signal).then((p) => {
      if (signal.aborted) return;
      const l = pausesDe(p);
      this.liste = l === 'musique' ? [] : l;
      this.etat = l === 'musique' ? 'musique' : p.texts.length ? 'pret' : 'muette';
    }, () => { if (!signal.aborted) this.etat = 'panne'; });
  }
  /** Une position du lecteur, pendant la lecture normale. */
  suivre(t: number): void {
    const { avant, passee } = this;
    this.avant = t;
    if (passee) {
      const revenu = avant >= passee.a - 1 && t < passee.a - 1;
      if (revenu && t > passee.de - RESTE) this.voulues.add(passee.de);
      if (revenu || t > passee.a + RESTE) this.passee = undefined;
    }
    if (!this.oui || this.etat !== 'pret') return;
    const { presse } = this;
    this.presse = false;
    // On saute en arrivant dans une pause, pas quand on va soi-même y regarder.
    const arrive = t > avant && t - avant < SAUT;
    const p = this.liste.find((x) => t >= x.de && t < x.a - 1 && (presse || (arrive && avant < x.de)) && !this.voulues.has(x.de));
    if (!p) return;
    this.passee = p;
    pilote.commander('play', { time: p.a, dit: texte('pausePassee', { duree: tempsDit(p.a - p.de) }) });
  }
  revenir(): void {
    const p = this.passee;
    if (!p) return;
    this.voulues.add(p.de);
    this.passee = undefined;
    pilote.commander('play', { time: p.de });
  }
}
export const pauses = new Pauses();
