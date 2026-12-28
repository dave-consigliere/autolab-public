import { describe, expect, it } from "vitest";
import { readStateLink } from "@/features/etat/model/system";
import { buildScenario } from "@/features/simulation-workspace/model/form";
import { readLabLink } from "@/features/simulation-workspace/model/link";
import { analyse } from "@/shared/lib/engine";
import { fresh, launch, MAX_STARTS, phaseLink, read, readPhaseLink, Setup, zoom } from "./setup";
import { chosenOf, follow, linearModel, linearRun, linearSteps, outcome, portrait, runs } from "./study";
import { CUSTOM, SYSTEMS } from "./systems";

const back = (s: Setup) => readPhaseLink(phaseLink(s).split("/non-lineaire")[1]);
const study = (s: Setup) => {
  const r = read(s);
  return { r, p: portrait(s, r)! };
};
const custom = (f: string, g: string): Setup => ({ ...fresh(SYSTEMS[0]), id: CUSTOM, equations: [f, g], values: {} });

describe("exemples", () => {
  it.each(SYSTEMS)("$name : se lit, a un équilibre et une fin annoncée", (x) => {
    const s = fresh(x);
    const { r, p } = study(s);
    expect(r.errors).toEqual([null, null]);
    expect(p.points.length).toBeGreaterThan(0);
    expect(runs(s, p)[0].end).toBe("time");
    const end = follow(s, p)!;
    expect(end.kind).toBe({ pendule: "settles", "van-der-pol": "cycle", duffing: "settles", proies: "cycle", cuves: "settles" }[x.id]);
    expect(outcome(end, s.view).title).toBe({ pendule: "Se pose", "van-der-pol": "Cycle limite", duffing: "Se pose", proies: "Orbite fermée", cuves: "Se pose" }[x.id]);
    // Les paramètres déclarés sont exactement ceux des équations.
    expect(read({ ...s, id: CUSTOM }).parameters.map((q) => q.name).sort()).toEqual(x.parameters.map((q) => q.name).sort());
    for (const q of p.points) expect(linearSteps(r.f!, q, r).length).toBeGreaterThan(3);
  });
  it("le pendule fait bien un tour avant de se poser", () => {
    const s = fresh(SYSTEMS[0]);
    const end = follow(s, study(s).p)!;
    expect(end.kind === "settles" && end.at.at[0]).toBeCloseTo(2 * Math.PI, 6);
    // Poussé plus fort, il en fait deux et se pose hors du cadre.
    const far: Setup = { ...s, starts: [[4, 6]] };
    const beyond = follow(far, study(far).p)!;
    expect(beyond.kind === "settles" && beyond.at.at[0]).toBeCloseTo(4 * Math.PI, 6);
    expect(outcome(beyond, s.view).text).toContain("hors du cadre");
  });
});

describe("modèle linéarisé", () => {
  it("colle au vrai système pour un petit écart, et s'en éloigne pour un grand", () => {
    const base = fresh(SYSTEMS[0]);
    const gap = (angle: number) => {
      const s: Setup = { ...base, starts: [[angle, 0]], duration: 5 };
      const { p } = study(s);
      const e = chosenOf([0, 0], s.view, p.points)!;
      const [real, linear] = [runs(s, p)[0], linearRun(s, e)];
      return Math.abs(real.x.at(-1)! - linear.x.at(-1)!) / angle;
    };
    expect(gap(0.02)).toBeLessThan(1e-3);
    expect(gap(2)).toBeGreaterThan(0.1);
  });
  it("s'ouvre dans le laboratoire avec le bon gain statique", () => {
    // Deux cuves : le niveau vaut (u/a)², donc dh/du = 2u/a².
    const x = SYSTEMS.find((q) => q.id === "cuves")!;
    const s: Setup = { ...fresh(x), u: 1.2, values: { a: 0.9, S: 2 } };
    const { r, p } = study(s);
    const m = linearModel(p.points[0], r)!;
    const built = buildScenario(readLabLink(m.lab.slice(m.lab.indexOf("#")))!.form);
    if (!built.ok) throw new Error(built.error);
    const a = analyse(built.scenario);
    expect(a.stability.verdict).toBe("stable");
    expect(a.metrics.finalValue).toBeCloseTo((2 * 1.2) / 0.81, 3);
    const state = readStateLink(m.state.slice(m.state.indexOf("#")))!;
    expect(state.model.c).toEqual([0, 1]);
    expect(state.names).toEqual(["niveau 1", "niveau 2"]);
  });
  it("n'existe pas quand la commande n'agit pas", () => {
    const { r, p } = study(fresh(SYSTEMS.find((q) => q.id === "proies")!));
    expect(linearModel(p.points[0], r)).toBeNull();
  });
});

describe("équations libres", () => {
  it("chaque lettre inconnue devient un curseur", () => {
    const r = read(custom("x2", "-k*x1 - c*x2 + u"));
    expect(r.parameters.map((p) => p.name)).toEqual(["k", "c"]);
    expect(r.input).not.toBeNull();
    expect(read(custom("x2", "-x1")).input).toBeNull();
  });
  it("garde l'équation juste quand l'autre est fausse", () => {
    const r = read(custom("x2", "-k*x1 +"));
    expect(r.f).toBeNull();
    expect(r.errors[0]).toBeNull();
    expect(r.errors[1]).toContain("manque");
  });
});

describe("lien", () => {
  it("contient tout le réglage", () => {
    const a: Setup = { ...fresh(SYSTEMS[2]), u: 0.15, values: { d: 0.4 }, starts: [[1, 2], [-0.5, 0.25]], view: { x: [-3, 3], y: [-1, 4] }, duration: 22, compare: true };
    expect(back(a)).toEqual(a);
    const b: Setup = { ...custom("x2", "-k*sin(x1) + u"), values: { k: 3 }, u: 1 };
    expect(back(b)).toEqual(b);
    for (const x of SYSTEMS) expect(back(fresh(x))).toEqual(fresh(x));
  });
  it("ignore ce qui est illisible", () => {
    expect(readPhaseLink("#autre")).toBeNull();
    expect(readPhaseLink("#systeme?f=x2")).toBeNull();
    expect(readPhaseLink("#systeme?exemple=pendule&u=abc&departs=1;x,2&cadre=3,1;0,1&duree=-4&p=zz:3;l:")).toEqual(fresh(SYSTEMS[0]));
  });
});

it("le cadre garde son centre, ou son zéro", () => {
  expect(zoom({ x: [-2, 4], y: [0, 3] }, 2, true)).toEqual({ x: [-5, 7], y: [0, 6] });
  expect(zoom({ x: [-2, 4], y: [0, 3] }, 2, false).y).toEqual([-1.5, 4.5]);
  expect(zoom({ x: [0, 1e4], y: [0, 1] }, 2, true)).toEqual({ x: [0, 1e4], y: [0, 1] });
});
it("garde les derniers départs", () => {
  let list: [number, number][] = [];
  for (let i = 0; i < 9; i++) list = launch(list, [i, 0]);
  expect(list).toHaveLength(MAX_STARTS);
  expect(list.at(-1)).toEqual([8, 0]);
});
