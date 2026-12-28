"use client";

import { ReactNode, useMemo, useState } from "react";
import { Analysis, Complex, formatNumber } from "@/shared/lib/engine";
import { Domain, extent, nearestIndex } from "@/features/charts/lib/scale";
import Plot, { Marker, Series } from "./Plot";

/** Un essai affiché : le réglage courant ou un essai figé. */
export interface Run {
  id: number;
  label: string;
  color: string;
  dash?: string;
  a: Analysis;
}

interface ChartProps {
  runs: Run[]; // l'essai courant est le premier
}

const DEG = 180 / Math.PI;
const fmt = (v: number) => formatNumber(v, 4);

const line = (r: Run, x: number[], y: number[]): Series => ({
  x, y, color: r.color, dash: r.dash, width: r.dash ? 1.75 : 2.25,
});
/** Le courant est dessiné en dernier, au-dessus des essais figés. */
const layered = <T,>(items: T[]): T[] => [...items].reverse();

export function Row({ color, name, children }: { color?: string; name: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {color && <span className="h-0.5 w-3 shrink-0 rounded" style={{ background: color }} />}
      <span className="text-ink-2">{name}</span>
      <span className="ml-auto pl-3 font-medium">{children}</span>
    </div>
  );
}

/** Entrée de légende. */
export function LineKey({ color, width, dash, children }: { color: string; width: number; dash?: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="20" height="6" aria-hidden><line x1="0" x2="20" y1="3" y2="3" stroke={color} strokeWidth={width} strokeDasharray={dash} /></svg>{children}
    </span>
  );
}

// ---------------------------------------------------------------- Temporel

export function TimeChart({ runs, signal, cursor, onCursor }: ChartProps & {
  signal: "y" | "u";
  cursor: number | null;
  onCursor: (t: number | null) => void;
}) {
  const main = runs[0].a;
  const shown = runs.filter((r) => signal === "y" || r.a.time.u);
  const duration = main.scenario.duration;
  const values = (r: Run) => (signal === "y" ? r.a.time.y : r.a.time.u!);
  const yDomain = useMemo(() => {
    const all = shown.flatMap((r) => {
      const v = signal === "y" ? r.a.time.y : r.a.time.u!;
      return v.filter((_, i) => r.a.time.t[i] <= duration);
    });
    return extent(all, 0.08, [0, signal === "y" ? 1 : 0]);
  }, [shown, signal, duration]);

  const f = main.metrics.finalValue;
  const showFinal = signal === "y" && f !== null && Number.isFinite(f);
  const dist = main.scenario.disturbance;
  const at = (r: Run, t: number) => {
    const { t: ts } = r.a.time;
    return t > ts[ts.length - 1] ? null : values(r)[nearestIndex(ts, t)];
  };
  const picked = cursor === null ? [] : shown.map((r) => ({ r, v: at(r, cursor) })).filter((q) => q.v !== null);

  return (
    <Plot
      label={signal === "y" ? "Réponse temporelle de la sortie" : "Commande appliquée au procédé"}
      xLabel="Temps (s)" yLabel={signal === "y" ? "Sortie y(t)" : "Commande u(t)"}
      x={[0, duration]} y={yDomain}
      series={layered(shown.map((r) => ({ ...line(r, r.a.time.t, values(r)), fill: shown.length === 1 })))}
      hLines={[
        ...(signal === "y" && main.scenario.pid ? [{ y: 1, label: "consigne" }] : []),
        ...(showFinal && !(main.scenario.pid && Math.abs(f - 1) < 0.02) ? [{ y: f, label: "valeur finale" }] : []),
      ]}
      vLines={dist && dist.amplitude !== 0 ? [{ x: dist.time, label: "perturbation" }] : []}
      onHover={(p) => onCursor(p ? p.x : null)}
      cursor={cursor === null || picked.length === 0 ? null : {
        x: cursor,
        points: picked.map(({ r, v }) => ({ x: cursor, y: v!, color: r.color })),
        rows: (
          <>
            <Row name="t">{fmt(cursor)} s</Row>
            {picked.map(({ r, v }) => <Row key={r.id} color={r.color} name={r.label}>{fmt(v!)}</Row>)}
          </>
        ),
      }}
    />
  );
}

// ---------------------------------------------------------------- Fréquentiel

interface FreqProps extends ChartProps {
  w: number | null;
  onW: (w: number | null) => void;
}

const sample = (r: Run, w: number) => {
  const f = r.a.frequency;
  if (f.w.length === 0 || w < f.w[0] * 0.999 || w > f.w[f.w.length - 1] * 1.001) return null;
  const i = nearestIndex(f.w, w);
  return { w: f.w[i], db: f.db[i], phase: f.phase[i], re: f.re[i], im: f.im[i] };
};

