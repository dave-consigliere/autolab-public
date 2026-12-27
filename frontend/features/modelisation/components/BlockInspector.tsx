'use client';

import type { Node } from 'reactflow';
import type { ModelingNodeData } from '../model/blockTypes';
import { clsx } from 'clsx';

type Props = {
  selectedNode: Node<ModelingNodeData> | null;
  onUpdateParams: (nextParams: Record<string, unknown>) => void;
  onRemoveSelected: () => void;
};

function NumberField({
  label,
  value,
  step,
  min,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-700">
        {label}{' '}
        {unit ? <span className="font-medium text-slate-500">({unit})</span> : null}
      </span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        step={step}
        min={min}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      />
    </label>
  );
}

export function BlockInspector({
  selectedNode,
  onUpdateParams,
  onRemoveSelected,
}: Props) {
  if (!selectedNode) {
    return (
      <div className="space-y-3">
        <div>
          <p className="text-sm font-semibold tracking-tight text-slate-900">
            Configuration
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Sélectionnez un bloc sur le canevas pour modifier ses paramètres.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
          <p className="font-semibold text-slate-800">Bonnes pratiques</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Gardez une chaîne simple pour la Phase 1.</li>
            <li>Le PID s’utilise juste après l’entrée.</li>
            <li>La « Sortie / Scope » termine toujours la chaîne.</li>
          </ul>
        </div>
      </div>
    );
  }

  const kind = selectedNode.data.kind;
  const params: any = selectedNode.data.params ?? {};

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
            {selectedNode.data.label}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {selectedNode.data.description}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemoveSelected}
          className={clsx(
            'shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 shadow-sm',
            'hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white'
          )}
        >
          Supprimer
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {kind === 'pid' && (
          <>
            <NumberField label="Kp" value={params.Kp} step={0.1} min={0} onChange={(v) => onUpdateParams({ Kp: v })} />
            <NumberField label="Ki" value={params.Ki} step={0.1} min={0} onChange={(v) => onUpdateParams({ Ki: v })} />
            <NumberField label="Kd" value={params.Kd} step={0.01} min={0} onChange={(v) => onUpdateParams({ Kd: v })} />
            <NumberField label="Durée" unit="s" value={params.duration} step={1} min={1} onChange={(v) => onUpdateParams({ duration: v })} />
          </>
        )}

        {kind === 'first-order' && (
          <>
            <NumberField label="Gain \(K\)" value={params.K} step={0.1} min={0} onChange={(v) => onUpdateParams({ K: v })} />
            <NumberField label="Constante de temps \(\\tau\)" unit="s" value={params.tau} step={0.1} min={0.01} onChange={(v) => onUpdateParams({ tau: v })} />
            <NumberField label="Durée" unit="s" value={params.duration} step={1} min={1} onChange={(v) => onUpdateParams({ duration: v })} />
          </>
        )}

        {kind === 'second-order' && (
          <>
            <NumberField label="Gain \(K\)" value={params.K} step={0.1} min={0} onChange={(v) => onUpdateParams({ K: v })} />
            <NumberField label="Amortissement \(\\zeta\)" value={params.zeta} step={0.05} min={0.01} onChange={(v) => onUpdateParams({ zeta: v })} />
            <NumberField label="Fréquence propre \(\\omega_n\)" unit="rad/s" value={params.omega_n} step={0.5} min={0.1} onChange={(v) => onUpdateParams({ omega_n: v })} />
            <NumberField label="Durée" unit="s" value={params.duration} step={1} min={1} onChange={(v) => onUpdateParams({ duration: v })} />
          </>
        )}

        {kind === 'step-input' && (
          <NumberField
            label="Amplitude"
            value={params.amplitude}
            step={0.1}
            onChange={(v) => onUpdateParams({ amplitude: v })}
          />
        )}

        {kind === 'disturbance' && (
          <>
            <NumberField
              label="Amplitude"
              value={params.amplitude}
              step={0.1}
              onChange={(v) => onUpdateParams({ amplitude: v })}
            />
            <NumberField
              label="Temps d’injection"
              unit="s"
              value={params.time}
              step={0.1}
              min={0}
              onChange={(v) => onUpdateParams({ time: v })}
            />
          </>
        )}

        {(kind === 'sum' || kind === 'scope') && (
          <p className="text-xs leading-relaxed text-slate-600">
            Aucun paramètre n’est requis pour ce bloc en Phase 1.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <p className="font-semibold text-slate-800">Remarque</p>
        <p className="mt-1">
          Les blocs « Sommateur » et les boucles complètes seront activés en Phase 2. La Phase 1
          valide une chaîne exécutable cohérente et prête à évoluer.
        </p>
      </div>
    </div>
  );
}

