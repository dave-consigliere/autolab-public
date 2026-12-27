"use client";

import { clsx } from "clsx";
import { useDismiss } from "@/shared/components/Menu";
import { FOCUS } from "@/shared/components/ui";
import { BlockKind, BLOCKS } from "../model/blockDefinitions";
import { BlockTile } from "./Palette";

const WIDTH = 276;

/** Choix d'un bloc à l'endroit où l'on a lâché une liaison ou double-cliqué. */
export function QuickAdd({ x, y, bounds, linked, disabled, onPick, onClose }: {
  x: number;
  y: number;
  bounds: { width: number; height: number };
  linked: boolean;
  disabled: (kind: BlockKind) => boolean;
  onPick: (kind: BlockKind) => void;
  onClose: () => void;
}) {
  const box = useDismiss(true, onClose);
  const items = BLOCKS.filter((b) => (!linked || b.inputs > 0) && !disabled(b.kind));
  const height = Math.ceil(items.length / 3) * 68 + 44;
  return (
    <div ref={box} role="dialog" aria-label="Ajouter un bloc"
      style={{ width: WIDTH, left: Math.max(8, Math.min(x, bounds.width - WIDTH - 8)), top: Math.max(8, Math.min(y, bounds.height - height - 8)) }}
      className="absolute z-30 max-h-[calc(100%-1rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-xl">
      <p className="px-1 pb-1.5 text-xs text-ink-2">{linked ? "Relier à un nouveau bloc" : "Ajouter un bloc ici"}</p>
      <div className="grid grid-cols-3 gap-1">
        {items.map((b, i) => (
          <button key={b.kind} type="button" title={b.description} autoFocus={i === 0} onClick={() => onPick(b.kind)}
            className={clsx("flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium hover:bg-page", FOCUS)}>
            <BlockTile kind={b.kind} short={b.short} />
          </button>
        ))}
      </div>
    </div>
  );
}
