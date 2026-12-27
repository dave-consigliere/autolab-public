export function MetricCard({ label, value, unit, color }: any) {
  const colorStyles: Record<string, { border: string; label: string; value: string }> = {
    rose: {
      border: 'border-rose-200',
      label: 'text-rose-700',
      value: 'text-rose-800',
    },
    blue: {
      border: 'border-blue-200',
      label: 'text-blue-700',
      value: 'text-blue-800',
    },
    emerald: {
      border: 'border-emerald-200',
      label: 'text-emerald-700',
      value: 'text-emerald-800',
    },
  };
  const resolved = colorStyles[color] ?? {
    border: 'border-slate-200',
    label: 'text-slate-600',
    value: 'text-slate-800',
  };

  return (
    <div className={`rounded-xl border bg-white px-4 py-3 shadow-sm ${resolved.border}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${resolved.label}`}>
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold leading-none ${resolved.value}`}>
        {value}{' '}
        <span className="text-sm font-medium text-slate-500">
          {unit}
        </span>
      </p>
    </div>
  );
}
