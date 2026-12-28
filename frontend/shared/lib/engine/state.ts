import { balance, eigenvalues, norm } from "./eigen";
import { expm, matmul, Matrix, matvec, solve, transpose, zeros } from "./linalg";
import { Stability, stabilityOf, TransferFunction } from "./loop";
import { StepMetrics, stepMetrics } from "./metrics";
import { cabs, cdiv, cmul, Complex, csub, cx, degree, trim } from "./poly";
import { niceDuration, TimeResponse, transientSpan } from "./simulate";
import { dot } from "./statespace";

/** ẋ = A·x + B·u, y = C·x + D·u, avec une commande et une sortie. */
export interface StateModel {
  a: Matrix;
  b: number[];
  c: number[];
  d: number;
}

export const MAX_STATES = 6;

const column = (v: number[]): Matrix => v.map((x) => [x]);
const identity = (n: number): Matrix => zeros(n, n).map((row, i) => row.map((_, j) => (i === j ? 1 : 0)));

/** [B, AB, …, Aⁿ⁻¹B] */
export function controllability(a: Matrix, b: number[]): Matrix {
  const columns = [b];
  while (columns.length < a.length) columns.push(matvec(a, columns[columns.length - 1]));
  return transpose(columns);
}

/** Lignes C, CA, …, CAⁿ⁻¹. */
export const observability = (a: Matrix, c: number[]): Matrix => transpose(controllability(transpose(a), c));

export interface Reach {
  /** Nombre de modes que l'entrée peut déplacer. */
  rank: number;
  /** Modes que l'entrée n'atteint pas. */
  hidden: Complex[];
  /** Gain K qui donne ces pôles à A − B·K. Il en faut autant que `rank`. */
  place: (poles: Complex[]) => number[];
}

/**
 * Sépare ce que l'entrée atteint du reste, avec une base orthonormée de B, AB, A²B…
 * Dans cette base, A est presque triangulaire et la formule d'Ackermann reste précise.
 */
export function reach(a: Matrix, b: number[]): Reach {
  const { a: m, t } = balance(a);
  const n = m.length;
  const tiny = 1e-11 * norm(m);
  const basis: number[][] = [];
  const h = zeros(n, n);
  let gain = 1;
  const orthogonal = (v: number[], keep?: (i: number, p: number) => void) => {
    // Deux passages : le second retire l'erreur d'arrondi du premier.
    for (let pass = 0; pass < 2; pass++)
      basis.forEach((q, i) => {
        const p = dot(q, v);
        keep?.(i, p);
        v = v.map((x, j) => x - p * q[j]);
      });
    return v;
  };
  let v = b.map((x, i) => x / t[i]);
  let size = Math.hypot(...v);
  if (size > 0) {
    gain = size;
    basis.push(v.map((x) => x / size));
    for (let k = 0; k < n; k++) {
      v = orthogonal(matvec(m, basis[k]), (i, p) => (h[i][k] += p));
      size = Math.hypot(...v);
      if (k + 1 === n || size <= tiny) break;
      h[k + 1][k] = size;
      gain *= size;
      basis.push(v.map((x) => x / size));
    }
  }
  const rank = basis.length;
  const q = [...basis];
  const rest: number[][] = [];
  while (basis.length < n) {
    // Complète la base avec le vecteur unité le moins représenté.
    const best = identity(n).map((e) => orthogonal(e)).sort((x, y) => Math.hypot(...y) - Math.hypot(...x))[0];
    const unit = best.map((x) => x / Math.hypot(...best));
    basis.push(unit);
    rest.push(unit);
  }
  const hidden = rest.length ? eigenvalues(rest.map((row) => rest.map((col) => dot(row, matvec(m, col))))) : [];
  const small = h.slice(0, rank).map((row) => row.slice(0, rank));
  const place = (poles: Complex[]) => {
    if (rank === 0) return new Array<number>(n).fill(0);
    let r = [new Array<number>(rank).fill(0)];
    r[0][rank - 1] = 1;
    for (const p of poles) {
      if (p.im < 0) continue;
      const next = matmul(r, small);
      // Un pôle réel apporte (H − p), une paire conjuguée H² − 2·Re(p)·H + |p|².
      r = p.im === 0 ? [next[0].map((x, i) => x - p.re * r[0][i])]
        : [matmul(next, small)[0].map((x, i) => x - 2 * p.re * next[0][i] + (p.re * p.re + p.im * p.im) * r[0][i])];
    }
    return matmul(r, q)[0].map((x, i) => x / gain / t[i]);
  };
  return { rank, hidden, place };
}

