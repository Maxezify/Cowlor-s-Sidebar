<!-- L'onglet « Découvrir » : ce jour-là les années passées, et les vidéos où deux de vos chaînes jouent ensemble. -->
<script lang="ts">
  import { t } from '../langues/i18n.svelte';
  import { untrack } from 'svelte';
  import { normalize } from '@/lib/text/normalize';
  import { alerte } from '../page/alerte.svelte';
  import { manques } from '../page/manques.svelte';
  import { fouillerPlusieurs } from '../page/colonne.svelte';
  import { ANS, ceJour, duos, type Duo } from '../page/decouvrir.svelte';
  import { quandVideo } from '../page/donnees';
  import { fonds, type Tiree } from '../page/fonds.svelte';
  import { enVue } from '../page/gestes';
  import { vieillir } from '../page/heure.svelte';
  import { releve } from '../page/releve.svelte';
  import { temps } from '../page/temps.svelte';
  import { dateDite, enumerer, ilYAAns, jourDit } from '../page/textes';
  import { streamers, suit, suivies } from '../page/twitch';
  import CarteVideo from './CarteVideo.svelte';
  import Etagere from './Etagere.svelte';
  import Fantomes from './Fantomes.svelte';
  import LigneFonds from './LigneFonds.svelte';
  import Vide from './Vide.svelte';
  import VosManques from './VosManques.svelte';
  import VosMots from './VosMots.svelte';

  let { filtre = $bindable() }: { filtre: string } = $props();
  const CHAINES = 16, PAGE = 12, PAIRES = 8;
  const aLHeure = vieillir();
  $effect(() => { void fonds.tour; untrack(() => { void fonds.voir(CHAINES); ceJour.voir(2); }); });
  $effect(() => { const m = setInterval(() => { releve.veiller(); if (!fonds.occupe && fonds.rayons.length < CHAINES) void fonds.voir(CHAINES); }, 2000); return () => clearInterval(m); });
  $effect(() => { void [fonds.rayons, fonds.occupe]; untrack(() => ceJour.avancer()); });

  const cherche = $derived(normalize(filtre).trim());
  const garde = (c: Tiree) => temps.tient(c.video) && (!cherche || [c.video.titre, c.rayon.streamer.nom, c.rayon.login].some((x) => normalize(x).includes(cherche)));
  const annees = $derived(ceJour.annees.map((a) => ({ ...a, souvenirs: a.souvenirs.filter((s) => garde(s)) })));
  const alertes = $derived(alerte.liste.filter((a) => suit(a.login) && temps.tient(a) && (!cherche || [a.mot, a.dit, a.titre, a.nom, a.login].some((x) => normalize(x).includes(cherche)))));
  const lives = $derived(manques.siens.filter((m) => temps.tient(m) && (!cherche || [m.titre, m.direct ?? '', m.nom, m.login].some((x) => normalize(x).includes(cherche)))));
  const cherchent = $derived(ceJour.annees.some((a) => a.cherche));

  /* LES DUOS. Une chaîne que la page n'a pas lue a quand même un nom : Twitch le donne. */
  let noms = $state.raw(new Map<string, string>());
  const nom = (login: string) => fonds.rayons.find((r) => r.login === login)?.streamer.nom ?? noms.get(login) ?? login;
  const tous = $derived(duos(fonds.rayons, suivies().map((login) => ({ login, nom: nom(login) }))));
  $effect(() => {
    const manque = [...new Set(tous.flatMap((d) => d.avec))].filter((l) => !fonds.rayons.some((r) => r.login === l) && !untrack(() => noms).has(l));
    if (manque.length) void streamers(manque).then((m) => { noms = new Map([...noms, ...manque.map((l) => [l, m.get(l)?.nom ?? l] as const)]); }, () => {});
  });
  const cle = (a: string, b: string) => [a, b].sort().join(' ');
  const clesDe = (d: Duo) => d.avec.map((b) => cle(d.rayon.login, b));
  /** Les duos qui reviennent, le plus fréquent d'abord. */
  const paires = $derived.by(() => {
    const n = new Map<string, number>();
    for (const k of tous.flatMap(clesDe)) n.set(k, (n.get(k) ?? 0) + 1);
    return [...n].filter(([, x]) => x > 1).sort((a, b) => b[1] - a[1]).slice(0, PAIRES);
  });
  let paire = $state(''), page = $state(PAGE);
  const montres = $derived(tous.filter((d) => (!paire || clesDe(d).includes(paire)) && garde(d)));
  const plus = () => { if (montres.length > page) page += PAGE; else if (!fonds.occupe) void fonds.voir(fonds.voulues + CHAINES); };

  const vide = $derived(!alertes.length && !lives.length && !montres.length && !annees.some((a) => a.souvenirs.length));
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

<!-- Un mot qui a sonné d'abord ; sans lui, l'explication passe après ce qui est à regarder. -->
{#if alertes.length}<VosMots {alertes} cherche={!!cherche} quand={aLHeure} />{/if}
<VosManques {lives} />
{#if !alertes.length}<VosMots {alertes} cherche={!!cherche} quand={aLHeure} />{/if}
<LigneFonds occupe={cherchent} reprendre={() => ceJour.reprendre()} />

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
  {#if !cherche && !cherchent && !fonds.occupe && fonds.rayons.length}
    {#if !ceJour.annees.some((a) => a.souvenirs.length)}<p class="ta-note">{t('jourRien')}</p>{/if}
    {#if ceJour.annees.length < ANS}<button type="button" class="ta-lien ta-plus-loin" onclick={() => ceJour.voir(ceJour.annees.length + 2)}>{t('jourPlus')}</button>{/if}
  {/if}
</section>

<section class="ta-decouverte">
  <div class="ta-etagere-tete"><h2>{t('duos')}</h2><p>{t('duosTexte')}</p></div>
  {#if paires.length && !cherche}
    <div class="ta-paires" role="group" aria-label={t('duos')}>
      <button type="button" aria-pressed={!paire} onclick={() => (paire = '')}>{t('duosTous')}</button>
      {#each paires as [k, n] (k)}<button type="button" aria-pressed={paire === k} onclick={() => (paire = paire === k ? '' : k)}>{k.split(' ').map(nom).join(' + ')} <small>{n}</small></button>{/each}
    </div>
  {/if}
  <div class="ta-grille">
    {#each montres.slice(0, page) as d (d.video.id)}
      <CarteVideo streamer={d.rayon.streamer} chaine={d.rayon.chaine} video={d.video} liste={d.liste} avec={enumerer(d.avec.map(nom))} bas={aLHeure(() => quandVideo(d.video))} />
    {/each}
    {#if fonds.occupe && !cherche}<Fantomes n={3} />{/if}
  </div>
  {#if !montres.length && !fonds.occupe && !cherche && fonds.rayons.length}<p class="ta-note">{t('duosRien')}</p>{/if}
  {#if montres.length > page || (!fonds.fini && !cherche)}{#key `${page} ${fonds.voulues} ${fonds.occupe}`}<div class="ta-sonde" {@attach enVue(plus)}></div>{/key}{/if}
</section>

{#if vide && cherche && !cherchent && !fonds.occupe}
  <Vide titre={t('videVideos')} texte={t('videTexte')}><button type="button" class="ta-bouton ta-bouton--fort" onclick={prononce}>{t('chercherMot')}</button></Vide>
{/if}
