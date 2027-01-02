<!-- L'étagère des Collections : un titre, une ligne, et des cartes que l'on fait défiler. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import type { Snippet } from 'svelte';
  import Icone from './Icone.svelte';
  let { children, nom }: { children: Snippet; nom: string } = $props();
  let piste: HTMLElement;
  let debut = $state(true), fin = $state(true);
  const voir = () => {
    debut = piste.scrollLeft < 4;
    fin = piste.scrollLeft + piste.clientWidth > piste.scrollWidth - 4;
  };
  const aller = (sens: 1 | -1) => piste.scrollBy({ left: sens * Math.max(300, Math.floor(piste.clientWidth / 300) * 300), behavior: 'smooth' });
  $effect(() => {
    const o = new ResizeObserver(voir);
    o.observe(piste);
    // Une carte qui arrive devant les autres pousserait l'étagère : qui n'a pas bougé reste au début.
    const m = new MutationObserver(() => { if (debut) piste.scrollLeft = 0; voir(); });
    m.observe(piste, { childList: true });
    return () => (o.disconnect(), m.disconnect());
  });
</script>

<div class="ta-etagere" role="group" aria-label={nom}>
  <button type="button" class="ta-fleche ta-fleche--gauche" hidden={debut} aria-label={t('videosAvant')} onclick={() => aller(-1)}><Icone nom="gauche" /></button>
  <div class="ta-piste" bind:this={piste} onscroll={voir}>{@render children()}</div>
  <button type="button" class="ta-fleche ta-fleche--droite" hidden={fin} aria-label={t('videosApres')} onclick={() => aller(1)}><Icone nom="droite" /></button>
</div>
