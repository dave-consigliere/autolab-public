export type Domain = [number, number];

export function niceTicks([lo, hi]: Domain, count: number): number[] {
  const raw = (hi - lo) / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = ([1, 2, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  return ticksEvery([lo, hi], step);
}

export function ticksEvery([lo, hi]: Domain, step: number): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}

export function decades([lo, hi]: Domain): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(Math.log10(lo) - 1e-9); k <= Math.log10(hi) + 1e-9; k++) out.push(Math.pow(10, k));
  return out;
}

/** Étendue des valeurs avec une marge, jamais vide. */
export function extent(values: Iterable<number>, pad = 0.06, include: number[] = []): Domain {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of [values, include].flatMap((s) => [...s])) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo > hi) return [0, 1];
  if (hi - lo < 1e-9 * Math.max(1, Math.abs(hi))) {
    const d = Math.max(Math.abs(hi) * 0.1, 0.5);
    return [lo - d, hi + d];
  }
  const m = (hi - lo) * pad;
  return [lo - m, hi + m];
}

/** Un signal tenu constant entre deux instants, dessiné en escalier. */
export function staircase(t: number[], v: number[]): { x: number[]; y: number[] } {
  const out = { x: [] as number[], y: [] as number[] };
  v.forEach((value, i) => {
    const jump = i > 0 && value !== v[i - 1];
    if (jump) {
      out.x.push(t[i]);
      out.y.push(v[i - 1]);
    }
    if (i === 0 || jump || i === v.length - 1) {
      out.x.push(t[i]);
      out.y.push(value);
    }
  });
  return out;
}

/** Indice de la valeur la plus proche dans un tableau croissant. */
export function nearestIndex(xs: number[], x: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] < x) lo = m;
    else hi = m;
  }
  return Math.abs(xs[hi] - x) < Math.abs(xs[lo] - x) ? hi : lo;
}
