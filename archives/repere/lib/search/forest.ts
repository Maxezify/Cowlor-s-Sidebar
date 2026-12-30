/**
 * Une forêt d'arbres de décision, à plat : chaque arbre est écrit dans l'ordre
 * « critère, seuil, branche ≤, branche > », et chaque feuille « −1, valeur ».
 */
export interface Forest {
  base: number;
  trees: number[];
}

/** Position des racines, et saut vers la seconde branche de chaque nœud. */
const layouts = new WeakMap<Forest, { roots: number[]; jumps: Int32Array }>();

function layout(forest: Forest): { roots: number[]; jumps: Int32Array } {
  const known = layouts.get(forest);
  if (known) return known;
  const { trees } = forest;
  const jumps = new Int32Array(trees.length);
  const roots: number[] = [];
  const skip = (at: number): number => {
    if (trees[at]! < 0) return at + 2;
    jumps[at] = skip(at + 2);
    return skip(jumps[at]!);
  };
  for (let at = 0; at < trees.length; at = skip(at)) roots.push(at);
  const made = { roots, jumps };
  layouts.set(forest, made);
  return made;
}

/** Probabilité donnée par la forêt pour une série de mesures. */
export function evaluate(forest: Forest, measures: ArrayLike<number>): number {
  const { trees } = forest;
  const { roots, jumps } = layout(forest);
  let sum = forest.base;
  for (const root of roots) {
    let at = root;
    while (trees[at]! >= 0) at = measures[trees[at]!]! <= trees[at + 1]! ? at + 2 : jumps[at]!;
    sum += trees[at + 1]!;
  }
  return 1 / (1 + Math.exp(-sum));
}