/** G(s) = C·(sI − A)⁻¹·B + D, par l'algorithme de Faddeev et Le Verrier. */
export function transferOf(model: StateModel): TransferFunction {
  const { a, t } = balance(model.a);
  const n = a.length;
  const b = column(model.b.map((v, i) => v / t[i]));
  const c = [model.c.map((v, i) => v * t[i])];
  const size = (m: Matrix) => m.map((row) => row.map(Math.abs));
  // Un résultat plus petit que l'erreur d'arrondi de sa somme vaut zéro.
  const clean = (v: number, scale: number) => (Math.abs(v) < 1e-13 * scale ? 0 : Number(v.toPrecision(13)));
  let m = identity(n);
  const den = [1];
  const num = [0];
  for (let k = 1; k <= n; k++) {
    num.push(clean(matmul(matmul(c, m), b)[0][0], matmul(matmul(size(c), size(m)), size(b))[0][0]));
    const am = matmul(a, m);
    const bound = matmul(size(a), size(m));
    const trace = (x: Matrix) => x.reduce((s, row, i) => s + row[i], 0);
    const p = clean(-trace(am) / k, trace(bound));
    den.push(p);
    m = am.map((row, i) => row.map((v, j) => (i === j ? v + p : v)));
  }
  // Autant de modes nuls que de coefficients nuls à la fin du dénominateur.
  eigenvalues(a).filter((p) => p.re === 0 && p.im === 0).forEach((_, i) => (den[n - i] = 0));
  return { num: trim(num.map((v, i) => v + model.d * den[i])), den };
}

/** Formes canoniques d'une fonction de transfert propre. */
export function realize({ num, den }: TransferFunction, form: "controllable" | "observable" = "controllable"): StateModel {
  const lead = trim(den)[0];
  const p = trim(den).map((v) => v / lead);
  const n = degree(den);
  const q = [...new Array<number>(n + 1 - trim(num).length).fill(0), ...trim(num).map((v) => v / lead)];
  const d = q[0];
  const zero = (v: number) => v + 0; // −0 devient 0
  const a = zeros(n, n).map((row, i) => row.map((_, j) => (i === n - 1 ? zero(-p[n - j]) : j === i + 1 ? 1 : 0)));
  const b = Array.from({ length: n }, (_, i) => (i === n - 1 ? 1 : 0));
  const c = Array.from({ length: n }, (_, i) => zero(q[n - i] - d * p[n - i]));
  return form === "controllable" ? { a, b, c, d } : { a: transpose(a), b: c, c: b, d };
}

/**
 * Gain optimal : minimise ∫(Σ qᵢ·xᵢ² + r·u²) dt. L'équation de Riccati est résolue par la fonction
 * signe de la matrice hamiltonienne. Rend null s'il n'existe pas de solution qui stabilise.
 */
export function lqr(a: Matrix, b: number[], q: number[], r: number): number[] | null {
  const n = a.length;
  const top = a.map((row, i) => [...row, ...b.map((v) => (-b[i] * v) / r)]);
  const bottom = transpose(a).map((row, i) => [...row.map((_, j) => (i === j ? -q[i] : 0)), ...row.map((v) => -v)]);
  const { a: h, t } = balance([...top, ...bottom]);
  let z = h;
  let done = false;
  for (let k = 0; k < 100 && !done; k++) {
    const inv = solve(z, identity(2 * n));
    if (!inv) return null;
    const f = Math.sqrt(norm(inv) / norm(z));
    const next = z.map((row, i) => row.map((v, j) => (f * v + inv[i][j] / f) / 2));
    const change = norm(next.map((row, i) => row.map((v, j) => v - z[i][j])));
    done = change <= 1e-12 * norm(next);
    z = next;
    if (!Number.isFinite(change)) return null;
  }
  // (signe + I)·[I; P] = 0, résolu aux moindres carrés.
  const w = z.map((row, i) => row.map((v, j) => ((i === j ? v + 1 : v) * t[i]) / t[j]));
  const scaled = w.map((row) => {
    const s = Math.max(...row.map(Math.abs)) || 1;
    return row.map((v) => v / s);
  });
  const left = scaled.map((row) => row.slice(n));
  const right = scaled.map((row) => row.slice(0, n).map((v) => -v));
  const p = solve(matmul(transpose(left), left), matmul(transpose(left), right));
  if (!p) return null;
  const k = Array.from({ length: n }, (_, j) => b.reduce((s, v, i) => s + v * (p[i][j] + p[j][i]), 0) / 2 / r);
  return k.every(Number.isFinite) && eigenvalues(feedback(a, b, k)).every((e) => e.re < 0) ? k : null;
}

