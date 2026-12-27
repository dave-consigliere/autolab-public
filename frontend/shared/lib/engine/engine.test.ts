import { describe, expect, it } from "vitest";
import fixtures from "./fixtures.json";
import { analyse, parsePoly, formatPoly, Scenario, suggestDuration, validate } from "./index";
import { closedLoopStability, pidTransfer, polesStability, series } from "./loop";
import { LoopFrequency } from "./frequency";
import { rootLocus } from "./locus";
import { add, cabs, csub, cx, mul, roots, scale } from "./poly";
import { simulate, TimeResponse } from "./simulate";
import { stepResponse } from "./statespace";

const interp = (r: TimeResponse, values: number[], at: number): number => {
  let i = r.t.findIndex((t) => t >= at - 1e-12);
  if (i <= 0) i = 1;
  const f = (at - r.t[i - 1]) / (r.t[i] - r.t[i - 1]);
  return values[i - 1] + f * (values[i] - values[i - 1]);
};
const near = (a: number, b: number, tol: number, label: string) =>
  expect(Math.abs(a - b), `${label} : ${a} au lieu de ${b}`).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

const scenario = (num: number[], den: number[], more: Partial<Scenario> = {}): Scenario => ({
  plant: { num, den, delay: 0 }, pid: null, saturation: null, disturbance: null, duration: 10, ...more,
});

describe("comparaison avec python-control", () => {
  it.each(fixtures.linear)("$name : réponse indicielle", (c) => {
    const y = stepResponse(c.num, c.den, c.t);
    y.forEach((v, i) => near(v, c.y[i], 1e-6, `t=${c.t[i]}`));
  });

  it.each(fixtures.linear)("$name : pôles et stabilité en boucle fermée", (c) => {
    const p = roots(c.den);
    c.poles.forEach(([re, im]) => {
      const d = Math.min(...p.map((q) => cabs(csub(q, cx(re, im)))));
      expect(d).toBeLessThan(1e-4 * Math.max(1, Math.hypot(re, im)));
    });
    expect(closedLoopStability({ num: c.num, den: c.den }, 0).unstable).toBe(c.closed_unstable);
  });

  it.each(fixtures.linear)("$name : réponse fréquentielle et marges", (c) => {
    const f = new LoopFrequency({ num: c.num, den: c.den }, 0);
    c.w.forEach((w, i) => {
      const v = f.at(w);
      near(v.re, c.re[i], 1e-8, `Re à ${w}`);
      near(v.im, c.im[i], 1e-8, `Im à ${w}`);
      if (Math.hypot(v.re, v.im) > 1e-9) {
        const delta = (f.phase(w) - (Math.atan2(v.im, v.re) * 180) / Math.PI) / 360;
        expect(Math.abs(delta - Math.round(delta))).toBeLessThan(1e-6);
      }
    });
    const m = f.margins(f.response());
    if (c.pm !== null) {
      near(m.phase!.value, c.pm, 1e-4, "marge de phase");
      near(m.phase!.w, c.wgc!, 1e-4, "pulsation de coupure");
    }
    if (c.gm !== null) near(m.gain!.value, 20 * Math.log10(c.gm), 1e-3, "marge de gain");
  });

  it.each(fixtures.closed)("boucle fermée $name", (c) => {
    const [kp, ki, kd, tf] = c.pid;
    const r = simulate(
      scenario(c.num, c.den, { pid: { kp, ki, kd, tf }, disturbance: { time: c.td, amplitude: c.d } }),
    );
    c.t.forEach((t, i) => {
      near(interp(r, r.y, t), c.y[i], 2e-4, `y(${t})`);
      near(interp(r, r.u!, t), c.u[i], 1e-3, `u(${t})`);
    });
  });

  it.each(fixtures.closed)("marges de la boucle $name", (c) => {
    const [kp, ki, kd, tf] = c.pid;
    const f = new LoopFrequency(series(pidTransfer({ kp, ki, kd, tf }), { num: c.num, den: c.den }), 0);
    const m = f.margins(f.response());
    if (c.pm !== null) near(m.phase!.value, c.pm, 1e-4, "marge de phase");
    if (c.gm !== null) near(m.gain!.value, 20 * Math.log10(c.gm), 1e-3, "marge de gain");
    if (c.sm !== null) near(m.modulus!.value, c.sm, 1e-3, "distance à −1");
  });

  it.each(fixtures.closed)("phase continue et gain cohérents pour la boucle $name", (c) => {
    const [kp, ki, kd, tf] = c.pid;
    const f = new LoopFrequency(series(pidTransfer({ kp, ki, kd, tf }), { num: c.num, den: c.den }), 0.2);
    f.grid().forEach((w) => {
      const v = f.at(w);
      const turns = (f.phase(w) - (Math.atan2(v.im, v.re) * 180) / Math.PI) / 360;
      expect(Math.abs(turns - Math.round(turns)), `ω=${w}`).toBeLessThan(1e-4);
    });
  });

  it.each(fixtures.stepwise)("retard et saturation : $name", (c) => {
    const [kp, ki, kd, tf] = c.pid;
    const r = simulate({
      plant: { num: c.num, den: c.den, delay: c.delay },
      pid: { kp, ki, kd, tf },
      saturation: c.sat ? { min: c.sat[0], max: c.sat[1], antiWindup: c.windup } : null,
      disturbance: { time: c.td, amplitude: c.d },
      duration: c.duration,
    });
    c.t.forEach((t, i) => {
      near(interp(r, r.y, t), c.y[i], 2e-3, `y(${t})`);
      near(interp(r, r.u!, t), c.u[i], 1e-2, `u(${t})`);
    });
  });

  it.each(fixtures.delay)("stabilité avec retard : $name", (c) => {
    expect(closedLoopStability({ num: c.num, den: c.den }, c.delay).unstable).toBe(c.unstable);
  });
});

