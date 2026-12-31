import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { degraisser } from './degraisser.mjs';

// Chemins résolus depuis CE fichier, jamais depuis le répertoire courant :
// `npm test` s'exécute à la racine, un lancement direct depuis tests/ ne s'y
// trouve pas, et les deux doivent marcher.
const ICI    = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, '..', '..');
const SUPPORT = join(ICI, '..', 'support');       // à côté de page.html, qui les charge

let src = readFileSync(join(RACINE, 'content.js'), 'utf8');

/* TSE_SANS_COMMENTAIRES=1 fait tourner le banc sur le fichier tel qu'il est
   LIVRÉ, c'est-à-dire dégraissé de ses commentaires par tests/outils/addon.mjs.
   L'égalité des flux de jetons, vérifiée à l'assemblage, dit déjà que le
   programme est le même ; mais « le même programme » est une affirmation sur
   la grammaire, et le banc en est une sur le comportement. Les deux ne coûtent
   pas cher, et la seconde est celle qu'on publie. */
/* Deux formes, et la seconde n'est pas un luxe : `VAR=1 npm run …` ne
   fonctionne pas dans le cmd de Windows, où ce dépôt est aussi ouvert. Le
   drapeau, lui, traverse. */
const SANS_COMMENTAIRES = process.env.TSE_SANS_COMMENTAIRES === '1'
  || process.argv.includes('--sans-commentaires');
if (SANS_COMMENTAIRES) src = degraisser(src);

