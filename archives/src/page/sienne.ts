/* Cette chaîne YouTube est-elle celle du streamer ? On cite aussi, sur sa page Twitch, celle d'un ami ou d'une équipe. */

/** Ni majuscule, ni accent, ni signe : « Élodie_VOD » → « elodievod ». */
export const plat = (t: string): string => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
/** Tout le monde met ces mots dans un nom : les avoir en commun ne dit rien. */
const COMMUNS = /(?:live|direct)?stream(?:er|ing|s)?|lives?|vods?|replays?|rediff?(?:usion)?s?|twitch|youtube|gaming|games?|offici[ae]l(?:le)?|channel|cha[iî]ne|archives?/g;
const utile = (t: string): string => {
  const entier = plat(t);
  const reste = entier.replace(COMMUNS, '');
  return reste.length > 2 ? reste : entier;
};
/** Quatre signes à la suite en commun, ou le plus court des deux noms tout entier. */
function proche(a: string, b: string): boolean {
  const n = Math.min(4, a.length, b.length);
  // « jd » se lit dans trop de noms ; deux idéogrammes en font déjà un.
  if (n < (/^[\0-\x7f]*$/.test(a + b) ? 3 : 2)) return false;
  for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return true;
  return false;
}

interface Qui { login: string; nom: string }
/** Le nom de la chaîne, ou son adresse, rappelle le sien. */
export const ressemble = (s: Qui, ...noms: (string | undefined)[]): boolean =>
  noms.some((x) => x && [s.login, s.nom].some((n) => proche(utile(n), utile(x))));
/** Elle ne renvoie pas qu'à lui : la page Twitch de quelqu'un d'autre y est aussi. */
export const partagee = (s: Qui, twitch: string[]): boolean => twitch.some((t) => t !== s.login);
