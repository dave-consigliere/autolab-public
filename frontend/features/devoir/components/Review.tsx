"use client";

import { clsx } from "clsx";
import { Fragment, useMemo, useState } from "react";
import { save } from "@/features/charts/exporters/download";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, FOCUS } from "@/shared/components/ui";
import { classCsv, Copy, encodeHomework, grade, Grade, personKey, questionStats, titleOf, total } from "../model/homework";
import { MarkedAnswers, points } from "./MarkedAnswers";

/** Copies d'un même devoir, par nom. */
function groups(copies: Copy[]): { key: string; title: string; copies: Copy[] }[] {
  const byKey = new Map<string, Copy[]>();
  for (const c of copies) {
    const key = encodeHomework(c.homework);
    byKey.set(key, [...(byKey.get(key) ?? []), c]);
  }
  return [...byKey].map(([key, list]) => ({ key, title: list[0].homework.title || "Devoir d’automatique", copies: list.toSorted((a, b) => personKey(a.name).localeCompare(personKey(b.name))) }))
    .sort((a, b) => Math.max(...b.copies.map((c) => c.at)) - Math.max(...a.copies.map((c) => c.at)));
}

export function Review({ copies, note, onReceive, onRemove }: { copies: Copy[]; note: string | null; onReceive: (text: string) => void; onRemove: (copies: Copy[]) => void }) {
  const list = useMemo(() => groups(copies), [copies]);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = list.find((g) => g.key === picked) ?? list[0];
  return (
    <>
      <div className="panel p-5">
        <label className="block text-[15px] font-semibold tracking-[-0.015em]">Ajouter des copies
          <textarea rows={2} value="" placeholder="Collez ici les liens reçus, ou toute la conversation" onChange={(e) => e.target.value.trim() && onReceive(e.target.value)}
            className="mt-2.5 block w-full resize-none rounded-xl border border-line bg-field px-3 py-2.5 text-[15px] font-normal tracking-normal outline-none placeholder:text-ink-2 focus:ring-2 focus:ring-accent" />
        </label>
        <p aria-live="polite" className={clsx("mt-2 text-sm", note ? "font-medium" : "text-ink-2")}>{note ?? "Un clic sur le lien d’une copie l’ajoute aussi. Les copies restent sur cet appareil."}</p>
      </div>
      {list.length > 1 && (
        <select aria-label="Devoir affiché" value={shown.key} onChange={(e) => setPicked(e.target.value)} className={clsx("mt-4 h-10 max-w-full rounded-xl border border-line bg-surface px-3 text-[15px] font-medium", FOCUS)}>
          {list.map((g) => <option key={g.key} value={g.key}>{g.title} ({g.copies.length})</option>)}
        </select>
      )}
      {shown && <Results key={shown.key} title={shown.title} copies={shown.copies} onRemove={onRemove} />}
    </>
  );
}

