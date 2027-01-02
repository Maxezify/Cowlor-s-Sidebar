/* Le script posé dans les cadres YouTube, une fois l'accès accordé.
   Il lit YouTube comme le fait le site, sans cookie, et ne répond qu'à la page Twitch qui l'affiche. */
import { fetchPage, parseFeed, parsePage } from '@/lib/youtube/collection';
import { YoutubeError } from '@/lib/youtube/errors';
import { innertube } from '@/lib/youtube/innertube';
import { fetchTranscript } from '@/lib/youtube/transcript';
import * as lecteur from '@/entrypoints/youtube.content/player';
import { datesEcrites } from '../page/ecrites';
import { marcher, raconter, son, suivre, surGeste } from './second';
import { DEHORS, YOUTUBE, type ChaineLue, type Demande, type Nouvelle, type OngletPlaylists, type Questions, type Reponse } from '../contrat';

/* eslint-disable @typescript-eslint/no-explicit-any -- format non documenté */
const RE_CHAINE = /^UC[\w-]{22}$/;
const RE_LISTE = /^[A-Z]{2}[\w-]{8,60}$/;
const RE_VIDEO = /^[\w-]{11}$/;
/** L'onglet « Playlists », classé par « Dernière vidéo ajoutée » : la même valeur pour toutes les chaînes. */
const ONGLET = 'EglwbGF5bGlzdHMYBCABuAEAkgMA8gYECgJCAA%3D%3D';

const tous = (o: any, cle: string, out: any[] = []): any[] => {
  if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (k === cle) out.push(v);
      tous(v, cle, out);
    }
  }
  return out;
};
const texte = (t: any): string => t?.simpleText ?? t?.content ?? t?.runs?.map((r: any) => r.text).join('') ?? '';
const image = (sources: any): string | undefined => {
  const url = sources?.at?.(-1)?.url;
  if (typeof url !== 'string') return undefined;
  const u = new URL(url.startsWith('//') ? `https:${url}` : url);
  return u.protocol === 'https:' && /^yt3\.(ggpht|googleusercontent)\.com$/.test(u.hostname) ? u.href : undefined;
};
/** YouTube laisse ranger deux fois la même vidéo dans une playlist : à l'écran, elle n'y est qu'une fois. */
const uniques = <T extends { id: string }>(l: T[]): T[] => { const vus = new Set<string>(); return l.filter((x) => !vus.has(x.id) && vus.add(x.id)); };
const exiger = (ok: boolean, quoi: string): void => {
  if (!ok) throw new YoutubeError('missing', quoi);
};
const chaineDe = (d: any): ChaineLue | undefined => {
  const m = d?.metadata?.channelMetadataRenderer;
  if (!m || !RE_CHAINE.test(m.externalId)) return undefined;
  return { id: m.externalId, titre: String(m.title ?? ''), pseudo: String(m.vanityChannelUrl ?? '').split('/').pop() || undefined, description: String(m.description ?? '').slice(0, 600) };
};

