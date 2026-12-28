"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Formula } from "@/shared/components/Formula";
import { Fraction } from "@/shared/components/Fraction";
import { Icon } from "@/shared/components/Icon";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Steps } from "@/shared/components/Steps";
import { CARD, FOCUS } from "@/shared/components/ui";
import { Equilibrium, formatPoly } from "@/shared/lib/engine";
import type { Reading } from "../model/setup";
import { linearModel, linearSteps, nature, place, poles, Portrait } from "../model/study";
import { look } from "./PhasePlane";

const TONES = { good: "text-good", bad: "text-bad", warn: "text-warn" } as const;

/** Les équilibres du cadre, et le modèle linéarisé autour de celui qui est choisi. */
export function EquilibriumPanel({ portrait: { points, continuum }, reading, chosen, compare, onChoose, onCompare }: {
  portrait: Portrait;
  reading: Reading;
  chosen: Equilibrium | null;
  compare: boolean;
  onChoose: (e: Equilibrium) => void;
  onCompare: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const linear = chosen && linearModel(chosen, reading);
  const LINK = clsx("group flex items-center gap-1.5 rounded text-sm font-medium text-accent", FOCUS);
  const arrow = <Icon name="chevron" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />;
  return (
    <>
      <section aria-label="Points d'équilibre" className={CARD}>
        <SectionTitle title="Points d'équilibre" />
        {!points.length && <p className="text-sm leading-relaxed text-ink-2">Aucun dans ce cadre. Élargissez-le, ou changez la commande.</p>}
        <ul className="-mx-2 max-h-72 overflow-y-auto">
          {points.map((e) => {
            const { name, tone } = nature(e);
            return (
              <li key={e.at.join()}>
                <button type="button" aria-pressed={e === chosen} onClick={() => onChoose(e)} className={clsx("flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left text-sm", FOCUS, e === chosen ? "bg-field" : "hover:bg-field")}>
                  <Sign e={e} />
                  <span className={clsx("font-semibold", TONES[tone])}>{name}</span>
                  <span className="ml-auto text-ink-2 tabular-nums">{place(e.at)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {continuum && <p className="mt-2 text-xs leading-relaxed text-ink-2">Il y en a une infinité, alignés sur une courbe. Un seul est étudié ici.</p>}
      </section>
      {chosen && reading.f && (
        <section aria-label="Modèle linéarisé" className={CARD}>
          <SectionTitle title="Tout près de ce point" />
          <p aria-live="polite" className="text-sm leading-relaxed text-ink-2">{nature(chosen).text}</p>
          <div className="mt-3 grid gap-2.5 text-[17px]">
            <p className="overflow-x-auto"><Formula>{poles(chosen)}</Formula></p>
            {linear && <p className="flex items-center gap-2 overflow-x-auto py-0.5 font-math"><span><i>G</i>(<i>s</i>) =</span> <Fraction num={formatPoly(linear.g.num)} den={formatPoly(linear.g.den)} /></p>}
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={compare} onChange={(e) => onCompare(e.target.checked)} />Comparer au modèle linéarisé</label>
          <div className="mt-4 grid justify-items-start gap-2 border-t border-line pt-3">
            {linear && <Link href={linear.lab} className={LINK}>Régler autour de ce point{arrow}</Link>}
            {linear && <Link href={linear.state} className={LINK}>Ouvrir en espace d&apos;état{arrow}</Link>}
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={LINK}>Voir le calcul<Icon name="chevron" className={clsx("h-3.5 w-3.5 transition-transform", open && "rotate-90")} /></button>
          </div>
          {open && <div className="explain mt-3 !mb-0"><Steps compact steps={linearSteps(reading.f, chosen, reading)} /></div>}
        </section>
      )}
    </>
  );
}

/** Le même signe que sur le plan. */
export function Sign({ e }: { e: Equilibrium }) {
  const { shape, color } = look(e);
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4 shrink-0" stroke={color} strokeWidth={2} fill="none">
      {shape === "cross" ? <path d="M3 3l10 10M13 3 3 13" /> : shape === "square" ? <rect x={4} y={4} width={8} height={8} fill={color} /> : <circle cx={8} cy={8} r={4.5} fill={shape === "dot" ? color : "none"} />}
    </svg>
  );
}
