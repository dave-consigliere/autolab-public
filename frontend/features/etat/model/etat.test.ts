import { describe, expect, it } from "vitest";
import { facts, stateSteps, study } from "./analysis";
import { countPoles, dragged, expand, join, polesText, split, suggestPoles } from "./poles";
import { EXAMPLES, fromTransfer, parseMatrix, readStateLink, resize, setup, Setup, stateLink } from "./system";

const back = (s: Setup) => readStateLink(stateLink(s).replace("/etat", ""));

describe("exemples", () => {
  it.each(EXAMPLES.map((e) => [e.title, e.start] as const))("%s : stable avec chaque réglage proposé", (_, start) => {
    for (const method of ["place", "lqr"] as const) for (const integral of [false, true]) for (const speed of [null, 4]) {
      const s = { ...start, method, integral, speed };
      const st = study(s);
      if (!st.result.ok) throw new Error(st.result.error);
      const { law, time, metrics } = st.result.value;
      expect(law.stability.verdict).toBe("stable");
      expect(Math.abs(time.y.at(-1)! - s.setpoint)).toBeLessThan(0.05 * Math.max(1, ...time.y.map(Math.abs)));
      expect(metrics.settlingTime).not.toBeNull();
      expect(stateSteps(st, st.result.value).length).toBeGreaterThan(3);
    }
  });

  it("nomme le mode caché des deux cuves", () => {
    const [stable, control] = facts(study(EXAMPLES[3].start));
    expect(stable.ok).toBe(true);
    expect(control.ok).toBe(false);
    expect(control.text).toContain("−1");
  });
});

describe("saisie", () => {
  it("lit une matrice collée depuis MATLAB, un tableur ou un tableau Python", () => {
    const m = [[0, 1], [-4, -0.4]];
    expect(parseMatrix("[0 1; -4 -0.4]")).toEqual(m);
    expect(parseMatrix("0\t1\r\n-4\t-0,4\r\n")).toEqual(m);
    expect(parseMatrix("[[0, 1], [-4, -0.4]]")).toEqual(m);
    expect(parseMatrix("[0 1; 2]")).toBeNull();
    expect(parseMatrix("bonjour")).toBeNull();
  });

  it("change l'ordre sans perdre la saisie", () => {
    const s = resize(EXAMPLES[1].start, 3);
    expect(s.model).toEqual({ a: [[0, 1, 0], [-4, -0.4, 0], [0, 0, 0]], b: [0, 1, 0], c: [1, 0, 0], d: 0 });
    expect(resize(s, 2).model).toEqual(EXAMPLES[1].start.model);
  });

  it("refuse avec une raison ce qui n'a pas de modèle d'état", () => {
    expect(fromTransfer({ num: [1, 0], den: [1] })).toMatchObject({ ok: false });
    expect(fromTransfer({ num: [2], den: [1] })).toMatchObject({ ok: false });
    expect(fromTransfer({ num: [1], den: [1, 0, 0, 0, 0, 0, 0, 1] })).toMatchObject({ ok: false });
  });

  it("explique une matrice B ou C nulle", () => {
    const { a } = EXAMPLES[1].start.model;
    for (const m of [{ a, b: [0, 0], c: [1, 0], d: 0 }, { a, b: [0, 1], c: [0, 0], d: 0 }]) expect(study(setup(m)).result.ok).toBe(false);
  });
});

describe("pôles", () => {
  it("propose le bon nombre de pôles stables", () => {
    for (let k = 0; k < 8; k++) {
      const p = suggestPoles([{ re: 2, im: 0 }, { re: -1, im: 0 }], k);
      expect(countPoles(p)).toBe(k);
      expect(expand(p).every((q) => q.re < 0)).toBe(true);
    }
  });

  it("sépare et réunit sans changer leur nombre", () => {
    const start = [{ pair: true, re: -2, im: 2 }, { pair: false, re: -5, im: 0 }];
    const apart = split(start, 0);
    expect(apart.map((p) => p.pair)).toEqual([false, false, false]);
    expect(countPoles(join(apart, 0))).toBe(3);
  });

  it("colle une paire à l'axe réel et garde un pôle réel dessus", () => {
    expect(dragged({ pair: true, re: -1, im: 1 }, { x: -2.03, y: -0.05 }, 10)).toEqual({ pair: true, re: -2, im: 0 });
    expect(dragged({ pair: false, re: -1, im: 0 }, { x: -2.03, y: 3 }, 10)).toEqual({ pair: false, re: -2, im: 0 });
  });

  it("écrit chaque paire une fois", () => expect(polesText([{ re: -3, im: 2 }, { re: -3, im: -2 }, { re: -1, im: 0 }])).toBe("−1 ; −3 ± 2j"));
});

describe("lien de partage", () => {
  it.each(EXAMPLES.map((e) => [e.title, e.start] as const))("%s", (_, s) => expect(back(s)).toEqual(s));
  it("garde tout le réglage", () => {
    const s: Setup = { ...EXAMPLES[1].start, poles: [{ pair: true, re: -2, im: 3 }, { pair: false, re: -5, im: 0 }], integral: true, speed: 6, setpoint: 0, x0: [1, -0.5], disturbance: -2 };
    expect(back(s)).toEqual(s);
    const optimal: Setup = { ...s, method: "lqr", q: [10, 0, 3], r: 0.01, poles: null };
    expect(back(optimal)).toEqual(optimal);
  });
  it("ignore un lien abîmé", () => {
    expect(readStateLink("#modele?a=0,1;1&b=1&c=1")).toBeNull();
    expect(readStateLink("#modele?a=1&b=1&c=1&r=-3&q=1,1&poles=x&observateur=-2")).toEqual(setup({ a: [[1]], b: [1], c: [1], d: 0 }));
  });
});
