import { Matrix, matmul, zeros } from "./linalg";
import { Pid, Plant, TransferFunction } from "./loop";
import { add, cabs, cdiv, cmul, Complex, cx, evalComplex, mul, Poly, roots, scale, trim } from "./poly";
import { StepMetrics, stepMetrics } from "./metrics";
import { finalValue, Scenario, TimeResponse } from "./simulate";
import { dot, makeStepper, StateSpace, Stepper, toStateSpace } from "./statespace";

/** Façon d'écrire l'intégrale et la dérivée sur une période. */
export type Discretization = "tustin" | "backward" | "forward";

export interface Sampling {
  /** Période d'échantillonnage, en secondes. */
  period: number;
  method: Discretization;
  /** La commande calculée ne sort qu'à la mesure suivante. */
  late: boolean;
}

/** Poids de la mesure la plus récente dans l'intégrale. */
export const WEIGHT: Record<Discretization, number> = { tustin: 0.5, backward: 1, forward: 0 };

/** Procédé vu par le calculateur : bloqueur d'ordre zéro, procédé, puis mesure. */
export interface SampledPlant {
  /** G(z) sans ses retards entiers. */
  g: TransferFunction;
  /** Nombre de périodes entières de retard, en plus de celle du bloqueur. */
  lag: number;
  ss: StateSpace;
  phi: Matrix;
  /** Effet de la commande précédente et de la nouvelle, quand le retard tombe entre deux mesures. */
  before: number[];
  after: number[];
}

const held = (s: Stepper) => s.g0.map((v, i) => v + s.g1[i]);

export function samplePlant(plant: Plant, period: number): SampledPlant {
  const ss = toStateSpace(plant.num, plant.den);
  let lag = Math.floor(plant.delay / period);
  let part = plant.delay / period - lag;
  if (part > 1 - 1e-9) [lag, part] = [lag + 1, 0];
  const { phi } = makeStepper(ss, period);
  const end = makeStepper(ss, (1 - part) * period);
  const after = held(end);
  const before = part > 1e-9 ? end.phi.map((row) => dot(row, held(makeStepper(ss, part * period)))) : after.map(() => 0);

  // c·adj(zI − Φ) par l'algorithme de Faddeev et Le Verrier.
  const n = ss.n;
  const den: Poly = [1];
  const rows: number[][] = [];
  let m: Matrix = zeros(n, n).map((row, i) => row.map((_, j) => (i === j ? 1 : 0)));
  for (let k = 1; k <= n; k++) {
    rows.push(m[0].map((_, j) => ss.c.reduce((s, c, i) => s + c * m[i][j], 0)));
    const next = matmul(phi, m);
    const a = -next.reduce((s, row, i) => s + row[i], 0) / k;
    den.push(a);
    m = next.map((row, i) => row.map((v, j) => (i === j ? v + a : v)));
  }
  const through = (g: number[]): Poly => (n === 0 ? [0] : rows.map((r) => dot(r, g)));
  const size = Math.max(...den.map(Math.abs));
  const clean = (p: Poly) => {
    const top = Math.max(...p.map(Math.abs));
    return p.map((v) => (Math.abs(v) < 1e-12 * Math.max(top, 1e-300) ? 0 : v));
  };
  let g: TransferFunction = { num: through(after), den };
  // Une mesure précède toujours la commande calculée à partir d'elle : un gain direct agit une période plus tard.
  if (part > 1e-9 || ss.d !== 0) {
    g = { num: add(add(mul(through(after), [1, 0]), through(before)), scale(den, ss.d)), den: mul(den, [1, 0]) };
  }
  return { g: { num: trim(clean(g.num)), den: g.den.map((v) => (Math.abs(v) < 1e-14 * size ? 0 : v)) }, lag, ss, phi, before, after };
}

