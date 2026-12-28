"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { EXERCISES } from "@/features/apprendre/model/exercises";
import { Icon } from "@/shared/components/Icon";
import { MenuItem, Menu } from "@/shared/components/Menu";
import { NumberInput } from "@/shared/components/NumberInput";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import { store, useStored } from "../hooks/useStored";
import { useShare } from "../hooks/useShare";
import { decodeHomework, encodeHomework, Homework, homeworkLink, Item, MAX_POINTS, titleOf, total } from "../model/homework";
import { points } from "./MarkedAnswers";
import { MyQuestions } from "./MyQuestions";
import { PickRow } from "./PickRow";
import { PrintHomework } from "./PrintHomework";

const DRAFT = "autolab-devoir-brouillon";
const draw = () => 1000 + Math.floor(Math.random() * 900000);
const EMPTY: Homework = { title: "", items: [], number: 1000, own: false, reveal: true };
const THEMES = [...new Set(EXERCISES.map((e) => e.theme))];

/** Choix des exercices à gauche, le devoir qui se construit à droite. */
export function Compose() {
  const saved = useStored(DRAFT);
  const h = (saved && decodeHomework(saved)) || EMPTY;
  // L'espace en cours de frappe à la fin du titre n'est pas gardé dans le lien : la saisie reste ici.
  const [title, setTitle] = useState(h.title);
  const [paper, setPaper] = useState<{ solved: boolean } | null>(null);
  const share = useShare();
  const set = (patch: Partial<Homework>) => store(DRAFT, encodeHomework({ ...h, title, ...patch }));
  const toggle = (item: Item) => {
    const chosen = h.items.some((i) => i.id === item.id);
    set({ items: chosen ? h.items.filter((i) => i.id !== item.id) : [...h.items, item], number: h.items.length ? h.number : draw() });
  };
  const link = homeworkLink(h);
  const ready = h.items.length > 0;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0">
        <MyQuestions items={h.items} onToggle={toggle} onItems={(items) => set({ items, number: h.items.length ? h.number : draw() })} />
        <div className="gap-3 md:columns-2">
          {THEMES.map((theme) => (
            <section key={theme} className="panel mb-3 break-inside-avoid px-2 pt-4 pb-2">
              <h2 className="mb-1 px-2 text-sm font-semibold tracking-tight">{theme}</h2>
              {EXERCISES.filter((e) => e.theme === theme).map((e) => {
                const rank = h.items.findIndex((i) => i.id === e.id);
                return <PickRow key={e.id} rank={rank} title={e.title} text={e.text} onToggle={() => toggle({ id: e.id, points: 5 })} />;
              })}
            </section>
          ))}
        </div>
        {/* Sur téléphone, le devoir est sous la liste : cette barre le suit et y mène. */}
        {ready && (
          <div className="panel sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-4 !shadow-float lg:hidden">
            <p className="text-sm font-medium tabular-nums" aria-live="polite">{h.items.length} question{h.items.length > 1 && "s"}<span className="font-normal text-ink-2">, {points(total(h))} points</span></p>
            <a href="#le-devoir" className={PRIMARY} onClick={(e) => {
              e.preventDefault();
              document.getElementById("le-devoir")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}>Continuer</a>
          </div>
        )}
      </div>

      <section id="le-devoir" aria-label="Le devoir" className="panel scroll-mt-4 p-5 lg:sticky lg:top-4">
        <label className="block text-sm font-medium">Titre
          <input value={title} maxLength={80} placeholder="Devoir d’automatique" onChange={(e) => {
            setTitle(e.target.value);
            set({ title: e.target.value });
          }} className="mt-1.5 block h-10 w-full rounded-xl border border-line bg-field px-3 text-[15px] font-normal outline-none placeholder:text-ink-2 focus:ring-2 focus:ring-accent" />
        </label>
        {ready ? (
          <>
            <ol className="mt-4 grid gap-2.5">
              {h.items.map((item, i) => (
                <li key={item.id}><NumberInput label={`${i + 1}. ${titleOf(item)}`} value={item.points} unit="pts" above={0} atMost={MAX_POINTS} onChange={(v) => set({ items: h.items.with(i, { ...item, points: v }) })} /></li>
              ))}
            </ol>
            <p className="mt-3 flex justify-between border-t border-line pt-3 text-sm font-semibold"><span>Total</span><span className="tabular-nums">{points(total(h))} pts</span></p>
          </>
        ) : <p className="mt-4 rounded-xl bg-field px-4 py-3 text-sm leading-relaxed text-ink-2">Choisissez les exercices dans la liste. Leur ordre est celui de vos clics.</p>}
        <div className="mt-4 grid gap-3 border-t border-line pt-4 text-sm">
          <label className="flex cursor-pointer items-center justify-between gap-4"><span>Valeurs différentes pour chaque étudiant</span><input type="checkbox" checked={h.own} onChange={(e) => set({ own: e.target.checked })} /></label>
          <label className="flex cursor-pointer items-center justify-between gap-4"><span>Corrigé affiché après la remise</span><input type="checkbox" checked={h.reveal} onChange={(e) => set({ reveal: e.target.checked })} /></label>
        </div>
        <button type="button" disabled={!ready} aria-live="polite" className={clsx(PRIMARY, "mt-5 h-11 w-full justify-center gap-2")} onClick={() => void share.send(link, h.title || "Devoir d’automatique")}>
          <Icon name={share.copied === link ? "check" : "link"} className="h-4 w-4" />{share.copied === link ? "Lien copié" : "Partager le devoir"}
        </button>
        {ready && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a href={link} target="_blank" rel="noreferrer" className={clsx(BUTTON, "grow text-center")}>Voir le devoir</a>
            {!h.own && (
              <Menu label="Imprimer" icon="print" align="right" width="w-64">{(close) => ([["Le sujet", "Énoncés, avec la place de répondre.", false], ["Le corrigé", "Réponses et solutions détaillées.", true]] as const).map(([name, text, solved]) => (
                <MenuItem key={name} title={name} text={text} onClick={() => {
                  close();
                  setPaper({ solved });
                }} />
              ))}</Menu>
            )}
          </div>
        )}
        {ready && !h.own && <button type="button" className={clsx("tap mt-3 rounded text-sm font-medium text-accent", FOCUS)} onClick={() => set({ number: draw() })}>Tirer d’autres valeurs</button>}
      </section>
      {paper && <PrintHomework homework={h} solved={paper.solved} onDone={() => setPaper(null)} />}
    </div>
  );
}
