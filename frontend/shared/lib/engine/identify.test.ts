import { describe, expect, it } from "vitest";
import { heldResponse, identify, resample } from "./identify";
import { stepResponse } from "./statespace";

/** Bruit gaussien reproductible. */
function noise(seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
}

const times = (span: number, n: number) => Array.from({ length: n + 1 }, (_, i) => (span * i) / n);

function essai(num: number[], den: number[], delay: number, span: number, n: number, o: { from?: number; to?: number; at?: number; y0?: number; sigma?: number } = {}) {
  const { from = 0, to = 1, at = 0, y0 = 0, sigma = 0 } = o;
  const t = times(span, n);
  const g = noise(7);
  const y = stepResponse(num, den, t, at + delay).map((v) => y0 + (to - from) * v + sigma * g());
  return { t, u: t.map((v) => (v >= at - 1e-9 ? to : from)), y };
}

describe("réponse à une commande en escalier", () => {
  it("retrouve la réponse exacte à un échelon, même avec un retard qui tombe entre deux mesures", () => {
    const t = times(10, 200);
    const y = heldResponse({ num: [2], den: [1, 0.6, 1] }, 0.337, 0.05, t.map(() => 1));
    stepResponse([2], [1, 0.6, 1], t, 0.337).forEach((v, i) => expect(y[i]).toBeCloseTo(v, 9));
  });
});

describe("identification", () => {
  it("retrouve un 1er ordre avec retard sans bruit", () => {
    const { best, models } = identify(essai([2], [1.5, 1], 0.4, 10, 300));
    expect(best).toBe("first");
    expect(models.first.K).toBeCloseTo(2, 3);
    expect(models.first.tau).toBeCloseTo(1.5, 3);
    expect(models.first.delay).toBeCloseTo(0.4, 3);
    expect(models.first.fit).toBeGreaterThan(99.9);
  });

  it("n'invente pas de retard quand le bruit seul en suggère un", () => {
    const { models } = identify(essai([8], [0.35, 1], 0, 2.6, 260, { to: 12, at: 0.2, sigma: 0.9 }));
    expect(models.first.delay).toBe(0);
    expect(Math.abs(models.first.tau - 0.35)).toBeLessThan(0.01);
  });

  it("retrouve un four mesuré autour d'un point de fonctionnement, avec du bruit", () => {
    const r = identify(essai([3], [120, 1], 25, 900, 450, { from: 20, to: 35, at: 60, y0: 48, sigma: 0.5 }));
    expect(r.best).toBe("first");
    expect(Math.abs(r.models.first.K - 3)).toBeLessThan(0.05);
    expect(Math.abs(r.models.first.tau - 120)).toBeLessThan(4);
    expect(Math.abs(r.models.first.delay - 25)).toBeLessThan(3);
    expect(r.warnings).toEqual([]);
  });

  it.each([[0.05, 12], [0.3, 4], [0.9, 2]])("retrouve un 2nd ordre bruité, ζ = %f et ωn = %f", (z, w) => {
    const r = identify(essai([5 * w * w], [1, 2 * z * w, w * w], 0, 10, 600, { to: 2, at: 0.5, sigma: 0.1 }));
    expect(r.best).toBe("second");
    expect(Math.abs(r.models.second.K / 5 - 1)).toBeLessThan(0.02);
    expect(Math.abs(r.models.second.zeta / z - 1)).toBeLessThan(0.08);
    expect(Math.abs(r.models.second.wn / w - 1)).toBeLessThan(0.04);
  });

  it("reconnaît un intégrateur", () => {
    const r = identify(essai([0.8], [0.5, 1, 0], 0.2, 8, 200, { to: 3, at: 1, sigma: 0.05 }));
    expect(r.best).toBe("integrator");
    expect(Math.abs(r.models.integrator.K - 0.8)).toBeLessThan(0.02);
  });

  it("accepte un gain négatif et un pas de temps irrégulier", () => {
    const e = essai([-4], [2, 1], 0, 12, 600);
    const keep = (_: number, i: number) => i % 7 !== 3 && i % 5 !== 1;
    const r = identify({ t: e.t.filter(keep), u: e.u.filter(keep), y: e.y.filter(keep) });
    expect(r.models.first.K).toBeCloseTo(-4, 1);
    expect(r.models.first.tau).toBeCloseTo(2, 1);
  });

  it("prévient quand l'essai est trop court", () => {
    const { warnings } = identify(essai([2], [10, 1], 0, 9, 200, { sigma: 0.002 }));
    expect(warnings.some((w) => w.includes("prolongez"))).toBe(true);
  });

  it("allège un long fichier sans déplacer la réponse", () => {
    const e = essai([1], [1, 1], 0, 10, 40000);
    const d = resample(e);
    expect(d.t.length).toBeLessThanOrEqual(1501);
    const i = d.t.findIndex((v) => v >= 1);
    expect(d.y[i]).toBeCloseTo(1 - Math.exp(-d.t[i]), 4);
  });
});
