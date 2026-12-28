import { describe, expect, it } from "vitest";
import { Diagram, DiagramBlock, ProbeResult, simulateDiagram } from "./diagram";
import fixtures from "./fixtures.json";
import { analyse } from "./index";
import { cabs, csub, cx } from "./poly";

const step = (amplitude = 1): Diagram["sources"][number] => ({ id: "r", amplitude, time: 0, role: "reference" });
const block = (id: string, num: number[], den: number[], ...inputs: [string, (1 | -1)?][]): DiagramBlock =>
  ({ id, h: { num, den }, inputs: inputs.map(([from, sign = 1]) => ({ from, sign })) });
const run = (d: Diagram, duration: number | null = 10) => {
  const r = simulateDiagram(d, duration);
  if (!r.ok) throw new Error(r.error);
  return r;
};
const end = (p: ProbeResult) => p.time.y[p.time.y.length - 1];

describe("schémas comparés à l’espace d’état (SciPy, python-control)", () => {
  it.each(fixtures.diagrams)("$name", (c) => {
    const ids = c.blocks.map((_, i) => `b${i}`);
    const blocks = c.blocks.map((h, i): DiagramBlock => ({
      id: ids[i], h,
      inputs: [
        ...(i === 0 ? [{ from: "r", sign: 1 as const }] : []),
        ...c.links.filter((l) => l[1] === i).map((l) => ({ from: ids[l[0]], sign: l[2] as 1 | -1 })),
      ],
    }));
    const r = run({ sources: [step()], blocks, probes: ids }, 8);
    r.probes.forEach((p, i) => {
      c.t.forEach((t, k) => {
        const at = p.time.t.findIndex((v) => Math.abs(v - t) < 1e-9);
        if (at < 0) return; // instant hors grille
        expect(Math.abs(p.time.y[at] - c.y[i][k])).toBeLessThan(1e-6 * Math.max(1, Math.abs(c.y[i][k])));
      });
      if (!p.time.diverged) expect(Math.abs(end(p) - c.y[i][8])).toBeLessThan(1e-6 * Math.max(1, Math.abs(c.y[i][8])));
    });
    expect(r.stability.poles).toHaveLength(c.poles.length);
    c.poles.forEach(([re, im]) => {
      const d = Math.min(...r.stability.poles.map((q) => cabs(csub(q, cx(re, im)))));
      expect(d).toBeLessThan(2e-3 * Math.max(1, Math.hypot(re, im)));
    });
  });
});

