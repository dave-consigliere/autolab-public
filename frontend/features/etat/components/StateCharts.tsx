"use client";

import { clsx } from "clsx";
import { useMemo, useState } from "react";
import { LineKey, Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { Domain, extent, nearestIndex } from "@/features/charts/lib/scale";
import { Formula } from "@/shared/components/Formula";
import { formatNumber } from "@/shared/lib/engine";
import type { Result } from "../model/analysis";
import type { Setup } from "../model/system";

const MAIN = "var(--s1)";
const ESTIMATE = "var(--s2)";
const DASH = "6 4";
const fmt = (v: number) => formatNumber(v, 4);

/** Sortie, commande, puis chaque état avec sa propre échelle. */
export function StateCharts({ s, result: { time, duration } }: { s: Setup; result: Result }) {
  const [t, setT] = useState<number | null>(null);
  const x: Domain = [0, duration];
  const y = useMemo(() => extent(time.y, 0.1, [0, s.setpoint]), [time, s.setpoint]);
  const u = useMemo(() => extent(time.u, 0.1, [0]), [time]);
  const states = useMemo(() => time.x.map((v, i) => extent([...v, ...(time.estimate?.[i] ?? [])], 0.1, [0])), [time]);
  const hover = (p: { x: number } | null) => setT(p ? p.x : null);
  const i = t === null || t > time.t[time.t.length - 1] ? null : nearestIndex(time.t, t);
  const cursor = (lines: { name: string; v: number[]; color: string }[]) =>
    i === null ? null : {
      x: time.t[i], points: lines.map(({ v, color }) => ({ x: time.t[i], y: v[i], color })),
      rows: <><Row name="t">{fmt(time.t[i])} s</Row>{lines.map(({ name, v, color }) => <Row key={name} name={name} color={color}>{fmt(v[i])}</Row>)}</>,
    };
  const marks = s.disturbance !== null ? [{ x: duration / 2, label: "perturbation" }] : [];
  return (
    <>
      <section aria-label="Réponse" className="panel min-w-0 p-3">
        <div className="h-60 lg:h-72">
          <Plot label="Sortie de la boucle" xLabel="Temps (s)" yLabel="Sortie y(t)" x={x} y={y} onHover={hover} hLines={[{ y: s.setpoint, label: "consigne" }]} vLines={marks}
            series={[{ x: time.t, y: time.y, color: MAIN, width: 2.25 }]} cursor={cursor([{ name: "y", v: time.y, color: MAIN }])} />
        </div>
        <div className="mt-2 h-40">
          <Plot label="Commande" xLabel="Temps (s)" yLabel="Commande u(t)" x={x} y={u} onHover={hover} vLines={marks}
            series={[{ x: time.t, y: time.u, color: MAIN, width: 2 }]} cursor={cursor([{ name: "u", v: time.u, color: MAIN }])} />
        </div>
      </section>
      <section aria-label="États" className="panel min-w-0 p-3">
        <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 px-1">
          <h2 className="mr-auto text-sm font-semibold tracking-tight">États</h2>
          {time.estimate && <div className="flex gap-5 text-xs text-ink-2"><LineKey color={MAIN} width={2.25}>Réel</LineKey><LineKey color={ESTIMATE} width={2} dash={DASH}>Estimé</LineKey></div>}
        </div>
        <div className={clsx("grid grid-cols-[minmax(0,1fr)] gap-x-3 gap-y-4 sm:grid-cols-2", time.x.length === 3 && "lg:grid-cols-3")}>
          {time.x.map((v, k) => {
            const estimate = time.estimate?.[k];
            return (
              <figure key={k} className="min-w-0">
                <figcaption className="px-1 text-sm"><Formula>{`x_{${k + 1}}`}</Formula> {s.names[k] && <span className="text-ink-2">{s.names[k]}</span>}</figcaption>
                <div className="h-40">
                  <Plot label={`État x${k + 1}${s.names[k] && `, ${s.names[k]}`}`} xLabel="Temps (s)" yLabel="" x={x} y={states[k]} onHover={hover} vLines={marks.map(({ x: at }) => ({ x: at }))}
                    series={[{ x: time.t, y: v, color: MAIN, width: 2.25 }, ...(estimate ? [{ x: time.t, y: estimate, color: ESTIMATE, dash: DASH }] : [])]}
                    cursor={cursor([{ name: estimate ? "réel" : `x${k + 1}`, v, color: MAIN }, ...(estimate ? [{ name: "estimé", v: estimate, color: ESTIMATE }] : [])])} />
                </div>
              </figure>
            );
          })}
        </div>
      </section>
    </>
  );
}
