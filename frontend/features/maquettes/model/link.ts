import { labLink } from "@/features/simulation-workspace/model/link";
import { systemForm, Values } from "@/features/apprendre/model/systems";
import type { Pid } from "@/shared/lib/engine";
import { initial, Rig, RIGS } from "./rigs";

export interface Setup {
  rig: Rig;
  values: Values;
  gains: Pid;
}

export const fresh = (rig: Rig): Setup => ({ rig, values: initial(rig), gains: rig.gains });

const GAINS = ["kp", "ki", "kd", "tf"] as const;

/** Adresse d'une maquette, avec les seules valeurs modifiées. */
export function rigLink(rig: Rig, values: Values, gains: Pid): string {
  const base = initial(rig);
  const q = new URLSearchParams();
  for (const [key, v] of Object.entries(values)) if (key in base && v !== base[key]) q.set(key, String(v));
  for (const key of GAINS) if (gains[key] !== rig.gains[key]) q.set(key, String(gains[key]));
  const text = q.toString();
  return `/maquettes#${rig.id}${text && `?${text}`}`;
}

/** Relit un lien. Une valeur impossible est ignorée. */
export function readRigLink(hash: string): Setup | null {
  const [id, text] = hash.replace(/^#/, "").split("?");
  const rig = RIGS.find((r) => r.id === id);
  if (!rig) return null;
  const s = fresh(rig);
  const q = new URLSearchParams(text);
  const read = (key: string, valid: (v: number) => boolean): number | null => {
    const v = Number(q.get(key) ?? NaN);
    return Number.isFinite(v) && valid(v) ? v : null;
  };
  const values = { ...s.values };
  for (const { key, min } of [...rig.system.quantities, rig.actuator]) values[key] = read(key, (v) => (min === 0 ? v >= 0 : v > 0)) ?? values[key];
  const gains = { ...s.gains };
  for (const key of GAINS) gains[key] = read(key, (v) => key !== "tf" || v >= 0.001) ?? gains[key];
  return { rig, values, gains };
}

/** La même boucle dans le laboratoire, sur le modèle linéarisé. */
export const labOf = ({ rig, values, gains }: Setup): string => labLink({ ...systemForm(rig.system, values), loop: true, ...gains });
