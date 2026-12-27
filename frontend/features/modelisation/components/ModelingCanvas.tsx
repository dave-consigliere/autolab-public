"use client";

import {
  AriaLabelConfig, Background, Controls, DefaultEdgeOptions, Edge, IsValidConnection, MarkerType, ReactFlow, ReactFlowProps, useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect } from "react";
import type { BlockNodeType } from "../hooks/useModelingWorkspace";
import { BlockNode } from "./BlockNode";
import { SideEdge } from "./SideEdge";

export const DRAG_TYPE = "application/autolab-block";
const nodeTypes = { block: BlockNode };
const edgeTypes = { side: SideEdge };
const edgeOptions: DefaultEdgeOptions = {
  style: { strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
};
const fit = { padding: "24px" as const, maxZoom: 1.1 };
const LABELS: Partial<AriaLabelConfig> = {
  "node.a11yDescription.default": "Entrée ou Espace sélectionne le bloc, les flèches le déplacent, Suppr le retire.",
  "edge.a11yDescription.default": "Entrée ou Espace sélectionne la liaison, Suppr la retire.",
  "controls.ariaLabel": "Commandes du canevas", "controls.zoomIn.ariaLabel": "Agrandir", "controls.zoomOut.ariaLabel": "Réduire",
  "controls.fitView.ariaLabel": "Tout afficher", "handle.ariaLabel": "Connecteur",
};
/** Un bloc ne se reboucle pas sur lui-même : le retour passe par un sommateur. */
const isValidConnection: IsValidConnection<Edge> = (c) => c.source !== c.target;

type Props = Pick<ReactFlowProps<BlockNodeType, Edge>, "nodes" | "edges" | "onNodesChange" | "onEdgesChange" | "onConnect"> & {
  revision: number;
  onDropBlock: (kind: string, position: { x: number; y: number }) => void;
};

/** Doit être placé sous un ReactFlowProvider. */
export function ModelingCanvas({ revision, onDropBlock, ...flow }: Props) {
  const { screenToFlowPosition, fitView, setViewport, getNodes } = useReactFlow();

  useEffect(() => {
    if (revision === 0) return;
    // Attend que les nouveaux blocs soient mesurés. Sur un canevas vide, fitView recadrerait au premier bloc posé.
    const timer = setTimeout(() => (getNodes().length > 0 ? fitView(fit) : setViewport({ x: 0, y: 0, zoom: 1 })), 60);
    return () => clearTimeout(timer);
  }, [revision, fitView, setViewport, getNodes]);

  return (
    <ReactFlow
      {...flow}
      nodeTypes={nodeTypes} edgeTypes={edgeTypes} defaultEdgeOptions={edgeOptions} isValidConnection={isValidConnection}
      fitView fitViewOptions={fit} minZoom={0.3} connectionRadius={30} deleteKeyCode={["Delete", "Backspace"]} ariaLabelConfig={LABELS}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        e.preventDefault();
        const kind = e.dataTransfer.getData(DRAG_TYPE);
        if (kind) onDropBlock(kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
      }}
    >
      <Background gap={20} />
      <Controls position="bottom-left" showInteractive={false} />
    </ReactFlow>
  );
}
