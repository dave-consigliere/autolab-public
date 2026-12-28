import { Plant, TransferFunction } from "./loop";
import { minimize } from "./minimize";
import { makeStepper, toStateSpace } from "./statespace";

/** Essai mesuré : instants croissants, commande tenue constante entre deux mesures. */
export interface StepRecord {
  t: number[];
  u: number[];
  y: number[];
}

export type ModelKind = "first" | "second" | "integrator";

export interface IdentifiedModel {
  kind: ModelKind;
  plant: Plant;
  K: number;
  delay: number;
  /** 1er ordre et intégrateur. */
  tau: number;
  /** 2nd ordre. */
  zeta: number;
  wn: number;
  /** Part de la mesure expliquée par le modèle, en %, 100 pour une superposition parfaite. */
  fit: number;
  /** Sortie du modèle aux instants de `data`. */
  y: number[];
  error: number;
}

export interface Identification {
  /** Mesures sur la grille régulière utilisée pour le calcul. */
  data: StepRecord;
  models: Record<ModelKind, IdentifiedModel>;
  best: ModelKind;
  warnings: string[];
}

const MAX_POINTS = 1500;

/** Ramène les mesures à un pas régulier. Les mesures en surnombre sont moyennées. */
export function resample({ t, u, y }: StepRecord): StepRecord {
  const t0 = t[0];
  const span = t[t.length - 1] - t0;
  const steps = Math.min(MAX_POINTS, t.length - 1);
  const h = span / steps;
  const out: StepRecord = { t: [], u: [], y: [] };
  let held = 0; // dernière mesure faite avant l'instant de la grille
  let from = 0;
  for (let k = 0; k <= steps; k++) {
    const at = k === steps ? t[t.length - 1] : t0 + k * h;
    while (held + 1 < t.length && t[held + 1] <= at + 1e-6 * h) held++;
    // Moyenne centrée sur l'instant, sinon interpolation.
    while (from < t.length && t[from] < at - h / 2) from++;
    let sum = 0;
    let n = 0;
    for (let i = from; i < t.length && t[i] < at + h / 2; i++, n++) sum += y[i];
    const next = Math.min(held + 1, t.length - 1);
    const f = next > held ? Math.max(0, (at - t[held]) / (t[next] - t[held])) : 0;
    out.t.push(at - t0);
    out.u.push(u[held]);
    out.y.push(n > 1 ? sum / n : y[held] + f * (y[next] - y[held]));
  }
  return out;
}

/** Sortie d'un système au repos soumis à une commande en escalier, retard compris. Calcul exact. */
export function heldResponse(g: TransferFunction, delay: number, h: number, u: number[]): number[] {
  const ss = toStateSpace(g.num, g.den);
  const { n } = ss;
  let whole = Math.floor(delay / h);
  let part = delay / h - whole;
  if (part > 1 - 1e-9) [whole, part] = [whole + 1, 0];
  const block = (dt: number) => {
    const s = makeStepper(ss, dt);
    return { phi: s.phi.flat(), g: s.g0.map((v, i) => v + s.g1[i]) };
  };
  const early = part > 1e-9 ? block(part * h) : null;
  const late = block((1 - (early ? part : 0)) * h);
  let x = new Float64Array(n);
  let next = new Float64Array(n);
  const run = (b: { phi: number[]; g: number[] }, input: number) => {
    for (let i = 0; i < n; i++) {
      let s = b.g[i] * input;
      for (let j = 0; j < n; j++) s += b.phi[i * n + j] * x[j];
      next[i] = s;
    }
    [x, next] = [next, x];
  };
  const input = (k: number) => (k < 0 ? 0 : u[k]);
  return u.map((_, k) => {
    let y = ss.d * input(k - whole - (early ? 1 : 0));
    for (let i = 0; i < n; i++) y += ss.c[i] * x[i];
    if (early) run(early, input(k - whole - 1));
    run(late, input(k - whole));
    return y;
  });
}

interface Shape {
  kind: ModelKind;
  /** Fonction de transfert de gain 1, à partir des logarithmes de ses paramètres. */
  unit: (p: number[]) => TransferFunction;
  /** Points de départ de la recherche. */
  starts: (span: number, h: number) => number[][];
  valid: (p: number[], span: number, h: number) => boolean;
}

