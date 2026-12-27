import { defaults, Quantity, RealSystem, SYSTEMS, Values } from "@/features/apprendre/model/systems";
import type { TuneRequest } from "@/shared/lib/engine";

export type { Values };

/** Une maquette : la physique complète, limites comprises, d'un système réel de l'espace « Apprendre ». */
export interface Rig {
  id: string;
  name: string;
  text: string;
  /** Le système linéarisé correspondant : mêmes grandeurs, mêmes unités, donc mêmes gains. */
  system: RealSystem;
  /** Limite de l'actionneur, réglable comme les autres grandeurs. */
  actuator: Quantity;
  output: { name: string; unit: string; /** De l'unité de calcul à l'unité affichée. */ factor: number };
  input: { name: string; unit: string };
  /** Consignes possibles et consigne de départ, en unité affichée. */
  setpoint: (v: Values) => { min: number; max: number; step: number; value: number };
  /** Commande minimale et maximale. */
  limits: (v: Values) => [number, number];
  start: (v: Values) => number[];
  y: (x: number[]) => number;
  /** Dérivée de l'état. `d` : effort de la main. `road` : hauteur du sol et sa vitesse. */
  slope: (v: Values, x: number[], u: number, d: number, road: [number, number]) => number[];
  /** Butées mécaniques, appliquées après chaque pas. */
  stops: (v: Values, x: number[]) => number[];
  /** Effort maximal de la main, et écart qui le produit. */
  hand: (v: Values) => { max: number; reach: number };
  gains: { kp: number; ki: number; kd: number; tf: number };
  /** Accélération du temps : une cuve met plusieurs minutes à se remplir. */
  speed: number;
  /** Écart de consigne typique. */
  typical: (v: Values) => number;
  tries: string[];
}

const G = 9.81;
const DEG = 180 / Math.PI;
const system = (id: string) => SYSTEMS.find((s) => s.id === id)!;
const bounded = (x: number[], i: number, lo: number, hi: number, rebound = 0): number[] => {
  if (x[i] >= lo && x[i] <= hi) return x;
  const out = [...x];
  out[i] = Math.min(hi, Math.max(lo, x[i]));
  if (i + 1 < x.length && x[i + 1] * (x[i] > hi ? 1 : -1) > 0) out[i + 1] = -rebound * x[i + 1];
  return out;
};

/** Débit de sortie selon Torricelli : rien ne sort d'une cuve vide. */
export const outflow = ({ H, Q }: Values, h: number) => Q * Math.sqrt(Math.max(0, h) / H);

/** Angle à partir duquel le moteur ne peut plus redresser le pendule, ou null s'il le peut toujours. */
export function pointOfNoReturn({ m, l, umax }: Values): number | null {
  const ratio = umax / (m * G * l);
  return ratio >= 1 ? null : Math.asin(ratio);
}

