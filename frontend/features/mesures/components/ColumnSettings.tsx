"use client";

import { useId } from "react";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD } from "@/shared/components/ui";
import { Settings, Table, Unit, UNITS } from "../model/table";

function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-0 rounded-lg border border-line bg-field px-2 text-sm outline-none focus:ring-2 focus:ring-accent">
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </div>
  );
}

const NONE = "aucune";

/** Rôle de chaque colonne du fichier, et partie de l'essai à étudier. */
export function ColumnSettings({ table, settings: s, end, patch }: { table: Table; settings: Settings; end: number; patch: (p: Partial<Settings>) => void }) {
  const columns = table.header.map((h, i): [string, string] => [String(i), h]);
  const read = (v: string) => (v === NONE ? null : Number(v));
  return (
    <section aria-label="Colonnes du fichier" className={CARD}>
      <SectionTitle title="Colonnes" />
      <div className="grid gap-3">
        <Select label="Temps" value={String(s.time ?? NONE)} options={[...columns, [NONE, "Période fixe"]]} onChange={(v) => patch({ time: read(v), from: 0, to: null })} />
        {s.time === null
          ? <NumberInput label="Période" unit="s" above={0} value={s.period} onChange={(period) => patch({ period, from: 0, to: null })} />
          : <Select label="Unité de temps" value={s.unit} options={UNITS.map(([id, name]) => [id, name])} onChange={(v) => patch({ unit: v as Unit, from: 0, to: null })} />}
        <Select label="Mesure (sortie)" value={String(s.output)} options={columns} onChange={(v) => patch({ output: Number(v) })} />
        <Select label="Commande (entrée)" value={String(s.input ?? NONE)} options={[...columns, [NONE, "Pas dans le fichier"]]} onChange={(v) => patch({ input: read(v) })} />
        {s.input === null && (
          <div className="grid gap-3 border-l-2 border-line pl-3">
            <p className="text-xs leading-relaxed text-ink-2">Indiquez l&apos;échelon que vous avez appliqué.</p>
            <NumberInput label="Amplitude" value={s.amplitude} onChange={(amplitude) => patch({ amplitude })} />
            <NumberInput label="Instant" unit="s" atLeast={0} value={s.stepAt} onChange={(stepAt) => patch({ stepAt })} />
          </div>
        )}
      </div>
      <div className="mt-4 grid gap-3 border-t border-line pt-4">
        <SectionTitle title="Partie étudiée" />
        <NumberInput label="Début" unit="s" atLeast={0} value={s.from} onChange={(from) => patch({ from })} />
        <NumberInput label="Fin" unit="s" above={s.from} value={s.to ?? Number(end.toPrecision(6))} onChange={(to) => patch({ to: to >= end ? null : to })} />
      </div>
      {table.skipped > 0 && <p className="mt-4 text-xs leading-relaxed text-ink-2">{table.skipped === 1 ? "1 ligne illisible a été laissée de côté." : `${table.skipped} lignes illisibles ont été laissées de côté.`}</p>}
    </section>
  );
}