/** A − B·K */
const feedback = (a: Matrix, b: number[], k: number[]): Matrix => a.map((row, i) => row.map((v, j) => v - b[i] * k[j]));

/** Le modèle complété par l'intégrale de l'erreur, ż = r − y. */
export function withIntegral({ a, b, c, d }: StateModel): { a: Matrix; b: number[] } {
  return { a: [...a.map((row) => [...row, 0]), [...c.map((v) => 0 - v), 0]], b: [...b, 0 - d] };
}

export interface StateAnalysis {
  g: TransferFunction;
  stability: Stability;
  /** Ce que la commande atteint. */
  control: Reach;
  /** Ce que la sortie laisse voir : même calcul sur (Aᵀ, Cᵀ). */
  observe: Reach;
}

export function analyseState(m: StateModel): StateAnalysis {
  return { g: transferOf(m), stability: stabilityOf(eigenvalues(m.a)), control: reach(m.a, m.b), observe: reach(transpose(m.a), m.c) };
}

export interface StateLaw {
  /** u = −K·x + Ki·z + N·r */
  k: number[];
  ki: number | null;
  n: number;
  /** Gain de l'observateur, ou null si tous les états sont mesurés. */
  l: number[] | null;
  /** Pôles de la boucle, sans ceux de l'observateur. */
  poles: Complex[];
  observer: Complex[];
  stability: Stability;
}

export type StateTuning = { poles: Complex[] } | { q: number[]; r: number };

/** Loi de commande complète. `speed` : rapidité de l'observateur par rapport à la boucle, ou null. */
export function designState(m: StateModel, tuning: StateTuning, integral: boolean, speed: number | null): { ok: true; law: StateLaw } | { ok: false; error: string } {
  const full = integral ? withIntegral(m) : m;
  const gains = "poles" in tuning ? reach(full.a, full.b).place(tuning.poles) : lqr(full.a, full.b, tuning.q, tuning.r);
  if (!gains || !gains.every(Number.isFinite)) return { ok: false, error: "Aucun gain optimal ne stabilise ce système avec ces poids. Augmentez un poids nul, ou vérifiez que les modes instables sont commandables." };
  const states = m.a.length;
  const k = gains.slice(0, states);
  const ki = integral ? -gains[states] : null;
  let n = 0;
  if (!integral) {
    // Gain statique de la boucle : (C − D·K)·(B·K − A)⁻¹·B + D.
    const x = solve(feedback(m.a, m.b, k).map((row) => row.map((v) => -v)), column(m.b));
    const statics = x && dot(m.c.map((v, i) => v - m.d * k[i]), x.map((row) => row[0]));
    const size = x ? dot(m.c.map(Math.abs), x.map((row) => Math.abs(row[0]))) : 0;
    const g = statics === null ? 0 : statics + m.d;
    if (Math.abs(g) <= 1e-9 * (size + Math.abs(m.d))) return { ok: false, error: "La sortie ne peut pas suivre une consigne constante : le système a un zéro à l’origine, ou un pôle choisi vaut zéro." };
    n = 1 / g;
  }
  const poles = eigenvalues(feedback(full.a, full.b, gains));
  let l: number[] | null = null;
  let observer: Complex[] = [];
  if (speed !== null) {
    const seen = reach(transpose(m.a), m.c);
    const decay = Math.max(Math.min(...poles.map((p) => Math.abs(p.re))), 1e-3 * Math.max(...poles.map(cabs)));
    // Pôles réels légèrement écartés : des pôles confondus demandent des gains plus sensibles.
    l = seen.place(Array.from({ length: seen.rank }, (_, i) => cx(-speed * decay * (1 + 0.15 * i))));
    observer = eigenvalues(feedback(transpose(m.a), m.c, l));
  }
  return { ok: true, law: { k, ki, n, l, poles, observer, stability: stabilityOf([...poles, ...observer]) } };
}

