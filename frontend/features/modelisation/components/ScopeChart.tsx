"use client";

import { useMemo, useState } from "react";
import Plot, { Series } from "@/features/charts/components/Plot";
import { extent, nearestIndex } from "@/features/charts/lib/scale";
import { formatNumber } from "@/shared/lib/engine";

export const SCOPE_COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];

export interface Curve {
  id: string;
  label: string;
  t: number[];
  y: number[];
  color: string;
  /** Un essai gardé : trait interrompu, sous les courbes du schéma actuel. */
  dash?: string;
}

export function ScopeChart({ curves, duration, title, cursor, onCursor }: {
  curves: Curve[];
  duration: number;
  /** Nom de l'axe vertical, quand une seule sortie est tracée. */
  title?: string;
  /** Instant partagé entre plusieurs graphiques. */
  cursor?: number | null;
  onCursor?: (t: number | null) => void;
}) {
  const [own, setOwn] = useState<number | null>(null);
  const [t, setT] = onCursor ? [cursor ?? null, onCursor] : [own, setOwn];
  const y = useMemo(() => extent(curves.flatMap((c) => c.y.filter((_, i) => c.t[i] <= duration)), 0.08, [0]), [curves, duration]);
  const points = t === null ? [] : curves.flatMap((c) => (t > c.t[c.t.length - 1] ? [] : [{ ...c, x: t, y: c.y[nearestIndex(c.t, t)] }]));
  const live = curves.filter((c) => !c.dash);
  const series = curves.map((c): Series => ({ x: c.t, y: c.y, color: c.color, dash: c.dash, width: c.dash ? 1.75 : 2.25, opacity: c.dash ? 0.75 : 1, fill: !c.dash && live.length === 1 })).reverse();
  return (
    <Plot
      label={title ? `Signal reçu par « ${title} »` : "Signaux reçus par les sorties"} xLabel="Temps (s)" yLabel={title ?? "Amplitude"} x={[0, duration]} y={y}
      series={series}
      onHover={(p) => setT(p ? p.x : null)}
      cursor={t === null || points.length === 0 ? null : {
        x: t, points,
        rows: (
          <>
            <div className="text-ink-2">t = {formatNumber(t)} s</div>
            {points.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <Stroke color={p.color} dash={p.dash} />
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

/** Le trait d'une courbe, pour une légende. */
export function Stroke({ color, dash }: { color: string; dash?: string }) {
  return <svg aria-hidden width="20" height="4" className="shrink-0"><path d="M1 2h18" stroke={color} strokeWidth={dash ? 2 : 3} strokeDasharray={dash} strokeLinecap="round" /></svg>;
}
