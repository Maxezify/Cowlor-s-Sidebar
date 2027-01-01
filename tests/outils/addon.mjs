/* ============================================================
 *  LE PAQUET D'EXTENSION — CE QUI PART, ET CE QU'AMO EN DIT
 *  ------------------------------------------------------------
 *  Ce script fait trois choses, dans cet ordre :
 *
 *   1. Il ASSEMBLE le paquet dans `dist/paquet/`, à partir d'une
 *      LISTE BLANCHE. C'est le point important, et il vient d'une
 *      erreur réelle : le premier envoi à AMO contenait tout le
 *      dépôt — l'outillage de promo, le harnais de test, sa page
 *      HTML à scripts en ligne — et le validateur a rendu cinq
 *      avertissements pour des fichiers qui ne s'exécutent jamais
 *      chez personne.
 *
 *      Une liste NOIRE (« ignore ceci, ignore cela ») aurait
 *      recréé le défaut au premier fichier ajouté : ce qu'on
 *      oublie d'exclure part. Une liste blanche a le défaut
 *      inverse, qui est le bon : ce qu'on oublie d'inclure
 *      MANQUE, et le contrôle 2 le voit tout de suite.
 *
 *   2. Il vérifie que le paquet est COMPLET et RIEN DE PLUS :
 *      chaque fichier que le manifeste nomme est présent, et
 *      aucun fichier hors liste ne s'est glissé dedans.
 *
 *   3. Il passe le paquet à l'addons-linter de Mozilla — celui
 *      qu'AMO applique à la soumission — et aux invariants que ce
 *      linter ne peut pas connaître, parce qu'ils appartiennent à
 *      ce dépôt (la version suit package.json, le plancher reste
 *      cohérent, le bloc content_scripts est mot pour mot celui
 *      de l'autre branche).
 *
 *  Le linter tourne sur le PAQUET, jamais sur le dépôt avec des
 *  exclusions. C'est toute la différence entre valider ce qu'on
 *  envoie et valider ce qu'on aurait aimé envoyer.
 *
 *  UN SEUL FICHIER POUR LES DEUX BRANCHES. Il lit le manifeste
 *  qu'il trouve : avec un bloc `browser_specific_settings.gecko`
 *  il joue les contrôles Firefox et appelle l'addons-linter ;
 *  sans, il s'en tient à l'assemblage et aux invariants communs —
 *  l'addons-linter est l'outil d'AMO, et il réclamerait à un
 *  manifeste Chrome un identifiant que Chrome n'utilise pas.
 *  Deux versions de ce script auraient divergé ; celle-ci ne le
 *  peut pas.
 * ============================================================ */
import { runInNewContext } from 'node:vm';
import { readFileSync, writeFileSync, rmSync, mkdirSync, cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';
import { Parser, tokenizer } from 'acorn';
import { degraisser, memeCode, compterCommentaires } from './degraisser.mjs';

const ICI    = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, '..', '..');
const PAQUET = join(RACINE, 'dist', 'paquet');
const lire = (f) => JSON.parse(readFileSync(join(RACINE, f), 'utf8'));

/* LA LISTE BLANCHE. Tout ce qui part, et rien d'autre. Ajouter un fichier au
   produit se fait ICI, sans quoi il ne sera pas dans le paquet — et le
   contrôle 2 le dira. */
const LIVRE = ['manifest.json', 'content.js', 'cadres.js', 'adblock.js', 'icons', '_locales',
               // Le panneau de la barre d'outils et les deux relais qui le
               // relient à la page. Voir bridge.js pour la raison d'être de
               // ce découpage en trois fichiers.
               'bridge.js', 'background.js',
               'panneau.html', 'panneau.css', 'panneau.js',
               // Le mode d'emploi (4.33.0.16) : sa feuille, et un fichier par
               // traduction, que le panneau lit pour la sienne (cf. tests/outils/guide.mjs).
               'guide.css', 'guide',
               // Les archives YouTube (4.33.0.27) : la page, les cadres de
               // YouTube, le groupe d'options et l'onglet qui demande l'accès.
               // archives.js et archives-cadre.js sont COMPILÉS depuis
               // archives/, qui reste au dépôt (cf. tests/outils/archives.mjs).
               'archives.js', 'archives.css', 'archives-cadre.js', 'archives-cadre.css',
               'archives-panneau.js', 'archives-panneau.css', 'autoriser.html', 'autoriser.css', 'autoriser.js'];

/* Les fichiers JavaScript du paquet, dans l'ordre où on veut les voir passer.
   Tout ce qui est ici est dégraissé de ses commentaires à l'assemblage ET
   vérifié intact dans le dépôt : ajouter un fichier au produit sans l'ajouter
   ici le laisserait partir avec ses commentaires, sans que rien ne le dise. */
const SCRIPTS = ['content.js', 'cadres.js', 'adblock.js', 'bridge.js', 'background.js', 'panneau.js',
                 'archives.js', 'archives-cadre.js', 'archives-panneau.js', 'autoriser.js'];

let echecs = 0;
const ok = (nom, cond, detail = '') => {
  if (cond) { console.log('  ✓', nom); return; }
  echecs++; console.log('  ✗', nom, detail ? '—  ' + detail : '');
};

// ── 1. Assemblage ────────────────────────────────────────────────────────
rmSync(PAQUET, { recursive: true, force: true });
mkdirSync(PAQUET, { recursive: true });
for (const f of LIVRE) {
  const src = join(RACINE, f);
  if (!existsSync(src)) continue;         // signalé par le contrôle 2
  cpSync(src, join(PAQUET, f), { recursive: true });
}

