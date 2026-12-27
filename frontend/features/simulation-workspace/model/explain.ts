import { Analysis, closedLoopStability, formatNumber } from "@/shared/lib/engine";

const fmt = (v: number) => formatNumber(v, 3);

/** Commentaire du résultat, tiré uniquement des grandeurs calculées. */
export function explain({ stability: s, scenario, margins, time, metrics }: Analysis): string {
  const loop = scenario.pid !== null;
  const what = loop ? "de la boucle fermée" : "du procédé";
  const parts: string[] = [];
  if (s.verdict === "stable") {
    parts.push(`Tous les pôles ${what} ont une partie réelle négative.`);
    const mp = margins.phase?.value;
    if (loop && margins.modulus && margins.modulus.value < 0.5) {
      parts.push(`La courbe de Nyquist passe à ${fmt(margins.modulus.value)} du point −1 : la boucle est peu robuste. On vise en général au moins 0,5.`);
    } else if (loop && mp !== undefined && mp >= 45) {
      parts.push("La marge de phase dépasse 45°, ce qui est confortable.");
    }
    if (loop && metrics.finalValue !== null && Math.abs(metrics.finalValue - 1) > 1e-6) {
      parts.push(scenario.pid!.ki === 0 ? "Il reste une erreur statique : une action intégrale l'annulerait." : "La commande limitée ne permet pas d'atteindre la consigne.");
    }
  } else if (s.verdict === "marginal") {
    parts.push(`Au moins un pôle ${what} est sur l'axe imaginaire : la réponse ne revient pas à l'équilibre d'elle-même.`);
  } else {
    parts.push(
      Number.isFinite(s.unstable) && s.unstable > 0
        ? `${s.unstable} pôle${s.unstable > 1 ? "s" : ""} ${what} ${s.unstable > 1 ? "ont" : "a"} une partie réelle positive : la réponse diverge.`
        : s.unstable === Infinity
          ? "Avec ce retard et un gain qui reste élevé en haute fréquence, une infinité de pôles sont instables."
          : `Un pôle multiple ${what} est sur l'axe imaginaire : la réponse diverge.`,
    );
    if (scenario.saturation) parts.push("La limite de commande peut transformer cette divergence en oscillation entretenue.");
  }
  if (time.diverged) parts.push("La courbe est coupée quand la sortie devient trop grande.");
  return parts.join(" ");
}

export type MeasureId = "overshoot" | "rise" | "settling" | "error" | "final" | "gain-margin" | "phase-margin" | "delay-margin" | "modulus";
type Measure = [name: string, value: string, id: MeasureId];

/** La boucle décrite par les marges est-elle stable ? Pour un procédé seul, c'est la boucle à retour unitaire. */
export const wouldHold = (a: Analysis) => closedLoopStability(a.open, a.scenario.plant.delay).verdict === "stable";

/** Grandeurs affichées dans le panneau d'analyse et dans le rapport. */
export interface Measures {
  time: Measure[];
  robust: Measure[];
  robustTitle: string;
}

export function measures(a: Analysis): Measures {
  const { metrics: m, margins, stability, scenario, type } = a;
  const loop = scenario.pid !== null;
  const stable = stability.verdict === "stable";
  const outside = stable ? "non atteint" : "–";
  const final = m.finalValue;
  const error = loop && final !== null ? 1 - final : null;
  // Pour un procédé seul, les marges décrivent la boucle que l'on obtiendrait avec C = 1.
  const marginsApply = loop ? stable : wouldHold(a);
  const none = marginsApply ? "infinie" : "–";
  return {
    time: [
      ["Dépassement", m.overshoot === null ? outside : `${fmt(m.overshoot)} %`, "overshoot"],
      ["Temps de montée 10-90\u00a0%", m.riseTime === null ? outside : `${fmt(m.riseTime)} s`, "rise"],
      ["Temps d'établissement à\u00a05\u00a0%", m.settlingTime === null ? outside : `${fmt(m.settlingTime)} s`, "settling"],
      loop
        ? ["Erreur statique", error === null ? "–" : `${fmt(Math.abs(error) < 1e-9 ? 0 : error * 100)} %`, "error"]
        : ["Valeur finale", final === null ? "–" : formatNumber(final, 4), "final"],
    ],
    robust: [
      ["Marge de gain", margins.gain ? `${fmt(margins.gain.value)} dB` : none, "gain-margin"],
      ["Marge de phase", margins.phase ? `${fmt(margins.phase.value)}°` : none, "phase-margin"],
      ["Retard admissible", !marginsApply || margins.delay === null ? (marginsApply ? "infini" : "–") : `${fmt(margins.delay)} s`, "delay-margin"],
      ["Distance à −1", margins.modulus ? fmt(margins.modulus.value) : "–", "modulus"],
    ],
    robustTitle: loop ? `Robustesse de la boucle (classe ${type})` : "Robustesse si l'on boucle G avec un retour unitaire",
  };
}
