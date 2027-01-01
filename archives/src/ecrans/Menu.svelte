<!-- Le bouton « … » d'une carte et son menu, aux mesures de ceux de Twitch. -->
<script lang="ts" module>
  export interface Choix { nom: string; faire: () => void; href?: string }
</script>
<script lang="ts">
  import Icone from './Icone.svelte';
  let { choix, nom, grand = false }: { choix: Choix[]; nom: string; grand?: boolean } = $props();
  let ouvert = $state(false);
  let hote: HTMLElement;
  let liste = $state<HTMLElement>();
  let bouton: HTMLButtonElement;
  let place = $state('');

  function ouvrir() {
    ouvert = !ouvert;
    if (!ouvert) return;
    const b = bouton.getBoundingClientRect();
    const haut = b.bottom + 8 + choix.length * 32 > innerHeight;
    place = `inset-inline-end:${Math.round(document.documentElement.clientWidth - b.right)}px;${haut ? `bottom:${Math.round(innerHeight - b.top + 5)}px` : `top:${Math.round(b.bottom + 5)}px`}`;
    requestAnimationFrame(() => liste?.querySelector<HTMLElement>('a,button')?.focus());
  }
  function fermer(rendre = false) {
    if (!ouvert) return;
    ouvert = false;
    if (rendre) bouton.focus();
  }
  // Seul un menu ouvert écoute la page : elle porte des centaines de cartes.
  $effect(() => {
    if (!ouvert) return;
    const a = new AbortController(), o = { signal: a.signal, capture: true };
    addEventListener('pointerdown', (e) => { if (!hote.contains(e.target as Node)) fermer(); }, o);
    addEventListener('resize', () => fermer(), o);
    document.addEventListener('scroll', () => fermer(), o);
    return () => a.abort();
  });
  function touche(e: KeyboardEvent) {
    if (!ouvert) return;
    if (e.key === 'Escape') { e.stopPropagation(); return fermer(true); }
    // Tab quitte le menu, et le menu ne reste pas ouvert derrière.
    if (e.key === 'Tab') return fermer(true);
    const tous = [...liste!.querySelectorAll<HTMLElement>('a,button')];
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); return tous.at(e.key === 'Home' ? 0 : -1)?.focus(); }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = tous.indexOf(document.activeElement as HTMLElement);
    tous[(i + (e.key === 'ArrowDown' ? 1 : -1) + tous.length) % tous.length]?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="ta-menu" bind:this={hote} onkeydown={touche}>
  <button type="button" class={['ta-rond', !grand && 'ta-rond--petit']} bind:this={bouton} aria-label={nom} aria-haspopup="menu" aria-expanded={ouvert} onclick={ouvrir}><Icone nom="points" /></button>
  {#if ouvert}
    <div class="ta-menu-liste" role="menu" bind:this={liste} style={place}>
      {#each choix as c (c.nom)}
        {#if c.href}
          <a role="menuitem" href={c.href} target="_blank" rel="noopener" onclick={() => { c.faire(); fermer(); }}>{c.nom}</a>
        {:else}
          <button type="button" role="menuitem" onclick={() => { c.faire(); fermer(true); }}>{c.nom}</button>
        {/if}
      {/each}
    </div>
  {/if}
</div>
