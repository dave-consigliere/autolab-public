/** Petites matrices denses, rangées ligne par ligne. */
export type Matrix = number[][];

export const zeros = (n: number, m: number): Matrix =>
  Array.from({ length: n }, () => new Array<number>(m).fill(0));

export function matmul(a: Matrix, b: Matrix): Matrix {
  const out = zeros(a.length, b[0].length);
  for (let i = 0; i < a.length; i++)
    for (let k = 0; k < b.length; k++) {
      const v = a[i][k];
      if (v !== 0) for (let j = 0; j < b[0].length; j++) out[i][j] += v * b[k][j];
    }
  return out;
}

export const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map((row) => row[j]));

export const matvec = (a: Matrix, v: number[]): number[] => a.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));

/** Résout A·X = B par élimination avec pivot, ou rend null si A est singulière. */
export function solve(a: Matrix, b: Matrix): Matrix | null {
  const n = a.length;
  const m = a.map((row, i) => [...row, ...b[i]]);
  const size = Math.max(...a.flat().map(Math.abs));
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i][k]) > Math.abs(m[p][k])) p = i;
    if (!(Math.abs(m[p][k]) > 1e-14 * size)) return null;
    [m[k], m[p]] = [m[p], m[k]];
    for (let i = 0; i < n; i++) {
      const f = m[i][k] / m[k][k];
      if (i !== k && f !== 0) for (let j = k; j < m[k].length; j++) m[i][j] -= f * m[k][j];
    }
  }
  return m.map((row, i) => row.slice(n).map((v) => v / row[i]));
}

/** exp(A) par série de Taylor avec mise à l'échelle et élévations au carré. */
export function expm(a: Matrix): Matrix {
  const n = a.length;
  const norm = Math.max(...a.map((row) => row.reduce((s, v) => s + Math.abs(v), 0)));
  const squarings = Math.max(0, Math.ceil(Math.log2(Math.max(norm, 1e-300) / 0.5)));
  const f = Math.pow(2, -squarings);
  const x = a.map((row) => row.map((v) => v * f));
  let term = zeros(n, n);
  for (let i = 0; i < n; i++) term[i][i] = 1;
  let sum = term.map((row) => [...row]);
  for (let k = 1; k <= 16; k++) {
    term = matmul(term, x).map((row) => row.map((v) => v / k));
    sum = sum.map((row, i) => row.map((v, j) => v + term[i][j]));
  }
  for (let k = 0; k < squarings; k++) sum = matmul(sum, sum);
  return sum;
}