const listerTout = (racine, base = racine) => {
  const out = [];
  for (const e of readdirSync(racine)) {
    const p = join(racine, e);
    if (statSync(p).isDirectory()) out.push(...listerTout(p, base));
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
};
const dedans = listerTout(PAQUET);

const man = lire('manifest.json');
const pkg = lire('package.json');
const gecko = man.browser_specific_settings?.gecko ?? null;
const CIBLE = gecko ? 'Firefox' : 'Chrome';

console.log(`\nPaquet ${CIBLE} — assemblé dans dist/paquet (${dedans.length} fichiers)`);

/* ── Le code livré part sans ses commentaires ──────────────────────────────
   Le dépôt en porte beaucoup, et c'est voulu : la moitié de ce qu'on sait de
   ce produit est écrite dans ses marges. Cette moitié-là vit dans le dépôt,
   qui est public ; elle n'a pas à voyager dans chaque installation. Le paquet
   perd près de la moitié de son poids — le chiffre exact est celui que le
   contrôle ci-dessous imprime, et aucun autre n'est écrit ici : un nombre
   recopié dans un commentaire se périme en silence, et c'est précisément ce
   qui est arrivé aux README que ce même contrôle confronte maintenant.

   Ce que le paquet NE devient PAS : minifié ni obscurci. Les noms, les
   retours à la ligne et l'indentation sont ceux du dépôt, ligne pour ligne —
   « code source entièrement lisible », que les douze fiches promettent, reste
   vrai au mot près. La notice MIT d'adblock.js reste elle aussi, la licence
   l'exigeant de toute copie : cf. degraisser.mjs.

   Et la preuve est le contrôle ci-dessous, pas la relecture : les deux textes
   doivent rendre le MÊME flux de jetons. Un retrait qui aurait emporté autre
   chose qu'un commentaire ne peut pas y survivre. */
const degraisses = [];
for (const f of SCRIPTS) {
  const p = join(PAQUET, f);
  if (!existsSync(p)) continue;
  const avant = readFileSync(p, 'utf8');
  const apres = degraisser(avant);
  const souci = memeCode(avant, apres);
  degraisses.push({ f, souci, avant: Buffer.byteLength(avant), apres: Buffer.byteLength(apres) });
  if (!souci) writeFileSync(p, apres);
}
const casses = degraisses.filter(d => d.souci);
const gagne = degraisses.reduce((n, d) => n + d.avant - d.apres, 0);
ok(`les commentaires sont retirés du code livré (${(gagne / 1024).toFixed(0)} Ko de moins)`
   + ' — mêmes jetons, donc même programme',
   casses.length === 0, casses.map(d => `${d.f} : ${d.souci}`).join(' | '));

/* ── LES CHIFFRES PUBLIÉS SONT-ILS CEUX QU'ON VIENT DE MESURER ? ───────────
   Trois README annoncent la taille du paquet, avant et après dégraissage.
   Aucun des trois ne peut la connaître : ils la RECOPIENT. Et un nombre
   recopié se périme sans bruit — store/README.md a annoncé « 687 → 391 Ko »
   pendant toute la 3.60 et la 3.61, c'est-à-dire le gain du JavaScript SEUL,
   alors que le CSS était dégraissé lui aussi depuis la 3.60. Personne ne l'a
   vu, parce que rien ne reliait la phrase à la mesure. C'est exactement le
   défaut que la liste des huit affirmations vérifiables de store/README.md
   existe pour empêcher, et il s'est produit sur l'affirmation numéro 7.

   La tolérance est de 3 %. content.js grossit à chaque version : faire
   échouer l'assemblage pour deux kilo-octets d'écart ferait de ce contrôle
   une corvée, donc un contrôle qu'on désarme. Trois pour cent valent une
   quinzaine de kilo-octets — assez pour laisser passer la croissance
   ordinaire, trop peu pour laisser passer une phrase qui décrit une AUTRE
   version du produit.

   Ce que ce contrôle NE fait donc PAS, et il faut le savoir pour ne pas lui
   faire dire plus qu'il ne dit : il n'aurait pas signalé le tableau resté à
   « 563 Ko » quand le fichier en pesait 568. Un écart de cet ordre n'est pas
   un mensonge sur le produit, et le prix à payer pour l'attraper serait un
   README à retoucher à chaque commit. Il attrape la péremption d'une
   VERSION, pas celle d'un kilo-octet.

   Le NOMBRE de confrontations est vérifié lui aussi, document par document.
   Sans lui, reformuler une ligne au point que la lecture ne la reconnaisse
   plus ferait passer ce contrôle en ne comparant rien — la panne la plus
   discrète qu'un contrôle puisse avoir, et la seule qui ne se voit jamais
   dans une sortie verte. */
const TOLERANCE = 0.03;
/* UN PLANCHER ABSOLU, en plus du pourcentage, et il n'est pas cosmétique : les
   README arrondissent au kilo-octet, et 3 % de 2 Ko valent 60 octets — moins
   que l'arrondi lui-même. Sans ce plancher, bridge.js échouerait pour avoir
   été écrit « 2 Ko » alors qu'il en pèse 2,4. Le seuil est donc le plus
   INDULGENT des deux : il faut se tromper de plus d'un kilo-octet ET de plus
   de trois pour cent pour être signalé. */
const PLANCHER_KO = 1;
const DOCS = [['README.md', 11], ['README.en.md', 11], ['store/README.md', 1]];

const mesure = { '(total)': { avant: 0, apres: 0 } };
for (const d of degraisses) {
  mesure[d.f] = { avant: d.avant / 1024, apres: d.apres / 1024 };
  mesure['(total)'].avant += d.avant / 1024;
  mesure['(total)'].apres += d.apres / 1024;
}

/* De quoi cette ligne parle-t-elle ? Du nom d'un fichier livré, ou bien du
   total. Le total se reconnaît à sa MISE EN FORME et non à ses mots — deux
   chiffres en gras dans la même ligne — parce que son libellé change avec la
   langue et avec le nombre de fichiers : « les deux » est devenu « les cinq »
   le jour où le panneau est arrivé, et la lecture a cessé de le voir. La
   troisième forme est celle de la fiche, « 727 → 382 Ko ». Une ligne qui ne
   porte aucune de ces marques n'est pas lue : les README parlent de
   kilo-octets ailleurs aussi (une miniature décodée en pèse 506), et ces
   chiffres-là ne sont pas les nôtres. */
/* Le nom le plus LONG l'emporte : « archives-panneau.js » contient « panneau.js ». */
const fichierDe = (l) => SCRIPTS.filter(f => l.includes(f)).sort((a, b) => b.length - a.length)[0];
const sujetDe = (l) => fichierDe(l)
  ?? ((l.match(/\*\*\d+\s*(?:Ko|KB)\*\*/g) || []).length >= 2
      || /\d+\s*→\s*\d+\s*(?:Ko|KB)\b/.test(l) ? '(total)' : null);

/* Deux écritures, parce que les documents en ont deux : la flèche de la fiche
   ne répète pas l'unité, le tableau la répète à chaque cellule. On ne prend
   que les DEUX premiers nombres — la colonne « commentaires » du tableau en
   porte d'autres, qui ne sont pas des tailles. */
const chiffresDe = (l) => {
  const fleche = l.match(/(\d+)\s*→\s*(\d+)\s*(?:Ko|KB)\b/);
  if (fleche) return [Number(fleche[1]), Number(fleche[2])];
  const tous = [...l.matchAll(/(\d[\d,  ]*)\s*(?:Ko|KB)\b/g)]
    .map(m => Number(m[1].replace(/[,  ]/g, '')));
  return tous.length >= 2 ? [tous[0], tous[1]] : null;
};

const perimes = [];
const comptes = [];
for (const [doc, attendu] of DOCS) {
  if (!existsSync(join(RACINE, doc))) { comptes.push(`${doc} : absent`); continue; }
  let vus = 0;
  for (const ligne of readFileSync(join(RACINE, doc), 'utf8').split('\n')) {
    const sujet = sujetDe(ligne);
    if (!sujet || !mesure[sujet]) continue;
    const dits = chiffresDe(ligne);
    if (!dits) continue;
    vus++;
    const derive = (dit, vrai) =>
      Math.abs(dit - vrai) > PLANCHER_KO && Math.abs(dit - vrai) / vrai > TOLERANCE;
    if (derive(dits[0], mesure[sujet].avant) || derive(dits[1], mesure[sujet].apres)) {
      perimes.push(`${doc} — ${sujet} : ${dits[0]}→${dits[1]} annoncés, `
        + `${mesure[sujet].avant.toFixed(0)}→${mesure[sujet].apres.toFixed(0)} mesurés`);
    }
  }
  if (vus !== attendu) comptes.push(`${doc} : ${vus} chiffres lus, ${attendu} attendus`);
}
ok('les tailles annoncées par les README sont celles du paquet qu\'on vient d\'assembler',
   perimes.length === 0, perimes.join(' | '));
ok('et chacune a bien été confrontée — aucune ligne n\'a échappé à la lecture',
   comptes.length === 0, comptes.join(' | '));

/* LE DÉGRAISSAGE NE SORT PAS DU PAQUET. C'est la moitié de la règle, et c'est
   celle qui ne se voit pas : le retrait porte sur la COPIE assemblée dans
   dist/paquet, jamais sur les fichiers du dépôt. Les commentaires sont la
   moitié de ce qu'on sait de ce produit — les perdre du dépôt en croyant
   n'alléger qu'un paquet serait une perte sans retour, et elle passerait
   inaperçue jusqu'au jour où quelqu'un ouvrirait content.js pour comprendre
   une décision.

   Une ligne d'écriture qui viserait la racine au lieu de PAQUET suffirait, et
   rien d'autre ici ne la verrait. On relit donc les sources APRÈS l'assemblage
   pour constater qu'elles ont encore leurs commentaires. */
const intacts = SCRIPTS.map((f) => {
  const src = readFileSync(join(RACINE, f), 'utf8');
  return { f, ...compterCommentaires(src) };
});
/* Le seuil est bas exprès : content.js en porte des milliers, mais bridge.js
   est court, et autoriser.js n'en a que deux. Ce qu'on veut attraper n'est pas
   « peu de commentaires », c'est ZÉRO — la signature d'une écriture qui aurait visé la
   racine au lieu du paquet. */
ok('les fichiers du dépôt gardent leurs commentaires — seul le paquet est dégraissé',
   intacts.every(s => s.total > s.legaux),
   intacts.map(s => `${s.f} : ${s.total} commentaires`).join(', '));

/* ── ET LA COLONNE « COMMENTAIRES » DU TABLEAU, QUI DÉRIVAIT ───────────────
   Les tailles de ce tableau sont confrontées à la mesure depuis longtemps ;
   la colonne d'à côté, non. Elle annonçait « 2 873 JS + 83 CSS » pour
   content.js alors que le compteur en trouvait 2 889 — et personne ne
   pouvait le voir, puisque rien ne reliait la phrase au fichier. Exactement
   le défaut que ce bloc existe pour empêcher, une colonne plus loin.

   La lecture prend les nombres AVANT la flèche, sommés — le tableau écrit
   parfois « 2 845 JS + 83 CSS », parfois « 290 » — et celui d'après comme le
   nombre de commentaires légaux conservés. La tolérance est celle des
   tailles : ces chiffres illustrent un ordre de grandeur, ils ne servent pas
   à compter. */
const commParFichier = new Map(intacts.map(s => [s.f, s]));
const commDerive = [];
for (const [doc] of DOCS) {
  if (!existsSync(join(RACINE, doc))) continue;
  for (const ligne of readFileSync(join(RACINE, doc), 'utf8').split('\n')) {
    const f = fichierDe(ligne);
    const s = f && commParFichier.get(f);
    if (!s) continue;
    const m = ligne.match(/\|([^|]*→[^|]*)\|\s*$/);
    if (!m) continue;
    const [avant, apres] = m[1].split('→');
    /* Les deux documents n'écrivent pas les milliers pareil : « 2 928 » avec
       une espace fine côté français, « 2,928 » avec une virgule côté anglais.
       Les deux séparateurs sont donc retirés avant lecture — sans quoi la
       version anglaise se lisait « 2 » puis « 928 ». */
    const dits = [...avant.matchAll(/(\d[\d,   ]*)/g)]
      .reduce((n, x) => n + Number(x[1].replace(/[,   ]/g, '')), 0);
    const legaux = Number((apres.match(/(\d+)/) || [])[1]);
    /* AUCUNE TOLÉRANCE ICI, contrairement aux tailles. Un kilo-octet est une
       mesure qui bouge à chaque caractère ; un nombre de commentaires est un
       ENTIER qu'on peut annoncer juste. La colonne portait « 2 873 JS + 83
       CSS », une décomposition que rien ne sait recalculer et qui dérivait
       sous la tolérance sans jamais alerter. Elle porte désormais le total
       que `compterCommentaires` trouve, et il doit tomber au commentaire
       près. */
    if (dits !== s.total) {
      commDerive.push(`${doc} — ${f} : ${dits} annoncés, ${s.total} comptés`);
    }
    if (Number.isFinite(legaux) && legaux !== s.legaux) {
      commDerive.push(`${doc} — ${f} : ${legaux} légaux annoncés, ${s.legaux} comptés`);
    }
  }
}
ok('…et la colonne « Commentaires » du tableau dit ce que le compteur trouve',
   commDerive.length === 0, commDerive.join(' | '));

/* La notice de licence du code tiers doit avoir SURVÉCU au dégraissage. Ce
   n'est pas une question de style : MIT exige que sa notice accompagne toute
   copie du logiciel, et un paquet qui la perdrait serait en infraction. */
const adb = existsSync(join(PAQUET, 'adblock.js'))
  ? readFileSync(join(PAQUET, 'adblock.js'), 'utf8') : '';
ok('la notice MIT du module anti-pub est toujours dans le paquet',
   /Licence : MIT/.test(adb) && /Copyright \(c\) 2020-present TwitchAdSolutions/.test(adb));

/* Les bibliothèques compilées dans les archives aussi : MIT pour Svelte, ISC
   pour idb. archives/batir.mjs relève lui-même ce qui entre dans le lot. */
const arch = existsSync(join(PAQUET, 'archives.js')) ? readFileSync(join(PAQUET, 'archives.js'), 'utf8') : '';
ok('les licences de Svelte et d\'idb sont toujours dans archives.js',
   /svelte [\d.]+ — Licence[\s\S]*?Permission is hereby granted/.test(arch) && /idb [\d.]+ — Licence[\s\S]*?Permission to use, copy/.test(arch));

// ── 2. Complet, et rien de plus ──────────────────────────────────────────
/* Tout ce que le manifeste NOMME doit être là. C'est ce qui empêche la liste
   blanche de devenir un piège : oublier d'inclure un fichier casse ici, fort. */
const nommes = [
  ...(man.content_scripts ?? []).flatMap(c => [...(c.js ?? []), ...(c.css ?? [])]),
  // Ceux-là, c'est background.js qui les nomme : posés dans les cadres de YouTube, et ouvert en onglet.
  'archives-cadre.js', 'archives-cadre.css', 'autoriser.html',
  ...Object.values(man.icons ?? {}),
  `_locales/${man.default_locale}/messages.json`,
  // Le panneau et son icône de barre d'outils. Un default_popup qui pointe
  // vers un fichier absent donne une popup blanche, sans la moindre erreur
  // visible : c'est exactement le genre d'oubli que ce contrôle existe pour
  // attraper, et le linter ne le voit pas.
  ...(man.action?.default_popup ? [man.action.default_popup] : []),
  ...Object.values(man.action?.default_icon ?? {}),
  // Le service worker, sous les deux écritures : Chrome lit `service_worker`,
  // Firefox lit `scripts`. Les deux nomment le MÊME fichier (cf. l'invariant
  // plus bas), mais c'est ici qu'on vérifie qu'il est bien dans le paquet.
  ...(man.background?.service_worker ? [man.background.service_worker] : []),
  ...(man.background?.scripts ?? []),
  /* LES RESSOURCES ACCESSIBLES AU WEB. La roue de la barre latérale ouvre
     `panneau.html` dans un cadre posé sur Twitch, et c'est cette clé qui l'y
     autorise. Une entrée qui nommerait un fichier absent du paquet donnerait
     un cadre VIDE — sans erreur, sans message, sans rien à déboguer : le
     navigateur refuse la navigation en silence. C'est exactement le défaut que
     ce contrôle existe pour attraper, et le linter ne le voit pas. */
  ...(man.web_accessible_resources ?? []).flatMap(r => r.resources ?? []),
];
const manquants = nommes.filter(f => !dedans.includes(f));
ok('tout ce que le manifeste nomme est dans le paquet',
   manquants.length === 0, JSON.stringify(manquants));

/* Et rien d'autre. Un dossier de la liste part ENTIER, avec ce qu'on y aurait
   oublié : un brouillon dans icons/, une note dans guide/. Chaque fichier d'un
   dossier a donc sa forme. Comparer le paquet à la seule liste ne pouvait pas
   échouer : c'est d'elle qu'il vient d'être assemblé. */
const FORMES = [/^icons\/icon\d+\.png$/, /^_locales\/\w+\/messages\.json$/, /^guide\/\w+\.json$/];
const horsListe = dedans.filter(f => !LIVRE.includes(f) && !FORMES.some(x => x.test(f)));
ok('et rien qui ne vienne de la liste blanche',
   horsListe.length === 0, JSON.stringify(horsListe));

/* Les traductions vont par paires : une locale sans messages.json ferait une
   extension sans nom dans cette langue. */
const locales = readdirSync(join(PAQUET, '_locales'));
const sansMessages = locales.filter(l => !dedans.includes(`_locales/${l}/messages.json`));
ok(`les ${locales.length} locales ont toutes leur messages.json`,
   sansMessages.length === 0, JSON.stringify(sansMessages));

// ── 3a. Invariants du dépôt ──────────────────────────────────────────────
console.log(`\nManifeste ${CIBLE} — invariants du dépôt`);

ok('la version du manifeste suit celle de package.json',
   man.version === pkg.version, `${man.version} / ${pkg.version}`);

if (gecko) {
  /* L'identifiant est OBLIGATOIRE en MV3 : AMO n'en attribue plus. Sans lui,
     ADDON_ID_REQUIRED, et la soumission est refusée. */
  ok('un identifiant d\'extension est déclaré, au format attendu par AMO',
     typeof gecko.id === 'string' && /^[a-zA-Z0-9\-._]*@[a-zA-Z0-9\-._]+$/.test(gecko.id),
     gecko.id ?? '(absent)');

  /* Le plancher était DÉDUIT : world:"MAIN" demande 128,
     data_collection_permissions demande 140. Il est CHOISI depuis la
     4.33.0.14 : 150, comme celui de Chrome — le code ne garde plus de repli
     pour ce que Firefox 150 connaît (moveBefore, until-found, popover). */
  ok('le plancher Firefox est celui que le code suppose : 150',
     parseInt(gecko.strict_min_version, 10) >= 150, gecko.strict_min_version ?? '(absent)');

  /* Obligatoire pour toute NOUVELLE extension depuis le 3 novembre 2025. Pour
     Mozilla, « collecter » veut dire : ce qui sort de l'extension et du
     navigateur, où que cela aille. Sans les archives, rien ne sort d'autre que
     des demandes à Twitch, sur Twitch : « none » est la valeur honnête. Avec
     elles, YouTube reçoit le nom des chaînes suivies et leurs adresses
     YouTube, du texte et des liens lus sur Twitch : « websiteContent »,
     facultatif, que Firefox demande avec l'accès (4.33.0.28). */
  ok('la collecte de données est déclarée : rien d\'obligatoire, et ce que YouTube reçoit en facultatif',
     JSON.stringify(gecko.data_collection_permissions) === '{"required":["none"],"optional":["websiteContent"]}',
     JSON.stringify(gecko.data_collection_permissions));
} else {
  /* Branche Chrome : le manifeste ne doit PAS porter les clés Firefox. Les
     laisser traîner ferait passer un paquet Chrome pour un paquet AMO. */
  ok('aucune clé Firefox ne traîne dans un manifeste Chrome',
     !man.browser_specific_settings, JSON.stringify(man.browser_specific_settings));
}

/* TRUSTED TYPES SUR LES PAGES DE L'EXTENSION (4.33.0.14). Le panneau n'écrit
   jamais de HTML par chaîne — textContent partout, des éléments construits —
   et le manifeste l'exige désormais du navigateur : une affectation à
   innerHTML y serait refusée, et aucune politique ne peut être créée pour la
   permettre (« trusted-types 'none' »). Chrome 83, Firefox 148. Les scripts
   de contenu n'y sont pas soumis : ils vivent dans la page de Twitch. */
const csp = man.content_security_policy?.extension_pages || '';
ok('les pages de l\'extension exigent Trusted Types, et n\'admettent aucune politique',
   /require-trusted-types-for 'script'/.test(csp) && /trusted-types 'none'/.test(csp)
   && /script-src 'self'/.test(csp) && !/unsafe/.test(csp), csp || '(absent)');

/* AUCUNE PERMISSION À L'INSTALLATION, ET UNE SEULE FACULTATIVE (4.33.0.27) :
   youtube.com, que la page Archives lit. Le navigateur la demande quand on
   l'allume, et l'option la retire. L'égalité est stricte : une permission de
   plus, même facultative, doit être écrite ici — et sur les fiches. */
ok('aucune permission n\'est demandée à l\'installation, comme sur l\'autre branche',
   !man.permissions && !man.host_permissions, JSON.stringify({ p: man.permissions, h: man.host_permissions }));
ok('…et une seule est facultative : lire youtube.com, pour les archives',
   JSON.stringify([man.optional_permissions, man.optional_host_permissions]) === JSON.stringify([['scripting'], ['https://www.youtube.com/*']]),
   JSON.stringify([man.optional_permissions, man.optional_host_permissions]));
/* La question part de trois endroits — le fond de tâche, l'option, la page que
   Firefox ouvre. S'ils ne demandaient pas la même chose, l'un croirait avoir un
   accord que l'autre ne voit pas. */
{
  const demandes = ['background.js', 'archives-panneau.js', 'autoriser.js']
    .map((f) => [...readFileSync(join(RACINE, f), 'utf8').matchAll(/^ *(const (?:DONNEES|DEMANDE) = .*)$/gm)].map((m) => m[1]).join('\n'));
  ok('…demandée partout dans les mêmes mots, avec les données que le manifeste déclare',
     new Set(demandes).size === 1 && /const DONNEES = .*data_collection_permissions\?\.optional;\nconst DEMANDE = .*data_collection: DONNEES/.test(demandes[0]),
     JSON.stringify(demandes));
}
/* LE RETRAIT DE L'ACCORD, joué sur le vrai background.js avec un navigateur
   factice qui répond comme les vrais (éprouvé sur Chromium et Firefox 162).
   Chrome : le droit repris, `scripting` reste en place mais chaque appel lève
   AUSSITÔT, sans promesse ; une première écriture s'y prenait, et l'onglet
   ouvert ensuite, sans réponse, se croyait encore autorisé. Firefox : on peut y
   reprendre l'accord des données seul, en laissant le site. */
{
  const fond = async ({ donnees, accorde, leve }) => {
    const ecoute = {}, dit = [], demandes = [], retires = [];
    const evenement = (nom) => ({ addListener: (f) => { ecoute[nom] = [...(ecoute[nom] ?? []), f]; } });
    const tout = new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => {} : undefined) });
    const API = {
      runtime: { id: 'moi', onMessage: evenement('message'), onInstalled: tout, onStartup: tout, onConnect: tout, onSuspend: tout, getURL: (x) => x,
        getManifest: () => (donnees ? { browser_specific_settings: { gecko: { data_collection_permissions: { required: ['none'], optional: donnees } } } } : {}) },
      permissions: { onAdded: evenement('donne'), onRemoved: evenement('repris'), request: async (d) => { demandes.push(d); return accorde(d); }, contains: async (d) => accorde(d), remove: async () => true },
      scripting: { getRegisteredContentScripts: async () => [{ id: 'archives' }], updateContentScripts: async () => {}, registerContentScripts: async () => {},
        unregisterContentScripts: (x) => { if (leve) throw new Error('not available in this context'); retires.push(...x.ids); return Promise.resolve(); } },
      tabs: { query: async () => [{ id: 1 }], sendMessage: async (_, m) => { if (m.type === 'tse-archives') dit.push(m.arg.oui); }, onRemoved: tout, onUpdated: tout, onActivated: tout, create: async () => {} },
      action: { onClicked: tout, setBadgeText() {} },
    };
    runInNewContext(readFileSync(join(RACINE, 'background.js'), 'utf8'), { chrome: API, browser: API, console, setTimeout, clearTimeout, URL, Map, Set, Promise });
    const demander = async (action) => { for (const f of ecoute.message) { const r = f({ type: 'tse-archives-fond', action }, { id: 'moi' }, () => {}); if (r?.then) return r; } return undefined; };
    return { demander, dit, demandes, retires, reprendre: async () => { for (const f of ecoute.repris) await f({}); } };
  };
  const chrome = await fond({ accorde: () => false, leve: true });
  await chrome.reprendre();
  ok('l\'accord repris dans Chrome : le fond de tâche le dit aux onglets, et le redit à qui le demande ensuite',
     chrome.dit.join() === 'false' && (await chrome.demander('etat'))?.acces === false, JSON.stringify({ dit: chrome.dit, etat: await chrome.demander('etat') }));
  const site = (d) => !d.data_collection;   // l'accès au site est resté ; l'accord des données, repris
  const firefox = await fond({ donnees: ['websiteContent'], accorde: site });
  await firefox.reprendre();
  ok('…dans Firefox, l\'accord des données repris seul arrête tout de même les archives, et retire leur script',
     firefox.dit.join() === 'false' && firefox.retires.includes('archives') && (await firefox.demander('etat'))?.acces === false, JSON.stringify({ dit: firefox.dit, retires: firefox.retires }));
  await firefox.demander('autoriser'); await chrome.demander('autoriser');
  ok('…et la question porte les données que le manifeste déclare, là où il en déclare',
     JSON.stringify(firefox.demandes[0]?.data_collection) === '["websiteContent"]' && chrome.demandes.length === 1 && !('data_collection' in chrome.demandes[0]), JSON.stringify([firefox.demandes, chrome.demandes]));
}

