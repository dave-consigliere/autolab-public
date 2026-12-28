import { describe, expect, it } from "vitest";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { labLink, readLabLink, settingOf } from "@/features/simulation-workspace/model/link";
import { analyse, analyseSampled, Discretization, loopRadius, Sampling, simulateSampled } from "@/shared/lib/engine";
import { arduinoCode } from "./arduino";
import { advise, comparison, digitalLink, digitalSteps, EXAMPLE, Loop, METHODS, niceBelow, readSampling } from "./digital";

const loopOf = (form: Partial<Form>): Loop => {
  const built = buildScenario({ ...DEFAULT_FORM, loop: true, ...form });
  if (!built.ok) throw new Error(built.error);
  return built.scenario as Loop;
};

/** Exécute la fonction `calculer` du programme, traduite mot à mot en JavaScript. */
function runCode(code: string): (measure: number) => number {
  const globals = code.split("\n").filter((l) => /^(const )?(float|unsigned long) \w+ =/.test(l));
  const body = /float calculer\(float mesure\) \{\n([\s\S]*?)\n\}/.exec(code)![1];
  const js = (s: string) => s.replace(/^(\s*)(const )?(float|bool|unsigned long) /gm, "$1let ");
  return new Function(`const constrain = (v, a, b) => Math.min(b, Math.max(a, v));\n${js(globals.join("\n"))}\nreturn (mesure) => {\n${js(body)}\n};`)() as (m: number) => number;
}

const METHOD_IDS = METHODS.map(([id]) => id);

describe("programme Arduino", () => {
  const forms: [string, Partial<Form>][] = [
    ["P", { kp: 0.8, ki: 0, kd: 0 }],
    ["PI", { kp: 1.5, ki: 2, kd: 0 }],
    ["PD", { kp: 1.5, ki: 0, kd: 0.2 }],
    ["PID", { kp: 0.7, ki: 4, kd: 0.14, tf: 0.03 }],
  ];
  const cases = forms.flatMap(([name, f]) => METHOD_IDS.map((m) => [name, m, f] as const));
  it.each(cases)("%s, %s : calcule la même commande que la simulation", (_, method: Discretization, gains) => {
    for (const antiWindup of [true, false]) {
      const loop = loopOf({ ...gains, saturate: true, umin: -0.2, umax: 0.7, antiWindup, autoDuration: false, duration: 3 });
      const s: Sampling = { period: 0.02, method, late: false };
      const { t, y, u } = simulateSampled(loop, s);
      const compute = runCode(arduinoCode(loop.pid, s, loop.saturation));
      for (let k = 0; k < 80; k++) {
        const i = t.findIndex((v) => Math.abs(v - k * s.period) < 1e-9);
        expect(Math.abs(compute(y[i]) - u![i]), `mesure ${k}`).toBeLessThan(1e-5);
      }
    }
  });

  it("n'écrit que ce qui sert", () => {
    const code = arduinoCode({ kp: 2, ki: 0, kd: 0, tf: 0.05 }, { period: 0.01, method: "tustin", late: false }, null);
    expect(code).toContain("const float KP = 2.0;");
    expect(code).toContain("TE_US = 10000;");
    expect(code).not.toMatch(/KI|KD|TF|erreurAvant|undefined|NaN/);
  });

  it("sort la commande avant de mesurer quand le calcul est lent", () => {
    const code = arduinoCode({ kp: 2, ki: 1, kd: 0, tf: 0.05 }, { period: 0.05, method: "tustin", late: true }, null);
    expect(code.indexOf("appliquer(commande)")).toBeLessThan(code.indexOf("mesure = mesurer()"));
  });
});

describe("conseil de période", () => {
  it.each([["exemple", EXAMPLE], ["oscillant", { kp: 0.667, ki: 4.62, kd: 0.144, tf: 0.03 }], ["avec retard", { ...EXAMPLE, delay: 0.3, ki: 0.6 }]] as [string, Partial<Form>][])(
    "%s : la période conseillée est loin de la limite et change peu la réponse", (_, form) => {
      const loop = loopOf(form);
      const a = analyse(loop);
      for (const method of METHOD_IDS) {
        const { advised, limit, min, max } = advise(a, method, false);
        expect(advised).toBeGreaterThanOrEqual(min);
        expect(advised).toBeLessThan(max);
        if (limit) {
          expect(advised! * 3.9).toBeLessThan(limit);
          expect(loopRadius(loop.plant, loop.pid, { period: limit * 1.02, method, late: false })).toBeGreaterThan(1);
        }
        const d = analyseSampled(loop, { period: advised!, method, late: false });
        expect(d.stable).toBe(true);
        expect(Math.abs(d.phaseMargin!.value - a.margins.phase!.value)).toBeLessThan(16);
      }
    });

  it("ne conseille rien si la boucle continue est instable", () => {
    expect(advise(analyse(loopOf({ kind: "general", numText: "1", denText: "(s+1)^3", kp: 20 })), "tustin", false).advised).toBeNull();
  });

  it("arrondit vers le bas", () => {
    expect([0.0473, 0.2, 1.99, 0.0099, 7].map(niceBelow)).toEqual([0.02, 0.2, 1, 0.005, 5]);
  });
});

describe("page", () => {
  it("le lien redonne le réglage et l'échantillonnage", () => {
    const form = { ...DEFAULT_FORM, ...EXAMPLE };
    const s: Sampling = { period: 0.035, method: "backward", late: true };
    const hash = digitalLink(form, s).replace("/numerique", "");
    expect(readLabLink(hash)?.form).toEqual(form);
    expect(readSampling(hash)).toEqual(s);
    expect(readSampling(settingOf(labLink(form)))).toEqual({ late: false });
    expect(readSampling("#reglage?te=-3&methode=x")).toEqual({ late: false });
  });

  it("les étapes et le tableau ne contiennent aucune valeur manquante", () => {
    for (const method of METHOD_IDS) for (const delay of [0, 0.13]) {
      const loop = loopOf({ kp: 0.7, ki: 2, kd: 0.1, delay });
      const s: Sampling = { period: 0.05, method, late: false };
      const d = analyseSampled(loop, s);
      expect(JSON.stringify([digitalSteps(loop, s, d), comparison(analyse(loop), d)])).not.toMatch(/undefined|NaN|null/);
    }
  });
});
