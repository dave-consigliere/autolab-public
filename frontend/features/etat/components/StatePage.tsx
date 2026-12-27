"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { buildScenario } from "@/features/simulation-workspace/model/form";
import { readLabLink } from "@/features/simulation-workspace/model/link";
import { AppHeader } from "@/shared/components/AppHeader";
import { Formula } from "@/shared/components/Formula";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Step, Steps } from "@/shared/components/Steps";
import { CARD, FOCUS } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { formatNumber } from "@/shared/lib/engine";
import { comment, matrix, Result, stateSteps, study } from "../model/analysis";
import { polesText } from "../model/poles";
import { EXAMPLES, fromTransfer, readStateLink, setup, Setup, stateLink } from "../model/system";
import { DesignControls } from "./DesignControls";
import { ModelCard } from "./ModelCard";
import { PoleMap } from "./PoleMap";
import { StateCharts } from "./StateCharts";

/** Ce que contient l'adresse : un modèle d'état, ou un réglage venu du laboratoire. */
function receive(hash: string): { s?: Setup; notice?: string } {
  const own = readStateLink(hash);
  if (own) return { s: own };
  const lab = readLabLink(hash);
  if (!lab) return hash.startsWith("#modele") ? { notice: "Ce lien est incomplet : voici un exemple." } : {};
  const built = buildScenario({ ...lab.form, loop: false });
  if (!built.ok) return { notice: `${built.error} Voici un exemple.` };
  const r = fromTransfer(built.scenario.plant);
  if (!r.ok) return { notice: `${r.error} Voici un exemple.` };
  return { s: setup(r.model), notice: built.scenario.plant.delay > 0 ? "Le retard pur n'est pas repris : il demanderait une infinité d'états." : undefined };
}

/** Espace d'état : modèle, retour d'état, observateur et essai, sur une seule page. */
export default function StatePage() {
  const [s, setS] = useState<Setup>(EXAMPLES[0].start);
  const [notice, setNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    const read = () => {
      const got = receive(window.location.hash);
      if (got.s) setS(got.s);
      setNotice(got.notice ?? null);
    };
    const timer = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", read);
    };
  }, []);
  const change = (next: Setup) => {
    setTouched(true);
    setNotice(null);
    setS(next);
  };
  const patch = (p: Partial<Setup>) => change({ ...s, ...p });

  // L'adresse suit le modèle et le réglage : elle se partage telle quelle.
  const link = stateLink(s);
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => window.history.replaceState(window.history.state, "", link), 400);
    return () => clearTimeout(timer);
  }, [link, touched]);

  const late = useDeferredValue(s);
  const current = useMemo(() => study(late), [late]);
  const { analysis, poles, result } = current;
  const law = result.ok ? result.value.law : null;

  return (
    <>
      <AppHeader space="lab" />
      <main className="mx-auto max-w-[1500px] px-4 py-6 lg:py-8">
        <Link href="/" className={clsx("rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}>← Laboratoire</Link>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance lg:text-3xl">Espace d&apos;état</h2>
        <p className="mt-1.5 mb-5 max-w-2xl leading-relaxed text-ink-2">Écrivez les matrices, déplacez les pôles, et voyez tous les états répondre.</p>
        {notice && <p role="status" className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm">{notice}</p>}
        <ModelCard s={s} study={current} onChange={change} />
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_22rem]">
          <div className="order-3 min-w-0 lg:order-none lg:row-span-2 xl:row-span-1"><DesignControls s={s} study={current} onChange={patch} /></div>
          <div className="order-2 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 xl:order-1">
            {result.ok ? <StateCharts s={late} result={result.value} /> : <p role="alert" className="rounded-xl border border-bad bg-surface px-4 py-3 text-sm text-bad">{result.error}</p>}
          </div>
          <aside aria-label="Résultats" className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2 xl:order-2 xl:grid-cols-[minmax(0,1fr)]">
            <section aria-label="Pôles" className="panel min-w-0 p-3">
              <h2 className="px-1 text-sm font-semibold tracking-tight">Pôles</h2>
              <p className="px-1 text-xs leading-relaxed text-ink-2">{late.method === "place" ? "Faites glisser les points : plus à gauche, plus rapide ; plus près de l'axe horizontal, mieux amorti." : "Ces pôles viennent des poids choisis."}</p>
              <div className="mt-1 h-72"><PoleMap open={analysis.stability.poles} closed={law?.poles ?? []} items={late.method === "place" ? poles : null} onChange={(p) => patch({ poles: p })} /></div>
              <p className="flex flex-wrap gap-x-4 px-1 text-xs text-ink-2"><span>✕ sans commande</span><span><span className="text-[var(--s1)]">●</span> avec commande</span>{current.fixed.length > 0 && <span>■ non commandable</span>}</p>
            </section>
            {result.ok && <Results study={current} value={result.value} />}
          </aside>
        </div>
        {result.ok && (
          <section aria-label="Calcul détaillé" className="panel mt-4 min-w-0 p-5"><h2 className="mb-4 text-sm font-semibold tracking-tight">Le calcul, pas à pas</h2><Explained steps={stateSteps(current, result.value)} /></section>
        )}
      </main>
    </>
  );
}

/** Les étapes sur deux colonnes quand la place le permet, lues de haut en bas. */
function Explained({ steps }: { steps: Step[] }) {
  const half = Math.ceil(steps.length / 2);
  return <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-4 lg:grid-cols-2"><Steps steps={steps.slice(0, half)} /><Steps steps={steps.slice(half)} /></div>;
}

function Results({ study: st, value }: { study: ReturnType<typeof study>; value: Result }) {
  const { law, metrics, margin, time } = value;
  const n = (v: number | null | undefined, unit: string, digits = 3) => (v === null || v === undefined ? "–" : `${formatNumber(v, digits)}${unit}`);
  const rows = [
    ["Dépassement", n(metrics.overshoot, " %", 2)], ["Réponse à 5 %", n(metrics.settlingTime, " s")],
    ["Commande maximale", law.stability.verdict === "stable" ? n(Math.max(...time.u.map(Math.abs)), "") : "–"], ["Marge de phase", n(margin?.value, "°")],
  ];
  const gains = [`K = ${matrix([law.k])}`, law.ki === null ? `N = ${formatNumber(law.n)}` : `K_{i} = ${formatNumber(law.ki)}`, ...(law.l ? [`L = ${matrix(law.l.map((v) => [v]))}`] : [])];
  return (
    <section aria-label="Boucle obtenue" className={CARD}>
      <SectionTitle title="Boucle obtenue" />
      <p aria-live="polite" className="text-sm leading-6 text-ink-2"><VerdictBadge verdict={law.stability.verdict} /> {comment(st, value)}</p>
      <dl className="mt-3 divide-y divide-line text-sm">
        {rows.map(([name, v]) => <div key={name} className="flex justify-between gap-3 py-2"><dt className="text-ink-2">{name}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <div className="mt-1 grid gap-2 border-t border-line pt-3 text-[17px]">
        {gains.map((g) => <p key={g} className="overflow-x-auto py-0.5"><Formula>{g}</Formula></p>)}
      </div>
      {law.l && <p className="mt-2 text-xs leading-relaxed text-ink-2">Pôles de l&apos;observateur : {polesText(law.observer)}.</p>}
    </section>
  );
}
