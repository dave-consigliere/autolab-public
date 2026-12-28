import { describe, expect, it } from "vitest";
import type { BlockKind } from "./blockDefinitions";
import { runModel } from "./diagramModel";
import * as edit from "./edit";
import type { Flow } from "./edit";
import { arrange, overlaps, sizeOf } from "./layout";
import { readDiagram, TEMPLATES } from "./templates";

const empty: Flow = { nodes: [], edges: [], duration: null };
const origin = { x: 0, y: 0 };
const wires = (f: Flow) => f.edges.map((e) => e.id).sort();
/** Clics successifs dans la palette. */
const click = (...kinds: BlockKind[]) => kinds.reduce((f, k) => edit.addBlock(f, k, k, { at: "auto", point: origin }), empty);
const pid = () => edit.toFlow(TEMPLATES[0].diagram);

const boxes = (f: Flow) => f.nodes.map((n) => ({ ...n.position, width: n.width!, height: n.height! }));
const collisions = (f: Flow) => boxes(f).flatMap((a, i, all) => all.slice(i + 1).filter((b) => overlaps(a, b)));

describe("poser des blocs", () => {
  it("relie à la suite les blocs ajoutés par clics", () => {
    const f = click("step-input", "sum", "pid", "first-order", "scope");
    expect(wires(f)).toEqual(["first-order>scope:0", "pid>first-order:0", "step-input>sum:0", "sum>pid:0"]);
    expect(collisions(f)).toEqual([]);
    expect(new Set(f.nodes.map((n) => n.position.y)).size).toBe(1);
    expect(runModel(edit.toSaved(f)).ok).toBe(true);
  });

  it("n’empile jamais deux blocs", () => {
    let f = empty;
    for (let i = 0; i < 6; i++) f = edit.addBlock(f, `g${i}`, "gain", { at: "center", point: origin });
    expect(collisions(f)).toEqual([]);
  });

  it("insère un bloc sur une liaison et décale la suite", () => {
    const f = edit.addBlock(pid(), "k", "gain", { at: "wire", point: { x: 300, y: 40 }, edgeId: "c>g:0", turn: 0 });
    expect(wires(f)).toEqual(["c>k:0", "e>c:0", "g>e:1", "g>y:0", "k>g:0", "r>e:0"]);
    expect(collisions(f)).toEqual([]);
  });

  it("retourne un bloc inséré dans un retour", () => {
    const f = edit.addBlock(pid(), "h", "gain", { at: "wire", point: { x: 500, y: 220 }, edgeId: "g>e:1", turn: 2 });
    expect(f.nodes.find((n) => n.id === "h")!.data.turn).toBe(2);
    expect(wires(f)).toContain("h>e:1");
    expect(collisions(f)).toEqual([]);
  });

  it.each([0, 1, 2, 3] as const)("insère un bloc dans une chaîne orientée %i sans chevauchement", (turn) => {
    let f = edit.addBlock(empty, "r", "step-input", { at: "center", point: origin });
    f = edit.turnBlock(f, "r", turn);
    for (const k of ["first-order", "scope"] as const) f = edit.addBlock(f, k, k, { at: "auto", point: origin });
    f = edit.addBlock(f, "k", "pid", { at: "wire", point: origin, edgeId: "r>first-order:0", turn });
    expect(wires(f)).toEqual(["first-order>scope:0", "k>first-order:0", "r>k:0"]);
    expect(collisions(f)).toEqual([]);
    const middles = boxes(f).map((b) => (turn % 2 ? b.x + b.width / 2 : b.y + b.height / 2));
    expect(new Set(middles).size).toBe(1);
  });

  it("limite le nombre de sorties", () => {
    let f = empty;
    for (let i = 0; i < 6; i++) f = edit.addBlock(f, `y${i}`, "scope", { at: "center", point: origin });
    expect(f.nodes).toHaveLength(4);
  });
});

