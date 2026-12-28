import { parametersOf, parseExpr, Expr, Pair, Window } from "@/shared/lib/engine";
import { CUSTOM, NonlinearSystem, Parameter, SYSTEMS } from "./systems";

/** Tout ce que l'étudiant règle sur la page. */
export interface Setup {
  /** Exemple choisi, ou `libre` quand les équations se modifient. */
  id: string;
  /** Seconds membres de ẋ1 et ẋ2, tels qu'ils s'écrivent. */
  equations: [string, string];
  values: Record<string, number>;
  u: number;
  /** Points de départ ; le dernier est celui que l'on suit. */
  starts: Pair[];
  view: Window;
  duration: number;
  /** Équilibre étudié, repéré par sa position. */
  chosen: Pair | null;
  compare: boolean;
}

export const MAX_STARTS = 6;

export const systemOf = (s: Pick<Setup, "id">): NonlinearSystem | null => SYSTEMS.find((x) => x.id === s.id) ?? null;

export function fresh(x: NonlinearSystem): Setup {
  return {
    id: x.id, equations: x.equations, values: Object.fromEntries(x.parameters.map((p) => [p.name, p.value])), u: x.input?.value ?? 0,
    starts: [x.start], view: x.view, duration: x.duration, chosen: null, compare: false,
  };
}

export interface Reading {
  /** Équations lues, ou l'erreur de chacune. */
  f: [Expr, Expr] | null;
  errors: [string | null, string | null];
  parameters: Parameter[];
  input: Omit<Parameter, "name"> | null;
  states: NonlinearSystem["states"];
  output: 1 | 2;
}

/** Lit les équations. Un paramètre inconnu reçoit un curseur, et la commande n'apparaît que si elle sert. */
export function read(s: Pick<Setup, "id" | "equations">): Reading {
  const known = systemOf(s);
  const parsed = s.equations.map((e) => parseExpr(e));
  const errors = parsed.map((r) => (r.ok ? null : r.error)) as Reading["errors"];
  const f = parsed.every((r) => r.ok) ? (parsed.map((r) => r.expr) as [Expr, Expr]) : null;
  if (known) return { f, errors, parameters: known.parameters, input: known.input ?? null, states: known.states, output: known.output };
  const readable = parsed.flatMap((r) => (r.ok ? [r.expr] : []));
  return {
    f, errors,
    parameters: parametersOf(...readable).map((name) => ({ name, label: name, value: 1, min: 0, max: 5, step: 0.1 })),
    input: readable.some(usesInput) ? { label: "Commande u", value: 0, min: -5, max: 5, step: 0.1 } : null,
    states: [{ name: "", unit: "" }, { name: "", unit: "" }], output: 1,
  };
}

const usesInput = (e: Expr): boolean => (e.k === "sym" ? e.name === "u" : e.k !== "num" && (usesInput(e.a) || ("b" in e && usesInput(e.b))));

/** Valeur de chaque paramètre : celle choisie, sinon celle proposée. */
export const valuesOf = (values: Setup["values"], r: Reading): Record<string, number> => Object.fromEntries(r.parameters.map((p) => [p.name, values[p.name] ?? p.value]));

/** Agrandit ou resserre le cadre autour de son centre. `fromZero` : un cadre qui commence à zéro y reste, car un niveau de cuve n'est pas négatif. */
export function zoom(view: Window, factor: number, fromZero: boolean): Window {
  const around = ([a, b]: Pair): Pair => {
    const [m, r] = [(a + b) / 2, ((b - a) / 2) * factor];
    return fromZero && a === 0 ? [0, 2 * r] : [m - r, m + r];
  };
  const size = view.x[1] - view.x[0];
  if (size * factor < 1e-3 || size * factor > 1e4) return view;
  return { x: around(view.x), y: around(view.y) };
}

/** Ajoute un départ, ou remplace le plus ancien quand il y en a trop. */
export const launch = (starts: Pair[], at: Pair): Pair[] => [...starts.slice(-(MAX_STARTS - 1)), at];

// ---------------------------------------------------------------- Lien

const PREFIX = "#systeme?";
const short = (v: number) => String(Number(v.toPrecision(6)));
const pair = (p: Pair) => p.map(short).join(",");

export function phaseLink(s: Setup): string {
  const q = new URLSearchParams();
  const known = systemOf(s);
  const base = known && fresh(known);
  if (known) q.set("exemple", s.id);
  else {
    q.set("f", s.equations[0]);
    q.set("g", s.equations[1]);
  }
  const values = Object.entries(s.values).filter(([name, v]) => base?.values[name] !== v);
  if (values.length) q.set("p", values.map(([name, v]) => `${name}:${short(v)}`).join(";"));
  if (s.u !== (base?.u ?? 0)) q.set("u", short(s.u));
  if (JSON.stringify(s.starts) !== JSON.stringify(base?.starts)) q.set("departs", s.starts.map(pair).join(";"));
  if (JSON.stringify(s.view) !== JSON.stringify(base?.view)) q.set("cadre", `${pair(s.view.x)};${pair(s.view.y)}`);
  if (s.duration !== base?.duration) q.set("duree", short(s.duration));
  if (s.compare) q.set("lineaire", "1");
  return `/non-lineaire${PREFIX}${q}`;
}

/** Relit un lien. Rend null s'il ne désigne pas de système ; une option illisible est ignorée. */
export function readPhaseLink(hash: string): Setup | null {
  if (!hash.startsWith(PREFIX)) return null;
  const q = new URLSearchParams(hash.slice(PREFIX.length));
  const known = SYSTEMS.find((x) => x.id === q.get("exemple"));
  const [f, g] = [q.get("f"), q.get("g")];
  if (!known && (f === null || g === null)) return null;
  const s: Setup = known ? fresh(known) : { ...fresh(SYSTEMS[0]), id: CUSTOM, equations: [f!.slice(0, 200), g!.slice(0, 200)], values: {} };
  const number = (text: string | null) => (text === null || text.trim() === "" || !Number.isFinite(Number(text)) ? null : Number(text));
  const pairs = (key: string) => (q.get(key) ?? "").split(";").map((t) => t.split(",").map(number)).filter((v): v is Pair => v.length === 2 && v.every((x) => x !== null));
  const given = (q.get("p") ?? "").split(";").map((t) => t.split(":")).flatMap(([name, v]) => (name && number(v ?? null) !== null ? [[name, Number(v)] as const] : []));
  s.values = { ...s.values, ...Object.fromEntries(given.filter(([name]) => !known || Object.hasOwn(s.values, name))) };
  s.u = number(q.get("u")) ?? s.u;
  const starts = pairs("departs");
  if (starts.length) s.starts = starts.slice(-MAX_STARTS);
  const [x, y] = pairs("cadre");
  if (x && y && x[1] > x[0] && y[1] > y[0]) s.view = { x, y };
  const duration = number(q.get("duree"));
  if (duration !== null && duration > 0 && duration <= MAX_DURATION) s.duration = duration;
  s.compare = q.get("lineaire") === "1";
  return s;
}

export const MAX_DURATION = 200;
