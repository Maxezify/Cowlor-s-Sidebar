/* ============================================================
 *  UN YOUTUBE FACTICE, POUR LES ARCHIVES (4.33.0.27)
 *  ------------------------------------------------------------
 *  Le script posé dans les cadres YouTube lit les réponses du site
 *  telles que le site les écrit : ce décor les écrit donc de même —
 *  onglet « Playlists », page d'une playlist, flux, sous-titres,
 *  recherche —, et rien de l'extension n'est remplacé. Le lecteur
 *  est une vraie vidéo : un son muet fabriqué ici, lu six fois plus
 *  vite, avec ses vrais évènements.
 *
 *  Les noms sont inventés. `demandes` garde tout ce qui a été
 *  demandé, à Twitch comme à YouTube : c'est ce qui prouve qu'une
 *  chaîne que l'on ne suit pas n'est jamais lue.
 * ============================================================ */
const JOUR = 86_400_000;
export const uc = (nom) => `UC${nom.padEnd(22, '0')}`;
const video = (id, titre, duree, jours) => ({ id, titre, duree, le: Date.now() - jours * JOUR });
// Un live rangé deux fois : dans une playlist que les archives ne montrent pas, et dans une qu'elles montrent.
const jeudi = video('nyxoliaVod2', 'Le live de jeudi', '3:02:00', 2);

/** Deux minutes et demie de silence n'en sont pas : au-dessous de trois, YouTube parlerait d'un Short. */
export const DUREE = 200;
const son = () => {
  const n = DUREE * 3000;
  const t = Buffer.alloc(44 + n, 128);
  t.write('RIFF', 0); t.writeUInt32LE(36 + n, 4); t.write('WAVEfmt ', 8);
  t.writeUInt32LE(16, 16); t.writeUInt16LE(1, 20); t.writeUInt16LE(1, 22);
  t.writeUInt32LE(3000, 24); t.writeUInt32LE(3000, 28); t.writeUInt16LE(1, 32); t.writeUInt16LE(8, 34);
  t.write('data', 36); t.writeUInt32LE(n, 40);
  return t;
};

