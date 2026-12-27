/** Polynômes réels, coefficients par puissances décroissantes : [1, 2, 5] = s² + 2s + 5. */
export type Poly = number[];

export interface Complex {
  re: number;
  im: number;
}

export const cx = (re: number, im = 0): Complex => ({ re, im });
export const cadd = (a: Complex, b: Complex): Complex => cx(a.re + b.re, a.im + b.im);
export const csub = (a: Complex, b: Complex): Complex => cx(a.re - b.re, a.im - b.im);
export const cmul = (a: Complex, b: Complex): Complex =>
  cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const cabs = (a: Complex): number => Math.hypot(a.re, a.im);
export const cdiv = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};

export function trim(p: Poly): Poly {
  let i = 0;
  while (i < p.length - 1 && p[i] === 0) i++;
  return p.length === 0 ? [0] : p.slice(i);
}

export const isZero = (p: Poly): boolean => p.every((c) => c === 0);
export const degree = (p: Poly): number => trim(p).length - 1;
export const scale = (p: Poly, k: number): Poly => p.map((c) => c * k);

export function add(a: Poly, b: Poly): Poly {
  const n = Math.max(a.length, b.length);
  const out = new Array<number>(n).fill(0);
  a.forEach((c, i) => (out[n - a.length + i] += c));
  b.forEach((c, i) => (out[n - b.length + i] += c));
  return trim(out);
}

export function mul(a: Poly, b: Poly): Poly {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return trim(out);
}

export function evalReal(p: Poly, x: number): number {
  return p.reduce((acc, c) => acc * x + c, 0);
}

export function evalComplex(p: Poly, s: Complex): Complex {
  let re = 0;
  let im = 0;
  for (const c of p) {
    const r = re * s.re - im * s.im + c;
    im = re * s.im + im * s.re;
    re = r;
  }
  return cx(re, im);
}

const derivative = (p: Poly): Poly =>
  p.length < 2 ? [0] : p.slice(0, -1).map((c, i) => c * (p.length - 1 - i));

/** Racines par la méthode d'Aberth, après retrait des racines nulles et mise à l'échelle. `guess` accélère un calcul répété. */
export function roots(poly: Poly, guess?: Complex[]): Complex[] {
  let p = trim(poly);
  if (isZero(p)) return [];
  const zeros: Complex[] = [];
  while (p.length > 1 && p[p.length - 1] === 0) {
    p = p.slice(0, -1);
    zeros.push(cx(0));
  }
  const n = p.length - 1;
  if (n === 0) return zeros;
  if (n === 1) return [...zeros, cx(-p[1] / p[0])];
  if (n === 2) return [...zeros, ...quadratic(p[0], p[1], p[2])];

  const rho = Math.pow(Math.abs(p[n] / p[0]), 1 / n);
  const q = p.map((c, i) => (c / p[0]) * Math.pow(rho, -i));
  const dq = derivative(q);
  const size = q.map(Math.abs);
  // Rayons de départ tirés du polygone de Newton : indispensable si les racines sont très dispersées.
  const z = initialRadii(q).map((r, k) => {
    const a = (2 * Math.PI * k) / n + 0.7;
    // Un point de départ connu est légèrement écarté : deux points confondus ne se séparent pas.
    if (guess?.length === n) {
      const e = 1e-4 * (cabs(guess[k]) / rho + 1e-3);
      return cx(guess[k].re / rho + e * Math.cos(a), guess[k].im / rho + e * Math.sin(a));
    }
    return cx(r * Math.cos(a), r * Math.sin(a));
  });
  for (let iter = 0; iter < 300; iter++) {
    let worst = 0;
    for (let k = 0; k < n; k++) {
      const f = evalComplex(q, z[k]);
      // Racine trouvée dès que le résidu passe sous l'erreur d'arrondi de l'évaluation.
      if (cabs(f) <= 4 * Number.EPSILON * evalReal(size, cabs(z[k]))) continue;
      const newton = cdiv(f, evalComplex(dq, z[k]));
      let sum = cx(0);
      for (let j = 0; j < n; j++) {
        if (j === k) continue;
        const d = csub(z[k], z[j]);
        if (d.re !== 0 || d.im !== 0) sum = cadd(sum, cdiv(cx(1), d));
      }
      const w = cdiv(newton, csub(cx(1), cmul(newton, sum)));
      if (!Number.isFinite(w.re) || !Number.isFinite(w.im)) {
        z[k] = cx(z[k].re * 1.01 + 1e-3, z[k].im * 0.99 + 1e-3);
        worst = 1;
        continue;
      }
      z[k] = csub(z[k], w);
      worst = Math.max(worst, cabs(w) / Math.max(cabs(z[k]), 1e-300));
    }
    if (worst < 1e-15) break;
  }
  return [...zeros, ...pairConjugates(z.map((r) => cx(r.re * rho, r.im * rho)))];
}

