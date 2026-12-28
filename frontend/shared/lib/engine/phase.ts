import { eigenvalues } from "./eigen";
import { compile, derive, Expr } from "./expression";
import { Matrix } from "./linalg";
import type { Complex } from "./poly";

export type Pair = [number, number];
export type Window = { x: Pair; y: Pair };

/** Système autonome du second ordre, la commande étant fixée. */
export interface PlanarSystem {
  field: (x: Pair) => Pair;
  a: (x: Pair) => Matrix;
  b: (x: Pair) => Pair;
}

export function planar(f: [Expr, Expr], params: Record<string, number>, u: number): PlanarSystem {
  const [f1, f2] = f.map((e) => compile(e, params));
  const slopes = f.map((e) => ["x1", "x2", "u"].map((x) => compile(derive(e, x), params)));
  return {
    field: ([x, y]) => [f1(x, y, u), f2(x, y, u)],
    a: ([x, y]) => slopes.map((row) => [row[0](x, y, u), row[1](x, y, u)]),
    b: ([x, y]) => [slopes[0][2](x, y, u), slopes[1][2](x, y, u)],
  };
}

// ---------------------------------------------------------------- Trajectoires

export interface Orbit {
  t: number[];
  x: number[];
  y: number[];
  /** `escape` : sortie très loin du cadre. `undefined` : les équations n'ont plus de valeur, comme √ d'un nombre négatif. */
  end: "time" | "escape" | "undefined";
}

const span = (w: Window): Pair => [w.x[1] - w.x[0], w.y[1] - w.y[0]];
/** Au-delà de ce nombre de fois la taille du cadre, la trajectoire est considérée comme partie à l'infini. */
const FAR = 40;
const finite = (v: Pair) => Number.isFinite(v[0]) && Number.isFinite(v[1]);

/** Dormand-Prince 5(4) à pas adaptatif. `each` reçoit chaque pas ; rendre vrai arrête le calcul. */
function integrate(field: PlanarSystem["field"], start: Pair, duration: number, w: Window, each: (t0: number, x0: Pair, d0: Pair, t1: number, x1: Pair, d1: Pair) => boolean | void, first?: number): { end: Orbit["end"]; x: Pair; t: number; h: number } {
  const size = span(w);
  const mid: Pair = [(w.x[0] + w.x[1]) / 2, (w.y[0] + w.y[1]) / 2];
  let [t, x, d] = [0, start, field(start)];
  let h = first ?? duration / 500;
  const least = duration * 1e-10;
  if (!finite(d)) return { end: "undefined", x, t, h };
  const at = (c: number[], k: Pair[], step: number): Pair => {
    let [a, b] = x;
    for (let i = 0; i < c.length; i++) [a, b] = [a + step * c[i] * k[i][0], b + step * c[i] * k[i][1]];
    return [a, b];
  };
  for (let n = 0; n < 200000 && t < duration * (1 - 1e-12); n++) {
    const step = Math.min(h, duration - t);
    const k: Pair[] = [d];
    for (const row of STAGES) k.push(field(at(row, k, step)));
    const next = at(STAGES[5], k, step);
    const error = Math.max(...[0, 1].map((i) => Math.abs(step * ERROR.reduce((s, c, j) => s + c * k[j][i], 0)) / (1e-9 * size[i] + 1e-8 * Math.abs(next[i] - mid[i]))));
    if (!(error <= 1)) {
      h = step * (Number.isFinite(error) ? Math.max(0.2, 0.9 * Math.pow(error, -0.2)) : 0.1);
      if (h < least) return { end: "undefined", x, t, h };
      continue;
    }
    const stop = each(t, x, d, t + step, next, k[6]);
    [t, x, d] = [t + step, next, k[6]];
    // Un point toutes les 200 fractions de la durée au moins : le tracé reste lisse.
    h = Math.min(duration / 200, step * Math.min(5, error === 0 ? 5 : 0.9 * Math.pow(error, -0.2)));
    if (stop) break;
    if (Math.abs(x[0] - mid[0]) > FAR * size[0] || Math.abs(x[1] - mid[1]) > FAR * size[1]) return { end: "escape", x, t, h };
  }
  return { end: "time", x, t, h };
}