export const CHAINES = {
  // Une chaîne de rediffusions : tout s'y montre.
  [uc('korbekvod')]: { titre: 'Korbek VOD', listes: [
    { id: 'PLkorbek00000001', titre: 'Hollow Drift — l’intégrale', videos: [
      video('korbekVid01', 'Hollow Drift #1', '3:20', 9), video('korbekVid02', 'Hollow Drift #2', '3:20', 5),
      video('korbekVid03', 'Hollow Drift #3', '3:20', 1)] },
    { id: 'PLkorbek00000002', titre: 'Granite Siege', videos: [video('korbekVid04', 'Granite Siege, la nuit', '2:04:10', 12)] }] },
  // Une chaîne principale : seule sa playlist de rediffusions est une archive.
  [uc('nyxolia')]: { titre: 'Nyxolia', listes: [
    { id: 'PLnyxolia0000001', titre: 'Let’s play montés', videos: [video('nyxoliaLp01', 'Un épisode monté', '21:00', 0.5), jeudi] },
    { id: 'PLnyxolia0000002', titre: 'VOD Twitch', videos: [video('nyxoliaVod1', 'Le live de mardi', '4:11:09', 3), jeudi] }] },
  // Une chaîne de rediffusions sans playlist : toutes ses vidéos en font une.
  [uc('petitoragevod')]: { titre: 'PetitOrage VOD', listes: [], videos: [
    video('petitorag01', 'Soirée questions', '1:40:00', 0.2), video('petitorag02', 'Soirée dessin', '2:10:00', 7),
    video('petitoShort', 'Trente secondes', '0:30', 0.1)] },
  /* TROIS CHAÎNES À NE PAS CONFONDRE. Selmie n'a pas de rediffusions : sa
     chaîne n'en dit rien, sa page Twitch cite aussi celle d'un ami, qui en a,
     et la recherche « Selmie VOD » trouve celle d'une émission où l'on ne fait
     que la citer. LunaFjord est le témoin : la même recherche, une chaîne qui
     ne renvoie qu'à sa page, et un nom qui ne ressemble pas au sien. */
  [uc('selmie')]: { titre: 'Selmie', listes: [{ id: 'PLselmie00000001', titre: 'Mes recettes', videos: [video('selmieRec01', 'La tarte aux prunes', '12:00', 0.3)] }] },
  [uc('ostrovik')]: { titre: 'Ostrovik', listes: [{ id: 'PLostrovik000001', titre: 'VOD Twitch', videos: [video('ostrovik001', 'Le live d’Ostrovik', '3:00:00', 0.4)] }] },
  [uc('duodusoir')]: { titre: 'Le Duo du Soir VOD', description: 'Avec twitch.tv/ostrovik et twitch.tv/selmie', listes: [], videos: [video('duodusoir01', 'Émission 12', '2:30:00', 0.5)] },
  /* DEUX QUE SEULE LA RECHERCHE TROUVE (4.33.0.31), sans un lien vers Twitch. Celle d'Orvik renvoie à sa chaîne principale, qui renvoie
     à sa page : c'est la sienne. Celle de Tessaly renvoie à la principale d'Orvik : rien ne dit qu'elle est à elle. */
  [uc('orvikreplay')]: { titre: 'Orvik - Replay et VOD', description: 'Les replays des lives. Chaîne principale : https://www.youtube.com/c/orviktv', listes: [], videos: [video('orvikRep001', 'Nuit blanche', '5:00:00', 1.5)] },
  [uc('orviktv')]: { titre: 'Orvik', description: 'En live sur https://www.twitch.tv/orvik', listes: [], videos: [video('orvikTv0001', 'Le best of monté', '14:00', 0.6)] },
  [uc('tessalyvod')]: { titre: 'Tessaly VOD', description: 'Des lives en entier. https://www.youtube.com/c/orviktv', listes: [], videos: [video('tessalyVod1', 'Un live de Tessaly', '3:00:00', 0.7)] },
  /* DEUX CHAÎNES QUI ONT UN PASSÉ (4.33.0.33), pour « Par jeu » et « Découvrir » : Marbek publie tous les cinq jours depuis près de deux ans,
     plus que n'en tient une page de YouTube ; Aeltris a commencé avant, et publie peu. « Brume » est un mot de tous les jours autant qu'un jeu. */
  [uc('marbekvod')]: { titre: 'Marbek VOD', listes: [], videos: Array.from({ length: 140 }, (_, i) => video(`marbek${String(i).padStart(5, '0')}`,
    i === 3 ? 'Granite Siege ft. Aeltris' : i === 73 ? 'La nuit des comètes' : [`Granite Siege - la nuit ${140 - i}`, `Le retour - Hollow Drift #${140 - i}`, `Brume | partie ${140 - i}`, i % 8 === 7 ? `Brume, la suite | Brume | partie ${140 - i}` : `Discussions du soir ${140 - i}`][i % 4], '2:00:00', i * 5 + 0.5)) },
  [uc('aeltrisvod')]: { titre: 'Aeltris VOD', listes: [], videos: [
    video('aeltris0001', 'Soirée Granite Siege avec @Marbek et @Korbek', '1:10:00', 2), video('aeltris0002', 'Brume : ma ville au matin', '1:30:00', 40),
    video('aeltris0003', 'La fin du monde - Hollow Drift', '3:00:00', 300), video('aeltris0004', 'Une soirée marbek', '0:50:00', 500), video('aeltris0005', 'Le tout premier live', '2:45:00', 731.5)] },
  [uc('aurores')]: { titre: 'Les Aurores VOD', description: 'Les rediffusions de twitch.tv/lunafjord', listes: [], videos: [video('aurores0001', 'Soirée aurores', '2:20:00', 4)] },
};
/** Ce que la barre et la page doivent en montrer, la plus récente d'abord : sous Chromium (242) comme dans le vrai Firefox (outils/firefox-reel.mjs). */
export const DERNIERES = ['Soirée questions', 'Hollow Drift #3', 'Le live de jeudi', 'Le live de mardi', 'Soirée aurores',
  'Hollow Drift #2', 'Soirée dessin', 'Hollow Drift #1', 'Granite Siege, la nuit'];
