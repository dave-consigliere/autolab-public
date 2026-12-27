import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import type { ModelEdge, ModelNode } from "./diagramModel";
import { arrange } from "./layout";

export interface SavedNode extends ModelNode {
  x: number;
  y: number;
  /** Bloc retourné : entrée à droite, sortie à gauche, pour une chaîne de retour. */
  flip?: boolean;
}

export interface SavedDiagram {
  nodes: SavedNode[];
  edges: ModelEdge[];
  duration: number | null;
}

type Entry = [id: string, kind: BlockKind, params?: Params];
type Wire = [source: string, target: string, input?: number];

/** Les positions sont calculées par le rangement automatique. */
const template = (title: string, text: string, duration: number | null, blocks: Entry[], wires: Wire[]): { title: string; text: string; diagram: SavedDiagram } => ({
  title, text, diagram: arrange({
    duration,
    nodes: blocks.map(([id, kind, params]) => ({ id, kind, x: 0, y: 0, params: { ...DEFINITIONS[kind].defaults, ...params } })),
    edges: wires.map(([source, target, input = 0]) => ({ source, target, input })),
  }),
});

export const TEMPLATES = [
  template("Boucle PID", "Un correcteur, un procédé, un retour.", null,
    [["r", "step-input"], ["e", "sum"], ["c", "pid"], ["g", "second-order"], ["y", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "g"], ["g", "y"], ["g", "e", 1]]),
  template("Boucle avec perturbation", "Une charge arrive à 5 s, le PI la compense.", 15,
    [["r", "step-input"], ["e", "sum"], ["c", "pid"], ["d", "disturbance"], ["v", "sum"], ["g", "first-order"], ["y", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "v"], ["d", "v", 2], ["v", "g"], ["g", "y"], ["g", "e", 1]]),
  template("Boucle avec capteur", "La mesure passe par un capteur lent.", null,
    [["r", "step-input"], ["e", "sum"], ["c", "pid", { Kp: 1.5, Ki: 0.6 }], ["g", "first-order"], ["y", "scope"], ["h", "first-order", { K: 1, tau: 0.2 }]],
    [["r", "e"], ["e", "c"], ["c", "g"], ["g", "y"], ["g", "h"], ["h", "e", 1]]),
  template("Boucles en cascade", "Une boucle rapide dans une boucle lente.", null,
    [["r", "step-input"], ["e1", "sum"], ["c1", "pid", { Kp: 1.2, Ki: 0.4 }], ["e2", "sum"], ["c2", "gain", { K: 5 }],
      ["g2", "first-order", { K: 1, tau: 0.3 }], ["g1", "first-order", { K: 2, tau: 2 }], ["y1", "scope"], ["y2", "scope"]],
    [["r", "e1"], ["e1", "c1"], ["c1", "e2"], ["e2", "c2"], ["c2", "g2"], ["g2", "e2", 1], ["g2", "g1"], ["g2", "y2"], ["g1", "y1"], ["g1", "e1", 1]]),
  template("Systèmes en série", "Deux procédés à la suite, sans retour.", null,
    [["r", "step-input"], ["a", "first-order"], ["b", "second-order"], ["y", "scope"]],
    [["r", "a"], ["a", "b"], ["b", "y"]]),
];

/** Relit un schéma enregistré en écartant tout ce qui n'est plus valable. */
export function readDiagram(text: string | null): SavedDiagram | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as SavedDiagram;
    const nodes = raw.nodes.filter((n) => n.kind in DEFINITIONS && Number.isFinite(n.x) && Number.isFinite(n.y))
      .map((n): SavedNode => ({
        id: String(n.id), kind: n.kind, x: n.x, y: n.y, params: { ...DEFINITIONS[n.kind].defaults, ...n.params }, ...(n.flip === true && { flip: true }),
      }));
    const ids = new Set(nodes.map((n) => n.id));
    const edges = raw.edges.filter((e) => ids.has(e.source) && ids.has(e.target) && Number.isInteger(e.input));
    return { nodes, edges, duration: typeof raw.duration === "number" && raw.duration > 0 ? raw.duration : null };
  } catch {
    return null;
  }
}