/** C(z), avec la même écriture que le programme embarqué. */
export function samplePid({ kp, ki, kd, tf }: Pid, period: number, method: Discretization): TransferFunction {
  const a = WEIGHT[method];
  let num: Poly = [kp];
  let den: Poly = [1];
  if (ki !== 0) {
    num = add(mul(num, [1, -1]), [ki * period * a, ki * period * (1 - a)]);
    den = [1, -1];
  }
  if (kd !== 0) {
    const lag = [tf + a * period, -(tf - (1 - a) * period)];
    num = add(mul(num, lag), mul([kd, -kd], den));
    den = mul(den, lag);
    num = scale(num, 1 / lag[0]);
    den = scale(den, 1 / lag[0]);
  }
  return { num: trim(num), den };
}

/** État du PID numérique entre deux mesures. */
interface Memory {
  integral: number;
  derivative: number;
  error: number;
}

/** Une période du PID, sans limite de commande. */
function advancePid({ kp, ki, kd, tf }: Pid, { period: T, method }: Sampling, m: Memory, e: number): { raw: number; next: Memory } {
  const a = WEIGHT[method];
  const integral = m.integral + ki * T * (a * e + (1 - a) * m.error);
  const derivative = kd === 0 ? 0 : ((tf - (1 - a) * T) * m.derivative + kd * (e - m.error)) / (tf + a * T);
  return { raw: kp * e + integral + derivative, next: { integral, derivative, error: e } };
}

/** Le retard de calcul s'ajoute à celui du procédé. */
const withLateness = (plant: Plant, s: Sampling): Plant => (s.late ? { ...plant, delay: plant.delay + s.period } : plant);

/** Matrice qui fait passer la boucle d'une mesure à la suivante, consigne nulle. */
function loopMatrix(plant: Plant, pid: Pid, sampling: Sampling): Matrix {
  const p = samplePlant(withLateness(plant, sampling), sampling.period);
  const n = p.ss.n;
  const past = p.lag + 1; // commandes encore en chemin, la plus récente d'abord
  const step = (s: number[]): number[] => {
    const x = s.slice(0, n);
    const u = s.slice(n, n + past);
    const [integral, derivative, error] = s.slice(n + past);
    const y = dot(p.ss.c, x) + p.ss.d * u[past - 1];
    const { raw, next } = advancePid(pid, sampling, { integral, derivative, error }, -y);
    const line = [raw, ...u];
    return [
      ...p.phi.map((row, i) => dot(row, x) + p.before[i] * line[past] + p.after[i] * line[past - 1]),
      ...line.slice(0, past), next.integral, next.derivative, next.error,
    ];
  };
  const size = n + past + 3;
  const columns = Array.from({ length: size }, (_, j) => step(Array.from({ length: size }, (_, i) => (i === j ? 1 : 0))));
  // Sans action intégrale, sa mémoire ne participe pas à la boucle.
  const keep = Array.from({ length: size }, (_, i) => i).filter((i) => i !== n + past || pid.ki !== 0);
  return keep.map((i) => keep.map((j) => columns[j][i]));
}

/** Plus grand module des valeurs propres, par élévations au carré successives. */
export function spectralRadius(a: Matrix): number {
  let m = a;
  let log = 0;
  let power = 1;
  for (let k = 0; k < 18; k++) {
    const size = Math.max(...m.flat().map(Math.abs));
    if (!(size > 0)) return 0;
    if (!Number.isFinite(size)) return Infinity;
    log += Math.log(size) / power;
    m = matmul(m.map((r) => r.map((v) => v / size)), m.map((r) => r.map((v) => v / size)));
    power *= 2;
  }
  const last = Math.max(...m.flat().map(Math.abs));
  return last > 0 ? Math.exp(log + Math.log(last) / power) : 0;
}

/** La boucle numérique est stable quand ce rayon reste inférieur à 1. */
export const loopRadius = (plant: Plant, pid: Pid, sampling: Sampling): number => spectralRadius(loopMatrix(plant, pid, sampling));

/** Au-delà, les pôles ne sont plus calculés un à un. */
const MAX_POLES = 40;
export const MAX_SAMPLES = 6000;

