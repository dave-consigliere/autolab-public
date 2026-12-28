import type { ReactNode } from "react";
import { orbit, Pair, parseExpr, planar, Window } from "@/shared/lib/engine";
import { SIGNAL } from "./card";

const GRID = "#23272f";
const FAINT = "#5b6472";
const W = 1200;
const H = 300;

function Frame({ children, grid }: { children: ReactNode; grid?: boolean }) {
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {grid && <path d="M0 60H1200M0 140H1200M0 220H1200" stroke={GRID} strokeWidth={2} />}
      {children}
    </svg>
  );
}

/** Un point d'une réponse : temps et sortie entre 0 et 1. */
export type Point = [number, number];

const TOP = 34;
/** Le tracé occupe le carré central ; la sortie est nulle avant, et reste à sa valeur après. */
const [LEFT, SPAN] = [250, 700];
const place = ([t, y]: Point): string => `${(LEFT + t * SPAN).toFixed(1)} ${(H - 20 - y * (H - 20 - TOP)).toFixed(1)}`;
const line = (points: Point[]) => {
  // Une sortie qui diverge n'a pas de valeur finale à prolonger.
  const settled = Math.abs(points[points.length - 1][1] - points[points.length - 2][1]) < 0.01;
  return `M0 ${H - 20}${points.map((p) => `L${place(p)}`).join("")}${settled ? `H${W}` : ""}`;
};

/** La réponse calculée, aire comprise. */
export function CurveArt({ points }: { points: Point[] }) {
  if (points.length === 0) return <Frame grid>{null}</Frame>;
  return (
    <Frame grid>
      <path d={`${line(points)}V${H}H0Z`} fill={SIGNAL} fillOpacity={0.14} />
      <path d={line(points)} stroke={SIGNAL} strokeWidth={7} />
    </Frame>
  );
}

/** La même réponse vue par une carte : des paliers, et une mesure à chaque instant. */
export function SampledArt({ points }: { points: Point[] }) {
  const kept = points.filter((_, i) => i % 4 === 0);
  const steps = kept.map((p, i) => `${i ? "" : `M0 ${H - 20}`}H${place(p).split(" ")[0]}V${place(p).split(" ")[1]}`).join("") + `H${W}`;
  return (
    <Frame grid>
      <path d={line(points)} stroke={FAINT} strokeWidth={4} strokeDasharray="4 12" />
      <path d={steps} stroke={SIGNAL} strokeWidth={6} />
    </Frame>
  );
}

/** Des mesures bruitées et le modèle qui passe au milieu. */
export function MeasuredArt({ points }: { points: Point[] }) {
  return (
    <Frame grid>
      {points.map(([t, y], i) => {
        const [x, h] = place([t, y + 0.07 * Math.sin(i * 12.9898) * Math.cos(i * 4.1)]).split(" ");
        return <circle key={i} cx={x} cy={h} r={6} fill={FAINT} />;
      })}
      <path d={line(points)} stroke={SIGNAL} strokeWidth={6} />
    </Frame>
  );
}

/** Une boucle : consigne, comparateur, correcteur, procédé, sortie. */
export function DiagramArt() {
  const box = (x: number, color: string, curve: string) => (
    <g>
      <rect x={x} y={62} width={190} height={104} rx={22} fill="#1a1d23" stroke={color} strokeWidth={4} />
      <path d={curve} transform={`translate(${x + 59} 78) scale(3)`} stroke={color} strokeWidth={2} />
    </g>
  );
  return (
    <Frame>
      <path d="M0 130H1200" stroke={FAINT} strokeWidth={4} />
      <g transform="translate(146 46) scale(.74)">
        <path d="M200 114H1010M985 114V244H252V152" stroke={FAINT} strokeWidth={5} />
        <circle cx={252} cy={114} r={38} fill="#1a1d23" stroke="#8d97a8" strokeWidth={4} />
        <path d="M238 114H266M252 100V128" stroke="#dfe3ea" strokeWidth={5} />
        <circle cx={985} cy={114} r={10} fill={SIGNAL} />
        {box(380, "#f0923a", "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4")}
        {box(690, "#35c08d", "M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0")}
      </g>
    </Frame>
  );
}

/** Le plan des pôles. */
export function PolesArt() {
  const cross = (x: number, y: number) => <path d={`M${x - 14} ${y - 14}l28 28M${x + 14} ${y - 14}l-28 28`} stroke={FAINT} strokeWidth={6} />;
  return (
    <Frame>
      <g transform="translate(-40 0)">
        <rect x={860} y={0} width={380} height={H} fill="#ff6b6b" fillOpacity={0.1} />
        <path d="M0 150H1240M860 0V300" stroke="#343a45" strokeWidth={3} />
        <path d="M690 150C640 150 560 120 470 70M690 150C640 150 560 180 470 230" stroke={SIGNAL} strokeWidth={4} strokeDasharray="4 12" />
        {cross(690, 150)}
        {cross(860, 150)}
        {cross(240, 150)}
        {[[470, 70], [470, 230], [330, 150]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={15} fill={SIGNAL} />)}
      </g>
    </Frame>
  );
}

/** Un pendule tenu debout, et sa trace. */
export function RigArt() {
  return (
    <Frame>
      <path d="M0 262H1200" stroke="#343a45" strokeWidth={6} />
      <g transform="translate(-270 0)">
        <path d="M900 262 780 62" stroke={GRID} strokeWidth={10} />
        <circle cx={780} cy={62} r={24} fill={GRID} />
        <path d="M900 262 845 44" stroke="#343a45" strokeWidth={10} />
        <circle cx={845} cy={44} r={24} fill="#343a45" />
        <path d="M900 262 912 34" stroke="#cfd5df" strokeWidth={12} />
        <circle cx={912} cy={34} r={28} fill={SIGNAL} />
        <path d="M860 262a40 40 0 0 1 80 0Z" fill="#8d97a8" />
      </g>
    </Frame>
  );
}

/** Le cycle limite de Van der Pol, rejoint du dedans et du dehors. */
export function PhaseArt() {
  const w: Window = { x: [-6.5, 6.5], y: [-3.4, 3.4] };
  const [f, g] = ["x2", "0,6*(1 - x1^2)*x2 - x1"].map((e) => parseExpr(e));
  if (!f.ok || !g.ok) return <Frame>{null}</Frame>;
  const { field } = planar([f.expr, g.expr], {}, 0);
  const path = (start: Pair) => {
    const { x, y } = orbit(field, start, 26, w);
    return x.map((v, i) => `${i ? "L" : "M"}${(((v - w.x[0]) / 13) * W).toFixed(1)} ${(H - ((y[i] - w.y[0]) / 6.8) * H).toFixed(1)}`).join("");
  };
  return (
    <Frame>
      <path d="M0 150H1200M600 0V300" stroke="#343a45" strokeWidth={3} />
      <path d={path([-6, 2.6])} stroke={FAINT} strokeWidth={4} />
      <path d={path([6, -2.6])} stroke={FAINT} strokeWidth={4} />
      <path d={path([0.1, 0])} stroke={SIGNAL} strokeWidth={5} />
    </Frame>
  );
}
