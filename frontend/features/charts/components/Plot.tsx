"use client";

import { ReactNode, useCallback, useId, useRef, useState } from "react";
import { formatNumber } from "@/shared/lib/engine";
import { Fade } from "@/shared/components/Fade";
import { decades, Domain, niceTicks, ticksEvery } from "@/features/charts/lib/scale";

export interface Series {
  x: number[];
  y: number[];
  color: string;
  dash?: string;
  width?: number;
  opacity?: number;
  /** Remplit légèrement la surface entre la courbe et zéro. */
  fill?: boolean;
}

export interface Marker {
  x: number;
  y: number;
  shape: "dot" | "cross" | "ring" | "square" | "handle" | "halo";
  color: string;
  label?: string;
}

export interface PlotProps {
  label: string;
  xLabel: string;
  yLabel: string;
  x: Domain;
  y: Domain;
  logX?: boolean;
  /** Même échelle sur les deux axes. */
  equal?: boolean;
  yStep?: number;
  xStep?: number;
  series: Series[];
  /** Abaques et repères, dessinés sous les courbes. */
  background?: (Series & { label?: string; labelAt?: [number, number] })[];
  hLines?: { y: number; label?: string }[];
  vLines?: { x: number; label?: string }[];
  shade?: { x0: number; x1: number; color: string };
  markers?: Marker[];
  /** Position du curseur partagé, en données. */
  cursor?: { x?: number; points: { x: number; y: number; color: string }[]; rows: ReactNode } | null;
  onHover?: (p: { x: number; y: number; toPixels: (x: number, y: number) => [number, number] } | null) => void;
  onPick?: () => void;
  /** On y déplace un point : le doigt ne fait plus défiler la page. */
  draggable?: boolean;
}

const M = { left: 52, right: 14, top: 10, bottom: 38 };

