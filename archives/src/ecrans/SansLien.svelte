<!-- Aucun lien connu : chercher sur YouTube, ou le coller soi-même. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { kindOf } from '@/lib/youtube/errors';
  import type { ChaineTrouvee } from '../contrat';
  import type { Chaine } from '../page/etat.svelte';
  import { panne } from '../page/gestes';
  import { verifier } from '../page/liens';
  import { youtube } from '../page/pont';
  import { ajouterLien, type Source } from '../page/sources';
  import { LANGUE } from '../page/textes';
  import { untrack } from 'svelte';
  import Avatar from './Avatar.svelte';
  import Icone from './Icone.svelte';
  import Vide from './Vide.svelte';
  import Youtube from './Youtube.svelte';

  /** `autre` : une chaîne est déjà connue, on en cherche une de plus. */
  let { chaine, autre = false }: { chaine: Chaine; autre?: boolean } = $props();
  let trouvees = $state.raw<ChaineTrouvee[] | undefined>();
  let occupe = $state(false);
  let dit = $state('');
  let adresse = $state('');

  async function chercher() {
    occupe = true;
    dit = '';
    try {
      trouvees = (await youtube('cherche', { q: `${chaine.streamer!.nom} VOD`, lang: LANGUE })).filter((c) => !chaine.sources.some((x) => x.id === c.id));
      if (!trouvees.length) dit = t(autre ? 'pasDAutre' : 'aucuneChaine');
    } catch (e) { dit = panne(kindOf(e)); }
    occupe = false;
  }
  // Le clic qui a mené ici demandait déjà la recherche.
  $effect(() => { if (autre) untrack(() => void chercher()); });
  const retenir = async (s: Source) => { ajouterLien(chaine.login, s); await chaine.ouvrir(); };
  async function coller() {
    occupe = true;
    const r = await verifier(adresse);
    occupe = false;
    if ('erreur' in r) dit = r.erreur;
    else await retenir({ ...r.source, origine: 'vous' });
  }
</script>

{#snippet adresseCollee()}
  <form class={['ta-coller', autre && 'ta-coller--gauche']} onsubmit={(e) => { e.preventDefault(); void coller(); }}>
    <div class="ta-champ ta-champ--nu"><input type="text" bind:value={adresse} placeholder={t(autre ? 'adresseYT' : 'ouCollez')} aria-label={t('adresseYT')} autocomplete="off" spellcheck="false" /></div>
    <button type="submit" class="ta-bouton" disabled={occupe || !adresse.trim()}>{t('ajouter')}</button>
  </form>
{/snippet}
{#if autre}
  <p class="ta-note" role="status"><Icone nom="note" /><span>{occupe ? t('rechercheYT') : dit || t('choisissez')}</span></p>
  {@render adresseCollee()}
{:else}
  <Vide titre={t('aucuneArchive')} texte={t(chaine.streamer!.liens.length ? 'sansRediff' : 'sansLien', { nom: chaine.streamer!.nom })}>
    <button type="button" class="ta-bouton ta-bouton--fort" disabled={occupe} onclick={chercher}>{t('chercherYT')}</button>
    {@render adresseCollee()}
    {#if dit}<p role="status">{dit}</p>{/if}
  </Vide>
{/if}
{#if trouvees?.length}
  <div class="ta-etagere-tete"><h2>{t('bonneChaine')}</h2><p>{t('sansAccord')}</p></div>
  <ul class="ta-candidates">
    {#each trouvees as c (c.id)}
      <li>
        <Avatar src={c.avatar ?? ''} nom={c.titre} taille={56} />
        <div><strong><Youtube />{c.titre}</strong><small>{[c.pseudo, c.abonnes].filter(Boolean).join(' · ')}</small>{#if c.description}<p>{c.description}</p>{/if}</div>
        <a class="ta-bouton" href="https://www.youtube.com/channel/{c.id}" target="_blank" rel="noopener">{t('voir')}</a>
        <button type="button" class="ta-bouton ta-bouton--fort" onclick={() => retenir({ genre: 'chaine', id: c.id, titre: c.titre, origine: 'confirmee', vod: true })}>{t('cestElle')}</button>
      </li>
    {/each}
  </ul>
{/if}
