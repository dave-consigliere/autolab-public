import { characteristic, dcGain, Pid, pidTransfer, Plant, polesStability, series, Stability } from "./loop";
import { cabs, mul, Poly, roots, scale, trim } from "./poly";
import { advance, dot, makeStepper, Stepper, stepResponse, toStateSpace } from "./statespace";

export interface Saturation {
  min: number;
  max: number;
  antiWindup: boolean;
}

export interface Scenario {
  plant: Plant;
  /** null : le procédé seul reçoit l'échelon. */
  pid: Pid | null;
  saturation: Saturation | null;
  disturbance: { time: number; amplitude: number } | null;
  duration: number;
}

export interface TimeResponse {
  t: number[];
  y: number[];
  /** Commande appliquée au procédé (boucle fermée uniquement). */
  u: number[] | null;
  /** La simulation s'arrête avant la fin parce que la sortie diverge. */
  diverged: boolean;
}

/** Au-delà, la courbe est coupée : 1000 fois l'ordre de grandeur attendu en régime établi. */
function divergenceLimit(plant: Plant): number {
  const g = Math.abs(dcGain(plant));
  return 1e3 * (Number.isFinite(g) ? Math.max(1, g) : 1);
}

export const MAX_STEPS = 40000;

export const grid = (duration: number, steps: number): number[] =>
  Array.from({ length: steps + 1 }, (_, i) => (duration * i) / steps);

/** Nombre de pas assez grand pour décrire les oscillations et le début des modes rapides. */
export function stepCount(den: Poly, duration: number, perRadian: number): number {
  const poles = roots(den);
  const wd = Math.max(0, ...poles.map((p) => Math.abs(p.im)));
  const fast = Math.max(0, ...poles.map(cabs));
  const wanted = Math.max(1500, duration * wd * perRadian, Math.min(duration * fast * 4, 12000));
  return Math.ceil(Math.min(MAX_STEPS, wanted));
}

export function simulate(s: Scenario): TimeResponse {
  if (!s.pid) return openLoop(s);
  if (s.plant.delay > s.duration / MAX_STEPS || s.saturation) return closedLoopStepwise(s);
  return closedLoopExact(s);
}

function openLoop({ plant, duration }: Scenario): TimeResponse {
  const t = grid(duration, stepCount(plant.den, duration, 8));
  return cut({ t, y: stepResponse(plant.num, plant.den, t, plant.delay), u: null, diverged: false }, divergenceLimit(plant));
}

/** Boucle linéaire sans retard : solution exacte par superposition consigne + perturbation. */
function closedLoopExact({ plant, pid, disturbance, duration }: Scenario): TimeResponse {
  const c = pidTransfer(pid!);
  const l = series(c, plant);
  const delta = characteristic(l);
  const t = grid(duration, stepCount(delta, duration, 8));
  let y = stepResponse(l.num, delta, t);
  let u = stepResponse(mul(c.num, plant.den), delta, t);
  if (disturbance && disturbance.amplitude !== 0) {
    const { amplitude: d, time } = disturbance;
    const yd = stepResponse(mul(plant.num, c.den), delta, t, time);
    const ud = stepResponse(scale(l.num, -1), delta, t, time);
    y = y.map((v, i) => v + d * yd[i]);
    u = u.map((v, i) => v + d * ud[i]);
  }
  return cut({ t, y, u, diverged: false }, divergenceLimit(plant));
}

/**
 * Boucle avec retard ou saturation. Chaque bloc linéaire avance par un pas exact pour une
 * entrée linéaire par morceaux ; la commande de fin de pas est résolue implicitement.
 */
