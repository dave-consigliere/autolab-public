import type { Pair, Window } from "@/shared/lib/engine";

export interface Parameter {
  name: string;
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  step: number;
}

export interface NonlinearSystem {
  id: string;
  name: string;
  text: string;
  /** Second membre de ẋ1 et ẋ2. */
  equations: Pair2<string>;
  /** Ce que représentent les deux états. */
  states: Pair2<{ name: string; unit: string }>;
  parameters: Parameter[];
  /** Commande constante ; absente si les équations n'en ont pas. */
  input?: Omit<Parameter, "name">;
  /** État pris comme sortie du modèle linéarisé. */
  output: 1 | 2;
  start: Pair;
  view: Window;
  duration: number;
}
type Pair2<T> = [T, T];

export const SYSTEMS: NonlinearSystem[] = [
  {
    id: "pendule", name: "Pendule", text: "Poussez-le assez fort, et il fait un tour complet avant de se poser.",
    equations: ["x2", "-9,81/l*sin(x1) - d*x2 + u"], states: [{ name: "angle", unit: "rad" }, { name: "vitesse", unit: "rad/s" }],
    parameters: [
      { name: "l", label: "Longueur l", unit: "m", value: 1, min: 0.2, max: 3, step: 0.1 },
      { name: "d", label: "Frottement d", unit: "1/s", value: 0.4, min: 0, max: 3, step: 0.1 },
    ],
    input: { label: "Couple u", unit: "1/s²", value: 0, min: -12, max: 12, step: 0.5 }, output: 1,
    start: [-2.5, 6], view: { x: [-7, 10], y: [-10, 10] }, duration: 15,
  },
  {
    id: "van-der-pol", name: "Van der Pol", text: "Quel que soit le départ, on finit sur la même oscillation.",
    equations: ["x2", "mu*(1 - x1^2)*x2 - x1 + u"], states: [{ name: "tension", unit: "" }, { name: "sa dérivée", unit: "" }],
    parameters: [{ name: "mu", label: "Non-linéarité μ", value: 1, min: 0, max: 5, step: 0.1 }],
    input: { label: "Commande u", value: 0, min: -2, max: 2, step: 0.1 }, output: 1,
    start: [0.3, 0], view: { x: [-4, 4], y: [-5, 5] }, duration: 30,
  },
  {
    id: "duffing", name: "Deux positions", text: "Deux positions de repos : un rien au départ change celle qui l'emporte.",
    equations: ["x2", "x1 - x1^3 - d*x2 + u"], states: [{ name: "position", unit: "" }, { name: "vitesse", unit: "" }],
    parameters: [{ name: "d", label: "Frottement d", value: 0.25, min: 0, max: 2, step: 0.05 }],
    input: { label: "Force u", value: 0, min: -1, max: 1, step: 0.05 }, output: 1,
    start: [-1.6, 1.4], view: { x: [-2.4, 2.4], y: [-2.2, 2.2] }, duration: 40,
  },
  {
    id: "proies", name: "Proies et prédateurs", text: "Les deux populations se poursuivent sans fin, chaque départ sur sa boucle.",
    equations: ["a*x1 - b*x1*x2", "c*x1*x2 - d*x2"], states: [{ name: "proies", unit: "" }, { name: "prédateurs", unit: "" }],
    parameters: [
      { name: "a", label: "Naissance des proies a", value: 1, min: 0.1, max: 3, step: 0.1 },
      { name: "b", label: "Prédation b", value: 0.5, min: 0.1, max: 2, step: 0.1 },
      { name: "c", label: "Croissance c", value: 0.2, min: 0.05, max: 1, step: 0.05 },
      { name: "d", label: "Mortalité d", value: 0.6, min: 0.1, max: 2, step: 0.1 },
    ],
    output: 1, start: [5, 1], view: { x: [-0.5, 12], y: [-0.4, 7] }, duration: 30,
  },
  {
    id: "cuves", name: "Deux cuves", text: "La vidange dépend de la racine du niveau : le modèle linéarisé change avec le débit.",
    equations: ["(u - a*sqrt(x1))/S", "(a*sqrt(x1) - a*sqrt(x2))/S"], states: [{ name: "niveau 1", unit: "m" }, { name: "niveau 2", unit: "m" }],
    parameters: [
      { name: "a", label: "Vidange a", value: 1, min: 0.2, max: 3, step: 0.1 },
      { name: "S", label: "Section S", unit: "m²", value: 1, min: 0.2, max: 4, step: 0.1 },
    ],
    input: { label: "Débit u", unit: "m³/s", value: 1, min: 0.1, max: 1.6, step: 0.05 }, output: 2,
    start: [0.2, 2.2], view: { x: [0, 3], y: [0, 3] }, duration: 15,
  },
];

export const CUSTOM = "libre";