/* Le cœur du portage : le bloc content_scripts doit être MOT POUR MOT le même
   d'une branche à l'autre, sans quoi les deux extensions cessent d'être le même
   produit — la seule chose que l'auteur a demandé de garantir. */
const MATCHES = ['https://www.twitch.tv/*', 'https://twitch.tv/*', 'https://player.twitch.tv/*'];
const CS_ATTENDU = [
  /* L'anti-pub et les ponts d'iframe, en monde MAIN et dans TOUTES les
     frames : chacun ne s'éveille que dans la frame qui porte son nom (cf. les
     en-têtes d'adblock.js et de cadres.js). L'anti-pub d'abord, comme
     toujours. */
  { matches: MATCHES, js: ['adblock.js', 'cadres.js'],
    run_at: 'document_start', world: 'MAIN', all_frames: true },
  /* Le produit, en monde MAIN — c'est ce qui lui permet d'exposer window.tse
     et de lire le JavaScript de Twitch. Dans le cadre principal SEULEMENT
     (4.25.0.9) : il n'a rien à faire dans une iframe, et l'y injecter coûtait
     25 à 47 ms d'analyse et de compilation par iframe, sur le fil de la page
     qui la porte. */
  { matches: MATCHES, js: ['content.js'],
    run_at: 'document_start', world: 'MAIN', all_frames: false },
  /* Le pont vers le panneau, en monde ISOLATED — le seul contexte de ce
     produit qui ait accès aux API chrome.*, et le seul qui en ait besoin.
     all_frames: false parce qu'il n'a rien à faire dans l'iframe de l'aperçu :
     un port par iframe, et le service worker ne saurait plus lequel répond
     pour l'onglet. bridge.js porte de toute façon la même garde à
     l'exécution — le manifeste évite l'injection, la garde évite le doute. */
  { matches: MATCHES, js: ['bridge.js'],
    run_at: 'document_start', world: 'ISOLATED', all_frames: false },
  /* Les archives YouTube (4.33.0.27), en monde ISOLATED : elles parlent au
     fond de tâche, et leurs réglages ne sont pas ceux de la page. Le site
     seul — pas player.twitch.tv, qui n'a ni barre ni page à remplir. */
  { matches: ['https://www.twitch.tv/*'], js: ['archives.js'], css: ['archives.css'],
    run_at: 'document_start', world: 'ISOLATED', all_frames: false },
];
ok('le bloc content_scripts est identique à celui de l\'autre branche',
   JSON.stringify(man.content_scripts) === JSON.stringify(CS_ATTENDU),
   JSON.stringify(man.content_scripts));

