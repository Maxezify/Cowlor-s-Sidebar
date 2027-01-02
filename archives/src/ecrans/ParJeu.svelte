<!-- L'onglet « Jeux » : une rangée par jeu, toutes chaînes confondues ; et la page d'un jeu, avec toutes ses vidéos. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { normalize } from '@/lib/text/normalize';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { quandVideo } from '../page/donnees';
  import { fonds, type Tiree } from '../page/fonds.svelte';
  import { enVue, lien } from '../page/gestes';
  import { vieillir } from '../page/heure.svelte';
  import type { Rangee } from '../page/jeux';
  import { parJeu } from '../page/parjeu.svelte';
  import { Pose } from '../page/pose.svelte';
  import { releve } from '../page/releve.svelte';
  import { dureeDite, temps } from '../page/temps.svelte';
  import { compare } from '../page/textes';
  import CarteVideo from './CarteVideo.svelte';
  import Etagere from './Etagere.svelte';
  import Fantomes from './Fantomes.svelte';
  import Icone from './Icone.svelte';
  import LigneFonds from './LigneFonds.svelte';
  import Vide from './Vide.svelte';

  let { jeu, filtre = $bindable(), tri }: { /** Un seul jeu, par son identifiant. */ jeu?: string; filtre: string; tri: 'recent' | 'nombre' | 'nom' } = $props();
  const RANGEES = 8, PAGE = 24, PAR_RANGEE = 15;
  /** L'écran plein, les rangées se réordonnent toutes les deux secondes au plus. Avant, rien n'attend. */
  const POSE = 2000;
  const plein = (l: Rangee[]): boolean => (jeu ? l : l.filter((r) => r.cartes.length > 1).slice(0, 3)).reduce((n, r) => n + (jeu && r.jeu.id !== jeu ? 0 : r.cartes.length), 0) >= 12;
  const aLHeure = vieillir();
  let lot = $state(RANGEES), page = $state(PAGE);
  $effect(() => { void fonds.tour; untrack(() => void fonds.voir()); });
  // La liste des chaînes suivies s'allonge pendant qu'on regarde.
  $effect(() => { const m = setInterval(() => { releve.veiller(); if (!fonds.occupe) void fonds.voir(); }, 2000); return () => clearInterval(m); });
  $effect(() => { const l = fonds.rayons; untrack(() => { if (l.length) void parJeu.reconnaitre(l); }); });

  const cherche = $derived(normalize(filtre).trim());
  const dit = (c: Tiree) => [c.video.titre, c.rayon.streamer.nom, c.rayon.login].some((x) => normalize(x).includes(cherche));
  const pose = new Pose<Rangee[]>([]);
  $effect(() => {
    const neuves = parJeu.rangees(fonds.rayons);
    return untrack(() => pose.poser(neuves, (avant, apres) => (jeu ? !!avant.length : avant.slice(0, lot).some((r, i) => r.jeu.id !== apres[i]?.jeu.id)), plein(pose.vu) ? POSE : undefined));
  });
  const toutes = $derived(pose.vu);
  /** Le nom du jeu garde toute sa rangée ; sinon, seules les vidéos qui portent le mot. */
  const tamiser = (r: Rangee): Rangee => ({ ...r, cartes: r.cartes.filter((c) => temps.tient(c.video) && (!cherche || normalize(r.jeu.nom).includes(cherche) || dit(c))) });
  const rangs = $derived.by(() => {
    // Un jeu d'une seule vidéo ne fait pas une rangée, sauf quand on le cherche.
    const l = toutes.filter((r) => r.cartes.length > 1 || cherche).map(tamiser).filter((r) => r.cartes.length);
    if (tri === 'nom') return l.toSorted((a, b) => compare(a.jeu.nom, b.jeu.nom));
    return tri === 'nombre' ? l.toSorted((a, b) => b.cartes.length - a.cartes.length) : l;
  });
  const seul = $derived(jeu ? toutes.find((r) => r.jeu.id === jeu) : undefined);
  const cartes = $derived(seul ? tamiser(seul).cartes : []);
  const nom = $derived(jeu ? (seul?.jeu.nom ?? parJeu.nomme(jeu)?.nom ?? '') : '');
  const occupe = $derived(fonds.occupe || parJeu.occupe);
  const fini = $derived(fonds.fini && !parJeu.occupe);
  const vide = $derived(jeu ? !cartes.length : !rangs.length);
  const reste = $derived(jeu ? cartes.length > page : rangs.length > lot);
  const plus = () => { if (jeu) page += PAGE; else lot += RANGEES; };

  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche. */
  export function prononce(): void {
    const mot = filtre.trim();
    if (!mot) return;
    const sous = nom || t('jeux');
    const l = (vide ? (jeu ? (seul?.cartes ?? []) : toutes.flatMap((r) => r.cartes)) : jeu ? cartes : rangs.slice(0, lot).flatMap((r) => r.cartes)).map((c) => ({ login: c.rayon.login, video: c.video }));
    fouillerPlusieurs({ titre: sous, videos: () => l }, mot);
    if (vide) filtre = '';
  }
