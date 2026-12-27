import { dcGain, polesStability, Stability, TransferFunction } from "./loop";
import { StepMetrics, stepMetrics } from "./metrics";
import { degree, isZero, Poly, trim } from "./poly";
import { cut, grid, niceDuration, stepCount, TimeResponse, transientSpan } from "./simulate";
import { stepResponse } from "./statespace";

/** Échelon émis par un bloc source. */
export interface DiagramSource {
  id: string;
  amplitude: number;
  time: number;
  /** Une consigne sert de référence aux mesures, une perturbation les interrompt. */
  role: "reference" | "disturbance";
}

/** Bloc linéaire : sortie = H(s) × somme signée des entrées. */
export interface DiagramBlock {
  id: string;
  h: TransferFunction;
  inputs: { from: string; sign: 1 | -1 }[];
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
  /** Transfert de chaque source vers cette sortie. */
  transfers: { source: string; h: TransferFunction }[];
}

export type DiagramResult =
  | { ok: true; duration: number; stability: Stability; probes: ProbeResult[] }
  | { ok: false; error: string };

export const MAX_DIAGRAM_ORDER = 20;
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

/**
 * Simule un schéma linéaire quelconque, boucles comprises. `duration` null : durée choisie
 * d'après les pôles du schéma complet.
 */
export function simulateDiagram({ sources, blocks: all, probes }: Diagram, duration: number | null): DiagramResult {
  const byId = new Map(all.map((b) => [b.id, b]));
  const blocks = upstream(byId, probes);
  if (blocks.length > MAX_BLOCKS) return { ok: false, error: `Le schéma dépasse ${MAX_BLOCKS} blocs reliés.` };
  if (order(blocks) > MAX_DIAGRAM_ORDER) return { ok: false, error: `L'ordre total du schéma dépasse ${MAX_DIAGRAM_ORDER}.` };
  const characteristic = determinant(equations(blocks));
  if (isZero(characteristic) || degree(characteristic) < order(blocks)) {
    return { ok: false, error: "Boucle algébrique : un signal dépend instantanément de lui-même. Ajoutez un bloc dynamique dans la boucle ou modifiez un gain." };
  }
  const stability = polesStability(characteristic);
  const reached = new Set(blocks.flatMap((b) => b.inputs.map((i) => i.from)));
  const active = sources.filter((s) => reached.has(s.id) && s.amplitude !== 0);
  const last = Math.max(0, ...active.map((s) => s.time));
  const span = transientSpan(stability);
  const T = duration ?? niceDuration(last > 0 ? Math.max(span, last) + span : span);

  const t = grid(T, stepCount(characteristic, T, 8));

  const results = probes.map((id): ProbeResult => {
    // Chaque sortie n'est calculée qu'avec les blocs dont elle dépend : un mode étranger ne la bruite pas.
    const own = upstream(byId, [id]);
    const den = determinant(equations(own));
    const transfers = sources.map((s) => ({ source: s.id, h: transferTo(own, id, s.id, den) }));
    const y = new Array<number>(t.length).fill(0);
    let scale = 1;
    let final = 0;
    sources.forEach((s, k) => {
      const { h } = transfers[k];
      if (s.amplitude === 0 || isZero(h.num)) return;
      stepResponse(h.num, h.den, t, s.time).forEach((v, i) => (y[i] += s.amplitude * v));
      const dc = dcGain(h) * s.amplitude;
      if (Number.isFinite(dc)) scale = Math.max(scale, Math.abs(dc));
      if (s.role === "reference") final += dc;
    });
    const time = cut({ t, y, u: null, diverged: false }, 1e3 * scale);
    const hit = sources.filter((s, k) => s.role === "disturbance" && s.amplitude !== 0 && !isZero(transfers[k].h.num));
    const stable = polesStability(den).verdict === "stable";
    return { id, time, transfers, metrics: stepMetrics(time, stable ? final : null, Math.min(Infinity, ...hit.map((s) => s.time))) };
  });
  return { ok: true, duration: T, stability, probes: results };
}
