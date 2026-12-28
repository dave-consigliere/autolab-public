import type { Step } from "@/shared/components/Steps";
import {
  analyseState, controllability, designState, formatNumber, formatPoly, observability, reach, simulateState, StateAnalysis, stateDuration, StateLaw,
  stateMetrics, statePhaseMargin, StateResponse, StepMetrics, withIntegral,
} from "@/shared/lib/engine";
import { expand, PoleItem, polesText, suggestPoles } from "./poles";
import { chosenPoles, Setup } from "./system";

export interface Result {
  law: StateLaw;
  time: StateResponse;
  metrics: StepMetrics;
  margin: { value: number; w: number } | null;
  duration: number;
}

export interface Study {
  setup: Setup;
  analysis: StateAnalysis;
  /** Pôles à placer, et ceux que la commande ne peut pas déplacer. */
  poles: PoleItem[];
  fixed: StateAnalysis["control"]["hidden"];
  result: { ok: true; value: Result } | { ok: false; error: string };
}

export function study(s: Setup): Study {
  const { model } = s;
  const analysis = analyseState(model);
  const full = s.integral ? withIntegral(model) : null;
  const target = full ? reach(full.a, full.b) : analysis.control;
  const poles = chosenPoles(s, target.rank) ?? suggestPoles(analysis.stability.poles, target.rank);
  const base = { setup: s, analysis, poles, fixed: target.hidden };
  if (analysis.control.rank === 0) return { ...base, result: { ok: false, error: "La commande n’agit sur aucun état : B est nulle." } };
  if (model.c.every((v) => v === 0)) return { ...base, result: { ok: false, error: "La sortie ne dépend d’aucun état : C est nulle." } };
  const tuning = s.method === "lqr" ? { q: s.q.slice(0, model.a.length + (s.integral ? 1 : 0)), r: s.r } : { poles: expand(poles) };
  const design = designState(model, tuning, s.integral, s.speed);
  if (!design.ok) return { ...base, result: design };
  const { law } = design;
  const duration = stateDuration(law, s.disturbance !== null);
  return {
    ...base, result: {
      ok: true, value: {
        law, duration, time: simulateState(model, law, s, duration), metrics: stateMetrics(model, law, duration),
        margin: law.stability.verdict === "stable" ? statePhaseMargin(model, law) : null,
      },
    },
  };
}

const n = (v: number) => formatNumber(v, 4);

/** Une matrice dans la notation de `Formula`. */
export const matrix = (rows: number[][]): string => `⟦${rows.map((r) => r.map(n).join("&")).join(";")}⟧`;
const column = (v: number[]) => matrix(v.map((x) => [x]));

/** Ce que l'on peut dire du modèle avant toute commande. */
export function facts({ analysis: { stability, control, observe }, setup: { model } }: Study): { title: string; ok: boolean; badge: string; text: string }[] {
  const order = model.a.length;
  const [one, many] = [(k: number) => k === 1, (k: number) => (k === 1 ? "Le mode" : "Les modes")];
  const lost = control.hidden;
  const blind = observe.hidden;
  const risky = (list: typeof lost) => list.some((p) => p.re >= 0);
  return [
    {
      title: "Stabilité", ok: stability.verdict === "stable", badge: { stable: "Stable", marginal: "Limite", unstable: "Instable" }[stability.verdict],
      text: `Pôles : ${polesText(stability.poles)}.`,
    },
    {
      title: "Commandabilité", ok: lost.length === 0, badge: lost.length ? `Rang ${control.rank} sur ${order}` : "Commandable",
      text: lost.length === 0 ? "La commande peut amener tous les états où l’on veut."
        : `${many(lost.length)} ${polesText(lost)} ${one(lost.length) ? "échappe" : "échappent"} à la commande. ${risky(lost) ? "Aucun régulateur ne pourra stabiliser ce système." : `Le régulateur ne pourra pas ${one(lost.length) ? "l’accélérer" : "les accélérer"}.`}`,
    },
    {
      title: "Observabilité", ok: blind.length === 0, badge: blind.length ? `Rang ${observe.rank} sur ${order}` : "Observable",
      text: blind.length === 0 ? "La sortie suffit pour retrouver tous les états."
        : `${many(blind.length)} ${polesText(blind)} ne ${one(blind.length) ? "se voit" : "se voient"} pas sur la sortie. ${risky(blind) ? "Un observateur ne pourra pas suivre tout l’état." : `Un observateur ${one(blind.length) ? "le" : "les"} retrouvera, mais sans pouvoir accélérer.`}`,
    },
  ];
}

const polynomial = (roots: { re: number; im: number }[]): number[] => {
  let p = [1];
  const times = (f: number[]) => {
    const out = new Array<number>(p.length + f.length - 1).fill(0);
    p.forEach((x, i) => f.forEach((y, j) => (out[i + j] += x * y)));
    p = out;
  };
  for (const r of roots) if (r.im === 0) times([1, -r.re]);
  else if (r.im > 0) times([1, -2 * r.re, r.re * r.re + r.im * r.im]);
  return p;
};