const geometric = (lo: number, hi: number, n: number) =>
  Array.from({ length: n }, (_, i) => Math.log(lo) + (i / (n - 1)) * Math.log(hi / lo));
const timeConstantValid = ([p]: number[], span: number, h: number) => p > Math.log(h / 10) && p < Math.log(50 * span);

const SHAPES: Shape[] = [
  {
    kind: "first",
    unit: ([p]) => ({ num: [1], den: [Math.exp(p), 1] }),
    starts: (span, h) => geometric(h, 5 * span, 24).map((p) => [p]),
    valid: timeConstantValid,
  },
  {
    kind: "integrator",
    unit: ([p]) => ({ num: [1], den: [Math.exp(p), 1, 0] }),
    starts: (span, h) => geometric(h, span, 16).map((p) => [p]),
    valid: timeConstantValid,
  },
  {
    kind: "second",
    unit: ([z, w]) => {
      const wn = Math.exp(w);
      return { num: [wn * wn], den: [1, 2 * Math.exp(z) * wn, wn * wn] };
    },
    // Peu amorti, l'accord de fréquence est étroit : la grille de pulsations est serrée.
    starts: (span, h) => geometric(1 / span, 2 / h, Math.min(90, 12 * Math.ceil(Math.log(2 * span / h)))).flatMap((w) => [0.08, 0.3, 0.8, 1.6].map((z) => [Math.log(z), w])),
    valid: ([z, w], span, h) => z > Math.log(0.005) && z < Math.log(8) && w > Math.log(0.05 / span) && w < Math.log(20 / h),
  },
];

/** Gain et décalage qui rapprochent au mieux K·x + b de y. */
function regress(x: number[], y: number[]): { K: number; b: number; error: number } {
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let xx = 0;
  let xy = 0;
  for (let i = 0; i < n; i++) {
    xx += (x[i] - mx) ** 2;
    xy += (x[i] - mx) * (y[i] - my);
  }
  if (!(xx > 0) || !Number.isFinite(xx)) return { K: 0, b: my, error: Infinity };
  const K = xy / xx;
  const b = my - K * mx;
  let error = 0;
  for (let i = 0; i < n; i++) error += (y[i] - K * x[i] - b) ** 2;
  return { K, b, error };
}

function fitShape(shape: Shape, data: StepRecord, u: number[], total: number): IdentifiedModel {
  const { t, y } = data;
  const span = t[t.length - 1];
  const h = span / (t.length - 1);
  // Recherche large sur une version allégée, puis ajustement fin sur toutes les mesures.
  const skip = Math.max(1, Math.floor(t.length / 300));
  const pick = (v: number[]) => v.filter((_, i) => i % skip === 0);
  const light = { u: pick(u), y: pick(y), h: h * skip };
  const cost = (p: number[], inputs: number[], out: number[], step: number) => {
    const shapeP = p.slice(0, -1);
    const delay = Math.abs(p[p.length - 1]) * span;
    if (delay > 0.6 * span || !shape.valid(shapeP, span, h)) return Infinity;
    return regress(heldResponse(shape.unit(shapeP), delay, step, inputs), out).error;
  };
  const coarse = shape.starts(span, h)
    .flatMap((p) => [0, 0.02, 0.06, 0.15, 0.3].map((l) => [...p, l]))
    .map((p) => ({ p, value: cost(p, light.u, light.y, light.h) }))
    .sort((a, b) => a.value - b.value);
  const steps = coarse[0].p.map((_, i, all) => (i === all.length - 1 ? 0.02 : 0.1));
  // Trois départs éloignés les uns des autres.
  const chosen: number[][] = [];
  for (const { p } of coarse) {
    if (chosen.every((q) => q.some((v, i) => Math.abs(v - p[i]) > 2 * steps[i]))) chosen.push(p);
    if (chosen.length === 3) break;
  }
  const refined = chosen
    .map((p) => minimize((q) => cost(q, light.u, light.y, light.h), p, steps, 150))
    .sort((a, b) => a.value - b.value)[0];
  const fine = minimize((q) => cost(q, u, y, h), refined.x, steps.map((s) => s / 4), 250);

  // Un retard que les mesures ne prouvent pas est retiré.
  const direct = minimize((q) => cost([...q, 0], u, y, h), fine.x.slice(0, -1), steps.slice(0, -1).map((s) => s / 2), 200);
  const proven = direct.value > (1 + Math.max(0.01, 6 / t.length)) * fine.value + 1e-10 * total;
  const shapeP = proven ? fine.x.slice(0, -1) : direct.x;
  const delay = proven ? Math.abs(fine.x[fine.x.length - 1]) * span : 0;
  const unit = shape.unit(shapeP);
  const x = heldResponse(unit, delay, h, u);
  const { K, b, error } = regress(x, y);
  return {
    kind: shape.kind, K, delay,
    plant: { num: unit.num.map((v) => v * K), den: unit.den, delay },
    tau: Math.exp(shapeP[0]), zeta: Math.exp(shapeP[0]), wn: Math.exp(shapeP[1] ?? 0),
    fit: 100 * (1 - Math.sqrt(error / total)), error,
    y: x.map((v) => K * v + b),
  };
}

