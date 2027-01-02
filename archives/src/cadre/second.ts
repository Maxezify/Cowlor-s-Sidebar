/* LE SECOND LECTEUR. Deux archives du même moment, côte à côte : la première raconte ce qu'elle fait, la seconde se règle dessus. Les deux sont de vrais lecteurs de YouTube, avec leurs boutons
   et leurs publicités : on n'y touche que comme le ferait la main. */
import { adShowing, video } from '@/entrypoints/youtube.content/player';
import type { Nouvelle, Questions } from '../contrat';

/** Au-delà de deux secondes et demie d'écart, on saute ; en deçà, on accélère ou l'on ralentit, sans coupure dans l'image. */
const SAUT = 2.5, JUSTE = 0.25;
/** De combien on presse, ou l'on retient : assez peu pour que cela ne s'entende pas ; muette, elle se recale en trois secondes. */
const presse = (loin: number, muette: boolean): number => (muette ? 0.25 : loin > 1 ? 0.15 : 0.06);
/** Un saut a le temps de se charger avant le suivant. */
const ENTRE_SAUTS = 6_000;
/** Le temps de se charger, la première a avancé. */
const AVANCE = 0.5;

const lisible = (): HTMLVideoElement | undefined => { const v = video(); return v && v.readyState >= 1 && !adShowing() ? v : undefined; };

/** Dit où en est ce lecteur, deux fois par seconde et à chaque geste. */
export function raconter(dire: (n: Nouvelle) => void): () => void {
  const arret = new AbortController();
  const dis = () => {
    const v = lisible();
    // Pendant une publicité, ou quand l'image manque, il n'avance pas : l'autre l'attend.
    dire(v ? { event: 'etat', time: v.currentTime, marche: !v.paused && !v.ended && !v.seeking && v.readyState >= 3, vitesse: v.playbackRate } : { event: 'etat', marche: false });
  };
  for (const e of ['play', 'playing', 'pause', 'seeking', 'seeked', 'ratechange', 'waiting', 'ended']) document.addEventListener(e, dis, { capture: true, signal: arret.signal });
  const battement = setInterval(dis, 500);
  arret.signal.addEventListener('abort', () => clearInterval(battement));
  dis();
  return () => arret.abort();
}

/** Ce que l'on a demandé à ce lecteur : une pause qui n'en vient pas est celle de la personne. */
let voulue: boolean | undefined;
let dernierSaut = 0, derniere = 0;
/** Ce que son dernier événement a dit de la lecture. */
let vu: { v: HTMLVideoElement; marche: boolean } | undefined;
let laissee = false;
/** `reveiller` : presser le bouton d'un lecteur encore sur sa vignette. */
export function suivre({ time, marche, vitesse }: Questions['suivre'][0], reveiller: () => void): void {
  const v = lisible();
  if (!v) { if (marche && !adShowing()) reveiller(); return; }
  // Une pause ou une reprise vient d'être faite à la main, et son événement arrive : lui d'abord. Une seule fois, car une vidéo qui se recharge n'en envoie pas.
  if (vu?.v === v && vu.marche === v.paused && !laissee) { laissee = true; return; }
  laissee = false;
  if (time === undefined) { voulue = false; if (!v.paused) v.pause(); return; }
  const ecart = time - v.currentTime, loin = Math.abs(ecart), t = Date.now();
  // La première a sauté : on la suit sans attendre.
  if (Math.abs(time - derniere) > SAUT) dernierSaut = 0;
  derniere = time;
  if (!v.seeking && loin > (marche ? SAUT : JUSTE) && (!marche || t - dernierSaut > ENTRE_SAUTS)) { dernierSaut = t; v.currentTime = time + (marche ? AVANCE : 0); }
  const allure = vitesse * (marche && loin > JUSTE && loin <= SAUT ? 1 + Math.sign(ecart) * presse(loin, v.muted) : 1);
  if (Math.abs(v.playbackRate - allure) > 0.001) v.playbackRate = allure;
  voulue = marche;
  if (marche && v.paused) void v.play().catch(() => {}); // Chrome peut exiger un premier clic dans la page.
  else if (!marche && !v.paused) v.pause();
}
/** Une pause, ou une reprise, faite à la main dans le second lecteur : elle vaut pour les deux. */
export function surGeste(dire: (n: Nouvelle) => void): () => void {
  const arret = new AbortController();
  const voir = (e: Event) => {
    const v = lisible(), marche = e.type === 'play';
    if (e.target instanceof HTMLVideoElement) vu = { v: e.target, marche };
    if (!v || e.target !== v || voulue === undefined || voulue === marche || v.ended) return;
    voulue = marche;
    dire({ event: 'geste', marche });
  };
  for (const e of ['play', 'pause']) document.addEventListener(e, voir, { capture: true, signal: arret.signal });
  return () => { arret.abort(); voulue = vu = undefined; };
}

export function marcher(marche: boolean): void {
  const v = lisible();
  if (marche) void v?.play().catch(() => {});
  else v?.pause();
}
/** Le son d'un seul des deux. Le bouton de YouTube d'abord : lui seul tient son dessin à jour. */
export async function son(muet: boolean, signal: AbortSignal): Promise<void> {
  const fin = Date.now() + 90_000;
  let v = video();
  while (!(v && v.readyState >= 1) && !signal.aborted && Date.now() < fin) { await new Promise((r) => setTimeout(r, 150)); v = video(); }
  if (!v || signal.aborted || v.muted === muet) return;
  document.querySelector<HTMLElement>('#movie_player .ytp-mute-button')?.click();
  if (v.muted !== muet) v.muted = muet;
}
