"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import SliderControl from '../components/SliderControl';
import { clsx } from 'clsx';
import { isFreqMode } from '@/features/simulation-workspace/model/modeDefinitions';
import { renderChartForSimulationResult } from '@/features/charts/adapters/chartAdapters';
import { useSimulationWorkspace } from '@/features/simulation-workspace/hooks/useSimulationWorkspace';
import {
  buildSimulationReportMarkdown,
  downloadSimulationReportMarkdown,
} from '@/features/simulation-workspace/model/simulationReport';
import { MetricCard } from '@/features/simulation-workspace/components/MetricCard';
import { SectionTitle } from '@/features/simulation-workspace/components/SectionTitle';

type SmartPresetId = 'stable-first-order' | 'underdamped-second-order' | 'pid-load-disturbance' | 'bode-stability-scan';

export default function Home() {
  const {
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
  } = useSimulationWorkspace();
  const step2Complete = Boolean(result);
  const [liveMessage, setLiveMessage] = useState("Espace de travail prêt.");
  const previousLoading = useRef(false);
  const previousResult = useRef<any>(null);
  const previousComparisonsLength = useRef(0);
  const freezeDisabled = !result || isFreqMode(systemType);
  const exportDisabled = !result;
  const reportDisabled = !result;
  const clearDisabled = comparisons.length === 0;
  const historyClearDisabled = simulationHistory.length === 0;
  const [modulesOpen, setModulesOpen] = useState(false);
  const modulesButtonRef = useRef<HTMLButtonElement | null>(null);
  const modulesMenuRef = useRef<HTMLDivElement | null>(null);

  const smartPresets: Array<{
    id: SmartPresetId;
    title: string;
    description: string;
    mode: 'first' | 'second' | 'pid' | 'bode';
    chips: string[];
    apply: () => void;
  }> = [
    {
      id: 'stable-first-order',
      title: 'Montée de régime stable (procédé du 1er ordre)',
      description: 'Valider rapidement la dynamique et le temps de réponse.',
      mode: 'first',
      chips: ['K=2', 'τ=1,5 s', 'Durée=10 s'],
      apply: () => {
        selectTimeDomainMode('first');
        setGain(2);
        setTau(1.5);
        setDuration(10);
      },
    },
    {
      id: 'underdamped-second-order',
      title: 'Résonance contrôlée (2e ordre sous-amorti)',
      description: 'Observer dépassement, oscillations et stabilisation.',
      mode: 'second',
      chips: ['K=2', 'ζ=0,40', 'ωn=5 rad/s', 'Durée=12 s'],
      apply: () => {
        selectTimeDomainMode('second');
        setGain(2);
        setZeta(0.4);
        setOmega(5);
        setDuration(12);
      },
    },
    {
      id: 'pid-load-disturbance',
      title: 'Régulation robuste (PID + perturbation de charge)',
      description: 'Tester la réponse du régulateur face à un échelon perturbateur.',
      mode: 'pid',
      chips: ['K=2', 'τ=1,5 s', 'Kp=2', 'Ki=1', 'Kd=0', 'Pert.= -1 à 5 s', 'Durée=15 s'],
      apply: () => {
        selectTimeDomainMode('pid');
        setGain(2);
        setTau(1.5);
        setKp(2.0);
        setKi(1.0);
        setKd(0.0);
        setDistTime(5.0);
        setDistAmp(-1.0);
        setDuration(15);
      },
    },
    {
      id: 'bode-stability-scan',
      title: 'Diagnostic de stabilité (Bode – balayage fréquentiel)',
      description: 'Lire gain/phase et anticiper marges de stabilité.',
      mode: 'bode',
      chips: ['K=2', 'ζ=0,40', 'ωn=5 rad/s'],
      apply: () => {
        selectFrequencyMode('bode');
        setGain(2);
        setZeta(0.4);
        setOmega(5);
      },
    },
  ];

  const analysisTitle = (() => {
    if (systemType === 'bode') return 'Analyse fréquentielle – Diagramme de Bode';
    if (systemType === 'nyquist') return 'Analyse fréquentielle – Diagramme de Nyquist';
    if (systemType === 'black') return 'Analyse fréquentielle – Diagramme de Black';
    if (systemType === 'first') return 'Réponse temporelle – Système du premier ordre';
    if (systemType === 'second') return 'Réponse temporelle – Système du second ordre';
    if (systemType === 'general') return 'Réponse temporelle – Système d’ordre N';
    return 'Réponse temporelle – Régulation PID';
  })();

  const analysisStatus = (() => {
    if (simulationError) return 'Analyse interrompue';
    if (loading) return 'Analyse en cours…';
    if (result) return 'Analyse prête · Résultat mis à jour';
    return 'Analyse en attente · Configurez puis lancez une simulation';
  })();

  useEffect(() => {
    if (simulationError) {
      setLiveMessage(`Erreur de simulation. ${simulationError}`);
      return;
    }
    if (loading && !previousLoading.current) {
      setLiveMessage('Simulation en cours...');
    }
    if (!loading && previousLoading.current && result) {
      setLiveMessage(
        "Simulation terminée. Les résultats sont disponibles dans le graphique et le panneau d’analyse."
      );
    }
    previousLoading.current = loading;
  }, [loading, result, simulationError]);

  useEffect(() => {
    if (result && previousResult.current !== result) {
      setLiveMessage(
        "Simulation active mise à jour. Les actions d’exportation et de gel sont disponibles."
      );
    }
    previousResult.current = result;
  }, [result]);

  useEffect(() => {
    if (comparisons.length > previousComparisonsLength.current) {
      setLiveMessage("Instantané de comparaison ajouté à l’historique.");
    } else if (
      previousComparisonsLength.current > 0 &&
      comparisons.length === 0 &&
      !isFreqMode(systemType)
    ) {
      setLiveMessage("Historique des comparaisons réinitialisé pour cette session.");
    }
    previousComparisonsLength.current = comparisons.length;
  }, [comparisons.length, systemType]);

  useEffect(() => {
    if (!modulesOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const menu = modulesMenuRef.current;
      const button = modulesButtonRef.current;
      if (!menu || !button) return;
      if (menu.contains(target) || button.contains(target)) return;
      setModulesOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModulesOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [modulesOpen]);

  return (
    <main
      className="min-h-screen bg-slate-100/80 font-sans text-slate-800"
      aria-label="Espace de travail principal AutoLab Pro"
    >
      <header
        className="sticky top-0 z-50 border-b border-slate-200/90 bg-white/95 backdrop-blur"
        aria-label="En-tête de l’espace de travail"
      >
        <div className="mx-auto flex max-w-[1680px] flex-col gap-2 px-4 py-3 sm:h-16 sm:flex-row sm:items-center sm:justify-between sm:py-0 md:px-6 lg:px-8">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
              AL
            </div>
            <div className="leading-tight">
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                AutoLab
              </h1>
              <p className="text-xs text-slate-500">
                Plateforme de simulation des systèmes automatiques
              </p>
            </div>
          </div>
          <div className="relative flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="relative">
              <button
                ref={modulesButtonRef}
                type="button"
                onClick={() => setModulesOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={modulesOpen}
                aria-controls="modules-menu"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                Espaces
                <span aria-hidden="true" className="text-slate-400">
                  ▾
                </span>
              </button>

              {modulesOpen && (
                <div
                  id="modules-menu"
                  ref={modulesMenuRef}
                  role="menu"
                  aria-label="Sélection d’espace de travail"
                  tabIndex={-1}
                  className="absolute right-0 mt-2 w-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg ring-1 ring-slate-900/5"
                >
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold tracking-tight text-slate-800">
                      Espaces de travail
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      Basculer entre simulation et modélisation.
                    </p>
                  </div>

                  <div className="p-2">
                    <div
                      role="menuitem"
                      aria-current="page"
                      className="flex items-start justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 px-3 py-3 focus:outline-none"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tracking-tight text-slate-900">
                          Laboratoire principal
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          Simulation détaillée et analyse des performances
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-indigo-200 bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-indigo-700">
                        Actif
                      </span>
                    </div>

                    <Link
                      href="/modelisation"
                      role="menuitem"
                      onClick={() => setModulesOpen(false)}
                      className="mt-2 flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                      aria-label="Ouvrir l’espace Modélisation par blocs"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tracking-tight text-slate-900">
                          Modélisation par blocs
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          Conception visuelle par blocs interconnectés
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                        Ouvrir
                      </span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              Système opérationnel
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
              v1.0.0
            </span>
          </div>
        </div>
      </header>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>

      <div className="mx-auto grid max-w-[1680px] grid-cols-1 gap-4 px-4 py-5 md:grid-cols-2 md:gap-5 md:px-6 md:py-6 lg:grid-cols-12 lg:gap-6 lg:px-8">
        <aside
          className="order-2 h-fit max-h-[calc(100vh-8rem)] overflow-y-auto pr-1 md:col-span-1 lg:order-1 lg:col-span-3 lg:sticky lg:top-24"
          aria-label="Panneau de contrôle"
        >
          <div className="space-y-4">
            <section
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
              aria-label="Étapes du flux de travail"
            >
              <SectionTitle title="Flux de travail" icon="■" />
              <ol className="space-y-2 text-xs">
                <li className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-700">
                    Étape 1 → Sélectionner le système
                  </span>
                  <span className="text-slate-500">{systemType ? 'Actif' : 'En attente'}</span>
                </li>
                <li className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-700">
                    Étape 2 → Configurer les paramètres
                  </span>
                  <span className="text-slate-500">{step2Complete ? 'Configurée' : 'Prête'}</span>
                </li>
                <li className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-700">
                    Étape 3 → Lancer la simulation
                  </span>
                  <span className="text-slate-500">{result ? 'Terminée' : 'En attente'}</span>
                </li>
                <li className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-700">
                    Étape 4 → Comparer et exporter
                  </span>
                  <span className="text-slate-500">
                    {result ? 'Disponible' : 'Verrouillée avant exécution'}
                  </span>
                </li>
              </ol>
            </section>

            <section
              className="rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50 p-5 shadow-sm"
              aria-label="Smart Presets – scénarios recommandés"
            >
              <SectionTitle title="Smart Presets · Simulations recommandées" icon="◆" />
              <p className="mb-3 text-xs leading-relaxed text-slate-600">
                Commencez avec un scénario recommandé et obtenez votre première simulation en quelques secondes.
                <span className="block text-[11px] text-slate-500">
                  Les paramètres sont pré-remplis uniquement. Lancez ensuite manuellement via{' '}
                  <span className="font-semibold text-slate-700">« Lancer la simulation »</span>.
                </span>
              </p>

              <div className="space-y-2.5">
                {smartPresets.map((preset) => {
                  const isActive = systemType === preset.mode;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={preset.apply}
                      className={clsx(
                        'w-full rounded-xl border px-3.5 py-3 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                        isActive
                          ? 'border-indigo-200 bg-indigo-50/60 hover:bg-indigo-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      )}
                      aria-pressed={isActive}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                            {preset.title}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {preset.description}
                          </p>
                        </div>
                        <span
                          className={clsx(
                            'shrink-0 rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]',
                            isActive
                              ? 'border-indigo-200 bg-white text-indigo-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          )}
                        >
                          {preset.mode === 'first'
                            ? '1er ordre'
                            : preset.mode === 'second'
                              ? '2nd ordre'
                              : preset.mode === 'pid'
                                ? 'PID'
                                : 'Bode'}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {preset.chips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
              aria-label="Sélection du mode système"
            >
              <SectionTitle title="Étape 1 · Sélectionner le système" icon="■" />
              <div className="mb-3 grid grid-cols-2 gap-2">
                {['first', 'second', 'general', 'pid'].map((m) => (
                  <button
                    key={m}
                    onClick={() =>
                      selectTimeDomainMode(
                        m as 'first' | 'second' | 'general' | 'pid'
                      )
                    }
                    className={clsx(
                      'rounded-lg border py-2.5 text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                      systemType === m
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {m === 'first'
                      ? '1er Ordre'
                      : m === 'second'
                        ? '2nd Ordre'
                        : m === 'general'
                          ? 'Ordre N'
                          : 'PID'}
                  </button>
                ))}
              </div>
              <h3 className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Modes fréquentiels
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => {
                    selectFrequencyMode('bode');
                  }}
                  className={clsx(
                    'rounded-lg border py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                    systemType === 'bode'
                      ? 'border-violet-300 bg-violet-50 text-violet-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  Bode
                </button>
                <button
                  onClick={() => {
                    selectFrequencyMode('nyquist');
                  }}
                  className={clsx(
                    'rounded-lg border py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                    systemType === 'nyquist'
                      ? 'border-violet-300 bg-violet-50 text-violet-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  Nyquist
                </button>
                <button
                  onClick={() => {
                    selectFrequencyMode('black');
                  }}
                  className={clsx(
                    'rounded-lg border py-2.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                    systemType === 'black'
                      ? 'border-violet-300 bg-violet-50 text-violet-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  Black
                </button>
              </div>
            </section>

            <section
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
              aria-label="Paramètres du procédé"
            >
              <SectionTitle title="Étape 2 · Configurer les paramètres (procédé)" icon="■" />
              {(systemType === 'first' || systemType === 'pid') && (
                <>
                  <SliderControl
                    label="Gain (K)"
                    value={gain}
                    onChange={setGain}
                    min={0.1}
                    max={10}
                    step={0.1}
                  />
                  <SliderControl
                    label="Tau (τ)"
                    value={tau}
                    onChange={setTau}
                    min={0.1}
                    max={10}
                    step={0.1}
                    unit="s"
                  />
                </>
              )}

              {(systemType === 'second' || isFreqMode(systemType)) && (
                <>
                  <SliderControl
                    label="Gain (K)"
                    value={gain}
                    onChange={setGain}
                    min={0.1}
                    max={10}
                    step={0.1}
                  />
                  <SliderControl
                    label="Amortissement (ζ)"
                    value={zeta}
                    onChange={setZeta}
                    min={0.01}
                    max={2}
                    step={0.05}
                  />
                  <SliderControl
                    label="Fréquence (ωn)"
                    value={omega}
                    onChange={setOmega}
                    min={1}
                    max={20}
                    step={0.5}
                    unit="rad/s"
                  />
                </>
              )}

              {systemType === 'general' && (
                <fieldset className="space-y-4">
                  <legend className="sr-only">
                    Paramètres de la fonction de transfert générale
                  </legend>
                  <div>
                    <label htmlFor="general-numerator" className="mb-1 block text-xs font-bold text-slate-700">
                      Numérateur
                    </label>
                    <input
                      id="general-numerator"
                      type="text"
                      value={numStr}
                      onChange={(e) => setNumStr(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm font-mono text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                      placeholder="Ex: 1, 2"
                    />
                  </div>
                  <div>
                    <label htmlFor="general-denominator" className="mb-1 block text-xs font-bold text-slate-700">
                      Dénominateur
                    </label>
                    <input
                      id="general-denominator"
                      type="text"
                      value={denStr}
                      onChange={(e) => setDenStr(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm font-mono text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                      placeholder="Ex: 1, 3, 2"
                    />
                  </div>
                </fieldset>
              )}
            </section>

            {systemType === 'pid' && (
              <section
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
                aria-label="Paramètres du régulateur PID"
              >
                <SectionTitle title="Étape 2 · Configurer les paramètres (régulateur)" icon="■" />
                <SliderControl
                  label="Kp"
                  value={kp}
                  onChange={setKp}
                  min={0}
                  max={20}
                  step={0.1}
                />
                <SliderControl
                  label="Ki"
                  value={ki}
                  onChange={setKi}
                  min={0}
                  max={10}
                  step={0.1}
                />
                <SliderControl
                  label="Kd"
                  value={kd}
                  onChange={setKd}
                  min={0}
                  max={5}
                  step={0.01}
                />
              </section>
            )}

            {systemType === 'pid' && (
              <section
                className="rounded-2xl border border-amber-200/90 bg-amber-50/50 p-5 shadow-sm"
                aria-label="Paramètres de perturbation"
              >
                <SectionTitle title="Étape 2 · Configurer les paramètres (perturbation)" icon="■" />
                <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Réglages de perturbation</legend>
                  <input
                    aria-label="Temps de perturbation"
                    type="number"
                    value={isNaN(distTime) ? '' : distTime}
                    onChange={(e) => setDistTime(parseFloat(e.target.value))}
                    className="w-full rounded-lg border border-amber-300 bg-white p-2 text-center text-sm font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  />
                  <input
                    aria-label="Amplitude de perturbation"
                    type="number"
                    step="0.1"
                    value={isNaN(distAmp) ? '' : distAmp}
                    onChange={(e) => setDistAmp(parseFloat(e.target.value))}
                    className="w-full rounded-lg border border-amber-300 bg-white p-2 text-center text-sm font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  />
                </fieldset>
              </section>
            )}

            {!isFreqMode(systemType) && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm" aria-label="Horizon de simulation">
                <SectionTitle title="Étape 2 · Horizon de simulation" icon="■" />
                <SliderControl
                  label="Durée"
                  value={duration}
                  onChange={setDuration}
                  min={5}
                  max={50}
                  step={1}
                  unit="s"
                />
              </section>
            )}

            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm" aria-label="Actions de simulation">
              <SectionTitle title="Étapes 3 et 4 · Lancer, comparer, exporter" icon="■" />
              <div className="space-y-2.5">
                {simulationError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-xs leading-relaxed text-rose-800"
                  >
                    <p>{simulationError}</p>
                    <p className="mt-1 text-rose-700">
                      Vos paramètres sont conservés. Vous pouvez relancer en toute sécurité.
                    </p>
                    <div className="mt-2">
                      <button
                        onClick={handleSimulate}
                        disabled={loading}
                        className="inline-flex items-center justify-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-sm hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-rose-50 disabled:cursor-not-allowed disabled:border-rose-200 disabled:text-rose-400"
                      >
                        {loading ? 'Nouvelle tentative...' : 'Relancer la simulation'}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  onClick={handleSimulate}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-700 bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-indigo-400 disabled:bg-indigo-400 disabled:text-indigo-100"
                >
                  {loading ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                      <span>Simulation en cours...</span>
                    </>
                  ) : (
                    <span>Lancer la simulation</span>
                  )}
                </button>
                <p className="text-xs leading-relaxed text-slate-600">
                  Lancez une simulation pour activer l’analyse graphique, les KPI, l’exportation, le rapport
                  d’exécution et les actions de comparaison.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={handleFreeze}
                    disabled={freezeDisabled}
                    aria-describedby="freeze-action-help"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:min-h-[2.75rem] sm:flex-1 sm:min-w-[140px]"
                  >
                    Geler
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    disabled={exportDisabled}
                    aria-describedby="export-action-help"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:min-h-[2.75rem] sm:flex-1 sm:min-w-[140px]"
                  >
                    Exporter CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!result) return;
                      const md = buildSimulationReportMarkdown(
                        {
                          systemType,
                          gain,
                          tau,
                          duration,
                          omega,
                          zeta,
                          kp,
                          ki,
                          kd,
                          distTime,
                          distAmp,
                          numStr,
                          denStr,
                        },
                        result
                      );
                      downloadSimulationReportMarkdown(md, 'rapport_simulation.md');
                    }}
                    disabled={reportDisabled}
                    aria-describedby="report-action-help"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:min-h-[2.75rem] sm:flex-1 sm:min-w-[140px]"
                  >
                    Générer le rapport
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-2 sm:gap-2 lg:grid-cols-3">
                  <p id="freeze-action-help">
                    {!result
                      ? "Gel indisponible tant qu’aucun résultat de simulation n’est disponible."
                      : isFreqMode(systemType)
                        ? 'Gel indisponible en modes fréquentiels.'
                      : "Geler le résultat courant pour l’historique des comparaisons."}
                  </p>
                  <p id="export-action-help">
                    {exportDisabled
                      ? "Exportation indisponible tant qu’aucun résultat de simulation n’est disponible."
                      : 'Exporter le résultat de la simulation active au format CSV.'}
                  </p>
                  <p id="report-action-help" className="sm:col-span-2 lg:col-span-1">
                    {reportDisabled
                      ? "Rapport indisponible tant qu’aucun résultat de simulation n’est disponible."
                      : 'Télécharger un résumé exécutif structuré (Markdown) de la simulation courante.'}
                  </p>
                </div>
                {!isFreqMode(systemType) && (
                  <>
                    <button
                      onClick={handleClearComparisons}
                      disabled={clearDisabled}
                      aria-describedby="clear-action-help"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      Effacer les comparaisons
                    </button>
                    <p id="clear-action-help" className="text-[11px] leading-relaxed text-slate-600">
                      {clearDisabled
                        ? 'Effacement indisponible : aucune comparaison gelée dans la session courante.'
                        : "Effacer réinitialise l’historique des comparaisons de cette session."}
                    </p>
                  </>
                )}
              </div>
            </section>
          </div>
        </aside>

        <section
          className="order-1 space-y-4 md:col-span-2 lg:order-2 lg:col-span-7"
          aria-label="Zone de visualisation"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-sm">
            <div className="flex items-center gap-2">
              <span
                className={clsx(
                  'h-2.5 w-2.5 rounded-full',
                  result ? 'bg-emerald-500' : 'bg-slate-300'
                )}
              ></span>
              <span className="text-xs font-semibold tracking-tight text-slate-800" aria-live="polite" aria-atomic="true">
                {result ? 'Simulation active' : 'Prêt à simuler'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium tracking-tight">
                Mode : {systemType.toUpperCase()}
              </span>
              {!isFreqMode(systemType) && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium tracking-tight">
                  Comparaisons : {comparisons.length}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-3 shadow-sm">
            <div className="mb-3 flex flex-col gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                  {analysisTitle}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  {analysisStatus}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span
                  className={clsx(
                    'rounded-full border px-2.5 py-1 font-medium',
                    simulationError
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : loading
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                        : result
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white text-slate-600'
                  )}
                >
                  {simulationError ? 'Erreur' : loading ? 'Exécution' : result ? 'Analyse' : 'Démarrage'}
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium">
                  Session active
                </span>
              </div>
            </div>

            <div className="relative h-[460px] rounded-[22px] border border-slate-200/70 bg-slate-50/70 p-4 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.45)] sm:h-[560px] sm:p-5 lg:h-[680px] lg:p-6">
              <div className="h-full w-full relative">
                {result ? (
                  renderChartForSimulationResult(systemType, result, comparisons)
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <p className="text-xl font-semibold tracking-tight text-slate-900">
                      Analyse prête à démarrer
                    </p>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
                      Configurez votre système, puis lancez une simulation pour afficher l’analyse complète.
                    </p>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
                      Conseil: lancez un cas de base, gelez-le, ajustez les paramètres, relancez, puis comparez
                      avant d’exporter.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <aside className="order-3 space-y-4 md:col-span-1 lg:col-span-2" aria-label="Panneau d'analyse">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm" aria-label="Indicateurs KPI">
            <SectionTitle title="Analyse" icon="■" />
            {result && result.metrics && (systemType === 'second' || systemType === 'general') ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-1">
                <MetricCard
                  label="Dépassement"
                  value={result.metrics.overshoot}
                  unit="%"
                  color="rose"
                />
                <MetricCard
                  label="Temps de montée"
                  value={result.metrics.tm}
                  unit="s"
                  color="blue"
                />
                <MetricCard
                  label="Temps d'établissement"
                  value={result.metrics.tr_5}
                  unit="s"
                  color="emerald"
                />
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  <p>
                    <span className="font-semibold text-slate-800">Dépassement :</span>{' '}
                    indicateur de stabilité transitoire lors de la réponse initiale.
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Temps de montée :</span>{' '}
                    rapidité de la réponse du système entre la consigne et la cible.
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Temps d’établissement :</span>{' '}
                    stabilisation au voisinage du point de fonctionnement final.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-slate-600">
                Lancez une simulation temporelle compatible pour afficher les indicateurs KPI.
              </p>
            )}
          </section>

          <section
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
            aria-label="Synthèse d’exécution"
          >
            <SectionTitle title="Synthèse d’exécution" icon="■" />
            <div className="space-y-2.5 text-sm text-slate-600">
              <p>
                Mode actuel :{' '}
                <span className="font-semibold text-slate-800">
                  {systemType.toUpperCase()}
                </span>
              </p>
              <p>
                État de l’espace de travail :{' '}
                <span className="font-semibold text-slate-800">
                  {result ? 'Résultat disponible' : "En attente d’exécution"}
                </span>
              </p>
              <p>
                Comparaisons gelées :{' '}
                <span className="font-semibold text-slate-800">
                  {comparisons.length}
                </span>
              </p>
            </div>
          </section>

          <section
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
            aria-labelledby="historique-simulations-titre"
          >
            <SectionTitle
              id="historique-simulations-titre"
              title="Historique des simulations"
              icon="■"
              rightSlot={
                <button
                  type="button"
                  onClick={handleClearSimulationHistory}
                  disabled={historyClearDisabled}
                  aria-describedby="effacer-historique-sim-aide"
                  className="max-w-full shrink-0 rounded-md border border-slate-200/90 bg-white px-3 py-1.5 text-left text-xs font-medium normal-case tracking-normal text-slate-500 shadow-none hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-transparent disabled:text-slate-300"
                >
                  Effacer l’historique
                </button>
              }
            />
            <p id="effacer-historique-sim-aide" className="sr-only">
              Efface uniquement la liste des simulations exécutées durant cette session. Les
              comparaisons gelées, le résultat courant et l’export ne sont pas modifiés.
            </p>
            {simulationHistory.length > 0 ? (
              <ul
                className="max-h-72 space-y-2 overflow-y-auto pr-1"
                aria-label="Simulations exécutées durant cette session, plus récentes en premier"
              >
                {[...simulationHistory].slice(-12).reverse().map((run) => (
                  <li
                    key={run.key}
                    className="rounded-lg border border-slate-200/90 border-l-[3px] border-l-indigo-400 bg-gradient-to-br from-slate-50 to-white px-3 py-2.5 text-xs text-slate-700 shadow-sm"
                    aria-label={`${run.modeLabel}, simulation numéro ${run.sessionIndex}, heure ${run.timeLabel}, ${run.summary}, résultat disponible`}
                  >
                    <p className="font-semibold tracking-tight text-slate-900">
                      Simulation #{run.sessionIndex}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-600">
                      {run.modeLabel}
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{run.timeLabel}</span>
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] leading-snug text-slate-700">
                      {run.summary}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-relaxed text-slate-600">
                Aucune simulation enregistrée pour cette session. Lancez une analyse réussie pour
                constituer un historique d’exécution professionnel.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm" aria-label="Historique des comparaisons">
            <SectionTitle title="Historique des comparaisons" icon="■" />
            {!isFreqMode(systemType) && comparisons.length > 0 ? (
              <ul
                className="max-h-72 space-y-2 overflow-y-auto pr-1"
                aria-label="Instantanés de comparaison gelés"
              >
                {comparisons.slice(-5).reverse().map((comp, index) => (
                  <li
                    key={`${comp.label}-${index}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700"
                    aria-label={`Instantané ${comparisons.length - index}, ${comp.label}`}
                  >
                    <p className="font-semibold tracking-tight text-slate-800">
                      Instantané {comparisons.length - index}
                    </p>
                    <p className="mt-1 text-slate-700">{comp.label}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-relaxed text-slate-600">
                Gelez un résultat après chaque exécution afin de construire un historique d’analyse sur cette session.
              </p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
