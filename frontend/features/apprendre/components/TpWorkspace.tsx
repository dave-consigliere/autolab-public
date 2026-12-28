"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import Workspace, { WorkspaceState } from "@/features/simulation-workspace/components/Workspace";
import { DEFAULT_FORM } from "@/features/simulation-workspace/model/form";
import { RichText } from "@/shared/components/Formula";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, CARD, FOCUS, PRIMARY } from "@/shared/components/ui";
import type { Analysis } from "@/shared/lib/engine";
import { readNumber } from "@/shared/lib/number";
import { markDone, tpKey } from "../hooks/useProgress";
import { correct, Feedback } from "../model/exercises";
import { Tp, TPS } from "../model/tps";
import { AnswerInput } from "./AnswerInput";

/** Un TP : le laboratoire complet, avec une étape à réussir à la fois. */
export default function TpWorkspace({ id }: { id: string }) {
  const tp = TPS.find((t) => t.id === id)!;
  const first = tp.steps[0];
  const [step, setStep] = useState(0);
  // Une étape reste acquise, même si l'on continue à essayer d'autres réglages.
  const [reached, setReached] = useState(-1);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [help, setHelp] = useState(false);

  const go = (ws: WorkspaceState, next: number) => {
    const s = tp.steps[next];
    if (s.set) ws.patch(s.set);
    if (s.view) ws.setView(s.view);
    setStep(next);
    setAnswer("");
    setFeedback(null);
    setHelp(false);
  };

  return (
    <Workspace start={{ title: tp.title, text: tp.text, view: first.view ?? "time", form: { ...DEFAULT_FORM, ...tp.start, ...first.set } }}
      guide={(ws, a) => (
        <Guide key={step} {...{ tp, step, ws, a, answer, feedback, help }} done={reached >= step} onReached={() => setReached(step)}
          onAnswer={(v) => {
            setAnswer(v);
            setFeedback(null);
          }}
          onFeedback={setFeedback} onHelp={() => setHelp(true)} onGo={(next) => go(ws, next)} />
      )} />
  );
}

function Guide({ tp, step, ws, a, done, answer, feedback, help, onReached, onAnswer, onFeedback, onHelp, onGo }: {
  tp: Tp;
  step: number;
  ws: WorkspaceState;
  a: Analysis;
  done: boolean;
  answer: string;
  feedback: Feedback | null;
  help: boolean;
  onReached: () => void;
  onAnswer: (v: string) => void;
  onFeedback: (f: Feedback) => void;
  onHelp: () => void;
  onGo: (step: number) => void;
}) {
  const s = tp.steps[step];
  const last = step === tp.steps.length - 1;
  const now = "goal" in s && !ws.error && s.check(a);
  const ok = done || now;
  const next = TPS[TPS.indexOf(tp) + 1];
  const finish = () => {
    if (last) markDone(tpKey(tp.id));
  };

  return (
    <section aria-label="Travaux pratiques" className={clsx(CARD, "!border-accent/40")}>
      <div className="mb-3 flex items-center gap-2">
        <Link href="/apprendre" className={clsx("tap flex items-center gap-1 rounded text-xs font-medium text-ink-2 hover:text-accent", FOCUS)}><Icon name="back" className="h-3.5 w-3.5" />Apprendre</Link>
        <span className="ml-auto text-xs text-ink-2 tabular-nums">Étape {step + 1} sur {tp.steps.length}</span>
      </div>
      <div className="mb-3 flex gap-1" aria-hidden>
        {tp.steps.map((x, i) => <span key={x.title} className={clsx("h-1 flex-1 rounded-full", i < step || (i === step && ok) ? "bg-accent" : "bg-line")} />)}
      </div>
      <h2 className="title text-xl leading-snug">{s.title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-2"><RichText>{s.text}</RichText></p>

      {"goal" in s ? (
        <p aria-live="polite" className={clsx("mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm", ok ? "bg-good/10 text-good" : "bg-field")}>
          <span className={clsx("mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", ok ? "border-good bg-good text-surface" : "border-ink-2/40")}>{ok && <Icon name="check" className="h-3 w-3" />}</span>
          <span><span className="font-medium">{ok ? "Objectif atteint" : "Objectif"}</span><br />{s.goal}</span>
        </p>
      ) : (
        <form className="mt-3 grid gap-2" onSubmit={(e) => {
          e.preventDefault();
          const v = readNumber(answer);
          const f: Feedback = v === null ? { ok: false, message: "Entrez un nombre." } : correct(s.question, v);
          onFeedback(f);
          if (f.ok) {
            onReached();
            finish();
          }
        }}>
          <AnswerInput field={s.question} value={answer} feedback={done ? { ok: true } : feedback} onChange={onAnswer} />
          {!ok && <button type="submit" className={clsx(PRIMARY, "justify-self-start")}>Vérifier</button>}
        </form>
      )}

      {ok ? (
        <div className="pop mt-3">
          <p className="border-l-2 border-accent pl-3 text-sm leading-relaxed"><RichText>{s.lesson}</RichText></p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!last && <button type="button" className={PRIMARY} onClick={() => {
              onReached();
              onGo(step + 1);
            }}>Étape suivante</button>}
            {last && <Link href="/apprendre" onClick={finish} className={PRIMARY}>Terminer le TP</Link>}
            {last && next && <Link href={`/apprendre/tp/${next.id}`} onClick={finish} className={BUTTON}>TP suivant</Link>}
          </div>
        </div>
      ) : (
        <div className="mt-3 text-sm">
          {help ? (
            <>
              <p className="leading-relaxed text-ink-2"><strong className="font-medium text-ink">Indice.</strong> <RichText>{s.hint}</RichText></p>
              {"goal" in s && <button type="button" className={clsx("tap mt-2 rounded font-medium text-accent", FOCUS)} onClick={() => ws.patch(s.solution)}>Appliquer une solution</button>}
            </>
          ) : <button type="button" className={clsx("tap rounded font-medium text-accent", FOCUS)} onClick={onHelp}>Un indice ?</button>}
        </div>
      )}
      {"goal" in s && (
        // Sur petit écran, les réglages sont loin de la consigne : l'objectif reste visible en bas.
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className={clsx("fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 lg:bottom-3 lg:left-24 rounded-2xl px-4 py-2.5 text-left text-sm shadow-float xl:hidden", FOCUS, ok ? "bg-good font-medium text-surface" : "border border-line bg-surface")}>
          {ok ? <><Icon name="check" className="mr-1.5 inline h-4 w-4 align-[-0.2em]" />Objectif atteint. Continuer</> : <><span className="text-ink-2">Objectif : </span>{s.goal}</>}
        </button>
      )}
      {step > 0 && <button type="button" onClick={() => onGo(step - 1)} className={clsx("tap mt-3 rounded text-xs text-ink-2 hover:text-accent", FOCUS)}>Revoir l’étape précédente</button>}
    </section>
  );
}
