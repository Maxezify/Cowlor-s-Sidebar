/* ============================================================
 *  LES FICHES DE DESCRIPTION — CE QU'UNE MACHINE PEUT EN DIRE
 *  ------------------------------------------------------------
 *  Douze fiches, douze langues, deux cents lignes chacune. Aucune
 *  relecture humaine ne tient ça dans sa tête, et personne ne
 *  relit une fiche russe pour vérifier qu'il ne manque pas une
 *  section au milieu.
 *
 *  Ce script ne juge PAS les traductions — il n'en a pas les
 *  moyens. Il vérifie leur SQUELETTE, qui doit être identique
 *  d'une langue à l'autre parce que toutes disent la même chose :
 *  même nombre de sections, de séparateurs, de puces, d'étoiles,
 *  et la même liste de dix langues. Une section oubliée en
 *  traduisant se voit là, immédiatement.
 *
 *  Il vérifie aussi ce que la session a appris à ses dépens : la
 *  fiche a promis un badge qui n'existait pas pendant dix
 *  versions. Les libellés que le produit affiche vraiment sont
 *  donc confrontés à content.js — pas tous, seulement ceux qui
 *  sont cités mot pour mot.
 * ============================================================ */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ICI    = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, '..', '..');
const STORE  = join(RACINE, 'store');

let echecs = 0;
const ok = (nom, cond, detail = '') => {
  if (cond) { console.log('  ✓', nom); return; }
  echecs++; console.log('  ✗', nom, detail ? '—  ' + detail : '');
};

const fiches = readdirSync(STORE)
  .filter(f => /^description-.+\.txt$/.test(f))
  .sort();
const lu = new Map(fiches.map(f => [f, readFileSync(join(STORE, f), 'utf8')]));

console.log(`\nFiches de description — ${fiches.length} langues`);

/* Le squelette. La fiche anglaise fait référence : c'est d'elle que partent
   toutes les autres, et le README du dossier le dit. */
const REF = 'description-en.txt';
const profil = (s) => ({
  sections:     s.split('\n➤ ').length - 1,
  separateurs:  s.split('_______________________________').length - 1,
  puces:        s.split('\n').filter(l => l.startsWith('- ')).length,
  etoiles:      s.split('★').length - 1,
});
const attendu = profil(lu.get(REF));
const differents = fiches.filter(f => {
  const p = profil(lu.get(f));
  return Object.keys(attendu).some(k => p[k] !== attendu[k]);
});
ok(`toutes ont le squelette de la fiche anglaise (${attendu.sections} sections, `
   + `${attendu.puces} puces, ${attendu.etoiles} étoiles)`,
   differents.length === 0,
   differents.map(f => `${f} ${JSON.stringify(profil(lu.get(f)))}`).join(' | '));

/* LA LONGUEUR (4.33.0.17). Seize mille caractères au plus : c'est la limite
   du champ du Chrome Web Store, et celle qui avait été demandée pour ces
   fiches. Elles en avaient jusqu'à 26 083, et rien ne le disait : justes,
   traduites, et trop longues pour être déposées. */
const LIMITE = 16_000;
const longueur = (f) => [...lu.get(f)].length;
const trop = fiches.filter(f => longueur(f) > LIMITE);
ok(`toutes tiennent en ${LIMITE} caractères (${Math.max(...fiches.map(longueur))} au plus long)`,
   trop.length === 0, trop.map(f => `${f} : ${longueur(f)}`).join(' | '));

/* La liste des langues annoncées doit être celle des tables de content.js.
   C'est le contrôle qui aurait évité de promettre cinq langues quand le
   produit en parlait déjà dix. */
