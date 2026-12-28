import { BlockKind, DEFINITIONS, inputsOf, isPort, outputsOf, Params } from "./blockDefinitions";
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

type Entry = [id: string, kind: BlockKind, params?: Params, label?: string, parent?: string];
type Wire = [source: string, target: string, input?: number, output?: number];

/** Les positions sont calculées par le rangement automatique, sauf celles données dans `places`. */
const template = (title: string, text: string, duration: number | null, blocks: Entry[], wires: Wire[], places: Record<string, [x: number, y: number, turn?: Turn]> = {}): { title: string; text: string; diagram: SavedDiagram } => {
  const diagram = arrange({
    duration,
    nodes: blocks.map(([id, kind, params, label, parent]) => ({ id, kind, x: 0, y: 0, params: { ...DEFINITIONS[kind].defaults, ...params }, ...(label && { label }), ...(parent && { parent }) })),
    edges: wires.map(([source, target, input = 0, output]) => ({ source, target, input, ...(output && { output }) })),
  });
  const nodes = diagram.nodes.map((n) => {
    if (!places[n.id]) return n;
    const [x, y, turn] = places[n.id];
    const moved: SavedNode = { ...n, x, y };
    delete moved.turn;
    return turn ? { ...moved, turn } : moved;
  });
  return { title, text, diagram: { ...diagram, nodes } };
};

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
  template("Actionneur réel", "Commande bornée et retard : le PID s’emballe.", 30,
    [["r", "step-input"], ["e", "sum"], ["c", "pid", { Kp: 1.5, Ki: 0.8 }], ["a", "saturation", { min: -0.8, max: 0.8 }], ["g", "first-order"], ["l", "delay", { L: 0.4 }], ["y", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "a"], ["a", "g"], ["g", "l"], ["l", "y"], ["l", "e", 1]]),
  template("Suivi d’une rampe", "L’erreur de traînage d’une boucle de classe 1.", 15,
    [["r", "ramp"], ["e", "sum"], ["c", "gain", { K: 3 }], ["g", "integrator"], ["y", "scope"], ["y2", "scope"]],
    [["r", "e"], ["e", "c"], ["c", "g"], ["g", "y"], ["g", "e", 1], ["r", "y2"]]),
  template("Systèmes en série", "Deux procédés à la suite, sans retour.", null,
    [["r", "step-input"], ["a", "first-order"], ["b", "second-order"], ["y", "scope"]],
    [["r", "a"], ["a", "b"], ["b", "y"]]),
];

/** Schémas qui montrent les blocs mathématiques, logiques et les sous-systèmes. */
export const ADVANCED_TEMPLATES = [
  template("Moteur en sous-système", "Induit et rotor rangés dans un bloc, asservis en vitesse.", 4,
    [["r", "step-input", { amplitude: 10 }, "Vitesse voulue"], ["e", "sum"], ["c", "pid", { Kp: 2, Ki: 8 }], ["m", "subsystem", { ins: 2, outs: 2 }, "Moteur"],
      ["d", "disturbance", { amplitude: -0.5, time: 2 }, "Couple de charge"], ["w", "scope", {}, "Vitesse"], ["i", "scope", {}, "Courant"],
      ["u", "inport", { index: 0 }, "Tension", "m"], ["l", "inport", { index: 1 }, "Charge", "m"], ["v", "sum", {}, undefined, "m"], ["ind", "first-order", { K: 1, tau: 0.05 }, "Induit", "m"],
      ["k", "gain", { K: 0.5 }, "Couple", "m"], ["t", "sum", {}, undefined, "m"], ["rot", "transfer", { num: "1", den: "0.1s + 0.02" }, "Rotor", "m"], ["fem", "gain", { K: 0.5 }, "F.é.m.", "m"],
      ["o1", "outport", { index: 0 }, "Vitesse", "m"], ["o2", "outport", { index: 1 }, "Courant", "m"]],
    [["r", "e"], ["e", "c"], ["c", "m"], ["d", "m", 1], ["m", "w"], ["m", "e", 1], ["m", "i", 0, 1],
      ["u", "v"], ["v", "ind"], ["ind", "k"], ["k", "t"], ["l", "t", 2], ["t", "rot"], ["rot", "o1"], ["rot", "fem"], ["fem", "v", 1], ["ind", "o2"]]),
  template("Thermostat", "Un relais à hystérésis chauffe ou s’arrête.", 40,
    [["r", "constant", { amplitude: 20 }, "Température voulue"], ["e", "sum"], ["k", "relay", { on: 0.5, off: -0.5, high: 30, low: 0 }, "Chauffage"], ["g", "first-order", { K: 1, tau: 5 }, "Pièce"], ["y", "scope", {}, "Température"]],
    [["r", "e"], ["e", "k"], ["k", "g"], ["g", "y"], ["g", "e", 1]]),
  template("Cuve qui se vide", "Le débit de fuite suit la racine du niveau.", 40,
    [["r", "step-input", { amplitude: 1.5 }, "Niveau voulu"], ["e", "sum"], ["c", "pid", { Kp: 3, Ki: 0.5 }], ["s", "saturation", { min: 0, max: 2 }, "Vanne"], ["b", "sum", {}, "Bilan"],
      ["h", "integrator", { K: 0.5 }, "Niveau"], ["y", "scope"], ["q", "function", { fn: "sqrt" }, "Torricelli"], ["k", "gain", { K: 0.8 }, "Fuite"]],
    [["r", "e"], ["e", "c"], ["c", "s"], ["s", "b"], ["b", "h"], ["h", "y"], ["h", "e", 1], ["h", "q"], ["q", "k"], ["k", "b", 1]]),
  template("Remplissage automatique", "Deux seuils et une bascule commandent la pompe.", 40,
    [["lo", "constant", { amplitude: 1 }, "Niveau bas"], ["hi", "constant", { amplitude: 3 }, "Niveau haut"], ["a", "compare", { test: "<" }, "Trop bas"], ["b", "compare", { test: "<" }, "Trop haut"],
      ["q", "latch", {}, "Pompe"], ["s", "sum"], ["f", "constant", { amplitude: 0.4 }, "Consommation"], ["h", "integrator", { K: 1 }, "Cuve"], ["y", "scope", {}, "Niveau"], ["y2", "scope", {}, "Pompe en marche"]],
    [["h", "a"], ["lo", "a", 1], ["hi", "b"], ["h", "b", 1], ["a", "q"], ["b", "q", 1], ["q", "s"], ["f", "s", 1], ["s", "h"], ["h", "y"], ["q", "y2"]],
    { lo: [0, 20], hi: [0, 140], a: [240, 0], b: [240, 160], q: [480, 60], f: [480, 220], s: [720, 60], h: [880, 60], y: [1120, 60], y2: [720, -60] }),
  template("Oscillateur de Van der Pol", "Une boucle non linéaire qui oscille d’elle-même.", 30,
    [["r", "step-input", { amplitude: 0.5 }], ["s", "sum", { signs: "++-" }], ["v", "integrator", {}, "Vitesse"], ["x", "integrator", {}, "Position"], ["y", "scope", {}, "Position x"],
      ["q", "function", { fn: "square" }, "x²"], ["one", "constant"], ["d", "sum", { signs: "-++" }, "1 − x²"], ["p", "product"]],
    [["r", "s"], ["s", "v"], ["v", "x"], ["x", "y"], ["x", "s", 2], ["x", "q"], ["one", "d", 2], ["q", "d"], ["d", "p", 1], ["v", "p"], ["p", "s", 1]],
    { r: [0, 0], s: [240, 0], v: [400, 0], x: [640, 0], y: [1080, 0], p: [360, 200, 2], d: [640, 200, 2], q: [800, 200, 2], one: [600, 360, 3] }),
];

