import { describe, expect, it } from "vitest";
import { flatten, nameOf, runModel } from "./diagramModel";
import * as edit from "./edit";
import type { Flow } from "./edit";
import { overlaps } from "./layout";
import { ADVANCED_TEMPLATES, readDiagram, TEMPLATES } from "./templates";

const ids = (prefix = "n") => {
  let i = 0;
  return () => `${prefix}${i++}`;
};
const open = (title: string) => edit.toFlow([...TEMPLATES, ...ADVANCED_TEMPLATES].find((t) => t.title === title)!.diagram);
const run = (f: Flow) => {
  const r = runModel(edit.toSaved(f));
  if (!r.ok) throw new Error(r.error);
  return r;
};
/** Courbes de chaque sortie, dans l'ordre de leur nom. */
const curves = (f: Flow) => run(f).scopes.map((s) => [s.id, s.time.y] as const).sort(([a], [b]) => a.localeCompare(b)).map(([, y]) => y);
const sameCurves = (a: Flow, b: Flow) => {
  const [x, y] = [curves(a), curves(b)];
  expect(x.length).toBe(y.length);
  x.forEach((c, i) => c.forEach((v, k) => k % 50 === 0 && expect(Math.abs(v - y[i][k])).toBeLessThan(1e-7)));
};
const links = (f: Flow) => flatten(edit.toSaved(f)).edges.map((e) => `${e.source}>${e.target}:${e.input}`).sort();
const collisions = (f: Flow, level?: string) => {
  const boxes = edit.levelOf(f, level).nodes.map((n) => ({ ...n.position, width: n.width!, height: n.height!, id: n.id }));
  return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlaps(a, b)).map((b) => `${a.id}/${b.id}`));
};

describe("regrouper et dégrouper", () => {
  it.each(TEMPLATES.map((t) => t.title))("« %s » : la réponse ne change pas", (title) => {
    const f = open(title);
    const inner = f.nodes.filter((n) => !["scope", "step-input", "ramp"].includes(n.data.kind)).map((n) => n.id);
    // Tous les blocs, puis chaque paire voisine.
    const choices = [inner, ...f.edges.filter((e) => inner.includes(e.source) && inner.includes(e.target)).map((e) => [e.source, e.target])];
    for (const choice of choices) {
      const grouped = edit.settle(edit.group(f, choice, "S", ids()));
      expect(grouped.nodes.find((n) => n.id === "S")).toBeDefined();
      expect(edit.settle(grouped)).toBe(grouped);
      expect(links(grouped)).toEqual(links(f));
      expect([collisions(grouped), collisions(grouped, "S")]).toEqual([[], []]);
      const back = edit.settle(edit.ungroup(grouped, "S"));
      expect(links(back)).toEqual(links(f));
      expect(back.nodes.length).toBe(f.nodes.length);
      expect(collisions(back)).toEqual([]);
    }
    sameCurves(edit.group(f, inner, "S", ids()), f);
  });

  it("emboîte les sous-systèmes, jusqu'à une limite", () => {
    const start = open("Boucle PID");
    let f = start;
    let names = ["c", "g"];
    for (let depth = 0; depth < edit.MAX_DEPTH; depth++) {
      expect(edit.groupProblem(f, names)).toBeNull();
      f = edit.settle(edit.group(f, names, `S${depth}`, ids(`p${depth}-`)));
      names = [`S${depth}`];
    }
    expect(edit.groupProblem(f, names)).toMatch(/emboîtés/);
    sameCurves(f, start);
    expect(readDiagram(JSON.stringify(edit.toSaved(f)))).toEqual(edit.toSaved(f));
  });

  it("copie un sous-système avec son contenu", () => {
    const f = edit.group(open("Systèmes en série"), ["a", "b"], "S", ids("p"));
    const next = edit.settle(edit.duplicate(f, ["S"], ids("copie")));
    expect(next.nodes.length).toBe(f.nodes.length + 5);
    const twin = next.nodes.find((n) => n.selected)!;
    const inner = edit.levelOf(next, twin.id);
    expect(inner.nodes.map((n) => n.data.kind).sort()).toEqual(["first-order", "inport", "outport", "second-order"]);
    expect(inner.edges.length).toBe(3);
    // Mis à la suite, les deux donnent un système d'ordre 6.
    const chained = edit.connect(edit.connect(next, "S", twin.id, 0), twin.id, "y", 0);
    expect(run(chained).stability.poles.length).toBe(6);
  });

  it("supprime le contenu avec le contenant", () => {
    const f = edit.group(open("Boucles en cascade"), ["c2", "g2", "e2"], "S", ids());
    expect(edit.settle(edit.removeBlocks(f, new Set(["S"]))).nodes.map((n) => n.id).sort()).toEqual(["c1", "e1", "g1", "r", "y1", "y2"]);
  });
});

