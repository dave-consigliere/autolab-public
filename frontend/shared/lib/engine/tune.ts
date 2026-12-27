import { closedLoopStability, characteristic, dcGain, Pid, pidTransfer, Plant, series, TransferFunction } from "./loop";
import { stepMetrics } from "./metrics";
import { minimize } from "./minimize";
import { cabs, cdiv, cmul, Complex, cx, evalComplex, mul, Poly, roots } from "./poly";
import { simulate } from "./simulate";
import { dot, makeStepper, stepResponse, toStateSpace } from "./statespace";

export type Priority = "soft" | "balanced" | "fast";
export type Controller = "PI" | "PID";

export interface TuneRequest {
  plant: Plant;
  controller: Controller;
  priority: Priority;
  /** Limites réelles de la commande, si elles sont connues. */
  limits: { min: number; max: number } | null;
}

export interface Tuning {
  pid: Pid;
  /** Pulsation de coupure et marge de phase imposées, d'où viennent les gains. */
  wc: number;
  phaseMargin: number;
  /** G(jωc), retard compris. */
  g: Complex;
  /** Rapport Td / Ti et nombre N du filtre, pour un PID. */
  ratio: number;
  n: number;
  /** Plus courte distance entre le lieu de Nyquist et le point −1. */
  distance: number;
  /** Temps de réponse à 5 % de la boucle ainsi réglée. */
  settling: number;
}

/** Exigences de chaque priorité. `effort` : commande maximale, rapportée à la commande finale. */
const DEMANDS: Record<Priority, { distance: number; overshoot: number; n: number; effort: Record<Controller, number> }> = {
  soft: { distance: 1 / 1.3, overshoot: 1, n: 5, effort: { PI: 1.5, PID: 5 } },
  balanced: { distance: 1 / 1.6, overshoot: 4, n: 8, effort: { PI: 3, PID: 12 } },
  fast: { distance: 1 / 2, overshoot: 4, n: 10, effort: { PI: 6, PID: 25 } },
};

const RAD = 180 / Math.PI;

function response(plant: Plant, w: number): Complex {
  const g = cdiv(evalComplex(plant.num, cx(0, w)), evalComplex(plant.den, cx(0, w)));
  return cmul(g, cx(Math.cos(w * plant.delay), -Math.sin(w * plant.delay)));
}

/** Régulateur de gain 1 à la pulsation ω, avec x = ω·Ti. */
const shapeAt = (x: number, ratio: number, n: number): Complex => {
  const d = ratio * x;
  const q = 1 + (d / n) ** 2;
  return cx(1 + (d * d) / n / q, -1 / x + d / q);
};

/** Gains qui donnent exactement la marge de phase voulue à ωc, ou null si ce régulateur ne le peut pas. */
export function pidFor(plant: Plant, wc: number, phaseMargin: number, ratio: number, n: number): Pid | null {
  const g = response(plant, wc);
  if (!(cabs(g) > 0) || !Number.isFinite(cabs(g))) return null;
  // C(jωc) = −e^{jφm} / G(jωc)
  const c = cdiv(cx(-Math.cos(phaseMargin / RAD), -Math.sin(phaseMargin / RAD)), g);
  let lo = Math.log(1e-3);
  let hi = Math.log(ratio > 0 ? Math.sqrt(n) / ratio : 1e3);
  const angle = (l: number) => {
    const s = shapeAt(Math.exp(l), ratio, n);
    return Math.atan2(s.im, s.re);
  };
  // Un procédé à gain négatif demande des gains négatifs : un seul des deux signes est atteignable.
  const [bottom, top] = [angle(lo), angle(hi)];
  const sign = [1, -1].find((k) => {
    const v = Math.atan2(k * c.im, k * c.re);
    return v > bottom && v < top;
  });
  if (!sign) return null;
  const target = Math.atan2(sign * c.im, sign * c.re);
  for (let i = 0; i < 45; i++) {
    const m = (lo + hi) / 2;
    if (angle(m) < target) lo = m;
    else hi = m;
  }
  const x = Math.exp((lo + hi) / 2);
  const kp = (sign * cabs(c)) / cabs(shapeAt(x, ratio, n));
  const ti = x / wc;
  const td = ratio * ti;
  return { kp, ki: kp / ti, kd: kp * td, tf: ratio > 0 ? td / n : 0.05 };
}

