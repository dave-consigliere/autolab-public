"use client";

import { clsx } from "clsx";
import { useMemo, useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, FOCUS } from "@/shared/components/ui";
import { store, useStored } from "../hooks/useStored";
import { decodeQuestions, encodeQuestions, Item, questionItem, titleOf } from "../model/homework";
import type { Question } from "../model/question";
import { PickRow } from "./PickRow";
import { QuestionEditor } from "./QuestionEditor";

const QUESTIONS = "autolab-questions";

/** Les questions de l'enseignant : elles servent d'un devoir à l'autre. */
export function MyQuestions({ items, onToggle, onItems }: { items: Item[]; onToggle: (item: Item) => void; onItems: (items: Item[]) => void }) {
  const saved = useStored(QUESTIONS);
  // Celles du devoir en cours figurent toujours dans la liste.
  const list = useMemo(() => {
    const all = [...(saved ? decodeQuestions(saved) : []).map((q) => questionItem(q, 5)), ...items.filter((i) => i.question)];
    return all.filter((q, i) => all.findIndex((x) => x.id === q.id) === i);
  }, [saved, items]);
  const [edited, setEdited] = useState<Item | "new" | null>(null);
  const keep = (next: Item[]) => store(QUESTIONS, encodeQuestions(next.map((i) => i.question!)));

  if (edited) {
    const old = edited === "new" ? null : edited;
    return (
      <div className="mb-3">
        <QuestionEditor question={old?.question ?? null} onClose={() => setEdited(null)} onDelete={() => {
          keep(list.filter((i) => i.id !== old?.id));
          onItems(items.filter((i) => i.id !== old?.id));
          setEdited(null);
        }} onSave={(q: Question) => {
          const next = questionItem(q, 5);
          const others = (all: Item[]) => all.filter((i) => i.id !== next.id || i.id === old?.id);
          keep(old ? others(list).map((i) => (i.id === old.id ? next : i)) : [...others(list), next]);
          // Une question reprise garde sa place et ses points.
          onItems(old ? others(items).map((i) => (i.id === old.id ? { ...next, points: i.points } : i)) : [...others(items), next]);
          setEdited(null);
        }} />
      </div>
    );
  }
  return (
    <section aria-label="Vos questions" className="panel mb-3 px-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Vos questions</h2>
          {!list.length && <p className="text-sm text-ink-2">Elles se corrigent seules, comme les exercices.</p>}
        </div>
        <button type="button" className={clsx(BUTTON, "flex items-center gap-2")} onClick={() => setEdited("new")}><Icon name="plus" className="h-4 w-4" />Écrire une question</button>
      </div>
      {list.length > 0 && (
        <ul className="mt-1">
          {list.map((q) => (
            <li key={q.id} className="flex items-center gap-1">
              <PickRow rank={items.findIndex((i) => i.id === q.id)} title={titleOf(q)} onToggle={() => onToggle(q)} />
              <button type="button" aria-label={`Modifier : ${titleOf(q)}`} className={clsx("shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-2 hover:text-accent", FOCUS)} onClick={() => setEdited(q)}>Modifier</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
