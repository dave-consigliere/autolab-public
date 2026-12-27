"use client";

import { clsx } from "clsx";
import { useId, useState } from "react";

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
    const v = Number(text.trim().replace(",", ".").replace("−", "-"));
    if (text.trim() === "" || !Number.isFinite(v)) return null;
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
        <span className="flex items-center gap-1">
          <input
            id={id} type="text" inputMode="decimal" value={draft ?? String(value).replace(".", ",")} aria-invalid={invalid}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = parse(e.target.value);
              if (v !== null) onChange(v);
            }}
            onBlur={() => setDraft(null)}
            className={clsx("w-[4.5rem] rounded-md border bg-surface px-2 py-1 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-accent", invalid ? "border-bad" : "border-line")}
          />
          <span className="w-9 text-xs text-ink-2">{unit}</span>
        </span>
      </div>
      {invalid && <p className="mt-1 text-xs text-bad" role="alert">Entrez un nombre{limits && ` ${limits}`}.</p>}
    </div>
  );
}