/** Approximation de Padé d'un retard court devant la boucle. */
function rational({ num, den, delay: L }: Plant): { num: Poly; den: Poly } {
  if (L <= 0) return { num, den };
  const p = (s: number) => [(s * L ** 3) / 120, (L * L) / 10, (s * L) / 2, 1];
  return { num: mul(num, p(-1)), den: mul(den, p(1)) };
}

interface Trial {
  t: number[];
  y: number[];
  /** Plus grande commande, en valeur absolue. */
  peak: number;
}

/** Réponse de la boucle quand le retard compte : la commande y agit exactement L secondes plus tard. */
function delayedLoop(plant: Plant, { kp, ki, kd, tf }: Pid, duration: number): Trial {
  const wanted = Math.max(duration / 4000, Math.min(duration / 600, plant.delay / 20, kd ? tf / 3 : Infinity));
  const lag = Math.max(1, Math.round(plant.delay / wanted));
  const h = plant.delay / lag;
  const steps = Math.ceil(duration / h);
  const ss = toStateSpace(plant.num, plant.den);
  const st = makeStepper(ss, h);
  const g = st.g0.map((v, i) => v + st.g1[i]);
  const phi = kd ? Math.exp(-h / tf) : 0;
  const u = new Float64Array(steps + 1);
  const out: Trial = { t: [], y: [], peak: 0 };
  let x = new Array<number>(ss.n).fill(0);
  let integral = 0;
  let filtered = 0;
  for (let k = 0; k <= steps; k++) {
    const input = k < lag ? 0 : u[k - lag];
    const y = dot(ss.c, x) + ss.d * input;
    const e = 1 - y;
    u[k] = kp * e + integral + (kd ? (kd / tf) * (e - filtered) : 0);
    integral += ki * h * e;
    filtered = phi * filtered + (1 - phi) * e;
    out.t.push(k * h);
    out.y.push(y);
    out.peak = Math.max(out.peak, Math.abs(u[k]));
    x = st.phi.map((row, i) => dot(row, x) + g[i] * input);
  }
  return out;
}

function linearLoop(c: TransferFunction, plant: TransferFunction, duration: number): Trial {
  const t = Array.from({ length: 401 }, (_, i) => (duration * i) / 400);
  const l = series(c, plant);
  const delta = characteristic(l);
  const u = stepResponse(mul(c.num, plant.den), delta, t);
  return { t, y: stepResponse(l.num, delta, t), peak: u.reduce((s, v) => Math.max(s, Math.abs(v)), 0) };
}

/** Pulsations typiques du procédé, pour situer la recherche. */
function speeds(plant: Plant): number[] {
  const w = [...roots(plant.den), ...roots(plant.num)].map(cabs).filter((v) => v > 1e-9);
  if (plant.delay > 0) w.push(1 / plant.delay);
  return w.length ? w : [1];
}

const GRID = Array.from({ length: 160 }, (_, i) => Math.pow(10, -2 + (4 * i) / 159));

/**
 * Règle un PI ou un PID en imposant une pulsation de coupure et une marge de phase. Parmi les
 * couples qui restent assez loin du point −1, on garde celui dont la réponse est la plus rapide
 * sans dépasser le dépassement ni la commande autorisés.
 */
export function tune(request: TuneRequest): Tuning | null {
  // Un procédé difficile à stabiliser demande une dérivée moins filtrée.
  const found = search(request, DEMANDS[request.priority].n) ?? (request.controller === "PID" ? search(request, 20) : null);
  if (request.priority !== "fast") return found;
  // Un long retard borne la vitesse : pousser la commande ne fait alors qu'ajouter des oscillations.
  const calmer = tune({ ...request, priority: "balanced" });
  return found && calmer && calmer.settling < found.settling ? calmer : found ?? calmer;
}

