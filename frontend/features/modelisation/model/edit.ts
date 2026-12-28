import type { Edge, Node } from "@xyflow/react";
import { BlockKind, DEFINITIONS, inputsOf, isPort, outputsOf, Params, passes } from "./blockDefinitions";
import { arrange, BLOCK_HEIGHT, freeSpot, GRID, overlaps, portOffset, sizeOf, snap, Turn } from "./layout";
import { MAX_SCOPES } from "./diagramModel";
import type { SavedDiagram } from "./templates";

export type BlockNodeType = Node<{ kind: BlockKind; params: Params; turn: Turn; label?: string; parent?: string }, "block">;

/** Entrées, ou sorties, d'un sous-système. */
export const MAX_PORTS = 6;
/** Sous-systèmes emboîtés. */
export const MAX_DEPTH = 5;

/** Le schéma tel qu'il est affiché. Chaque fonction de ce fichier rend un nouveau schéma, ou le même si rien ne change. */
export interface Flow {
  nodes: BlockNodeType[];
  edges: Edge[];
  duration: number | null;
}

/** Côtés des entrées d'un sommateur (gauche, bas, haut), comptés en quarts de tour depuis la droite. */
export const SUM_SIDES = [2, 1, 3];

export interface Point { x: number; y: number }

export const handleId = (input: number) => `in-${input}`;
export const outletId = (output: number) => `out-${output}`;
export const inputOf = (handle: string | null | undefined) => Number(handle?.replace("in-", "") ?? 0);
export const outputOf = (handle: string | null | undefined) => Number(handle?.replace("out-", "") ?? 0);

const wire = (source: string, target: string, input: number, output = 0): Edge =>
  ({ id: `${source}>${target}:${input}`, type: "wire", source, sourceHandle: outletId(output), target, targetHandle: handleId(input) });

const block = (id: string, kind: BlockKind, params: Params, position: Point, turn: Turn = 0, label?: string, parent?: string): BlockNodeType =>
  ({ id, type: "block", ...sizeOf(kind, params), position, data: { kind, params, turn, label, parent } });

const boxOf = (n: BlockNodeType) => ({ ...n.position, width: n.width!, height: n.height! });

export const toFlow = (d: SavedDiagram): Flow => ({
  nodes: d.nodes.map((n) => block(n.id, n.kind, n.params, { x: n.x, y: n.y }, n.turn, n.label, n.parent)),
  edges: d.edges.map((e) => wire(e.source, e.target, e.input, e.output)),
  duration: d.duration,
});

export const toSaved = ({ nodes, edges, duration }: Flow): SavedDiagram => ({
  nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, params: n.data.params, x: n.position.x, y: n.position.y, ...(n.data.turn && { turn: n.data.turn }), ...(n.data.label && { label: n.data.label }), ...(n.data.parent && { parent: n.data.parent }) })),
  edges: edges.map((e) => ({ source: e.source, ...(outputOf(e.sourceHandle) > 0 && { output: outputOf(e.sourceHandle) }), target: e.target, input: inputOf(e.targetHandle) })),
  duration,
});

const deselected = <T extends { selected?: boolean }>(items: T[]): T[] => items.map((i) => (i.selected ? { ...i, selected: false } : i));

export const selectOnly = (f: Flow, id: string): Flow => ({
  ...f, nodes: deselected(f.nodes).map((n) => (n.id === id ? { ...n, selected: true } : n)), edges: deselected(f.edges),
});

const parentOf = (f: Flow, id: string | undefined) => f.nodes.find((n) => n.id === id)?.data.parent;

/** Sous-systèmes traversés pour arriver à un niveau, du plus large au plus précis. */
export function trail(f: Flow, level: string | undefined): string[] {
  const path: string[] = [];
  for (let id = level; id; id = parentOf(f, id)) path.unshift(id);
  return path;
}