const MAX_NODES = 200;

/** Garde les réglages connus dont la valeur a le bon type ; les autres reprennent leur valeur par défaut. */
function readParams(kind: BlockKind, raw: unknown): Params {
  const given = (raw ?? {}) as Params;
  return Object.fromEntries(Object.entries(DEFINITIONS[kind].defaults).map(([key, base]) => {
    const v = given[key];
    const field = DEFINITIONS[kind].fields.find((f) => f.key === key);
    if (field?.options) return [key, field.options.some(([value]) => value === v) ? v : base];
    if (typeof v === "number" && ((field?.above !== undefined && v <= field.above) || v < (field?.atLeast ?? -Infinity) || v > (field?.atMost ?? Infinity))) return [key, base];
    if (kind === "subsystem" || isPort(kind)) return [key, Number.isInteger(v) && Number(v) >= 0 && Number(v) < 100 ? v : base];
    const valid = typeof v === typeof base && (typeof v === "number" ? Number.isFinite(v) : v.length <= 200);
    return [key, valid && (key !== "signs" || /^[+-]{3}$/.test(String(v))) ? v : base];
  }));
}

/** Écarte les blocs dont le sous-système n'existe pas, se contient lui-même ou est trop enfoui, et les ports hors d'un sous-système. */
function rooted(nodes: SavedNode[]): SavedNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return nodes.filter((n) => {
    if (isPort(n.kind) && !n.parent) return false;
    let at: SavedNode | undefined = n;
    for (let depth = 0; at; depth++) {
      if (!at.parent) return true;
      at = byId.get(at.parent);
      if (at?.kind !== "subsystem" || depth > 10) return false;
    }
    return false;
  });
}

/** Relit un schéma enregistré, ouvert ou reçu par lien, en écartant tout ce qui n'est plus valable. */
export function readDiagram(text: string | null): SavedDiagram | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as SavedDiagram;
    const nodes = rooted(raw.nodes.slice(0, MAX_NODES).filter((n) => Object.hasOwn(DEFINITIONS, n.kind) && Number.isFinite(n.x) && Number.isFinite(n.y)).map((n: SavedNode & { flip?: boolean }): SavedNode => {
      // « flip » : anciens schémas, où un bloc pouvait seulement se retourner.
      const turn = n.flip === true ? 2 : n.turn;
      const label = typeof n.label === "string" ? n.label.trim().slice(0, 40) : "";
      const parent = typeof n.parent === "string" && n.parent ? n.parent : undefined;
      return {
        id: String(n.id), kind: n.kind, x: n.x, y: n.y, params: readParams(n.kind, n.params),
        ...((turn === 1 || turn === 2 || turn === 3) && { turn }), ...(label && { label }), ...(parent && { parent }),
      };
    }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const within = (v: unknown, count: number) => Number.isInteger(v) && Number(v) >= 0 && Number(v) < count;
    const edges = raw.edges.filter((e) => {
      const [from, to] = [byId.get(e.source), byId.get(e.target)];
      return from && to && from.parent === to.parent && within(e.output ?? 0, outputsOf(from.kind, from.params)) && within(e.input, inputsOf(to.kind, to.params));
    }).map(({ source, output, target, input }) => ({ source, ...(output && { output }), target, input }));
    return { nodes, edges, duration: typeof raw.duration === "number" && raw.duration > 0 && raw.duration <= 1000 ? raw.duration : null };
  } catch {
    return null;
  }
}
