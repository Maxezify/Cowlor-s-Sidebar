/* Les textes des archives et de Repère, dans les douze langues de l'extension. */
import type { Settings } from '@/lib/settings';
import { toYoutubeLanguage } from '@/lib/youtube/languages';
import de from './de.json';
import en from './en.json';
import es from './es.json';
import es_419 from './es_419.json';
import fr from './fr.json';
import it from './it.json';
import ja from './ja.json';
import pl from './pl.json';
import pt_BR from './pt_BR.json';
import pt_PT from './pt_PT.json';
import ru from './ru.json';
import zh_CN from './zh_CN.json';

const TABLES = { de, en, es, es_419, fr, it, ja, pl, pt_BR, pt_PT, ru, zh_CN };
export type Langue = keyof typeof TABLES;
export type Cle = keyof typeof fr;
export type Valeurs = Record<string, string | number>;

/** « pt-BR » → pt_BR. Rien pour une langue que l'extension ne parle pas : à Taïwan et à Hong Kong, le chinois n'est pas simplifié. */
export function langueDe(code: string | null | undefined): Langue | undefined {
  const c = String(code ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(c)) return undefined;
  const base = c.split('-')[0]!;
  if (base === 'es') return c === 'es' || c === 'es-es' ? 'es' : 'es_419';
  if (base === 'pt') return c === 'pt' || c === 'pt-br' ? 'pt_BR' : 'pt_PT';
  if (base === 'zh') return 'zh_CN';
  return (['de', 'en', 'fr', 'it', 'ja', 'pl', 'ru'] as const).find((l) => l === base);
}

/** Le titre que Twitch donne aux chaînes suivies : la même preuve que le reste de l'extension, avant ce que la page déclare. */
const LIBELLES: [string, Langue][] = [
  ['Chaînes suivies', 'fr'], ['Followed Channels', 'en'], ['Kanäle, denen du folgst', 'de'], ['Canales que sigues', 'es'], ['Canais seguidos', 'pt_BR'], ['Canais que segues', 'pt_PT'],
];
function lire(): Langue {
  const page = globalThis.document;
  const declaree = langueDe(page?.documentElement.lang);
  const vue = page && LIBELLES.find(([t]) => page.querySelector(`[aria-label="${t}"]`))?.[1];
  // Le même titre sert à l'Espagne et à l'Amérique latine : seule la page dit laquelle.
  if (vue === 'es' && declaree?.startsWith('es')) return declaree;
  return vue ?? declaree ?? 'en';
}

const depart = lire();
let courante = $state<Langue>(depart);
export const langue = (): Langue => courante;
/** « pt_BR » → « pt-BR », pour les dates et les nombres. */
export const etiquette = (l: Langue = courante): string => l.replace('_', '-');

/** Ce que Repère demande à YouTube, et ce qu'il sait relire de ses dates : le français, ou l'anglais. */
export let uiLang: 'fr' | 'en' = depart === 'fr' ? 'fr' : 'en';
/** Twitch pose sa langue après coup : relue pendant que la page se construit. Vrai si elle a changé. */
export function actualiser(): boolean {
  const l = lire();
  if (l === courante) return false;
  courante = l;
  uiLang = l === 'fr' ? 'fr' : 'en';
  return true;
}

const garde = <T>(faire: (l: Langue) => T): ((l: Langue) => T) => {
  const faits = new Map<Langue, T>();
  return (l) => { if (!faits.has(l)) faits.set(l, faire(l)); return faits.get(l)!; };
};
const nombresDe = garde((l) => new Intl.NumberFormat(etiquette(l)));
const reglesDe = garde((l) => new Intl.PluralRules(etiquette(l)));
const nomsDe = garde((l) => new Intl.DisplayNames([etiquette(l)], { type: 'language' }));

/** `{n}` insère une valeur ; `{n|un|plusieurs}`, ou `{n|un|quelques|beaucoup}` en polonais et en russe, choisit selon le nombre. */
export function fill(modele: string, valeurs: Valeurs, l: Langue = courante): string {
  return modele.replace(/\{(\w+)((?:\|[^|}]*)*)\}/g, (tout, nom: string, formes: string) => {
    const v = valeurs[nom];
    if (v === undefined) return tout;
    if (!formes) return typeof v === 'number' ? nombresDe(l).format(v) : v;
    const f = formes.slice(1).split('|');
    const r = reglesDe(l).select(Number(v));
    return r === 'one' ? f[0]! : f.length > 2 && r === 'few' ? f[1]! : f.at(-1)!;
  });
}
/** Repère a des écrans que l'on n'ouvre pas ici, sa bibliothèque et ses exports : leurs textes ne sont pas livrés. */
type Ailleurs = 'scopeLibrary' | `csv${string}`;
export const t = (cle: Cle | Ailleurs, valeurs: Valeurs = {}, l: Langue = courante): string => fill(TABLES[l][cle as Cle] ?? '', valeurs, l);

/** Langue de l'utilisateur, sans la région : celle de ses mots et des modèles d'IA. */
export const ownLanguage = (): string => courante.split('_')[0]!;
export const captionLanguage = (settings: Pick<Settings, 'captions'>): string => settings.captions || (toYoutubeLanguage(etiquette()) ?? 'en');
export function languageName(code: string): string {
  try { return nomsDe(courante).of(code) ?? code; } catch { return code; }
}