// SEULE transformation : accélération des constantes de temps, pour ne pas
// attendre 30 s réelles par cycle. La logique testée est celle du dépôt.
const subs = [
  [/LIVE_TTL:\s*[\d_]+/,        'LIVE_TTL:       600'],
  [/REFRESH_TICK:\s*[\d_]+/,    'REFRESH_TICK:   100'],
  [/GQL_ERROR_COOLDOWN:\s*30_000/, 'GQL_ERROR_COOLDOWN: 1500'],
  [/MAINTENANCE_TICK:\s*5 \* 60_000/, 'MAINTENANCE_TICK: 30_000'],
  [/LOADING_TIMEOUT_MS:\s*15_000/, 'LOADING_TIMEOUT_MS: 1_200'],
  [/LOADING_STABILITY_MS:\s*1_500/, 'LOADING_STABILITY_MS: 300'],
  [/MAINTENANCE_TICK: 30_000/,     'MAINTENANCE_TICK: 1_200'],
  [/LAG_SETTLE_MS:\s*60_000/,      'LAG_SETTLE_MS:        700'],
  // La barre qui glisse (4.33.0.12) : à zéro, aucun trajet ne part — le relevé
  // et le plan se font, et se comptent au rapport, mais aucune carte n'est
  // en vol quand un scénario mesure la mise en page. Le scénario 236 sert le
  // script avec les durées de production pour voir les trajets eux-mêmes.
  [/BARRE_GLISSE_MS:\s*320/,        'BARRE_GLISSE_MS:       0'],
  [/BARRE_ENTREE_MS:\s*260/,        'BARRE_ENTREE_MS:       0'],
  // Tranche de cache des miniatures : 2 min 30 en production. Réduite ici pour
  // qu'un changement de tranche — et donc la purge du registre de préchargement
  // — se produise pendant un test au lieu d'après.
  [/PREVIEW_THUMB_CACHE_MS:\s*[\d_]+/, 'PREVIEW_THUMB_CACHE_MS: 3_000'],
  // Le debounce de scan et le regroupement en lot sont la LATENCE DE PIPELINE :
  // c'est elle qui décale l'écriture d'une entrée par rapport au réveil qui l'a
  // demandée. À l'échelle accélérée du harnais, les garder à 250 ms les rendrait
  // aussi lourds que le TTL lui-même et fausserait toute mesure de cadence.
  // Chaînes globales : la cadence structurelle (30 s) et la marche complète
  // (2 min 30) sont des durées de production. Réduites d'un facteur 50 pour
  // que plusieurs cycles tiennent dans un test, en gardant le RAPPORT entre
  // les deux (1:5) — c'est lui, et non les valeurs absolues, qui décide
  // combien de passes légères s'intercalent entre deux marches.
  [/GLOBAL_STRUCT_TICK:\s*[\d_]+/,   'GLOBAL_STRUCT_TICK:      600'],
  [/GLOBAL_FULL_WALK_MS:\s*[\d_]+/,  'GLOBAL_FULL_WALK_MS:     3_000'],
  [/GLOBAL_ERROR_COOLDOWN:\s*[\d_]+/, 'GLOBAL_ERROR_COOLDOWN:   1_500'],
  // Relevé complet des abonnements. Le TTL de 6 h est une durée de production,
  // réduite pour qu'un test puisse observer qu'un second relevé ne repart pas.
  // Le DÉCLENCHEMENT, lui, n'a plus de constante à régler : il ne dépend plus
  // d'un délai mais d'un fait — la première carte suivie vue par un scan.
  // SUBS_PAGE_HOLD_MAX (4 s) n'est pas accéléré non plus : dans le harnais
  // c'est LOADING_TIMEOUT_MS (1,2 s) qui borne la retenue le premier, et c'est
  // bien cette souveraineté du délai dur qu'on veut voir à l'œuvre.
  [/SUBS_PAGE_TTL:\s*6 \* 60 \* 60_000/, 'SUBS_PAGE_TTL:        4_000'],
  [/SUBS_PAGE_TIMEOUT:\s*[\d_]+/, 'SUBS_PAGE_TIMEOUT:    6_000'],
  // Délai d'apaisement d'un onglet vide. Réduit dans le même rapport que le
  // garde-fou (5 s / 25 s en production, 1,2 s / 6 s ici) : c'est le RAPPORT
  // qui décide si un onglet vide coûte une fraction du garde-fou ou sa totalité.
  [/SUBS_PAGE_SETTLE:\s*[\d_]+/,  'SUBS_PAGE_SETTLE:     2_600'],
  // Stabilité du contenu. Gardée à 900 ms — soit PLUS que le décalage de
  // 700 ms entre squelette et corps que le harnais simule : c'est ce rapport,
  // et lui seul, qui décide si le relevé attend le corps ou conclut sans lui.
  [/SUBS_PAGE_STABLE:\s*[\d_]+/,  'SUBS_PAGE_STABLE:     900'],
  /* La bascule d'onglet dans la page, et le relevé revenu plus tôt après un
     relevé vide. Accélérés pour tenir dans un scénario ; le second reste
     sous la période du banc (4 s), sans quoi on ne verrait jamais le doublement. */
  [/SUBS_PAGE_SWITCH:\s*[\d_]+/, 'SUBS_PAGE_SWITCH:     1_000'],
  [/SUBS_PAGE_EMPTY_RETRY:\s*15 \* 60_000/, 'SUBS_PAGE_EMPTY_RETRY: 1_000'],
  [/SUBS_PAGE_HOLD_GRACE:\s*[\d_]+/, 'SUBS_PAGE_HOLD_GRACE: 400'],
  /* Le BAIL entre onglets : accéléré comme le reste, sinon un scénario qui
     éprouve deux pages devrait attendre deux minutes. Il reste plus long que
     le pire cas d'un relevé au banc — quatre onglets de six secondes d'abandon,
     lus l'un après l'autre — ce qui est le rapport qu'il a en production. */
  [/SUBS_PAGE_LEASE:\s*[\d_]+/, 'SUBS_PAGE_LEASE:      30_000'],
  [/SUBS_PAGE_CLAIM:\s*[\d_]+/, 'SUBS_PAGE_CLAIM:      150'],
  /* La REPRISE, accélérée comme le reste : elle doit pouvoir se jouer deux ou
     trois fois dans un scénario, là où elle s'étale sur une minute et demie en
     production. Le nombre d'essais, lui, ne change pas — c'est une borne, pas
     une durée. */
  [/SUBS_PAGE_RETRY:\s*[\d_]+/, 'SUBS_PAGE_RETRY:      2_500'],
  // Durée de vie du badge « Vient de passer sur … » : dix minutes en
  // production. Réduite ici pour qu'un test puisse observer sa PÉREMPTION,
  // qui est la moitié de son comportement — un badge qui ne s'efface pas
  // finirait par mentir sur la fraîcheur de ce qu'il annonce.
  [/CATEGORY_SWITCH_TTL:\s*10 \* 60_000/, 'CATEGORY_SWITCH_TTL: 2_500'],
  /* Reprise après coupure. Deux durées de production de dix minutes, réduites
     dans le même rapport que le badge de basculement juste au-dessus. Le banc
     doit pouvoir observer LES DEUX BORNES : une coupure courte, qui est une
     reprise, et une coupure longue, qui n'en est pas une. Sans accélération il
     faudrait attendre dix minutes pour éprouver la seconde, c'est-à-dire qu'on
     ne l'éprouverait pas. */
  [/RECONNECT_GAP_MAX:\s*10 \* 60_000/, 'RECONNECT_GAP_MAX:   2_500'],
  [/RECONNECT_TTL:\s*10 \* 60_000/,     'RECONNECT_TTL:       2_500'],
  /* ── LA FENÊTRE DES SONDES D'ORIGINE, ET LE REPORT D'UN REFUS ───────────
     Six sondes par trente secondes en production : une sidebar de quatorze
     cartes y mettrait plus d'une minute, et le scénario qui exige les quatorze
     origines attendrait pour rien. La fenêtre est donc ramenée à une durée du
     même ordre que le reste du banc, ce qui garde la RÈGLE — un budget compté
     en temps, pas en lots — tout en la rendant observable.

     Le report d'un refus suit : sans accélération, aucun test ne pourrait voir
     une sonde refusée repartir, et la garde des trois essais ne serait tenue
     par rien. */
  [/RECONNECT_PROBE_WINDOW:\s*30_000/, 'RECONNECT_PROBE_WINDOW:     2_000'],
  [/RECONNECT_PROBE_RETRY:\s*60_000/,  'RECONNECT_PROBE_RETRY:      1_200'],
  /* ── LA FENÊTRE DU VOILE SUIT LA BORNE DU VERROU, ET C'EST LE RAPPORT DES
        DEUX QUI COMPTE ───────────────────────────────────────────────────
     En production le verrou dure 6 s et la fenêtre 1 s : la bourse entière —
     quarante sondes à sept par fenêtre — tient dans le verrou, tout juste.
     C'est ce RAPPORT de six qu'il faut garder ici, sans quoi le banc
     éprouverait une couverture que la production n'a pas, ou l'inverse : la
     borne du verrou valant 300 ms au banc, la fenêtre vaut 50. */
  [/RECONNECT_PROBE_VEIL_WINDOW:\s*1_000/, 'RECONNECT_PROBE_VEIL_WINDOW:     50'],
  /* ── LE VOILE, ET CE QUE LES ORIGINES ONT LE DROIT DE LUI FAIRE ATTENDRE ─
     Trois secondes de fenêtre et six d'attente en production ; ici l'une et
     l'autre sont ramenées à l'échelle du banc, pour qu'un scénario puisse
     observer la LEVÉE plutôt que de la subir. L'attente reste plus longue que
     le délai des réponses simulées, sans quoi le verrou lèverait sur son
     échéance et le scénario ne mesurerait plus rien. */

  /* ── LA BORNE DU VERROU DOIT ÊTRE PLUS COURTE QUE LE VOILE, SINON ELLE NE
        SE MESURE PAS ─────────────────────────────────────────────────────
     ELLE VALAIT CINQ SECONDES ICI, pour un voile qui ne peut pas dépasser
     1,2 s : le délai dur tombait toujours le premier, donc AUCUN scénario ne
     pouvait voir cette borne à l'œuvre — ni la voir manquer. C'est exactement
     par ce trou qu'un verrou qui se REPOSAIT indéfiniment est parti en
     production, où le journal de l'utilisateur l'a chiffré : deux cycles de
     voile sur trois levés « délai maximal », quinze secondes chacun.

     Ramenée sous le quart du délai dur, elle redevient la contrainte qui
     mord : le scénario 146 mesure la DURÉE du verrou dans un cycle, et le
     rapport des deux nombres — 300 contre 1 200 — est ce qui rend l'écart
     lisible entre un verrou borné et un verrou qui se renouvelle. */
  [/RECONNECT_PROBE_HOLD_MAX:\s*6_000/,    'RECONNECT_PROBE_HOLD_MAX:    300'],
  // Absence au-delà de laquelle le retour sur l'onglet vaut un redémarrage :
  // une minute en production. Réduite ici pour qu'un test puisse observer LES
  // DEUX branches — la courte absence, qui rattrape en silence, et la longue,
  // qui repose le voile et repeuple tout.
  [/REVISIT_RELOAD_MS:\s*60_000/, 'REVISIT_RELOAD_MS: 1_500'],
  // Les deux valaient 40 ; elles diffèrent maintenant, et pas par coquetterie.
  // Le scénario 67 doit reconnaître LE minuteur de balayage à l'instant où il
  // est armé, pour cacher l'onglet avant son échéance. Deux constantes de même
  // valeur rendent leurs minuteurs indiscernables, et le test aurait attrapé
  // l'un pour l'autre sans jamais le dire. Cinq millisecondes d'écart suffisent
  // à les nommer ; le rapport avec le reste de l'échelle accélérée ne change pas.
  [/SCAN_DEBOUNCE:\s*[\d_]+/,     'SCAN_DEBOUNCE:  45'],
  [/BATCH_DELAY:\s*[\d_]+/,       'BATCH_DELAY:    40'],
  /* Le stream qui s'arrête (4.24.0.22) : la salle relit ses membres toutes
     les trente secondes, et confirme un « hors ligne » vingt-cinq secondes
     après le premier. Ici une seconde, et 0,8 : le rapport entre les deux
     est gardé. Et la relecture passe SOUS la pause d'erreur (1,5 s ici,
     trente secondes au vrai, autant que la relecture) : au vrai, une
     relecture qui tombe dans la pause lit l'entrée du cache, le même
     relevé encore. À 1,5 s, le banc ne l'y faisait jamais tomber, et un
     mutant qui comptait deux lectures du même pour deux relevés passait. */
  [/SALLE_DIRECTS_MS:\s*30_000/,    'SALLE_DIRECTS_MS:      1_000'],
  [/SALLE_HORS_LIGNE_MS:\s*25_000/, 'SALLE_HORS_LIGNE_MS:     800'],
  /* L'agenda (4.25.0) : une seconde entre deux envois et dix minutes de
     fraîcheur en production. La pause est ramenée à 30 ms — elle reste une
     pause, et le scénario 207 mesure qu'elle sépare bien deux envois. La
     fraîcheur, à 30 s : le 207 enchaîne une dizaine de lectures sur les mêmes
     fiches et compte chaque envoi, une fiche périmée en route en ferait
     partir un de trop. La péremption elle-même s'y éprouve sur une variante
     du script, à 1,5 s. La reconfirmation d'une chaîne omise (4.25.0.2), une
     minute en production, à 1,2 s : sous la fraîcheur, comme au vrai, et
     assez loin des envois pour que le 207 la reconnaisse à son retard. */
  [/AGENDA_TTL:\s*10 \* 60_000/,     'AGENDA_TTL:             30_000'],
  [/AGENDA_PAUSE_MS:\s*1_000/,       'AGENDA_PAUSE_MS:        30'],
  [/AGENDA_RECONFIRMER_MS:\s*60_000/, 'AGENDA_RECONFIRMER_MS:  1_200'],
  // La mémoire gardée (4.25.0.4) s'écrit trois secondes après un changement : 200 ms au banc.
  [/AGENDA_ECRITURE_MS:\s*3_000/,    'AGENDA_ECRITURE_MS:     200'],
  [/AGENDA_ECRITURE_REPRISE_MS:\s*60_000/, 'AGENDA_ECRITURE_REPRISE_MS: 1_500'],
  /* L'accueil (4.26.0). L'évolution du Top 10 — trente minutes au plus, deux
     au moins, un instantané par minute en production — ramenée à vingt
     secondes, une et demie, et 0,4 : le RAPPORT entre le plancher et la
     cadence est gardé (plusieurs instantanés avant la première flèche), et le
     scénario 217 voit l'instantané le plus vieux sortir de la fenêtre. Une
     archive absente, redemandée au bout de dix minutes, l'est au bout de
     deux secondes ; un refus de forme, qui suspend une minute, suspend 0,5 s
     — le scénario 218 compte les trois refus qui font taire la voie. L'image
     du héros, relue à la minute, l'est toutes les 1,5 s. */
  [/ACCUEIL_EVOLUTION_MS:\s*30 \* 60_000/,  'ACCUEIL_EVOLUTION_MS:   20_000'],
  [/ACCUEIL_EVOLUTION_MIN_MS:\s*2 \* 60_000/, 'ACCUEIL_EVOLUTION_MIN_MS: 1_500'],
  [/ACCUEIL_INSTANTANE_MS:\s*60_000/,  'ACCUEIL_INSTANTANE_MS:  400'],
  [/ACCUEIL_IMAGE_MS:\s*60_000/,       'ACCUEIL_IMAGE_MS:       1_500'],
  [/ACCUEIL_DEBUT_TTL:\s*10 \* 60_000/, 'ACCUEIL_DEBUT_TTL:      2_000'],
  [/ACCUEIL_DEBUT_OUBLI_MS:\s*30 \* 60_000/, 'ACCUEIL_DEBUT_OUBLI_MS: 3_000'],
  // D'emblée (4.26.0.5) : la page suivie de près deux secondes, le voile borné à trois en tout.
  [/ACCUEIL_SYNCHRONE_MS:\s*10_000/,  'ACCUEIL_SYNCHRONE_MS:   2_000'],
  [/ACCUEIL_VOILE_MAX_MS:\s*6_000/,   'ACCUEIL_VOILE_MAX_MS:   3_000'],
  // « À la une » (4.32.0.3) : sa place gardée quatre secondes au banc, plus que le carrousel posé après nous (cf. 220 a).
  [/ACCUEIL_UNE_ATTENTE_MS:\s*8_000/, 'ACCUEIL_UNE_ATTENTE_MS: 4_000'],
  /* Vos rendez-vous (4.27.0) : l'agenda relu tous les dixièmes de seconde
     pendant sa collecte, et l'alerte d'un rappel qui se ferme seule au bout
     de trois secondes au lieu d'un quart d'heure. */
  [/ACCUEIL_RDV_RELECTURE_MS:\s*800/,  'ACCUEIL_RDV_RELECTURE_MS: 100'],
  [/RAPPEL_ALERTE_MS:\s*15 \* 60_000/, 'RAPPEL_ALERTE_MS:       3_000'],
  // La hausse d'une étiquette (4.28.0) : quatre secondes au banc, à trois près, au lieu de dix minutes à deux près.
  [/ETIQ_TENDANCE_MS:\s*10 \* 60_000/, 'ETIQ_TENDANCE_MS:       4_000'],
  [/ETIQ_TENDANCE_MARGE_MS:\s*2 \* 60_000/, 'ETIQ_TENDANCE_MARGE_MS: 3_000'],
  // Pendant votre absence (4.30.0) : de même, huit clips par page.
  [/ABSENCE_CLIPS:\s*30,/, 'ABSENCE_CLIPS:          8,'],
  [/ACCUEIL_DEBUT_PAUSE:\s*60_000/,    'ACCUEIL_DEBUT_PAUSE:    500'],
  /* Le relevé des chaînes suivies (4.25.0.3). Il charge une page de plus à
     chaque chargement de Twitch, et l'agenda se relit tant qu'il est attendu :
     le banc l'ÉTEINT pour tous les scénarios. Le 209 le rallume sur sa copie
     du script, sans départ de lui-même — une heure de délai, aucun scénario
     n'en dure autant — ou, sur une variante, avec. Ses autres bornes sont
     ramenées à l'échelle d'un décor de quelques dizaines de chaînes. */
  [/SUIVIES_ENABLED:\s*true/,        'SUIVIES_ENABLED:      false'],
  [/SUIVIES_DELAI:\s*20_000/,        'SUIVIES_DELAI:        3_600_000'],
  [/SUIVIES_PREMIERE:\s*15_000/,     'SUIVIES_PREMIERE:     3_000'],
  [/SUIVIES_PAS:\s*800/,             'SUIVIES_PAS:          120'],
  [/SUIVIES_CALME:\s*30_000/,        'SUIVIES_CALME:        1_500'],
  [/SUIVIES_TIMEOUT:\s*120_000/,     'SUIVIES_TIMEOUT:      12_000'],
  [/SUIVIES_LEASE:\s*150_000/,       'SUIVIES_LEASE:        15_000'],
  [/SUIVIES_CLAIM:\s*400/,           'SUIVIES_CLAIM:        150'],
  [/SUIVIES_ABSENCE:\s*10 \* 60_000/, 'SUIVIES_ABSENCE:      4_000'],
];
for (const [re, to] of subs) {
  if (!re.test(src)) { console.error('SUBSTITUTION INTROUVABLE:', re); process.exit(1); }
  src = src.replace(re, to);
}
writeFileSync(join(SUPPORT, 'content.test.js'), src);

