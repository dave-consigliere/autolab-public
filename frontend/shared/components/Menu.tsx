"use client";

import { clsx } from "clsx";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Icon, IconName } from "./Icon";
import { FOCUS, TOOL } from "./ui";

/** Ferme un panneau flottant au clic dehors ou avec Échap. */
export function useDismiss(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && latest.current();
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      box.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
      latest.current();
    };
    // En phase de capture : le canevas arrête la propagation de ses propres clics.
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return box;
}

/** Bouton qui ouvre un panneau. Sur petit écran, seul le pictogramme reste si `compact`. */
export function Menu({ label, icon, compact, labelClass = compact ? "hidden sm:inline" : undefined, align = "left", width = "w-72", children }: {
  label: string;
  icon: IconName;
  compact?: boolean;
  /** Quand le nom s'affiche à côté du pictogramme. */
  labelClass?: string;
  align?: "left" | "right";
  width?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const box = useDismiss(open, close);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)} className={clsx(TOOL, open && "bg-accent-soft text-accent")}>
        <Icon name={icon} />
        <span className={labelClass}>{label}</span>
      </button>
      {open && (
        <div className={clsx("absolute top-full z-40 mt-2 max-h-[70vh] max-w-[calc(100vw-2rem)] overflow-y-auto panel pop p-1.5 !shadow-float", width, align === "right" ? "right-0" : "left-0")}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ title, text, active, onClick }: { title: string; text?: string; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={clsx("block w-full rounded-xl px-3 py-2 text-left", FOCUS, active ? "bg-accent-soft" : "hover:bg-page")}>
      <span className={clsx("block text-sm font-medium", active && "text-accent")}>{title}</span>
      {text && <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{text}</span>}
    </button>
  );
}
