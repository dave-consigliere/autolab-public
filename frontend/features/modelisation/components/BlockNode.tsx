"use client";

import { Handle, NodeProps, NodeToolbar, Position, useUpdateNodeInternals } from "@xyflow/react";
import { clsx } from "clsx";
import { CSSProperties, memo, useEffect } from "react";
import { Fraction } from "@/shared/components/Fraction";
import { Icon, IconName } from "@/shared/components/Icon";
import { MathText } from "@/shared/components/MathText";
import { TOOL, TOOLBAR } from "@/shared/components/ui";
import { formatNumber } from "@/shared/lib/engine";
import { BlockDefinition, BlockKind, DEFINITIONS, inputsOf, isPort, outputsOf, Params } from "../model/blockDefinitions";
import { BlockNodeType, handleId, outletId, SUM_SIDES } from "../model/edit";
import { formulaOf, portOffset } from "../model/layout";
import { useEditor } from "./EditorContext";

const TINTS: Record<BlockDefinition["badge"], string> = {
  Source: "var(--tint-source)", Opérateur: "var(--tint-signal)", Commande: "var(--tint-control)", Procédé: "var(--tint-plant)", Mesure: "var(--tint-scope)",
  Maths: "var(--tint-math)", Logique: "var(--tint-logic)", Structure: "var(--tint-group)",
};
/** Couleur de la famille du bloc, lue par les classes `block-*` de globals.css. */
export const tint = (kind: BlockKind) => ({ "--tint": TINTS[DEFINITIONS[kind].badge] }) as CSSProperties;

export function BlockChip({ kind, className = "h-6 w-6 rounded-[7px]" }: { kind: BlockKind; className?: string }) {
  return <span style={tint(kind)} className={clsx("block-chip grid shrink-0 place-items-center", className)}><Icon name={kind} className="h-[62%] w-[62%]" /></span>;
}

/** Côtés d'un bloc, en quarts de tour depuis la droite. */
const SIDES = [Position.Right, Position.Bottom, Position.Left, Position.Top];

export const BlockNode = memo(function BlockNode({ id, data: { kind, params, turn }, selected, dragging, width, height }: NodeProps<BlockNodeType>) {
  const { names, ports, linking, several } = useEditor();
  const [ins, outs] = [inputsOf(kind, params), outputsOf(kind, params)];
  const inner = ports.get(id);
  const marks = kind === "subsystem" ? inner?.ins : DEFINITIONS[kind].marks;
  // Sur le côté d'un bloc horizontal, les repères sont écrits dans la face, qui leur garde une marge.
  const flat = turn % 2 === 0;
  const margin = { "--in": flat && marks && kind !== "subsystem" ? "1.75rem" : "0.75rem" } as CSSProperties;
  const invalid = kind !== "sum" && formulaOf(kind, params) === null;

  // React Flow garde la position des connecteurs en mémoire : il faut la relire quand le bloc tourne ou s'élargit.
  const refresh = useUpdateNodeInternals();
  useEffect(() => refresh(id), [refresh, id, turn, width, height, ins, outs]);

  return (
    <>
      <BlockTools id={id} kind={kind} visible={Boolean(selected) && !dragging && !several && linking === null} />
      <div
        style={{ ...tint(kind), ...margin }}
        aria-label={names.get(id)}
        className={clsx("block-face relative flex h-full w-full", kind === "sum" ? "rounded-full" : kind === "subsystem" ? "block-group flex-col items-center justify-center gap-1.5 rounded-[18px]"
          : isPort(kind) ? "items-center justify-center gap-2 rounded-full px-3" : clsx("flex-col rounded-[18px] pt-2.5 pb-2", turn === 2 ? "pr-[var(--in)] pl-3" : "pr-3 pl-[var(--in)]"),
          (selected || linking?.id === id) && "block-selected", dragging && "block-lifted", invalid && "block-invalid",
          linking !== null && linking.id !== id && ins > 0 && "block-target")}
      >
        {kind !== "sum" && Array.from({ length: ins }, (_, i) => (
          <Input key={i} id={id} input={i} position={SIDES[(2 + turn) % 4]} offset={portOffset(i, ins)} mark={marks?.[i]} />
        ))}
        {kind === "subsystem" || isPort(kind) ? (
          <>
            <BlockChip kind={kind} className={kind === "subsystem" ? "h-7 w-7 rounded-[9px]" : "h-5 w-5 rounded-md"} />
            <span className={clsx("truncate leading-tight text-ink", kind === "subsystem" ? "max-w-[7rem] text-sm font-semibold" : "text-xs font-medium")}>{names.get(id)}</span>
          </>
        ) : kind === "sum" ? <Signs id={id} signs={String(params.signs)} turn={turn} /> : (
          <>
            <p className="flex items-center gap-1.5 text-xs leading-none font-medium text-ink-2">
              <BlockChip kind={kind} className="h-5 w-5 rounded-md" />
              <span className="truncate py-0.5">{names.get(id)}</span>
            </p>
            <div className="grid min-h-0 flex-1 place-items-center overflow-hidden text-[17px] leading-[1.2] text-ink">
              {kind === "scope" ? <Sparkline id={id} /> : <Body kind={kind} params={params} />}
            </div>
          </>
        )}
        {Array.from({ length: outs }, (_, i) => (
          <Output key={i} id={id} output={i} position={SIDES[turn]} offset={portOffset(i, outs)} mark={kind === "subsystem" ? inner?.outs[i] : undefined} />
        ))}
      </div>
    </>
  );
});

