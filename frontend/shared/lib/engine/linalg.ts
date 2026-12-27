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
