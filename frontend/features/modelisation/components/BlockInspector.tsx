"use client";

import { clsx } from "clsx";
import Field from "@/shared/components/Field";
import { Icon } from "@/shared/components/Icon";
import { PolyInput } from "@/shared/components/PolyInput";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import type { ModelingActions } from "../hooks/useModelingWorkspace";
import { DEFINITIONS } from "../model/blockDefinitions";
import type { BlockNodeType } from "../model/edit";
import type { Turn } from "../model/layout";
import { BlockChip, sumSideName } from "./BlockNode";

/** Dans l'ordre des quarts de tour. */
const DIRECTIONS = ["Vers la droite", "Vers le bas", "Vers la gauche", "Vers le haut"];

/** Réglages du bloc choisi. */
export function BlockInspector({ node, name, actions }: { node: BlockNodeType; name: string; actions: ModelingActions }) {
  const { kind, params, turn, label } = node.data;
  const { fields, description } = DEFINITIONS[kind];
  return (
    <section aria-label="Réglages du bloc">
      <div className="mb-3 flex items-center gap-2">
        <BlockChip kind={kind} className="h-8 w-8 rounded-[10px]" />
        <input key={`${node.id}:nom`} aria-label="Nom du bloc" title="Renommer" value={label ?? ""} placeholder={name} maxLength={40} spellCheck={false}
          onChange={(e) => actions.rename(node.id, e.target.value)}
          className="-ml-1 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold tracking-tight outline-none placeholder:text-ink hover:border-line focus:border-accent focus:bg-surface focus:placeholder:text-ink-2" />
        <button type="button" onClick={() => actions.remove(node.id)} className={clsx(BUTTON, "hover:!border-bad hover:!text-bad")}>Supprimer</button>
      </div>
      {/* La clé vide les saisies en cours quand on change de bloc. */}
      <div key={node.id} className="grid gap-3">
        {fields.filter((f) => f.key !== "Tf" || params.Kd !== 0).map((f) => f.options ? (
          <Choice key={f.key} label={f.label} options={f.options} value={String(params[f.key])} onChange={(v) => actions.setParams(node.id, { [f.key]: v })} />
        ) : f.text ? (
          <PolyInput key={f.key} label={f.label} value={String(params[f.key])} onChange={(v) => actions.setParams(node.id, { [f.key]: v })} />
        ) : (
          <Field key={f.key} label={f.label} unit={f.unit} above={f.above} atLeast={f.atLeast} atMost={f.atMost}
            min={f.range![0]} max={f.range![1]} step={f.range![2]}
            value={Number(params[f.key])} onChange={(v) => actions.setParams(node.id, { [f.key]: v })} />
        ))}
        {kind === "sum" && [...String(params.signs)].map((s, i) => (
          <div key={i} className="flex items-center justify-between gap-2 text-sm">
            Entrée côté {sumSideName(i, turn)}
            <button type="button" className={clsx(BUTTON, "w-28")} onClick={() => actions.toggleSign(node.id, i)}>{s === "-" ? "− soustraite" : "+ ajoutée"}</button>
          </div>
        ))}
        {kind === "subsystem" && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={PRIMARY + " justify-center"} onClick={() => actions.enter(node.id)}>Ouvrir</button>
            <button type="button" className={BUTTON} onClick={() => actions.ungroup(node.id)}>Dégrouper</button>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-sm">
          Sens du signal
          <div role="group" aria-label="Sens du signal" className="segmented">
            {DIRECTIONS.map((title, i) => (
              <button key={title} type="button" aria-label={title} title={title} aria-pressed={turn === i} onClick={() => actions.turn(node.id, i as Turn)}
                className={clsx("grid h-7 w-8 place-items-center", FOCUS)}><Icon name="direction" className={clsx("h-4 w-4", ["", "rotate-90", "rotate-180", "-rotate-90"][i])} /></button>
            ))}
          </div>
        </div>
      </div>
      <p className={"mt-3 text-xs leading-relaxed text-ink-2"}>{description}</p>
    </section>
  );
}

/** Choix dans une courte liste, toujours visible en entier. */
function Choice({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm">{label}</p>
      <div role="group" aria-label={label} className={clsx("segmented !grid", options.length === 2 ? "grid-cols-2" : options.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={clsx("min-h-8 px-1 leading-tight", FOCUS)}>{name}</button>
        ))}
      </div>
    </div>
  );
}
