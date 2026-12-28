"use client";

import type { EdgeChangeset, Edge, NodeChangeset } from "@xyflow/react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { BlockKind, Params } from "../model/blockDefinitions";
import { MAX_KEPT, Trial } from "../model/compare";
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
    return { ok: false, error: "Ce schéma n’a pas pu être calculé. Vérifiez les ordres de grandeur saisis." };
  }
}

interface Moment {
  flow: Flow;
  level?: string;
}

interface History {
  past: Moment[];
  flow: Flow;
  future: Moment[];
  /** Sous-système ouvert. Absent : schéma principal. */
  level?: string;
  last: { tag: string; at: number } | null;
  /** Demande de cadrage : `all` recadre tout, sinon seulement si un bloc sort de l'écran. */
  view: { count: number; all: boolean };
}

/** État du schéma. À monter uniquement dans le navigateur : le schéma est relu au démarrage. */
export function useModelingWorkspace() {
  const [h, setHistory] = useState((): History => ({ past: [], flow: edit.settle(edit.toFlow(load())), future: [], last: null, view: { count: 0, all: true } }));
  const { flow: whole, level } = h;
  const [kept, setKept] = useState<Trial[]>([]);

  // Toutes les actions sont stables : les blocs et les panneaux ne se redessinent que si leurs données changent.
  const actions = useMemo(() => {
    /** Modification annulable de tout le schéma. */
    const commitWhole = (change: (f: Flow, level?: string) => Flow, { tag, view, leave }: { tag?: string; view?: "all" | "reveal"; leave?: boolean } = {}) => {
      const at = Date.now();
      setHistory((s) => {
        const next = edit.settle(change(s.flow, s.level));
        if (next === s.flow) return s;
        const merge = tag !== undefined && s.last?.tag === tag && at - s.last.at < MERGE_MS;
        return {
          past: merge ? s.past : [...s.past, { flow: s.flow, level: s.level }].slice(-MAX_UNDO), flow: next, level: leave ? undefined : s.level, future: [], last: tag ? { tag, at } : null,
          view: view ? { count: s.view.count + 1, all: view === "all" } : s.view,
        };
      });
    };
    /** Modification annulable du niveau ouvert. */
    const commit = (change: (f: Flow) => Flow, options?: Parameters<typeof commitWhole>[1]) => commitWhole((f, level) => edit.atLevel(f, level, change), options);
    /** Sélection et déplacement en cours : rien à annuler. */
    const update = (change: (f: Flow) => Flow) => setHistory((s) => {
      const next = edit.atLevel(s.flow, s.level, change);
      return next === s.flow ? s : { ...s, flow: next };
    });
    const reveal = { view: "reveal" } as const;
    /** Identifiants tirés avant la mise à jour d'état, qui doit rester rejouable à l'identique. */
    const seeded = () => {
      const seed = crypto.randomUUID();
      return () => {
        let i = 0;
        return () => `${seed}-${i++}`;
      };
    };

    return {
      onNodesChange: (c: NodeChangeset<BlockNodeType>) => update((f) => ({ ...f, nodes: c.applyTo(f.nodes) })),
      onEdgesChange: (c: EdgeChangeset<Edge>) => update((f) => ({ ...f, edges: c.applyTo(f.edges) })),
      /** À appeler au début d'un déplacement, pour pouvoir revenir à la position de départ. */
      beginMove: () => setHistory((s) => ({ ...s, past: [...s.past, { flow: s.flow, level: s.level }].slice(-MAX_UNDO), future: [], last: null })),
      endMove: (id: string, spot: edit.WireSpot | null) => {
        if (spot) update((f) => (f.edges.some((e) => e.source === id || e.target === id) ? f : edit.insertOnWire(f, id, spot)));
      },
      connect: (source: string, output: number, target: string, input: number) => commit((f) => edit.connect(f, source, target, input, output)),
      connectNear: (source: string, output: number, target: string, at: edit.Point) => commit((f) => {
        const input = edit.pickInput(f, source, target, at);
        return input === null ? f : edit.connect(f, source, target, input, output);
      }),
      connectFrom: (source: string, at: edit.Point, target: string, input: number) => commit((f) => {
        const output = edit.pickOutput(f, source, at);
        return output === null ? f : edit.connect(f, source, target, input, output);
      }),
      add: (kind: BlockKind, place: Placement) => {
        const id = crypto.randomUUID();
        const ids = seeded();
        commitWhole((f, level) => {
          if (!edit.canAdd(f, kind, level)) return f;
          const next = edit.atLevel(f, level, (l) => edit.addBlock(l, id, kind, place));
          return kind === "subsystem" ? edit.fillSubsystem(next, id, ids()) : next;
        }, reveal);
      },
      group: () => {
        const id = crypto.randomUUID();
        const ids = seeded();
        commitWhole((f, level) => edit.group(f, chosen(f, level), id, ids()), reveal);
      },
      ungroup: (id: string) => commitWhole((f) => edit.ungroup(f, id), reveal),
      /** Ne garde que ce bloc dans la sélection, ou aucun sans identifiant. */
      select: (id = "") => update((f) => edit.selectOnly(f, id)),
      selectAll: () => update(edit.selectAll),
      /** Ouvre un sous-système, ou revient à un niveau qui le contient. */
      enter: (level: string | undefined) => setHistory((s) => (s.level === level ? s : {
        ...s, flow: edit.atLevel(s.flow, s.level, (l) => edit.selectOnly(l, "")), level, last: null, view: { count: s.view.count + 1, all: true },
      })),
      frame: () => setHistory((s) => ({ ...s, view: { count: s.view.count + 1, all: true } })),
      keep: (trial: Trial) => setKept((k) => [...k, trial].slice(-MAX_KEPT)),
      forget: (id: string) => setKept((k) => k.filter((t) => t.id !== id)),
      setParams: (id: string, patch: Params) => commit((f) => edit.setParams(f, id, patch), { tag: `${id}:${Object.keys(patch)}` }),
      toggleSign: (id: string, input: number) => commit((f) => edit.toggleSign(f, id, input)),
      turn: (id: string, turn: Turn) => commit((f) => edit.turnBlock(f, id, turn)),
      rotateSelected: (quarter: 1 | -1) => commit((f) => edit.rotateSelected(f, quarter)),
      rename: (id: string, label: string) => commit((f) => edit.renameBlock(f, id, label), { tag: `${id}:label` }),
      remove: (id: string) => commit((f) => edit.removeBlocks(f, new Set([id]))),
      removeEdge: (id: string) => commit((f) => edit.removeBlocks(f, new Set(), new Set([id]))),
      removeSelected: () => commit(edit.removeSelected),
      duplicate: (id?: string) => {
        const ids = seeded();
        commitWhole((f, level) => edit.duplicate(f, id ? [id] : chosen(f, level), ids()), reveal);
      },
      setDuration: (duration: number | null) => commit((f) => ({ ...f, duration }), { tag: "duration" }),
      tidy: () => commit(edit.tidy, { view: "all" }),
      open: (d: SavedDiagram) => {
        setKept([]);
        commitWhole(() => edit.toFlow(d), { view: "all", leave: true });
      },
      undo: () => setHistory((s) => (s.past.length === 0 ? s : {
        ...s, past: s.past.slice(0, -1), ...s.past[s.past.length - 1], level: s.past[s.past.length - 1].level, future: [{ flow: s.flow, level: s.level }, ...s.future], last: null, view: { count: s.view.count + 1, all: false },
      })),
      redo: () => setHistory((s) => (s.future.length === 0 ? s : {
        ...s, past: [...s.past, { flow: s.flow, level: s.level }], ...s.future[0], level: s.future[0].level, future: s.future.slice(1), last: null, view: { count: s.view.count + 1, all: false },
      })),
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(edit.toSaved(whole)));
      } catch {
        // Stockage indisponible : le schéma vit le temps de la visite.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [whole]);

  // Déplacer un bloc ne change pas cette clé, donc ne relance pas le calcul.
  const saved = edit.toSaved(whole);
  const key = JSON.stringify({ ...saved, nodes: saved.nodes.map(({ id, kind, params, label, parent }) => ({ id, kind, params, label, parent })) });
  const deferred = useDeferredValue(key);
  const result = useMemo(() => compute(deferred), [deferred]);
  const names = useMemo(() => {
    const { nodes } = JSON.parse(key) as Model;
    return new Map(nodes.map((n) => [n.id, nameOf(nodes, n.id)]));
  }, [key]);

  const flow = useMemo(() => edit.levelOf(whole, level), [whole, level]);
  const selected = flow.nodes.filter((n) => n.selected);
  return {
    flow, whole, level, view: h.view, result, names, actions, kept,
    /** Le schéma calculé, qui peut avoir un temps de retard sur le schéma affiché. */
    computed: deferred,
    chosen: selected.length,
    canUndo: h.past.length > 0, canRedo: h.future.length > 0,
    selected: selected.length === 1 ? selected[0] : null,
    selectionSize: selected.length + flow.edges.filter((e) => e.selected).length,
  };
}

const chosen = (f: Flow, level: string | undefined) => f.nodes.filter((n) => n.selected && n.data.parent === level).map((n) => n.id);

export type ModelingActions = ReturnType<typeof useModelingWorkspace>["actions"];
