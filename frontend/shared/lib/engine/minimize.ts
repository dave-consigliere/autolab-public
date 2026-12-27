/** Minimum local d'une fonction par la méthode de Nelder et Mead, sans dérivée. */
export function minimize(f: (x: number[]) => number, start: number[], step: number[], iterations: number): { x: number[]; value: number } {
  const n = start.length;
  const at = (x: number[]) => {
    const v = f(x);
    return { x, value: Number.isNaN(v) ? Infinity : v };
  };
  const simplex = [at(start), ...start.map((_, i) => at(start.map((v, j) => (i === j ? v + step[i] : v))))];
  const order = () => simplex.sort((a, b) => a.value - b.value);
  order();
  for (let k = 0; k < iterations; k++) {
    const worst = simplex[n];
    const spread = Math.max(...simplex[0].x.map((v, i) => Math.abs(worst.x[i] - v) / Math.abs(step[i])));
    if (spread < 1e-7) break;
    const center = start.map((_, i) => simplex.slice(0, n).reduce((s, p) => s + p.x[i], 0) / n);
    const along = (c: number) => at(center.map((v, i) => v + c * (worst.x[i] - v)));
    const reflected = along(-1);
    if (reflected.value < simplex[0].value) {
      const expanded = along(-2);
      simplex[n] = expanded.value < reflected.value ? expanded : reflected;
    } else if (reflected.value < simplex[n - 1].value) simplex[n] = reflected;
    else {
      const contracted = along(reflected.value < worst.value ? -0.5 : 0.5);
      if (contracted.value < Math.min(reflected.value, worst.value)) simplex[n] = contracted;
      else for (let i = 1; i <= n; i++) simplex[i] = at(simplex[i].x.map((v, j) => (v + simplex[0].x[j]) / 2));
    }
    order();
  }
  return simplex[0];
}