export default function Plot(p: PlotProps) {
  const clip = useId();
  const [size, setSize] = useState({ w: 0, h: 0 });
  // Le curseur est partagé, mais seul le graphique survolé affiche les valeurs.
  const [active, setActive] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    box.current = node;
    if (!node) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const iw = Math.max(1, size.w - M.left - M.right);
  const ih = Math.max(1, size.h - M.top - M.bottom);
  let [x0, x1] = p.x;
  let [y0, y1] = p.y;
  if (p.equal) {
    const unit = Math.max((x1 - x0) / iw, (y1 - y0) / ih);
    const cxm = (x0 + x1) / 2;
    const cym = (y0 + y1) / 2;
    [x0, x1] = [cxm - (unit * iw) / 2, cxm + (unit * iw) / 2];
    [y0, y1] = [cym - (unit * ih) / 2, cym + (unit * ih) / 2];
  }
  const { logX } = p;
  const lx0 = logX ? Math.log10(x0) : x0;
  const lx1 = logX ? Math.log10(x1) : x1;
  const sx = (v: number) => M.left + (((logX ? Math.log10(v) : v) - lx0) / (lx1 - lx0)) * iw;
  const sy = (v: number) => M.top + ((y1 - v) / (y1 - y0)) * ih;

  const path = (s: { x: number[]; y: number[] }) => {
    let d = "";
    let px = NaN;
    let py = NaN;
    let pen = false;
    for (let i = 0; i < s.x.length; i++) {
      const a = sx(s.x[i]);
      const b = sy(s.y[i]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        pen = false;
        continue;
      }
      if (pen && i < s.x.length - 1 && Math.abs(a - px) + Math.abs(b - py) < 0.6) continue;
      const clampY = Math.min(1e5, Math.max(-1e5, b));
      const clampX = Math.min(1e5, Math.max(-1e5, a));
      d += `${pen ? "L" : "M"}${clampX.toFixed(1)} ${clampY.toFixed(1)}`;
      [px, py, pen] = [a, b, true];
    }
    return d;
  };

  const xt = logX
    ? decades([x0, x1])
    : p.xStep ? ticksEvery([x0, x1], p.xStep * Math.max(1, Math.ceil((x1 - x0) / p.xStep / (iw / 45)))) : niceTicks([x0, x1], iw / 70);
  const yt = p.yStep
    ? ticksEvery([y0, y1], p.yStep * Math.max(1, Math.ceil((y1 - y0) / p.yStep / (ih / 24))))
    : niceTicks([y0, y1], ih / 38);
  const minor = logX ? xt.concat(x0 < xt[0] ? [xt[0] / 10] : []).flatMap((d) => [2, 3, 4, 5, 6, 7, 8, 9].map((m) => m * d)).filter((v) => v > x0 && v < x1) : [];

  // Une seule courbe est remplie à la fois : un seul dégradé suffit.
  const filled = p.series.find((s) => s.fill);
  const paths = size.w ? p.series.map(path) : [];
  const move = (e: React.PointerEvent) => {
    if (!p.onHover || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const a = Math.min(size.w - M.right, Math.max(M.left, e.clientX - r.left));
    const b = Math.min(size.h - M.bottom, Math.max(M.top, e.clientY - r.top));
    const lx = lx0 + ((a - M.left) / iw) * (lx1 - lx0);
    setActive(true);
    p.onHover({ x: logX ? Math.pow(10, lx) : lx, y: y1 - ((b - M.top) / ih) * (y1 - y0), toPixels: (x, y) => [sx(x), sy(y)] });
  };

  /** Première place libre le long du repère : à droite ou à gauche, au-dessus ou au-dessous. */
  const place = (y: number, text: string) => {
    const wide = text.length * 5.6 + 8;
    const spots = [[1, -5], [0, -5], [1, 13], [0, 13]].map(([right, dy]) => ({ right, y: sy(y) + dy }));
    const free = spots.find((s) => {
      const [from, to] = s.right ? [M.left + iw - wide, M.left + iw] : [M.left, M.left + wide];
      if (s.y - 9 < M.top || s.y + 3 > M.top + ih) return false;
      return p.series.every((c) => c.x.every((v, i) => {
        const a = sx(v);
        return a < from || a > to || Math.abs(sy(c.y[i]) - (s.y - 3.5)) > (p.markers?.length ? 10 : 7);
      }));
    }) ?? spots[0];
    return { x: free.right ? M.left + iw - 4 : M.left + 4, y: free.y, textAnchor: free.right ? "end" as const : "start" as const };
  };
  const inside = (a: number, b: number) => a >= M.left - 1 && a <= M.left + iw + 1 && b >= M.top - 1 && b <= M.top + ih + 1;
  const anchor = p.cursor?.points[0];
  const tipX = p.cursor ? sx(p.cursor.x ?? anchor?.x ?? x0) : 0;
  const tipLeft = tipX > M.left + iw / 2;

  return (
    <div ref={attach} className="relative h-full w-full select-none">
      {size.w > 0 && (
        <svg
          xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={p.label}
          className={`absolute inset-0 h-full w-full ${p.onPick ? "cursor-pointer" : ""}`} style={{ touchAction: p.draggable ? "none" : "pan-y" }}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => {
            setActive(false);
            p.onHover?.(null);
          }} onClick={p.onPick}
          fontSize={11}
        >
          {filled && <Fade id={`${clip}-f`} color={filled.color} strength={0.2} />}
          <defs><clipPath id={clip}><rect x={M.left} y={M.top} width={iw} height={ih} /></clipPath></defs>
          {p.shade && (
            <rect clipPath={`url(#${clip})`} x={sx(Math.max(p.shade.x0, x0))} y={M.top} height={ih}
              width={Math.max(0, sx(Math.min(p.shade.x1, x1)) - sx(Math.max(p.shade.x0, x0)))} fill={p.shade.color} opacity={0.07} />
          )}
          <g stroke="var(--grid)" strokeWidth={1}>
            {minor.map((v) => <line key={v} x1={sx(v)} x2={sx(v)} y1={M.top} y2={M.top + ih} opacity={0.45} />)}
            {xt.map((v) => <line key={v} x1={sx(v)} x2={sx(v)} y1={M.top} y2={M.top + ih} />)}
            {yt.map((v) => <line key={v} x1={M.left} x2={M.left + iw} y1={sy(v)} y2={sy(v)} />)}
          </g>
          <g fill="var(--ink-2)">
            {xt.map((v) => <text key={v} x={sx(v)} y={M.top + ih + 15} textAnchor="middle">{formatNumber(v)}</text>)}
            {yt.map((v) => <text key={v} x={M.left - 6} y={sy(v) + 4} textAnchor="end">{formatNumber(v)}</text>)}
            <text x={M.left + iw / 2} y={size.h - 5} textAnchor="middle">{p.xLabel}</text>
            <text transform={`translate(11 ${M.top + ih / 2}) rotate(-90)`} textAnchor="middle">{p.yLabel}</text>
          </g>
          <g clipPath={`url(#${clip})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
            {p.background?.map((s, i) => (
              <g key={i}>
                <path d={path(s)} stroke={s.color} strokeWidth={s.width ?? 1} strokeDasharray={s.dash} opacity={s.opacity} />
                {s.label && s.labelAt && (
                  <text x={sx(s.labelAt[0])} y={sy(s.labelAt[1]) - 3} textAnchor="middle" fill="var(--ink-2)" fontSize={10}>{s.label}</text>
                )}
              </g>
            ))}
            {p.hLines?.map((l, i) => (
              <g key={i}>
                <line x1={M.left} x2={M.left + iw} y1={sy(l.y)} y2={sy(l.y)} stroke="var(--ink-2)" strokeDasharray="2 4" />
              </g>
            ))}
            {p.vLines?.map((l, i) => (
              <g key={i}>
                <line x1={sx(l.x)} x2={sx(l.x)} y1={M.top} y2={M.top + ih} stroke="var(--ink-2)" strokeDasharray="2 4" />
                {l.label && <text x={sx(l.x) + 4} y={M.top + 11} fill="var(--ink-2)" fontSize={10}>{l.label}</text>}
              </g>
            ))}
            {paths.map((d, i) => {
              const s = p.series[i];
              if (!s.fill || !d || s.x.length === 0) return null;
              const zero = Math.min(1e5, Math.max(-1e5, sy(0)));
              return <path key={`f${i}`} d={`${d}L${sx(s.x[s.x.length - 1]).toFixed(1)} ${zero.toFixed(1)}L${sx(s.x[0]).toFixed(1)} ${zero.toFixed(1)}Z`} fill={`url(#${clip}-f)`} />;
            })}
            {paths.map((d, i) => {
              const s = p.series[i];
              return <path key={i} d={d} stroke={s.color} strokeWidth={s.width ?? 2.25} strokeDasharray={s.dash} opacity={s.opacity} />;
            })}
          </g>
          {p.hLines?.map((l, i) => l.label && <text key={i} {...place(l.y, l.label)} fill="var(--ink-2)" stroke="var(--surface)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" fontSize={10.5}>{l.label}</text>)}
          {p.markers?.map((m, i) => {
            const a = sx(m.x);
            const b = sy(m.y);
            if (!inside(a, b)) return null;
            const near = a > M.left + iw - 60;
            return (
              <g key={i} stroke={m.color} strokeWidth={2} fill="none">
                {m.shape === "cross" && <path d={`M${a - 5} ${b - 5}l10 10m0 -10l-10 10`} />}
                {m.shape === "ring" && <circle cx={a} cy={b} r={5} />}
                {m.shape === "dot" && <circle cx={a} cy={b} r={4.5} fill={m.color} stroke="var(--surface)" />}
                {m.shape === "handle" && <><circle cx={a} cy={b} r={11} fill={m.color} stroke="none" opacity={0.18} /><circle cx={a} cy={b} r={6} fill={m.color} stroke="var(--surface)" /></>}
                {m.shape === "halo" && <circle cx={a} cy={b} r={12} fill={m.color} stroke="none" opacity={0.2} />}
                {m.shape === "square" && <rect x={a - 4.5} y={b - 4.5} width={9} height={9} fill={m.color} stroke="var(--surface)" />}
                {m.label && <text x={a + (near ? -8 : 8)} y={b - 7} textAnchor={near ? "end" : "start"} stroke="none" fill="var(--ink)" fontSize={11}>{m.label}</text>}
              </g>
            );
          })}
          {p.cursor && (
            <g data-cursor="">
              {p.cursor.x !== undefined && <line x1={sx(p.cursor.x)} x2={sx(p.cursor.x)} y1={M.top} y2={M.top + ih} stroke="var(--ink-2)" strokeWidth={1} />}
              {p.cursor.points.map((c, i) => {
                const [a, b] = [sx(c.x), sy(c.y)];
                return inside(a, b) && <circle key={i} cx={a} cy={b} r={5} fill={c.color} stroke="var(--surface)" strokeWidth={2} />;
              })}
            </g>
          )}
        </svg>
      )}
      {active && p.cursor?.rows && size.w > 0 && (
        <div
          className="pointer-events-none absolute z-10 rounded-xl border border-line bg-surface px-3 py-2 text-xs leading-5 text-ink shadow-float tabular-nums whitespace-nowrap"
          style={tipLeft ? { right: Math.max(4, size.w - tipX + 10), top: M.top + 4 } : { left: Math.max(M.left, tipX + 10), top: M.top + 4 }}
        >
          {p.cursor.rows}
        </div>
      )}
    </div>
  );
}
