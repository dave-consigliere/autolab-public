"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AnswerInput } from "@/features/apprendre/components/AnswerInput";
import { Statement } from "@/features/apprendre/components/Statement";
import { AppNav } from "@/shared/components/AppNav";
import { Icon } from "@/shared/components/Icon";
import { PageHead } from "@/shared/components/PageHead";
import { Steps } from "@/shared/components/Steps";
import { BUTTON, PRIMARY } from "@/shared/components/ui";
import { readStored, store } from "../hooks/useStored";
import { useShare } from "../hooks/useShare";
import { Copy, copyLink, decodeHomework, grade, headingOf, Homework, homeworkCode, personKey, problems, total } from "../model/homework";
import { MarkedAnswers, points } from "./MarkedAnswers";

const onHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Le devoir reçu par lien, du nom de l'étudiant à la remise. */
export default function HomeworkPage() {
  const hash = useSyncExternalStore(onHash, () => window.location.hash, () => null);
  const code = hash === null ? null : homeworkCode(hash);
  const homework = useMemo(() => (code ? decodeHomework(code) : null), [code]);
  return (
    <>
      <AppNav space="learn" />
      <main className="mx-auto max-w-3xl px-4 py-5 lg:py-8">
        {hash !== null && (code && homework?.items.length ? <Work key={code} code={code} homework={homework} /> : <Nothing broken={hash.length > 1} />)}
      </main>
    </>
  );
}

function Nothing({ broken }: { broken: boolean }) {
  return (
    <div className="grid justify-items-center pt-[14vh] text-center">
      <span aria-hidden className="icon-tile h-16 w-16"><Icon duo name={broken ? "warning" : "link"} className="h-7 w-7" /></span>
      <h1 className="title mt-6 text-[1.85rem] leading-[1.1] lg:text-[2.5rem]">{broken ? "Ce lien est incomplet" : "Un devoir s’ouvre par son lien"}</h1>
      <p className="mt-3 max-w-md leading-relaxed text-balance text-ink-2">{broken ? "Il a sans doute été coupé en route. Copiez-le en entier, ou demandez à votre enseignant de le renvoyer." : "Ouvrez le lien envoyé par votre enseignant. En attendant, les exercices libres sont ouverts à tous."}</p>
      <Link href="/apprendre#exercices" className={clsx(PRIMARY, "mt-7")}>S’exercer librement</Link>
    </div>
  );
}

interface Draft {
  name: string;
  answers: string[][];
  /** Heure de la remise, en minutes. */
  at: number | null;
}

/** Reprend le travail gardé sur cet appareil, s'il correspond encore à ce devoir. */
function resume(key: string, homework: Homework): Draft | null {
  try {
    const d = JSON.parse(readStored(key)) as Draft;
    const fits = problems(homework, d.name).every((p, i) => d.answers[i].length === p.fields.length && d.answers[i].every((v) => typeof v === "string"));
    return fits && personKey(d.name) && (d.at === null || Number.isInteger(d.at)) ? d : null;
  } catch {
    return null;
  }
}

function Work({ code, homework }: { code: string; homework: Homework }) {
  const key = `autolab-devoir:${code}`;
  const [draft, setDraft] = useState(() => resume(key, homework));
  const save = (next: Draft) => {
    setDraft(next);
    store(key, JSON.stringify(next));
  };
  if (!draft) return <Cover homework={homework} onStart={(name) => save({ name, answers: problems(homework, name).map((p) => p.fields.map(() => "")), at: null })} />;
  if (draft.at !== null) return <Done copy={{ homework, name: draft.name, answers: draft.answers, at: draft.at }} onResume={() => save({ ...draft, at: null })} />;
  return <Questions homework={homework} draft={draft} onChange={save} />;
}

function Cover({ homework, onStart }: { homework: Homework; onStart: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="mx-auto max-w-lg pt-[8vh]">
      <p className="text-sm font-medium text-accent">Devoir</p>
      <h1 className="title mt-2 text-[2rem] leading-[1.1] break-words lg:text-[2.75rem]">{homework.title || "Devoir d’automatique"}</h1>
      <p className="mt-3 text-ink-2">{count(homework.items.length, "exercice")}, {points(total(homework))} points</p>
      <form className="panel mt-8 p-5 lg:p-6" onSubmit={(e) => {
        e.preventDefault();
        if (personKey(name)) onStart(name.trim());
      }}>
        <label className="block text-sm font-medium">Nom et prénom
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" className="mt-1.5 block h-11 w-full rounded-xl border border-line bg-field px-3 text-base font-normal outline-none focus:ring-2 focus:ring-accent" />
        </label>
        <button type="submit" disabled={!personKey(name)} className={clsx(PRIMARY, "mt-4 h-11 w-full justify-center")}>Commencer</button>
        <p className="mt-4 text-sm leading-relaxed text-ink-2">Votre travail est gardé sur cet appareil : vous pouvez fermer la page et revenir.</p>
      </form>
    </div>
  );
}

