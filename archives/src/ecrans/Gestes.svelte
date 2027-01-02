<!-- Sous la vidéo : garder un moment, et sauter les pauses. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { tick } from 'svelte';
  import type { Fiche } from '../page/fiches';
  import { copier, surYoutube } from '../page/gestes';
  import { moments, nomMoment, type Moment } from '../page/moments.svelte';
  import { ditA, parolesGardees } from '../page/paroles';
  import { pauses } from '../page/pauses.svelte';
  import { pilote } from '../page/pilote.svelte';
  import { horloge, tempsDit } from '../page/textes';
  import Icone from './Icone.svelte';

  let { video, fiche, debut }: { video: string; /** De quoi refaire sa carte : sans elle, rien à garder. */ fiche?: Fiche; /** L'instant où l'adresse a ouvert la vidéo. */ debut?: number } = $props();
  /** Ce qui vient d'être dit, ou fait, tient en quelques secondes : on garde le moment d'avant le clic. */
  const RECUL = 5, PAS = 5;
  const gardes = $derived(moments.de(video));
  /** Celui que l'on écrit : le dernier gardé, celui que l'on choisit, ou celui que l'on est venu revoir. */
  let choisi = $state<number>();
  const ecrit = $derived(gardes.find((m) => m.pris === choisi) ?? (choisi === undefined ? gardes.find((m) => m.t === debut) : undefined));
  $effect(() => { void video; return () => { choisi = undefined; }; });
  let copie = $state(false);
  let champ = $state<HTMLInputElement>();

  async function garder() {
    if (!fiche) return;
    const m = moments.garder(fiche, Math.max(0, pilote.temps - RECUL));
    choisi = m.pris;
    dire(m, m.t);
    await tick();
    champ?.focus();
  }
  /** Ce qui s'y dit, si Repère a déjà lu cette vidéo : de quoi le reconnaître sans rien écrire. */
  const dire = (m: Moment, a: number) => void parolesGardees(m.id).then((p) => { const dit = p && ditA(p, a); if (dit) moments.noter(m, { dit }); });
  function aller(m: Moment, a = m.t) {
    choisi = m.pris;
    pilote.commander('play', { time: a });
  }
  function decaler(m: Moment, de: number) {
    const a = Math.max(0, m.t + de);
    moments.noter(m, { t: a });
    dire(m, a);
    aller(m, a);
  }
  async function partager(m: Moment) {
    copie = await copier(surYoutube({ video: m.id, t: m.t }));
    setTimeout(() => (copie = false), 1800);
  }
  const gagne = $derived(pauses.liste.reduce((n, p) => n + p.a - p.de, 0));
</script>

<div class="ta-gestes">
  {#if fiche}<button type="button" class="ta-bouton" title={t('momentAide')} disabled={!pilote.demarre} onclick={() => void garder()}><Icone nom="drapeau" />{t('momentGarder')}</button>{/if}
  <button type="button" class={['ta-bouton', pauses.oui && 'ta-bouton--vue']} aria-pressed={pauses.oui} title={t('pausesAide')} onclick={() => pauses.basculer()}><Icone nom="avance" />{t('pausesSauter')}</button>
  {#if pauses.oui}<p class="ta-gestes-etat" role="status">
    {#if pauses.passee}{t('pausePassee', { duree: tempsDit(pauses.passee.a - pauses.passee.de) })} <button type="button" class="ta-lien" onclick={() => pauses.revenir()}>{t('pauseRevenir')}</button>
    {:else if pauses.etat === 'lit'}<span class="ta-anneau" aria-hidden="true"></span>{t('readingCaptions')}
    {:else if pauses.etat === 'pret'}{pauses.liste.length ? t('pausesCompte', { n: pauses.liste.length, duree: tempsDit(gagne) }) : t('pausesAucune')}
    {:else if pauses.etat === 'musique'}{t('pausesMusique')}
    {:else if pauses.etat === 'muette'}{t('pausesMuette')}
    {:else if pauses.etat === 'panne'}{t('pausesPanne')} <button type="button" class="ta-lien" onclick={() => pauses.lire()}>{t('retry')}</button>{/if}
  </p>{/if}
</div>
{#if gardes.length}
  <div class="ta-moments-ici">
    <ul aria-label={t('momentsGardes')}>
      {#each gardes as m (m.pris)}<li><button type="button" aria-pressed={m === ecrit} onclick={() => aller(m)}><Icone nom="lire" taille={12} /><b>{horloge(m.t)}</b>{#if m.note || m.dit}<span>{nomMoment(m)}</span>{/if}</button></li>{/each}
    </ul>
    {#if ecrit}
      {const m = $derived(ecrit)}
      <div class="ta-moment" role="group" aria-label={t('momentGarde', { t: horloge(m.t) })}>
        <p role="status">{t('momentGarde', { t: horloge(m.t) })}</p>
        <button type="button" class="ta-bouton" aria-label={t('momentTot')} title={t('momentTot')} onclick={() => decaler(m, -PAS)}>−{tempsDit(PAS)}</button>
        <button type="button" class="ta-bouton" aria-label={t('momentTard')} title={t('momentTard')} onclick={() => decaler(m, PAS)}>+{tempsDit(PAS)}</button>
        <input type="text" maxlength="200" bind:this={champ} value={m.note} placeholder={t('momentNote')} aria-label={t('momentNote')} oninput={(e) => moments.noter(m, { note: e.currentTarget.value })} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <button type="button" class="ta-bouton" onclick={() => void partager(m)}><Icone nom={copie ? 'coche' : 'copier'} />{t(copie ? 'lienCopie' : 'copierLien')}</button>
        <button type="button" class="ta-bouton" onclick={() => moments.oter(m)}>{t('momentOter')}</button>
      </div>
    {/if}
  </div>
{/if}
