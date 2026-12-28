import type { StepRecord } from "@/shared/lib/engine";

export interface Table {
  /** Titre de chaque colonne, du fichier ou à défaut « Colonne 1 ». */
  header: string[];
  /** Valeurs rangées par colonne. */
  columns: number[][];
  /** Lignes illisibles, laissées de côté. */
  skipped: number;
}

export type Read<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

/** Un nombre avec point ou virgule, ou une heure comme 12:30:05, rendue en secondes. */
function cell(text: string): number {
  const clean = text.trim().replace(/^"(.*)"$/, "$1").trim().replace("−", "-");
  const clock = /^(\d+):(\d\d)(?::(\d\d(?:[.,]\d+)?))?$/.exec(clean);
  if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number((clock[3] ?? "0").replace(",", "."));
  return clean === "" ? NaN : Number(clean.replace(",", "."));
}

/** Séparateur de colonnes. La virgule peut aussi être une décimale : elle est essayée en dernier. */
function splitter(lines: string[]): (line: string) => string[] {
  const often = (s: string) => lines.filter((l) => l.includes(s)).length > lines.length / 2;
  if (often(";")) return (l) => l.split(";");
  if (often("\t")) return (l) => l.split("\t");
  const spaced = lines.filter((l) => {
    const parts = l.trim().split(/\s+/);
    return parts.length > 1 && parts.every((p) => Number.isFinite(cell(p)));
  });
  if (spaced.length > lines.length / 2) return (l) => l.trim().split(/\s+/);
  return (l) => l.split(",");
}

export function readTable(text: string): Read<Table> {
  const lines = text.replace(/^\ufeff/, "").split(/\r\n|\n|\r/).filter((l) => l.trim() !== "" && !/^\s*(#|%|\/\/|sep=)/i.test(l));
  if (lines.length === 0) return fail("Ce fichier est vide.");
  if (text.includes("\u0000") || text.startsWith("PK")) return fail("Ce fichier n’est pas du texte. Dans Excel, choisissez « Enregistrer sous », puis CSV.");
  const split = splitter(lines);
  const rows = lines.map((l) => split(l));
  const numbers = rows.map((r) => r.map(cell));
  const filled = (r: number[]) => r.filter(Number.isFinite).length;
  const first = numbers.findIndex((r) => filled(r) >= 2);
  if (first < 0) {
    return fail(numbers.some((r) => filled(r) === 1)
      ? "Une seule colonne de nombres a été trouvée. Il faut au moins le temps et la mesure."
      : "Aucune colonne de nombres n’a été trouvée dans ce fichier.");
  }
  const width = numbers[first].length;
  const usable = Array.from({ length: width }, (_, c) => c).filter((c) => Number.isFinite(numbers[first][c]));
  const titles = first > 0 ? rows[first - 1] : [];
  const kept = numbers.slice(first).filter((r) => usable.every((c) => Number.isFinite(r[c])));
  return {
    ok: true,
    value: {
      header: usable.map((c, i) => titles[c]?.trim().replace(/^"(.*)"$/, "$1") || `Colonne ${i + 1}`),
      columns: usable.map((c) => kept.map((r) => r[c])),
      skipped: numbers.length - first - kept.length,
    },
  };
}

export const UNITS = [["s", "secondes", 1], ["ms", "millisecondes", 1e-3], ["µs", "microsecondes", 1e-6], ["min", "minutes", 60]] as const;
export type Unit = (typeof UNITS)[number][0];

/** Rôle des colonnes et partie étudiée. `null` : le fichier n'a pas cette colonne. */
export interface Settings {
  time: number | null;
  unit: Unit;
  /** Période d'échantillonnage en secondes, sans colonne de temps. */
  period: number;
  input: number | null;
  /** Échelon appliqué, sans colonne de commande. */
  amplitude: number;
  stepAt: number;
  output: number;
  /** Partie étudiée, en secondes depuis le début du fichier. */
  from: number;
  to: number | null;
}

const NAMES = {
  time: /^(t|tps|temps|time|date|heure|timestamp|millis|micros)\b/i,
  input: /^(u|cmd|commande|command|entr[ée]e|input|tension|voltage|pwm|puissance|control|in)\b/i,
  output: /^(y|sortie|output|mesure|measure|vitesse|speed|position|angle|temp[ée]rature|niveau|pression|d[ée]bit|out)\b/i,
};

/** Devine le rôle des colonnes d'après leur titre, puis d'après leurs valeurs. */
export function guess({ header, columns }: Table): Settings {
  const named = (re: RegExp, taken: (number | null)[]) => {
    const i = header.findIndex((h, c) => re.test(h) && !taken.includes(c));
    return i < 0 ? null : i;
  };
  const rising = (v: number[]) => v.every((x, i) => i === 0 || x > v[i - 1]);
  const firstRising = columns.findIndex(rising);
  const time = named(NAMES.time, []) ?? (firstRising < 0 ? null : firstRising);
  let input = named(NAMES.input, [time]);
  let output = named(NAMES.output, [time, input]);
  const rest = columns.map((_, c) => c).filter((c) => c !== time && c !== input && c !== output);
  if (output === null && input === null && rest.length > 1) {
    // Une commande prend peu de valeurs différentes, une mesure en prend beaucoup.
    const variety = (c: number) => new Set(columns[c]).size;
    const [a, b] = rest;
    [input, output] = variety(b) < variety(a) ? [b, a] : [a, b];
  } else if (output === null) output = rest.shift() ?? input ?? 0;
  else if (input === null && rest.length === 1) {
    const only = rest[0];
    if (new Set(columns[only]).size <= columns[only].length / 4) input = only;
  }
  if (input === output) input = null;
  const title = time === null ? "" : header[time];
  const unit: Unit = /\bms\b|milli/i.test(title) ? "ms" : /[µμu]s\b|micro/i.test(title) ? "µs" : /\bmin/i.test(title) ? "min" : "s";
  return { time, unit, period: 0.01, input, amplitude: 1, stepAt: 0, output, from: 0, to: null };
}

/** Mesures prêtes à être étudiées, avec le temps en secondes compté depuis le début du fichier. */
export function toRecord({ columns }: Table, s: Settings): Read<StepRecord> {
  const scale = UNITS.find(([id]) => id === s.unit)![2];
  const y = columns[s.output];
  const base = s.time === null ? 0 : columns[s.time][0];
  const out: StepRecord = { t: [], u: [], y: [] };
  if (s.time !== null) {
    const raw = columns[s.time];
    const backwards = raw.filter((v, i) => i > 0 && v < raw[i - 1]).length;
    if (backwards > raw.length / 20) return fail("Le temps revient en arrière dans cette colonne. Choisissez une autre colonne de temps.");
  }
  for (let i = 0; i < y.length; i++) {
    const t = s.time === null ? i * s.period : (columns[s.time][i] - base) * scale;
    if (t < s.from || (s.to !== null && t > s.to)) continue;
    if (out.t.length && t <= out.t[out.t.length - 1]) continue;
    out.t.push(t);
    out.u.push(s.input === null ? (t >= s.stepAt - 1e-9 ? s.amplitude : 0) : columns[s.input][i]);
    out.y.push(y[i]);
  }
  return { ok: true, value: out };
}
