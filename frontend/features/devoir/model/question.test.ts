import { describe, expect, it } from "vitest";
import { Copy, copyLink, decodeCopy, decodeHomework, decodeQuestions, encodeCopy, encodeHomework, encodeQuestions, collect, grade, headingOf, Homework, homeworkLink, problems, questionItem, questionStats, titleOf } from "./homework";
import { Question, readFormula, shorten } from "./question";

const NUMBER: Question = { text: "Quelle est la constante de temps ?\nDonnez-la en secondes.", formula: "G(s) = 3/(0,8s+1)", explanation: "Coefficient de s.", reply: { value: 0.8, unit: "s", tolerance: 5 } };
const CHOICE: Question = { text: "Un intégrateur dans la boucle annule…", formula: "", explanation: "", reply: { right: 1, choices: ["le retard", "l’erreur statique", "le bruit"] } };
const H: Homework = { title: "Mixte", items: [questionItem(NUMBER, 4), { id: "poles", points: 2 }, questionItem(CHOICE, 3)], number: 77, own: false, reveal: true };
const copy = (name: string, a: string, c: string): Copy => ({ homework: H, name, answers: [[a], [String(problems(H, name)[1].fields[0].answer)], [c]], at: 10 });

describe("formules écrites au clavier", () => {
  it.each([
    ["G(s) = 3/(0,8s+1)", "G(s) = {3|0,8 s + 1}"],
    ["H(p)=K/(tau*p+1)", "H(p) = {K|τ·p + 1}"],
    ["y(t) = 1 - exp(-t/2)", "y(t) = 1 − e^{−{t|2}}"],
    ["10/(s(s+2))", "{10|s·(s + 2)}"],
    ["wn^2/(s²+2*zeta*omega_n*s+ω_n^2)", "{w_{n}^{2}|s^{2} + 2 ζ·ω_{n}·s + ω_{n}^{2}}"],
    ["x = y", "x = y"],
  ])("%s", (text, math) => expect(readFormula(text)).toEqual({ ok: true, math }));
  it("dit ce qui ne se lit pas", () => {
    for (const bad of ["3/(s+1", "G(s) =", "= 3", "a ? b"]) expect(readFormula(bad).ok, bad).toBe(false);
  });
});

describe("questions de l’enseignant", () => {
  it("voyagent dans le lien du devoir", () => {
    expect(decodeHomework(encodeHomework(H))).toEqual(H);
    expect(problems(H, "Awa")[0].math).toEqual(["G(s) = {3|0,8 s + 1}"]);
    expect(H.items.map(headingOf)).toEqual(["Question", "Stable ou instable ?", "Question"]);
  });
  it("se gardent d’un devoir à l’autre", () => {
    expect(decodeQuestions(encodeQuestions([NUMBER, CHOICE]))).toEqual([NUMBER, CHOICE]);
    expect(decodeQuestions("abc")).toEqual([]);
  });
  it("se corrigent avec l’écart choisi", () => {
    expect(grade(copy("Awa", "0,83", "1")).points).toBe(9);
    expect(grade(copy("Awa", "0,85", "0")).points).toBe(2);
    expect(grade(copy("Awa", "", "")).items[0].marks[0].feedback).toBeNull();
  });
  it("la copie reste courte, et se corrige pareil", () => {
    const long: Homework = { ...H, items: Array.from({ length: 8 }, (_, i) => questionItem({ ...NUMBER, text: `${i} ${"énoncé très détaillé ".repeat(28)}`, explanation: "x".repeat(400) }, 1)) };
    const c: Copy = { homework: long, name: "Awa", answers: Array(8).fill(["0,8"]), at: 1 };
    expect(copyLink(c).length).toBeLessThan(1500);
    expect(homeworkLink(long).length).toBeLessThan(16000);
    const read = decodeCopy(encodeCopy(c))!;
    expect(grade(read).points).toBe(8);
    expect(collect([c], [read])).toMatchObject({ added: 0, replaced: 0 });
  });
  it("apparaissent sous leur énoncé dans le bilan de la classe", () => {
    const stats = questionStats([copy("Awa", "3", "0"), copy("Issa", "0,8", "0")].map((c) => grade(decodeCopy(encodeCopy(c))!)));
    expect(stats[0]).toMatchObject({ exercise: "", label: titleOf(H.items[0]), right: 1 });
    expect(stats[2].mistakes).toEqual([{ message: "Réponse donnée : « le retard ».", count: 2 }]);
  });
  it("sont refusées si le lien contient n’importe quoi", () => {
    const broken = (reply: unknown, text = "Q") => decodeHomework(encodeHomework({ ...H, items: [questionItem({ ...CHOICE, text, reply: reply as Question["reply"] }, 1)] }));
    expect(broken(CHOICE.reply)).not.toBeNull();
    expect(broken({ right: 3, choices: ["a", "b"] })).toBeNull();
    expect(broken({ right: 0, choices: ["a", "a"] })).toBeNull();
    expect(broken({ right: 0, choices: ["a"] })).toBeNull();
    expect(broken({ value: 1, unit: "s", tolerance: 80 })).toBeNull();
    expect(broken(CHOICE.reply, " ")).toBeNull();
  });
  it("un dollar reste un dollar, un long énoncé se coupe proprement", () => {
    expect(problems({ ...H, items: [questionItem({ ...NUMBER, text: "Coût : 5 $ ou 6 $ ?" }, 1)] }, "")[0].text).not.toContain("$");
    expect(shorten("é".repeat(80))).toHaveLength(60);
    expect(shorten(shorten("mot ".repeat(40)))).toBe(shorten("mot ".repeat(40)));
  });
});
