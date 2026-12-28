"use client";

import { useRef, useState } from "react";
import { Row } from "@/features/charts/components/charts";
import Plot, { PlotProps } from "@/features/charts/components/Plot";
import { Domain } from "@/features/charts/lib/scale";
import { Complex, formatNumber } from "@/shared/lib/engine";
import { dragged, expand, PoleItem, poleText } from "../model/poles";

type Hover = Parameters<NonNullable<PlotProps["onHover"]>>[0];

function frame(poles: Complex[]): { x: Domain; y: Domain } {
  const left = Math.max(1e-6, ...poles.map((p) => -p.re), 0.3 * Math.max(...poles.map((p) => Math.hypot(p.re, p.im))));
  const right = Math.max(0.35 * left, 1.25 * Math.max(...poles.map((p) => p.re)));
  const top = Math.max(0.6 * left, 1.3 * Math.max(...poles.map((p) => Math.abs(p.im))));
  return { x: [-1.3 * left, right], y: [-top, top] };
}

/** Plan des pôles. `items` : ceux qui se déplacent à la souris ou au doigt ; sinon la carte se lit seulement. */
export function PoleMap({ open, closed, items, onChange }: { open: Complex[]; closed: Complex[]; items: PoleItem[] | null; onChange: (items: PoleItem[]) => void }) {
  const at = useRef<Hover>(null);
  // Pendant un déplacement, l'échelle ne bouge pas sous le doigt.
  const [drag, setDrag] = useState<{ index: number; frame: ReturnType<typeof frame> } | null>(null);
  const [near, setNear] = useState<Complex | null>(null);
  const view = drag?.frame ?? frame([...open, ...closed]);
  const span = view.x[1] - view.x[0];
  const points = items ? expand(items) : closed;

  const closest = (p: NonNullable<Hover>): number | null => {
    if (!items) return null;
    const [px, py] = p.toPixels(p.x, p.y);
    const found = items.map((item, i) => {
      const [a, b] = p.toPixels(item.re, p.y < 0 ? -item.im : item.im);
      return { i, d: Math.hypot(a - px, b - py) };
    }).sort((a, b) => a.d - b.d)[0];
    return found && found.d < 28 ? found.i : null;
  };
  const hover = (p: Hover) => {
    at.current = p;
    if (!p) return setNear(null);
    if (drag && items) {
      const moved = dragged(items[drag.index], p, span);
      setNear({ re: moved.re, im: p.y < 0 ? -moved.im : moved.im });
      const old = items[drag.index];
      if (moved.re !== old.re || moved.im !== old.im) onChange(items.map((item, i) => (i === drag.index ? moved : item)));
      return;
    }
    const [px, py] = p.toPixels(p.x, p.y);
    const found = [...points, ...open].map((q) => ({ q, d: Math.hypot(p.toPixels(q.re, q.im)[0] - px, p.toPixels(q.re, q.im)[1] - py) })).sort((a, b) => a.d - b.d)[0];
    setNear(found && found.d < 28 ? found.q : null);
  };
  return (
    <div className={items ? (drag ? "h-full cursor-grabbing" : near ? "h-full cursor-grab" : "h-full") : "h-full"}
      onPointerDown={(e) => {
        const index = at.current && closest(at.current);
        if (index === null) return;
        (e.target as Element).setPointerCapture(e.pointerId);
        setDrag({ index, frame: view });
      }}
      onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      <Plot label="Pôles avant et après le retour d’état" equal draggable={Boolean(items)} xLabel="Partie réelle (1/s)" yLabel="Partie imaginaire (rad/s)" x={view.x} y={view.y}
        shade={{ x0: 0, x1: 1e9, color: "var(--bad)" }} hLines={[{ y: 0 }]} vLines={[{ x: 0 }]} series={[]} onHover={hover}
        markers={[
          ...open.map((p) => ({ x: p.re, y: p.im, shape: "cross" as const, color: "var(--ink-2)" })),
          ...closed.filter((p) => !items || !points.some((q) => Math.hypot(p.re - q.re, p.im - q.im) < 1e-2 * span)).map((p) => ({ x: p.re, y: p.im, shape: "square" as const, color: "var(--ink-2)" })),
          ...points.map((p) => ({ x: p.re, y: p.im, shape: items ? ("handle" as const) : ("dot" as const), color: p.re >= 0 ? "var(--bad)" : "var(--s1)" })),
        ]}
        cursor={near && { points: [{ x: near.re, y: near.im, color: near.re >= 0 ? "var(--bad)" : "var(--s1)" }], rows: <>
          <Row name="pôle">{poleText(near)}</Row>
          {Math.hypot(near.re, near.im) > 0 && near.im !== 0 && <Row name="amortissement">{formatNumber(-near.re / Math.hypot(near.re, near.im), 2)}</Row>}
          {near.re < 0 && <Row name="réponse à 5 %">≈ {formatNumber(3 / -near.re, 2)} s</Row>}
        </> }} />
    </div>
  );
}
