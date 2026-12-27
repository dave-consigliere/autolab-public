import type { Form } from "@/features/simulation-workspace/model/form";
import { formatNumber, IdentifiedModel, ModelKind } from "@/shared/lib/engine";

export const KIND_NAMES: Record<ModelKind, string> = { first: "1er ordre", second: "2nd ordre", integrator: "Intégrateur" };

/** Paramètres du modèle, prêts à afficher. */
export function parameters(m: IdentifiedModel): [string, string][] {
  const n = (v: number) => formatNumber(v, 3);
  const seconds = (v: number) => `${n(v)} s`;
  return [
    ["Gain K", n(m.K)],
    ...(m.kind === "second"
      ? [["Amortissement ζ", n(m.zeta)], ["Pulsation propre ωn", `${n(m.wn)} rad/s`]] as [string, string][]
      : [["Constante de temps τ", seconds(m.tau)]] as [string, string][]),
    ["Retard pur L", seconds(m.delay)],
  ];
}

/** Le même modèle, dans les réglages du laboratoire. */
export function modelForm(m: IdentifiedModel): Partial<Form> {
  const r = (v: number) => Number(v.toPrecision(4));
  const common = { kind: m.kind, K: r(m.K), delay: r(m.delay) };
  return m.kind === "second" ? { ...common, zeta: r(m.zeta), wn: r(m.wn) } : { ...common, tau: r(m.tau) };
}
