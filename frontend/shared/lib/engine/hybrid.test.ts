import { describe, expect, it } from "vitest";
import { Diagram, DiagramBlock, simulateDiagram } from "./diagram";
import fixtures from "./hybrid.fixtures.json";
import type { Op } from "./ops";

const source = (id: string, amplitude: number, more: Partial<Diagram["sources"][number]> = {}): Diagram["sources"][number] =>
  ({ id, amplitude, time: 0, role: "reference", ...more });
const linear = (id: string, num: number[], den: number[], ...inputs: [string, (1 | -1)?][]): DiagramBlock =>
  ({ id, h: { num, den }, inputs: inputs.map(([from, sign = 1]) => ({ from, sign })) });
const op = (id: string, what: Op, ...inputs: string[]): DiagramBlock =>
  ({ id, h: { num: [1], den: [1] }, op: what, inputs: inputs.map((from, port) => ({ from, sign: 1, port })) });
const run = (d: Diagram, duration: number | null = 10) => {
  const r = simulateDiagram(d, duration);
  if (!r.ok) throw new Error(r.error);
  return r;
};
const read = ({ t, y }: { t: number[]; y: number[] }, at: number) => {
  const i = Math.max(1, t.findIndex((v) => v >= at));
  return y[i - 1] + ((y[i] - y[i - 1]) * (at - t[i - 1])) / (t[i] - t[i - 1]);
};

describe("blocs mathématiques, logiques et à seuil, contre scipy", () => {
  it.each(fixtures)("$name", (c) => {
    const r = run({ sources: c.sources as Diagram["sources"], blocks: c.blocks as unknown as DiagramBlock[], probes: [c.probe] }, c.duration);
    const { time } = r.probes[0];
    const size = Math.max(...c.y.map(Math.abs));
    const worst = Math.max(...c.t.map((t, i) => Math.abs(read(time, t) - c.y[i])));
    expect(worst / size).toBeLessThan(1e-4);
    // Chaque commutation tombe sur un instant de calcul.
    for (const d of c.dates.filter((v) => v < c.duration)) expect(Math.min(...time.t.map((t) => Math.abs(t - d)))).toBeLessThan(1e-5);
  });
});

describe("lecture d’un schéma non linéaire", () => {
  const relay = (h: number): Diagram => ({
    sources: [source("r", 1)], probes: ["g"],
    blocks: [linear("e", [1], [1], ["r"], ["g", -1]), op("k", { type: "relay", on: h, off: -h, high: 1, low: -1 }, "e"), linear("g", [2], [1, 1, 0], ["k"])],
  });

  it("reconnaît un cycle limite et mesure sa période", () => {
    const r = run(relay(0.1), 40);
    expect(r.behaviour).toBe("oscillates");
    const c = fixtures.find((f) => f.name.startsWith("cycle"))!;
    const [a, b] = [c.dates[c.dates.length - 3], c.dates[c.dates.length - 1]];
    expect(r.probes[0].cycle!.period).toBeCloseTo(b - a, 2);
  });

  it("garde les pôles d’une boucle linéaire dont une opération est à l’extérieur", () => {
    const r = run({
      sources: [source("r", 1)], probes: ["s"],
      blocks: [linear("g", [2], [1, 1], ["r"], ["g", -1]), op("s", { type: "function", fn: "square" }, "g")],
    }, null);
    expect(r.behaviour).toBeNull();
    expect(r.stability).toMatchObject({ verdict: "stable" });
    expect(r.stability.poles[0].re).toBeCloseTo(-3, 9);
    expect(r.probes[0].metrics.finalValue).toBeCloseTo(4 / 9, 3);
  });

  it("dit si la réponse se pose ou diverge", () => {
    const loop = (sign: 1 | -1): Diagram => ({
      sources: [source("r", 1)], probes: ["g"],
      blocks: [op("s", { type: "function", fn: "square" }, "g"), linear("g", [1], [1, 0], ["r"], ["s", sign])],
    });
    // x' = 1 − x² tend vers 1 ; x' = 1 + x² explose en π/2.
    const calm = run(loop(-1));
    expect([calm.behaviour, calm.probes[0].metrics.finalValue]).toEqual(["settles", expect.closeTo(1, 6)]);
    const wild = run(loop(1));
    expect(wild.behaviour).toBe("diverges");
    const { t } = wild.probes[0].time;
    expect(t[t.length - 1]).toBeCloseTo(Math.PI / 2, 2);
  });

  it("supporte un relais idéal qui bat sans fin", () => {
    // Glissement : la sortie reste collée à la consigne.
    const r = run({
      sources: [source("r", 1)], probes: ["g"],
      blocks: [linear("e", [1], [1], ["r"], ["g", -1]), op("k", { type: "relay", on: 0, off: 0, high: 3, low: -3 }, "e"), linear("g", [1], [1, 1], ["k"])],
    }, 5);
    expect(read(r.probes[0].time, 4)).toBeCloseTo(1, 2);
  });

  it("suit un relais placé après un retard", () => {
    // La sortie dépasse le seuil de 1 pendant L secondes, puis redescend : dents de scie entre 0,5 et 1,5.
    const r = run({
      sources: [source("r", 1)], probes: ["g"],
      blocks: [
        { ...linear("d", [1], [1], ["g"]), delay: 0.5 }, linear("e", [1], [1], ["r"], ["d", -1]),
        op("k", { type: "relay", on: 0, off: 0, high: 1, low: -1 }, "e"), linear("g", [1], [1, 0], ["k"]),
      ],
    }, 20);
    expect(r.probes[0].cycle).toEqual({ swing: expect.closeTo(1, 3), period: expect.closeTo(2, 3) });
  });
});

describe("schémas refusés", () => {
  const refuse = (d: Diagram) => {
    const r = simulateDiagram(d, 5);
    if (r.ok) throw new Error("aurait dû être refusé");
    return r;
  };
  it("explique une contradiction logique, une division par zéro et une boucle instantanée", () => {
    expect(refuse({ sources: [source("r", 1)], probes: ["n"], blocks: [op("n", { type: "gate", gate: "nand" }, "n", "r")] }).error).toMatch(/^Boucle logique/);
    const zero = refuse({ sources: [source("r", 1), source("t", 1, { wave: "ramp" })], probes: ["q"], blocks: [op("q", { type: "divide" }, "r", "t")] });
    expect(zero).toMatchObject({ at: "q", error: expect.stringMatching(/^division par zéro à t = 0 s/) });
    expect(refuse({ sources: [source("r", 1)], probes: ["m"], blocks: [op("m", { type: "max" }, "s", "r"), linear("s", [1], [1], ["m"], ["r"])] }).error).toMatch(/^Boucle algébrique/);
  });
  it("refuse des créneaux trop rapides", () => {
    expect(refuse({ sources: [source("p", 1, { wave: "pulse", period: 1e-4, duty: 0.5 })], probes: ["g"], blocks: [linear("g", [1], [1, 1], ["p"])] }).error).toMatch(/trop rapides/);
  });
});
