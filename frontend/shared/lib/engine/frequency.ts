import { dcGain, gainCrossovers, TransferFunction } from "./loop";
import { cabs, cdiv, Complex, cx, evalComplex, isZero, roots, trim } from "./poly";

export interface FrequencyResponse {
  w: number[];
  /** Gain en dB. */
  db: number[];
  /** Phase continue en degrés. */
  phase: number[];
  re: number[];
  im: number[];
}

export interface Crossing {
  w: number;
  value: number;
}

export interface Margins {
  /** Marge de gain en dB, à la pulsation où la phase vaut −180°. */
  gain: Crossing | null;
  /** Marge de phase en degrés, à la pulsation où le gain vaut 0 dB. */
  phase: Crossing | null;
  /** Retard supplémentaire admissible, en secondes. */
  delay: number | null;
  /** Distance minimale au point −1. */
  modulus: Crossing | null;
}

const RAD = 180 / Math.PI;

export class LoopFrequency {
  private readonly zeros: Complex[];
  private readonly poles: Complex[];
  private readonly offset: number;

  constructor(
    readonly l: TransferFunction,
    readonly delay: number,
  ) {
    this.zeros = roots(l.num);
    this.poles = roots(l.den);
    // On cale la phase sur sa valeur théorique en basse fréquence.
    const type = this.poles.filter((p) => cabs(p) === 0).length - this.zeros.filter((z) => cabs(z) === 0).length;
    const nonzero = [...this.zeros, ...this.poles].map(cabs).filter((m) => m > 0);
    const low = (nonzero.length ? Math.min(...nonzero) : 1) * 1e-6;
    const lead = (p: number[]) => [...trim(p)].reverse().find((c) => c !== 0) ?? 1;
    const target = -90 * type - (lead(l.num) * lead(l.den) < 0 ? 180 : 0);
    this.offset = 360 * Math.round((target - this.rawPhase(low)) / 360);
  }

  private rawPhase(w: number): number {
    const angle = (r: Complex) => {
      const y = w - r.im;
      if (r.re === 0) return y >= 0 ? 90 : -90;
      return r.re < 0 ? Math.atan(y / -r.re) * RAD : 180 - Math.atan(y / r.re) * RAD;
    };
    const sign = trim(this.l.num)[0] * trim(this.l.den)[0] < 0 ? 180 : 0;
    return (
      sign + this.zeros.reduce((s, z) => s + angle(z), 0) - this.poles.reduce((s, p) => s + angle(p), 0)
    );
  }

  phase(w: number): number {
    return this.rawPhase(w) + this.offset - w * this.delay * RAD;
  }

  at(w: number): Complex {
    const v = cdiv(evalComplex(this.l.num, cx(0, w)), evalComplex(this.l.den, cx(0, w)));
    const c = Math.cos(w * this.delay);
    const s = -Math.sin(w * this.delay);
    return cx(v.re * c - v.im * s, v.re * s + v.im * c);
  }

  /** Grille logarithmique resserrée autour des résonances et des coupures. */
  grid(): number[] {
    const corners = [...this.zeros, ...this.poles].map(cabs).filter((m) => m > 0);
    const cuts = gainCrossovers(this.l);
    const marks = [...corners, ...cuts];
    if (this.delay > 0) marks.push(1 / this.delay);
    if (marks.length === 0) marks.push(1);
    const lo = Math.floor(Math.log10(Math.min(...marks)) - 1);
    const hi = Math.ceil(Math.log10(Math.max(...marks)) + 1);
    const n = Math.min(3000, 250 * (hi - lo));
    const w = Array.from({ length: n + 1 }, (_, i) => Math.pow(10, lo + ((hi - lo) * i) / n));
    for (const r of [...this.zeros, ...this.poles]) {
      if (r.im <= 0) continue;
      const width = Math.max(Math.abs(r.re), 1e-5 * r.im);
      for (let k = -40; k <= 40; k++) w.push(r.im + width * Math.sinh(k / 8));
    }
    if (this.delay > 0) {
      // Au moins un point tous les 6° de rotation due au retard, tant que le tracé reste lisible.
      const stepW = Math.PI / 30 / this.delay;
      for (let k = 1; k <= 2000; k++) w.push(k * stepW);
    }
    w.push(...cuts);
    const top = Math.pow(10, hi);
    return [...new Set(w)].filter((v) => v >= Math.pow(10, lo) && v <= top).sort((a, b) => a - b);
  }

