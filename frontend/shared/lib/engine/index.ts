import { FrequencyResponse, LoopFrequency, loopType, Margins } from "./frequency";
import { RootLocus, rootLocus } from "./locus";
import {
  characteristic, closedLoopStability, Pid, pidTransfer, Plant, polesStability, series, Stability, TransferFunction,
} from "./loop";
import { StepMetrics, stepMetrics } from "./metrics";
import { degree, isZero } from "./poly";
import { finalValue, Saturation, Scenario, simulate, TimeResponse } from "./simulate";

export type { Complex } from "./poly";
export type { FrequencyResponse, Margins, Pid, Plant, RootLocus, Saturation, Scenario, Stability, StepMetrics, TimeResponse, TransferFunction };
export { suggestDuration } from "./simulate";
export * from "./diagram";
export type { Op } from "./ops";
export { degree, isZero } from "./poly";
export { pidTransfer, series } from "./loop";
export { characteristic, dcGain } from "./loop";
export { closedLoopStability, polesStability, stabilityOf } from "./loop";
export { routh } from "./routh";
export * from "./identify";
export * from "./tune";
export * from "./sampled";
export * from "./state";
export * from "./expression";
export * from "./phase";
export { formatNumber, formatPoly, parsePoly } from "./parse";

export interface Analysis {
  scenario: Scenario;
  /** Boucle ouverte L = C·G (hors retard). */
  open: TransferFunction;
  time: TimeResponse;
  /** Stabilité de ce qui est simulé : procédé seul ou boucle fermée. */
  stability: Stability;
  metrics: StepMetrics;
  frequency: FrequencyResponse;
  margins: Margins;
  type: number;
  locus: RootLocus;
}

/** Message d'erreur si le scénario ne peut pas être calculé, sinon null. */
export function validate(s: Scenario): string | null {
  const { plant, pid, saturation, disturbance, duration } = s;
  const values = [
    ...plant.num, ...plant.den, plant.delay, duration,
    ...(pid ? [pid.kp, pid.ki, pid.kd, pid.tf] : []),
    ...(saturation ? [saturation.min, saturation.max] : []),
    ...(disturbance ? [disturbance.time, disturbance.amplitude] : []),
  ];
  if (values.some((v) => !Number.isFinite(v))) return "Une valeur est manquante ou illisible.";
  if (isZero(plant.den)) return "Le dénominateur ne peut pas être nul.";
  if (isZero(plant.num)) return "Le numérateur ne peut pas être nul.";
  if (degree(plant.num) > degree(plant.den)) {
    return "Système impropre : le degré du numérateur dépasse celui du dénominateur. Un tel système n’est pas réalisable.";
  }
  if (plant.delay < 0) return "Le retard doit être positif ou nul.";
  if (duration <= 0) return "La durée doit être strictement positive.";
  if (pid) {
    if (pid.kd !== 0 && pid.tf <= 0) return "La constante de filtrage Tf doit être strictement positive.";
    const l = series(pidTransfer(pid), plant);
    if (degree(characteristic(l)) < degree(l.den)) {
      return "Boucle algébrique : 1 + C·G s’annule en haute fréquence. Modifiez légèrement un gain.";
    }
  }
  if (saturation && saturation.min >= saturation.max) return "La limite basse de la commande doit être inférieure à la limite haute.";
  if (disturbance && disturbance.time < 0) return "L’instant de la perturbation doit être positif ou nul.";
  return null;
}

export function analyse(scenario: Scenario): Analysis {
  const { plant, pid, disturbance } = scenario;
  const open = pid ? series(pidTransfer(pid), plant) : { num: plant.num, den: plant.den };
  const stability = pid ? closedLoopStability(open, plant.delay) : polesStability(plant.den);
  const time = simulate(scenario);
  const disturbed = pid && disturbance && disturbance.amplitude !== 0;
  const metrics = stepMetrics(
    time,
    finalValue(scenario, stability.verdict === "stable"),
    disturbed ? disturbance.time : Infinity,
  );
  const lf = new LoopFrequency(open, plant.delay);
  const frequency = lf.response();
  return {
    scenario, open, time, stability, metrics, frequency,
    margins: lf.margins(frequency),
    type: loopType(open).type,
    locus: rootLocus(open, plant.delay),
  };
}
