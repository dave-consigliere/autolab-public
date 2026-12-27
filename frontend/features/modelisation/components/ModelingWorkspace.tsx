"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { useRef } from "react";
import { ChartPanel } from "@/features/charts/components/ChartPanel";
import { downloadCsv } from "@/features/charts/exporters/download";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON, CARD } from "@/shared/components/ui";
import { useModelingWorkspace } from "../hooks/useModelingWorkspace";
import type { ModelResult } from "../model/diagramModel";
import { TEMPLATES } from "../model/templates";
import { BlockInspector } from "./BlockInspector";
import { BlockLibrary } from "./BlockLibrary";
import { ModelingCanvas } from "./ModelingCanvas";
import { ScopeChart } from "./ScopeChart";
import { ScopeResults } from "./ScopeResults";

export default function ModelingWorkspace() {
  return (
    <ReactFlowProvider>
      <Content />
    </ReactFlowProvider>
  );
}

function Content() {
  const ws = useModelingWorkspace();
  const { result } = ws;
  const { screenToFlowPosition } = useReactFlow();
  const canvas = useRef<HTMLDivElement>(null);

  // Un clic dans la bibliothèque pose le bloc au centre visible, en décalant les suivants.
  const addAtCenter = (kind: string) => {
    const r = canvas.current!.getBoundingClientRect();
    const shift = (ws.nodes.length % 5) * 24;
    ws.addBlock(kind, screenToFlowPosition({ x: r.left + r.width / 2 - 90 + shift, y: r.top + r.height * 0.68 + shift }));
  };

  return (
    <main className="mx-auto grid max-w-[1720px] grid-cols-[minmax(0,1fr)] items-start gap-4 px-4 py-5 md:px-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6 lg:px-8 xl:grid-cols-[17rem_minmax(0,1fr)_17rem]">
      <aside className="order-3 min-w-0 lg:sticky lg:top-20 lg:order-none lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
        <BlockLibrary onAdd={addAtCenter} />
      </aside>

      <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:order-none">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-2">Partir d&apos;un modèle :</span>
          {TEMPLATES.map((t) => (
            <button key={t.title} type="button" className={BUTTON} onClick={() => ws.loadTemplate(t.diagram)}>{t.title}</button>
          ))}
          <button type="button" className={BUTTON} onClick={() => ws.loadTemplate({ nodes: [], edges: [], duration: null })}>Vider</button>
        </div>
        <div ref={canvas} className="h-[24rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-sm lg:h-[27rem]">
          <ModelingCanvas nodes={ws.nodes} edges={ws.edges} onNodesChange={ws.onNodesChange} onEdgesChange={ws.onEdgesChange}
            onConnect={ws.onConnect} revision={ws.revision} onDropBlock={ws.addBlock} />
        </div>
        <Output result={result} />
      </div>

      <aside className="order-2 grid min-w-0 gap-4 lg:order-none lg:col-start-2 xl:sticky xl:top-20 xl:col-start-auto">
        <BlockInspector node={ws.selectedNode} selectionSize={ws.selectionSize} onUpdate={ws.updateParams} onRemove={ws.removeSelected} />
        <section className={CARD}>
          <SectionTitle title="Durée" />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-accent" checked={ws.duration === null}
              onChange={(e) => ws.setDuration(e.target.checked ? null : result.ok ? result.duration : 10)} />
            Automatique{ws.duration === null && result.ok && ` (${String(result.duration).replace(".", ",")} s)`}
          </label>
          {ws.duration !== null && (
            <div className="mt-3"><NumberInput label="Durée" unit="s" above={0} atMost={1000} value={ws.duration} onChange={ws.setDuration} /></div>
          )}
        </section>
      </aside>
    </main>
  );
}

function Output({ result }: { result: ModelResult }) {
  if (!result.ok) return <p role="alert" className="rounded-2xl border border-bad bg-surface px-4 py-3 text-sm text-bad">{result.error}</p>;
  const { scopes, duration, notices } = result;
  return (
    <>
      {notices.length > 0 && (
        <ul role="status" className="grid gap-1 rounded-2xl border border-warn bg-surface px-4 py-3 text-sm text-warn">
          {notices.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      <ChartPanel title="Sorties du schéma" file="schema" heights="h-64 lg:h-80">
        <ScopeChart scopes={scopes} duration={duration} />
      </ChartPanel>
      <div className="flex justify-end">
        <button type="button" className={BUTTON} onClick={() => {
          // Toutes les sorties partagent la même grille ; une courbe divergente est seulement plus courte.
          const longest = scopes.reduce((a, b) => (b.time.t.length > a.time.t.length ? b : a));
          downloadCsv("autolab-schema.csv", ["Temps (s)", ...scopes.map((s) => s.label)], [longest.time.t, ...scopes.map((s) => s.time.y)]);
        }}>Exporter CSV</button>
      </div>
      <ScopeResults result={result} />
    </>
  );
}
