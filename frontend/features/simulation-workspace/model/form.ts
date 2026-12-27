import { formatNumber, parsePoly, Scenario, suggestDuration, validate } from "@/shared/lib/engine";

export type PlantKind = "first" | "second" | "integrator" | "general";

/** État du formulaire : tout ce que l'utilisateur règle. */
export interface Form {
  kind: PlantKind;
  K: number;
  tau: number;
  zeta: number;
  wn: number;
  numText: string;
  denText: string;
  delay: number;
  loop: boolean;
  kp: number;
  ki: number;
  kd: number;
  tf: number;
  saturate: boolean;
  umin: number;
  umax: number;
  antiWindup: boolean;
  disturb: boolean;
  distTime: number;
  distAmp: number;
  autoDuration: boolean;
  duration: number;
}

export const DEFAULT_FORM: Form = {
  kind: "second", K: 2, tau: 1.5, zeta: 0.4, wn: 5, numText: "1", denText: "(s+1)^3", delay: 0,
  loop: false, kp: 2, ki: 1, kd: 0, tf: 0.05,
  saturate: false, umin: -2, umax: 2, antiWindup: true,
  disturb: false, distTime: 5, distAmp: -0.5,
  autoDuration: true, duration: 10,
};

export type Built = { ok: true; scenario: Scenario } | { ok: false; error: string };

export function buildScenario(f: Form): Built {
  let num: number[];
  let den: number[];
  if (f.kind === "first") [num, den] = [[f.K], [f.tau, 1]];
  else if (f.kind === "integrator") [num, den] = [[f.K], [f.tau, 1, 0]];
  else if (f.kind === "second") {
    const w2 = f.wn * f.wn;
    [num, den] = [[f.K * w2], [1, 2 * f.zeta * f.wn, w2]];
  } else {
    const n = parsePoly(f.numText);
    if (!n.ok) return { ok: false, error: `Numérateur : ${n.error}` };
    const d = parsePoly(f.denText);
    if (!d.ok) return { ok: false, error: `Dénominateur : ${d.error}` };
    [num, den] = [n.poly, d.poly];
  }
  const scenario: Scenario = {
    plant: { num, den, delay: f.delay },
    pid: f.loop ? { kp: f.kp, ki: f.ki, kd: f.kd, tf: f.tf } : null,
    saturation: f.loop && f.saturate ? { min: f.umin, max: f.umax, antiWindup: f.antiWindup } : null,
    disturbance: f.loop && f.disturb ? { time: f.distTime, amplitude: f.distAmp } : null,
    duration: f.autoDuration ? 1 : f.duration,
  };
  const error = validate(scenario);
  if (error) return { ok: false, error };
  if (f.autoDuration) scenario.duration = suggestDuration(scenario);
  return { ok: true, scenario };
}

/** Nom court d'un essai figé. */
export function describeForm(f: Form): string {
  const n = (v: number) => formatNumber(v, 3);
  const plant = {
    first: `K=${n(f.K)}, τ=${n(f.tau)}`,
    integrator: `intégrateur, K=${n(f.K)}, τ=${n(f.tau)}`,
    second: `K=${n(f.K)}, ζ=${n(f.zeta)}, ωn=${n(f.wn)}`,
    general: "ordre N",
  }[f.kind];
  const delay = f.delay > 0 ? `, L=${n(f.delay)}` : "";
  return f.loop ? `PID ${n(f.kp)} / ${n(f.ki)} / ${n(f.kd)} · ${plant}${delay}` : plant + delay;
}

/** Applique un gain k choisi sur le lieu d'Evans. */
export function applyLocusGain(f: Form, k: number): Form {
  const r = (v: number) => Number((v * k).toPrecision(3));
  if (f.loop) return { ...f, kp: r(f.kp), ki: r(f.ki), kd: r(f.kd) };
  if (f.kind !== "general") return { ...f, K: r(f.K) };
  const n = parsePoly(f.numText);
  return n.ok ? { ...f, numText: n.poly.map(r).join(", ") } : f;
}

