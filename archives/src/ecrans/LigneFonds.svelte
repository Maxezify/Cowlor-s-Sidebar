<!-- En tête de « Par jeu » et de « Découvrir » : d'après quoi la page répond, et de quoi remonter plus loin. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { fonds } from '../page/fonds.svelte';
  import { panne } from '../page/gestes';
  import { releve } from '../page/releve.svelte';
  import Icone from './Icone.svelte';

  let { occupe = false, reprendre }: { /** L'écran cherche encore, de son côté. */ occupe?: boolean; /** Réessayer : aussi ce que l'écran n'a pas pu lire. */ reprendre?: () => void } = $props();
  const attend = $derived(!fonds.rayons.length && (releve.tot || releve.etat === 'cours' || releve.etat === 'attente'));
  const charge = $derived(fonds.occupe || fonds.creuse || occupe || attend);
  const encore = () => { fonds.reprendre(); reprendre?.(); };
</script>

<p class="ta-note ta-note--compte" role="status">
  {#if charge}<span class="ta-anneau" aria-hidden="true"></span>{/if}
  <span>{attend ? t('lectureListe') : t('fondsCompte', { n: fonds.rayons.length })}{#if fonds.occupe} · {t('litArchives', { fait: fonds.lues, m: fonds.voulues })}
    {:else if fonds.plusLoin}<button type="button" class="ta-lien" title={t('fondsLoinAide')} disabled={fonds.creuse} onclick={() => void fonds.approfondir()}>{t('fondsLoin')}</button>{/if}</span>
  {#if fonds.occupe && fonds.voulues}<progress value={fonds.lues / fonds.voulues} aria-hidden="true"></progress>{/if}
</p>
{#if fonds.panne && !fonds.occupe}<p class="ta-note" role="status"><Icone nom="note" /><span>{fonds.muettes.length ? t('muettes', { n: fonds.muettes.length, noms: fonds.muettes.slice(0, 5).map((x) => x.nom).join(', ') + (fonds.muettes.length > 5 ? '…' : '') }) : panne(fonds.panne)} <button type="button" class="ta-lien" onclick={encore}>{t('retry')}</button></span></p>{/if}
