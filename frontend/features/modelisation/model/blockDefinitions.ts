export type BlockKind =
  | "step-input" | "ramp" | "sine" | "disturbance" | "sum" | "gain" | "saturation" | "pid"
  | "first-order" | "second-order" | "integrator" | "transfer" | "delay" | "scope";

export type Params = Record<string, number | string>;

/** Champ réglable d'un bloc. `above` et `atLeast` bornent la saisie. */
export interface ParamField {
  key: string;
  label: string;
  unit?: string;
  above?: number;
  atLeast?: number;
  text?: boolean;
  /** Course du curseur : minimum, maximum, pas. La saisie au clavier peut en sortir. */
  range?: [number, number, number];
}

export interface BlockDefinition {
  kind: BlockKind;
  label: string;
  /** Nom de la palette. */
  short: string;
  description: string;
  badge: "Source" | "Opérateur" | "Commande" | "Procédé" | "Mesure";
  /** Entrées : une seule en général, trois pour le sommateur (gauche, bas, haut). */
  inputs: 0 | 1 | 3;
  output: boolean;
  fields: ParamField[];
  defaults: Params;
}

const K: ParamField = { key: "K", label: "Gain K", range: [0, 10, 0.1] };

export const BLOCKS: BlockDefinition[] = [
  {
    kind: "step-input", label: "Entrée échelon", short: "Échelon", description: "Consigne appliquée à t = 0.", badge: "Source",
    inputs: 0, output: true, fields: [{ key: "amplitude", label: "Amplitude", range: [-5, 5, 0.1] }], defaults: { amplitude: 1 },
  },
  {
    kind: "ramp", label: "Rampe", short: "Rampe", description: "Consigne qui monte à vitesse constante. Elle révèle l'erreur de traînage.", badge: "Source",
    inputs: 0, output: true, fields: [{ key: "slope", label: "Pente", unit: "/s", range: [-5, 5, 0.1] }], defaults: { slope: 1 },
  },
  {
    kind: "sine", label: "Sinus", short: "Sinus", description: "A·sin(ω·t). Montre le gain et le déphasage à une pulsation.", badge: "Source",
    inputs: 0, output: true,
    fields: [{ key: "amplitude", label: "Amplitude", range: [-5, 5, 0.1] }, { key: "omega", label: "Pulsation ω", unit: "rad/s", above: 0, range: [0.1, 20, 0.1] }],
    defaults: { amplitude: 1, omega: 2 },
  },
  {
    kind: "disturbance", label: "Perturbation", short: "Perturbation", description: "Échelon qui arrive en cours de route.", badge: "Source",
    inputs: 0, output: true,
    fields: [{ key: "amplitude", label: "Amplitude", range: [-5, 5, 0.1] }, { key: "time", label: "Instant", unit: "s", atLeast: 0, range: [0, 30, 0.5] }],
    defaults: { amplitude: -1, time: 5 },
  },
  {
    kind: "sum", label: "Sommateur", short: "Sommateur", description: "Ajoute ou soustrait ses entrées. Il ferme les boucles.", badge: "Opérateur",
    inputs: 3, output: true, fields: [], defaults: { signs: "+-+" },
  },
  {
    kind: "gain", label: "Gain", short: "Gain", description: "Multiplie le signal par une constante.", badge: "Opérateur",
    inputs: 1, output: true, fields: [K], defaults: { K: 2 },
  },
  {
    kind: "saturation", label: "Saturation", short: "Saturation", description: "Borne le signal, comme un actionneur réel.", badge: "Opérateur",
    inputs: 1, output: true,
    fields: [{ key: "min", label: "Minimum", range: [-10, 10, 0.1] }, { key: "max", label: "Maximum", range: [-10, 10, 0.1] }],
    defaults: { min: -1, max: 1 },
  },
  {
    kind: "pid", label: "Correcteur PID", short: "PID", description: "Kp + Ki/s + Kd·s/(Tf·s + 1).", badge: "Commande",
    inputs: 1, output: true,
    fields: [
      { key: "Kp", label: "Proportionnel Kp", range: [0, 20, 0.1] }, { key: "Ki", label: "Intégral Ki", range: [0, 10, 0.1] }, { key: "Kd", label: "Dérivé Kd", range: [0, 5, 0.05] },
      { key: "Tf", label: "Filtre de la dérivée Tf", unit: "s", above: 0, range: [0.01, 0.5, 0.01] },
    ],
    defaults: { Kp: 2, Ki: 1, Kd: 0, Tf: 0.05 },
  },
  {
    kind: "first-order", label: "Système 1er ordre", short: "1er ordre", description: "K / (τ·s + 1).", badge: "Procédé",
    inputs: 1, output: true, fields: [K, { key: "tau", label: "Constante de temps τ", unit: "s", above: 0, range: [0.1, 10, 0.1] }],
    defaults: { K: 2, tau: 1.5 },
  },
  {
    kind: "second-order", label: "Système 2nd ordre", short: "2nd ordre", description: "K·ωn² / (s² + 2ζωn·s + ωn²).", badge: "Procédé",
    inputs: 1, output: true,
    fields: [K, { key: "zeta", label: "Amortissement ζ", range: [0, 2, 0.05] }, { key: "omega_n", label: "Pulsation propre ωn", unit: "rad/s", above: 0, range: [0.5, 20, 0.5] }],
    defaults: { K: 2, zeta: 0.4, omega_n: 5 },
  },
  {
    kind: "integrator", label: "Intégrateur", short: "Intégrateur", description: "K / s.", badge: "Procédé",
    inputs: 1, output: true, fields: [K], defaults: { K: 1 },
  },
  {
    kind: "transfer", label: "Fonction de transfert", short: "Transfert", description: "Numérateur et dénominateur au choix.", badge: "Procédé",
    inputs: 1, output: true,
    fields: [{ key: "num", label: "Numérateur", text: true }, { key: "den", label: "Dénominateur", text: true }],
    defaults: { num: "1", den: "(s+1)^3" },
  },
  {
    kind: "delay", label: "Retard pur", short: "Retard", description: "Le signal ressort après L secondes.", badge: "Procédé",
    inputs: 1, output: true, fields: [{ key: "L", label: "Retard L", unit: "s", atLeast: 0, range: [0, 5, 0.05] }], defaults: { L: 0.5 },
  },
  {
    kind: "scope", label: "Sortie / Scope", short: "Sortie", description: "Trace le signal qu'elle reçoit. Quatre au maximum.", badge: "Mesure",
    inputs: 1, output: false, fields: [], defaults: {},
  },
];

export const DEFINITIONS = Object.fromEntries(BLOCKS.map((b) => [b.kind, b])) as Record<BlockKind, BlockDefinition>;
