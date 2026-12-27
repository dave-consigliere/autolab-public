export function safeNumber(val: number): number {
  return isNaN(val) ? 0 : val;
}

export function buildFirstOrderPayload(
  gain: number,
  tau: number,
  duration: number
) {
  return {
    K: safeNumber(gain),
    tau: safeNumber(tau),
    duration: safeNumber(duration),
  };
}

export function buildSecondOrderPayload(
  gain: number,
  omega: number,
  zeta: number,
  duration: number
) {
  return {
    K: safeNumber(gain),
    omega_n: safeNumber(omega),
    zeta: safeNumber(zeta),
    duration: safeNumber(duration),
  };
}

export function buildGeneralPayload(
  numStr: string,
  denStr: string,
  duration: number
): { num: number[]; den: number[]; duration: number } | null {
  const numArr = numStr
    .split(',')
    .map((s) => parseFloat(s.trim()))
    .filter((n) => !isNaN(n));
  const denArr = denStr
    .split(',')
    .map((s) => parseFloat(s.trim()))
    .filter((n) => !isNaN(n));
  if (numArr.length === 0 || denArr.length === 0) {
    return null;
  }
  return { num: numArr, den: denArr, duration: safeNumber(duration) };
}

export function buildPidPayload(
  gain: number,
  tau: number,
  kp: number,
  ki: number,
  kd: number,
  duration: number,
  distTime: number,
  distAmp: number
) {
  return {
    process_K: safeNumber(gain),
    process_tau: safeNumber(tau),
    Kp: safeNumber(kp),
    Ki: safeNumber(ki),
    Kd: safeNumber(kd),
    duration: safeNumber(duration),
    dist_time: safeNumber(distTime),
    dist_amp: safeNumber(distAmp),
  };
}

export function buildFrequencyPayload(
  gain: number,
  omega: number,
  zeta: number
) {
  return {
    K: safeNumber(gain),
    omega_n: safeNumber(omega),
    zeta: safeNumber(zeta),
  };
}