export const RIGS: Rig[] = [
  {
    id: "pendule", name: "Pendule", text: "Un moteur au pivot tient la tige debout. Poussez-la : jusqu'où peut-il la rattraper ?", system: system("pendule"),
    actuator: { key: "umax", label: "Couple maximal", unit: "N·m", value: 0.8, min: 0.1, max: 10, step: 0.1 },
    output: { name: "Angle", unit: "°", factor: DEG }, input: { name: "Couple", unit: "N·m" },
    setpoint: () => ({ min: -30, max: 30, step: 1, value: 0 }),
    limits: ({ umax }) => [-umax, umax],
    start: () => [0.2, 0], y: (x) => x[0],
    slope: ({ m, l }, x, u, d) => [x[1], (G / l) * Math.sin(x[0]) + (u + d) / (m * l * l)],
    stops: (_, x) => bounded(x, 0, -Math.PI / 2, Math.PI / 2, 0.25),
    hand: ({ m, l }) => ({ max: 1.3 * m * G * l, reach: 0.5 }),
    gains: { kp: 8, ki: 5, kd: 1.2, tf: 0.01 }, speed: 1, typical: () => 0.17,
    tries: [
      "Passez « À la main » et essayez de tenir la tige avec le curseur. C'est le travail que fait le PID.",
      "Mettez Kd à zéro : plus rien n'amortit le mouvement et la tige oscille jusqu'à tomber.",
      "Baissez le couple maximal : la zone rouge s'élargit. Au-delà, aucun réglage ne rattrape la chute.",
    ],
  },
  {
    id: "moteur", name: "Moteur", text: "Un bras monté sur un moteur électrique rejoint l'angle demandé. Retenez-le pour sentir sa raideur.", system: system("moteur-position"),
    actuator: { key: "umax", label: "Tension maximale", unit: "V", value: 12, min: 1, max: 48, step: 1 },
    output: { name: "Angle", unit: "°", factor: DEG }, input: { name: "Tension", unit: "V" },
    setpoint: () => ({ min: -180, max: 180, step: 5, value: 90 }),
    limits: ({ umax }) => [-umax, umax],
    start: () => [0, 0, 0], y: (x) => x[0],
    slope: ({ R, L, K, J, f }, x, u, d) => [x[1], (K * x[2] - f * 1e-3 * x[1] + d) / (J * 1e-3), (u - R * x[2] - K * x[1]) / (L * 1e-3)],
    stops: (_, x) => x,
    hand: ({ K, R, umax }) => ({ max: (0.8 * K * umax) / R, reach: 1.2 }),
    gains: { kp: 8, ki: 0, kd: 0.3, tf: 0.01 }, speed: 1, typical: () => 1.5,
    tries: [
      "Retenez le bras à la souris ou au doigt : sans action intégrale, il garde un écart tant que vous tirez.",
      "Ajoutez Ki et recommencez : le moteur force de plus en plus pour revenir à la consigne.",
      "Augmentez l'inertie J : le même réglage dépasse et oscille.",
    ],
  },
  {
    id: "cuve", name: "Cuve", text: "Une pompe remplit la cuve pendant qu'elle se vide par le bas. Versez ou retirez de l'eau.", system: system("cuve"),
    actuator: { key: "umax", label: "Débit maximal de la pompe", unit: "L/s", value: 15, min: 1, max: 100, step: 1 },
    output: { name: "Niveau", unit: "m", factor: 1 }, input: { name: "Débit ajouté", unit: "L/s" },
    setpoint: ({ H }) => ({ min: 0, max: Number((1.8 * H).toPrecision(2)), step: 0.05, value: H }),
    // La commande s'ajoute au débit de repos ; la pompe ne peut pas aspirer.
    limits: ({ Q, umax }) => [-Q, Math.max(umax - Q, 0)],
    start: ({ H }) => [0.4 * H], y: (x) => x[0],
    slope: (v, x, u, d) => [((v.Q + u + d - outflow(v, x[0])) * 1e-3) / v.S],
    stops: ({ H }, x) => bounded(x, 0, 0, 2 * H),
    hand: ({ Q }) => ({ max: 2 * Q, reach: 0.3 }),
    gains: { kp: 20, ki: 0.15, kd: 0, tf: 1 }, speed: 30, typical: ({ H }) => 0.5 * H,
    tries: [
      "Montez la consigne d'un coup : la pompe sature, et le niveau grimpe en ligne droite quel que soit le réglage.",
      "Demandez un niveau bas : la pompe s'arrête, mais la cuve ne se vide pas plus vite que la gravité.",
      "Réglez la boucle à 1 m puis à 0,2 m : la réponse change, car l'écoulement n'est pas linéaire.",
    ],
  },
  {
    id: "suspension", name: "Suspension", text: "Un vérin tient la caisse à sa hauteur. Passez une bosse, avec et sans régulateur.", system: system("suspension"),
    actuator: { key: "umax", label: "Force maximale du vérin", unit: "N", value: 25, min: 1, max: 500, step: 1 },
    output: { name: "Hauteur", unit: "cm", factor: 100 }, input: { name: "Force", unit: "N" },
    setpoint: () => ({ min: -15, max: 15, step: 1, value: 0 }),
    limits: ({ umax }) => [-umax, umax],
    start: () => [-0.12, 0], y: (x) => x[0],
    slope: ({ m, c, k }, x, u, d, [z, dz]) => [x[1], (u + d - c * (x[1] - dz) - k * (x[0] - z)) / m],
    stops: (_, x) => bounded(x, 0, -0.25, 0.25, 0.1),
    hand: ({ k, umax }) => ({ max: Math.max(0.25 * k, umax), reach: 0.12 }),
    gains: { kp: 100, ki: 200, kd: 20, tf: 0.02 }, speed: 1, typical: () => 0.1,
    tries: [
      "Passez « À la main », laissez la force à zéro et lancez une bosse : la caisse oscille longtemps.",
      "Revenez au PID et relancez la bosse : le vérin absorbe le choc.",
      "Appuyez sur la caisse avec la souris, puis lâchez : la remontée montre l'amortissement de la boucle.",
    ],
  },
];

export const initial = (rig: Rig): Values => ({ ...defaults(rig.system), [rig.actuator.key]: rig.actuator.value });

/** Demande de réglage automatique, sur le modèle linéarisé. Un PI suffit au premier ordre. */
export function tuningRequest(rig: Rig, v: Values): TuneRequest {
  const { num, den } = rig.system.transfer(v);
  return { plant: { num, den, delay: 0 }, controller: den.length > 2 ? "PID" : "PI", priority: "fast", limits: null };
}
