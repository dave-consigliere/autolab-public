"use client";

import { clsx } from "clsx";
import { KeyboardEvent, useRef, useState } from "react";
import { readNumber } from "@/shared/lib/number";
import { parseMatrix } from "../model/system";

interface Props {
  /** Nom de la matrice, lu avec la position de chaque case. */
  label: string;
  value: number[][];
  onChange: (value: number[][]) => void;
  /** Une matrice entière collée dans une case. */
  onPaste?: (value: number[][]) => void;
  /** Aide au survol d'une case. */
  hint?: (row: number, column: number) => string | undefined;
}

/** Matrice saisie case par case, entre crochets. Les flèches et Entrée passent d'une case à l'autre. */
export function MatrixInput({ label, value, onChange, onPaste, hint }: Props) {
  const box = useRef<HTMLSpanElement>(null);
  const [draft, setDraft] = useState<{ at: string; text: string } | null>(null);
  const move = (e: KeyboardEvent<HTMLInputElement>, i: number, j: number) => {
    const { selectionStart: from, selectionEnd: to, value: text } = e.currentTarget;
    const step = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [e.shiftKey ? -1 : 1, 0],
      ...(from === 0 && (to === 0 || to === text.length) && { ArrowLeft: [0, -1] }), ...(to === text.length && (from === to || from === 0) && { ArrowRight: [0, 1] }),
    }[e.key];
    const next = step && box.current?.querySelector<HTMLInputElement>(`[data-cell="${i + step[0]},${j + step[1]}"]`);
    if (!next) return;
    e.preventDefault();
    next.focus();
    next.select();
  };
  return (
    <span ref={box} role="group" aria-label={`Matrice ${label}`} className="matrix inline-grid gap-1 !px-2.5 !py-1.5" style={{ gridTemplateColumns: `repeat(${value[0].length}, auto)` }}>
      {value.map((row, i) => row.map((v, j) => {
        const at = `${i},${j}`;
        const text = draft?.at === at ? draft.text : String(v).replace(".", ",");
        const invalid = draft?.at === at && readNumber(draft.text) === null;
        return (
          <input key={at} data-cell={at} type="text" inputMode="text" autoComplete="off" spellCheck={false} value={text} aria-invalid={invalid} title={hint?.(i, j)}
            aria-label={`${label}, ${value.length > 1 ? `ligne ${i + 1}` : ""}${value.length > 1 && row.length > 1 ? ", " : ""}${row.length > 1 ? `colonne ${j + 1}` : ""}`.replace(/, $/, "")}
            onFocus={(e) => e.currentTarget.select()} onBlur={() => setDraft(null)} onKeyDown={(e) => move(e, i, j)}
            onChange={(e) => {
              setDraft({ at, text: e.target.value });
              const n = readNumber(e.target.value);
              if (n !== null) onChange(value.map((r, y) => r.map((old, x) => (y === i && x === j ? n : old))));
            }}
            onPaste={(e) => {
              const m = parseMatrix(e.clipboardData.getData("text"));
              if (!onPaste || !m || (m.length === 1 && m[0].length === 1)) return;
              e.preventDefault();
              setDraft(null);
              onPaste(m);
            }}
            style={{ width: `${Math.min(12, Math.max(3, text.length + 1.4))}ch` }}
            className={clsx("h-8 min-w-full rounded-md border text-center font-mono text-[13px] tabular-nums outline-none focus:ring-2 focus:ring-accent", invalid ? "border-bad" : "border-transparent hover:border-line",
              v === 0 && !invalid ? "bg-transparent text-ink-2" : "bg-field")} />
        );
      }))}
    </span>
  );
}