describe("entrées et sorties d'un sous-système", () => {
  it("garde les liaisons quand un port disparaît ou s'ajoute", () => {
    const f = open("Moteur en sous-système");
    // Sans l'entrée Tension, la Charge devient la première entrée et garde son fil.
    const less = edit.settle(edit.atLevel(f, "m", (l) => edit.removeBlocks(l, new Set(["u"]))));
    expect(less.edges.filter((e) => e.target === "m").map((e) => e.id)).toEqual(["d>m:0"]);
    expect(less.nodes.find((n) => n.id === "m")!.data.params).toEqual({ ins: 1, outs: 2 });
    const more = edit.settle(edit.atLevel(f, "m", (l) => edit.addBlock(l, "new", "inport", { at: "center", point: { x: 0, y: 0 } })));
    expect(more.nodes.find((n) => n.id === "new")!.data).toMatchObject({ parent: "m", params: { index: 2 } });
    expect(more.nodes.find((n) => n.id === "m")!.height).toBe(120);
    expect(more.edges.length).toBe(f.edges.length);
  });

  it("nomme les blocs d'après l'endroit où ils sont", () => {
    const saved = edit.toSaved(edit.group(open("Systèmes en série"), ["a"], "S", ids("p")));
    expect(nameOf(saved.nodes, "p0")).toBe("Entrée 1");
    expect(run(open("Moteur en sous-système")).scopes.map((s) => s.label)).toEqual(["Vitesse", "Courant"]);
  });

  it("retire une liaison devenue sans entrée", () => {
    let f: Flow = { nodes: [], edges: [], duration: null };
    for (const k of ["constant", "pulse", "gate"] as const) f = edit.addBlock(f, k, k, { at: "center", point: { x: 0, y: 0 } });
    f = edit.connect(edit.connect(f, "constant", "gate", 0), "pulse", "gate", 1);
    expect(edit.settle(edit.setParams(f, "gate", { gate: "not" })).edges.map((e) => e.id)).toEqual(["constant>gate:0"]);
  });

  it("ne tourne pas en rond quand un sous-système se reboucle à vide", () => {
    let f: Flow = { nodes: [], edges: [], duration: null };
    for (const k of ["subsystem", "gain", "scope"] as const) f = edit.addBlock(f, k, k, { at: "center", point: { x: 0, y: 0 } });
    f = edit.fillSubsystem(f, "subsystem", ids());
    f = edit.fillSubsystem(edit.addBlock(f, "other", "subsystem", { at: "center", point: { x: 0, y: 0 } }), "other", ids("o"));
    f = edit.connect(edit.connect(edit.connect(f, "other", "subsystem", 0), "subsystem", "other", 0), "subsystem", "scope", 0);
    expect(runModel(edit.toSaved(f)).ok).toBe(false);
    expect(links(edit.ungroup(f, "subsystem"))).toEqual([]);
  });
});

describe("modèles avancés", () => {
  const result = (title: string) => run(open(title));
  it("sont rangés, complets et sans avertissement", () => {
    for (const { title, diagram } of ADVANCED_TEMPLATES) {
      const f = edit.toFlow(diagram);
      expect([title, edit.settle(f) === f, run(f).notices, collisions(f), collisions(f, "m")]).toEqual([title, true, [], [], []]);
      expect(readDiagram(JSON.stringify(diagram))).toEqual(diagram);
    }
  });
  it("donnent le comportement annoncé", () => {
    const motor = result("Moteur en sous-système");
    expect(motor.stability.verdict).toBe("stable");
    expect(motor.scopes[0].metrics.finalValue).toBeCloseTo(10, 6);
    const heater = result("Thermostat");
    expect(heater.behaviour).toBe("oscillates");
    // Entre 19,5 et 20,5, τ = 5 : période = 5·ln(20,5/19,5) + 5·ln(10,5/9,5).
    expect(heater.scopes[0].cycle).toEqual({ swing: expect.closeTo(1, 3), period: expect.closeTo(5 * (Math.log(20.5 / 19.5) + Math.log(10.5 / 9.5)), 3) });
    const tank = result("Cuve qui se vide");
    expect([tank.behaviour, tank.scopes[0].metrics.finalValue]).toEqual(["settles", expect.closeTo(1.5, 2)]);
    // De 1 à 3 à +0,6 puis de 3 à 1 à −0,4.
    const filling = result("Remplissage automatique");
    expect(filling.scopes.map((s) => s.cycle)).toEqual([{ swing: expect.closeTo(2, 3), period: expect.closeTo(2 / 0.6 + 2 / 0.4, 2) }, { swing: 1, period: expect.closeTo(2 / 0.6 + 2 / 0.4, 2) }]);
    expect(result("Oscillateur de Van der Pol").behaviour).toBe("oscillates");
  });
});

describe("fichiers abîmés", () => {
  const read = (nodes: object[], edges: object[] = []) => readDiagram(JSON.stringify({ nodes: nodes.map((n) => ({ x: 0, y: 0, params: {}, ...n })), edges, duration: null }))!;
  it("écarte les contenants impossibles", () => {
    expect(read([{ id: "a", kind: "subsystem", parent: "b" }, { id: "b", kind: "subsystem", parent: "a" }, { id: "c", kind: "gain", parent: "x" }, { id: "d", kind: "inport" }, { id: "e", kind: "gain" }]).nodes.map((n) => n.id)).toEqual(["e"]);
  });
  it("remet les réglages dangereux à leur valeur par défaut", () => {
    const { nodes } = read([{ id: "a", kind: "pulse", params: { amplitude: 3, period: 0, duty: 500 } }, { id: "b", kind: "function", params: { fn: "constructor" } }, { id: "c", kind: "compare", params: { test: 4 } }]);
    expect(nodes.map((n) => n.params)).toEqual([{ amplitude: 3, period: 4, duty: 50 }, { fn: "square" }, { test: ">" }]);
  });
});
