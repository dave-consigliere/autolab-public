'use client';

import { Handle, Position, type NodeProps } from 'reactflow';
import type { ModelingNodeData } from '../model/blockTypes';
import { clsx } from 'clsx';

function badgeStyles(badge?: string) {
  if (!badge) return 'border-slate-200 bg-slate-50 text-slate-600';
  if (badge === 'Source') return 'border-indigo-200 bg-indigo-50 text-indigo-700';
  if (badge === 'Procédé') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (badge === 'Commande') return 'border-violet-200 bg-violet-50 text-violet-700';
  if (badge === 'Perturbation') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (badge === 'Mesure') return 'border-slate-200 bg-white text-slate-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

export function BlockNode({ data, selected }: NodeProps<ModelingNodeData>) {
  return (
    <div
      className={clsx(
        'min-w-[210px] max-w-[240px] rounded-2xl border bg-white px-4 py-3 shadow-sm',
        selected ? 'border-indigo-300 ring-2 ring-indigo-200' : 'border-slate-200'
      )}
      aria-label={`Bloc ${data.label}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-700"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-700"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
            {data.label}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
            {data.description}
          </p>
        </div>
        {data.badge && (
          <span
            className={clsx(
              'shrink-0 rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]',
              badgeStyles(data.badge)
            )}
          >
            {data.badge}
          </span>
        )}
      </div>
    </div>
  );
}

