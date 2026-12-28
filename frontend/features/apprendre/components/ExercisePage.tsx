"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { labLink } from "@/features/simulation-workspace/model/link";
import { Formula, RichText } from "@/shared/components/Formula";
import { Steps } from "@/shared/components/Steps";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import { readNumber } from "@/shared/lib/number";
import { exerciseKey, markDone } from "../hooks/useProgress";
import { correct, Exercise, EXERCISES, Feedback, random } from "../model/exercises";
import { AnswerInput } from "./AnswerInput";
import { LearnPage } from "./LearnPage";
import { ResponseChart, useAnalysis } from "./ResponseChart";

const onHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readHash = () => Math.min(9999, Math.max(1, Number(/^#n(\d{1,4})$/.exec(window.location.hash)?.[1] ?? 1)));

export default function ExercisePage({ id }: { id: string }) {
  const ex = EXERCISES.find((e) => e.id === id)!;
  // Le numéro est dans l'adresse : un enseignant peut donner le même énoncé à toute la classe.
  const number = useSyncExternalStore(onHash, readHash, () => 1);
  return (
    <LearnPage title={ex.title} text={ex.text} tab={["exercices", "Exercices"]}>
      <Attempt key={number} ex={ex} number={number} />
    </LearnPage>
  );
}

function Attempt({ ex, number }: { ex: Exercise; number: number }) {
  const p = useMemo(() => ex.make(random(ex.id, number)), [ex, number]);
  const a = useAnalysis(p.lab.form);
  const [answers, setAnswers] = useState<string[]>(p.fields.map(() => ""));
  const [feedback, setFeedback] = useState<(Feedback | null)[]>(p.fields.map(() => null));
  const [help, setHelp] = useState(false);
  const [solved, setSolved] = useState(false);
  const won = feedback.every((f) => f?.ok);
  const tried = feedback.some(Boolean);
  const following = EXERCISES[EXERCISES.indexOf(ex) + 1];

  const check = () => {
    const marks = p.fields.map((f, i): Feedback => {
      const v = readNumber(answers[i]);
      return v === null ? { ok: false, message: "choices" in f ? "Choisissez une réponse." : "Entrez un nombre." } : correct(f, v);
    });
    setFeedback(marks);
    // Une réponse recopiée du corrigé ne compte pas.
    if (marks.every((m) => m.ok) && !solved) markDone(exerciseKey(ex.id));
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-label="Énoncé" className="panel p-5 lg:p-6">
        <div className="mb-3 flex items-center justify-between gap-3 text-sm text-ink-2">
          <span className="tabular-nums">Énoncé n° {number}</span>
          <button type="button" className={clsx("rounded font-medium text-accent", FOCUS)} onClick={() => {
            window.location.hash = `n${1 + Math.floor(Math.random() * 999)}`;
          }}>Nouvelles valeurs</button>
        </div>
        <p className="leading-relaxed"><RichText>{p.text}</RichText></p>
        {p.math?.map((m) => <p key={m} className="overflow-x-auto py-4 text-center text-xl"><Formula>{m}</Formula></p>)}
        {p.curve && a && <ResponseChart a={a} className="mt-4 h-64" />}
        {help && <p className="mt-4 rounded-xl bg-field px-4 py-3 text-sm leading-loose"><strong className="font-medium">Indice.</strong> <RichText>{p.hint}</RichText></p>}
      </section>

      <section aria-label="Réponse" className="panel p-5 lg:p-6">
        <form className="grid gap-5" onSubmit={(e) => {
          e.preventDefault();
          check();
        }}>
          {p.fields.map((f, i) => (
            <AnswerInput key={f.label} field={f} value={answers[i]} feedback={feedback[i]} onChange={(v) => {
              setAnswers(answers.with(i, v));
              setFeedback(feedback.with(i, null));
            }} />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={PRIMARY}>Vérifier</button>
            {!help && !won && <button type="button" className={BUTTON} onClick={() => setHelp(true)}>Un indice</button>}
            {!solved && !won && (tried || help) && <button type="button" className={BUTTON} onClick={() => setSolved(true)}>Voir le corrigé</button>}
          </div>
        </form>
      </section>

      {(solved || won) && (
        <section aria-label="Corrigé" className="panel pop p-5 lg:col-span-2 lg:p-6">
          <h2 className="mb-4 text-base font-semibold tracking-tight">{won && !solved ? "Bravo, tout est juste." : "Corrigé"}</h2>
          <div className={clsx("grid items-start gap-6", !p.curve && "lg:grid-cols-2")}>
            <Steps steps={p.solution} />
            {a && !p.curve && (
              <div className="min-w-0">
                <p className="mb-1 text-sm text-ink-2">Réponse à un échelon unité</p>
                <ResponseChart a={a} className="h-56" />
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={labLink(p.lab.form, p.lab.view)} className={BUTTON}>Vérifier dans le laboratoire</Link>
            {following && <Link href={`/apprendre/exercices/${following.id}`} className={BUTTON}>Exercice suivant</Link>}
          </div>
        </section>
      )}
    </div>
  );
}
