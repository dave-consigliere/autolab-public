import { describe, expect, it } from "vitest";
import { eigenvalues } from "./eigen";
import { cdiv, Complex, cx, evalComplex } from "./poly";
import {
  analyseState, controllability, designState, lqr, observability, reach, realize, simulateState, StateLaw, StateModel,
  stateMetrics, statePhaseMargin, transferOf, withIntegral,
} from "./state";
import { transpose } from "./linalg";
import { stabilityOf } from "./loop";
import reference from "./state.fixtures.json";

const near = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b), `${a} au lieu de ${b}`).toBeLessThan(tol * Math.max(1, Math.abs(b)));
const all = (a: number[], b: number[], tol?: number) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => near(v, b[i], tol));
};
const complex = (z: number[][]): Complex[] => z.map(([re, im]) => cx(re, im));
/** Compare deux ensembles de pôles sans dépendre de leur ordre. */
const same = (a: Complex[], b: Complex[], tol: number) => {
  expect(a.length).toBe(b.length);
  for (const p of b) expect(Math.min(...a.map((q) => Math.hypot(p.re - q.re, p.im - q.im))), `${p.re} ${p.im}`).toBeLessThan(tol * Math.max(1, Math.hypot(p.re, p.im)));
};

describe.each(reference.map((r) => [r.name, r] as const))("comparaison avec python-control : %s", (_, r) => {
  const model: StateModel = { a: r.a, b: r.b, c: r.c, d: r.d };
  it("valeurs propres et transfert", () => {
    same(eigenvalues(r.a), complex(r.eigen), 1e-8);
    const g = transferOf(model);
    r.w.forEach((w, i) => {
      const v = cdiv(evalComplex(g.num, cx(0, w)), evalComplex(g.den, cx(0, w)));
      near(v.re, r.g[i][0], 1e-7);
      near(v.im, r.g[i][1], 1e-7);
    });
  });
  it("placement de pôles et observateur", () => {
    all(reach(r.a, r.b).place(complex(r.poles)), r.k, 1e-6);
    const full = withIntegral(model);
    all(reach(full.a, full.b).place(complex(r.integralPoles)), r.ke, 1e-6);
    all(reach(transpose(r.a), r.c).place(complex(r.observer)), r.l, 1e-5);
  });
  it("commande optimale", () => all(lqr(r.a, r.b, r.q, r.r)!, r.lqr, 1e-6));
  it.each(r.runs.map((run) => [`intégrale ${run.integral}, observateur ${run.observer}`, run] as const))("simulation : %s", (_, run) => {
    const n = r.a.length;
    const law: StateLaw = {
      k: run.integral ? r.ke.slice(0, n) : r.k, ki: run.integral ? -r.ke[n] : null, n: run.integral ? 0 : r.n, l: run.observer ? r.l : null,
      poles: [], observer: [], stability: stabilityOf(complex([...(run.integral ? r.integralPoles : r.poles), ...(run.observer ? r.observer : [])])),
    };
    const s = simulateState(model, law, { setpoint: 1.5, x0: r.x0, disturbance: 0.7 }, 6);
    const steps = s.t.length - 1;
    const scale = Math.max(...s.u.map(Math.abs));
    run.y.forEach((y, i) => {
      const k = s.t.findIndex((t) => t >= i * 0.3 - 1e-9);
      if (Math.abs(s.t[k] - i * 0.3) > 1e-9 || k > steps) return;
      near(s.y[k], y, 1e-5 * Math.max(1, Math.max(...s.y.map(Math.abs))));
      near(s.u[k], run.u[i], 1e-5 * Math.max(1, scale));
    });
    if (run.margin === null) expect(statePhaseMargin(model, law)).toBeNull();
    else near(statePhaseMargin(model, law)!.value, run.margin, 2e-3);
  });
});

describe("commandabilité et observabilité", () => {
  it("écrit les matrices du cours", () => {
    expect(controllability([[0, 1], [-2, -3]], [0, 1])).toEqual([[0, 1], [1, -3]]);
    expect(observability([[0, 1], [-2, -3]], [1, 0])).toEqual([[1, 0], [0, 1]]);
  });

  it("nomme le mode que la commande n’atteint pas", () => {
    const { rank, hidden, place } = reach([[-1, 0, 0], [0, -2, 0], [0, 0, -3]], [1, 0, 4]);
    expect(rank).toBe(2);
    same(hidden, [cx(-2)], 1e-9);
    // Les autres pôles restent libres, celui-là ne bouge pas.
    const k = place([cx(-5), cx(-6)]);
    same(eigenvalues([[-1 - k[0], -k[1], -k[2]], [0, -2, 0], [-4 * k[0], -4 * k[1], -3 - 4 * k[2]]]), [cx(-5), cx(-6), cx(-2)], 1e-8);
  });

  it("reconnaît deux modes identiques, une entrée nulle et une sortie aveugle", () => {
    expect(reach([[-1, 0], [0, -1]], [1, 1]).rank).toBe(1);
    expect(reach([[0, 1], [0, 0]], [0, 0]).rank).toBe(0);
    expect(analyseState({ a: [[0, 1], [0, 0]], b: [0, 1], c: [0, 1], d: 0 }).observe.rank).toBe(1);
  });

  it("ne dépend pas des unités choisies", () => {
    const [a, b] = [[[0, 1], [-4e-6, -1e-3]], [0, 1e-9]];
    expect(reach(a, b).rank).toBe(2);
  });
});

