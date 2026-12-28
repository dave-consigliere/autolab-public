"use client";

import { clsx } from "clsx";
import { memo, PointerEvent as Press, useEffect, useRef, useState } from "react";
import { LineKey, Row } from "@/features/charts/components/charts";
import Plot from "@/features/charts/components/Plot";
import { extent, nearestIndex } from "@/features/charts/lib/scale";
import { Icon } from "@/shared/components/Icon";
import { FOCUS, TOOL } from "@/shared/components/ui";
import { formatNumber } from "@/shared/lib/engine";
import { pointOfNoReturn, Rig } from "../model/rigs";
import { BUMP, Command, command, effort, Machine, run, start } from "../model/simulation";
import { Materials, SCENES, VIEW } from "./scenes";

/** Durée visible sur les courbes, en secondes d'écran. */
const WINDOW = 8;
const RATES = [[0.25, "¼×"], [1, "1×"], [3, "3×"]] as const;
const fmt = (v: number) => formatNumber(v, 3);

/** Un reste de calcul mille fois plus petit que l'usage se lit zéro. */
const still = (v: number, usual: number) => (Math.abs(v) < 1e-3 * usual ? 0 : v);

interface Trace { t: number[]; y: number[]; r: number[]; u: number[] }
const EMPTY: Trace = { t: [], y: [], r: [], u: [] };

