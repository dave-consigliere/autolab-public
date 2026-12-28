import { labLink, settingOf } from "@/features/simulation-workspace/model/link";
import type { Form } from "@/features/simulation-workspace/model/form";
import type { Step } from "@/shared/components/Steps";
import {
  Analysis, Discretization, formatNumber, formatPoly, MAX_SAMPLES, periodLimit, Pid, SampledAnalysis, Sampling, Scenario,
} from "@/shared/lib/engine";

export type Loop = Scenario & { pid: Pid };

export const METHODS: [Discretization, string][] = [["tustin", "Tustin"], ["backward", "Euler arrière"], ["forward", "Euler avant"]];

const n = (v: number) => formatNumber(v, 3);

/** Une durée lisible : 0,02 s devient 20 ms. */
export const duration = (s: number): string => (s < 1 ? `${n(s * 1000)} ms` : `${n(s)} s`);

/** Exemple affiché quand on arrive sans réglage. */
export const EXAMPLE: Partial<Form> = { kind: "first", K: 2, tau: 1.5, loop: true, kp: 1.5, ki: 2, kd: 0 };

/** Adresse de la page avec un réglage du laboratoire et un échantillonnage. */
export function digitalLink(form: Form, s: Sampling): string {
  const link = `/numerique${settingOf(labLink(form))}`;
  const q = new URLSearchParams({ te: String(s.period), methode: s.method, ...(s.late && { calcul: "1" }) });
  return `${link}${link.endsWith("?") ? "" : "&"}${q}`;
}

export function readSampling(hash: string): Partial<Sampling> {
  const q = new URLSearchParams(hash.slice(hash.indexOf("?") + 1));
  const period = Number(q.get("te"));
  const method = METHODS.find(([id]) => id === q.get("methode"))?.[0];
  return { ...(period > 0 && Number.isFinite(period) && { period }), ...(method && { method }), late: q.get("calcul") === "1" };
}

/** Arrondi vers le bas à 1, 2 ou 5 fois une puissance de dix. */
export function niceBelow(v: number): number {
  const power = Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
  const m = [5, 2, 1].find((k) => k * power <= v * (1 + 1e-9))!;
  return Number((m * power).toPrecision(1));
}

export interface PeriodAdvice {
  /** Période conseillée, ou null si la boucle continue est déjà instable. */
  advised: number | null;
  /** Première période instable, ou null si aucune ne l'est dans l'intervalle du curseur. */
  limit: number | null;
  min: number;
  max: number;
}

/** Période à conseiller et limite de stabilité, à partir de la boucle continue. */
export function advise(a: Analysis, method: Discretization, late: boolean): PeriodAdvice {
  const { plant, pid, duration: end } = a.scenario;
  const min = Math.max(end / MAX_SAMPLES, plant.delay / 150) * 1.01;
  const cut = a.margins.phase?.w;
  // De 12 à 30 mesures par radian de coupure perturbent peu la phase ; ici, environ 7° de perte.
  const base = cut ? 0.25 / cut : (a.metrics.riseTime ?? end / 5) / 15;
  const max = Math.max(40 * base, 4 * min);
  if (a.stability.verdict !== "stable") return { advised: null, limit: null, min, max };
  const limit = periodLimit(plant, pid!, { method, late }, Math.max(min, base / 20, plant.delay / 30), max);
  const wanted = Math.min(base, ...(limit ? [limit / 4] : []), ...(pid!.kd !== 0 ? [pid!.tf] : []));
  return { advised: Math.max(niceBelow(wanted), Number(min.toPrecision(2))), limit, min, max: limit ? Math.min(max, 1.6 * limit) : max };
}

