import { Poly, trim } from "./poly";

export interface RouthTable {
  /** Une ligne par puissance de s, de la plus haute à s⁰. */
  rows: number[][];
  /** Changements de signe dans la première colonne : nombre de pôles à partie réelle positive. */
  changes: number;
}

/** Tableau de Routh. Rend null si un pivot nul demande un cas particulier. */
export function routh(den: Poly): RouthTable | null {
  const p = trim(den);
  const n = p.length - 1;
  if (n < 1) return null;
  const width = Math.floor(n / 2) + 1;
  const row = (start: number) => Array.from({ length: width }, (_, k) => p[start + 2 * k] ?? 0);
  const rows = [row(0), row(1)];
  while (rows.length <= n) {
    const [a, b] = rows.slice(-2);
    const terms = a.slice(1).map((v, k) => [b[0] * v, a[0] * b[k + 1]]);
    // Une différence noyée dans l'arrondi compte pour zéro.
    rows.push([...terms.map(([x, y]) => (Math.abs(x - y) < 1e-9 * (Math.abs(x) + Math.abs(y)) ? 0 : (x - y) / b[0])), 0]);
    if (b[0] === 0) return null;
  }
  const first = rows.map((r) => r[0]);
  if (first.some((v) => v === 0 || !Number.isFinite(v))) return null;
  return { rows, changes: first.slice(1).filter((v, i) => Math.sign(v) !== Math.sign(first[i])).length };
}
