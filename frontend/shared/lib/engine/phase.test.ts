import { describe, expect, it } from "vitest";
import { compile, derive, Expr, formulaOf, parametersOf, parseExpr } from "./expression";
import fixtures from "./phase.fixtures.json";
import { equilibria, fate, orbit, Pair, planar, separatrices, Window } from "./phase";

const read = (text: string): Expr => {
  const r = parseExpr(text);
  if (!r.ok) throw new Error(`${text} : ${r.error}`);
  return r.expr;
};
const value = (text: string, x1 = 0, x2 = 0, u = 0, p = {}) => compile(read(text), p)(x1, x2, u);
const system = (f: string, g: string, p: Record<string, number> = {}, u = 0) => planar([read(f), read(g)], p, u);
const near = (a: number, b: number, tol: number, label = "") => expect(Math.abs(a - b), `${label} ${a} au lieu de ${b}`).toBeLessThanOrEqual(tol);

describe("expressions", () => {
  it("lit l’écriture d’un étudiant", () => {
    expect(value("-x1^2", 3)).toBe(-9);
    expect(value("2x1 + 3(x2 - 1)", 2, 4)).toBe(13);
    expect(value("0,5 x1 x2", 4, 3)).toBe(6);
    expect(value("−x₁³ · 2", 2)).toBe(-16);
    expect(value("2^3^2")).toBe(512);
    expect(value("6/2*3")).toBe(9);
    expect(value("racine(x1) + √(x2)", 9, 4)).toBe(5);
    expect(value("sin(pi/2) + signe(-3) + sat(7)")).toBeCloseTo(1, 12);
    expect(value("mu*(1 - x1²)*x2", 2, 1, 0, { mu: 2 })).toBe(-6);
    expect(value("2 -1")).toBe(1);
    expect(value("2*-x1", 3)).toBe(-6);
    expect(value("1e-3 x1", 1000)).toBe(1);
  });
  it.each([
    ["", "Écrivez"], ["sin x1", "parenthèses après sin"], ["ax1", "a*x1"], ["sinx1", "sin(x1)"], ["x + 1", "x1 et x2"], ["cos(t)", "temps"], ["x3", "deux états"],
    ["(x1", "fermante"], ["x1)", "en trop"], ["x1 +", "manque"], ["foo(x1)", "inconnue"], ["x1 ; 2", "inattendu"], ["2 * * 3", "manque"],
  ])("explique l’erreur dans « %s »", (text, message) => {
    const r = parseExpr(text);
    expect(r.ok ? "" : r.error).toContain(message);
  });
  it("trouve les paramètres", () => expect(parametersOf(read("g/l*sin(x1) - d x2 + u"), read("g*S"))).toEqual(["g", "l", "d", "S"]));
  it("dérive exactement", () => {
    const all = ["x1*x2^3 - 4*x1/x2", "sin(x1*x2)/(1 + x2^2)", "exp(-x1)*cos(x2)", "ln(x1) + sqrt(x1*x2)", "atan(x1) + tanh(x2) + tan(x1/3)", "x1^x2 + 2^x1", "abs(x1 - 3)*x2", "cosh(x1) - (-x2)^2", "sat(x1/4) + u*x1"];
    for (const text of all) for (const [name, i] of [["x1", 0], ["x2", 1], ["u", 2]] as const) {
      const e = read(text);
      const [f, d] = [compile(e, {}), compile(derive(e, name), {})];
      const at = [1.3, 0.7, 0.4];
      const [up, down] = [1, -1].map((s) => at.map((v, k) => (k === i ? v + s * 1e-5 : v)) as [number, number, number]);
      near(d(...(at as [number, number, number])), (f(...up) - f(...down)) / 2e-5, 1e-8, `${text} par ${name}`);
    }
  });
  it("écrit une dérivée lisible", () => {
    expect(formulaOf(derive(read("-9,81/l*sin(x1) - d*x2"), "x1"))).toBe("−{9,81|l}·cos(x_{1})");
    expect(formulaOf(derive(read("mu*(1 - x1^2)*x2 - x1"), "x1"))).toBe("−2 μ·x_{1}·x_{2} − 1");
    expect(formulaOf(derive(read("x1 - x1^3"), "x1"))).toBe("1 − 3 x_{1}^{2}");
  });
});

const EQ: Record<string, [string, string, Window]> = {
  pendule: ["x2", "-9,81/0,8*sin(x1) - 0,6*x2 + u", { x: [-1.5, 1.5], y: [-3, 3] }],
  "van-der-pol": ["x2", "1,5*(1 - x1^2)*x2 - x1 + u", { x: [-4, 4], y: [-5, 5] }],
  duffing: ["x2", "x1 - x1^3 - 0,3*x2 + u", { x: [0.5, 2], y: [-2, 2] }],
  proies: ["1,1*x1 - 0,4*x1*x2", "0,1*x1*x2 - 0,4*x2", { x: [1, 12], y: [1, 7] }],
  cuves: ["(u - 0,8*sqrt(x1))/1,5", "(0,8*sqrt(x1) - 0,8*sqrt(x2))/1,5", { x: [0, 3], y: [0, 3] }],
};

