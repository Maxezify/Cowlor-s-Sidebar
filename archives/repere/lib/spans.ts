/** Réunit les positions distantes d'au plus `gap` : des repères collés se liraient comme un code-barres. */
export function spans(positions: number[], gap: number): [from: number, to: number][] {
  const out: [number, number][] = [];
  for (const x of [...positions].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && x - last[1] <= gap) last[1] = x;
    else out.push([x, x]);
  }
  return out;
}
