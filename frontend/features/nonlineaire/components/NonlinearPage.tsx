"use client";

import { clsx } from "clsx";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { LineKey } from "@/features/charts/components/charts";
import { nearestIndex } from "@/features/charts/lib/scale";
import { AppNav } from "@/shared/components/AppNav";
import Field from "@/shared/components/Field";
import { Formula } from "@/shared/components/Formula";
import { Icon } from "@/shared/components/Icon";
import { PageHead } from "@/shared/components/PageHead";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON, CARD, FOCUS, TOOL } from "@/shared/components/ui";
import { Equilibrium, formulaOf, Pair, parameterName } from "@/shared/lib/engine";
import { fresh, launch, MAX_DURATION, phaseLink, read, Reading, readPhaseLink, Setup, systemOf, valuesOf, zoom } from "../model/setup";
import { chosenOf, follow, linearRun, outcome, portrait, runs } from "../model/study";
import { CUSTOM, SYSTEMS } from "../model/systems";
import { EquilibriumPanel } from "./EquilibriumPanel";
import { PhaseCharts } from "./PhaseCharts";
import { DASH, LINEAR, MAIN, PhasePlane } from "./PhasePlane";

const CUSTOM_TEXT = "Écrivez vos deux équations : chaque lettre devient un curseur.";
const TONES = { good: "text-good", bad: "text-bad", warn: "text-warn" } as const;

/** Systèmes non linéaires du second ordre : plan de phase, équilibres et modèle linéarisé. */
export default function NonlinearPage() {
  const [s, setS] = useState<Setup>(() => fresh(SYSTEMS[0]));
  const [notice, setNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [t, setT] = useState<number | null>(null);
  useEffect(() => {
    const open = () => {
      const { hash } = window.location;
      const got = readPhaseLink(hash);
      if (got) setS(got);
      setNotice(!got && hash.startsWith("#systeme") ? "Ce lien est incomplet : voici un exemple." : null);
    };
    const timer = setTimeout(open, 0);
    window.addEventListener("hashchange", open);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", open);
    };
  }, []);
  const change = (p: Partial<Setup>) => {
    setTouched(true);
    setNotice(null);
    setS((old) => ({ ...old, ...p }));
  };

  // L'adresse suit le réglage : elle se partage telle quelle.
  const link = phaseLink(s);
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => window.history.replaceState(window.history.state, "", link), 400);
    return () => clearTimeout(timer);
  }, [link, touched]);

  const { id, equations } = s;
  const reading = useMemo(() => read({ id, equations }), [id, equations]);
  const { values, u, view, duration, starts, compare, chosen } = s;
  const plane = useMemo(() => portrait({ values, u, view, duration }, reading), [values, u, view, duration, reading]);
  const orbits = useMemo(() => (plane ? runs({ starts, duration, view }, plane) : []), [plane, starts, duration, view]);
  const main = orbits.at(-1);
  // Sans choix, on étudie l'équilibre près duquel la trajectoire finit.
  const point = useMemo(() => (plane ? chosenOf(chosen ?? (main ? [main.x.at(-1)!, main.y.at(-1)!] : null), view, plane.points) : null), [plane, chosen, main, view]);
  const linear = useMemo(() => (compare && point && starts.length ? linearRun({ starts, duration, view }, point) : null), [compare, point, starts, duration, view]);
  // Le devenir de la trajectoire se calcule bien au-delà de l'écran : il attend que la main s'arrête.
  const late = useDeferredValue(useMemo(() => ({ plane, starts, duration, view }), [plane, starts, duration, view]));
  const end = useMemo(() => (late.plane ? follow(late, late.plane) : null), [late]);

  const known = systemOf(s);
  const marked = useMemo((): Pair | null => {
    if (!main || t === null || t > main.t[main.t.length - 1]) return null;
    const i = nearestIndex(main.t, t);
    return [main.x[i], main.y[i]];
  }, [main, t]);
  const place = (at: Pair, moved: number | null) => change({ starts: moved === null ? launch(starts, at) : [...starts.filter((_, i) => i !== moved), at] });
  const choose = (e: Equilibrium) => change({ chosen: e.at });
  const said = end && outcome(end, late.view);
  const axis = (i: 0 | 1) => {
    const { name, unit } = reading.states[i];
    return `${["x₁", "x₂"][i]}${name && ` : ${name}`}${unit && ` (${unit})`}`;
  };

  return (
    <>
      <AppNav space="phase" />
      <main className="mx-auto max-w-[1500px] px-4 py-5">
        <PageHead title="Systèmes non linéaires" text={known?.text ?? CUSTOM_TEXT}>
          <div role="group" aria-label="Système" className="segmented max-sm:!grid max-sm:w-full max-sm:grid-cols-2 sm:flex-wrap">
            {SYSTEMS.map((x) => <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => change(fresh(x))} className={clsx("px-3 py-1.5", FOCUS)}>{x.name}</button>)}
            <button type="button" aria-pressed={!known} onClick={() => change({ id: CUSTOM })} className={clsx("px-3 py-1.5", FOCUS)}>Vos équations</button>
          </div>
        </PageHead>
        {notice && <p role="status" className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm">{notice}</p>}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_20rem]">
          <div className="order-2 min-w-0 lg:order-none"><Controls s={s} reading={reading} onChange={change} /></div>

          <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:order-none">
            <section aria-label="Plan de phase" className="panel min-w-0 p-3">
              <div className="mb-1 flex items-center gap-1 pl-1">
                <p className="mr-auto min-w-0 text-sm text-ink-2">Touchez le plan pour lancer une trajectoire.</p>
                {starts.length > 1 && <button type="button" onClick={() => change({ starts: starts.slice(-1) })} className={clsx(TOOL, "shrink-0")}>Garder la dernière</button>}
                <button type="button" aria-label="Élargir le cadre" title="Élargir le cadre" onClick={() => change({ view: zoom(view, 1.5, Boolean(known)) })} className={TOOL}><Icon name="minus" /></button>
                <button type="button" aria-label="Resserrer le cadre" title="Resserrer le cadre" onClick={() => change({ view: zoom(view, 1 / 1.5, Boolean(known)) })} className={TOOL}><Icon name="plus" /></button>
              </div>
              {plane ? (
                <div className="h-[22rem] lg:h-[29rem]"><PhasePlane portrait={plane} orbits={orbits} linear={linear} starts={starts} view={view} chosen={point} marked={marked} axes={[axis(0), axis(1)]} onStarts={place} onChoose={choose} /></div>
              ) : <p className="grid h-[22rem] place-items-center px-6 text-center text-sm text-ink-2 lg:h-[29rem]">Le plan se dessine dès que les deux équations se lisent.</p>}
              <div className="mt-2 flex min-h-12 flex-wrap items-start gap-x-6 gap-y-2 border-t border-line px-1 pt-3">
                {said && <p aria-live="polite" className="min-w-0 flex-1 basis-64 text-sm leading-relaxed text-ink-2"><strong className={clsx("mr-1 font-semibold", TONES[said.tone])}>{said.title}.</strong> {said.text}</p>}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-6 text-ink-2">
                  {linear && <LineKey color={LINEAR} width={2} dash={DASH}>Linéarisé</LineKey>}
                  {plane && plane.borders.length > 0 && <LineKey color="var(--bad)" width={2} dash="2 4">Frontière</LineKey>}
                </div>
              </div>
            </section>
            {main && (
              <section aria-label="États au cours du temps" className="panel min-w-0 p-3">
                {linear && <div className="mb-2 flex justify-end gap-5 px-1 text-xs text-ink-2"><LineKey color={MAIN} width={2.25}>Vrai système</LineKey><LineKey color={LINEAR} width={2} dash={DASH}>Linéarisé</LineKey></div>}
                <PhaseCharts orbit={main} linear={linear} states={reading.states} view={view} duration={duration} t={t} onTime={setT} />
              </section>
            )}
          </div>

          <aside aria-label="Résultats" className="order-3 grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 lg:order-none lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-[minmax(0,1fr)]">
            {plane && <EquilibriumPanel portrait={plane} reading={reading} chosen={point} compare={compare} onChoose={choose} onCompare={(v) => change({ compare: v })} />}
          </aside>
        </div>
      </main>
    </>
  );
}

