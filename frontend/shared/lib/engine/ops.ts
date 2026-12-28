/** Blocs sans fonction de transfert : mathématiques, logiques et à seuil. */
export type Op =
  | { type: "function"; fn: "abs" | "square" | "sqrt" | "sin" | "cos" | "exp" }
  | { type: "product" | "divide" | "min" | "max" }
  | { type: "dead-zone"; low: number; high: number }
  /** Passe à `high` au-dessus de `on`, revient à `low` sous `off`. */
  | { type: "relay"; on: number; off: number; high: number; low: number }
  | { type: "compare"; test: ">" | ">=" | "<" | "<=" }
  | { type: "gate"; gate: "and" | "or" | "xor" | "nand" | "nor" | "not" }
  /** Entrée 0 si la commande (entrée 1) est vraie, entrée 2 sinon. */
  | { type: "switch" }
  /** Mémoire : l'entrée 0 met à 1, l'entrée 1 remet à 0 et l'emporte. */
  | { type: "latch" };

/** Nombre d'entrées distinctes d'une opération. */
export function portsOf(op: Op): number {
  if (op.type === "switch") return 3;
  return op.type === "function" || op.type === "dead-zone" || op.type === "relay" || (op.type === "gate" && op.gate === "not") ? 1 : 2;
}

/** Un signal vaut « vrai » au-dessus de ce seuil. */
const TRUE_ABOVE = 0.5;

/**
 * État d'un bloc à seuil, figé pendant un pas de calcul : `bits` dit de quel côté de son seuil se trouve chaque signal
 * surveillé, `on` est la mémoire d'une bascule.
 */
export interface Mode {
  bits: boolean[];
  on: boolean;
}

/** Signaux dont le changement de signe change le mode, ou null pour un bloc continu. */
export function guards(op: Op, v: number[], mode: Mode): number[] | null {
  switch (op.type) {
    case "relay": return [mode.bits[0] ? v[0] - op.off : v[0] - op.on];
    case "compare": return [v[0] - v[1]];
    case "gate": return op.gate === "not" ? [v[0] - TRUE_ABOVE] : [v[0] - TRUE_ABOVE, v[1] - TRUE_ABOVE];
    case "switch": return [v[1] - TRUE_ABOVE];
    case "latch": return [v[0] - TRUE_ABOVE, v[1] - TRUE_ABOVE];
    default: return null;
  }
}

/** Côté du seuil. L'égalité stricte compte seulement pour les tests qui l'admettent, et pour garder un relais dans son état. */
export function sideOf(op: Op, g: number, mode: Mode): boolean {
  const inclusive = op.type === "compare" ? op.test === ">=" || op.test === "<" : op.type === "relay" ? mode.bits[0] || op.on > op.off : false;
  return inclusive ? g >= 0 : g > 0;
}

/** Sortie d'un bloc qui ne dépend que de son mode, ou null si elle dépend aussi de ses entrées. */
export function held(op: Op, { bits, on }: Mode): number | null {
  switch (op.type) {
    case "relay": return bits[0] ? op.high : op.low;
    case "compare": return Number(op.test === ">" || op.test === ">=" ? bits[0] : !bits[0]);
    case "gate": {
      const [a, b] = bits;
      return Number({ and: a && b, or: a || b, xor: a !== b, nand: !(a && b), nor: !(a || b), not: !a }[op.gate]);
    }
    case "latch": return Number(on);
    default: return null;
  }
}

/** Valeur et dérivée. La racine d'un nombre négatif vaut 0, comme un débit qui ne remonte pas. */
const FUNCTIONS: Record<"abs" | "square" | "sqrt" | "sin" | "cos" | "exp", (a: number) => [number, number]> = {
  abs: (a) => [Math.abs(a), a < 0 ? -1 : 1],
  square: (a) => [a * a, 2 * a],
  sqrt: (a) => (a > 0 ? [Math.sqrt(a), Math.min(0.5 / Math.sqrt(a), 1e6)] : [0, 0]),
  sin: (a) => [Math.sin(a), Math.cos(a)],
  cos: (a) => [Math.cos(a), -Math.sin(a)],
  exp: (a) => [Math.exp(a), Math.exp(a)],
};

/** Valeur d'un bloc continu, et sa pente par rapport à chaque entrée, écrite dans `slope`. */
export function evaluate(op: Op, v: number[], mode: Mode, slope: number[]): number {
  const [a, b] = v;
  switch (op.type) {
    case "function": {
      const [y, dy] = FUNCTIONS[op.fn](a);
      slope[0] = dy;
      return y;
    }
    case "product": [slope[0], slope[1]] = [b, a]; return a * b;
    case "divide": [slope[0], slope[1]] = [1 / b, -a / (b * b)]; return b === 0 ? Infinity : a / b;
    case "min": [slope[0], slope[1]] = a <= b ? [1, 0] : [0, 1]; return Math.min(a, b);
    case "max": [slope[0], slope[1]] = a >= b ? [1, 0] : [0, 1]; return Math.max(a, b);
    case "dead-zone":
      slope[0] = a > op.high || a < op.low ? 1 : 0;
      return a > op.high ? a - op.high : a < op.low ? a - op.low : 0;
    case "switch":
      [slope[0], slope[1], slope[2]] = mode.bits[0] ? [1, 0, 0] : [0, 0, 1];
      return mode.bits[0] ? a : v[2];
    default: return held(op, mode)!;
  }
}