function closedLoopStepwise({ plant, pid, saturation, disturbance, duration }: Scenario): TimeResponse {
  const { kp, ki, kd, tf } = pid!;
  const delay = plant.delay > duration / MAX_STEPS ? plant.delay : 0;
  const l = series(pidTransfer(pid!), plant);
  const steps = Math.max(
    stepCount(characteristic(l), duration, 20),
    Math.min(MAX_STEPS, Math.ceil((delay ? duration / delay : 0) * 4)),
    4000,
  );
  const times = mesh(duration, Math.min(steps, MAX_STEPS), delay, disturbance?.time ?? null);
  const lo = saturation ? saturation.min : -Infinity;
  const hi = saturation ? saturation.max : Infinity;
  const sat = (v: number) => Math.min(hi, Math.max(lo, v));

  const ss = toStateSpace(plant.num, plant.den);
  const cache = new Map<string, Stepper>();
  const stepper = (h: number) => {
    const key = h.toPrecision(9);
    let st = cache.get(key);
    if (!st) cache.set(key, (st = makeStepper(ss, h)));
    return st;
  };
  const dist = (mid: number) => (disturbance && mid > disturbance.time ? disturbance.amplitude : 0);

  // Historique de u par segments, pour respecter ses discontinuités.
  const u0: number[] = [];
  const u1: number[] = [];
  let seg = 0;
  const delayed = (at: number, mid: number): number => {
    if (mid < 0) return 0;
    while (seg + 1 < u0.length && times[seg + 1] <= mid) seg++;
    const a = times[seg];
    return u0[seg] + ((u1[seg] - u0[seg]) * (at - a)) / (times[seg + 1] - a);
  };

  let x = new Array<number>(ss.n).fill(0);
  let integral = 0;
  let filtered = 0; // e filtrée par 1/(Tf s + 1)
  const t: number[] = [];
  const y: number[] = [];
  const u: number[] = [];
  const limit = divergenceLimit(plant);
  const kdf = kd !== 0 ? kd / tf : 0;

  /** Résout y = a + b·sat(p − q·y), linéaire par morceaux. */
  const solve = (a: number, b: number, p: number, q: number): number => {
    if (b === 0) return a;
    const linear = (a + b * p) / (1 + b * q);
    const v = p - q * linear;
    if (v >= lo && v <= hi) return linear;
    for (const bound of v > hi ? [hi, lo] : [lo, hi]) {
      const candidate = a + b * bound;
      if (sat(p - q * candidate) === bound) return candidate;
    }
    return a + b * sat(v);
  };

  for (let k = 0; k + 1 < times.length; k++) {
    const ta = times[k];
    const tb = times[k + 1];
    const h = tb - ta;
    const mid = (ta + tb) / 2;
    const d = dist(mid);
    const st = stepper(h);

    // Valeurs juste après ta (la consigne ou la perturbation a pu sauter).
    const gain0 = kp + kdf;
    const p0 = gain0 + integral - kdf * filtered;
    let ya: number;
    let va: number;
    if (delay) {
      va = (mid - delay < 0 ? 0 : delayed(ta - delay, mid - delay)) + (mid - delay > (disturbance?.time ?? Infinity) ? disturbance!.amplitude : 0);
      ya = dot(ss.c, x) + ss.d * va;
    } else {
      ya = solve(dot(ss.c, x) + ss.d * d, ss.d, p0, gain0);
      va = NaN;
    }
    const ea = 1 - ya;
    const rawA = p0 - gain0 * ya;
    const ua = sat(rawA);
    if (!delay) va = ua + d;
    t.push(ta);
    y.push(ya);
    u.push(ua);
    if (Math.abs(ya) > limit || !Number.isFinite(ya)) return { t, y, u, diverged: true };

    // Régulateur : intégrale (trapèzes) et filtre de dérivée (pas exact).
    const frozen = saturation?.antiWindup && ((rawA > hi && ki * ea > 0) || (rawA < lo && ki * ea < 0));
    const gi = frozen ? 0 : (ki * h) / 2;
    let f0 = 0;
    let f1 = 0;
    let phi = 1;
    if (kdf !== 0) {
      const r = h / tf;
      phi = Math.exp(-r);
      f1 = r < 1e-5 ? r / 2 : 1 - (1 - phi) / r;
      f0 = 1 - phi - f1;
    }
    const iKnown = integral + gi * (ea + 1);
    const fKnown = phi * filtered + f0 * ea + f1;
    const p1 = kp + kdf + iKnown - kdf * fKnown;
    const q1 = kp + kdf + gi - kdf * f1;

    const xKnown = advance(st, x, va);
    const cg = dot(ss.c, st.g1);
    let yb: number;
    let vb: number;
    if (delay) {
      const dd = mid - delay > (disturbance?.time ?? Infinity) ? disturbance!.amplitude : 0;
      vb = (mid - delay < 0 ? 0 : delayed(tb - delay, mid - delay)) + dd;
      yb = dot(ss.c, xKnown) + (cg + ss.d) * vb;
    } else {
      yb = solve(dot(ss.c, xKnown) + (cg + ss.d) * d, cg + ss.d, p1, q1);
      vb = sat(p1 - q1 * yb) + d;
    }
    u0.push(ua);
    u1.push(sat(p1 - q1 * yb));
    x = xKnown.map((v, i) => v + st.g1[i] * vb);
    integral = iKnown - gi * yb;
    filtered = fKnown - f1 * yb;
  }
  t.push(duration);
  y.push(dot(ss.c, x) + ss.d * (u1.length && !delay ? u1[u1.length - 1] + dist(duration) : 0));
  if (delay && ss.d !== 0) y[y.length - 1] = y[y.length - 2];
  u.push(u1[u1.length - 1]);
  return { t, y, u, diverged: false };
}

