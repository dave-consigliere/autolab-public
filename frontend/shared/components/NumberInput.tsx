"use client";

import { clsx } from "clsx";
import { useId, useState } from "react";
import { readNumber, writeNumber } from "@/shared/lib/number";

export interface NumberInputProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  /** Borne basse exclue. */
  above?: number;
  atLeast?: number;
  atMost?: number;
}

/** Saisie libre d'un nombre. La virgule et le point décimal sont acceptés. */
export function NumberInput({ label, value, onChange, unit, above, atLeast, atMost }: NumberInputProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const parse = (text: string): number | null => {
    const v = readNumber(text);
    if (v === null) return null;
    if (above !== undefined && v <= above) return null;
    if (atLeast !== undefined && v < atLeast) return null;
    if (atMost !== undefined && v > atMost) return null;
    return v;
  };
  const invalid = draft !== null && parse(draft) === null;
  const limits = [
    above !== undefined && `supérieur à ${above}`, atLeast !== undefined && `supérieur ou égal à ${atLeast}`,
    atMost !== undefined && `inférieur ou égal à ${atMost}`,
  ].filter(Boolean).join(" et ");

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm">{label}</label>
        {/* L'unité est dans le cadre : tous les champs d'un panneau s'alignent à droite. */}
        <span onClick={(e) => e.currentTarget.querySelector("input")?.focus()} className={clsx("flex h-8 w-[6.25rem] shrink-0 cursor-text items-center rounded-lg border bg-field pr-2 focus-within:ring-2 focus-within:ring-accent pointer-coarse:h-10 pointer-coarse:w-[7.5rem]", invalid ? "border-bad" : "border-line")}>
          <input
            id={id} type="text" inputMode="decimal" value={draft ?? writeNumber(value)} aria-invalid={invalid}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = parse(e.target.value);
              if (v !== null) onChange(v);
            }}
            onBlur={() => setDraft(null)}
            className="h-full w-full min-w-0 bg-transparent pl-2 text-right text-sm tabular-nums outline-none"
          />
          {unit && <span className="pl-1 text-xs whitespace-nowrap text-ink-2">{unit}</span>}
        </span>
      </div>
      {invalid && <p className="mt-1 text-xs text-bad" role="alert">Entrez un nombre{limits && ` ${limits}`}.</p>}
    </div>
  );
}
