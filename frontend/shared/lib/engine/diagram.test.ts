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

describe("schémas comparés à l'espace d'état (SciPy, python-control)", () => {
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

describe("schémas usuels", () => {
  it("tient compte de l'amplitude de l'échelon", () => {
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

  it("n'est pas perturbé par une branche instable étrangère à la sortie", () => {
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
