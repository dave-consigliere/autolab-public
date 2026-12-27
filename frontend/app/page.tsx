"use client";

import { useEffect, useRef, useState } from 'react';
import SliderControl from '../components/SliderControl';
import { clsx } from 'clsx';
import { isFreqMode } from '@/features/simulation-workspace/model/modeDefinitions';
import { renderChartForSimulationResult } from '@/features/charts/adapters/chartAdapters';
import { useSimulationWorkspace } from '@/features/simulation-workspace/hooks/useSimulationWorkspace';
import { MetricCard } from '@/features/simulation-workspace/components/MetricCard';
import { SectionTitle } from '@/features/simulation-workspace/components/SectionTitle';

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
    handleExportCSV,
  } = useSimulationWorkspace();
  const step2Complete = Boolean(result);
  const [liveMessage, setLiveMessage] = useState("Espace de travail prêt.");
  const previousLoading = useRef(false);
  const previousResult = useRef<any>(null);
  const previousComparisonsLength = useRef(0);
  const freezeDisabled = !result || isFreqMode(systemType);
  const exportDisabled = !result;
  const clearDisabled = comparisons.length === 0;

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
                Espace de travail AutoLab Pro
              </h1>
              <p className="text-xs text-slate-500">
                Plateforme de simulation en ingénierie
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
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
                  Lancez une simulation pour activer l’analyse graphique, les KPI, l’exportation et les actions de comparaison.
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    onClick={handleFreeze}
                    disabled={freezeDisabled}
                    aria-describedby="freeze-action-help"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    Geler
                  </button>
                  <button
                    onClick={handleExportCSV}
                    disabled={exportDisabled}
                    aria-describedby="export-action-help"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    Exporter CSV
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-2 sm:gap-2">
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
                      : 'Exporter le résultat de la simulation active.'}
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
          className="order-1 space-y-4 md:col-span-2 lg:order-2 lg:col-span-6"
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

          <div className="rounded-3xl border border-slate-200/90 bg-white p-2.5 sm:p-3 shadow-sm">
            <div className="relative h-[420px] rounded-[22px] border border-slate-200/70 bg-slate-50/70 p-4 sm:h-[520px] sm:p-5 lg:h-[640px] lg:p-6">
              <div className="h-full w-full relative">
                {result ? (
                  renderChartForSimulationResult(systemType, result, comparisons)
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <p className="text-xl font-semibold tracking-tight text-slate-800">
                      Espace d’ingénierie prêt
                    </p>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
                      Première exécution recommandée : choisissez{' '}
                      <span className="font-semibold">1er ordre</span>, définissez des paramètres de procédé de
                      référence, puis lancez une simulation afin d’établir votre réponse de référence.
                    </p>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
                      Parcours recommandé : lancez un cas de base, gelez-le, ajustez les paramètres, relancez,
                      puis comparez le comportement transitoire avant d’exporter la courbe active.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <aside className="order-3 space-y-4 md:col-span-1 lg:col-span-3" aria-label="Panneau d'analyse">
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