/** Vrai si un bloc de ce type peut encore être posé à ce niveau. */
export function canAdd(f: Flow, kind: BlockKind, level?: string): boolean {
  const count = (inside: boolean) => f.nodes.filter((n) => n.data.kind === kind && (!inside || n.data.parent === level)).length;
  if (kind === "scope") return count(false) < MAX_SCOPES;
  if (kind === "subsystem") return trail(f, level).length < MAX_DEPTH;
  return !isPort(kind) || (level !== undefined && count(true) < MAX_PORTS);
}

/** Une entrée ne reçoit qu'un signal : la nouvelle liaison remplace l'ancienne. Un bloc ne se reboucle pas sur lui-même. */
export function connect(f: Flow, source: string, target: string, input: number, output = 0): Flow {
  const added = wire(source, target, input, output);
  if (source === target || f.edges.some((e) => e.id === added.id && e.sourceHandle === added.sourceHandle)) return f;
  return { ...f, edges: [...f.edges.filter((e) => !(e.target === target && inputOf(e.targetHandle) === input)), added] };
}

function leadsTo(f: Flow, start: string, goal: string): boolean {
  const seen = new Set([start]);
  for (const id of seen) {
    if (id === goal) return true;
    f.edges.forEach((e) => e.source === id && seen.add(e.target));
  }
  return false;
}

/** Centre d'un connecteur d'un bloc, sommateur mis à part. */
function portSpot(n: BlockNodeType, side: 0 | 2, index: number, count: number): Point {
  const { x, y, width, height } = boxOf(n);
  const along = portOffset(index, count);
  const at = (side + n.data.turn) % 4;
  if (at % 2 === 0) return { x: at === 0 ? x + width : x, y: y + height / 2 + along };
  return { x: x + width / 2 + along, y: at === 1 ? y + height : y };
}

/**
 * Entrée à utiliser quand on lâche une liaison n'importe où sur un bloc, ou null si elle ne peut pas y arriver.
 * Sur un sommateur, un retour de boucle prend l'entrée « − » libre, les autres signaux la plus proche.
 */
export function pickInput(f: Flow, source: string, target: string, at: Point): number | null {
  const node = f.nodes.find((n) => n.id === target);
  if (!node || source === target) return null;
  const count = inputsOf(node.data.kind, node.data.params);
  if (count < 2) return count === 0 ? null : 0;
  const taken = new Set(f.edges.filter((e) => e.target === target).map((e) => inputOf(e.targetHandle)));
  const every = Array.from({ length: count }, (_, i) => i);
  const free = every.filter((i) => !taken.has(i));
  const choices = free.length ? free : every;
  const sum = node.data.kind === "sum";
  const signs = String(node.data.params.signs);
  if (sum && leadsTo(f, target, source)) {
    const minus = choices.find((i) => signs[i] === "-");
    if (minus !== undefined) return minus;
  }
  const { x, y } = node.position;
  const sides = [{ x: x + 80, y: y + 40 }, { x: x + 40, y: y + 80 }, { x, y: y + 40 }, { x: x + 40, y }];
  const spots = sum ? SUM_SIDES.map((side) => sides[(side + node.data.turn) % 4]) : every.map((i) => portSpot(node, 2, i, count));
  const distance = (i: number) => Math.hypot(spots[i].x - at.x, spots[i].y - at.y);
  return choices.reduce((a, b) => (distance(b) < distance(a) ? b : a));
}

/** Sortie d'un bloc la plus proche d'un point, ou null s'il n'en a pas. */
export function pickOutput(f: Flow, source: string, at: Point): number | null {
  const node = f.nodes.find((n) => n.id === source);
  const count = node ? outputsOf(node.data.kind, node.data.params) : 0;
  if (!node || count === 0) return null;
  const distance = (i: number) => Math.hypot(portSpot(node, 0, i, count).x - at.x, portSpot(node, 0, i, count).y - at.y);
  return Array.from({ length: count }, (_, i) => i).reduce((a, b) => (distance(b) < distance(a) ? b : a));
}

