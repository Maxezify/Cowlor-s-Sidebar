import { t } from '@/lib/i18n';
import { acces } from './etat.svelte';
import { demanderAcces, refuser } from './fond';

/* La première fois, l'accès à YouTube se propose dans la bulle de bienvenue de l'extension. Chez ceux qui l'ont déjà
   refermée un jour, la proposition a sa propre bulle, au même endroit. Un accord allume les archives ; la croix,
   « Non merci » ou un refus au navigateur les éteignent, et l'option les rallume. */

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, ...enfants: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = classe;
  e.append(...enfants);
  return e;
};

let bloc: HTMLElement | undefined;
let seule: HTMLElement | undefined;
/** La proposition a été montrée dans la bulle de bienvenue : si celle-ci se referme, c'est une réponse. */
let montree = false;
let attend = false;
let dit = false;

const bienvenueVue = (): boolean => { try { return localStorage.getItem('tse:roue') === 'vu'; } catch { return true; } };
const ranger = (): void => {
  bloc?.remove();
  seule?.remove();
  bloc = seule = undefined;
  montree = dit = false;
};
const eteindre = (): void => {
  dit = true;
  bloc?.replaceChildren(el('p', 'tse-bulle-texte', t('desactivees')));
  if (seule) setTimeout(ranger, 9000);
  refuser();
};
const autoriser = async (): Promise<void> => {
  if (attend) return;
  attend = true;
  const oui = await demanderAcces();
  attend = false;
  if (acces.coupee) return void bloc?.replaceChildren(el('p', 'tse-bulle-texte', t('coupee')), el('div', 'ta-bulle-choix', bouton(t('rechargerPage'), () => location.reload(), true)));
  // Sans réponse, la question est partie dans son propre onglet : c'est lui qui conclura.
  if (oui === false) eteindre();
};
const bouton = (texte: string, clic: () => void, fort = false): HTMLButtonElement => {
  const b = el('button', `ta-bulle-bouton${fort ? ' ta-bulle-bouton--fort' : ''}`, texte);
  b.type = 'button';
  b.addEventListener('click', clic);
  return b;
};
const proposer = (titre: boolean): HTMLElement =>
  el('div', titre ? 'ta-bulle ta-bulle--jointe' : 'ta-bulle', ...(titre ? [el('p', 'tse-bulle-titre', t('bulleTitre'))] : []), el('p', 'tse-bulle-texte', t('bulleTexte')),
    el('div', 'ta-bulle-choix', bouton(t('autoriser'), () => void autoriser(), true), bouton(t('nonMerci'), eteindre)));

function aSoi(): HTMLElement {
  const croix = el('button', 'tse-bulle-croix', '×');
  croix.type = 'button';
  croix.title = t('fermer');
  croix.setAttribute('aria-label', t('fermer'));
  croix.addEventListener('click', () => { const repondu = dit; ranger(); if (!repondu) refuser(); });
  const fleche = el('span', 'tse-bulle-fleche');
  fleche.setAttribute('aria-hidden', 'true');
  const pastille = el('span', 'tse-bulle-pastille', '▶');
  pastille.setAttribute('aria-hidden', 'true');
  bloc = proposer(false);
  const b = el('div', 'tse-bulle', fleche, el('div', 'tse-bulle-tete', pastille, el('p', 'tse-bulle-titre', t('bulleNouveau')), croix), bloc);
  b.id = 'tse-bulle-archives';
  b.setAttribute('role', 'status');
  return b;
}
/** Sous la roue, alignée sur la barre : la place de la bulle de bienvenue. */
function placer(b: HTMLElement, r: DOMRect): void {
  const gauche = Math.max(8, Math.min(document.querySelector('#side-nav')?.getBoundingClientRect().left ?? r.left, innerWidth - b.offsetWidth - 8));
  const poser = (e: HTMLElement, cle: 'left' | 'top', n: number) => { const v = `${Math.round(n)}px`; if (e.style[cle] !== v) e.style[cle] = v; };
  poser(b, 'left', gauche);
  poser(b, 'top', r.bottom + 10);
  poser(b.querySelector<HTMLElement>('.tse-bulle-fleche')!, 'left', Math.max(14, Math.min(b.offsetWidth - 26, r.left + r.width / 2 - gauche - 6)));
}

export const bulle = {
  /** Twitch a changé de langue : la question se repose dans la sienne, au même endroit. */
  retraduire(): void {
    if (dit || attend) return;
    bloc?.remove();
    seule?.remove();
    bloc = seule = undefined;
  },
  tenir(): void {
    if (attend) return;
    if (acces.etat !== 'demander' && !dit) { if (bloc) ranger(); return; }
    if (acces.etat === 'oui') return ranger();
    const bienvenue = document.getElementById('tse-bulle');
    if (bienvenue && !seule) {
      if (dit && !bloc) return;
      bloc ??= proposer(true);
      if (bloc.parentElement !== bienvenue) bienvenue.append(bloc);
      montree = true;
      return;
    }
    if (montree) {
      if (!bienvenueVue()) return;
      const repondu = dit;
      ranger();
      if (!repondu) refuser();
      return;
    }
    if (!bienvenueVue()) return;
    const r = document.getElementById('tse-roue')?.getBoundingClientRect();
    // Barre repliée, ou voile encore baissé : la roue ne se voit pas, la bulle attend.
    if (!r?.width || document.body.classList.contains('tse-loading')) return void seule?.remove();
    if (dit && !seule) return;
    seule ??= aSoi();
    if (!seule.isConnected) document.body.append(seule);
    placer(seule, r);
  },
};
