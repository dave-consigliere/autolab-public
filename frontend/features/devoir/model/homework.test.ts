import { describe, expect, it } from "vitest";
import { EXERCISES, NumberField } from "@/features/apprendre/model/exercises";
import { classCsv, collect, Copy, copyCodes, copyLink, decodeCopy, decodeHomework, encodeCopy, encodeHomework, grade, Homework, homeworkCode, homeworkLink, personKey, problems, questionStats, total } from "./homework";

const H: Homework = { title: "Contrôle n° 1 : réponse", items: [{ id: "premier-ordre", points: 8 }, { id: "poles", points: 4 }, { id: "depassement", points: 8 }], number: 4821, own: false, reveal: true };
const right = (h: Homework, name: string) => problems(h, name).map((p) => p.fields.map((f) => String(f.answer).replace(".", ",")));
const copy = (name: string, answers?: string[][], h = H, at = 100): Copy => ({ homework: h, name, answers: answers ?? right(h, name), at });

describe("liens", () => {
  it("un devoir et une copie se relisent à l'identique", () => {
    expect(decodeHomework(encodeHomework(H))).toEqual(H);
    expect(decodeHomework(homeworkCode(homeworkLink(H).slice("/devoir".length))!)).toEqual(H);
    const c = copy("Awa Ouédraogo 🇧🇫");
    expect(decodeCopy(encodeCopy(c))).toEqual(c);
  });
  it("un devoir avec tous les exercices et sa copie tiennent dans un message", () => {
    const all = { ...H, items: EXERCISES.map((e) => ({ id: e.id, points: 2 })) };
    expect(homeworkLink(all).length).toBeLessThan(700);
    expect(copyLink(copy("Un nom assez long pour être vrai", undefined, all)).length).toBeLessThan(1700);
  });
  it("un lien coupé ou modifié est refusé", () => {
    const [h, c] = [encodeHomework(H), encodeCopy(copy("Awa"))];
    for (const cut of [1, 2, 3, 4, 10]) {
      expect(decodeHomework(h.slice(0, -cut))).toBeNull();
      expect(decodeCopy(c.slice(0, -cut))).toBeNull();
    }
    expect(decodeHomework("")).toBeNull();
    expect(decodeCopy(h)).toBeNull();
    expect(decodeHomework(encodeHomework({ ...H, items: [{ id: "inconnu", points: 2 }] }))).toBeNull();
    expect(decodeHomework(encodeHomework({ ...H, items: [{ id: "poles", points: -2 }] }))).toBeNull();
    expect(decodeCopy(encodeCopy(copy("Awa", [["1"]])))).toBeNull();
  });
  it("retrouve les copies dans une conversation", () => {
    const [a, b] = ["Awa", "Issa"].map((n) => copy(n));
    const text = `28/12 14:02 - Awa : Bonjour https://exemple.app${copyLink(a)}\nMerci\n(https://exemple.app${copyLink(b)}).\nhttps://exemple.app${copyLink(a)}`;
    expect(copyCodes(text).map((x) => decodeCopy(x)?.name)).toEqual(["Awa", "Issa"]);
  });
});

describe("valeurs", () => {
  it("les mêmes pour tous, ou propres à chaque nom", () => {
    expect(problems(H, "Awa")).toEqual(problems(H, "Issa"));
    const own = { ...H, own: true };
    expect(problems(own, "Awa OUÉDRAOGO")).toEqual(problems(own, " awa  ouedraogo"));
    const seen = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(problems(own, `Étudiant ${i}`).map((p) => p.math))));
    expect(seen.size).toBeGreaterThan(24);
  });
  it("lit les noms sans accents ni casse, dans toutes les écritures", () => {
    expect(personKey("  Jean-Émile  N'DIAYE ")).toBe("jean emile n diaye");
    expect(personKey("محمد")).not.toBe("");
  });
});

describe("correction", () => {
  it("note chaque question, et distingue une absence de réponse", () => {
    expect(grade(copy("Awa")).points).toBe(total(H));
    const partial = right(H, "Awa");
    partial[0][1] = "";
    partial[2] = ["abc", "0"];
    const g = grade(copy("Awa", partial));
    expect(g.items.map((i) => i.points)).toEqual([4, 4, 0]);
    expect(g.items[0].marks[1].feedback).toBeNull();
    expect(g.items[2].marks[0].feedback).toMatchObject({ ok: false });
  });
  it.each(EXERCISES)("$title : une copie juste a tous les points", (e) => {
    for (let k = 0; k < 20; k++) expect(grade(copy(`É${k}`, undefined, { ...H, own: true, items: [{ id: e.id, points: 5 }] })).points).toBe(5);
  });
  it("garde la dernière remise de chaque étudiant", () => {
    const first = collect([], [copy("Awa"), copy("Issa")]);
    expect(first).toMatchObject({ added: 2, replaced: 0 });
    const again = collect(first.copies, [copy("AWA", undefined, H, 200), copy("Issa", undefined, H, 50), copy("Issa", undefined, { ...H, number: 5 })]);
    expect(again).toMatchObject({ added: 1, replaced: 1 });
    expect(again.copies.map((c) => c.at)).toEqual([200, 100, 100]);
  });
  it("compte les erreurs classiques, même avec des valeurs différentes", () => {
    const own = { ...H, own: true };
    const names = ["Awa", "Issa", "Fatou", "Paul"];
    const grades = names.map((name, i) => {
      const answers = right(own, name);
      const field = problems(own, name)[0].fields[1] as NumberField;
      if (i < 2) answers[0][1] = String(field.traps![0].value);
      if (i === 2) answers[0][1] = "";
      return grade(copy(name, answers, own));
    });
    const stats = questionStats(grades);
    expect(stats).toHaveLength(5);
    expect(stats[1]).toMatchObject({ right: 1, blank: 1, mistakes: [{ count: 2, message: expect.stringContaining("63 %") }] });
    expect(stats[0]).toMatchObject({ right: 4, blank: 0, mistakes: [] });
  });
  it("nomme le mauvais choix le plus fréquent", () => {
    const answers = right(H, "Awa");
    const wrong = (Number(answers[1][0]) + 1) % 3;
    answers[1][0] = String(wrong);
    const field = problems(H, "Awa")[1].fields[0];
    expect(questionStats([grade(copy("Awa", answers))])[2].mistakes[0].message).toContain("choices" in field ? field.choices[wrong] : "?");
  });
  it("exporte des notes lisibles par Excel, sans formule cachée", () => {
    const partial = right(H, "x");
    partial[0][1] = "";
    const lines = classCsv([grade(copy('=HYPERLINK("x")', partial))]).split("\r\n");
    expect(lines[0]).toContain('"Note (20)"');
    expect(lines[1]).toMatch(/^"'=HYPERLINK\(""x""\)";".*";4;4;8;16$/);
  });
});
