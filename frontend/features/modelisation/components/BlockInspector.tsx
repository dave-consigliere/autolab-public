"use client";

import { clsx } from "clsx";
import Field from "@/shared/components/Field";
import { PolyInput } from "@/shared/components/PolyInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON } from "@/shared/components/ui";
import type { ModelingActions } from "../hooks/useModelingWorkspace";
import { DEFINITIONS } from "../model/blockDefinitions";
import type { BlockNodeType } from "../model/edit";

/** Réglages du bloc choisi. */
export function BlockInspector({ node, name, actions }: { node: BlockNodeType; name: string; actions: ModelingActions }) {
  const { kind, params } = node.data;
  const { fields, description } = DEFINITIONS[kind];
  return (
    <section aria-label="Réglages du bloc">
      <SectionTitle title={name} rightSlot={
        <button type="button" onClick={() => actions.remove(node.id)} className={clsx(BUTTON, "hover:!border-bad hover:!text-bad")}>Supprimer</button>
      } />
      {/* La clé vide les saisies en cours quand on change de bloc. */}
      <div key={node.id} className="grid gap-3">
        {fields.filter((f) => f.key !== "Tf" || params.Kd !== 0).map((f) => f.text ? (
          <PolyInput key={f.key} label={f.label} value={String(params[f.key])} onChange={(v) => actions.setParams(node.id, { [f.key]: v })} />
        ) : (
          <Field key={f.key} label={f.label} unit={f.unit} above={f.above} atLeast={f.atLeast}
            min={f.range![0]} max={f.range![1]} step={f.range![2]}
            value={Number(params[f.key])} onChange={(v) => actions.setParams(node.id, { [f.key]: v })} />
        ))}
        {kind === "sum" && [...String(params.signs)].map((s, i) => (
          <div key={i} className="flex items-center justify-between gap-2 text-sm">
            Entrée {["de gauche", "du bas", "du haut"][i]}
            <button type="button" className={clsx(BUTTON, "w-28")} onClick={() => actions.toggleSign(node.id, i)}>{s === "-" ? "− soustraite" : "+ ajoutée"}</button>
          </div>
        ))}
      </div>
      <p className={clsx("text-xs leading-relaxed text-ink-2", (fields.length > 0 || kind === "sum") && "mt-3")}>{description}</p>
    </section>
  );
}
