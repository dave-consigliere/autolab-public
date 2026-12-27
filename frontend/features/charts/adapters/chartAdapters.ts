import { createElement, type ReactElement } from 'react';
import SimulationChart from '@/components/SimulationChart';
import BodeChart from '@/components/BodeChart';
import NyquistChart from '@/components/NyquistChart';
import BlackChart from '@/components/BlackChart';
import type { SimulationSystemType } from '@/features/simulation-workspace/model/modeDefinitions';

export function getChartType(
  systemType: SimulationSystemType
): 'bode' | 'nyquist' | 'black' | 'time' {
  switch (systemType) {
    case 'bode':
      return 'bode';
    case 'nyquist':
      return 'nyquist';
    case 'black':
      return 'black';
    default:
      return 'time';
  }
}

export function buildSimulationChartProps(
  result: any,
  comparisons: Array<any>,
  systemType: SimulationSystemType
) {
  return {
    timeData: result.time,
    amplitudeData: result.amplitude,
    comparisons,
    title:
      systemType === 'pid'
        ? 'Régulation'
        : systemType === 'general'
          ? 'Système Ordre N'
          : 'Réponse Temporelle',
  };
}

export function buildBodeChartProps(result: any) {
  return {
    omega: result.omega,
    magnitude: result.magnitude,
    phase: result.phase,
  };
}

export function buildNyquistChartProps(result: any) {
  return {
    real: result.real,
    imag: result.imag,
  };
}

export function buildBlackChartProps(result: any) {
  return {
    phase: result.phase,
    magnitude: result.magnitude,
  };
}

export function renderChartForSimulationResult(
  systemType: SimulationSystemType,
  result: any,
  comparisons: Array<any>
): ReactElement {
  switch (systemType) {
    case 'bode':
      return createElement(BodeChart, buildBodeChartProps(result));
    case 'nyquist':
      return createElement(NyquistChart, buildNyquistChartProps(result));
    case 'black':
      return createElement(BlackChart, buildBlackChartProps(result));
    default:
      return createElement(
        SimulationChart,
        buildSimulationChartProps(result, comparisons, systemType)
      );
  }
}
