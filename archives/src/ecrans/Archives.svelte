<!-- Écran 1 : les archives de vos chaînes suivies, en onglets. Le titre, le champ, le temps dont on dispose et la surprise leur sont communs. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { alerte } from '../page/alerte.svelte';
  import { ceJour } from '../page/decouvrir.svelte';
  import { accueil } from '../page/etat.svelte';
  import { favoris, type Tri } from '../page/favoris.svelte';
  import { fonds } from '../page/fonds.svelte';
  import { lectureDe, lien } from '../page/gestes';
  import { ouvrirFiche } from '../page/fiches';
  import { parJeu } from '../page/parjeu.svelte';
  import { calme } from '../page/pont';
  import { chemin, type OngletArchives } from '../page/route.svelte';
  import { surprise } from '../page/surprise.svelte';
  import { dureeDite, temps, TEMPS } from '../page/temps.svelte';
  import { normalize } from '@/lib/text/normalize';
  import Champ from './Champ.svelte';
  import Decouvrir from './Decouvrir.svelte';
  import Favoris from './Favoris.svelte';
  import Icone from './Icone.svelte';
  import MaListe from './MaListe.svelte';
  import Onglets from './Onglets.svelte';
  import ParJeu from './ParJeu.svelte';
  import Recentes from './Recentes.svelte';

  let { onglet, jeu }: { onglet: OngletArchives; jeu?: string } = $props();
  let filtre = $state('');
  let tri = $state<'date' | 'nom' | 'nombre'>('date');
  let triJeux = $state<'recent' | 'nombre' | 'nom'>('recent');
  let triFavoris = $state<Tri>('visites');
  /** L'onglet affiché : c'est lui qui sait où chercher un mot prononcé. */
  let ecran = $state<{ prononce(): void }>();
  const prononce = () => ecran?.prononce();
  const vers = (o: OngletArchives, nom: string) => { const { href, onclick } = lien({ vue: 'archives', onglet: o }); return { nom, href, clic: onclick, actif: onglet === o }; };
  /** Les archives où l'un de vos mots vient d'être prononcé. */
  const neuves = $derived(new Set(alerte.neuves.map((a) => a.id)).size);
  /* Les autres onglets se préparent dès que celui-ci n'a plus rien à demander : en changer ne fait pas attendre (4.33.0.34). Pas quand le navigateur dit d'économiser la connexion. */
  $effect(() => {
    let vivant = !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    untrack(() => void (async () => {
      for (const preparer of [() => favoris.voir(6), () => accueil.voirVideos(24), () => fonds.voir(), () => parJeu.reconnaitre(fonds.rayons), () => ceJour.voir(2), () => accueil.voir(24)]) {
        await calme();
        if (!vivant) return;
        await preparer();
      }
    })());
    return () => { vivant = false; };
  });
  async function surprendre() {
    const f = await surprise.tirer(temps.tient);
    // L'écran a pu changer pendant la recherche : on n'arrache personne à sa page.
    if (!f || chemin.route?.vue !== 'archives') return;
    ouvrirFiche(f);
    chemin.aller(lectureDe(f));
  }
</script>

<h1 class="ta-titre">{t('archives')}</h1>
<div class="ta-onglets-place">
  <Onglets nom={t('archives')} onglets={[vers('favoris', t('favoris')), vers('videos', t('dernieresVideos')), vers('playlists', t('playlists')), vers('jeux', t('jeux')), vers('decouvrir', t('decouvrir')), { ...vers('liste', t('maListe')), badge: neuves ? { n: neuves, dit: t('alertesN', { n: neuves }) } : undefined }]} />
</div>
<div class="ta-barre">
  <Champ bind:valeur={filtre} texte={t('champArchives')} large={340} entree={prononce} />
  <div class="ta-barre-droite">
  {#if onglet !== 'playlists'}
    <label class="ta-tri" title={t('jaiAide')}>{t('jai')}
      <span class="ta-liste"><select bind:value={temps.minutes}><option value={0}>{t('jaiTout')}</option>{#each TEMPS as n (n)}<option value={n}>{dureeDite(n)}</option>{/each}</select><Icone nom="chevron" /></span>
    </label>
  {/if}
  {#if onglet === 'favoris'}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={triFavoris}><option value="visites">{t('triVisites')}</option><option value="abonnements">{t('triAbonnements')}</option></select><Icone nom="tri" /></span>
    </label>
  {:else if onglet === 'playlists'}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={tri}><option value="date">{t('triDate')}</option><option value="nom">{t('triNom')}</option><option value="nombre">{t('triNombre')}</option></select><Icone nom="tri" /></span>
    </label>
  {:else if onglet === 'jeux' && !jeu}
    <label class="ta-tri">{t('trierPar')}
      <span class="ta-liste"><select bind:value={triJeux}><option value="recent">{t('triDate')}</option><option value="nombre">{t('triNombre')}</option><option value="nom">{t('triJeu')}</option></select><Icone nom="tri" /></span>
    </label>
  {/if}
    <button type="button" class="ta-bouton ta-surprise" title={t('surprendsAide')} disabled={surprise.cherche} onclick={() => void surprendre()}>{#if surprise.cherche}<span class="ta-anneau" aria-hidden="true"></span>{:else}<Icone nom="de" />{/if}{t('surprends')}</button>
  </div>
</div>
{#if surprise.rien}<p class="ta-note" role="status"><Icone nom="note" />{temps.minutes ? t('surpriseRienEn', { duree: dureeDite(temps.minutes) }) : t('surpriseRien')}</p>{/if}

{#if normalize(filtre).trim()}<p class="ta-aide"><button type="button" class="ta-lien" onclick={prononce}>{t('chercherDit', { mot: filtre.trim() })}</button> <kbd>{t('toucheEntree')}</kbd></p>{/if}
{#if onglet === 'favoris'}<Favoris bind:this={ecran} bind:filtre tri={triFavoris} />
{:else if onglet === 'liste'}<MaListe bind:this={ecran} bind:filtre />
{:else if onglet === 'jeux'}{#key jeu}<ParJeu bind:this={ecran} bind:filtre {jeu} tri={triJeux} />{/key}
{:else if onglet === 'decouvrir'}<Decouvrir bind:this={ecran} bind:filtre />
{:else}<Recentes bind:this={ecran} {onglet} bind:filtre {tri} />{/if}