/** Le raisonnement complet, avec les valeurs de l'étudiant. */
export function stateSteps({ setup: s, analysis, poles }: Study, { law }: Result): Step[] {
  const { model } = s;
  const order = model.a.length;
  const powers = Array.from({ length: order }, (_, i) => (i === 0 ? "B" : i === 1 ? "A·B" : `A^{${i}}·B`));
  const steps: Step[] = [{
    text: `Vérifier la commandabilité. La matrice construite avec $A$ et $B$ est de rang ${analysis.control.rank} pour ${order} état${order > 1 ? "s" : ""} :`,
    math: [`C_{o} = ⟦${powers.join("&")}⟧ = ${matrix(controllability(model.a, model.b))}`],
  }];
  const names = s.integral ? "$A_{e}$ et $B_{e}$, qui contiennent aussi l’intégrale de l’erreur" : "$A$ et $B$";
  if (s.integral) {
    const e = withIntegral(model);
    steps.push({ text: "Ajouter un état $z$ qui accumule l’erreur. Tant qu’il reste un écart, la commande continue d’agir :", math: ["ż = r − y", `A_{e} = ${matrix(e.a)}`, `B_{e} = ${column(e.b)}`] });
  }
  const gains = [`K = ${matrix([law.k])}`, ...(law.ki !== null ? [`K_{i} = ${n(law.ki)}`] : [])];
  if (s.method === "lqr") {
    steps.push({
      text: `Chercher la commande qui coûte le moins, avec un poids sur chaque état et un prix $R = ${n(s.r)}$ sur la commande :`,
      math: ["J = ∫(x^{T}·Q·x + R·u^{2}) dt", `Q = diag(${s.q.slice(0, order + (s.integral ? 1 : 0)).map(n).join(" ; ")})`],
    }, {
      text: `Le minimum vient de l’équation de Riccati, écrite avec ${names} :`,
      math: ["A^{T}·P + P·A − P·B·R^{−1}·B^{T}·P + Q = 0", "K = R^{−1}·B^{T}·P", ...gains],
    });
  } else {
    const total = order + (s.integral ? 1 : 0);
    const whole = expand(poles).length === total;
    steps.push({ text: "Écrire le polynôme qui a pour racines les pôles choisis :", math: [`P(s) = ${formatPoly(polynomial(expand(poles)))}`] });
    steps.push(whole
      ? { text: `La formule d’Ackermann donne le gain, avec ${names} :`, math: [total === 1 ? "K = P(A)·B^{−1}" : `K = ⟦${[...new Array<string>(total - 1).fill("0"), "1"].join("&")}⟧·C_{o}^{−1}·P(A)`, ...gains] }
      : { text: "Le système n’est pas entièrement commandable : on place seulement les modes que la commande atteint, les autres ne bougent pas.", math: gains });
  }
  steps.push(s.integral
    ? { text: "La commande appliquée :", math: [`u = −K·${s.speed === null ? "x" : "x̂"} + K_{i}·z`] }
    : { text: "Un gain sur la consigne annule l’erreur en régime permanent, tant que le modèle est exact :", math: [`N = {1|${model.d === 0 ? "C" : "(C − D·K)"}·(B·K − A)^{−1}·B${model.d === 0 ? "" : " + D"}} = ${n(law.n)}`, `u = N·r − K·${s.speed === null ? "x" : "x̂"}`] });
  if (law.l) {
    steps.push({
      text: `L’observateur rejoue le modèle et se corrige avec l’écart sur la sortie. Sa matrice d’observabilité est de rang ${analysis.observe.rank} :`,
      math: [`O_{b} = ${matrix(observability(model.a, model.c))}`, `{d|dt}x̂ = A·x̂ + B·u + L·(y − ŷ)`, `L = ${column(law.l)}`],
    }, { text: `L’erreur d’estimation s’éteint avec les pôles de $A − L·C$ : ${polesText(law.observer)}.` });
  }
  return steps;
}

/** Une phrase sur la boucle obtenue. */
export function comment({ setup: s, fixed }: Study, { law, margin }: Result): string {
  if (law.stability.verdict !== "stable") {
    if (fixed.some((p) => p.re >= 0)) return `Le mode ${polesText(fixed.filter((p) => p.re >= 0))} n’est pas atteint par la commande.`;
    if (law.observer.some((p) => p.re >= 0)) return "Un mode instable ne se voit pas sur la sortie : l’observateur ne peut pas le suivre.";
    return "Ramenez tous les pôles à gauche de l’axe vertical.";
  }
  if (margin && margin.value < 30) return s.speed === null ? "La marge de phase est faible : un petit retard suffirait à déstabiliser la boucle." : "La marge de phase est faible : reconstruire les états à partir d’une seule mesure fragilise la boucle. Une erreur de modèle suffirait à la déstabiliser.";
  if (s.speed !== null && s.disturbance !== null) return "L’observateur ignore la perturbation : ses estimations gardent un écart tant qu’elle dure.";
  return s.integral ? "L’intégrale ramène la sortie sur la consigne, même avec une perturbation constante." : "La sortie rejoint la consigne. Une perturbation constante laisserait un écart : l’action intégrale l’annule.";
}