describe("passage entre G(s) et l’état", () => {
  it.each(["controllable", "observable"] as const)("retrouve G(s) depuis la forme %s", (form) => {
    const g = { num: [3, 2, 5], den: [2, 4, 6] };
    const back = transferOf(realize(g, form));
    all(back.num, [1.5, 1, 2.5], 1e-12);
    all(back.den, [1, 2, 3], 1e-12);
  });

  it("garde les coefficients exacts", () => {
    expect(transferOf({ a: [[0, 1], [-4, -0.4]], b: [0, 1], c: [1, 0], d: 0 })).toEqual({ num: [1], den: [1, 0.4, 4] });
    // Le chariot du pendule est un intégrateur : pas de reste d'arrondi à la place du zéro.
    expect(transferOf(reference[1]).den[4]).toBe(0);
  });
});

describe("valeurs propres difficiles", () => {
  it("double intégrateur, rotation pure et modes très écartés", () => {
    same(eigenvalues([[0, 1], [0, 0]]), [cx(0), cx(0)], 1e-12);
    same(eigenvalues([[0, 1], [-1, 0]]), [cx(0, 1), cx(0, -1)], 1e-12);
    same(eigenvalues([[-1000, 1, 0], [0, -1, 1], [0, 0, -0.001]]), [cx(-1000), cx(-1), cx(-0.001)], 1e-9);
    same(eigenvalues([[0, 0, 1], [1, 0, 0], [0, 1, 0]]), [cx(1), cx(-0.5, Math.sqrt(3) / 2), cx(-0.5, -Math.sqrt(3) / 2)], 1e-12);
  });
});

describe("loi de commande", () => {
  const spring: StateModel = { a: [[0, 1], [-4, -0.4]], b: [0, 1], c: [1, 0], d: 0 };
  const design = (m: StateModel, integral: boolean, speed: number | null) => {
    const r = designState(m, { poles: [cx(-2, 2), cx(-2, -2), ...(integral ? [cx(-4)] : [])] }, integral, speed);
    if (!r.ok) throw new Error(r.error);
    return r.law;
  };

  it("retrouve le calcul à la main", () => {
    // s² + (0,4 + k2)·s + (4 + k1) = s² + 4s + 8
    const law = design(spring, false, null);
    all(law.k, [4, 3.6], 1e-12);
    near(law.n, 8, 1e-12);
  });

  it("annule l’effet d’une perturbation constante seulement avec l’intégrale", () => {
    const end = (integral: boolean) => simulateState(spring, design(spring, integral, null), { setpoint: 1, x0: [0, 0], disturbance: 2 }, 20).y.at(-1)!;
    near(end(true), 1, 1e-6);
    near(end(false), 1.25, 1e-6);
  });

  it("l’observateur ne change pas la réponse à la consigne et son erreur s’annule", () => {
    const [with_, without] = [design(spring, false, 5), design(spring, false, null)];
    near(stateMetrics(spring, with_, 5).overshoot!, stateMetrics(spring, without, 5).overshoot!, 1e-6);
    near(stateMetrics(spring, without, 5).overshoot!, 100 * Math.exp(-Math.PI), 1e-3);
    const r = simulateState(spring, with_, { setpoint: 0, x0: [1, 0], disturbance: null }, 5);
    expect(r.estimate![0][0]).toBe(0);
    near(r.estimate![0].at(-1)!, r.x[0].at(-1)!, 1e-6);
  });

  it("explique une consigne impossible à suivre et des poids sans solution", () => {
    expect(designState({ ...spring, c: [0, 1] }, { poles: [cx(-2), cx(-3)] }, false, null)).toMatchObject({ ok: false });
    const lost: StateModel = { a: [[1, 0], [0, -1]], b: [0, 1], c: [1, 1], d: 0 };
    expect(designState(lost, { q: [1, 1], r: 1 }, false, null)).toMatchObject({ ok: false });
  });

  it("garantit au moins 60° de marge de phase avec la commande optimale", () => {
    const r = designState(reference[1], { q: [1, 1, 1, 1], r: 1 }, false, null);
    expect(r.ok && statePhaseMargin(reference[1], r.law)!.value).toBeGreaterThan(60);
  });
});
