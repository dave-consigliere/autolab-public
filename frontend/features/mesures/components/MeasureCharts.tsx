"use client";

import { useMemo, useState } from "react";
import { Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { extent, nearestIndex } from "@/features/charts/lib/scale";
import { formatNumber, IdentifiedModel, StepRecord } from "@/shared/lib/engine";

const fmt = (v: number) => formatNumber(v, 4);
const MEASURE = "var(--s1)";
const MODEL = "var(--s2)";

const Key = ({ color, width, children }: { color: string; width: number; children: string }) => (
  <span className="flex items-center gap-1.5"><svg width="20" height="6" aria-hidden><line x1="0" x2="20" y1="3" y2="3" stroke={color} strokeWidth={width} /></svg>{children}</span>
);

/** Mesure et modèle superposés, et la commande appliquée en dessous. */
export function MeasureCharts({ data, model, names }: { data: StepRecord; model: IdentifiedModel | null; names: { y: string; u: string } }) {
  const [t, setT] = useState<number | null>(null);
  const x: [number, number] = [data.t[0], data.t[data.t.length - 1]];
  const y = useMemo(() => extent([...data.y, ...(model?.y ?? [])]), [data, model]);
  const u = useMemo(() => extent(data.u, 0.15), [data]);
  // La commande est tenue entre deux mesures : elle se dessine en escalier.
  const held = useMemo(() => {
    const out = { x: [] as number[], y: [] as number[] };
    data.u.forEach((v, i) => {
      if (i > 0 && v !== data.u[i - 1]) {
        out.x.push(data.t[i]);
        out.y.push(data.u[i - 1]);
      }
      if (i === 0 || i === data.u.length - 1 || v !== data.u[i - 1]) {
        out.x.push(data.t[i]);
        out.y.push(v);
      }
    });
    return out;
  }, [data]);
  const i = t === null ? -1 : nearestIndex(data.t, t);
  const hover = (p: { x: number } | null) => setT(p ? p.x : null);
  return (
    <>
      <div className="mb-1 flex flex-wrap gap-x-5 gap-y-1 px-1 text-xs text-ink-2"><Key color={MEASURE} width={1.5}>Mesure</Key>{model && <Key color={MODEL} width={2.5}>Modèle</Key>}</div>
      <div className="h-64 lg:h-80">
        <Plot label="Mesure et modèle" xLabel="Temps (s)" yLabel={names.y} x={x} y={y} onHover={hover}
          series={[{ x: data.t, y: data.y, color: MEASURE, width: 1.5, opacity: model ? 0.75 : 1 }, ...(model ? [{ x: data.t, y: model.y, color: MODEL, width: 2.5 }] : [])]}
          cursor={i < 0 ? null : {
            x: data.t[i],
            points: [{ x: data.t[i], y: data.y[i], color: MEASURE }, ...(model ? [{ x: data.t[i], y: model.y[i], color: MODEL }] : [])],
            rows: <><Row name="t">{fmt(data.t[i])} s</Row><Row color={MEASURE} name="Mesure">{fmt(data.y[i])}</Row>{model && <Row color={MODEL} name="Modèle">{fmt(model.y[i])}</Row>}</>,
          }} />
      </div>
      <div className="mt-2 h-36">
        <Plot label="Commande appliquée" xLabel="Temps (s)" yLabel={names.u} x={x} y={u} onHover={hover}
          series={[{ ...held, color: MEASURE, width: 2 }]}
          cursor={i < 0 ? null : { x: data.t[i], points: [{ x: data.t[i], y: data.u[i], color: MEASURE }], rows: <><Row name="t">{fmt(data.t[i])} s</Row><Row name="Commande">{fmt(data.u[i])}</Row></> }} />
      </div>
    </>
  );
}
