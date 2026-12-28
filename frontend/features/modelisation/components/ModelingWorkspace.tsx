"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { clsx } from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { BUTTON } from "@/shared/components/ui";
import { useFiles } from "../hooks/useFiles";
import { useModelingWorkspace } from "../hooks/useModelingWorkspace";
import { BlockKind, passes } from "../model/blockDefinitions";
import type { Model } from "../model/diagramModel";
import { canAdd, groupProblem, inputOf, trail } from "../model/edit";
import { TEMPLATES } from "../model/templates";
import { BlockInspector } from "./BlockInspector";
import { DiagramAnalysis } from "./DiagramAnalysis";
import { Editor, EditorContext, Outlet } from "./EditorContext";
import { ModelingCanvas, wireAt } from "./ModelingCanvas";
import { Palette } from "./Palette";
import { ResultDock } from "./ResultDock";
import { SCOPE_COLORS } from "./ScopeChart";
import { SelectionBar } from "./SelectionBar";
import { Toolbar } from "./Toolbar";
import { Trail } from "./Trail";

export default function ModelingWorkspace() {
  return (
    <ReactFlowProvider>
      <Content />
    </ReactFlowProvider>
  );
}

function Content() {
  const ws = useModelingWorkspace();
  const { flow, whole, level, result, names, actions, kept, computed } = ws;
  const { screenToFlowPosition } = useReactFlow();
  const canvas = useRef<HTMLDivElement>(null);
  const [linking, setLinking] = useState<Outlet | null>(null);
  const [picking, setPicking] = useState(false);
  const [tall, setTall] = useState(false);
  const [dropEdge, setDropEdge] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const shown = result.ok ? Math.min(picked, result.scopes.length - 1) : 0;
  const disabled = (kind: BlockKind) => !canAdd(whole, kind, level);

  const { toast, setToast, share, saveFile, openFile } = useFiles(whole, actions);
  const chosen = flow.nodes.filter((n) => n.selected).map((n) => n.id);
  const group = () => {
    const problem = groupProblem(whole, chosen);
    if (problem) setToast(problem);
    else actions.group();
  };
  const inner = ws.selected?.data.kind === "subsystem" ? ws.selected.id : null;
  useShortcuts(actions, { group, ungroup: () => inner && actions.ungroup(inner), cancel: () => {
    setLinking(null);
    setPicking(false);
  } });

  const focus = ws.selected?.id ?? null;
  const { edges } = flow;
  const several = ws.chosen > 1;
  const ports = useMemo(() => {
    const all = new Map<string, { ins: string[]; outs: string[] }>();
    for (const { id, data: { kind, params, label, parent } } of whole.nodes) {
      if (kind === "subsystem") all.set(id, all.get(id) ?? { ins: [], outs: [] });
      if (!parent || (kind !== "inport" && kind !== "outport")) continue;
      const own = all.get(parent) ?? { ins: [], outs: [] };
      // Un port seul et sans nom se passe d'étiquette.
      own[kind === "inport" ? "ins" : "outs"][Number(params.index)] = label ?? "";
      all.set(parent, own);
    }
    return new Map([...all].map(([id, { ins, outs }]) => [id, { ins: numbered(ins), outs: numbered(outs) }]));
  }, [whole.nodes]);
  const editor = useMemo((): Editor => ({
    actions, names, ports, linking, setLinking, dropEdge, focus, several,
    signals: new Map(result.ok ? result.scopes.map((s, i) => [s.id, { t: s.time.t, y: s.time.y, color: SCOPE_COLORS[i] }]) : []),
    wired: new Set(edges.map((e) => `${e.target}:${inputOf(e.targetHandle)}`)),
  }), [actions, names, ports, linking, dropEdge, focus, several, result, edges]);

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
        <Palette inside={level !== undefined} disabled={disabled} onAdd={addNext}
          onMove={(kind, x, y) => setDropEdge(passes(kind) && inCanvas(x, y) ? wireAt(x, y)?.edgeId ?? null : null)}
          onDrop={(kind, at) => {
            setDropEdge(null);
            if (!at || !inCanvas(at.x, at.y)) return;
            const spot = passes(kind) ? wireAt(at.x, at.y) : null;
            const point = screenToFlowPosition(spot ?? at, { snapToGrid: false });
            actions.add(kind, spot ? { at: "wire", point, edgeId: spot.edgeId, turn: spot.turn } : { at: "center", point });
          }} />
        <div className={clsx("grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5", tall ? "lg:grid-rows-[minmax(0,1fr)_64%]" : "lg:grid-rows-[minmax(0,1fr)_minmax(16rem,38%)]")}>
          <div ref={canvas} className="panel relative h-[52dvh] min-h-72 min-w-0 lg:h-auto lg:min-h-0">
            <ModelingCanvas flow={flow} view={ws.view} actions={actions} linking={linking} setLinking={setLinking} setDropEdge={setDropEdge} disabled={disabled}
              inside={level !== undefined} picking={picking} onPicked={() => setPicking(false)}>
              <Toolbar actions={actions} canUndo={ws.canUndo} canRedo={ws.canRedo} canRemove={ws.selectionSize > 0} picking={picking} onPicking={setPicking} onShare={share} onSave={saveFile} onOpen={openFile} />
              {level !== undefined && <Trail path={trail(whole, level)} names={names} onGo={actions.enter} />}
              {several && !toast && <SelectionBar count={ws.chosen} actions={actions} onGroup={group} />}
              {picking && !several && <Hint>Glissez pour entourer les blocs à choisir.</Hint>}
              {linking !== null && <Hint>Cliquez sur le bloc d&apos;arrivée, ou dans le vide pour en ajouter un.</Hint>}
              {toast && <Hint>{toast}</Hint>}
              {whole.nodes.length === 0 && <EmptyState onOpen={() => actions.open(TEMPLATES[0].diagram)} />}
            </ModelingCanvas>
          </div>
          <ResultDock result={result} shown={shown} onShow={setPicked} editing={ws.selected !== null} kept={kept} computed={computed}
            onKeep={(scopes) => actions.keep({ id: crypto.randomUUID(), number: (kept[kept.length - 1]?.number ?? 0) + 1, model: JSON.parse(computed) as Model, scopes })} onForget={actions.forget}
            tall={tall} onTall={(on) => {
              setTall(on);
              actions.frame();
            }}>
            {ws.selected
              ? <BlockInspector node={ws.selected} name={names.get(ws.selected.id) ?? ""} actions={actions} />
              : <DiagramAnalysis result={result} shown={shown} kept={kept} computed={computed} duration={flow.duration} onDuration={actions.setDuration} />}
          </ResultDock>
        </div>
      </main>
    </EditorContext>
  );
}

const numbered = (labels: string[]) => Array.from(labels, (l, i) => l || (labels.length > 1 ? String(i + 1) : ""));

function useShortcuts(actions: ReturnType<typeof useModelingWorkspace>["actions"], own: { group: () => void; ungroup: () => void; cancel: () => void }) {
  const latest = useRef(own);
  useEffect(() => {
    latest.current = own;
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.("input:not([type=range],[type=checkbox]), textarea, [contenteditable]")) return;
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (key === "escape") return latest.current.cancel();
      if (key === "delete" || key === "backspace") actions.removeSelected();
      else if (ctrl && key === "z") (e.shiftKey ? actions.redo : actions.undo)();
      else if (ctrl && key === "y") actions.redo();
      else if (ctrl && key === "d") actions.duplicate();
      else if (ctrl && key === "g") (e.shiftKey ? latest.current.ungroup : latest.current.group)();
      else if (ctrl && key === "a") actions.selectAll();
      else if (!ctrl && key === "r") actions.rotateSelected(e.shiftKey ? -1 : 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [actions]);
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
