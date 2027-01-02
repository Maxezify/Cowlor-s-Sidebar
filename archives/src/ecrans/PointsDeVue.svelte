<!-- Sous la vidéo : le même moment, chez l'autre streamer. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { double, partenaires } from '../page/double.svelte';
  import { ouvrirFiche, type Fiche } from '../page/fiches';
  import { lectureDe, lien, panne } from '../page/gestes';
  import { sourcesConnues } from '../page/sources';
  import { streamers } from '../page/twitch';
  import Icone from './Icone.svelte';

  let { fiche }: { fiche: Fiche } = $props();
  /** Celles que l'on sait sans archives n'ont rien à montrer. */
  let autres = $state.raw<{ login: string; nom: string }[]>([]);
  const logins = $derived(partenaires(fiche).join());
  $effect(() => {
    const l = logins ? logins.split(',') : [];
    let vivant = true;
    void (async () => {
      const connues = await Promise.all(l.map(sourcesConnues));
      const avec = l.filter((_, i) => connues[i] !== false);
      const noms = avec.length ? await streamers(avec).catch(() => undefined) : undefined;
      if (vivant) autres = avec.map((login) => ({ login, nom: noms?.get(login)?.nom ?? login }));
    })();
    return () => { vivant = false; };
  });
  let choisi = $state('');
  const nom = $derived(double.avec?.nom ?? autres.find((x) => x.login === choisi)?.nom ?? choisi);
  function voir(login: string) {
    choisi = login;
    void double.chercher(fiche, login);
  }
  // Une autre vidéo, ou une autre page : le second lecteur s'en va.
  const id = $derived(fiche.id);
  $effect(() => { void id; return () => untrack(() => double.fermer()); });
</script>

{#if double.etat === 'ouvert' && double.autre}
  {const autre = $derived(double.autre)}
  <div class="ta-gestes ta-double" role="group" aria-label={t('doubleNom')}>
    <span>{t('doubleSon')}</span>
    <button type="button" class="ta-bouton" aria-pressed={!double.la} onclick={() => double.ecouter(false)}>{fiche.nom}</button>
    <button type="button" class="ta-bouton" aria-pressed={double.la} onclick={() => double.ecouter(true)}>{nom}</button>
    <p class="ta-gestes-etat" role="status">{double.refus ? t('doubleRefus', { nom }) : double.dehors ? t('doubleDehors', { nom }) : t('doubleCale')}</p>
    <a class="ta-lien" title={autre.titre} href={lien(lectureDe(autre)).href} onclick={(e) => { ouvrirFiche(autre); lien(lectureDe(autre)).onclick(e); }}>{t('doubleOuvrir', { nom })}</a>
    <button type="button" class="ta-bouton" onclick={() => double.fermer()}>{t('doubleFermer')}</button>
  </div>
{:else if autres.length}
  <div class="ta-gestes">
    {#each autres as x (x.login)}<button type="button" class="ta-bouton" title={t('doubleAide', { nom: x.nom })} disabled={double.etat === 'cherche'} onclick={() => voir(x.login)}><Icone nom="deux" />{t('doubleVoir', { nom: x.nom })}</button>{/each}
    {#if double.etat !== 'rien'}<p class="ta-gestes-etat" role="status">
      {#if double.etat === 'cherche'}<span class="ta-anneau" aria-hidden="true"></span>{t('doubleCherche', { nom })}
      {:else if double.etat === 'muette'}{t('doubleMuette')}
      {:else if double.etat === 'absent'}{t('doubleAbsent', { nom })}
      {:else if double.etat !== 'ouvert'}{panne(double.etat)} <button type="button" class="ta-lien" onclick={() => voir(choisi)}>{t('retry')}</button>{/if}
    </p>{/if}
  </div>
{/if}