function Questions({ homework, draft, onChange }: { homework: Homework; draft: Draft; onChange: (d: Draft) => void }) {
  const list = useMemo(() => problems(homework, draft.name), [homework, draft.name]);
  const [asking, setAsking] = useState(false);
  const all = draft.answers.flat();
  const given = all.filter((v) => v.trim()).length;
  const missing = all.length - given;
  return (
    <>
      <PageHead title={homework.title || "Devoir d’automatique"} text={`${draft.name}, ${count(homework.items.length, "exercice")}, ${points(total(homework))} points`} />
      <ol className="grid gap-4">
        {list.map((p, i) => (
          <li key={homework.items[i].id} className="panel p-5 lg:p-6">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{i + 1}. {headingOf(homework.items[i])}</h2>
              <span className="shrink-0 text-sm text-ink-2 tabular-nums">{points(homework.items[i].points)} pts</span>
            </div>
            <Statement p={p} />
            <div className="mt-5 grid gap-5 border-t border-line pt-5">
              {p.fields.map((f, k) => <AnswerInput key={f.label} field={f} value={draft.answers[i][k]} feedback={null} onChange={(v) => onChange({ ...draft, answers: draft.answers.with(i, draft.answers[i].with(k, v)) })} />)}
            </div>
          </li>
        ))}
      </ol>
      <div className="panel sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 !shadow-float lg:bottom-4">
        {asking ? (
          <>
            <p className="text-sm" role="alert">{missing ? `Il manque ${count(missing, "réponse")}. ` : ""}Rendre la copie {homework.reveal ? "affiche le corrigé et la termine." : "maintenant ?"}</p>
            <span className="flex gap-2">
              <button type="button" className={BUTTON} onClick={() => setAsking(false)}>Continuer</button>
              <button type="button" autoFocus className={PRIMARY} onClick={() => {
                onChange({ ...draft, at: Math.floor(Date.now() / 60000) });
                window.scrollTo(0, 0);
              }}>Rendre</button>
            </span>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-2 tabular-nums">{given} sur {all.length} réponses</p>
            <button type="button" className={PRIMARY} onClick={() => setAsking(true)}>Rendre ma copie</button>
          </>
        )}
      </div>
    </>
  );
}

/** La copie est close : il reste à l'envoyer. */
function Done({ copy, onResume }: { copy: Copy; onResume: () => void }) {
  const { homework } = copy;
  const share = useShare();
  const link = copyLink(copy);
  const g = useMemo(() => grade(copy), [copy]);
  const list = useMemo(() => problems(copy.homework, copy.name), [copy]);
  return (
    <>
      <section aria-label="Envoi de la copie" className="panel p-6 lg:p-8">
        <p className="text-sm font-medium text-accent">{homework.title || "Devoir d’automatique"}</p>
        <h1 className="title mt-2 text-[1.85rem] leading-[1.1] lg:text-[2.25rem]">Envoyez votre copie</h1>
        <p className="mt-2 leading-relaxed text-ink-2">Elle tient dans un lien. Envoyez-le à votre enseignant, par message ou par courriel : sans cela, il ne la reçoit pas.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" aria-live="polite" className={clsx(PRIMARY, "gap-2")} onClick={() => void share.send(link, `Copie de ${copy.name}`)}>
            <Icon name={share.copied === link ? "check" : "export"} className="h-4 w-4" />{share.copied === link ? "Lien copié" : "Envoyer ma copie"}
          </button>
          {!homework.reveal && <button type="button" className={BUTTON} onClick={onResume}>Modifier mes réponses</button>}
        </div>
      </section>
      {homework.reveal && (
        <>
          <h2 className="title mt-10 mb-4 flex items-baseline justify-between gap-4 text-2xl">Corrigé <span className="text-lg tabular-nums">{points(g.points)} / {points(total(homework))}</span></h2>
          <ol className="grid gap-4">
            {list.map((p, i) => (
              <li key={homework.items[i].id} className="panel p-5 lg:p-6">
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <h3 className="text-[17px] font-semibold tracking-[-0.02em]">{i + 1}. {headingOf(homework.items[i])}</h3>
                  <span className="shrink-0 text-sm text-ink-2 tabular-nums">{points(g.items[i].points)} / {points(homework.items[i].points)}</span>
                </div>
                <Statement p={p} />
                <div className="mt-5 border-t border-line pt-5"><MarkedAnswers marks={g.items[i].marks} /></div>
                {p.solution.length > 0 && <div className="mt-5 border-t border-line pt-5"><Steps steps={p.solution} /></div>}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
