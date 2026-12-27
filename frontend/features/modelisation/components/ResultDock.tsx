"use client";

import { clsx } from "clsx";
import { memo, ReactNode } from "react";
import { downloadCsv, downloadPng } from "@/features/charts/exporters/download";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { FOCUS } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { formatNumber } from "@/shared/lib/engine";
import type { ModelResult, ScopeResult } from "../model/diagramModel";
import { SCOPE_COLORS, ScopeChart } from "./ScopeChart";

/** Réponse du schéma, toujours visible sous le canevas, avec les réglages ou l'analyse à droite. */
export function ResultDock({ result, shown, onShow, editing, children }: {
  result: ModelResult;
  shown: number;
  onShow: (i: number) => void;
  /** Un bloc est choisi : sur mobile, ses réglages passent avant la courbe. */
  editing: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] border-line bg-surface lg:grid-cols-[minmax(0,1fr)_20rem] lg:border-t">
      <Response result={result} shown={shown} onShow={onShow} />
      <div className={clsx("min-h-0 border-line p-4 lg:overflow-y-auto lg:border-l", editing ? "max-lg:order-first max-lg:border-b" : "max-lg:border-t")}>{children}</div>
    </div>
  );
}

const Response = memo(function Response({ result, shown, onShow }: { result: ModelResult; shown: number; onShow: (i: number) => void }) {
  if (!result.ok) {
    return (
      <div className="grid min-h-48 place-items-center p-6 text-center">
        <p role="status" className="max-w-md text-sm leading-relaxed text-ink-2">{result.error}</p>
      </div>
    );
  }
  const { scopes, duration, stability, notices } = result;
  const scope = scopes[shown];
  return (
    <section aria-label="Réponse du schéma" className="flex min-h-0 flex-col px-3 pt-2 pb-1">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 text-sm">
        <span aria-live="polite"><VerdictBadge verdict={stability.verdict} /></span>
        {scopes.length > 1 && (
          <div role="group" aria-label="Sortie mesurée" className="flex flex-wrap gap-1">
            {scopes.map((s, i) => (
              <button key={s.id} type="button" aria-pressed={i === shown} onClick={() => onShow(i)}
                className={clsx("flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs", FOCUS, i === shown ? "bg-accent-soft font-semibold" : "text-ink-2 hover:text-ink")}>
                <span className="h-1 w-3.5 rounded" style={{ background: SCOPE_COLORS[i] }} />{s.label}
              </button>
            ))}
          </div>
        )}
        <Metrics scope={scope} />
        <div className="ml-auto">
          <Menu label="Exporter" icon="export" compact align="right" width="w-52">
            {(close) => (
              <>
                <MenuItem title="Image PNG" onClick={() => {
                  const svg = document.querySelector<SVGSVGElement>("#schema-plot svg");
                  if (svg) downloadPng(svg, "autolab-schema.png", "Réponse du schéma");
                  close();
                }} />
                <MenuItem title="Données CSV" onClick={() => {
                  exportCsv(scopes);
                  close();
                }} />
              </>
            )}
          </Menu>
        </div>
      </div>
      {notices.length > 0 && <ul role="status" className="px-1 text-xs leading-5 text-warn">{notices.map((n) => <li key={n}>{n}</li>)}</ul>}
      <div id="schema-plot" className="h-60 lg:h-auto lg:min-h-0 lg:flex-1"><ScopeChart scopes={scopes} duration={duration} /></div>
    </section>
  );
});

function Metrics({ scope: { metrics: m } }: { scope: ScopeResult }) {
  const items: [string, number | null, string][] = [
    ["Valeur finale", m.finalValue, ""], ["Dépassement", m.overshoot, " %"], ["Montée 10-90 %", m.riseTime, " s"], ["Établissement à 5 %", m.settlingTime, " s"],
  ];
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1">
      {items.map(([name, v, unit]) => (
        <div key={name} className="flex items-baseline gap-1.5">
          <dt className="text-xs text-ink-2">{name}</dt>
          <dd className="font-semibold tabular-nums">{v === null ? "–" : `${formatNumber(v, 3)}${unit}`}</dd>
        </div>
      ))}
    </dl>
  );
}

function exportCsv(scopes: ScopeResult[]) {
  // Toutes les sorties partagent la même grille ; une courbe divergente est seulement plus courte.
  const longest = scopes.reduce((a, b) => (b.time.t.length > a.time.t.length ? b : a));
  downloadCsv("autolab-schema.csv", ["Temps (s)", ...scopes.map((s) => s.label)], [longest.time.t, ...scopes.map((s) => s.time.y)]);
}
