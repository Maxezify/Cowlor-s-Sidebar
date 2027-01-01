# Les fiches des deux magasins

> Sur les branches Chrome, ces fiches sont celles du Chrome Web Store ; sur les
> branches Firefox, celles d'addons.mozilla.org. Elles sont identiques **à une
> ligne près** par langue : celle qui nomme le bouton d'installation, « Ajouter à
> Chrome » ou « Ajouter à Firefox ». Le produit décrit est le même.

Ce dossier est la **source** de ce qui est publié sur la fiche. Le tableau de
bord des magasins n'a pas d'historique lisible : sans copie versionnée ici, la seule
trace d'une formulation est la fiche elle-même, et une correction d'il y a six
mois est introuvable. Ces fichiers existent pour ça.

Le texte est en **clair** : le champ de description longue du tableau de bord
n'interprète ni Markdown ni HTML. Les `★`, les `➤`, les émojis et les filets
`━` sont donc des caractères, pas une mise en forme — ils survivent au
copier-coller.

Le ton est celui de la fiche d'origine, écrite par l'auteur : deuxième personne,
enthousiaste, titres en capitales encadrés d'étoiles, un émoji par section. Une
traduction qui l'aplatirait en prose neutre serait une régression, même exacte.

`npm run store` tient ce que douze fiches de deux cents lignes rendent
impossible à relire : leur **squelette** doit être identique — même nombre de
sections, de séparateurs, de puces et d'étoiles que la fiche anglaise — la liste
des dix langues doit être complète partout, la ligne d'installation doit nommer
le bon magasin (le polonais décline le nom, « Firefoksa », donc le contrôle
cherche la racine et non le mot entier), et les libellés que la fiche cite mot
pour mot doivent exister dans `content.js`. Ce dernier point vient d'une erreur
réelle : la fiche a promis un badge d'étiquettes pendant dix versions avant
qu'il n'existe.

## Les douze fiches

| Fichier | Locale du tableau de bord |
| --- | --- |
| `description-en.txt` | English — **la version de référence**, celle d'où partent les onze autres |
| `description-fr.txt` | Français |
| `description-de.txt` | Deutsch |
| `description-es.txt` | Español (Espagne : *ratón*, *directo*, *vosotros*) |
| `description-es-419.txt` | Español (Latinoamérica : *mouse*, *en vivo*, voseo) |
| `description-pt-BR.txt` | Português (Brasil) |
| `description-pt-PT.txt` | Português (Portugal) |
| `description-it.txt` | Italiano |
| `description-pl.txt` | Polski |
| `description-ru.txt` | Русский |
| `description-ja.txt` | 日本語 |
| `description-zh-CN.txt` | 简体中文 |