const content = readFileSync(join(RACINE, 'content.js'), 'utf8');
const tables = [...content.matchAll(/^ {4}([a-z_]{2,5}): Object\.freeze\(\{$/gm)].map(m => m[1]);
const DRAPEAUX = ['🇬🇧', '🇫🇷', '🇩🇪', '🇪🇸', '🇧🇷🇵🇹', '🇮🇹', '🇵🇱', '🇷🇺', '🇯🇵', '🇨🇳'];
ok(`content.js porte ${DRAPEAUX.length} tables de langue`,
   tables.length === DRAPEAUX.length, tables.join(','));
const sansToutes = fiches.filter(f => DRAPEAUX.some(d => !lu.get(f).includes('\n- ' + d)));
ok('et chaque fiche les annonce toutes', sansToutes.length === 0, sansToutes.join(', '));

/* Le magasin visé. Une fiche AMO qui dit « Ajouter à Chrome » est un
   copier-coller raté, et l'inverse aussi. Le polonais décline le nom
   (« Firefoksa »), donc on cherche la RACINE, pas le mot entier — un contrôle
   naïf aurait déclaré la fiche polonaise fautive alors qu'elle est juste. */
const gecko = JSON.parse(readFileSync(join(RACINE, 'manifest.json'), 'utf8'))
  .browser_specific_settings?.gecko;
const attenduRacine = gecko ? 'Firefo' : 'Chrome';
const interdit     = gecko ? 'Chrome' : 'Firefo';
const install = (s) => s.split('\n').find(l => /^1\. /.test(l)) ?? '';
const mauvaises = fiches.filter(f => {
  const l = install(lu.get(f));
  return !l.includes(attenduRacine) || l.includes(interdit);
});
ok(`la ligne d'installation nomme ${gecko ? 'Firefox' : 'Chrome'} dans les ${fiches.length} fiches`,
   mauvaises.length === 0,
   mauvaises.map(f => `${f} : ${install(lu.get(f))}`).join(' | '));

/* Ce que le produit affiche VRAIMENT. La fiche a promis un badge d'étiquettes
   pendant dix versions avant qu'il n'existe ; on ne recommence pas.

   La liste ci-dessous est un CONTRAT À DEUX SENS : chaque libellé doit être
   dans la fiche anglaise ET dans content.js. La première écriture ne vérifiait
   qu'un sens — « si la fiche le dit, le code doit l'avoir » — et se
   désamorçait toute seule dès qu'on renommait le libellé dans la fiche, qui
   sortait alors du champ. La mutation l'a montré : renommer « Just switched
   to » en « Just moved onto » ne faisait rien échouer.
   La liste ne contient QUE des libellés cités mot pour mot des deux côtés.
   « Co-stream of » et « Sponsored by » en ont été retirés : la fiche les écrit
   en capitales dans ses intertitres (« ★ SPONSORED BY ★ »), donc la chaîne
   exacte n'y figure pas. Les y laisser aurait fait un contrôle rouge en
   permanence — c'est-à-dire un contrôle qu'on finit par ignorer. */
const CITES = [
  ['Just switched to', 'uiBadgeCategorySwitch'],
  ['Former sub •', 'uiBadgeExSubMonths'],
  ['Live with', 'uiBadgeLiveWith'],
  /* Le badge de subathon entre au contrat le jour où la fiche le promet. La
     fiche cite « Subathon • DAY 10 » ; la clé, elle, compose le nombre, donc
     on confronte la partie STABLE du libellé. C'est la leçon du badge
     d'étiquettes, qui fut promis dix versions avant d'exister. */
  ['Subathon • DAY', 'uiBadgeSubathon'],
  ['Back after a drop', 'uiBadgeReprise'],
];
const en = lu.get(REF);
const rompus = CITES.flatMap(([texte, cle]) => {
  const dansFiche = en.includes(texte);
  const dansCode  = content.includes(texte);
  if (dansFiche && dansCode) return [];
  return [`${cle} « ${texte} » ${dansFiche ? 'absent de content.js' : 'absent de la fiche'}`];
});
ok('les libellés du contrat sont dans la fiche anglaise ET dans content.js',
   rompus.length === 0, rompus.join(' | '));

/* LA FICHE PROMET AUSSI DES COMPORTEMENTS, pas seulement des libellés, et
   ceux-là se périment de la même façon. Le thème clair est arrivé en 4.8 sans
   qu'aucune des douze fiches n'en dise un mot pendant deux versions : rien ne
   reliait le produit au discours dans ce sens-là non plus.

   MÊME CONTRAT À DEUX SENS que ci-dessus, et la MARQUE choisie doit tomber
   avec la fonctionnalité, pas avec son nom. « data-tse-theme » seul ne vaut
   rien : l'attribut resterait posé même si toute la palette claire
   disparaissait. On vise donc le sélecteur qui PORTE cette palette.

   MÊME PIÈGE POUR LE MOUVEMENT RÉDUIT, et il s'est refermé au premier essai :
   « prefers-reduced-motion » apparaît QUATRE fois dans content.js, dont une
   dans un commentaire de prose. Supprimer la règle en aurait laissé trois, et
   le contrôle serait resté vert sur un produit qui n'obéit plus au réglage.
   On vise donc l'ouverture de la règle elle-même, qu'aucune phrase ne porte. */
const PROMESSES = [
  ['LIGHT OR DARK, IT FOLLOWS', 'data-tse-theme="light"'],
  /* CES DEUX-LÀ SONT ENTRÉES APRÈS COUP, ET C'EST UN AUDIT QUI LES A EXIGÉES.
     La fiche promettait que le relevé des abonnements « se coupe d'un clic »
     et que l'apprentissage des visites en faisait autant. Les deux réglages
     ont été RETIRÉS à la version suivante — jugés inutiles — et les douze
     fiches ont continué de les promettre. Exactement la faute que la liste
     CITES a été écrite pour empêcher, dans l'autre sens : là, la fiche
     promettait ce qui n'existait pas encore ; ici, ce qui n'existait plus.

     LES PHRASES ONT ÉTÉ RÉÉCRITES sur ce que le produit fait VRAIMENT, et
     elles entrent au contrat pour que la prochaine suppression les emporte. */
  ['can be spaced out to once a day', 'valeurs: [3, 6, 12, 24]'],
  ['each memory is erased on its own', 'purge(arg) {'],
  /* LES DEUX CHEMINS VERS LE PANNEAU, ENTRÉS AVEC EUX À LA 4.12. La fiche
     promet une roue dans la barre latérale ET l'icône de la barre d'outils, au
     même endroit et à la même taille. Deux marques, parce que ce sont deux
     choses qui peuvent disparaître séparément :

       — la roue est une fonction de content.js ;
       — la taille commune est une paire de nombres, et c'est elle qui rend la
         phrase « à la même taille » vraie ou fausse. Viser le nom de la
         fonction seul aurait laissé la promesse survivre à un cadre qu'on
         aurait redimensionné sans y penser. */
  ['A gear to the right of the sidebar title', 'function ensureRoue() {'],
  /* ── UNE PROMESSE QUI EST TOMBÉE, ET C'EST LE CONTRAT QUI L'A DIT ────────
     La 4.12 promettait « à la même taille, dans les deux cas », et visait le
     nombre qui la rendait vraie. La 4.13 a agrandi le cadre — une popup de
     barre d'outils est bornée par le NAVIGATEUR à 800 × 600, et imposer cette
     borne au cadre montrait trois lignes de tableau sur un écran qui en
     offrait vingt. La promesse est devenue fausse le jour même, et ce contrôle
     l'a fait tomber avant la publication.

     LA NOUVELLE PHRASE DIT LA RAISON, pas seulement le fait : « ouverte depuis
     la roue, elle est plus grande — une popup de barre d'outils est bornée par
     le navigateur, pas par nous. » Et elle vise le nombre du CADRE, celui qui
     la rend vraie aujourd'hui. */
  ['a toolbar popup is capped by the browser', 'INCRUSTE_W:             1100'],
  /* LA BARRE D'UNE CHAÎNE SEULE, ENTRÉE AVEC ELLE À LA 4.24.0.33. La pastille
     de l'avatar est partie, et les douze fiches promettent une barre « même
     quand c'est le seul que vous suivez ». La marque est la boucle qui la
     peint, pas un commentaire qui en parle. */
  ['even when it is the only one you follow', 'for (const [card, key] of seules) {'],
  /* LA SALLE MULTISTREAM, ENTRÉE DANS LES FICHES À LA 4.24.0.38 — elle
     existait depuis des versions sans qu'aucune n'en dise un mot. Deux
     chiffres qu'elle promet, visés là où ils se décident : le plafond de la
     salle, et les touches qui donnent le son. */
  ['Six streams at most', 'SALLE_MAX:       6,'],
  ['keys 1 to 6 work too', '/^[1-6]$/.test(e.key)'],
  /* LE RELEVÉ, DIT EXACTEMENT (4.24.0.38). Les fiches promettaient « au plus
     une fois toutes les six heures » : la période est un réglage, et un
     relevé qui ne trouve rien se refait plus tôt. Chaque moitié de la phrase
     vise ce qui la rend vraie. */
  ['every six hours by default', 'abosPeriode:     { defaut: 6,'],
  ['sooner only if the previous sweep found nothing', 'SUBS_PAGE_EMPTY_RETRY: 15 * 60_000,'],
  /* L'AGENDA, ENTRÉ DANS LES FICHES AVEC LUI À LA 4.25.0. Deux promesses,
     deux requêtes : les rediffusions de la semaine et le planning des
     chaînes. La marque est l'ouverture de la requête elle-même — qu'elle
     disparaisse, et la phrase tombe avec elle. */
  ['its replay one click away', "'query TseAgendaDiffusions("],
  ['the ones channels have scheduled', "'query TseAgendaProgramme("],
  /* LE CADENAS DES ABONNÉS (4.25.0.1). La fiche promet de dire, avant le
     clic, qu'une rediffusion est réservée aux abonnés : c'est le champ que
     les requêtes de l'agenda demandent pour cela qui la rend vraie. Depuis
     4.25.0.2, elle dit « que vous ne pouvez pas voir sans abonnement » — le
     cadenas ne paraît plus quand on vous sait abonné —, et vise ce qui le dit
     même sans restriction nommée. 4.25.0.2 visait l'accès du visiteur,
     `self { isRestricted }` ; MESURÉ en 4.25.0.3, il répond « libre » sans
     compte, sur une archive que Twitch refuse de lire. C'est le jeton de
     lecture qui le dit : la marque est sa requête. */
  ['and so does a replay you cannot watch without a subscription', 'videoPlaybackAccessToken('],
  /* LE RELEVÉ DES CHAÎNES SUIVIES (4.25.0.3) : la seconde page ouverte avec
     le compte, dite dans la confidentialité avec sa période. La marque est la
     constante qui la fixe. */
  ['it opens your Following page the same way, every twelve hours', 'SUIVIES_TTL:          12 * 60 * 60_000,'],
  /* LA MÉMOIRE DE L'AGENDA, GARDÉE (4.25.0.4). La fiche promettait « rien
     n'est écrit : tout vit dans l'onglet » ; elle dit désormais qu'un
     rechargement reprend où il en était. La marque est l'ouverture de la base. */
  ['what it has read stays in your browser, so a reload picks up where it left off', 'window.indexedDB.open(CFG.AGENDA_BASE'],
];
/* LES ARCHIVES YOUTUBE (4.33.0.27) vivent dans leurs propres fichiers : même
   contrat, même double sens, et la marque se cherche là où la chose se fait.
   Les trois premières sont celles qui comptent le plus : l'accès à YouTube est
   FACULTATIF au manifeste, il ne se demande qu'après un oui, et rien n'est lu
   d'une chaîne que l'on ne suit pas. */
const PROMESSES_ARCHIVES = [
  ['No permission at install', 'manifest.json', '"optional_host_permissions"'],
  ['A single permission can be offered to you later', 'background.js', 'permissions.request('],
  ['for the channels you follow and no others', 'archives/src/page/entrees.ts', 'if (!suit(login)) { onglet?.remove();'],
  ['the ten most recent, at the bottom of the sidebar', 'archives/src/page/entrees.ts', 'const DIX = 10'],
  ['It reads the captions', 'archives/src/langues/en.json', '"noCaptions"'],
  ['and a switch in "Settings" lets you change your mind either way', 'archives-panneau.js', "T('ytNom')"],
];
const archivesRompues = PROMESSES_ARCHIVES.flatMap(([phrase, fichier, marque]) => {
  const dansFiche = en.includes(phrase);
  const dansCode = readFileSync(join(RACINE, fichier), 'utf8').includes(marque);
  if (dansFiche && dansCode) return [];
  return [`« ${phrase} » ${dansFiche ? `— « ${marque} » absent de ${fichier}` : 'absent de la fiche anglaise'}`];
});
ok('…et ceux des archives YouTube, dans les fichiers qui les font',
   archivesRompues.length === 0, archivesRompues.join(' | '));
const tenues = PROMESSES.flatMap(([phrase, marque]) => {
  const dansFiche = en.includes(phrase);
  const dansCode  = content.includes(marque);
  if (dansFiche && dansCode) return [];
  return [`« ${phrase} » ${dansFiche ? `— « ${marque} » absent de content.js`
                                     : 'absent de la fiche anglaise'}`];
});
ok('les comportements promis par la fiche sont dans content.js',
   tenues.length === 0, tenues.join(' | '));

/* LES BOUTONS QUE LA FICHE NOMME (4.24.0.38). Les douze fiches parlaient
   d'« un onglet « Options » » : le panneau affiche « Réglages », et rien
   ne s'appelle « Options ». La faute que le mode d'emploi a corrigée à la
   4.24.0.37 — un libellé cité qui n'existe pas. Chaque fiche cite deux
   libellés du panneau ; ils se lisent ENTRE GUILLEMETS, dans la table de SA
   langue — « 設定 » figure ailleurs dans la fiche japonaise, et le mot seul
   ne prouverait rien. L'agenda (4.25.0) y ajoute son groupe, son bouton
   « Sa semaine » et sa marque « Sans rediffusion ». La pastille « Abonnés »
   de la 4.25.0.1 en est sortie à la 4.25.0.4 : le cadenas s'affiche seul, et
   les fiches le disent par son nom. */
const LIBELLES = ['grpOptions', 'btnRefreshSubs', 'grpAgenda', 'btnSeeWeek', 'valNoReplay'];
const echappe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const malNommes = fiches.flatMap((f) => {
  const loc = f.replace(/^description-|\.txt$/g, '').replace('-', '_');
  const m = JSON.parse(readFileSync(join(RACINE, '_locales', loc, 'messages.json'), 'utf8'));
  return LIBELLES
    .filter((k) => !new RegExp(`[«"„「“]\\s?${echappe(m[k].message)}\\s?[»"“”」]`).test(lu.get(f)))
    .map((k) => `${f} : ${k} « ${m[k].message} »`);
});
ok('chaque fiche nomme les boutons du panneau tels que sa langue les affiche',
   malNommes.length === 0, malNommes.join(' | '));
const LIBELLES_ARCHIVES = ['archives', 'dernieresArchives'];
const archivesMalNommees = fiches.flatMap((f) => {
  const loc = f.replace(/^description-|\.txt$/g, '').replace('-', '_');
  const m = JSON.parse(readFileSync(join(RACINE, 'archives', 'src', 'langues', `${loc}.json`), 'utf8'));
  return LIBELLES_ARCHIVES
    .filter((k) => !new RegExp(`[«"„「“]\\s?${echappe(m[k])}\\s?[»"“”」]`).test(lu.get(f)))
    .map((k) => `${f} : ${k} « ${m[k]} »`);
});
ok('…et ceux des pages « Archives » aussi', archivesMalNommees.length === 0, archivesMalNommees.join(' | '));

/* ============================================================
 *  LES IMAGES DE PRÉSENTATION
 *  ------------------------------------------------------------
 *  Une fiche sans image n'est pas une fiche : le tableau de bord
 *  en demande une bannière et cinq captures, et une langue qui
 *  n'aurait pas les siennes serait publiée avec celles d'une
 *  autre. C'est exactement ce qui s'est passé quand les cinq
 *  langues de la 3.57 sont arrivées : douze fiches de texte, sept
 *  jeux d'images. Rien ne le disait — les images sont des
 *  artefacts, elles ne sont pas dans le dépôt, et personne ne
 *  compte des fichiers PNG qu'il ne voit pas.
 *
 *  Ce qui EST dans le dépôt, c'est le discours de chaque langue :
 *  la table T de promo-run.mjs, celle de promo-marquee.mjs, et la
 *  table SECTION de promo.mjs. Les trois doivent couvrir les mêmes
 *  langues que store/, sans quoi `npm run promo` sortira un jeu
 *  incomplet — ou s'arrêtera sur « fiche inconnue ».
 * ============================================================ */
console.log('\nImages de présentation');

/* La correspondance fiche → clé de capture ne se déduit pas du nom de fichier,
   et une normalisation « à la main » s'y casserait : es-419 devient « es419 »,
   mais zh-CN devient « zh » et non « zhcn ». On l'écrit donc, et on vérifie
   qu'elle décrit exactement les fiches présentes. */
const IMAGES = {
  'description-en.txt': 'en',      'description-fr.txt': 'fr',
  'description-de.txt': 'de',      'description-es.txt': 'es',
  'description-es-419.txt': 'es419', 'description-pt-BR.txt': 'ptbr',
  'description-pt-PT.txt': 'ptpt', 'description-it.txt': 'it',
  'description-pl.txt': 'pl',      'description-ru.txt': 'ru',
  'description-ja.txt': 'ja',      'description-zh-CN.txt': 'zh',
};
const sansImage = fiches.filter(f => !IMAGES[f]);
const sansFiche = Object.keys(IMAGES).filter(f => !lu.has(f));
ok('chaque fiche a une clé de capture, et réciproquement',
   sansImage.length === 0 && sansFiche.length === 0,
   [...sansImage.map(f => `${f} sans clé`),
    ...sansFiche.map(f => `${f} sans fiche`)].join(', '));

const attenduCles = new Set(Object.values(IMAGES));
const lireCles = (fichier, motif) => {
  const src = readFileSync(join(RACINE, fichier), 'utf8');
  return new Set([...src.matchAll(motif)].map(m => m[1]));
};
const memeJeu = (a, b) => a.size === b.size && [...a].every(k => b.has(k));
const manque = (a) => [...attenduCles].filter(k => !a.has(k)).join(',') || '—';
const enTrop = (a) => [...a].filter(k => !attenduCles.has(k)).join(',') || '—';

for (const [fichier, motif] of [
  ['promo-run.mjs',     /^ {2}([a-z0-9]+): \{ ui:/gm],
  ['promo-marquee.mjs', /^ {2}([a-z0-9]+):\s+\{ ui:/gm],
]) {
  const cles = lireCles(fichier, motif);
  ok(`${fichier} porte le discours des ${attenduCles.size} langues`,
     memeJeu(cles, attenduCles), `manquantes : ${manque(cles)} — en trop : ${enTrop(cles)}`);
}

/* La table SECTION, et ce qu'elle promet. Ses six premières entrées sont les
   libellés natifs de Twitch que detectLanguage() compare mot pour mot : elles
   doivent être dans DOM.followedLabels, sinon la scène rendrait en français.
   Les cinq dernières sont le libellé de l'extension, `followedLabel`. Dans les
   deux cas la chaîne doit exister dans content.js — une faute de frappe ici ne
   se verrait que sur l'image publiée. */
const bloc = /const SECTION = \{([\s\S]*?)\n\};/.exec(
  readFileSync(join(RACINE, 'promo.mjs'), 'utf8'));
const section = new Map([...(bloc?.[1] ?? '').matchAll(/([a-z0-9]+): '([^']+)'/g)]
  .map(m => [m[1], m[2]]));
ok(`promo.mjs nomme la section dans les ${attenduCles.size} langues`,
   memeJeu(new Set(section.keys()), attenduCles),
   `manquantes : ${manque(new Set(section.keys()))} — en trop : ${enTrop(new Set(section.keys()))}`);
const inconnus = [...section].filter(([, libelle]) => !content.includes(`'${libelle}'`));
ok('et chacun de ces libellés existe dans content.js',
   inconnus.length === 0, inconnus.map(([k, v]) => `${k} : « ${v} »`).join(' | '));

console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'fiches et images OK'}\n`);
process.exit(echecs ? 1 : 0);
