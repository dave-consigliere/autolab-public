export function SectionTitle({ title, icon }: { title: string, icon: string }) {
  return (
    <h3 className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
      <span className="text-[10px] text-slate-400">{icon}</span>
      <span>{title}</span>
    </h3>
  );
}
