<script lang="ts">
  import { t } from '@/lib/i18n';
  import { untrack } from 'svelte';
  import { colonne } from '../page/colonne.svelte';
  import { acces, Chaine as Donnees } from '../page/etat.svelte';
  import { demanderAcces } from '../page/fond';
  import { pilote } from '../page/pilote.svelte';
  import { adresse, chemin, type Route } from '../page/route.svelte';
  import { suit } from '../page/twitch';
  import Archives from './Archives.svelte';
  import Chaine from './Chaine.svelte';
  import Icone from './Icone.svelte';
  import Lecture from './Lecture.svelte';
  import Repere from './Repere.svelte';
  import Vide from './Vide.svelte';

  let corps = $state<HTMLElement>();
  /** La dernière adresse à nous : l'écran reste en place le temps que Twitch affiche le sien. */
  const route = $derived(chemin.route);
  const login = $derived(route && route.vue !== 'archives' ? route.login : undefined);
  /** Les archives se limitent aux chaînes suivies. Vérifié avant toute demande, même pour une adresse tapée à la main. */
  const refusee = $derived.by(() => { void acces.version; return !!route && route.vue !== 'archives' && !(login && suit(login)); });
  let chaine = $state.raw<Donnees | undefined>();
  $effect.pre(() => {
    const l = acces.etat === 'oui' && !refusee ? login : undefined;
    // Les fiches et les listes ont changé (un lien ajouté dans les options) : on relit.
    void acces.version;
    untrack(() => {
      chaine = l ? new Donnees(l) : undefined;
      void chaine?.ouvrir();
    });
  });

  $effect(() => {
    pilote.ouvrir = (video, t, liste) => {
      const ici = chemin.route;
      const o = colonne.origines.get(video);
      const vers: Route = { vue: 'lecture', login: o?.login ?? colonne.login, liste: liste && !liste.startsWith('ens') ? liste : (o?.liste ?? (ici?.vue === 'lecture' ? ici.liste : undefined)), video, t: t || undefined };
      chemin.aller(vers);
    };
  });
  // La lecture a toujours sa colonne ; ailleurs, elle n'apparaît que si on l'a demandée.
  const lit = $derived(route?.vue === 'lecture' && acces.etat === 'oui' && !refusee);
  $effect(() => { if (lit) colonne.montee = true; });

  /** La largeur de l'ascenseur est retirée de la marge : le contenu tombe au pixel près où Twitch met le sien. */
  const ascenseur = (el: HTMLElement) => {
    const o = new ResizeObserver(() => el.style.setProperty('--ta-ascenseur', `${Math.min(24, el.offsetWidth - el.clientWidth)}px`));
    o.observe(el);
    return () => o.disconnect();
  };

  /* Revenir en arrière rend l'écran là où on l'avait laissé. */
  const cle = $derived(route ? adresse({ ...route, ...(route.vue === 'lecture' ? { t: undefined } : {}) }) : '');
  $effect(() => {
    const k = cle;
    const el = corps;
    if (!el || !k) return;
    el.scrollTop = chemin.hauteurs.get(k) ?? 0;
    const voulu = chemin.hauteurs.get(k) ?? 0;
    // Les cartes gardées reviennent en une ou deux images : on réessaie un instant.
    let n = 0;
    const encore = setInterval(() => { if (el.scrollTop < voulu && ++n < 15) el.scrollTop = voulu; else clearInterval(encore); }, 60);
    const noter = () => { if (!n || el.scrollTop) chemin.hauteurs.set(k, el.scrollTop); };
    el.addEventListener('scroll', noter, { passive: true });
    return () => { clearInterval(encore); el.removeEventListener('scroll', noter); };
  });

  const titre = $derived.by(() => {
    if (route?.vue === 'chaine') return t('archivesDe', { nom: chaine?.streamer?.nom ?? route.login });
    return t('archives');
  });
  $effect(() => {
    if (!route || route.vue === 'lecture') return;
    const voulu = `${titre} - Twitch`;
    const poser = () => { if (document.title !== voulu) document.title = voulu; };
    poser();
    const o = new MutationObserver(poser);
    o.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => o.disconnect();
  });
</script>

{#if route}
  <div class={['ta-corps', lit && 'ta-corps--lecture']} bind:this={corps} {@attach ascenseur}>
    <div class={lit ? 'ta-page-lecture' : 'ta-page'}>
      {#if acces.etat === 'attente'}
        {#if route.vue !== 'lecture'}<h1 class="ta-titre">{t('archives')}</h1>{/if}
      {:else if acces.etat !== 'oui'}
        <h1 class="ta-titre">{t('archives')}</h1>
        <Vide titre={t('accesTitre')} texte={t('accesTexte')}>
          {#if acces.coupee}<p role="status">{t('coupee')}</p><button type="button" class="ta-bouton ta-bouton--fort" onclick={() => location.reload()}>{t('rechargerPage')}</button>
          {:else}<button type="button" class="ta-bouton ta-bouton--fort" onclick={demanderAcces}>{t('autoriserAcces')}</button>{/if}
        </Vide>
      {:else if refusee}
        <h1 class="ta-titre">{t('archives')}</h1>
        <Vide titre={login ? t('pasSuivie', { nom: login }) : t('videoSansChaine')} texte={t('limiteSuivies')}>
          {#if login}<a class="ta-bouton" href="https://www.twitch.tv/{login}">{t('voirChaineTwitch')}</a>{/if}
          <a class="ta-bouton" href={adresse({ vue: 'archives', onglet: 'playlists' })} onclick={chemin.clic({ vue: 'archives', onglet: 'playlists' })}>{t('vosArchives')}</a>
        </Vide>
      {:else}
        <!-- Une erreur d'affichage se dit : elle ne laisse jamais la page sur ses emplacements gris. -->
        <svelte:boundary onerror={(e) => console.error('Archives', e)}>
          {#if route.vue === 'archives'}<Archives onglet={route.onglet} />
          {:else if route.vue === 'chaine'}{#if chaine}{#key chaine}<Chaine {chaine} liste={route.liste} />{/key}{/if}
          {:else}<Lecture {route} {chaine} />{/if}
          {#snippet failed(_, recommencer)}<Vide titre={t('pageRatee')} texte={t('imprevu')}><button type="button" class="ta-bouton" onclick={recommencer}>{t('retry')}</button></Vide>{/snippet}
        </svelte:boundary>
      {/if}
    </div>
  </div>
  {#if lit && colonne.repliee}<button type="button" class="ta-rond ta-deplier" aria-label={t('afficherRepere')} title="Repère" onclick={() => colonne.replier(false)}><Icone nom="deplier" /></button>{/if}
{/if}
{#if colonne.montee && acces.etat === 'oui' && !refusee}<Repere lecture={lit} />{/if}
