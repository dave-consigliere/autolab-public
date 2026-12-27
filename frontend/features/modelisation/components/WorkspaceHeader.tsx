'use client';

import Link from 'next/link';
import { clsx } from 'clsx';

type Props = {
  status: 'prêt' | 'exécution' | 'erreur' | 'résultat';
  statusLabel: string;
  onSimulate: () => void;
  onReset: () => void;
  simulateDisabled?: boolean;
  resetDisabled?: boolean;
};

function statusChipClasses(status: Props['status']) {
  if (status === 'exécution')
    return 'border-indigo-200 bg-indigo-50 text-indigo-700';
  if (status === 'erreur') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (status === 'résultat')
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  return 'border-slate-200 bg-white text-slate-600';
}

export function WorkspaceHeader({
  status,
  statusLabel,
  onSimulate,
  onReset,
  simulateDisabled,
  resetDisabled,
}: Props) {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/90 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1720px] flex-col gap-2 px-4 py-3 sm:h-16 sm:flex-row sm:items-center sm:justify-between sm:py-0 md:px-6 lg:px-8">
        <div className="flex items-center gap-3.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
            AL
          </div>
          <div className="leading-tight">
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              Modélisation – Atelier bloc‑diagramme
            </h1>
            <p className="text-xs text-slate-500">
              MVP pédagogique.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span
            className={clsx(
              'rounded-full border px-2.5 py-1 text-xs font-semibold tracking-tight',
              statusChipClasses(status)
            )}
            aria-live="polite"
          >
            {statusLabel}
          </span>

          <button
            type="button"
            onClick={onSimulate}
            disabled={simulateDisabled}
            className="inline-flex items-center justify-center rounded-xl border border-indigo-700 bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-indigo-300 disabled:bg-indigo-300"
          >
            Simuler
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={resetDisabled}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
          >
            Réinitialiser
          </button>

          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Retour au laboratoire principal
          </Link>
        </div>
      </div>
    </header>
  );
}