/** La maquette en mouvement et ses courbes. Seul ce composant se redessine à chaque image. */
export function Stage({ rig, order }: { rig: Rig; order: Omit<Command, "grab"> }) {
  const [machine, setMachine] = useState<Machine>(() => start(rig, order.values, order.setpoint));
  const [trace, setTrace] = useState<Trace>(EMPTY);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState<number>(1);
  const [grab, setGrab] = useState<{ value: number; at: [number, number] } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const scene = SCENES[rig.id];

  // Une préférence pour moins d'animations laisse la maquette arrêtée au départ.
  useEffect(() => {
    const timer = setTimeout(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches && setPlaying(false), 0);
    return () => clearTimeout(timer);
  }, []);

  const live = useRef({ machine, command: { ...order, grab: null } as Command, rate, trace: EMPTY });
  useEffect(() => {
    live.current.command = { ...order, grab: grab?.value ?? null };
    live.current.rate = rate;
  });
  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let count = 0;
    let request = requestAnimationFrame(function draw(now) {
      const s = live.current;
      // Une page restée en arrière-plan reprend où elle en était.
      const span = Math.min(0.05, last === null ? 0 : (now - last) / 1000) * s.rate * rig.speed;
      last = now;
      if (span > 0) {
        s.machine = run(rig, s.machine, s.command, span);
        const from = s.machine.t - WINDOW * rig.speed * s.rate;
        let keep = 0;
        while (keep < s.trace.t.length && s.trace.t[keep] < from) keep++;
        const add = (list: number[], v: number) => [...list.slice(Math.max(0, keep - 1)), v];
        s.trace = {
          t: add(s.trace.t, s.machine.t), y: add(s.trace.y, rig.y(s.machine.x) * rig.output.factor),
          r: add(s.trace.r, s.command.setpoint * rig.output.factor), u: add(s.trace.u, command(rig, s.machine, s.command).u),
        };
        setMachine(s.machine);
        // Les courbes se contentent d'une image sur trois.
        if (count++ % 3 === 0) setTrace(s.trace);
      }
      request = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(request);
  }, [playing, rig]);

  const act = (next: Machine, trace = live.current.trace) => {
    live.current.machine = next;
    live.current.trace = trace;
    setMachine(next);
    setTrace(trace);
    setPlaying(true);
  };
  const push = (sign: number) => act({ ...live.current.machine, push: { until: live.current.machine.t + 0.3 * rig.speed, force: sign * 0.35 * rig.hand(order.values).max } });

  const locate = (e: Press): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const hold = (e: Press) => {
    const at = locate(e);
    setGrab({ at, value: scene.aim(order.values, rig.y(live.current.machine.x), ...at) });
  };

  const c: Command = { ...order, grab: grab?.value ?? null };
  const y = rig.y(machine.x);
  const { u, wanted } = command(rig, machine, c);
  const [lo, hi] = rig.limits(order.values);
  const d = effort(rig, machine, c);
  const grip = scene.grip(order.values, y);
  const level = u > 0 ? u / (hi || 1) : u / -(lo || -1);
  const limit = rig.id === "pendule" ? pointOfNoReturn(order.values) : null;
  const fallen = rig.id === "pendule" && Math.abs(y) > 1.5;
  const full = Math.abs(wanted) > 1e-9 && (wanted >= hi || wanted <= lo);
  const message = fallen
    ? limit === null ? "Il est tombé. Recommencez avec plus de Kp ou de Kd." : `Il est tombé. Au-delà de ${fmt((limit * 180) / Math.PI)}°, le couple ne suffit plus.`
    : full ? { pendule: "Couple au maximum", moteur: "Tension au maximum", cuve: wanted <= lo ? "Pompe arrêtée" : "Pompe à fond", suspension: "Vérin à fond" }[rig.id] : null;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <section aria-label="Maquette" className="panel min-w-0 overflow-hidden">
        <div className="flex min-h-15 items-center gap-6 border-b border-line px-4 py-2">
          <dl className="flex shrink-0 gap-6 text-xs text-ink-2">
            {[{ ...rig.output, value: still(y, rig.typical(order.values)) * rig.output.factor }, { ...rig.input, value: still(u, Math.max(hi, -lo)) }].map(({ name, unit, value }) => (
              <div key={name} className="min-w-20"><dt>{name}</dt><dd className="text-lg leading-tight font-semibold whitespace-nowrap text-ink tabular-nums">{fmt(value)}{unit !== "°" && "\u00a0"}{unit}</dd></div>
            ))}
          </dl>
          <p role="status" className={clsx("ml-auto text-right text-sm font-medium max-sm:text-xs", fallen ? "text-bad" : "text-warn")}>{message}</p>
        </div>
        <div className="rig-stage relative overflow-hidden">
          <svg ref={svg} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={`${rig.name} : ${rig.output.name.toLowerCase()} ${fmt(y * rig.output.factor)} ${rig.output.unit}`}
            className={clsx("block max-h-[52vh] w-full touch-none overflow-visible select-none", grab ? "cursor-grabbing" : "cursor-grab")}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setPlaying(true);
              hold(e);
            }}
            onPointerMove={(e) => grab && hold(e)} onPointerUp={() => setGrab(null)} onPointerCancel={() => setGrab(null)}>
            <Materials />
            <scene.Draw v={order.values} y={y} r={order.setpoint} u={u} level={level} d={d} t={rig.id === "cuve" ? machine.t / rig.speed * 8 : machine.t} bump={machine.bump === null ? null : machine.t - machine.bump} />
            {grab && (
              <g pointerEvents="none"><line x1={grip[0]} y1={grip[1]} x2={grab.at[0]} y2={grab.at[1]} stroke="var(--ink)" strokeWidth={2.5} strokeDasharray="1 6" strokeLinecap="round" /><circle cx={grab.at[0]} cy={grab.at[1]} r={13} fill="var(--ink)" opacity={0.16} /><circle cx={grab.at[0]} cy={grab.at[1]} r={5} fill="var(--ink)" /></g>
            )}
          </svg>
        </div>
        <div className="flex flex-wrap items-center gap-1 border-t border-line p-2">
          <button type="button" className={TOOL} aria-label={playing ? "Mettre en pause" : "Reprendre"} title={playing ? "Pause" : "Reprendre"} onClick={() => setPlaying(!playing)}><Icon name={playing ? "pause" : "play"} /></button>
          <button type="button" className={TOOL} onClick={() => act(start(rig, order.values, order.setpoint), EMPTY)}><Icon name="reset" />Recommencer</button>
          <div role="group" aria-label="Vitesse du temps" className="segmented">
            {RATES.map(([k, name]) => <button key={k} type="button" aria-pressed={rate === k} onClick={() => setRate(k)} className={clsx("px-2.5 py-1 tabular-nums", FOCUS)}>{name}</button>)}
          </div>
          {rig.speed > 1 && <span className="px-2 text-xs text-ink-2">1 s à l’écran = {rig.speed * rate} s</span>}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {rig.id === "suspension" && <button type="button" className={TOOL} disabled={machine.bump !== null} onClick={() => act({ ...live.current.machine, bump: live.current.machine.t + BUMP.notice })}>Passer une bosse</button>}
            {(rig.id === "cuve" ? ["Retirer de l’eau", "Verser de l’eau"] : rig.id === "suspension" ? ["Appuyer", "Soulever"] : ["Pousser à gauche", "Pousser à droite"]).map((name, i) => (
              <button key={name} type="button" className={TOOL} onClick={() => push(i ? 1 : -1)}>{name}</button>
            ))}
          </div>
        </div>
      </section>
      <Curves rig={rig} order={order} trace={trace} span={WINDOW * rig.speed * rate} hover={hover} onHover={setHover} />
    </div>
  );
}