export interface SampledAnalysis {
  g: TransferFunction;
  lag: number;
  c: TransferFunction;
  radius: number;
  stable: boolean;
  /** Pôles de la boucle fermée, ou null s'ils sont trop nombreux. */
  poles: Complex[] | null;
  phaseMargin: { w: number; value: number } | null;
  time: TimeResponse;
  metrics: StepMetrics;
}

/** Réponse de L(z) à la pulsation w. */
function openAt(g: TransferFunction, c: TransferFunction, lag: number, wT: number): Complex {
  const z = cx(Math.cos(wT), Math.sin(wT));
  const h = cmul(cdiv(evalComplex(g.num, z), evalComplex(g.den, z)), cdiv(evalComplex(c.num, z), evalComplex(c.den, z)));
  return cmul(h, cx(Math.cos(lag * wT), -Math.sin(lag * wT)));
}

function phaseMargin(g: TransferFunction, c: TransferFunction, lag: number, period: number): SampledAnalysis["phaseMargin"] {
  let best: SampledAnalysis["phaseMargin"] = null;
  const log = (w: number) => Math.log(cabs(openAt(g, c, lag, w)));
  const grid = Array.from({ length: 700 }, (_, i) => Math.PI * Math.pow(10, -6 * (1 - i / 699)));
  let before = log(grid[0]);
  for (let i = 1; i < grid.length; i++) {
    const now = log(grid[i]);
    if (before * now < 0) {
      let [lo, hi] = [grid[i - 1], grid[i]];
      for (let k = 0; k < 50; k++) {
        const m = (lo + hi) / 2;
        if (log(m) * before > 0) lo = m;
        else hi = m;
      }
      const v = openAt(g, c, lag, lo);
      // Angle entre L et −1, entre −180° et 180°.
      const value = (Math.atan2(-v.im, -v.re) * 180) / Math.PI;
      if (!best || Math.abs(value) < Math.abs(best.value)) best = { w: lo / period, value };
    }
    before = now;
  }
  return best;
}

/** Erreur à montrer si cette période ne peut pas être simulée, sinon null. */
export function checkSampling({ plant, duration }: Scenario, { period }: Sampling): string | null {
  if (!(period > 0) || !Number.isFinite(period)) return "La période doit être strictement positive.";
  if (duration / period > MAX_SAMPLES) return "Cette période est trop petite pour la durée affichée.";
  if (plant.delay / period > 150) return "Cette période est trop petite devant le retard du système.";
  return null;
}

export function analyseSampled(scenario: Scenario & { pid: Pid }, sampling: Sampling): SampledAnalysis {
  const { plant, pid } = scenario;
  const { g, lag } = samplePlant(withLateness(plant, sampling), sampling.period);
  const c = samplePid(pid, sampling.period, sampling.method);
  const radius = loopRadius(plant, pid, sampling);
  const den = add(mul(mul(g.den, c.den), [1, ...new Array<number>(lag).fill(0)]), mul(g.num, c.num));
  const stable = radius < 1 - 1e-6;
  const time = simulateSampled(scenario, sampling);
  const { disturbance } = scenario;
  return {
    g, lag, c, radius, stable, time,
    poles: den.length - 1 <= MAX_POLES ? roots(den) : null,
    phaseMargin: phaseMargin(g, c, lag, sampling.period),
    metrics: stepMetrics(time, finalValue(scenario, stable), disturbance?.amplitude ? disturbance.time : Infinity),
  };
}

/**
 * Boucle réelle : le calculateur mesure à chaque période et tient sa commande, le procédé évolue
 * en continu. Entre deux événements l'entrée est constante, le calcul est donc exact.
 */
