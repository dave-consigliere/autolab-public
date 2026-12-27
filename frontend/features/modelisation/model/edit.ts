import type { Edge, Node } from "@xyflow/react";
import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import { arrange, BLOCK_HEIGHT, freeSpot, GRID, sizeOf, snap } from "./layout";
import { MAX_SCOPES } from "./diagramModel";
import type { SavedDiagram } from "./templates";

export type BlockNodeType = Node<{ kind: BlockKind; params: Params; flip: boolean }, "block">;

/** Le schéma tel qu'il est affiché. Chaque fonction de ce fichier rend un nouveau schéma, ou le même si rien ne change. */
export interface Flow {
  nodes: BlockNodeType[];
  edges: Edge[];
  duration: number | null;
}

export interface Point { x: number; y: number }

export const handleId = (input: number) => `in-${input}`;
export const inputOf = (handle: string | null | undefined) => Number(handle?.replace("in-", "") ?? 0);

const wire = (source: string, target: string, input: number): Edge =>
  ({ id: `${source}>${target}:${input}`, type: "wire", source, target, targetHandle: handleId(input) });

const block = (id: string, kind: BlockKind, params: Params, position: Point, flip = false): BlockNodeType =>
  ({ id, type: "block", ...sizeOf(kind, params), position, data: { kind, params, flip } });

const boxOf = (n: BlockNodeType) => ({ ...n.position, width: n.width!, height: n.height! });

export const toFlow = (d: SavedDiagram): Flow => ({
  nodes: d.nodes.map((n) => block(n.id, n.kind, n.params, { x: n.x, y: n.y }, n.flip)),
  edges: d.edges.map((e) => wire(e.source, e.target, e.input)),
  duration: d.duration,
});

export const toSaved = ({ nodes, edges, duration }: Flow): SavedDiagram => ({
  nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, params: n.data.params, x: n.position.x, y: n.position.y, ...(n.data.flip && { flip: true }) })),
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
  const spots = [{ x, y: y + 40 }, { x: x + 40, y: y + 80 }, { x: x + 40, y }];
  const distance = (i: number) => Math.hypot(spots[i].x - at.x, spots[i].y - at.y);
  return choices.reduce((a, b) => (distance(b) < distance(a) ? b : a));
}

/** Glisse un bloc sur une liaison : il s'y insère, et la suite se décale s'il manque de la place. */
export function insertOnWire(f: Flow, id: string, edgeId: string): Flow {
  const edge = f.edges.find((e) => e.id === edgeId);
  const node = f.nodes.find((n) => n.id === id);
  if (!edge || !node || edge.source === id || edge.target === id) return f;
  const { inputs, output } = DEFINITIONS[node.data.kind];
  if (inputs === 0 || !output) return f;
  const source = f.nodes.find((n) => n.id === edge.source)!;
  const target = f.nodes.find((n) => n.id === edge.target)!;
  const input = inputOf(edge.targetHandle);

  const start = source.position.x + source.width!;
  const room = target.position.x - start;
  const straight = !source.data.flip && !target.data.flip && source.position.y === target.position.y && room > 0;
  let nodes: BlockNodeType[];
  if (straight) {
    const gap = 3 * GRID;
    const missing = Math.max(0, snap(node.width! + 2 * gap - room));
    const x = missing > 0 ? start + gap : snap(start + (room - node.width!) / 2);
    nodes = f.nodes.map((n) => {
      if (n.id === id) return { ...n, position: { x, y: source.position.y } };
      return missing > 0 && n.position.x >= target.position.x ? { ...n, position: { ...n.position, x: n.position.x + missing } } : n;
    });
  } else {
    // Sur un retour, le signal va vers la gauche : le bloc se retourne.
    const flip = node.data.kind !== "sum" && start > target.position.x;
    nodes = f.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, flip } } : n));
  }
  const cut = { ...f, nodes, edges: f.edges.filter((e) => e !== edge) };
  return connect(connect(cut, edge.source, id, 0), id, edge.target, input);
}

export type Placement =
  | { at: "center"; point: Point }
  | { at: "wire"; point: Point; edgeId: string }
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
  const add = (x: number, y: number, step?: number): Flow => {
    const spot = freeSpot({ x: snap(x), y: snap(y), width, height }, taken, step);
    return selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: spot.x, y: spot.y })] }, id);
  };
  const { point: p } = place;

  if (place.at === "link" && inputs > 0) return connect(add(p.x, p.y - height / 2), place.source, id, 0);
  if (place.at === "wire") {
    const loose = selectOnly({ ...f, nodes: [...f.nodes, block(id, kind, params, { x: snap(p.x - width / 2), y: snap(p.y - height / 2) })] }, id);
    if (inputs > 0 && output) return insertOnWire(loose, id, place.edgeId);
  }
  if (place.at === "auto") {
    const picked = f.nodes.filter((n) => n.selected);
    const last = picked.length === 1 ? picked[0] : null;
    if (last && inputs > 0 && DEFINITIONS[last.data.kind].output && !last.data.flip) {
      const next = add(last.position.x + last.width! + 3 * GRID, last.position.y);
      return kind === "scope" || !f.edges.some((e) => e.source === last.id) ? connect(next, last.id, id, 0) : next;
    }
    if (last?.data.kind === "sum" && inputs === 0) {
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

export const flipBlock = (f: Flow, id: string): Flow =>
  ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, flip: !n.data.flip } } : n)) });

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
    nodes.push({ ...block(id, n.data.kind, { ...n.data.params }, { x: spot.x, y: spot.y }, n.data.flip), selected: true });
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
      const { x, y, flip = false } = spots.get(n.id)!;
      return { ...n, position: { x, y }, data: { ...n.data, flip } };
    }),
  };
}
