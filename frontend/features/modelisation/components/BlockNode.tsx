"use client";

import { Handle, NodeProps, NodeToolbar, Position } from "@xyflow/react";
import { clsx } from "clsx";
import { CSSProperties, memo } from "react";
import { Fraction } from "@/shared/components/Fraction";
import { Icon, IconName } from "@/shared/components/Icon";
import { TOOL, TOOLBAR } from "@/shared/components/ui";
import { BlockDefinition, BlockKind, DEFINITIONS, Params } from "../model/blockDefinitions";
import { BlockNodeType, handleId } from "../model/edit";
import { formulaOf } from "../model/layout";
import { useEditor } from "./EditorContext";

const TINTS: Record<BlockDefinition["badge"], string> = {
  Source: "var(--accent)", Opérateur: "var(--ink-2)", Commande: "var(--warn)", Procédé: "var(--good)", Mesure: "var(--s1)",
};
/** Couleur de la famille du bloc, lue par les classes `block-*` de globals.css. */
export const tint = (kind: BlockKind) => ({ "--tint": TINTS[DEFINITIONS[kind].badge] }) as CSSProperties;

export const BlockNode = memo(function BlockNode({ id, data: { kind, params, flip }, selected, dragging }: NodeProps<BlockNodeType>) {
  const { names, linking } = useEditor();
  const d = DEFINITIONS[kind];
  const invalid = kind !== "sum" && formulaOf(kind, params) === null;
  return (
    <>
      <BlockTools id={id} visible={Boolean(selected) && !dragging && linking === null} canFlip={kind !== "sum"} />
      <div
        style={tint(kind)}
        aria-label={names.get(id)}
        className={clsx("block-face relative flex h-full w-full border-2", kind === "sum" ? "rounded-full" : "flex-col rounded-2xl px-3 py-2",
          selected && "block-selected", invalid && "!border-bad", linking === id && "block-selected", linking !== null && linking !== id && d.inputs > 0 && "block-target")}
      >
        {kind === "sum" ? <Signs id={id} signs={String(params.signs)} /> : (
          <>
            {d.inputs === 1 && <Input id={id} input={0} position={flip ? Position.Right : Position.Left} />}
            <p className="flex items-center gap-1.5 text-[13px] leading-5 font-semibold text-(--tint)">
              <Icon name={kind} className="h-3.5 w-3.5" />
              <span className="truncate">{names.get(id)}</span>
            </p>
            <div className="grid min-h-0 flex-1 place-items-center overflow-hidden font-mono text-[15px] leading-snug text-ink">
              {kind === "scope" ? <Sparkline id={id} /> : <Body kind={kind} params={params} />}
            </div>
          </>
        )}
        {d.output && <Output id={id} position={flip ? Position.Left : Position.Right} />}
      </div>
    </>
  );
});

function Body({ kind, params }: { kind: BlockKind; params: Params }) {
  const f = formulaOf(kind, params);
  if (f === null) return <span className="text-sm text-bad">à corriger</span>;
  return typeof f === "string" ? <span>{f}</span> : <Fraction num={f.num} den={f.den} />;
}

/** Barre d'actions au-dessus du bloc choisi. */
function BlockTools({ id, visible, canFlip }: { id: string; visible: boolean; canFlip: boolean }) {
  const { actions } = useEditor();
  const tool = (name: IconName, label: string, onClick: () => void, className?: string) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={clsx(TOOL, className)}><Icon name={name} className="h-[18px] w-[18px]" /></button>
  );
  if (!visible) return null;
  return (
    <NodeToolbar position={Position.Top} offset={12} className={clsx(TOOLBAR, "shadow-lg")}>
      {tool("copy", "Dupliquer (Ctrl+D)", () => actions.duplicate(id))}
      {canFlip && tool("flip", "Retourner", () => actions.flip(id))}
      {tool("trash", "Supprimer (Suppr)", () => actions.remove(id), "hover:!text-bad")}
    </NodeToolbar>
  );
}

function Input({ id, input, position }: { id: string; input: number; position: Position }) {
  const { wired } = useEditor();
  return <Handle type="target" id={handleId(input)} position={position} className={clsx("port", !wired.has(`${id}:${input}`) && "port-free")} />;
}

function Output({ id, position }: { id: string; position: Position }) {
  const { linking, setLinking } = useEditor();
  return (
    <Handle type="source" position={position} className={clsx("port port-out", linking === id && "port-active")}
      title="Tirez ou cliquez pour relier"
      onClick={(e) => {
        e.stopPropagation();
        setLinking(linking === id ? null : id);
      }} />
  );
}

/** Entrées à gauche, en bas puis en haut : le retour d'une boucle arrive par le dessous. */
const SIDES = [
  { position: Position.Left, name: "gauche", place: "left-1.5 top-1/2 -translate-y-1/2" },
  { position: Position.Bottom, name: "bas", place: "bottom-1.5 left-1/2 -translate-x-1/2" },
  { position: Position.Top, name: "haut", place: "top-1.5 left-1/2 -translate-x-1/2" },
];

/** Un clic sur un signe le change. */
function Signs({ id, signs }: { id: string; signs: string }) {
  const { actions, wired } = useEditor();
  return [...signs].map((s, i) => {
    const { position, name, place } = SIDES[i];
    return (
      <span key={i}>
        <Input id={id} input={i} position={position} />
        <button type="button" title="Changer le signe" aria-label={`Entrée du ${name} : ${s === "-" ? "soustraite" : "ajoutée"}. Changer le signe`}
          onClick={(e) => {
            e.stopPropagation();
            actions.toggleSign(id, i);
          }}
          className={clsx("nodrag absolute grid h-6 w-6 cursor-pointer place-items-center rounded-full font-mono text-xl leading-none font-bold hover:bg-accent-soft hover:text-accent", place,
            s === "-" ? "text-bad" : "text-ink", !wired.has(`${id}:${i}`) && "opacity-45")}>
          {s === "-" ? "−" : "+"}
        </button>
      </span>
    );
  });
}

const SPARK = { width: 108, height: 34, points: 72 };

/** La réponse en miniature, tracée dans le bloc de sortie. */
function Sparkline({ id }: { id: string }) {
  const signal = useEditor().signals.get(id);
  if (!signal || signal.y.length < 2) return <span className="text-sm text-ink-2">à relier</span>;
  const { t, y, color } = signal;
  const { width, height, points } = SPARK;
  const every = Math.max(1, Math.floor(y.length / points));
  const kept = y.map((v, i) => ({ v, t: t[i] })).filter((p, i) => (i % every === 0 || i === y.length - 1) && Number.isFinite(p.v));
  const low = Math.min(0, ...kept.map((p) => p.v));
  const high = Math.max(...kept.map((p) => p.v), low + 1e-9);
  const end = kept[kept.length - 1].t || 1;
  const path = kept.map((p, i) => `${i ? "L" : "M"}${((p.t / end) * width).toFixed(1)} ${(height - 2 - ((p.v - low) / (high - low)) * (height - 4)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden>
      <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