describe("racines", () => {
  it.each([
    [[-1, -1, -1, -20]], [[-1, -1, -1, 0, -20]], [[-2, -2, -5, -5, -100]], [[-0.001, -1, -1, -1000]], [[1, 1, 1, -3]],
    [[-1, -2, -3, -4, -5, -6, -7, -8]],
  ])("retrouve %j", (expected) => {
    const found = roots(expected.reduce<number[]>((p, r) => mul(p, [1, -r]), [1])).sort((a, b) => a.re - b.re);
    [...expected].sort((a, b) => a - b).forEach((r, i) => {
      expect(cabs(csub(found[i], cx(r)))).toBeLessThan(1e-3 * Math.max(1, Math.abs(r)));
    });
  });
});

describe("théorie", () => {
  const second = (K: number, z: number, w: number, duration: number) =>
    analyse(scenario([K * w * w], [1, 2 * z * w, w * w], { duration }));

  it.each([
    [1, 0.1, 20, 50], [1, 0.4, 5, 10], [-1, 0.4, 5, 10], [2, 0.7, 1, 40], [1, 0.05, 20, 50],
  ])("dépassement et temps de pic (K=%s, ζ=%s, ωn=%s, %s s)", (K, z, w, T) => {
    const m = second(K, z, w, T).metrics;
    expect(m.overshoot).toBeCloseTo(100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)), 1);
    expect(m.peakTime).toBeCloseTo(Math.PI / (w * Math.sqrt(1 - z * z)), 3);
    expect(m.finalValue).toBeCloseTo(K, 9);
  });

  it("premier ordre : tr5 = τ·ln 20 et tm = τ·ln 9", () => {
    const m = analyse(scenario([2], [1.5, 1])).metrics;
    expect(m.settlingTime).toBeCloseTo(1.5 * Math.log(20), 3);
    expect(m.riseTime).toBeCloseTo(1.5 * Math.log(9), 3);
    expect(m.overshoot).toBe(0);
  });

  it("ne donne pas de mesures pour un système instable", () => {
    const a = analyse(scenario([1], [1, -1]));
    expect(a.stability.verdict).toBe("unstable");
    expect(a.time.diverged).toBe(true);
    expect(a.metrics.overshoot).toBeNull();
  });

  it("signale un régime non établi dans la fenêtre", () => {
    expect(second(1, 0.05, 1, 10).metrics.settlingTime).toBeNull();
  });

  it("gain critique de 1/(s+1)³ égal à 8", () => {
    const den = [1, 3, 3, 1];
    expect(closedLoopStability({ num: [7.99], den }, 0).verdict).toBe("stable");
    expect(closedLoopStability({ num: [8], den }, 0).verdict).toBe("marginal");
    expect(closedLoopStability({ num: [8.01], den }, 0).verdict).toBe("unstable");
  });

  it("retard critique d'un intégrateur : π/2", () => {
    const l = { num: [1], den: [1, 0] };
    expect(closedLoopStability(l, 1.57).verdict).toBe("stable");
    expect(closedLoopStability(l, 1.572).verdict).toBe("unstable");
    const f = new LoopFrequency(l, 0);
    expect(f.margins(f.response()).delay).toBeCloseTo(Math.PI / 2, 6);
  });

  it("classe les pôles de l'axe imaginaire", () => {
    expect(polesStability([1, 0]).verdict).toBe("marginal");
    expect(polesStability([1, 0, 4]).verdict).toBe("marginal");
    expect(polesStability([1, 0, 0]).verdict).toBe("unstable");
  });

  it.each([
    [[1], [1, 0, 0], -180], [[1], [1, -1], -180], [[-1], [1, 1], -180], [[1, 0], [1, 1], 90],
    [[1], [1, 1, 0], -90], [[-1, 1], [1, 2, 1], 0], [[1], [1, -2, 5], 0],
  ])("phase en basse fréquence de %j / %j : %s°", (num, den, expected) => {
    expect(new LoopFrequency({ num, den }, 0).phase(1e-6)).toBeCloseTo(expected, 3);
  });

  it("chaque point du lieu d'Evans vérifie D + kN = 0", () => {
    const l = { num: [1, 2], den: [1, 3, 3, 1, 0] };
    const r = rootLocus(l, 0);
    r.k.forEach((k, i) => {
      const p = add(l.den, scale(l.num, k));
      const rebuilt = r.branches.reduce((acc, b) => {
        const z = b[i];
        if (Math.abs(z.im) < 1e-12) return mul(acc, [1, -z.re]);
        return z.im > 0 ? mul(acc, [1, -2 * z.re, z.re ** 2 + z.im ** 2]) : acc;
      }, [1]);
      p.forEach((c, j) => near(rebuilt[j], c / p[0], 1e-5, `k=${k}`));
    });
  });

  it("anti-emballement : réduit le dépassement sous saturation", () => {
    const run = (antiWindup: boolean) =>
      analyse(scenario([1], [1, 3, 3, 1], {
        pid: { kp: 4, ki: 1.5, kd: 2, tf: 0.1 }, saturation: { min: 0, max: 1.3, antiWindup }, duration: 40,
      })).metrics.overshoot!;
    expect(run(true)).toBeLessThan(run(false));
  });
});

