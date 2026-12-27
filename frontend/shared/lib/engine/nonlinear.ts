import type { Diagram, DiagramBlock, DiagramSource } from "./diagram";
import type { Stability } from "./loop";
import { cabs, Complex, Poly } from "./poly";
import { MAX_STEPS } from "./simulate";
import { advance, dot, makeStepper, StateSpace, Stepper, toStateSpace } from "./statespace";

/** Valeur d'une source juste après l'instant t si `after`, juste avant sinon. */
function sourceValue(s: DiagramSource, t: number, after: boolean): number {
  const since = t - s.time;
  if (after ? since < -1e-12 : since <= 1e-12) return 0;
  if (s.wave === "ramp") return s.amplitude * Math.max(0, since);
  if (s.wave === "sine") return s.amplitude * Math.sin(s.omega! * since);
  return s.amplitude;
}

interface Part {
  inputs: { from: number; sign: number }[];
  sources: { source: DiagramSource; sign: number }[];
  ss: StateSpace;
  x: number[];
  delay: number;
  limits: [number, number] | null;
  /** Entrée du bloc au début et à la fin de chaque pas, pour relire un signal retardé avec ses sauts. */
  start: number[];
  end: number[];
  segment: number;
}

/** Inverse par Gauss-Jordan avec pivot partiel, ou null si la matrice est singulière. */
function invert(m: number[][]): number[][] | null {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-11) return null;
    [a[c], a[p]] = [a[p], a[c]];
    const k = a[c][c];
    for (let j = c; j < 2 * n; j++) a[c][j] /= k;
    for (let r = 0; r < n; r++) {
      const f = a[r][c];
      if (r !== c && f !== 0) for (let j = c; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/**
 * Simule un schéma avec retards ou saturations. Les blocs linéaires avancent par un pas exact pour une entrée linéaire
 * sur le pas. Les signaux de fin de pas dépendent les uns des autres : ils sont résolus ensemble, zone de saturation par zone.
 * Rend null si un signal dépend instantanément de lui-même.
 */
export function simulateStepwise(sources: DiagramSource[], blocks: DiagramBlock[], times: number[], limit: number): { t: number[]; y: number[][] } | null {
  const index = new Map(blocks.map((b, i) => [b.id, i]));
  const bySource = new Map(sources.map((s) => [s.id, s]));
  const parts = blocks.map((b): Part => {
    const ss = toStateSpace(b.h.num, b.h.den);
    return {
      inputs: b.inputs.filter((i) => index.has(i.from)).map((i) => ({ from: index.get(i.from)!, sign: i.sign })),
      sources: b.inputs.filter((i) => bySource.has(i.from)).map((i) => ({ source: bySource.get(i.from)!, sign: i.sign })),
      ss, x: new Array<number>(ss.n).fill(0), delay: b.delay ?? 0, limits: b.limits ?? null, start: [], end: [], segment: 0,
    };
  });
  const n = parts.length;
  const saturated = parts.flatMap((p, i) => (p.limits ? [i] : []));

  const steppers = new Map<string, { st: Stepper[]; gains: number[] }>();
  const stepper = (h: number) => {
    const key = h.toPrecision(9);
    let s = steppers.get(key);
    if (!s) {
      const st = parts.map((p) => makeStepper(p.ss, h));
      steppers.set(key, (s = { st, gains: parts.map((p, i) => dot(p.ss.c, st[i].g1) + p.ss.d) }));
    }
    return s;
  };
  const direct = parts.map((p) => p.ss.d);
  /** Zone de chaque saturation : −1 en butée basse, 0 libre, 1 en butée haute. */
  const zone = new Array<number>(n).fill(0);
  const inverses = new Map<number[], Map<string, number[][] | null>>();
  const inverse = (gains: number[]) => {
    let known = inverses.get(gains);
    if (!known) inverses.set(gains, (known = new Map()));
    const key = saturated.map((i) => zone[i]).join();
    let m = known.get(key);
    if (m === undefined) {
      m = invert(parts.map((p, i) => {
        const row = new Array<number>(n).fill(0);
        row[i] = 1;
        if (!p.delay && zone[i] === 0) p.inputs.forEach(({ from, sign }) => (row[from] -= gains[i] * sign));
        return row;
      }));
      known.set(key, m);
    }
    return m;
  };

  /** Sorties y et entrées v telles que y = known + gains·v, retards et saturations compris. */
  const solve = (known: number[], gains: number[], external: number[]): { y: number[]; v: number[] } | null => {
    for (let round = 0; ; round++) {
      const m = inverse(gains);
      if (!m) return null;
      const rhs = parts.map((p, i) => (p.delay ? known[i] : zone[i] ? p.limits![zone[i] > 0 ? 1 : 0] : known[i] + gains[i] * external[i]));
      const y = m.map((row) => dot(row, rhs));
      const v = parts.map((p, i) => p.inputs.reduce((s, { from, sign }) => s + sign * y[from], external[i]));
      let settled = true;
      for (const i of saturated) {
        const [lo, hi] = parts[i].limits!;
        const now = v[i] > hi ? 1 : v[i] < lo ? -1 : 0;
        if (now !== zone[i]) settled = false;
        zone[i] = now;
      }
      if (settled || round > 24) return { y, v };
    }
  };

  const external = (t: number, after: boolean) => parts.map((p) => p.sources.reduce((s, { source, sign }) => s + sign * sourceValue(source, t, after), 0));
  const past = (p: Part, at: number, mid: number): number => {
    if (mid < 0) return 0;
    while (p.segment + 1 < p.start.length && times[p.segment + 1] <= mid) p.segment++;
    const k = p.segment;
    return p.start[k] + ((p.end[k] - p.start[k]) * (at - times[k])) / (times[k + 1] - times[k]);
  };

  const t: number[] = [];
  const out: number[][] = blocks.map(() => []);
  const record = (at: number, y: number[]) => {
    t.push(at);
    y.forEach((v, i) => out[i].push(v));
    return y.every((v) => Number.isFinite(v) && Math.abs(v) <= limit);
  };
  for (let k = 0; k + 1 < times.length; k++) {
    const [ta, tb] = [times[k], times[k + 1]];
    const mid = (ta + tb) / 2;
    const { st, gains } = stepper(tb - ta);
    const a = solve(parts.map((p) => (p.delay ? past(p, ta - p.delay, mid - p.delay) : dot(p.ss.c, p.x))), direct, external(ta, true));
    if (!a) return null;
    if (!record(ta, a.y)) return { t, y: out };
    const ahead = parts.map((p, i) => advance(st[i], p.x, a.v[i]));
    const b = solve(parts.map((p, i) => (p.delay ? past(p, tb - p.delay, mid - p.delay) : dot(p.ss.c, ahead[i]))), gains, external(tb, false));
    if (!b) return null;
    parts.forEach((p, i) => {
      p.x = ahead[i].map((v, j) => v + st[i].g1[j] * b.v[i]);
      if (p.delay) {
        p.start.push(a.v[i]);
        p.end.push(b.v[i]);
      }
    });
    if (k + 2 === times.length) record(tb, b.y);
  }
  return { t, y: out };
}

/** Grille régulière complétée par les instants où un signal peut sauter, retards successifs compris. */
export function breakGrid({ sources, blocks }: Pick<Diagram, "sources" | "blocks">, duration: number, steps: number): number[] {
  const delays = [...new Set(blocks.flatMap((b) => (b.delay ? [b.delay] : [])))];
  const h = duration / steps;
  const jumps = new Set(sources.map((s) => s.time).concat(0));
  for (const at of jumps) {
    if (jumps.size > 160) break;
    delays.forEach((d) => at + d < duration && jumps.add(at + d));
  }
  const all = Array.from({ length: steps + 1 }, (_, i) => (i === steps ? duration : i * h)).concat([...jumps].filter((b) => b > 0 && b < duration - 1e-6 * h));
  // Un instant de saut remplace le point de grille voisin : il doit tomber juste.
  return all.sort((a, b) => a - b).filter((v, i, list) => i === 0 || v - list[i - 1] > 1e-6 * h);
}

export const stepsForDelays = (blocks: DiagramBlock[], duration: number): number => {
  const shortest = Math.min(...blocks.map((b) => b.delay || Infinity));
  return Math.min(MAX_STEPS, Math.ceil((4 * duration) / shortest));
};

/** Δ(s) = Σ pₖ(s)·e^(−τₖ·s). Le premier terme est sans retard. */
export type Quasi = { p: Poly; tau: number }[];

/**
 * Stabilité d'un schéma à retards : le nombre de zéros instables de Δ se lit sur la rotation de Δ(jω)
 * quand ω va de 0 à l'infini (principe de l'argument).
 */
export function delayStability(terms: Quasi, order: number): Stability {
  const none = (verdict: Stability["verdict"], unstable: number): Stability => ({ verdict, unstable, poles: [] });
  const lead = terms[0].p.length - 1 === order ? terms[0].p[0] : 0;
  if (lead === 0) return none("unstable", Infinity);
  // Termes retardés de même degré : une infinité de pôles, stables seulement si leur poids reste sous celui du terme direct.
  const neutral = terms.slice(1).reduce((s, { p }) => s + (p.length - 1 === order ? Math.abs(p[0]) : 0), 0);
  if (neutral >= Math.abs(lead)) return none("unstable", Infinity);

  const at = (w: number): Complex => {
    let re = 0;
    let im = 0;
    for (const { p, tau } of terms) {
      let a = 0;
      let b = 0;
      for (const c of p) [a, b] = [c - b * w, a * w];
      const [cos, sin] = [Math.cos(w * tau), Math.sin(w * tau)];
      re += a * cos + b * sin;
      im += b * cos - a * sin;
    }
    return { re, im };
  };
  const size = (w: number) => terms.reduce((s, { p }) => s + p.reduce((v, c) => v * w + Math.abs(c), 0), 0);

  // Au-delà de `top`, le terme de plus haut degré domine tous les autres.
  let top = 1e-3;
  const rest = (w: number) => size(w) - (Math.abs(lead) + neutral) * Math.pow(w, order);
  while (top < 1e9 && rest(top) > 0.02 * (Math.abs(lead) - neutral) * Math.pow(top, order)) top *= 1.5;
  const longest = Math.max(...terms.map((q) => q.tau));

  // Zéro à l'origine : intégrateur dont l'effet n'est pas ramené par une boucle.
  let zeros = 0;
  const coefficients = terms.map(({ p }) => p[p.length - 1]);
  if (Math.abs(coefficients.reduce((s, c) => s + c, 0)) <= 1e-9 * coefficients.reduce((s, c) => s + Math.abs(c), 1e-300)) zeros = 1;

  let w = zeros ? top * 1e-9 : 0;
  let z = at(w);
  let turned = 0;
  let closest = Infinity;
  for (let i = 0; w < top && i < 400000; i++) {
    let dw = Math.min(Math.max(w * 0.02, top * 1e-9), longest > 0 ? 0.25 / longest : Infinity, top - w);
    for (;;) {
      const next = at(w + dw);
      const angle = Math.atan2(z.re * next.im - z.im * next.re, z.re * next.re + z.im * next.im);
      if (Math.abs(angle) > 0.3 && dw > 1e-9 * (w + dw)) {
        dw /= 2;
        continue;
      }
      turned += angle;
      w += dw;
      z = next;
      closest = Math.min(closest, cabs(z) / size(w));
      break;
    }
  }
  const unstable = Math.max(0, Math.round((order - zeros - (2 * turned) / Math.PI) / 2));
  if (unstable > 0) return none("unstable", unstable);
  return none(zeros || closest < 1e-7 ? "marginal" : "stable", 0);
}
