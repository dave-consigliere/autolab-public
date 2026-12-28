import { formatNumber } from "./parse";

/** Expression en x1, x2 et u, avec des paramètres libres. */
export type Expr =
  | { k: "num"; v: number }
  | { k: "sym"; name: string }
  | { k: "neg"; a: Expr }
  | { k: "+" | "-" | "*" | "/" | "^"; a: Expr; b: Expr }
  | { k: "fn"; name: FunctionName; a: Expr };

const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, tanh: Math.tanh, cosh: Math.cosh, exp: Math.exp, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs,
  sign: Math.sign, sat: (v: number) => Math.min(1, Math.max(-1, v)), inside: (v: number) => (Math.abs(v) < 1 ? 1 : 0),
} as const;
type FunctionName = keyof typeof FUNCTIONS;
/** Autres écritures acceptées. */
const ALIASES: Record<string, FunctionName> = { racine: "sqrt", log: "ln", signe: "sign", arctan: "atan", sen: "sin", tg: "tan" };

export const VARIABLES = ["x1", "x2", "u"] as const;
const GREEK: Record<string, string> = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", zeta: "ζ", theta: "θ", lambda: "λ", mu: "μ", rho: "ρ", sigma: "σ", tau: "τ", omega: "ω" };

export type ExprResult = { ok: true; expr: Expr } | { ok: false; error: string };

/**
 * Lit « -9,81/l*sin(x1) - d x2 ». Le signe × peut être omis entre deux facteurs séparés.
 * `free` : formule à afficher seulement. Tous les noms conviennent, et G(s) ou y(t) se lisent comme un tout.
 */
