import { labLink } from "@/features/simulation-workspace/model/link";
import { degree, isZero, MAX_STATES, realize, StateModel, TransferFunction } from "@/shared/lib/engine";
import { countPoles, PoleItem } from "./poles";

/** Tout ce que l'étudiant règle sur la page. */
export interface Setup {
  model: StateModel;
  /** Nom de chaque état, vide s'il n'en a pas. */
  names: string[];
  method: "place" | "lqr";
  /** null : les pôles proposés, tant que l'étudiant n'en a pas choisi. */
  poles: PoleItem[] | null;
  /** Poids de chaque état, puis de l'intégrale de l'erreur. */
  q: number[];
  r: number;
  integral: boolean;
  /** Rapidité de l'observateur, ou null si tous les états sont mesurés. */
  speed: number | null;
  setpoint: number;
  x0: number[];
  disturbance: number | null;
}

const fill = (n: number, v: number) => new Array<number>(n).fill(v);

export function setup(model: StateModel, names: string[] = [], more: Partial<Setup> = {}): Setup {
  const n = model.a.length;
  return {
    model, names: Array.from({ length: n }, (_, i) => names[i] ?? ""), method: "place", poles: null, q: fill(n + 1, 1), r: 1,
    integral: false, speed: null, setpoint: 1, x0: fill(n, 0), disturbance: null, ...more,
  };
}

export const EXAMPLES: { title: string; text: string; start: Setup }[] = [
  {
    title: "Moteur à courant continu", text: "Position, vitesse et courant. Déjà un intégrateur.",
    start: setup({ a: [[0, 1, 0], [0, -10, 1], [0, -0.02, -2]], b: [0, 0, 2], c: [1, 0, 0], d: 0 }, ["position", "vitesse", "courant"]),
  },
  {
    title: "Masse et ressort", text: "Deux états, peu amorti : le plus simple pour refaire les calculs.",
    start: setup({ a: [[0, 1], [-4, -0.4]], b: [0, 1], c: [1, 0], d: 0 }, ["position", "vitesse"]),
  },
  {
    title: "Pendule inversé", text: "Instable. Le chariot part de zéro, le pendule est penché au départ.",
    start: setup({ a: [[0, 1, 0, 0], [0, -0.1818, 2.6727, 0], [0, 0, 0, 1], [0, -0.4545, 31.1818, 0]], b: [0, 1.8182, 0, 4.5455], c: [1, 0, 0, 0], d: 0 },
      ["chariot", "vitesse", "angle", "rotation"], { setpoint: 0.2, x0: [0, 0, 0.1, 0] }),
  },
  {
    title: "Deux cuves jumelles", text: "Non commandable : la même vanne remplit deux cuves identiques.",
    start: setup({ a: [[-1, 0], [0, -1]], b: [1, 1], c: [1, 0], d: 0 }, ["cuve 1", "cuve 2"], { x0: [0, 0.5] }),
  },
];

/** Change le nombre d'états en gardant ce qui est déjà saisi. */
export function resize(s: Setup, n: number): Setup {
  const fit = (v: number[]) => Array.from({ length: n }, (_, i) => v[i] ?? 0);
  const { a, b, c, d } = s.model;
  return {
    ...s, model: { a: Array.from({ length: n }, (_, i) => fit(a[i] ?? [])), b: fit(b), c: fit(c), d },
    names: Array.from({ length: n }, (_, i) => s.names[i] ?? ""), x0: fit(s.x0), poles: null,
    q: [...Array.from({ length: n }, (_, i) => (i < a.length ? s.q[i] : 1)), s.q[a.length]],
  };
}

/** Lit une matrice copiée : « [0 1; -4 -0.4] », des cellules de tableur, ou une ligne par rangée. */
export function parseMatrix(text: string): number[][] | null {
  const rows = text.trim().replace(/−/g, "-").replace(/\]\s*,\s*\[/g, ";").replace(/[[\]()]/g, " ").split(/[;\r\n]+/).map((r) => r.trim()).filter(Boolean);
  const cells = rows.map((r) => (r.includes("\t") ? r.split("\t").map((v) => v.replace(",", ".")) : r.split(/\s*,\s*|\s+/)).map((v) => (v.trim() === "" ? NaN : Number(v))));
  if (!cells.length || cells.some((r) => r.length !== cells[0].length || r.some((v) => !Number.isFinite(v)))) return null;
  return cells;
}