const adresses = { '@korbekvod': uc('korbekvod'), '@nyxolia': uc('nyxolia'), '@petitoragevod': uc('petitoragevod'), '@selmie': uc('selmie'), '@ostrovik': uc('ostrovik'), 'c/orviktv': uc('orviktv'), '@marbekvod': uc('marbekvod'), '@aeltrisvod': uc('aeltrisvod') };
/** Ce que rend la recherche de YouTube, par son texte exact. */
const RECHERCHES = { 'Selmie VOD': [uc('duodusoir')], 'LunaFjord VOD': [uc('aurores')], 'Orvik VOD': [uc('orvikreplay')], 'Tessaly VOD': [uc('tessalyvod')] };
export const TWITCH = {
  korbek: ['Korbek', 'Mes rediffusions', 'https://www.youtube.com/@korbekvod'],
  nyxolia: ['Nyxolia', 'YouTube', 'https://www.youtube.com/@nyxolia'],
  petitorage: ['PetitOrage', 'Rediffusions', 'https://www.youtube.com/@petitoragevod'],
  tovarno: ['Tovarno', 'VOD', 'https://www.youtube.com/@tovarnovod'],
  selmie: ['Selmie', 'YouTube', 'https://www.youtube.com/@selmie', 'Avec Ostrovik', 'https://www.youtube.com/@ostrovik'],
  lunafjord: ['LunaFjord'],
  orvik: ['Orvik'],
  marbek: ['Marbek', 'Rediffusions', 'https://www.youtube.com/@marbekvod'],
  aeltris: ['Aeltris', 'Rediffusions', 'https://www.youtube.com/@aeltrisvod'],
  tessaly: ['Tessaly'],
};
/** Les catégories de Twitch, par leur nom exact. Seul Marbek a joué à « Brume » sur Twitch. */
export const JEUX = { 'hollow drift': ['101', 'Hollow Drift: Echoes', 300], 'granite siege': ['102', 'Granite Siege', 90_000], brume: ['103', 'Brume', 1_200], 'discussions du soir': ['104', 'Discussions du soir', 800_000, 'IRL'] };
const JOUES = { marbek: ['102', '103'] };
/** Ce qu'un scénario y pose : les rediffusions de Twitch, par chaîne (`debut`, `duree` en secondes, `jeu`, `titre`), et la description d'une vidéo, par son identifiant. */
export const LIVES = {}, DESCRIPTIONS = {};
/** Ce qui se dit dans chaque vidéo. Un scénario peut y ajouter les siennes, et les retire en finissant. */
export const SOUS_TITRES = {
  korbekVid01: [[4, 'bonsoir à tous'], [62, 'on entre dans la caverne bleue'], [140, 'et voilà le marteau de granite']],
  korbekVid02: [[10, 'on reprend'], [75, 'le marteau de granite est cassé']],
  korbekVid03: [[12, 'dernière soirée']],
  // Une vraie pause, de 20 à 98 secondes : « [musique] » n'est la voix de personne, et « [rires] », plus loin, en est une.
  petitorag02: [[2, 'je mets pause, j’arrive'], [30, '[musique]'], [100, 'me revoilà, on reprend le dessin'], ...Array.from({ length: 10 }, (_, i) => [105 + i * 5, 'on dessine la falaise']), [175, '[rires]'], [195, 'bonne nuit']],
};

const liensDe = ([, ...l]) => l.flatMap((x, i) => (i % 2 ? [] : [{ name: 'youtube', title: x, url: l[i + 1] }]));
const videosDe = (c) => c.videos ?? [...new Set(c.listes.flatMap((l) => l.videos))];
/** L'âge, arrondi comme YouTube l'écrit. */
const age = (le) => { const j = Math.floor((Date.now() - le) / JOUR); return j < 1 ? 'il y a 5 heures' : j < 7 ? `il y a ${j} jours` : j < 30 ? `il y a ${Math.floor(j / 7)} semaines` : j < 365 ? `il y a ${Math.min(11, Math.floor(j / 30))} mois` : `il y a ${Math.floor(j / 365)} ans`; };
const ligne = (v) => ({ lockupViewModel: { contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', contentId: v.id,
  contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: v.duree } }] } }] } },
  metadata: { lockupMetadataViewModel: { title: { content: v.titre }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: '1,2 k vues' } }, { text: { content: age(v.le) } }] }] } } } } } });
const jeton = (suite) => (suite ? [{ continuationItemViewModel: { continuationCommand: { innertubeCommand: { continuationCommand: { token: suite } } } } }] : []);
export const pageListe = (titre, videos, suite) => ({
  metadata: { playlistMetadataRenderer: { title: titre } },
  contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [
    { itemSectionRenderer: { contents: [...videos.map(ligne), ...jeton(suite)] } }] } } } }] } },
});
/** Les vidéos suivantes d'une playlist, comme YouTube les rend quand on déroule. */
export const suiteListe = (videos, suite) => ({ onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: [...videos.map(ligne), ...jeton(suite)] } }] });
const enTete = (id) => ({ channelMetadataRenderer: { externalId: id, title: CHAINES[id].titre, description: CHAINES[id].description ?? '' } });
const onglet = (id) => ({ metadata: enTete(id), contents: { tabRenderer: { selected: true,
  endpoint: { commandMetadata: { webCommandMetadata: { url: `/channel/${id}/${CHAINES[id].listes.length ? 'playlists' : 'featured'}` } } },
  content: CHAINES[id].listes.map((l) => ({ lockupViewModel: { contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST', contentId: l.id,
    metadata: { lockupMetadataViewModel: { title: { content: l.titre } } },
    contentImage: { thumbnailBadgeViewModel: { text: `${l.videos.length} vidéos` }, sources: [{ url: `https://i.ytimg.com/vi/${l.videos[0].id}/hqdefault.jpg` }] } } })) } } });