export interface Trial {
  setpoint: number;
  x0: number[];
  /** Échelon ajouté à la commande à la moitié de l'essai, ou null. */
  disturbance: number | null;
}

export interface StateResponse extends TimeResponse {
  u: number[];
  x: number[][];
  /** États estimés par l'observateur. */
  estimate: number[][] | null;
}

/** Boucle complète Ẋ = M·X + E·[r, d], avec X = [x, z, x̂], et u = F·X + N·r. */
function assemble(m: StateModel, { k, ki, n, l }: StateLaw) {
  const s = m.a.length;
  const z = ki === null ? 0 : 1;
  const size = s + z + (l ? s : 0);
  const f = new Array<number>(size).fill(0);
  k.forEach((v, i) => (f[l ? s + z + i : i] = -v));
  if (ki !== null) f[s] = ki;
  // Dynamique sans la commande, puis effet de la commande et de la perturbation.
  const base = zeros(size, size);
  const bu = new Array<number>(size).fill(0);
  const bd = new Array<number>(size).fill(0);
  const br = new Array<number>(size).fill(0);
  m.a.forEach((row, i) => {
    row.forEach((v, j) => (base[i][j] = v));
    bu[i] = bd[i] = m.b[i];
  });
  if (z) {
    m.c.forEach((v, j) => (base[s][j] = -v));
    bu[s] = bd[s] = -m.d;
    br[s] = 1;
  }
  l?.forEach((gain, i) => {
    const row = s + z + i;
    m.c.forEach((v, j) => {
      base[row][j] = gain * v;
      base[row][s + z + j] = m.a[i][j] - gain * v;
    });
    bu[row] = m.b[i];
    bd[row] = gain * m.d;
  });
  const closed = base.map((row, i) => row.map((v, j) => v + bu[i] * f[j]));
  return { size, first: s + z, f, base, bu, closed, er: br.map((v, i) => v + bu[i] * n), ed: bd };
}

export function stateDuration(law: StateLaw, disturbed: boolean): number {
  // L'erreur d'estimation excite la boucle : il lui faut plus de temps pour se calmer.
  const span = transientSpan(law.stability) * (law.l ? 1.5 : 1);
  return niceDuration(disturbed ? 2 * span : span);
}

export function simulateState(m: StateModel, law: StateLaw, trial: Trial, duration: number): StateResponse {
  const s = m.a.length;
  const { size, first, f, closed, er, ed } = assemble(m, law);
  const wd = Math.max(...law.stability.poles.map((p) => Math.abs(p.im)));
  const steps = 2 * Math.ceil(Math.min(3000, Math.max(400, (duration * wd * 8) / 2)));
  const h = duration / steps;
  const e = expm([...closed.map((row, i) => [...row, er[i], ed[i]].map((v) => v * h)), ...zeros(2, size + 2)]);
  const phi = e.slice(0, size).map((row) => row.slice(0, size));
  let X = [...trial.x0, ...new Array<number>(size - s).fill(0)];
  const out: StateResponse = { t: [], y: [], u: [], x: trial.x0.map(() => []), estimate: law.l && trial.x0.map(() => []), diverged: false };
  // Une boucle stable peut passer par de grandes valeurs ; seule une boucle instable est coupée.
  const limit = law.stability.verdict === "unstable" ? 1e3 * Math.max(1, Math.abs(trial.setpoint), ...trial.x0.map(Math.abs)) : Infinity;
  for (let i = 0; i <= steps; i++) {
    const d = trial.disturbance !== null && i >= steps / 2 ? trial.disturbance : 0;
    const u = dot(f, X) + law.n * trial.setpoint;
    const y = dot(m.c, X.slice(0, s)) + m.d * (u + d);
    if (!Number.isFinite(y)) return { ...out, diverged: true };
    out.t.push(i * h);
    out.y.push(y);
    out.u.push(u);
    out.x.forEach((q, j) => q.push(X[j]));
    out.estimate?.forEach((q, j) => q.push(X[first + j]));
    if (Math.abs(y) > limit) return { ...out, diverged: true };
    X = matvec(phi, X).map((v, j) => v + e[j][size] * trial.setpoint + e[j][size + 1] * d);
  }
  return out;
}

