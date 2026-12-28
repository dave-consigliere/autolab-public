"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { Formula } from "@/shared/components/Formula";
import { Icon } from "@/shared/components/Icon";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Steps } from "@/shared/components/Steps";
import { CARD, FOCUS } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { Analysis, formatNumber } from "@/shared/lib/engine";
import { details, stabilityProof, StabilityProof } from "../model/details";
import { explain, MeasureId, Measures, measures } from "../model/explain";

/** Verdict de stabilité et grandeurs mesurées. Un clic sur une ligne montre d'où vient la valeur. */
export default function Results({ a }: { a: Analysis }) {
  const [open, setOpen] = useState<MeasureId | "stability" | null>(null);
  const { time, robust, robustTitle } = measures(a);
  const toggle = (id: MeasureId | "stability") => setOpen(open === id ? null : id);
  const proof = open === "stability" ? stabilityProof(a) : null;
  const values = (items: Measures["time"]) => (
    <ul className="divide-y divide-line">
      {items.map(([name, value, id]) => (
        <li key={id}>
          <button type="button" aria-expanded={open === id} title="Voir le calcul" onClick={() => toggle(id)}
            className={clsx("group flex w-full items-baseline gap-2 rounded-md py-2 text-left", FOCUS)}>
            <span className="text-sm text-ink-2 group-hover:text-accent">{name}</span>
            <span className="ml-auto text-[17px] font-semibold tracking-[-0.02em] whitespace-nowrap">{value}</span>
            <Chevron open={open === id} />
          </button>
          {open === id && <div className="explain"><Steps compact steps={details(id, a)} /></div>}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label="Analyse" className={CARD}>
      <SectionTitle title="Analyse" />
      <p className="text-sm leading-6 text-ink-2" aria-live="polite">
        <VerdictBadge verdict={a.stability.verdict} /> {explain(a)}
      </p>
      <button type="button" aria-expanded={open === "stability"} onClick={() => toggle("stability")}
        className={clsx("tap mt-1 mb-2 flex items-center gap-1 rounded-md text-sm font-medium text-accent", FOCUS)}>
        Pourquoi ? <Chevron open={open === "stability"} />
      </button>
      {proof && <div className="explain"><Proof proof={proof} /></div>}
      {values(time)}
      <h3 className="mt-4 mb-1 text-xs text-ink-2">{robustTitle}</h3>
      {values(robust)}
    </section>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <Icon name="chevron" className={clsx("h-3.5 w-3.5 shrink-0 self-center text-ink-2 transition-transform", open && "rotate-90")} />
);

export function Proof({ proof: { steps, table, conclusion } }: { proof: StabilityProof }) {
  return (
    <div className="grid gap-2.5">
      <Steps compact steps={steps} />
      {table && (
        <div className="overflow-x-auto">
          <p className="mb-1 text-xs text-ink-2">Tableau de Routh :</p>
          <table className="font-math text-[15px]">
            <tbody>
              {table.map(({ power, row }) => (
                <tr key={power}>
                  <th scope="row" className="border-r border-line pr-3 text-left font-normal"><Formula>{`s^{${power}}`}</Formula></th>
                  {row.map((v, i) => <td key={i} className={clsx("px-3 py-0.5 text-right", i === 0 && (v < 0 ? "font-semibold text-bad" : "font-semibold"))}>{formatNumber(v, 3)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs leading-relaxed text-ink-2">{conclusion}</p>
    </div>
  );
}
