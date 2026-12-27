import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import type { ModelEdge, ModelNode } from "./diagramModel";
import { arrange, Turn } from "./layout";

export interface SavedNode extends ModelNode {
  x: number;
  y: number;
  /** Absent : signal vers la droite. */
  turn?: Turn;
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
  template("Actionneur réel", "Commande bornée et retard : le PID s'emballe.", 30,
    [["r", "step-input"], ["e", "sum"], ["c", "pid", { Kp: 1.5, Ki: 0.8 }], ["a", "saturation", { min: -0.8, max: 0.8 }], ["g", "first-order"], ["l", "delay", { L: 0.4 }], ["y", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "a"], ["a", "g"], ["g", "l"], ["l", "y"], ["l", "e", 1]]),
  template("Suivi d'une rampe", "L'erreur de traînage d'une boucle de classe 1.", 15,
    [["r", "ramp"], ["e", "sum"], ["c", "gain", { K: 3 }], ["g", "integrator"], ["y", "scope"], ["y2", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "g"], ["g", "y"], ["g", "e", 1], ["r", "y2"]]),
  template("Systèmes en série", "Deux procédés à la suite, sans retour.", null,
    [["r", "step-input"], ["a", "first-order"], ["b", "second-order"], ["y", "scope"]],
    [["r", "a"], ["a", "b"], ["b", "y"]]),
];

const MAX_NODES = 200;

/** Garde les réglages connus dont la valeur a le bon type ; les autres reprennent leur valeur par défaut. */
function readParams(kind: BlockKind, raw: unknown): Params {
  const given = (raw ?? {}) as Params;
  return Object.fromEntries(Object.entries(DEFINITIONS[kind].defaults).map(([key, base]) => {
    const v = given[key];
    const valid = typeof v === typeof base && (typeof v === "number" ? Number.isFinite(v) : v.length <= 200);
    return [key, valid && (key !== "signs" || /^[+-]{3}$/.test(String(v))) ? v : base];
  }));
}

/** Relit un schéma enregistré, ouvert ou reçu par lien, en écartant tout ce qui n'est plus valable. */
export function readDiagram(text: string | null): SavedDiagram | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as SavedDiagram;
    const nodes = raw.nodes.slice(0, MAX_NODES).filter((n) => Object.hasOwn(DEFINITIONS, n.kind) && Number.isFinite(n.x) && Number.isFinite(n.y)).map((n: SavedNode & { flip?: boolean }): SavedNode => {
      // « flip » : anciens schémas, où un bloc pouvait seulement se retourner.
      const turn = n.flip === true ? 2 : n.turn;
      const label = typeof n.label === "string" ? n.label.trim().slice(0, 40) : "";
      return {
        id: String(n.id), kind: n.kind, x: n.x, y: n.y, params: readParams(n.kind, n.params),
        ...((turn === 1 || turn === 2 || turn === 3) && { turn }), ...(label && { label }),
      };
    });
    const kinds = new Map(nodes.map((n) => [n.id, n.kind]));
    const edges = raw.edges.filter((e) => {
      const [from, to] = [kinds.get(e.source), kinds.get(e.target)];
      return from && to && DEFINITIONS[from].output && Number.isInteger(e.input) && e.input >= 0 && e.input < DEFINITIONS[to].inputs;
    }).map(({ source, target, input }) => ({ source, target, input }));
    return { nodes, edges, duration: typeof raw.duration === "number" && raw.duration > 0 && raw.duration <= 1000 ? raw.duration : null };
  } catch {
    return null;
  }
}