describe("retards, saturations et autres sources", () => {
  const wide = { h: { num: [1], den: [1] }, limits: [-1e9, 1e9] as [number, number] };
  const wait = (id: string, delay: number, ...inputs: [string, (1 | -1)?][]): DiagramBlock => ({ ...block(id, [1], [1], ...inputs), delay });
  const clip = (id: string, lo: number, hi: number, ...inputs: [string, (1 | -1)?][]): DiagramBlock => ({ ...block(id, [1], [1], ...inputs), limits: [lo, hi] });
  const near = (p: ProbeResult, f: (t: number) => number, precision: number) =>
    p.time.t.forEach((t, i) => i % 97 === 0 && expect(Math.abs(p.time.y[i] - f(t))).toBeLessThan(precision));

  it.each(fixtures.diagrams)("$name : le calcul pas à pas rejoint la solution exacte", (c) => {
    const ids = c.blocks.map((_, i) => `b${i}`);
    const blocks = c.blocks.map((h, i): DiagramBlock => ({
      id: ids[i], h,
      inputs: [
        ...(i === 0 ? [{ from: "r", sign: 1 as const }] : []),
        ...c.links.filter((l) => l[1] === i).map((l) => ({ from: ids[l[0]], sign: l[2] as 1 | -1 })),
      ],
    }));
    const exact = run({ sources: [step()], blocks, probes: [ids[0]] }, 8).probes[0];
    const r = run({ sources: [step()], blocks: [...blocks, { id: "s", ...wide, inputs: [{ from: ids[0], sign: 1 }] }], probes: ["s"] }, 8).probes[0];
    exact.time.t.forEach((t, k) => {
      const at = r.time.t.findIndex((v) => Math.abs(v - t) < 1e-9);
      if (at >= 0 && k % 11 === 0) expect(Math.abs(r.time.y[at] - exact.time.y[k])).toBeLessThan(2e-4 * Math.max(1, Math.abs(exact.time.y[k])));
    });
  });

  it.each([
    [0.5, null], [0, 1.2], [0.4, 0.9], [0.4, 3],
  ] as const)("retrouve la boucle du laboratoire avec retard %f et limite %s", (delay, max) => {
    const g = delay ? [block("g0", [2], [1.5, 1], ["v"]), wait("g", delay, ["g0"])] : [block("g", [2], [1.5, 1], ["v"])];
    const r = run({
      sources: [step(), { id: "d", amplitude: -0.3, time: 10, role: "disturbance" }], probes: ["g", "u"],
      blocks: [
        block("e", [1], [1], ["r"], ["g", -1]), block("c", [1.5, 0.8], [1, 0], ["e"]),
        max === null ? block("u", [1], [1], ["c"]) : clip("u", -max, max, ["c"]), block("v", [1], [1], ["u"], ["d"]), ...g,
      ],
    }, 20);
    const lab = analyse({
      plant: { num: [2], den: [1.5, 1], delay }, pid: { kp: 1.5, ki: 0.8, kd: 0, tf: 0.05 },
      saturation: max === null ? null : { min: -max, max, antiWindup: false }, disturbance: { time: 10, amplitude: -0.3 }, duration: 20,
    });
    const at = (time: { t: number[]; y: number[] }, t: number) => time.y[time.t.findIndex((v) => v >= t - 1e-9)];
    for (const t of [1, 2, 5, 9, 12, 15, 20]) expect(Math.abs(at(r.probes[0].time, t) - at(lab.time, t))).toBeLessThan(2e-3);
    expect(r.stability.verdict).toBe(lab.stability.verdict);
    expect(r.probes[0].metrics.finalValue).toBeCloseTo(1, 6);
  });

  it("compte les pôles instables comme la méthode de Walton et Marshall", () => {
    for (const [num, den] of [[[3], [1, 1]], [[4], [1, 1.2, 1]], [[1], [1, 0]], [[2, 1], [1, 3, 1, 0]], [[0.5, 1], [1, 1]], [[3], [1, -1]]])
      for (const delay of [0.05, 0.3, 0.9, 1.7, 4]) {
        const r = run({ sources: [step()], blocks: [block("g", num, den, ["r"], ["w", -1]), wait("w", delay, ["g"])], probes: ["g"] }, 5);
        const { stability } = analyse({ plant: { num, den, delay }, pid: { kp: 1, ki: 0, kd: 0, tf: 0.1 }, saturation: null, disturbance: null, duration: 5 });
        expect({ num, delay, verdict: r.stability.verdict, n: r.stability.unstable }).toEqual({ num, delay, verdict: stability.verdict, n: stability.unstable });
      }
  });

  it("suit la solution analytique avec deux retards en cascade et un retard dans une boucle de gain", () => {
    const twice = run({ sources: [step()], blocks: [wait("a", 0.7, ["r"]), block("g", [1], [1, 1], ["a"]), wait("b", 0.55, ["g"])], probes: ["b"] }, 5);
    near(twice.probes[0], (t) => (t > 1.25 ? 1 - Math.exp(1.25 - t) : 0), 1e-6);
    expect(twice.stability.verdict).toBe("stable");
    // y(t) = 1 − 0,5·y(t − 1) : 1, 0,5, 0,75…
    const loop = run({ sources: [step()], blocks: [block("e", [1], [1], ["r"], ["w", -1]), wait("w", 1, ["k"]), block("k", [0.5], [1], ["e"])], probes: ["e"] }, 4);
    const at = (t: number) => loop.probes[0].time.y[loop.probes[0].time.t.findIndex((v) => v >= t)];
    expect([at(0.5), at(1.5), at(2.5), at(3.5)]).toEqual([1, 0.5, 0.75, 0.625]);
    expect(loop.stability.verdict).toBe("stable");
  });

  it("trace la rampe et le sinus, exactement et pas à pas", () => {
    const sources = (wave: "ramp" | "sine"): Diagram["sources"] => [{ id: "r", amplitude: 2, time: 1, role: "reference", wave, omega: 3 }];
    const ramp = (t: number) => (t < 1 ? 0 : 2 * (t - 1 - 1 + Math.exp(1 - t)));
    const sine = (t: number) => (t < 1 ? 0 : (2 * (Math.sin(3 * (t - 1)) - 3 * Math.cos(3 * (t - 1)) + 3 * Math.exp(1 - t))) / 10);
    for (const [wave, f] of [["ramp", ramp], ["sine", sine]] as const) {
      const g = block("g", [1], [1, 1], ["r"]);
      const exact = run({ sources: sources(wave), blocks: [g], probes: ["g"] }, 8).probes[0];
      near(exact, f, 1e-8);
      expect(exact.metrics.overshoot).toBeNull();
      near(run({ sources: sources(wave), blocks: [g, { id: "s", ...wide, inputs: [{ from: "g", sign: 1 }] }], probes: ["s"] }, 8).probes[0], f, 1e-4);
    }
  });

  it("lit la valeur finale imposée par une butée", () => {
    const r = run({ sources: [step(5)], blocks: [clip("s", -1, 1, ["r"]), block("g", [2], [1, 1], ["s"])], probes: ["g"] }, 12);
    expect(r.probes[0].metrics.finalValue).toBeCloseTo(2, 3);
  });
});