/* LES PONTS D'IFRAME (4.25.0.9) — cadres.js, copié TEL QUEL : il ne porte
   aucune constante de temps du module principal, et la règle se vérifie
   plutôt qu'elle ne se suppose. Une constante accélérée qui viendrait à y
   déménager disparaîtrait de content.js — l'assemblage s'arrêterait plus haut
   sur « SUBSTITUTION INTROUVABLE » — et ne serait accélérée nulle part ;
   celle-ci le dit ici. */
const cadres = readFileSync(join(RACINE, 'cadres.js'), 'utf8');
const cadresServi = SANS_COMMENTAIRES ? degraisser(cadres) : cadres;
const demenagees = subs.filter(([re]) => re.test(cadresServi)).map(([re]) => String(re));
if (demenagees.length) {
  console.error('CONSTANTE ACCÉLÉRÉE DANS cadres.js, que le banc copie tel quel :', demenagees.join(', '));
  process.exit(1);
}
writeFileSync(join(SUPPORT, 'cadres.test.js'), cadresServi);

/* VARIANTE FIREFOX — une seule ligne change, et il faut expliquer pourquoi
   elle ne peut pas être obtenue autrement.

   Firefox n'implémente pas `location.ancestorOrigins` avant la 148 ; sur le
   plancher que le manifeste déclare (140), le pont d'aperçu retombe donc sur
   les origines du manifeste pour viser son postMessage. C'est LA divergence de
   plateforme du portage, et un repli cassé ne se verrait nulle part : l'aperçu
   ne se dévoilerait simplement jamais sous Firefox.

   On ne peut pas la simuler à l'exécution. `ancestorOrigins` est déclarée
   [LegacyUnforgeable] : propriété PROPRE et NON CONFIGURABLE de l'objet
   location — ni `delete`, ni `defineProperty`. Mesuré, pas supposé : `delete
   location.ancestorOrigins` rend false, `delete Location.prototype.
   ancestorOrigins` rend true en ne retirant rien (la propriété n'est pas sur
   le prototype), et redéfinir lève un TypeError. Un test bâti là-dessus
   passerait en ne testant rien — c'est exactement ce qui est arrivé.

   La lecture est donc neutralisée ICI, à la construction, sur une COPIE. Le
   produit livré n'en sait rien ; la substitution est vérifiée comme les
   autres, et `undefined` est précisément ce que rend la lecture d'une
   propriété absente.

   Elle vit dans cadres.js depuis la 4.25.0.9, avec les ponts qui la lisent :
   c'est donc lui qui a une variante, et content.js plus aucune — il ne lit
   pas ancestorOrigins, et ne tourne plus dans les lecteurs. */
