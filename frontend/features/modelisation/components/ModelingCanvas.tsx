"use client";

import {
  AriaLabelConfig, Background, BackgroundVariant, ConnectionLineType, Controls, DefaultEdgeOptions, Edge, IsValidConnection, MarkerType, ReactFlow, SelectionMode, useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { ModelingActions } from "../hooks/useModelingWorkspace";
import { BlockKind, passes } from "../model/blockDefinitions";
import { BlockNodeType, Flow, inputOf, outputOf, Point, WireSpot } from "../model/edit";
import { GRID, Turn } from "../model/layout";
import { BlockNode } from "./BlockNode";
import type { Outlet } from "./EditorContext";
import { QuickAdd } from "./QuickAdd";
import { WireEdge } from "./WireEdge";

const nodeTypes = { block: BlockNode };
const edgeTypes = { wire: WireEdge };
const edgeOptions: DefaultEdgeOptions = { markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, markerUnits: "userSpaceOnUse", color: "context-stroke" } };
const LABELS: Partial<AriaLabelConfig> = {
  "node.a11yDescription.default": "Entrée ou Espace sélectionne le bloc, les flèches le déplacent, Suppr le retire.",
  "edge.a11yDescription.default": "Entrée ou Espace sélectionne la liaison, Suppr la retire.",
  "controls.ariaLabel": "Commandes du canevas", "controls.zoomIn.ariaLabel": "Agrandir", "controls.zoomOut.ariaLabel": "Réduire",
  "controls.fitView.ariaLabel": "Tout afficher", "handle.ariaLabel": "Connecteur",
};
const PADDING = 36;
/** Place de la barre d'outils. */
const TOOLS = 72;
/** Place du fil d'Ariane, dans un sous-système. */
const TRAIL = 40;
/** Marge sous les blocs et leurs retours de boucle. */
const MARGIN = 24;
const isValidConnection: IsValidConnection<Edge> = (c) => c.source !== c.target;

/** Liaison sous un point de l'écran, même cachée par un bloc, avec son point le plus proche et le sens du signal à cet endroit. */
export function wireAt(x: number, y: number): (WireSpot & Point) | null {
  const edge = document.elementsFromPoint(x, y).map((el) => el.closest(".react-flow__edge")).find(Boolean);
  const path = edge?.querySelector<SVGPathElement>(".react-flow__edge-path");
  const matrix = path?.getScreenCTM();
  if (!edge || !path || !matrix) return null;
  const length = path.getTotalLength();
  const on = (d: number) => path.getPointAtLength(d).matrixTransform(matrix);
  const count = Math.min(200, Math.ceil(length / 6));
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i <= count; i++) {
    const p = on((length * i) / count);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < distance) [best, distance] = [(length * i) / count, d];
  }
  const [before, at, after] = [on(Math.max(0, best - 4)), on(best), on(Math.min(length, best + 4))];
  const [dx, dy] = [after.x - before.x, after.y - before.y];
  const turn: Turn = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy > 0 ? 1 : 3;
  return { edgeId: edge.getAttribute("data-id")!, turn, x: at.x, y: at.y };
}

