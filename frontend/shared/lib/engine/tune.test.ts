import { describe, expect, it } from "vitest";
import { analyse } from "./index";
import type { Plant } from "./loop";
import { pidFor, Priority, tune } from "./tune";

const PLANTS: [string, Plant][] = [
  ["1er ordre", { num: [2], den: [1.5, 1], delay: 0 }],
  ["1er ordre avec retard", { num: [2], den: [1.5, 1], delay: 0.5 }],
  ["retard dominant", { num: [1], den: [1, 1], delay: 5 }],
  ["2nd ordre oscillant", { num: [50], den: [1, 4, 25], delay: 0 }],
  ["2nd ordre très peu amorti", { num: [25], den: [1, 0.5, 25], delay: 0 }],
  ["3e ordre", { num: [1], den: [1, 3, 3, 1], delay: 0 }],
  ["intégrateur", { num: [0.5], den: [0.8, 1, 0], delay: 0.1 }],
  ["four lent", { num: [3], den: [120, 1], delay: 25 }],
  ["gain négatif", { num: [-2], den: [1.5, 1], delay: 0.2 }],
  ["zéro instable", { num: [-0.5, 1], den: [1, 2, 1], delay: 0 }],
  ["double intégrateur", { num: [1], den: [1, 0, 0], delay: 0 }],
  ["procédé instable", { num: [1], den: [1, -1], delay: 0.1 }],
];

const run = (plant: Plant, priority: Priority, controller: "PI" | "PID", limits: { min: number; max: number } | null = null) => {
  const r = tune({ plant, priority, controller, limits });
  if (!r) return null;
  const a = analyse({ plant, pid: r.pid, saturation: null, disturbance: null, duration: Math.min(1000, 60 / r.wc) });
  return { r, a };
};

describe("réglage automatique", () => {
  it.each(PLANTS)("%s : boucle stable, robuste et sans erreur, plus vive quand on le demande", (name, plant) => {
    const all = (["soft", "balanced", "fast"] as const).map((p) => run(plant, p, "PID")!);
    all.forEach((x, i) => {
      expect(x).not.toBeNull();
      expect(x.a.stability.verdict).toBe("stable");
      expect(x.a.metrics.finalValue).toBeCloseTo(1, 6);
      expect(x.a.margins.modulus!.value).toBeGreaterThan([0.68, 0.55, 0.44][i]);
      if (!["double intégrateur", "procédé instable", "intégrateur"].includes(name)) expect(x.a.metrics.overshoot!).toBeLessThan([2, 6, 8][i]);
    });
    const [soft, balanced, fast] = all.map((x) => x.a.metrics.settlingTime!);
    expect(balanced).toBeLessThan(soft);
    // Un très long retard borne la vitesse, quelle que soit la commande.
    expect(fast).toBeLessThan(balanced * (plant.delay > plant.den[0] ? 1.02 : 1));
  });

  it("impose exactement la marge de phase à la pulsation choisie", () => {
    const plant: Plant = { num: [2], den: [1.5, 1], delay: 0.5 };
    const pid = pidFor(plant, 1.1, 60, 0.25, 8)!;
    const { margins } = analyse({ plant, pid, saturation: null, disturbance: null, duration: 10 });
    expect(margins.phase!.w).toBeCloseTo(1.1, 6);
    expect(margins.phase!.value).toBeCloseTo(60, 6);
  });

  it("respecte les limites de la commande", () => {
    const { a } = run({ num: [2], den: [1.5, 1], delay: 0 }, "fast", "PI", { min: 0, max: 1 })!;
    expect(Math.max(...a.time.u!)).toBeLessThan(1.05);
  });

  it("règle aussi un PI", () => {
    for (const [name, plant] of PLANTS.slice(0, 3)) {
      const x = run(plant, "balanced", "PI")!;
      expect(x.r.pid.kd, name).toBe(0);
      expect(x.a.metrics.overshoot!).toBeLessThan(8);
    }
  });

  it("le dit quand aucun PI ne convient", () => {
    expect(tune({ plant: { num: [1], den: [1, 0, 0], delay: 0 }, controller: "PI", priority: "balanced", limits: null })).toBeNull();
  });
});