  response(): FrequencyResponse {
    const out: FrequencyResponse = { w: [], db: [], phase: [], re: [], im: [] };
    if (isZero(this.l.num)) return out;
    for (const w of this.grid()) {
      const v = this.at(w);
      const m = cabs(v);
      if (!Number.isFinite(m) || m === 0) continue;
      out.w.push(w);
      out.db.push(20 * Math.log10(m));
      out.phase.push(this.phase(w));
      out.re.push(v.re);
      out.im.push(v.im);
    }
    return out;
  }

  margins(r: FrequencyResponse): Margins {
    const none: Margins = { gain: null, phase: null, delay: null, modulus: null };
    if (r.w.length === 0) return none;

    let phase: Crossing | null = null;
    let delay: number | null = null;
    for (const w of gainCrossovers(this.l)) {
      const p = wrap(this.phase(w) + 180);
      if (!phase || Math.abs(p) < Math.abs(phase.value)) phase = { w, value: p };
      const available = ((p + 360) % 360) / RAD / w;
      if (delay === null || available < delay) delay = available;
    }

    let gain: Crossing | null = null;
    // Point de départ sur l'axe réel négatif : baisser le gain peut déstabiliser la boucle.
    const dc = dcGain(this.l);
    if (dc < 0 && Number.isFinite(dc)) gain = { w: 0, value: -20 * Math.log10(-dc) };
    const turns = (deg: number) => (deg + 180) / 360;
    for (let i = 1; i < r.w.length; i++) {
      const a = turns(r.phase[i - 1]);
      const b = turns(r.phase[i]);
      if (Math.abs(b - a) > 0.4) continue; // saut dû à un pôle ou un zéro sur l'axe
      const target = a > b ? Math.floor(a) : Math.ceil(a);
      if (!((a > target && b <= target) || (a < target && b >= target))) continue;
      let x0 = r.w[i - 1];
      let x1 = r.w[i];
      for (let k = 0; k < 60; k++) {
        const m = (x0 + x1) / 2;
        if (turns(this.phase(m)) > target === a > target) x0 = m;
        else x1 = m;
      }
      const w = (x0 + x1) / 2;
      const value = -20 * Math.log10(cabs(this.at(w)));
      if (!gain || Math.abs(value) < Math.abs(gain.value)) gain = { w, value };
    }

    const dist = (w: number) => {
      const v = this.at(w);
      return Math.hypot(1 + v.re, v.im);
    };
    let k = 0;
    const d = r.re.map((re, i) => Math.hypot(1 + re, r.im[i]));
    d.forEach((v, i) => {
      if (v < d[k]) k = i;
    });
    let x0 = r.w[Math.max(0, k - 1)];
    let x1 = r.w[Math.min(r.w.length - 1, k + 1)];
    for (let i = 0; i < 60; i++) {
      const a = x0 + (x1 - x0) / 3;
      const b = x1 - (x1 - x0) / 3;
      if (dist(a) < dist(b)) x1 = b;
      else x0 = a;
    }
    const w = (x0 + x1) / 2;
    return { gain, phase, delay, modulus: { w, value: dist(w) } };
  }
}

const wrap = (deg: number): number => {
  const v = ((((deg + 180) % 360) + 360) % 360) - 180;
  return v === -180 ? 180 : v;
};

/** Gain statique et classe (nombre d'intégrateurs) de la boucle ouverte. */
export function loopType(l: TransferFunction): { type: number; dc: number } {
  const origin = (p: number[]) => roots(p).filter((r) => cabs(r) === 0).length;
  return { type: origin(l.den) - origin(l.num), dc: dcGain(l) };
}
