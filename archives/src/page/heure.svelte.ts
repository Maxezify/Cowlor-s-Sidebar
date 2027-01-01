/** Les « il y a 3 minutes » vieillissent pendant qu'on regarde. À appeler depuis un écran ; ce qu'il rend entoure chaque date.
 *  Elles seules se refont : la carte que l'on tient au clavier, ou son menu ouvert, reste là. */
export function vieillir(): (dire: () => string | undefined) => string | undefined {
  let minute = $state(0);
  $effect(() => {
    const m = setInterval(() => minute++, 60_000);
    return () => clearInterval(m);
  });
  return (dire) => { void minute; return dire(); };
}
