"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { ReactNode } from "react";
import { Form, PlantKind } from "@/features/simulation-workspace/model/form";
import Field from "@/shared/components/Field";
import { PolyInput } from "@/shared/components/PolyInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Choice } from "@/shared/components/Choice";
import { Icon, IconName } from "@/shared/components/Icon";
import { BUTTON, CARD, FOCUS } from "@/shared/components/ui";
import type { Analysis } from "@/shared/lib/engine";
import { PidFormula, PlantFormula } from "./SystemLine";

const KINDS: [PlantKind, string][] = [
  ["first", "1er ordre"], ["second", "2nd ordre"], ["integrator", "Intégrateur"], ["general", "Ordre N"],
];

/** `tuner` : panneau de réglage automatique ouvert, bouton pour l'ouvrir, passage au numérique et à l'espace d'état. Absent pendant un TP. */
export default function Controls({ a, form: f, patch, duration, tuner }: {
  a: Analysis;
  form: Form;
  patch: (p: Partial<Form>) => void;
  duration: number;
  tuner?: { panel: ReactNode; open: () => void; digital: string; state: string };
}) {
  const num = (key: "K" | "tau" | "zeta" | "wn" | "delay" | "kp" | "ki" | "kd" | "tf" | "umin" | "umax" | "distTime" | "distAmp") =>
    ({ value: f[key], onChange: (v: number) => patch({ [key]: v }) });

  return (
    <div className={clsx(CARD, "divide-y divide-line !py-0")}>
      <Group title="Système">
        <p className="overflow-x-auto rounded-xl bg-field px-3 py-2.5"><PlantFormula plant={a.scenario.plant} /></p>
        <Choice options={KINDS} value={f.kind} onChange={(kind) => patch({ kind })} label="Type de procédé" />
        {f.kind === "general" ? (
          <>
            <PolyInput label="Numérateur" value={f.numText} onChange={(numText) => patch({ numText })} />
            <PolyInput label="Dénominateur" value={f.denText} onChange={(denText) => patch({ denText })} />
            <p className="text-xs text-ink-2">Écrivez une expression comme (s+1)(s^2+2s+5), ou les coefficients : 1, 2, 5. Le point sert de décimale.</p>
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
              <Field label="Constante de temps&nbsp;τ" {...num("tau")} min={0.1} max={10} step={0.1} unit="s" above={0} />
            )}
          </>
        )}
        <Field label="Retard pur L" {...num("delay")} min={0} max={2} step={0.05} unit="s" atLeast={0} />
        {tuner && <Go href={tuner.state} icon="matrix">Passer en espace d&apos;état</Go>}
      </Group>

      <Group title="Régulation">
        <Choice options={[[0, "Procédé seul"], [1, "Boucle PID"]]} value={f.loop ? 1 : 0} onChange={(v) => patch({ loop: v === 1 })} label="Structure" />
        {a.scenario.pid && <p className="overflow-x-auto rounded-xl bg-field px-3 py-2.5"><PidFormula pid={a.scenario.pid} /></p>}
        {tuner && (tuner.panel || (
          <button type="button" onClick={tuner.open} className={clsx(BUTTON, "flex items-center justify-center gap-2 !py-2")}><Icon name="wand" />Régler automatiquement</button>
        ))}
        {f.loop && (
          <>
            <Field label="Proportionnel Kp" {...num("kp")} min={0} max={20} step={0.1} />
            <Field label="Intégral Ki" {...num("ki")} min={0} max={10} step={0.1} />
            <Field label="Dérivé Kd" {...num("kd")} min={0} max={5} step={0.05} />
            {f.kd !== 0 && <Field label="Filtre de la dérivée Tf" {...num("tf")} min={0.01} max={0.5} step={0.01} unit="s" above={0} />}
            {tuner && <Go href={tuner.digital} icon="chip">Passer au numérique</Go>}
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

      <Group title="Durée">
        <Check label="Durée automatique" checked={f.autoDuration} onChange={(autoDuration) => patch({ autoDuration, duration })} />
        {!f.autoDuration && <Field label="Durée" value={f.duration} onChange={(v) => patch({ duration: v })} min={1} max={100} step={1} unit="s" above={0} />}
      </Group>
    </div>
  );
}

/** Suite du travail dans un autre espace, avec le réglage en cours. */
function Go({ href, icon, children }: { href: string; icon: IconName; children: ReactNode }) {
  return (
    <Link href={href} className={clsx("group flex items-center gap-2 rounded-lg py-1 text-sm font-medium text-accent", FOCUS)}>
      <Icon name={icon} />{children}<Icon name="chevron" className="ml-auto h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-4">
      <SectionTitle title={title} />
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

function Check({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
      {checked && children && <div className="mt-3 grid gap-3 border-l-2 border-line pl-3">{children}</div>}
    </div>
  );
}
