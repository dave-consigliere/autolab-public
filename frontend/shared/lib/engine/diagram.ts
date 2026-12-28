import { dcGain, polesStability, Stability, TransferFunction } from "./loop";
import { StepMetrics, stepMetrics } from "./metrics";
import { breakGrid, delayStability, Quasi, simulateStepwise, StepwiseIssue, stepsForDelays } from "./nonlinear";
import { formatNumber } from "./parse";
import type { Op } from "./ops";
import { degree, isZero, mul, Poly, trim } from "./poly";
import { cut, grid, MAX_STEPS, niceDuration, stepCount, TimeResponse, transientSpan } from "./simulate";
import { stepResponse } from "./statespace";

/** Signal émis par un bloc source : échelon par défaut, rampe de pente `amplitude`, sinus de pulsation `omega`, ou créneaux. */
export interface DiagramSource {
  id: string;
  amplitude: number;
  time: number;
  /** Une consigne sert de référence aux mesures, une perturbation les interrompt. */
  role: "reference" | "disturbance";
  wave?: "ramp" | "sine" | "pulse";
  omega?: number;
  /** Créneaux : période, et part de la période passée au niveau haut. */
  period?: number;
  duty?: number;
}

/**
 * Sortie = H(s) × somme signée des entrées. Avec `delay` ou `limits`, H vaut 1 et le bloc retarde ou borne cette somme.
 * Avec `op`, la sortie est l'opération appliquée aux entrées, distinguées par leur `port`.
 */
export interface DiagramBlock {
  id: string;
  h: TransferFunction;
  inputs: { from: string; sign: 1 | -1; port?: number }[];
  op?: Op;
  delay?: number;
  limits?: [min: number, max: number];
}

export interface Diagram {
  sources: DiagramSource[];
  blocks: DiagramBlock[];
  /** Blocs dont on observe la sortie. */
  probes: string[];
}

export interface ProbeResult {
  id: string;
  time: TimeResponse;
  metrics: StepMetrics;
  /** Transfert de chaque source vers cette sortie. Vide avec un retard, une saturation ou une opération. */
  transfers: { source: string; h: TransferFunction }[];
  /** Oscillation entretenue lue sur la fin de la courbe d'un schéma non linéaire. */
  cycle: Cycle | null;
}

export interface Cycle {
  /** De crête à crête. */
  swing: number;
  period: number;
}

/** Ce que l'on observe sur la durée simulée, quand la stabilité ne se lit plus sur des pôles. */
export type Behaviour = "settles" | "oscillates" | "diverges" | "moving";

export type DiagramResult =
  | {
      ok: true;
      duration: number;
      /** Avec une saturation, stabilité du schéma tant qu'aucune butée n'est atteinte. */
      stability: Stability;
      /** Non null si une opération se trouve dans une boucle : `stability` ne décrit alors que la partie linéaire. */
      behaviour: Behaviour | null;
      probes: ProbeResult[];
    }
  /** `at` : bloc en cause. */
  | { ok: false; error: string; at?: string };

export const MAX_DIAGRAM_ORDER = 20;
/** Fronts d'un créneau sur la durée simulée. */
const MAX_EDGES = 4000;
const MAX_DELAYS = 5;
const MAX_BLOCKS = 30; // une colonne par bit d'un entier

/** Polynôme et majorant de ses coefficients, pour reconnaître un zéro noyé dans l'arrondi. */
interface Term {
  p: number[];
  m: number[];
}

function accumulate(into: Term | undefined, a: Term, b: Poly, sign: number): Term {
  const n = a.p.length + b.length - 1;
  const size = Math.max(n, into?.p.length ?? 0);
  const p = new Array<number>(size).fill(0);
  const m = new Array<number>(size).fill(0);
  into?.p.forEach((v, i) => {
    p[size - into.p.length + i] = v;
    m[size - into.p.length + i] = into.m[i];
  });
  for (let i = 0; i < a.p.length; i++)
    for (let j = 0; j < b.length; j++) {
      p[size - n + i + j] += sign * a.p[i] * b[j];
      m[size - n + i + j] += a.m[i] * Math.abs(b[j]);
    }
  return { p, m };
}

