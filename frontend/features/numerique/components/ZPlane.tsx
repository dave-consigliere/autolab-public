"use client";

import { useMemo, useState } from "react";
import { Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { Complex, formatNumber } from "@/shared/lib/engine";

const TURN = Array.from({ length: 181 }, (_, i) => (2 * Math.PI * i) / 180);
const CIRCLE = { x: TURN.map(Math.cos), y: TURN.map(Math.sin) };
const fmt = (v: number) => formatNumber(v, 3);

/** Pôles de la boucle fermée et cercle unité. */
export function ZPlane({ poles }: { poles: Complex[] }) {
  const [near, setNear] = useState<Complex | null>(null);
  const size = useMemo(() => 1.18 * Math.min(3, Math.max(1, ...poles.map((p) => Math.hypot(p.re, p.im)))), [poles]);
  const outside = (p: Complex) => Math.hypot(p.re, p.im) >= 1 - 1e-6;
  return (
    <Plot label="Pôles de la boucle fermée dans le plan z" equal xLabel="Partie réelle" yLabel="Partie imaginaire" x={[-size, size]} y={[-size, size]}
      background={[{ ...CIRCLE, color: "var(--ink-2)", width: 1.5 }]} hLines={[{ y: 0 }]} vLines={[{ x: 0 }]} series={[]}
      markers={poles.map((p) => ({ x: p.re, y: p.im, shape: "cross" as const, color: outside(p) ? "var(--bad)" : "var(--s1)" }))}
      onHover={(at) => {
        const reach = size / 8;
        const found = at && poles.map((p) => ({ p, d: Math.hypot(p.re - at.x, p.im - at.y) })).sort((a, b) => a.d - b.d)[0];
        setNear(found && found.d < reach ? found.p : null);
      }}
      cursor={near && {
        points: [{ x: near.re, y: near.im, color: outside(near) ? "var(--bad)" : "var(--s1)" }],
        rows: <><Row name="pôle">{fmt(near.re)}{Math.abs(near.im) > 1e-9 && ` ${near.im < 0 ? "−" : "+"} ${fmt(Math.abs(near.im))}j`}</Row><Row name="module">{fmt(Math.hypot(near.re, near.im))}</Row></>,
      }} />
  );
}
