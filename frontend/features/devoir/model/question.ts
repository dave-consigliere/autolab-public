import type { Problem } from "@/features/apprendre/model/exercises";
import { formulaOf, parseExpr } from "@/shared/lib/engine";

/** Une question écrite par l'enseignant : un énoncé, et une seule réponse. */
export interface Question {
  text: string;
  /** Formule telle qu'elle a été écrite, par exemple « G(s) = 3/(0,8s+1) ». */
  formula: string;
  /** Montrée avec le corrigé. */
  explanation: string;
  reply: NumberReply | ChoiceReply;
}

export interface NumberReply {
  value: number;
  unit: string;
  /** Écart accepté, en %. */
  tolerance: number;
}

export interface ChoiceReply {
  /** Rang du bon choix. */
  right: number;
  choices: string[];
}

export const LIMITS = { text: 600, formula: 120, explanation: 400, unit: 12, choice: 80, choices: 6, tolerance: 50 };

/** Met en forme une formule écrite au clavier. Chaque membre d'une égalité se lit à part. */
export function readFormula(text: string): { ok: true; math: string } | { ok: false; error: string } {
  const sides: string[] = [];
  for (const side of text.split("=")) {
    const r = parseExpr(side, { free: true });
    if (!r.ok) return { ok: false, error: side.trim() ? r.error : "Il manque un côté de l'égalité." };
    sides.push(formulaOf(r.expr));
  }
  return { ok: true, math: sides.join(" = ") };
}

/** Le début de l'énoncé, qui sert de titre. */
export function shorten(text: string, max = 60): string {
  const letters = Array.from(text.replace(/\s+/g, " ").trim());
  return letters.length <= max ? letters.join("") : `${letters.slice(0, max - 1).join("").trimEnd()}…`;
}

/** Le dollar ouvre une formule dans nos textes : celui de l'enseignant reste un dollar. */
const plain = (text: string) => text.replaceAll("$", "＄");

export function questionProblem(q: Question): Problem {
  const formula = q.formula.trim() ? readFormula(q.formula) : null;
  return {
    text: plain(q.text),
    math: formula ? [formula.ok ? formula.math : q.formula] : undefined,
    fields: ["choices" in q.reply
      ? { label: "Votre choix", choices: q.reply.choices, answer: q.reply.right }
      : { label: "Réponse", unit: q.reply.unit || undefined, answer: q.reply.value, tolerance: q.reply.tolerance / 100 }],
    hint: "", solution: q.explanation ? [{ text: plain(q.explanation) }] : [], lab: { form: {}, view: "time" },
  };
}

/* Écriture compacte, pour les liens. */

export const flatQuestion = ({ text, formula, explanation, reply }: Question): unknown[] => [
  text, formula, explanation, "choices" in reply ? [reply.right, reply.choices] : [reply.value, reply.unit, reply.tolerance],
];

const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

export function readQuestion(data: unknown[]): Question | null {
  const [text, formula, explanation, reply] = data;
  if (!isText(text, LIMITS.text) || !text.trim() || !isText(formula, LIMITS.formula) || !isText(explanation, LIMITS.explanation) || !Array.isArray(reply)) return null;
  const [first, second, tolerance] = reply as unknown[];
  if (typeof first !== "number") return null;
  if (Array.isArray(second)) {
    const choices: unknown[] = second;
    if (choices.length < 2 || choices.length > LIMITS.choices || !choices.every((c) => isText(c, LIMITS.choice) && c.trim()) || new Set(choices).size < choices.length || !Number.isInteger(first) || !(first in choices)) return null;
    return { text, formula, explanation, reply: { right: first, choices: choices as string[] } };
  }
  if (!isText(second, LIMITS.unit) || typeof tolerance !== "number" || !(tolerance >= 0 && tolerance <= LIMITS.tolerance)) return null;
  return { text, formula, explanation, reply: { value: first, unit: second, tolerance } };
}
