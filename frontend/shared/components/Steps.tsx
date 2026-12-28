import { Formula, RichText } from "./Formula";

/** Une étape de raisonnement : une phrase, puis les lignes de calcul. */
export interface Step {
  text: string;
  math?: string[];
}

export function Steps({ steps, compact }: { steps: Step[]; compact?: boolean }) {
  return (
    <ol className={compact ? "grid gap-2.5" : "grid gap-4"}>
      {steps.map((s, i) => (
        <li key={i} className="min-w-0">
          <p className={compact ? "text-xs leading-relaxed text-ink-2" : "text-sm leading-relaxed whitespace-pre-line"}><RichText>{s.text}</RichText></p>
          {s.math?.map((m, k) => (
            <p key={k} className={`overflow-x-auto py-1 ${compact ? "text-[15px]" : "text-[17px]"}`}><Formula>{m}</Formula></p>
          ))}
        </li>
      ))}
    </ol>
  );
}
