import { expm, zeros } from "./linalg";
import { cabs, isZero, Poly, roots, trim } from "./poly";

/** Réalisation d'état d'une fonction de transfert propre, avec une échelle de temps équilibrée. */
export interface StateSpace {
  n: number;
  /** Première ligne de la matrice compagne. */
  a: number[];
  c: number[];
  d: number;
  /** Temps interne = w0 × temps réel. */
  w0: number;
}

export function toStateSpace(num: Poly, den: Poly): StateSpace {
  const dn = trim(den);
  const nm = trim(num);
  const n = dn.length - 1;
  const mags = roots(dn).map(cabs).filter((m) => m > 0);
  const w0 = mags.length ? Math.exp(mags.reduce((s, m) => s + Math.log(m), 0) / mags.length) : 1;
  const powers = Array.from({ length: n + 1 }, (_, i) => Math.pow(w0, -i));
  const a = dn.map((v, i) => (v / dn[0]) * powers[i]);
  const b = [...new Array<number>(n + 1 - nm.length).fill(0), ...nm].map((v, i) => (v / dn[0]) * powers[i]);
  const d = b[0];
  return { n, a: a.slice(1).map((v) => -v), c: b.slice(1).map((v, i) => v - d * a[i + 1]), d, w0 };
}

/**
 * Pas exact pour une entrée linéaire sur le pas (bloqueur d'ordre 1) :
 * x(t+h) = phi·x + g0·u(t) + g1·u(t+h).
 */
export interface Stepper {
  phi: number[][];
  g0: number[];
  g1: number[];
}

export function makeStepper(ss: StateSpace, h: number): Stepper {
  const { n } = ss;
  if (n === 0) return { phi: [], g0: [], g1: [] };
  const T = h * ss.w0;
  const m = zeros(n + 2, n + 2);
  for (let j = 0; j < n; j++) m[0][j] = ss.a[j] * T;
  for (let i = 1; i < n; i++) m[i][i - 1] = T;
  m[0][n] = T;
  m[n][n + 1] = 1;
  const e = expm(m);
  const g1 = e.slice(0, n).map((row) => row[n + 1]);
  return {
    phi: e.slice(0, n).map((row) => row.slice(0, n)),
    g0: e.slice(0, n).map((row, i) => row[n] - g1[i]),
    g1,
  };
}

/** Partie de x(t+h) connue avant u(t+h). */
export function advance(st: Stepper, x: number[], u0: number): number[] {
  return st.phi.map((row, i) => row.reduce((s, v, j) => s + v * x[j], st.g0[i] * u0));
}

export const dot = (a: number[], b: number[]): number => a.reduce((s, v, i) => s + v * b[i], 0);

/** Réponse à un échelon unité appliqué à t = t0, évaluée exactement aux instants donnés (pas constant). */
export function stepResponse(num: Poly, den: Poly, times: number[], t0 = 0): number[] {
  const out = new Array<number>(times.length).fill(0);
  if (isZero(num)) return out;
  const ss = toStateSpace(num, den);
  const eps = 1e-9 * (times[times.length - 1] || 1);
  let k = times.findIndex((t) => t >= t0 - eps);
  if (k < 0) return out;
  let x = new Array<number>(ss.n).fill(0);
  const run = (h: number) => {
    const s = makeStepper(ss, h);
    return (v: number[]) => advance(s, v, 1).map((q, i) => q + s.g1[i]);
  };
  if (times[k] - t0 > eps) x = run(times[k] - t0)(x);
  const next = times.length > 1 ? run(times[1] - times[0]) : (v: number[]) => v;
  for (; k < times.length; k++) {
    out[k] = dot(ss.c, x) + ss.d;
    if (k + 1 < times.length) x = next(x);
  }
  return out;
}