function FreqRows({ runs, w }: { runs: Run[]; w: number }) {
  return (
    <>
      <Row name="ω">{fmt(w)} rad/s</Row>
      {runs.map((r) => {
        const s = sample(r, w);
        return s && <Row key={r.id} color={r.color} name={runs.length > 1 ? r.label : "L(jω)"}>{fmt(s.db)} dB, {fmt(s.phase)}°</Row>;
      })}
    </>
  );
}

export function BodeChart({ runs, w, onW, part }: FreqProps & { part: "gain" | "phase" }) {
  const main = runs[0].a;
  const { gain, phase } = main.margins;
  const x: Domain = [main.frequency.w[0], main.frequency.w[main.frequency.w.length - 1]];
  const key = part === "gain" ? "db" : "phase";
  const y = useMemo(() => {
    const f = main.frequency;
    // Avec un retard, la phase décroît sans fin : on garde la zone utile.
    const floor = part === "phase" && main.scenario.plant.delay > 0 ? -720 : -Infinity;
    return extent(f[key].filter((v) => v >= floor), 0.08, part === "gain" ? [0] : [-180]);
  }, [main, key, part]);
  const points = w === null ? [] : runs.map((r) => ({ r, s: sample(r, w) })).filter((q) => q.s);
  const cut = part === "gain" ? gain : phase;
  const base = part === "gain" ? 0 : -180;
  const markers: Marker[] = [];
  const lines: { x: number; label?: string }[] = [];
  if (cut && cut.w > 0) {
    const v = part === "gain" ? -cut.value : cut.value - 180;
    // La phase affichée peut être décalée de tours complets.
    const curve = part === "gain" ? v : sample(runs[0], cut.w)?.phase ?? v;
    markers.push({ x: cut.w, y: curve, shape: "ring", color: "var(--ink)", label: part === "gain" ? `MG ${fmt(cut.value)} dB` : `Mφ ${fmt(cut.value)}°` });
    lines.push({ x: cut.w });
  }
  return (
    <Plot
      label={part === "gain" ? "Diagramme de Bode, gain" : "Diagramme de Bode, phase"}
      xLabel="Pulsation (rad/s)" yLabel={part === "gain" ? "Gain (dB)" : "Phase (°)"}
      x={x} y={y} logX yStep={part === "gain" ? 20 : 45}
      series={layered(runs.map((r) => line(r, r.a.frequency.w, r.a.frequency[key])))}
      hLines={[{ y: base }]} vLines={lines} markers={markers}
      onHover={(p) => onW(p ? p.x : null)}
      cursor={w === null || points.length === 0 ? null : {
        x: w, points: points.map(({ r, s }) => ({ x: s!.w, y: s![key], color: r.color })),
        rows: <FreqRows runs={runs} w={w} />,
      }}
    />
  );
}

/** Point de la courbe courante le plus proche du pointeur, en pixels. */
function closest(
  p: { x: number; y: number; toPixels: (x: number, y: number) => [number, number] },
  xs: number[], ys: number[],
): { i: number; d: number } {
  const [a, b] = p.toPixels(p.x, p.y);
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const [u, v] = p.toPixels(xs[i], ys[i]);
    const d = (u - a) ** 2 + (v - b) ** 2;
    if (d < bd) [best, bd] = [i, d];
  }
  return { i: best, d: Math.sqrt(bd) };
}

export function NyquistChart({ runs, w, onW, zoom }: FreqProps & { zoom: boolean }) {
  const main = runs[0].a;
  const f = main.frequency;
  const [x, y] = useMemo((): [Domain, Domain] => {
    if (zoom) return [[-2.6, 0.8], [-1.6, 1.6]];
    const size = f.re.map((v, i) => Math.hypot(v, f.im[i]));
    // Près d'un intégrateur ou d'une résonance non amortie, la courbe part à l'infini.
    const top = size.reduce((a, b) => Math.max(a, b), 0);
    const cap = top > 30 ? 5 : top;
    const keep = f.re.map((_, i) => i).filter((i) => size[i] <= cap);
    const im = keep.map((i) => Math.abs(f.im[i])).reduce((a, b) => Math.max(a, b), 0.5);
    return [extent(keep.map((i) => f.re[i]), 0.08, [-1.3, 0.3]), [-im * 1.08, im * 1.08]];
  }, [f, zoom]);
  const circle = useMemo(() => {
    const t = Array.from({ length: 121 }, (_, i) => (i * Math.PI) / 60);
    return { x: t.map(Math.cos), y: t.map(Math.sin) };
  }, []);
  const points = w === null ? [] : runs.map((r) => ({ r, s: sample(r, w) })).filter((q) => q.s);
  return (
    <Plot
      label="Diagramme de Nyquist" equal xLabel="Partie réelle" yLabel="Partie imaginaire" x={x} y={y}
      background={[
        { ...circle, color: "var(--ink-2)", dash: "2 4" },
        ...runs.map((r) => ({ x: r.a.frequency.re, y: r.a.frequency.im.map((v) => -v), color: r.color, dash: "3 4", width: 1.25, opacity: 0.6 })),
      ]}
      series={layered(runs.map((r) => line(r, r.a.frequency.re, r.a.frequency.im)))}
      markers={[{ x: -1, y: 0, shape: "cross", color: "var(--bad)", label: "−1" }]}
      onHover={(p) => {
        if (!p) return onW(null);
        const { i } = closest(p, f.re, f.im);
        onW(f.w[i] ?? null);
      }}
      cursor={points.length === 0 ? null : {
        points: points.map(({ r, s }) => ({ x: s!.re, y: s!.im, color: r.color })), rows: <FreqRows runs={runs} w={w!} />,
      }}
    />
  );
}

