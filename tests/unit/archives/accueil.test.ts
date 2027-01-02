import { stockage } from '../../support/navigateur-nu';
import { beforeEach, expect, it, vi } from 'vitest';
import { FauxYoutube, H, serie, uc } from '../../support/youtube-questions';

const { yt } = vi.hoisted(() => ({ yt: { v: undefined as unknown as FauxYoutube, /** Les durées d'une chaîne, sans lesquelles ses vidéos ne se montrent pas. */ retenue: undefined as Promise<void> | undefined, lente: '' } }));
vi.mock('../../../archives/src/page/pont', () => ({
  calme: async () => {}, fermerLecteurCache: () => {},
  youtube: async (m: string, p: { target?: { listId?: string } }) => { if (m === 'list' && yt.lente && p.target?.listId?.includes(yt.lente)) await yt.retenue; return yt.v.demander(m as never, p as never); },
}));
const source = (l: string) => ({ id: uc(l), titre: `${l} VOD`, genre: 'chaine' });
vi.mock('../../../archives/src/page/sources', () => ({
  dejaTrouvees: async () => undefined, sourcesConnues: async () => undefined, sourceSue: async (l: string) => source(l), sourcesDe: async (s: { login: string }) => [source(s.login)],
  meme: (a: { id: string }, b: { id: string }) => a.id === b.id,
}));
const SUIVIES: string[] = [];
vi.mock('../../../archives/src/page/twitch', () => ({
  fiches: async (l: string[]) => new Map(l.map((login) => [login, Promise.resolve({ login, nom: login, avatar: '', liens: [] })])),
  streamers: async () => new Map(), enLive: async () => false, listeVod: () => false, suivies: () => SUIVIES, suit: (l: string) => SUIVIES.includes(l),
}));

let m: typeof import('../../../archives/src/page/etat.svelte');
beforeEach(async () => {
  stockage.clear();
  yt.v = new FauxYoutube();
  yt.lente = '';
  SUIVIES.length = 0;
  vi.resetModules();
  m = await import('../../../archives/src/page/etat.svelte');
  await (await import('../../../archives/src/page/memoire')).oublier('');
});
const titres = () => m.accueil.videos.map((c) => `${c.streamer.login} ${c.video.titre}`);

it('un écran se remplit de ce qui est lu, même si une autre chaîne a plus récent ; au-delà, on attend de savoir', async () => {
  let ouvrir = (): void => {};
  yt.retenue = new Promise((r) => { ouvrir = r; });
  yt.lente = uc('tovarno').slice(2);
  yt.v.poser({ id: uc('korbek'), titre: 'korbek VOD', videos: serie('live', 15, { depuis: 3, duree: 2 * H }) }, { id: uc('tovarno'), titre: 'tovarno VOD', videos: serie('soir', 2, { depuis: 1, duree: 2 * H }) });
  SUIVIES.push('korbek', 'tovarno');
  const tout = m.accueil.voirVideos(24);
  await vi.waitFor(() => expect(titres()).toHaveLength(12), { interval: 1, timeout: 2_000 });
  // Plus rien n'arrive tant que Tovarno, dont on sait qu'elle a plus récent, n'a pas répondu.
  await new Promise((r) => setTimeout(r, 50));
  expect(titres()).toEqual(Array.from({ length: 12 }, (_, i) => `korbek live ${15 - i}`));
  ouvrir();
  await tout;
  expect(titres()).toEqual(['tovarno soir 2', 'tovarno soir 1', ...Array.from({ length: 15 }, (_, i) => `korbek live ${15 - i}`)]);
});
