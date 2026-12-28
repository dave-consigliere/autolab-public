"use client";

import { clsx } from "clsx";
import { ReactNode, useState } from "react";
import { Choice } from "@/shared/components/Choice";
import { Formula } from "@/shared/components/Formula";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import { readNumber } from "@/shared/lib/number";
import { LIMITS, Question, readFormula } from "../model/question";

const FIELD = "w-full rounded-xl border border-line bg-field px-3 text-[15px] font-normal outline-none placeholder:text-ink-2 focus:ring-2 focus:ring-accent";
const written = (v: number) => String(v).replace(".", ",");

/** Écrire ou reprendre une question. */
export function QuestionEditor({ question, onSave, onDelete, onClose }: { question: Question | null; onSave: (q: Question) => void; onDelete: () => void; onClose: () => void }) {
  const reply = question?.reply;
  const [text, setText] = useState(question?.text ?? "");
  const [formula, setFormula] = useState(question?.formula ?? "");
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [kind, setKind] = useState<"number" | "choice">(reply && "choices" in reply ? "choice" : "number");
  const [value, setValue] = useState(reply && "value" in reply ? written(reply.value) : "");
  const [unit, setUnit] = useState(reply && "value" in reply ? reply.unit : "");
  const [tolerance, setTolerance] = useState(reply && "value" in reply ? written(reply.tolerance) : "2");
  const [choices, setChoices] = useState(reply && "choices" in reply ? reply.choices : ["", "", ""]);
  const [right, setRight] = useState(reply && "choices" in reply ? reply.right : 0);
  const [deleting, setDeleting] = useState(false);

  const math = formula.trim() ? readFormula(formula) : null;
  const answer = readNumber(value);
  const gap = readNumber(tolerance);
  // Les lignes laissées vides ne comptent pas.
  const kept = choices.map((c, i) => ({ text: c.trim(), right: i === right })).filter((c) => c.text);
  const missing = [
    !text.trim() && "l’énoncé",
    kind === "number" && answer === null && "la réponse, en chiffres",
    kind === "number" && !(gap !== null && gap >= 0 && gap <= LIMITS.tolerance) && `un écart entre 0 et ${LIMITS.tolerance} %`,
    kind === "choice" && kept.length < 2 && "deux choix au moins",
    kind === "choice" && kept.length > 1 && !kept.some((c) => c.right) && "le bon choix",
  ].filter(Boolean);
  const twice = kind === "choice" && new Set(kept.map((c) => c.text)).size < kept.length;
  const ready = !missing.length && !twice && math?.ok !== false;

  return (
    <form className="panel pop p-5 lg:p-6" aria-label="Votre question" onSubmit={(e) => {
      e.preventDefault();
      if (!ready) return;
      onSave({
        text: text.trim(), formula: formula.trim(), explanation: explanation.trim(),
        reply: kind === "choice" ? { right: kept.findIndex((c) => c.right), choices: kept.map((c) => c.text) } : { value: answer!, unit: unit.trim(), tolerance: gap! },
      });
    }}>
      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{question ? "Modifier la question" : "Nouvelle question"}</h2>
      <div className="mt-4 grid gap-5">
        <Labelled label="Énoncé">
          <textarea autoFocus rows={3} value={text} maxLength={LIMITS.text} onChange={(e) => setText(e.target.value)} placeholder="Quelle est la constante de temps de ce système ?" className={clsx(FIELD, "resize-y py-2.5 leading-relaxed")} />
        </Labelled>
        <div>
          <Labelled label="Formule" optional>
            <input value={formula} maxLength={LIMITS.formula} onChange={(e) => setFormula(e.target.value)} placeholder="G(s) = 3/(0,8s + 1)" autoComplete="off" spellCheck={false} className={clsx(FIELD, "h-10", math?.ok === false && "!border-bad")} />
          </Labelled>
          {math && <div aria-live="polite">{math.ok ? <p className="overflow-x-auto pt-3 text-center text-xl"><Formula>{math.math}</Formula></p> : <p className="mt-1.5 text-sm text-bad">{math.error}</p>}</div>}
        </div>

        <div className="border-t border-line pt-5">
          <div className="max-w-xs"><Choice label="Type de réponse" options={[["number", "Un nombre"], ["choice", "Un choix"]]} value={kind} onChange={setKind} /></div>
          {kind === "number" ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="max-sm:col-span-2"><Labelled label="Bonne réponse"><input value={value} inputMode="decimal" autoComplete="off" onChange={(e) => setValue(e.target.value)} className={clsx(FIELD, "h-10 tabular-nums")} /></Labelled></div>
              <Labelled label="Unité" optional><input value={unit} maxLength={LIMITS.unit} autoComplete="off" onChange={(e) => setUnit(e.target.value)} className={clsx(FIELD, "h-10")} /></Labelled>
              <Labelled label="Écart accepté (%)"><input value={tolerance} inputMode="decimal" autoComplete="off" onChange={(e) => setTolerance(e.target.value)} className={clsx(FIELD, "h-10 tabular-nums")} /></Labelled>
            </div>
          ) : (
            <fieldset className="mt-4">
              <legend className="mb-2 text-sm text-ink-2">Cochez le bon choix.</legend>
              <div className="grid gap-2">
                {choices.map((c, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <button type="button" role="radio" aria-checked={right === i} aria-label={`Le choix ${i + 1} est le bon`} onClick={() => setRight(i)}
                      className={clsx("grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors", FOCUS, right === i ? "border-good bg-good text-surface" : "border-line text-transparent hover:border-good")}><Icon name="check" className="h-4 w-4" /></button>
                    <input value={c} maxLength={LIMITS.choice} aria-label={`Choix ${i + 1}`} placeholder={`Choix ${i + 1}`} autoComplete="off" onChange={(e) => setChoices(choices.with(i, e.target.value))} className={clsx(FIELD, "h-10")} />
                  </div>
                ))}
              </div>
              {choices.length < LIMITS.choices && <button type="button" className={clsx("tap mt-3 rounded text-sm font-medium text-accent", FOCUS)} onClick={() => setChoices([...choices, ""])}>Ajouter un choix</button>}
            </fieldset>
          )}
        </div>

        <Labelled label="Explication" optional>
          <textarea rows={2} value={explanation} maxLength={LIMITS.explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Montrée à l’étudiant avec le corrigé." className={clsx(FIELD, "resize-y py-2.5 leading-relaxed")} />
        </Labelled>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={!ready} className={PRIMARY}>{question ? "Enregistrer" : "Ajouter au devoir"}</button>
        <button type="button" className={BUTTON} onClick={onClose}>Annuler</button>
        {question && <button type="button" className={clsx("ml-auto rounded text-sm font-medium hover:text-bad", FOCUS, deleting ? "text-bad" : "text-ink-2")} onClick={() => (deleting ? onDelete() : setDeleting(true))}>{deleting ? "Confirmer la suppression" : "Supprimer"}</button>}
      </div>
      {!ready && (text || value) && (missing.length > 0 || twice) && <p className="mt-3 text-sm text-ink-2">{missing.length ? `Il manque : ${missing.join(", ")}.` : "Deux choix sont identiques."}</p>}
    </form>
  );
}

const Labelled = ({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) => (
  <label className="block text-sm font-medium">
    <span className="mb-1.5 block">{label}{optional && <span className="font-normal text-ink-2"> (facultatif)</span>}</span>
    {children}
  </label>
);
