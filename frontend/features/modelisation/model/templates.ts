import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import type { ModelEdge, ModelNode } from "./diagramModel";

export interface SavedDiagram {
  nodes: (ModelNode & { x: number; y: number })[];
  edges: ModelEdge[];
  duration: number | null;
}

const node = (id: string, kind: BlockKind, x: number, y: number, params: Params = {}) =>
  ({ id, kind, x, y, params: { ...DEFINITIONS[kind].defaults, ...params } });
const link = (source: string, target: string, input = 0): ModelEdge => ({ source, target, input });

export const TEMPLATES: { title: string; diagram: SavedDiagram }[] = [
  {
    title: "Boucle PID",
    diagram: {
      duration: null,
      nodes: [
        node("r", "step-input", 0, 0), node("e", "sum", 240, 10), node("c", "pid", 346, 0),
        node("g", "second-order", 586, 0), node("y", "scope", 836, 0),
      ],
      edges: [link("r", "e"), link("e", "c"), link("c", "g"), link("g", "y"), link("g", "e", 1)],
    },
  },
  {
    title: "Boucle avec perturbation",
    diagram: {
      duration: 15,
      nodes: [
        node("r", "step-input", 0, 0), node("e", "sum", 230, 10), node("c", "pid", 326, 0),
        node("d", "disturbance", 326, -130), node("v", "sum", 556, 10),
        node("g", "first-order", 652, 0), node("y", "scope", 902, 0),
      ],
      edges: [link("r", "e"), link("e", "c"), link("c", "v"), link("d", "v", 2), link("v", "g"), link("g", "y"), link("g", "e", 1)],
    },
  },
  {
    title: "Boucles en cascade",
    diagram: {
      duration: null,
      nodes: [
        node("r", "step-input", 0, 0), node("e1", "sum", 230, 10), node("c1", "pid", 326, 0, { Kp: 1.2, Ki: 0.4 }),
        node("e2", "sum", 556, 10), node("c2", "gain", 652, 0, { K: 5 }), node("g2", "first-order", 882, 0, { K: 1, tau: 0.3 }),
        node("g1", "first-order", 1132, 0, { K: 2, tau: 2 }), node("y1", "scope", 1382, 0), node("y2", "scope", 1132, -120),
      ],
      edges: [
        link("r", "e1"), link("e1", "c1"), link("c1", "e2"), link("e2", "c2"), link("c2", "g2"), link("g2", "e2", 1),
        link("g2", "g1"), link("g2", "y2"), link("g1", "y1"), link("g1", "e1", 1),
      ],
    },
  },
  {
    title: "Systèmes en série",
    diagram: {
      duration: null,
      nodes: [
        node("r", "step-input", 0, 0), node("a", "first-order", 250, 0), node("b", "second-order", 500, 0), node("y", "scope", 770, 0),
      ],
      edges: [link("r", "a"), link("a", "b"), link("b", "y")],
    },
  },
];

/** Relit un schéma enregistré en écartant tout ce qui n'est plus valable. */
export function readDiagram(text: string | null): SavedDiagram | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as SavedDiagram;
    const nodes = raw.nodes.filter((n) => n.kind in DEFINITIONS && Number.isFinite(n.x) && Number.isFinite(n.y))
      .map((n) => node(String(n.id), n.kind, n.x, n.y, n.params));
    const ids = new Set(nodes.map((n) => n.id));
    const edges = raw.edges.filter((e) => ids.has(e.source) && ids.has(e.target) && Number.isInteger(e.input));
    return { nodes, edges, duration: typeof raw.duration === "number" && raw.duration > 0 ? raw.duration : null };
  } catch {
    return null;
  }
}
