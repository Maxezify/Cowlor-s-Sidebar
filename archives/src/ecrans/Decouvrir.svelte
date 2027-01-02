<!-- L'onglet « Découvrir » : ce jour-là les années passées, et les vidéos où deux de vos chaînes jouent ensemble. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { normalize } from '@/lib/text/normalize';
  import { manques } from '../page/manques.svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { ANS, ceJour, duos, type Duo } from '../page/decouvrir.svelte';
  import { quandVideo } from '../page/donnees';
  import { fonds, type Tiree } from '../page/fonds.svelte';
  import { enVue } from '../page/gestes';
  import { vieillir } from '../page/heure.svelte';
  import { releve } from '../page/releve.svelte';
  import { temps } from '../page/temps.svelte';
  import { compare, dateDite, enumerer, ilYAAns, jourDit } from '../page/textes';
  import { streamers, suivies } from '../page/twitch';
  import CarteVideo from './CarteVideo.svelte';
  import Etagere from './Etagere.svelte';
  import Fantomes from './Fantomes.svelte';
  import LigneFonds from './LigneFonds.svelte';
  import Vide from './Vide.svelte';
  import VosManques from './VosManques.svelte';

  let { filtre = $bindable() }: { filtre: string } = $props();
  const PAGE = 12;
  const aLHeure = vieillir();
  $effect(() => { void fonds.tour; untrack(() => { void fonds.voir(); ceJour.voir(2); }); });
  $effect(() => { const m = setInterval(() => { releve.veiller(); if (!fonds.occupe) void fonds.voir(); }, 2000); return () => clearInterval(m); });
  $effect(() => { void [fonds.rayons, fonds.occupe]; untrack(() => ceJour.avancer()); });

  const cherche = $derived(normalize(filtre).trim());
  const garde = (c: Tiree) => temps.tient(c.video) && (!cherche || [c.video.titre, c.rayon.streamer.nom, c.rayon.login].some((x) => normalize(x).includes(cherche)));
  const annees = $derived(ceJour.annees.map((a) => ({ ...a, souvenirs: a.souvenirs.filter((s) => garde(s)) })));
  const lives = $derived(manques.siens.filter((m) => temps.tient(m) && (!cherche || [m.titre, m.direct ?? '', m.nom, m.login].some((x) => normalize(x).includes(cherche)))));
  const cherchent = $derived(ceJour.annees.some((a) => a.cherche));

  /* LES DUOS. Une chaîne que la page n'a pas lue a quand même un nom : Twitch le donne. */
  let noms = $state.raw(new Map<string, string>());
  const lus = $derived(new Map(fonds.rayons.map((r) => [r.login, r.streamer.nom])));
  const nom = (login: string) => lus.get(login) ?? noms.get(login) ?? login;
  const tous = $derived(duos(fonds.rayons, suivies().map((login) => ({ login, nom: nom(login) }))));
  $effect(() => {
    const manque = [...new Set(tous.flatMap((d) => d.avec))].filter((l) => !lus.has(l) && !untrack(() => noms).has(l));
    if (manque.length) void streamers(manque).then((m) => { noms = new Map([...noms, ...manque.map((l) => [l, m.get(l)?.nom ?? l] as const)]); }, () => {});
  });
  const cle = (a: string, b: string) => [a, b].sort().join(' ');
  const clesDe = (d: Duo) => d.avec.map((b) => cle(d.rayon.login, b));
  const dit = (k: string) => k.split(' ').map(nom).join(' + ');
  let paire = $state(''), page = $state(PAGE);
  /** Tous les duos, le plus fréquent d'abord ; un nom tapé ne garde que les siens. */
  const paires = $derived.by(() => {
    const n = new Map<string, number>();
    for (const k of tous.filter((d) => temps.tient(d.video)).flatMap(clesDe)) n.set(k, (n.get(k) ?? 0) + 1);
    return [...n].map(([k, x]) => ({ k, n: x, nom: dit(k) })).filter((x) => x.k === paire || !cherche || normalize(x.nom).includes(cherche)).sort((a, b) => b.n - a.n || compare(a.nom, b.nom));
  });
  const montres = $derived(tous.filter((d) => (!paire || clesDe(d).includes(paire)) && garde(d)));
  const plus = () => { if (montres.length > page) page += PAGE; else ceJour.elargir(); };

  const vide = $derived(!lives.length && !montres.length && !annees.some((a) => a.souvenirs.length));
  /** Entrée : le mot est cherché dans ce qui est dit, sur ce que l'onglet affiche. */
  export function prononce(): void {
    const mot = filtre.trim();
    if (!mot) return;
    const l = [...(vide ? ceJour.annees : annees).flatMap((a) => a.souvenirs), ...(vide ? tous : montres)];
    const videos = [...new Map(l.map((c) => [c.video.id, { login: c.rayon.login, video: c.video }])).values()];
    fouillerPlusieurs({ titre: t('decouvrir'), videos: () => videos }, mot);
    if (vide) filtre = '';
  }
