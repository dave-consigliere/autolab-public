import { describe, expect, it } from "vitest";
import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import { Model, runModel } from "./diagramModel";
import { readDiagram, TEMPLATES } from "./templates";

const n = (id: string, kind: BlockKind, params: Params = {}) => ({ id, kind, params: { ...DEFINITIONS[kind].defaults, ...params } });
const chain = (nodes: Model["nodes"], wired = nodes): Model => ({
  nodes, duration: 20, edges: wired.slice(1).map((t, i) => ({ source: wired[i].id, target: t.id, input: 0 })),
});
const ok = (m: Model) => {
  const r = runModel(m);
  if (!r.ok) throw new Error(r.error);
  return r;
};
const final = (m: Model) => ok(m).scopes[0].metrics.finalValue;

describe("schéma dessiné et résultat simulé", () => {
  it("applique l’amplitude de l’échelon", () => {
    expect(final(chain([n("r", "step-input", { amplitude: 5 }), n("g", "first-order"), n("y", "scope")]))).toBeCloseTo(10, 9);
  });

  it("n’ignore aucun bloc de la chaîne", () => {
    expect(final(chain([n("r", "step-input"), n("a", "first-order"), n("b", "second-order"), n("y", "scope")]))).toBeCloseTo(4, 9);
  });

  it("simule le vrai 2nd ordre dans une boucle PID", () => {
    const r = ok(TEMPLATES[0].diagram);
    expect(r.scopes[0].metrics.overshoot).toBeCloseTo(31.1, 0);
    expect(r.notices).toEqual([]);
  });

  it("avertit quand un PID n’est pas bouclé ou qu’un bloc est ignoré", () => {
    const wired = [n("r", "step-input"), n("c", "pid"), n("g", "first-order"), n("y", "scope")];
    const r = ok(chain([...wired, n("d", "disturbance")], wired));
    expect(r.notices).toHaveLength(2);
    expect(r.notices.join()).toMatch(/Perturbation.*ignoré[\s\S]*PID.*boucle/);
  });

  it("explique ce qui manque", () => {
    expect(runModel(chain([n("r", "step-input")]))).toMatchObject({ ok: false, error: expect.stringContaining("Scope") });
    expect(runModel(chain([n("g", "gain"), n("y", "scope")]))).toMatchObject({ ok: false, error: expect.stringContaining("source") });
    expect(runModel(chain([n("r", "step-input"), n("g", "transfer", { num: "s^2", den: "s+1" }), n("y", "scope")])))
      .toMatchObject({ ok: false, error: expect.stringContaining("degré") });
  });
});

describe("modèles fournis et enregistrement", () => {
  it.each(TEMPLATES)("$title : stable, sans avertissement, relu à l’identique", ({ diagram }) => {
    const r = ok(diagram);
    expect(r.stability.verdict).toBe("stable");
    expect(r.notices).toEqual([]);
    expect(readDiagram(JSON.stringify(diagram))).toEqual(diagram);
  });

  it("écarte un enregistrement illisible ou un bloc inconnu", () => {
    expect(readDiagram("{")).toBeNull();
    expect(readDiagram('{"nodes":[{"id":"a","kind":"inconnu","x":0,"y":0}],"edges":[{"source":"a","target":"b","input":0}]}'))
      .toEqual({ nodes: [], edges: [], duration: null });
  });
});
