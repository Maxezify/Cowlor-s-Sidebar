<!-- L'onglet « Chaînes favorites » : une étagère par chaîne, celle que vous regardez le plus en haut, puis celles de vos abonnements. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { quandVideo } from '../page/donnees';
  import { favoris, type Etagere as Rayon, type Tri } from '../page/favoris.svelte';
  import { enVue, lien, menuCarte, panne } from '../page/gestes';
  import { vieillir } from '../page/heure.svelte';
  import { Pose } from '../page/pose.svelte';
  import { releve } from '../page/releve.svelte';
  import { normalize } from '@/lib/text/normalize';
  import { horloge } from '../page/textes';
  import { vues } from '../page/vues.svelte';
  import Avatar from './Avatar.svelte';
  import Carte from './Carte.svelte';
  import Etagere from './Etagere.svelte';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';
  import Vide from './Vide.svelte';

  let { filtre = $bindable(), tri }: { filtre: string; tri: Tri } = $props();
  const PAS = 6;
  $effect(() => {
    const t = tri;
    untrack(() => favoris.trier(t));
  });
  $effect(() => {
    void favoris.tour;
    untrack(() => favoris.voir(PAS));
  });
  // Une chaîne suivie, une visite ou un abonnement de plus : la page les suit.
  $effect(() => {
    const voir = () => untrack(() => { releve.veiller(); favoris.avancer(); });
    voir();
    const m = setInterval(voir, 1000);
    return () => clearInterval(m);
  });
  const aLHeure = vieillir();

  const pose = new Pose<Rayon[]>(untrack(() => favoris.etageres));
  $effect(() => {
    const neuves = favoris.etageres;
    return untrack(() => pose.poser(neuves, (avant, apres) => !!apres.length && avant.some((x, i) => x.login !== apres[i]?.login)));
  });
  const cherche = $derived(normalize(filtre).trim());
  const garde = (mot: string, ...textes: string[]) => textes.some((x) => normalize(x).includes(mot));
  /** Le nom d'une chaîne la garde entière ; un mot d'un titre, ses seules vidéos qui le portent. */
  const gardees = (mot: string, toutes: Rayon[]): Rayon[] => (!mot ? toutes : toutes.flatMap((x) => {
    if (!x.videos || garde(mot, x.streamer!.nom, x.login)) return x.videos ? [x] : [];
    const videos = x.videos.filter((v) => garde(mot, v.titre));
    return videos.length ? [{ ...x, videos }] : [];
  }));
  /** L'or d'un abonnement est celui de la barre, décor compris, sur toute l'étagère (cf. « .ta-abonnee », content.js) ; chaque chaîne a sa position dans le mouvement, pour qu'elles ne battent pas ensemble. */
  const phase = (login: string) => [...login].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 0) % 12;
  const rayons = $derived(gardees(cherche, pose.vu));
  const vide = $derived(!rayons.length);
  const attendListe = $derived(releve.etat === 'cours' || releve.etat === 'attente');
  /** Aucune chaîne connue, mais ce n'est pas encore une réponse : la liste des chaînes suivies est en route. */
  const attente = $derived(!favoris.connues && (releve.tot || attendListe));

  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche. */
  export function prononce(): void {
    const mot = filtre.trim();
    if (!mot) return;
    const parmi = vide ? '' : cherche;
    fouillerPlusieurs({
      get titre() { return parmi ? t('dernieresMot', { mot }) : t('favoris'); },
      videos: () => gardees(parmi, favoris.etageres).flatMap((x) => (x.videos ?? []).map((video) => ({ login: x.login, video }))),
      remplit: () => favoris.occupe,
    }, mot);
    if (vide) filtre = '';
  }
</script>

