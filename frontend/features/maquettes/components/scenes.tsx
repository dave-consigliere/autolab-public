import { ReactNode } from "react";
import { outflow, pointOfNoReturn, Values } from "../model/rigs";
import { BUMP, road } from "../model/simulation";

export const VIEW = { w: 640, h: 340 };

export interface SceneProps {
  v: Values;
  /** Sortie et consigne, en unité de calcul. */
  y: number;
  r: number;
  /** Commande appliquée, et sa part de la limite, entre −1 et 1. */
  u: number;
  level: number;
  /** Effort de la main. */
  d: number;
  t: number;
  /** Temps écoulé depuis que la bosse a atteint la roue, négatif avant, ou null. */
  bump: number | null;
}

export interface Scene {
  Draw: (p: SceneProps) => ReactNode;
  /** Valeur de sortie visée quand la main est au point (px, py) du dessin. */
  aim: (v: Values, y: number, px: number, py: number) => number;
  /** Point du dessin où la main tient la maquette. */
  grip: (v: Values, y: number) => [number, number];
}

const TARGET = "var(--s2)";
const FORCE = "var(--accent)";
const deg = (rad: number) => (rad * 180) / Math.PI;
const point = (cx: number, cy: number, r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

/** Arc fléché : le couple exercé, sens et intensité. */
function Torque({ cx, cy, r, level }: { cx: number; cy: number; r: number; level: number }) {
  if (Math.abs(level) < 0.02) return null;
  const end = level * 2.2;
  const [x0, y0] = point(cx, cy, r, 0);
  const [x1, y1] = point(cx, cy, r, end);
  const s = Math.sign(level);
  return (
    <g fill="none" stroke={FORCE} strokeWidth={5} strokeLinecap="round" opacity={0.35 + 0.65 * Math.abs(level)}>
      <path d={`M${x0} ${y0}A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${x1} ${y1}`} />
      <path transform={`translate(${x1} ${y1}) rotate(${deg(end) + (s > 0 ? 0 : 180)})`} d="M-7 -7L1 0L-7 7" />
    </g>
  );
}

/** Filet d'eau continu, dont les reflets suivent le courant. */
function Stream({ x, from, to, width, t, color = "var(--rig-water)" }: { x: number; from: number; to: number; width: number; t: number; color?: string }) {
  if (width <= 0 || (to - from) * Math.sign(to - from) < 1) return null;
  return (
    <g strokeLinecap="round">
      <line x1={x} x2={x} y1={from} y2={to} stroke={color} strokeWidth={width} opacity={0.85} strokeLinecap="butt" />
      <line x1={x - width * 0.18} x2={x - width * 0.18} y1={from} y2={to} stroke="#fff" strokeWidth={Math.max(1, width * 0.16)} opacity={0.6} strokeDasharray="16 22 7 15" strokeDashoffset={-t * 6} />
    </g>
  );
}

/** Le sol et les tuyaux dépassent du cadre : le dessin remplit les écrans larges. */
const FAR = 1000;

const PIVOT: [number, number] = [320, 262];
const rod = ({ l }: Values) => 62 + 96 * Math.sqrt(Math.min(2, l));

const pendulum: Scene = {
  grip: (v, y) => point(...PIVOT, rod(v), y),
  aim: (_, y, px, py) => {
    const a = Math.atan2(px - PIVOT[0], PIVOT[1] - py);
    // Sous la table, la main reste du côté où elle est.
    return Math.abs(a) > Math.PI / 2 ? (Math.PI / 2) * Math.sign(a) : a;
  },
  Draw: ({ v, y, r, level }) => {
    const [cx, cy] = PIVOT;
    const length = rod(v);
    const limit = pointOfNoReturn(v);
    const bob = 11 + 9 * Math.sqrt(Math.min(4, v.m));
    const sector = (s: number, a: number) => {
      const R = length + 30;
      const [x0, y0] = point(cx, cy, R, s * a);
      return `M${cx} ${cy}L${x0} ${y0}A${R} ${R} 0 0 ${s > 0 ? 1 : 0} ${cx + s * R} ${cy}Z`;
    };
    const [tx, ty] = point(cx, cy, length + 30, r);
    return (
      <>
        {limit !== null && [-1, 1].map((s) => <path key={s} d={sector(s, limit)} fill="var(--bad)" opacity={0.09} />)}
        <line x1={cx} y1={cy} x2={tx} y2={ty} stroke={TARGET} strokeWidth={2} strokeDasharray="3 6" strokeLinecap="round" />
        <rect x={70} y={cy + bob * 0.9} width={500} height={10} rx={5} fill="url(#rig-metal)" />
        <path d={`M${cx - 44} ${cy + bob * 0.9}L${cx - 20} ${cy - 4}H${cx + 20}L${cx + 44} ${cy + bob * 0.9}Z`} fill="url(#rig-dark)" />
        <g transform={`rotate(${deg(y)} ${cx} ${cy})`}>
          <rect x={cx - 4.5} y={cy - length} width={9} height={length} rx={4.5} fill="url(#rig-metal)" />
          <circle cx={cx} cy={cy - length} r={bob} fill="url(#rig-ball)" />
        </g>
        <circle cx={cx} cy={cy} r={17} fill="url(#rig-metal)" /><circle cx={cx} cy={cy} r={6} fill="var(--ink-2)" />
        <Torque cx={cx} cy={cy} r={34} level={level} />
      </>
    );
  },
};

const HUB: [number, number] = [320, 170];
const ARM = 108;
const motor: Scene = {
  grip: (_, y) => point(...HUB, ARM, y),
  // L'angle compte les tours : on vise le passage le plus proche.
  aim: (_, y, px, py) => {
    const a = Math.atan2(px - HUB[0], HUB[1] - py);
    return y + Math.atan2(Math.sin(a - y), Math.cos(a - y));
  },
  Draw: ({ v, y, r, level }) => {
    const [cx, cy] = HUB;
    const [tx, ty] = point(cx, cy, ARM + 28, r);
    const disc = 48 + 22 * Math.min(1, Math.sqrt(v.J / 50));
    return (
      <>
        <circle cx={cx} cy={cy} r={ARM + 28} fill="none" stroke="var(--line)" strokeWidth={2} />
        {Array.from({ length: 24 }, (_, i) => {
          const [a, b] = [point(cx, cy, ARM + 28, (i * Math.PI) / 12), point(cx, cy, ARM + (i % 6 ? 21 : 14), (i * Math.PI) / 12)];
          return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink-2)" strokeWidth={i % 6 ? 1.5 : 2.5} opacity={0.5} />;
        })}
        {[[0, "0°"], [90, "90°"], [180, "180°"], [270, "−90°"]].map(([a, text]) => {
          const [x, yy] = point(cx, cy, ARM + 48, (Number(a) * Math.PI) / 180);
          return <text key={text} x={x} y={yy + 4} textAnchor="middle" fill="var(--ink-2)" fontSize={13}>{text}</text>;
        })}
        <line x1={cx} y1={cy} x2={tx} y2={ty} stroke={TARGET} strokeWidth={2} strokeDasharray="3 6" strokeLinecap="round" /><circle cx={tx} cy={ty} r={7} fill={TARGET} stroke="var(--surface)" strokeWidth={2} />
        <g transform={`rotate(${deg(y)} ${cx} ${cy})`}>
          <circle cx={cx} cy={cy} r={disc} fill="url(#rig-metal)" />
          {[45, 135, 225, 315].map((a) => <circle key={a} cx={cx + disc * 0.68 * Math.sin((a * Math.PI) / 180)} cy={cy - disc * 0.68 * Math.cos((a * Math.PI) / 180)} r={5} fill="var(--ink-2)" opacity={0.45} />)}
          <path d={`M${cx - 9} ${cy}L${cx - 5} ${cy - ARM}H${cx + 5}L${cx + 9} ${cy}Z`} fill="url(#rig-dark)" />
          <circle cx={cx} cy={cy - ARM} r={13} fill="url(#rig-ball)" />
        </g>
        <circle cx={cx} cy={cy} r={16} fill="url(#rig-dark)" />
        <Torque cx={cx} cy={cy} r={30} level={level} />
      </>
    );
  },
};