function Body({ kind, params }: { kind: BlockKind; params: Params }) {
  const f = formulaOf(kind, params);
  if (f === null) return <span className="text-sm text-bad">à corriger</span>;
  if (kind === "delay") return <span className="font-math"><i>e</i><sup className="text-[0.72em]">−{formatNumber(Number(params.L))}<i>s</i></sup></span>;
  // Du texte et des unités, pas des variables.
  if (kind === "disturbance") return <span className="font-math">{f as string}</span>;
  return typeof f === "string" ? <MathText>{f}</MathText> : <span className="text-[15px] leading-[1.15]"><Fraction num={f.num} den={f.den} /></span>;
}

/** Barre d'actions du bloc choisi. Toujours au-dessus, pour que des clics répétés sur « Tourner » restent sous le curseur. */
function BlockTools({ id, kind, visible }: { id: string; kind: BlockKind; visible: boolean }) {
  const { actions } = useEditor();
  const tool = (name: IconName, label: string, onClick: () => void, className?: string) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={clsx(TOOL, className)}><Icon name={name} className="h-[18px] w-[18px]" /></button>
  );
  if (!visible) return null;
  return (
    <NodeToolbar position={Position.Top} offset={20} className={clsx(TOOLBAR, "pop shadow-float")}>
      {kind === "subsystem" && tool("open", "Ouvrir (double-clic)", () => actions.enter(id))}
      {kind === "subsystem" && tool("ungroup", "Dégrouper (Ctrl+Maj+G)", () => actions.ungroup(id))}
      {tool("rotate", "Tourner (R)", () => actions.rotateSelected(1))}
      {tool("copy", "Dupliquer (Ctrl+D)", () => actions.duplicate(id))}
      {tool("trash", "Supprimer (Suppr)", () => actions.remove(id), "hover:!bg-bad/10 hover:!text-bad")}
    </NodeToolbar>
  );
}

/** Place d'un connecteur le long de son côté, à `offset` du milieu. */
const along = (position: Position, offset: number): CSSProperties =>
  ({ [position === Position.Left || position === Position.Right ? "top" : "left"]: `calc(50% + ${offset}px)` });

