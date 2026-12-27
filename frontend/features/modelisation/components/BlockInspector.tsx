"use client";

import { clsx } from "clsx";
import { NumberInput } from "@/shared/components/NumberInput";
import { PolyInput } from "@/shared/components/PolyInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON, CARD } from "@/shared/components/ui";
import type { BlockNodeType } from "../hooks/useModelingWorkspace";
import { DEFINITIONS, Params } from "../model/blockDefinitions";

export function BlockInspector({ node, selectionSize, onUpdate, onRemove }: {
  node: BlockNodeType | null;
  selectionSize: number;
  onUpdate: (id: string, patch: Params) => void;
  onRemove: () => void;
}) {
  const remove = selectionSize > 0 && <button type="button" onClick={onRemove} className={clsx(BUTTON, "hover:border-bad hover:text-bad")}>Supprimer</button>;
  if (!node) {
    return (
      <section className={CARD}>
        <SectionTitle title="Configuration" rightSlot={remove} />
        {selectionSize > 0 ? (
          <p className="text-sm leading-relaxed text-ink-2">{selectionSize > 1 ? `${selectionSize} éléments sélectionnés.` : "Une liaison sélectionnée."}</p>
        ) : (
          <ul className="grid gap-2 text-sm leading-relaxed text-ink-2">
            <li>Cliquez sur un bloc pour régler ses paramètres.</li>
            <li>Tirez un trait d&apos;un connecteur de droite vers une entrée pour relier deux blocs.</li>
            <li>Pour fermer une boucle, ramenez la sortie sur l&apos;entrée « − » d&apos;un sommateur.</li>
          </ul>
        )}
      </section>
    );
  }

  const { kind, params } = node.data;
  const { fields, description } = DEFINITIONS[kind];
  const signs = String(params.signs ?? "");
  return (
    <section className={CARD}>
      <SectionTitle title="Configuration" rightSlot={remove} />
      <h3 className="text-sm font-semibold tracking-tight">{node.data.name}</h3>
      <p className="mt-1 mb-4 text-xs leading-relaxed text-ink-2">{description}</p>
      {/* La clé vide les saisies en cours quand on change de bloc. */}
      <div key={node.id} className="grid gap-3">
        {fields.filter((f) => f.key !== "Tf" || params.Kd !== 0).map((f) => f.text ? (
          <PolyInput key={f.key} label={f.label} value={String(params[f.key])} onChange={(v) => onUpdate(node.id, { [f.key]: v })} />
        ) : (
          <NumberInput key={f.key} label={f.label} unit={f.unit} above={f.above} atLeast={f.atLeast}
            value={Number(params[f.key])} onChange={(v) => onUpdate(node.id, { [f.key]: v })} />
        ))}
        {kind === "sum" && (
          <>
            {[...signs].map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-sm">
                Entrée {["de gauche", "du bas", "du haut"][i]}
                <button type="button" className={clsx(BUTTON, "w-24")} onClick={() => onUpdate(node.id, { signs: [...signs].map((q, j) => (j === i ? (q === "-" ? "+" : "-") : q)).join("") })}>
                  {s === "-" ? "− soustrait" : "+ ajoute"}
                </button>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-ink-2">Une entrée non reliée est ignorée.</p>
          </>
        )}
        {kind === "scope" && <p className="text-sm text-ink-2">Rien à régler : la courbe porte le nom du bloc relié.</p>}
      </div>
    </section>
  );
}
