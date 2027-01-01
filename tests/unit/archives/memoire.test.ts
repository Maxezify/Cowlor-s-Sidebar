import { stockage } from '../../support/navigateur-nu';
import { beforeEach, expect, it } from 'vitest';
import { combien, garder, lireAvec, oublier, relire } from '../../../archives/src/page/memoire';

beforeEach(async () => { stockage.clear(); await oublier(); });

it('oublier une réponse n’en emporte pas une autre, même si son nom commence pareil', async () => {
  // « lea » et « leandre » : deux streamers, et le second n'a rien demandé.
  await garder('sources7:lea', ['a']);
  await garder('sources7:leandre', ['b']);
  await oublier('sources7:lea');
  expect(await relire('sources7:lea', true)).toBeUndefined();
  expect((await relire('sources7:leandre', true))?.v).toEqual(['b']);
  expect(await combien()).toBe(1);
});

it('tout oublier ne laisse rien, ni sur le disque, ni en tête', async () => {
  await garder('onglet:a', 1);
  await garder('flux:a', 2);
  await oublier();
  expect(await combien()).toBe(0);
  expect(await relire('flux:a')).toBeUndefined();
});

it('une réponse gardée sert sans redemander ; trop vieille, elle sert encore si YouTube ne répond pas', async () => {
  let demandes = 0;
  const demander = async () => ++demandes;
  expect(await lireAvec('x', 60_000, demander)).toBe(1);
  expect(await lireAvec('x', 60_000, demander)).toBe(1);
  expect(demandes).toBe(1);
  let le = 0;
  expect(await lireAvec('x', -1, async () => { throw new Error('coupé'); }, (d) => { le = d; })).toBe(1);
  expect(Date.now() - le).toBeLessThan(5000);
  await expect(lireAvec('y', 60_000, async () => { throw new Error('coupé'); })).rejects.toThrow('coupé');
});