La **description courte** (132 caractères, celle qui s'affiche sous le nom) ne
se saisit pas ici : elle vient du manifeste, clé `extDescription` de
`_locales/<langue>/messages.json`. Rien à recopier, le Store la lit du paquet.

## Ce qui doit rester vrai

Les douze fiches se tiennent par leur structure : **17 sections `➤`**, **5
séparateurs**, **78 puces** et **2 étoiles**. C'est le profil de la fiche
anglaise, et `npm run store` le compare à celui des onze autres : une section
oubliée en traduisant se voit à ce compte-là, immédiatement. Ces nombres ne se
recopient pas : le script les DÉDUIT de la fiche anglaise, si bien qu'ajouter
une section aux douze les met à jour toute seule — ils sont ici pour être lus,
pas pour être tenus à jour à la main. Et ils se périment en silence quand on
les recopie quand même : ces quatre nombres annonçaient 85 puces et 112 étoiles
alors que les fiches en portaient 86 et 114, parce que rien ne relie la phrase
au compteur. Le script, lui, ne s'est jamais trompé — il mesure.

Treize affirmations sont **vérifiables dans le code**, et doivent changer le
jour où le code change :

1. **« Six façons de trier »** — `getSortButtons()` en rend six. C'était cinq
   avant la 3.44 ; la fiche l'a dit faux pendant une dizaine de versions.
2. **Le bloc console** — `tse.scores()`, `tse.scores.raw()`, `tse.subs()`,
   `tse.subs.refresh()`, `tse.reset()` existent tous sur `window.tse`. Depuis
   la 3.62 la fiche peut aussi promettre le **panneau de la barre d'outils** :
   `manifest.json` porte `action.default_popup`, et `npm run addon` vérifie
   qu'il pointe bien sur `panneau.html`. La console n'est pas remplacée pour
   autant — le panneau en est un client de plus, et la fiche ne doit pas
   laisser croire l'inverse.
3. **« Aucune permission à l'installation »** —
   `manifest.json` ne porte aucune clé `permissions` ni `host_permissions` ;
   depuis la 4.33.0.27 il porte `optional_permissions` (`scripting`) et
   `optional_host_permissions` (`https://www.youtube.com/*`), que la fiche
   annonce comme la seule permission proposée, plus tard, et refusable. Hors
   de cet accord,
   seuls les `matches` des content scripts donnent accès à `www.twitch.tv`,
   `twitch.tv` et `player.twitch.tv`, tous trois sous le même domaine. Le
   panneau de la 3.62 n'a rien changé à cela, et ce n'était pas gratuit : la
   voie courte — le panneau appelant `chrome.tabs.sendMessage` — aurait exigé
   une permission d'hôte. C'est l'onglet qui appelle, précisément pour que
   cette phrase reste vraie. Voir la section « Le panneau de la barre
   d'outils » du README principal.
4. **« Des appels anonymes »** — vrai des requêtes que l'extension émet
   elle-même : `credentials: 'omit'`, Client-ID public, aucun jeton. Pour
   YouTube, le cadre qui les fait est `credentialless` depuis la 4.33.0.28 : sans
   cela, Chrome y chargeait la page avec les cookies du navigateur. Le lecteur d'une
   vidéo, lui, est celui de YouTube et peut reconnaître un compte : la fiche le dit
   dans la même puce, et le scénario 242 tient les attributs du cadre. « Elle
   n'agit que sur twitch.tv » : l'accord vaut pour les cadres de YouTube où qu'ils
   soient, et `archives-cadre.js` s'arrête à sa première ligne hors de Twitch.
5. **« Une exception, dite tout haut »** — le relevé des abonnements charge
   `twitch.tv/subscriptions` dans une iframe, et cette page-là est authentifiée
   par le navigateur. Le point 4 ne la couvre pas ; c'est pourquoi la fiche la
   nomme séparément, juste après lui, au lieu de la laisser passer sous
   « anonyme ». Voir la section « Vie privée » du README principal. Sa
   fréquence se dit exactement depuis la 4.24.0.38 : toutes les six heures
   PAR DÉFAUT (`abosPeriode`, 3, 6, 12 ou 24), plus tôt seulement après un
   relevé qui n'a rien trouvé (`SUBS_PAGE_EMPTY_RETRY`) ou sur « Relever
   maintenant ». Les fiches disaient « au plus une fois toutes les six
   heures » : la période était devenue un réglage sans qu'elles suivent. Les
   deux moitiés de la phrase sont au contrat `PROMESSES`, et le bouton est
   cité sous le libellé de chaque langue (voir le point 11).
6. **« Le blocage de pub reste à sa place »** — `adblock.js` ne s'active que
   dans l'aperçu que l'extension ouvre elle-même : une iframe nommée
   `tse-apercu`, posée par une page twitch.tv. Le lecteur principal n'est
   jamais touché. Jusqu'à la 4.24.0.1, la garde se contentait d'« une iframe »
   (`window.top !== window`), et un lecteur Twitch intégré à un autre site
   était touché aussi : la phrase de la fiche n'était pas exacte.
7. **« Code source entièrement lisible »** — `content.js` et `adblock.js` sont
   livrés **ni minifiés ni obscurcis** : mêmes noms, mêmes lignes, même
   indentation que dans le dépôt. `archives.js` et `archives-cadre.js`
   (4.33.0.27) sont COMPILÉS depuis `archives/`, sans être minifiés ; les
   sources sont publiques, `npm run archives` refait les deux fichiers et
   `npm run archives-controle` prouve qu'ils en sortent à l'octet près — c'est
   ce qu'il faut répondre à une revue qui les demande. Depuis la 3.59 le paquet part en revanche
   **sans les commentaires** — ceux du JavaScript, et depuis la 3.60 ceux du
   CSS aussi (3623 → 2072 Ko) ; la phrase reste vraie au mot près — c'est de
   lisibilité qu'elle parle, pas d'annotations — et les commentaires, eux,
   sont dans le dépôt public. Ce chiffre-là est confronté à la mesure par
   `npm run addon` : il a été faux, et personne ne l'a vu. Les mentions
   légales, elles, restent dans le paquet : la licence MIT d'`adblock.js` et
   les deux crédits OpenMoji de `content.js` l'exigent. Voir
   `tests/outils/degraisser.mjs`.
8. **« Subathon · JOUR 10 »** — le badge de subathon existe (`uiBadgeSubathon`,
   les dix tables), et la détection qui le déclenche ne lit QUE le titre du
   direct et les tags. La fiche promet aussi la pastille « J9 » contre le
   pseudo et l'arc-en-ciel : les deux sont posés par `appliquerSubathon` et par
   les keyframes `tse-subathon-teinte` / `tse-subathon-badge`. Le contrôle
   `CITES` de `tests/outils/store.mjs` tient la partie stable du libellé.
9. **« Étiquettes de contenu … forment leur propre badge »** — `updateCclBadge`
   les pose en tête des badges de l'aperçu, depuis les identifiants que rend
   `contentClassificationLabels`. Cette phrase a été FAUSSE de la 3.44 à la
   3.54 : la fiche promettait un badge que rien n'implémentait, et personne ne
   s'en était aperçu parce qu'aucun contrôle ne relie une promesse de fiche à
   une ligne de code. Cette liste-ci est ce contrôle ; elle n'existe que pour
   ça.
10. **« Clair ou sombre, elle suit »** — `themeTwitch()` lit le thème de la page
   (`data-a-theme`, puis les classes `tw-root--theme-*`, puis la luminance du
   fond en dernier recours), `appliquerTheme()` pose `data-tse-theme` sur
   `<html>`, et un `MutationObserver` sur cet attribut fait la bascule SANS
   rechargement — c'est ce qui autorise la fiche à promettre « à la seconde où
   vous basculez ». La promesse des couleurs recalculées tient au bloc
   `html[data-tse-theme="light"]` du CSS, où chaque badge a sa teinte propre :
   la fiche dit « mesurée sur le fond exact où il s'affiche », et c'est le
   scénario 115 du banc qui le vérifie — il bascule la page en clair sans la
   recharger, puis mesure chaque texte de l'extension contre le seuil AA, dans
   les deux thèmes. La dernière puce — moins d'animation — répond à
   `prefers-reduced-motion`, et depuis la 4.9 elle dit bien ce que le produit
   fait : le mouvement cesse, le signal continue (scénarios 113, 114 et 116).
   Le contrôle `PROMESSES` de `tests/outils/store.mjs` relie ces deux phrases-là au
   code, comme `CITES` le fait pour les libellés.
11. **« Réglages … vingt et un réglages »** — la table `OPT_DEFS` de
   `content.js` en porte vingt et un depuis la 4.24.0.33 (la pastille de
   collaboration, partie avec elle), vingt-deux depuis la 4.24.0.17
   (l'alignement automatique de la salle), vingt et un depuis la 4.24.0.7 (le
   compteur de la salle multistream), vingt depuis la 4.22.0. Jusqu'à la
   4.24.0.38, les fiches l'appelaient « un onglet Options » : rien ne porte ce
   nom dans le panneau, qui affiche « Réglages ». `npm run store` exige
   désormais que chaque fiche cite, entre guillemets, le libellé que SA langue
   affiche pour cette section et pour « Relever maintenant ». Le scénario 117 compte la
   table ET relit le mot dans les douze fiches et dans la phrase du panneau
   qui remet tout par défaut : la 4.22.0 a ajouté un réglage, et ces
   vingt-quatre phrases disaient encore « dix-neuf » sans que rien ne le
   signale. Le 120 vérifie que chaque réglage a sa ligne
   dans le panneau, et `npm run parity` qu'aucun n'est affiché sous son
   identifiant brut. La fiche promet aussi trois choses précises, toutes
   éprouvées : que l'aperçu puisse garder ses badges SANS la vidéo (scénario
   119), que le relevé des abonnements puisse s'espacer jusqu'à une fois par
   jour (`abosPeriode`, dont la liste de valeurs porte le 24), et que chaque
   mémoire s'efface séparément (l'action `purge`, trois branches). La
   quatrième — l'export en texte — est du panneau seul, et c'est pourquoi elle
   ne figure pas au contrat `PROMESSES` : il ne relie la fiche qu'à
   `content.js`.

   **Deux de ces phrases ont été fausses pendant une version.** La fiche
   promettait que le relevé des abonnements « se coupe d'un clic » et que
   l'apprentissage des visites en faisait autant ; les deux réglages ont été
   retirés juste après, et les douze fiches ont continué de les promettre.
   C'est la faute que `CITES` empêche dans l'autre sens — promettre ce qui
   n'existe pas ENCORE — et elle n'était couverte par rien. Les deux phrases
   réécrites sont maintenant au contrat.