/* ── TROIS FICHIERS DANS UNE MÊME PORTÉE : LA RÉPARTITION DES NOMS ─────────
   adblock.js, cadres.js et content.js tournent en monde MAIN, où tout nom
   déclaré au premier niveau devient une globale de la PAGE. Dans le cadre
   principal, les trois se suivent : un nom déclaré au premier niveau par deux
   d'entre eux fait échouer le second fichier ENTIER, avant sa première ligne
   — c'est le « has already been declared » que le rapport de la 4.24.0.40 a
   montré, quand deux exemplaires de l'extension se croisaient. Rien d'autre
   que ce contrôle ne le verrait avant la page : chaque fichier, lu seul, est
   valide, et ESLint les lit seuls.

   Quatre règles, et la répartition (4.25.0.9) ne tient que par les quatre :
     1. aucun nom commun au premier niveau des trois fichiers ;
     2. ce que cadres.js emprunte au vocabulaire de content.js — nom de frame,
        type de message —, il le redéclare dans son BLOC, et à la même valeur :
        dans une iframe, content.js n'est pas là pour le lui prêter ;
     3. content.js n'emploie aucun nom propre à cadres.js ou à adblock.js : ce
        serait une dépendance à l'ordre de deux entrées du manifeste, que rien
        ne garantit, et elle ne casserait qu'en production ;
     4. cadres.js garde au premier niveau des noms à lui : c'est la garde qui
        fait échouer le second jeu de ponts d'un double exemplaire.
   Les noms sont lus par acorn, jamais par une expression régulière : un
   commentaire qui cite TSE_PUB_REPERES n'est pas un emploi. */
{
  const MONDE_MAIN = ['adblock.js', 'cadres.js', 'content.js'];
  const source = Object.fromEntries(MONDE_MAIN.map(f => [f, readFileSync(join(RACINE, f), 'utf8')]));
  const OPTS = { ecmaVersion: 'latest', sourceType: 'script' };
  // Les noms qu'une liste d'instructions déclare à SON niveau, avec le texte
  // de leur valeur. Un motif de déstructuration n'est pas lu : il est signalé.
  const declares = (instructions, texte) => {
    const m = new Map();
    for (const n of instructions) {
      if (n.type === 'VariableDeclaration') {
        for (const d of n.declarations) {
          m.set(d.id.type === 'Identifier' ? d.id.name : `(motif ${d.id.type})`,
                d.init ? texte.slice(d.init.start, d.init.end) : '');
        }
      } else if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) {
        m.set(n.id.name, texte.slice(n.start, n.end));
      }
    }
    return m;
  };
  const arbre = Object.fromEntries(MONDE_MAIN.map(f => [f, Parser.parse(source[f], OPTS)]));
  const premier = Object.fromEntries(MONDE_MAIN.map(f => [f, declares(arbre[f].body, source[f])]));
  const emplois = Object.fromEntries(MONDE_MAIN.map(f => [f,
    new Set([...tokenizer(source[f], OPTS)].filter(t => t.type.label === 'name').map(t => t.value))]));
  // Le bloc de cadres.js : les blocs nus de son premier niveau, à LEUR niveau.
  const bloc = declares(arbre['cadres.js'].body.filter(n => n.type === 'BlockStatement')
    .flatMap(b => b.body), source['cadres.js']);

  const communs = [];
  for (let i = 0; i < MONDE_MAIN.length; i++) {
    for (let j = i + 1; j < MONDE_MAIN.length; j++) {
      for (const nom of premier[MONDE_MAIN[i]].keys()) {
        if (premier[MONDE_MAIN[j]].has(nom)) communs.push(`${nom} (${MONDE_MAIN[i]}, ${MONDE_MAIN[j]})`);
      }
    }
  }
  const motifs = MONDE_MAIN.flatMap(f => [...premier[f].keys()].filter(n => n.startsWith('(motif')).map(n => `${f} : ${n}`));
  ok('1. adblock.js, cadres.js et content.js ne déclarent aucun nom commun au premier niveau',
     communs.length === 0 && motifs.length === 0, [...communs, ...motifs].join(', '));

  const empruntes = [...premier['content.js'].keys()].filter(n => emplois['cadres.js'].has(n));
  const manquants = empruntes.filter(n => !bloc.has(n));
  const differents = [...bloc.keys()].filter(n => premier['content.js'].has(n)
    && bloc.get(n) !== premier['content.js'].get(n))
    .map(n => `${n} : ${bloc.get(n)} ≠ ${premier['content.js'].get(n)}`);
  const partages = [...bloc.keys()].filter(n => premier['content.js'].has(n));
  /* Dix-huit, le nombre que les deux en-têtes écrivent : un nom partagé de
     plus doit y être dit, et ce contrôle le rappelle. Quatorze jusqu'à la
     4.26.0.1 ; l'ambiance du héros de l'accueil en a ajouté deux, la
     qualité de sa vidéo un (4.32.0.1), le nom des lecteurs du zapping un
     (4.33.0). */
  ok(`2. cadres.js redéclare dans son bloc, à la même valeur, les ${partages.length} noms qu'il emprunte à content.js`,
     manquants.length === 0 && differents.length === 0 && partages.length === 18
     && empruntes.length === partages.length,
     JSON.stringify({ manquants, differents, partages: partages.length, empruntes: empruntes.length }));

  const caches = ['cadres.js', 'adblock.js'].flatMap(f => [...premier[f].keys()]
    .filter(n => emplois['content.js'].has(n)).map(n => `${n} (${f})`));
  ok('3. content.js n\'emploie aucun nom déclaré par cadres.js ou adblock.js',
     caches.length === 0, caches.join(', '));

  /* LEXICAUX, pas seulement déclarés : deux `var` ou deux `function` du même
     nom cohabitent sans bruit d'un script à l'autre, et ne garderaient rien. */
  const garde = arbre['cadres.js'].body
    .filter(n => (n.type === 'VariableDeclaration' && n.kind !== 'var') || n.type === 'ClassDeclaration')
    .flatMap(n => (n.declarations ?? [n]).map(d => d.id.name));
  ok(`4. cadres.js garde ${garde.length} noms à lui au premier niveau — la garde d'un double exemplaire`,
     garde.length > 0, garde.join(', '));
}