const nearest = (xs: number[], v: number) => xs.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(xs[b] - v) ? i : b), 0);

/** Contours d'égal gain en boucle fermée |L/(1+L)|, en dB. */
const CONTOURS = [6, 2.3, 1, -3, -6, -12].map((level) => {
  const m = Math.pow(10, level / 20);
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i <= 360; i++) {
    const t = ((i + 0.5) * Math.PI) / 180;
    // L = T/(1 − T), avec T = m·e^(jt)
    const [tr, ti] = [m * Math.cos(t), m * Math.sin(t)];
    const d = (1 - tr) ** 2 + ti ** 2;
    const re = (tr * (1 - tr) - ti * ti) / d;
    const im = ti / d;
    let deg = Math.atan2(im, re) * DEG;
    if (deg > 0) deg -= 360;
    if (x.length && Math.abs(deg - x[x.length - 1]) > 180) {
      x.push(NaN);
      y.push(NaN);
    }
    x.push(deg);
    y.push(20 * Math.log10(Math.hypot(re, im)));
  }
  // Ovales étiquetés au sommet, courbes ouvertes à −45° où elles sont bien séparées.
  const side = nearest(x, -45);
  const labelAt: [number, number] = level > 0 ? [-180, 20 * Math.log10(m / (m - 1))] : [x[side], y[side]];
  return { x, y, labelAt, label: `${formatNumber(level)} dB` };
});

export function BlackChart({ runs, w, onW }: FreqProps) {
  const main = runs[0].a;
  const f = main.frequency;
  const [x, y] = useMemo((): [Domain, Domain] => {
    const keep = f.phase.map((_, i) => i).filter((i) => f.phase[i] >= -540 && f.db[i] >= -60 && f.db[i] <= 80);
    return [extent(keep.map((i) => f.phase[i]), 0.04, [-270, 0]), extent(keep.map((i) => f.db[i]), 0.06, [-20, 20])];
  }, [f]);
  const contours = useMemo(() => {
    const out = [];
    for (let k = Math.floor(x[0] / 360); k <= Math.ceil(x[1] / 360); k++) {
      for (const c of CONTOURS) {
        out.push({
          ...c, x: c.x.map((v) => v + (k + 1) * 360), labelAt: [c.labelAt[0] + (k + 1) * 360, c.labelAt[1]] as [number, number],
          color: "var(--ink-2)", width: 1, opacity: 0.45,
        });
      }
    }
    return out;
  }, [x]);
  const points = w === null ? [] : runs.map((r) => ({ r, s: sample(r, w) })).filter((q) => q.s);
  return (
    <Plot
      label="Lieu de Black avec abaque" xLabel="Phase (°)" yLabel="Gain (dB)" x={x} y={y} yStep={20} xStep={45}
      background={contours}
      series={layered(runs.map((r) => line(r, r.a.frequency.phase, r.a.frequency.db)))}
      markers={[-540, -180, 180].map((v) => ({ x: v, y: 0, shape: "cross" as const, color: "var(--bad)" }))}
      onHover={(p) => {
        if (!p) return onW(null);
        const { i } = closest(p, f.phase, f.db);
        onW(f.w[i] ?? null);
      }}
      cursor={points.length === 0 ? null : {
        points: points.map(({ r, s }) => ({ x: s!.phase, y: s!.db, color: r.color })), rows: <FreqRows runs={runs} w={w!} />,
      }}
    />
  );
}

// ---------------------------------------------------------------- Lieu d'Evans

