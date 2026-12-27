'use client';

import { useMemo } from 'react';
import { WorkspaceHeader } from '@/features/modelisation/components/WorkspaceHeader';
import { BlockLibrary } from '@/features/modelisation/components/BlockLibrary';
import { ModelingCanvas } from '@/features/modelisation/components/ModelingCanvas';
import { BlockInspector } from '@/features/modelisation/components/BlockInspector';
import { useModelingWorkspace } from '@/features/modelisation/hooks/useModelingWorkspace';
import { renderChartForSimulationResult } from '@/features/charts/adapters/chartAdapters';

export default function ModelisationPage() {
  const {
    nodes,
    edges,
    selectedNode,
    setSelectedNodeId,
    run,
    onNodesChange,
    onEdgesChange,
    onConnect,
    addBlockAt,
    removeSelected,
    resetWorkspace,
    updateSelectedParams,
    simulate,
  } = useModelingWorkspace();

  const status = useMemo(() => {
    if (run.loading) return { kind: 'exécution' as const, label: 'Simulation en cours…' };
    if (run.error) return { kind: 'erreur' as const, label: 'Modèle non exécutable' };
    if (run.result) return { kind: 'résultat' as const, label: 'Résultat disponible' };
    return { kind: 'prêt' as const, label: 'Espace prêt' };
  }, [run.error, run.loading, run.result]);

  const chartMode = useMemo(() => {
    // Phase 1 uses time-domain endpoints only: first/second/pid
    if (!run.lastRunLabel) return 'first';
    if (run.lastRunLabel.includes('2e')) return 'second';
    if (run.lastRunLabel.includes('PID')) return 'pid';
    return 'first';
  }, [run.lastRunLabel]);

  return (
    <main className="min-h-screen bg-slate-100/80 font-sans text-slate-800">
      <WorkspaceHeader
        status={status.kind}
        statusLabel={status.label}
        onSimulate={simulate}
        onReset={resetWorkspace}
        simulateDisabled={run.loading}
        resetDisabled={run.loading}
      />

      <div className="mx-auto grid max-w-[1720px] grid-cols-1 gap-4 px-4 py-5 md:gap-5 md:px-6 md:py-6 lg:grid-cols-12 lg:gap-6 lg:px-8">
        <aside className="order-2 h-fit space-y-4 md:order-2 lg:order-1 lg:col-span-3 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <BlockLibrary
              onQuickAdd={(kind) => {
                const y = 120 + Math.min(nodes.length, 8) * 48;
                addBlockAt(kind, 180, y);
              }}
            />
          </section>

          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              Actions
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                Désélectionner
              </button>
              <button
                type="button"
                onClick={removeSelected}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 shadow-sm hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                Supprimer
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Astuce : utilisez la souris pour relier les poignées des blocs (gauche → droite).
            </p>
          </section>
        </aside>

        <section className="order-1 space-y-4 md:order-1 lg:order-2 lg:col-span-7">
          {run.error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 shadow-sm"
            >
              <p className="font-semibold">Simulation indisponible</p>
              <p className="mt-1 text-sm leading-relaxed">{run.error}</p>
              <p className="mt-2 text-xs text-rose-700">
                Aucun changement n’est perdu : ajustez le câblage ou les blocs, puis relancez.
              </p>
            </div>
          )}

          <div className="grid grid-rows-[520px_auto] gap-4">
            <ModelingCanvas
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onSelectNode={setSelectedNodeId}
              onDropBlock={(kind, position) => addBlockAt(kind, position.x, position.y)}
            />

            <div className="rounded-3xl border border-slate-200/90 bg-white p-3 shadow-sm">
              <div className="mb-3 flex flex-col gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                    Sortie / Scope
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {run.loading
                      ? 'Exécution en cours…'
                      : run.result
                        ? `Dernière exécution : ${run.lastRunLabel ?? 'Simulation'}`
                        : 'Aucun résultat. Construisez une chaîne exécutable, puis cliquez sur Simuler.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium">
                    Phase 1 · Chaîne simple
                  </span>
                </div>
              </div>

              <div className="relative h-[420px] rounded-[22px] border border-slate-200/70 bg-slate-50/70 p-4 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.45)]">
                <div className="relative h-full w-full">
                  {run.result ? (
                    renderChartForSimulationResult(chartMode as any, run.result, [])
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <p className="text-lg font-semibold tracking-tight text-slate-900">
                        Scope prêt à visualiser
                      </p>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                        Composez un modèle (Entrée → (PID) → Système → Scope) puis lancez une simulation.
                      </p>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
                        Les boucles et sommes seront activées en Phase 2.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="order-3 space-y-4 md:order-3 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <BlockInspector
              selectedNode={selectedNode}
              onUpdateParams={updateSelectedParams}
              onRemoveSelected={removeSelected}
            />
          </section>
        </aside>
      </div>
    </main>
  );
}