/* ── LE FOND DE TÂCHE, ET LA SEULE DIVERGENCE ASSUMÉE DU PORTAGE ──────────
   Chrome lit `background.service_worker` ; Firefox lit `background.scripts`
   et IGNORE l'autre. Les deux écritures peuvent cohabiter dans un manifeste
   unique — c'était la première tentative — mais l'addons-linter rend alors
   BACKGROUND_SERVICE_WORKER_IGNORED, et le cliquet d'avertissements de ce
   dépôt est à zéro. Un plafond qu'on relève pour se donner raison cesse
   d'être un cliquet.

   Chaque branche porte donc la forme que sa cible sait lire. Ce qui ne doit
   JAMAIS diverger, c'est le FICHIER qu'elle nomme : deux noms différents
   donneraient un panneau vivant sur un navigateur et muet sur l'autre, sans
   qu'aucun linter ne s'en émeuve. C'est ce que ce contrôle tient — des deux
   côtés, puisque ce fichier-ci est le même sur les deux branches. */
const FOND = 'background.js';
ok('le fond de tâche est déclaré dans la forme que cette cible sait lire',
   gecko ? man.background?.scripts?.length === 1 && man.background.scripts[0] === FOND
         : man.background?.service_worker === FOND,
   JSON.stringify(man.background));
