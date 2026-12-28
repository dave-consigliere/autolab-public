import type { Diagram, DiagramBlock, DiagramSource } from "./diagram";
import type { Stability } from "./loop";
import { cabs, Complex, Poly } from "./poly";
import { MAX_STEPS } from "./simulate";
import { evaluate, guards, held, Mode, Op, portsOf, sideOf } from "./ops";
import { advance, dot, makeStepper, StateSpace, Stepper, toStateSpace } from "./statespace";

/** Valeur d'une source juste après l'instant t si `after`, juste avant sinon. */
function sourceValue(s: DiagramSource, t: number, after: boolean): number {
  const since = t - s.time;
  if (after ? since < -1e-12 : since <= 1e-12) return 0;
  if (s.wave === "ramp") return s.amplitude * Math.max(0, since);
  if (s.wave === "sine") return s.amplitude * Math.sin(s.omega! * since);
  if (s.wave === "pulse") {
    // Un front tombe sur un instant de calcul : l'arrondi ne doit pas le faire passer de l'autre côté.
    const nudge = 1e-9 * s.period!;
    const phase = (since + (after ? nudge : -nudge)) % s.period!;
    return phase < s.duty! * s.period! ? s.amplitude : 0;
  }
  return s.amplitude;
}

interface Part {
  id: string;
  /** Une entrée de l'opération par `port` ; les blocs linéaires additionnent tout sur le port 0. */
  inputs: { from: number; sign: number; port: number }[];
  sources: { source: DiagramSource; sign: number; port: number }[];
  ss: StateSpace;
  x: number[];
  delay: number;
  limits: [number, number] | null;
  op: Op | null;
  ports: number;
  mode: Mode;
  /** Entrée du bloc au début et à la fin de chaque pas, pour relire un signal retardé avec ses sauts. */
  start: number[];
  end: number[];
  segment: number;
}

/** Ordre de calcul des sorties à un instant. Un signal « deviné » coupe chaque boucle instantanée. */
interface Plan {
  order: number[];
  guessed: number[];
}

function planFor(parts: Part[], gains: number[]): Plan {
  const order: number[] = [];
  const guessed = new Set<number>();
  const state = new Array<0 | 1 | 2>(parts.length).fill(0);
  const visit = (i: number) => {
    state[i] = 1;
    const p = parts[i];
    const immediate = !p.delay && (p.op ? held(p.op, p.mode) === null : gains[i] !== 0);
    if (immediate) for (const { from } of p.inputs) {
      if (state[from] === 1) guessed.add(from);
      else if (state[from] === 0) visit(from);
    }
    state[i] = 2;
    order.push(i);
  };
  parts.forEach((_, i) => state[i] === 0 && visit(i));
  return { order, guessed: [...guessed] };
}

/** Résout a·x = b sur place par pivot partiel, ou rend null si la matrice est singulière. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-11) return null;
    [a[c], a[p], b[c], b[p]] = [a[p], a[c], b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      if (f === 0) continue;
      for (let j = c; j < n; j++) a[r][j] -= f * a[c][j];
      b[r] -= f * b[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    for (let j = r + 1; j < n; j++) b[r] -= a[r][j] * b[j];
    b[r] /= a[r][r];
  }
  return b;
}

export type StepwiseIssue =
  /** Un signal dépend instantanément de lui-même. */
  | { type: "algebraic" }
  /** Des blocs logiques se contredisent sans fin au même instant. */
  | { type: "logic" }
  /** Un bloc a rendu une valeur infinie, comme une division par zéro. */
  | { type: "infinite"; id: string; t: number };

export type StepwiseRun = { ok: true; t: number[]; y: number[][] } | { ok: false; issue: StepwiseIssue };

/** Précision, en fraction de pas, de l'instant où un seuil est franchi. */
const EVENT = 1e-6;
/** Seuils datés avec précision ; au-delà, le schéma bat trop vite et le mode ne change plus qu'aux instants de la grille. */
const MAX_EVENTS = 2000;
const MAX_CHATTER = 60;

/**
 * Simule un schéma avec retards, saturations ou opérations. Les blocs linéaires avancent par un pas exact pour une entrée
 * linéaire sur le pas. Les signaux de fin de pas dépendent les uns des autres : une valeur est devinée dans chaque boucle,
 * puis corrigée par la méthode de Newton, exacte du premier coup si tout est linéaire. Les blocs à seuil gardent leur état
 * pendant un pas, et le pas est raccourci pour finir juste après chaque franchissement.
 */
