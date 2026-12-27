"use client";

import { clsx } from "clsx";
import { useState } from "react";
import type { Run } from "@/features/charts/components/charts";
import { downloadCsv } from "@/features/charts/exporters/download";
import { AppHeader } from "@/shared/components/AppHeader";
import { Fraction } from "@/shared/components/Fraction";
import { BUTTON, FOCUS } from "@/shared/components/ui";
import { Analysis, formatNumber, formatPoly } from "@/shared/lib/engine";
import { MAX_FROZEN, useSimulationWorkspace } from "../hooks/useSimulationWorkspace";
import { VIEWS } from "../model/presets";
import { downloadReport } from "../model/simulationReport";
import { DetailPanels, TimePanel } from "./ChartArea";
import Controls from "./Controls";
import { PresetList } from "./PresetList";
import Results from "./Results";
import { ComparisonPanel, HistoryPanel } from "./SessionPanels";

export default function Workspace() {
  const ws = useSimulationWorkspace();
  const [t, setT] = useState<number | null>(null);
  const { analysis: a, view, frozen, error } = ws;
  if (!a) return null;
  const runs: Run[] = [{ id: 0, label: "Actuel", color: "var(--s1)", a }, ...frozen];
  const stale = error && "opacity-50";

  return (
    <>
      <AppHeader space="lab" title="AutoLab Pro" subtitle="Plateforme de simulation des systèmes automatiques" />
      {/* Sur mobile : vues, courbe épinglée, réglages puis analyse. */}
      <main className="mx-auto grid max-w-[1720px] grid-cols-[minmax(0,1fr)] items-start gap-4 px-4 py-5 md:px-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-6 lg:px-8 xl:grid-cols-[19rem_minmax(0,1fr)_19rem]">
        <aside aria-label="Réglages" className="order-3 grid min-w-0 gap-4 lg:sticky lg:top-20 lg:order-none lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1 xl:row-span-1">
          <PresetList form={ws.form} view={view} onApply={ws.applyPreset} />
          <Controls form={ws.form} patch={ws.patch} duration={a.scenario.duration} />
        </aside>

        <div className="contents min-w-0 lg:grid lg:gap-4">
          <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:order-none">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Vue" className="flex max-w-full overflow-x-auto rounded-xl border border-line bg-surface p-0.5 shadow-sm">
                {VIEWS.map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={view === id} onClick={() => ws.setView(id)}
                    className={clsx("rounded-[10px] px-3 py-1.5 text-sm whitespace-nowrap", FOCUS, view === id ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:text-ink")}>
                    {name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <button type="button" className={BUTTON} onClick={ws.freeze} disabled={Boolean(error) || frozen.length >= MAX_FROZEN}
                  title={`Garde cette réponse pour la comparer (${MAX_FROZEN} au maximum)`}>Geler</button>
                <button type="button" className={BUTTON} onClick={() => exportCsv(a, view === "all" || view === "time")}
                  title={view === "all" || view === "time" ? "Réponse temporelle" : "Réponse fréquentielle"}>Exporter CSV</button>
                <button type="button" className={BUTTON} onClick={() => downloadReport(a, frozen)}>Générer le rapport</button>
              </div>
            </div>
            <SystemLine a={a} />
            {error && <p role="alert" className="rounded-xl border border-bad bg-surface px-3 py-2 text-sm text-bad">{error} Les courbes affichées sont celles du dernier réglage valable.</p>}
          </div>

          {(view === "all" || view === "time") && (
            <div className={clsx("order-2 min-w-0 max-lg:sticky max-lg:top-14 max-lg:z-30 lg:order-none", stale)}>
              <TimePanel runs={runs} view={view} cursor={t} onCursor={setT} />
            </div>
          )}
          <div className={clsx("order-5 min-w-0 lg:order-none", stale)}>
            <DetailPanels runs={runs} view={view} cursor={t} onCursor={setT} onPickGain={ws.pickGain} />
          </div>
        </div>

        <aside aria-label="Analyse et session" className="order-4 grid min-w-0 gap-4 lg:order-none lg:col-start-2 xl:col-start-auto">
          <Results a={a} />
          <ComparisonPanel frozen={frozen} onRemove={ws.unfreeze} onClear={ws.clearFrozen} />
          <HistoryPanel history={ws.history} onRestore={ws.restore} onClear={ws.clearHistory} />
        </aside>
      </main>
    </>
  );
}

function exportCsv({ time: { t, y, u }, frequency: f }: Analysis, temporal: boolean) {
  if (temporal) downloadCsv("autolab-temps.csv", ["Temps (s)", "Sortie", ...(u ? ["Commande"] : [])], u ? [t, y, u] : [t, y]);
  else downloadCsv("autolab-frequence.csv", ["Pulsation (rad/s)", "Gain (dB)", "Phase (deg)", "Partie reelle", "Partie imaginaire"], [f.w, f.db, f.phase, f.re, f.im]);
}

/** Le système étudié, écrit comme dans le cours. */
function SystemLine({ a }: { a: Analysis }) {
  const { plant, pid } = a.scenario;
  return (
    <p className="flex flex-wrap items-center gap-x-6 gap-y-2 overflow-x-auto font-mono text-sm">
      <span className="flex items-center gap-2">
        G(s) = <Fraction num={formatPoly(plant.num)} den={formatPoly(plant.den)} />
        {plant.delay > 0 && <span>· e<sup>−{formatNumber(plant.delay)}s</sup></span>}
      </span>
      {pid && (
        <span className="flex items-center gap-2">
          C(s) = {formatNumber(pid.kp)}
          {pid.ki !== 0 && <> + <Fraction num={formatNumber(pid.ki)} den="s" /></>}
          {pid.kd !== 0 && <> + <Fraction num={formatPoly([pid.kd, 0])} den={formatPoly([pid.tf, 1])} /></>}
        </span>
      )}
    </p>
  );
}
