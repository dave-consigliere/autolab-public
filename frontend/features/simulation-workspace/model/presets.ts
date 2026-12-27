import { DEFAULT_FORM, Form } from "./form";

export const VIEWS = [
  ["all", "Tout"], ["time", "Temporel"], ["bode", "Bode"], ["nyquist", "Nyquist"], ["black", "Black"], ["evans", "Evans"],
] as const;
export type View = (typeof VIEWS)[number][0];

export interface Preset {
  title: string;
  text: string;
  badge: string;
  view: View;
  form: Form;
}

const preset = (title: string, text: string, badge: string, view: View, form: Partial<Form>): Preset => ({
  title, text, badge, view, form: { ...DEFAULT_FORM, ...form },
});

export const PRESETS: Preset[] = [
  preset("Montée stable", "Réponse d'un 1er ordre et temps d'établissement.", "1er ordre", "all",
    { kind: "first", K: 2, tau: 1.5 }),
  preset("Résonance contrôlée", "Dépassement et oscillations d'un 2nd ordre sous-amorti.", "2nd ordre", "all",
    { kind: "second", K: 2, zeta: 0.4, wn: 5 }),
  preset("Régulation avec perturbation", "Le PI ramène la sortie à la consigne après une charge à 5 s.", "PID", "all",
    { kind: "first", K: 2, tau: 1.5, loop: true, kp: 2, ki: 1, kd: 0, disturb: true, distTime: 5, distAmp: -1, autoDuration: false, duration: 15 }),
  preset("Diagnostic fréquentiel", "Lire le gain, la phase et les marges sur Bode.", "Bode", "bode",
    { kind: "second", K: 2, zeta: 0.4, wn: 5 }),
  preset("Boucle avec retard", "Le retard mange la marge de phase : cherchez la limite.", "Retard", "all",
    { kind: "first", K: 2, tau: 1.5, delay: 0.5, loop: true, kp: 1.5, ki: 0.8, kd: 0 }),
];
