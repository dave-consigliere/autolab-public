import { Formula, RichText } from "@/shared/components/Formula";
import type { Problem } from "../model/exercises";
import { ResponseChart, useAnalysis } from "./ResponseChart";

/** Texte, formules et courbe d'un énoncé. `paper` : sans les gestes propres à l'écran. */
export function Statement({ p, paper }: { p: Problem; paper?: boolean }) {
  return (
    <>
      <p className="leading-relaxed break-words whitespace-pre-line"><RichText>{paper ? p.text.replace(/ Promenez le curseur[^.]*\./, "") : p.text}</RichText></p>
      {p.math?.map((m) => <p key={m} className="overflow-x-auto py-4 text-center text-xl"><Formula>{m}</Formula></p>)}
      {p.curve && <StatementCurve p={p} />}
    </>
  );
}

function StatementCurve({ p }: { p: Problem }) {
  const a = useAnalysis(p.lab.form);
  return a && <ResponseChart a={a} className="mt-4 h-64" />;
}