function lirePlaylists(d: any): OngletPlaylists {
  const chaine = chaineDe(d);
  if (!d?.contents && !d?.onResponseReceivedActions) {
    if (d?.alerts) throw new YoutubeError('missing', 'Chaîne introuvable');
    throw new YoutubeError('format', 'Page de chaîne illisible');
  }
  const onglet = tous(d.contents, 'tabRenderer').find((t) => t.selected);
  // Sans playlist, YouTube rend l'accueil de la chaîne à la place.
  const adresse: string = onglet?.endpoint?.commandMetadata?.webCommandMetadata?.url ?? '';
  if (onglet && !adresse.endsWith('/playlists')) return { chaine, playlists: [] };
  const corps = onglet?.content ?? d.onResponseReceivedActions;
  const playlists = tous(corps, 'lockupViewModel')
    .filter((l) => l.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' && RE_LISTE.test(l.contentId))
    .map((l) => {
      const badge = tous(l.contentImage, 'thumbnailBadgeViewModel').map((b) => b.text).find((t) => /\d/.test(t ?? ''));
      const source = tous(l.contentImage, 'sources').flat().map((s) => s?.url).find((u) => /\/vi(?:_webp)?\/[\w-]{11}\//.test(u ?? ''));
      return {
        id: l.contentId as string,
        titre: texte(l.metadata?.lockupMetadataViewModel?.title) || l.contentId,
        nombre: badge ? Number(badge.replace(/[^\d]/g, '')) : undefined,
        vignette: source?.match(/\/vi(?:_webp)?\/([\w-]{11})\//)?.[1],
      };
    });
  const suite = tous(corps, 'continuationItemRenderer').map((c) => c.continuationEndpoint?.continuationCommand?.token).find((t) => typeof t === 'string');
  return { chaine, playlists: uniques(playlists), suite };
}

/** Les chaînes que celle-ci cite : ses liens, sa description, et celles qu'elle met en avant. */
async function chainesCitees(chaine: string, lang: string, signal: AbortSignal): Promise<{ titre: string; url: string }[]> {
  const d: any = await innertube('browse', { browseId: chaine }, lang, signal);
  const out: { titre: string; url: string }[] = [];
  const poser = (titre: string, url: string) => {
    const m = url.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/((?:@|channel\/|c\/|user\/)?[^/?#\s]+)/i);
    if (m && !/^(watch|playlist|shorts|live|embed|results|hashtag)$/i.test(m[1]!)) out.push({ titre, url: `${YOUTUBE}/${m[1]}` });
  };
  const liens = (t: string) => { for (const [u] of t.matchAll(/(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/[^\s"'<>)]+/gi)) poser('', u); };
  liens(String(d.metadata?.channelMetadataRenderer?.description ?? ''));
  for (const c of [...tous(d.contents, 'gridChannelRenderer'), ...tous(d.contents, 'channelRenderer')]) {
    if (RE_CHAINE.test(c.channelId) && c.channelId !== chaine) out.push({ titre: texte(c.title), url: `${YOUTUBE}/channel/${c.channelId}` });
  }
  for (const l of tous(d.contents, 'lockupViewModel')) {
    if (l.contentType === 'LOCKUP_CONTENT_TYPE_CHANNEL' && RE_CHAINE.test(l.contentId) && l.contentId !== chaine) out.push({ titre: texte(l.metadata?.lockupMetadataViewModel?.title), url: `${YOUTUBE}/channel/${l.contentId}` });
  }
  // Les liens « À propos » demandent une seconde lecture.
  const jeton = tous(tous(d.header, 'attributionViewModel'), 'continuationCommand').map((c) => c.token).find((t) => typeof t === 'string');
  if (jeton) {
    const p: any = await innertube('browse', { continuation: jeton }, lang, signal).catch(() => undefined);
    for (const l of tous(p, 'channelExternalLinkViewModel')) poser(texte(l.title), texte(l.link));
    for (const a of tous(p, 'aboutChannelViewModel')) liens(String(a.description ?? ''));
  }
  return [...new Map(out.map((x) => [x.url.toLowerCase(), x])).values()].slice(0, 40);
}

/** Où une chaîne dit que son streamer diffuse : c'est ce qui prouve qu'elle est bien la sienne. */
async function lireRenvois(chaine: string, lang: string, signal: AbortSignal): Promise<{ twitch: string[]; description: string }> {
  const d: any = await innertube('browse', { browseId: chaine }, lang, signal);
  const textes = [String(d.metadata?.channelMetadataRenderer?.description ?? '')];
  const jeton = tous(tous(d.header, 'attributionViewModel'), 'continuationCommand').map((c) => c.token).find((t) => typeof t === 'string');
  if (jeton) {
    const p: any = await innertube('browse', { continuation: jeton }, lang, signal);
    for (const l of tous(p, 'channelExternalLinkViewModel')) textes.push(texte(l.link));
  }
  const twitch = [...textes.join(' ').matchAll(/twitch\.tv\/([a-z0-9_]{2,25})(?![a-z0-9_])/gi)].map((m) => m[1]!.toLowerCase());
  return { twitch: [...new Set(twitch)], description: textes[0]!.slice(0, 1500) };
}

async function lireFlux(liste: string, signal: AbortSignal) {
  exiger(RE_LISTE.test(liste), 'Playlist invalide');
  let r: Response;
  try {
    r = await fetch(`${YOUTUBE}/feeds/videos.xml?playlist_id=${encodeURIComponent(liste)}`, { credentials: 'omit', signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new YoutubeError('offline', 'YouTube est injoignable');
  }
  // Une chaîne sans rediffusion n'a pas cette liste-là : ce n'est pas une panne.
  if (r.status === 404) return [];
  if (r.status === 429 || r.status === 403) throw new YoutubeError('blocked', `Flux : ${r.status}`);
  if (!r.ok) throw new YoutubeError('retry', `Flux : ${r.status}`);
  const xml = await r.text();
  const entrees = [...new DOMParser().parseFromString(xml, 'text/xml').getElementsByTagName('entry')];
  const lire = (e: Element, balise: string) => e.getElementsByTagName(balise)[0]?.textContent ?? '';
  const ecrites = new Map(entrees.map((e) => [lire(e, 'yt:videoId'), datesEcrites(lire(e, 'media:description'))]));
  return parseFeed(xml).map((e) => (ecrites.get(e.id)?.length ? { ...e, ecrites: ecrites.get(e.id) } : e));
}

/** Un lecteur encore sur sa vignette n'a pas chargé la vidéo : on presse son propre bouton, comme le ferait la souris. */
function reveiller(): void {
  const v = lecteur.video();
  if (v && v.readyState >= 1) return;
  // Les deux générations du lecteur : l'ancienne, puis celle où le bouton est hors de #movie_player.
  document.querySelector<HTMLElement>('#movie_player .ytp-large-play-button, .ytmCuedOverlayPlayButton')?.click();
}

/** Un mot sur la vidéo, le temps de le lire. */
function ecrire(mot: string): void {
  document.querySelector('.tse-dit')?.remove();
  const dit = document.createElement('div');
  dit.className = 'tse-dit';
  dit.textContent = mot;
  (document.querySelector('#movie_player') ?? document.body).append(dit);
  setTimeout(() => dit.remove(), 4000);
}

/** Prévient quand la vidéo est finie, ou quand YouTube refuse de la lire ici. */
function surveiller(dire: (n: Nouvelle) => void): () => void {
  const arret = new AbortController();
  document.addEventListener('ended', (e) => {
    const v = lecteur.video();
    // Une publicité se termine elle aussi : seule la fin de la vidéo compte.
    if (v && e.target === v && !lecteur.adShowing() && v.duration > 60 && v.currentTime > v.duration - 3) dire({ event: 'fin' });
  }, { capture: true, signal: arret.signal });
  const guet = setInterval(() => {
    if (![...document.querySelectorAll('#movie_player .ytp-error, #movie_player.ytp-embed-error, yt-player-interstitial-renderer')].some((e) => e.checkVisibility())) return;
    clearInterval(guet);
    dire({ event: 'refus' });
  }, 700);
  arret.signal.addEventListener('abort', () => clearInterval(guet));
  return () => arret.abort();
}

/** Où un saut s'arrête. `onTime` espace ses nouvelles : en pause, le dernier de plusieurs sauts rapprochés ne se disait pas. */
function surSaut(dire: (n: Nouvelle) => void): () => void {
  const arret = new AbortController();
  document.addEventListener('seeked', (e) => {
    const v = lecteur.video();
    if (v && e.target === v && !lecteur.adShowing()) dire({ event: 'time', time: v.currentTime });
  }, { capture: true, signal: arret.signal });
  return () => arret.abort();
}

type Reponses = { [M in keyof Questions]: (p: Questions[M][0], s: AbortSignal) => Questions[M][1] | Promise<Questions[M][1]> };

let recit: (() => void) | undefined;
/** `fin` s'arrête avec le canal : ce qui écoute le lecteur s'arrête aussi. */
const reponses = (dire: (n: Nouvelle) => void, fin: AbortSignal): Reponses => ({
  async adresse({ url, lang }, s) {
    const u = new URL(url);
    exiger(u.origin === YOUTUBE, 'Adresse hors de YouTube');
    const r: any = await innertube('navigation/resolve_url', { url: u.href }, lang, s);
    const b = r?.endpoint?.browseEndpoint?.browseId;
    const w = r?.endpoint?.watchEndpoint;
    if (RE_CHAINE.test(b)) return { genre: 'chaine', cle: b };
    if (typeof b === 'string' && b.startsWith('VL')) return { genre: 'playlist', cle: b.slice(2) };
    if (w?.playlistId && RE_LISTE.test(w.playlistId)) return { genre: 'playlist', cle: w.playlistId };
    return { genre: 'autre' };
  },
  async playlists(p, s) {
    if ('suite' in p) return lirePlaylists(await innertube('browse', { continuation: p.suite }, p.lang, s));
    exiger(RE_CHAINE.test(p.chaine), 'Chaîne invalide');
    return lirePlaylists(await innertube('browse', { browseId: p.chaine, params: ONGLET }, p.lang, s));
  },
  async liste({ id, lang }, s) {
    exiger(RE_LISTE.test(id), 'Playlist invalide');
    const d: any = await innertube('browse', { browseId: `VL${id}` }, lang, s);
    const page = parsePage(d);
    const chiffres = (tous(d.sidebar, 'stats')[0] ?? []).map(texte) as string[];
    const nombre = chiffres.find((t) => /vid[ée]os?$/i.test(t))?.replace(/[^\d]/g, '');
    const maj = chiffres.find((t) => /^(mise à jour|dernière modification|updated|last updated)/i.test(t));
    const auteur = tous(d.sidebar, 'videoOwnerRenderer')[0]?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
    return { ...page, videos: uniques(page.videos), total: nombre ? Number(nombre) : page.total, maj, chaine: RE_CHAINE.test(auteur) ? auteur : undefined };
  },
  flux: ({ liste }, s) => lireFlux(liste, s),
  async cherche({ q, lang }, s) {
    const d: any = await innertube('search', { query: String(q).slice(0, 100), params: 'EgIQAg==' }, lang, s);
    return tous(d, 'channelRenderer').filter((c) => RE_CHAINE.test(c.channelId)).slice(0, 8).map((c) => ({
      id: c.channelId, titre: texte(c.title), avatar: image(c.thumbnail?.thumbnails), description: texte(c.descriptionSnippet),
      abonnes: texte(c.videoCountText), pseudo: texte(c.subscriberCountText),
    }));
  },
  citees: ({ chaine, lang }, s) => (exiger(RE_CHAINE.test(chaine), 'Chaîne invalide'), chainesCitees(chaine, lang, s)),
  renvois: ({ chaine, lang }, s) => (exiger(RE_CHAINE.test(chaine), 'Chaîne invalide'), lireRenvois(chaine, lang, s)),
  async auteur({ video }, s) {
    exiger(RE_VIDEO.test(video), 'Vidéo invalide');
    const r = await fetch(`${YOUTUBE}/oembed?format=json&url=${encodeURIComponent(`${YOUTUBE}/watch?v=${video}`)}`, { credentials: 'omit', signal: s });
    exiger(r.ok, 'Vidéo introuvable');
    return { url: String((await r.json()).author_url ?? '') };
  },
  async jour({ video, lang }, s) {
    exiger(RE_VIDEO.test(video), 'Vidéo invalide');
    return { texte: texte(tous(await innertube('updated_metadata', { videoId: video }, lang, s), 'dateText')[0]) };
  },
  transcript: ({ videoId, lang }, s) => (exiger(RE_VIDEO.test(videoId), 'Vidéo invalide'), fetchTranscript(videoId, lang, s)),
  async list({ target, lang }, s) {
    const page = await fetchPage(target, lang, s);
    return { ...page, videos: uniques(page.videos) };
  },
  play: ({ time, dit }) => (reveiller(), dit && ecrire(dit), lecteur.play(time)),
  segment: ({ start, end }) => (reveiller(), lecteur.segment(start, end, () => dire({ event: 'segment-end' }), () => dire({ event: 'segment-cancel' }))),
  stop: () => lecteur.stop(),
  marks: ({ times }) => lecteur.showMarks(times),
  raconter: () => { recit?.(); recit = raconter(dire); fin.addEventListener('abort', recit); },
  suivre: (p) => suivre(p, reveiller),
  marcher: ({ marche }) => marcher(marche),
  son: ({ muet }, s) => son(muet, s),
});

/** Répond aux demandes de la page, une par une ou ensemble, et oublie celles qu'elle abandonne. */
function servir(port: MessagePort, faire: Reponses): void {
  const enCours = new Map<number, AbortController>();
  port.onmessage = async ({ data: d }: MessageEvent<Demande>) => {
    if ('cancel' in d) return enCours.get(d.id)?.abort();
    const arret = new AbortController();
    enCours.set(d.id, arret);
    const rendre = (r: Reponse) => { if (!arret.signal.aborted) port.postMessage(r); };
    try {
      rendre({ id: d.id, result: await (faire[d.method] as (p: unknown, s: AbortSignal) => unknown)(d.params, arret.signal) });
    } catch (e) {
      rendre({ id: d.id, error: e instanceof Error ? e.message : String(e), kind: e instanceof YoutubeError ? e.kind : 'format' });
    } finally {
      enCours.delete(d.id);
    }
  };
}

// L'accord vaut pour les cadres de YouTube, où qu'ils soient : le navigateur pose donc ce script aussi dans une vidéo intégrée
// ailleurs que sur Twitch. Là, il s'arrête ici, sans rien écouter ni rien dire. Firefox ne nomme pas toujours la page du dessus :
// l'écoute, plus bas, n'y répond de toute façon qu'à twitch.tv.
const DESSUS = location.ancestorOrigins?.[0];
if (window.parent !== window && (!DESSUS || DESSUS === 'null' || DESSUS === DEHORS)) {
  // « Trafic exceptionnel » : YouTube a rendu une page de contrôle à la place de la sienne. Elle ne sait répondre à rien.
  const muette = !!document.querySelector('#captcha-form') || (location.pathname === '/embed/' && ![...document.scripts].some((s) => s.textContent.includes('"INNERTUBE_CLIENT_VERSION":"')));
  const annoncer = () => window.parent.postMessage({ tse: 'archives-cadre', muette }, DEHORS);
  let arreter: (() => void) | undefined;
  window.addEventListener('message', (e) => {
    if (e.origin !== DEHORS || e.source !== window.parent) return;
    if (e.data?.tse === 'archives-la') return annoncer();
    if (e.data?.tse !== 'archives-port' || !e.ports[0]) return;
    const port = e.ports[0];
    arreter?.();
    const dire = (n: Nouvelle) => port.postMessage(n);
    const fin = new AbortController();
    servir(port, reponses(dire, fin.signal));
    for (const f of [lecteur.onTime((time) => dire({ event: 'time', time })), surSaut(dire), surveiller(dire), surGeste(dire)]) fin.signal.addEventListener('abort', f);
    arreter = () => fin.abort();
  });
  annoncer();
}