12. **« La salle multistream »** — entrée dans les fiches à la 4.24.0.38 ;
   elle existait depuis des versions sans qu'aucune n'en dise un mot. Elle
   promet deux chiffres, tenus au contrat `PROMESSES` là où ils se décident :
   six streams au plus (`SALLE_MAX`) et les touches 1 à 6 (le gestionnaire de
   clavier de la salle). Le reste — le calage sur le son commun, pas de points
   de chaîne, les publicités — est le chapitre « La salle multistream » du
   mode d'emploi, dit avec les mêmes mots.
13. **« L'agenda »** — entré dans les fiches avec lui, à la 4.25.0. Ses deux
   promesses de fond sont au contrat `PROMESSES`, chacune liée à la requête
   qui la tient : la rediffusion « à un clic » à `TseAgendaDiffusions`, les
   directs programmés à `TseAgendaProgramme`. Ses trois libellés — le groupe,
   « Sa semaine », « Sans rediffusion » — sont cités sous ceux de chaque
   langue (`LIBELLES`). La 4.25.0.1 y ajoute la pastille « Abonnés » des
   rediffusions réservées aux abonnés : son libellé est cité de même, et sa
   promesse — le dire avant le clic — est liée au champ qui la tient,
   `resourceRestriction { type }`. « Huit semaines en arrière, deux en avant » est du
   panneau seul (`AGENDA_PASSE`, `AGENDA_FUTUR`), et c'est pourquoi la phrase
   n'est pas au contrat, qui ne relie la fiche qu'à `content.js` ; le scénario
   208 du banc tient les deux bornes. « Rien n'est écrit : tout vit dans
   l'onglet » est vrai par construction — le module `agenda` de `content.js`
   ne touche ni `localStorage` ni `chrome.storage`, et le scénario 207 le
   vérifie.

