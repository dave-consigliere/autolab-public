"use client";

import { clsx } from "clsx";
import { ReactNode } from "react";
import { Choice } from "@/shared/components/Choice";
import Field from "@/shared/components/Field";
import { Formula } from "@/shared/components/Formula";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD, FOCUS } from "@/shared/components/ui";
import { Study } from "../model/analysis";
import { join, PoleItem, split } from "../model/poles";
import { Setup } from "../model/system";
import { MatrixInput } from "./MatrixInput";

const SMALL = `rounded text-xs font-medium text-accent hover:underline ${FOCUS}`;

/** Comment on commande, ce que l'on mesure, et l'essai simulé. */
export function DesignControls({ s, study: { poles }, onChange }: { s: Setup; study: Study; onChange: (p: Partial<Setup>) => void }) {
  const order = s.model.a.length;
  const edit = (i: number, p: Partial<PoleItem>) => onChange({ poles: poles.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const reals = poles.filter((p) => !p.pair).length;
  const weights = Array.from({ length: order }, (_, i) => `Poids de x${i + 1}${s.names[i] && ` (${s.names[i]})`}`).concat(s.integral ? ["Poids de l'intégrale"] : []);
  return (
    <div className={clsx(CARD, "divide-y divide-line !py-0")}>
      <section className="py-4">
        <SectionTitle title="Retour d'état" rightSlot={s.method === "place" && s.poles ? <button type="button" className={SMALL} onClick={() => onChange({ poles: null })}>Pôles proposés</button> : undefined} />
        <Choice label="Méthode" options={[["place", "Pôles"], ["lqr", "Optimal (LQR)"]]} value={s.method} onChange={(method) => onChange({ method })} />
        {s.method === "place" ? (
          <ul className="mt-3 grid gap-3">
            {poles.map((p, i) => (
              <li key={i} className="grid gap-1.5">
                <NumberInput label={p.pair ? "Partie réelle" : "Pôle réel"} value={p.re} onChange={(re) => edit(i, { re })} />
                {p.pair && <NumberInput label="Imaginaire ±" value={p.im} atLeast={0} onChange={(im) => edit(i, { im })} />}
                {p.pair ? <button type="button" className={clsx(SMALL, "justify-self-start")} onClick={() => onChange({ poles: split(poles, i) })}>Séparer en deux pôles réels</button>
                  : reals > 1 && i === poles.findIndex((q) => !q.pair) && <button type="button" className={clsx(SMALL, "justify-self-start")} onClick={() => onChange({ poles: join(poles, i) })}>Former une paire</button>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 grid gap-2.5">
            {weights.map((name, i) => <NumberInput key={i} label={name} atLeast={0} value={s.q[i]} onChange={(v) => onChange({ q: s.q.map((old, j) => (j === i ? v : old)) })} />)}
            <LogField label="Prix de la commande" value={s.r} onChange={(r) => onChange({ r })} />
          </div>
        )}
        <div className="mt-4">
          <Check label="Action intégrale" text="Annule l'écart dû à une perturbation." checked={s.integral} onChange={(integral) => onChange({ integral, poles: null })} />
        </div>
      </section>
      <section className="py-4">
        <SectionTitle title="Mesure des états" />
        <Choice label="Mesure des états" options={[[0, "Tous mesurés"], [1, "Observateur"]]} value={s.speed === null ? 0 : 1} onChange={(v) => onChange({ speed: v ? 4 : null })} />
        {s.speed !== null && (
          <div className="mt-3">
            <Field label="Fois plus rapide que la boucle" value={s.speed} above={0} min={1} max={12} step={0.5} onChange={(speed) => onChange({ speed })} />
            <p className="mt-1 text-xs leading-relaxed text-ink-2">Seule la sortie est mesurée. L&apos;observateur part de zéro : donnez un état initial pour le voir se corriger.</p>
          </div>
        )}
      </section>
      <section className="py-4">
        <SectionTitle title="Essai" />
        <div className="grid gap-3">
        <NumberInput label="Consigne" value={s.setpoint} onChange={(setpoint) => onChange({ setpoint })} />
        <div>
          <p className="mb-1.5 text-sm">État initial</p>
          <div className="flex items-center gap-2 overflow-x-auto pb-1"><Formula>{"x_{0} ="}</Formula><MatrixInput label="x0" value={s.x0.map((v) => [v])} onChange={(v) => onChange({ x0: v.map((r) => r[0]) })} hint={(i) => s.names[i] || undefined} />
            {s.names.some(Boolean) && <span className="grid gap-1 text-xs text-ink-2">{s.names.map((name, i) => <span key={i} className="flex h-8 items-center">{name}</span>)}</span>}</div>
        </div>
        <Check label="Ajouter une perturbation" text="Sur la commande, à la moitié de l'essai." checked={s.disturbance !== null} onChange={(on) => onChange({ disturbance: on ? 1 : null })} />
        {s.disturbance !== null && <NumberInput label="Amplitude" value={s.disturbance} onChange={(disturbance) => onChange({ disturbance })} />}
        </div>
      </section>
    </div>
  );
}

/** Nombre doublé d'un curseur logarithmique, de 0,001 à 1000. */
function LogField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const at = Math.min(3, Math.max(-3, Math.log10(value)));
  return (
    <div>
      <NumberInput label={label} value={value} above={0} onChange={onChange} />
      <input type="range" aria-label={label} aria-valuetext={String(value)} min={-3} max={3} step={0.05} value={at} onChange={(e) => onChange(Number(Math.pow(10, Number(e.target.value)).toPrecision(2)))}
        style={{ "--fill": `${((at + 3) / 6) * 100}%` } as React.CSSProperties} className="mt-1 h-5 w-full cursor-pointer" />
      <p className="flex justify-between text-xs text-ink-2"><span>Rapide</span><span>Économe</span></p>
    </div>
  );
}

function Check({ label, text, checked, onChange }: { label: string; text: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}<span className="block text-xs leading-relaxed text-ink-2">{text}</span></span>
    </label>
  );
}
