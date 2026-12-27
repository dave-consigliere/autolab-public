"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { clsx } from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTTON } from "@/shared/components/ui";
import { useFiles } from "../hooks/useFiles";
import { useModelingWorkspace } from "../hooks/useModelingWorkspace";
import { BlockKind, DEFINITIONS } from "../model/blockDefinitions";
import { canAdd, inputOf } from "../model/edit";
import { TEMPLATES } from "../model/templates";
import { BlockInspector } from "./BlockInspector";
import { DiagramAnalysis } from "./DiagramAnalysis";
import { Editor, EditorContext } from "./EditorContext";
import { ModelingCanvas, wireAt } from "./ModelingCanvas";
import { Palette } from "./Palette";
import { ResultDock } from "./ResultDock";
import { SCOPE_COLORS } from "./ScopeChart";
import { Toolbar } from "./Toolbar";

export default function ModelingWorkspace() {
  return (
    <ReactFlowProvider>
      <Content />
    </ReactFlowProvider>
  );
}

const canInsert = (kind: BlockKind) => DEFINITIONS[kind].inputs > 0 && DEFINITIONS[kind].output;

function Content() {
  const ws = useModelingWorkspace();
  const { flow, result, names, actions } = ws;
  const { screenToFlowPosition } = useReactFlow();
  const canvas = useRef<HTMLDivElement>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [dropEdge, setDropEdge] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const shown = result.ok ? Math.min(picked, result.scopes.length - 1) : 0;
  const disabled = (kind: BlockKind) => !canAdd(flow, kind);

  useShortcuts(actions, useCallback(() => setLinking(null), []));

  const { toast, share, saveFile, openFile } = useFiles(flow, actions);
  const focus = ws.selected?.id ?? null;
  const { edges } = flow;
  const editor = useMemo((): Editor => ({
    actions, names, linking, setLinking, dropEdge, focus,
    signals: new Map(result.ok ? result.scopes.map((s, i) => [s.id, { t: s.time.t, y: s.time.y, color: SCOPE_COLORS[i] }]) : []),
    wired: new Set(edges.map((e) => `${e.target}:${inputOf(e.targetHandle)}`)),
  }), [actions, names, linking, dropEdge, focus, result, edges]);

  const inCanvas = (x: number, y: number) => {
    const r = canvas.current!.getBoundingClientRect();
    return x > r.left && x < r.right && y > r.top && y < r.bottom;
  };
  const addNext = (kind: BlockKind) => {
    const r = canvas.current!.getBoundingClientRect();
    actions.add(kind, { at: "auto", point: screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) });
  };

  return (
    <EditorContext value={editor}>
      <main className="grid grid-cols-[minmax(0,1fr)] gap-2.5 p-2.5 lg:h-[calc(100dvh-3.5rem)] lg:min-h-[34rem] lg:grid-cols-[9.5rem_minmax(0,1fr)]">
        <Palette disabled={disabled} onAdd={addNext}
          onMove={(kind, x, y) => setDropEdge(canInsert(kind) && inCanvas(x, y) ? wireAt(x, y)?.edgeId ?? null : null)}
          onDrop={(kind, at) => {
            setDropEdge(null);
            if (!at || !inCanvas(at.x, at.y)) return;
            const spot = canInsert(kind) ? wireAt(at.x, at.y) : null;
            const point = screenToFlowPosition(spot ?? at, { snapToGrid: false });
            actions.add(kind, spot ? { at: "wire", point, edgeId: spot.edgeId, turn: spot.turn } : { at: "center", point });
          }} />
        <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 lg:grid-rows-[minmax(0,1fr)_minmax(16rem,38%)]">
          <div ref={canvas} className="panel relative h-[52dvh] min-h-72 min-w-0 lg:h-auto lg:min-h-0">
            <ModelingCanvas flow={flow} view={ws.view} actions={actions} linking={linking} setLinking={setLinking} setDropEdge={setDropEdge} disabled={disabled}>
              <Toolbar actions={actions} canUndo={ws.canUndo} canRedo={ws.canRedo} canRemove={ws.selectionSize > 0} onShare={share} onSave={saveFile} onOpen={openFile} />
              {linking !== null && <Hint>Cliquez sur le bloc d&apos;arrivée, ou dans le vide pour en ajouter un.</Hint>}
              {toast && <Hint>{toast}</Hint>}
              {flow.nodes.length === 0 && <EmptyState onOpen={() => actions.open(TEMPLATES[0].diagram)} />}
            </ModelingCanvas>
          </div>
          <ResultDock result={result} shown={shown} onShow={setPicked} editing={ws.selected !== null}>
            {ws.selected
              ? <BlockInspector node={ws.selected} name={names.get(ws.selected.id) ?? ""} actions={actions} />
              : <DiagramAnalysis result={result} shown={shown} duration={flow.duration} onDuration={actions.setDuration} />}
          </ResultDock>
        </div>
      </main>
    </EditorContext>
  );
}

function useShortcuts(actions: ReturnType<typeof useModelingWorkspace>["actions"], cancel: () => void) {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.("input:not([type=range],[type=checkbox]), textarea, [contenteditable]")) return;
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (key === "escape") return cancel();
      if (key === "delete" || key === "backspace") actions.removeSelected();
      else if (ctrl && key === "z") (e.shiftKey ? actions.redo : actions.undo)();
      else if (ctrl && key === "y") actions.redo();
      else if (ctrl && key === "d") actions.duplicate();
      else if (!ctrl && key === "r") actions.rotateSelected(e.shiftKey ? -1 : 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [actions, cancel]);
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p role="status" className="pointer-events-none absolute bottom-4 left-1/2 z-20 w-max max-w-[80%] -translate-x-1/2 pop rounded-full bg-ink px-4 py-2 text-center text-sm text-surface shadow-float">{children}</p>;
}

function EmptyState({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 grid place-content-center justify-items-center gap-3 p-6 text-center">
      <p className="text-lg font-semibold tracking-tight">Posez un premier bloc</p>
      <p className="max-w-xs text-sm leading-relaxed text-ink-2">Glissez-le depuis la palette, ou cliquez sur Échelon puis sur les blocs suivants : ils se relient tout seuls.</p>
      <button type="button" className={clsx(BUTTON, "pointer-events-auto")} onClick={onOpen}>Ouvrir la boucle PID</button>
    </div>
  );
}