## Images

Trois emplacements, trois commandes, et une contrainte commune que le tableau de
bord rappelle sur chacun : **JPEG ou PNG 24 bits, sans alpha**.

| Emplacement | Taille | Commande | Fichiers |
| --- | --- | --- | --- |
| Bannière en haut de la page | 1400 × 560 | `npm run banniere` | `00-banniere-<L>.png` |
| Captures d'écran | 1280 × 800 | `npm run promo` | `01-apercu-<L>.png` … `05-abonnes-<L>.png` |
| Petite tuile promotionnelle | 440 × 280 | `npm run tuile-produit` | `tuile-E-produit.png` |

`<L>` est la clé de capture de la fiche, **une par langue** : `en`, `fr`, `de`,
`es`, `es419`, `ptbr`, `ptpt`, `it`, `pl`, `ru`, `ja`, `zh`. Douze fiches, douze
jeux d'images — soit 12 bannières et 60 captures. Les cinq langues arrivées avec
la 3.57 ont d'abord eu leur texte sans leurs images ; c'est le genre d'écart
qu'aucune relecture ne rattrape, puisque les images ne sont pas dans le dépôt.
`npm run store` compte donc les langues des trois tables de discours
(`promo-run.mjs`, `promo-marquee.mjs`, `SECTION` dans `promo.mjs`) et les
confronte aux fiches présentes.

