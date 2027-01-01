<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import Icone from './Icone.svelte';
  let { valeur = $bindable(''), texte, large = 265, entree }: { valeur?: string; texte: string; large?: number; entree?: () => void } = $props();
  let champ: HTMLInputElement;
</script>

<div class="ta-champ" style:width="{large}px">
  <Icone nom="loupe" />
  <input bind:this={champ} type="search" bind:value={valeur} placeholder={texte} aria-label={texte} autocomplete="off" spellcheck="false" enterkeyhint="search"
    onkeydown={(e) => { if (e.key === 'Enter' && !e.isComposing) entree?.(); else if (e.key === 'Escape' && valeur) { valeur = ''; e.stopPropagation(); } }} />
  {#if valeur}<button type="button" aria-label={t('clear')} onclick={() => { valeur = ''; champ.focus(); }}><Icone nom="croix" /></button>{/if}
</div>
