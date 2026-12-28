import { describe, expect, it } from "vitest";
import { analyse, Scenario } from "./index";
import type { Pid, Plant } from "./loop";
import { analyseSampled, loopRadius, periodLimit, samplePlant, Sampling, simulateSampled } from "./sampled";
import reference from "./sampled.fixtures.json";

const near = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b), `${a} au lieu de ${b}`).toBeLessThan(tol * Math.max(1, Math.abs(b)));
const scenario = (plant: Plant, pid: Pid, duration: number, more: Pick<Partial<Scenario>, "saturation" | "disturbance"> = {}) => ({ plant, pid, duration, saturation: null, disturbance: null, ...more });
const tustin = (period: number): Sampling => ({ period, method: "tustin", late: false });

describe("comparaison avec python-control", () => {
  it.each(reference.map((r) => [r.name, r] as const))("%s", (_, r) => {
    const [kp, ki, kd, tf] = r.pid;
    const plant = { num: r.num, den: r.den, delay: 0 };
    const pid = { kp, ki, kd, tf };
    const a = analyseSampled(scenario(plant, pid, 40 * r.T), tustin(r.T));
    const lead = r.gnum.findIndex((v) => Math.abs(v) > 1e-14);
    a.g.den.forEach((v, i) => near(v, r.gden[i]));
    a.g.num.forEach((v, i) => near(v, r.gnum[lead + i]));
    near(a.radius, r.radius, 1e-4);
    near(Math.max(...a.poles!.map((p) => Math.hypot(p.re, p.im))), r.radius, 1e-5);
    near(a.phaseMargin!.value, r.pm, 1e-4);
    r.y.forEach((v, k) => near(a.time.y[a.time.t.findIndex((t) => Math.abs(t - k * r.T) < 1e-7)], v, 1e-6));
  });
});

describe("procédé échantillonné", () => {
  it("place un retard fractionnaire comme dans le cours", () => {
    // K/(τs+1)·e^(−Ls) avec L = 1,4 T : z⁻²·(b0·z + b1)/(z − a)
    const [K, tau, T] = [2, 1.5, 0.5];
    const { g, lag } = samplePlant({ num: [K], den: [tau, 1], delay: 0.7 }, T);
    const a = Math.exp(-T / tau);
    const c = Math.exp(-0.3 / tau);
    expect(lag).toBe(1);
    near(g.num[0], K * (1 - c), 1e-10);
    near(g.num[1], K * (c - a), 1e-10);
    expect(g.den.length).toBe(3);
    near(g.den[1], -a, 1e-10);
  });

  it("garde le gain statique", () => {
    const { g } = samplePlant({ num: [6], den: [1, 6, 11, 2], delay: 0 }, 0.17);
    const sum = (p: number[]) => p.reduce((s, v) => s + v, 0);
    near(sum(g.num) / sum(g.den), 3, 1e-9);
  });
});

const PI: Pid = { kp: 1.5, ki: 1, kd: 0, tf: 0.05 };
const LAG: Plant = { num: [2], den: [1.5, 1], delay: 0 };

describe("boucle numérique", () => {
  it.each(["tustin", "backward", "forward"] as const)("rejoint la boucle continue quand la période diminue (%s)", (method) => {
    for (const plant of [LAG, { ...LAG, delay: 0.23 }]) {
      const s = scenario(plant, { kp: 1, ki: 0.6, kd: 0.1, tf: 0.05 }, 8, { disturbance: { time: 4, amplitude: -0.5 } });
      const exact = analyse(s).time;
      const gap = (period: number) => {
        const r = simulateSampled(s, { period, method, late: false });
        return Math.max(...r.t.map((t, i) => {
          const k = exact.t.findIndex((v) => v >= t - 1e-9);
          if (k < 1) return 0;
          const f = (t - exact.t[k - 1]) / (exact.t[k] - exact.t[k - 1]);
          return Math.abs(r.y[i] - exact.y[k - 1] - f * (exact.y[k] - exact.y[k - 1]));
        }));
      };
      expect(gap(0.002)).toBeLessThan(0.005);
      expect(gap(0.002)).toBeLessThan(gap(0.02) / 5);
    }
  });

  it("trouve la période limite connue d’un premier ordre", () => {
    // P seul sur K/(τs+1) : instable quand Kp·K·(1−a) − a = 1.
    const pid = { kp: 3, ki: 0, kd: 0, tf: 0.05 };
    const limit = periodLimit(LAG, pid, { method: "tustin", late: false }, 0.01, 20)!;
    near(limit, -1.5 * Math.log((6 - 1) / (6 + 1)), 1e-4);
    expect(periodLimit(LAG, { ...pid, kp: 0.4 }, { method: "tustin", late: false }, 0.01, 20)).toBeNull();
  });

  it("la simulation diverge au-delà de la limite et se calme en deçà", () => {
    const plant = { num: [50], den: [1, 4, 25], delay: 0.05 };
    const pid = { kp: 0.5, ki: 1.5, kd: 0.05, tf: 0.02 };
    for (const late of [false, true]) {
      const limit = periodLimit(plant, pid, { method: "backward", late }, 0.005, 5)!;
      const end = (period: number) => {
        const r = simulateSampled(scenario(plant, pid, 400 * period), { period, method: "backward", late });
        return r.diverged ? Infinity : Math.max(...r.y.slice(-200).map((v) => Math.abs(v - 1)));
      };
      expect(end(limit * 0.9)).toBeLessThan(0.05);
      expect(end(limit * 1.15)).toBeGreaterThan(1);
    }
  });

  it("une période de calcul de plus réduit la marge de phase", () => {
    const a = analyseSampled(scenario(LAG, PI, 8), tustin(0.1));
    const b = analyseSampled(scenario(LAG, PI, 8), { ...tustin(0.1), late: true });
    expect(b.phaseMargin!.value).toBeLessThan(a.phaseMargin!.value);
    near(a.phaseMargin!.value - b.phaseMargin!.value, (a.phaseMargin!.w * 0.1 * 180) / Math.PI, 1e-3);
    expect(b.radius).toBeGreaterThan(a.radius);
  });

  it("Euler avant devient instable quand la période dépasse deux fois Tf", () => {
    const pid = { kp: 0.2, ki: 0, kd: 0.01, tf: 0.05 };
    expect(loopRadius(LAG, pid, { period: 0.09, method: "forward", late: false })).toBeLessThan(1);
    expect(loopRadius(LAG, pid, { period: 0.12, method: "forward", late: false })).toBeGreaterThan(1);
    expect(loopRadius(LAG, pid, { period: 0.12, method: "backward", late: false })).toBeLessThan(1);
  });

  it("respecte les limites de commande, avec moins de dépassement grâce à l’anti-emballement", () => {
    const pid = { kp: 2, ki: 4, kd: 0, tf: 0.05 };
    const peak = (antiWindup: boolean) => {
      const r = simulateSampled(scenario(LAG, pid, 10, { saturation: { min: 0, max: 0.8, antiWindup } }), tustin(0.05));
      expect(Math.max(...r.u!)).toBeLessThanOrEqual(0.8);
      expect(Math.min(...r.u!)).toBeGreaterThanOrEqual(0);
      return Math.max(...r.y);
    };
    expect(peak(true)).toBeLessThan(peak(false) - 0.05);
  });
});
