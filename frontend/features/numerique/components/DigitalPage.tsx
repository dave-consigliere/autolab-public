"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { SystemLine } from "@/features/simulation-workspace/components/SystemLine";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { labLink, readLabLink, settingOf } from "@/features/simulation-workspace/model/link";
import { AppNav } from "@/shared/components/AppNav";
import { NumberInput } from "@/shared/components/NumberInput";
import { PageHead } from "@/shared/components/PageHead";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Steps } from "@/shared/components/Steps";
import { BUTTON, CARD, FOCUS } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { analyse, analyseSampled, checkSampling, formatNumber, Sampling } from "@/shared/lib/engine";
import { arduinoCode } from "../model/arduino";
import { advise, comparison, digitalLink, digitalSteps, duration, EXAMPLE, Loop, METHODS, readSampling } from "../model/digital";
import { CodePanel } from "./CodePanel";
import { DigitalCharts } from "./DigitalCharts";
import { PeriodControl } from "./PeriodControl";
import { ZPlane } from "./ZPlane";

interface State {
  form: Form;
  /** null : la période conseillée, tant que l'étudiant n'en a pas choisi une. */
  period: number | null;
  method: Sampling["method"];
  late: boolean;
}

const START: State = { form: { ...DEFAULT_FORM, ...EXAMPLE }, period: null, method: "tustin", late: false };

