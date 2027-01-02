<!-- En tête de « Jeux » et de « Découvrir » : d'après quoi la page répond, et de quoi remonter plus loin. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { fonds } from '../page/fonds.svelte';
  import { panne } from '../page/gestes';
  import { releve } from '../page/releve.svelte';
  import Icone from './Icone.svelte';

  let { reprendre }: { /** Réessayer : aussi ce que l'écran n'a pas pu lire. */ reprendre?: () => void } = $props();
  const attend = $derived(!fonds.rayons.length && (releve.tot || releve.etat === 'cours' || releve.etat === 'attente'));
  const encore = () => { fonds.reprendre(); reprendre?.(); };
</script>

<!-- Sa place est tenue dès le départ : ce qu'elle dit, une fois toutes les chaînes lues, ne pousse pas la page. -->
{#if attend || fonds.occupe || fonds.rayons.length}<p class="ta-note ta-note--compte" role="status">
  {#if attend || fonds.creuse}<span class="ta-anneau" aria-hidden="true"></span>{/if}
  <span>{#if attend}{t('lectureListe')}{:else if fonds.occupe}&nbsp;{:else}{t('fondsCompte', { n: fonds.rayons.length })}{#if fonds.plusLoin} <button type="button" class="ta-lien" title={t('fondsLoinAide')} disabled={fonds.creuse} onclick={() => void fonds.approfondir()}>{t('fondsLoin')}</button>{/if}{/if}</span>
</p>{/if}
{#if fonds.panne && !fonds.occupe}<p class="ta-note" role="status"><Icone nom="note" /><span>{fonds.muettes.length ? t('muettes', { n: fonds.muettes.length, noms: fonds.muettes.slice(0, 5).map((x) => x.nom).join(', ') + (fonds.muettes.length > 5 ? '…' : '') }) : panne(fonds.panne)} <button type="button" class="ta-lien" onclick={encore}>{t('retry')}</button></span></p>{/if}
