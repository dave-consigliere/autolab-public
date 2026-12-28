import { labOf, setup as stateSetup, stateLink } from "@/features/etat/model/system";
import type { Step } from "@/shared/components/Steps";
import {
  derive, Equilibrium, equilibria, Expr, fate, Fate, formatNumber, formulaOf, orbit, Orbit, Pair, planar, PlanarSystem, separatrices, transferOf, Window,
} from "@/shared/lib/engine";
import { Reading, Setup, valuesOf } from "./setup";

export interface Portrait {
  system: PlanarSystem;
  points: Equilibrium[];
  continuum: boolean;
  borders: Orbit[];
}

/** Ce qui ne dépend pas des départs : équilibres et frontières. */
export function portrait(s: Pick<Setup, "values" | "u" | "view" | "duration">, r: Reading): Portrait | null {
  if (!r.f) return null;
  const system = planar(r.f, valuesOf(s.values, r), r.input ? s.u : 0);
  const { points, continuum } = equilibria(system, s.view);
  return { system, points, continuum, borders: separatrices(system, points, s.view, s.duration) };
}

type Course = Pick<Setup, "starts" | "duration" | "view">;

export const runs = ({ starts, duration, view }: Course, p: Portrait): Orbit[] => starts.map((x) => orbit(p.system.field, x, duration, view));

/** La dernière trajectoire, vue par le modèle linéarisé autour d'un équilibre. */
export function linearRun({ starts, duration, view }: Course, { at, a: [[a, b], [c, d]] }: Equilibrium): Orbit {
  return orbit(([x, y]) => [a * (x - at[0]) + b * (y - at[1]), c * (x - at[0]) + d * (y - at[1])], starts[starts.length - 1], duration, view);
}

/** L'équilibre le plus proche d'un endroit : celui choisi, qui a pu bouger avec un réglage, ou la fin de la trajectoire. */
export function chosenOf(target: Pair | null, view: Window, points: Equilibrium[]): Equilibrium | null {
  if (!points.length) return null;
  if (!target) return points.find((p) => p.stable) ?? points[0];
  const gap = (p: Equilibrium) => Math.hypot((p.at[0] - target[0]) / (view.x[1] - view.x[0]), (p.at[1] - target[1]) / (view.y[1] - view.y[0]));
  return points.reduce((best, p) => (gap(p) < gap(best) ? p : best));
}

const n = (v: number) => formatNumber(v, 3);
export const place = ([x, y]: Pair): string => `(${n(x)} ; ${n(y)})`;

export function nature(e: Equilibrium): { name: string; text: string; tone: "good" | "bad" | "warn" } {
  switch (e.kind) {
    case "saddle": return { name: "Col", tone: "bad", text: "Instable : on s'en approche dans une direction, on s'en éloigne dans l'autre." };
    case "center": return { name: "Centre", tone: "warn", text: "Pôles imaginaires purs. Le modèle linéarisé tourne sans fin, mais il ne suffit pas à conclure pour le vrai système." };
    case "degenerate": return { name: "Cas limite", tone: "warn", text: "Un pôle est nul. Le modèle linéarisé ne suffit pas à conclure : regardez les trajectoires." };
    case "focus": return e.stable
      ? { name: "Foyer stable", tone: "good", text: "Pôles complexes à partie réelle négative : on y arrive en tournant." }
      : { name: "Foyer instable", tone: "bad", text: "Pôles complexes à partie réelle positive : on s'en éloigne en tournant." };
    case "node": return e.stable
      ? { name: "Nœud stable", tone: "good", text: "Pôles réels négatifs : on y arrive sans tourner." }
      : { name: "Nœud instable", tone: "bad", text: "Pôles réels positifs : on s'en éloigne sans tourner." };
  }
}

const inside = ([x, y]: Pair, view: Window) => x >= view.x[0] && x <= view.x[1] && y >= view.y[0] && y <= view.y[1];

