import { stockage } from '../../support/navigateur-nu';
import { beforeEach, expect, it, vi } from 'vitest';

const { suivies } = vi.hoisted(() => ({ suivies: { v: [] as string[] } }));
vi.mock('../../../archives/src/page/pont', () => ({ youtube: () => Promise.reject(new Error('pas ici')), fermerLecteurCache: () => {} }));
vi.mock('../../../archives/src/page/twitch', async (vrai) => ({
  ...(await vrai<object>()),
  suivies: () => suivies.v,
  suit: (l: string) => suivies.v.includes(l),
  streamers: async (l: string[]) => new Map(l.map((login) => [login, { login, nom: login, avatar: '', partenaire: true, liens: [] }])),
}));

/* Le panneau parle à la page par les messages de l'extension : on garde l'oreille que la page tend. */
type Oreille = (m: unknown, de: unknown, rendre: (r: { ok: boolean; liens: { login: string; nom: string }[] }) => void) => boolean | undefined;
let oreille: Oreille;
vi.stubGlobal('chrome', { runtime: { id: 'essai', getURL: () => 'chrome-extension://essai/', sendMessage: async () => ({ acces: true }), onMessage: { addListener: (f: Oreille) => { oreille = f; } } } });
const { ecouter } = await import('../../../archives/src/page/fond');
const { garder, oublier } = await import('../../../archives/src/page/memoire');
ecouter(() => {});
const demander = (action: string, arg = {}) => new Promise<Parameters<Parameters<Oreille>[2]>[0]>((ok) => { oreille({ type: 'tse-archives', action, arg: { langue: 'fr', ...arg } }, {}, ok); });

beforeEach(async () => { stockage.clear(); await oublier(); });

it('les options montrent toutes les chaînes trouvées, et pas seulement les 300 premières suivies', async () => {
  suivies.v = Array.from({ length: 420 }, (_, i) => `essai${String(i).padStart(3, '0')}`);
  await Promise.all(suivies.v.map((login, i) => garder(`sources8:${login}`, [{ genre: 'chaine', id: `UC${String(i).padStart(22, '0')}`, titre: `${login} VOD`, origine: 'twitch', vod: true }])));
  const { ok, liens } = await demander('liens');
  expect(ok).toBe(true);
  expect(liens).toHaveLength(420);
  expect(liens.at(-1)!.login).toBe('essai419');
});
