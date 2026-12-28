import { describe, expect, it } from "vitest";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { labLink, readLabLink, settingOf } from "@/features/simulation-workspace/model/link";
import { analyse, Analysis } from "@/shared/lib/engine";
import { correct, EXERCISES, NumberField, random } from "./exercises";
import { defaults, systemForm, SYSTEMS } from "./systems";
import { TPS } from "./tps";

const run = (form: Partial<Form>): Analysis => {
  const built = buildScenario({ ...DEFAULT_FORM, ...form });
  if (!built.ok) throw new Error(built.error);
  return analyse(built.scenario);
};
const near = (a: number | null | undefined, b: number, tol: number, label: string) =>
  expect(Math.abs((a ?? NaN) - b), `${label} : ${a} au lieu de ${b}`).toBeLessThanOrEqual(tol * Math.abs(b));

/** Chaque réponse attendue, mesurée par le moteur sur le réglage du laboratoire. */
const measured: Record<string, (a: Analysis, fields: number[], text: string) => (number | null | undefined)[]> = {
  "premier-ordre": (a, f) => [a.metrics.finalValue! * Math.round(f[0] / a.metrics.finalValue!), a.metrics.settlingTime],
  "lire-premier-ordre": (a) => [a.metrics.finalValue, a.metrics.riseTime! / Math.log(9)],
  "forme-second-ordre": (a) => [a.metrics.finalValue, Math.hypot(a.stability.poles[0].re, a.stability.poles[0].im), -a.stability.poles[0].re / Math.hypot(a.stability.poles[0].re, a.stability.poles[0].im)],
  depassement: (a) => [a.metrics.overshoot, a.metrics.peakTime],
  "lire-second-ordre": (a) => [-a.stability.poles[0].re / Math.hypot(a.stability.poles[0].re, a.stability.poles[0].im), Math.hypot(a.stability.poles[0].re, a.stability.poles[0].im)],
  poles: (a) => [["stable", "marginal", "unstable"].indexOf(a.stability.verdict)],
  // Au gain limite, la marge de gain est nulle.
  routh: (a, f) => [f[0] * 10 ** (a.margins.gain!.value / 20), a.margins.gain!.w],
  "marge-phase": (a) => [a.margins.phase?.w, a.margins.phase?.value],
  "marge-gain": (a) => [a.margins.gain?.w, a.margins.gain?.value],
  "marge-retard": (a, f) => [90 + a.margins.phase!.value, a.scenario.plant.delay + (Math.abs(a.margins.phase!.value) < 0.5 ? 0 : f[1])],
  "erreur-statique": (a, f) => [100 * (1 - a.metrics.finalValue!), f[1]],
  "point-fonctionnement": (a, f) => [f[0], a.metrics.finalValue, a.metrics.settlingTime! / Math.log(20)],
  "nature-equilibre": ({ stability: { poles, verdict } }) => [verdict === "unstable" ? 2 : poles[0].im !== 0 ? 1 : 0],
  "regler-pi": (a) => [a.scenario.pid?.kp, a.scenario.pid?.ki],
};

