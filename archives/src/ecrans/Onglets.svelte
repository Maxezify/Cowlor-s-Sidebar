<script lang="ts">
  import Icone from './Icone.svelte';
  interface Onglet { nom: string; href: string; actif?: boolean; clic?: (e: MouseEvent) => void; dehors?: boolean }
  let { onglets, nom }: { onglets: Onglet[]; nom: string } = $props();
</script>

<nav class="ta-onglets" aria-label={nom}>
  {#each onglets as o (o.nom)}
    <a href={o.href} class={{ 'ta-actif': o.actif }} aria-current={o.actif ? 'page' : undefined} onclick={o.clic}>{#if o.dehors}<Icone nom="dehors" />{/if}{o.nom}</a>
  {/each}
</nav>
