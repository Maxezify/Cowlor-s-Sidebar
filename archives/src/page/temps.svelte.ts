/* « J'ai 45 min » : le temps que l'on a devant soi. Le choix tient d'un onglet à l'autre, et quand on revient d'une vidéo. */
import { etiquette } from '../langues/i18n.svelte';
import { reprises } from './reprises.svelte';

/** En minutes. */
export const TEMPS = [15, 30, 45, 60, 90, 120, 180, 240];
class Temps {
  /** Zéro : tout le temps qu'il faut. */
  minutes = $state(0);
  /** D'une vidéo commencée, c'est ce qui reste qui compte. Sans durée connue, rien ne dit qu'elle tient. */
  tient = (v: { id: string; duree?: number }): boolean => !this.minutes || (!!v.duree && v.duree - (reprises.de(v.id)?.t ?? 0) <= this.minutes * 60);
}
export const temps = new Temps();
/** 45 → « 45 min », 90 → « 1 h 30 min ». */
export const dureeDite = (minutes: number): string => {
  const dire = (n: number, unit: 'hour' | 'minute') => new Intl.NumberFormat(etiquette(), { style: 'unit', unit, unitDisplay: 'short' }).format(n);
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && dire(h, 'hour'), m && dire(m, 'minute')].filter(Boolean).join(' ');
};
