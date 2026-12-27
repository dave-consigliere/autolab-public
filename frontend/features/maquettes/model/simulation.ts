import { characteristic, Pid, pidTransfer, polesStability, series } from "@/shared/lib/engine";
import type { Rig, Values } from "./rigs";

/** Ce que l'étudiant règle, relu à chaque pas : tout changement agit aussitôt. */
export interface Command {
  values: Values;
  /** Régulateur, ou commande constante réglée à la main. */
  pid: Pid | null;
  manual: number;
  /** Consigne, en unité de calcul. */
  setpoint: number;
  /** Position visée par la main, ou null si la maquette est libre. */
  grab: number | null;
}

export interface Machine {
  t: number;
  x: number[];
  integral: number;
  /** Erreur filtrée par 1/(Tf·s + 1). */
  filtered: number;
  /** Poussée brève en cours. */
  push: { until: number; force: number } | null;
  /** Instant où la bosse atteint la roue. */
  bump: number | null;
}

export const BUMP = { height: 0.08, length: 0.5, notice: 1.1 };

/** Hauteur du sol sous la roue `s` secondes après le début de la bosse, et sa vitesse. */
export function road(s: number): [number, number] {
  if (s <= 0 || s >= BUMP.length) return [0, 0];
  const w = (2 * Math.PI) / BUMP.length;
  return [(BUMP.height / 2) * (1 - Math.cos(w * s)), (BUMP.height / 2) * w * Math.sin(w * s)];
}

export const start = (rig: Rig, v: Values, setpoint: number): Machine =>
  ({ t: 0, x: rig.start(v), integral: 0, filtered: setpoint - rig.y(rig.start(v)), push: null, bump: null });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Effort de la main sur la maquette. */
export function effort(rig: Rig, m: Machine, c: Command): number {
  const { max, reach } = rig.hand(c.values);
  const pull = c.grab === null ? 0 : clamp((max / reach) * (c.grab - rig.y(m.x)), -max, max);
  return pull + (m.push && m.t < m.push.until ? m.push.force : 0);
}

/** Commande appliquée, après la limite de l'actionneur. */
export function command(rig: Rig, m: Pick<Machine, "x" | "integral" | "filtered">, c: Command): { u: number; wanted: number } {
  const e = c.setpoint - rig.y(m.x);
  const wanted = c.pid ? c.pid.kp * e + m.integral + (c.pid.kd !== 0 ? (c.pid.kd / c.pid.tf) * (e - m.filtered) : 0) : c.manual;
  const [lo, hi] = rig.limits(c.values);
  return { u: clamp(wanted, lo, hi), wanted };
}

/** Pas de calcul assez court pour le mode le plus rapide, boucle comprise. */
export function timeStep(rig: Rig, c: Command): number {
  const { num, den } = rig.system.transfer(c.values);
  const speed = (p: number[]) => polesStability(p).poles.map((r) => Math.hypot(r.re, r.im));
  const rates = [...speed(den), ...(c.pid ? speed(characteristic(series(pidTransfer(c.pid), { num, den }))) : [])];
  return clamp(0.25 / Math.max(1e-6, ...rates), 2e-5 * rig.speed, 2e-3 * rig.speed);
}

/** Fait avancer la maquette de `span` secondes (Runge et Kutta, ordre 4), régulateur compris. */
export function run(rig: Rig, from: Machine, c: Command, span: number, step = timeStep(rig, c)): Machine {
  const count = Math.max(1, Math.ceil(span / step - 1e-9));
  const h = span / count;
  const n = from.x.length;
  const [lo, hi] = rig.limits(c.values);
  let m = from;
  for (let i = 0; i < count; i++) {
    const d = effort(rig, m, c);
    const slope = (s: number[], t: number): number[] => {
      const x = s.slice(0, n);
      const state = { x, integral: s[n], filtered: s[n + 1] };
      const { u, wanted } = command(rig, state, c);
      const e = c.setpoint - rig.y(x);
      // L'intégrale s'arrête quand l'actionneur est à fond et qu'elle pousserait plus loin.
      const gain = c.pid?.ki ?? 0;
      const frozen = (wanted > hi && gain * e > 0) || (wanted < lo && gain * e < 0);
      return [...rig.slope(c.values, x, u, d, m.bump === null ? [0, 0] : road(t - m.bump)), frozen ? 0 : gain * e, c.pid && c.pid.kd !== 0 ? (e - s[n + 1]) / c.pid.tf : 0];
    };
    const s = [...m.x, m.integral, m.filtered];
    const add = (k: number[], f: number) => s.map((v, j) => v + f * k[j]);
    const k1 = slope(s, m.t);
    const k2 = slope(add(k1, h / 2), m.t + h / 2);
    const k3 = slope(add(k2, h / 2), m.t + h / 2);
    const k4 = slope(add(k3, h), m.t + h);
    const next = s.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    const t = m.t + h;
    m = {
      t, x: rig.stops(c.values, next.slice(0, n)), integral: next[n], filtered: c.pid && c.pid.kd !== 0 ? next[n + 1] : c.setpoint - rig.y(next.slice(0, n)),
      push: m.push && t < m.push.until ? m.push : null, bump: m.bump !== null && t - m.bump > 3 ? null : m.bump,
    };
  }
  return m;
}
