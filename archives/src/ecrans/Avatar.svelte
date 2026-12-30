<script lang="ts">
  let { src, nom, taille }: { src: string; nom: string; taille: number } = $props();
  let casse = $state(false);
  const T = [265, 165, 25, 205, 325, 95, 45];
  const teinte = $derived(T[[...nom].reduce((a, c) => a + c.charCodeAt(0), 0) % T.length]);
</script>

{#if src && !casse}
  <img class="ta-avatar" {src} alt="" width={taille} height={taille} loading="lazy" decoding="async" style:width="{taille}px" style:height="{taille}px" onerror={() => (casse = true)} />
{:else}
  <span class="ta-avatar ta-avatar--lettre" style:width="{taille}px" style:height="{taille}px" style:font-size="{taille / 2}px" style:background="hsl({teinte} 45% 42%)" aria-hidden="true">{nom.slice(0, 1).toUpperCase()}</span>
{/if}
