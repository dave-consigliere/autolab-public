"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Row } from "@/features/charts/components/charts";
import Plot, { Marker, PlotProps } from "@/features/charts/components/Plot";
import { arrows, Equilibrium, formatNumber, Orbit, Pair, Window } from "@/shared/lib/engine";
import { nature, Portrait } from "../model/study";

type Hover = Parameters<NonNullable<PlotProps["onHover"]>>[0];

const fmt = (v: number) => formatNumber(v, 3);
export const MAIN = "var(--s1)";
export const LINEAR = "var(--s2)";
export const DASH = "6 4";

const SHAPES: Record<ReturnType<typeof nature>["tone"], Pick<Marker, "shape" | "color">> = {
  good: { shape: "dot", color: "var(--good)" }, bad: { shape: "ring", color: "var(--bad)" }, warn: { shape: "square", color: "var(--warn)" },
};
export const look = (e: Equilibrium): Pick<Marker, "shape" | "color"> => (e.kind === "saddle" ? { shape: "cross", color: "var(--bad)" } : SHAPES[nature(e).tone]);

/** Plan de phase : un appui lance une trajectoire, un départ se déplace, un équilibre se choisit. */
export function PhasePlane({ portrait: { system, points, borders }, orbits, linear, starts, view, chosen, marked, axes, onStarts, onChoose }: {
  portrait: Portrait;
  orbits: Orbit[];
  linear: Orbit | null;
  starts: Pair[];
  view: Window;
  chosen: Equilibrium | null;
  /** Position au même instant que le curseur des courbes. */
  marked: Pair | null;
  axes: Pair | [string, string];
  /** `moved` : rang du départ déplacé, ou null pour un nouveau. */
  onStarts: (at: Pair, moved: number | null) => void;
  onChoose: (e: Equilibrium) => void;
}) {
  const at = useRef<Hover>(null);
  const [hold, setHold] = useState(false);
  const [near, setNear] = useState<Equilibrium | "start" | null>(null);
  const [size, setSize] = useState({ w: 700, h: 460 });
  const frame = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const watch = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width / 20) * 20, h: Math.round(e.contentRect.height / 20) * 20 }));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const flow = useMemo(() => arrows(system.field, view, Math.max(0.5, size.w - 66) / Math.max(1, size.h - 48), Math.min(26, Math.max(10, Math.round(size.w / 34)))), [system, view, size]);

  const closest = (p: NonNullable<Hover>): { start: number } | { point: Equilibrium } | null => {
    const [px, py] = p.toPixels(p.x, p.y);
    const gap = ([x, y]: Pair) => Math.hypot(p.toPixels(x, y)[0] - px, p.toPixels(x, y)[1] - py);
    const start = starts.map((x, i) => ({ i, d: gap(x) })).sort((a, b) => a.d - b.d)[0];
    if (start && start.d < 24) return { start: start.i };
    const point = points.map((e) => ({ e, d: gap(e.at) })).sort((a, b) => a.d - b.d)[0];
    return point && point.d < 16 ? { point: point.e } : null;
  };
  const hover = (p: Hover) => {
    at.current = p;
    if (!p) return setNear(null);
    if (hold) return onStarts([p.x, p.y], starts.length - 1);
    const c = closest(p);
    setNear(c && ("point" in c ? c.point : "start"));
  };
  const last = starts.length - 1;
  const point = typeof near === "object" ? near : null;
  return (
    <div ref={frame} className={`h-full ${hold ? "cursor-grabbing" : near === "start" ? "cursor-grab" : near ? "cursor-pointer" : "cursor-crosshair"}`}
      onPointerDown={(e) => {
        const p = at.current;
        if (!p || !(e.target instanceof SVGElement)) return;
        const c = closest(p);
        if (c && "point" in c) return onChoose(c.point);
        e.target.setPointerCapture(e.pointerId);
        setHold(true);
        onStarts([p.x, p.y], c ? c.start : null);
      }}
      onPointerUp={() => setHold(false)} onPointerCancel={() => setHold(false)}>
      <Plot label="Plan de phase" draggable xLabel={String(axes[0])} yLabel={String(axes[1])} x={view.x} y={view.y} hLines={[{ y: 0 }]} vLines={[{ x: 0 }]}
        background={[
          { ...flow, color: "var(--ink-2)", opacity: 0.35, width: 1.25 },
          ...borders.map((b) => ({ x: b.x, y: b.y, color: "var(--bad)", dash: "2 5", width: 1.75, opacity: 0.75 })),
        ]}
        series={[
          ...orbits.map((o, i) => ({ x: o.x, y: o.y, color: MAIN, width: i === last ? 2.5 : 1.75, opacity: i === last ? 1 : 0.4 })),
          ...(linear ? [{ x: linear.x, y: linear.y, color: LINEAR, dash: DASH }] : []),
        ]}
        onHover={hover}
        markers={[
          ...(chosen ? [{ x: chosen.at[0], y: chosen.at[1], shape: "halo" as const, color: look(chosen).color }] : []),
          ...points.map((e) => ({ x: e.at[0], y: e.at[1], ...look(e) })),
          ...starts.map((x, i) => ({ x: x[0], y: x[1], shape: i === last ? ("handle" as const) : ("dot" as const), color: MAIN })),
        ]}
        cursor={point ? { points: [], x: undefined, rows: <><Row name={nature(point).name}>{""}</Row><Row name="x1">{fmt(point.at[0])}</Row><Row name="x2">{fmt(point.at[1])}</Row></> } : marked ? { points: [{ x: marked[0], y: marked[1], color: MAIN }], rows: null } : null} />
    </div>
  );
}
