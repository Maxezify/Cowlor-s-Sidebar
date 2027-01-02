<script lang="ts">
  import Icone from './Icone.svelte';
  interface Onglet { nom: string; href: string; actif?: boolean; clic?: (e: MouseEvent) => void; dehors?: boolean; /** Ce qui attend dans cet onglet, et comment le dire. */ badge?: { n: number; dit: string } }
  let { onglets, nom }: { onglets: Onglet[]; nom: string } = $props();
</script>

<nav class="ta-onglets" aria-label={nom}>
  {#each onglets as o (o.nom)}
    <a href={o.href} class={{ 'ta-actif': o.actif }} aria-current={o.actif ? 'page' : undefined} onclick={o.clic}>{#if o.dehors}<Icone nom="dehors" />{/if}{o.nom}{#if o.badge}<span class="ta-badge" aria-hidden="true">{o.badge.n > 9 ? '9+' : o.badge.n}</span><span class="ta-invisible">{o.badge.dit}</span>{/if}</a>
  {/each}
</nav>
