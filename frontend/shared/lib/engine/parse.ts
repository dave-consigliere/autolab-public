import { add, isZero, mul, Poly, scale, trim } from "./poly";

export type ParseResult = { ok: true; poly: Poly } | { ok: false; error: string };

const MAX_DEGREE = 12;

/**
 * Lit un polynôme saisi soit comme une liste de coefficients (« 1, 2, 5 »),
 * soit comme une expression en s (« (s+1)(s^2 + 2s + 5) »).
 */
export function parsePoly(text: string): ParseResult {
  const src = text.trim().replace(/−/g, "-").replace(/²/g, "^2").replace(/³/g, "^3");
  if (!src) return { ok: false, error: "Champ vide." };
  try {
    const isList = !/[sp()*^]/i.test(src) && /[\s,;]/.test(src.replace(/([+-])\s+/g, "$1"));
    const poly = trim(isList ? parseList(src) : new Parser(src).parse());
    if (poly.some((c) => !Number.isFinite(c))) throw new Error("Coefficient trop grand.");
    if (poly.length - 1 > MAX_DEGREE) throw new Error(`Degré limité à ${MAX_DEGREE}.`);
    return { ok: true, poly };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function parseList(src: string): Poly {
  const parts = src.split(/\s*[,;]\s*|\s+/);
  return parts.map((part) => {
    if (part === "") throw new Error("Il manque un coefficient entre deux séparateurs.");
    const v = Number(part);
    if (!Number.isFinite(v)) throw new Error(`« ${part} » n'est pas un nombre.`);
    return v;
  });
}

class Parser {
  private i = 0;
  constructor(private readonly src: string) {}

  parse(): Poly {
    const p = this.sum();
    if (this.peek()) throw new Error(`Caractère inattendu : « ${this.peek()} ».`);
    return p;
  }

  private peek(): string {
    while (this.src[this.i] === " ") this.i++;
    return this.src[this.i] ?? "";
  }

  private sum(): Poly {
    let sign = 1;
    while (/[+-]/.test(this.peek())) if (this.src[this.i++] === "-") sign = -sign;
    let out = scale(this.product(), sign);
    while (/[+-]/.test(this.peek())) {
      sign = this.src[this.i++] === "-" ? -1 : 1;
      while (/[+-]/.test(this.peek())) if (this.src[this.i++] === "-") sign = -sign;
      out = add(out, scale(this.product(), sign));
    }
    return out;
  }

  private product(): Poly {
    let out = this.power();
    for (;;) {
      if (this.peek() === "*") {
        this.i++;
        out = mul(out, this.power());
      } else if (/[\d.sp(]/i.test(this.peek())) {
        out = mul(out, this.power());
      } else return out;
      if (out.length - 1 > MAX_DEGREE) throw new Error(`Degré limité à ${MAX_DEGREE}.`);
    }
  }

  private power(): Poly {
    const base = this.atom();
    if (this.peek() !== "^") return base;
    this.i++;
    this.peek();
    const m = /^\d+/.exec(this.src.slice(this.i));
    if (!m) throw new Error("L'exposant doit être un entier positif.");
    this.i += m[0].length;
    const n = Number(m[0]);
    if (n * (base.length - 1) > MAX_DEGREE || n > 100) throw new Error(`Degré limité à ${MAX_DEGREE}.`);
    let out: Poly = [1];
    for (let k = 0; k < n; k++) out = mul(out, base);
    return out;
  }

  private atom(): Poly {
    const c = this.peek();
    if (c === "(") {
      this.i++;
      const p = this.sum();
      if (this.peek() !== ")") throw new Error("Il manque une parenthèse fermante.");
      this.i++;
      return p;
    }
    if (/[sp]/i.test(c)) {
      this.i++;
      return [1, 0];
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(this.src.slice(this.i));
    if (!m) {
      throw new Error(c ? `Caractère inattendu : « ${c} ».` : "L'expression est incomplète.");
    }
    this.i += m[0].length;
    return [Number(m[0])];
  }
}

/** Chiffres en exposant. */
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (n: number) => (n < 2 ? "" : String(n).replace(/\d/g, (d) => SUP[Number(d)]));

export function formatNumber(v: number, digits = 4): string {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : v < 0 ? "−∞" : "–";
  const a = Math.abs(v);
  const plain = (x: number) => String(Number(x.toPrecision(digits))).replace("-", "−").replace(".", ",");
  if (a === 0 || (a < 1e6 && a >= 1e-4)) return plain(v);
  const [mantissa, exponent] = v.toExponential(2).split("e").map(Number);
  const power = `10${exponent < 0 ? "⁻" : ""}${String(Math.abs(exponent)).replace(/\d/g, (d) => SUP[Number(d)])}`;
  return Math.abs(mantissa) === 1 ? (v < 0 ? "−" : "") + power : `${plain(mantissa)}·${power}`;
}

export function formatPoly(p: Poly, variable = "s"): string {
  if (isZero(p)) return "0";
  const n = p.length - 1;
  let out = "";
  p.forEach((c, i) => {
    if (c === 0) return;
    const power = n - i;
    const mag = Math.abs(c);
    const coef = mag === 1 && power > 0 ? "" : formatNumber(mag);
    const sep = out ? (c < 0 ? " − " : " + ") : c < 0 ? "−" : "";
    out += sep + coef + (power > 0 ? (coef ? " " : "") + variable + sup(power) : "");
  });
  return out;
}