/** Mesures de la réponse à une consigne unité, états nuls au départ. */
export function stateMetrics(m: StateModel, law: StateLaw, duration: number): StepMetrics {
  const r = simulateState(m, law, { setpoint: 1, x0: m.b.map(() => 0), disturbance: null }, duration);
  return stepMetrics(r, law.stability.verdict === "stable" ? 1 : null);
}

/** Plus petite marge de phase de la boucle ouverte à l'entrée du système, en degrés. */
export function statePhaseMargin(m: StateModel, law: StateLaw): { value: number; w: number } | null {
  const { size, f, base, bu } = assemble(m, law);
  // La commande de l'observateur est la vraie : on n'ouvre que l'entrée du système.
  const inner = base.map((row, i) => row.map((v, j) => (i >= m.a.length ? v + bu[i] * f[j] : v)));
  const input = bu.map((v, i) => (i < m.a.length || (law.ki !== null && i === m.a.length) ? v : 0));
  if (law.ki !== null) inner[m.a.length] = base[m.a.length];
  if (law.l) law.l.forEach((g, i) => (input[size - m.a.length + i] = g * m.d));
  // Avec D non nul, la mesure contient aussi la commande ouverte ; l'observateur la retire avec la sienne.
  if (law.l && m.d !== 0) law.l.forEach((g, i) => inner[size - m.a.length + i].forEach((_, j, row) => (row[j] -= g * m.d * f[j])));
  const at = (w: number): Complex => {
    const x = csolve(inner, input, w);
    const v = x.reduce((s, q, i) => cx(s.re + f[i] * q.re, s.im + f[i] * q.im), cx(0));
    return cx(-v.re, -v.im);
  };
  const speeds = [...law.stability.poles, ...eigenvalues(m.a)].map(cabs).filter((v) => v > 1e-9);
  if (!speeds.length) return null;
  const [lo, hi] = [Math.log(Math.min(...speeds) / 100), Math.log(Math.max(...speeds) * 100)];
  const count = 300;
  let best: { value: number; w: number } | null = null;
  let before = cabs(at(Math.exp(lo))) - 1;
  for (let i = 1; i <= count; i++) {
    let [p, q] = [lo + ((hi - lo) * (i - 1)) / count, lo + ((hi - lo) * i) / count];
    const after = cabs(at(Math.exp(q))) - 1;
    if (before > 0 !== after > 0) {
      for (let j = 0; j < 40; j++) {
        const mid = (p + q) / 2;
        if (cabs(at(Math.exp(mid))) - 1 > 0 === before > 0) p = mid;
        else q = mid;
      }
      const l = at(Math.exp(p));
      const angle = (Math.atan2(-l.im, -l.re) * 180) / Math.PI;
      if (!best || Math.abs(angle) < best.value) best = { value: Math.abs(angle), w: Math.exp(p) };
    }
    before = after;
  }
  return best;
}

/** (jω·I − A)⁻¹·b */
function csolve(a: Matrix, b: number[], w: number): Complex[] {
  const n = a.length;
  const m = a.map((row, i) => [...row.map((v, j) => cx(-v, i === j ? w : 0)), cx(b[i])]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (cabs(m[i][k]) > cabs(m[p][k])) p = i;
    [m[k], m[p]] = [m[p], m[k]];
    for (let i = k + 1; i < n; i++) {
      if (m[i][k].re === 0 && m[i][k].im === 0) continue;
      const f = cdiv(m[i][k], m[k][k]);
      for (let j = k; j <= n; j++) m[i][j] = csub(m[i][j], cmul(f, m[k][j]));
    }
  }
  const x: Complex[] = new Array<Complex>(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i][n];
    for (let j = i + 1; j < n; j++) s = csub(s, cmul(m[i][j], x[j]));
    x[i] = cdiv(s, m[i][i]);
  }
  return x;
}