/** Lignes « continu / numérique ». */
export function comparison(a: Analysis, d: SampledAnalysis): [name: string, continuous: string, digital: string][] {
  const percent = (v: number | null) => (v === null ? "–" : `${formatNumber(v, 2)} %`);
  const seconds = (v: number | null) => (v === null ? "–" : `${n(v)} s`);
  const stable = a.stability.verdict === "stable";
  return [
    ["Stabilité", stable ? "stable" : "instable", d.stable ? "stable" : "instable"],
    ["Dépassement", percent(a.metrics.overshoot), percent(d.metrics.overshoot)],
    ["Réponse à 5 %", seconds(a.metrics.settlingTime), seconds(d.metrics.settlingTime)],
    ["Marge de phase", stable && a.margins.phase ? `${n(a.margins.phase.value)}°` : "–", d.stable && d.phaseMargin ? `${n(d.phaseMargin.value)}°` : "–"],
  ];
}

const fraction = (num: number[], den: number[]) => `{${formatPoly(num, "z")}|${formatPoly(den, "z")}}`;

/** De G(s) au programme, avec les valeurs de l'étudiant. */
export function digitalSteps({ plant, pid }: Loop, s: Sampling, d: SampledAnalysis): Step[] {
  const T = n(s.period);
  const { kp, ki, kd, tf } = pid;
  const swap = { tustin: "{2|T_{e}}·{z − 1|z + 1}", backward: "{1|T_{e}}·{z − 1|z}", forward: "{z − 1|T_{e}}" }[s.method];
  const integral = { tustin: "I_{k} = I_{k−1} + {K_{i}·T_{e}|2}·(e_{k} + e_{k−1})", backward: "I_{k} = I_{k−1} + K_{i}·T_{e}·e_{k}", forward: "I_{k} = I_{k−1} + K_{i}·T_{e}·e_{k−1}" }[s.method];
  const lag = d.lag > 0 ? `z^{−${d.lag}}·` : "";
  const steps: Step[] = [
    {
      text: `La commande est tenue constante pendant $T_{e} = ${T}\u202fs$. Vu du calculateur, le système${plant.delay > 0 ? ", son retard" : ""} et ce blocage deviennent :`,
      math: ["G(z) = (1 − z^{−1})·Z({G(s)|s})", `G(z) = ${lag}${fraction(d.g.num, d.g.den)}`],
    },
    { text: `Le régulateur est écrit avec la méthode ${s.method === "tustin" ? "de Tustin" : `d’${METHODS.find(([id]) => id === s.method)![1]}`} :`, math: [`s → ${swap}`, `C(z) = ${fraction(d.c.num, d.c.den)}`] },
  ];
  const math = ["e_{k} = r_{k} − y_{k}", ...(ki !== 0 ? [integral] : [])];
  if (kd !== 0) {
    math.push({
      tustin: "D_{k} = {(2T_{f} − T_{e})·D_{k−1} + 2K_{d}·(e_{k} − e_{k−1})|2T_{f} + T_{e}}",
      backward: "D_{k} = {T_{f}·D_{k−1} + K_{d}·(e_{k} − e_{k−1})|T_{f} + T_{e}}",
      forward: "D_{k} = (1 − {T_{e}|T_{f}})·D_{k−1} + {K_{d}|T_{f}}·(e_{k} − e_{k−1})",
    }[s.method]);
  }
  math.push(`u_{k} = K_{p}·e_{k}${ki !== 0 ? " + I_{k}" : ""}${kd !== 0 ? " + D_{k}" : ""}`);
  steps.push({ text: `Le programme calcule la même chose à chaque mesure, avec $K_{p} = ${n(kp)}$${ki !== 0 ? `, $K_{i} = ${n(ki)}$` : ""}${kd !== 0 ? `, $K_{d} = ${n(kd)}$ et $T_{f} = ${n(tf)}\u202fs$` : ""} :`, math });
  steps.push({
    text: `La boucle est stable quand tous ses pôles sont dans le cercle unité. Voici la distance au centre du plus éloigné :`,
    math: [`|z|_{max} = ${formatNumber(d.radius, 4)}`],
  });
  return steps;
}
