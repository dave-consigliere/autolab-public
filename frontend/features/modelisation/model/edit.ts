import type { Edge, Node } from "@xyflow/react";
import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import { arrange, BLOCK_HEIGHT, freeSpot, GRID, sizeOf, snap, Turn } from "./layout";
import { MAX_SCOPES } from "./diagramModel";
import type { SavedDiagram } from "./templates";

export type BlockNodeType = Node<{ kind: BlockKind; params: Params; turn: Turn; label?: string }, "block">;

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
export const inputOf = (handle: string | null | undefined) => Number(handle?.replace("in-", "") ?? 0);

const wire = (source: string, target: string, input: number): Edge =>
  ({ id: `${source}>${target}:${input}`, type: "wire", source, target, targetHandle: handleId(input) });

const block = (id: string, kind: BlockKind, params: Params, position: Point, turn: Turn = 0, label?: string): BlockNodeType =>
  ({ id, type: "block", ...sizeOf(kind, params), position, data: { kind, params, turn, label } });

const boxOf = (n: BlockNodeType) => ({ ...n.position, width: n.width!, height: n.height! });

export const toFlow = (d: SavedDiagram): Flow => ({
  nodes: d.nodes.map((n) => block(n.id, n.kind, n.params, { x: n.x, y: n.y }, n.turn, n.label)),
  edges: d.edges.map((e) => wire(e.source, e.target, e.input)),
  duration: d.duration,
});

export const toSaved = ({ nodes, edges, duration }: Flow): SavedDiagram => ({
  nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, params: n.data.params, x: n.position.x, y: n.position.y, ...(n.data.turn && { turn: n.data.turn }), ...(n.data.label && { label: n.data.label }) })),
  edges: edges.map((e) => ({ source: e.source, target: e.target, input: inputOf(e.targetHandle) })),
  duration,
});

const deselected = <T extends { selected?: boolean }>(items: T[]): T[] => items.map((i) => (i.selected ? { ...i, selected: false } : i));

export const selectOnly = (f: Flow, id: string): Flow => ({
  ...f, nodes: deselected(f.nodes).map((n) => (n.id === id ? { ...n, selected: true } : n)), edges: deselected(f.edges),
});

export const canAdd = (f: Flow, kind: BlockKind) =>
  kind !== "scope" || f.nodes.filter((n) => n.data.kind === "scope").length < MAX_SCOPES;

