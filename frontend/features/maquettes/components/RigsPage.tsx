"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/shared/components/AppHeader";
import { Choice } from "@/shared/components/Choice";
import Field from "@/shared/components/Field";
import { Icon } from "@/shared/components/Icon";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { BUTTON, CARD, FOCUS } from "@/shared/components/ui";
import { useJob } from "@/shared/hooks/useJob";
import type { TuneRequest } from "@/shared/lib/engine";
import { fresh, labOf, readRigLink, rigLink, Setup } from "../model/link";
import { RIGS, tuningRequest } from "../model/rigs";
import { Stage } from "./Stage";

/** Quatre systèmes réels qui bougent selon le réglage, et que l'on bouscule à la main. */
export default function RigsPage() {
  const [s, setS] = useState<Setup>(() => fresh(RIGS[0]));
  const [goal, setGoal] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const [manual, setManual] = useState(0);
  const [touched, setTouched] = useState(false);
  const open = (next: Setup) => {
    setS(next);
    setGoal(null);
    setAuto(true);
    setManual(0);
  };
  useEffect(() => {
    const read = () => {
      const got = readRigLink(window.location.hash);
      if (got) open(got);
    };
    const timer = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", read);
    };
  }, []);
  const { rig, values, gains } = s;
  const link = rigLink(rig, values, gains);
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => window.history.replaceState(window.history.state, "", link), 400);
    return () => clearTimeout(timer);
  }, [link, touched]);
  const change = (p: Partial<Setup>) => {
    setTouched(true);
    setS((old) => ({ ...old, ...p }));
  };

  const range = rig.setpoint(values);
  const [lo, hi] = rig.limits(values);
  const setpoint = Math.min(range.max, Math.max(range.min, goal ?? range.value));
  const order = useMemo(() => ({ values, pid: auto ? gains : null, manual, setpoint: setpoint / rig.output.factor }), [values, auto, gains, manual, setpoint, rig]);
  const gain = (key: "kp" | "ki" | "kd") => ({ value: gains[key], min: 0, max: Math.max(1, 2.5 * rig.gains[key]), step: Number((Math.max(1, 2.5 * rig.gains[key]) / 100).toPrecision(1)), onChange: (v: number) => change({ gains: { ...gains, [key]: v } }) });

  return (
    <>
      <AppHeader space="learn" />
      <main className="mx-auto max-w-[1500px] px-4 py-6 lg:py-8">
        <Link href="/apprendre" className={clsx("rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}>← Apprendre</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance lg:text-3xl">Maquettes animées</h1>
        <div className="mt-4 mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div role="group" aria-label="Maquette" className="segmented max-sm:!grid max-sm:w-full max-sm:grid-cols-2">
            {RIGS.map((r) => <button key={r.id} type="button" aria-pressed={r.id === rig.id} className={clsx("px-3 py-1.5", FOCUS)} onClick={() => {
              setTouched(true);
              open(fresh(r));
            }}>{r.name}</button>)}
          </div>
          <p className="max-w-2xl min-w-0 flex-1 basis-72 text-sm leading-relaxed text-ink-2">{rig.text}</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          <div className="order-2 min-w-0 lg:order-none lg:row-span-2">
            <div className={clsx(CARD, "divide-y divide-line !py-0")}>
              <section className="py-4">
                <SectionTitle title="Commande" />
                <Choice label="Qui commande" options={[[1, "PID"], [0, "À la main"]]} value={auto ? 1 : 0} onChange={(v) => {
                  setAuto(v === 1);
                  setManual(0);
                }} />
                {auto ? (
                  <div className="mt-4 grid gap-3">
                    <Field label="Consigne" unit={rig.output.unit} value={setpoint} min={range.min} max={range.max} step={range.step} atLeast={range.min} atMost={range.max} onChange={setGoal} />
                    <Field label="Proportionnel Kp" {...gain("kp")} />
                    <Field label="Intégral Ki" {...gain("ki")} />
                    <Field label="Dérivé Kd" {...gain("kd")} />
                    {gains.kd !== 0 && <NumberInput label="Filtre Tf" unit="s" atLeast={0.001} value={gains.tf} onChange={(tf) => change({ gains: { ...gains, tf } })} />}
                    <AutoButton key={JSON.stringify([rig.id, values])} request={() => tuningRequest(rig, values)} current={gains} onFound={(found) => change({ gains: found })} />
                  </div>
                ) : (
                  <div className="mt-4">
                    <Field key={rig.id} label={rig.input.name} unit={rig.input.unit} value={Math.min(hi, Math.max(lo, manual))} min={lo} max={hi} step={Number(((hi - lo) / 200).toPrecision(1)) || 0.01} atLeast={lo} atMost={hi} onChange={setManual} />
                    <p className="mt-2 text-xs leading-relaxed text-ink-2">Vous remplacez le régulateur : gardez la mesure sur la ligne orange.</p>
                  </div>
                )}
              </section>
              <section className="py-4">
                <SectionTitle title="Maquette" />
                <div className="grid gap-3">
                  {[...rig.system.quantities, rig.actuator].map((x) => (
                    <NumberInput key={rig.id + x.key} label={x.label} unit={x.unit} value={values[x.key]} {...(x.min === 0 ? { atLeast: 0 } : { above: 0 })} onChange={(v) => change({ values: { ...values, [x.key]: v } })} />
                  ))}
                </div>
              </section>
            </div>
          </div>
          <div className="order-1 min-w-0 lg:order-none"><Stage key={rig.id} rig={rig} order={order} /></div>
          <section aria-label="À essayer" className="panel order-3 min-w-0 p-5 lg:order-none">
            <h2 className="mb-3 text-sm font-semibold tracking-tight">À essayer</h2>
            <ol className="grid gap-3 text-sm leading-relaxed text-ink-2 md:grid-cols-3 md:gap-6">{rig.tries.map((t) => <li key={t}>{t}</li>)}</ol>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4">
              {([[`/apprendre/systemes/${rig.system.id}`, "D'où vient ce modèle"], [labOf(s), "Étudier cette boucle dans le laboratoire"]] as const).map(([href, text]) => (
                <Link key={text} href={href} className={clsx("group flex items-center gap-1.5 rounded text-sm font-medium text-accent", FOCUS)}>{text}<Icon name="chevron" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
              ))}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}

/** Cherche un réglage et l'applique dès qu'il est trouvé. */
function AutoButton({ request, current, onFound }: { request: () => TuneRequest; current: Setup["gains"]; onFound: (gains: Setup["gains"]) => void }) {
  const [input, setInput] = useState<TuneRequest | null>(null);
  const { value, busy, failed } = useJob("tune", input);
  const [applied, setApplied] = useState<unknown>(null);
  useEffect(() => {
    if (!value || busy || applied === value) return;
    const timer = setTimeout(() => {
      setApplied(value);
      onFound({ ...value.pid, tf: Math.max(0.001, value.pid.tf) });
    }, 0);
    return () => clearTimeout(timer);
  }, [value, busy, applied, onFound]);
  const none = input !== null && !busy && !value;
  const done = value && !busy && value.pid.kp === current.kp && value.pid.ki === current.ki && value.pid.kd === current.kd;
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => (value ? onFound({ ...value.pid, tf: Math.max(0.001, value.pid.tf) }) : setInput(request()))} className={clsx(BUTTON, "flex w-full items-center justify-center gap-2 !py-2")}><Icon name={done ? "check" : "wand"} />{busy ? "Recherche…" : done ? "Réglage appliqué" : "Régler automatiquement"}</button>
      {(none || failed) && <p role="status" className="mt-2 text-xs leading-relaxed text-bad">Aucun réglage assez robuste n&apos;a été trouvé pour ces valeurs.</p>}
    </div>
  );
}
