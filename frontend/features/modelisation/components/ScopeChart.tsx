"use client";

import { useMemo, useState } from "react";
import Plot from "@/features/charts/components/Plot";
import { extent, nearestIndex } from "@/features/charts/lib/scale";
import { formatNumber } from "@/shared/lib/engine";
import type { ScopeResult } from "../model/diagramModel";

export const SCOPE_COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];

export function ScopeChart({ scopes, duration }: { scopes: ScopeResult[]; duration: number }) {
  const [t, setT] = useState<number | null>(null);
  const y = useMemo(() => extent(scopes.flatMap((s) => s.time.y), 0.08, [0]), [scopes]);
  const points = t === null ? [] : scopes.flatMap(({ time, label }, i) =>
    t > time.t[time.t.length - 1] ? [] : [{ label, x: t, y: time.y[nearestIndex(time.t, t)], color: SCOPE_COLORS[i] }]);
  return (
    <Plot
      label="Signaux reçus par les sorties" xLabel="Temps (s)" yLabel="Amplitude" x={[0, duration]} y={y}
      series={scopes.map((s, i) => ({ x: s.time.t, y: s.time.y, color: SCOPE_COLORS[i], width: 2.25, fill: scopes.length === 1 })).reverse()}
      onHover={(p) => setT(p ? p.x : null)}
      cursor={t === null || points.length === 0 ? null : {
        x: t, points,
        rows: (
          <>
            <div className="text-ink-2">t = {formatNumber(t)} s</div>
            {points.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="h-0.5 w-3 rounded" style={{ background: p.color }} />
                <span className="text-ink-2">{p.label}</span>
                <span className="ml-auto pl-3 font-medium">{formatNumber(p.y)}</span>
              </div>
            ))}
          </>
        ),
      }}
    />
  );
}
