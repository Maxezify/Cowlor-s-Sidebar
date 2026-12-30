<script lang="ts">
  import { t } from '@/lib/i18n';
  import Icone from './Icone.svelte';
  let { valeur = $bindable(''), texte, large = 265, entree, change }: { valeur?: string; texte: string; large?: number; entree?: () => void; change?: () => void } = $props();
  let champ: HTMLInputElement;
</script>

<div class="ta-champ" style:width="{large}px">
  <Icone nom="loupe" />
  <input bind:this={champ} type="search" bind:value={valeur} placeholder={texte} aria-label={texte} autocomplete="off" spellcheck="false" enterkeyhint="search"
    oninput={change} onkeydown={(e) => { if (e.key === 'Enter' && !e.isComposing) entree?.(); else if (e.key === 'Escape' && valeur) { valeur = ''; change?.(); e.stopPropagation(); } }} />
  {#if valeur}<button type="button" aria-label={t('clear')} onclick={() => { valeur = ''; change?.(); champ.focus(); }}><Icone nom="croix" /></button>{/if}
</div>