function Results({ title, copies, onRemove }: { title: string; copies: Copy[]; onRemove: (copies: Copy[]) => void }) {
  const grades = useMemo(() => copies.map(grade), [copies]);
  const stats = useMemo(() => questionStats(grades), [grades]);
  const [open, setOpen] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const { homework } = copies[0];
  const max = total(homework);
  const mean = grades.reduce((sum, g) => sum + g.points, 0) / grades.length;
  // Les questions les moins réussies d'abord.
  const weak = stats.filter((s) => s.right < grades.length).sort((a, b) => a.right - b.right).slice(0, 5);

  return (
    <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label="Notes" className="panel min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] break-words">{title}</h2>
            <p className="text-sm text-ink-2 tabular-nums">{grades.length} {grades.length > 1 ? "copies" : "copie"}, moyenne {points(mean)} / {points(max)}</p>
          </div>
          <button type="button" className={clsx(BUTTON, "flex items-center gap-2")} onClick={() => save(new Blob([classCsv(grades)], { type: "text/csv;charset=utf-8" }), "notes.csv")}><Icon name="export" className="h-4 w-4" />Notes pour Excel</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-t border-line text-ink-2">
                <th scope="col" className="px-5 py-2 text-left font-medium">Étudiant</th>
                {homework.items.map((item, i) => <th key={item.id} scope="col" title={titleOf(item)} className="px-2 py-2 text-right font-medium"><span aria-hidden>{i + 1}</span><span className="sr-only">{titleOf(item)}</span></th>)}
                <th scope="col" className="py-2 pr-5 pl-3 text-right font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => {
                const key = personKey(g.copy.name);
                return (
                  <Fragment key={key}>
                    <tr className={clsx("border-t border-line", open === key && "bg-field")}>
                      <th scope="row" className="p-0 text-left font-medium">
                        <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)} className={clsx("flex w-full min-w-36 items-center gap-2 rounded-lg py-3 pl-5 text-left hover:text-accent", FOCUS)}>
                          <Icon name="chevron" className={clsx("h-3.5 w-3.5 text-ink-2 transition-transform", open === key && "rotate-90")} />{g.copy.name}
                        </button>
                      </th>
                      {g.items.map((item, i) => <td key={homework.items[i].id} className={clsx("px-2 text-right tabular-nums", item.points === homework.items[i].points ? "text-good" : item.points === 0 ? "text-bad" : "")}>{points(item.points)}</td>)}
                      <td className="pr-5 pl-3 text-right text-[15px] font-semibold tabular-nums">{points(g.points)}</td>
                    </tr>
                    {open === key && <tr><td colSpan={homework.items.length + 2} className="border-t border-line bg-field p-5"><Detail g={g} onRemove={() => onRemove([g.copy])} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4">
        <section aria-label="À reprendre en classe" className="panel p-5">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em]">À reprendre en classe</h2>
          {weak.length ? (
            <ul className="mt-4 grid gap-5">
              {weak.map((s) => (
                <li key={`${s.exercise}/${s.label}`} className="text-sm leading-relaxed">
                  <p className="flex items-baseline justify-between gap-3"><span className="font-medium">{s.label}</span><span className="shrink-0 text-ink-2 tabular-nums">{s.right} sur {grades.length}</span></p>
                  {s.exercise && <p className="text-ink-2">{s.exercise}</p>}
                  <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink/8"><span className="block h-full rounded-full bg-accent" style={{ width: `${(100 * s.right) / grades.length}%` }} /></span>
                  {s.mistakes[0] && <p className="mt-2">{s.mistakes[0].count > 1 && <strong className="font-semibold">{s.mistakes[0].count} fois : </strong>}{s.mistakes[0].message}</p>}
                  {s.blank > 0 && <p className="mt-1 text-ink-2">{s.blank} sans réponse</p>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-ink-2">Rien : toutes les réponses sont justes.</p>}
        </section>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {clearing ? (
            <>
              <span role="alert">Retirer {grades.length > 1 ? `ces ${grades.length} copies` : "cette copie"} ?</span>
              <button type="button" autoFocus className={BUTTON} onClick={() => setClearing(false)}>Garder</button>
              <button type="button" className={clsx(BUTTON, "!text-bad")} onClick={() => onRemove(copies)}>Retirer</button>
            </>
          ) : <button type="button" className={clsx("rounded font-medium text-ink-2 hover:text-bad", FOCUS)} onClick={() => setClearing(true)}>Retirer ce devoir</button>}
        </div>
      </div>
    </div>
  );
}

function Detail({ g, onRemove }: { g: Grade; onRemove: () => void }) {
  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2">
        {g.items.map((item, i) => {
          const { id, points: max } = g.copy.homework.items[i];
          return (
            <div key={id} className="min-w-0">
              <h3 className="mb-2.5 flex justify-between gap-3 text-sm font-semibold"><span>{i + 1}. {titleOf(g.copy.homework.items[i])}</span><span className="shrink-0 font-normal text-ink-2 tabular-nums">{points(item.points)} / {points(max)}</span></h3>
              <MarkedAnswers marks={item.marks} />
            </div>
          );
        })}
      </div>
      <p className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-ink-2">
        Rendue le {new Date(g.copy.at * 60000).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}
        <button type="button" className={clsx("rounded font-medium hover:text-bad", FOCUS)} onClick={onRemove}>Retirer cette copie</button>
      </p>
    </>
  );
}
