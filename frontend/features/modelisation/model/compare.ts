import { formatNumber } from "@/shared/lib/engine";
import { DEFINITIONS } from "./blockDefinitions";
import { Model, nameOf, ScopeResult } from "./diagramModel";

/** Une réponse gardée pour la comparer aux suivantes, avec le schéma qui l'a donnée. */
export interface Trial {
  id: string;
  number: number;
  model: Model;
  scopes: ScopeResult[];
}

export const MAX_KEPT = 3;
/** Un trait par essai gardé : la couleur reste celle de la sortie mesurée. */
export const DASHES = ["7 5", "2 5", "12 4 2 4"];

/** Réglages de `past` qui ne sont plus ceux de `now`, écrits comme « Kp = 2 ». Null si les schémas n'ont plus les mêmes blocs ou liaisons. */
export function differences(past: Model, now: Model): string[] | null {
  const wires = (m: Model) => m.edges.map((e) => `${e.source}:${e.output ?? 0}>${e.target}:${e.input}`).sort().join();
  const before = new Map(past.nodes.map((n) => [n.id, n]));
  if (past.nodes.length !== now.nodes.length || wires(past) !== wires(now) || now.nodes.some((n) => before.get(n.id)?.kind !== n.kind)) return null;
  const changed = now.nodes.flatMap((n) => {
    const old = before.get(n.id)!.params;
    return Object.keys(n.params).filter((key) => old[key] !== n.params[key]).map((key) => ({ id: n.id, kind: n.kind, key, value: old[key] }));
  });
  return changed.map(({ id, kind, key, value }) => {
    const options = DEFINITIONS[kind].fields.find((f) => f.key === key)?.options;
    const text = options?.find(([v]) => v === value)?.[1] ?? (typeof value === "number" ? formatNumber(value) : key === "signs" ? value.replaceAll("-", "−") : value);
    const shown = SYMBOLS[key] ?? key;
    // Le nom du bloc ne sert que si deux réglages portent le même symbole.
    const clash = changed.some((c) => c.id !== id && c.key === key) || LOOSE.has(key);
    return clash ? `${nameOf(past.nodes, id)} : ${options || key === "signs" ? "" : `${shown} = `}${text}` : `${shown} = ${text}`;
  });
}

const SYMBOLS: Record<string, string> = { tau: "τ", zeta: "ζ", omega_n: "ωn", omega: "ω", amplitude: "valeur", slope: "pente", time: "instant", period: "période", duty: "rapport", on: "enclenchement", off: "relâchement", high: "haut", low: "bas" };
/** Réglages dont le symbole ne dit rien sans le nom du bloc. */
const LOOSE = new Set(["amplitude", "op", "fn", "keep", "test", "gate", "signs", "num", "den", "min", "max", "on", "off", "high", "low"]);

export function trialName(trial: Trial, now: Model): string {
  const changes = differences(trial.model, now);
  if (!changes) return `Essai ${trial.number}`;
  if (changes.length === 0) return "Identique";
  return changes.length > 2 ? `Essai ${trial.number}, ${changes.length} réglages` : changes.join(", ");
}