/** Glisse un bloc sur une liaison : il s'y insère, et la suite se décale s'il manque de la place. */
export function insertOnWire(f: Flow, id: string, { edgeId, turn }: WireSpot): Flow {
  const edge = f.edges.find((e) => e.id === edgeId);
  const node = f.nodes.find((n) => n.id === id);
  if (!edge || !node || edge.source === id || edge.target === id) return f;
  if (!passes(node.data.kind, node.data.params)) return f;
  const source = f.nodes.find((n) => n.id === edge.source)!;
  const target = f.nodes.find((n) => n.id === edge.target)!;
  const input = inputOf(edge.targetHandle);

  // Le long de l'axe du signal : `sign` donne le sens, « start » le bord de sortie de la source.
  const axis = turn % 2 === 0 ? "x" : "y";
  const across = axis === "x" ? "y" : "x";
  const sign = turn < 2 ? 1 : -1;
  const size = (n: BlockNodeType, a: "x" | "y") => (a === "x" ? n.width! : n.height!);
  const middle = (n: BlockNodeType, a: "x" | "y") => n.position[a] + size(n, a) / 2;
  const edgeOf = (n: BlockNodeType, side: 1 | -1) => middle(n, axis) + (side * size(n, axis)) / 2;
  const start = edgeOf(source, sign);
  const room = sign * (edgeOf(target, sign === 1 ? -1 : 1) - start);
  const straight = source.data.turn === turn && target.data.turn === turn && middle(source, across) === middle(target, across) && room > 0;
  let nodes: BlockNodeType[];
  if (straight) {
    const gap = 3 * GRID;
    const long = size(node, axis);
    const missing = Math.max(0, snap(long + 2 * gap - room));
    const centre = start + sign * (missing > 0 ? gap + long / 2 : room / 2);
    const place = { [axis]: snap(centre - long / 2), [across]: middle(source, across) - size(node, across) / 2 } as unknown as Point;
    nodes = f.nodes.map((n) => {
      if (n.id === id) return { ...n, position: place, data: { ...n.data, turn } };
      const beyond = sign * (middle(n, axis) - edgeOf(target, sign === 1 ? -1 : 1)) >= 0;
      return missing > 0 && beyond ? { ...n, position: { ...n.position, [axis]: n.position[axis] + sign * missing } } : n;
    });
  } else {
    // Le bloc prend le sens de la liaison à cet endroit (vers la gauche sur un retour) et s'écarte des autres.
    const others = f.nodes.filter((n) => n.id !== id).map(boxOf);
    const { x, y } = freeSpot(boxOf(node), others, GRID);
    nodes = f.nodes.map((n) => (n.id === id ? { ...n, position: { x, y }, data: { ...n.data, turn } } : n));
  }
  const cut = { ...f, nodes, edges: f.edges.filter((e) => e !== edge) };
  return connect(connect(cut, edge.source, id, 0, outputOf(edge.sourceHandle)), id, edge.target, input);
}

/** Liaison sous un bloc, et sens du signal à cet endroit. */
export interface WireSpot { edgeId: string; turn: Turn }

export type Placement =
  | { at: "center"; point: Point }
  | ({ at: "wire"; point: Point } & WireSpot)
  /** Au bout d'une liaison tirée depuis un bloc. */
  | { at: "link"; point: Point; source: string; output?: number }
  /** Clic dans la palette : à la suite du bloc sélectionné si possible. */
  | { at: "auto"; point: Point };

