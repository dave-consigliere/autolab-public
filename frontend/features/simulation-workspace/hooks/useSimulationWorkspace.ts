'use client';

import { useState } from 'react';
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
    handleExportCSV,
  };
}
