/* Les gestes communs aux écrans. */
import { t, type Langue } from '../langues/i18n.svelte';
import type { FailureKind } from '@/lib/youtube/errors';
import { adresse, chemin, type Route } from './route.svelte';
import { choisir, oublierSources, retirer, type Source } from './sources';
import type { Chaine } from './etat.svelte';
import { ouvrirFiche, type Fiche } from './fiches';
import { plusTard } from './plustard.svelte';
import { reprises } from './reprises.svelte';
import { vues } from './vues.svelte';
import type { Choix } from '../ecrans/Menu.svelte';

export const surYoutube = (o: { video?: string; liste?: string; chaine?: string; t?: number }): string => {
  // Les listes que YouTube tient lui-même ont leur onglet : c'est lui qu'on ouvre.
  if (o.liste?.startsWith('UU') && !o.video) return `https://www.youtube.com/channel/UC${o.liste.replace(/^UU(L[FV])?/, '')}/${o.liste.startsWith('UULV') ? 'streams' : 'videos'}`;
  const u = new URL(o.video ? 'https://www.youtube.com/watch' : o.liste ? 'https://www.youtube.com/playlist' : `https://www.youtube.com/channel/${o.chaine}`);
  if (o.video) u.searchParams.set('v', o.video);
  if (o.liste) u.searchParams.set('list', o.liste);
  if (o.t) u.searchParams.set('t', `${Math.floor(o.t)}s`);
  return u.href;
};
export const copier = (texte: string): Promise<boolean> => navigator.clipboard.writeText(texte).then(() => true, () => false);

export const menuVideo = (video: string, liste?: string): Choix[] => [
  { nom: t('ouvrirYT'), href: surYoutube({ video, liste }), faire: () => {} },
  { nom: t('copierLien'), faire: () => void copier(surYoutube({ video })) },
];
export const lectureDe = (f: Fiche): Extract<Route, { vue: 'lecture' }> => ({ vue: 'lecture', login: f.login, liste: f.liste, video: f.id });
/** Sur une carte : ce que l'on en fait d'abord, puis les liens. */
export const menuCarte = (f: Fiche): Choix[] => [
  { nom: t(plusTard.a(f.id) ? 'plusTardOter' : 'plusTard'), faire: () => plusTard.basculer(f) },
  ...(reprises.de(f.id) ? [{ nom: t('depuisDebut'), faire: () => { ouvrirFiche(f); chemin.aller({ ...lectureDe(f), t: 0 }); } }] : []),
  { nom: t(vues.est(f.id) ? 'marquerNonVue' : 'marquerVue'), faire: () => vues.marquer(f.id, !vues.est(f.id)) },
  ...menuVideo(f.id, f.liste),
];
export const menuListe = (login: string, liste: string, source: Source): Choix[] => [
  { nom: t('ouvrirYT'), href: surYoutube({ liste }), faire: () => {} },
  { nom: t('copierLien'), faire: () => void copier(surYoutube({ liste })) },
  { nom: t('pasSaChaine'), faire: () => retirer(login, source.id) },
];
export async function changerSource(c: Chaine, id: string): Promise<void> {
  choisir(c.login, id);
  await c.ouvrir();
}
export async function reprendre(c: Chaine): Promise<void> {
  await oublierSources(c.login);
  await c.ouvrir();
}
export const lien = (r: Route) => ({ href: adresse(r), onclick: chemin.clic(r) });
/** Appelle `f` quand l'élément arrive à l'écran, avec un peu d'avance. */
export const enVue = (f: () => void) => (el: HTMLElement): (() => void) => {
  const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && f(), { rootMargin: '600px 0px' });
  o.observe(el);
  return () => o.disconnect();
};
const PANNES = { blocked: 'panneBlocked', offline: 'panneOffline', missing: 'panneMissing', format: 'panneFormat', retry: 'panneRetry' } as const satisfies Record<FailureKind, string>;
export const panne = (sorte: FailureKind, l?: Langue): string => t(PANNES[sorte], {}, l);
