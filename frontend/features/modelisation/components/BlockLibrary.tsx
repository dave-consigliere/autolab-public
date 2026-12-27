"use client";

import { clsx } from "clsx";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD, FOCUS } from "@/shared/components/ui";
import { BLOCKS } from "../model/blockDefinitions";
import { BADGE_COLORS } from "./BlockNode";
import { DRAG_TYPE } from "./ModelingCanvas";

export function BlockLibrary({ onAdd }: { onAdd: (kind: string) => void }) {
  return (
    <section className={CARD}>
      <SectionTitle title="Bibliothèque de blocs" />
      <p className="mb-3 text-xs leading-relaxed text-ink-2">Glissez un bloc sur le canevas, ou cliquez pour l&apos;ajouter.</p>
      <div className="grid gap-2 sm:max-lg:grid-cols-2">
        {BLOCKS.map((b) => (
          <button key={b.kind} type="button" draggable onClick={() => onAdd(b.kind)}
            onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_TYPE, b.kind);
              e.dataTransfer.effectAllowed = "move";
            }}
            className={clsx("cursor-grab rounded-xl border border-line px-3 py-2 text-left hover:bg-page active:cursor-grabbing", FOCUS)}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold tracking-tight">{b.label}</span>
              <span className={clsx("text-[11px] font-medium", BADGE_COLORS[b.badge])}>{b.badge}</span>
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{b.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