const transcription = (id) => (SOUS_TITRES[id] ? { content: { engagementPanelSectionListRenderer: { content: { sectionListRenderer: { contents: [
  { itemSectionRenderer: { contents: SOUS_TITRES[id].map(([s, texte]) => ({ macroMarkersPanelItemViewModel: {
    onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds: s } } },
    item: { timelineItemViewModel: { timestamp: '0:00', contentItems: [{ transcriptSegmentViewModel: { simpleText: texte } }] } } } })) } }] } } } } }
  : { responseContext: {} });

/** YouTube rend une liste par cent. */
const PAGE = 100;
const listeDe = (liste) => {
  for (const [c, d] of Object.entries(CHAINES)) {
    if (/^UU(?:LF)?/.test(liste) && liste.endsWith(c.slice(2))) return { titre: '', videos: videosDe(d).filter((v) => !liste.startsWith('UULF') || v.duree !== '0:30') };
    const l = d.listes.find((x) => x.id === liste);
    if (l) return l;
  }
  return undefined;
};
const repondre = (chemin, corps) => {
  if (chemin === 'navigation/resolve_url') {
    const id = adresses[new URL(corps.url).pathname.slice(1).toLowerCase()];
    return id && { endpoint: { browseEndpoint: { browseId: id } } };
  }
  if (chemin === 'get_panel') return transcription(atob(corps.params).match(/[\w-]{11}/)[0]);
  if (chemin === 'search') return { contents: (RECHERCHES[corps.query] ?? []).map((id) => ({ channelRenderer: { channelId: id,
    title: { simpleText: CHAINES[id].titre }, descriptionSnippet: { runs: [{ text: CHAINES[id].description }] } } })) };
  if (chemin === 'updated_metadata') {
    const v = Object.values(CHAINES).flatMap(videosDe).find((x) => x.id === corps.videoId);
    return v && { actions: [{ updateDateTextAction: { dateText: { simpleText: new Date(v.le).toLocaleDateString('fr', { day: 'numeric', month: 'short', year: 'numeric' }) } } }] };
  }
  const plus = /^encore (\S+) (\d+)$/.exec(corps.continuation ?? '');
  if (plus) { const l = listeDe(plus[1]), de = Number(plus[2]); return l && suiteListe(l.videos.slice(de, de + PAGE), l.videos.length > de + PAGE ? `encore ${plus[1]} ${de + PAGE}` : undefined); }
  const id = corps.browseId ?? '';
  if (CHAINES[id]) return corps.params ? onglet(id) : { metadata: enTete(id), contents: [] };
  if (!id.startsWith('VL')) return undefined;
  const l = listeDe(id.slice(2));
  return l && pageListe(l.titre, l.videos.slice(0, PAGE), l.videos.length > PAGE ? `encore ${id.slice(2)} ${PAGE}` : undefined);
};
const flux = (liste) => {
  const c = Object.keys(CHAINES).find((x) => liste === `UULF${x.slice(2)}`);
  if (!c) return undefined;
  return `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">${videosDe(CHAINES[c]).filter((v) => v.duree !== '0:30')
    .sort((a, b) => b.le - a.le).slice(0, 15).map((v) => `<entry><yt:videoId>${v.id}</yt:videoId><title>${v.titre}</title><published>${new Date(v.le).toISOString()}</published><media:group><media:title>${v.titre}</media:title><media:description>${DESCRIPTIONS[v.id] ?? ''}</media:description></media:group></entry>`).join('')}</feed>`;
};

/** Le lecteur : même structure que celui de YouTube. Six fois plus vite — au-delà, l'extension croirait à un saut. */
const lecteur = (depart) => `<!doctype html><html><body style="margin:0;background:#112"><div id="movie_player"><video muted playsinline style="width:100vw;height:100vh"></video></div>
<script>"INNERTUBE_CLIENT_VERSION":"2.0"</script><script>const v=document.querySelector('video');v.src='/son.wav';v.addEventListener('loadedmetadata',()=>{v.playbackRate=6;v.currentTime=${depart};v.play()},{once:true})</script></body></html>`
  .replace('<script>"INNERTUBE', '<script type="application/json">{"INNERTUBE').replace('"2.0"<', '"2.0"}<');