/** Courbes qui défilent. Survoler lit une valeur. Elles ne se redessinent que lorsque la trace change. */
const Curves = memo(function Curves({ rig, order, trace, span, hover, onHover }: { rig: Rig; order: Omit<Command, "grab">; trace: Trace; span: number; hover: number | null; onHover: (t: number | null) => void }) {
  const end = trace.t[trace.t.length - 1] ?? 0;
  const x: [number, number] = [Math.max(0, end - span), Math.max(span, end)];
  const { factor, name, unit } = rig.output;
  const usual = rig.typical(order.values) * factor;
  const goal = order.setpoint * factor;
  const yDomain = extent(trace.y, 0.08, [goal, goal + usual, goal - (rig.id === "cuve" ? goal : usual)]);
  const limits = rig.limits(order.values);
  const uDomain = extent([], 0, [...limits].map((v) => v * 1.08));
  const i = hover === null || !trace.t.length ? null : nearestIndex(trace.t, hover);
  const cursor = (lines: { name: string; v: number[]; color: string }[]) => i === null ? null : {
    x: trace.t[i], points: lines.map((l) => ({ x: trace.t[i], y: l.v[i], color: l.color })),
    rows: <><Row name="t">{fmt(trace.t[i])} s</Row>{lines.map((l) => <Row key={l.name} name={l.name} color={l.color}>{fmt(l.v[i])}</Row>)}</>,
  };
  const move = (p: { x: number } | null) => onHover(p && p.x);
  return (
    <section aria-label="Courbes" className="panel min-w-0 p-3">
      <div className="mb-1 flex gap-5 px-1 text-xs text-ink-2"><LineKey color="var(--s1)" width={2.25}>Mesure</LineKey><LineKey color="var(--s2)" width={2} dash="3 5">Consigne</LineKey></div>
      <div className="h-48">
        <Plot label={`${name} au cours du temps`} xLabel="Temps (s)" yLabel={`${name} (${unit})`} x={x} y={yDomain} onHover={move}
          series={[{ x: trace.t, y: trace.r, color: "var(--s2)", dash: "3 5" }, { x: trace.t, y: trace.y, color: "var(--s1)", width: 2.25 }]}
          cursor={cursor([{ name: "mesure", v: trace.y, color: "var(--s1)" }, { name: "consigne", v: trace.r, color: "var(--s2)" }])} />
      </div>
      <div className="mt-2 h-36">
        <Plot label={`${rig.input.name} au cours du temps`} xLabel="Temps (s)" yLabel={`${rig.input.name} (${rig.input.unit})`} x={x} y={uDomain} onHover={move} hLines={limits.map((v) => ({ y: v }))}
          series={[{ x: trace.t, y: trace.u, color: "var(--s1)" }]} cursor={cursor([{ name: rig.input.name.toLowerCase(), v: trace.u, color: "var(--s1)" }])} />
      </div>
    </section>
  );
});