describe("tourner et renommer", () => {
  it("fait le tour complet et suit le sens choisi pour la suite", () => {
    let f = click("gain");
    for (const turn of [1, 2, 3, 0]) {
      f = edit.rotateSelected(f, 1);
      expect(f.nodes[0].data.turn).toBe(turn);
    }
    f = edit.addBlock(edit.turnBlock(f, "gain", 1), "pid", "pid", { at: "auto", point: origin });
    expect(f.nodes[1].data.turn).toBe(1);
    expect(f.nodes[1].position.y).toBeGreaterThan(f.nodes[0].position.y);
    expect(wires(f)).toEqual(["gain>pid:0"]);
    expect(collisions(f)).toEqual([]);
  });

  it("déplace les entrées d’un sommateur avec sa rotation", () => {
    let f = edit.addBlock(click("sum"), "g", "gain", { at: "center", point: { x: 600, y: 600 } });
    f = edit.turnBlock(f, "sum", 2);
    const { x, y } = f.nodes[0].position;
    expect(edit.pickInput(f, "g", "sum", { x: x + 80, y: y + 40 })).toBe(0);
    expect(edit.pickInput(f, "g", "sum", { x: x + 40, y })).toBe(1);
  });

  it("garde le sens et le nom à l’enregistrement, et relit les anciens blocs retournés", () => {
    const f = edit.renameBlock(edit.turnBlock(pid(), "g", 3), "g", "Moteur");
    const saved = readDiagram(JSON.stringify(edit.toSaved(f)))!;
    expect(saved.nodes.find((n) => n.id === "g")).toMatchObject({ turn: 3, label: "Moteur" });
    const r = runModel(saved);
    expect(r.ok && r.scopes[0].label).toBe("Moteur");
    expect(readDiagram(JSON.stringify({ nodes: [{ id: "a", kind: "gain", x: 0, y: 0, params: { K: "x" }, flip: true }], edges: [], duration: null })))
      .toEqual({ nodes: [{ id: "a", kind: "gain", x: 0, y: 0, params: { K: 2 }, turn: 2 }], edges: [], duration: null });
  });
});

describe("relier", () => {
  it("choisit l’entrée « − » pour fermer une boucle, la plus proche sinon", () => {
    const f = edit.removeBlocks(pid(), new Set(), new Set(["g>e:1"]));
    const sum = f.nodes.find((n) => n.id === "e")!.position;
    expect(edit.pickInput(f, "g", "e", sum)).toBe(1);
    const more = edit.addBlock(f, "d", "disturbance", { at: "center", point: { x: 0, y: -300 } });
    expect(edit.pickInput(more, "d", "e", { x: sum.x + 40, y: sum.y })).toBe(2);
  });

  it("refuse une source comme arrivée et un bloc relié à lui-même", () => {
    expect(edit.pickInput(pid(), "g", "r", origin)).toBeNull();
    expect(edit.pickInput(pid(), "g", "g", origin)).toBeNull();
    const f = pid();
    expect(edit.connect(f, "g", "g", 0)).toBe(f);
  });

  it("remplace la liaison déjà présente sur une entrée", () => {
    expect(wires(edit.connect(pid(), "r", "y", 0))).not.toContain("g>y:0");
  });
});

describe("supprimer et dupliquer", () => {
  it("retire un bloc avec ses liaisons", () => {
    expect(wires(edit.removeBlocks(pid(), new Set(["g"])))).toEqual(["e>c:0", "r>e:0"]);
  });

  it("copie les réglages et les liaisons internes", () => {
    let i = 0;
    const f = edit.duplicate(edit.setParams(pid(), "c", { Kp: 7 }), ["e", "c"], () => `n${i++}`);
    expect(f.nodes.find((n) => n.id === "n1")!.data.params.Kp).toBe(7);
    expect(wires(f)).toContain("n0>n1:0");
    expect(f.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual(["n0", "n1"]);
    expect(collisions(f)).toEqual([]);
  });
});

describe("rangement", () => {
  it.each(TEMPLATES)("$title : sans chevauchement, inchangé si on le range à nouveau", ({ diagram }) => {
    expect(collisions(edit.toFlow(diagram))).toEqual([]);
    expect(arrange(diagram)).toEqual(diagram);
  });

  it("place le capteur sous la chaîne et le retourne", () => {
    const { nodes } = TEMPLATES.find((t) => t.title === "Boucle avec capteur")!.diagram;
    const h = nodes.find((n) => n.id === "h")!;
    expect(h.turn).toBe(2);
    expect(h.y).toBeGreaterThan(nodes.find((n) => n.id === "g")!.y);
  });

  it("supporte des blocs isolés et une boucle sans source", () => {
    const f = [["a", "gain"], ["b", "integrator"], ["c", "pid"]] as const;
    let d = f.reduce((s, [id, k]) => edit.addBlock(s, id, k, { at: "center", point: origin }), empty);
    d = edit.connect(edit.connect(d, "a", "b", 0), "b", "a", 0);
    expect(collisions(edit.tidy(d))).toEqual([]);
  });
});

it("la largeur d’un bloc suit sa formule", () => {
  expect(sizeOf("transfer", { num: "1", den: "(s+1)^4" }).width).toBeGreaterThan(sizeOf("transfer", { num: "1", den: "s+1" }).width);
});
