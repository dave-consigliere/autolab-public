"use client";

import { clsx } from "clsx";
import { formatPoly, parsePoly } from "@/shared/lib/engine";

/** Polynôme en s : expression ou liste de coefficients, avec relecture immédiate. */
export function PolyInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const r = parsePoly(value);
  return (
    <label className="block text-sm">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCapitalize="off" aria-invalid={!r.ok}
        className={clsx("mt-1 w-full rounded-md border bg-surface px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-accent", r.ok ? "border-line" : "border-bad")} />
      <span className={clsx("mt-1 block text-xs", r.ok ? "text-ink-2" : "text-bad")}>{r.ok ? `Lu : ${formatPoly(r.poly)}` : r.error}</span>
    </label>
  );
}
