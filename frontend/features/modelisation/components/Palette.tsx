"use client";

import { clsx } from "clsx";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FOCUS } from "@/shared/components/ui";
import { BlockDefinition, BlockKind, BLOCKS } from "../model/blockDefinitions";
import { BlockChip, tint } from "./BlockNode";

const GROUPS: [title: string, badges: BlockDefinition["badge"][]][] = [
  ["Sources", ["Source"]], ["Signal", ["Opérateur", "Commande"]], ["Procédés", ["Procédé"]], ["Mesure", ["Mesure"]],
];

export const TILE = "flex shrink-0 flex-col items-center gap-1.5 rounded-xl py-1.5 text-[11px] leading-none font-medium text-ink-2 select-none hover:bg-page hover:text-ink";

export function BlockTile({ kind, short }: { kind: BlockKind; short: string }) {
  return (
    <>
      <BlockChip kind={kind} className="h-8 w-8 rounded-[10px]" />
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

  const tile = ({ kind, short, description }: BlockDefinition) => (
    <button key={kind} type="button" title={description} disabled={disabled(kind)}
      className={clsx(TILE, FOCUS, "w-[4.5rem] cursor-grab touch-pan-x active:cursor-grabbing disabled:pointer-events-none disabled:opacity-35 lg:w-full lg:touch-pan-y")}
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
  );

  return (
    <div role="toolbar" aria-label="Blocs à ajouter"
      className="panel flex min-w-0 gap-1 overflow-x-auto p-1.5 lg:flex-col lg:gap-2 lg:overflow-x-hidden lg:overflow-y-auto lg:p-2">
      {GROUPS.map(([title, badges]) => (
        <div key={title} role="group" aria-label={title} className="flex gap-0.5 lg:block">
          <p className="px-1.5 pt-1 pb-1 text-[11px] font-medium text-ink-2/80 max-lg:hidden">{title}</p>
          <div className="flex gap-0.5 lg:grid lg:grid-cols-2">{BLOCKS.filter((b) => badges.includes(b.badge)).map(tile)}</div>
        </div>
      ))}
      {ghost && createPortal(
        <div style={{ ...tint(ghost.kind), left: ghost.x, top: ghost.y }}
          className={clsx("block-face block-lifted pointer-events-none fixed z-[60] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 text-sm font-medium opacity-85",
            ghost.kind === "sum" ? "h-20 w-20 rounded-full" : "h-20 w-40 rounded-[18px]")}>
          <BlockChip kind={ghost.kind} />{ghost.kind !== "sum" && ghost.short}
        </div>, document.body)}
    </div>
  );
}
