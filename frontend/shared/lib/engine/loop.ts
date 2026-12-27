import { add, cabs, Complex, evalReal, isZero, magnitudeSquared, mul, Poly, roots, scale, trim } from "./poly";

export interface TransferFunction {
  num: Poly;
  den: Poly;
}

/** Procédé G(s)·e^(−Ls). */
export interface Plant extends TransferFunction {
  delay: number;
}

/** C(s) = Kp + Ki/s + Kd·s/(Tf·s + 1). */
export interface Pid {
  kp: number;
  ki: number;
  kd: number;
  tf: number;
}

export function pidTransfer({ kp, ki, kd, tf }: Pid): TransferFunction {
  let num: Poly = [kp];
  let den: Poly = [1];
  if (ki !== 0) {
    num = add(mul(num, [1, 0]), [ki]);
    den = [1, 0];
  }
  if (kd !== 0) {
    const lag = [tf, 1];
    num = add(mul(num, lag), mul([kd, 0], den));
    den = mul(den, lag);
  }
  return { num, den };
}

export const series = (a: TransferFunction, b: TransferFunction): TransferFunction => ({
  num: mul(a.num, b.num),
  den: mul(a.den, b.den),
});

/** Dénominateur de la boucle fermée à retour unitaire, sans simplification pôle-zéro. */
export const characteristic = (l: TransferFunction): Poly => add(l.den, l.num);

export function dcGain({ num, den }: TransferFunction): number {
  let n = trim(num);
  let d = trim(den);
  if (isZero(n)) return 0;
  while (n[n.length - 1] === 0 && d[d.length - 1] === 0) {
    n = n.slice(0, -1);
    d = d.slice(0, -1);
  }
  const a = n[n.length - 1];
  const b = d[d.length - 1];
  return b === 0 ? Infinity * Math.sign(a * lowest(d)) : a / b;
}

const lowest = (p: Poly): number => [...p].reverse().find((c) => c !== 0) ?? 1;

export type Verdict = "stable" | "marginal" | "unstable";

export interface Stability {
  verdict: Verdict;
  /** Nombre de pôles à partie réelle strictement positive. */
  unstable: number;
  poles: Complex[];
}

const onAxis = (p: Complex): boolean => Math.abs(p.re) <= 1e-7 * Math.max(cabs(p), 1e-9);

export const polesStability = (den: Poly): Stability => stabilityOf(roots(den));

/** Verdict tiré des pôles eux-mêmes. */
export function stabilityOf(poles: Complex[]): Stability {
  const unstable = poles.filter((p) => p.re > 0 && !onAxis(p)).length;
  const axis = poles.filter(onAxis);
  const repeated = axis.some((p, i) =>
    axis.some((q, j) => j > i && Math.hypot(p.re - q.re, p.im - q.im) <= 1e-4 * Math.max(cabs(p), 1e-9)),
  );
  const verdict = unstable > 0 || repeated ? "unstable" : axis.length ? "marginal" : "stable";
  return { verdict, unstable, poles };
}

/** Pulsations où |L(jω)| = 1, racines positives de |N|² − |D|². */
export function gainCrossovers({ num, den }: TransferFunction): number[] {
  const w = add(magnitudeSquared(num), scale(magnitudeSquared(den), -1));
  if (isZero(w)) return [];
  return roots(w)
    .filter((r) => r.re > 0 && Math.abs(r.im) <= 1e-7 * cabs(r))
    .map((r) => Math.sqrt(r.re))
    .sort((a, b) => a - b);
}

/**
 * Stabilité de 1 + L(s)·e^(−τs) = 0.
 *
 * Avec retard, on part du cas τ = 0 puis on compte les pôles qui traversent l'axe
 * imaginaire quand le retard augmente (méthode directe de Walton et Marshall).
 */
export function closedLoopStability(l: TransferFunction, delay: number): Stability {
  const base = polesStability(characteristic(l));
  if (delay <= 0 || isZero(l.num)) return base;

  const n = trim(l.num);
  const d = trim(l.den);
  if (n.length === d.length && Math.abs(n[0]) >= Math.abs(d[0])) {
    return { verdict: "unstable", unstable: Infinity, poles: [] };
  }
  let unstable = base.unstable;
  let critical = false;
  const w = add(magnitudeSquared(d), scale(magnitudeSquared(n), -1));
  for (const omega of gainCrossovers(l)) {
    const h = 1e-4 * omega * omega;
    const slope = evalReal(w, omega * omega + h) - evalReal(w, omega * omega - h);
    const direction = Math.sign(slope);
    const lag = Math.PI + phaseOf(l, omega); // retard de phase disponible, modulo 2π
    const first = (((lag % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / omega;
    for (let tau = first; tau <= delay * (1 + 1e-9); tau += (2 * Math.PI) / omega) {
      if (tau <= 1e-12) continue; // déjà compté par le cas sans retard
      if (Math.abs(tau - delay) <= 1e-7 * delay) critical = true;
      else unstable += 2 * direction;
    }
  }
  // Un pôle nul de la boucle sans retard (1 + L(0) = 0) reste en zéro avec retard.
  const atZero = base.poles.some((p) => cabs(p) === 0);
  const count = Math.max(0, unstable);
  return {
    verdict: count > 0 ? "unstable" : critical || atZero ? "marginal" : "stable",
    unstable: count,
    poles: [],
  };
}

function phaseOf({ num, den }: TransferFunction, omega: number): number {
  const at = (p: Poly) => {
    let re = 0;
    let im = 0;
    for (const c of p) [re, im] = [-im * omega + c, re * omega];
    return Math.atan2(im, re);
  };
  return at(num) - at(den);
}
