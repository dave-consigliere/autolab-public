import type { ReactNode } from "react";

export function SectionTitle({ title, rightSlot }: { title: string; rightSlot?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-semibold tracking-[-0.015em]">{title}</h2>
      {rightSlot}
    </div>
  );
}