function Controls({ s, reading, onChange }: { s: Setup; reading: Reading; onChange: (p: Partial<Setup>) => void }) {
  const known = systemOf(s);
  const values = valuesOf(s.values, reading);
  return (
    <div className={clsx(CARD, "divide-y divide-line !py-0")}>
      <section aria-label="Équations" className="py-4">
        <SectionTitle title="Équations" />
        {known && reading.f ? (
          <>
            <div className="grid gap-2 rounded-xl bg-field px-3 py-3 text-[17px]">
              {reading.f.map((f, i) => <p key={i} className="overflow-x-auto py-0.5"><Formula>{`ẋ_{${i + 1}} = ${formulaOf(f)}`}</Formula></p>)}
            </div>
            <button type="button" onClick={() => onChange({ id: CUSTOM })} className={clsx(BUTTON, "mt-3 w-full !py-2")}>Modifier les équations</button>
          </>
        ) : (
          <div className="grid gap-3">
            {s.equations.map((text, i) => {
              const error = reading.errors[i];
              return (
                <label key={i} className="block text-sm">
                  <Formula>{`ẋ_{${i + 1}}`}</Formula> =
                  <input value={text} aria-label={`Équation ${i + 1}`} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-invalid={error !== null}
                    onChange={(e) => onChange({ equations: s.equations.map((old, k) => (k === i ? e.target.value : old)) as Setup["equations"] })}
                    className={clsx("mt-1 w-full rounded-lg border bg-field px-2.5 py-2 font-mono text-[13px] outline-none focus:ring-2 focus:ring-accent", error ? "border-bad" : "border-line")} />
                  {error && <span role="alert" className="mt-1 block text-xs text-bad">{error}</span>}
                </label>
              );
            })}
            <p className="text-xs leading-relaxed text-ink-2">États x1 et x2, commande u. Fonctions : sin, cos, tan, exp, ln, sqrt, abs, sign, sat, tanh.</p>
          </div>
        )}
      </section>
      {(reading.parameters.length > 0 || reading.input) && (
        <section aria-label="Paramètres" className="grid gap-3 py-4">
          {reading.input && <Field label={reading.input.label} unit={reading.input.unit} min={reading.input.min} max={reading.input.max} step={reading.input.step} value={s.u} onChange={(u) => onChange({ u })} />}
          {reading.parameters.map((p) => (
            <Field key={p.name} label={known ? p.label : parameterName(p.name)} unit={p.unit} min={p.min} max={p.max} step={p.step} value={values[p.name]} onChange={(v) => onChange({ values: { ...s.values, [p.name]: v } })} />
          ))}
        </section>
      )}
      <section aria-label="Durée" className="py-4">
        <Field label="Durée" unit="s" min={5} max={60} step={1} above={0} atMost={MAX_DURATION} value={s.duration} onChange={(duration) => onChange({ duration })} />
      </section>
    </div>
  );
}
