"use client";

import { addEdge, Connection, Edge, EdgeChangeset, Node, NodeChangeset } from "@xyflow/react";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { BlockKind, DEFINITIONS, Params } from "../model/blockDefinitions";
import { MAX_SCOPES, Model, ModelResult, nameOf, runModel } from "../model/diagramModel";
import { readDiagram, SavedDiagram, TEMPLATES } from "../model/templates";

export type BlockNodeType = Node<{ kind: BlockKind; params: Params; name?: string }, "block">;

/** Taille fixe : les blocs s'alignent et le canevas se cadre sans attendre de mesure. */
const sizeOf = (kind: BlockKind) => (kind === "sum" ? { width: 56, height: 56 } : { width: 190, height: 76 });

const STORAGE_KEY = "autolab-schema";
export const handleId = (input: number) => `in-${input}`;
const inputOf = (handle: string | null | undefined) => Number(handle?.replace("in-", "") ?? 0);

const toEdge = (source: string, target: string, input: number): Edge =>
  ({ id: `${source}>${target}:${input}`, source, target, targetHandle: handleId(input), type: input > 0 ? "side" : "smoothstep" });

const toFlow = (d: SavedDiagram): { nodes: BlockNodeType[]; edges: Edge[] } => ({
  nodes: d.nodes.map((n) => ({ id: n.id, type: "block", ...sizeOf(n.kind), position: { x: n.x, y: n.y }, data: { kind: n.kind, params: n.params } })),
  edges: d.edges.map((e) => toEdge(e.source, e.target, e.input)),
});

function load(): SavedDiagram {
  try {
    return readDiagram(localStorage.getItem(STORAGE_KEY)) ?? TEMPLATES[0].diagram;
  } catch {
    return TEMPLATES[0].diagram;
  }
}

function compute(key: string): ModelResult {
  try {
    return runModel(JSON.parse(key) as Model);
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Ce schéma n'a pas pu être calculé. Vérifiez les ordres de grandeur saisis." };
  }
}

/** État du schéma. À monter uniquement dans le navigateur : le schéma est relu au démarrage. */
export function useModelingWorkspace() {
  const [start] = useState(load);
  const [{ nodes, edges }, setFlow] = useState(() => toFlow(start));
  const [duration, setDuration] = useState(start.duration);
  /** Change à chaque schéma chargé, pour recadrer le canevas. */
  const [revision, setRevision] = useState(0);

  const saved = useMemo((): SavedDiagram => ({
    nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, params: n.data.params, x: n.position.x, y: n.position.y })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, input: inputOf(e.targetHandle) })),
    duration,
  }), [nodes, edges, duration]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Stockage indisponible : le schéma vit le temps de la visite.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [saved]);

  // Déplacer un bloc ne change pas cette clé, donc ne relance pas le calcul.
  const key = JSON.stringify({ ...saved, nodes: saved.nodes.map(({ id, kind, params }) => ({ id, kind, params })) });
  const deferred = useDeferredValue(key);
  const result = useMemo(() => compute(deferred), [deferred]);

  const onNodesChange = useCallback((c: NodeChangeset<BlockNodeType>) => setFlow((f) => ({ ...f, nodes: c.applyTo(f.nodes) })), []);
  const onEdgesChange = useCallback((c: EdgeChangeset<Edge>) => setFlow((f) => ({ ...f, edges: c.applyTo(f.edges) })), []);
  const onConnect = useCallback((c: Connection) => setFlow((f) => {
    // Une entrée ne reçoit qu'un signal : la nouvelle liaison remplace l'ancienne.
    const free = f.edges.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle));
    return { ...f, edges: addEdge(toEdge(c.source, c.target, inputOf(c.targetHandle)), free) };
  }), []);

  const full = (kind: string) => kind === "scope" && nodes.filter((n) => n.data.kind === "scope").length >= MAX_SCOPES;
  const addBlock = (kind: string, position: { x: number; y: number }) => {
    if (!(kind in DEFINITIONS) || full(kind)) return;
    const k = kind as BlockKind;
    const added: BlockNodeType = {
      id: crypto.randomUUID(), type: "block", ...sizeOf(k), position, selected: true, data: { kind: k, params: { ...DEFINITIONS[k].defaults } },
    };
    setFlow((f) => ({
      nodes: [...f.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), added],
      edges: f.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
    }));
  };

  const updateParams = (id: string, patch: Params) => setFlow((f) => ({
    ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, params: { ...n.data.params, ...patch } } } : n)),
  }));

  const removeSelected = () => setFlow((f) => {
    const gone = new Set(f.nodes.filter((n) => n.selected).map((n) => n.id));
    return {
      nodes: f.nodes.filter((n) => !gone.has(n.id)),
      edges: f.edges.filter((e) => !e.selected && !gone.has(e.source) && !gone.has(e.target)),
    };
  });

  const loadTemplate = (d: SavedDiagram) => {
    setFlow(toFlow(d));
    setDuration(d.duration);
    setRevision((r) => r + 1);
  };

  const named = useMemo(() => nodes.map((n) => ({ ...n, data: { ...n.data, name: nameOf(saved.nodes, n.id) } })), [nodes, saved]);
  const selected = named.filter((n) => n.selected);
  return {
    nodes: named, edges, result, duration, setDuration, revision,
    selectedNode: selected.length === 1 ? selected[0] : null,
    selectionSize: selected.length + edges.filter((e) => e.selected).length,
    onNodesChange, onEdgesChange, onConnect, addBlock, updateParams, removeSelected, loadTemplate,
  };
}