/** Grille régulière complétée par les instants où un signal saute. */
function mesh(duration: number, steps: number, delay: number, td: number | null): number[] {
  const h = duration / steps;
  const breaks: number[] = [];
  const starts = td === null ? [0] : [0, td];
  for (const s of starts)
    for (let k = 0; k <= (delay ? 40 : 0); k++) breaks.push(s + k * delay);
  const extra = [...new Set(breaks)].filter((b) => b > 0 && b < duration).sort((a, b) => a - b);
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i <= steps; i++) {
    const g = i === steps ? duration : i * h;
    while (j < extra.length && extra[j] < g - 1e-6 * h) {
      if (out.length === 0 || extra[j] > out[out.length - 1] + 1e-6 * h) out.push(extra[j]);
      j++;
    }
    while (j < extra.length && extra[j] <= g + 1e-6 * h) j++;
    out.push(g);
  }
  return out;
}

export function cut(r: TimeResponse, limit: number): TimeResponse {
  const i = r.y.findIndex((v) => !Number.isFinite(v) || Math.abs(v) > limit);
  if (i < 0) return r;
  const end = Number.isFinite(r.y[i]) ? i + 1 : i;
  return { t: r.t.slice(0, end), y: r.y.slice(0, end), u: r.u?.slice(0, end) ?? null, diverged: true };
}

/** Valeur finale théorique de la sortie hors perturbation, ou null si elle n'existe pas. */
export function finalValue(s: Scenario, stable: boolean): number | null {
  if (!stable) return null;
  if (!s.pid) return dcGain(s.plant);
  const l = series(pidTransfer(s.pid), s.plant);
  const v = dcGain({ num: l.num, den: characteristic(l) });
  if (!s.saturation) return v;
  // La commande d'équilibre doit être réalisable, sinon la sortie se fixe ailleurs.
  const g = dcGain(s.plant);
  if (!Number.isFinite(g)) return v;
  const need = g === 0 ? 0 : v / g;
  const clipped = Math.min(s.saturation.max, Math.max(s.saturation.min, need));
  return clipped === need ? v : clipped * g;
}

/** Durée qui montre le régime transitoire complet. */
export function suggestDuration(s: Scenario): number {
  const c = s.pid ? pidTransfer(s.pid) : null;
  const den = c ? characteristic(series(c, s.plant)) : trim(s.plant.den);
  let span = transientSpan(polesStability(den)) + s.plant.delay * (s.pid ? 6 : 1);
  if (s.disturbance && s.pid && s.disturbance.amplitude !== 0) span = Math.max(span, s.disturbance.time) + span;
  return niceDuration(span);
}

/** Temps nécessaire pour voir le mode le plus lent s'éteindre, ou l'instabilité s'installer. */
export function transientSpan({ poles, verdict }: Stability): number {
  const moving = poles.filter((p) => cabs(p) > 1e-9);
  if (moving.length === 0) return 10;
  if (verdict === "stable") return 5 / Math.min(...moving.map((p) => -p.re));
  const growth = Math.max(...moving.map((p) => p.re));
  const w = Math.max(...moving.map((p) => Math.abs(p.im)));
  if (growth > 1e-9) return Math.min(3.5 / growth, w > 0 ? 60 / w : Infinity);
  return w > 0 ? 40 / w : 5 / Math.min(...moving.map(cabs));
}

export function niceDuration(span: number): number {
  const magnitude = Math.pow(10, Math.floor(Math.log10(span)));
  const nice = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((m) => m * magnitude >= span) ?? 10;
  return Math.min(1000, Math.max(0.01, Number((nice * magnitude).toPrecision(3))));
}
