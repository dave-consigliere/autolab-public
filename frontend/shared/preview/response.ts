import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { analyse } from "@/shared/lib/engine";
import type { Point } from "./art";

/** Réponse à un échelon calculée par le moteur, ramenée entre 0 et 1. Vide si le réglage ne se calcule pas. */
export function response(form: Partial<Form>, count = 90): Point[] {
  const built = buildScenario({ ...DEFAULT_FORM, ...form });
  if (!built.ok) return [];
  const { t, y } = analyse(built.scenario).time;
  const end = t[t.length - 1] || 1;
  const lo = Math.min(0, ...y);
  const span = Math.max(...y) - lo || 1;
  const last = t.length - 1;
  return Array.from({ length: count + 1 }, (_, k) => {
    const i = Math.round((k / count) * last);
    return [t[i] / end, (y[i] - lo) / span];
  });
}
