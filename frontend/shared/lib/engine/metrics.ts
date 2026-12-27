import { TimeResponse } from "./simulate";

export interface StepMetrics {
  finalValue: number | null;
  /** Dépassement en % de la valeur finale. */
  overshoot: number | null;
  peakTime: number | null;
  /** Temps de montée de 10 à 90 %. */
  riseTime: number | null;
  /** Temps de réponse à 5 %. */
  settlingTime: number | null;
}

/** Mesures de la réponse à la consigne, sur [0, until] (avant une éventuelle perturbation). */
export function stepMetrics(r: TimeResponse, finalValue: number | null, until = Infinity): StepMetrics {
  const none = { finalValue, overshoot: null, peakTime: null, riseTime: null, settlingTime: null };
  if (r.diverged && finalValue === null) return none;
  if (finalValue === null || !Number.isFinite(finalValue) || Math.abs(finalValue) < 1e-9) return none;
  const end = r.t.findIndex((t) => t >= until);
  const n = end < 0 ? r.t.length : end;
  if (n < 3) return none;
  const t = r.t;
  const z = r.y.slice(0, n).map((v) => v / finalValue);

  const cross = (level: number): number | null => {
    const i = z.findIndex((v) => v >= level);
    if (i < 0) return null;
    return i === 0 ? 0 : t[i - 1] + ((level - z[i - 1]) / (z[i] - z[i - 1])) * (t[i] - t[i - 1]);
  };
  const t10 = cross(0.1);
  const t90 = cross(0.9);

  let last = n - 1;
  while (last >= 0 && Math.abs(z[last] - 1) <= 0.05) last--;
  let settlingTime: number | null = null;
  if (last < 0) settlingTime = 0;
  else if (last < n - 1) {
    const bound = z[last] > 1 ? 1.05 : 0.95;
    const f = (bound - z[last]) / (z[last + 1] - z[last]);
    settlingTime = t[last] + Math.min(1, Math.max(0, f)) * (t[last + 1] - t[last]);
  }

  let k = 0;
  z.forEach((v, i) => {
    if (v > z[k]) k = i;
  });
  let peak = z[k];
  let peakTime = t[k];
  if (k > 0 && k < n - 1) {
    // Sommet de la parabole passant par trois points voisins du maximum.
    const h1 = t[k] - t[k - 1];
    const h2 = t[k + 1] - t[k];
    const s1 = (z[k] - z[k - 1]) / h1;
    const s2 = (z[k + 1] - z[k]) / h2;
    const curve = (s2 - s1) / (h1 + h2);
    if (curve < 0 && Math.abs(h1 - h2) < 1e-6 * h1) {
      const dt = -(s1 + s2) / 2 / (2 * curve);
      peakTime += dt;
      peak = z[k] - curve * dt * dt;
    }
  }
  const over = (peak - 1) * 100;
  const hasPeak = over > 0.01;
  return {
    finalValue,
    // Maximum au bord de la fenêtre : le vrai pic est peut-être plus loin.
    overshoot: hasPeak ? (k === n - 1 ? null : over) : settlingTime === null ? null : 0,
    peakTime: hasPeak && k < n - 1 ? peakTime : null,
    riseTime: t10 !== null && t90 !== null ? t90 - t10 : null,
    settlingTime,
  };
}