export function addBlock(f: Flow, id: string, kind: BlockKind, place: Placement): Flow {
  if (!canAdd(f, kind, f.nodes[0]?.data.parent) && !isPort(kind)) return f;
  const { inputs, defaults } = DEFINITIONS[kind];
  const params = { ...defaults };
  const { width, height } = sizeOf(kind, params);
  const taken = f.nodes.map(boxOf);
  const add = (x: number, y: number, step?: number, turn: Turn = 0): Flow => {
    const spot = freeSpot({ x: snap(x), y: snap(y), width, height }, taken, step);
    return selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: spot.x, y: spot.y }, turn)] }, id);
  };
  const { point: p } = place;

  if (place.at === "link" && inputs > 0) return connect(add(p.x, p.y - height / 2), place.source, id, 0, place.output);
  if (place.at === "wire") {
    const loose = selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: snap(p.x - width / 2), y: snap(p.y - height / 2) })] }, id);
    if (passes(kind)) return insertOnWire(loose, id, place);
  }
  if (place.at === "auto") {
    const picked = f.nodes.filter((n) => n.selected);
    const last = picked.length === 1 ? picked[0] : null;
    if (last && inputs > 0 && outputsOf(last.data.kind, last.data.params) > 0) {
      const { turn } = last.data;
      const { x } = last.position;
      // Milieu contre milieu, pour que la liaison reste droite.
      const y = last.position.y + (last.height! - height) / 2;
      const middle = x + (last.width! - width) / 2;
      const spot = [[x + last.width! + 3 * GRID, y], [middle, last.position.y + last.height! + 3 * GRID], [x - width - 3 * GRID, y], [middle, last.position.y - height - 3 * GRID]][turn];
      const next = add(spot[0], spot[1], undefined, turn);
      return !DEFINITIONS[kind].output || !f.edges.some((e) => e.source === last.id) ? connect(next, last.id, id, 0) : next;
    }
    if (last?.data.kind === "sum" && last.data.turn === 0 && inputs === 0) {
      const input = [0, 2, 1].find((i) => !f.edges.some((e) => e.target === last.id && inputOf(e.targetHandle) === i));
      const { x, y } = last.position;
      if (input === 0) return connect(add(x - width - 3 * GRID, y), id, last.id, 0);
      if (input === 2) return connect(add(x - width - GRID, y - 140, -(BLOCK_HEIGHT + 2 * GRID)), id, last.id, 2);
    }
  }
  return add(p.x - width / 2, p.y - height / 2);
}

export function setParams(f: Flow, id: string, patch: Params): Flow {
  return {
    ...f, nodes: f.nodes.map((n) => {
      if (n.id !== id) return n;
      const params = { ...n.data.params, ...patch };
      return { ...n, ...sizeOf(n.data.kind, params), data: { ...n.data, params } };
    }),
  };
}

export const toggleSign = (f: Flow, id: string, input: number): Flow => {
  const signs = String(f.nodes.find((n) => n.id === id)?.data.params.signs ?? "");
  return setParams(f, id, { signs: [...signs].map((s, i) => (i === input ? (s === "-" ? "+" : "-") : s)).join("") });
};

/** Donne un sens à un bloc. */
export const turnBlock = (f: Flow, id: string, turn: Turn): Flow =>
  ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, turn } } : n)) });

/** Fait pivoter d'un quart de tour les blocs choisis. */
export const rotateSelected = (f: Flow, quarter: 1 | -1): Flow => (f.nodes.some((n) => n.selected) ? {
  ...f, nodes: f.nodes.map((n) => (n.selected ? { ...n, data: { ...n.data, turn: ((n.data.turn + quarter + 4) % 4) as Turn } } : n)),
} : f);

export const renameBlock = (f: Flow, id: string, label: string): Flow =>
  ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, label: label.trim() ? label.slice(0, 40) : undefined } } : n)) });

export function removeBlocks(f: Flow, ids: Set<string>, edgeIds: Set<string> = new Set()): Flow {
  if (ids.size + edgeIds.size === 0) return f;
  return {
    ...f, nodes: f.nodes.filter((n) => !ids.has(n.id)),
    edges: f.edges.filter((e) => !edgeIds.has(e.id) && !ids.has(e.source) && !ids.has(e.target)),
  };
}

export const removeSelected = (f: Flow): Flow =>
  removeBlocks(f, new Set(f.nodes.filter((n) => n.selected).map((n) => n.id)), new Set(f.edges.filter((e) => e.selected).map((e) => e.id)));

/** Blocs contenus dans des sous-systèmes, à toute profondeur. */
function contentsOf(f: Flow, ids: Set<string>): BlockNodeType[] {
  const inside = new Set(ids);
  for (let size = -1; size !== inside.size;) {
    size = inside.size;
    f.nodes.forEach((n) => n.data.parent && inside.has(n.data.parent) && inside.add(n.id));
  }
  return f.nodes.filter((n) => inside.has(n.id) && !ids.has(n.id));
}

