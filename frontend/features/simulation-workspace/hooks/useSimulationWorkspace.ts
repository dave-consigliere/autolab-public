'use client';

import { useRef, useState } from 'react';
import axios from 'axios';
import {
  postSimulateFirstOrder,
  postSimulateSecondOrder,
  postSimulateGeneral,
  postSimulatePid,
  postSimulateFrequency,
} from '@/shared/lib/api-client/simulationClient';
import type { SimulationSystemType } from '@/features/simulation-workspace/model/modeDefinitions';
import { isFreqMode } from '@/features/simulation-workspace/model/modeDefinitions';
import {
  buildFirstOrderPayload,
  buildSecondOrderPayload,
  buildGeneralPayload,
  buildPidPayload,
  buildFrequencyPayload,
} from '@/features/simulation-workspace/model/simulationModel';
import { exportSimulationCSV } from '@/features/charts/exporters/csvExporter';

export type SimulationHistoryEntry = {
  key: string;
  sessionIndex: number;
  modeLabel: string;
  timeLabel: string;
  summary: string;
  resultAvailable: boolean;
};

function frNum(n: number, maxDigits = 3): string {
  return n.toLocaleString('fr-FR', {
    maximumFractionDigits: maxDigits,
    minimumFractionDigits: 0,
  });
}

function modeDisplayName(systemType: SimulationSystemType): string {
  switch (systemType) {
    case 'first':
      return '1er ordre';
    case 'second':
      return '2e ordre';
    case 'general':
      return 'Ordre N';
    case 'pid':
      return 'PID';
    case 'bode':
      return 'Bode';
    case 'nyquist':
      return 'Nyquist';
    case 'black':
      return 'Black';
    default:
      return systemType;
  }
}

function buildHistorySummary(
  systemType: SimulationSystemType,
  params: {
    gain: number;
    tau: number;
    duration: number;
    omega: number;
    zeta: number;
    kp: number;
    ki: number;
    kd: number;
    numStr: string;
    denStr: string;
  }
): string {
  const { gain, tau, duration, omega, zeta, kp, ki, kd, numStr, denStr } = params;

  if (systemType === 'first') {
    return `K=${frNum(gain)} | τ=${frNum(tau)} s`;
  }
  if (systemType === 'second') {
    return `ζ=${frNum(zeta)} | ωn=${frNum(omega)}`;
  }
  if (systemType === 'general') {
    const n =
      numStr.split(',').filter((s) => s.trim().length > 0 && !isNaN(parseFloat(s.trim())))
        .length;
    const m =
      denStr.split(',').filter((s) => s.trim().length > 0 && !isNaN(parseFloat(s.trim())))
        .length;
    return `n=${n} · m=${m} · T=${frNum(duration)} s`;
  }
  if (systemType === 'pid') {
    return `Kp=${frNum(kp)} | Ki=${frNum(ki)} | Kd=${frNum(kd)}`;
  }
  return `K=${frNum(gain)} | ζ=${frNum(zeta)} | ωn=${frNum(omega)}`;
}

