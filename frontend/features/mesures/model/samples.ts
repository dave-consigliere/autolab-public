import { heldResponse } from "@/shared/lib/engine";

/** Essais d'exemple. Ils sont simulés, avec un bruit de mesure reproductible. */
export interface Sample {
  id: string;
  title: string;
  text: string;
  csv: () => string;
}

function gaussian(seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
}

interface Trial {
  header: string;
  num: number[];
  den: number[];
  delay: number;
  h: number;
  points: number;
  /** Commande à chaque instant, et valeur de départ de la mesure. */
  u: (t: number) => number;
  rest: number;
  noise: number;
  digits: number;
}

function csv(e: Trial): string {
  const t = Array.from({ length: e.points }, (_, i) => i * e.h);
  const u = t.map(e.u);
  const y = heldResponse(e, e.delay, e.h, u.map((v) => v - u[0]));
  const random = gaussian(11);
  const show = (v: number, d: number) => String(Number(v.toFixed(d))).replace(".", ",");
  return [e.header, ...t.map((v, i) => [show(v, 3), show(u[i], 2), show(e.rest + y[i] + e.noise * random(), e.digits)].join(";"))].join("\n") + "\n";
}

export const SAMPLES: Sample[] = [
  {
    id: "moteur", title: "Moteur à courant continu", text: "Vitesse après une mise sous 12 V.",
    csv: () => csv({ header: "Temps (s);Tension (V);Vitesse (rad/s)", num: [8.2], den: [0.35, 1], delay: 0, h: 0.01, points: 260, u: (t) => (t >= 0.2 ? 12 : 0), rest: 0, noise: 0.9, digits: 1 }),
  },
  {
    id: "four", title: "Four électrique", text: "Température quand la puissance passe de 20 à 45 %.",
    csv: () => csv({ header: "Temps (s);Puissance (%);Température (°C)", num: [2.4], den: [140, 1], delay: 22, h: 2, points: 420, u: (t) => (t >= 60 ? 45 : 20), rest: 68, noise: 0.35, digits: 1 }),
  },
  {
    id: "suspension", title: "Masse et ressort", text: "Position après un effort de 10 N.",
    csv: () => csv({ header: "Temps (s);Effort (N);Position (mm)", num: [1.6 * 64], den: [1, 2 * 0.18 * 8, 64], delay: 0, h: 0.01, points: 420, u: (t) => (t >= 0.3 ? 10 : 0), rest: 0, noise: 0.25, digits: 2 }),
  },
];