const RE_ANCETRES = /const a = location\.ancestorOrigins;/;
if (!RE_ANCETRES.test(cadresServi) || RE_ANCETRES.test(src)) {
  console.error('SUBSTITUTION INTROUVABLE (variante Firefox) — attendue dans cadres.js, et là seulement :', RE_ANCETRES);
  process.exit(1);
}
writeFileSync(join(SUPPORT, 'cadres.firefox.test.js'),
  cadresServi.replace(RE_ANCETRES, 'const a = undefined; /* Firefox < 148 */'));
// Le module anti-pub est copié TEL QUEL : il ne porte aucune constante de temps
// à régler, et c'est justement son comportement d'origine qu'on veut éprouver —
// à savoir qu'il ne fait STRICTEMENT RIEN hors de l'iframe d'aperçu.
const adb = readFileSync(join(RACINE, 'adblock.js'), 'utf8');
const adbServi = SANS_COMMENTAIRES ? degraisser(adb) : adb;
writeFileSync(join(SUPPORT, 'adblock.test.js'), adbServi);
/* Sa VARIANTE FIREFOX, pour la même raison que celle de cadres.js et par la
   même ligne : depuis la 4.24.0.1, sa garde lit elle aussi ancestorOrigins
   pour reconnaître le parent de l'aperçu. Sans cette copie, le scénario qui
   reproduit Firefox éprouverait le pont sans ancestorOrigins, et l'anti-pub
   avec — la moitié du repli n'aurait été vue par personne. */
if (!RE_ANCETRES.test(adbServi)) {
  console.error('SUBSTITUTION INTROUVABLE (variante Firefox, anti-pub):', RE_ANCETRES);
  process.exit(1);
}
writeFileSync(join(SUPPORT, 'adblock.firefox.test.js'),
  adbServi.replace(RE_ANCETRES, 'const a = undefined; /* Firefox < 148 */'));
console.log(`content.test.js construit (${subs.length} constantes de temps accélérées) + cadres.test.js et adblock.test.js copiés tels quels`
  + ' + leurs variantes Firefox'
  + (SANS_COMMENTAIRES ? ' — SANS COMMENTAIRES, comme le paquet livré' : ''));
