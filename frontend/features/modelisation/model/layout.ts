import { formatNumber, formatPoly } from "@/shared/lib/engine";
import { BlockKind, DEFINITIONS, inputsOf, outputsOf, Params } from "./blockDefinitions";
import { blockTransfer, ModelEdge } from "./diagramModel";
import type { SavedDiagram, SavedNode } from "./templates";

/** Pas du canevas. Les blocs ont la même hauteur, sauf ceux qui ont plus de deux connecteurs d'un côté. */
export const GRID = 20;
export const BLOCK_HEIGHT = 80;
/** Écart entre deux connecteurs d'un même côté. */
export const PORT_GAP = 2 * GRID;
const GAP = 60;
const ABOVE = -140;
const BELOW = 160;

export const snap = (v: number) => Math.round(v / GRID) * GRID;

/** Ce qui est écrit dans un bloc : une fraction, une ligne de texte, ou rien si les paramètres sont à corriger. */
export type Formula = { num: string; den: string } | string | null;

export function formulaOf(kind: BlockKind, p: Params): Formula {
  const n = (key: string) => formatNumber(Number(p[key]));
  switch (kind) {
    case "step-input": return n("amplitude");
    case "disturbance": return `${n("amplitude")} à ${n("time")} s`;
    case "ramp": return p.slope === 1 ? "t" : `${n("slope")} t`;
    case "sine": return `${p.amplitude === 1 ? "" : `${n("amplitude")} `}sin(${n("omega")} t)`;
    case "saturation": return Number(p.min) < Number(p.max) ? `[${n("min")} ; ${n("max")}]` : null;
    case "delay": return `e^−${n("L")}s`;
    case "gain": return `× ${n("K")}`;
    case "pid": {
      const terms = [["Kp", ""], ["Ki", "/s"], ["Kd", " s"]].filter(([key]) => Number(p[key]) !== 0);
      return terms.map(([key, unit]) => n(key) + unit).join(" + ").replaceAll("+ −", "− ") || "0";
    }
    case "constant": return n("amplitude");
    case "pulse": return `${n("amplitude")} · ${n("period")} s`;
    case "product": return p.op === "div" ? "a ÷ b" : "a × b";
    case "function": case "compare": case "gate": case "minmax": {
      const { key, options } = DEFINITIONS[kind].fields[0];
      return kind === "minmax" ? `${p.keep}(a, b)` : options!.find(([value]) => value === p[key])?.[1] ?? null;
    }
    case "dead-zone": return Number(p.min) < Number(p.max) ? `0 sur [${n("min")} ; ${n("max")}]` : null;
    case "relay": return Number(p.off) <= Number(p.on) ? `${n("low")} ou ${n("high")}` : null;
    case "switch": return "si, sinon";
    case "latch": return "mémoire";
    case "sum": case "scope": case "subsystem": case "inport": case "outport": return "";
    default: {
      const h = blockTransfer(kind, p);
      return typeof h === "string" ? null : { num: formatPoly(h.num), den: formatPoly(h.den) };
    }
  }
}

/** La taille est connue sans mesurer la page : la largeur suit la formule. */
export function sizeOf(kind: BlockKind, params: Params): { width: number; height: number } {
  if (kind === "sum") return { width: BLOCK_HEIGHT, height: BLOCK_HEIGHT };
  if (kind === "inport" || kind === "outport") return { width: 120, height: BLOCK_HEIGHT };
  if (kind === "subsystem") return { width: 240, height: Math.max(BLOCK_HEIGHT, PORT_GAP * Math.max(inputsOf(kind, params), outputsOf(kind, params))) };
  const f = formulaOf(kind, params);
  const chars = f === null ? 0 : typeof f === "string" ? f.length : Math.max(f.num.length, f.den.length);
  const least = kind === "transfer" || kind === "first-order" || kind === "second-order" ? 200 : 160;
  // Un multiple de deux pas : le milieu du bloc tombe sur la grille, et une liaison verticale reste droite.
  const step = 2 * GRID;
  return { width: Math.min(360, Math.max(least, Math.ceil((chars * 8 + 40) / step) * step)), height: Math.max(BLOCK_HEIGHT, PORT_GAP * inputsOf(kind, params)) };
}

/** Position d'un connecteur le long de son côté, comptée depuis le milieu du bloc. */
export const portOffset = (index: number, count: number) => (index - (count - 1) / 2) * PORT_GAP;

/** Sens du signal : vers la droite, le bas, la gauche ou le haut. */
export type Turn = 0 | 1 | 2 | 3;

const isReference = (kind: BlockKind) => (DEFINITIONS[kind].badge === "Source" && kind !== "disturbance") || kind === "inport";
const isEnd = (kind: BlockKind) => kind === "scope" || kind === "outport";

interface Box { x: number; y: number; width: number; height: number }

export const overlaps = (a: Box, b: Box, margin = 0) =>
  a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;

/** Descend (ou monte) un bloc jusqu'à une place libre. */
export function freeSpot(box: Box, taken: Box[], step = BLOCK_HEIGHT + 2 * GRID): Box {
  let spot = box;
  while (taken.some((t) => overlaps(spot, t, GRID - 1))) spot = { ...spot, y: spot.y + step };
  return spot;
}