const TANK = { x: 190, y: 50, w: 260, h: 230 };
const depth = (v: Values, y: number) => (TANK.h * y) / (2 * v.H);
const tank: Scene = {
  grip: (v, y) => [TANK.x + TANK.w * 0.72, TANK.y + TANK.h - depth(v, y)],
  aim: (v, _, __, py) => ((TANK.y + TANK.h - py) / TANK.h) * 2 * v.H,
  Draw: ({ v, y, r, u, d, t }) => {
    const { x, y: top, w, h } = TANK;
    const surface = top + h - depth(v, y);
    const goal = top + h - depth(v, r);
    const flow = v.Q + u;
    const out = outflow(v, y);
    const width = (q: number) => (q <= 0.01 * v.Q ? 0 : 3 + 11 * Math.sqrt(Math.min(4, q / v.Q)) / 1.4);
    const wave = Array.from({ length: 27 }, (_, i) => `${i ? "L" : "M"}${x + 4 + i * ((w - 8) / 26)} ${surface + (1 + 2 * Math.min(1, Math.abs(d) / v.Q)) * Math.sin(i * 0.9 + t * 0.12)}`).join("");
    const [hx] = tank.grip(v, y);
    return (
      <>
        <path d={`M${-FAR} ${top - 22}H${x + 56}a10 10 0 0 1 10 10v10`} fill="none" stroke="url(#rig-metal-flat)" strokeWidth={22} strokeLinejoin="round" />
        <circle cx={104} cy={top - 22} r={26} fill="url(#rig-dark)" />
        <g transform={`rotate(${(t * 18 * Math.max(0, flow)) / v.Q} 104 ${top - 22})`} stroke="var(--surface)" strokeWidth={4} strokeLinecap="round"><path d={`M104 ${top - 38}v32M88 ${top - 22}h32`} /></g>
        <Stream x={x + 66} from={top - 4} to={surface} width={width(flow)} t={t} />
        {y > 0.002 * v.H && <path d={`${wave}V${top + h - 3}H${x + 4}Z`} fill="var(--rig-water)" opacity={0.78} />}
        {d > 0.02 * v.Q && <Stream x={hx} from={-FAR} to={surface} width={width(d)} t={t} color={FORCE} />}
        {d < -0.02 * v.Q && <Stream x={hx} from={Math.min(top + h - 6, surface + 26)} to={-FAR} width={width(-d)} t={t} color={FORCE} />}
        <path d={`M${x} ${top - 4}V${top + h}H${x + w}V${top - 4}`} fill="none" stroke="var(--ink-2)" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
        {[0, 0.5, 1, 1.5, 2].map((k) => <g key={k}><line x1={x + w + 8} x2={x + w + 18} y1={top + h - (h * k) / 2} y2={top + h - (h * k) / 2} stroke="var(--ink-2)" strokeWidth={2} opacity={0.6} /><text x={x + w + 24} y={top + h - (h * k) / 2 + 4} fill="var(--ink-2)" fontSize={13}>{String(Number((k * v.H).toPrecision(3))).replace(".", ",")} m</text></g>)}
        <line x1={x + 6} x2={x + w - 6} y1={goal} y2={goal} stroke={TARGET} strokeWidth={2.5} strokeDasharray="3 6" strokeLinecap="round" />
        <path d={`M${x + w - 34} ${top + h}v22`} stroke="url(#rig-metal-flat)" strokeWidth={22} />
        <Stream x={x + w - 34} from={top + h + 21} to={VIEW.h} width={width(out)} t={t} />
      </>
    );
  },
};

