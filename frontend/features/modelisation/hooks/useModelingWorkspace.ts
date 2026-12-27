'use client';

import { useCallback, useMemo, useState } from 'react';
import type { Connection, Edge, Node } from 'reactflow';
import { addEdge, applyEdgeChanges, applyNodeChanges } from 'reactflow';
import type { ModelingNodeData } from '../model/blockTypes';
import { BLOCK_DEFINITIONS_BY_KIND } from '../model/blockDefinitions';
import { mapDiagramToSimulation } from '../model/simulationMapper';
import {
  postSimulateFirstOrder,
  postSimulatePid,
  postSimulateSecondOrder,
} from '@/shared/lib/api-client/simulationClient';

type WorkspaceResult = {
  result: any | null;
  loading: boolean;
  error: string | null;
  lastRunLabel: string | null;
};

function buildNewNode(kind: string, position: { x: number; y: number }): Node<ModelingNodeData> {
  const def = (BLOCK_DEFINITIONS_BY_KIND as any)[kind];
  const id = `${kind}-${crypto.randomUUID()}`;
  return {
    id,
    type: 'blockNode',
    position,
    data: {
      kind: def.kind,
      label: def.label,
      description: def.description,
      badge: def.badge,
      params: structuredClone(def.defaultParams),
    },
  };
}

const DEFAULT_VIEWPORT_NODES: Array<Node<ModelingNodeData>> = [
  buildNewNode('step-input', { x: 80, y: 140 }),
  buildNewNode('first-order', { x: 360, y: 140 }),
  buildNewNode('scope', { x: 660, y: 140 }),
];

const DEFAULT_VIEWPORT_EDGES: Edge[] = [
  {
    id: 'e-step-to-sys',
    source: DEFAULT_VIEWPORT_NODES[0].id,
    target: DEFAULT_VIEWPORT_NODES[1].id,
  },
  {
    id: 'e-sys-to-scope',
    source: DEFAULT_VIEWPORT_NODES[1].id,
    target: DEFAULT_VIEWPORT_NODES[2].id,
  },
];

export function useModelingWorkspace() {
  const [nodes, setNodes] = useState<Array<Node<ModelingNodeData>>>(() =>
    structuredClone(DEFAULT_VIEWPORT_NODES)
  );
  const [edges, setEdges] = useState<Edge[]>(() => structuredClone(DEFAULT_VIEWPORT_EDGES));
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [run, setRun] = useState<WorkspaceResult>({
    result: null,
    loading: false,
    error: null,
    lastRunLabel: null,
  });

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [nodes, selectedNodeId]);

  const onNodesChange = useCallback((changes: any) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: any) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect = useCallback((connection: Connection) => {
    setEdges((eds) =>
      addEdge(
        {
          ...connection,
          id: `e-${crypto.randomUUID()}`,
        },
        eds
      )
    );
  }, []);

  const addBlockAt = useCallback((kind: string, x: number, y: number) => {
    setNodes((prev) => [...prev, buildNewNode(kind, { x, y })]);
  }, []);

  const removeSelected = useCallback(() => {
    if (!selectedNodeId) return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) => prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    setSelectedNodeId(null);
  }, [selectedNodeId]);

  const resetWorkspace = useCallback(() => {
    setNodes(structuredClone(DEFAULT_VIEWPORT_NODES));
    setEdges(structuredClone(DEFAULT_VIEWPORT_EDGES));
    setSelectedNodeId(null);
    setRun({ result: null, loading: false, error: null, lastRunLabel: null });
  }, []);

  const updateSelectedParams = useCallback(
    (nextParams: Record<string, unknown>) => {
      if (!selectedNodeId) return;
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== selectedNodeId) return n;
          return {
            ...n,
            data: {
              ...n.data,
              params: { ...(n.data.params as any), ...nextParams } as any,
            },
          };
        })
      );
    },
    [selectedNodeId]
  );

  const simulate = useCallback(async () => {
    setRun((r) => ({ ...r, loading: true, error: null }));
    try {
      const mapping = mapDiagramToSimulation({ nodes, edges });
      if (!mapping.ok) {
        setRun({ result: null, loading: false, error: mapping.message, lastRunLabel: null });
        return;
      }

      let response;
      if (mapping.mode === 'first') response = await postSimulateFirstOrder(mapping.payload);
      else if (mapping.mode === 'second') response = await postSimulateSecondOrder(mapping.payload);
      else response = await postSimulatePid(mapping.payload);

      setRun({
        result: response.data,
        loading: false,
        error: null,
        lastRunLabel:
          mapping.mode === 'pid'
            ? 'Régulation PID'
            : mapping.mode === 'first'
              ? 'Système 1er ordre'
              : 'Système 2e ordre',
      });
    } catch (e: any) {
      setRun({
        result: null,
        loading: false,
        error:
          'Échec de la simulation. Vérifiez votre modèle, puis réessayez dans quelques instants.',
        lastRunLabel: null,
      });
    }
  }, [edges, nodes]);

  return {
    nodes,
    edges,
    selectedNodeId,
    setSelectedNodeId,
    selectedNode,
    run,
    onNodesChange,
    onEdgesChange,
    onConnect,
    addBlockAt,
    removeSelected,
    resetWorkspace,
    updateSelectedParams,
    simulate,
  };
}

