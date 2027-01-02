/* Les nombres, les dates et les comptes, dans la langue de la page. */
import { etiquette, langue, t, type Langue } from '../langues/i18n.svelte';
import { normalize } from '@/lib/text/normalize';

/** Langue demandée à YouTube pour les titres et les dates : le français, ou l'anglais. Nous savons relire ces deux-là. */
export { uiLang as LANGUE } from '../langues/i18n.svelte';

const MIN = 60_000, H = 3_600_000, J = 86_400_000;
const faits = new Map<string, Intl.RelativeTimeFormat>();
const relatif = (l: Langue, o: Intl.RelativeTimeFormatOptions = {}): Intl.RelativeTimeFormat => {
  const cle = `${l} ${o.style} ${o.numeric}`;
  if (!faits.has(cle)) faits.set(cle, new Intl.RelativeTimeFormat(etiquette(l), o));
  return faits.get(cle)!;
};

const decouper = (age: number): [number, Intl.RelativeTimeFormatUnit] => {
  if (age < H) return [Math.max(1, Math.floor(age / MIN)), 'minute'];
  if (age < J) return [Math.floor(age / H), 'hour'];
  if (age < 30 * J) return [Math.floor(age / J), 'day'];
  if (age < 365 * J) return [Math.floor(age / (30.44 * J)), 'month'];
  return [Math.floor(age / (365.25 * J)) || 1, 'year'];
};
/** « il y a 12 minutes ». */
export const ilYA = (le: number, l: Langue = langue()): string => {
  const [n, u] = decouper(Math.max(0, Date.now() - le));
  return relatif(l).format(-n, u);
};
/** L'âge arrondi que YouTube écrit, « il y a 3 ans » ou « Streamed 2 weeks ago », redit dans la langue de la page. */
const UNITES: [RegExp, Intl.RelativeTimeFormatUnit][] = [[/^sec/, 'second'], [/^min/, 'minute'], [/^h/, 'hour'], [/^(jour|day)/, 'day'], [/^(sem|week)/, 'week'], [/^mo/, 'month'], [/^(an|year)/, 'year']];
export const ageDit = (texte: string, l: Langue = langue()): string => {
  const m = texte.toLowerCase().match(/(\d+)\s+(sec|min|heure|hour|jour|day|sem|week|mois|month|an|year)/);
  const u = m && UNITES.find(([r]) => r.test(m[2]!));
  return u ? relatif(l).format(-Number(m[1]), u[1]) : texte;
};
/** « il y a 12 min », pour la barre latérale. */
export const ilYACourt = (le: number, l: Langue = langue()): string => {
  const [n, u] = decouper(Math.max(0, Date.now() - le));
  return relatif(l, { style: 'short' }).format(-n, u).replace('.', '');
};

/** « Il y a 2 ans », en tête d'une rangée. */
export const ilYAAns = (n: number, l: Langue = langue()): string => { const d = relatif(l).format(-n, 'year'); return d.charAt(0).toLocaleUpperCase(etiquette(l)) + d.slice(1); };
/** « 2 janvier », et « 2 janv. 2026 ». */
/** « 31 décembre », et « 1er janvier » en français : le navigateur l'écrit « 1 janvier ». */
export const jourDit = (le: number, l: Langue = langue()): string => new Intl.DateTimeFormat(etiquette(l), { day: 'numeric', month: 'long' }).format(le).replace(l === 'fr' ? /^1 / : /^$/, '1er ');
export const dateDite = (le: number, l: Langue = langue()): string => new Intl.DateTimeFormat(etiquette(l), { day: 'numeric', month: 'short', year: 'numeric' }).format(le);
/** « Nyxolia, Korbek et Selmie ». */
export const enumerer = (noms: string[], l: Langue = langue()): string => new Intl.ListFormat(etiquette(l)).format(noms);

const debutDuJour = (t = Date.now()): number => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const MOIS_FR = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const MOIS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** « Mise à jour hier », « Dernière modification le 12 déc. 2026 », « Updated 3 days ago » → le jour, à minuit. */
export function jourDe(maj: string | undefined, maintenant = Date.now()): number | undefined {
  if (!maj) return undefined;
  const t = maj.toLowerCase();
  const aujourdhui = debutDuJour(maintenant);
  if (/aujourd|today/.test(t)) return aujourdhui;
  if (/\bhier\b|yesterday/.test(t)) return debutDuJour(aujourdhui - J / 2);
  const il = t.match(/(\d+)\s*(jour|day)/);
  if (il) return debutDuJour(aujourdhui - Number(il[1]) * J + J / 2);
  const fr = t.match(/(\d{1,2})(?:er)?\s+([a-zéû]+)\.?\s+(\d{4})/);
  const en = t.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  const mois = fr ? MOIS_FR.findIndex((m) => fr[2]!.startsWith(m)) : en ? MOIS_EN.indexOf(en[1]!) : -1;
  if (mois < 0) return undefined;
  return new Date(Number((fr ?? en)![3]), mois, Number(fr ? fr[1] : en![2])).getTime();
}
/** Quand YouTube ne donne que le jour : « aujourd'hui », « hier », « il y a 3 jours ». */
export const parJour = (jour: number, l: Langue = langue()): string => {
  const n = Math.round((debutDuJour() - jour) / J);
  if (n < 30) return relatif(l, { numeric: 'auto' }).format(-Math.max(0, n), 'day');
  const [k, u] = decouper(Date.now() - jour);
  return relatif(l).format(-k, u);
};

const nombre = (n: number, l: Langue = langue()): string => new Intl.NumberFormat(etiquette(l)).format(n);
export const abrege = (n: number): string => new Intl.NumberFormat(etiquette(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const compare = (a: string, b: string): number => a.localeCompare(b, etiquette());
/** « 1 964 vidéos », ou « plus de 100 vidéos » tant que YouTube n'a pas donné le total. */
export const combien = (p: { nombre?: number; videos: unknown[]; suite?: string; encore?: string }, l: Langue = langue()): string =>
  p.nombre === undefined && (p.suite || p.encore) ? t('plusDeVideos', { n: p.videos.length }, l) : t('nVideos', { n: p.nombre ?? p.videos.length }, l);
/** « 21/24 vidéos vues », quand toute la playlist est connue : sur une partie, le compte serait faux. Rien tant qu'aucune n'est vue. */
export const avancee = (p: { videos: unknown[]; suite?: string; encore?: string }, vues: number): string =>
  vues && !p.suite && !p.encore ? t('videosVues', { fait: vues, n: p.videos.length }) : '';
/** Les listes que YouTube tient lui-même n'ont pas de titre à elles : ses directs passés, et tout ce qu'une chaîne publie. */
export const nomListe = (p: { id: string; titre: string }): string => (p.id.startsWith('UULV') ? t('directs') : p.id.startsWith('UU') ? t('toutesVideos') : p.titre);
/** 208 → « 3 min 28 s ». */
export const tempsDit = (secondes: number, l: Langue = langue()): string => {
  const dire = (n: number, unit: string) => new Intl.NumberFormat(etiquette(l), { style: 'unit', unit, unitDisplay: 'short' }).format(n);
  const s = Math.round(secondes), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = h ? 0 : s % 60;
  return [h && dire(h, 'hour'), m && dire(m, 'minute'), (r || !(h || m)) && dire(r, 'second')].filter(Boolean).join(' ');
};
/** 3723 → « 1:02:03 ». */
export const horloge = (s: number): string => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