{#if !cherche && !vide}
  <p class="ta-note ta-note--compte" role="status">{#if favoris.occupe}<span class="ta-anneau" aria-hidden="true"></span>{/if}<span>{t(tri === 'visites' ? 'favorisOrdre' : 'favorisAbonnements')}</span></p>
{:else if attente}
  <p class="ta-note ta-note--compte" role="status"><span class="ta-anneau" aria-hidden="true"></span><span>{t('lectureListe')}</span></p>
{/if}

<div class="ta-favoris" role="presentation" onpointermove={pose.viser}>
  {#each rayons as x (x.login)}
    {const or = $derived(x.abonne && !!x.streamer)}
    <section class={['ta-rayon', or && 'ta-abonnee']} style:--tse-sub-phase={or ? phase(x.login) : undefined} aria-busy={!x.videos}>
      {#if or}<span class="tse-deco tse-lueur-deco" aria-hidden="true"><span></span><span></span><span></span><span></span></span>{/if}
      {#if x.streamer}
        <div class="ta-etagere-tete ta-etagere-tete--qui">
          <h2><a {...lien({ vue: 'chaine', login: x.login })} title={x.abonne ? t('abonne') : undefined}>
            <span class={['ta-qui-avatar', x.abonne && 'tse-sub-avatar']}><Avatar src={x.streamer.avatar} nom={x.streamer.nom} taille={30} />
              {#if x.abonne}<span class="tse-deco tse-sub-deco" aria-hidden="true"><span class="tse-sub-deco__souffle"><span></span><span></span></span><span class="tse-sub-deco__anneau"><span></span></span></span>{/if}
            </span><span class="ta-nom">{x.streamer.nom}</span>
          </a></h2>
          {#if x.videos}<p>{aLHeure(() => t('derniereTete', { quand: quandVideo(x.videos![0]!) }))}</p>{/if}
          <a class="ta-lien ta-tout-lire" {...lien({ vue: 'chaine', login: x.login })}>{t('archivesDe', { nom: x.streamer.nom })}</a>
        </div>
      {:else}<div class="ta-etagere-tete ta-fantome-tete" aria-hidden="true"><span></span></div>{/if}
      {#if x.videos}
        <Etagere nom={x.streamer!.nom}>{#each x.videos as v (v.id)}
          <Carte vers={{ vue: 'lecture', login: x.login, video: v.id }} titre={v.titre} vignette={v.id} streamer={x.streamer!} chaine={x.source!.titre || x.streamer!.nom}
            haut={v.duree ? horloge(v.duree) : undefined} bas={aLHeure(() => quandVideo(v))} menu={menuCarte(v.id)} vue={vues.est(v.id)} />
        {/each}</Etagere>
      {:else}<div class="ta-piste"><Fantomes n={4} /></div>{/if}
    </section>
  {/each}
  {#if vide && !cherche && (attente || !favoris.fini)}
    <section class="ta-rayon" aria-hidden="true"><div class="ta-etagere-tete ta-fantome-tete"><span></span></div><div class="ta-piste"><Fantomes n={4} /></div></section>
  {/if}
</div>
{#if !favoris.fini && !cherche}{#key `${favoris.etageres.length} ${favoris.occupe}`}<div class="ta-sonde" {@attach enVue(() => favoris.voir(favoris.etageres.length + PAS))}></div>{/key}{/if}

{#if favoris.fini && !vide && !cherche && favoris.muettes.length}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('muettes', { n: favoris.muettes.length, noms: favoris.muettes.slice(0, 5).map((x) => x.nom).join(', ') + (favoris.muettes.length > 5 ? '…' : '') })} <button type="button" class="ta-lien" onclick={() => favoris.reprendre()}>{t('retry')}</button></span></p>{/if}

{#if vide && cherche && !favoris.occupe}
  <Vide titre={t('videVideos')} texte={t('videTexte')}><button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button></Vide>
{:else if vide && favoris.fini && !attente}
  {#if favoris.muettes.length}
    <Vide titre={t('illisibles')} texte={panne(favoris.panne ?? 'retry')}><button type="button" class="ta-bouton" onclick={() => favoris.reprendre()}>{t('retry')}</button></Vide>
  {:else}
    <Vide titre={t(favoris.connues ? 'favorisSans' : 'favorisVide')} texte={t(favoris.connues ? 'favorisSansTexte' : 'favorisVideTexte')}>
      <a class="ta-bouton" {...lien({ vue: 'archives', onglet: 'videos' })}>{t('dernieresVideos')}</a>
    </Vide>
  {/if}
{/if}