/** Déterminant d'une matrice creuse de polynômes, développé ligne par ligne. */
function determinant(rows: Map<number, Poly>[]): Poly {
  let partial = new Map<number, Term>([[0, { p: [1], m: [1] }]]);
  for (const row of rows) {
    const next = new Map<number, Term>();
    for (const [used, term] of partial) {
      for (const [col, entry] of row) {
        const bit = 1 << col;
        if (used & bit || isZero(entry)) continue;
        let inversions = 0;
        for (let rest = used >> (col + 1); rest; rest &= rest - 1) inversions++;
        next.set(used | bit, accumulate(next.get(used | bit), term, entry, inversions % 2 ? -1 : 1));
      }
    }
    partial = next;
  }
  const total = [...partial.values()][0];
  return total ? trim(total.p.map((v, i) => (Math.abs(v) <= 1e-13 * total.m[i] ? 0 : v))) : [0];
}

/** Blocs dont dépendent les sorties données. */
function upstream(blocks: Map<string, DiagramBlock>, targets: string[]): DiagramBlock[] {
  const seen = new Set<string>();
  const queue = [...targets];
  while (queue.length) {
    const id = queue.pop()!;
    if (seen.has(id) || !blocks.has(id)) continue;
    seen.add(id);
    queue.push(...blocks.get(id)!.inputs.map((i) => i.from));
  }
  return [...blocks.values()].filter((b) => seen.has(b.id));
}

/** Lignes de D·y − N·(connexions)·y = 0 : le déterminant est le polynôme caractéristique du schéma. */
function equations(blocks: DiagramBlock[]): Map<number, Poly>[] {
  const index = new Map(blocks.map((b, i) => [b.id, i]));
  return blocks.map((b, i) => {
    const row = new Map<number, Poly>([[i, trim(b.h.den)]]);
    const weights = new Map<number, number>();
    for (const { from, sign } of b.inputs) {
      const j = index.get(from);
      if (j !== undefined) weights.set(j, (weights.get(j) ?? 0) + sign);
    }
    for (const [j, k] of weights) {
      if (k !== 0) row.set(j, accumulate(j === i ? { p: row.get(j)!, m: row.get(j)! } : undefined, { p: [-k], m: [1] }, trim(b.h.num), 1).p);
    }
    return row;
  });
}

const order = (blocks: DiagramBlock[]): number => blocks.reduce((n, b) => n + degree(b.h.den), 0);

/** Règle de Cramer : la colonne de la sortie observée est remplacée par l'effet de la source. */
function transferTo(blocks: DiagramBlock[], probe: string, source: string, den: Poly): TransferFunction {
  const col = blocks.findIndex((b) => b.id === probe);
  const rows = equations(blocks);
  blocks.forEach((b, i) => {
    rows[i].delete(col);
    const k = b.inputs.reduce((sum, { from, sign }) => sum + (from === source ? sign : 0), 0);
    if (k !== 0) rows[i].set(col, trim(b.h.num).map((v) => v * k));
  });
  return { num: determinant(rows), den };
}

/** Une rampe ou un sinus est la réponse d'un filtre à un échelon : le calcul exact reste celui d'une réponse indicielle. */
function shapeOf({ wave, omega = 1 }: DiagramSource): TransferFunction {
  if (wave === "ramp") return { num: [1], den: [1, 0] };
  if (wave === "sine") return { num: [omega, 0], den: [1, 0, omega * omega] };
  return { num: [1], den: [1] };
}

const isStep = (s: DiagramSource) => s.wave === undefined;
const LOGIC = "Boucle logique : des blocs se contredisent au même instant. Ajoutez un relais à hystérésis, une bascule ou un bloc dynamique dans la boucle.";
const ALGEBRAIC = "Boucle algébrique : un signal dépend instantanément de lui-même. Ajoutez un bloc dynamique dans la boucle ou modifiez un gain.";

/** Chaque retard multiplie une ligne du déterminant : Δ se lit sur les schémas où chaque retard est soit coupé, soit immédiat. */
function quasiCharacteristic(blocks: DiagramBlock[]): Quasi {
  const delayed = blocks.filter((b) => b.delay);
  const count = 1 << delayed.length;
  const values = Array.from({ length: count }, (_, mask) => determinant(equations(blocks.map((b) => {
    const i = delayed.indexOf(b);
    return i < 0 || mask & (1 << i) ? b : { ...b, h: { num: [0], den: [1] } };
  }))));
  const size = Math.max(...values.map((p) => p.length));
  const padded = values.map((p) => [...new Array<number>(size - p.length).fill(0), ...p]);
  const scale = padded.map((p) => p.map(Math.abs));
  delayed.forEach((_, i) => {
    for (let mask = 0; mask < count; mask++) {
      if (!(mask & (1 << i))) continue;
      const other = mask ^ (1 << i);
      padded[mask] = padded[mask].map((v, k) => v - padded[other][k]);
      scale[mask] = scale[mask].map((v, k) => v + scale[other][k]);
    }
  });
  return padded.map((p, mask) => ({
    p: trim(p.map((v, k) => (Math.abs(v) <= 1e-12 * scale[mask][k] ? 0 : v))),
    tau: delayed.reduce((s, b, i) => s + (mask & (1 << i) ? b.delay! : 0), 0),
  })).filter(({ p }, i) => i === 0 || !isZero(p));
}

