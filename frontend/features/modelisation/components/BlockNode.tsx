"use client";

import { Handle, NodeProps, Position } from "@xyflow/react";
import { clsx } from "clsx";
import { Fraction } from "@/shared/components/Fraction";
import { formatNumber, formatPoly } from "@/shared/lib/engine";
import { BlockNodeType, handleId } from "../hooks/useModelingWorkspace";
import { BlockDefinition, DEFINITIONS, Params } from "../model/blockDefinitions";
import { blockTransfer } from "../model/diagramModel";

export const BADGE_COLORS: Record<BlockDefinition["badge"], string> = {
  Source: "text-accent", Opérateur: "text-ink-2", Commande: "text-warn", Procédé: "text-good", Mesure: "text-ink-2",
};
const HANDLE = "!h-3 !w-3 !border-2 !border-surface !bg-ink-2";
const frame = (selected?: boolean) => (selected ? "border-accent ring-2 ring-accent/40" : "border-line");

export function BlockNode({ data: { kind, params, name }, selected }: NodeProps<BlockNodeType>) {
  if (kind === "sum") return <SumNode signs={String(params.signs)} selected={selected} />;
  const d = DEFINITIONS[kind];
  return (
    <div className={clsx("flex h-full w-full flex-col justify-center rounded-2xl border bg-surface px-3.5 text-ink shadow-sm", frame(selected))}>
      {d.inputs === 1 && <Handle type="target" id={handleId(0)} position={Position.Left} className={HANDLE} />}
      {d.output && <Handle type="source" position={Position.Right} className={HANDLE} />}
      <p className="truncate text-sm font-semibold tracking-tight">{name ?? d.label}</p>
      <div className="mt-0.5 truncate font-mono text-xs leading-snug text-ink-2">{summary(kind, params)}</div>
    </div>
  );
}

function summary(kind: BlockDefinition["kind"], p: Params) {
  const n = (key: string) => formatNumber(Number(p[key]));
  if (kind === "scope") return "y(t)";
  if (kind === "step-input") return `amplitude ${n("amplitude")}`;
  if (kind === "disturbance") return `${n("amplitude")} à ${n("time")} s`;
  if (kind === "gain") return `× ${n("K")}`;
  if (kind === "pid") return `${n("Kp")} / ${n("Ki")} / ${n("Kd")}`;
  const h = blockTransfer(kind, p);
  return typeof h === "string" ? <span className="text-bad">à corriger</span> : <Fraction num={formatPoly(h.num)} den={formatPoly(h.den)} />;
}

/** Entrées à gauche, en bas puis en haut : le retour d'une boucle arrive par le dessous. */
const SIDES = [
  { position: Position.Left, sign: "left-2 top-1/2 -translate-y-1/2" },
  { position: Position.Bottom, sign: "bottom-2 left-1/2 -translate-x-1/2" },
  { position: Position.Top, sign: "top-2 left-1/2 -translate-x-1/2" },
];

function SumNode({ signs, selected }: { signs: string; selected?: boolean }) {
  return (
    <div aria-label="Sommateur" className={clsx("relative h-full w-full rounded-full border-2 bg-surface text-ink shadow-sm", frame(selected))}>
      {[...signs].map((s, i) => (
        <span key={i}>
          <Handle type="target" id={handleId(i)} position={SIDES[i].position} className={HANDLE} />
          <span className={clsx("pointer-events-none absolute font-mono text-sm leading-none font-bold", SIDES[i].sign)}>{s === "-" ? "−" : "+"}</span>
        </span>
      ))}
      <Handle type="source" position={Position.Right} className={HANDLE} />
    </div>
  );
}