/** Copie des blocs avec leurs réglages, leur contenu et les liaisons qu'ils ont entre eux. */
export function duplicate(f: Flow, ids: string[], newId: () => string): Flow {
  const names = new Map<string, string>();
  const nodes = deselected(f.nodes);
  const copy = (n: BlockNodeType, position: Point, parent: string | undefined) => {
    // Une copie de port passe après les autres.
    const params = isPort(n.data.kind) && parent === n.data.parent ? { index: 99 } : { ...n.data.params };
    const id = newId();
    names.set(n.id, id);
    const made = block(id, n.data.kind, params, position, n.data.turn, parent === n.data.parent ? undefined : n.data.label, parent);
    nodes.push(made);
    return made;
  };
  for (const n of f.nodes) {
    if (!ids.includes(n.id) || !canAdd({ ...f, nodes }, n.data.kind, n.data.parent)) continue;
    const taken = nodes.filter((o) => o.data.parent === n.data.parent).map(boxOf);
    const spot = freeSpot({ ...boxOf(n), y: n.position.y + 6 * GRID }, taken);
    copy(n, { x: spot.x, y: spot.y }, n.data.parent).selected = true;
  }
  if (names.size === 0) return f;
  let inner = contentsOf(f, new Set(names.keys()));
  while (inner.length) {
    // Un contenant est copié avant ce qu'il contient.
    for (const n of inner.filter((c) => names.has(c.data.parent!))) {
      if (canAdd({ ...f, nodes }, n.data.kind, names.get(n.data.parent!)) || isPort(n.data.kind)) copy(n, n.position, names.get(n.data.parent!));
    }
    const next = inner.filter((n) => !names.has(n.id) && inner.some((c) => c.id === n.data.parent && names.has(c.id)));
    if (next.length === inner.length) break;
    inner = next;
  }
  const wires = f.edges.filter((e) => names.has(e.source) && names.has(e.target))
    .map((e) => wire(names.get(e.source)!, names.get(e.target)!, inputOf(e.targetHandle), outputOf(e.sourceHandle)));
  return { ...f, nodes, edges: [...deselected(f.edges), ...wires] };
}

/** Le contenu d'un niveau, vu comme un schéma à part. */
export function levelOf(f: Flow, level: string | undefined): Flow {
  const nodes = f.nodes.filter((n) => n.data.parent === level);
  const ids = new Set(nodes.map((n) => n.id));
  return { ...f, nodes, edges: f.edges.filter((e) => ids.has(e.source)) };
}

/** Applique une modification au seul niveau ouvert. */
export function atLevel(f: Flow, level: string | undefined, change: (f: Flow) => Flow): Flow {
  const before = levelOf(f, level);
  const after = change(before);
  if (after === before) return f;
  const [oldNodes, oldEdges] = [new Set(before.nodes), new Set(before.edges)];
  const nodes = after.nodes.map((n) => (n.data.parent === level ? n : { ...n, data: { ...n.data, parent: level } }));
  return { ...after, nodes: [...f.nodes.filter((n) => !oldNodes.has(n)), ...nodes], edges: [...f.edges.filter((e) => !oldEdges.has(e)), ...after.edges] };
}

/**
 * Remet le schéma en accord avec ses sous-systèmes : contenu orphelin retiré, entrées et sorties numérotées de haut en bas
 * dans l'ordre où elles existent, taille des blocs, liaisons vers des connecteurs disparus.
 */