/**
 * Simule un schéma quelconque, boucles comprises. `duration` null : durée choisie d'après les pôles du schéma complet.
 * Un schéma linéaire est résolu exactement ; un retard ou une saturation fait passer au calcul pas à pas.
 */
export function simulateDiagram({ sources, blocks: all, probes }: Diagram, duration: number | null): DiagramResult {
  const byId = new Map(all.map((b) => [b.id, b]));
  const used = upstream(byId, probes);
  // Les pôles, l'ordre et les retards se comptent sur la partie linéaire, où chaque opération est coupée.
  const blocks = used.filter((b) => !b.op);
  const hybrid = blocks.length < used.length;
  if (blocks.length > MAX_BLOCKS) return { ok: false, error: `Le schéma dépasse ${MAX_BLOCKS} blocs linéaires reliés.` };
  if (used.length > 3 * MAX_BLOCKS) return { ok: false, error: `Le schéma dépasse ${3 * MAX_BLOCKS} blocs reliés.` };
  if (order(blocks) > MAX_DIAGRAM_ORDER) return { ok: false, error: `L’ordre total du schéma dépasse ${MAX_DIAGRAM_ORDER}.` };
  const delays = blocks.filter((b) => b.delay);
  if (delays.length > MAX_DELAYS) return { ok: false, error: `Le schéma dépasse ${MAX_DELAYS} retards.` };

  // Un retard casse une boucle algébrique : sans retard, le polynôme doit garder son degré ; avec, le terme direct suffit.
  const quasi = delays.length > 0 ? quasiCharacteristic(blocks) : null;
  const characteristic = quasi ? quasi[0].p : determinant(equations(blocks));
  if (isZero(characteristic) || degree(characteristic) < order(blocks)) return { ok: false, error: ALGEBRAIC };
  const stability = quasi ? delayStability(quasi, order(blocks)) : polesStability(characteristic);

  const reached = new Set(used.flatMap((b) => b.inputs.map((i) => i.from)));
  const active = sources.filter((s) => reached.has(s.id) && s.amplitude !== 0);
  const pulsations = active.flatMap((s) => (s.wave === "sine" ? [s.omega!] : s.wave === "pulse" ? [(2 * Math.PI) / s.period!] : []));
  const last = Math.max(0, ...active.map((s) => s.time));
  const fastest = Math.max(0, ...pulsations);
  const slowest = Math.min(...pulsations);

  // Avec des retards, l'ordre de grandeur des modes vient du même schéma sans retard.
  const undelayed = quasi ? determinant(equations(blocks)) : characteristic;
  let modes = isZero(undelayed) ? characteristic : undelayed;
  let span = transientSpan(polesStability(modes));
  if (hybrid && used.length <= MAX_BLOCKS) {
    // Une boucle fermée par une opération a aussi l'ordre de grandeur de la même boucle où l'opération laisse tout passer.
    const closed = determinant(equations(used));
    if (!isZero(closed) && degree(closed) > 0) {
      span = Math.max(span, transientSpan(polesStability(closed)));
      modes = mul(modes, closed);
    }
  }
  // Sans valeur finale connue d'avance, il faut voir la courbe se poser.
  if (hybrid) span *= 1.6;
  span += 6 * delays.reduce((s, b) => s + b.delay!, 0);
  if (slowest < Infinity) span = Math.max(span, (8 * Math.PI) / slowest);
  const T = duration ?? niceDuration(last > 0 ? Math.max(span, last) + span : span);
  const steps = Math.min(MAX_STEPS, Math.max(stepCount(modes, T, 8), Math.ceil(T * fastest * 12)));
  const pulsed = active.filter((s) => s.wave === "pulse");
  if (pulsed.some((s) => (2 * T) / s.period! > MAX_EDGES)) return { ok: false, error: `Les créneaux sont trop rapides pour une durée de ${T} s. Allongez leur période ou réduisez la durée.` };
  const context = { sources, byId, T, stability };

  if (hybrid || quasi || pulsed.length > 0 || blocks.some((b) => b.limits)) {
    return solveStepwise(context, used, probes, Math.max(steps, stepCount(modes, T, 20), hybrid ? 8000 : 4000));
  }

  const t = grid(T, steps);
  const results = probes.map((id): ProbeResult => {
    // Chaque sortie n'est calculée qu'avec les blocs dont elle dépend : un mode étranger ne la bruite pas.
    const own = upstream(byId, [id]);
    const den = determinant(equations(own));
    const transfers = sources.map((s) => ({ source: s.id, h: transferTo(own, id, s.id, den) }));
    const y = new Array<number>(t.length).fill(0);
    sources.forEach((s, k) => {
      const { h } = transfers[k];
      if (s.amplitude === 0 || isZero(h.num)) return;
      const shape = shapeOf(s);
      stepResponse(mul(h.num, shape.num), mul(h.den, shape.den), t, s.time).forEach((v, i) => (y[i] += s.amplitude * v));
    });
    const { limit, final } = levels(sources, transfers, T);
    const time = cut({ t, y, u: null, diverged: false }, limit);
    const reaching = sources.filter((s, k) => s.amplitude !== 0 && !isZero(numerator(transfers, k)));
    return { id, time, transfers, cycle: null, metrics: measure(reaching, time, polesStability(den).verdict === "stable" ? final : null) };
  });
  return { ok: true, duration: T, stability, behaviour: null, probes: results };
}