const STAGES = [
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const ERROR = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

/** Interpolation d'Hermite à la fraction `s` d'un pas. */
const between = (s: number, h: number, a: number, da: number, b: number, db: number): number =>
  (1 + 2 * s) * (1 - s) * (1 - s) * a + s * (1 - s) * (1 - s) * h * da + s * s * (3 - 2 * s) * b + s * s * (s - 1) * h * db;

/** Trajectoire à dessiner, avec des points intermédiaires dans chaque pas. */
export function orbit(field: PlanarSystem["field"], start: Pair, duration: number, w: Window, keep?: (x: Pair) => boolean): Orbit {
  const out = { t: [0], x: [start[0]], y: [start[1]] };
  const { end } = integrate(field, start, duration, w, (t0, a, da, t1, b, db) => {
    for (const s of [1 / 3, 2 / 3, 1]) {
      const h = t1 - t0;
      out.t.push(t0 + s * h);
      out.x.push(s === 1 ? b[0] : between(s, h, a[0], da[0], b[0], db[0]));
      out.y.push(s === 1 ? b[1] : between(s, h, a[1], da[1], b[1], db[1]));
    }
    return keep && !keep(b);
  });
  return { ...out, end };
}

// ---------------------------------------------------------------- Équilibres

export type EquilibriumKind = "node" | "focus" | "saddle" | "center" | "degenerate";

export interface Equilibrium {
  at: Pair;
  a: Matrix;
  b: Pair;
  poles: Complex[];
  kind: EquilibriumKind;
  /** null : le modèle linéarisé ne permet pas de conclure. */
  stable: boolean | null;
}

export function classify(a: Matrix): Pick<Equilibrium, "poles" | "kind" | "stable"> {
  const poles = eigenvalues(a);
  const size = Math.max(...a.flat().map(Math.abs));
  const re = poles.map((p) => (Math.abs(p.re) < 1e-7 * size ? 0 : p.re));
  const stable = re.some((v) => v > 0) ? false : re.every((v) => v < 0) && size > 0 ? true : null;
  const kind = Math.abs(poles[0].im) > 1e-7 * size ? (re[0] === 0 ? "center" : "focus") : size === 0 || re.some((v) => v === 0) ? "degenerate" : re[0] * re[1] < 0 ? "saddle" : "node";
  return { poles, kind, stable };
}

/** Points d'équilibre du cadre, triés de gauche à droite. `continuum` : ils forment une ligne, un seul est rendu. */
export function equilibria(s: PlanarSystem, w: Window): { points: Equilibrium[]; continuum: boolean } {
  const size = span(w);
  const N = 25;
  const seeds: Pair[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) seeds.push([w.x[0] + (size[0] * i) / (N - 1), w.y[0] + (size[1] * j) / (N - 1)]);
  const typical = magnitudes(s, seeds);
  const found: Pair[] = [];
  for (const seed of seeds) {
    const p = newton(s, seed, size, typical);
    if (!p || p[0] < w.x[0] - 1e-9 * size[0] || p[0] > w.x[1] + 1e-9 * size[0] || p[1] < w.y[0] - 1e-9 * size[1] || p[1] > w.y[1] + 1e-9 * size[1]) continue;
    if (!found.some((q) => Math.hypot((q[0] - p[0]) / size[0], (q[1] - p[1]) / size[1]) < 1e-4)) found.push(p);
  }
  const points = found.map((p) => describe(s, p, size)).filter((e) => e.a.flat().every(Number.isFinite)).sort((p, q) => p.at[0] - q.at[0] || p.at[1] - q.at[1]);
  const flat = points.filter((p) => p.kind === "degenerate");
  if (flat.length < 4) return { points, continuum: false };
  const [cx, cy] = [(w.x[0] + w.x[1]) / 2, (w.y[0] + w.y[1]) / 2];
  const far = (p: Equilibrium) => Math.hypot((p.at[0] - cx) / size[0], (p.at[1] - cy) / size[1]);
  return { points: points.filter((p) => p.kind !== "degenerate").concat([...flat].sort((p, q) => far(p) - far(q))[0]), continuum: true };
}

/** Ordre de grandeur de chaque équation, pour juger de ce qui est nul. */
const magnitudes = (s: PlanarSystem, seeds: Pair[]): number[] => [0, 1].map((i) => {
  const values = seeds.map((p) => Math.abs(s.field(p)[i])).filter(Number.isFinite).sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] || 1;
});