/** Cadre le schéma. Sur un petit écran, les blocs restent lisibles et le début du schéma est montré. */
function useFrame() {
  const box = useRef<HTMLDivElement>(null);
  const { getNodes, getViewport, setViewport } = useReactFlow<BlockNodeType>();
  const frame = useCallback((all: boolean, animated = true, inside = false) => {
    const above = inside ? TOOLS + TRAIL : TOOLS;
    const { clientWidth: width = 0, clientHeight: height = 0 } = box.current ?? {};
    const nodes = getNodes();
    const duration = animated && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 250 : 0;
    if (!width || !height) return;
    if (nodes.length === 0) {
      setViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    // Les retours de boucle passent au-dessus ou au-dessous des blocs : leur tracé compte aussi.
    const wires = [...box.current!.querySelectorAll<SVGPathElement>(".react-flow__edge-path")].map((p) => p.getBBox());
    const left = Math.min(...nodes.map((n) => n.position.x), ...wires.map((w) => w.x));
    const top = Math.min(...nodes.map((n) => n.position.y), ...wires.map((w) => w.y));
    const right = Math.max(...nodes.map((n) => n.position.x + n.width!), ...wires.map((w) => w.x + w.width));
    const bottom = Math.max(...nodes.map((n) => n.position.y + n.height!), ...wires.map((w) => w.y + w.height)) + MARGIN;
    const v = getViewport();
    const visible = left * v.zoom + v.x >= 0 && top * v.zoom + v.y >= 0 && right * v.zoom + v.x <= width && (bottom - MARGIN) * v.zoom + v.y <= height;
    if (!all && visible) return;
    const fitted = Math.min((width - 2 * PADDING) / (right - left), (height - above - PADDING / 2) / (bottom - top), 1.25);
    const zoom = Math.max(fitted, width < 640 ? 0.62 : 0.36);
    const wide = (right - left) * zoom > width - PADDING;
    // Un schéma plus large que l'écran montre son début quand on l'ouvre, et le bloc choisi quand on le modifie.
    const focus = nodes.find((n) => n.selected);
    const x = !wide ? (width - (left + right) * zoom) / 2
      : !all && focus ? width / 2 - (focus.position.x + focus.width! / 2) * zoom : PADDING - left * zoom;
    setViewport({ x, y: (height + above - PADDING / 2 - (top + bottom) * zoom) / 2, zoom }, { duration });
  }, [getNodes, getViewport, setViewport]);
  return { box, frame };
}

/** Doit être placé sous un ReactFlowProvider et un EditorContext. */
export function ModelingCanvas({ flow, view, actions, linking, setLinking, setDropEdge, disabled, picking, onPicked, inside, children }: {
  flow: Flow;
  view: { count: number; all: boolean };
  actions: ModelingActions;
  linking: Outlet | null;
  setLinking: (from: Outlet | null) => void;
  setDropEdge: (id: string | null) => void;
  disabled: (kind: BlockKind) => boolean;
  /** Un glissement dans le vide entoure des blocs au lieu de déplacer la vue. */
  picking: boolean;
  /** Un sous-système est ouvert. */
  inside: boolean;
  onPicked: () => void;
  children?: ReactNode;
}) {
  const { screenToFlowPosition, flowToScreenPosition } = useReactFlow<BlockNodeType>();
  const { box, frame } = useFrame();
  const pressed = useRef({ x: 0, y: 0 });
  const [adding, setAdding] = useState<{ x: number; y: number; bounds: { width: number; height: number }; point: Point; source: Outlet | null } | null>(null);

  useEffect(() => {
    // Laisse React Flow recevoir les nouveaux blocs et tracer leurs liaisons avant de cadrer.
    const timer = setTimeout(() => frame(view.all, view.count > 0, inside), 60);
    return () => clearTimeout(timer);
  }, [view, frame, inside]);

  const openMenu = (x: number, y: number, source: Outlet | null) => {
    const r = box.current!.getBoundingClientRect();
    setAdding({ x: x - r.left, y: y - r.top, bounds: r, point: screenToFlowPosition({ x, y }), source });
  };

  /** Un bloc libre glissé sur une liaison s'y insère. */
  const wireUnder = (n: BlockNodeType) => {
    if (flow.edges.some((e) => e.source === n.id || e.target === n.id) || !passes(n.data.kind, n.data.params)) return null;
    const c = flowToScreenPosition({ x: n.position.x + n.width! / 2, y: n.position.y + n.height! / 2 });
    return wireAt(c.x, c.y);
  };

  return (
    <div ref={box} className="relative h-full w-full"
      onPointerDownCapture={(e) => {
        pressed.current = { x: e.clientX, y: e.clientY };
      }}
      onClick={(e) => {
        // Au doigt, React Flow ignore le premier appui qui suit une sélection par cadre.
        const still = Math.hypot(e.clientX - pressed.current.x, e.clientY - pressed.current.y) < 5;
        if (still && !e.shiftKey && (e.target as Element).classList.contains("react-flow__pane")) actions.select();
      }} data-linking={linking !== null || undefined} data-picking={picking || undefined}>
      <ReactFlow
        className="rounded-2xl"
        nodes={flow.nodes} edges={flow.edges} onNodesChange={actions.onNodesChange} onEdgesChange={actions.onEdgesChange}
        nodeTypes={nodeTypes} edgeTypes={edgeTypes} defaultEdgeOptions={edgeOptions} isValidConnection={isValidConnection}
        connectionLineType={ConnectionLineType.SmoothStep} connectionLineStyle={{ stroke: "var(--accent)", strokeWidth: 2.5 }}
        minZoom={0.25} maxZoom={2} snapToGrid snapGrid={[GRID, GRID]} connectionRadius={36} connectOnClick={false} nodeDragThreshold={3}
        zoomOnDoubleClick={false} deleteKeyCode={null} ariaLabelConfig={LABELS} onInit={() => frame(true, false, inside)}
        selectionOnDrag={picking} panOnDrag={!picking} selectionMode={SelectionMode.Partial} onSelectionEnd={onPicked}
        onConnect={(c) => actions.connect(c.source, outputOf(c.sourceHandle), c.target, inputOf(c.targetHandle))}
        onConnectEnd={(event, state) => {
          // Lâchée sur un connecteur, la liaison est déjà faite par onConnect.
          if (!state.fromNode || state.isValid) return;
          const { clientX: x, clientY: y } = "changedTouches" in event ? event.changedTouches[0] : event;
          const over = document.elementFromPoint(x, y)?.closest(".react-flow__node")?.getAttribute("data-id");
          const from = state.fromNode.id;
          const outgoing = state.fromHandle?.type === "source";
          if (over && over !== from) {
            if (outgoing) actions.connectNear(from, outputOf(state.fromHandle?.id), over, screenToFlowPosition({ x, y }));
            else actions.connectFrom(over, screenToFlowPosition({ x, y }), from, inputOf(state.fromHandle?.id));
          } else if (!over && outgoing && box.current?.contains(document.elementFromPoint(x, y))) openMenu(x, y, { id: from, output: outputOf(state.fromHandle?.id) });
        }}
        onNodeClick={(e, n) => {
          if (linking === null) {
            // Un appui sur un bloc déjà choisi avec d'autres ne garde que lui.
            if (!e.shiftKey && !e.ctrlKey && !e.metaKey) actions.select(n.id);
            return;
          }
          const exact = (e.target as Element).closest(".react-flow__handle.target")?.getAttribute("data-handleid");
          if (exact) actions.connect(linking.id, linking.output, n.id, inputOf(exact));
          else actions.connectNear(linking.id, linking.output, n.id, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
          setLinking(null);
        }}
        onNodeDoubleClick={(_, n) => n.data.kind === "subsystem" && actions.enter(n.id)}
        onPaneClick={(e) => {
          if (linking !== null) openMenu(e.clientX, e.clientY, linking);
          else if (e.detail === 2) openMenu(e.clientX, e.clientY, null);
          setLinking(null);
        }}
        onNodeDragStart={actions.beginMove}
        onNodeDrag={(_, n) => setDropEdge(wireUnder(n)?.edgeId ?? null)}
        onNodeDragStop={(_, n) => {
          actions.endMove(n.id, wireUnder(n));
          setDropEdge(null);
        }}
      >
        <Background variant={BackgroundVariant.Dots} gap={GRID} size={1.25} />
        <Controls position="bottom-left" showInteractive={false} showFitView onFitView={() => frame(true, true, inside)} />
      </ReactFlow>
      {children}
      {adding && (
        <QuickAdd x={adding.x} y={adding.y} bounds={adding.bounds} linked={adding.source !== null} disabled={disabled} onClose={() => setAdding(null)}
          onPick={(kind) => {
            const { point, source } = adding;
            actions.add(kind, source ? { at: "link", point, source: source.id, output: source.output } : { at: "center", point });
            setAdding(null);
          }} />
      )}
    </div>
  );
}
