import { TransferFunction } from "./loop";
import { add, cabs, Complex, csub, cx, evalComplex, isZero, mul, Poly, roots, scale } from "./poly";

export interface RootLocus {
  /** Une branche par pôle : positions pour des gains k croissants. */
  branches: Complex[][];
  k: number[];
  openPoles: Complex[];
  openZeros: Complex[];
  /** Le retard est remplacé par une approximation de Padé d'ordre 3. */
  approximated: boolean;
}

/** Approximation de Padé d'ordre 3 de e^(−τs). */
export function pade(tau: number): TransferFunction {
  const c = [tau ** 3 / 120, tau ** 2 / 10, tau / 2, 1];
  return { num: [-c[0], c[1], -c[2], c[3]], den: c };
}

/** Racines de D(s) + k·N(s) quand k varie de 0 à une grande valeur. */
export function rootLocus(l: TransferFunction, delay: number): RootLocus {
  let num: Poly = l.num;
  let den: Poly = l.den;
  if (delay > 0) {
    const p = pade(delay);
    num = mul(num, p.num);
    den = mul(den, p.den);
  }
  const openPoles = roots(den);
  const openZeros = roots(num);
  const base = { openPoles, openZeros, approximated: delay > 0 };
  if (isZero(num) || openPoles.length === 0) return { ...base, branches: [], k: [] };

  const marks = [...openPoles, ...openZeros].map(cabs).filter((m) => m > 0);
  if (marks.length === 0) marks.push(1);
  const critical = marks
    .map((w) => cabs(evalComplex(den, cx(0, w))) / cabs(evalComplex(num, cx(0, w))))
    .filter((v) => v > 0 && Number.isFinite(v));
  const kLow = Math.min(1, ...critical) * 1e-3;
  const kHigh = Math.max(1, ...critical) * 1e3;
  const size = Math.max(...marks);

  const at = (k: number, from: Complex[]) => roots(add(den, scale(num, k)), from);
  const ks: number[] = [0];
  const sets: Complex[][] = [openPoles];
  const push = (k: number, next: Complex[], depth: number) => {
    const prevK = ks[ks.length - 1];
    const prev = sets[sets.length - 1];
    if (next.length !== prev.length) return; // le degré change pour ce gain précis
    const matched = match(prev, next);
    const jump = Math.max(...matched.map((z, i) => cabs(csub(z, prev[i])) / (size + cabs(z))));
    if (jump > 0.03 && depth > 0) {
      const middle = prevK === 0 ? k / 2 : Math.sqrt(prevK * k);
      push(middle, at(middle, prev), depth - 1);
      push(k, next, depth - 1);
      return;
    }
    ks.push(k);
    sets.push(matched);
  };
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const k = kLow * Math.pow(kHigh / kLow, i / N);
    push(k, at(k, sets[sets.length - 1]), 6);
  }
  return { ...base, k: ks, branches: openPoles.map((_, b) => sets.map((s) => s[b])) };
}

/** Associe chaque racine à la plus proche de l'étape précédente. */
function match(prev: Complex[], next: Complex[]): Complex[] {
  const pairs: { i: number; j: number; d: number }[] = [];
  prev.forEach((p, i) => next.forEach((q, j) => pairs.push({ i, j, d: cabs(csub(p, q)) })));
  pairs.sort((a, b) => a.d - b.d);
  const out = new Array<Complex>(prev.length);
  const used = new Set<number>();
  for (const { i, j } of pairs) {
    if (out[i] || used.has(j)) continue;
    out[i] = next[j];
    used.add(j);
  }
  return out;
}