function initialRadii(q: Poly): number[] {
  const n = q.length - 1;
  // Points (puissance, log|coefficient|), enveloppe convexe supérieure.
  const pts = q
    .map((c, i) => ({ k: n - i, v: Math.log(Math.abs(c)) }))
    .filter((pt) => Number.isFinite(pt.v))
    .reverse();
  const hull: typeof pts = [];
  for (const pt of pts) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      if ((b.v - a.v) * (pt.k - a.k) <= (pt.v - a.v) * (b.k - a.k)) hull.pop();
      else break;
    }
    hull.push(pt);
  }
  const out: number[] = [];
  for (let i = 1; i < hull.length; i++) {
    const m = hull[i].k - hull[i - 1].k;
    const r = Math.exp((hull[i - 1].v - hull[i].v) / m);
    for (let j = 0; j < m; j++) out.push(r);
  }
  return out;
}

function quadratic(a: number, b: number, c: number): Complex[] {
  const disc = b * b - 4 * a * c;
  if (disc < 0) {
    const re = -b / (2 * a);
    const im = Math.sqrt(-disc) / Math.abs(2 * a);
    return [cx(re, im), cx(re, -im)];
  }
  const q = -0.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(disc));
  return [cx(q / a), cx(q === 0 ? 0 : c / q)];
}

/** Rend exactement conjuguées les racines d'un polynôme réel. */
export function pairConjugates(z: Complex[]): Complex[] {
  const rest = [...z].sort((a, b) => Math.abs(b.im) - Math.abs(a.im));
  const out: Complex[] = [];
  while (rest.length) {
    const a = rest.shift()!;
    if (Math.abs(a.im) <= 1e-10 * cabs(a) || rest.length === 0) {
      out.push(cx(a.re));
      continue;
    }
    let best = 0;
    rest.forEach((b, i) => {
      if (cabs(csub(b, cx(a.re, -a.im))) < cabs(csub(rest[best], cx(a.re, -a.im)))) best = i;
    });
    // Pas de conjuguée à proximité : c'est une racine réelle, la partie imaginaire est du bruit.
    if (cabs(csub(rest[best], cx(a.re, -a.im))) > Math.abs(a.im)) {
      out.push(cx(a.re));
      continue;
    }
    const b = rest.splice(best, 1)[0];
    const re = (a.re + b.re) / 2;
    const im = (Math.abs(a.im) + Math.abs(b.im)) / 2;
    out.push(cx(re, im), cx(re, -im));
  }
  return out;
}

/** Polynôme P(ω²) = |p(jω)|², par puissances décroissantes de ω². */
export function magnitudeSquared(p: Poly): Poly {
  const n = p.length - 1;
  const mirrored = p.map((c, i) => ((n - i) % 2 === 0 ? c : -c));
  const product = new Array<number>(2 * n + 1).fill(0);
  p.forEach((x, i) => mirrored.forEach((y, j) => (product[i + j] += x * y)));
  const out: Poly = [];
  for (let i = 0; i <= n; i++) {
    const power = n - i; // coefficient de s^(2·power), avec s² = −ω²
    out.push(product[2 * i] * (power % 2 === 0 ? 1 : -1));
  }
  return out;
}