/** Du PID continu au programme embarqué : ce que l'échantillonnage change, et le code à copier. */
export default function DigitalPage() {
  const [state, setState] = useState(START);
  const patch = (p: Partial<State>) => setState((s) => ({ ...s, ...p }));
  useEffect(() => {
    const receive = () => {
      const got = readLabLink(window.location.hash);
      if (!got) return;
      const s = readSampling(window.location.hash);
      setState({ form: { ...got.form, loop: true }, period: s.period ?? null, method: s.method ?? "tustin", late: s.late ?? false });
    };
    const timer = setTimeout(receive, 0);
    window.addEventListener("hashchange", receive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", receive);
    };
  }, []);

  const { form, method, late } = useDeferredValue(state);
  const wanted = useDeferredValue(state.period);
  const base = useMemo(() => {
    const built = buildScenario(form);
    if (!built.ok) return built;
    const a = analyse(built.scenario);
    return { ok: true as const, a, advice: advise(a, method, late) };
  }, [form, method, late]);
  const period = wanted ?? (base.ok ? base.advice.advised ?? Number((base.advice.min * 4).toPrecision(2)) : 0.02);
  const result = useMemo(() => {
    if (!base.ok) return base;
    const loop = base.a.scenario as Loop;
    const sampling: Sampling = { period, method, late };
    const error = checkSampling(loop, sampling);
    if (error) return { ok: false as const, error };
    return { ok: true as const, loop, sampling, d: analyseSampled(loop, sampling), code: arduinoCode(loop.pid, sampling, loop.saturation) };
  }, [base, period, method, late]);

  // L'adresse suit le réglage : elle se partage telle quelle.
  const [touched, setTouched] = useState(false);
  const link = digitalLink(state.form, { period, method: state.method, late: state.late });
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => window.history.replaceState(window.history.state, "", link), 400);
    return () => clearTimeout(timer);
  }, [link, touched]);
  const change = (p: Partial<State>) => {
    setTouched(true);
    patch(p);
  };
  const gain = (key: "kp" | "ki" | "kd" | "tf") => ({ value: state.form[key], onChange: (v: number) => change({ form: { ...state.form, [key]: v } }) });

  return (
    <>
      <AppNav space="digital" setting={settingOf(labLink(state.form))} />
      <main className="mx-auto max-w-[1500px] px-4 py-5">
        <PageHead title="Commande numérique" text="Votre PID tourne sur une carte qui mesure par instants. Voyez ce que cela change, puis emportez le programme.">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {base.ok && <SystemLine a={base.a} />}
            <Link href={labLink(state.form)} className={BUTTON}>Ouvrir dans le laboratoire</Link>
          </div>
        </PageHead>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_20rem]">
          <div className={clsx(CARD, "order-2 divide-y divide-line !py-0 lg:order-none")}>
            <section className="py-4">
              <SectionTitle title="Échantillonnage" />
              {base.ok && <PeriodControl period={state.period ?? period} advice={base.advice} onChange={(v) => change({ period: v })} />}
              <div className="mt-4">
                <p id="methode" className="mb-1.5 text-sm">Écriture du PID</p>
                <div role="group" aria-labelledby="methode" className="segmented">
                  {METHODS.map(([id, name]) => <button key={id} type="button" aria-pressed={state.method === id} onClick={() => change({ method: id })} className={clsx("grow px-1.5 py-1.5 !text-[13px] whitespace-nowrap", FOCUS)}>{name}</button>)}
                </div>
              </div>
              <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={state.late} onChange={(e) => change({ late: e.target.checked })} />
                <span>Calcul lent<span className="block text-xs leading-relaxed text-ink-2">La commande ne sort qu’à la mesure suivante.</span></span>
              </label>
            </section>
            <section className="grid gap-3 py-4">
              <SectionTitle title="Gains du PID" />
              <NumberInput label="Kp" {...gain("kp")} />
              <NumberInput label="Ki" {...gain("ki")} />
              <NumberInput label="Kd" {...gain("kd")} />
              {state.form.kd !== 0 && <NumberInput label="Filtre Tf" unit="s" above={0} {...gain("tf")} />}
            </section>
          </div>

          <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:order-none xl:h-full">
            {!result.ok && <p role="alert" className="rounded-xl border border-bad bg-surface px-4 py-3 text-sm text-bad">{result.error}</p>}
            {result.ok && base.ok && <section aria-label="Réponses" className="panel flex min-w-0 flex-col p-3"><DigitalCharts a={base.a} d={result.d} period={result.sampling.period} /></section>}
          </div>

          {result.ok && base.ok && (
            <aside aria-label="Analyse numérique" className="order-3 grid min-w-0 gap-4 lg:order-none lg:col-start-2 xl:col-start-auto">
              <section className={CARD}>
                <SectionTitle title="Ce que le numérique change" />
                <p aria-live="polite" className="text-sm leading-6 text-ink-2"><VerdictBadge verdict={result.d.stable ? "stable" : "unstable"} /> {verdict(base.a.stability.verdict === "stable", result.d.stable, base.a.margins.phase?.w, result.sampling, base.advice.advised)}</p>
                <table className="mt-3 w-full text-sm tabular-nums">
                  <thead><tr className="text-xs text-ink-2"><th className="sr-only">Mesure</th><th className="pb-1 text-right font-medium">Continu</th><th className="pb-1 text-right font-medium">Numérique</th></tr></thead>
                  <tbody>
                    {comparison(base.a, result.d).map(([name, c, n]) => (
                      <tr key={name} className="border-t border-line"><th className="py-2 pr-1 text-left font-normal text-ink-2">{name}</th><td className="text-right whitespace-nowrap">{c}</td><td className={clsx("pl-2 text-right font-semibold whitespace-nowrap", n === "instable" && "text-bad")}>{n}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className="panel min-w-0 p-3">
                <h2 className="mb-1 px-1 text-sm font-semibold tracking-tight">Pôles dans le plan z</h2>
                {result.d.poles ? <div className="h-72"><ZPlane poles={result.d.poles} /></div> : <p className="p-1 text-sm text-ink-2">Les pôles sont trop nombreux avec cette période et ce retard. Le plus éloigné du centre est à {formatNumber(result.d.radius, 4)}.</p>}
              </section>
            </aside>
          )}
        </div>
        {result.ok && (
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
            <CodePanel code={result.code} limited={result.loop.saturation !== null} />
            <section aria-label="Du continu au numérique" className="panel min-w-0 p-5"><h2 className="mb-4 text-sm font-semibold tracking-tight">Du continu au numérique</h2><Steps steps={digitalSteps(result.loop, result.sampling, result.d)} /></section>
          </div>
        )}
      </main>
    </>
  );
}

/** Une phrase sur l'effet de la période, tirée des grandeurs calculées. */
function verdict(before: boolean, stable: boolean, cut: number | undefined, { period, late }: Sampling, advised: number | null): string {
  if (!before) return stable ? "" : "La boucle continue l’est déjà : revoyez d’abord les gains dans le laboratoire.";
  if (!stable) return `Avec une mesure toutes les ${duration(period)}, au moins un pôle sort du cercle unité.${advised === null ? "" : ` Essayez ${duration(advised)}.`}`;
  if (cut === undefined) return "Tous les pôles sont dans le cercle unité.";
  // Le bloqueur retarde la commande d'une demi-période en moyenne.
  const loss = (cut * period * (late ? 1.5 : 0.5) * 180) / Math.PI;
  return `Tenir la commande entre deux mesures ajoute un retard moyen de ${duration(period * (late ? 1.5 : 0.5))}, soit environ ${formatNumber(loss, 2)}° de marge de phase en moins.`;
}
