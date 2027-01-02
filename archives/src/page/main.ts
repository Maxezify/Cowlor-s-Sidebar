import { actualiser } from '../langues/i18n.svelte';
import { mount } from 'svelte';
import App from '../ecrans/App.svelte';
import { bulle } from './bulle';
import { entrees } from './entrees';
import { accueil } from './etat.svelte';
import { favoris } from './favoris.svelte';
import { ceJour } from './decouvrir.svelte';
import { fonds } from './fonds.svelte';
import { ecouter } from './fond';
import { menage } from './memoire';
import { chemin } from './route.svelte';
import { quandChange, quandChoix } from './sources';

/* L'écran Archives se pose DANS la page de Twitch, à la place de « Parcourir », sans toucher à ce que Twitch y met. */
const racine = document.documentElement;
const hote = document.createElement('div');
hote.id = 'tse-archives';

const repartir = () => { accueil.oublier(); favoris.oublier(); fonds.oublier(); ceJour.oublier(); };
/** Une chaîne a changé pendant que la page était ouverte. */
let aRepartir = false;

let monte = false;
function placer(): void {
  const actif = !!chemin.route;
  racine.toggleAttribute('data-tse-archives', actif);
  if (!actif) {
    hote.hidden = true;
    if (aRepartir) { aRepartir = false; repartir(); }
    return;
  }
  hote.hidden = false;
  const main = document.querySelector('main');
  if (main && hote.parentElement !== main) main.append(hote);
  if (main && !monte) {
    monte = true;
    mount(App, { target: hote });
  }
}

chemin.suivre();
let vue = '', lue = 0;
const tenir = () => {
  if (Date.now() - lue > 900) { lue = Date.now(); if (actualiser()) { entrees.retraduire(); bulle.retraduire(); } }
  if (location.href !== vue) { vue = location.href; chemin.relire(); placer(); }
  else if (chemin.route && !hote.isConnected) placer();
  entrees.tenir();
  bulle.tenir();
};
placer();
let prevu = 0;
new MutationObserver(() => (prevu ||= requestAnimationFrame(() => { prevu = 0; tenir(); }))).observe(racine, { childList: true, subtree: true });
setInterval(tenir, 1000);
ecouter(() => entrees.changer());
quandChoix((login, ici) => { repartir(); entrees.relire(login, ici); });
// Revérifiée, une chaîne n'est plus la même. On ne retire pas la page sous les yeux de qui la regarde : elle repart de la bonne à la visite suivante.
quandChange((logins) => {
  for (const l of logins) entrees.relire(l, false);
  if (chemin.route) aRepartir = true; else repartir();
});
setTimeout(() => void menage(), 20_000);