/** Liaisons qui referment une boucle, dans l'ordre où le signal est parcouru depuis les sources. */
function backEdges({ nodes, edges }: SavedDiagram): Set<ModelEdge> {
  const back = new Set<ModelEdge>();
  const state = new Map<string, "open" | "done">();
  const visit = (id: string) => {
    state.set(id, "open");
    for (const e of edges) {
      if (e.source !== id) continue;
      if (state.get(e.target) === "open") back.add(e);
      else if (!state.has(e.target)) visit(e.target);
    }
    state.set(id, "done");
  };
  const fed = new Set(edges.map((e) => e.target));
  const rank = (n: SavedNode) => (isReference(n.kind) ? 0 : fed.has(n.id) ? 2 : 1);
  [...nodes].sort((a, b) => rank(a) - rank(b)).forEach((n) => state.has(n.id) || visit(n.id));
  return back;
}

/** Range chaque niveau du schéma séparément. */
export function arrange(d: SavedDiagram): SavedDiagram {
  const levels = new Map<string | undefined, SavedNode[]>();
  d.nodes.forEach((n) => levels.set(n.parent, [...(levels.get(n.parent) ?? []), n]));
  const placed = new Map([...levels.values()].flatMap((nodes) => {
    const ids = new Set(nodes.map((n) => n.id));
    return arrangeLevel({ ...d, nodes, edges: d.edges.filter((e) => ids.has(e.source)) }).nodes.map((n) => [n.id, n] as const);
  }));
  return { ...d, nodes: d.nodes.map((n) => placed.get(n.id)!) };
}

/** Range un niveau : la chaîne directe sur une ligne, les retours dessous, les perturbations et sorties annexes dessus. */
function arrangeLevel(d: SavedDiagram): SavedDiagram {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const back = backEdges(d);
  const forward = d.edges.filter((e) => !back.has(e));
  const into = (id: string) => forward.filter((e) => e.target === id);
  const from = (id: string) => forward.filter((e) => e.source === id);

  // Plus long chemin depuis une consigne ; une chaîne qui part d'ailleurs passe après.
  const best = new Map<string, { length: number; previous: string | null }>();
  const longest = (id: string): number => {
    const known = best.get(id);
    if (known) return known.length;
    let entry = { length: isReference(byId.get(id)!.kind) ? 1000 : 1, previous: null as string | null };
    for (const e of into(id)) {
      const length = longest(e.source) + 1;
      if (length > entry.length) entry = { length, previous: e.source };
    }
    best.set(id, entry);
    return entry.length;
  };
  d.nodes.forEach((n) => longest(n.id));
  const scopes = d.nodes.filter((n) => isEnd(n.kind) && into(n.id).length > 0);
  const end = (scopes.length ? scopes : d.nodes).reduce<SavedNode | null>((a, n) => (!a || longest(n.id) > longest(a.id) ? n : a), null);

  const placed = new Map<string, Box & { turn: Turn }>();
  const put = (n: SavedNode, x: number, y: number, direction: 1 | -1, turn: Turn = 0) =>
    placed.set(n.id, { ...freeSpot({ x: snap(x), y, ...sizeOf(n.kind, n.params) }, [...placed.values()], direction * (BLOCK_HEIGHT + 2 * GRID)), turn });

  const line: SavedNode[] = [];
  for (let id = end?.id ?? null; id; id = best.get(id)!.previous) line.unshift(byId.get(id)!);
  let x = 0;
  for (const n of line) {
    const { height } = sizeOf(n.kind, n.params);
    put(n, x, (BLOCK_HEIGHT - height) / 2, 1);
    x += sizeOf(n.kind, n.params).width + GAP;
  }

  const reaches = (id: string): boolean => isEnd(byId.get(id)!.kind) || from(id).some((e) => reaches(e.target));
  const closes = (id: string): boolean => d.edges.some((e) => e.source === id && (back.has(e) || closes(e.target)));
  for (let moved = true; moved;) {
    moved = false;
    for (const n of d.nodes) {
      if (placed.has(n.id)) continue;
      const { width } = sizeOf(n.kind, n.params);
      const before = into(n.id).map((e) => placed.get(e.source)).find(Boolean);
      const next = from(n.id).find((e) => placed.has(e.target));
      if (before && !reaches(n.id) && closes(n.id)) {
        put(n, before.turn === 2 ? before.x - GAP - width : before.x - width / 2, BELOW, 1, 2);
      } else if (next) {
        const to = byId.get(next.target)!;
        // Les entrées d'un sommateur sont en bas (1) et en haut (2) ; celles des autres blocs descendent le long du côté gauche.
        const main = into(to.id).find((e) => e !== next && placed.has(e.source))?.input ?? -1;
        const below = to.kind === "sum" ? next.input === 1 : next.input > main;
        put(n, placed.get(next.target)!.x - width - (to.kind === "sum" ? GRID : GAP), below ? BELOW : ABOVE, below ? 1 : -1);
      } else if (before) {
        put(n, before.x + before.width + GAP, ABOVE, -1);
      } else continue;
      moved = true;
    }
  }

  // Les blocs reliés à rien attendent sous le schéma.
  const floor = Math.max(0, ...[...placed.values()].map((b) => b.y)) + BELOW;
  x = 0;
  for (const n of d.nodes) {
    if (placed.has(n.id)) continue;
    put(n, x, floor, 1);
    x += sizeOf(n.kind, n.params).width + GAP;
  }

  return {
    ...d,
    nodes: d.nodes.map((n) => {
      const { x, y, turn } = placed.get(n.id)!;
      const moved = { ...n, x, y, turn };
      if (turn === 0) delete (moved as SavedNode).turn;
      return moved;
    }),
  };
}