describe("saisie", () => {
  it.each([
    ["1, 2, 5", [1, 2, 5]], ["1 2 5", [1, 2, 5]], ["5", [5]], ["-1, 1", [-1, 1]], ["s^2 + 2s + 5", [1, 2, 5]],
    ["(s+1)(s+2)", [1, 3, 2]], ["s(0.5s+1)^2", [0.25, 1, 1, 0]], ["-2*s + 1", [-2, 1]], ["s² − 1", [1, 0, -1]],
    ["0, 1, 2", [1, 2]], ["1e-3 s + 1", [0.001, 1]],
  ])("lit « %s »", (text, poly) => {
    const r = parsePoly(text);
    expect(r.ok && r.poly.map((c) => Number(c.toPrecision(12)))).toEqual(poly);
  });

  it.each(["1, abc, 5", "", "1,,5", "(s+1", "s^-1", "s^50", "s+", "2x+1"])("refuse « %s »", (text) => {
    expect(parsePoly(text).ok).toBe(false);
  });

  it("affiche un polynôme lisible", () => {
    expect(formatPoly([1, 2.5, 0, -5])).toBe("s³ + 2,5 s² − 5");
    expect(formatPoly([-1, 1])).toBe("−s + 1");
  });

  it("refuse les scénarios impossibles", () => {
    expect(validate(scenario([1, 2, 1], [1, 1]))).toMatch(/impropre/);
    expect(validate(scenario([1], [0]))).toMatch(/dénominateur/);
    expect(validate(scenario([1], [1, 1], { duration: 0 }))).toMatch(/durée/);
    expect(validate(scenario([-1, 1], [1, 1], { pid: { kp: 1, ki: 0, kd: 0, tf: 0.1 } }))).toMatch(/algébrique/);
    expect(validate(scenario([1], [1, 1]))).toBeNull();
  });

  it("propose une durée adaptée", () => {
    expect(suggestDuration(scenario([1], [2, 1]))).toBeGreaterThanOrEqual(10);
    expect(suggestDuration(scenario([1], [0.001, 1]))).toBeLessThan(0.02);
  });
});
