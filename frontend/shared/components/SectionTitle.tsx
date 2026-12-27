import type { ReactNode } from "react";

export function SectionTitle({ title, rightSlot }: { title: string; rightSlot?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
      <h2 className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] text-ink-2 uppercase">
        <span aria-hidden className="text-[10px]">■</span>
        {title}
      </h2>
      {rightSlot}
    </div>
  );
}
