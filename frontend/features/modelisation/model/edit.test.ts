import { describe, expect, it } from "vitest";
import type { BlockKind } from "./blockDefinitions";
import { runModel } from "./diagramModel";
import * as edit from "./edit";
import type { Flow } from "./edit";
import { arrange, overlaps, sizeOf } from "./layout";
import { TEMPLATES } from "./templates";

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

  it("n'empile jamais deux blocs", () => {
    let f = empty;
    for (let i = 0; i < 6; i++) f = edit.addBlock(f, `g${i}`, "gain", { at: "center", point: origin });
    expect(collisions(f)).toEqual([]);
  });

  it("insère un bloc sur une liaison et décale la suite", () => {
    const f = edit.addBlock(pid(), "k", "gain", { at: "wire", point: { x: 300, y: 40 }, edgeId: "c>g:0" });
    expect(wires(f)).toEqual(["c>k:0", "e>c:0", "g>e:1", "g>y:0", "k>g:0", "r>e:0"]);
    expect(collisions(f)).toEqual([]);
  });

  it("retourne un bloc inséré dans un retour", () => {
    const f = edit.addBlock(pid(), "h", "gain", { at: "wire", point: { x: 500, y: 220 }, edgeId: "g>e:1" });
    expect(f.nodes.find((n) => n.id === "h")!.data.flip).toBe(true);
    expect(wires(f)).toContain("h>e:1");
  });

  it("limite le nombre de sorties", () => {
    let f = empty;
    for (let i = 0; i < 6; i++) f = edit.addBlock(f, `y${i}`, "scope", { at: "center", point: origin });
    expect(f.nodes).toHaveLength(4);
  });
});

describe("relier", () => {
  it("choisit l'entrée « − » pour fermer une boucle, la plus proche sinon", () => {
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
    expect(h.flip).toBe(true);
    expect(h.y).toBeGreaterThan(nodes.find((n) => n.id === "g")!.y);
  });

  it("supporte des blocs isolés et une boucle sans source", () => {
    const f = [["a", "gain"], ["b", "integrator"], ["c", "pid"]] as const;
    let d = f.reduce((s, [id, k]) => edit.addBlock(s, id, k, { at: "center", point: origin }), empty);
    d = edit.connect(edit.connect(d, "a", "b", 0), "b", "a", 0);
    expect(collisions(edit.tidy(d))).toEqual([]);
  });
});

it("la largeur d'un bloc suit sa formule", () => {
  expect(sizeOf("transfer", { num: "1", den: "(s+1)^4" }).width).toBeGreaterThan(sizeOf("transfer", { num: "1", den: "s+1" }).width);
});