/** Une entrée ne reçoit qu'un signal : la nouvelle liaison remplace l'ancienne. Un bloc ne se reboucle pas sur lui-même. */
export function connect(f: Flow, source: string, target: string, input: number): Flow {
  const added = wire(source, target, input);
  if (source === target || f.edges.some((e) => e.id === added.id)) return f;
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

/**
 * Entrée à utiliser quand on lâche une liaison n'importe où sur un bloc, ou null si elle ne peut pas y arriver.
 * Sur un sommateur, un retour de boucle prend l'entrée « − » libre, les autres signaux la plus proche.
 */
export function pickInput(f: Flow, source: string, target: string, at: Point): number | null {
  const node = f.nodes.find((n) => n.id === target);
  if (!node || source === target || DEFINITIONS[node.data.kind].inputs === 0) return null;
  if (node.data.kind !== "sum") return 0;
  const taken = new Set(f.edges.filter((e) => e.target === target).map((e) => inputOf(e.targetHandle)));
  const free = [0, 1, 2].filter((i) => !taken.has(i));
  const choices = free.length ? free : [0, 1, 2];
  const signs = String(node.data.params.signs);
  if (leadsTo(f, target, source)) {
    const minus = choices.find((i) => signs[i] === "-");
    if (minus !== undefined) return minus;
  }
  const { x, y } = node.position;
  const sides = [{ x: x + 80, y: y + 40 }, { x: x + 40, y: y + 80 }, { x, y: y + 40 }, { x: x + 40, y }];
  const spots = SUM_SIDES.map((side) => sides[(side + node.data.turn) % 4]);
  const distance = (i: number) => Math.hypot(spots[i].x - at.x, spots[i].y - at.y);
  return choices.reduce((a, b) => (distance(b) < distance(a) ? b : a));
}

/** Glisse un bloc sur une liaison : il s'y insère, et la suite se décale s'il manque de la place. */
export function insertOnWire(f: Flow, id: string, { edgeId, turn }: WireSpot): Flow {
  const edge = f.edges.find((e) => e.id === edgeId);
  const node = f.nodes.find((n) => n.id === id);
  if (!edge || !node || edge.source === id || edge.target === id) return f;
  const { inputs, output } = DEFINITIONS[node.data.kind];
  if (inputs === 0 || !output) return f;
  const source = f.nodes.find((n) => n.id === edge.source)!;
  const target = f.nodes.find((n) => n.id === edge.target)!;
  const input = inputOf(edge.targetHandle);

  // Le long de l'axe du signal : `sign` donne le sens, « start » le bord de sortie de la source.
  const axis = turn % 2 === 0 ? "x" : "y";
  const across = axis === "x" ? "y" : "x";
  const sign = turn < 2 ? 1 : -1;
  const size = (n: BlockNodeType, a: "x" | "y") => (a === "x" ? n.width! : BLOCK_HEIGHT);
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
  return connect(connect(cut, edge.source, id, 0), id, edge.target, input);
}

/** Liaison sous un bloc, et sens du signal à cet endroit. */
export interface WireSpot { edgeId: string; turn: Turn }

export type Placement =
  | { at: "center"; point: Point }
  | ({ at: "wire"; point: Point } & WireSpot)
  /** Au bout d'une liaison tirée depuis un bloc. */
  | { at: "link"; point: Point; source: string }
  /** Clic dans la palette : à la suite du bloc sélectionné si possible. */
  | { at: "auto"; point: Point };

export function addBlock(f: Flow, id: string, kind: BlockKind, place: Placement): Flow {
  if (!canAdd(f, kind)) return f;
  const { inputs, output, defaults } = DEFINITIONS[kind];
  const params = { ...defaults };
  const { width, height } = sizeOf(kind, params);
  const taken = f.nodes.map(boxOf);
  const add = (x: number, y: number, step?: number, turn: Turn = 0): Flow => {
    const spot = freeSpot({ x: snap(x), y: snap(y), width, height }, taken, step);
    return selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: spot.x, y: spot.y }, turn)] }, id);
  };
  const { point: p } = place;

  if (place.at === "link" && inputs > 0) return connect(add(p.x, p.y - height / 2), place.source, id, 0);
  if (place.at === "wire") {
    const loose = selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: snap(p.x - width / 2), y: snap(p.y - height / 2) })] }, id);
    if (inputs > 0 && output) return insertOnWire(loose, id, place);
  }
  if (place.at === "auto") {
    const picked = f.nodes.filter((n) => n.selected);
    const last = picked.length === 1 ? picked[0] : null;
    if (last && inputs > 0 && DEFINITIONS[last.data.kind].output) {
      const { x, y } = last.position;
      const { turn } = last.data;
      const middle = x + (last.width! - width) / 2;
      const spot = [[x + last.width! + 3 * GRID, y], [middle, y + height + 3 * GRID], [x - width - 3 * GRID, y], [middle, y - height - 3 * GRID]][turn];
      const next = add(spot[0], spot[1], undefined, turn);
      return kind === "scope" || !f.edges.some((e) => e.source === last.id) ? connect(next, last.id, id, 0) : next;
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

/** Copie des blocs avec leurs réglages et les liaisons qu'ils ont entre eux. */
export function duplicate(f: Flow, ids: string[], newId: () => string): Flow {
  const names = new Map<string, string>();
  const nodes = deselected(f.nodes);
  for (const n of f.nodes) {
    if (!ids.includes(n.id) || !canAdd({ ...f, nodes }, n.data.kind)) continue;
    const id = newId();
    names.set(n.id, id);
    const spot = freeSpot({ ...boxOf(n), y: n.position.y + 6 * GRID }, nodes.map(boxOf));
    nodes.push({ ...block(id, n.data.kind, { ...n.data.params }, { x: spot.x, y: spot.y }, n.data.turn), selected: true });
  }
  if (names.size === 0) return f;
  const inner = f.edges.filter((e) => names.has(e.source) && names.has(e.target))
    .map((e) => wire(names.get(e.source)!, names.get(e.target)!, inputOf(e.targetHandle)));
  return { ...f, nodes, edges: [...deselected(f.edges), ...inner] };
}

export function tidy(f: Flow): Flow {
  const spots = new Map(arrange(toSaved(f)).nodes.map((n) => [n.id, n]));
  return {
    ...f, nodes: f.nodes.map((n) => {
      const { x, y, turn = 0 } = spots.get(n.id)!;
      return { ...n, position: { x, y }, data: { ...n.data, turn } };
    }),
  };
}