type Transfers = ProbeResult["transfers"];
const numerator = (transfers: Transfers, k: number): Poly => transfers[k].h.num;

/** Seuil de divergence, et valeur finale due aux seules consignes. */
function levels(sources: DiagramSource[], transfers: Transfers, T: number): { limit: number; final: number } {
  let scale = 1;
  let final = 0;
  sources.forEach((s, k) => {
    if (s.amplitude === 0 || isZero(numerator(transfers, k))) return;
    const dc = dcGain(transfers[k].h) * s.amplitude;
    if (Number.isFinite(dc)) scale = Math.max(scale, Math.abs(dc) * (s.wave === "ramp" ? T : 1));
    if (s.role === "reference") final += dc;
  });
  return { limit: 1e3 * scale, final };
}

/** Dépassement, montée et établissement n'ont de sens que pour une réponse à un échelon. */
function measure(reaching: DiagramSource[], time: TimeResponse, final: number | null): StepMetrics {
  return stepMetrics(time, reaching.every(isStep) ? final : null, Math.min(Infinity, ...reaching.filter((s) => s.role === "disturbance").map((s) => s.time)));
}

function solveStepwise(
  { sources, byId, T, stability }: { sources: DiagramSource[]; byId: Map<string, DiagramBlock>; T: number; stability: Stability },
  blocks: DiagramBlock[], probes: string[], wanted: number,
): DiagramResult {
  // Un retard plus court qu'un pas de calcul ne se voit pas : il est négligé dans la courbe.
  const kept = blocks.map((b) => (b.delay && b.delay < (4 * T) / MAX_STEPS ? { ...b, delay: undefined } : b));
  const steps = Math.min(MAX_STEPS, Math.max(wanted, stepsForDelays(kept, T)));
  const times = breakGrid({ sources, blocks: kept }, T, steps);
  const outcomes = probes.map((id) => {
    const own = upstream(byId, [id]);
    if (own.some((b) => b.op)) {
      const from = new Set(own.flatMap((b) => b.inputs.map((i) => i.from)));
      const reaching = sources.filter((s) => s.amplitude !== 0 && from.has(s.id));
      const size = reaching.reduce((m, s) => Math.max(m, Math.abs(s.amplitude) * (s.wave === "ramp" ? T : 1)), 1);
      return { reaching, limit: 1e5 * size, final: null };
    }
    // Sans retard, un gain statique et une valeur finale sont ceux du schéma linéaire ; un retard ne les change pas.
    const den = determinant(equations(own));
    const transfers = sources.map((s) => ({ source: s.id, h: isZero(den) ? { num: [0], den: [1] } : transferTo(own, id, s.id, den) }));
    return { reaching: sources.filter((s, k) => s.amplitude !== 0 && !isZero(numerator(transfers, k))), ...levels(sources, transfers, T) };
  });
  const limit = Math.max(...outcomes.map((o) => o.limit));
  const run = simulateStepwise(sources, kept, times, limit);
  if (!run.ok) return failure(run.issue);
  const bends = blocks.some((b) => b.limits || b.op);
  const disturbed = sources.some((s) => s.role === "disturbance" && s.amplitude !== 0);
  // Une butée peut fixer la sortie ailleurs que prévu : la valeur finale est alors lue sur la réponse à la consigne seule.
  const calm = bends && disturbed ? simulateStepwise(sources.filter((s) => s.role === "reference"), kept, times, limit) : run;
  const looped = blocks.some((b) => b.op && b.inputs.some((i) => upstream(byId, [i.from]).includes(b)));
  const diverged = run.t[run.t.length - 1] < T;

  const results = probes.map((id, k): ProbeResult => {
    const at = kept.findIndex((b) => b.id === id);
    const { reaching, final: expected } = outcomes[k];
    const time = cut({ t: run.t, y: run.y[at], u: null, diverged }, limit);
    let final = stability.verdict === "stable" ? expected : null;
    if (bends) final = calm.ok && calm.t[calm.t.length - 1] === T ? settled(calm.t, calm.y[at], T, final) : null;
    return { id, time, transfers: [], cycle: looped && !diverged ? cycleOf(run.t, run.y[at], T) : null, metrics: measure(reaching, time, final) };
  });
  let behaviour: Behaviour | null = null;
  if (looped) {
    if (diverged) behaviour = "diverges";
    else if (probes.every((id) => settled(run.t, run.y[kept.findIndex((b) => b.id === id)], T, null) !== null)) behaviour = "settles";
    else behaviour = results.some((r) => r.cycle) && outcomes.every((o) => o.reaching.every(isStep)) ? "oscillates" : "moving";
  }
  return { ok: true, duration: T, stability, behaviour, probes: results };
}