</script>

<VosManques {lives} />
<LigneFonds reprendre={() => ceJour.reprendre()} />

<section class="ta-decouverte ta-ce-jour">
  <div class="ta-etagere-tete"><h2>{t('ceJour')}</h2><p>{t('ceJourTexte', { jour: jourDit(Date.now()) })}</p></div>
  {#each annees as a (a.n)}
    {#if a.souvenirs.length || (a.cherche && !cherche)}
      <div class="ta-annee" aria-busy={a.cherche}>
        <h3>{ilYAAns(a.n)}</h3>
        {#if a.souvenirs.length}<Etagere nom="{t('ceJour')}, {ilYAAns(a.n)}">{#each a.souvenirs as s (s.video.id)}
          <CarteVideo streamer={s.rayon.streamer} chaine={s.rayon.chaine} video={s.video} liste={s.liste} bas={dateDite(s.jour)} niveau={4} />
        {/each}</Etagere>{:else}<div class="ta-piste"><Fantomes n={4} /></div>{/if}
      </div>
    {/if}
  {/each}
  {#if !cherche && !cherchent && fonds.rayons.length}
    {#if !ceJour.annees.some((a) => a.souvenirs.length)}<p class="ta-note">{t('jourRien')}</p>{/if}
    {#if ceJour.annees.length < ANS}<button type="button" class="ta-lien ta-plus-loin" onclick={() => ceJour.voir(ceJour.annees.length + 2)}>{t('jourPlus')}</button>{/if}
  {/if}
</section>

<section class="ta-decouverte">
  <div class="ta-etagere-tete"><h2>{t('duos')}</h2><p>{#if paires.length}{t('duosN', { n: paires.length })} ·{' '}{/if}{t('duosTexte')}</p></div>
  {#if paires.length}
    <div class="ta-paires" role="group" aria-label={t('duos')}>
      <button type="button" aria-pressed={!paire} onclick={() => { paire = ''; page = PAGE; }}>{t('duosTous')}</button>
      {#each paires as x (x.k)}<button type="button" aria-pressed={paire === x.k} onclick={() => { paire = paire === x.k ? '' : x.k; page = PAGE; }}>{x.nom} <small>{x.n}</small></button>{/each}
    </div>
  {/if}
  <div class="ta-grille" aria-busy={fonds.occupe}>
    {#each montres.slice(0, page) as d (d.video.id)}
      <CarteVideo streamer={d.rayon.streamer} chaine={d.rayon.chaine} video={d.video} liste={d.liste} avec={enumerer(d.avec.map(nom))} bas={aLHeure(() => quandVideo(d.video))} />
    {/each}
    {#if fonds.occupe && !montres.length && !cherche}<Fantomes n={3} />{/if}
  </div>
  {#if !montres.length && !fonds.occupe && !cherche && fonds.rayons.length}<p class="ta-note">{t('duosRien')}</p>{/if}
  {#if !cherche || montres.length > page}{#key `${page} ${fonds.rayons.length} ${cherchent}`}<div class="ta-sonde" {@attach enVue(plus)}></div>{/key}{/if}
</section>

{#if vide && cherche && !cherchent && !fonds.occupe}
  <Vide titre={t('videVideos')} texte={t('videTexte')}><button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button></Vide>
{/if}
