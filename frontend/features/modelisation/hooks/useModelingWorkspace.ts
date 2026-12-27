"use client";

import type { EdgeChangeset, Edge, NodeChangeset } from "@xyflow/react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { BlockKind, Params } from "../model/blockDefinitions";
import { Model, ModelResult, nameOf, runModel } from "../model/diagramModel";
import * as edit from "../model/edit";
import type { BlockNodeType, Flow, Placement } from "../model/edit";
import type { Turn } from "../model/layout";
import { readDiagram, SavedDiagram, TEMPLATES } from "../model/templates";

const STORAGE_KEY = "autolab-schema";
const MAX_UNDO = 80;
/** Les modifications d'un même réglage rapprochées s'annulent d'un coup. */
const MERGE_MS = 900;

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

interface History {
  past: Flow[];
  flow: Flow;
  future: Flow[];
  last: { tag: string; at: number } | null;
  /** Demande de cadrage : `all` recadre tout, sinon seulement si un bloc sort de l'écran. */
  view: { count: number; all: boolean };
}

/** État du schéma. À monter uniquement dans le navigateur : le schéma est relu au démarrage. */
export function useModelingWorkspace() {
  const [h, setHistory] = useState((): History => ({ past: [], flow: edit.toFlow(load()), future: [], last: null, view: { count: 0, all: true } }));
  const { flow } = h;

  // Toutes les actions sont stables : les blocs et les panneaux ne se redessinent que si leurs données changent.
  const actions = useMemo(() => {
    /** Modification annulable. */
    const commit = (change: (f: Flow) => Flow, { tag, view }: { tag?: string; view?: "all" | "reveal" } = {}) => {
      const at = Date.now();
      setHistory((s) => {
        const next = change(s.flow);
        if (next === s.flow) return s;
        const merge = tag !== undefined && s.last?.tag === tag && at - s.last.at < MERGE_MS;
        return {
          past: merge ? s.past : [...s.past, s.flow].slice(-MAX_UNDO), flow: next, future: [], last: tag ? { tag, at } : null,
          view: view ? { count: s.view.count + 1, all: view === "all" } : s.view,
        };
      });
    };
    /** Sélection et déplacement en cours : rien à annuler. */
    const update = (change: (f: Flow) => Flow) => setHistory((s) => {
      const next = change(s.flow);
      return next === s.flow ? s : { ...s, flow: next };
    });
    const reveal = { view: "reveal" } as const;

    return {
      onNodesChange: (c: NodeChangeset<BlockNodeType>) => update((f) => ({ ...f, nodes: c.applyTo(f.nodes) })),
      onEdgesChange: (c: EdgeChangeset<Edge>) => update((f) => ({ ...f, edges: c.applyTo(f.edges) })),
      /** À appeler au début d'un déplacement, pour pouvoir revenir à la position de départ. */
      beginMove: () => commit((f) => ({ ...f })),
      endMove: (id: string, spot: edit.WireSpot | null) => {
        if (spot) update((f) => (f.edges.some((e) => e.source === id || e.target === id) ? f : edit.insertOnWire(f, id, spot)));
      },
      connect: (source: string, target: string, input: number) => commit((f) => edit.connect(f, source, target, input)),
      connectNear: (source: string, target: string, at: edit.Point) => commit((f) => {
        const input = edit.pickInput(f, source, target, at);
        return input === null ? f : edit.connect(f, source, target, input);
      }),
      add: (kind: BlockKind, place: Placement) => {
        const id = crypto.randomUUID();
        commit((f) => edit.addBlock(f, id, kind, place), reveal);
      },
      setParams: (id: string, patch: Params) => commit((f) => edit.setParams(f, id, patch), { tag: `${id}:${Object.keys(patch)}` }),
      toggleSign: (id: string, input: number) => commit((f) => edit.toggleSign(f, id, input)),
      turn: (id: string, turn: Turn) => commit((f) => edit.turnBlock(f, id, turn)),
      rotateSelected: (quarter: 1 | -1) => commit((f) => edit.rotateSelected(f, quarter)),
      rename: (id: string, label: string) => commit((f) => edit.renameBlock(f, id, label), { tag: `${id}:label` }),
      remove: (id: string) => commit((f) => edit.removeBlocks(f, new Set([id]))),
      removeEdge: (id: string) => commit((f) => edit.removeBlocks(f, new Set(), new Set([id]))),
      removeSelected: () => commit(edit.removeSelected),
      duplicate: (id?: string) => {
        // Les identifiants sont tirés ici : une mise à jour d'état doit rester rejouable à l'identique.
        const seed = crypto.randomUUID();
        commit((f) => {
          let i = 0;
          return edit.duplicate(f, id ? [id] : f.nodes.filter((n) => n.selected).map((n) => n.id), () => `${seed}-${i++}`);
        }, reveal);
      },
      setDuration: (duration: number | null) => commit((f) => ({ ...f, duration }), { tag: "duration" }),
      tidy: () => commit(edit.tidy, { view: "all" }),
      open: (d: SavedDiagram) => commit(() => edit.toFlow(d), { view: "all" }),
      undo: () => setHistory((s) => (s.past.length === 0 ? s : {
        ...s, past: s.past.slice(0, -1), flow: s.past[s.past.length - 1], future: [s.flow, ...s.future], last: null, view: { count: s.view.count + 1, all: false },
      })),
      redo: () => setHistory((s) => (s.future.length === 0 ? s : {
        ...s, past: [...s.past, s.flow], flow: s.future[0], future: s.future.slice(1), last: null, view: { count: s.view.count + 1, all: false },
      })),
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(edit.toSaved(flow)));
      } catch {
        // Stockage indisponible : le schéma vit le temps de la visite.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [flow]);

  // Déplacer un bloc ne change pas cette clé, donc ne relance pas le calcul.
  const saved = edit.toSaved(flow);
  const key = JSON.stringify({ ...saved, nodes: saved.nodes.map(({ id, kind, params, label }) => ({ id, kind, params, label })) });
  const deferred = useDeferredValue(key);
  const result = useMemo(() => compute(deferred), [deferred]);
  const names = useMemo(() => {
    const { nodes } = JSON.parse(key) as Model;
    return new Map(nodes.map((n) => [n.id, nameOf(nodes, n.id)]));
  }, [key]);

  const selected = flow.nodes.filter((n) => n.selected);
  return {
    flow, view: h.view, result, names, actions,
    canUndo: h.past.length > 0, canRedo: h.future.length > 0,
    selected: selected.length === 1 ? selected[0] : null,
    selectionSize: selected.length + flow.edges.filter((e) => e.selected).length,
  };
}

export type ModelingActions = ReturnType<typeof useModelingWorkspace>["actions"];