function failure(issue: StepwiseIssue): DiagramResult {
  if (issue.type === "infinite") return { ok: false, at: issue.id, error: `division par zéro à t = ${formatNumber(issue.t)} s. Le diviseur ne doit pas s’annuler.` };
  return { ok: false, error: issue.type === "logic" ? LOGIC : ALGEBRAIC };
}

/** Valeur où la courbe s'est posée, ou null si elle bouge encore sur le dernier dixième. */
function settled(t: number[], y: number[], T: number, expected: number | null): number | null {
  const end = y[y.length - 1];
  const tail = y.slice(t.findIndex((v) => v >= 0.9 * T));
  const size = Math.max(Math.abs(end), 1e-9);
  if (expected !== null && Math.abs(end - expected) <= 0.02 * Math.max(Math.abs(expected), 1e-9)) return expected;
  return range(tail) <= 2e-3 * size ? end : null;
}

const range = (y: number[]) => y.reduce((m, v) => Math.max(m, v), -Infinity) - y.reduce((m, v) => Math.min(m, v), Infinity);

/** Reconnaît un cycle limite : passé le premier tiers, au moins deux périodes égales et de même amplitude. */
function cycleOf(t: number[], y: number[], T: number): Cycle | null {
  const from = t.findIndex((v) => v >= T / 3);
  const tail = y.slice(from);
  const swing = range(tail);
  const size = tail.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (!(swing > 5e-3 * size) || swing < 1e-9) return null;
  const middle = tail.reduce((m, v) => Math.min(m, v), Infinity) + swing / 2;
  const rises: number[] = [];
  const starts: number[] = [];
  for (let i = from + 1; i < y.length; i++) {
    if (y[i - 1] < middle && y[i] >= middle) {
      rises.push(t[i - 1] + ((middle - y[i - 1]) / (y[i] - y[i - 1])) * (t[i] - t[i - 1]));
      starts.push(i);
    }
  }
  if (rises.length < 3) return null;
  const count = rises.length - 1;
  const period = (rises[count] - rises[0]) / count;
  const regular = rises.slice(1).every((r, i) => Math.abs(r - rises[i] - period) < 0.03 * period);
  const swings = [range(y.slice(starts[0], starts[1])), range(y.slice(starts[count - 1], starts[count]))];
  return regular && Math.abs(swings[0] - swings[1]) < 0.03 * swing ? { swing: swings[1], period } : null;
}
