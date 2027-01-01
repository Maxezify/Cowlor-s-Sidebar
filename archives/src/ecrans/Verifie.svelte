<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  let { taille = 16 }: { taille?: number } = $props();
</script>

<svg class="ta-verifie" width={taille} height={taille} viewBox="0 0 16 16" role="img" aria-label={t('partenaire')}><path fill="currentColor" fill-rule="evenodd" d="M12.5 3.5 8 2 3.5 3.5 2 8l1.500 4.500L8 14l4.500-1.500L14 8l-1.500-4.500ZM7 11l4.500-4.500L10 5 7 8 5.500 6.500 4 8l3 3Z" /></svg>
