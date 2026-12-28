"use client";

import { clsx } from "clsx";
import { useId } from "react";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";
import type { AnswerField, Feedback } from "../model/exercises";

/** Une réponse à donner, avec sa correction dessous. */
export function AnswerInput({ field, value, feedback, onChange }: { field: AnswerField; value: string; feedback: Feedback | null; onChange: (v: string) => void }) {
  const id = useId();
  const mark = feedback && (
    <p id={`${id}-note`} className={clsx("text-sm", feedback.ok ? "font-medium text-good" : "text-bad")}>{feedback.ok ? <><Icon name="check" className="mr-1 inline h-4 w-4 align-[-0.2em]" />Juste</> : feedback.message}</p>
  );
  if ("choices" in field) {
    return (
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{field.label}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {field.choices.map((c, i) => (
            <button key={c} type="button" aria-pressed={value === String(i)} onClick={() => onChange(String(i))}
              className={clsx("rounded-xl border px-3 py-2.5 text-sm", FOCUS, value === String(i) ? "border-accent bg-accent-soft font-medium text-accent" : "border-line bg-field hover:border-accent")}>{c}</button>
          ))}
        </div>
        <div aria-live="polite" className="mt-1.5">{mark}</div>
      </fieldset>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{field.label}</label>
      <span className="flex items-center gap-2">
        <input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} placeholder="Votre réponse" onChange={(e) => onChange(e.target.value)}
          aria-invalid={feedback ? !feedback.ok : undefined} aria-describedby={`${id}-note`}
          className={clsx("h-10 w-full max-w-52 rounded-xl border bg-field px-3 text-base tabular-nums outline-none placeholder:text-sm placeholder:text-ink-2 focus:ring-2 focus:ring-accent",
            feedback ? (feedback.ok ? "border-good" : "border-bad") : "border-line")} />
        <span className="text-sm text-ink-2">{field.unit}</span>
      </span>
      <div aria-live="polite" className="mt-1.5">{mark}</div>
    </div>
  );
}