function search({ plant, controller, priority, limits }: TuneRequest, n: number): Tuning | null {
  const demand = DEMANDS[priority];
  const approx = rational(plant);
  const marks = speeds(plant);
  const slowest = Math.min(...marks);
  const dc = dcGain(plant);
  const settled = Number.isFinite(dc) && dc !== 0;
  const reference = 1 / (settled ? Math.abs(dc) : cabs(response(plant, slowest)));
  const allowedFor = (pid: Pid): number => {
    const usual = demand.effort[controller] * reference;
    if (!limits) return usual;
    const side = pid.kp > 0 ? limits.max : -limits.min;
    // Des limites qui empêchent déjà d'atteindre la consigne ne peuvent pas guider le réglage.
    return side > 1.02 * (settled ? reference : 0) ? Math.min(side, usual) : usual;
  };

  const distanceOf = (pid: Pid, wc: number): number => {
    const c = pidTransfer(pid);
    let min = Infinity;
    for (const k of GRID) {
      const w = k * wc;
      const l = cmul(cdiv(evalComplex(c.num, cx(0, w)), evalComplex(c.den, cx(0, w))), response(plant, w));
      min = Math.min(min, Math.hypot(1 + l.re, l.im));
    }
    return min;
  };

  const cost = ([lw, pm, lr]: number[]): number => {
    const wc = Math.exp(lw);
    if (pm < 20 || pm > 88) return Infinity;
    const ratio = controller === "PID" ? Math.exp(lr) : 0;
    if (ratio > 1.5 || (ratio > 0 && ratio < 0.05)) return Infinity;
    const pid = pidFor(plant, wc, pm, ratio, n);
    if (!pid) return Infinity;
    const allowed = allowedFor(pid);
    const start = Math.abs(pid.kp + (pid.kd ? pid.kd / pid.tf : 0));
    if (start > 3 * allowed) return Infinity;
    const distance = distanceOf(pid, wc);
    if (distance < 0.6 * demand.distance) return Infinity;
    const c = pidTransfer(pid);
    if (closedLoopStability(series(c, plant), plant.delay).verdict !== "stable") return Infinity;

    const duration = 30 / wc;
    const { t, y, peak } = plant.delay * wc > 0.05 ? delayedLoop(plant, pid, duration) : linearLoop(c, approx, duration);
    const m = stepMetrics({ t, y, u: null, diverged: false }, 1);
    const last = Math.abs(y[y.length - 1] - 1);
    if (!Number.isFinite(last)) return Infinity;
    const settling = m.settlingTime ?? duration * (1 + 5 * last);
    // Durée moyenne de l'écart, qui varie sans saut contrairement au temps de réponse.
    const tail = Math.sqrt(y.reduce((s, v, i) => s + Math.abs(1 - v) * t[i], 0) * t[1]);
    const above = (v: number) => Math.max(0, v);
    return (
      0.5 * Math.log(settling) + 0.5 * Math.log(tail)
      - 0.1 * Math.log(Math.abs(pid.ki)) // une perturbation est effacée d'autant plus vite que Ki est grand
      + 0.2 * above((m.overshoot ?? 100) - demand.overshoot)
      + 25 * above(demand.distance - distance)
      + 8 * above(Math.log(peak / allowed))
    );
  };

  const from = Math.log(slowest / 20);
  const to = Math.log(Math.max(...marks) * 20);
  const count = Math.min(60, Math.ceil((to - from) / 0.18));
  const ratios = controller === "PID" ? [0.12, 0.25, 0.4, 0.7] : [1];
  const found: { x: number[]; value: number }[] = [];
  for (let i = 0; i <= count; i++)
    for (const pm of [45, 55, 65, 75])
      for (const r of ratios) {
        const x = [from + (i * (to - from)) / count, pm, Math.log(r)];
        const value = cost(x);
        if (value < Infinity) found.push({ x, value });
      }
  if (found.length === 0) return null;
  found.sort((a, b) => a.value - b.value);
  // Le temps de réponse saute quand une oscillation entre dans la bande des 5 % : on part de points éloignés.
  const starts: typeof found = [];
  for (const f of found) {
    if (starts.every((s) => Math.abs(s.x[0] - f.x[0]) > 0.3 || Math.abs(s.x[2] - f.x[2]) > 0.6)) starts.push(f);
    if (starts.length === 4) break;
  }
  const active = controller === "PID" ? 3 : 2;
  const [{ x }] = starts
    .map((b) => minimize((p) => cost([...p, 0].slice(0, 3)), b.x.slice(0, active), [0.12, 5, 0.25].slice(0, active), 70))
    .sort((a, b) => a.value - b.value);

  // Gains arrondis : ce sont eux qui sont appliqués et vérifiés.
  const wc = Math.exp(x[0]);
  const ratio = controller === "PID" ? Math.exp(x[2]) : 0;
  const exact = pidFor(plant, wc, x[1], ratio, n)!;
  const r = (v: number) => Number(v.toPrecision(3));
  const pid = { kp: r(exact.kp), ki: r(exact.ki), kd: r(exact.kd), tf: r(exact.tf) };
  const settling = stepMetrics(simulate({ plant, pid, saturation: null, disturbance: null, duration: 30 / wc }), 1).settlingTime ?? Infinity;
  return { pid, wc, phaseMargin: x[1], g: response(plant, wc), ratio, n, distance: distanceOf(pid, wc), settling };
}
