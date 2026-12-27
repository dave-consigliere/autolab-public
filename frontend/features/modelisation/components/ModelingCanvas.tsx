'use client';

import { useState } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  type ReactFlowInstance,
  type Edge,
  type Node,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { ModelingNodeData } from '../model/blockTypes';
import { BlockNode } from './BlockNode';

type Props = {
  nodes: Array<Node<ModelingNodeData>>;
  edges: Edge[];
  onNodesChange: (changes: any) => void;
  onEdgesChange: (changes: any) => void;
  onConnect: (connection: any) => void;
  onSelectNode: (nodeId: string | null) => void;
  onDropBlock: (kind: string, position: { x: number; y: number }) => void;
};

const nodeTypes = { blockNode: BlockNode };

export function ModelingCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onSelectNode,
  onDropBlock,
}: Props) {
  const [instance, setInstance] = useState<ReactFlowInstance | null>(null);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        fitView
        onInit={(i) => setInstance(i)}
        proOptions={{ hideAttribution: true }}
        onPaneClick={() => onSelectNode(null)}
        onNodeClick={(_, node) => onSelectNode(node.id)}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const kind = e.dataTransfer.getData('application/autolab-block');
          if (!kind) return;

          const bounds = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const clientPosition = {
            x: e.clientX - bounds.left,
            y: e.clientY - bounds.top,
          };

          const position = instance ? instance.screenToFlowPosition(clientPosition) : clientPosition;
          onDropBlock(kind, position);
        }}
      >
        <Background gap={20} size={1} color="rgba(15, 23, 42, 0.08)" />
        <Controls position="bottom-right" />
        <MiniMap
          pannable
          zoomable
          nodeColor={() => 'rgba(15, 23, 42, 0.35)'}
          maskColor="rgba(241, 245, 249, 0.7)"
          position="bottom-left"
        />
      </ReactFlow>
    </div>
  );
}

