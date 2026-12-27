import { save } from "@/features/charts/exporters/download";
import type { Run } from "@/features/charts/components/charts";
import { VERDICTS } from "@/shared/components/VerdictBadge";
import { Analysis, formatNumber, formatPoly } from "@/shared/lib/engine";
import { explain, measures } from "./explain";

const table = (header: string[], rows: string[][]): string[] => [
  `| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`),
];

/** Compte rendu Markdown du réglage courant et des courbes gelées. */
export function buildReport(a: Analysis, frozen: Run[], date = new Date()): string {
  const { plant, pid, saturation, disturbance, duration } = a.scenario;
  const n = (v: number) => formatNumber(v);
  const { time, robust, robustTitle } = measures(a);
  const system = [
    `- Procédé : G(s) = (${formatPoly(plant.num)}) / (${formatPoly(plant.den)})${plant.delay > 0 ? `, retard ${n(plant.delay)} s` : ""}`,
    pid
      ? `- Régulateur : Kp = ${n(pid.kp)}, Ki = ${n(pid.ki)}, Kd = ${n(pid.kd)}${pid.kd !== 0 ? `, Tf = ${n(pid.tf)} s` : ""}`
      : "- Structure : procédé seul, sans régulateur",
    saturation && `- Commande limitée entre ${n(saturation.min)} et ${n(saturation.max)}${saturation.antiWindup ? ", avec anti-emballement" : ""}`,
    disturbance && `- Perturbation : ${n(disturbance.amplitude)} à l'entrée du procédé, à t = ${n(disturbance.time)} s`,
    `- Entrée : échelon unité, simulé sur ${n(duration)} s`,
  ].filter((l): l is string => Boolean(l));

  const lines = [
    "# AutoLab Pro : compte rendu de simulation", "",
    date.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }), "",
    "## Système étudié", "", ...system, "",
    "## Résultats", "",
    `**${VERDICTS[a.stability.verdict]}.** ${explain(a)}`, "",
    ...table(["Réponse temporelle", "Valeur"], time.map((r) => r.slice(0, 2))), "",
    ...table([robustTitle, "Valeur"], robust.map((r) => r.slice(0, 2))), "",
  ];
  if (frozen.length > 0) {
    const runs = [{ label: "Réglage courant", a }, ...frozen];
    lines.push("## Comparaison", "", ...table(
      ["Essai", "Stabilité", ...time.map(([name]) => name)],
      runs.map((r) => [r.label, VERDICTS[r.a.stability.verdict], ...measures(r.a).time.map(([, value]) => value)]),
    ), "");
  }
  return lines.join("\n");
}

export function downloadReport(a: Analysis, frozen: Run[]) {
  save(new Blob([buildReport(a, frozen)], { type: "text/markdown;charset=utf-8" }), "rapport_simulation.md");
}
