import { describe, expect, it } from "vitest";
import { buildScenario, DEFAULT_FORM } from "@/features/simulation-workspace/model/form";
import { analyse, identify } from "@/shared/lib/engine";
import { modelForm } from "./model";
import { SAMPLES } from "./samples";
import { guess, readTable, toRecord } from "./table";

const table = (text: string) => {
  const r = readTable(text);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const record = (text: string) => {
  const t = table(text);
  const r = toRecord(t, guess(t));
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe("lecture d’un fichier de mesures", () => {
  it.each([
    ["point-virgule et virgule décimale", "Temps;Commande;Sortie\n0;1;0,5\n0,1;1;0,75\n"],
    ["virgule et point décimal", "time,u,y\n0,1,0.5\n0.1,1,0.75\n"],
    ["tabulations d’un tableur", "t\tu\ty\n0\t1\t0,5\n0,1\t1\t0,75\n"],
    ["espaces, sans titre", "0 1 0,5\n0,1 1 0,75\n"],
    ["guillemets, retours Windows et commentaires", "\ufeff# essai 3\r\n\"t\",\"u\",\"y\"\r\n\"0\",\"1\",\"0.5\"\r\n\"0.1\",\"1\",\"0.75\"\r\n"],
  ])("%s", (_, text) => {
    expect(table(text).columns).toEqual([[0, 0.1], [1, 1], [0.5, 0.75]]);
  });

  it("écarte les lignes abîmées et le dit", () => {
    const t = table("t;y\n0;1\n1;erreur\n2;3\n");
    expect(t.columns).toEqual([[0, 2], [1, 3]]);
    expect(t.skipped).toBe(1);
  });

  it.each([["", "vide"], ["bonjour\nmonde", "Aucune colonne"], ["y\n1\n2", "Une seule colonne"], ["PK\u0003\u0004\u0000", "Excel"]])("explique ce qui ne va pas : %j", (text, message) => {
    const r = readTable(text);
    expect(!r.ok && r.error).toContain(message);
  });

  it("reconnaît les colonnes par leur titre, dans le désordre", () => {
    expect(guess(table("Vitesse (rad/s);Temps (ms);Tension (V)\n1;0;5\n2;10;5\n4;20;5\n"))).toMatchObject({ time: 1, input: 2, output: 0, unit: "ms" });
    expect(guess(table("Temps (s),Sortie,Commande\n0,0,1\n1,2,1\n"))).toMatchObject({ time: 0, output: 1, input: 2 });
  });

  it("reconnaît la commande sans titre : elle prend peu de valeurs", () => {
    expect(guess(table("0;0,1;5\n1;0,4;5\n2;0,7;5\n3;0,9;5\n"))).toMatchObject({ time: 0, input: 2, output: 1 });
  });

  it("accepte un fichier sans commande et une période fixe", () => {
    const t = table("t;y\n0;0\n1;2\n2;3\n");
    const s = guess(t);
    expect(s.input).toBeNull();
    const r = toRecord(t, { ...s, time: null, period: 0.5, stepAt: 0.5, amplitude: 4 });
    expect(r.ok && r.value).toEqual({ t: [0, 0.5, 1], u: [0, 4, 4], y: [0, 2, 3] });
  });

  it("compte le temps depuis le début, en secondes, et garde la partie choisie", () => {
    const t = table("millis;pwm;vitesse\n5000;0;1\n5100;0;1\n5200;9;2\n5300;9;4\n");
    const r = toRecord(t, { ...guess(t), from: 0.1, to: 0.2 });
    expect(r.ok && r.value.t.map((v) => Number(v.toFixed(6)))).toEqual([0.1, 0.2]);
    expect(r.ok && r.value.u).toEqual([0, 9]);
  });

  it("lit des heures", () => {
    expect(record("Heure;Température\n12:30:05;20\n12:30:15;21\n12:31:05;23\n").t).toEqual([0, 10, 60]);
  });

  it("refuse une colonne de temps qui recule", () => {
    const t = table("a;b\n3;1\n1;2\n2;5\n0;6\n");
    expect(toRecord(t, { ...guess(t), time: 0, output: 1 }).ok).toBe(false);
  });
});

describe("du fichier au laboratoire", () => {
  it.each([["moteur", "first", 8.2], ["four", "first", 2.4], ["suspension", "second", 1.6]])("exemple « %s »", (id, kind, gain) => {
    const r = identify(record(SAMPLES.find((s) => s.id === id)!.csv()));
    expect(r.best).toBe(kind);
    const m = r.models[r.best];
    expect(Math.abs(m.K / gain - 1)).toBeLessThan(0.02);
    expect(m.fit).toBeGreaterThan(90);
    expect(r.warnings).toEqual([]);
    const built = buildScenario({ ...DEFAULT_FORM, ...modelForm(m) });
    expect(built.ok && built.scenario.plant.delay).toBeCloseTo(m.delay, 2);
  });

  it("relit les données exportées par le laboratoire", () => {
    const built = buildScenario({ ...DEFAULT_FORM, loop: true, kp: 1, ki: 1 });
    if (!built.ok) throw new Error(built.error);
    const { t, y, u } = analyse(built.scenario).time;
    const text = "\ufeffTemps (s),Sortie,Commande\n" + t.map((v, i) => [v, y[i], u![i]].join(",")).join("\n");
    const { best, models } = identify(record(text));
    expect(best).toBe("second");
    expect(models.second.wn).toBeCloseTo(5, 1);
    expect(models.second.zeta).toBeCloseTo(0.4, 1);
    expect(models.second.K).toBeCloseTo(2, 1);
  });
});
