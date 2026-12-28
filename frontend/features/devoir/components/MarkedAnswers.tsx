import { clsx } from "clsx";
import type { AnswerField } from "@/features/apprendre/model/exercises";
import { Icon } from "@/shared/components/Icon";
import { formatNumber } from "@/shared/lib/engine";
import type { Mark } from "../model/homework";

export const points = (v: number) => formatNumber(Math.round(v * 100) / 100, 5);
export const say = (field: AnswerField, value: number) => ("choices" in field ? field.choices[value] ?? "?" : `${formatNumber(value, 3)}${field.unit ? `\u202f${field.unit}` : ""}`);

/** Réponses d'un exercice, justes ou non, avec la réponse attendue. */
export function MarkedAnswers({ marks }: { marks: Mark[] }) {
  return (
    <ul className="grid gap-3">
      {marks.map(({ field, given, feedback }) => {
        const wrote = "choices" in field ? say(field, Number(given)) : `${given}${field.unit ? `\u202f${field.unit}` : ""}`;
        return (
          <li key={field.label} className="flex gap-2.5 text-sm leading-relaxed">
            <Icon name={feedback?.ok ? "check" : "close"} className={clsx("mt-0.5 h-4 w-4", feedback?.ok ? "text-good" : "text-bad")} />
            <span className="min-w-0">
              <span className="block text-ink-2">{field.label}</span>
              <span className="block font-medium tabular-nums">{feedback ? wrote : "Sans réponse"}{!feedback?.ok && <span className="font-normal text-ink-2">, attendu : {say(field, field.answer)}</span>}</span>
              {feedback && !feedback.ok && feedback.trap !== undefined && <span className="block text-bad">{feedback.message}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
