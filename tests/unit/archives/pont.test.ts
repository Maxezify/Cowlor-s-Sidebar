import { stockage } from '../../support/navigateur-nu';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/* LE RYTHME DES DEMANDES (4.33.0.34). Un faux cadre YouTube tient le vrai dialogue — présentation, canal, réponses —, et c'est ce test qui choisit
   quand il répond, et ce qu'il refuse : combien de demandes partent ensemble se compte donc pour de bon. */
type Question = { id: number; method: string; params: { id: string } };
/** Parties, et pas encore répondues. */
let parties: Question[] = [];
let port: MessagePort | undefined;
const fenetre = { postMessage: (m: { tse?: string }, _o: string, [p]: MessagePort[] = []) => {
  if (m.tse !== 'archives-port') return;
  port = p!;
  port.onmessage = ({ data }) => { if (data.method) parties.push(data as Question); };
} };
const cadre = () => Object.assign(new EventTarget(), { isConnected: true, contentWindow: fenetre, setAttribute: () => {}, remove: () => {} });
const presenter = () => dispatchEvent(Object.assign(new Event('message'), { source: fenetre, origin: 'https://www.youtube.com', data: { tse: 'archives-cadre' } }));
const repondre = (n = parties.length, refus = false) => { for (const { id } of parties.splice(0, n)) port!.postMessage(refus ? { id, error: '403', kind: 'blocked' } : { id, result: [] }); };
const attendre = (n: number) => vi.waitFor(() => expect(parties).toHaveLength(n), { interval: 1, timeout: 2_000 });
const repos = () => new Promise((r) => setTimeout(r, 20));

let m: typeof import('../../../archives/src/page/pont');
beforeEach(async () => {
  stockage.clear();
  parties = [];
  const ecoutes = new EventTarget();
  vi.stubGlobal('addEventListener', ecoutes.addEventListener.bind(ecoutes));
  vi.stubGlobal('dispatchEvent', ecoutes.dispatchEvent.bind(ecoutes));
  vi.stubGlobal('document', { hidden: false, createElement: cadre, body: { append: () => queueMicrotask(presenter) } });
  vi.resetModules();
  m = await import('../../../archives/src/page/pont');
});
afterEach(() => { m.fermerLecteurCache(); port?.close(); });
const demander = (n: number) => Array.from({ length: n }, (_, i) => m.youtube('flux', { id: `UC${i}` } as never).then(() => 'ok', (e: { kind: string }) => e.kind));

it('dix demandes partent ensemble, et chaque réponse en fait partir une autre', async () => {
  const toutes = demander(25);
  await attendre(10);
  await repos();
  expect(parties).toHaveLength(10);
  repondre(3);
  await attendre(10);
  repondre();
  await attendre(10);
  repondre();
  await attendre(2);
  repondre();
  expect(new Set(await Promise.all(toutes))).toEqual(new Set(['ok']));
});

it('au premier refus, deux à la fois ; la confiance revient une place après vingt réponses', async () => {
  const toutes = demander(60);
  await attendre(10);
  repondre(1, true);
  await repos();
  // Les neuf autres étaient déjà parties.
  expect(parties).toHaveLength(9);
  repondre(9);
  await attendre(2);
  let pas = 0;
  for (; parties.length === 2; pas++) { repondre(); await repos(); }
  // Neuf réponses après le refus, puis deux à chaque pas : la vingtième en ouvre une troisième.
  expect([pas, parties.length]).toEqual([6, 3]);
  const fin = setInterval(() => repondre(), 2);
  const dits = await Promise.all(toutes);
  clearInterval(fin);
  expect(dits.filter((x) => x === 'blocked')).toHaveLength(1);
});

it('les refus de demandes parties ensemble n’en font qu’un ; trois vagues de suite, et la page se tait', async () => {
  const premiere = demander(10);
  await attendre(10);
  repondre(10, true);
  expect(new Set(await Promise.all(premiere))).toEqual(new Set(['blocked']));
  // Une vague : on peut encore demander.
  for (const _ of [2, 3]) { const d = demander(1); await attendre(1); repondre(1, true); expect(await d[0]).toBe('blocked'); }
  const tue = demander(1);
  expect(await tue[0]).toBe('blocked');
  expect(parties).toHaveLength(0);
});

it('ce qui donne des cartes passe devant ce qui cherche encore une chaîne', async () => {
  const partir = (method: 'renvois' | 'flux' | 'list') => m.youtube(method as never, { chaine: 'UC' } as never).catch(() => undefined);
  const toutes = Array.from({ length: 14 }, () => partir('renvois'));
  await attendre(10);
  toutes.push(partir('flux'), partir('list'));
  await repos();
  repondre(3);
  await attendre(10);
  // Les deux dernières arrivées partent les premières, dans leur ordre ; la recherche reprend son tour ensuite.
  expect(parties.slice(7).map((q) => q.method)).toEqual(['flux', 'list', 'renvois']);
  repondre();
  await attendre(3);
  repondre();
  await Promise.all(toutes);
});

it('ce qui se prépare d’avance attend que ce que l’on regarde ait eu ses réponses', async () => {
  const toutes = demander(3);
  await attendre(3);
  let tranquille = false;
  const c = m.calme().then(() => { tranquille = true; });
  await new Promise((r) => setTimeout(r, 400));
  expect(tranquille).toBe(false);
  repondre();
  await Promise.all([...toutes, c]);
  expect(tranquille).toBe(true);
});
