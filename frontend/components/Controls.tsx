"use client";

import { clsx } from "clsx";
import { ReactNode } from "react";
import { formatPoly, parsePoly } from "@/lib/engine";
import { Form, PlantKind } from "@/lib/form";
import Field from "./Field";

const KINDS: [PlantKind, string][] = [
  ["first", "1er ordre"], ["second", "2nd ordre"], ["integrator", "Intégrateur"], ["general", "Ordre N"],
];

export default function Controls({ form: f, patch, duration }: { form: Form; patch: (p: Partial<Form>) => void; duration: number }) {
  const num = (key: "K" | "tau" | "zeta" | "wn" | "delay" | "kp" | "ki" | "kd" | "tf" | "umin" | "umax" | "distTime" | "distAmp") =>
    ({ value: f[key], onChange: (v: number) => patch({ [key]: v }) });

  return (
    <div className="grid gap-4 sm:max-lg:grid-cols-2">
      <Group title="Procédé G(s)">
        <Choice options={KINDS} value={f.kind} onChange={(kind) => patch({ kind })} label="Type de procédé" />
        {f.kind === "general" ? (
          <>
            <PolyInput label="Numérateur" value={f.numText} onChange={(numText) => patch({ numText })} />
            <PolyInput label="Dénominateur" value={f.denText} onChange={(denText) => patch({ denText })} />
            <p className="mb-3 text-xs text-ink-2">Écrivez une expression comme (s+1)(s^2+2s+5), ou les coefficients : 1, 2, 5. Le point sert de décimale.</p>
          </>
        ) : (
          <>
            <Field label="Gain K" {...num("K")} min={0.1} max={10} step={0.1} />
            {f.kind === "second" ? (
              <>
                <Field label="Amortissement ζ" {...num("zeta")} min={0} max={2} step={0.05} />
                <Field label="Pulsation propre ωn" {...num("wn")} min={0.5} max={20} step={0.5} unit="rad/s" above={0} />
              </>
            ) : (
              <Field label="Constante de temps τ" {...num("tau")} min={0.1} max={10} step={0.1} unit="s" above={0} />
            )}
          </>
        )}
        <Field label="Retard pur L" {...num("delay")} min={0} max={2} step={0.05} unit="s" atLeast={0} />
      </Group>

      <Group title="Régulation">
        <Choice options={[[0, "Procédé seul"], [1, "Boucle PID"]]} value={f.loop ? 1 : 0} onChange={(v) => patch({ loop: v === 1 })} label="Structure" />
        {f.loop && (
          <>
            <Field label="Proportionnel Kp" {...num("kp")} min={0} max={20} step={0.1} />
            <Field label="Intégral Ki" {...num("ki")} min={0} max={10} step={0.1} />
            <Field label="Dérivé Kd" {...num("kd")} min={0} max={5} step={0.05} />
            {f.kd !== 0 && <Field label="Filtre de la dérivée Tf" {...num("tf")} min={0.01} max={0.5} step={0.01} unit="s" above={0} />}
            <Check label="Limiter la commande" checked={f.saturate} onChange={(saturate) => patch({ saturate })}>
              <Field label="Commande minimale" {...num("umin")} min={-10} max={10} step={0.1} slider={false} />
              <Field label="Commande maximale" {...num("umax")} min={-10} max={10} step={0.1} slider={false} />
              <Check label="Anti-emballement de l'intégrale" checked={f.antiWindup} onChange={(antiWindup) => patch({ antiWindup })} />
            </Check>
            <Check label="Ajouter une perturbation" checked={f.disturb} onChange={(disturb) => patch(disturb ? { disturb, distTime: duration } : { disturb })}>
              <Field label="Instant" {...num("distTime")} min={0} max={50} step={0.5} unit="s" atLeast={0} slider={false} />
              <Field label="Amplitude, à l'entrée du procédé" {...num("distAmp")} min={-2} max={2} step={0.1} slider={false} />
            </Check>
          </>
        )}
      </Group>

      <Group title="Simulation">
        <Check label="Durée automatique" checked={f.autoDuration} onChange={(autoDuration) => patch({ autoDuration, duration })} />
        {!f.autoDuration && <Field label="Durée" value={f.duration} onChange={(v) => patch({ duration: v })} min={1} max={100} step={1} unit="s" above={0} />}
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 pb-2">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Choice<T extends string | number>({ options, value, onChange, label }: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-page p-1">
      {options.map(([id, name]) => (
        <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}
          className={clsx("rounded-md px-2 py-1.5 text-sm", value === id ? "bg-surface font-semibold text-accent shadow-sm" : "text-ink-2 hover:text-ink")}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Check({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="mb-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
      {checked && children && <div className="mt-3 border-l-2 border-line pl-3">{children}</div>}
    </div>
  );
}

function PolyInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const r = parsePoly(value);
  return (
    <label className="mb-3 block text-sm">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCapitalize="off" aria-invalid={!r.ok}
        className={clsx("mt-1 w-full rounded-md border bg-surface px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-accent", r.ok ? "border-line" : "border-bad")} />
      <span className={clsx("mt-1 block text-xs", r.ok ? "text-ink-2" : "text-bad")}>{r.ok ? `Lu : ${formatPoly(r.poly)}` : r.error}</span>
    </label>
  );
}