</script>

{#snippet carte(c: Tiree, niveau: 2 | 3)}
  <CarteVideo streamer={c.rayon.streamer} chaine={c.rayon.chaine} video={c.video} liste={c.liste} bas={aLHeure(() => quandVideo(c.video))} {niveau} />
{/snippet}

<LigneFonds />
{#if parJeu.panne && !parJeu.occupe}<p class="ta-note" role="status"><Icone nom="note" /><span>{t('jeuMuet')} <button type="button" class="ta-lien" onclick={() => void parJeu.reconnaitre(fonds.rayons)}>{t('retry')}</button></span></p>{/if}

{#if jeu}
  <div class="ta-jeu-tete">
    {#if seul?.jeu.image}<img class="ta-jaquette" src={seul.jeu.image} alt="" width="72" height="96" />{/if}
    <div><h2>{nom || '…'}</h2>{#if seul}<p>{t('jeuCompte', { n: cartes.length, m: seul.chaines })}</p>{/if}</div>
    <a class="ta-bouton" {...lien({ vue: 'archives', onglet: 'jeux' })}><Icone nom="gauche" />{t('tousJeux')}</a>
  </div>
  <div class="ta-grille" role="presentation" aria-busy={occupe} onpointermove={pose.viser}>
    {#each cartes.slice(0, page) as c (c.video.id)}{@render carte(c, 3)}{/each}
    {#if vide && !fini && !cherche}<Fantomes n={6} />{/if}
  </div>
{:else}
  <div class="ta-favoris" role="presentation" aria-busy={occupe} onpointermove={pose.viser}>
    {#each rangs.slice(0, lot) as r (r.jeu.id)}
      {const ou = $derived(lien({ vue: 'archives', onglet: 'jeux', jeu: r.jeu.id }))}
      <section class="ta-rayon ta-rayon--jeu">
        <div class="ta-etagere-tete ta-etagere-tete--qui">
          <h2><a {...ou}>{#if r.jeu.image}<img class="ta-jaquette" src={r.jeu.image} alt="" width="30" height="40" loading="lazy" />{/if}<span class="ta-nom">{r.jeu.nom}</span></a></h2>
          <p>{t('jeuCompte', { n: r.cartes.length, m: new Set(r.cartes.map((c) => c.rayon.login)).size })}</p>
          {#if r.cartes.length > 4}<a class="ta-lien ta-tout-lire" {...ou} aria-label="{t('toutAfficher')} : {r.jeu.nom}">{t('toutAfficher')}<Icone nom="droite" taille={16} /></a>{/if}
        </div>
        <Etagere nom={r.jeu.nom}>{#each r.cartes.slice(0, PAR_RANGEE) as c (c.video.id)}{@render carte(c, 3)}{/each}</Etagere>
      </section>
    {/each}
    {#if vide && !cherche && !fini}
      {#each [1, 2] as n (n)}<section class="ta-rayon" aria-hidden="true"><div class="ta-etagere-tete ta-fantome-tete"><span></span></div><div class="ta-piste"><Fantomes n={4} /></div></section>{/each}
    {/if}
  </div>
{/if}
{#if reste}{#key `${lot} ${page}`}<div class="ta-sonde" {@attach enVue(plus)}></div>{/key}{/if}

{#if vide && cherche && !occupe}
  <Vide titre={t('videVideos')} texte={t('videTexte')}><button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button></Vide>
{:else if vide && fini && temps.minutes && toutes.length}
  <Vide titre={t('rienTient', { duree: dureeDite(temps.minutes) })}><button type="button" class="ta-bouton" onclick={() => (temps.minutes = 0)}>{t('toutesVideos')}</button></Vide>
{:else if vide && fini && !fonds.panne && !parJeu.panne}
  <Vide titre={t('jeuxRien')} texte={t('jeuxRienTexte')}>{#if fonds.plusLoin}<button type="button" class="ta-bouton" disabled={fonds.creuse} onclick={() => void fonds.approfondir()}>{t('fondsLoin')}</button>{/if}</Vide>
{/if}
