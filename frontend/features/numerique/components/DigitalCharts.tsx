"use client";

import { useMemo, useState } from "react";
import { LineKey, Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { Domain, extent, nearestIndex, staircase } from "@/features/charts/lib/scale";
import { Analysis, formatNumber, SampledAnalysis } from "@/shared/lib/engine";

const DIGITAL = "var(--s1)";
const CONTINUOUS = "var(--s2)";
const DASH = "7 4";
const fmt = (v: number) => formatNumber(v, 4);

/** Une boucle instable garde une échelle où la réponse continue reste lisible. */
function domain(main: number[], other: number[], bounded: boolean): Domain {
  const [lo, hi] = extent(main, 0.1, [0]);
  if (!bounded) return extent([...main, ...other], 0.08, [0]);
  const room = 1.5 * (hi - lo);
  return extent(other.map((v) => Math.min(hi + room, Math.max(lo - room, v))).concat(main), 0.05, [0]);
}

/** Sortie et commande, en continu et avec le calculateur. */
export function DigitalCharts({ a, d, period }: { a: Analysis; d: SampledAnalysis; period: number }) {
  const [t, setT] = useState<number | null>(null);
  const x: Domain = [0, a.scenario.duration];
  const rough = !d.stable || d.time.diverged;
  const y = useMemo(() => domain([...a.time.y, 1], d.time.y, rough), [a, d, rough]);
  const u = useMemo(() => domain(a.time.u!, d.time.u!, rough), [a, d, rough]);
  const steps = useMemo(() => staircase(d.time.t, d.time.u!), [d]);
  // Les instants de mesure, tant qu'ils restent distincts à l'écran.
  const samples = useMemo(() => {
    const count = Math.floor(a.scenario.duration / period + 1e-9);
    if (count > 45) return [];
    return Array.from({ length: count + 1 }, (_, k) => nearestIndex(d.time.t, k * period))
      .filter((i, k) => Math.abs(d.time.t[i] - k * period) < 1e-6 * period).map((i) => ({ x: d.time.t[i], y: d.time.y[i], shape: "dot" as const, color: DIGITAL }));
  }, [a, d, period]);
  const hover = (p: { x: number } | null) => setT(p ? p.x : null);
  const read = (time: { t: number[] }, v: number[]) => (t === null || t > time.t[time.t.length - 1] ? null : v[nearestIndex(time.t, t)]);
  const cursor = (continuous: number[], digital: number[]) => {
    if (t === null) return null;
    const [c, n] = [read(a.time, continuous), read(d.time, digital)];
    const points = [{ v: n, color: DIGITAL }, { v: c, color: CONTINUOUS }].flatMap(({ v, color }) => (v === null ? [] : [{ x: t, y: v, color }]));
    return { x: t, points, rows: <><Row name="t">{fmt(t)} s</Row>{n !== null && <Row color={DIGITAL} name="Numérique">{fmt(n)}</Row>}{c !== null && <Row color={CONTINUOUS} name="Continu">{fmt(c)}</Row>}</> };
  };
  const dist = a.scenario.disturbance;
  const marks = dist && dist.amplitude !== 0 ? [{ x: dist.time, label: "perturbation" }] : [];
  return (
    <>
      <div className="mb-1 flex flex-wrap gap-x-5 gap-y-1 px-1 text-xs text-ink-2"><LineKey color={DIGITAL} width={2.25}>Numérique</LineKey><LineKey color={CONTINUOUS} width={2} dash={DASH}>Continu</LineKey></div>
      <div className="h-60 lg:h-80 xl:h-auto xl:min-h-80 xl:grow">
        <Plot label="Sortie de la boucle, en continu et en numérique" xLabel="Temps (s)" yLabel="Sortie y(t)" x={x} y={y} onHover={hover} hLines={[{ y: 1, label: "consigne" }]} vLines={marks} markers={samples}
          series={[{ x: a.time.t, y: a.time.y, color: CONTINUOUS, dash: DASH }, { x: d.time.t, y: d.time.y, color: DIGITAL, width: 2.25 }]} cursor={cursor(a.time.y, d.time.y)} />
      </div>
      <div className="mt-2 h-44">
        <Plot label="Commande, en continu et en numérique" xLabel="Temps (s)" yLabel="Commande u(t)" x={x} y={u} onHover={hover} vLines={marks}
          series={[{ x: a.time.t, y: a.time.u!, color: CONTINUOUS, dash: DASH }, { ...steps, color: DIGITAL, width: 2 }]} cursor={cursor(a.time.u!, d.time.u!)} />
      </div>
    </>
  );
}