describe("schémas usuels", () => {
  it("tient compte de l’amplitude de l’échelon", () => {
    const r = run({ sources: [step(5)], blocks: [block("g", [2], [1.5, 1], ["r"])], probes: ["g"] }, null);
    expect(r.probes[0].metrics.finalValue).toBeCloseTo(10, 9);
  });

  it("met les systèmes en série", () => {
    const r = run({
      sources: [step()], probes: ["b"],
      blocks: [block("a", [2], [1.5, 1], ["r"]), block("b", [50], [1, 4, 25], ["a"])],
    });
    expect(end(r.probes[0])).toBeCloseTo(3.9944128, 6);
  });

  it("retrouve la boucle PID du laboratoire, perturbation comprise", () => {
    const r = run({
      sources: [step(), { id: "d", amplitude: -1, time: 5, role: "disturbance" }], probes: ["g", "u"],
      blocks: [
        block("e", [1], [1], ["r"], ["g", -1]), block("u", [2, 1], [1, 0], ["e"]),
        block("v", [1], [1], ["u"], ["d"]), block("g", [50], [1, 4, 25], ["v"]),
      ],
    }, 15);
    const lab = analyse({
      plant: { num: [50], den: [1, 4, 25], delay: 0 }, pid: { kp: 2, ki: 1, kd: 0, tf: 0.05 },
      saturation: null, disturbance: { time: 5, amplitude: -1 }, duration: 15,
    });
    expect(end(r.probes[0])).toBeCloseTo(lab.time.y[lab.time.y.length - 1], 8);
    expect(end(r.probes[1])).toBeCloseTo(lab.time.u![lab.time.u!.length - 1], 8);
    expect(r.probes[0].metrics.overshoot).toBeCloseTo(lab.metrics.overshoot!, 3);
    expect(r.probes[0].metrics.overshoot).toBeCloseTo(31.1, 0);
  });

  it("signale une boucle algébrique et une boucle instable", () => {
    const loop = (num: number[], den: number[], sign: 1 | -1): Diagram => ({
      sources: [step()], probes: ["g"], blocks: [block("g", num, den, ["r"], ["g", sign])],
    });
    const algebraic = simulateDiagram(loop([1], [1], 1), 1);
    expect(algebraic.ok).toBe(false);
    expect(run(loop([1], [1], -1), 1).probes[0].time.y[0]).toBeCloseTo(0.5, 12);
    expect(run(loop([10], [1, 3, 3, 1], -1), null).stability).toMatchObject({ verdict: "unstable", unstable: 2 });
  });

  it("n’est pas perturbé par une branche instable étrangère à la sortie", () => {
    const r = run({
      sources: [step()], probes: ["a", "b"],
      blocks: [block("a", [1], [1, 1], ["r"]), block("b", [1], [1, -1], ["r"])],
    }, 60);
    expect(end(r.probes[0])).toBeCloseTo(1, 9);
    expect(r.probes[0].metrics.finalValue).toBeCloseTo(1, 9);
    expect(r.probes[1].time.diverged).toBe(true);
    expect(r.stability.unstable).toBe(1);
  });
});
