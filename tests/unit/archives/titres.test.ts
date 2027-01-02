import { describe, expect, it } from 'vitest';
import { annuaire, invites, morceaux } from '../../../archives/src/page/titres';

describe('ce qu’un titre peut nommer', () => {
  it.each([
    ['On découvre Granite Siege avec Selmie - Hollow Drift', ['On découvre Granite Siege', 'Hollow Drift']],
    ['UNE NUIT BLANCHE ?! | Granite Siege partie 40', ['Granite Siege']],
    ['LA SUITE ! (Hollow Drift #3 ft. Korbek & Nyxolia)', ['Hollow Drift']],
    ['Hollow Drift : le retour // Épisode 12', ['Hollow Drift', 'le retour']],
    ['🔥 GRANITE SIEGE® 🔥', ['GRANITE SIEGE']],
  ])('« %s »', (titre, attendus) => expect(morceaux(titre)).toEqual(expect.arrayContaining(attendus)));

  it('ne garde ni un nombre seul, ni une phrase entière, ni deux fois le même', () => {
    expect(morceaux('2026 - Hollow Drift - HOLLOW DRIFT')).toEqual(['Hollow Drift']);
    expect(morceaux('une phrase bien trop longue pour être un jour le nom du moindre jeu')).toEqual([]);
  });
  it('un nom de jeu qui contient « avec » reste entier, à côté de sa version courte', () => expect(morceaux('Une nuit avec le roi')).toEqual(['Une nuit', 'Une nuit avec le roi']));
});

describe('qui un titre nomme', () => {
  const a = annuaire([{ login: 'korbek', nom: 'Korbek' }, { login: 'nyxolia', nom: 'Nyxolia' }, { login: 'petitorage', nom: 'PetitOrage' }, { login: 'selmie84', nom: 'Selmie84' }, { login: 'ordinaire', nom: 'Ordinaire' }, { login: 'leduodusoir', nom: 'Le Duo du Soir' }]);
  it.each([
    ['Hollow Drift ft. Nyxolia & PetitOrage', ['nyxolia', 'petitorage']],
    ['Soirée Granite Siege avec Nyxolia, Selmie et le duo du soir', ['nyxolia', 'selmie84', 'leduodusoir']],
    ['(Granite Siege ft. NYXOLIA) - Live complet', ['nyxolia']],
    ['On discute avec @Selmie84 et @Nyxolia', ['selmie84', 'nyxolia']],
    ['PETITORAGE PERD LA TÊTE', ['petitorage']],
    ['Selmie84 est là', ['selmie84']],
  ])('« %s »', (titre, qui) => expect(invites(titre, 'korbek', a)).toEqual(qui));

  it.each([
    ['un mot courant qui est aussi un nom ne compte qu’après « avec » ou « @ »', 'Une soirée ordinaire'],
    ['un nom pris dans un autre mot', 'Hollow Drift avec Nyxoliane'],
    ['soi-même', 'Hollow Drift avec Korbek'],
    ['ce qui suit la parenthèse', 'Hollow Drift (avec personne) - Ordinaire'],
  ])('personne : %s', (_, titre) => expect(invites(titre, 'korbek', a)).toEqual([]));
  it('…mais après « avec », ce mot courant est bien un nom', () => expect(invites('Granite Siege avec Ordinaire', 'korbek', a)).toEqual(['ordinaire']));
  it('un nom que portent deux chaînes ne dit plus laquelle', () => {
    const b = annuaire([{ login: 'selmie', nom: 'Selmie' }, { login: 'selmie_', nom: 'Selmie' }]);
    expect(invites('avec Selmie', 'korbek', b)).toEqual([]);
  });
});
