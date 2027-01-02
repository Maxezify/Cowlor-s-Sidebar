import { stockage } from '../../support/navigateur-nu';
import { beforeEach, expect, it } from 'vitest';
import { combien, DE_MEMOIRE, garder, lireAvec, oublier, relire } from '../../../archives/src/page/memoire';

beforeEach(async () => { stockage.clear(); await oublier(); });

it('oublier une réponse n’en emporte pas une autre, même si son nom commence pareil', async () => {
  // « lea » et « leandre » : deux streamers, et le second n'a rien demandé.
  await garder('sources8:lea', ['a']);
  await garder('sources8:leandre', ['b']);
  await oublier('sources8:lea');
  expect(await relire('sources8:lea', true)).toBeUndefined();
  expect((await relire('sources8:leandre', true))?.v).toEqual(['b']);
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
  expect(await lireAvec('x', 0, async () => { throw new Error('coupé'); }, (d) => { le = d; })).toBe(1);
  expect(Date.now() - le).toBeLessThan(5000);
  await expect(lireAvec('y', 60_000, async () => { throw new Error('coupé'); })).rejects.toThrow('coupé');
});

it('de mémoire, rien n’est demandé : ce qui est gardé sert quel que soit son âge, et ce qui manque se dit', async () => {
  const demander = async () => { throw new Error('demandé'); };
  await garder('x', 7);
  expect(await lireAvec('x', DE_MEMOIRE, demander)).toBe(7);
  await expect(lireAvec('y', DE_MEMOIRE, demander)).rejects.toThrow('Rien de gardé');
});

it('une réponse oubliée pendant qu’on la relit ne revient pas, ni en tête, ni sur le disque', async () => {
  await garder('barre', ['lunafjord']);
  // Comme dans un autre onglet : ce que dit le disque compte, et la lecture est déjà partie quand on oublie.
  const lectures = [relire('barre', true), relire('barre', true)];
  const oubli = oublier('barre');
  lectures.push(relire('barre', true));
  await oubli;
  await Promise.all(lectures);
  expect([await relire('barre'), await relire('barre', true), await combien()]).toEqual([undefined, undefined, 0]);
  await garder('barre', ['korbek']);
  expect((await relire('barre', true))?.v).toEqual(['korbek']);
});