export function useSimulationWorkspace() {
  const [systemType, setSystemType] =
    useState<SimulationSystemType>('first');

  const [gain, setGain] = useState<number>(2);
  const [tau, setTau] = useState<number>(1.5);
  const [duration, setDuration] = useState<number>(10);
  const [omega, setOmega] = useState<number>(5);
  const [zeta, setZeta] = useState<number>(0.4);
  const [kp, setKp] = useState<number>(2.0);
  const [ki, setKi] = useState<number>(1.0);
  const [kd, setKd] = useState<number>(0.0);
  const [distTime, setDistTime] = useState<number>(5.0);
  const [distAmp, setDistAmp] = useState<number>(-1.0);

  const [numStr, setNumStr] = useState<string>('1');
  const [denStr, setDenStr] = useState<string>('1, 2, 5');

  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [comparisons, setComparisons] = useState<Array<any>>([]);
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const [simulationHistory, setSimulationHistory] = useState<SimulationHistoryEntry[]>([]);
  const simulationHistoryCounterRef = useRef(0);

  const formatSimulationError = (error: unknown): string => {
    if (!navigator.onLine) {
      return 'Aucune connexion réseau. Reconnectez-vous, puis relancez la simulation.';
    }
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNABORTED') {
        return 'Le délai de la requête de simulation a expiré. Veuillez réessayer.';
      }
      if (error.response?.status === 429) {
        return 'Trop de requêtes pour le moment. Veuillez patienter, puis réessayer.';
      }
      if (typeof error.response?.data === 'object' && error.response?.data !== null) {
        const data = error.response.data as Record<string, unknown>;
        if (typeof data.detail === 'string' && data.detail.length > 0) {
          return `Échec de la simulation : ${data.detail}`;
        }
      }
      if (error.response?.status && error.response.status >= 500) {
        return 'Le service de simulation est temporairement indisponible. Veuillez réessayer dans quelques instants.';
      }
    }
    return 'Échec de la simulation. Vérifiez vos paramètres, puis réessayez.';
  };

  const selectTimeDomainMode = (
    m: 'first' | 'second' | 'general' | 'pid'
  ) => {
    setSystemType(m);
    setResult(null);
    setComparisons([]);
    setSimulationError(null);
  };

  const selectFrequencyMode = (m: 'bode' | 'nyquist' | 'black') => {
    setSystemType(m);
    setResult(null);
    setSimulationError(null);
  };

  const handleSimulate = async () => {
    setLoading(true);
    setSimulationError(null);
    try {
      let payload = {};

      if (systemType === 'first') {
        payload = buildFirstOrderPayload(gain, tau, duration);
      } else if (systemType === 'second') {
        payload = buildSecondOrderPayload(gain, omega, zeta, duration);
      } else if (systemType === 'general') {
        const built = buildGeneralPayload(numStr, denStr, duration);
        if (built === null) {
          setSimulationError(
            'Les coefficients de la fonction de transfert générale sont invalides. Vérifiez les valeurs du numérateur et du dénominateur.'
          );
          setLoading(false);
          return;
        }
        payload = built;
      } else if (systemType === 'pid') {
        payload = buildPidPayload(
          gain,
          tau,
          kp,
          ki,
          kd,
          duration,
          distTime,
          distAmp
        );
      } else {
        payload = buildFrequencyPayload(gain, omega, zeta);
      }

      let response;
      if (systemType === 'first') {
        response = await postSimulateFirstOrder(payload);
      } else if (systemType === 'second') {
        response = await postSimulateSecondOrder(payload);
      } else if (systemType === 'general') {
        response = await postSimulateGeneral(payload);
      } else if (systemType === 'pid') {
        response = await postSimulatePid(payload);
      } else {
        response = await postSimulateFrequency(payload);
      }
      setResult(response.data);

      simulationHistoryCounterRef.current += 1;
      const sessionIndex = simulationHistoryCounterRef.current;
      const timeLabel = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const summary = buildHistorySummary(systemType, {
        gain,
        tau,
        duration,
        omega,
        zeta,
        kp,
        ki,
        kd,
        numStr,
        denStr,
      });
      const entry: SimulationHistoryEntry = {
        key: `${sessionIndex}-${Date.now()}`,
        sessionIndex,
        modeLabel: modeDisplayName(systemType),
        timeLabel,
        summary,
        resultAvailable: true,
      };
      setSimulationHistory((prev) => [...prev, entry].slice(-50));
    } catch (error) {
      console.error(error);
      setSimulationError(formatSimulationError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleFreeze = () => {
    if (!result) return;
    if (isFreqMode(systemType)) return;
    let label = 'Mémoire';
    if (systemType === 'first') label = `1er (K=${gain})`;
    if (systemType === 'second') label = `2nd (ζ=${zeta})`;
    if (systemType === 'general') label = `Ordre N`;
    if (systemType === 'pid') label = `PID (Kp=${kp})`;
    setComparisons([
      ...comparisons,
      { time: result.time, amplitude: result.amplitude, label: label },
    ]);
  };

  const handleClearComparisons = () => setComparisons([]);

  const handleClearSimulationHistory = () => {
    setSimulationHistory([]);
  };

  const handleExportCSV = () => {
    if (!result) return;
    exportSimulationCSV(result, isFreqMode(systemType));
  };

  return {
    systemType,
    selectTimeDomainMode,
    selectFrequencyMode,
    gain,
    setGain,
    tau,
    setTau,
    duration,
    setDuration,
    omega,
    setOmega,
    zeta,
    setZeta,
    kp,
    setKp,
    ki,
    setKi,
    kd,
    setKd,
    distTime,
    setDistTime,
    distAmp,
    setDistAmp,
    numStr,
    setNumStr,
    denStr,
    setDenStr,
    result,
    loading,
    simulationError,
    comparisons,
    handleSimulate,
    handleFreeze,
    handleClearComparisons,
    handleClearSimulationHistory,
    simulationHistory,
    handleExportCSV,
  };
}
