"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { labLink } from "@/features/simulation-workspace/model/link";
import { Fraction } from "@/shared/components/Fraction";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON, CARD, FOCUS, PRIMARY } from "@/shared/components/ui";
import { formatNumber, formatPoly, Identification, ModelKind, reviewModel } from "@/shared/lib/engine";
import { KIND_NAMES, modelForm, parameters } from "../model/model";

const KINDS: ModelKind[] = ["first", "second", "integrator"];
const percent = (v: number) => `${formatNumber(Math.max(0, v), 3)} %`;

/** Modèle retenu, qualité de l'accord et passage au laboratoire. */
export function ModelPanel({ found, kind, onKind }: { found: Identification; kind: ModelKind; onKind: (k: ModelKind) => void }) {
  const m = found.models[kind];
  const warnings = reviewModel(found.data, m);
  return (
    <section aria-label="Modèle trouvé" className={CARD}>
      <SectionTitle title="Modèle trouvé" />
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-tight tabular-nums">{percent(m.fit)}</span>
        <span className="text-sm text-ink-2">d&apos;accord avec les mesures</span>
      </div>
      <p className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 font-math text-[17px] whitespace-nowrap">
        <span><i>G</i>(<i>s</i>) =</span><Fraction num={formatPoly(m.plant.num.map(round))} den={formatPoly(m.plant.den.map(round))} />
        {m.delay > 0 && <span>· <i>e</i><sup>−{formatNumber(m.delay, 3)}<i>s</i></sup></span>}
      </p>
      <dl className="mt-3 divide-y divide-line">
        {parameters(m).map(([name, value]) => (
          <div key={name} className="flex items-baseline justify-between gap-2 py-2"><dt className="text-sm text-ink-2">{name}</dt><dd className="font-semibold whitespace-nowrap tabular-nums">{value}</dd></div>
        ))}
      </dl>
      {warnings.map((w) => <p key={w} className="mt-2 rounded-xl bg-field px-3 py-2 text-sm leading-relaxed"><span className="font-medium text-warn">À vérifier.</span> {w}</p>)}
      <div className="mt-4 grid gap-2">
        <Link href={labLink(modelForm(m), "time", true)} className={clsx(PRIMARY, "justify-center")}>Régler un PID sur ce modèle</Link>
        <Link href={labLink(modelForm(m))} className={clsx(BUTTON, "!rounded-xl !py-2 text-center")}>Étudier dans le laboratoire</Link>
      </div>
      <fieldset className="mt-5 border-t border-line pt-4">
        <legend className="sr-only">Choisir un autre modèle</legend>
        <p aria-hidden className="mb-2 text-sm font-semibold tracking-tight">Modèles essayés</p>
        <div className="grid gap-1">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={k === kind} onClick={() => onKind(k)}
              className={clsx("flex items-baseline justify-between gap-2 rounded-lg px-3 py-2 text-sm", FOCUS, k === kind ? "bg-accent-soft font-semibold text-accent" : "hover:bg-page")}>
              <span>{KIND_NAMES[k]}{k === found.best && <span className="ml-2 text-xs font-medium">conseillé</span>}</span>
              <span className="tabular-nums">{percent(found.models[k].fit)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-2">Le modèle conseillé est le plus simple qui explique bien les mesures.</p>
      </fieldset>
    </section>
  );
}

const round = (v: number) => Number(v.toPrecision(3));