/** Pose le décor sur un contexte, et rend la liste de ce qui a été demandé. `avant(chemin, corps)` passe d'abord : « coupe », un code d'erreur, une réponse à sa place, ou rien ; une promesse fait attendre. */
export async function brancherYoutube(ctx, avant = () => undefined) {
  const demandes = { twitch: [], youtube: [], jeux: [], lives: [] };
  const piste = son();
  await ctx.route('https://gql.twitch.tv/gql', (r) => {
    let corps;
    try { corps = r.request().postDataJSON(); } catch { corps = undefined; }
    if (Array.isArray(corps) && /TseArchivesJ(?:eux|oues)/.test(corps[0]?.query)) {
      demandes.jeux.push(corps.map((c) => c.variables.l ?? Object.values(c.variables)));
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corps.map(({ variables }) => ({ data: variables.l
        ? { users: variables.l.map((login) => ({ login, videos: { edges: (JOUES[login] ?? []).map((id) => ({ node: { game: { id } } })) } })) }
        : Object.fromEntries(Object.entries(variables).map(([k, nom]) => { const j = JEUX[nom.toLowerCase()]; return [k, j ? { id: j[0], name: j[1], displayName: j[1], followersCount: j[2], boxArtURL: `https://static-cdn.jtvnw.net/ttv-boxart/${j[0]}-144x192.jpg`, tags: j[3] ? [{ tagName: j[3] }] : [] } : null]; })) }))) });
    }
    if (Array.isArray(corps) && /TseArchivesLives/.test(corps[0]?.query)) {
      const { l } = corps[0].variables, jeu = (nom) => ({ id: nom, name: nom, displayName: nom, tags: [] });
      demandes.lives.push(l);
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ data: { users: l.map((login) => ({ login, lastBroadcast: null,
        videos: { edges: (LIVES[login] ?? []).map((v) => ({ node: { createdAt: new Date(v.debut).toISOString(), lengthSeconds: v.duree, title: v.titre, game: jeu(v.jeu), moments: { edges: [] } } })) } })) } }]) });
    }
    if (!/TseArchives/.test(corps?.query ?? '')) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    const logins = [].concat(corps.variables.l);
    demandes.twitch.push(...logins);
    const users = logins.map((l) => (TWITCH[l] ? { login: l, displayName: TWITCH[l][0], profileImageURL: '', description: '', followers: { totalCount: 1234 },
      roles: { isPartner: false }, channel: { socialMedias: liensDe(TWITCH[l]) }, panels: [] } : null));
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ data: { users, user: { stream: null } } }) });
  });
  await ctx.route(/^https:\/\/(?:i\.ytimg\.com|yt3\.ggpht\.com)\//, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"/>' }));
  await ctx.route('https://www.youtube.com/**', async (r) => {
    const u = new URL(r.request().url());
    const json = (d) => r.fulfill(d ? { contentType: 'application/json', body: JSON.stringify(d) } : { status: 404, body: '' });
    if (u.pathname === '/son.wav') {
      const [de, a] = (r.request().headers().range ?? 'bytes=0-').slice(6).split('-');
      const fin = a ? Number(a) : piste.length - 1;
      return r.fulfill({ status: 206, contentType: 'audio/wav', body: piste.subarray(Number(de), fin + 1),
        headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${de}-${fin}/${piste.length}` } });
    }
    demandes.youtube.push(decodeURIComponent(u.pathname + u.search) + (r.request().postData() ?? ''));
    const autre = await avant(u.pathname, r.request().postData() ? r.request().postDataJSON() : {});
    if (autre === 'coupe') return r.abort('internetdisconnected');
    if (typeof autre === 'number') return r.fulfill({ status: autre, body: '' });
    if (autre) return json(autre);
    if (u.pathname.startsWith('/embed/')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: lecteur(Number(u.searchParams.get('start') ?? 0)) });
    if (u.pathname === '/feeds/videos.xml') {
      const f = flux(u.searchParams.get('playlist_id') ?? '');
      return r.fulfill(f ? { contentType: 'text/xml; charset=utf-8', body: f } : { status: 404, body: '' });
    }
    if (u.pathname.startsWith('/youtubei/v1/')) return json(repondre(u.pathname.slice(13), r.request().postDataJSON()));
    return r.fulfill({ status: 404, body: '' });
  });
  return demandes;
}
