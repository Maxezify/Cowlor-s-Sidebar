/** Paroles inventées, assez longues pour que l'on puisse y distinguer des sujets. */
const JARDIN = `Au potager, la terre doit rester souple avant de semer. Je prépare toujours les semis de tomates sous une petite serre.
Les graines lèvent en dix jours si la serre reste tiède. On arrose les semis le matin, jamais le soir.
La terre du potager garde alors son humidité. Un paillage de feuilles protège les racines des tomates.
Le compost nourrit la terre pendant tout le printemps. Je mélange le compost avec un peu de sable.
Les limaces adorent les jeunes feuilles de salade. Une planche posée au sol attire les limaces la nuit.
Les tomates demandent un tuteur solide dès le mois de mai. Le tuteur évite que la tige casse sous le vent.
Quand la serre chauffe trop, j'ouvre les deux portes. Les racines respirent mieux dans une terre aérée.
Le potager donne ses premières salades au bout de six semaines. On récolte les feuilles une par une.`;
const JEU = `Passons maintenant à Clair Obscur, le jeu de rôle dont tout le monde parle. L'histoire commence dans une ville qui attend la Peintresse.
Chaque année, la Peintresse inscrit un nombre sur le monolithe. Les habitants de cet âge disparaissent aussitôt.
Gustave part avec une expédition pour arrêter la Peintresse. Les combats se jouent au tour par tour, avec des parades à réussir.
La parade demande un bon rythme face aux ennemis. Maelle manie la rapière et change de posture pendant les combats.
Les décors rappellent la Belle Époque, avec des ruines qui flottent. La musique du jeu accompagne chaque combat de l'expédition.
Le monolithe se dresse au loin pendant toute l'aventure. On améliore les armes des personnages au campement.
Au campement, Gustave écrit un journal pour les suivants. Les ennemis deviennent redoutables vers la fin de l'expédition.
Franchement, Clair Obscur mérite toutes ses récompenses. Le dernier combat contre la Peintresse reste en mémoire.`;
const VELO = `Bon, on change complètement de sujet avec le vélo. J'ai traversé les Alpes avec un vélo en acier et deux sacoches.
Le premier col montait pendant vingt kilomètres. Mes jambes brûlaient dans chaque virage du col.
Les freins ont chauffé pendant toute la descente. J'ai changé les plaquettes de freins dans un village.
Les sacoches pesaient douze kilos avec la tente. Une roue s'est voilée sur les pavés du village.
Le mécanicien a redressé la roue en dix minutes. Ensuite, la route longeait un lac jusqu'au soir.
Je dormais dans la tente au bord du lac. Le matin, les cols se cachaient encore sous les nuages.
Le guidon tremblait dans la descente la plus raide. Avec une chaîne bien graissée, le vélo avance tout seul.
Le dernier col se franchit à pied quand il neige. À vélo, on voit le paysage changer à chaque virage.`;

const lines = (text: string, from: number) => text.replace(/\n/g, ' ').match(/[^.]+\./g)!.map((s, i) => ({ start: from + i * 5, text: s.trim() }));
/** Trois sujets de 80 secondes : le jardin, puis Clair Obscur, puis le vélo. */
export const STORY = { start: 80, end: 160 };
export const threeTopics = [...lines(JARDIN, 0), ...lines(JEU, 80), ...lines(VELO, 160)];
export const gardenOnly = lines(JARDIN, 0);
export const gameOnly = [...lines(JEU, 0), ...lines(JEU, 80)];
