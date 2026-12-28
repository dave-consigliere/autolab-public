import { DEFAULT_FORM, Form, PlantKind } from "./form";
import { View, VIEWS } from "./presets";

export const LAB = "/laboratoire";
export const PREFIX = "#reglage?";
const KINDS: PlantKind[] = ["first", "second", "integrator", "general"];

/** Adresse du laboratoire avec un réglage donné. Seules les valeurs modifiées y figurent. */
export function labLink(form: Partial<Form>, view: View = "time", tune = false): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(form)) {
    if (value !== DEFAULT_FORM[key as keyof Form]) q.set(key, String(value));
  }
  if (view !== "time") q.set("vue", view);
  // Ouvre le réglage automatique à l'arrivée.
  if (tune) q.set("regler", "1");
  return `${LAB}${PREFIX}${q}`;
}

/** Le réglage porté par un lien (`#reglage?…`), pour l'emmener vers une autre page. */
export const settingOf = (link: string): string => (link.includes("#") ? link.slice(link.indexOf("#")) : "");

/** Relit un lien. Une valeur inconnue ou du mauvais type est ignorée. */
export function readLabLink(hash: string): { form: Form; view: View; tune: boolean } | null {
  if (!hash.startsWith(PREFIX)) return null;
  const q = new URLSearchParams(hash.slice(PREFIX.length));
  const form: Record<string, unknown> = { ...DEFAULT_FORM };
  for (const [key, base] of Object.entries(DEFAULT_FORM)) {
    const text = q.get(key);
    if (text === null) continue;
    if (typeof base === "number") {
      const v = Number(text);
      if (text !== "" && Number.isFinite(v)) form[key] = v;
    } else if (typeof base === "boolean") form[key] = text === "true";
    else if (key !== "kind" || KINDS.includes(text as PlantKind)) form[key] = text.slice(0, 200);
  }
  const view = VIEWS.find(([id]) => id === q.get("vue"))?.[0] ?? "time";
  return { form: form as unknown as Form, view, tune: q.get("regler") === "1" };
}
