'use client';

import { BLOCK_LIBRARY } from '../model/blockDefinitions';
import { clsx } from 'clsx';

type Props = {
  onQuickAdd: (kind: string) => void;
};

export function BlockLibrary({ onQuickAdd }: Props) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold tracking-tight text-slate-900">
          Bibliothèque de blocs
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Glissez-déposez sur le canevas, ou cliquez pour ajouter rapidement.
        </p>
      </div>

      <div className="space-y-2">
        {BLOCK_LIBRARY.map((block) => (
          <div
            key={block.kind}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/autolab-block', block.kind);
              e.dataTransfer.effectAllowed = 'move';
            }}
            className={clsx(
              'group cursor-grab rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors',
              'hover:border-slate-300 hover:bg-slate-50 active:cursor-grabbing'
            )}
            role="button"
            tabIndex={0}
            onClick={() => onQuickAdd(block.kind)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onQuickAdd(block.kind);
            }}
            aria-label={`Ajouter ${block.label}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                  {block.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {block.description}
                </p>
              </div>
              {block.badge && (
                <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                  {block.badge}
                </span>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Entrées: <span className="font-semibold text-slate-700">{block.inputs}</span>
              </span>
              <span>
                Sorties: <span className="font-semibold text-slate-700">{block.outputs}</span>
              </span>
              <span className="font-medium text-slate-600 opacity-0 transition-opacity group-hover:opacity-100">
                Glisser
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <p className="font-semibold text-slate-800">Conseil</p>
        <p className="mt-1">
          Pour la Phase 1, visez une chaîne simple :
          <span className="font-semibold text-slate-700">
            {' '}
            Entrée → (PID) → Système → Scope
          </span>
          .
        </p>
      </div>
    </div>
  );
}