const range = (v: number[]) => v.reduce((m, x) => Math.max(m, x), -Infinity) - v.reduce((m, x) => Math.min(m, x), Infinity);

/** Message si ces mesures ne peuvent pas donner de modèle, sinon null. */
export function checkRecord({ t, u, y }: StepRecord): string | null {
  if (t.length < 8) return "Il faut au moins 8 mesures.";
  if (!(range(y) > 0)) return "La sortie ne varie pas : il n’y a rien à identifier.";
  if (!(range(u) > 0) && u[0] === 0) return "La commande reste nulle pendant tout l’essai.";
  return null;
}

/** Cherche les modèles les plus proches des mesures, et le plus simple qui les explique. */
export function identify(record: StepRecord): Identification {
  const data = resample(record);
  const { u, y, t } = data;
  const mean = y.reduce((s, v) => s + v, 0) / y.length;
  const total = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  // Avant l'essai, la commande valait soit sa première valeur, soit zéro : on garde l'hypothèse la plus proche.
  const bases = range(u) > 0 ? [...new Set([u[0], 0])] : [0];
  const models = Object.fromEntries(SHAPES.map((s) => [
    s.kind,
    bases.map((base) => fitShape(s, data, u.map((v) => v - base), total)).sort((a, b) => a.error - b.error)[0],
  ])) as Record<ModelKind, IdentifiedModel>;

  const simple = models.integrator.error < 0.98 * models.first.error ? "integrator" : "first";
  // Le 2nd ordre a un paramètre de plus : il doit apporter un gain net.
  const floor = 1e-8 * total;
  const needed = 1 + Math.max(0.03, 12 / Math.max(1, t.length - 5));
  const best: ModelKind = models[simple].error + floor > needed * (models.second.error + floor) ? "second" : simple;
  return { data, models, best, warnings: reviewModel(data, models[best]) };
}

/** Ce qui rend un modèle fragile, dit à l'étudiant. */
export function reviewModel(data: StepRecord, m: IdentifiedModel): string[] {
  const span = data.t[data.t.length - 1];
  const h = span / (data.t.length - 1);
  const slow = m.kind === "second" ? 1 / (m.wn * Math.min(m.zeta, 1 / (2 * m.zeta))) : m.tau;
  const fast = m.kind === "second" ? 1 / m.wn : m.tau;
  const out: string[] = [];
  if (m.fit < 70) out.push("Le modèle suit mal les mesures. Vérifiez les colonnes choisies, ou gardez une partie de l’essai plus régulière.");
  if (m.kind !== "integrator" && span - m.delay < 2.5 * slow) out.push("L’essai s’arrête avant que la sortie ne se stabilise. Le gain et la constante de temps restent incertains : prolongez l’essai.");
  if (fast < 2 * h) out.push("Les mesures sont trop espacées pour décrire le début de la réponse. Mesurez plus souvent.");
  return out;
}