Tout sort dans `promo/`, ignoré par git : ce sont des artefacts, régénérables à
l'identique. Et tout sort **sans canal alpha** — ce n'était pas le cas avant
qu'on écrive la bannière : les images étaient en RGBA, opaques mais de type 6,
ce que le Store est en droit de refuser. `promo.mjs` encode désormais le PNG
lui-même et relit son propre en-tête. Pour vérifier de l'extérieur :

```bash
file promo/*.png    # doit dire « 8-bit/color RGB », jamais « RGBA »
```

### Les polices

Les captures embarquent les leurs : une image publiée ne doit pas dépendre du
réseau. Inter couvre le latin et le cyrillique en quatre fichiers figés ; le
japonais et le chinois sont servis par deux sous-ensembles de Noto **taillés aux
caractères de ces images**, que `npm run polices` refait. Ces deux-là se
périment — un idéogramme ajouté dans `content.js` et absent du sous-ensemble
sortirait en carré vide. C'est pourquoi chaque déclenchement mesure, sur la page
rendue, tous les caractères qu'elle affiche, et s'arrête plutôt que de
photographier ce qu'aucune police embarquée ne couvre. Voir
`promo-fonts/README.md`.

### Les cinq captures, et leur ordre

Le Store n'en accepte que **cinq**, et il en sortait six : une restait donc au
vestiaire, et la fiche choisissait à chaque publication ce qu'elle n'allait PAS
montrer. Elles sont désormais cinq, écrites pour être cinq. Le numéro du fichier
EST le rang : la première image est celle que la vignette du Store montre à tout
le monde, la cinquième celle que presque personne ne fait défiler jusqu'à voir.

| Rang | Fichier | Pourquoi là |
| --- | --- | --- |
| 1 | `01-apercu-<L>.png` | la fonction phare, et la seule image vue par tout le monde : elle doit dire « barre latérale Twitch » ET « voilà ce qu'elle fait de mieux » |
| 2 | `02-carte-<L>.png` | la valeur de tous les jours, celle qu'on voit sans rien faire : durée, co-streams, subathons |
| 3 | `03-frise-<L>.png` | « Précédemment sur ce live » — ce qui n'existe nulle part ailleurs, et ce qui demande le plus à être montré pour être compris |
| 4 | `04-top-<L>.png` | la portée : l'extension ne s'arrête pas aux chaînes suivies |
| 5 | `05-abonnes-<L>.png` | le plus personnel, et l'endroit où la promesse de vie privée se dit le mieux |

Ce qui a disparu au passage : les filtres et les tris n'ont plus d'image à eux.
Ils se devinent, ils ne distinguent l'extension de rien, et ils occupaient deux
des six emplacements. Ils sont restés en tant que **points** — une ligne dans la
cinquième image — ce qui est exactement le poids qu'ils méritent.

### Ce que porte chaque image

Chaque capture a la même charpente : un chapô, un titre de 72 pixels sur deux
lignes, **trois points**, une ligne de marque. Les points ont remplacé le
paragraphe des fiches précédentes, et c'est la seule décision de cette refonte
qui ait une raison mesurable : un paragraphe de trois lignes à 29 px se lit à
1280 px de large et ne se lit plus du tout dans la vignette du Store, qui en
fait 440. Trois amorces en gras s'attrapent à n'importe quelle taille, et
chacune porte sa preuve derrière un tiret.

La ligne de marque n'est pas décorative non plus : elle porte un argument
DIFFÉRENT par image — gratuit, le fouillis en moins, jamais un chiffre inventé,
un clic pour revenir, lu dans votre navigateur. Cinq images, cinq raisons
d'installer, sans qu'aucune ne coûte une ligne au discours.

Deux plans de page, et ils ne sont pas un choix de goût :

