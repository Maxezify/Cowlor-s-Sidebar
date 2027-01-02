<!-- La carte de Twitch : image, étiquettes, avatar, trois lignes, « … ». -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { thumbnailUrl } from '@/lib/youtube/urls';
  import { adresse, chemin, type Route } from '../page/route.svelte';
  import type { Streamer } from '../page/twitch';
  import Avatar from './Avatar.svelte';
  import Icone from './Icone.svelte';
  import Menu, { type Choix } from './Menu.svelte';
  import Youtube from './Youtube.svelte';

  let { vers, titre, vignette, streamer, chaine, haut, pile = false, vue = false, avance, garde, avant, bas, avec, marque, neuve = false, menu = [], niveau = 3 }: {
    vers: Route; titre: string; vignette?: string; streamer: Streamer; chaine: string; haut?: string; pile?: boolean; /** Déjà vue : la coche. */ vue?: boolean; bas?: string; /** Qui joue avec : « Nyxolia et Selmie ». */ avec?: string; /** La part du titre à faire ressortir. */ marque?: [de: number, a: number]; /** Pas encore vue ici. */ neuve?: boolean; menu?: Choix[];
    /** Commencée : la part déjà regardée. */ avance?: number; /** « À regarder plus tard ». */ garde?: { oui: boolean; faire: () => void }; /** Au clic, avant de partir. */ avant?: () => void; /** Sous le titre de la page : 2 ; sous une étagère : 3. */ niveau?: 2 | 3 | 4;
  } = $props();
  const href = $derived(adresse(vers));
  const page = $derived<Route>({ vue: 'chaine', login: streamer.login });
  const ouvrir = (e: MouseEvent) => { avant?.(); chemin.clic(vers)(e); };
  const dit = $derived(vue ? t(pile ? 'titreToutVu' : 'titreVu', { titre }) : avance === undefined ? undefined : t('titreCommence', { titre, n: Math.round(avance * 100) }));
  /** La grande image n'existe pas pour toutes les vidéos : on revient alors à celle qui existe toujours. */
  let simple = $state(false);
  const grande = (taille: string) => thumbnailUrl(vignette!).replace('mqdefault', taille);
</script>

<article class={['ta-carte', vue && 'ta-carte--vue']}>
  <div class="ta-vue">
    <span class="ta-coin ta-coin--haut"></span><span class="ta-coin ta-coin--bas"></span><span class="ta-bord ta-bord--gauche"></span><span class="ta-bord ta-bord--bas"></span>
    <a class="ta-image" {href} onclick={ouvrir} tabindex="-1" aria-hidden="true">
      {#if vignette}<img src={thumbnailUrl(vignette)} srcset={simple ? undefined : `${thumbnailUrl(vignette)} 320w, ${grande('sddefault')} 640w`} sizes="380px" alt="" loading="lazy" decoding="async" onerror={() => (simple = true)} />{/if}
      {#if haut}<span class="ta-etiquette ta-etiquette--haut">{#if pile}<Icone nom="pile" taille={14} />{/if}{haut}</span>{/if}
      {#if vue}<span class="ta-etiquette ta-etiquette--vue"><Icone nom="coche" taille={14} />{t(pile ? 'toutVu' : 'vue')}</span>{:else if neuve}<span class="ta-etiquette ta-etiquette--vue ta-etiquette--neuve">{t('nouveau')}</span>{/if}
      {#if bas}<span class="ta-etiquette ta-etiquette--bas">{bas}</span>{/if}
      {#if avance !== undefined}<span class="ta-avance"><i style:width="{avance * 100}%"></i></span>{/if}
    </a>
    {#if garde}<button type="button" class="ta-plus-tard" aria-pressed={garde.oui} aria-label={t('plusTardDe', { titre })} title={t(garde.oui ? 'plusTardOter' : 'plusTard')} onclick={garde.faire}><Icone nom={garde.oui ? 'signetPlein' : 'signet'} /></button>{/if}
  </div>
  <div class="ta-pied">
    <a class="ta-carte-avatar" href={adresse(page)} onclick={chemin.clic(page)} aria-label={t('archivesDe', { nom: streamer.nom })}><Avatar src={streamer.avatar} nom={streamer.nom} taille={40} /></a>
    <div class="ta-texte">
      <a class="ta-carte-titre" {href} onclick={ouvrir} aria-label={dit}><h4 title={titre} aria-level={niveau}>{#if marque}{titre.slice(0, marque[0])}<mark>{titre.slice(...marque)}</mark>{titre.slice(marque[1])}{:else}{titre}{/if}</h4></a>
      <p><a href={adresse(page)} onclick={chemin.clic(page)}>{streamer.nom}</a>{#if avec}<span class="ta-avec" title={avec}>{t('avec', { noms: avec })}</span>{/if}</p>
      <p><Youtube />{chaine}</p>
    </div>
    {#if menu.length}<Menu choix={menu} nom={t('optionsPour', { titre })} />{/if}
  </div>
</article>