export function settle(f: Flow): Flow {
  const ids = new Set(f.nodes.map((n) => n.id));
  for (let size = -1; size !== ids.size;) {
    size = ids.size;
    f.nodes.forEach((n) => n.data.parent && !ids.has(n.data.parent) && ids.delete(n.id));
  }
  /** Ancien numéro d'un port vers le nouveau, par sous-système et par sens. */
  const moved = new Map<string, Map<number, number>>();
  const index = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const s of f.nodes) {
    if (s.data.kind !== "subsystem" || !ids.has(s.id)) continue;
    for (const kind of ["inport", "outport"] as const) {
      const ports = f.nodes.filter((n) => n.data.kind === kind && n.data.parent === s.id).sort((a, b) => Number(a.data.params.index) - Number(b.data.params.index));
      const map = new Map<number, number>();
      ports.forEach((n, i) => {
        index.set(n.id, i);
        const old = Number(n.data.params.index);
        if (!map.has(old)) map.set(old, i);
      });
      moved.set(`${s.id}:${kind}`, map);
      counts.set(`${s.id}:${kind}`, ports.length);
    }
  }
  const nodes = f.nodes.filter((n) => ids.has(n.id)).map((n) => {
    let { params } = n.data;
    if (index.has(n.id) && params.index !== index.get(n.id)) params = { index: index.get(n.id)! };
    if (n.data.kind === "subsystem") {
      const [ins, outs] = [counts.get(`${n.id}:inport`)!, counts.get(`${n.id}:outport`)!];
      if (params.ins !== ins || params.outs !== outs) params = { ins, outs };
    }
    return params === n.data.params ? n : { ...n, ...sizeOf(n.data.kind, params), data: { ...n.data, params } };
  });
  const byId = new Map(nodes.map((n) => [n.id, n.data]));
  const edges = f.edges.flatMap((e) => {
    const [from, to] = [byId.get(e.source), byId.get(e.target)];
    if (!from || !to || from.parent !== to.parent) return [];
    const input = to.kind === "subsystem" ? moved.get(`${e.target}:inport`)!.get(inputOf(e.targetHandle)) : inputOf(e.targetHandle);
    const output = from.kind === "subsystem" ? moved.get(`${e.source}:outport`)!.get(outputOf(e.sourceHandle)) : 0;
    if (input === undefined || output === undefined || input >= inputsOf(to.kind, to.params) || output >= outputsOf(from.kind, from.params)) return [];
    return input === inputOf(e.targetHandle) && output === outputOf(e.sourceHandle) ? [e] : [{ ...wire(e.source, e.target, input, output), selected: e.selected }];
  });
  const same = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  return same(nodes, f.nodes) && same(edges, f.edges) ? f : { ...f, nodes, edges };
}

/** Pose un sous-système vide : une entrée reliée à une sortie. */
export function fillSubsystem(f: Flow, id: string, newId: () => string): Flow {
  const [a, b] = [newId(), newId()];
  return {
    ...f, nodes: [...f.nodes, block(a, "inport", { index: 0 }, { x: 0, y: 0 }, 0, undefined, id), block(b, "outport", { index: 0 }, { x: 260, y: 0 }, 0, undefined, id)],
    edges: [...f.edges, wire(a, b, 0)],
  };
}

const spanOf = (nodes: BlockNodeType[]) => {
  const boxes = nodes.map(boxOf);
  return {
    left: Math.min(...boxes.map((b) => b.x)), right: Math.max(...boxes.map((b) => b.x + b.width)),
    top: Math.min(...boxes.map((b) => b.y)), bottom: Math.max(...boxes.map((b) => b.y + b.height)),
  };
};

/** Raison pour laquelle ces blocs ne peuvent pas être regroupés, ou null. */
export function groupProblem(f: Flow, ids: string[]): string | null {
  const inside = new Set(ids);
  const nodes = f.nodes.filter((n) => inside.has(n.id));
  if (nodes.length === 0) return "Choisissez d'abord des blocs.";
  if (nodes.some((n) => isPort(n.data.kind))) return "Les entrées et sorties d'un sous-système ne se regroupent pas.";
  const deepest = Math.max(0, ...contentsOf(f, inside).filter((n) => n.data.kind === "subsystem").map((n) => trail(f, n.id).length - trail(f, nodes[0].data.parent).length));
  const own = nodes.some((n) => n.data.kind === "subsystem") ? 1 : 0;
  if (trail(f, nodes[0].data.parent).length + 1 + Math.max(own, deepest) > MAX_DEPTH) return `Pas plus de ${MAX_DEPTH} sous-systèmes emboîtés.`;
  const signals = (edges: Edge[]) => new Set(edges.map((e) => `${e.source}:${e.sourceHandle}`)).size;
  const [enter, leave] = [f.edges.filter((e) => !inside.has(e.source) && inside.has(e.target)), f.edges.filter((e) => inside.has(e.source) && !inside.has(e.target))];
  return Math.max(signals(enter), signals(leave)) > MAX_PORTS ? `Un sous-système a au plus ${MAX_PORTS} entrées et ${MAX_PORTS} sorties.` : null;
}

