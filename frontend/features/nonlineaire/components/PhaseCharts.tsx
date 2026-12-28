"use client";

import { Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { extent, nearestIndex } from "@/features/charts/lib/scale";
import { formatNumber, Orbit, Window } from "@/shared/lib/engine";
import type { Reading } from "../model/setup";
import { DASH, LINEAR, MAIN } from "./PhasePlane";

const fmt = (v: number) => formatNumber(v, 4);

/** Les deux états au cours du temps, pour la trajectoire suivie. */
export function PhaseCharts({ orbit, linear, states, view, duration, t, onTime }: {
  orbit: Orbit;
  linear: Orbit | null;
  states: Reading["states"];
  view: Window;
  duration: number;
  t: number | null;
  onTime: (t: number | null) => void;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-3 gap-y-3 sm:grid-cols-2">
      {(["x", "y"] as const).map((key, i) => {
        const { name, unit } = states[i];
        const [lo, hi] = view[key];
        // Le modèle linéarisé peut diverger : il ne doit pas écraser la vraie réponse.
        const seen = [...orbit[key], ...(linear?.[key] ?? [])].map((v) => Math.min(hi + (hi - lo) / 2, Math.max(lo - (hi - lo) / 2, v)));
        const at = t === null || t > orbit.t[orbit.t.length - 1] ? null : nearestIndex(orbit.t, t);
        const other = at === null || !linear || t! > linear.t[linear.t.length - 1] ? null : linear[key][nearestIndex(linear.t, t!)];
        const mark = ["x₁", "x₂"][i];
        const title = `${mark}(t)`;
        return (
          <div key={key} className="h-44">
            <Plot label={`Évolution de x${i + 1}${name && `, ${name}`}`} xLabel="Temps (s)" yLabel={name ? `${name}${unit && ` (${unit})`}` : title} x={[0, duration]} y={extent(seen, 0.1)}
              series={[{ x: orbit.t, y: orbit[key], color: MAIN }, ...(linear ? [{ x: linear.t, y: linear[key], color: LINEAR, dash: DASH }] : [])]}
              onHover={(p) => onTime(p ? p.x : null)}
              cursor={at === null ? null : {
                x: orbit.t[at], points: [{ x: orbit.t[at], y: orbit[key][at], color: MAIN }, ...(other === null ? [] : [{ x: orbit.t[at], y: other, color: LINEAR }])],
                rows: <><Row name="t">{fmt(orbit.t[at])} s</Row><Row name={linear ? "vrai" : mark} color={MAIN}>{fmt(orbit[key][at])}</Row>{other !== null && <Row name="linéarisé" color={LINEAR}>{fmt(other)}</Row>}</>,
              }} />
          </div>
        );
      })}
    </div>
  );
}