function describe(s: PlanarSystem, p: Pair, size: Pair): Equilibrium {
  // Un zéro calculé à l'arrondi près s'écrit zéro.
  const at = p.map((v, i) => (Math.abs(v) < 1e-10 * size[i] ? 0 : v)) as Pair;
  const a = s.a(at);
  return { at, a, b: s.b(at), ...classify(a) };
}

/** Équilibre tout proche d'un point, même hors du cadre. */
function around(s: PlanarSystem, x: Pair, size: Pair): Equilibrium | null {
  const seeds = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j): Pair => [x[0] + (i * size[0]) / 4, x[1] + (j * size[1]) / 4]));
  const p = newton(s, x, size, magnitudes(s, seeds));
  return p && Math.hypot((p[0] - x[0]) / size[0], (p[1] - x[1]) / size[1]) < 0.25 ? describe(s, p, size) : null;
}

function newton(s: PlanarSystem, seed: Pair, size: Pair, typical: number[]): Pair | null {
  let x = seed;
  let f = s.field(x);
  if (!finite(f)) return null;
  const cost = (v: Pair) => Math.hypot(v[0] / typical[0], v[1] / typical[1]);
  for (let i = 0; i < 60; i++) {
    if (cost(f) === 0) return x;
    // Unités ramenées à celles du cadre, puis moindres carrés amortis : une matrice singulière ne bloque pas.
    const j = s.a(x).map((row, r) => row.map((v, c) => (v * size[c]) / typical[r]));
    const r = [f[0] / typical[0], f[1] / typical[1]];
    if (!j.flat().every(Number.isFinite)) return null;
    const damp = 1e-18 * (j.flat().reduce((sum, v) => sum + v * v, 0) + 1e-300);
    const [p, q, m] = [j[0][0] ** 2 + j[1][0] ** 2 + damp, j[0][0] * j[0][1] + j[1][0] * j[1][1], j[0][1] ** 2 + j[1][1] ** 2 + damp];
    const [g, k] = [j[0][0] * r[0] + j[1][0] * r[1], j[0][1] * r[0] + j[1][1] * r[1]];
    const det = p * m - q * q;
    if (det === 0) return null;
    let step: Pair = [-(m * g - q * k) / det, -(p * k - q * g) / det];
    const length = Math.hypot(...step);
    if (length > 0.25) step = [(step[0] * 0.25) / length, (step[1] * 0.25) / length];
    let next: Pair = x;
    let value: Pair = f;
    let better = false;
    for (let c = 1; c > 1e-4 && !better; c /= 2) {
      next = [x[0] + c * step[0] * size[0], x[1] + c * step[1] * size[1]];
      value = s.field(next);
      better = finite(value) && cost(value) < cost(f);
    }
    if (!better) return cost(f) < 1e-9 && length < 1e-5 ? x : null;
    [x, f] = [next, value];
    if (length < 1e-12) break;
  }
  return cost(f) < 1e-9 ? x : null;
}

/**
 * Trajectoires qui aboutissent exactement à un col, remontées dans le temps.
 * Elles séparent les départs qui n'ont pas le même destin.
 */