export function simulateStepwise(sources: DiagramSource[], blocks: DiagramBlock[], times: number[], limit: number): StepwiseRun {
  const index = new Map(blocks.map((b, i) => [b.id, i]));
  const bySource = new Map(sources.map((s) => [s.id, s]));
  const parts = blocks.map((b): Part => {
    const ss = toStateSpace(b.h.num, b.h.den);
    const ports = b.op ? portsOf(b.op) : 1;
    const port = (i: DiagramBlock["inputs"][number]) => (b.op ? i.port ?? 0 : 0);
    return {
      id: b.id, ss, x: new Array<number>(ss.n).fill(0), delay: b.delay ?? 0, limits: b.limits ?? null, op: b.op ?? null, ports,
      inputs: b.inputs.filter((i) => index.has(i.from)).map((i) => ({ from: index.get(i.from)!, sign: i.sign, port: port(i) })),
      sources: b.inputs.filter((i) => bySource.has(i.from)).map((i) => ({ source: bySource.get(i.from)!, sign: i.sign, port: port(i) })),
      mode: { bits: new Array<boolean>(ports).fill(false), on: false }, start: [], end: [], segment: 0,
    };
  });
  const n = parts.length;
  const switching = parts.flatMap((p, i) => (p.op && guards(p.op, new Array<number>(p.ports).fill(0), p.mode) ? [i] : []));

  interface Stage { st: Stepper[]; gains: number[]; plan: Plan }
  const stages = new Map<string, Stage>();
  /** Un pas raccourci par un seuil ne resservira pas : seuls les premiers pas rencontrés sont gardés. */
  const stage = (h: number): Stage => {
    const key = h.toPrecision(9);
    const known = stages.get(key);
    if (known) return known;
    const st = parts.map((p) => makeStepper(p.ss, h));
    const gains = parts.map((p, i) => dot(p.ss.c, st[i].g1) + p.ss.d);
    const made = { st, gains, plan: planFor(parts, gains) };
    if (stages.size < 400) stages.set(key, made);
    return made;
  };
  const direct = parts.map((p) => p.ss.d);
  const directPlan = planFor(parts, direct);

  const y = new Array<number>(n).fill(0);
  const guess = new Array<number>(n).fill(0);
  const slope = [0, 0, 0];
  type Signals = { y: number[]; v: number[][] };

  /** Sorties et entrées telles que chaque bloc linéaire donne known + gain·entrée. Null si une boucle instantanée n'a pas de solution. */
  const solve = (known: number[], gains: number[], { order, guessed }: Plan, external: number[][]): Signals | null => {
    const m = guessed.length;
    const at = new Map(guessed.map((g, k) => [g, k]));
    const dy = m ? parts.map(() => new Array<number>(m).fill(0)) : [];
    const v = external.map((e) => [...e]);
    for (let round = 0; ; round++) {
      for (const i of order) {
        const p = parts[i];
        const input = v[i];
        for (let k = 0; k < p.ports; k++) input[k] = external[i][k];
        for (const { from, sign, port } of p.inputs) input[port] += sign * (at.has(from) ? guess[from] : y[from]);
        if (p.delay) y[i] = known[i];
        else if (p.op) y[i] = evaluate(p.op, input, p.mode, slope);
        else if (p.limits) {
          const [lo, hi] = p.limits;
          y[i] = Math.min(hi, Math.max(lo, input[0]));
          slope[0] = input[0] > lo && input[0] < hi ? 1 : 0;
        } else {
          y[i] = known[i] + gains[i] * input[0];
          slope[0] = gains[i];
        }
        if (m === 0) continue;
        dy[i].fill(0);
        if (p.delay || (p.op && held(p.op, p.mode) !== null)) continue;
        for (const { from, sign, port } of p.inputs) {
          const k = at.get(from);
          const f = sign * slope[port];
          if (f === 0) continue;
          if (k !== undefined) dy[i][k] += f;
          else for (let j = 0; j < m; j++) dy[i][j] += f * dy[from][j];
        }
      }
      const gaps = guessed.map((g) => y[g] - guess[g]);
      const size = guessed.reduce((s, g) => Math.max(s, Math.abs(guess[g])), 1);
      const worst = gaps.reduce((s, r) => Math.max(s, Math.abs(r)), 0);
      if (worst <= 1e-11 * size || !Number.isFinite(worst)) break;
      if (round > 60) {
        if (worst <= 1e-6 * size) break;
        return null;
      }
      const step = solveLinear(guessed.map((g, r) => dy[g].map((d, k) => (r === k ? 1 : 0) - d)), gaps);
      if (!step) return null;
      // Une boucle à coins peut faire hésiter Newton entre deux zones : des pas plus courts la départagent.
      const damping = round < 15 ? 1 : 0.5;
      guessed.forEach((g, k) => (guess[g] += damping * step[k]));
    }
    // Un bloc à seuil peut passer avant ceux qu'il écoute : ses entrées sont relues à la fin.
    for (const i of order) {
      const p = parts[i];
      for (let k = 0; k < p.ports; k++) v[i][k] = external[i][k];
      for (const { from, sign, port } of p.inputs) v[i][port] += sign * y[from];
      guess[i] = y[i];
    }
    return { y: [...y], v };
  };

  const externalAt = (t: number, after: boolean) => parts.map((p) => {
    const e = new Array<number>(p.ports).fill(0);
    for (const { source, sign, port } of p.sources) e[port] += sign * sourceValue(source, t, after);
    return e;
  });

  const t: number[] = [];
  const out: number[][] = blocks.map(() => []);
  const past = (p: Part, at: number, mid: number): number => {
    if (mid < 0) return 0;
    while (p.segment + 1 < p.start.length && t[p.segment + 1] <= mid) p.segment++;
    while (p.segment > 0 && t[p.segment] > mid) p.segment--;
    const k = p.segment;
    return p.start[k] + ((p.end[k] - p.start[k]) * (at - t[k])) / ((t[k + 1] ?? now) - t[k]);
  };
  let now = 0;

  /** Seuils franchis par rapport au mode en cours. */
  const crossed = ({ v }: Signals): { i: number; k: number; g: number }[] => {
    const found: { i: number; k: number; g: number }[] = [];
    for (const i of switching) {
      const { op, mode } = parts[i];
      guards(op!, v[i], mode)!.forEach((g, k) => sideOf(op!, g, mode) !== mode.bits[k] && found.push({ i, k, g }));
    }
    return found;
  };

  /** Signaux au début d'un pas, une fois tous les blocs à seuil d'accord. Les mémoires passent en dernier : elles ignorent les états transitoires. */
  const settle = (known: number[], external: number[][]): Signals | StepwiseIssue => {
    for (let round = 0; round <= 4 * switching.length + 8; round++) {
      const s = solve(known, direct, directPlan, external);
      if (!s) return { type: "algebraic" };
      const all = crossed(s);
      const memory = (i: number) => parts[i].op!.type === "latch" || parts[i].op!.type === "relay";
      const combinational = all.filter(({ i }) => !memory(i));
      const change = combinational.length ? combinational : all;
      if (change.length === 0) return s;
      for (const { i, k } of change) parts[i].mode.bits[k] = !parts[i].mode.bits[k];
      for (const i of new Set(change.map((c) => c.i))) {
        const { op, mode } = parts[i];
        if (op!.type === "latch") mode.on = mode.bits[1] ? false : mode.bits[0] || mode.on;
      }
    }
    return { type: "logic" };
  };

  const record = (at: number, values: number[]) => {
    t.push(at);
    values.forEach((v, i) => out[i].push(v));
    return values.every((v) => Number.isFinite(v) && Math.abs(v) <= limit);
  };
  const cutShort = (at: number): StepwiseRun => {
    const infinite = directPlan.order.find((i) => parts[i].op?.type === "divide" && !Number.isFinite(out[i][out[i].length - 1]));
    return infinite === undefined ? { ok: true, t, y: out } : { ok: false, issue: { type: "infinite", id: parts[infinite].id, t: at } };
  };

  const delays = [...new Set(parts.flatMap((p) => (p.delay ? [p.delay] : [])))];
  /** Un saut produit en cours de route ressort des retards plus tard : la grille s'y arrête aussi. */
  let echoes: number[] = [];
  const last = times[times.length - 1];
  const tiny = 1e-6 * (last / (times.length - 1));
  let events = 0;
  let chatter = 0;
  let next = 1;
  while (now < last) {
    const ta = now;
    while (times[next] <= ta + tiny && next < times.length - 1) next++;
    const before = externalAt(ta, true);
    const a = settle(parts.map((p) => (p.delay ? past(p, ta - p.delay, ta - p.delay + tiny / 2) : dot(p.ss.c, p.x))), before);
    if ("type" in a) return { ok: false, issue: a };
    if (!record(ta, a.y)) return cutShort(ta);

    echoes = echoes.filter((e) => e > ta + tiny);
    const target = Math.min(times[next], ...echoes);
    let whole = target - ta;
    const tryStep = (h: number, tb: number) => {
      const s = stage(h);
      const mid = ta + h / 2;
      now = tb;
      const ahead = parts.map((p, i) => advance(s.st[i], p.x, a.v[i][0]));
      const known = parts.map((p, i) => (p.delay ? past(p, tb - p.delay, mid - p.delay) : dot(p.ss.c, ahead[i])));
      const b = solve(known, s.gains, s.plan, externalAt(tb, false));
      return b && { ...b, tb, x: ahead.map((q, i) => q.map((v, j) => v + s.st[i].g1[j] * b.v[i][0])) };
    };
    let b = tryStep(whole, target);
    // Près d'une explosion en temps fini, la fin d'un pas trop long n'a pas de solution.
    for (let part = 0.5; !b && part > EVENT; part /= 2) b = tryStep(whole * part, ta + whole * part);
    if (!b) return { ok: true, t, y: out };

    whole = b.tb - ta;

    const wants = switching.length ? crossed(b) : [];
    if (wants.length && events < MAX_EVENTS && chatter < MAX_CHATTER) {
      // Fausse position sur l'instant du premier franchissement, toujours encadré par [lo, hi].
      const guardAt = (s: Signals) => new Map(switching.flatMap((i) => guards(parts[i].op!, s.v[i], parts[i].mode)!.map((g, k) => [`${i}:${k}`, g] as const)));
      let [lo, hi] = [0, 1];
      let low = guardAt(a);
      let change = wants;
      for (let i = 0; i < 24 && hi - lo > EVENT; i++) {
        const shares = change.map(({ i: q, k, g }) => {
          const g0 = Math.abs(low.get(`${q}:${k}`)!);
          return g0 / (g0 + Math.abs(g) || 1);
        });
        const share = i > 8 ? 0.5 : Math.min(...shares);
        const x = Math.min(hi - EVENT / 2, Math.max(lo + EVENT / 2, lo + (hi - lo) * share));
        const trial = tryStep(whole * x, ta + whole * x);
        if (!trial) break;
        const found = crossed(trial);
        if (found.length) [hi, change, b] = [x, found, trial];
        else [lo, low] = [x, guardAt(trial)];
      }
      events++;
      chatter = hi < 1e-3 ? chatter + 1 : chatter;
      if (echoes.length < 200) delays.forEach((d) => b!.tb + d < last - tiny && echoes.push(b!.tb + d));
    }
    now = b.tb;
    parts.forEach((p, i) => {
      p.x = b.x[i];
      if (p.delay) {
        p.start.push(a.v[i][0]);
        p.end.push(b.v[i][0]);
      }
    });
    if (now >= last) {
      // Le dernier point montre aussi un seuil franchi tout à la fin.
      if (!record(last, b.y)) return cutShort(last);
    }
  }
  return { ok: true, t, y: out };
}

/** Grille régulière complétée par les instants où un signal peut sauter, retards successifs compris. */
export function breakGrid({ sources, blocks }: Pick<Diagram, "sources" | "blocks">, duration: number, steps: number): number[] {
  const delays = [...new Set(blocks.flatMap((b) => (b.delay ? [b.delay] : [])))];
  const h = duration / steps;
  const jumps = new Set(sources.map((s) => s.time).concat(0));
  for (const { wave, time, period, duty } of sources) {
    if (wave === "pulse") for (let at = time; at < duration; at += period!) jumps.add(at).add(at + duty! * period!);
  }
  // Les échos des fronts nombreux dans les retards suivent la grille ordinaire.
  const echoes = Math.max(160, 2 * jumps.size);
  for (const at of jumps) {
    if (jumps.size > echoes) break;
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
