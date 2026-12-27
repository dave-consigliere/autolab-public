import { formatNumber, formatPoly } from "@/shared/lib/engine";
import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";
import { blockTransfer, ModelEdge } from "./diagramModel";
import type { SavedDiagram, SavedNode } from "./templates";

/** Pas du canevas. Tous les blocs ont la même hauteur, donc les liaisons restent droites. */
export const GRID = 20;
export const BLOCK_HEIGHT = 80;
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
    case "sum": case "scope": return "";
    default: {
      const h = blockTransfer(kind, p);
      return typeof h === "string" ? null : { num: formatPoly(h.num), den: formatPoly(h.den) };
    }
  }
}

/** La taille est connue sans mesurer la page : la largeur suit la formule. */
export function sizeOf(kind: BlockKind, params: Params): { width: number; height: number } {
  if (kind === "sum") return { width: BLOCK_HEIGHT, height: BLOCK_HEIGHT };
  const f = formulaOf(kind, params);
  const chars = f === null ? 0 : typeof f === "string" ? f.length : Math.max(f.num.length, f.den.length);
  const least = kind === "transfer" || kind === "first-order" || kind === "second-order" ? 200 : 160;
  // Un multiple de deux pas : le milieu du bloc tombe sur la grille, et une liaison verticale reste droite.
  const step = 2 * GRID;
  return { width: Math.min(360, Math.max(least, Math.ceil((chars * 8 + 40) / step) * step)), height: BLOCK_HEIGHT };
}

/** Sens du signal : vers la droite, le bas, la gauche ou le haut. */
export type Turn = 0 | 1 | 2 | 3;

const isReference = (kind: BlockKind) => DEFINITIONS[kind].badge === "Source" && kind !== "disturbance";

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

/** Range le schéma : la chaîne directe sur une ligne, les retours dessous, les perturbations et sorties annexes dessus. */
export function arrange(d: SavedDiagram): SavedDiagram {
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
  const scopes = d.nodes.filter((n) => n.kind === "scope" && into(n.id).length > 0);
  const end = (scopes.length ? scopes : d.nodes).reduce<SavedNode | null>((a, n) => (!a || longest(n.id) > longest(a.id) ? n : a), null);

  const placed = new Map<string, Box & { turn: Turn }>();
  const put = (n: SavedNode, x: number, y: number, direction: 1 | -1, turn: Turn = 0) =>
    placed.set(n.id, { ...freeSpot({ x: snap(x), y, ...sizeOf(n.kind, n.params) }, [...placed.values()], direction * (BLOCK_HEIGHT + 2 * GRID)), turn });

  const line: SavedNode[] = [];
  for (let id = end?.id ?? null; id; id = best.get(id)!.previous) line.unshift(byId.get(id)!);
  let x = 0;
  for (const n of line) {
    put(n, x, 0, 1);
    x += sizeOf(n.kind, n.params).width + GAP;
  }

  const reaches = (id: string): boolean => byId.get(id)!.kind === "scope" || from(id).some((e) => reaches(e.target));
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
        put(n, placed.get(next.target)!.x - width - GRID, next.input === 1 ? BELOW : ABOVE, next.input === 1 ? 1 : -1);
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