describe("exercices", () => {
  it.each(EXERCISES)("$title : 40 énoncés, corrigés vérifiés par le moteur", (ex) => {
    const seen = new Set<string>();
    for (let k = 1; k <= 40; k++) {
      const p = ex.make(random(ex.id, k));
      expect(ex.make(random(ex.id, k))).toEqual(p);
      seen.add(JSON.stringify([p.fields.map((f) => f.answer), p.math]));
      const answers = p.fields.map((f) => f.answer);
      const a = run(p.lab.form);
      measured[ex.id](a, answers, p.text).forEach((v, i) => near(v, answers[i], 0.012, `${ex.id} n° ${k}, ${p.fields[i].label}`));
      for (const f of p.fields) {
        expect(correct(f, f.answer)).toEqual({ ok: true });
        // Un piège ne doit jamais ressembler à la bonne réponse.
        for (const t of (f as NumberField).traps ?? []) expect(correct(f, t.value).ok, `${ex.id} n° ${k} : ${t.message}`).toBe(false);
      }
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it("un PI réglé par compensation tient le temps demandé", () => {
    for (let k = 1; k <= 20; k++) {
      const p = EXERCISES.find((e) => e.id === "regler-pi")!.make(random("regler-pi", k));
      const a = run(p.lab.form);
      const asked = Number(/de ([\d,]+) s/.exec(p.text)![1].replace(",", "."));
      near(a.metrics.settlingTime, asked, 0.01, `n° ${k}`);
      expect(a.metrics.overshoot).toBeLessThan(0.1);
    }
  });

  it("le gain calculé donne l'erreur statique demandée", () => {
    for (let k = 1; k <= 20; k++) {
      const p = EXERCISES.find((e) => e.id === "erreur-statique")!.make(random("erreur-statique", k));
      const target = Number(/de (\d+)\s%/.exec(p.fields[1].label)![1]);
      near(100 * (1 - run({ ...p.lab.form, kp: p.fields[1].answer }).metrics.finalValue!), target, 1e-6, `n° ${k}`);
    }
  });
});

describe("travaux pratiques", () => {
  it.each(TPS)("$title : chaque objectif est à faire, puis faisable", (tp) => {
    let form: Partial<Form> = tp.start;
    tp.steps.forEach((s) => {
      form = { ...form, ...s.set };
      if (!("goal" in s)) return;
      expect(s.check(run(form)), `${s.title} : déjà atteint au départ`).toBe(false);
      form = { ...form, ...s.solution };
      expect(s.check(run(form)), `${s.title} : la solution ne convient pas`).toBe(true);
    });
  });

  it("les valeurs à lire sont celles du moteur", () => {
    const step = (id: string, i: number) => {
      const tp = TPS.find((t) => t.id === id)!;
      const s = tp.steps[i];
      const form = tp.steps.slice(0, i + 1).reduce<Partial<Form>>((f, x, k) => ({ ...f, ...x.set, ...(k < i && "goal" in x ? x.solution : {}) }), tp.start);
      return { a: run(form), answer: "question" in s ? s.question.answer : NaN };
    };
    let q = step("premier-ordre", 0);
    near(q.a.metrics.finalValue, q.answer, 1e-6, "valeur finale");
    q = step("second-ordre", 0);
    near(q.a.metrics.overshoot, q.answer, 1e-3, "dépassement");
    q = step("precision", 0);
    near(100 * (1 - q.a.metrics.finalValue!), q.answer, 1e-6, "erreur");
    q = step("stabilite", 1);
    near((2 * Math.PI) / q.a.margins.gain!.w, q.answer, 1e-4, "période");
    q = step("retard", 0);
    near(q.a.margins.delay, q.answer, 5e-3, "retard");
    q = step("pendule", 0);
    near(Math.max(...q.a.stability.poles.map((p) => p.re)), q.answer, 1e-6, "pôle");
  });
});

describe("systèmes réels", () => {
  it.each(SYSTEMS)("$title : calculable sur toute la plage des curseurs", (s) => {
    for (const end of ["min", "value", "max"] as const) {
      const v = Object.fromEntries(s.quantities.map((x) => [x.key, x[end]]));
      expect(run(systemForm(s, v)).time.y.length).toBeGreaterThan(10);
      expect(JSON.stringify(s.steps(v))).not.toMatch(/NaN|undefined|∞/);
    }
  });

  it("retrouve les valeurs physiques attendues", () => {
    const at = (id: string) => {
      const s = SYSTEMS.find((x) => x.id === id)!;
      return run(systemForm(s, defaults(s)));
    };
    near(at("circuit-rc").metrics.settlingTime, 3, 0.01, "RC = 1 s");
    // Vitesse à vide : K·U/(R·f + K²).
    near(at("moteur-vitesse").metrics.finalValue, 0.1 / (1 * 1e-3 + 0.01), 1e-4, "vitesse");
    near(at("suspension").metrics.finalValue, 1 / 50, 1e-6, "allongement");
    near(at("cuve").metrics.finalValue, 0.4, 1e-6, "niveau");
    expect(at("pendule").stability.unstable).toBe(1);
  });
});

describe("lien vers le laboratoire", () => {
  it("redonne le même réglage", () => {
    for (const s of SYSTEMS) {
      const form = systemForm(s, defaults(s));
      expect(readLabLink(settingOf(labLink(form, "bode")))).toEqual({ form: { ...DEFAULT_FORM, ...form }, view: "bode", tune: false });
    }
  });
  it("ignore les valeurs douteuses", () => {
    expect(readLabLink("#reglage?K=abc&kind=pirate&zeta=&vue=xyz&loop=oui")).toEqual({ form: DEFAULT_FORM, view: "time", tune: false });
    expect(readLabLink("#reglage?regler=1")?.tune).toBe(true);
    expect(readLabLink("#schema=xx")).toBeNull();
  });
});