export function LocusChart({ runs, zoom, onPick }: ChartProps & { zoom: boolean; onPick?: (k: number) => void }) {
  const run = runs[0];
  const { locus, scenario } = run.a;
  const [hover, setHover] = useState<{ b: number; i: number } | null>(null);
  // Les pôles en k = 1 correspondent au réglage courant.
  const current = useMemo((): Complex[] => {
    if (locus.k.length === 0) return [];
    const i = nearestIndex(locus.k, 1);
    const [a, b] = locus.k[i] <= 1 ? [i, Math.min(i + 1, locus.k.length - 1)] : [i - 1, i];
    const f = locus.k[b] === locus.k[a] ? 0 : (1 - locus.k[a]) / (locus.k[b] - locus.k[a]);
    return locus.branches.map((z) => ({ re: z[a].re + f * (z[b].re - z[a].re), im: z[a].im + f * (z[b].im - z[a].im) }));
  }, [locus]);

  const [x, y] = useMemo((): [Domain, Domain] => {
    const all = [...locus.openPoles, ...locus.openZeros, ...current];
    const sizes = current.map((z) => Math.hypot(z.re, z.im)).filter((v) => v > 1e-6).sort((a, b) => a - b);
    const near = zoom && sizes.length ? 2.5 * sizes[Math.floor((sizes.length - 1) / 2)] : Infinity;
    const kept = all.filter((z) => Math.hypot(z.re, z.im) <= near);
    const im = Math.max(...kept.map((z) => Math.abs(z.im)), 0);
    const re = extent(kept.map((z) => z.re), 0.25, [0]);
    const half = Math.max(im * 1.4, (re[1] - re[0]) * 0.35);
    return [[re[0], Math.max(re[1], (re[1] - re[0]) * 0.2)], [-half, half]];
  }, [locus, current, zoom]);

  const far = 10 * Math.max(Math.abs(x[0]), Math.abs(x[1]), y[1]);
  const c = Math.sqrt(1 - 0.7 * 0.7) / 0.7;
  const z = hover ? locus.branches[hover.b]?.[hover.i] : undefined;
  const k = hover ? locus.k[hover.i] : 0;
  const wn = z ? Math.hypot(z.re, z.im) : 0;
  return (
    <Plot
      label="Lieu d’Evans : pôles de la boucle fermée quand le gain varie" equal
      xLabel="Partie réelle (rad/s)" yLabel="Partie imaginaire (rad/s)" x={x} y={y}
      shade={{ x0: 0, x1: far, color: "var(--bad)" }} vLines={[{ x: 0 }]}
      background={[{ x: [-far, 0, -far], y: [far * c, 0, -far * c], color: "var(--ink-2)", dash: "2 4", label: "ζ = 0,7", labelAt: labelOnRay(x, y, c) }]}
      series={locus.branches.map((b) => ({ x: b.map((q) => q.re), y: b.map((q) => q.im), color: run.color, width: 2 }))}
      markers={[
        ...locus.openPoles.map((p) => ({ x: p.re, y: p.im, shape: "cross" as const, color: "var(--ink)" })),
        ...locus.openZeros.map((p) => ({ x: p.re, y: p.im, shape: "ring" as const, color: "var(--ink)" })),
        ...current.map((p) => ({ x: p.re, y: p.im, shape: "square" as const, color: run.color })),
      ]}
      onHover={(p) => {
        if (!p) return setHover(null);
        let best = { b: -1, i: 0, d: 40 };
        locus.branches.forEach((br, b) => {
          const q = closest(p, br.map((v) => v.re), br.map((v) => v.im));
          if (q.d < best.d) best = { b, ...q };
        });
        setHover(best.b < 0 ? null : { b: best.b, i: best.i });
      }}
      onPick={onPick && (() => z && k > 0 && onPick(k))}
      cursor={!z ? null : {
        points: [{ x: z.re, y: z.im, color: run.color }],
        rows: (
          <>
            <Row name="gain × k">{fmt(k)}</Row>
            <Row name="pôle">{fmt(z.re)}{Math.abs(z.im) > 1e-9 && ` ${z.im < 0 ? "−" : "+"} ${fmt(Math.abs(z.im))}j`}</Row>
            {wn > 1e-9 && <Row name="ζ">{fmt(-z.re / wn)}</Row>}
            {onPick && k > 0 && <div className="text-ink-2">Cliquez pour appliquer{scenario.plant.delay > 0 ? " (approché)" : ""}</div>}
          </>
        ),
      }}
    />
  );
}

function labelOnRay(x: Domain, y: Domain, c: number): [number, number] {
  const r = Math.min(-x[0] * 0.8, (y[1] * 0.8) / c);
  return [-r, r * c];
}
