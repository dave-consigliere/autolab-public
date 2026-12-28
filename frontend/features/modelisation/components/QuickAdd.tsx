"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { useDismiss } from "@/shared/components/Menu";
import { FOCUS } from "@/shared/components/ui";
import { BlockKind, BLOCKS } from "../model/blockDefinitions";
import { BlockTile, TILE } from "./Palette";

const WIDTH = 276;
const HEIGHT = 340;

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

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
  const [search, setSearch] = useState("");
  const words = plain(search).split(/\s+/).filter(Boolean);
  const items = BLOCKS.filter((b) => (!linked || b.inputs > 0) && !disabled(b.kind) && words.every((w) => plain(`${b.label} ${b.short} ${b.description}`).includes(w)));
  const height = Math.min(HEIGHT, bounds.height - 16);
  // Au doigt, le clavier de l'écran cacherait la liste : on ne l'ouvre pas d'office.
  const [typing] = useState(() => matchMedia("(hover: hover)").matches);
  return (
    <div ref={box} role="dialog" aria-label="Ajouter un bloc"
      style={{ width: WIDTH, height, left: Math.max(8, Math.min(x, bounds.width - WIDTH - 8)), top: Math.max(8, Math.min(y, bounds.height - height - 8)) }}
      className="panel pop absolute z-30 flex flex-col p-2 !shadow-float">
      <label className="mb-2 flex items-center gap-2 rounded-xl bg-field px-2.5 text-ink-2 focus-within:ring-2 focus-within:ring-accent">
        <Icon name="search" />
        <input type="search" value={search} autoFocus={typing} onChange={(e) => setSearch(e.target.value)} aria-label="Chercher un bloc"
          placeholder={linked ? "Relier à un nouveau bloc" : "Ajouter un bloc ici"} className="h-9 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && items.length) onPick(items[0].kind);
          }} />
      </label>
      {items.length === 0 && <p className="px-1 py-3 text-center text-sm text-ink-2">Aucun bloc de ce nom.</p>}
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-1 overflow-y-auto">
        {items.map((b) => (
          <button key={b.kind} type="button" title={b.description} onClick={() => onPick(b.kind)}
            className={clsx(TILE, FOCUS)}>
            <BlockTile kind={b.kind} short={b.short} />
          </button>
        ))}
      </div>
    </div>
  );
}