ok('…et pas dans celle de l\'autre, que ce navigateur ignorerait',
   gecko ? man.background?.service_worker === undefined
         : man.background?.scripts === undefined,
   JSON.stringify(man.background));

/* L'icône de la barre d'outils ouvre le panneau, et rien d'autre : pas de
   `default_area`, pas d'onglet, pas de fenêtre. Si `default_popup` disparaît,
   le clic déclencherait `action.onClicked` — que personne n'écoute ici — et
   l'icône deviendrait inerte sans le moindre message. */
ok('l\'icône de la barre d\'outils ouvre bien le panneau',
   man.action?.default_popup === 'panneau.html', JSON.stringify(man.action));

/* ── ET SON INFOBULLE DIT CE QU'ON TROUVE DERRIÈRE ─────────────────────────
   L'icône est cachée derrière la pièce de puzzle chez la plupart des gens ;
   celui qui la survole enfin mérite autre chose que le nom du produit, qu'il
   connaît déjà. La clé est lue par le MANIFESTE, pas par le panneau — c'est
   pourquoi la parité la range avec `extName` et `extDescription` — et rien
   d'autre ne vérifierait qu'elle existe : un « __MSG_… » qui ne correspond à
   aucun message donne une infobulle VIDE, silencieusement.

   ON VÉRIFIE LES DOUZE, pas seulement la locale par défaut : une infobulle
   traduite dans onze langues sur douze est exactement le genre de trou qu'on
   ne voit jamais depuis sa propre machine. */
{
  const titre = man.action?.default_title || '';
  const m = /^__MSG_([A-Za-z0-9_]+)__$/.exec(titre);
  ok('…et son infobulle passe par une clé de message, pas par du texte en dur',
     !!m, titre);
  if (m) {
    const sans = locales.filter((l) => {
      try {
        const t = JSON.parse(readFileSync(
          join(RACINE, '_locales', l, 'messages.json'), 'utf8'));
        return !t[m[1]] || !String(t[m[1]].message || '').trim();
      } catch { return true; }
    });
    ok(`…et les ${locales.length} locales portent toutes « ${m[1]} »`,
       sans.length === 0, sans.join(', '));
  }
}