- **« cote »** (images 2 à 5) — le produit à gauche dans 500 px, le discours à
  droite dans 666 px. La barre y tient à l'échelle 1,72, soit des rangées de
  75 px : c'est ce qui rend un pseudo lisible dans une vignette.
- **« empile »** (image 1) — le titre en bandeau, le produit dessous. Il n'existe
  que parce que cette image doit montrer la barre ET l'aperçu côte à côte, soit
  766 px de produit, qui ne laisseraient que 430 px au texte.

## Le formulaire « Pratiques de confidentialité »

Le tableau de bord pose ses questions à part, et **aucune réponse ne se déduit
de la description**. Ce que le code permet de répondre :

- **Objectif unique** — enrichir la barre latérale des chaînes suivies de
  Twitch. Tout ce que fait l'extension y revient : les informations sur les
  cartes, les filtres, les tris, l'aperçu, le mode Top Chaînes. Le blocage de
  publicité n'est pas une seconde fonction offerte à l'utilisateur : il ne
  s'applique qu'à l'iframe de l'aperçu que l'extension ouvre elle-même, et
  n'a aucun effet sur le lecteur que l'utilisateur regarde. À dire dans ces
  termes-là si la question est posée.
- **Justification des permissions d'hôte** — `www.twitch.tv`, `twitch.tv` et
  `player.twitch.tv` : l'extension modifie la barre latérale de Twitch et ouvre
  l'aperçu vidéo sur `player.twitch.tv`.
- **Justification de `scripting` et de `www.youtube.com` (facultatives,
  4.33.0.27)** — montrer dans Twitch les rediffusions YouTube des chaînes
  suivies. `www.youtube.com` : lire les playlists publiques et leurs
  sous-titres, sans cookie. `scripting` : poser le script de lecture
  (`archives-cadre.js`, dans le paquet) dans les seuls cadres
  `youtube.com/embed/` que l'extension ouvre. Demandées après un clic, jamais
  à l'installation ; refuser n'enlève rien au reste.
- **Usage à distance du code** — non. Aucun script n'est chargé depuis le
  réseau ; tout ce qui s'exécute est dans le paquet.
- **Collecte de données** — cocher **« Contenu de sites web »** (*Website content*)
  et **« Historique Web »** (*Web history*), et rien d'autre. Google compte comme
  collectée une donnée gardée sur l'ordinateur sans jamais en sortir (User Data FAQ,
  question 3), et retire une extension dont les cases contredisent le code (motif
  « Purple Argon »).
  - *Contenu de sites web* : les noms des chaînes suivies et les adresses YouTube lus
    sur Twitch. Les archives, si on les accepte, les donnent à YouTube pour trouver
    les rediffusions.
  - *Historique Web* : les dates auxquelles on ouvre une chaîne, et les vidéos
    d'archives vues. Gardées sur l'ordinateur, pour le tri « Mes plus visités », les
    statistiques du panneau et la coche ; elles n'en sortent pas.
  - Pas « Informations permettant d'identifier l'utilisateur », ni
    « Authentification », ni « Activité de l'utilisateur » : ni nom, ni compte, ni
    jeton, ni clics.
- **Les trois certifications** de la fin — pas de revente, pas d'usage étranger à
  l'objectif unique, pas d'évaluation de solvabilité — sont toutes vraies.
- **Règles de confidentialité** — obligatoires dès qu'une case est cochée, dans le
  champ prévu et non dans la description (motif « Purple Lithium ») :
  `https://github.com/Maxezify/Cowlor-s-Sidebar/blob/claude/chrome-homepage/PRIVACY.md`

## La déclaration de Firefox

Elle vit dans le manifeste, et AMO la lit du paquet : rien à recopier.
`data_collection_permissions` vaut `{"required": ["none"], "optional":
["websiteContent"]}` depuis la 4.33.0.28. L'historique des visites n'y est pas :
Mozilla ne compte que ce qui SORT de l'extension ou du navigateur, là où Google compte
aussi ce qui reste. La page d'envoi demande une politique de confidentialité quand des
données sortent : c'est la même `PRIVACY.md`.