export function simulateSampled({ plant, pid, saturation, disturbance, duration }: Scenario & { pid: Pid }, sampling: Sampling): TimeResponse {
  const { period: T, late } = sampling;
  const ss = toStateSpace(plant.num, plant.den);
  const lo = saturation?.min ?? -Infinity;
  const hi = saturation?.max ?? Infinity;
  const travel = plant.delay + (late ? T : 0);
  const samples = Math.floor(duration / T + 1e-9);
  const fine = Math.max(1, Math.ceil(1200 / Math.max(1, samples)));
  const tiny = 1e-9 * T;

  // Instants utiles : mesures, arrivées d'une commande au procédé, perturbation et points du tracé.
  const at = new Set<number>([duration]);
  for (let k = 0; k <= samples; k++) {
    for (let j = 0; j < fine; j++) at.add((k + j / fine) * T);
    at.add(k * T + travel);
  }
  if (disturbance) at.add(disturbance.time + plant.delay);
  const events = [...at].filter((v) => v <= duration + tiny).sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > tiny);

  const steppers = new Map<string, { phi: Matrix; g: number[] }>();
  const block = (h: number) => {
    const key = h.toPrecision(8);
    let b = steppers.get(key);
    if (!b) {
      const s = makeStepper(ss, h);
      steppers.set(key, (b = { phi: s.phi, g: held(s) }));
    }
    return b;
  };
  const g = dcSize(plant);
  const limit = 1e3 * Math.max(1, g);
  const commands: number[] = [];
  let x = new Array<number>(ss.n).fill(0);
  let memory: Memory = { integral: 0, derivative: 0, error: 0 };
  let input = 0;
  const out: TimeResponse = { t: [], y: [], u: [], diverged: false };
  for (let i = 0; i < events.length; i++) {
    const t = events[i];
    const k = Math.round(t / T);
    const y = dot(ss.c, x) + ss.d * input;
    if (k === commands.length && Math.abs(t - k * T) <= tiny) {
      const { raw, next } = advancePid(pid, sampling, memory, 1 - y);
      let u = raw;
      const pushing = (raw > hi && pid.ki * (1 - y) > 0) || (raw < lo && pid.ki * (1 - y) < 0);
      if (saturation?.antiWindup && pushing) {
        u -= next.integral - memory.integral;
        next.integral = memory.integral;
      }
      memory = next;
      commands.push(Math.min(hi, Math.max(lo, u)));
    }
    // La commande visible est celle qui sort du calculateur.
    const shown = commands.length - 1 - (late ? 1 : 0);
    out.t.push(t);
    out.y.push(y);
    out.u!.push(shown < 0 ? 0 : commands[shown]);
    if (!Number.isFinite(y) || Math.abs(y) > limit) return { ...out, diverged: true };
    if (i + 1 === events.length) break;
    const middle = (t + events[i + 1]) / 2;
    const active = Math.floor((middle - travel) / T);
    input = (active < 0 ? 0 : commands[active]) + (disturbance && middle - plant.delay > disturbance.time ? disturbance.amplitude : 0);
    const b = block(events[i + 1] - t);
    x = b.phi.map((row, r) => dot(row, x) + b.g[r] * input);
  }
  return out;
}

function dcSize({ num, den }: Plant): number {
  const v = Math.abs(num[num.length - 1] / den[den.length - 1]);
  return Number.isFinite(v) ? v : 1;
}

/**
 * Plus petite période qui rend la boucle instable, cherchée entre `from` et `to`.
 * `null` : la boucle reste stable jusqu'à `to`. Si elle est déjà instable à `from`, rend `from`.
 */
export function periodLimit(plant: Plant, pid: Pid, sampling: Omit<Sampling, "period">, from: number, to: number): number | null {
  const stable = (period: number) => loopRadius(plant, pid, { ...sampling, period }) < 1 - 1e-6;
  if (!stable(from)) return from;
  const steps = 48;
  let last = from;
  for (let i = 1; i <= steps; i++) {
    const period = from * Math.pow(to / from, i / steps);
    if (!stable(period)) {
      let [lo, hi] = [last, period];
      for (let k = 0; k < 30; k++) {
        const m = (lo + hi) / 2;
        if (stable(m)) lo = m;
        else hi = m;
      }
      return lo;
    }
    last = period;
  }
  return null;
}
