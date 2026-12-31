/* Les essais sur les vrais sites, lancés à la main :

     npm run live                          Twitch seul, sans compte
     npm run live -- nom1 nom2             et les archives de ces chaînes
     npm run live -- nom1 --captures /tmp/vu --voir

   Ils ne tournent ni dans `npm run check` ni sur GitHub : ils dépendent du réseau, et de ce que deux sites
   montrent ce jour-là. Un rouge ici veut dire « allez voir », pas « c'est cassé ». Les noms se donnent sur la
   ligne de commande : aucun ne s'écrit dans le dépôt, et les captures vont où vous le dites. */
import { archives } from './archives.mjs';
import { ouvrir } from './ouvrir.mjs';
import { twitch } from './twitch.mjs';

const args = process.argv.slice(2);
const i = args.indexOf('--captures');
const captures = i >= 0 ? args.splice(i, 2)[1] : undefined;
const voir = args.includes('--voir');
const noms = args.filter((a) => !a.startsWith('--')).map((a) => a.toLowerCase());
const mauvais = [...noms.filter((n) => !/^[a-z0-9_]{1,25}$/.test(n)), ...args.filter((a) => a.startsWith('--') && a !== '--voir')];
if (mauvais.length || (i >= 0 && !captures)) {
  console.error(mauvais.length ? `je ne comprends pas : ${mauvais.join(', ')}` : '--captures attend un dossier');
  process.exit(2);
}

let echecs = 0;
const ok = (quoi, bon, detail = '') => {
  console.log(`  ${bon ? '✓' : '✗'} ${quoi}${detail ? `  (${detail})` : ''}`);
  if (!bon) echecs++;
};
const o = await ouvrir({ suivies: noms, voir, captures });
try {
  console.log('\nTwitch');
  await twitch(o, ok);
  if (noms.length) {
    console.log('\nLes archives, sur YouTube');
    await archives(o, ok, noms);
  }
  ok('aucune erreur dans nos fichiers', o.erreurs.length === 0, o.erreurs.slice(0, 3).join(' | '));
} finally {
  await o.fermer();
}
console.log(`\n${echecs ? `${echecs} à regarder` : 'tout y est'}\n`);
process.exit(echecs ? 1 : 0);
