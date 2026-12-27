import { niceBelow } from "@/features/numerique/model/digital";
import { Complex, formatNumber } from "@/shared/lib/engine";

/** Un pôle réel, ou une paire conjuguée re ± j·im. */
export interface PoleItem {
  pair: boolean;
  re: number;
  im: number;
}

export const countPoles = (items: PoleItem[]): number => items.reduce((s, p) => s + (p.pair ? 2 : 1), 0);

export const expand = (items: PoleItem[]): Complex[] =>
  items.flatMap(({ pair, re, im }) => (!pair ? [{ re, im: 0 }] : im === 0 ? [{ re, im: 0 }, { re, im: 0 }] : [{ re, im }, { re, im: -im }]));

const round = (v: number, digits = 2) => Number(v.toPrecision(digits));

/** Point de départ raisonnable : une paire bien amortie, à la vitesse naturelle du système, et des pôles réels plus rapides. */
export function suggestPoles(open: Complex[], count: number): PoleItem[] {
  if (count === 0) return [];
  const sizes = open.map((p) => Math.hypot(p.re, p.im)).filter((v) => v > 1e-6);
  const mean = sizes.length ? Math.exp(sizes.reduce((s, v) => s + Math.log(v), 0) / sizes.length) : 1;
  // Une boucle plus lente que l'instabilité qu'elle combat serait très fragile.
  const w = Math.max(mean, ...open.filter((p) => p.re > 0).map((p) => 0.8 * p.re));
  const real = (k: number): PoleItem => ({ pair: false, re: -round(w * k), im: 0 });
  if (count === 1) return [real(1.5)];
  return [{ pair: true, re: -round(0.7 * w), im: round(0.7 * w) }, ...Array.from({ length: count - 2 }, (_, i) => real(1.5 + 0.3 * i))];
}

/** Sépare une paire en deux pôles réels voisins. */
export function split(items: PoleItem[], i: number): PoleItem[] {
  const { re } = items[i];
  const near = re === 0 ? -1 : re * 1.2;
  return items.flatMap((p, j) => (j === i ? [{ pair: false, re, im: 0 }, { pair: false, re: round(near, 3), im: 0 }] : [p]));
}

/** Réunit deux pôles réels en une paire conjuguée placée entre eux. */
export function join(items: PoleItem[], i: number): PoleItem[] {
  const other = items.findIndex((p, j) => j !== i && !p.pair);
  if (other < 0) return items;
  const re = round((items[i].re + items[other].re) / 2, 3);
  const im = Math.abs(re) || 1;
  return items.flatMap((p, j) => (j === Math.min(i, other) ? [{ pair: true, re, im }] : j === Math.max(i, other) ? [] : [p]));
}

/** Position du pointeur ramenée sur une grille lisible, collée à l'axe réel quand on s'en approche. */
export function dragged(item: PoleItem, at: { x: number; y: number }, span: number): PoleItem {
  const step = niceBelow(span / 100);
  const snap = (v: number) => Number((Math.round(v / step) * step).toPrecision(6)) + 0;
  const im = Math.abs(at.y) < span / 40 ? 0 : snap(Math.abs(at.y));
  return { pair: item.pair, re: snap(at.x), im: item.pair ? im : 0 };
}

const n = (v: number) => formatNumber(v, 3);

export function poleText(p: Complex): string {
  const size = Math.hypot(p.re, p.im);
  // Des pôles confondus se calculent à 10⁻⁵ près : ce n'est pas une oscillation.
  if (Math.abs(p.im) <= 1e-4 * size) return n(p.re);
  return `${Math.abs(p.re) <= 1e-6 * size ? "" : `${n(p.re)} `}± ${n(Math.abs(p.im))}j`;
}

/** Liste lisible, chaque paire conjuguée écrite une fois. */
export function polesText(poles: Complex[]): string {
  const size = (p: Complex) => Math.hypot(p.re, p.im);
  return [...poles].sort((a, b) => b.re - a.re).filter((p) => p.im >= 0 || Math.abs(p.im) <= 1e-4 * size(p)).map(poleText).join(" ; ");
}