/** Une phrase sur ce que devient la dernière trajectoire. */
export function outcome(f: Fate, view: Window): { title: string; text: string; tone: "good" | "bad" | "warn" } {
  switch (f.kind) {
    case "rests": return { title: "Reste sur place", tone: f.at.stable ? "good" : "warn", text: f.at.stable ? "Le départ est un équilibre." : "Le départ est un équilibre, mais la moindre poussée l'en éloigne." };
    case "settles": return { title: "Se pose", tone: "good", text: `La trajectoire rejoint l'équilibre ${place(f.at.at)}${inside(f.at.at, view) ? "" : ", hors du cadre"}.` };
    case "cycle": return f.limit
      ? { title: "Cycle limite", tone: "warn", text: `Les départs voisins rejoignent la même oscillation : période ${n(f.period)} s, x1 entre ${n(f.low[0])} et ${n(f.high[0])}.` }
      : { title: "Orbite fermée", tone: "warn", text: `L'oscillation revient à son départ toutes les ${n(f.period)} s, avec x1 entre ${n(f.low[0])} et ${n(f.high[0])}. Un autre départ donne une autre orbite.` };
    case "escapes": return f.undefined
      ? { title: "S'arrête", tone: "bad", text: `Après ${n(f.t)} s, les équations n'ont plus de valeur, comme la racine d'un nombre négatif.` }
      : { title: "Diverge", tone: "bad", text: "La trajectoire s'éloigne sans limite." };
    case "unsettled": return { title: "Pas encore fixée", tone: "warn", text: "Même bien plus tard, la trajectoire n'a rejoint ni équilibre ni oscillation régulière." };
  }
}

export const follow = (s: Course, p: Portrait): Fate | null => (s.starts.length ? fate(p.system, s.starts[s.starts.length - 1], p.points, s.view, s.duration) : null);

/** Fonction de transfert de u vers la sortie autour de l'équilibre, et les liens pour la régler. */
export function linearModel(e: Equilibrium, r: Reading): { g: ReturnType<typeof transferOf>; lab: string; state: string } | null {
  if (e.b.every((v) => v === 0)) return null;
  const clean = (v: number) => Number(v.toPrecision(6));
  const model = { a: e.a.map((row) => row.map(clean)), b: e.b.map(clean), c: r.output === 1 ? [1, 0] : [0, 1], d: 0 };
  const g = transferOf(model);
  if (g.num.every((v) => v === 0)) return null;
  const rounded = { num: g.num.map(clean), den: g.den.map(clean) };
  return { g: rounded, lab: labOf(rounded), state: stateLink(stateSetup(model, r.states.map((x) => x.name))) };
}

const matrix = (rows: string[][]) => `⟦${rows.map((row) => row.join("&")).join(";")}⟧`;

/** Le calcul du modèle linéarisé, avec les valeurs saisies. */
export function linearSteps(f: [Expr, Expr], e: Equilibrium, r: Reading): Step[] {
  const jacobian = (names: string[]) => matrix(f.map((x) => names.map((name) => formulaOf(derive(x, name)))));
  const numbers = (rows: number[][]) => matrix(rows.map((row) => row.map(n)));
  const slopes = jacobian(["x1", "x2"]);
  const values = numbers(e.a);
  const effect = jacobian(["u"]);
  const effectValues = numbers(e.b.map((v) => [v]));
  return [
    { text: "À l'équilibre, rien ne bouge : les deux dérivées sont nulles.", math: [`x_{1} = ${n(e.at[0])},   x_{2} = ${n(e.at[1])}`] },
    { text: "Tout près, chaque équation se remplace par ses pentes :", math: [`A = ${slopes}`] },
    ...(slopes === values ? [] : [{ text: "Avec les valeurs de l'équilibre :", math: [`A = ${values}`] }]),
    ...(r.input ? [{ text: "Et l'effet de la commande :", math: [`B = ${effect}${effect === effectValues ? "" : ` = ${effectValues}`}`] }] : []),
    { text: "Les pôles sont les valeurs propres de A. Ils donnent la nature de l'équilibre :", math: [poles(e)] },
  ];
}

export function poles({ poles: [p, q] }: Equilibrium): string {
  if (p.im !== 0) return `s = ${p.re === 0 ? "" : `${n(p.re)} `}± ${n(Math.abs(p.im))} j`;
  return `s_{1} = ${n(p.re)},   s_{2} = ${n(q.re)}`;
}