export function separatrices(s: PlanarSystem, points: Equilibrium[], w: Window, duration: number): Orbit[] {
  const size = span(w);
  const inside = ([x, y]: Pair) => x > w.x[0] - size[0] / 2 && x < w.x[1] + size[0] / 2 && y > w.y[0] - size[1] / 2 && y < w.y[1] + size[1] / 2;
  return points.filter((p) => p.kind === "saddle").slice(0, 8).flatMap((p) => {
    const pole = Math.min(...p.poles.map((q) => q.re));
    const [[a, b], [c, d]] = p.a;
    // Vecteur propre pris sur la ligne la mieux conditionnée.
    const v: Pair = Math.hypot(b, pole - a) >= Math.hypot(pole - d, c) ? [b, pole - a] : [pole - d, c];
    const length = Math.hypot(v[0] / size[0], v[1] / size[1]);
    return [1, -1].map((side) => orbit(([x, y]) => {
      const f = s.field([x, y]);
      return [-f[0], -f[1]];
    }, [p.at[0] + (side * 1e-4 * v[0]) / length, p.at[1] + (side * 1e-4 * v[1]) / length], duration, w, inside));
  });
}

// ---------------------------------------------------------------- Destin d'une trajectoire

export type Fate =
  | { kind: "rests"; at: Equilibrium }
  | { kind: "settles"; at: Equilibrium }
  /** `limit` : les départs voisins rejoignent la même orbite. */
  | { kind: "cycle"; limit: boolean; period: number; low: Pair; high: Pair }
  | { kind: "escapes"; undefined: boolean; t: number }
  | { kind: "unsettled" };

/** Ce que devient une trajectoire bien après la durée affichée. */
export function fate(s: PlanarSystem, start: Pair, inView: Equilibrium[], w: Window, duration: number): Fate {
  const points = [...inView];
  const size = span(w);
  const gap = (p: Pair, q: Pair) => Math.hypot((p[0] - q[0]) / size[0], (p[1] - q[1]) / size[1]);
  const still = points.find((p) => gap(p.at, start) < 1e-9);
  if (still) return { kind: "rests", at: still };
  const LONG = 40;
  let settled: Equilibrium | null = null;
  // Un premier trajet passe le régime transitoire et donne la hauteur où compter les tours.
  let [low, high] = [Infinity, -Infinity];
  const near = (x: Pair) => points.find((p) => p.stable !== false && gap(p.at, x) < 2e-4) ?? null;
  const first = integrate(s.field, start, 2 * duration, w, (t, _, __, ___, x) => {
    if (t > duration) [low, high] = [Math.min(low, x[0]), Math.max(high, x[0])];
    return Boolean((settled = near(x)));
  });
  if (settled) return { kind: "settles", at: settled };
  if (first.end !== "time") return { kind: "escapes", undefined: first.end === "undefined", t: first.t };
  const level = (low + high) / 2;
  // La trajectoire a pu quitter le cadre pour un équilibre qu'il ne montre pas.
  const beyond = around(s, first.x, size);
  if (beyond && !points.some((p) => gap(p.at, beyond.at) < 1e-4)) points.push(beyond);

  /** Passages successifs par `level` en montant : instant et seconde coordonnée, jusqu'à ce qu'ils se répètent. */
  const turns = (from: Pair) => {
    const hits: { t: number; y: number }[] = [];
    let box = { low: [Infinity, Infinity] as Pair, high: [-Infinity, -Infinity] as Pair };
    let previous = box;
    let found: { times: number; period: number; y: number; low: Pair; high: Pair } | null = null;
    const run = integrate(s.field, from, LONG * duration, w, (t0, a, da, t1, b, db) => {
      if ((settled = near(b))) return true;
      const h = t1 - t0;
      for (const m of [0.25, 0.5, 0.75, 1]) {
        const p = [0, 1].map((i) => between(m, h, a[i], da[i], b[i], db[i]));
        box.low = [Math.min(box.low[0], p[0]), Math.min(box.low[1], p[1])];
        box.high = [Math.max(box.high[0], p[0]), Math.max(box.high[1], p[1])];
      }
      if (!(a[0] < level && b[0] >= level)) return false;
      let [lo, hi] = [0, 1];
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (between(m, h, a[0], da[0], b[0], db[0]) < level) lo = m;
        else hi = m;
      }
      hits.push({ t: t0 + lo * h, y: between(lo, h, a[1], da[1], b[1], db[1]) });
      const n = hits.length - 1;
      const height = box.high[1] - box.low[1];
      for (const times of [1, 2, 3]) {
        if (n < 2 * times) break;
        // Deux répétitions de suite : une spirale lente n'est pas prise pour une orbite fermée.
        const same = (i: number) => Math.abs(hits[i].y - hits[i - times].y) < 1e-6 * height;
        if (!same(n) || !same(n - times)) continue;
        const from = times === 1 ? previous : box;
        found = { times, period: hits[n].t - hits[n - times].t, y: hits[n].y, low: from.low, high: from.high };
        return true;
      }
      previous = box;
      box = { low: [Infinity, Infinity], high: [-Infinity, -Infinity] };
      return false;
    }, first.h);
    return { run, found: found as { times: number; period: number; y: number; low: Pair; high: Pair } | null };
  };
  const main = turns(first.x);
  if (settled) return { kind: "settles", at: settled };
  if (main.run.end !== "time") return { kind: "escapes", undefined: main.run.end === "undefined", t: 2 * duration + main.run.t };
  if (!main.found) return { kind: "unsettled" };
  const { found } = main;
  const height = found.high[1] - found.low[1];
  if (height < 1e-3 * size[1] && found.high[0] - found.low[0] < 1e-3 * size[0]) return { kind: "unsettled" };
  // Un départ décalé qui revient au même endroit : cycle limite. Sinon, chaque départ a sa propre orbite.
  const shifted = turns([level, found.y + 0.02 * height]).found;
  settled = null;
  return { kind: "cycle", limit: shifted !== null && Math.abs(shifted.y - found.y) < 1e-3 * height, period: found.period, low: found.low, high: found.high };
}