/** Nom d'un connecteur, écrit dans le bloc sur ses côtés, et dehors en haut ou en bas où la face est trop étroite. */
const MARKS: Record<Position, string> = {
  [Position.Left]: "left-3 -translate-y-1/2", [Position.Right]: "right-3 -translate-y-1/2 text-right",
  [Position.Top]: "bottom-full mb-2.5 ml-2.5", [Position.Bottom]: "top-full mt-2.5 ml-2.5",
};

function Mark({ position, offset, children }: { position: Position; offset: number; children?: string }) {
  if (!children) return null;
  return <span className={clsx("pointer-events-none absolute max-w-[4rem] truncate text-[11px] leading-none font-medium text-ink-2", MARKS[position])} style={along(position, offset)}>{children}</span>;
}

interface PortProps { id: string; position: Position; offset?: number; mark?: string }

function Input({ id, input, position, offset = 0, mark }: PortProps & { input: number }) {
  const { wired } = useEditor();
  return (
    <>
      <Handle type="target" id={handleId(input)} position={position} style={along(position, offset)} className={clsx("port", !wired.has(`${id}:${input}`) && "port-free")} />
      <Mark position={position} offset={offset}>{mark}</Mark>
    </>
  );
}

function Output({ id, output, position, offset = 0, mark }: PortProps & { output: number }) {
  const { linking, setLinking } = useEditor();
  const active = linking?.id === id && linking.output === output;
  return (
    <>
      <Handle type="source" id={outletId(output)} position={position} style={along(position, offset)} className={clsx("port port-out", active && "port-active")}
        title="Tirez ou cliquez pour relier"
        onClick={(e) => {
          e.stopPropagation();
          setLinking(active ? null : { id, output });
        }} />
      <Mark position={position} offset={offset}>{mark}</Mark>
    </>
  );
}

const PLACES: Record<Position, [name: string, className: string]> = {
  [Position.Left]: ["gauche", "left-1.5 top-1/2 -translate-y-1/2"],
  [Position.Bottom]: ["bas", "bottom-1.5 left-1/2 -translate-x-1/2"],
  [Position.Top]: ["haut", "top-1.5 left-1/2 -translate-x-1/2"],
  [Position.Right]: ["droite", "right-1.5 top-1/2 -translate-y-1/2"],
};
/** Côté d'une entrée du sommateur, une fois le bloc tourné. */
export const sumSide = (input: number, turn: number) => SIDES[(SUM_SIDES[input] + turn) % 4];
export const sumSideName = (input: number, turn: number) => PLACES[sumSide(input, turn)][0];

/** Un clic sur un signe le change. */
function Signs({ id, signs, turn }: { id: string; signs: string; turn: number }) {
  const { actions, wired } = useEditor();
  return [...signs].map((s, i) => {
    const position = sumSide(i, turn);
    const [name, place] = PLACES[position];
    return (
      <span key={i}>
        <Input id={id} input={i} position={position} />
        <button type="button" title="Changer le signe" aria-label={`Entrée côté ${name} : ${s === "-" ? "soustraite" : "ajoutée"}. Changer le signe`}
          onClick={(e) => {
            e.stopPropagation();
            actions.toggleSign(id, i);
          }}
          className={clsx("nodrag absolute grid h-6 w-6 cursor-pointer place-items-center rounded-full font-math text-2xl leading-none font-medium hover:bg-accent-soft hover:text-accent", place,
            s === "-" ? "text-bad" : "text-ink", !wired.has(`${id}:${i}`) && "opacity-40")}>
          {s === "-" ? "−" : "+"}
        </button>
      </span>
    );
  });
}

const SPARK = { width: 128, height: 36, points: 80 };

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
  const path = kept.map((p, i) => `${i ? "L" : "M"}${((p.t / end) * width).toFixed(1)} ${(height - 3 - ((p.v - low) / (high - low)) * (height - 6)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden>
      <path d={`${path}L${width} ${height}L0 ${height}Z`} fill={color} opacity={0.12} />
      <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
