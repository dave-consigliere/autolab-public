export type SimulationSystemType =
  | 'first'
  | 'second'
  | 'general'
  | 'pid'
  | 'bode'
  | 'nyquist'
  | 'black';

const FREQUENCY_CHART_MODES: SimulationSystemType[] = [
  'bode',
  'nyquist',
  'black',
];

export function isFreqMode(systemType: SimulationSystemType): boolean {
  return FREQUENCY_CHART_MODES.includes(systemType);
}
