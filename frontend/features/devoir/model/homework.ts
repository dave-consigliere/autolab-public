import { AnswerField, correct, Exercise, EXERCISES, Feedback, Problem, random } from "@/features/apprendre/model/exercises";
import { readNumber } from "@/shared/lib/number";
import { flatQuestion, Question, questionProblem, readQuestion, shorten } from "./question";

export interface Item {
  /** Identifiant de l'exercice, ou empreinte de la question. */
  id: string;
  points: number;
  /** Question écrite par l'enseignant. */
  question?: Question;
}

/** Ce que l'enseignant prépare. Tout tient dans le lien. */
export interface Homework {
  title: string;
  items: Item[];
  /** Tirage des valeurs. */
  number: number;
  /** Chaque étudiant reçoit ses propres valeurs, tirées de son nom. */
  own: boolean;
  /** Le corrigé s'affiche une fois la copie rendue. */
  reveal: boolean;
}

/** Ce que l'étudiant rend : ses réponses telles qu'il les a écrites. La note se recalcule à la lecture. */
export interface Copy {
  homework: Homework;
  name: string;
  /** Réponses, par exercice puis par question. */
  answers: string[][];
  /** Heure de la remise, en minutes depuis 1970. */
  at: number;
}

export const MAX_POINTS = 100;
export const MAX_NUMBER = 1e6;
const MAX_TITLE = 80;
const MAX_NAME = 60;
const MAX_ANSWER = 24;

const exerciseOf = (id: string): Exercise => EXERCISES.find((e) => e.id === id)!;
export const titleOf = (i: Item): string => (i.question ? shorten(i.question.text) : exerciseOf(i.id).title);
/** Au-dessus de l'énoncé, qui dit déjà la question. */
export const headingOf = (i: Item): string => (i.question ? "Question" : exerciseOf(i.id).title);
export const questionItem = (question: Question, points: number): Item => ({ id: `q:${digest(JSON.stringify(flatQuestion(question))).toString(36)}`, points, question });
export const total = (h: Homework): number => h.items.reduce((sum, i) => sum + i.points, 0);

