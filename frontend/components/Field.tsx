"use client";

import { useId, useState } from "react";

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Borne basse refusée même à la saisie (le curseur, lui, reste entre min et max). */
  above?: number;
  atLeast?: number;
  slider?: boolean;
}

/** Curseur et saisie libre. La virgule et le point décimal sont acceptés. */
export default function Field({ label, value, onChange, min, max, step, unit, above, atLeast, slider = true }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const parse = (text: string): number | null => {
    const v = Number(text.trim().replace(",", ".").replace("−", "-"));
    if (text.trim() === "" || !Number.isFinite(v)) return null;
    if (above !== undefined && v <= above) return null;
    if (atLeast !== undefined && v < atLeast) return null;
    return v;
  };
  const invalid = draft !== null && parse(draft) === null;
  const hint = above !== undefined ? `Entrez un nombre supérieur à ${above}.` : atLeast !== undefined ? `Entrez un nombre supérieur ou égal à ${atLeast}.` : "Entrez un nombre.";

  return (
    <div className="mb-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm text-ink">{label}</label>
        <span className="flex items-center gap-1">
          <input
            id={id} type="text" inputMode="decimal" value={draft ?? String(value).replace(".", ",")}
            aria-invalid={invalid}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = parse(e.target.value);
              if (v !== null) onChange(v);
            }}
            onBlur={() => setDraft(null)}
            className={`w-[4.5rem] rounded-md border bg-surface px-2 py-1 text-right text-sm tabular-nums text-ink outline-none focus:ring-2 focus:ring-accent ${invalid ? "border-bad" : "border-line"}`}
          />
          <span className="w-9 text-xs text-ink-2">{unit}</span>
        </span>
      </div>
      {invalid && <p className="mt-1 text-xs text-bad" role="alert">{hint}</p>}
      {slider && (
        <input
          type="range" aria-label={label} min={Math.min(min, value)} max={Math.max(max, value)} step={step} value={value}
          onChange={(e) => {
            setDraft(null);
            onChange(Number(e.target.value));
          }}
          className="mt-1.5 h-5 w-full cursor-pointer accent-accent"
        />
      )}
    </div>
  );
}
