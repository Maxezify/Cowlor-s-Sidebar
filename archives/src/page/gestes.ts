/* Les gestes communs aux écrans. */
import { t, type Langue } from '@/lib/i18n';
import type { FailureKind } from '@/lib/youtube/errors';
import { adresse, chemin, type Route } from './route.svelte';
import { choisir, oublierSources, retirer, type Source } from './sources';
import { accueil, type Chaine } from './etat.svelte';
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
/** Sur une carte : la coche d'abord. */
export const menuCarte = (video: string, liste?: string): Choix[] => [
  { nom: t(vues.est(video) ? 'marquerNonVue' : 'marquerVue'), faire: () => vues.marquer(video, !vues.est(video)) },
  ...menuVideo(video, liste),
];
export const menuListe = (login: string, liste: string, source: Source): Choix[] => [
  { nom: t('ouvrirYT'), href: surYoutube({ liste }), faire: () => {} },
  { nom: t('copierLien'), faire: () => void copier(surYoutube({ liste })) },
  { nom: t('pasSaChaine'), faire: () => { retirer(login, source.id); accueil.oublier(); void accueil.voir(24); } },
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
export const horloge = (s: number): string => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const PANNES = { blocked: 'panneBlocked', offline: 'panneOffline', missing: 'panneMissing', format: 'panneFormat', retry: 'panneRetry' } as const satisfies Record<FailureKind, string>;
export const panne = (sorte: FailureKind, l?: Langue): string => t(PANNES[sorte], {}, l);