describe("plan de phase, comparé à scipy", () => {
  it.each(Object.entries(fixtures))("%s", (name, ref) => {
    const [f, g, w] = EQ[name];
    const s = system(f, g, {}, ref.u);
    ref.t.forEach((t, i) => {
      const run = orbit(s.field, ref.x0 as Pair, t, w);
      expect(run.end).toBe("time");
      near(run.x[run.x.length - 1], ref.x[i][0], 2e-6, `x1(${t})`);
      near(run.y[run.y.length - 1], ref.x[i][1], 2e-6, `x2(${t})`);
    });
    const { points } = equilibria(s, w);
    expect(points).toHaveLength(1);
    points[0].at.forEach((v, i) => near(v, ref.equilibrium[i], 1e-7));
    points[0].a.flat().forEach((v, i) => near(v, ref.a.flat()[i], 1e-5));
    points[0].b.forEach((v, i) => near(v, ref.b[i], 1e-5));
    if (!("cycle" in ref)) return;
    const end = fate(s, ref.x0 as Pair, points, w, ref.duration);
    if (end.kind !== "cycle") throw new Error(end.kind);
    expect(end.limit).toBe(name === "van-der-pol");
    near(end.period, ref.cycle!.period, 1e-4 * ref.cycle!.period, "période");
    [...end.low, ...end.high].forEach((v, i) => near(v, [...ref.cycle!.low, ...ref.cycle!.high][i], 5e-3, "amplitude"));
  });
});

describe("équilibres et destins", () => {
  const W: Window = { x: [-7, 7], y: [-8, 8] };
  it("pendule : foyers stables et cols", () => {
    const { points } = equilibria(system("x2", "-9,81*sin(x1) - 0,4*x2"), W);
    expect(points.map((p) => p.kind)).toEqual(["focus", "saddle", "focus", "saddle", "focus"]);
    near(points[4].at[0], 2 * Math.PI, 1e-9);
  });
  it("les quatre natures et les cas limites", () => {
    const kind = (f: string, g: string) => equilibria(system(f, g), W).points.map((p) => [p.kind, p.stable])[0];
    expect(kind("-x1", "-2*x2")).toEqual(["node", true]);
    expect(kind("x1", "2*x2")).toEqual(["node", false]);
    expect(kind("x1 - 3*x2", "3*x1 + x2")).toEqual(["focus", false]);
    expect(kind("x2", "-x1")).toEqual(["center", null]);
    expect(kind("-x1^3", "-x2")).toEqual(["degenerate", null]);
    expect(kind("-x1", "-x2")).toEqual(["node", true]);
  });
  it("ne prend pas une asymptote pour un équilibre", () => expect(equilibria(system("exp(-x1)", "-x2"), W).points).toHaveLength(0));
  it("signale une ligne d’équilibres", () => {
    const r = equilibria(system("x2", "-x2"), W);
    expect(r.continuum).toBe(true);
    expect(r.points).toHaveLength(1);
  });
  const end = (f: string, g: string, x: Pair, w = W, T = 20) => {
    const s = system(f, g);
    return fate(s, x, equilibria(s, w).points, w, T);
  };
  it("rejoint, tourne, diverge, s’arrête", () => {
    expect(end("x2", "-x1 - 0,2*x2", [3, 0]).kind).toBe("settles");
    expect(end("x2", "-x1", [3, 0])).toMatchObject({ kind: "cycle", limit: false });
    expect(end("x1", "-x2", [1, 1])).toMatchObject({ kind: "escapes", undefined: false });
    expect(end("x1^2", "-x2", [1, 1]).kind).toBe("escapes");
    expect(end("-1", "-sqrt(x1)", [1, 1])).toMatchObject({ kind: "escapes", undefined: true });
    expect(end("x2", "-sin(x1)", [Math.PI, 0]).kind).toBe("rests");
    // Très peu amorti : ce n'est pas une orbite fermée.
    expect(end("x2", "-x1 - 0,004*x2", [3, 0]).kind).not.toBe("cycle");
  });
  it("période du pendule libre à grande amplitude", () => {
    const r = end("x2", "-sin(x1)", [2, 0], { x: [-3, 3], y: [-3, 3] });
    // 4·K(sin 1), intégrale elliptique.
    if (r.kind !== "cycle") throw new Error(r.kind);
    near(r.period, 8.349841, 1e-4);
  });
  it("la frontière sépare deux destins", () => {
    const s = system("x2", "x1 - x1^3 - 0,25*x2");
    const w: Window = { x: [-2.4, 2.4], y: [-2.2, 2.2] };
    const { points } = equilibria(s, w);
    const borders = separatrices(s, points, w, 40);
    expect(borders).toHaveLength(2);
    const i = borders[0].x.findIndex((x, k) => Math.hypot(x, borders[0].y[k]) > 0.8);
    const [x, y] = [borders[0].x[i], borders[0].y[i]];
    const sides = [-0.02, 0.02].map((d) => fate(s, [x + d, y + d], points, w, 40));
    expect(sides.map((f) => f.kind)).toEqual(["settles", "settles"]);
    expect(sides[0].kind === "settles" && sides[1].kind === "settles" && sides[0].at.at[0] * sides[1].at.at[0]).toBeLessThan(0);
  });
});
