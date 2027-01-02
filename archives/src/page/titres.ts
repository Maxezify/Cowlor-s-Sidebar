/* Ce qu'un titre de vidéo dit : les noms de jeux qu'il peut contenir, et avec qui l'on y joue. Rien n'est deviné ici : des morceaux et des noms, que d'autres vérifient. */
import { normalize, words } from '@/lib/text/normalize';

/** Minuscules, sans accents ni signes : « GRANITE SIEGE® ! » et « Granite Siege » sont le même nom. */
export const plat = (x: string): string => words(normalize(x)).join(' ');

/** « ft. Untel », « avec Untel et Unetelle », jusqu'à la fin de la parenthèse ou du morceau. */
const AVEC = /(?<![\p{L}\p{N}])(?:ft\.?|feat\.?|featuring|avec|with|w\/|con|mit|com|z)(?=[\s@])\s*([^)\]|•–—]*?)(?=\s[-–—]\s|[)\]|•–—]|\/\/|$)/giu;
const COUPES = /\s[-–—]\s|[•|()[\]]|\/\/|\s?:\s|[!?]+(?:\s|$)|\s\/\s/;
const NUMERO = /(?:^|\s)(?:partie|part|pt|[ée]pisode|[ée]p|jour|day|tag|folge|saison|season|acte|act|chapitre|chapter|d[ée]?but|fin)\.?\s*[\divx]+(?:\s.*)?$/iu;

/** Les morceaux d'un titre qui peuvent être le nom d'un jeu. « Découverte Granite Siege (ft. Untel) #3 - la suite » → « Découverte Granite Siege », « la suite ». */
const decoupes = new Map<string, string[]>();
export function morceaux(titre: string): string[] {
  const deja = decoupes.get(titre);
  if (deja) return deja;
  const out = new Map<string, string>();
  // Avec et sans les invités : « Granite Siege avec Untel » est un jeu et un invité, « Une nuit avec le roi » peut être un nom entier.
  for (const brut of [...titre.replace(AVEC, ' ').split(COUPES), ...titre.split(COUPES)]) {
    const x = brut.replace(NUMERO, '').replace(/#\s?\d+.*$/, '').replace(/#(?=\p{L})/gu, '').replace(/[^\p{L}\p{N}\s:'’.&+-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s:.'’&+-]+|[\s:'’&+-]+$/g, '');
    const cle = plat(x);
    if (cle.length > 2 && x.length <= 45 && cle.split(' ').length <= 7 && !/^\d+$/.test(cle) && !out.has(cle)) out.set(cle, x);
  }
  const l = [...out.values()];
  decoupes.set(titre, l);
  return l;
}

/** Un nom tel qu'un titre peut l'écrire, sans espaces ni signes. */
const colle = (x: string): string => plat(x).replaceAll(' ', '');
export interface Annuaire { noms: Map<string, string>; /** Ceux qu'aucun mot courant n'imite : un chiffre, un tiret bas, une majuscule au milieu. */ surs: Set<string> }
export function annuaire(chaines: { login: string; nom: string }[]): Annuaire {
  const noms = new Map<string, string>(), surs = new Set<string>(), double = new Set<string>();
  const poser = (ecrit: string, login: string, sur: boolean) => {
    const c = colle(ecrit);
    if (c.length < 3) return;
    if (noms.has(c) && noms.get(c) !== login) double.add(c);
    noms.set(c, login);
    if (sur) surs.add(c);
  };
  for (const { login, nom } of chaines) {
    const sur = (x: string) => x.length > 5 && /[\d_]|\p{Ll}\p{Lu}/u.test(x);
    poser(nom, login, sur(nom));
    poser(login, login, sur(nom) || sur(login));
    const court = login.replace(/[\d_]+$/, '');
    if (court !== login && court.length > 4) poser(court, login, false);
  }
  // Un nom porté par deux chaînes ne dit plus laquelle.
  for (const c of double) { noms.delete(c); surs.delete(c); }
  return { noms, surs };
}

/** Les chaînes que ce titre nomme, dans l'ordre : après « @ », « ft. » ou « avec », ou partout quand le nom ne se confond avec aucun mot. */
export function invites(titre: string, moi: string, a: Annuaire): string[] {
  const out = new Set<string>();
  const voir = (c: string, sur = false) => { const l = a.noms.get(c); if (l && l !== moi && (!sur || a.surs.has(c))) out.add(l); return !!l; };
  for (const [, nom] of titre.matchAll(/@([\p{L}\p{N}_.-]{3,30})/gu)) voir(colle(nom!));
  for (const [, qui] of titre.matchAll(AVEC)) {
    // « avec Untel, Unetelle et Machin » : chaque nom entier, d'un à quatre mots.
    for (const groupe of qui!.split(/[,+&/]|\s(?:et|and|und|y|e|i|x)\s/iu)) {
      const m = words(normalize(groupe));
      for (let i = 0; i < Math.min(m.length, 6); i++) for (const n of [4, 3, 2, 1]) if (i + n <= m.length && voir(m.slice(i, i + n).join(''))) { i += n - 1; break; }
    }
  }
  for (const m of titre.match(/[\p{L}\p{N}_]+/gu) ?? []) voir(colle(m), true);
  return [...out];
}
