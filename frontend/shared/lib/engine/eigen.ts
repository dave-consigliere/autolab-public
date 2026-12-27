import { Matrix } from "./linalg";
import { cabs, cadd, cdiv, cmul, Complex, csub, cx, pairConjugates } from "./poly";

export interface Balanced {
  a: Matrix;
  /** x = t·x' : facteurs de changement d'unité, puissances de deux donc sans arrondi. */
  t: number[];
}

/** Change l'unité de chaque état pour rapprocher la taille des lignes et des colonnes. */
export function balance(source: Matrix): Balanced {
  const n = source.length;
  const a = source.map((row) => [...row]);
  const t = new Array<number>(n).fill(1);
  for (let pass = 0, moved = true; moved && pass < 60; pass++) {
    moved = false;
    for (let i = 0; i < n; i++) {
      let [col, row] = [0, 0];
      for (let j = 0; j < n; j++) if (j !== i) [col, row] = [col + Math.abs(a[j][i]), row + Math.abs(a[i][j])];
      if (col === 0 || row === 0) continue;
      const f = Math.pow(2, Math.round(Math.log2(row / col) / 2));
      if (f === 1 || col * f + row / f >= 0.95 * (col + row)) continue;
      moved = true;
      t[i] *= f;
      for (let j = 0; j < n; j++) a[i][j] /= f;
      for (let j = 0; j < n; j++) a[j][i] *= f;
    }
  }
  return { a, t };
}

export const norm = (a: Matrix): number => Math.sqrt(a.flat().reduce((s, v) => s + v * v, 0));

/** Valeurs propres d'une matrice réelle : forme de Hessenberg puis itérations QR décalées. */
export function eigenvalues(source: Matrix): Complex[] {
  const { a } = balance(source);
  const n = a.length;
  const size = norm(a);
  if (size === 0) return a.map(() => cx(0));
  for (let k = 1; k < n - 1; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k - 1]) > Math.abs(a[p][k - 1])) p = i;
    if (a[p][k - 1] === 0) continue;
    [a[k], a[p]] = [a[p], a[k]];
    for (const row of a) [row[k], row[p]] = [row[p], row[k]];
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k - 1] / a[k][k - 1];
      if (f === 0) continue;
      for (let j = 0; j < n; j++) a[i][j] -= f * a[k][j];
      for (const row of a) row[k] += f * row[i];
      a[i][k - 1] = 0;
    }
  }
  const h = a.map((row) => row.map((v) => cx(v)));
  const out: Complex[] = [];
  let hi = n - 1;
  for (let iter = 0; hi >= 0 && iter < 60 * n; iter++) {
    let lo = hi;
    while (lo > 0 && cabs(h[lo][lo - 1]) > Number.EPSILON * (cabs(h[lo][lo]) + cabs(h[lo - 1][lo - 1]) || size)) lo--;
    if (lo === hi) {
      out.push(h[hi][hi]);
      hi--;
      continue;
    }
    qrStep(h, lo, hi, iter % 11 === 10 ? cadd(h[hi][hi], cx(cabs(h[hi][hi - 1]), cabs(h[hi][hi - 1]))) : shift(h, hi));
  }
  for (; hi >= 0; hi--) out.push(h[hi][hi]);
  // Sous l'erreur d'arrondi, une partie réelle ou imaginaire est nulle.
  const snap = (v: number) => (Math.abs(v) < 1e-10 * size ? 0 : v);
  return pairConjugates(out).map((p) => cx(snap(p.re), snap(p.im)));
}

/** Valeur propre du dernier bloc 2×2 la plus proche du coin. */
function shift(h: Complex[][], k: number): Complex {
  const [a, b, c, d] = [h[k - 1][k - 1], h[k - 1][k], h[k][k - 1], h[k][k]];
  const half = csub(a, d);
  const m = cx(half.re / 2, half.im / 2);
  const bc = cmul(b, c);
  const root = csqrt(cadd(cmul(m, m), bc));
  const [p, q] = [cadd(m, root), csub(m, root)];
  const big = cabs(p) > cabs(q) ? p : q;
  return cabs(big) === 0 ? d : csub(d, cdiv(bc, big));
}

function csqrt(z: Complex): Complex {
  const r = cabs(z);
  const re = Math.sqrt((r + Math.abs(z.re)) / 2);
  if (re === 0) return cx(0);
  const im = Math.abs(z.im) / (2 * re);
  const s = z.im < 0 ? -1 : 1;
  return z.re >= 0 ? cx(re, s * im) : cx(im, s * re);
}

function qrStep(h: Complex[][], lo: number, hi: number, mu: Complex) {
  const turns: [number, Complex][] = [];
  for (let i = lo; i <= hi; i++) h[i][i] = csub(h[i][i], mu);
  for (let k = lo; k < hi; k++) {
    // Rotation qui annule l'élément sous la diagonale.
    const [f, g] = [h[k][k], h[k + 1][k]];
    const r = Math.hypot(cabs(f), cabs(g));
    const c = r === 0 ? 1 : cabs(f) / r;
    const unit = cabs(f) === 0 ? cx(1) : cx(f.re / cabs(f), f.im / cabs(f));
    const s = r === 0 ? cx(0) : cdiv(cmul(unit, cx(g.re, -g.im)), cx(r));
    turns.push([c, s]);
    for (let j = k; j <= hi; j++) {
      const [x, y] = [h[k][j], h[k + 1][j]];
      h[k][j] = cadd(cx(c * x.re, c * x.im), cmul(s, y));
      h[k + 1][j] = csub(cx(c * y.re, c * y.im), cmul(cx(s.re, -s.im), x));
    }
  }
  turns.forEach(([c, s], t) => {
    const k = lo + t;
    for (let i = lo; i <= Math.min(k + 1, hi); i++) {
      const [x, y] = [h[i][k], h[i][k + 1]];
      h[i][k] = cadd(cx(c * x.re, c * x.im), cmul(cx(s.re, -s.im), y));
      h[i][k + 1] = csub(cx(c * y.re, c * y.im), cmul(s, x));
    }
  });
  for (let i = lo; i <= hi; i++) h[i][i] = cadd(h[i][i], mu);
}
