import type { ReactNode } from 'react';

export function SectionTitle({
  title,
  icon,
  id,
  rightSlot,
}: {
  title: string;
  icon: string;
  id?: string;
  rightSlot?: ReactNode;
}) {
  const heading = (
    <h3
      id={id}
      className="flex w-full min-w-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
    >
      <span className="shrink-0 text-[10px] text-slate-400">{icon}</span>
      <span className="min-w-0 break-words">{title}</span>
    </h3>
  );

  return (
    <div className="mb-4 border-b border-slate-200 pb-2">
      {rightSlot ? (
        <div className="flex flex-col gap-2.5 sm:gap-2">
          {heading}
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:pt-0">
            {rightSlot}
          </div>
        </div>
      ) : (
        heading
      )}
    </div>
  );
}