/** Modèle d'état d'une fonction de transfert, ou la raison pour laquelle il n'existe pas. */
export function fromTransfer(g: TransferFunction, form?: "controllable" | "observable"): { ok: true; model: StateModel } | { ok: false; error: string } {
  const n = degree(g.den);
  if (isZero(g.den) || degree(g.num) > n) return { ok: false, error: "Ce système n’a pas de modèle d’état : le numérateur est de degré trop élevé." };
  if (n < 1) return { ok: false, error: "Un simple gain n’a pas d’état." };
  if (n > MAX_STATES) return { ok: false, error: `Cette page va jusqu’à l’ordre ${MAX_STATES}. Le système est d’ordre ${n}.` };
  const m = realize(g, form);
  const short = (v: number) => Number(v.toPrecision(7));
  return { ok: true, model: { a: m.a.map((r) => r.map(short)), b: m.b.map(short), c: m.c.map(short), d: short(m.d) } };
}

/** Le même G(s), ouvert dans le laboratoire. */
export const labOf = (g: TransferFunction): string => labLink({ kind: "general", numText: g.num.map(String).join(", "), denText: g.den.map(String).join(", ") });

const PREFIX = "#modele?";
const row = (v: number[]) => v.map(String).join(",");

export function stateLink(s: Setup): string {
  const { a, b, c, d } = s.model;
  const q = new URLSearchParams({ a: a.map(row).join(";"), b: row(b), c: row(c) });
  if (d !== 0) q.set("d", String(d));
  if (s.names.some(Boolean)) q.set("noms", s.names.join(";"));
  if (s.method === "lqr") {
    q.set("q", row(s.q));
    q.set("r", String(s.r));
  }
  if (s.poles) q.set("poles", s.poles.map((p) => (p.pair ? row([p.re, p.im]) : String(p.re))).join(";"));
  if (s.integral) q.set("integrale", "1");
  if (s.speed !== null) q.set("observateur", String(s.speed));
  if (s.setpoint !== 1) q.set("consigne", String(s.setpoint));
  if (s.x0.some((v) => v !== 0)) q.set("x0", row(s.x0));
  if (s.disturbance !== null) q.set("perturbation", String(s.disturbance));
  return `/etat${PREFIX}${q}`;
}

/** Relit un lien. Rend null si le modèle est absent ou illisible ; une option illisible est ignorée. */
export function readStateLink(hash: string): Setup | null {
  if (!hash.startsWith(PREFIX)) return null;
  const p = new URLSearchParams(hash.slice(PREFIX.length));
  const numbers = (key: string, n: number) => {
    const m = parseMatrix(p.get(key) ?? "");
    return m?.length === 1 && m[0].length === n ? m[0] : null;
  };
  const one = (key: string) => numbers(key, 1)?.[0] ?? null;
  const a = parseMatrix(p.get("a") ?? "");
  const n = a?.length ?? 0;
  const [b, c] = [numbers("b", n), numbers("c", n)];
  if (!a || n > MAX_STATES || a[0].length !== n || !b || !c) return null;
  const s = setup({ a, b, c, d: one("d") ?? 0 }, (p.get("noms") ?? "").split(";").map((t) => t.slice(0, 24)));
  const q = numbers("q", n + 1);
  const r = one("r");
  if (q?.every((v) => v >= 0) && r !== null && r > 0) Object.assign(s, { method: "lqr", q, r });
  const poles = (p.get("poles") ?? "").split(";").map((t) => parseMatrix(t)?.[0]);
  if (poles.every((v) => v && v.length <= 2)) s.poles = poles.map((v) => ({ pair: v!.length === 2, re: v![0], im: Math.abs(v![1] ?? 0) }));
  s.integral = p.get("integrale") === "1";
  const speed = one("observateur");
  s.speed = speed !== null && speed > 0 ? speed : null;
  s.setpoint = one("consigne") ?? 1;
  s.x0 = numbers("x0", n) ?? s.x0;
  s.disturbance = one("perturbation");
  return s;
}

/** Les pôles choisis, s'il y en a autant que de modes à placer. */
export const chosenPoles = (s: Setup, count: number): PoleItem[] | null => (s.poles && countPoles(s.poles) === count ? s.poles : null);
