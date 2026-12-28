import type { Step } from "@/shared/components/Steps";
import { Analysis, formatNumber, Plant, Tuning } from "@/shared/lib/engine";

const n = (v: number) => formatNumber(v, 3);
const RAD = 180 / Math.PI;

/** Lignes « le vôtre / proposé ». Sans boucle en cours, la première colonne reste vide. */
export function compare(mine: Analysis | null, proposed: Analysis): [name: string, mine: string, proposed: string][] {
  const row = (name: string, read: (a: Analysis) => string): [string, string, string] => [name, mine ? read(mine) : "", read(proposed)];
  const stable = (a: Analysis) => a.stability.verdict === "stable";
  return [
    row("Stabilité", (a) => (stable(a) ? "stable" : a.stability.verdict === "marginal" ? "limite" : "instable")),
    row("Dépassement", (a) => (a.metrics.overshoot === null ? "–" : `${formatNumber(a.metrics.overshoot, 2)} %`)),
    row("Réponse à 5 %", (a) => (a.metrics.settlingTime === null ? "–" : `${n(a.metrics.settlingTime)} s`)),
    row("Marge de phase", (a) => (stable(a) && a.margins.phase ? `${formatNumber(a.margins.phase.value, 2)}°` : "–")),
    row("Commande maxi", (a) => (a.time.u && stable(a) ? n(a.time.u.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0)) : "–")),
  ];
}

/** Le calcul des gains, refaisable à la main. */
export function tuningSteps({ pid, wc, phaseMargin, g, ratio, n: filter, distance }: Tuning, plant: Plant): Step[] {
  const gain = Math.hypot(g.re, g.im);
  const angle = Math.atan2(g.im, g.re) * RAD;
  const need = ((((phaseMargin - 180 - angle + 180) % 360) + 360) % 360) - 180;
  const derivative = ratio > 0;
  return [
    { text: `AutoLab essaie de nombreux couples pulsation de coupure et marge de phase, puis garde le plus rapide qui reste assez loin du point −1. Ici :`, math: [`ω_{c} = ${n(wc)}\u202frad/s`, `M_{φ} = ${n(phaseMargin)}°`] },
    { text: `À cette pulsation, le système${plant.delay > 0 ? ", retard compris," : ""} vaut :`, math: [`|G(jω_{c})| = ${n(gain)}`, `arg G(jω_{c}) = ${n(angle)}°`] },
    { text: "Le régulateur doit ramener le gain de la boucle à 1 et sa phase à $M_{φ} − 180°$ :", math: [`|C(jω_{c})| = {1|${n(gain)}} = ${n(1 / gain)}`, `arg C(jω_{c}) = ${n(need)}°`] },
    derivative
      ? { text: `On choisit $T_{d} = ${n(ratio)}·T_{i}$ et une dérivée filtrée par $T_{f} = T_{d}/${filter}$. Il ne reste qu’une solution :`, math: [`K_{p} = ${n(pid.kp)}`, `T_{i} = {K_{p}|K_{i}} = ${n(pid.kp / pid.ki)}\u202fs`, `T_{d} = {K_{d}|K_{p}} = ${n(pid.kd / pid.kp)}\u202fs`] }
      : { text: "Avec un PI, ces deux conditions fixent les deux gains :", math: [`K_{p} = ${n(pid.kp)}`, `T_{i} = {K_{p}|K_{i}} = ${n(pid.kp / pid.ki)}\u202fs`] },
    { text: `La courbe de Nyquist passe alors à ${n(distance)} du point −1. Au moins 0,5 est conseillé.` },
  ];
}