export function parseExpr(text: string, { free = false } = {}): ExprResult {
  let src = text.trim().replace(/[−–]/g, "-").replace(/[·×]/g, "*").replace(/²/g, "^2").replace(/³/g, "^3").replace(/√/g, "sqrt").replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080));
  if (free) src = src.replace(/(\p{L}+)_\{?(\w+)\}?/gu, (_, name: string, index: string) => (GREEK[name.toLowerCase()] ?? name) + index);
  if (!src) return { ok: false, error: "Écrivez une équation, par exemple -x1 + u." };
  if (src.length > 200) return { ok: false, error: "Équation trop longue : 200 caractères au plus." };
  try {
    return { ok: true, expr: new Parser(src, free).parse() };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

class Parser {
  private i = 0;
  constructor(private readonly src: string, private readonly free: boolean) {}

  parse(): Expr {
    const e = this.sum();
    const c = this.peek();
    if (c) throw new Error(c === ")" ? "Il y a une parenthèse fermante en trop." : `Caractère inattendu : « ${c} ».`);
    return e;
  }

  private peek(): string {
    while (/\s/.test(this.src[this.i] ?? "")) this.i++;
    return this.src[this.i] ?? "";
  }

  private sum(): Expr {
    // Le signe de tête porte sur tout le terme : −a/b s'écrit devant la fraction.
    const minus = this.peek() === "-";
    if (minus) this.i++;
    let e = this.product();
    if (minus) e = { k: "neg", a: e };
    for (let c = this.peek(); c === "+" || c === "-"; c = this.peek()) {
      this.i++;
      e = { k: c, a: e, b: this.product() };
    }
    return e;
  }

  private product(): Expr {
    let e = this.signed();
    for (;;) {
      const c = this.peek();
      if (c === "*" || c === "/") {
        this.i++;
        e = { k: c, a: e, b: this.signed() };
      } else if (/[\p{L}\d.(]/u.test(c)) e = { k: "*", a: e, b: this.power() };
      else return e;
    }
  }

  private signed(): Expr {
    const c = this.peek();
    if (c !== "-" && c !== "+") return this.power();
    this.i++;
    const a = this.signed();
    return c === "-" ? { k: "neg", a } : a;
  }

  private power(): Expr {
    const a = this.atom();
    if (this.peek() !== "^") return a;
    this.i++;
    return { k: "^", a, b: this.signed() };
  }

  private atom(): Expr {
    const c = this.peek();
    if (c === "(") return this.group();
    const rest = this.src.slice(this.i);
    const signal = this.free && /^\p{L}\p{L}?\d*\([a-zω]\)/u.exec(rest);
    if (signal) {
      this.i += signal[0].length;
      return { k: "sym", name: signal[0] };
    }
    const digits = /^(\d+([.,]\d*)?|[.,]\d+)(e[+-]?\d+)?/i.exec(rest);
    if (digits) {
      this.i += digits[0].length;
      const v = Number(digits[0].replace(",", "."));
      if (!Number.isFinite(v)) throw new Error("Ce nombre est trop grand.");
      return { k: "num", v };
    }
    const word = /^\p{L}+\d*/u.exec(rest);
    if (!word) throw new Error(c === "" || ")+*/^".includes(c) ? "Il manque quelque chose dans l'équation." : `Caractère inattendu : « ${c} ».`);
    const written = word[0];
    this.i += written.length;
    const name: string = ALIASES[written.toLowerCase()] ?? written.toLowerCase();
    if (Object.hasOwn(FUNCTIONS, name) && name !== "inside") {
      if (this.peek() !== "(") throw new Error(`Mettez des parenthèses après ${written} : ${written}(${this.free ? "a" : "x1"}).`);
      return { k: "fn", name: name as FunctionName, a: this.group() };
    }
    if (name === "pi" || written === "π") return { k: "num", v: Math.PI };
    if ((VARIABLES as readonly string[]).includes(name)) return { k: "sym", name };
    if (this.free) return { k: "sym", name: written };
    if (/^[xyt]$/.test(name)) throw new Error(name === "t" ? "Le temps n'apparaît pas dans ces équations : utilisez x1, x2 et u." : "Les deux états s'appellent x1 et x2.");
    if (/^x\d+$/.test(name)) throw new Error("Cette page étudie deux états : x1 et x2.");
    const glued = /^(.+)(x[12])$/.exec(name);
    if (glued) throw new Error(Object.hasOwn(FUNCTIONS, glued[1]) ? `Mettez des parenthèses : ${glued[1]}(${glued[2]}).` : `Séparez les facteurs : ${glued[1]}*${glued[2]}.`);
    if (this.peek() === "(" && written.length > 1 && !GREEK[name]) throw new Error(`Fonction inconnue : ${written}.`);
    if (written.length > 8) throw new Error(`Nom trop long : ${written}.`);
    return { k: "sym", name: written };
  }

  private group(): Expr {
    this.i++;
    const e = this.sum();
    if (this.peek() !== ")") throw new Error("Il manque une parenthèse fermante.");
    this.i++;
    return e;
  }
}

/** Paramètres libres, dans l'ordre où ils apparaissent. */
export function parametersOf(...list: Expr[]): string[] {
  const out = new Set<string>();
  const walk = (e: Expr) => {
    if (e.k === "sym") {
      if (!(VARIABLES as readonly string[]).includes(e.name)) out.add(e.name);
    } else if (e.k !== "num") {
      walk(e.a);
      if ("b" in e) walk(e.b);
    }
  };
  list.forEach(walk);
  return [...out];
}

export type Compiled = (x1: number, x2: number, u: number) => number;

/** Fonction de calcul, les paramètres étant fixés. */
export function compile(e: Expr, params: Record<string, number>): Compiled {
  if (e.k === "num") return () => e.v;
  if (e.k === "sym") {
    if (e.name === "x1") return (x1) => x1;
    if (e.name === "x2") return (_, x2) => x2;
    if (e.name === "u") return (_, __, u) => u;
    const v = params[e.name] ?? NaN;
    return () => v;
  }
  const a = compile(e.a, params);
  if (e.k === "neg") return (x, y, u) => -a(x, y, u);
  if (e.k === "fn") {
    const f = FUNCTIONS[e.name];
    return (x, y, u) => f(a(x, y, u));
  }
  const b = compile(e.b, params);
  switch (e.k) {
    case "+": return (x, y, u) => a(x, y, u) + b(x, y, u);
    case "-": return (x, y, u) => a(x, y, u) - b(x, y, u);
    case "*": return (x, y, u) => a(x, y, u) * b(x, y, u);
    case "/": return (x, y, u) => a(x, y, u) / b(x, y, u);
    case "^": return (x, y, u) => Math.pow(a(x, y, u), b(x, y, u));
  }
}

const num = (v: number): Expr => ({ k: "num", v });
const is = (e: Expr, v: number) => e.k === "num" && e.v === v;
const neg = (a: Expr): Expr => (a.k === "num" ? num(a.v === 0 ? 0 : -a.v) : a.k === "neg" ? a.a : { k: "neg", a });
const fn = (name: FunctionName, a: Expr): Expr => ({ k: "fn", name, a });

function plus(a: Expr, b: Expr): Expr {
  if (is(a, 0)) return b;
  if (is(b, 0)) return a;
  if (a.k === "num" && b.k === "num") return num(a.v + b.v);
  if (b.k === "num" && b.v < 0) return { k: "-", a, b: num(-b.v) };
  return b.k === "neg" ? { k: "-", a, b: b.a } : { k: "+", a, b };
}
const minus = (a: Expr, b: Expr): Expr => plus(a, neg(b));

function times(a: Expr, b: Expr): Expr {
  if (is(a, 0) || is(b, 0)) return num(0);
  if (a.k === "neg") return neg(times(a.a, b));
  if (b.k === "neg") return neg(times(a, b.a));
  if (is(a, 1)) return b;
  if (is(b, 1)) return a;
  if (a.k === "num" && a.v < 0) return neg(times(num(-a.v), b));
  if (a.k === "num" && b.k === "num") return num(a.v * b.v);
  if (b.k === "num") return times(b, a);
  if (a.k === "num" && b.k === "*" && b.a.k === "num") return times(num(a.v * b.a.v), b.b);
  if (a.k !== "num" && b.k === "*" && b.a.k === "num") return times(b.a, times(a, b.b));
  return { k: "*", a, b };
}

function over(a: Expr, b: Expr): Expr {
  if (is(a, 0)) return a;
  if (is(b, 1)) return a;
  if (a.k === "neg") return neg(over(a.a, b));
  return { k: "/", a, b };
}

function power(a: Expr, b: Expr): Expr {
  if (is(b, 0)) return num(1);
  if (is(b, 1)) return a;
  return { k: "^", a, b };
}

const depends = (e: Expr, x: string): boolean => (e.k === "sym" ? e.name === x : e.k !== "num" && (depends(e.a, x) || ("b" in e && depends(e.b, x))));

/** Dérivée partielle exacte, simplifiée juste assez pour se lire. */
export function derive(e: Expr, x: string): Expr {
  if (!depends(e, x)) return num(0);
  switch (e.k) {
    case "num": return num(0);
    case "sym": return num(1);
    case "neg": return neg(derive(e.a, x));
    case "+": return plus(derive(e.a, x), derive(e.b, x));
    case "-": return minus(derive(e.a, x), derive(e.b, x));
    case "*": return plus(times(derive(e.a, x), e.b), times(e.a, derive(e.b, x)));
    case "/":
      if (!depends(e.b, x)) {
        // a·x/b donne a/b, et sin(x)/b garde sa fraction en facteur.
        const d = derive(e.a, x);
        return over(d, e.b);
      }
      return over(minus(times(derive(e.a, x), e.b), times(e.a, derive(e.b, x))), power(e.b, num(2)));
    case "^": {
      if (!depends(e.b, x)) return times(times(e.b, power(e.a, minus(e.b, num(1)))), derive(e.a, x));
      const growth = times(e, times(derive(e.b, x), fn("ln", e.a)));
      return depends(e.a, x) ? plus(growth, times(e, over(times(e.b, derive(e.a, x)), e.a))) : growth;
    }
    case "fn": return times(derive(e.a, x), slope(e.name, e.a, e));
  }
}

function slope(name: FunctionName, a: Expr, whole: Expr): Expr {
  switch (name) {
    case "sin": return fn("cos", a);
    case "cos": return neg(fn("sin", a));
    case "tan": return plus(num(1), power(whole, num(2)));
    case "atan": return over(num(1), plus(num(1), power(a, num(2))));
    case "tanh": return minus(num(1), power(whole, num(2)));
    case "cosh": return times(whole, fn("tanh", a));
    case "exp": return whole;
    case "ln": return over(num(1), a);
    case "sqrt": return over(num(1), times(num(2), whole));
    case "abs": return fn("sign", a);
    case "sat": return fn("inside", a);
    // Constantes par morceaux : pente nulle partout où elle existe.
    case "sign":
    case "inside": return num(0);
  }
}

const symbol = (name: string): string => {
  const signal = /^(.+)(\(.\))$/.exec(name);
  if (signal) return symbol(signal[1]) + signal[2];
  const [, letters, index] = /^(\D+)(\d*)$/.exec(name)!;
  const base = GREEK[letters.toLowerCase()] ?? letters;
  // Un nom de plusieurs lettres se lit comme une grandeur : la première, puis le reste en indice.
  const [head, tail] = [base.slice(0, 1), base.slice(1) + index];
  return tail ? `${head}_{${tail}}` : head;
};

const RANK = { "+": 1, "-": 1, neg: 1, "*": 2, "/": 3, "^": 4, fn: 5, sym: 5, num: 5 } as const;

/** Écriture mathématique, dans la notation de `Formula`. */
export function formulaOf(e: Expr): string {
  const inside = (x: Expr, rank: number) => (RANK[x.k] < rank || (x.k === "num" && x.v < 0) ? `(${formulaOf(x)})` : formulaOf(x));
  switch (e.k) {
    case "num": return e.v === Math.PI ? "π" : formatNumber(e.v);
    case "sym": return symbol(e.name);
    case "neg": return `−${inside(e.a, 2)}`;
    case "+": return `${formulaOf(e.a)} + ${inside(e.b, 1)}`;
    case "-": return `${formulaOf(e.a)} − ${inside(e.b, 2)}`;
    case "*": return `${inside(e.a, 2)}${e.b.k === "num" ? " × " : e.a.k === "num" ? " " : "·"}${inside(e.b, 2)}`;
    case "/": return `{${formulaOf(e.a)}|${formulaOf(e.b)}}`;
    case "^": return `${inside(e.a, 5)}^{${formulaOf(e.b)}}`;
    case "fn":
      if (e.name === "sqrt") return `√{${formulaOf(e.a)}}`;
      if (e.name === "exp") return `e^{${formulaOf(e.a)}}`;
      // La barre verticale sépare les fractions : la valeur absolue s'écrit avec un caractère voisin.
      if (e.name === "abs") return `∣${formulaOf(e.a)}∣`;
      return `${{ sign: "signe", inside: "sat′" }[e.name as string] ?? e.name}(${formulaOf(e.a)})`;
  }
}

/** Nom d'un paramètre tel qu'il s'affiche dans une phrase : « mu » devient « μ ». */
export const parameterName = (name: string): string => GREEK[name.toLowerCase()] ?? name;