/** « Awa  OUÉDRAOGO » et « awa ouedraogo » sont la même personne. */
export const personKey = (name: string): string => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function digest(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Les énoncés d'un étudiant. Le tirage diffère de celui des exercices libres : leur corrigé n'aide pas. */
export function problems(h: Homework, name: string): Problem[] {
  const number = h.own ? digest(`${h.number}:${personKey(name)}`) % MAX_NUMBER : h.number;
  return h.items.map(({ id, question }) => (question ? questionProblem(question) : exerciseOf(id).make(random(`devoir:${id}`, number))));
}

/* ------------------------------------------------------------------ Liens */

const pack = (data: unknown): string => {
  const text = JSON.stringify(data);
  const bytes = new TextEncoder().encode(digest(text).toString(36).slice(-4).padStart(4, "0") + text);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Rend undefined si le lien a été coupé ou abîmé. */
const unpack = (code: string): unknown => {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const all = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const text = all.slice(4);
    return digest(text).toString(36).slice(-4).padStart(4, "0") === all.slice(0, 4) ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
};

const flat = (h: Homework) => [1, h.title.trim().slice(0, MAX_TITLE), h.items.map((i) => (i.question ? ["", i.points, ...flatQuestion(i.question)] : [i.id, i.points])), h.number, h.own ? 1 : 0, h.reveal ? 1 : 0];

function readHomework(data: unknown): Homework | null {
  if (!Array.isArray(data) || data[0] !== 1) return null;
  const [, title, list, number, own, reveal] = data as unknown[];
  if (typeof title !== "string" || !Array.isArray(list) || !Number.isInteger(number) || (number as number) < 0 || (number as number) > MAX_NUMBER) return null;
  const items: Item[] = [];
  for (const entry of list as unknown[]) {
    if (!Array.isArray(entry)) return null;
    const [id, points, ...rest] = entry as unknown[];
    if (typeof points !== "number" || !(points > 0 && points <= MAX_POINTS)) return null;
    if (id === "") {
      const question = readQuestion(rest);
      const item = question && questionItem(question, points);
      if (!item || items.some((i) => i.id === item.id)) return null;
      items.push(item);
      continue;
    }
    if (!EXERCISES.some((e) => e.id === id) || items.some((i) => i.id === id)) return null;
    items.push({ id: id as string, points });
  }
  return { title: title.slice(0, MAX_TITLE), items, number: number as number, own: own === 1, reveal: reveal === 1 };
}

export const encodeHomework = (h: Homework): string => pack(flat(h));
/** Lit un devoir, même sans exercice : c'est le cas d'un brouillon. */
export const decodeHomework = (code: string): Homework | null => readHomework(unpack(code));

/** Une copie n'emporte que le début des questions : l'énoncé entier doublerait la longueur de son lien. */
const slim = (h: Homework): Homework => ({ ...h, items: h.items.map((i) => (i.question ? questionItem({ ...i.question, text: shorten(i.question.text), formula: "", explanation: "" }, i.points) : i)) });
export const encodeCopy = (c: Copy): string => pack([flat(slim(c.homework)), c.name.trim().slice(0, MAX_NAME), c.answers.map((a) => a.map((v) => v.trim().slice(0, MAX_ANSWER))), c.at]);

export function decodeCopy(code: string): Copy | null {
  const data = unpack(code);
  if (!Array.isArray(data)) return null;
  const homework = readHomework(data[0]);
  const [, name, answers, at] = data as unknown[];
  if (!homework?.items.length || typeof name !== "string" || !personKey(name) || !Array.isArray(answers) || !Number.isInteger(at)) return null;
  const expected = problems(homework, name);
  if (answers.length !== expected.length) return null;
  const sound = answers.every((a: unknown, i) => Array.isArray(a) && a.length === expected[i].fields.length && a.every((v) => typeof v === "string"));
  return sound ? { homework, name: name.slice(0, MAX_NAME), answers: answers as string[][], at: at as number } : null;
}

export const homeworkLink = (h: Homework) => `/devoir#d=${encodeHomework(h)}`;
export const copyLink = (c: Copy) => `/enseignant#copie=${encodeCopy(c)}`;
/** Le devoir contenu dans l'adresse de la page. */
export const homeworkCode = (hash: string): string | null => /^#d=([\w-]+)$/.exec(hash)?.[1] ?? null;

/** Toutes les copies d'un texte collé : une conversation entière convient. */
export const copyCodes = (text: string): string[] => [...new Set([...text.matchAll(/#copie=([\w-]+)/g)].map((m) => m[1]))];

/** Les questions de l'enseignant, gardées d'un devoir à l'autre. */
export const encodeQuestions = (list: Question[]): string => (list.length ? pack(list.map(flatQuestion)) : "");
export function decodeQuestions(code: string): Question[] {
  const data = unpack(code);
  return Array.isArray(data) ? data.flatMap((q: unknown) => (Array.isArray(q) ? readQuestion(q) ?? [] : [])) : [];
}

/* ------------------------------------------------------------------ Correction */

export interface Mark {
  field: AnswerField;
  /** Réponse écrite, vide si l'étudiant n'a pas répondu. */
  given: string;
  /** Null sans réponse. */
  feedback: Feedback | null;
}

export interface Grade {
  copy: Copy;
  /** Points et questions de chaque exercice. */
  items: { points: number; marks: Mark[] }[];
  points: number;
}

export function grade(copy: Copy): Grade {
  const { homework, name, answers } = copy;
  const items = problems(homework, name).map((p, i) => {
    const marks = p.fields.map((field, k): Mark => {
      const given = answers[i][k].trim();
      const v = readNumber(given);
      return { field, given, feedback: !given ? null : v === null ? { ok: false, message: "Ce n’est pas un nombre." } : correct(field, v) };
    });
    // Les questions d'un même exercice comptent autant.
    return { points: (homework.items[i].points * marks.filter((m) => m.feedback?.ok).length) / marks.length, marks };
  });
  return { copy, items, points: items.reduce((sum, i) => sum + i.points, 0) };
}

/** Range les copies reçues. Une nouvelle remise du même étudiant remplace la précédente. */
export function collect(known: Copy[], received: Copy[]): { copies: Copy[]; added: number; replaced: number } {
  const key = (c: Copy) => `${encodeHomework(slim(c.homework))}/${personKey(c.name)}`;
  const byKey = new Map(known.map((c) => [key(c), c]));
  let [added, replaced] = [0, 0];
  for (const c of received) {
    const old = byKey.get(key(c));
    if (!old) added++;
    else if (c.at > old.at) replaced++;
    else continue;
    byKey.set(key(c), c);
  }
  return { copies: [...byKey.values()], added, replaced };
}

export interface QuestionStats {
  /** Vide pour une question de l'enseignant : l'intitulé suffit. */
  exercise: string;
  label: string;
  /** Copies justes. */
  right: number;
  blank: number;
  /** Erreurs reconnues, la plus fréquente d'abord. */
  mistakes: { message: string; count: number }[];
}

/** Ce que la classe a réussi, question par question. */
export function questionStats(grades: Grade[]): QuestionStats[] {
  if (!grades.length) return [];
  return grades[0].copy.homework.items.flatMap((item, i) => grades[0].items[i].marks.map((first, k) => {
    const marks = grades.map((g) => g.items[i].marks[k]);
    const mistakes = new Map<string, { message: string; count: number }>();
    for (const { field, given, feedback } of marks) {
      if (!feedback || feedback.ok) continue;
      const choice = "choices" in field ? field.choices[Number(given)] : undefined;
      // Avec des valeurs différentes, la même erreur garde le même rang.
      const kind = choice ?? (feedback.trap === undefined ? null : String(feedback.trap));
      if (kind === null) continue;
      const entry = mistakes.get(kind) ?? { message: choice ? `Réponse donnée : « ${choice} ».` : feedback.message, count: 0 };
      entry.count++;
      mistakes.set(kind, entry);
    }
    return {
      exercise: item.question ? "" : titleOf(item), label: item.question ? titleOf(item) : first.field.label,
      right: marks.filter((m) => m.feedback?.ok).length, blank: marks.filter((m) => !m.feedback).length,
      mistakes: [...mistakes.values()].sort((a, b) => b.count - a.count),
    };
  }));
}

const decimal = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** Notes au format d'Excel en français : points-virgules et virgules décimales. */
export function classCsv(grades: Grade[]): string {
  if (!grades.length) return "";
  const { homework } = grades[0].copy;
  // Un nom qui commence par « = » serait lu comme une formule.
  const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
  const header = ["Nom", "Remise", ...homework.items.map((i) => `${titleOf(i)} (${decimal(i.points)})`), `Note (${decimal(total(homework))})`].map(cell);
  const rows = grades.map((g) => [
    cell(g.copy.name), cell(new Date(g.copy.at * 60000).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })), ...g.items.map((i) => decimal(i.points)), decimal(g.points),
  ]);
  return "\ufeff" + [header, ...rows].map((r) => r.join(";")).join("\r\n") + "\r\n";
}