// ── 3b. Le juge extérieur ────────────────────────────────────────────────
if (!gecko) {
  /* L'addons-linter est l'outil d'AMO. Le lancer sur un manifeste Chrome
     rendrait ADDON_ID_REQUIRED — une erreur vraie pour Firefox, sans objet
     pour le Chrome Web Store. On s'arrête donc ici, en le disant. */
  console.log('\nPaquet Chrome — addons-linter non applicable (outil d\'AMO), ignoré.');
  console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'paquet Chrome OK'}\n`);
  process.exit(echecs ? 1 : 0);
}

console.log('\nPaquet Firefox — verdict de web-ext (addons-linter, celui d\'AMO)');
let rapport;
try {
  const sortie = execFileSync('npx', ['web-ext', 'lint', '--source-dir', PAQUET, '--output', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
  rapport = JSON.parse(sortie);
} catch (e) {
  // web-ext sort en code non nul dès qu'il trouve quelque chose ; le JSON est
  // sur stdout malgré tout, et c'est lui qui fait foi.
  try { rapport = JSON.parse(e.stdout || ''); }
  catch { console.log('  ✗ web-ext n\'a pas pu être exécuté —', e.message); process.exit(1); }
}
const { errors = 0, warnings = 0 } = rapport.summary ?? {};
for (const e of rapport.errors ?? []) console.log('    ERREUR', e.code, '—', e.message);
ok('zéro erreur : le paquet est recevable par AMO', errors === 0, String(errors));

/* Le cliquet est maintenant à ZÉRO partout. Il a d'abord servi à tenir les
   douze avertissements du rendu pendant qu'ils existaient ; ils ont été
   supprimés en 3.56.0 (le rendu construit des nœuds, plus des chaînes), et le
   plafond descend avec eux. Un plafond qu'on ne resserre pas après une
   correction cesse d'être un cliquet pour devenir une permission. */
const PLAFOND = {};
const parFichier = {};
for (const w of rapport.warnings ?? []) {
  const f = w.file || '(paquet)';
  (parFichier[f] = parFichier[f] || {});
  parFichier[f][w.code] = (parFichier[f][w.code] || 0) + 1;
}
const depassements = [];
for (const [f, codes] of Object.entries(parFichier)) {
  const total = Object.values(codes).reduce((a, b) => a + b, 0);
  const autres = Object.keys(codes).filter(c => c !== 'UNSAFE_VAR_ASSIGNMENT');
  if (autres.length) depassements.push([f, 'code inattendu', autres]);
  else if (total > (PLAFOND[f] ?? 0)) depassements.push([f, total, '>', PLAFOND[f] ?? 0]);
}
ok('aucun fichier au-dessus de son plafond d\'avertissements connus',
   depassements.length === 0, JSON.stringify(depassements));

/* Et surtout : plus AUCUN avertissement venu de l'outillage. C'est le contrôle
   qui aurait attrapé le premier envoi. */
const outillage = Object.keys(parFichier)
  .filter(f => f !== 'content.js' && f !== 'cadres.js' && f !== '(paquet)');
ok('aucun avertissement venu de l\'outillage — il n\'est plus dans le paquet',
   outillage.length === 0, JSON.stringify(outillage));

console.log(`\n${echecs ? `${echecs} ÉCHEC(S)` : 'paquet Firefox OK'}  (${warnings} avertissement${warnings > 1 ? 's' : ''})\n`);
process.exit(echecs ? 1 : 0);