const CAR = { x: 320, rest: 128, scale: 270, wheel: 40, ground: 304 };
const suspension: Scene = {
  grip: (_, y) => [CAR.x, CAR.rest - CAR.scale * y],
  aim: (_, __, ___, py) => (CAR.rest - py) / CAR.scale,
  Draw: ({ v, y, r, level, t, bump }) => {
    const { x, rest, scale, wheel, ground } = CAR;
    const z = bump === null ? 0 : road(bump)[0];
    const body = rest - scale * y;
    const axle = ground - wheel - scale * z;
    const pace = 330; // pixels parcourus par seconde
    const hump = bump === null ? "" : Array.from({ length: 81 }, (_, i) => {
      const since = (BUMP.length * i) / 80;
      return `L${x + pace * (since - bump)} ${ground - scale * road(since)[0]}`;
    }).join("");
    const floor = `M${-FAR} ${ground}${hump}H${VIEW.w + FAR}`;
    const [top, bottom] = [body + 30, axle - 6];
    const coils = Array.from({ length: 15 }, (_, i) => `L${x - 62 + (i % 2 ? 15 : -15)} ${top + 12 + ((bottom - top - 24) * (i + 0.5)) / 15}`).join("");
    const middle = (top + bottom) / 2;
    return (
      <>
        <line x1={x - 180} x2={x + 180} y1={rest - scale * r} y2={rest - scale * r} stroke={TARGET} strokeWidth={2} strokeDasharray="3 6" strokeLinecap="round" />
        <path d={`${floor}V${VIEW.h}H${-FAR}Z`} fill="var(--line)" /><path d={floor} fill="none" stroke="var(--ink-2)" strokeWidth={3} strokeLinejoin="round" />
        <line x1={-FAR} x2={VIEW.w + FAR} y1={ground + 20} y2={ground + 20} stroke="var(--surface)" strokeWidth={4} strokeLinecap="round" strokeDasharray="32 48" strokeDashoffset={(t * pace) % 80} />
        <rect x={x - 88} y={axle - 7} width={176} height={14} rx={7} fill="url(#rig-dark)" />
        <path d={`M${x - 62} ${top}v12${coils}L${x - 62} ${bottom - 12}V${bottom}`} fill="none" stroke="var(--ink-2)" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />
        <path d={`M${x + 62} ${bottom}V${middle + 14}M${x + 46} ${middle - 14}V${middle + 20}H${x + 78}V${middle - 14}M${x + 62} ${top}V${middle}M${x + 50} ${middle}h24`} fill="none" stroke="var(--ink-2)" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" opacity={v.c > 0 ? 1 : 0.15} />
        <rect x={x - 11} y={middle} width={22} height={Math.max(4, bottom - middle)} rx={5} fill="url(#rig-dark)" /><rect x={x - 5} y={top} width={10} height={Math.max(4, middle - top + 6)} rx={4} fill="url(#rig-metal)" />
        {Math.abs(level) > 0.02 && <path d={`M${x + 24} ${middle}v${-46 * level}m-7 ${8 * Math.sign(level)}l7 ${-8 * Math.sign(level)}l7 ${8 * Math.sign(level)}`} fill="none" stroke={FORCE} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" opacity={0.35 + 0.65 * Math.abs(level)} />}
        <g transform={`translate(${x} ${axle}) rotate(${(t * pace * 180) / (Math.PI * wheel)})`}>
          <circle r={wheel} fill="url(#rig-dark)" /><circle r={wheel * 0.58} fill="url(#rig-metal)" />
          {[0, 72, 144, 216, 288].map((a) => <line key={a} y2={-wheel * 0.5} transform={`rotate(${a})`} stroke="var(--ink-2)" strokeWidth={5} strokeLinecap="round" />)}
        </g>
        <rect x={x - 130} y={body - 30} width={260} height={62} rx={14} fill="url(#rig-ball)" />
        <rect x={x - 118} y={body - 25} width={236} height={2} rx={1} fill="#fff" opacity={0.35} />
        <text x={x} y={body + 7} textAnchor="middle" fill="#fff" fontSize={16} fontWeight={600}>{String(Number(v.m.toPrecision(3))).replace(".", ",")} kg</text>
      </>
    );
  },
};

export const SCENES: Record<string, Scene> = { pendule: pendulum, moteur: motor, cuve: tank, suspension };

/** Matières communes aux quatre dessins. */
export function Materials() {
  const ramp = (id: string, from: string, to: string, vertical = false) => (
    <linearGradient id={id} x1="0" y1="0" x2={vertical ? "0" : "1"} y2={vertical ? "1" : "0"}><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>
  );
  return (
    <defs>
      {ramp("rig-metal", "var(--rig-light)", "var(--rig-shade)")}
      {ramp("rig-dark", "var(--rig-dark-1)", "var(--rig-dark-2)", true)}
      <linearGradient id="rig-metal-flat" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="640" y2="0"><stop offset="0" stopColor="var(--rig-light)" /><stop offset="1" stopColor="var(--rig-shade)" /></linearGradient>
      <radialGradient id="rig-ball" cx="0.35" cy="0.28" r="0.9"><stop offset="0" stopColor="#a59dff" /><stop offset="0.55" stopColor="#5b50ea" /><stop offset="1" stopColor="#3b32b3" /></radialGradient>
    </defs>
  );
}
