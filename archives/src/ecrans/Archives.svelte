<!-- Écran 1 : les archives de vos chaînes suivies, en trois onglets. Le titre, les onglets et le champ leur sont communs. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import type { Tri } from '../page/favoris.svelte';
  import { lien } from '../page/gestes';
  import type { OngletArchives } from '../page/route.svelte';
  import { normalize } from '@/lib/text/normalize';
  import Champ from './Champ.svelte';
  import Favoris from './Favoris.svelte';
  import Icone from './Icone.svelte';
  import Onglets from './Onglets.svelte';
  import Recentes from './Recentes.svelte';

  let { onglet }: { onglet: OngletArchives } = $props();
  let filtre = $state('');
  let tri = $state<'date' | 'nom' | 'nombre'>('date');
  let triFavoris = $state<Tri>('visites');
  /** L'onglet affiché : c'est lui qui sait où chercher un mot prononcé. */
  let ecran = $state<{ prononce(): void }>();
  const prononce = () => ecran?.prononce();
  const vers = (o: OngletArchives, nom: string) => { const { href, onclick } = lien({ vue: 'archives', onglet: o }); return { nom, href, clic: onclick, actif: onglet === o }; };
</script>

<h1 class="ta-titre">{t('archives')}</h1>
<div class="ta-onglets-place">
  <Onglets nom={t('archives')} onglets={[vers('favoris', t('favoris')), vers('videos', t('dernieresVideos')), vers('playlists', t('playlists'))]} />
</div>
<div class="ta-barre">
  <Champ bind:valeur={filtre} texte={t('champArchives')} large={340} entree={prononce} />
  {#if onglet === 'favoris'}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={triFavoris}><option value="visites">{t('triVisites')}</option><option value="abonnements">{t('triAbonnements')}</option></select><Icone nom="tri" /></span>
    </label>
  {:else if onglet === 'playlists'}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={tri}><option value="date">{t('triDate')}</option><option value="nom">{t('triNom')}</option><option value="nombre">{t('triNombre')}</option></select><Icone nom="tri" /></span>
    </label>
  {/if}
</div>

{#if normalize(filtre).trim()}<p class="ta-aide"><button type="button" class="ta-lien" onclick={prononce}>{t('chercherDit', { mot: filtre.trim() })}</button> <kbd>{t('toucheEntree')}</kbd></p>{/if}
{#if onglet === 'favoris'}<Favoris bind:this={ecran} bind:filtre tri={triFavoris} />
{:else}<Recentes bind:this={ecran} {onglet} bind:filtre {tri} />{/if}
