"use client";

import { createPortal } from "react-dom";
import { Statement } from "@/features/apprendre/components/Statement";
import { Blank } from "@/shared/components/Blank";
import { Steps } from "@/shared/components/Steps";
import { usePrint } from "@/shared/hooks/usePrint";
import { exerciseOf, Homework, problems, total } from "../model/homework";
import { points } from "./MarkedAnswers";

/** Le sujet, ou son corrigé, sur papier. */
export function PrintHomework({ homework, solved, onDone }: { homework: Homework; solved: boolean; onDone: () => void }) {
  usePrint(onDone);
  return createPortal(
    <article className="paper" aria-hidden>
      <header className="mb-5 border-b border-line pb-3">
        <h1 className="text-xl font-semibold tracking-tight">{homework.title || "Devoir d'automatique"}{solved && " : corrigé"}</h1>
        {!solved && <p className="mt-4 flex gap-6 text-sm"><Blank label="Nom" /><Blank label="Groupe" /></p>}
        <p className="mt-3 text-sm text-ink-2">Total : {points(total(homework))} points</p>
      </header>
      {problems(homework, "").map((p, i) => (
        <section key={homework.items[i].id} className="mb-7">
          <h2 className="mb-2 flex justify-between text-base font-semibold"><span>{i + 1}. {exerciseOf(homework.items[i].id).title}</span><span className="text-sm font-normal">{points(homework.items[i].points)} pts</span></h2>
          <Statement p={p} paper />
          {solved ? <div className="mt-3"><Steps steps={p.solution} /></div> : (
            <ul className="mt-4 grid gap-4 text-sm">
              {p.fields.map((f) => (
                <li key={f.label}>
                  {"choices" in f ? (
                    <><p>{f.label}</p><p className="mt-2 flex gap-8">{f.choices.map((c) => <span key={c} className="flex items-center gap-2"><span className="h-3.5 w-3.5 border border-ink" />{c}</span>)}</p></>
                  ) : <p className="flex gap-2"><Blank label={f.label} />{f.unit}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>, document.body);
}