/** Flèches du champ, toutes de même longueur, en une seule ligne brisée. `ratio` : largeur sur hauteur du dessin. */
export function arrows(field: PlanarSystem["field"], w: Window, ratio: number, count = 22): { x: number[]; y: number[] } {
  const size = span(w);
  const cell = 1 / count;
  const rows = Math.max(4, Math.round(count / ratio));
  const out = { x: [] as number[], y: [] as number[] };
  const push = (x: number, y: number) => {
    out.x.push(w.x[0] + x * size[0]);
    out.y.push(w.y[0] + y * ratio * size[1]);
  };
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < rows; j++) {
      const [x, y] = [(i + 0.5) * cell, (j + 0.5) / rows / ratio];
      const f = field([w.x[0] + x * size[0], w.y[0] + y * ratio * size[1]]);
      // Direction telle qu'elle se voit à l'écran.
      const [dx, dy] = [f[0] / size[0], f[1] / size[1] / ratio];
      const length = Math.hypot(dx, dy);
      if (!Number.isFinite(length) || length === 0) continue;
      const [cx, cy] = [(dx / length) * cell, (dy / length) * cell];
      const tip = [x + 0.28 * cx, y + 0.28 * cy];
      push(x - 0.28 * cx, y - 0.28 * cy);
      push(tip[0], tip[1]);
      push(NaN, NaN);
      push(tip[0] - 0.2 * cx - 0.12 * cy, tip[1] - 0.2 * cy + 0.12 * cx);
      push(tip[0], tip[1]);
      push(tip[0] - 0.2 * cx + 0.12 * cy, tip[1] - 0.2 * cy - 0.12 * cx);
      push(NaN, NaN);
    }
  }
  return out;
}
