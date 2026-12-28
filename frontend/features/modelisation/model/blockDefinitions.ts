export type BlockKind =
  | "step-input" | "ramp" | "sine" | "disturbance" | "sum" | "gain" | "saturation" | "pid"
  | "first-order" | "second-order" | "integrator" | "transfer" | "delay" | "scope"
  | "constant" | "pulse" | "product" | "function" | "minmax" | "dead-zone"
  | "compare" | "gate" | "relay" | "switch" | "latch"
  | "subsystem" | "inport" | "outport";

export type Params = Record<string, number | string>;

/** Champ réglable d'un bloc. `above` et `atLeast` bornent la saisie. */
export interface ParamField {
  key: string;
  label: string;
  unit?: string;
  above?: number;
  atLeast?: number;
  atMost?: number;
  text?: boolean;
  /** Choix dans une liste : valeur enregistrée et nom affiché. */
  options?: [value: string, name: string][];
  /** Course du curseur : minimum, maximum, pas. La saisie au clavier peut en sortir. */
  range?: [number, number, number];
}

export interface BlockDefinition {
  kind: BlockKind;
  label: string;
  /** Nom de la palette. */
  short: string;
  description: string;
  badge: "Source" | "Opérateur" | "Commande" | "Procédé" | "Maths" | "Logique" | "Mesure" | "Structure";
  /** Nombre d'entrées à la pose. Trois pour le sommateur (gauche, bas, haut). Voir `inputsOf` pour un bloc réglé. */
  inputs: 0 | 1 | 2 | 3;
  /** Repère écrit devant chaque entrée, quand leur ordre compte. */
  marks?: string[];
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
    kind: "constant", label: "Constante", short: "Constante", description: "Une valeur fixe : seuil, niveau, coefficient.", badge: "Source",
    inputs: 0, output: true, fields: [{ key: "amplitude", label: "Valeur", range: [-10, 10, 0.1] }], defaults: { amplitude: 1 },
  },
  {
    kind: "ramp", label: "Rampe", short: "Rampe", description: "Consigne qui monte à vitesse constante. Elle révèle l’erreur de traînage.", badge: "Source",
    inputs: 0, output: true, fields: [{ key: "slope", label: "Pente", unit: "/s", range: [-5, 5, 0.1] }], defaults: { slope: 1 },
  },
  {
    kind: "sine", label: "Sinus", short: "Sinus", description: "A·sin(ω·t). Montre le gain et le déphasage à une pulsation.", badge: "Source",
    inputs: 0, output: true,
    fields: [{ key: "amplitude", label: "Amplitude", range: [-5, 5, 0.1] }, { key: "omega", label: "Pulsation ω", unit: "rad/s", above: 0, range: [0.1, 20, 0.1] }],
    defaults: { amplitude: 1, omega: 2 },
  },
  {
    kind: "pulse", label: "Créneaux", short: "Créneaux", description: "Alterne entre 0 et l’amplitude. Le rapport cyclique est la part de la période passée en haut.", badge: "Source",
    inputs: 0, output: true,
    fields: [
      { key: "amplitude", label: "Amplitude", range: [-5, 5, 0.1] }, { key: "period", label: "Période", unit: "s", above: 0, range: [0.1, 20, 0.1] },
      { key: "duty", label: "Rapport cyclique", unit: "%", above: 0, atMost: 100, range: [5, 100, 5] },
    ],
    defaults: { amplitude: 1, period: 4, duty: 50 },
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
    kind: "scope", label: "Sortie / Scope", short: "Sortie", description: "Trace le signal qu’elle reçoit. Quatre au maximum.", badge: "Mesure",
    inputs: 1, output: false, fields: [], defaults: {},
  },
  {
    kind: "product", label: "Produit", short: "Produit", description: "Multiplie ou divise deux signaux.", badge: "Maths",
    inputs: 2, output: true, fields: [{ key: "op", label: "Opération", options: [["mul", "a × b"], ["div", "a ÷ b"]] }], defaults: { op: "mul" }, marks: ["a", "b"],
  },
  {
    kind: "function", label: "Fonction", short: "Fonction", description: "Applique une fonction au signal. La racine d’un nombre négatif vaut 0.", badge: "Maths",
    inputs: 1, output: true,
    fields: [{ key: "fn", label: "Fonction", options: [["abs", "|u|"], ["square", "u²"], ["sqrt", "√u"], ["sin", "sin u"], ["cos", "cos u"], ["exp", "eᵘ"]] }],
    defaults: { fn: "square" },
  },
  {
    kind: "minmax", label: "Min / Max", short: "Min / Max", description: "Garde le plus petit ou le plus grand des deux signaux.", badge: "Maths",
    inputs: 2, output: true, fields: [{ key: "keep", label: "Garder", options: [["min", "le plus petit"], ["max", "le plus grand"]] }], defaults: { keep: "min" }, marks: ["a", "b"],
  },
  {
    kind: "dead-zone", label: "Zone morte", short: "Zone morte", description: "Le signal est nul entre les deux seuils, comme un frottement ou un jeu à vaincre.", badge: "Maths",
    inputs: 1, output: true,
    fields: [{ key: "min", label: "Seuil bas", range: [-5, 5, 0.1] }, { key: "max", label: "Seuil haut", range: [-5, 5, 0.1] }],
    defaults: { min: -0.5, max: 0.5 },
  },
  {
    kind: "compare", label: "Comparateur", short: "Comparer", description: "Vaut 1 si la comparaison est vraie, 0 sinon.", badge: "Logique",
    inputs: 2, output: true, fields: [{ key: "test", label: "Test", options: [[">", "a > b"], [">=", "a ≥ b"], ["<", "a < b"], ["<=", "a ≤ b"]] }], defaults: { test: ">" }, marks: ["a", "b"],
  },
  {
    kind: "gate", label: "Porte logique", short: "Porte", description: "Combine des signaux vrais (au-dessus de 0,5) ou faux. La sortie vaut 0 ou 1.", badge: "Logique",
    inputs: 2, output: true,
    fields: [{ key: "gate", label: "Porte", options: [["and", "ET"], ["or", "OU"], ["xor", "OU exclusif"], ["nand", "NON-ET"], ["nor", "NON-OU"], ["not", "NON"]] }],
    defaults: { gate: "and" },
  },
  {
    kind: "relay", label: "Relais", short: "Relais", description: "Tout ou rien avec hystérésis : s’enclenche au-dessus d’un seuil, se relâche sous l’autre. Un thermostat, par exemple.", badge: "Logique",
    inputs: 1, output: true,
    fields: [
      { key: "on", label: "Seuil d’enclenchement", range: [-5, 5, 0.1] }, { key: "off", label: "Seuil de relâchement", range: [-5, 5, 0.1] },
      { key: "high", label: "Sortie enclenchée", range: [-10, 10, 0.1] }, { key: "low", label: "Sortie relâchée", range: [-10, 10, 0.1] },
    ],
    defaults: { on: 0.2, off: -0.2, high: 1, low: 0 },
  },
  {
    kind: "switch", label: "Commutateur", short: "Aiguillage", description: "Laisse passer l’entrée du haut si celle du milieu est vraie (au-dessus de 0,5), celle du bas sinon.", badge: "Logique",
    inputs: 3, output: true, fields: [], defaults: {}, marks: ["oui", "si", "non"],
  },
  {
    kind: "latch", label: "Bascule", short: "Bascule", description: "Mémoire : l’entrée S la met à 1, l’entrée R la remet à 0 et l’emporte.", badge: "Logique",
    inputs: 2, output: true, fields: [], defaults: {}, marks: ["S", "R"],
  },
  {
    kind: "subsystem", label: "Sous-système", short: "Groupe", description: "Un schéma dans un bloc. Un double-clic l’ouvre.", badge: "Structure",
    inputs: 1, output: true, fields: [], defaults: { ins: 1, outs: 1 },
  },
  {
    kind: "inport", label: "Entrée", short: "Port entrée", description: "Un signal qui arrive de l’extérieur du sous-système.", badge: "Structure",
    inputs: 0, output: true, fields: [], defaults: { index: 99 },
  },
  {
    kind: "outport", label: "Sortie", short: "Port sortie", description: "Un signal que le sous-système rend à l’extérieur.", badge: "Structure",
    inputs: 1, output: false, fields: [], defaults: { index: 99 },
  },
];

export const DEFINITIONS = Object.fromEntries(BLOCKS.map((b) => [b.kind, b])) as Record<BlockKind, BlockDefinition>;

/** Entrées et sorties d'un bloc avec ses réglages : une porte NON n'a qu'une entrée, un sous-système a celles qu'on lui dessine. */
export function inputsOf(kind: BlockKind, params: Params): number {
  if (kind === "subsystem") return Number(params.ins);
  return kind === "gate" && params.gate === "not" ? 1 : DEFINITIONS[kind].inputs;
}
export const outputsOf = (kind: BlockKind, params: Params): number => (kind === "subsystem" ? Number(params.outs) : Number(DEFINITIONS[kind].output));

export const isPort = (kind: BlockKind) => kind === "inport" || kind === "outport";
/** Un bloc que l'on peut insérer sur une liaison. */
export const passes = (kind: BlockKind, params: Params = DEFINITIONS[kind].defaults) => inputsOf(kind, params) > 0 && outputsOf(kind, params) > 0;