/** Range des blocs dans un nouveau sous-système. Chaque signal qui traverse la frontière devient une entrée ou une sortie. */
export function group(f: Flow, ids: string[], id: string, newId: () => string): Flow {
  if (groupProblem(f, ids)) return f;
  const inside = new Set(ids);
  const members = f.nodes.filter((n) => inside.has(n.id));
  const { parent } = members[0].data;
  const byId = new Map(f.nodes.map((n) => [n.id, n]));
  const area = spanOf(members);
  const crossing = (leaving: boolean) => {
    const signals = new Map<string, Edge[]>();
    f.edges.filter((e) => inside.has(e.source) === leaving && inside.has(e.target) !== leaving).forEach((e) => {
      const key = `${e.source}:${e.sourceHandle}`;
      signals.set(key, [...(signals.get(key) ?? []), e]);
    });
    // De haut en bas, comme les connecteurs du bloc.
    const height = ([e]: Edge[]) => {
      const n = byId.get(leaving ? e.source : e.target)!;
      return leaving ? portSpot(n, 0, outputOf(e.sourceHandle), outputsOf(n.data.kind, n.data.params)).y : inletSpot(n, inputOf(e.targetHandle)).y;
    };
    return [...signals.values()].sort((a, b) => height(a) - height(b)).map((edges) => ({ edges, y: height(edges) }));
  };
  const [enter, leave] = [crossing(false), crossing(true)];
  const params = { ins: enter.length, outs: leave.length };
  const size = sizeOf("subsystem", params);
  const first = enter.length ? byId.get(enter[0].edges[0].target)! : members[0];
  const middle = first.position.y + first.height! / 2;

  const taken: BlockNodeType[] = [...members];
  const port = (kind: "inport" | "outport", i: number, y: number) => {
    const { width, height } = sizeOf(kind, {});
    const x = kind === "inport" ? area.left - width - 4 * GRID : area.right + 4 * GRID;
    const spot = freeSpot({ x, y: snap(y - height / 2), width, height }, taken.map(boxOf));
    const made = block(newId(), kind, { index: i }, { x: spot.x, y: spot.y }, 0, undefined, id);
    taken.push(made);
    return made;
  };
  const inports = enter.map(({ y }, i) => port("inport", i, y));
  const outports = leave.map(({ y }, i) => port("outport", i, y));

  // La place libérée se referme, sauf si un bloc laissé dehors s'y trouve.
  const crowded = f.nodes.some((n) => !inside.has(n.id) && n.data.parent === parent && n.position.x < area.right && n.position.x + n.width! > area.left);
  const shift = crowded ? 0 : snap(area.right - area.left - size.width);
  const others = f.nodes.filter((n) => !inside.has(n.id)).map((n) =>
    (n.data.parent === parent && shift > 0 && n.position.x >= area.right - GRID ? { ...n, position: { ...n.position, x: n.position.x - shift } } : n));
  const place = freeSpot({ x: snap(area.left), y: snap(middle - size.height / 2), ...size }, others.filter((n) => n.data.parent === parent).map(boxOf));
  const made = block(id, "subsystem", params, { x: place.x, y: place.y }, 0, undefined, parent);
  return {
    ...f,
    nodes: [...deselected(others), ...members.map((n) => ({ ...n, selected: false, data: { ...n.data, parent: id } })), ...inports, ...outports, { ...made, selected: true }],
    edges: [
      ...f.edges.filter((e) => inside.has(e.source) === inside.has(e.target)),
      ...enter.flatMap(({ edges }, i) => [wire(edges[0].source, id, i, outputOf(edges[0].sourceHandle)), ...edges.map((e) => wire(inports[i].id, e.target, inputOf(e.targetHandle)))]),
      ...leave.flatMap(({ edges }, i) => [wire(edges[0].source, outports[i].id, 0, outputOf(edges[0].sourceHandle)), ...edges.map((e) => wire(id, e.target, inputOf(e.targetHandle), i))]),
    ],
  };
}

