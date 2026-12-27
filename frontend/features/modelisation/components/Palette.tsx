"use client";

import { clsx } from "clsx";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";
import { BlockKind, BLOCKS } from "../model/blockDefinitions";
import { tint } from "./BlockNode";

const TILE = "flex shrink-0 cursor-grab flex-col items-center gap-1 rounded-xl px-1 py-1 text-xs font-medium select-none active:cursor-grabbing";

export function BlockTile({ kind, short }: { kind: BlockKind; short: string }) {
  return (
    <>
      <span style={tint(kind)} className="block-face grid h-8 w-12 place-items-center rounded-lg border-2 text-(--tint)"><Icon name={kind} className="h-5 w-5" /></span>
      {short}
    </>
  );
}

/**
 * Un clic ajoute le bloc à la suite du bloc choisi. Un glissement le pose où l'on veut, à la souris comme au doigt :
 * les événements « pointer » remplacent le glisser-déposer du navigateur, absent des écrans tactiles.
 */
export function Palette({ disabled, onAdd, onMove, onDrop }: {
  disabled: (kind: BlockKind) => boolean;
  onAdd: (kind: BlockKind) => void;
  onMove: (kind: BlockKind, x: number, y: number) => void;
  /** Reçoit null quand le geste est abandonné. */
  onDrop: (kind: BlockKind, at: { x: number; y: number } | null) => void;
}) {
  const [ghost, setGhost] = useState<{ kind: BlockKind; short: string; x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  return (
    <div role="toolbar" aria-label="Blocs à ajouter"
      className="flex min-w-0 gap-0.5 overflow-x-auto border-line bg-surface p-2 max-lg:border-b lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:border-r">
      {BLOCKS.map(({ kind, short, description }) => (
        <button key={kind} type="button" title={description} disabled={disabled(kind)}
          className={clsx(TILE, FOCUS, "w-20 touch-pan-x hover:bg-page disabled:pointer-events-none disabled:opacity-35 lg:touch-pan-y")}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            start.current = { x: e.clientX, y: e.clientY };
            dragged.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const s = start.current;
            if (!s || (!dragged.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6)) return;
            dragged.current = true;
            setGhost({ kind, short, x: e.clientX, y: e.clientY });
            onMove(kind, e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (dragged.current) onDrop(kind, { x: e.clientX, y: e.clientY });
            start.current = null;
            setGhost(null);
          }}
          onPointerCancel={() => {
            if (dragged.current) onDrop(kind, null);
            start.current = null;
            setGhost(null);
          }}
          onClick={() => {
            // Le navigateur envoie aussi un clic à la fin d'un glissement.
            if (!dragged.current) onAdd(kind);
            dragged.current = false;
          }}>
          <BlockTile kind={kind} short={short} />
        </button>
      ))}
      {ghost && createPortal(
        <div style={{ ...tint(ghost.kind), left: ghost.x, top: ghost.y }}
          className={clsx("block-face block-selected pointer-events-none fixed z-[60] flex opacity-80 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 border-2 text-sm font-semibold text-(--tint)",
            ghost.kind === "sum" ? "h-20 w-20 rounded-full" : "h-20 w-40 rounded-2xl")}>
          <Icon name={ghost.kind} className="h-5 w-5" />{ghost.kind !== "sum" && ghost.short}
        </div>, document.body)}
    </div>
  );
}
