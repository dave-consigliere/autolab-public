import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { analyse } from "@/shared/lib/engine";
import { defaults, systemForm, SYSTEMS } from "./systems";
import { TPS } from "./tps";

/** Cadre des petites courbes. */
export const SPARK = { w: 240, h: 64 };
const POINTS = 60;

/** Vraie réponse à un échelon, réduite à un tracé SVG. Vide si le réglage ne se calcule pas. */
export function spark(form: Partial<Form>): string {
  const built = buildScenario({ ...DEFAULT_FORM, ...form });
  if (!built.ok) return "";
  const { t, y } = analyse(built.scenario).time;
  const step = Math.max(1, Math.floor(t.length / POINTS));
  const kept = t.map((_, i) => i).filter((i) => i % step === 0 || i === t.length - 1);
  const lo = Math.min(0, ...kept.map((i) => y[i]));
  const hi = Math.max(...kept.map((i) => y[i]));
  const end = t[t.length - 1] || 1;
  const pad = 4;
  return kept.map((i, k) => {
    const px = (SPARK.w * t[i]) / end;
    const py = SPARK.h - pad - ((SPARK.h - 2 * pad) * (y[i] - lo)) / (hi - lo || 1);
    return `${k ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
  }).join("");
}

/** Courbes du sommaire, calculées à la construction du site. */
export const sparks = (): Record<string, string> => Object.fromEntries([
  ...TPS.map((t) => [t.id, spark({ ...t.start, ...t.steps[0].set })]),
  ...SYSTEMS.map((s) => [s.id, spark(systemForm(s, defaults(s)))]),
]);