function inletSpot(n: BlockNodeType, input: number): Point {
  if (n.data.kind !== "sum") return portSpot(n, 2, input, inputsOf(n.data.kind, n.data.params));
  // Haut, gauche, bas : l'ordre dans lequel se lisent les entrées d'un sommateur.
  return { x: n.position.x, y: n.position.y + [40, 80, 0][input] };
}

/** Ressort le contenu d'un sous-système à sa place, liaisons comprises. */
export function ungroup(f: Flow, id: string): Flow {
  const box = f.nodes.find((n) => n.id === id);
  if (box?.data.kind !== "subsystem") return f;
  const { parent } = box.data;
  const inner = f.nodes.filter((n) => n.data.parent === id);
  const members = inner.filter((n) => !isPort(n.data.kind));
  const gone = new Set([id, ...inner.filter((n) => isPort(n.data.kind)).map((n) => n.id)]);
  const portWith = (kind: BlockKind, index: number) => inner.find((n) => n.data.kind === kind && n.data.params.index === index)?.id;
  const into = (target: string | undefined, input: number) => f.edges.find((e) => e.target === target && inputOf(e.targetHandle) === input);
  /** Remonte à travers le sous-système et ses ports jusqu'à la vraie origine du signal. */
  const origin = (start: Edge): Edge | null => {
    let e: Edge | undefined = start;
    for (let i = 0; e && gone.has(e.source) && i <= f.edges.length; i++) {
      const source: BlockNodeType = f.nodes.find((n) => n.id === e!.source)!;
      e = source.id === id ? into(portWith("outport", outputOf(e.sourceHandle)), 0) : into(id, Number(source.data.params.index));
    }
    return e && !gone.has(e.source) ? e : null;
  };
  const edges = f.edges.filter((e) => !gone.has(e.target)).flatMap((e) => {
    const from = origin(e);
    return !from ? [] : from === e ? [e] : [wire(from.source, e.target, inputOf(e.targetHandle), outputOf(from.sourceHandle))];
  });

  const rest = f.nodes.filter((n) => !gone.has(n.id) && n.data.parent !== id);
  if (members.length === 0) return { ...f, nodes: rest, edges };
  const area = spanOf(members);
  const entry = f.edges.find((e) => inner.some((n) => n.id === e.source && n.data.kind === "inport") && !gone.has(e.target))?.target;
  const first = members.find((n) => n.id === entry) ?? members[0];
  const dx = snap(box.position.x - area.left);
  const dy = snap(box.position.y + box.height! / 2 - first.position.y - first.height! / 2);
  const extra = Math.max(0, snap(area.right - area.left - box.width!));
  const others = rest.map((n) => (n.data.parent === parent && n.position.x >= box.position.x + box.width! - GRID ? { ...n, position: { ...n.position, x: n.position.x + extra } } : n));
  let moved = members.map((n) => ({ ...n, selected: true, position: { x: n.position.x + dx, y: n.position.y + dy }, data: { ...n.data, parent } }));
  const taken = others.filter((n) => n.data.parent === parent).map(boxOf);
  while (moved.some((n) => taken.some((t) => overlaps(boxOf(n), t, GRID - 1)))) moved = moved.map((n) => ({ ...n, position: { ...n.position, y: n.position.y + 2 * GRID } }));
  return { ...f, nodes: [...deselected(others), ...moved], edges };
}

export const selectAll = (f: Flow): Flow => ({ ...f, nodes: f.nodes.map((n) => (n.selected ? n : { ...n, selected: true })) });

export function tidy(f: Flow): Flow {
  const spots = new Map(arrange(toSaved(f)).nodes.map((n) => [n.id, n]));
  return {
    ...f, nodes: f.nodes.map((n) => {
      const { x, y, turn = 0 } = spots.get(n.id)!;
      return { ...n, position: { x, y }, data: { ...n.data, turn } };
    }),
  };
}
